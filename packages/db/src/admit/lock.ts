import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';

import { schema, type Database } from '../client';
import { rowsOf, setLocalTimeouts } from '../writers/executor';
import { ADVISORY_LOCK } from '../writers/locks';
import type { ClerkInvitationsPort, MayCall } from './clerk-port';
import type { HeldAdmitLock } from './core';

/**
 * **The admit lock, as the app takes it** (the operator Admit screen plan,
 * `docs/plans/beta1-admit-screen.md` D1). The correction holds `ADVISORY_LOCK.admitCorrection` as a
 * session lock on the direct string; the app runs behind PgBouncer, where a session lock can outlive
 * its request, so it takes the same key as a TRANSACTION lock and keeps that transaction open across
 * the Clerk calls. A transaction lock and a session lock on one key exclude each other, so the screen
 * and the correction (admit, remove and purge alike) never overlap.
 *
 * - **A holder transaction on its own client.** It takes `pg_try_advisory_xact_lock(key, 0)` and,
 *   until the admission is written, touches no table, so it holds no table or row lock while it
 *   waits on Clerk. The decision's reads run on the pool, on another connection.
 * - **The admission is written on the holder,** in a savepoint, and the holder commits. Losing the
 *   lock and losing the write are the same event: there is no gap between a check and an insert.
 * - **Its own `error` listener.** `pg-pool` removes its listener at checkout, and `pg` emits `error`
 *   when the server ends an idle connection: with no listener that is an uncaught exception, which
 *   would take down every request in the function. The listener records the loss; the next write or
 *   Clerk call throws, and the caller's answer is `unsure`.
 * - **`idle_in_transaction_session_timeout` 60 s,** `SET LOCAL`, so a frozen function loses the lock
 *   and can write nothing.
 * - **The deadline lives in the port** ({@link boundedPort}): the SDK's calls can't be aborted, so
 *   racing the whole decision against a timer would leave it running, able to send after the lock is
 *   gone. Instead no Clerk call STARTS after {@link ADMIT_DEADLINE_MS}`.start`, a read in flight is
 *   abandoned then, and a send in flight is awaited until `.send`, both from taking the lock.
 * - **Once the holder ends,** every later port call and write throws.
 */

/** From taking the lock: no Clerk call starts after `start`; a send in flight is awaited to `send`. */
export const ADMIT_DEADLINE_MS = { start: 20_000, send: 45_000 } as const;

/** How long the holder may sit idle inside its transaction before the server ends it. */
const HOLDER_IDLE_TIMEOUT = '60s';

export type AdmitDeadline = { readonly start: number; readonly send: number };

/** A port call or a write after the hold ended or its connection was lost. */
export class AdmitHoldEnded extends Error {
  constructor() {
    super('the admit lock is no longer held');
    this.name = 'AdmitHoldEnded';
  }
}

/** A Clerk call past the hold's deadline: not started, or abandoned in flight. */
export class AdmitDeadlinePassed extends Error {
  constructor() {
    super('the admit deadline passed');
    this.name = 'AdmitDeadlinePassed';
  }
}

/** The hold a bounded port answers to. */
export type HoldClock = {
  /** When the lock was taken, on `now`'s clock. */
  takenAt: number;
  now: () => number;
  limits: AdmitDeadline;
  /** False once the hold has ended or its connection was lost. */
  isOpen: () => boolean;
};

