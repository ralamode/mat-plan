import assert from 'node:assert/strict';

import { SEED_HOUSEHOLD_PUBLIC_ID } from '@mat-plan/shared';

import { inFlight, type RaceCase, waitUntilBlocked } from './harness';

/**
 * The one statement both sessions run: lock the seed household's row. Mutation `930` drops its
 * `FOR UPDATE`, and this case must then go red: if it stayed green, the barrier would be proving
 * nothing, and every race case built on it would be vacuous.
 */
const LOCK_THE_SEED_HOUSEHOLD = 'SELECT id FROM households WHERE public_id = $1 FOR UPDATE';

/**
 * **The harness proves itself** (2w0): two `FOR UPDATE`s on one row. The second waits for the first,
 * `pg_locks` shows it waiting, and it returns only after the first commits. Every later race case
 * (setup's re-check, the move cap, the admit lock) leans on exactly this barrier.
 */
export const harnessProof: RaceCase = {
  name: 'harness: a second FOR UPDATE on one row waits for the first, and pg_locks shows it',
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
    await waitUntilBlocked(observer, second, secondLock, 'harness: the second FOR UPDATE');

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
