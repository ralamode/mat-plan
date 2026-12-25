import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';

import { type Schema, schema } from '../../src/client';

/**
 * **The concurrency runner's harness** (Beta 1 G1 chunk 2w, 2w0;
 * [plan](../../../../docs/plans/beta1-g1-chunk-2w-writers.md) § 2w0).
 *
 * `db:verify` runs on PGlite, which has one connection: it can prove what a writer does, never what
 * two writers do at once. A race case here opens two (or more) real connections to a Postgres,
 * starts a transaction on each, and interleaves them at a named point. The point is a **barrier on
 * observed state, not a sleep**: `waitUntilBlocked` returns once Postgres itself reports the waiting
 * session blocked by the session the case names (`pg_blocking_pids`), and fails at once if the
 * statement finished without waiting. A sleep would pass a race that never happened, and a barrier
 * that accepted any lock wait would pass a race against the wrong session.
 *
 * A session is one dedicated `pg` client, as raw SQL (`client`) or as a Drizzle handle over that same
 * client (`db`), so a case can hand a writer a whole multi-statement transaction on one session and
 * hold the other at a barrier: `inFlight(writer(first.db, …))`, then `waitUntilBlocked`.
 *
 * Cases fail with `node:assert`, so the mutation gate (`../mutations.mjs`) reads the first failure the
 * same way it reads `db:verify`'s, and a patch's `.expect` names it.
 */

/** How long a barrier waits for a session to block before it calls the race lost. */
export const BARRIER_TIMEOUT_MS = 10_000;
/** How often a barrier asks Postgres who blocks the waiter. */
const BARRIER_POLL_MS = 10;
/** A whole case's limit, so a deadlocked case fails instead of hanging CI. */
export const CASE_TIMEOUT_MS = 60_000;

/**
 * Every race session's bounds, set before its first statement: a lock wait or a statement past these
 * fails the case rather than queueing behind a broken one. Both outlast `BARRIER_TIMEOUT_MS`, so a
 * barrier always reports first.
 */
const SESSION_SETTINGS = "SET lock_timeout = '20s'; SET statement_timeout = '30s'";

/**
 * One connection, named for the case's messages, with its server process id. `db` is a Drizzle handle
 * over `client` itself (no pool), so a writer given `db` runs its `db.transaction` on this session's
 * backend, `pid`, and a barrier can name it.
 */
export type Session = {
  readonly name: string;
  readonly client: Client;
  readonly db: NodePgDatabase<Schema>;
  readonly pid: number;
};

/** What a case is given: a way to open sessions on the race database (all closed after the case). */
export type RaceContext = {
  open(name: string): Promise<Session>;
};

/** A race case: its name is what the runner prints and what `--only` matches. */
export type RaceCase = { readonly name: string; run(ctx: RaceContext): Promise<void> };

/** A statement in flight on one session, which a barrier can ask about without awaiting it. */
export type InFlight<T> = { readonly promise: Promise<T>; settled(): boolean };

/** Start `promise` without awaiting it, so another session can act while it waits. */
export function inFlight<T>(promise: Promise<T>): InFlight<T> {
  let done = false;
  const tracked = promise.finally(() => {
    done = true;
  });
  // Observed later by the case; until then an early rejection must not end the process.
  tracked.catch(() => {});
  return { promise: tracked, settled: () => done };
}

/** Open a session on `url` with the bounds above. */
export async function openSession(url: string, name: string): Promise<Session> {
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query(SESSION_SETTINGS);
  const { rows } = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
  const db = drizzle(client, { schema, casing: 'snake_case' });
  return { name, client, db, pid: rows[0]!.pid };
}

/**
 * **The barrier.** Resolves once Postgres reports `waiter`'s backend blocked by `blocker`'s
 * (`pg_blocking_pids(waiter)` contains `blocker`'s pid), read by `observer`, a third session that
 * takes no part in the race. Fails, naming `what`, when the statement settles first (it never waited:
 * the lock it needed was not held, or not taken) or when it is still not blocked by `blocker` after
 * `timeoutMs` (default `BARRIER_TIMEOUT_MS`): waiting on any other session's lock is not the race the
 * case names.
 */
export async function waitUntilBlocked(
  observer: Session,
  waiter: Session,
  blocker: Session,
  statement: InFlight<unknown>,
  what: string,
  { timeoutMs = BARRIER_TIMEOUT_MS }: { timeoutMs?: number } = {},
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (statement.settled()) {
      // A statement that failed did not overtake the lock: its own error is the news.
      await statement.promise;
      assert.fail(`${what}: ${waiter.name} finished without waiting for a lock`);
    }
    const { rows } = await observer.client.query<{ blocked: boolean }>(
      'SELECT $2::int = ANY (pg_blocking_pids($1::int)) AS blocked',
      [waiter.pid, blocker.pid],
    );
    if (rows[0]!.blocked) return;
    if (Date.now() > deadline) {
      assert.fail(
        `${what}: ${waiter.name} is not blocked by ${blocker.name} after ${timeoutMs} ms`,
      );
    }
    await sleep(BARRIER_POLL_MS);
  }
}

/** The prefix of every database the runner creates, so one left by a killed run is recognisable. */
export const RACE_DATABASE_PREFIX = 'mat_plan_race_';
const RACE_DATABASE_NAME = /^mat_plan_race_[0-9a-f]{16}$/;

/** A fresh name for one run's database: the prefix and 16 random hex digits. */
export function raceDatabaseName(): string {
  return `${RACE_DATABASE_PREFIX}${randomBytes(8).toString('hex')}`;
}

/**
 * Whether `name` is one this runner made. The runner creates and drops a database by name, and an
 * identifier cannot be a bind parameter, so the name it splices (quoted by `escapeIdentifier`) is
 * checked against this exact shape first: nothing from a URL or an argument ever reaches the DDL.
 */
export function isRaceDatabaseName(name: string): boolean {
  return RACE_DATABASE_NAME.test(name);
}

/** `url` with its database replaced by `database`; user, host, port and parameters are kept. */
export function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}
