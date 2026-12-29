import 'server-only';

import { createDb, createDbPool, type Database } from '@mat-plan/db';
import { attachDatabasePool } from '@vercel/functions';

import { env } from '@/lib/env';

/**
 * The one place the app constructs the DB client (server-only). Uses the pooled
 * Neon string over `pg` on the Node runtime; a module singleton is reused across
 * serverless invocations / hot reloads, and the pool is registered with Vercel
 * Fluid so it drains on instance suspension (`attachDatabasePool`).
 *
 * Every route/handler that imports the DAL must run on the Node runtime
 * (`export const runtime = 'nodejs'`) — `pg` is not Edge-compatible.
 */
const globalForDb = globalThis as unknown as {
  __mpPool?: ReturnType<typeof createDbPool>;
  __mpDb?: Database;
};

/**
 * Handles a connection that drops. pg emits 'error' on its client, and an 'error' nobody listens to
 * is an uncaught exception; `attachDatabasePool` adds no listener.
 *
 * pg-pool passes on an idle client's error and drops the client itself. For a client in use it does
 * neither, and drizzle awaits BEGIN before the `try` whose `finally` releases, so a drop at BEGIN
 * would keep one of the pool's DB_POOL_MAX places for good. So a client in use is released here, and
 * its `release` becomes a no-op, because pg-pool throws when the holder releases it again. The
 * holder's query rejects as usual.
 *
 * Fixed lines only, never the error: pg-pool hangs the client, with its connection details, on it.
 */
function handleDroppedConnections(pool: ReturnType<typeof createDbPool>) {
  const inUse = new WeakSet<object>();
  pool.on('acquire', (client) => inUse.add(client));
  pool.on('release', (_error, client) => inUse.delete(client));
  pool.on('error', () => console.warn('[dal/db] an idle database connection dropped'));
  pool.on('connect', (client) =>
    client.on('error', () => {
      if (!inUse.has(client)) return;
      console.warn('[dal/db] a database connection in use dropped');
      const release = client.release;
      client.release = () => undefined;
      release(true);
    }),
  );
}

const pool = globalForDb.__mpPool ?? createDbPool(env.DATABASE_URL);
if (!globalForDb.__mpPool) {
  globalForDb.__mpPool = pool;
  handleDroppedConnections(pool);
  try {
    // Registers a pool 'release' listener so Vercel Fluid drains idle connections
    // on suspend. Off Vercel it's a safe no-op (guarded on VERCEL_URL internally),
    // so reaching the catch means a genuinely unexpected failure — warn, don't
    // swallow. (Folds into Sentry once observability lands.)
    attachDatabasePool(pool);
  } catch (err) {
    console.warn('[dal/db] attachDatabasePool failed; pool may not drain on suspend', err);
  }
}

export const db: Database = globalForDb.__mpDb ?? createDb(pool);
globalForDb.__mpDb = db;
