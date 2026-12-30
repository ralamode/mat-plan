import assert from 'node:assert/strict';

import { MOVEMENT_SEED_ROWS } from '@mat-plan/shared';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { schema } from '../../src/client';
import { type HouseholdScope, type OwnerScope, ownerScope } from '../../src/scope';
import { LOCK_TIMEOUT, rowsOf, type Executor } from '../../src/writers/executor';

import { asNodePg, createPglite } from './pglite';

/**
 * The `db:verify` harness (FAM-1 step 0c): the one database every proof runs against, and the
 * helpers a proof needs, moved out of `verify.ts` unchanged so a proof module under
 * `scripts/verify/` can import them. `verify.ts` imports them from here by the same names.
 *
 * Why it exists: `verify.ts` was one ~10,000-line file that every data lane would append to
 * (`docs/plans/fam-1-family-program.md` §6, "Shared append-only files are sharded"). The lanes' new
 * proofs go in `schema.ts`, `program.ts`, `day.ts` and `single-values.ts` beside this file, one
 * owner each. The proofs already in `verify.ts` stay there.
 *
 * ⚠️ `db` is created when this module is first imported and is the ONLY database: PGlite has one
 * connection. Never construct a second one in a proof module; it would be an empty, unmigrated
 * database that passes nothing meaningful. Built by the one bootstrap (`./pglite`, Beta 1 chunk 0
 * PR 6), which the web runner shares; `verify.ts` migrates it.
 */
export const db = createPglite();
export const asPg = asNodePg(db);

/** The transaction handle `db.transaction` hands its callback — derived here, never re-typed. */
export type VerifyTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * The same `as unknown as` widening `asPg` performs, for a TRANSACTION handle.
 *
 * ⚠️ PGlite's `PgTransaction` is structurally incompatible with node-postgres' (`Results` has no
 * `oid`), so a writer typed on `Executor` will not take a PGlite `tx` without it. The runtime shapes
 * agree — `db:verify`'s whole premise — which is exactly what `asPg` already asserts for the database
 * handle; this is that cast at one level down, named once rather than inline per call.
 */
export const asTx = (tx: VerifyTx) => tx as unknown as Executor;

/**
 * The same transaction as the database handle a QUERY or a seed helper takes
 * (`NodePgDatabase`), where `asTx` gives the handle a WRITER takes. One cast for the proof modules,
 * which had each written it inline (FAM-1 contract change C13).
 */
export const asDb = (tx: VerifyTx) => tx as unknown as NodePgDatabase<typeof schema>;

/** Thrown by {@link rolledBack} to roll its transaction back. Private: nothing else throws it. */
class Rollback extends Error {}

/**
 * Run `fn` in a transaction that is ALWAYS rolled back, so a proof's writes never persist.
 *
 * **Proof modules import this one** (`schema.ts`, `program.ts`, `day.ts`, `single-values.ts`), and do
 * not write their own. The modules run on a database every later proof also reads (see
 * `VerifyContext` below), so a proof that writes wraps its writes in this and leaves nothing behind
 * for a later module to count. Lane A's step 3 wrote the first copy, privately in `schema.ts`; it
 * swaps to this one in its next step.
 *
 * - `fn` gets the transaction handle. Issue EVERY statement on that `tx` (`asTx(tx)` for a writer
 *   typed on `Executor`): PGlite has one connection, so a query on the module-level `db` inside the
 *   transaction waits forever.
 * - When `fn` returns, the transaction is rolled back and this resolves.
 * - When `fn` throws (a failed `assert` included), the transaction is rolled back and the error
 *   propagates unchanged, so a failing proof still fails `db:verify` with its own message.
 * - A statement Postgres rejects aborts the transaction. To assert a rejection and carry on, pass
 *   `tx` to `expectRejectedBy`, which runs the probe in a savepoint.
 * - Given `parent`, the transaction is a SAVEPOINT of it, rolled back alone: one case of a proof
 *   that shares a fixture across cases (PRIV-3 2a's P4).
 */
