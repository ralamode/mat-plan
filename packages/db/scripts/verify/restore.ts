import assert from 'node:assert/strict';
import { inspect } from 'node:util';

import {
  type CatalogMovement,
  newId,
  SEED_HOUSEHOLD_PUBLIC_ID,
  SEED_PROFILE_2_PUBLIC_ID,
  uuidSchema,
} from '@mat-plan/shared';
import { CATALOG_FIXTURE } from '@mat-plan/shared/catalog/fixture';
import { eq, sql, type SQL } from 'drizzle-orm';

import { schema } from '../../src/client';
import { REHEARSAL_DB_HOST } from '../corrections/erasure-gates';
import { eraseHousehold, HOUSEHOLD_GRAIN } from '../../src/erasure/erase';
import { graphTableName, HOUSEHOLD_GRAPH, REFERENCE_TABLES } from '../../src/erasure/graph';
import { type HouseholdScope } from '../../src/scope';
import { seedCatalog } from '../../src/seed';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import {
  copiedColumns,
  copyHousehold,
  extractHousehold,
  extractIssue,
  type HouseholdExtract,
  outwardForeignKeys,
  RestoreRefusal,
} from '../restore/copy';
import {
  CATALOG_DEPENDENTS,
  CATALOG_GLOBAL_ONLY,
  CATALOG_KEYS,
  COPIED_TABLES,
  LEDGER_GRAIN_TABLES,
  RESTORE_COLUMN_TYPES,
  RESTORE_NAME,
  RESTORE_PLAN,
} from '../restore/plan';
import { CorrectionRefusal } from '../corrections/redact';
import { clearRestore, LEDGER_GRAINS } from '../restore/ledger';
import {
  endpointLabelOf,
  failureLine,
  restoreHousehold,
  type RestoreInputs,
  type RestoreSides,
} from '../restore/run';
import { populateEveryGraphTable } from './erasure';
import {
  asDb,
  asOwner,
  asTx,
  db,
  rolledBack,
  rowsOf,
  type VerifyContext,
  type VerifyTx,
} from './harness';
import { mkKid } from './schema';

/**
 * `db:verify` proofs for `OPS-3`'s copy core (`docs/plans/ops-3-restore-drill.md` → Test plan, PR 3):
 * `scripts/restore/plan.ts` against the catalog, and `scripts/restore/copy.ts` on one PGlite, which
 * is both the source and the target (two endpoints are the runner's, PR 4b).
 *
 * - classification: `RESTORE_PLAN` names exactly the graph's tables; every copied column's type is on
 *   `RESTORE_COLUMN_TYPES`; every foreign key from a copied table to a reference table, and to
 *   `movements`, has a `CATALOG_KEYS` entry whose columns exist;
 * - the round trip: extract household H, erase it through the erasure core, copy it back, and H's
 *   rows read byte for byte as before, every other row in every graph and reference table unchanged,
 *   every sequence unchanged, no membership restored;
 * - each refusal this module owns, in a rolled-back savepoint, with no value in its message, and a
 *   driver error redacted;
 * - the target's own `SET LOCAL` timeouts and UTC.
 *
 * Mutations: 850 (the copy skips a table), 851 (the compare checks row counts only), 852 (the copy
 * does not prepare the target's transaction).
 */
export async function verifyRestore(_ctx: VerifyContext): Promise<void> {
  await verifyClassification();
  await verifyRoundTrip();
  await verifySourceIsolation();
  await verifyRunner();
}

/**
 * Item 3's other half: an extract under READ COMMITTED refuses. Its own top-level transaction
 * (`rolledBack`'s level), outside every other proof's: PGlite has one connection, so a second
 * top-level transaction inside one waits forever. The check runs before any read, so any id serves.
 */
async function verifySourceIsolation(): Promise<void> {
  await rolledBack(async (rc) => {
    await refusalOf(
      readOnly(rc, (sp) => extractHousehold(asTx(sp), newId(), SOURCE_LABEL)),
      'an extract under READ COMMITTED',
      [],
      /not REPEATABLE READ/,
    );
  });
}

const GRAPH_NAMES = HOUSEHOLD_GRAPH.map((g) => graphTableName(g.table));
const REFERENCE_NAMES = new Set(REFERENCE_TABLES.map(graphTableName));
const sorted = (xs: Iterable<string>) => [...xs].sort();
/** Whether any word of `text` is a UUID, by the one validator (`@mat-plan/shared`'s `uuidSchema`). */
const holdsUuid = (text: string) =>
  text.split(/[^0-9a-fA-F-]+/).some((w) => uuidSchema.safeParse(w).success);

/**
 * A graph text split into the copied tables and the `skip` tables (`RESTORE_PLAN`): the household's
 * memberships, since Beta 1 G1 chunk 1 (d) its admissions, and since (c) its workout moves. None is
 * restored by copy.
 */
function splitBySkip(
  text: Record<string, string>,
): [Record<string, string>, Record<string, string>] {
  const copied: Record<string, string> = {};
  const skipped: Record<string, string> = {};
  for (const [t, v] of Object.entries(text)) (COPIED_TABLES.has(t) ? copied : skipped)[t] = v;
  return [copied, skipped];
}

/** Every `skip` table held rows before the erasure (the fixture plants them) and holds none after. */
function assertSkippedNotRestored(
  before: Record<string, string>,
  after: Record<string, string>,
  label: string,
): void {
  const skips = Object.keys(RESTORE_PLAN).filter((t) => !COPIED_TABLES.has(t));
  assert.deepEqual(sorted(Object.keys(after)), sorted(skips), `${label}: every skip table is read`);
  for (const t of skips) {
    assert.ok(
      Number(before[t]!.split(':')[0]) > 0 && after[t] === '0:',
      `${label}: no ${t} row is restored (${t === 'workout_moves' ? 'moves wait on their writer' : 'access is bound after verification'})`,
    );
  }
}

// ── Classification ──────────────────────────────────────────────────────────────────────────────

