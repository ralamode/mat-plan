import assert from 'node:assert/strict';

import { newId, SEED_HOUSEHOLD_PUBLIC_ID, uuidSchema } from '@mat-plan/shared';
import { eq, sql, type SQL } from 'drizzle-orm';

import { schema } from '../../src/client';
import { eraseHousehold, HOUSEHOLD_GRAIN } from '../../src/erasure/erase';
import { graphTableName, HOUSEHOLD_GRAPH, REFERENCE_TABLES } from '../../src/erasure/graph';
import { type HouseholdScope } from '../../src/scope';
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
import { CATALOG_KEYS, COPIED_TABLES, RESTORE_COLUMN_TYPES, RESTORE_PLAN } from '../restore/plan';
import { populateEveryGraphTable } from './erasure';
import { asOwner, asTx, rolledBack, rowsOf, type VerifyContext, type VerifyTx } from './harness';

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
 * - each refusal this module owns, in a rolled-back savepoint, with no value in its message.
 *
 * Mutation 850 (the copy skips a table) turns the round trip red.
 */
export async function verifyRestore(_ctx: VerifyContext): Promise<void> {
  await verifyClassification();
  await verifyRoundTrip();
}

const GRAPH_NAMES = HOUSEHOLD_GRAPH.map((g) => graphTableName(g.table));
const REFERENCE_NAMES = new Set(REFERENCE_TABLES.map(graphTableName));
const sorted = (xs: Iterable<string>) => [...xs].sort();
/** Whether any word of `text` is a UUID, by the one validator (`@mat-plan/shared`'s `uuidSchema`). */
const holdsUuid = (text: string) =>
  text.split(/[^0-9a-fA-F-]+/).some((w) => uuidSchema.safeParse(w).success);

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
    assert.ok(
      fks.every((fk) => REFERENCE_NAMES.has(fk.to) || GRAPH_NAMES.includes(fk.to)),
      'OPS-3 3: every foreign key from a copied table lands in the graph or the reference tables',
    );
    for (const [table, keys] of Object.entries(CATALOG_KEYS)) {
      const have = rowsOf<{ c: string }>(
        await tx.execute(sql`
          SELECT column_name AS c FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = ${table}`),
      ).map((r) => r.c);
      assert.ok(
        have.length > 0 && keys.every((k) => have.includes(k)),
        `OPS-3 3: CATALOG_KEYS.${table} names columns its table has`,
      );
    }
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