export async function rolledBack(
  fn: (tx: VerifyTx) => Promise<void>,
  parent?: VerifyTx,
): Promise<void> {
  try {
    await (parent ?? db).transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
}

/**
 * Assert `fn` rejects with a Postgres error whose violated constraint is `constraintName`,
 * read off `cause.constraint` (the node-postgres / PGlite error shape). Extracted from the two
 * inline copies `verify.ts` grew (V1-1c's activity_type_id guard + V1-5's shape-CHECK trap) and
 * reused for the V1-6b-1 ramp_targets rejections — one idiom, so a rename fails in one place.
 *
 * **TEN-2a: pass `tx` when the probe runs inside an enclosing transaction.** A failed statement
 * aborts the whole transaction, so a second probe would fail `25P02` and this helper would report
 * `got '(none)'` for a constraint that is working perfectly. With `tx` each probe runs in its own
 * nested `tx.transaction(...)` — drizzle emits `SAVEPOINT` / `ROLLBACK TO SAVEPOINT` — so the
 * enclosing transaction survives every rejection. `fn` must issue its statements on that same `tx`:
 * PGlite has ONE connection, so a query on the module-level `db` inside a transaction waits forever.
 */
export async function expectRejectedBy(
  constraintName: string,
  fn: () => Promise<unknown>,
  tx?: VerifyTx,
): Promise<void> {
  let violated: string | undefined;
  try {
    if (tx) {
      await tx.transaction(async () => {
        await fn();
      });
    } else {
      await fn();
    }
  } catch (e) {
    violated = (e as { cause?: { constraint?: string } })?.cause?.constraint;
  }
  assert.equal(
    violated,
    constraintName,
    `expected rejection by constraint '${constraintName}', got '${violated ?? '(none)'}'`,
  );
}

/**
 * Plant old built-ins (`MOVEMENT_SEED_ROWS`, all of them or the given slugs) as global rows on `tx`,
 * the shape production held before the fresh start: a seed id, no modality, no join row. Returns each
 * planted row's id by slug.
 *
 * 🔴 **CAT-3 F1-i: a fixtures database holds no old built-in**, so the shared verify database has
 * none. A proof that needs one (a library entry held by a legacy row, a count that skips legacy rows)
 * plants it here, inside its own `rolledBack`, and never reads one off the shared database. Only on a
 * `tx`: a planted row left behind would put back exactly the state F1-i removed.
 */
export async function plantLegacyGlobals(
  tx: VerifyTx,
  slugs?: readonly string[],
): Promise<Map<string, number>> {
  const rows = slugs
    ? slugs.map((slug) => {
        const row = MOVEMENT_SEED_ROWS.find((r) => r.slug === slug);
        if (!row) throw new Error(`plantLegacyGlobals: ${slug} is not an old built-in`);
        return row;
      })
    : [...MOVEMENT_SEED_ROWS];
  const planted = await tx
    .insert(schema.movements)
    .values(rows)
    .returning({ id: schema.movements.id, slug: schema.movements.slug });
  return new Map(planted.map((r) => [r.slug, r.id]));
}

/**
 * A reference table must equal its shared-const source EXACTLY, in BOTH directions — a row the const
 * doesn't know about is drift just as much as a const member with no row.
 *
 * Extracted at GAP-3 (reuse panel): `units` open-coded this as two loops, and `quantity_slots` was
 * about to open-code it a second time. Both now call this, so the parity RULE lives once even though
 * the two tables' columns differ.
 */
export function assertRefTableMatches(
  table: string,
  dbRows: readonly Record<string, unknown>[],
  constRows: readonly Record<string, unknown>[],
): void {
  const norm = (rows: readonly Record<string, unknown>[]) =>
    rows.map((r) => JSON.stringify(Object.entries(r).sort())).sort();
  assert.deepEqual(
    norm(dbRows),
    norm(constRows),
    `${table} rows equal their shared const EXACTLY (both directions)`,
  );
}

/**
 * The column set of a table, keyed by name → data_type — the `information_schema.columns` cast shape
 * lives ONCE here (the routine_config + entries checks both call it, plus the V1-10 tables).
 *
 * It carries `data_type` only. Nullability and the column default are catalog facts this shape
 * cannot express, so a check that needs them calls `columnCatalogShape` below rather than widening
 * this Map and churning its four existing callers.
 */
export async function columnsOf(tableName: string): Promise<Map<string, string>> {
  const res = await db.execute(
    sql`select column_name, data_type from information_schema.columns where table_name = ${tableName}`,
  );
  const rows = (res as unknown as { rows: { column_name: string; data_type: string }[] }).rows;
  return new Map(rows.map((r) => [r.column_name, r.data_type]));
}

/**
 * The three catalog facts about ONE column that `columnsOf` cannot carry: declared type, NULLability
 * and the stored default. Returns `undefined` when the column does not exist.
 *
 * Extracted at TEN-2a, its second consumer (TEN-1 1a's `households.synthetic` readback was the
 * first, converted in the same PR). ⚠️ `expectRejectedBy` cannot reach NULLability either — a NOT
 * NULL violation is `23502`, which carries a column, not a named constraint — so this readback is
 * the only way to assert that a column shipped nullable, or didn't.
 */
export async function columnCatalogShape(
  tableName: string,
  columnName: string,
): Promise<{ data_type: string; is_nullable: string; column_default: string | null } | undefined> {
  const res = await db.execute(
    sql`select data_type, is_nullable, column_default from information_schema.columns
        where table_name = ${tableName} and column_name = ${columnName}`,
  );
  return (
    res as unknown as {
      rows: { data_type: string; is_nullable: string; column_default: string | null }[];
    }
  ).rows[0];
}

/** One constraint's definition as Postgres renders it (`pg_get_constraintdef`); the cast lives here once. */
export async function constraintDef(conname: string): Promise<string> {
  const res = await db.execute(
    sql`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = ${conname}`,
  );
  const rows = (res as unknown as { rows: { def: string }[] }).rows;
  assert.equal(rows.length, 1, `${conname} exists`);
  return rows[0].def;
}

/**
 * Run `fn` with **everything the process prints** captured (both of its output streams, so every
 * console method and any direct write), and return it, in order. The seed's report is printed to `migrate.yml`'s world-readable log,
 * and what must NOT be in it (a slug of a row a household owns, a household's free text) is a privacy
 * proof: capturing `warn` alone would let a line moved to `console.log` pass every "does not include"
 * assertion while checking nothing (CAT-3 A2-i, privacy P1-2). Restores the real methods in a `finally`.
 */
export async function captureOutput(fn: () => Promise<void> | void): Promise<string> {
  // The process's two streams, not a list of console methods: `debug`, `trace`, `dir` and `table`
  // are their own properties, and a direct `process.stdout.write` bypasses `console` altogether.
  const streams = [process.stdout, process.stderr] as const;
  const real = streams.map((s) => s.write.bind(s));
  let printed = '';
  for (const s of streams) {
    s.write = ((chunk: string | Uint8Array) => {
      printed += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
      return true;
    }) as typeof s.write;
  }
  try {
    await fn();
  } finally {
    streams.forEach((s, k) => {
      s.write = real[k]! as typeof s.write;
    });
  }
  return printed.replace(/\n$/, '');
}

// The raw-result readers live once in `src/writers/executor.ts` (`src/erasure/` needs them too).
export { idsOf, rowsOf } from '../../src/writers/executor';

async function lockTimeoutIsBound(tx: VerifyTx): Promise<boolean> {
  const [row] = rowsOf<{ ok: boolean }>(
    await tx.execute(
      sql`select current_setting('lock_timeout')::interval = ${LOCK_TIMEOUT}::interval as ok`,
    ),
  );
  return row?.ok === true;
}

/**
 * Whether `write` itself set `lock_timeout` to `LOCK_TIMEOUT` (compared as intervals).
 *
 * 🔴 **It clears the setting first, and must.** Every migration ends with a session-level
 * `SET lock_timeout`, and `migratePglite` resets the session after `migrate()`; but inside one outer
 * transaction an earlier writer's `SET LOCAL` outlives its savepoint's release, so the next read can
 * start at `LOCK_TIMEOUT`. Read without the reset, the check passed with the
 * writer's call deleted (mutations 447 and 448 stayed green). The reset is transaction-local, and
 * a writer's `setLocalLockTimeout` runs in a savepoint here and outlives its release, so the value
 * read afterwards is the writer's.
 */
export async function lockTimeoutSetBy<T>(
  tx: VerifyTx,
  write: () => Promise<T>,
): Promise<{ set: boolean; result: T }> {
  await tx.execute(sql`select set_config('lock_timeout', '0', true)`);
  assert.equal(await lockTimeoutIsBound(tx), false, 'lockTimeoutSetBy: the reset did not hold');
  const result = await write();
  return { set: await lockTimeoutIsBound(tx), result };
}

// CHECK ↔ shared-const parity: each DB text-enum CHECK definition must list EVERY member of
// its shared const (pins the schema CHECKs to the single source of truth — one can't drift
// from the other without this failing). V1-2 extends this from input_shape to the movement
// pattern + metric value_type/aggregation CHECKs (their columns are now catalog-populated).
export async function assertCheckCoversConst(
  conname: string,
  values: readonly string[],
): Promise<void> {
  const def = await constraintDef(conname);
  for (const value of values) {
    assert.ok(def.includes(`'${value}'`), `${conname} includes shared const member '${value}'`);
  }
  // BOTH directions: the CHECK's accepted set must equal the shared const EXACTLY — an inlined literal the
  // const doesn't have (a misspelling, or a value the app can't map) is drift the coverage loop above misses.
  // pg_get_constraintdef quotes enum literals with single quotes (identifiers use double quotes), so every
  // single-quoted token IS an accepted value.
  const inlined = [...new Set([...def.matchAll(/'([^']*)'/g)].map((m) => m[1]))].sort();
  assert.deepEqual(
    inlined,
    [...values].sort(),
    `${conname} accepts EXACTLY its shared const (no extra/misspelled literal)`,
  );
}

/**
 * What `verify.ts` hands each proof module: the run-time state a module cannot import.
 *
 * Today that is the three household scopes `verify.ts` mints, under the names it gives them, so a
 * proof reads the same in a module as it would in `verify.ts`, and a wrong scope is still a wrong
 * NAME. The reason for each is in `src/scope.test.ts` → `MINTED_SCOPES`. Everything else a proof
 * needs (`db`, `asPg`, `asTx`, `rolledBack`, `expectRejectedBy`, the catalog readers) is a plain
 * import from this file.
 *
 * ## What a proof module can rely on
 *
 * `verify.ts` calls the six modules once each, in the order schema → program → day →
 * single-values → erasure → catalog, as the LAST thing it does. So when a module runs:
 *
 * - every migration is applied and `seed()` has run (several times);
 * - 🔴 the database is NOT pristine: every row `verify.ts` wrote is still there, in household A
 *   (the seed's), household B and the others it creates. A proof that reads a whole table, or that
 *   must deep-equal a contract fixture, creates its OWN household and athletes and reads through
 *   that scope;
 * - ⚠️ two constraints are not as the migrations left them: `verify.ts`'s V1-1b backfill simulation
 *   drops and re-adds `entries_activity_type_id_not_null` and the movements global-row CHECK by
 *   hand. A `convalidated` read of either belongs beside the TEN-2c block at the top of `verify.ts`,
 *   which exists for that reason. Every other catalog object is the migrations' own.
 *
 * **Two exceptions to "last", both right after `migrate()`:** `catalog.ts` →
 * `verifyCatalogMigrationFacts` (`CAT-3` A1), which proves the global-row CHECK the V1-1b simulation
 * later replaces and reads no seeded row; then `seed.ts` → `verifySeedOnAFreshDatabase` (`OPS-2` PR 1),
 * which runs production's seed on a fork's first run, the only point where that state exists. Neither
 * takes a `VerifyContext` (none exists yet). Proof A seeds, so it is the first failure for a mutation
 * that breaks production's seed (`45`, `321`, `326`): that is by design, and their `.expect`s say so.
 *
 * Why last: nothing in `verify.ts` runs after the modules, so rows a lane writes cannot change what
 * an existing whole-table assertion counts, and a lane's proof cannot become the FIRST failure under
 * an existing mutation patch (`scripts/mutations/*.expect` names the first failure).
 *
 * ## A module that needs its own household
 *
 * Mint its scope ONCE, as a named const (`const X_SCOPE = householdScopeForScript(row.id)`), never
 * inline at a call site: `src/scope.test.ts` fails the build on an inline mint here, as it does in
 * `verify.ts`.
 *
 * ## ⚠️ Two allowlists name `verify.ts` only, so two things go red in a proof module BY DESIGN
 *
 * A proof moved or copied from `verify.ts` can trip these. Neither is a bug in the proof module, and
 * neither is this lane's to widen: ask the contract owner.
 *
 * - **An `as OwnerScope` cast** (or `<OwnerScope>`): `src/scope.test.ts` → `ALLOWED_CAST` permits it
 *   in `scope.ts` and in `verify.ts`'s one named forgery. In a proof module, call `ownerScope()` and
 *   branch on `null`.
 * - **Naming `households.synthetic`**: `apps/web/lib/household-synthetic-is-dark.test.ts` → `ALLOWED`
 *   permits the word only in `schema.ts` and `verify.ts`. The column ships dark, and a proof module
 *   that reads it fails that test.
 */
export interface VerifyContext {
  /** Household A (the seed's household), as its OWNER. */
  readonly A_SCOPE: HouseholdScope;
  /** Household A, as a MEMBER: for "a member of this household is refused" proofs. */
  readonly A_MEMBER_SCOPE: HouseholdScope;
  /** Household B ("Verify Programming HH"), as its OWNER: the other side of a cross-household refusal. */
  readonly B_SCOPE: HouseholdScope;
}

/**
 * Run a writer, and turn a throw into a failed assertion that names the proof: a mutation that makes
 * the writer throw then fails on `what`, which is what its `.expect` file matches (mutations README).
 * Lifted from `single-values.ts` (V1-9b B2-0); `day.ts`'s `settle` and `program.ts`'s `threw` are the
 * same idea in their lanes' files.
 */
export async function orFail<T>(what: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    assert.fail(`${what} (threw: ${String((e as Error).message).slice(0, 120)})`);
  }
}

/**
 * **Narrow a proof's scope to an `OwnerScope`, or fail the proof** (FAM-1 export follow-up). For a
 * proof that calls an owner-gated read or writer with a scope it built as an owner: it routes through
 * `ownerScope()`, the one narrowing, rather than a cast (`src/scope.test.ts` → `ALLOWED_CAST`), and a
 * scope that is not an owner's fails here, loudly, instead of reading zero rows.
 *
 * `what` names the proof in the failure.
 */
export function asOwner(scope: HouseholdScope, what: string): OwnerScope {
  const owner = ownerScope(scope);
  assert.ok(owner, `${what}: the scope is an owner scope`);
  return owner;
}

/**
 * A second phone's hide, staged inside an insert: a statement-level `AFTER INSERT` trigger hides the
 * live row named by `arm`. Statement triggers fire on a statement that inserted nothing, so a writer
 * whose insert skipped on that row re-reads to find no insert, no holder and no taken day, exactly as
 * a hide landing between its statements would leave them. Idempotent, so later inserts pass through;
 * `disarm` names nothing. It all rolls back with the transaction (DDL is transactional). Used by the
 * check-in and bodyweight race (`single-values.ts`) and the ✓ race (`day.ts`).
 */
export async function stageHideDuringInsert(tx: VerifyTx) {
  await tx.execute(sql`create temp table race_target (public_id uuid not null)`);
  await tx.execute(sql`create function verify_race_hide() returns trigger language plpgsql as $$
    begin
      update entries set deleted_at = now()
        where public_id in (select public_id from race_target) and deleted_at is null;
      return null;
    end $$`);
  await tx.execute(
    sql`create trigger race_hide after insert on entries for each statement execute function verify_race_hide()`,
  );
  const disarm = async () => {
    await tx.execute(sql`delete from race_target`);
  };
  return {
    arm: async (publicId: string) => {
      await disarm();
      await tx.execute(sql`insert into race_target values (${publicId}::uuid)`);
    },
    disarm,
  };
}

/**
 * **A rival write staged around a writer's first `UPDATE`**, on one connection (PGlite has one): the
 * handle `target`, wrapped so that the first `update(…)` builder it hands out runs `rival` just before
 * the statement is sent, and `after` (if given) just after it answers. Later updates pass through.
 * Used by the stale-rename proofs: an athlete's (`verify.ts`) and a group's (`./household.ts`).
 *
 * `rival` and `after` must issue their statements on a handle that is not waiting: inside
 * `rolledBack`, the same `tx` the writer is given, never the module-level `db`.
 *
 * Moved here from `verify.ts` unchanged but for the handle and the `after` hook (`GROUP-1` PR 1).
 */
export function rivalBeforeUpdate<T extends object>(
  target: T,
  rival: () => Promise<unknown>,
  after?: () => Promise<unknown>,
): T {
  let fired = false;
  const builder = (b: object): object =>
    new Proxy(b, {
      get(inner, prop, receiver) {
        const v = Reflect.get(inner, prop, receiver) as unknown;
        if (prop === 'then') {
          const then = (v as (ok: unknown, err: unknown) => unknown).bind(inner);
          return (ok: unknown, err: unknown) => {
            if (fired) return then(ok, err);
            fired = true;
            return rival()
              .then(() => new Promise((resolve, reject) => then(resolve, reject)))
              .then(async (answer) => {
                if (after) await after();
                return answer;
              })
              .then(ok as never, err as never);
          };
        }
        return typeof v === 'function'
          ? (...args: unknown[]) => {
              const out = (v as (...a: unknown[]) => unknown).apply(inner, args);
              return out && typeof out === 'object' ? builder(out) : out;
            }
          : v;
      },
    });
  return new Proxy(target, {
    get(outer, prop, receiver) {
      const v = Reflect.get(outer, prop, receiver) as unknown;
      if (prop === 'update') {
        return (...args: unknown[]) =>
          builder((v as (...a: unknown[]) => object).apply(outer, args));
      }
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(outer) : v;
    },
  });
}

/**
 * A hide token `days` UTC days ago, at `time`. A proof that plants a delete and expects to restore it
 * asks for one a day old: a fixed date passes until its 30 days are over (`queries/records-kept.ts`), then
 * every restore of it answers `expired`.
 */
export function tokenDaysAgo(days: number, time = '00:00:00.000000'): string {
  return `${new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)}T${time}Z`;
}