function bounded<T>(
  call: (mayCall: MayCall) => Promise<T>,
  kind: 'read' | 'send',
  clock: HoldClock,
): Promise<T> {
  const elapsed = () => clock.now() - clock.takenAt;
  // Asked before the call, and by a listing before each of its requests.
  const mayCall: MayCall = () => {
    if (!clock.isOpen()) throw new AdmitHoldEnded();
    if (elapsed() >= clock.limits.start) throw new AdmitDeadlinePassed();
  };
  const limit = kind === 'read' ? clock.limits.start : clock.limits.send;
  return new Promise<T>((resolve, reject) => {
    mayCall(); // A throw here rejects the promise.
    const timer = setTimeout(() => reject(new AdmitDeadlinePassed()), limit - elapsed());
    // An answer after the deadline settles nothing: the promise was already rejected.
    (async () => call(mayCall))().then(
      (value) => {
        clearTimeout(timer);
        if (!clock.isOpen()) reject(new AdmitHoldEnded());
        // A stalled event loop can run this before the overdue timer.
        else if (elapsed() >= limit) reject(new AdmitDeadlinePassed());
        else resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * `port`, bounded by the hold (D1): every call refused once the hold is closed or past `start`, a
 * read abandoned at `start`, a create or delete awaited until `send`.
 */
export function boundedPort(port: ClerkInvitationsPort, clock: HoldClock): ClerkInvitationsPort {
  return {
    findAccounts: (email) => bounded((mayCall) => port.findAccounts(email, mayCall), 'read', clock),
    listInvitations: (email) =>
      bounded((mayCall) => port.listInvitations(email, mayCall), 'read', clock),
    listPendingInvitations: () =>
      bounded((mayCall) => port.listPendingInvitations(mayCall), 'read', clock),
    createInvitation: (email, days) =>
      bounded(() => port.createInvitation(email, days), 'send', clock),
    deleteInvitation: (id) => bounded(() => port.deleteInvitation(id), 'send', clock),
  };
}

/**
 * **Runs `fn` holding the admit lock in a holder transaction**, or answers `{ held: false }` when
 * another run holds it (the correction's session lock included). `fn` gets the pool for its reads,
 * the holder for its one write, and `port` bounded by the hold. A failure is a throw: the lock's,
 * the holder's commit, and `fn`'s own.
 */
export async function withAdmitLockTx<T>(
  db: Database,
  port: ClerkInvitationsPort,
  fn: (held: HeldAdmitLock) => Promise<T>,
  options: { limits?: AdmitDeadline; now?: () => number } = {},
): Promise<{ held: true; value: T } | { held: false }> {
  const limits = options.limits ?? ADMIT_DEADLINE_MS;
  const now = options.now ?? Date.now;
  const client = await db.$client.connect();
  let lost = false;
  let ended = false;
  const onError = () => {
    lost = true;
  };
  client.on('error', onError);
  let failed = false;
  try {
    const holder = drizzle(client, { schema, casing: 'snake_case' });
    return await holder.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('idle_in_transaction_session_timeout', ${HOLDER_IDLE_TIMEOUT}, true)`,
      );
      const [got] = rowsOf<{ got: boolean }>(
        await tx.execute(
          sql`SELECT pg_try_advisory_xact_lock(${ADVISORY_LOCK.admitCorrection}, 0) AS got`,
        ),
      );
      if (got?.got !== true) return { held: false } as const;
      const isOpen = () => !ended && !lost;
      const held: HeldAdmitLock = {
        reads: db,
        port: boundedPort(port, { takenAt: now(), now, limits, isOpen }),
        write: async (write) => {
          if (!isOpen()) throw new AdmitHoldEnded();
          // A savepoint: a lost unique index rolls back the write and keeps the holder, and the lock.
          return tx.transaction(async (sp) => {
            await setLocalTimeouts(sp, '30s');
            return write(sp);
          });
        },
      };
      try {
        return { held: true, value: await fn(held) } as const;
      } finally {
        ended = true;
      }
    });
  } catch (err) {
    failed = true;
    throw err;
  } finally {
    ended = true;
    // After any failure the client is destroyed, never returned to the pool mid-transaction. The
    // error is a fresh one: the pool hands it to its `release` listeners, and a failed insert's own
    // error carries the address.
    client.release(failed || lost ? new Error('the admit holder ended') : undefined);
    // The pool put its own listener back on release.
    client.removeListener('error', onError);
  }
}