/** The refusal `p` throws, as a `RestoreRefusal`, asserted to carry no id and no fixture text. */
async function refusalOf(p: Promise<unknown>, what: string, fixtureTexts: readonly string[]) {
  let thrown: unknown;
  try {
    await p;
  } catch (e) {
    thrown = e;
  }
  assert.ok(thrown instanceof RestoreRefusal, `OPS-3 3: ${what} refuses with a RestoreRefusal`);
  const message = (thrown as Error).message;
  assert.ok(
    message.endsWith('nothing restored') &&
      !holdsUuid(message) &&
      fixtureTexts.every((t) => !message.includes(t)),
    `OPS-3 3: ${what}: the refusal names no value and says nothing was restored`,
  );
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

const LABEL = 'ops-3-copy';
const ODD_TEXT = `it's a "quote", a back\\slash,\na newline and 🤼`;
const MICROS = '2026-11-10 12:34:56.123456+00';

async function verifyRoundTrip(): Promise<void> {
  await rolledBack(async (tx) => {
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
    // and an entry on a global movement (a row outside the household, recognised by CATALOG_KEYS).
    await tx.execute(
      sql`UPDATE ${schema.entries} SET deleted_at = ${MICROS}::timestamptz, prescribed_snapshot = '' WHERE id = ${one('entries')}`,
    );
    await tx.execute(
      sql`UPDATE ${schema.profiles} SET updated_at = ${MICROS}::timestamptz, routine_config = '{"v": 1, "nested": {"a": [1, "x", null]}}'::jsonb WHERE id = ${one('profiles')}`,
    );
    await tx.execute(
      sql`UPDATE ${schema.workouts} SET description = ${ODD_TEXT} WHERE id = ${one('workouts')}`,
    );
    const [global] = rowsOf<{ id: string }>(
      await tx.execute(
        sql`SELECT id::text AS id FROM ${schema.movements} WHERE household_id IS NULL AND deleted_at IS NULL ORDER BY id LIMIT 1`,
      ),
    );
    assert.ok(global, 'OPS-3 3: a global movement exists to reference');
    await tx.execute(sql`
      INSERT INTO ${schema.entries} (public_id, client_id, profile_id, activity_date, kind, unit,
                                     movement_name, activity_type_id, movement_id)
      SELECT ${newId()}, ${newId()}, profile_id, activity_date, kind, unit, 'global probe',
             activity_type_id, ${Number(global.id)}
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

    // The extract, under a session that is not UTC: it sets UTC itself.
    await tx.execute(sql`SELECT set_config('TimeZone', 'America/New_York', true)`);
    const extract = await extractHousehold(exec, publicId);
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
    assert.deepEqual(
      extract.outside.map((o) => o.table).filter((t) => t === 'movements'),
      ['movements'],
      'OPS-3 3: the extract records the global movement H references, to be checked on the target',
    );
    assert.equal(extractIssue(extract), null, 'OPS-3 3: the extract of H has no issue');
    assert.deepEqual(
      extract.members.reduce((n, m) => n + m.n, 0),
      Number(ownBefore.household_members.split(':')[0]),
      "OPS-3 3: the extract counts H's memberships, which the copy skips",
    );

    await verifyExtractRefusals(tx, publicId, extract, planted, fixtureTexts);

    // H, live and then hidden, is already on the target.
    await refusalOf(copyHousehold(exec, extract), 'H live on the target', fixtureTexts);
    await rolledBack(async (sp) => {
      await sp.execute(
        sql`UPDATE ${schema.households} SET deleted_at = now() WHERE id = ${householdId}`,
      );
      await refusalOf(copyHousehold(asTx(sp), extract), 'H hidden on the target', fixtureTexts);
    }, tx);

    const sequencesBefore = await sequences(tx);
    await eraseHousehold(exec, asOwner(H, 'OPS-3 3: H'), { apply: true, grain: HOUSEHOLD_GRAIN });
    assert.equal(await householdRows(tx, publicId), 0, 'OPS-3 3: the erasure core removed H');

    await verifyCopyRefusals(tx, publicId, extract, fixtureTexts);

    let report: Awaited<ReturnType<typeof copyHousehold>> | undefined;
    await assert.doesNotReject(async () => {
      report = await copyHousehold(exec, extract);
    }, 'OPS-3 3: the round trip copies H back and every copied table matches the source');
    assert.ok(
      report!.tables.length === COPIED_TABLES.size && report!.tables.every((t) => t.match),
      'OPS-3 3: the copy reports every copied table, each a match',
    );
    const ownAfter = await graphText(tx, H, 'own');
    const { household_members: membersBefore, ...copiedBefore } = ownBefore;
    const { household_members: membersAfter, ...copiedAfter } = ownAfter;
    assert.deepEqual(
      copiedAfter,
      copiedBefore,
      "OPS-3 3: H's rows read byte for byte as before the erasure, in every copied table",
    );
    assert.ok(
      Number(membersBefore.split(':')[0]) > 0 && membersAfter === '0:',
      'OPS-3 3: no membership is restored (access is bound after verification)',
    );
    assert.ok(
      copiedAfter.entries.includes('"deleted_at":"2026-11-10T12:34:56.123456+00:00"') &&
        copiedAfter.profiles.includes('"updated_at":"2026-11-10T12:34:56.123456+00:00"'),
      'OPS-3 3: a hidden row keeps its deleted_at, and microseconds survive',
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
    await refusalOf(copyHousehold(exec, extract), 'a second copy', fixtureTexts);

    console.log(
      `✓ OPS-3 3: the round trip: H extracted (${extract.tables.reduce((n, t) => n + t.rows, 0)} rows, ${extract.tables.length} tables), erased by the core, copied back byte for byte, every other row, reference table and sequence unchanged, no membership restored; each refusal names no value`,
    );
  });
}

/** The refusals the extract finds on the source (H still there), each in a rolled-back savepoint. */
async function verifyExtractRefusals(
  tx: VerifyTx,
  publicId: string,
  extract: HouseholdExtract,
  planted: Map<string, number[]>,
  fixtureTexts: readonly string[],
): Promise<void> {
  await refusalOf(
    extractHousehold(asTx(tx), newId()),
    'a household the source does not hold',
    fixtureTexts,
  );
  await refusalOf(
    extractHousehold(asTx(tx), 'not-a-uuid'),
    'a household id that is not a UUID',
    fixtureTexts,
  );

  assert.match(
    extractIssue(await extractHousehold(asTx(tx), SEED_HOUSEHOLD_PUBLIC_ID)) ?? '',
    /seed row/,
    'OPS-3 3: the seed household is refused',
  );

  await rolledBack(async (sp) => {
    await sp.execute(
      sql`UPDATE ${schema.profiles} SET routine_config = 'null'::jsonb WHERE id = ${planted.get('profiles')![0]}`,
    );
    assert.match(
      extractIssue(await extractHousehold(asTx(sp), publicId)) ?? '',
      /jsonb 'null'.*profiles\.routine_config/,
      "OPS-3 3: a jsonb 'null' in a copied column is refused",
    );
  }, tx);

  await rolledBack(async (sp) => {
    // H's session on another household's workout: a row outside H in a table with no CATALOG_KEYS.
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
    assert.match(
      extractIssue(await extractHousehold(asTx(sp), publicId)) ?? '',
      /no CATALOG_KEYS entry: workouts \(sessions_workout_id_workouts_id_fk\)/,
      "OPS-3 3: a reference to another household's workout is refused",
    );
  }, tx);

  const doctored: HouseholdExtract[] = [
    {
      ...extract,
      tables: extract.tables.map((t) => (t.table === 'households' ? { ...t, rows: 2 } : t)),
    },
    { ...extract, untypedColumns: [{ table: 'entries', column: 'probe' }] },
  ];
  assert.match(
    extractIssue(doctored[0]) ?? '',
    /2 households rows/,
    'OPS-3 3: two households rows are refused',
  );
  assert.match(
    extractIssue(doctored[1]) ?? '',
    /not on RESTORE_COLUMN_TYPES: entries\.probe/,
    'OPS-3 3: a column type nobody reviewed is refused',
  );
}

/** The refusals the copy finds on the target (H erased), each in a rolled-back savepoint. */
async function verifyCopyRefusals(
  tx: VerifyTx,
  publicId: string,
  extract: HouseholdExtract,
  fixtureTexts: readonly string[],
): Promise<void> {
  const refuses = async (
    what: string,
    pattern: RegExp,
    prepare: (sp: VerifyTx) => Promise<HouseholdExtract>,
  ) =>
    rolledBack(async (sp) => {
      const message = await refusalOf(
        copyHousehold(asTx(sp), await prepare(sp)),
        what,
        fixtureTexts,
      );
      assert.match(message, pattern, `OPS-3 3: ${what}: refused for that reason`);
      assert.equal(await householdRows(sp, publicId), 0, `OPS-3 3: ${what}: nothing written`);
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
  await refuses('a reference with no CATALOG_KEYS entry', /no CATALOG_KEYS entry/, async () => ({
    ...extract,
    unkeyed: [{ table: 'workouts', foreignKey: 'sessions_workout_id_workouts_id_fk' }],
  }));

  await refuses(
    'a global movement that names a different row on the target',
    /movements rows .* name a different row/,
    async (sp) => {
      const outside = extract.outside.find((o) => o.table === 'movements')!;
      const [ref] = JSON.parse(outside.json) as string[][];
      await sp.execute(
        sql`UPDATE ${schema.movements} SET slug = slug || '-renamed' WHERE id = ${Number(ref[0])}`,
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
}