async function verifyClassification(): Promise<void> {
  await rolledBack(async (tx) => {
    assert.deepEqual(
      sorted(Object.keys(RESTORE_PLAN)),
      sorted(GRAPH_NAMES),
      'OPS-3 3: RESTORE_PLAN classifies exactly the HOUSEHOLD_GRAPH tables, each as copy or skip',
    );
    const columns = await copiedColumns(asTx(tx));
    assert.deepEqual(
      sorted(new Set(columns.map((c) => c.table))),
      sorted(COPIED_TABLES),
      'OPS-3 3: the column catalog read covers every copied table',
    );
    const allowed: readonly string[] = RESTORE_COLUMN_TYPES;
    assert.deepEqual(
      columns
        .filter((c) => !allowed.includes(c.type))
        .map((c) => `${c.table}.${c.column} ${c.type}`),
      [],
      'OPS-3 3: every copied column has a type on RESTORE_COLUMN_TYPES (a new type is a decision)',
    );

    const fks = await outwardForeignKeys(asTx(tx));
    const needKeys = fks.filter((fk) => REFERENCE_NAMES.has(fk.to) || fk.to === 'movements');
    assert.deepEqual(
      sorted(new Set(needKeys.map((fk) => fk.to).filter((t) => !(t in CATALOG_KEYS)))),
      [],
      'OPS-3 3: every foreign key from a copied table to a reference table or to movements has a CATALOG_KEYS entry',
    );
    // A copied row may point only at another copied table or at a keyed catalog table: an FK into a
    // skipped table (a membership) would fail 23503 only when a fixture happened to fill it.
    assert.deepEqual(
      fks
        .filter((fk) => !COPIED_TABLES.has(fk.to) && !(fk.to in CATALOG_KEYS))
        .map((fk) => fk.name),
      [],
      'OPS-3 3: every foreign key from a copied table lands in a copied table or a CATALOG_KEYS table',
    );
    const columnsOf = async (table: string) =>
      rowsOf<{ c: string }>(
        await tx.execute(sql`
          SELECT column_name AS c FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = ${table}`),
      ).map((r) => r.c);
    for (const [table, keys] of Object.entries(CATALOG_KEYS)) {
      const have = await columnsOf(table);
      const keyList: readonly string[] = keys;
      assert.ok(
        keyList.length > 0 && have.length > 0 && keyList.every((k) => have.includes(k)),
        `OPS-3 3: CATALOG_KEYS.${table} is not empty and names columns its table has`,
      );
    }
    for (const [table, column] of Object.entries(CATALOG_GLOBAL_ONLY)) {
      assert.ok(
        table in CATALOG_KEYS && (await columnsOf(table)).includes(column),
        `OPS-3 3: CATALOG_GLOBAL_ONLY.${table} is a keyed table with a ${column} column`,
      );
    }
    for (const [table, deps] of Object.entries(CATALOG_DEPENDENTS)) {
      for (const dep of deps) {
        const have = await columnsOf(dep.table);
        assert.ok(
          table in CATALOG_KEYS && [dep.via, ...dep.columns].every((c) => have.includes(c)),
          `OPS-3 3: CATALOG_DEPENDENTS.${table} names ${dep.table} columns that exist`,
        );
      }
    }
    // ID-1 item 1: a sign-in id is never copied (memberships are skipped; no copied column holds one).
    assert.deepEqual(
      columns.filter((c) => c.column === 'clerk_user_id').map((c) => c.table),
      [],
      'OPS-3 3: no copied table has a clerk_user_id column',
    );
    // The skipped tables are pinned by name, not read back from RESTORE_PLAN: every other skip proof
    // derives its list from the plan, so turning a skip into 'copy' would move the table into the
    // round trip and stay green. A new skip, or a skip turned copy, is a decision: the access tables
    // (Beta 1 G1 (d)), and `workout_moves` (Beta 1 G1 (c)) until the move writer's PR decides whether
    // moves are restored (its `moved_by` names a membership, which is never restored).
    assert.deepEqual(
      sorted(Object.keys(RESTORE_PLAN).filter((t) => !COPIED_TABLES.has(t))),
      ['admissions', 'household_members', 'workout_moves'],
      'OPS-3 3: RESTORE_PLAN skips exactly the access tables, admissions and household_members, plus workout_moves until its writer decides',
    );
    // …and their structural twin: no copied column holds an invited address or a setup call's id.
    assert.deepEqual(
      columns
        .filter((c) => c.column === 'email' || c.column === 'used_client_id')
        .map((c) => `${c.table}.${c.column}`),
      [],
      'OPS-3 3: no copied table has an email or used_client_id column',
    );
    console.log(
      `✓ OPS-3 3: RESTORE_PLAN classifies all ${GRAPH_NAMES.length} graph tables (${COPIED_TABLES.size} copied); ${columns.length} copied columns on ${RESTORE_COLUMN_TYPES.length} reviewed types; ${needKeys.length} outward foreign keys keyed by CATALOG_KEYS`,
    );
  });
}

// ── The round trip and the refusals ─────────────────────────────────────────────────────────────

/** Every graph table's rows of H (`own`), or every other row (`others`), as Postgres's own text. */
async function graphText(
  tx: VerifyTx,
  scope: HouseholdScope,
  side: 'own' | 'others',
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const g of HOUSEHOLD_GRAPH) {
    const pred = g.householdRows(scope);
    const where: SQL = side === 'own' ? pred : sql`(${pred}) IS NOT TRUE`;
    out[graphTableName(g.table)] = rowsOf<{ d: string }>(
      await tx.execute(sql`
        SELECT count(*)::text || ':' || coalesce(json_agg(${g.table} ORDER BY ${g.table.id})::text, '')
               AS d FROM ${g.table} WHERE ${where}`),
    )[0].d;
  }
  return out;
}

/** The reference tables, whole, as text. */
async function referenceText(tx: VerifyTx): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const t of REFERENCE_TABLES) {
    out[graphTableName(t)] = rowsOf<{ d: string }>(
      await tx.execute(
        sql`SELECT count(*)::text || ':' || coalesce(string_agg(x::text, '|' ORDER BY x::text), '') AS d FROM ${t} x`,
      ),
    )[0].d;
  }
  return out;
}

/** Every graph table's sequence position, as text (`null` for a sequence never used). */
async function sequences(tx: VerifyTx): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  for (const name of GRAPH_NAMES) {
    out[name] = rowsOf<{ v: string | null }>(
      await tx.execute(
        sql`SELECT pg_sequence_last_value(pg_get_serial_sequence(${name}, 'id')::regclass)::text AS v`,
      ),
    )[0].v;
  }
  return out;
}

/**
 * The refusal `p` throws: a `RestoreRefusal` for `pattern`'s reason, asserted to carry no id and no
 * fixture text.
 */
async function refusalOf(
  p: Promise<unknown>,
  what: string,
  fixtureTexts: readonly string[],
  pattern: RegExp,
): Promise<string> {
  let thrown: unknown;
  try {
    await p;
  } catch (e) {
    thrown = e;
  }
  // The outcome's kind is printed (never a message), so a mutation's .expect can tell a copy that
  // went through ("no error") from one that failed some other way.
  const got =
    thrown === undefined
      ? 'no error'
      : thrown instanceof RestoreRefusal
        ? 'a RestoreRefusal'
        : thrown instanceof Error
          ? `an ${thrown.name}`
          : typeof thrown;
  assert.ok(
    thrown instanceof RestoreRefusal,
    `OPS-3 3: ${what} refuses with a RestoreRefusal (got: ${got})`,
  );
  const message = thrown.message;
  assert.ok(
    message.endsWith('nothing restored') &&
      !holdsUuid(message) &&
      fixtureTexts.every((t) => !message.includes(t)),
    `OPS-3 3: ${what}: the refusal names no value and says nothing was restored`,
  );
  // Printed only once it is proved value-free (above), so a mutation's .expect can name the reason
  // it must be replaced by, not only the assertion that fails.
  assert.match(message, pattern, `OPS-3 3: ${what}: refused for that reason (got: ${message})`);
  return message;
}

