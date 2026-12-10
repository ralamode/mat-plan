import { fileURLToPath } from 'node:url';

import { type Extensions, PGlite } from '@electric-sql/pglite';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { schema } from '../../src/client';

/**
 * **The one way to build an in-process Postgres for a proof or a test** (Beta 1 chunk 0, PR 6, P13).
 * `db:verify`'s harness builds its database with {@link createPglite} and `verify.ts` migrates it
 * with {@link migratePglite}; the web runner (`apps/web/test/case-table/`) does both, through
 * `test-database.ts`. One bootstrap, so the runner's database cannot drift from `db:verify`'s.
 *
 * ⚠️ **Two functions, not one, on purpose.** The harness's own test (`harness.test.ts`) runs against
 * an EMPTY, unmigrated database, so building and migrating are separate steps.
 *
 * ⚠️ **Imports neither `harness.ts` nor `verify.ts`.** Both act on import: the harness builds its
 * database, and `verify.ts` runs every proof. The import pin in
 * `apps/web/test/program-imports.test.ts` holds what `apps/web` reaches through this module to
 * `pglite.ts`, `test-database.ts` and `packages/db/src/`.
 */

/** A drizzle client over one PGlite, typed as PGlite's driver types it. */
export type PgliteDb = ReturnType<typeof createPglite>;

/**
 * A new, empty PGlite and its drizzle client. `extensions` loads a contrib module (`btree_gist`
 * for chunk 1's EXCLUDE proofs) only where a proof needs it.
 */
export function createPglite(options: { extensions?: Extensions } = {}) {
  return drizzle(new PGlite(options), { schema, casing: 'snake_case' });
}

/**
 * Apply every migration under `packages/db/migrations`, as `db:verify` always has, then reset the
 * session's `lock_timeout` and `statement_timeout`. Every migration ends with a session-level `SET` of
 * both, `migrate()` commits them, and PGlite has one session: left in place, the LAST migration's
 * values would be every later proof's starting point, and a guarded write whose own
 * `setLocalTimeouts` set nothing would still read them back as held whenever they happened to match
 * (mutation 335 passed an erasure proof that way until `0033`'s 2s). Here, not in `verify.ts`, so
 * the web runner starts from the same reset session.
 */
export async function migratePglite(db: PgliteDb): Promise<void> {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)),
  });
  await db.execute(
    sql`SELECT set_config('lock_timeout', '0', false), set_config('statement_timeout', '0', false)`,
  );
}

/**
 * Throws unless `db` is a client over an in-process PGlite. A writer that binds logins calls it
 * first, so a cast cannot point it at a real database: the type alone is erased at run time.
 */
export function assertPglite(db: { $client: unknown }): void {
  if (!(db.$client instanceof PGlite))
    throw new Error('refused: not an in-process PGlite database');
}

/**
 * The same client as the node-postgres handle `seed()`, a query or a writer takes. The runtime
 * shapes agree, which is `db:verify`'s whole premise; the types do not (PGlite's results carry no
 * `oid`). One cast, named, never inline.
 */
export const asNodePg = (db: PgliteDb) => db as unknown as NodePgDatabase<typeof schema>;
