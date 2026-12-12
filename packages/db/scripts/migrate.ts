import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { assertMigrationTarget } from '@mat-plan/shared';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

import { createDb, createDbPool } from '../src/client';

import { CONNECTION_DROPPED, migrateFailureLines, UNEXPECTED_FAILURE } from './migrate-failure';

// Applies pending migrations against the DIRECT/unpooled Neon string. Run by
// GitHub Actions on merge to main — never in the Vercel build.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error('Set DATABASE_URL_UNPOOLED (or DATABASE_URL) to run migrations.');

// OPS-1: refuse a target that disagrees with the estate the caller declared. There are now TWO
// migrator secrets (production and preview), so a mis-paste is live in both directions — and the
// quiet one is worse: the preview string in `DATABASE_URL_UNPOOLED` leaves this job GREEN while
// production stops being migrated and drifts. `EXPECTED_DB_ENV` unset => no check, so local runs,
// CI and `db:verify` are untouched. Rule: packages/shared/src/db-environment.ts.
assertMigrationTarget(process.env.EXPECTED_DB_ENV, url, 'db:migrate');

// Anything that escapes the catch below is printed as one fixed line, never whole.
process.on('uncaughtException', () => {
  console.error(UNEXPECTED_FAILURE);
  process.exit(1);
});

/**
 * How long closing the pool may take. `pool.end()` waits for every checked-out client, and drizzle
 * never releases the one whose `BEGIN` failed (it awaits `BEGIN` before its release `finally`), so an
 * unbounded close would hang the job instead of failing it.
 */
const CLOSE_TIMEOUT_MS = 3_000;

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));
const pool = createDbPool(url);
// pg emits 'error' on a client whose connection drops. pg-pool listens only while the client is idle,
// and drizzle's transaction holds one checked out, so without these the error is printed whole and
// the catch below never runs. With them, the query rejects and the catch decides.
pool.on('error', () => console.error(CONNECTION_DROPPED));
pool.on('connect', (client) => client.on('error', () => console.error(CONNECTION_DROPPED)));
try {
  await migrate(createDb(pool), { migrationsFolder });
  console.log('✓ migrations applied');
} catch (err) {
  // 🔴 Never print `err`: its message, `cause` and stack can hold a row's values, and migrate.yml's
  // log is public. migrate-failure.ts says what each field can carry and what is printed instead.
  process.exitCode = 1; // first, so nothing below can leave a failure exiting 0
  for (const line of migrateFailureLines(err, migrationsFolder)) console.error(line);
} finally {
  const stop = new AbortController();
  const closed = await Promise.race([
    pool.end().then(
      () => true,
      () => true, // closing cannot change the outcome, and its error is never printed
    ),
    sleep(CLOSE_TIMEOUT_MS, false, { signal: stop.signal }).catch(() => false),
  ]);
  stop.abort();
  // A client the pool still waits for keeps the process alive: end it with the outcome already set.
  if (!closed) process.exit(process.exitCode ?? 0);
}
