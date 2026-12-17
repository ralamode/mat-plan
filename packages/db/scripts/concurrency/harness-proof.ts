import assert from 'node:assert/strict';

import { SEED_HOUSEHOLD_PUBLIC_ID } from '@mat-plan/shared';
import { sql } from 'drizzle-orm';

import { inFlight, type RaceCase, waitUntilBlocked } from './harness';

/**
 * The one statement both sessions run: lock the seed household's row. Mutation `930` drops its
 * `FOR UPDATE`, and this case must then go red: if it stayed green, the barrier would be proving
 * nothing, and every race case built on it would be vacuous.
 */
const LOCK_THE_SEED_HOUSEHOLD = 'SELECT id FROM households WHERE public_id = $1 FOR UPDATE';

/**
 * **The harness proves itself** (2w0): two `FOR UPDATE`s on one row. The second waits for the first,
 * Postgres names the first as what blocks it (`pg_blocking_pids`), and it returns only after the first
 * commits. Every later race case (setup's re-check, the move cap, the admit lock) leans on exactly this
 * barrier.
 */
export const harnessProof: RaceCase = {
  name: 'harness: a second FOR UPDATE on one row waits for the first, and Postgres names the first',
  async run(ctx) {
    const observer = await ctx.open('the observer');
    const first = await ctx.open('the first session');
    const second = await ctx.open('the second session');
    const order: string[] = [];

    await first.client.query('BEGIN');
    const { rowCount } = await first.client.query(LOCK_THE_SEED_HOUSEHOLD, [
      SEED_HOUSEHOLD_PUBLIC_ID,
    ]);
    assert.equal(rowCount, 1, 'harness: the seed household exists on the race database');

    await second.client.query('BEGIN');
    const secondLock = inFlight(
      second.client.query(LOCK_THE_SEED_HOUSEHOLD, [SEED_HOUSEHOLD_PUBLIC_ID]).then(() => {
        order.push('the second takes the row');
      }),
    );
    await waitUntilBlocked(observer, second, first, secondLock, 'harness: the second FOR UPDATE');

    order.push('the first commits');
    await first.client.query('COMMIT');
    await secondLock.promise;
    await second.client.query('COMMIT');

    assert.deepEqual(
      order,
      ['the first commits', 'the second takes the row'],
      'harness: the second session took the row only after the first committed',
    );
  },
};

/** Two transaction-scoped advisory locks no other case takes: one the named session holds, one a decoy holds. */
const HELD_BY_THE_NAMED_SESSION = 930_001;
const HELD_BY_THE_DECOY = 930_002;
const TAKE_ADVISORY_LOCK = 'SELECT pg_advisory_xact_lock($1)';
/** How long the barrier is given to refuse a waiter blocked by another session: it must not resolve. */
const REFUSAL_WINDOW_MS = 500;

/**
 * **The barrier names its blocker** (2w1): a waiter that is blocked, but by a session other than the
 * one the case names, does not pass the barrier. The named session holds a lock of its own, so "some
 * lock is held, some session waits" is true throughout, and only a barrier that asks Postgres WHICH
 * session blocks the waiter tells the two apart. A barrier that accepted any lock wait (2w0's) fails
 * the `assert.rejects` below.
 */
export const harnessBlockerProof: RaceCase = {
  name: 'harness: a waiter blocked by another session does not pass the barrier',
  async run(ctx) {
    const observer = await ctx.open('the observer');
    const named = await ctx.open('the named session');
    const decoy = await ctx.open('the decoy');
    const waiter = await ctx.open('the waiter');

    await named.client.query('BEGIN');
    await named.client.query(TAKE_ADVISORY_LOCK, [HELD_BY_THE_NAMED_SESSION]);
    await decoy.client.query('BEGIN');
    await decoy.client.query(TAKE_ADVISORY_LOCK, [HELD_BY_THE_DECOY]);

    // The waiter is a whole transaction through its Drizzle handle, as a writer under test would be:
    // the barriers below find it by `waiter.pid`, so they also prove `db` runs on the session's own
    // backend, not on a connection of some pool.
    const waits = inFlight(
      waiter.db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${HELD_BY_THE_DECOY})`);
      }),
    );

    await assert.rejects(
      waitUntilBlocked(observer, waiter, named, waits, 'harness: the wrong blocker', {
        timeoutMs: REFUSAL_WINDOW_MS,
      }),
      /the waiter is not blocked by the named session/,
      'harness: the barrier passed a waiter that the named session does not block',
    );
    // The same waiter, asked about the session that does block it, passes: the refusal above was
    // about the blocker, not a waiter that never waited.
    await waitUntilBlocked(observer, waiter, decoy, waits, 'harness: the right blocker');

    await decoy.client.query('COMMIT');
    await waits.promise; // the waiter's transaction takes the lock and commits
    await named.client.query('COMMIT');
  },
};