async function householdRows(tx: VerifyTx, publicId: string): Promise<number> {
  return (
    await tx
      .select({ id: schema.households.id })
      .from(schema.households)
      .where(eq(schema.households.publicId, publicId))
  ).length;
}

/** The session's lock and statement timeouts and TimeZone, as Postgres shows them. */
async function sessionSettings(tx: VerifyTx) {
  return rowsOf<{ lock: string; statement: string; tz: string }>(
    await tx.execute(sql`
      SELECT current_setting('lock_timeout')::interval::text AS lock,
             current_setting('statement_timeout')::interval::text AS statement,
             current_setting('TimeZone') AS tz`),
  )[0];
}

/**
 * A REPEATABLE READ transaction that is always rolled back: the source's isolation, which the
 * extract requires (`rolledBack`'s is READ COMMITTED). The proof's writes and the copy run in it too:
 * one connection sees its own writes at any level.
 */
async function inSnapshot(fn: (tx: VerifyTx) => Promise<void>): Promise<void> {
  const rollback = new Error('verify OPS-3 rollback');
  try {
    // The isolation is set by the first statement: drizzle's PGlite session sends a transaction
    // config on the database handle, which waits forever on PGlite's one connection.
    await db.transaction(async (tx) => {
      await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
      await fn(tx);
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
}

/** `fn` in a read-only savepoint of `tx`, rolled back; its result is kept (the source's mode). */
async function readOnly<T>(tx: VerifyTx, fn: (sp: VerifyTx) => Promise<T>): Promise<T> {
  let out: T | undefined;
  await rolledBack(async (sp) => {
    await sp.execute(sql`SET LOCAL transaction_read_only = on`);
    out = await fn(sp);
  }, tx);
  return out as T;
}

/** The source's endpoint label in every proof: a held branch's, as the runner derives it. */
const SOURCE_LABEL = 'ep-verify-source-000001';

/** `extractHousehold` as the runner calls it: read-only, in the proof's snapshot. */
const extractOf = (tx: VerifyTx, publicId: string) =>
  readOnly(tx, (sp) => extractHousehold(asTx(sp), publicId, SOURCE_LABEL));

/** A ledger that authorises restoring `household` from `source`: one `reversing` entry. */
const ledgerFor = (household: string, source = SOURCE_LABEL) =>
  `# Ledger\n\n### Ledger entry\ntarget: household ${household} reversing\nsource: ${source}\n`;

/** The clearance the ledger check gives `extract` (a test one, built the only way one can be). */
const clearanceOf = (extract: HouseholdExtract) =>
  clearRestore(ledgerFor(extract.householdPublicId), {
    household: extract.householdPublicId,
    extract: extract.ids,
    source: SOURCE_LABEL,
  });

const LABEL = 'ops-3-copy';
const ODD_TEXT = `it's a "quote", a back\\slash,\na newline and 🤼`;
const MICROS = '2026-11-10 12:34:56.123456+00';

async function verifyRoundTrip(): Promise<void> {
  await inSnapshot(async (tx) => {
    const exec = asTx(tx);
    const publicId = newId();
    const [{ id: householdId }] = await tx
      .insert(schema.households)
      .values({ publicId, name: 'verify OPS-3 H' })
      .returning({ id: schema.households.id });
    const H = householdScopeForScript(householdId);
    const { planted } = await populateEveryGraphTable(tx, H, LABEL);
    const one = (t: string) => planted.get(t)![0];

    // The fixture's edges: a hidden row, microseconds, a jsonb object, '' against NULL, an odd text,
    // a second profile whose jsonb is SQL NULL, a workout copied from a LATER workout (the self-FK
    // inserted forwards in one statement), and an entry on a global movement that has equipment and
    // muscle rows (a row outside the household, recognised by CATALOG_KEYS and CATALOG_DEPENDENTS).
    await tx.execute(
      sql`UPDATE ${schema.entries} SET deleted_at = ${MICROS}::timestamptz, prescribed_snapshot = '' WHERE id = ${one('entries')}`,
    );
    await tx.execute(
      sql`UPDATE ${schema.profiles} SET updated_at = ${MICROS}::timestamptz, routine_config = '{"v": 1, "nested": {"a": [1, "x", null]}}'::jsonb WHERE id = ${one('profiles')}`,
    );
    await mkKid(tx, householdId, `${LABEL} second athlete`);
    const [later] = await tx
      .insert(schema.workouts)
      .values({
        publicId: newId(),
        clientId: newId(),
        blockId: one('program_blocks'),
        name: `${LABEL} later workout`,
      })
      .returning({ id: schema.workouts.id });
    await tx.execute(
      sql`UPDATE ${schema.workouts} SET description = ${ODD_TEXT}, copied_from_workout_id = ${later.id}, copied_from_program_name = ${LABEL} WHERE id = ${one('workouts')}`,
    );
    const [global] = rowsOf<{ id: string }>(
      await tx.execute(sql`
        SELECT m.id::text AS id FROM ${schema.movements} m
         WHERE m.household_id IS NULL AND m.deleted_at IS NULL
           AND (SELECT count(*) FROM ${schema.movementEquipment} e WHERE e.movement_id = m.id) >= 2
           AND EXISTS (SELECT 1 FROM ${schema.movementMuscles} u WHERE u.movement_id = m.id)
         ORDER BY m.id LIMIT 1`),
    );
    assert.ok(
      global,
      'OPS-3 3: a global movement with two equipment rows and a muscle row exists to reference',
    );
    const globalId = Number(global.id);
    await tx.execute(sql`
      INSERT INTO ${schema.entries} (public_id, client_id, profile_id, activity_date, kind, unit,
                                     movement_name, activity_type_id, movement_id)
      SELECT ${newId()}, ${newId()}, profile_id, activity_date, kind, unit, 'global probe',
             activity_type_id, ${globalId}
        FROM ${schema.entries} WHERE id = ${one('entries')}`);

    // Every reviewed type has a non-NULL value in a copied column of H, so the round trip proves it.
    const columns = await copiedColumns(exec);
    const typesHeld = new Set<string>();
    for (const c of columns) {
      const g = HOUSEHOLD_GRAPH.find((x) => graphTableName(x.table) === c.table)!;
      const [r] = rowsOf<{ n: number }>(
        await tx.execute(sql`
          SELECT count(*)::int AS n FROM ${g.table}
           WHERE ${g.householdRows(H)} AND ${g.table}.${sql.identifier(c.column)} IS NOT NULL`),
      );
      if (r.n > 0) typesHeld.add(c.type);
    }
    assert.deepEqual(
      sorted(typesHeld),
      sorted(RESTORE_COLUMN_TYPES),
      'OPS-3 3: the fixture holds a non-NULL value of every reviewed type in a copied column',
    );

    const fixtureTexts = [publicId, LABEL, 'verify OPS-3 H', 'global probe'];
    const ownBefore = await graphText(tx, H, 'own');
    const othersBefore = await graphText(tx, H, 'others');
    const referenceBefore = await referenceText(tx);
    const signIns = rowsOf<{ id: string }>(
      await tx.execute(
        sql`SELECT clerk_user_id AS id FROM ${schema.householdMembers} WHERE household_id = ${householdId}`,
      ),
    ).map((r) => r.id);

    // The extract, under a session that is not UTC: it sets UTC itself.
    await tx.execute(sql`SELECT set_config('TimeZone', 'America/New_York', true)`);
    const extract = await extractOf(tx, publicId);
    const entries = extract.tables.find((t) => t.table === 'entries')!;
    assert.ok(
      entries.json.includes('+00:00') && !entries.json.includes('-05:00'),
      'OPS-3 3: the extract writes timestamps in UTC under a non-UTC session',
    );
    assert.deepEqual(
      extract.tables.map((t) => t.table),
      GRAPH_NAMES.filter((t) => COPIED_TABLES.has(t)),
      'OPS-3 3: the extract holds every copied table, in graph order',
    );
    assert.ok(
      extract.outside.some((o) => o.table === 'movements' && o.rows === 1),
      'OPS-3 3: the extract records the one global movement H references, to be checked on the target',
    );
    assert.equal(extractIssue(extract), null, 'OPS-3 3: the extract of H has no issue');
    assert.deepEqual(
      extract.members.reduce((n, m) => n + m.n, 0),
      signIns.length,
      "OPS-3 3: the extract counts H's memberships, which the copy skips",
    );
    const carried = [...extract.tables, ...extract.outside].map((t) => t.json).join('\n');
    assert.ok(
      signIns.length > 0 && signIns.every((id) => !carried.includes(id)),
      "OPS-3 3: no sign-in id of H's members is in the extract (ID-1 item 1)",
    );

    await verifyExtractRefusals(tx, publicId, householdId, planted, fixtureTexts);

    // H, live and then hidden, is already on the target.
    const present = /already holds the household/;
    await refusalOf(
      copyHousehold(exec, extract, clearanceOf(extract)),
      'H live on the target',
      fixtureTexts,
      present,
    );
    await rolledBack(async (sp) => {
      await sp.execute(
        sql`UPDATE ${schema.households} SET deleted_at = now() WHERE id = ${householdId}`,
      );
      await refusalOf(
        copyHousehold(asTx(sp), extract, clearanceOf(extract)),
        'H hidden on the target',
        fixtureTexts,
        present,
      );
    }, tx);

    // CAT-3 A3: the seed corrects library rows, so a correction shipped inside a hold leaves the held
    // branch and production on different muscles for one movement. The correction here only demotes the
    // primary muscle: no insert, so no sequence moves.
    const [{ slug: globalSlug }] = await tx
      .select({ slug: schema.movements.slug })
      .from(schema.movements)
      .where(eq(schema.movements.id, globalId));
    const shipped = CATALOG_FIXTURE.find((e) => e.slug === globalSlug);
    assert.ok(shipped?.primaryMuscle, 'OPS-3 / CAT-3 A3: the referenced movement has a primary');
    const corrected: CatalogMovement = {
      ...shipped,
      primaryMuscle: null,
      secondaryMuscles: [...shipped.secondaryMuscles, shipped.primaryMuscle],
    };
    const seedCorrection = async (sp: VerifyTx) => {
      const counts = await seedCatalog(asDb(sp), [corrected]);
      assert.deepEqual(
        [counts.catalogUpdated, counts.catalogMuscleRolesChanged],
        [1, 1],
        'OPS-3 / CAT-3 A3: the seed corrects the referenced movement’s muscle',
      );
    };
    // The remedy's source: a child of the held branch, with the same library seeded into it.
    let seededExtract!: HouseholdExtract;
    await rolledBack(async (sp) => {
      await seedCorrection(sp);
      seededExtract = await extractOf(sp, publicId);
    }, tx);

    const sequencesBefore = await sequences(tx);
    await eraseHousehold(exec, asOwner(H, 'OPS-3 3: H'), { apply: true, grain: HOUSEHOLD_GRAIN });
    assert.equal(await householdRows(tx, publicId), 0, 'OPS-3 3: the erasure core removed H');

    await verifyCopyRefusals(tx, publicId, extract, globalId, fixtureTexts);
    await verifyLedgerEvidence(tx, publicId, extract, fixtureTexts);
    await rolledBack(async (sp) => {
      await seedCorrection(sp);
      await refusalOf(
        copyHousehold(asTx(sp), extract, clearanceOf(extract)),
        'a library movement corrected on the target since the hold',
        fixtureTexts,
        /movements rows .* name a different row/,
      );
      const copied = await copyHousehold(asTx(sp), seededExtract, clearanceOf(seededExtract)).catch(
        (e: unknown) =>
          assert.fail(
            `OPS-3 / CAT-3 A3: once the source is seeded with the same library, the copy succeeds (${(e as Error).message})`,
          ),
      );
      assert.ok(
        copied.tables.every((t) => t.match),
        'OPS-3 / CAT-3 A3: …and every copied table matches',
      );
    }, tx);

    // The target's transaction is the copy's to prepare: unset here, and set by the copy.
    await tx.execute(sql`
      SELECT set_config('lock_timeout', '0', true), set_config('statement_timeout', '0', true),
             set_config('TimeZone', 'America/New_York', true)`);
    let report: Awaited<ReturnType<typeof copyHousehold>> | undefined;
    try {
      report = await copyHousehold(exec, extract, clearanceOf(extract));
    } catch (e) {
      assert.fail(
        `OPS-3 3: the round trip copies H back and every copied table matches the source (refused: ${(e as Error).message})`,
      );
    }
    assert.deepEqual(
      await sessionSettings(tx),
      { lock: '00:00:05', statement: '00:01:00', tz: 'UTC' },
      "OPS-3 3: the copy sets the target's own lock and statement timeouts and UTC",
    );
    assert.ok(
      report!.tables.length === COPIED_TABLES.size && report!.tables.every((t) => t.match),
      'OPS-3 3: the copy reports every copied table, each a match',
    );
    const ownAfter = await graphText(tx, H, 'own');
    const [copiedBefore, skippedBefore] = splitBySkip(ownBefore);
    const [copiedAfter, skippedAfter] = splitBySkip(ownAfter);
    assert.deepEqual(
      copiedAfter,
      copiedBefore,
      "OPS-3 3: H's rows read byte for byte as before the erasure, in every copied table",
    );
    assertSkippedNotRestored(skippedBefore, skippedAfter, 'OPS-3 3');
    assert.ok(
      copiedAfter.entries.includes('"deleted_at":"2026-11-10T12:34:56.123456+00:00"') &&
        copiedAfter.profiles.includes('"updated_at":"2026-11-10T12:34:56.123456+00:00"') &&
        copiedAfter.profiles.includes('"routine_config":null'),
      'OPS-3 3: a hidden row keeps its deleted_at, microseconds survive, and a NULL jsonb stays NULL',
    );
    assert.deepEqual(
      await graphText(tx, H, 'others'),
      othersBefore,
      'OPS-3 3: every other row of every graph table is unchanged',
    );
    assert.deepEqual(
      await referenceText(tx),
      referenceBefore,
      'OPS-3 3: the reference tables are unchanged',
    );
    assert.deepEqual(
      await sequences(tx),
      sequencesBefore,
      'OPS-3 3: no graph sequence moved (ids kept, no nextval, no setval)',
    );
    await refusalOf(
      copyHousehold(exec, extract, clearanceOf(extract)),
      'a second copy',
      fixtureTexts,
      present,
    );

    console.log(
      `✓ OPS-3 3: the round trip: H extracted (${extract.tables.reduce((n, t) => n + t.rows, 0)} rows, ${extract.tables.length} tables), erased by the core, copied back byte for byte under the target's own timeouts and UTC, every other row, reference table and sequence unchanged, no membership restored; each refusal names no value, and a driver error is redacted`,
    );
  });
}

/** The refusals the extract finds on the source (H still there), each in a rolled-back savepoint. */
async function verifyExtractRefusals(
  tx: VerifyTx,
  publicId: string,
  householdId: number,
  planted: Map<string, number[]>,
  fixtureTexts: readonly string[],
): Promise<void> {
  await refusalOf(
    extractOf(tx, newId()),
    'a household the source does not hold',
    fixtureTexts,
    /source does not hold the household/,
  );
  await refusalOf(
    extractOf(tx, 'not-a-uuid'),
    'a household id that is not a UUID',
    fixtureTexts,
    /not a UUID/,
  );
  await rolledBack(async (sp) => {
    // A real row whose bigint id a JS number would round (2^53 + 1): refused, and the id not printed.
    const big = newId();
    await sp.execute(sql`
      INSERT INTO ${schema.households} (id, public_id, name) OVERRIDING SYSTEM VALUE
      VALUES (${'9007199254740993'}::bigint, ${big}, 'verify OPS-3 big id')`);
    const message = await refusalOf(
      extractOf(sp, big),
      'a household id beyond 2^53',
      fixtureTexts,
      /beyond 2\^53/,
    );
    assert.ok(!/9007199254740\d{3}/.test(message), 'OPS-3 3: the beyond-2^53 refusal prints no id');
  }, tx);

  assert.match(
    extractIssue(await extractOf(tx, SEED_HOUSEHOLD_PUBLIC_ID)) ?? '',
    /seed row/,
    'OPS-3 3: the seed household is refused',
  );
  await rolledBack(async (sp) => {
    // A seed PROFILE in an ordinary household: the profile arm of the seed check, on its own.
    await sp.execute(
      sql`UPDATE ${schema.profiles} SET household_id = ${householdId} WHERE public_id = ${SEED_PROFILE_2_PUBLIC_ID}`,
    );
    assert.match(
      extractIssue(await extractOf(sp, publicId)) ?? '',
      /seed row/,
      'OPS-3 3: a household holding a seed profile is refused',
    );
  }, tx);

  await rolledBack(async (sp) => {
    await sp.execute(
      sql`UPDATE ${schema.profiles} SET routine_config = 'null'::jsonb WHERE id = ${planted.get('profiles')![0]}`,
    );
    assert.match(
      extractIssue(await extractOf(sp, publicId)) ?? '',
      /jsonb 'null'.*profiles\.routine_config/,
      "OPS-3 3: a jsonb 'null' in a copied column is refused",
    );
  }, tx);

  await rolledBack(async (sp) => {
    await sp.execute(sql`ALTER TABLE ${schema.profiles} ADD COLUMN probe float8 DEFAULT 1`);
    assert.match(
      extractIssue(await extractOf(sp, publicId)) ?? '',
      /not on RESTORE_COLUMN_TYPES: profiles\.probe/,
      'OPS-3 3: a copied column of a type nobody reviewed is refused',
    );
  }, tx);

  await rolledBack(async (sp) => {
    // H's session on household K's workout, and H's entry on K's movement: rows outside H that are
    // not catalog (no CATALOG_KEYS entry; another household's movement).
    const other = householdScopeForScript(
      (
        await sp
          .insert(schema.households)
          .values({ publicId: newId(), name: 'verify OPS-3 K' })
          .returning({ id: schema.households.id })
      )[0].id,
    );
    const k = await populateEveryGraphTable(sp, other, `${LABEL}-k`);
    await sp.execute(
      sql`UPDATE ${schema.sessions} SET workout_id = ${k.planted.get('workouts')![0]} WHERE id = ${planted.get('sessions')![0]}`,
    );
    await sp.execute(
      sql`UPDATE ${schema.entries} SET movement_id = ${k.planted.get('movements')![0]} WHERE id = ${planted.get('entries')![0]}`,
    );
    const issue = extractIssue(await extractOf(sp, publicId)) ?? '';
    assert.match(
      issue,
      /another household's rows.*workouts \(sessions_workout_id_workouts_id_fk\)/,
      "OPS-3 3: a reference to another household's workout is refused",
    );
    assert.match(
      issue,
      /movements \(entries_movement_id_movements_id_fk\)/,
      "OPS-3 3: a reference to another household's movement is refused (only a global one is catalog)",
    );
  }, tx);

  const doctored = { ...(await extractOf(tx, publicId)) };
  assert.match(
    extractIssue({
      ...doctored,
      tables: doctored.tables.map((t) => (t.table === 'households' ? { ...t, rows: 2 } : t)),
    }) ?? '',
    /2 households rows/,
    'OPS-3 3: two households rows are refused',
  );
}

/** The refusals the copy finds on the target (H erased), each in a rolled-back savepoint. */
async function verifyCopyRefusals(
  tx: VerifyTx,
  publicId: string,
  extract: HouseholdExtract,
  globalId: number,
  fixtureTexts: readonly string[],
): Promise<void> {
  // `written`: the compare refuses after the inserts, so only the caller's rollback removes them.
  const refuses = async (
    what: string,
    pattern: RegExp,
    prepare: (sp: VerifyTx) => Promise<HouseholdExtract>,
    written = false,
  ) =>
    rolledBack(async (sp) => {
      await refusalOf(
        copyHousehold(asTx(sp), await prepare(sp), clearanceOf(extract)),
        what,
        fixtureTexts,
        pattern,
      );
      if (!written) {
        assert.equal(await householdRows(sp, publicId), 0, `OPS-3 3: ${what}: nothing written`);
      }
    }, tx);

  await refuses('an extract with a jsonb null', /jsonb 'null'/, async () => ({
    ...extract,
    jsonbNulls: [{ table: 'profiles', column: 'routine_config' }],
  }));
  await refuses('an extract with two households rows', /2 households rows/, async () => ({
    ...extract,
    tables: extract.tables.map((t) => (t.table === 'households' ? { ...t, rows: 2 } : t)),
  }));
  await refuses('a seed household', /seed row/, async () => ({ ...extract, holdsSeedId: true }));
  await refuses('a reference that is not catalog', /another household's rows/, async () => ({
    ...extract,
    unkeyed: [{ table: 'workouts', foreignKey: 'sessions_workout_id_workouts_id_fk' }],
  }));
  await refuses('an unreviewed column type', /not on RESTORE_COLUMN_TYPES/, async () => ({
    ...extract,
    untypedColumns: [{ table: 'profiles', column: 'probe' }],
  }));

  const differs = /movements rows .* name a different row/;
  await refuses('a global movement whose slug differs on the target', differs, async (sp) => {
    await sp.execute(
      sql`UPDATE ${schema.movements} SET slug = slug || '-renamed' WHERE id = ${globalId}`,
    );
    return extract;
  });
  await refuses('a global movement missing a muscle row on the target', differs, async (sp) => {
    await sp.execute(
      sql`DELETE FROM ${schema.movementMuscles} WHERE id = (SELECT min(id) FROM ${schema.movementMuscles} WHERE movement_id = ${globalId})`,
    );
    return extract;
  });
  // Each CATALOG_DEPENDENTS entry on its own: dropping either from the map turns one of these green.
  await refuses('a global movement missing an equipment row on the target', differs, async (sp) => {
    await sp.execute(
      sql`DELETE FROM ${schema.movementEquipment} WHERE id = (SELECT min(id) FROM ${schema.movementEquipment} WHERE movement_id = ${globalId})`,
    );
    return extract;
  });
  // Two codes on the source, one code holding both joined by a comma on the target: a key that
  // joins codes into one string reads them as equal; the jsonb array does not.
  await refuses(
    'a global movement whose equipment codes merged on the target',
    differs,
    async (sp) => {
      const [{ joined }] = rowsOf<{ joined: string }>(
        await sp.execute(sql`
        SELECT string_agg(equipment_code, ',' ORDER BY equipment_code) AS joined
          FROM ${schema.movementEquipment} WHERE movement_id = ${globalId}`),
      );
      assert.ok(joined.includes(','), 'OPS-3 3: the merge probe starts from two equipment codes');
      await sp.execute(sql`INSERT INTO ${schema.equipment} (code) VALUES (${joined})`);
      // An UPDATE and a DELETE, not an INSERT: a rolled-back nextval would still move the sequence.
      await sp.execute(sql`
        WITH keep AS (SELECT min(id) AS id FROM ${schema.movementEquipment} WHERE movement_id = ${globalId})
        DELETE FROM ${schema.movementEquipment}
         WHERE movement_id = ${globalId} AND id <> (SELECT id FROM keep)`);
      await sp.execute(
        sql`UPDATE ${schema.movementEquipment} SET equipment_code = ${joined} WHERE movement_id = ${globalId}`,
      );
      return extract;
    },
  );

  const entries = extract.tables.find((t) => t.table === 'entries')!;
  await refuses('a sequence below a copied id', /entries ids are above/, async (sp) => {
    await sp.execute(sql`ALTER TABLE ${schema.entries} ALTER COLUMN id RESTART WITH 1`);
    await sp.execute(sql`SELECT nextval(pg_get_serial_sequence('entries', 'id'))`);
    const [{ v }] = rowsOf<{ v: string | null }>(
      await sp.execute(
        sql`SELECT pg_sequence_last_value(pg_get_serial_sequence('entries', 'id')::regclass)::text AS v`,
      ),
    );
    assert.ok(
      v !== null && BigInt(v) < BigInt(entries.maxId!),
      'OPS-3 3: the low arm holds a used sequence below the copied maximum (not the NULL arm)',
    );
    return extract;
  });
  await refuses('a sequence never used', /entries id sequence has never been used/, async (sp) => {
    await sp.execute(sql`ALTER TABLE ${schema.entries} ALTER COLUMN id RESTART`);
    return extract;
  });

  // The compare's text arm: same rows, one value the target stores differently (numeric(8,3) pads
  // 45.0 to 45.000), so only a byte-for-byte compare sees it.
  await refuses(
    'a value the target reads differently',
    /does not match the source in: entry_set_quantities/,
    async () => {
      const t = extract.tables.find((x) => x.table === 'entry_set_quantities')!;
      const json = t.json.replace('"value_num":45.000', '"value_num":45.0');
      assert.notEqual(json, t.json, 'OPS-3 3: the fixture holds the numeric the probe rewrites');
      return {
        ...extract,
        tables: extract.tables.map((x) => (x === t ? { ...t, json } : x)),
      };
    },
    true,
  );
  // An insert that turns SQL NULL into jsonb 'null' prints the same text; the compare's own check.
  await refuses(
    "a jsonb 'null' the insert made",
    /jsonb 'null' appeared on the target in: profiles\.routine_config/,
    async (sp) => {
      await sp.execute(sql`
        CREATE FUNCTION ops3_probe_null() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.routine_config IS NULL THEN NEW.routine_config := 'null'::jsonb; END IF;
          RETURN NEW;
        END $$`);
      await sp.execute(sql`
        CREATE TRIGGER ops3_probe_null BEFORE INSERT ON ${schema.profiles}
           FOR EACH ROW EXECUTE FUNCTION ops3_probe_null()`);
      return extract;
    },
    true,
  );

  // A driver error (H's household id taken on the target) carries no value out: no bound
  // parameter, no cause, no detail.
  await rolledBack(async (sp) => {
    await sp.execute(sql`
      INSERT INTO ${schema.households} (id, public_id, name) OVERRIDING SYSTEM VALUE
      VALUES (${extract.householdId}, ${newId()}, 'verify OPS-3 collision')`);
    let thrown: unknown;
    try {
      await copyHousehold(asTx(sp), extract, clearanceOf(extract));
    } catch (e) {
      thrown = e;
    }
    const e = thrown as (Error & { cause?: unknown; params?: unknown }) | undefined;
    assert.ok(
      e instanceof Error && !(e instanceof RestoreRefusal),
      'OPS-3 3: a colliding id fails in the driver',
    );
    const shown = `${e.message}\n${e.stack ?? ''}`;
    assert.ok(
      shown.startsWith(`${RESTORE_NAME} failed`) &&
        /23505/.test(e.message) &&
        e.cause === undefined &&
        e.params === undefined &&
        !holdsUuid(shown) &&
        fixtureTexts.every((t) => !shown.includes(t)),
      'OPS-3 3: a driver error leaves the copy redacted: its SQLSTATE, no value, no params, no cause',
    );
  }, tx);
}

// ── OPS-3 PR 4b: the ledger's evidence in the copy core, and the runner ─────────────────────────

/**
 * The copy core's side of the ledger check (Tech-Debt (Beta 1) "The restore's copy runs with no
 * ledger evidence…", items 1–4 and 6), on the round trip's extract, with H erased from the target.
 */
async function verifyLedgerEvidence(
  tx: VerifyTx,
  publicId: string,
  extract: HouseholdExtract,
  fixtureTexts: readonly string[],
): Promise<void> {
  // Item 2: the ids by grain, read in SQL, are exactly each grain's table's rows of H.
  assert.deepEqual(extract.ids.household, [publicId], 'OPS-3 4b: the extract names H by its id');
  for (const grain of LEDGER_GRAINS) {
    const table = extract.tables.find((t) => t.table === LEDGER_GRAIN_TABLES[grain])!;
    assert.ok(
      extract.ids[grain].length === table.rows &&
        table.rows > 0 &&
        extract.ids[grain].every((id) => table.json.includes(`"public_id":"${id}"`)),
      `OPS-3 4b: the extract lists every ${grain} id it would bring back`,
    );
  }

  // Item 4: what JSON.stringify and console.log show is counts.
  for (const [how, shown] of [
    ['JSON.stringify', JSON.stringify(extract)],
    ['inspect', inspect(extract, { depth: 10 })],
  ] as const) {
    assert.ok(
      !holdsUuid(shown) && fixtureTexts.every((t) => !shown.includes(t)) && /entries/.test(shown),
      `OPS-3 4b: ${how} of an extract shows table counts, no id and no value`,
    );
  }

  // Item 1: no clearance, no copy.
  await rolledBack(async (sp) => {
    let thrown: unknown;
    try {
      await copyHousehold(asTx(sp), extract, undefined as never);
    } catch (e) {
      thrown = e;
    }
    assert.ok(
      thrown instanceof CorrectionRefusal &&
        /no clearance from the ledger check/.test(thrown.message),
      'OPS-3 4b: the copy refuses without a clearance from the ledger check',
    );
    assert.equal(await householdRows(sp, publicId), 0, 'OPS-3 4b: no clearance: nothing written');
  }, tx);

  // Item 6: a clearance for fewer ids, or another source, does not cover this extract.
  const refusesWith = (what: string, pattern: RegExp, clearance: ReturnType<typeof clearRestore>) =>
    rolledBack(async (sp) => {
      await refusalOf(copyHousehold(asTx(sp), extract, clearance), what, fixtureTexts, pattern);
      assert.equal(await householdRows(sp, publicId), 0, `OPS-3 4b: ${what}: nothing written`);
    }, tx);
  await refusesWith(
    'a clearance checked with no athlete ids',
    /other athlete ids than the extract holds/,
    clearRestore(ledgerFor(publicId), {
      household: publicId,
      extract: { ...extract.ids, athlete: [] },
      source: SOURCE_LABEL,
    }),
  );
  const other = 'ep-verify-other-000002';
  await refusesWith(
    'a clearance checked for another source',
    /checked for another source/,
    clearRestore(ledgerFor(publicId, other), {
      household: publicId,
      extract: extract.ids,
      source: other,
    }),
  );

  // Codex P1-2 (#1008): the clearance is checked against the rows WRITTEN, not only the extract's
  // own `ids`. An extract whose `ids` leave out an athlete its tables hold clears a ledger that never
  // saw that athlete; the copy must refuse after the inserts, reading the target in SQL.
  const shortIds = { ...extract.ids, athlete: extract.ids.athlete.slice(1) };
  assert.ok(extract.ids.athlete.length > 0, 'OPS-3 4b: the fixture holds an athlete');
  await rolledBack(async (sp) => {
    await refusalOf(
      copyHousehold(
        asTx(sp),
        { ...extract, ids: shortIds },
        clearRestore(ledgerFor(publicId), {
          household: publicId,
          extract: shortIds,
          source: SOURCE_LABEL,
        }),
      ),
      'an extract whose ids leave out a row its tables hold',
      fixtureTexts,
      /the rows written hold other athlete ids than the ledger cleared/,
    );
  }, tx);

  // Item 3: the source is read in one snapshot, read-only; and its label is an endpoint label.
  await refusalOf(
    readOnly(tx, (sp) => extractHousehold(asTx(sp), publicId, 'not a label')),
    'an extract given a source that is not an endpoint label',
    fixtureTexts,
    /not an endpoint label/,
  );
  await rolledBack(async (sp) => {
    await refusalOf(
      extractHousehold(asTx(sp), publicId, SOURCE_LABEL),
      'an extract in a writable transaction',
      fixtureTexts,
      /not read-only/,
    );
  }, tx);
  console.log(
    "✓ OPS-3 4b: the copy core takes the ledger check's clearance for exactly its extract (household, source, every grain's ids, read in SQL), refuses none or another; the source is read-only REPEATABLE READ; an extract prints counts only",
  );
}

/** Rehearsal URLs: the target is the pin's rehearsal host, the source a held branch's. */
function rehearsalUrls(database: string) {
  const at = (host: string) =>
    `postgres://verify:pw-verify-secret@${host}/${database}?sslmode=require`;
  return { target: at(REHEARSAL_DB_HOST), source: at(`${SOURCE_LABEL}.invalid`) };
}

/**
 * The two sides on one PGlite. The source is the proof's snapshot, which holds H; the target is a
 * savepoint in which H is first erased (as production is after the deletion), committed only when
 * the runner's callback returns. `erase: false` is a target that already holds H. `before` runs on the
 * target after the erasure and before the runner's callback (a journal row, a trigger).
 */
function rehearsalSides(
  tx: VerifyTx,
  H: HouseholdScope,
  erase: boolean,
  before?: (sp: VerifyTx) => Promise<unknown>,
): RestoreSides {
  return {
    readSource: (fn) => readOnly(tx, (sp) => fn(asTx(sp))),
    writeTarget: (fn) =>
      tx.transaction(async (sp) => {
        if (erase) {
          await eraseHousehold(asTx(sp), asOwner(H, 'OPS-3 4b: H'), {
            apply: true,
            grain: HOUSEHOLD_GRAIN,
          });
        }
        await before?.(sp);
        return fn(asTx(sp));
      }),
  };
}

/** A journal row the checkout does not have: the schema changed under the run. */
const foreignJournalRow = (sp: VerifyTx, hash: string) =>
  sp.execute(sql`
    INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES (${hash}, 9999999999999)`);

/** Sides that fail the proof if the runner opens either: a gate must refuse first. */
const unopened: RestoreSides = {
  readSource: () => assert.fail('OPS-3 4b: a gate refusal opened the source'),
  writeTarget: () => assert.fail('OPS-3 4b: a gate refusal opened the target'),
};

/** `sides` with a target that fails the proof if opened: a refusal on the source side came first. */
const targetUnopened = (sides: RestoreSides): RestoreSides => ({
  ...sides,
  writeTarget: () => assert.fail('OPS-3 4b: a source-side refusal opened the target'),
});

/**
 * The runner (`restore/run.ts`) end to end on PGlite: the gates, the ledger's refusal before a
 * reversal, a dry run that leaves nothing, `--apply`, the re-run's "already present", a journal
 * mismatch; and nothing it prints holds a value.
 */
async function verifyRunner(): Promise<void> {
  await inSnapshot(async (tx) => {
    const publicId = newId();
    const [{ id: householdId }] = await tx
      .insert(schema.households)
      .values({ publicId, name: 'verify OPS-3 runner H' })
      .returning({ id: schema.households.id });
    const H = householdScopeForScript(householdId);
    await populateEveryGraphTable(tx, H, `${LABEL} runner`);
    const [{ name: database }] = rowsOf<{ name: string }>(
      await tx.execute(sql`SELECT current_database() AS name`),
    );
    const urls = rehearsalUrls(database);
    assert.equal(
      endpointLabelOf(urls.source),
      SOURCE_LABEL,
      'OPS-3 4b: the label is the first DNS label',
    );
    const fixtureTexts = [publicId, `${LABEL} runner`, 'verify OPS-3 runner H', 'pw-verify-secret'];
    const printed: string[] = [];
    const inputs = (over: Partial<RestoreInputs> = {}): RestoreInputs => ({
      householdPublicId: publicId,
      sourceUrl: urls.source,
      targetUrl: urls.target,
      ledgerText: ledgerFor(publicId),
      apply: false,
      ...over,
    });
    const refused = async (what: string, pattern: RegExp, run: Promise<unknown>) => {
      let thrown: unknown;
      try {
        await run;
      } catch (e) {
        thrown = e;
      }
      const line = failureLine(thrown);
      printed.push(line);
      assert.ok(
        thrown instanceof CorrectionRefusal && pattern.test(thrown.message),
        `OPS-3 4b: ${what} refuses (got: ${thrown === undefined ? 'no error' : line})`,
      );
    };
    const log = (line: string) => printed.push(line);
    const ownBefore = await graphText(tx, H, 'own');

    // The gates refuse before either side is opened.
    await refused(
      'a target that is not production by the pin, in a dry run',
      /target: .*pinned host/,
      restoreHousehold(
        inputs({ targetUrl: urls.target.replace(REHEARSAL_DB_HOST, 'ep-other-000003.invalid') }),
        unopened,
        log,
      ),
    );
    await refused(
      'the source on the same endpoint as the target',
      /same endpoint/,
      restoreHousehold(inputs({ sourceUrl: urls.target }), unopened, log),
    );
    await refused(
      'a pooled source host',
      /pooled host/,
      restoreHousehold(
        inputs({ sourceUrl: urls.source.replace('.invalid', '-pooler.invalid') }),
        unopened,
        log,
      ),
    );

    // Each side's connected database is the one its URL names (db-safety lens, #1008).
    const otherDb = rehearsalUrls(`${database}_other`);
    await refused(
      'a source connected to another database than its URL names',
      /^source: the connected database is not the one the URL names/,
      restoreHousehold(
        inputs({ sourceUrl: otherDb.source }),
        targetUnopened(rehearsalSides(tx, H, true)),
        log,
      ),
    );
    await refused(
      'a target connected to another database than its URL names',
      /^target: the connected database is not the one the URL names/,
      restoreHousehold(inputs({ targetUrl: otherDb.target }), rehearsalSides(tx, H, true), log),
    );

    // A source journal row the checkout does not have refuses before the target is opened.
    await refused(
      'a source whose migration journal differs',
      /^source: the database has/,
      restoreHousehold(
        inputs(),
        targetUnopened({
          ...rehearsalSides(tx, H, true),
          readSource: async (fn) => {
            let out: unknown;
            await rolledBack(async (sp) => {
              await foreignJournalRow(sp, 'verify-ops-3-source');
              await sp.execute(sql`SET LOCAL transaction_read_only = on`);
              out = await fn(asTx(sp));
            }, tx);
            return out as never;
          },
        }),
        log,
      ),
    );

    // Before the reversal is written, the ledger refuses (the drill's step 3), before the target.
    await refused(
      'a restore whose ledger line is still removed',
      /the household's line is removed, not reversing/,
      restoreHousehold(
        inputs({ ledgerText: ledgerFor(publicId).replace('reversing', 'removed') }),
        targetUnopened(rehearsalSides(tx, H, true)),
        log,
      ),
    );

    // A journal row the checkout does not have refuses on the target.
    await refused(
      'a target whose migration journal differs',
      /^target: the database has/,
      restoreHousehold(
        inputs(),
        rehearsalSides(tx, H, true, (sp) => foreignJournalRow(sp, 'verify-ops-3')),
        log,
      ),
    );

    // The schema changes under the copy (migrate.yml applies on a push to main): the journal is
    // read again after the copy, inside the same transaction.
    await refused(
      'a target whose journal changes during the copy',
      /^after the copy, target: the database has/,
      restoreHousehold(
        inputs(),
        rehearsalSides(tx, H, true, async (sp) => {
          await sp.execute(sql`
            CREATE FUNCTION ops3_probe_journal() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
              INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
              VALUES ('verify-ops-3-mid-copy', 9999999999999);
              RETURN NULL;
            END $$`);
          await sp.execute(sql`
            CREATE TRIGGER ops3_probe_journal AFTER INSERT ON ${schema.households}
               FOR EACH ROW EXECUTE FUNCTION ops3_probe_journal()`);
        }),
        log,
      ),
    );

    // The dry run: the whole copy and compare, then nothing is left.
    const dry = await restoreHousehold(inputs(), rehearsalSides(tx, H, true), log);
    assert.ok(
      !dry.committed &&
        dry.report.tables.length === COPIED_TABLES.size &&
        dry.report.tables.every((t) => t.match),
      'OPS-3 4b: a dry run copies and compares every table, and does not commit',
    );
    assert.deepEqual(
      await graphText(tx, H, 'own'),
      ownBefore,
      'OPS-3 4b: a dry run leaves nothing behind',
    );

    // --apply commits the copy: H's rows as before, no membership.
    const applied = await restoreHousehold(
      inputs({ apply: true }),
      rehearsalSides(tx, H, true),
      log,
    );
    assert.ok(applied.committed, 'OPS-3 4b: --apply commits');
    const [copiedBefore, skippedBefore] = splitBySkip(ownBefore);
    const [copiedAfter, skippedAfter] = splitBySkip(await graphText(tx, H, 'own'));
    assertSkippedNotRestored(skippedBefore, skippedAfter, 'OPS-3 4b: --apply');
    assert.deepEqual(
      copiedAfter,
      copiedBefore,
      "OPS-3 4b: --apply puts H's rows back byte for byte",
    );

    // The re-run the runbook requires before the line is marked reversed.
    await refused(
      'the re-run after --apply',
      /already holds the household/,
      restoreHousehold(inputs(), rehearsalSides(tx, H, false), log),
    );

    const all = printed.join('\n');
    assert.ok(
      printed.length > 0 && !holdsUuid(all) && fixtureTexts.every((t) => !all.includes(t)),
      'OPS-3 4b: nothing the runner prints holds an id, a value or a password',
    );
  });
  console.log(
    "✓ OPS-3 4b: the runner refuses a target off the pin, one endpoint, a pooled host, a connected database the URL does not name (each side), a source journal mismatch and a ledger line not reversing before the target is opened, a target journal mismatch before the copy and one that changes during it; a dry run leaves nothing; --apply restores H with no membership; the re-run refuses 'already present'; nothing printed holds a value",
  );
}
