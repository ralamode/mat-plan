import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import {
  addDays,
  AUDIENCE_STATEMENT_VERSIONS,
  type AudienceStatementVersion,
  DEFAULT_TRACKING_TYPE,
  GATE_COLORS,
  HOUSEHOLD_ROLE,
  localWeekday,
  MAX_SETS_PER_MOVEMENT,
  MAX_STORABLE_QUANTITY,
  MAX_WORKOUT_ITEMS,
  MOVE_REASON,
  MOVE_REASONS,
  type MoveReason,
  FREE_TEXT_NOTE_MAX,
  MOVEMENT_SEED_ROWS,
  newId,
  PROFILE_KIND,
  PROGRAM_BLOCK_KIND,
  PROGRAM_BLOCK_KINDS,
  PROGRAM_NAME_MAX,
  PROGRAM_READ_KIND,
  SLOT_LABEL_MAX,
  STARTER_SLUG,
  STARTER_SLUGS,
  type StarterSlug,
  TARGET_REPS_MAX,
  TRACKING_TYPE_FIELDS,
  UNIT_DIMENSION_BY_CODE,
  unitsForTrackingType,
  WEEKDAYS,
  WORKOUT_NAME_MAX,
  LEGACY_PROGRAM_FIXTURE,
  SEED_ACTIVITY_TYPE_KEYS,
  SEED_HOUSEHOLD_PUBLIC_ID,
  QUANTITY_SLOT,
  SESSION_TYPE,
  SESSION_TYPES,
  TRACKING_TYPE,
  TRACKING_TYPES,
  UNIT_DIMENSION,
  type ValueOrigin,
  VALUE_ORIGINS,
} from '@mat-plan/shared';
import {
  and,
  eq,
  inArray,
  isNull,
  ne,
  notExists,
  notInArray,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';

import { schema } from '../../src/client';
import {
  assignmentsAcrossHouseholds,
  crossHouseholdWorkoutCopies,
  entriesOnForeignPrescriptions,
  sessionsOnForeignWorkouts,
} from '../../src/erasure/preflight';
import {
  SEED_PROGRAM_COUNTS,
  SEED_PROGRAM_CLIENT_IDS,
} from '../../src/writers/program/seed-fixtures';
import {
  assignmentCurrentAsOf,
  assignmentDueOn,
  assignmentOnDay,
} from '../../src/queries/program-assignments';
import { programDayRows } from '../../src/queries/program-day';
import {
  ADMISSION_JOIN_SHAPE_CHECK,
  ADMISSION_LIVE_CREATE_EMAIL_UNIQUE_INDEX,
  ADMISSION_LIVE_JOIN_UNIQUE_INDEX,
  ADMISSION_PUBLIC_ID_UNIQUE_INDEX,
  ADMISSION_USED_CLIENT_ID_UNIQUE_INDEX,
  ASSIGNMENT_OPEN_UNIQUE_INDEX,
  ASSIGNMENT_ORDER_UNIQUE_INDEX,
  ASSIGNMENT_START_UNIQUE_INDEX,
  ENTRY_PRESCRIPTION_SET_UNIQUE_INDEX,
  HOUSEHOLD_MEMBER_AUDIENCE_STATEMENT_PAIR_CHECK,
  HOUSEHOLD_MEMBER_AUDIENCE_STATEMENT_VERSION_CHECK,
  PROGRAM_BLOCK_STARTER_SLUG_CHECK,
  PROGRAM_BLOCK_STARTER_UNIQUE_INDEX,
  PRESCRIPTION_QUANTITY_SLOT_UNIQUE_INDEX,
  PRESCRIPTION_WORKOUT_CLIENT_ID_UNIQUE_INDEX,
  PRESCRIPTION_WORKOUT_SLOT_UNIQUE_INDEX,
  SESSION_WORKOUT_DAY_UNIQUE_INDEX,
  SUPERSET_PRESCRIPTION_GROUP_UNIQUE_INDEX,
  WORKOUT_MOVES_CHANGE_ID_UNIQUE_INDEX,
  WORKOUT_MOVES_OCCURRENCE_UNIQUE_INDEX,
  WEEKDAY_EFFECTIVE_FROM_NOT_NULL_CHECK,
} from '../../src/schema';
import { ATHLETE_GRAPH, ATHLETE_GRAPH_TABLES } from '../../src/erasure/graph';
import { seed } from '../../src/seed';
import { findOrCreateTypedMovement } from '../../src/writers/movement-catalog';
import {
  insertMovementOwnedBy,
  insertProgramBlockOwnedBy,
  insertWorkoutOwnedBy,
  inHousehold,
  movementInHousehold,
  movementIsGlobal,
  programBlockByClientId,
  programBlockInHousehold,
} from '../../src/writers/ownership';
import {
  asDb,
  asTx,
  assertCheckCoversConst,
  columnCatalogShape,
  constraintDef,
  db,
  expectRejectedBy,
  idsOf,
  plantLegacyGlobals,
  rolledBack,
  rowsOf,
  type VerifyContext,
  type VerifyTx,
} from './harness';
import { type AcceptingProof, accepts, indexIsGone, knownRows } from './last-deploy';
import { joinAdmissionValues } from './test-database';
import { legacyStrengthFixture } from './legacy-strength-fixture';

/**
 * `db:verify` proofs for the FAM-1 SCHEMA chain.
 *
 * **Owner: lane A** (`docs/plans/fam-1-family-program.md` §5 → "Lane A · the schema chain"). Only
 * lane A edits this file. Its steps add the proofs here, each in the PR that creates the object it
 * proves (§3 → "Proofs (`db:verify`), in the step that creates each object"):
 *
 * - step 3 ✅: the §3 migration's CHECKs against their shared consts, every built-in item typed (by
 *   the migration's own statement, and a second run changes nothing), `(primary, count)` storable,
 *   the typed resolver never retypes. `DAY_ROLES` unchanged is already pinned twice in `verify.ts`
 *   (`sessions_day_role_check`, `prescriptions_day_role_check`), against the const that now spreads
 *   `LEGACY_SESSION_TYPES`;
 * - step 4a-i ✅: blocks, slots, identity, the "flagged" audits and the program tables' erasure order
 *   (ADR 0007 Amendment 2 §10), `assertCheckCoversIntConst`, the length CHECKs pinned to their consts;
 * - step 4a-ii ✅: the append arbiters, the row arbiter, the recreated superset-order index under a
 *   purge, the one-way CHECKs, and the two cross-household audits (ADR 0007 A2 §6, A3);
 * - step 4b: the XOR both ways, slot keys, quantity keys, the scoped `client_id`;
 * - step 5b ✅: the legacy reads are byte-identical with a newer template block present;
 * - step 5: assignments and erasure.
 *
 * What a module can rely on when it runs, and the helpers to import, are in `./harness` →
 * `VerifyContext`: the modules run LAST, on a database that already holds every fixture `verify.ts`
 * wrote. Every proof here that writes runs inside {@link rolledBack}, so this module leaves nothing
 * behind for a later module to count.
 */
export async function verifySchema(ctx: VerifyContext): Promise<void> {
  await verifyStep3(ctx);
  await verifyStep4ai(ctx);
  await verifyStep5b(ctx);
  await verifyStep4aii(ctx);
  await verifyStep4b(ctx);
  await verifyStep5(ctx);
  await verifyTechDebtChecks(ctx);
  await verifyStep1();
  await verifyChunk1a(ctx);
  await verifyChunk1d();
  await verifyJoinInvites();
  await verifyChunk1b(ctx);
  await verifyChunk1c(ctx);
  await verifyA13m();
  await verifyChunk1e();
  await verifyChunk1f(ctx);
}

// The marker the migration puts on the line above its typing statement.
const TYPING_MARKER = '-- fam-1-3:typing';

/**
 * The migration's own typing statement, read verbatim from its file (the 0012 pre-check precedent in
 * `verify.ts`): re-typing it here would prove a lookalike of the migration, not the migration.
 */
function migrationTypingStatement(): string {
  const file = readFileSync(
    new URL('../../migrations/0022_fam1_3_tracking_types.sql', import.meta.url),
    'utf8',
  );
  const lines = file.split('\n');
  const at = lines.findIndex((l) => l.startsWith(TYPING_MARKER));
  assert.ok(at >= 0, 'FAM-1 3: migration 0022 carries the typing marker');
  const statement = lines[at + 1].replace(/;--> statement-breakpoint$/, '');
  assert.match(
    statement,
    /^UPDATE "movements"/,
    'FAM-1 3: the line after the marker is the UPDATE',
  );
  return statement;
}

/** The seeded built-ins' types, as the const declares them, keyed by slug. */
const SEEDED_TYPE_BY_SLUG = new Map(MOVEMENT_SEED_ROWS.map((r) => [r.slug, r.trackingType]));

async function globalTypesBySlug(tx: VerifyTx | typeof db): Promise<Map<string, string>> {
  const rows = await tx
    .select({ slug: schema.movements.slug, trackingType: schema.movements.trackingType })
    .from(schema.movements)
    .where(
      and(movementIsGlobal(), inArray(schema.movements.slug, [...SEEDED_TYPE_BY_SLUG.keys()])),
    );
  return new Map(rows.map((r) => [r.slug, r.trackingType]));
}

async function verifyStep3({ A_SCOPE }: VerifyContext): Promise<void> {
  // ── (a) the column and its CHECK ─────────────────────────────────────────────────────────────────
  assert.deepEqual(
    await columnCatalogShape('movements', 'tracking_type'),
    { data_type: 'text', is_nullable: 'NO', column_default: "'weight_reps'::text" },
    'FAM-1 3: movements.tracking_type is text NOT NULL DEFAULT weight_reps',
  );
  await assertCheckCoversConst('movements_tracking_type_check', TRACKING_TYPES);
  await rolledBack(async (tx) => {
    await expectRejectedBy(
      'movements_tracking_type_check',
      () =>
        tx.insert(schema.movements).values({
          publicId: newId(),
          slug: 'fam-1-3_probe_bad_type',
          name: 'FAM-1 3 probe',
          pattern: 'core',
          trackingType: 'sets_of_anything',
        }),
      tx,
    );
  });
  console.log(
    '✓ FAM-1 3: movements.tracking_type is NOT NULL, defaults to weight_reps, and its CHECK is TRACKING_TYPES exactly',
  );

  // ── (b) sessions admit 'workout', and the CHECK is SESSION_TYPES exactly ─────────────────────────
  // Not pinned anywhere before this step: `verify.ts` pinned only the day_role CHECK.
  await assertCheckCoversConst('sessions_session_type_check', SESSION_TYPES);
  await rolledBack(async (tx) => {
    const [profile] = await tx.select({ id: schema.profiles.id }).from(schema.profiles).limit(1);
    assert.ok(profile, 'FAM-1 3: a profile exists to hang a probe session on');
    await tx.insert(schema.sessions).values({
      publicId: newId(),
      clientId: newId(),
      profileId: profile.id,
      activityDate: '2026-11-15',
      sessionType: SESSION_TYPE.workout,
    });
    await expectRejectedBy(
      'sessions_session_type_check',
      () =>
        tx.insert(schema.sessions).values({
          publicId: newId(),
          clientId: newId(),
          profileId: profile.id,
          activityDate: '2026-11-15',
          sessionType: 'my workout',
        }),
      tx,
    );
  });
  console.log(
    "✓ FAM-1 3: a 'workout' session inserts; sessions_session_type_check is SESSION_TYPES exactly",
  );

  // ── (c) CAT-3 F1-i: no seed writes a built-in any more, so there is none to type ────────────────
  // It was "every built-in is typed as its seed row says (the fresh-seed path)". The typing is proved
  // below on built-ins planted inside each proof's own transaction, the shape production held.
  assert.deepEqual(
    Object.fromEntries(await globalTypesBySlug(db)),
    {},
    'FAM-1 3: a fixtures database holds no built-in (CAT-3 F1-i), so the typing is proved on planted rows',
  );
  console.log('✓ FAM-1 3: a fixtures database holds no built-in to type (CAT-3 F1-i)');

  // ── (d) the migration's typing, run as written, on rows that hold the default (the prod path) ────
  // Every gate migrates an EMPTY movements table, so this is the only place the UPDATE meets rows
  // before production. A household's own row with a slug the typing RETYPES must survive it.
  const typing = migrationTypingStatement();
  const PINNED = '2000-01-01T00:00:00Z';
  const notAtDefault = [...SEEDED_TYPE_BY_SLUG].filter(([, t]) => t !== DEFAULT_TRACKING_TYPE);
  assert.ok(notAtDefault.length > 0, 'FAM-1 3: the typing retypes at least one built-in');
  const [ownSlug] = notAtDefault[0];
  // Only the seeded slugs: any other global row (verify.ts's simulations have left some behind) would
  // be refused by the hand-re-added global-row CHECK on any update (harness → "two constraints are
  // not as the migrations left them"). The typing touches only these slugs, so nothing else can move.
  const seededSlug = inArray(schema.movements.slug, [...SEEDED_TYPE_BY_SLUG.keys()]);
  await rolledBack(async (tx) => {
    // CAT-3 F1-i: the built-ins, planted as production held them; no seed writes them any more.
    await plantLegacyGlobals(tx);
    await tx
      .update(schema.movements)
      .set({ trackingType: DEFAULT_TRACKING_TYPE })
      .where(and(movementIsGlobal(), seededSlug));
    await insertMovementOwnedBy(asTx(tx), A_SCOPE, {
      publicId: newId(),
      slug: ownSlug,
      name: 'FAM-1 3 probe: own row with a seeded slug',
      isBodyweight: true,
    });

    // The reset took: every built-in is at the default before the typing runs, so what follows
    // measures the migration, not a leftover type.
    assert.deepEqual(
      [...new Set((await globalTypesBySlug(tx)).values())],
      [DEFAULT_TRACKING_TYPE],
      'FAM-1 3: every built-in is at the default before the typing runs',
    );
    await tx.execute(typing); // the migration's own text, verbatim — not interpolated input

    assert.deepEqual(
      Object.fromEntries(await globalTypesBySlug(tx)),
      Object.fromEntries(SEEDED_TYPE_BY_SLUG),
      "FAM-1 3: migration 0022's typing gives every built-in the type MOVEMENT_SEED_ROWS declares",
    );
    const [own] = await tx
      .select({ trackingType: schema.movements.trackingType })
      .from(schema.movements)
      .where(and(eq(schema.movements.slug, ownSlug), movementInHousehold(A_SCOPE)));
    assert.equal(
      own?.trackingType,
      DEFAULT_TRACKING_TYPE,
      "FAM-1 3: the typing never touches a household's own row, even one with a slug it retypes",
    );

    // A second run changes nothing: pin every row's updated_at, run it again, and no row moves.
    await tx
      .update(schema.movements)
      .set({ updatedAt: new Date(PINNED) })
      .where(seededSlug);
    await tx.execute(typing);
    const [moved] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.movements)
      .where(and(seededSlug, sql`${schema.movements.updatedAt} <> ${PINNED}::timestamptz`));
    assert.equal(moved?.n, 0, 'FAM-1 3: a second run of the typing updates no row');
  });
  console.log(
    "✓ FAM-1 3: migration 0022's typing, run as written, types every built-in, spares a household's own row, and a second run changes nothing",
  );

  // ── (e) a Count of a plain number is storable: (primary, count) is a slot pair ───────────────────
  await rolledBack(async (tx) => {
    // A set with no primary quantity yet, so the slot's own UNIQUE cannot be what answers. Planted
    // here, a bodyweight set with no quantity (LEGACY-1): it used to be found among the rows the
    // old strength writer's proofs left in the shared database, and those proofs are deleted.
    const [owner] = await tx
      .select({ publicId: schema.profiles.publicId })
      .from(schema.profiles)
      .where(and(inHousehold(A_SCOPE), isNull(schema.profiles.deletedAt)))
      .orderBy(schema.profiles.id)
      .limit(1);
    const [movement] = await tx
      .select({ id: schema.movements.id, name: schema.movements.name })
      .from(schema.movements)
      .where(movementIsGlobal())
      .orderBy(schema.movements.id)
      .limit(1);
    const [liftType] = await tx
      .select({ id: schema.activityTypes.id })
      .from(schema.activityTypes)
      .where(eq(schema.activityTypes.key, SEED_ACTIVITY_TYPE_KEYS.scLift));
    const {
      entries: [planted],
    } = await legacyStrengthFixture(asTx(tx), {
      profilePublicId: owner.publicId,
      scope: A_SCOPE,
      day: '2026-01-07',
      activityTypeId: liftType.id,
      movements: [
        {
          movementId: movement.id,
          movementName: movement.name,
          unit: 'lb',
          sets: [{ reps: 5, isBodyweight: true }],
        },
      ],
    });
    const [set] = await tx
      .select({ id: schema.entrySets.id })
      .from(schema.entrySets)
      .where(
        and(
          eq(schema.entrySets.entryId, planted.id),
          notExists(
            tx
              .select({ one: sql`1` })
              .from(schema.entrySetQuantities)
              .where(
                and(
                  eq(schema.entrySetQuantities.entrySetId, schema.entrySets.id),
                  eq(schema.entrySetQuantities.slot, QUANTITY_SLOT.primary),
                ),
              ),
          ),
        ),
      )
      .limit(1);
    assert.ok(set, 'FAM-1 3: an entry set exists to hang a probe quantity on');
    await tx.insert(schema.entrySetQuantities).values({
      clientId: newId(),
      entrySetId: set.id,
      slot: QUANTITY_SLOT.primary,
      dimension: UNIT_DIMENSION.count,
      unit: 'count',
      valueNum: '10',
    });
  });
  console.log('✓ FAM-1 3: a (primary, count) quantity in unit count inserts');

  // ── (f) the typed resolver: types a NEW item, never retypes an existing one ──────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const name = 'FAM-1 3 probe: a new Check item';
    const made = await findOrCreateTypedMovement(exec, A_SCOPE, name, TRACKING_TYPE.check);
    assert.equal(
      made.trackingType,
      TRACKING_TYPE.check,
      'FAM-1 3: a new item is made with the type asked for',
    );
    const again = await findOrCreateTypedMovement(exec, A_SCOPE, name, TRACKING_TYPE.reps);
    assert.deepEqual(
      again,
      made,
      'FAM-1 3: the same name with another type returns the item unchanged',
    );

    const [seededReps] = notAtDefault;
    // CAT-3 F1-i: the built-in is planted; a fixtures database holds none.
    await plantLegacyGlobals(tx, [seededReps[0]]);
    const seededName = MOVEMENT_SEED_ROWS.find((r) => r.slug === seededReps[0])!.name;
    const global = await findOrCreateTypedMovement(exec, A_SCOPE, seededName, TRACKING_TYPE.check);
    assert.equal(
      global.trackingType,
      seededReps[1],
      "FAM-1 3: a built-in's name returns the built-in, with its own type",
    );

    const types = await tx
      .select({ trackingType: schema.movements.trackingType })
      .from(schema.movements)
      .where(inArray(schema.movements.id, [made.id, global.id]));
    assert.deepEqual(
      types.map((t) => t.trackingType).sort(),
      [TRACKING_TYPE.check, seededReps[1]].sort(),
      'FAM-1 3: neither row was retyped in the database',
    );
  });
  console.log(
    '✓ FAM-1 3: findOrCreateTypedMovement types a new item, and returns an existing one (own or built-in) with its own type',
  );
}

// ── FAM-1 step 4a-i ─────────────────────────────────────────────────────────────────────────────────

/**
 * An INTEGER CHECK's accepted set equals its shared const exactly, both directions. The int sibling of
 * `assertCheckCoversConst`, which reads quoted tokens only. The CHECK must be written `x IN (…)`:
 * Postgres renders that as `x = ANY (ARRAY[…])`, every member visible, whereas a `BETWEEN` renders as
 * its two endpoints, so a gap in the const could never be seen (SCHED-1 plan's correction).
 */
async function assertCheckCoversIntConst(
  conname: string,
  values: readonly number[],
): Promise<void> {
  const list = (await constraintDef(conname)).match(/ARRAY\[([^\]]*)\]/);
  assert.ok(list, `${conname} is written as IN (…), so every accepted value is visible`);
  const accepted = list[1].split(',').map((v) => Number(v.trim()));
  assert.deepEqual(
    [...accepted].sort((a, b) => a - b),
    [...values].sort((a, b) => a - b),
    `${conname} accepts EXACTLY its shared const`,
  );
}

/**
 * A CHECK's one upper bound equals its shared const: a length, a set count or a place (the
 * maintainer's call, 2026-11-16).
 */
async function assertUpperBoundIs(conname: string, max: number): Promise<void> {
  const bounds = [...(await constraintDef(conname)).matchAll(/<= (\d+)/g)].map((m) => Number(m[1]));
  assert.deepEqual(bounds, [max], `${conname}'s upper bound is its shared const (${max})`);
}

/** A string of exactly `n` code points, each OUTSIDE the BMP: zod and char_length must agree on it. */
const astral = (n: number) => '😀'.repeat(n);

/**
 * Workouts whose block is not a TEMPLATE block. No constraint stops one (A2 §2: "writer, plus
 * `db:verify`"); this is the "flagged" half. It runs here, on PGlite: against production the same query
 * is run by hand (safe, read-only).
 */
async function workoutsOnNonTemplateBlocks(tx: VerifyTx): Promise<number[]> {
  const rows = await tx
    .select({ id: schema.workouts.id })
    .from(schema.workouts)
    .innerJoin(schema.programBlocks, eq(schema.programBlocks.id, schema.workouts.blockId))
    .where(sql`${schema.programBlocks.kind} <> ${PROGRAM_BLOCK_KIND.template}`);
  return rows.map((r) => r.id);
}

/** A template block in `scope`, through the real writer, read back by its client_id. */
export async function mkTemplateBlock(
  exec: ReturnType<typeof asTx>,
  scope: VerifyContext['A_SCOPE'],
  slug: string,
): Promise<number> {
  const clientId = newId();
  await insertProgramBlockOwnedBy(exec, scope, { clientId, slug, name: slug, notes: null });
  return (await programBlockByClientId(exec, scope, clientId))!.id;
}

/**
 * A live strength entry in `blockId`'s household, with its identity columns stripped, so a probe
 * row cloned from it changes only the columns a proof is about. 🔴 The `where` is what a clonable
 * strength entry IS; it lives here once (4a-ii and 4b both clone from it).
 */
export async function probeEntryBase(tx: VerifyTx, blockId: number, label: string) {
  const [tpl] = await tx
    .select()
    .from(schema.entries)
    .innerJoin(schema.profiles, eq(schema.profiles.id, schema.entries.profileId))
    .innerJoin(schema.programBlocks, eq(schema.programBlocks.id, blockId))
    .where(
      sql`${schema.profiles.householdId} = ${schema.programBlocks.householdId} and ${schema.entries.sessionId} is not null and ${schema.entries.movementId} is not null and ${schema.entries.metricKey} is null and ${schema.entries.deletedAt} is null`,
    )
    .orderBy(schema.entries.id)
    .limit(1);
  assert.ok(tpl, `${label}: a strength entry exists to clone probe rows from`);
  const {
    id: _id,
    publicId: _p,
    clientId: _c,
    createdAt: _ca,
    updatedAt: _ua,
    ...base
  } = tpl.entries;
  return base;
}

async function countOf(tx: VerifyTx, table: 'workouts' | 'program_blocks'): Promise<number> {
  const t = table === 'workouts' ? schema.workouts : schema.programBlocks;
  const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(t);
  return row.n;
}

async function verifyStep4ai({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  // ── (a) the shapes, the CHECKs pinned to their consts, and the encoding they count in ────────────
  assert.deepEqual(
    await columnCatalogShape('program_blocks', 'kind'),
    { data_type: 'text', is_nullable: 'NO', column_default: "'legacy'::text" },
    'FAM-1 4a-i: program_blocks.kind is text NOT NULL DEFAULT legacy',
  );
  assert.equal(
    (await columnCatalogShape('program_blocks', 'client_id'))?.is_nullable,
    'YES',
    'FAM-1 4a-i: program_blocks.client_id is nullable (the seeded/legacy blocks have none)',
  );
  await assertCheckCoversConst('program_blocks_kind_check', PROGRAM_BLOCK_KINDS);
  await assertCheckCoversIntConst('block_day_workouts_weekday_check', WEEKDAYS);
  await assertUpperBoundIs('workouts_name_length_check', WORKOUT_NAME_MAX);
  await assertUpperBoundIs('workouts_description_length_check', FREE_TEXT_NOTE_MAX);
  await assertUpperBoundIs('workouts_copied_from_program_name_length_check', PROGRAM_NAME_MAX);
  await assertUpperBoundIs('block_day_workouts_label_length_check', SLOT_LABEL_MAX);
  // char_length counts code points only under UTF8; zod's .max counts code points too.
  const enc = await db.execute(sql`SHOW server_encoding`);
  assert.equal(
    (enc as unknown as { rows: { server_encoding: string }[] }).rows[0]?.server_encoding,
    'UTF8',
    'FAM-1 4a-i: the database is UTF8, so a length CHECK counts what zod counts',
  );
  const kinds = await db
    .selectDistinct({ kind: schema.programBlocks.kind })
    .from(schema.programBlocks)
    // Every block but the seed's fixture programs (FAM-1 6c-i), which are templates by design: named
    // by their fixed client ids IN the seed household, so any other template block still fails this.
    .where(
      or(
        isNull(schema.programBlocks.clientId),
        notInArray(schema.programBlocks.clientId, [...SEED_PROGRAM_CLIENT_IDS]),
        ne(
          schema.programBlocks.householdId,
          sql`(select ${schema.households.id} from ${schema.households} where ${schema.households.publicId} = ${SEED_HOUSEHOLD_PUBLIC_ID})`,
        ),
      ),
    );
  assert.deepEqual(
    kinds.map((k) => k.kind),
    [PROGRAM_BLOCK_KIND.legacy],
    'FAM-1 4a-i: every block the seed and verify.ts wrote is legacy (the default; the seed omits kind)',
  );
  console.log(
    '✓ FAM-1 4a-i: kind, weekday and the four length CHECKs are pinned to their shared consts; the seed lands legacy',
  );

  // ── (b) blocks: the writer lands `template`; the scoped client_id ─────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const blockClient = newId();
    const block = { clientId: blockClient, slug: 'fam-1-4a-i-probe', name: 'Probe', notes: null };
    await insertProgramBlockOwnedBy(exec, A_SCOPE, block);
    const made = await programBlockByClientId(exec, A_SCOPE, blockClient);
    assert.equal(made?.kind, PROGRAM_BLOCK_KIND.template, 'FAM-1 4a-i: the writer lands template');
    const before = await countOf(tx, 'program_blocks');
    await insertProgramBlockOwnedBy(exec, A_SCOPE, { ...block, slug: 'fam-1-4a-i-probe-replay' });
    assert.equal(
      await countOf(tx, 'program_blocks'),
      before,
      'FAM-1 4a-i: a replayed block adds nothing',
    );
    assert.deepEqual(await programBlockByClientId(exec, A_SCOPE, blockClient), made);

    // The read is scoped: a block only A holds is not found under B's scope.
    assert.equal(
      await programBlockByClientId(exec, B_SCOPE, blockClient),
      null,
      "FAM-1 4a-i: another household's block is not found by its client_id",
    );
    // The same id in ANOTHER household is accepted (the key is scoped), and is B's own row.
    await insertProgramBlockOwnedBy(exec, B_SCOPE, block);
    const bMade = await programBlockByClientId(exec, B_SCOPE, blockClient);
    assert.ok(bMade, 'FAM-1 4a-i: same client_id, other household');
    assert.notEqual(bMade.id, made!.id, "FAM-1 4a-i: B's block is its own row, not A's");
    // A template block with no client_id is refused: a replay could never be matched.
    const [{ householdId: aHh }] = await tx
      .select({ householdId: schema.programBlocks.householdId })
      .from(schema.programBlocks)
      .where(eq(schema.programBlocks.id, made!.id));
    await expectRejectedBy(
      'program_blocks_template_client_id_check',
      () =>
        tx.insert(schema.programBlocks).values({
          publicId: newId(),
          householdId: aHh,
          kind: PROGRAM_BLOCK_KIND.template,
          slug: 'fam-1-4a-i-no-client',
          name: 'No client',
        }),
      tx,
    );

    // A twin in the SAME household (fresh slug and public_id, so only client_id can refuse it) is
    // refused — also once the holder is hidden: a hidden block still owns its id.
    const [{ householdId: aHousehold }] = await tx
      .select({ householdId: schema.programBlocks.householdId })
      .from(schema.programBlocks)
      .where(eq(schema.programBlocks.id, made!.id));
    const twin = (slug: string) =>
      tx.insert(schema.programBlocks).values({
        publicId: newId(),
        householdId: aHousehold,
        kind: PROGRAM_BLOCK_KIND.template,
        clientId: blockClient,
        slug,
        name: 'Twin',
      });
    await expectRejectedBy(
      'uq_program_blocks_household_client_id',
      () => twin('fam-1-4a-i-twin'),
      tx,
    );
    await tx
      .update(schema.programBlocks)
      .set({ deletedAt: new Date() })
      .where(eq(schema.programBlocks.id, made!.id));
    await expectRejectedBy(
      'uq_program_blocks_household_client_id',
      () => twin('fam-1-4a-i-twin-2'),
      tx,
    );
  });
  console.log(
    '✓ FAM-1 4a-i: insertProgramBlockOwnedBy lands template; a replay adds nothing; client_id is unique per household, a hidden holder included, and free across households',
  );

  // ── (c) workouts: ownership, replay, refusals one conjunct at a time, provenance ─────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const mkBlock = (scope: typeof A_SCOPE, slug: string) => mkTemplateBlock(exec, scope, slug);
    const aBlock = await mkBlock(A_SCOPE, 'fam-1-4a-i-a');
    const aBlock2 = await mkBlock(A_SCOPE, 'fam-1-4a-i-a2');
    const bBlock = await mkBlock(B_SCOPE, 'fam-1-4a-i-b');
    const [{ householdId: aHousehold }] = await tx
      .select({ householdId: schema.programBlocks.householdId })
      .from(schema.programBlocks)
      .where(eq(schema.programBlocks.id, aBlock));
    // A LEGACY block in A's own household: refused by the kind conjunct alone.
    const [{ id: aLegacy }] = await tx
      .insert(schema.programBlocks)
      .values({ publicId: newId(), householdId: aHousehold, slug: 'fam-1-4a-i-legacy', name: 'L' })
      .returning({ id: schema.programBlocks.id });
    // A HIDDEN template block in A's own household: refused by the live conjunct alone.
    const aHidden = await mkBlock(A_SCOPE, 'fam-1-4a-i-hidden');
    await tx
      .update(schema.programBlocks)
      .set({ deletedAt: new Date() })
      .where(eq(schema.programBlocks.id, aHidden));

    const workout = (blockId: number, clientId = newId()) => ({
      blockId,
      clientId,
      name: 'Push day',
      description: null,
    });
    const w1Client = newId();
    const w1 = await insertWorkoutOwnedBy(exec, A_SCOPE, workout(aBlock, w1Client));
    assert.ok(w1, "FAM-1 4a-i: a workout in this household's live template block is written");
    assert.deepEqual(
      { created: w1.created, deleted: w1.deleted },
      { created: true, deleted: false },
      'FAM-1 4a-i: a first write reports created, and live',
    );
    const count = await countOf(tx, 'workouts');
    assert.deepEqual(
      await insertWorkoutOwnedBy(exec, A_SCOPE, { ...workout(aBlock, w1Client), name: 'Renamed' }),
      { ...w1, created: false },
      'FAM-1 4a-i: a replayed workout returns the FIRST row, not a refusal',
    );
    assert.equal(await countOf(tx, 'workouts'), count, 'FAM-1 4a-i: a replay writes nothing');

    for (const [why, blockId] of [
      ['a legacy block', aLegacy],
      ['a hidden template block', aHidden],
      ["another household's live template block", bBlock],
    ] as const) {
      assert.equal(
        await insertWorkoutOwnedBy(exec, A_SCOPE, workout(blockId)),
        null,
        `FAM-1 4a-i: insertWorkoutOwnedBy refuses ${why}`,
      );
    }
    assert.equal(await countOf(tx, 'workouts'), count, 'FAM-1 4a-i: a refusal writes nothing');

    // Copies: one from this household is written with its provenance; one from another is refused.
    const bWorkout = await insertWorkoutOwnedBy(exec, B_SCOPE, workout(bBlock));
    const copy = await insertWorkoutOwnedBy(exec, A_SCOPE, {
      ...workout(aBlock2),
      copiedFrom: { workoutId: w1!.id, programName: 'Family program' },
    });
    assert.ok(copy, "FAM-1 4a-i: a copy of this household's workout is written");
    assert.equal(
      await insertWorkoutOwnedBy(exec, A_SCOPE, {
        ...workout(aBlock2),
        copiedFrom: { workoutId: bWorkout!.id, programName: 'Their program' },
      }),
      null,
      "FAM-1 4a-i: a copy of another household's workout is refused",
    );

    // The scoped client_id: a twin in one block (fresh public_id) is refused, the same id in another
    // block accepted.
    await expectRejectedBy(
      'uq_workouts_block_client_id',
      () =>
        tx
          .insert(schema.workouts)
          .values({ publicId: newId(), clientId: w1Client, blockId: aBlock, name: 'Twin' }),
      tx,
    );
    assert.ok(await insertWorkoutOwnedBy(exec, A_SCOPE, workout(aBlock2, w1Client)));

    // Lengths: the max passes (in astral characters, which zod and char_length both count as one);
    // one more, and a blank name, are refused. Provenance: an id never outlives its name.
    const raw = (over: Partial<typeof schema.workouts.$inferInsert>) =>
      tx
        .insert(schema.workouts)
        .values({ publicId: newId(), clientId: newId(), blockId: aBlock, name: 'W', ...over });
    await raw({ name: astral(WORKOUT_NAME_MAX) });
    await expectRejectedBy(
      'workouts_name_length_check',
      () => raw({ name: astral(WORKOUT_NAME_MAX + 1) }),
      tx,
    );
    await expectRejectedBy('workouts_name_length_check', () => raw({ name: '   ' }), tx);
    await expectRejectedBy(
      'workouts_description_length_check',
      () => raw({ description: astral(FREE_TEXT_NOTE_MAX + 1) }),
      tx,
    );
    await expectRejectedBy(
      'workouts_copied_from_program_name_length_check',
      () => raw({ copiedFromProgramName: astral(PROGRAM_NAME_MAX + 1) }),
      tx,
    );
    // A replay is answered before any check: a hidden workout comes back flagged, and a replay
    // after its block was hidden still returns the row (never a refusal).
    await tx
      .update(schema.workouts)
      .set({ deletedAt: new Date() })
      .where(eq(schema.workouts.id, w1.id));
    assert.deepEqual(
      await insertWorkoutOwnedBy(exec, A_SCOPE, workout(aBlock, w1Client)),
      { ...w1, created: false, deleted: true },
      'FAM-1 4a-i: a replay onto a hidden workout returns it, flagged deleted',
    );
    await tx
      .update(schema.programBlocks)
      .set({ deletedAt: new Date() })
      .where(eq(schema.programBlocks.id, aBlock));
    assert.equal(
      (await insertWorkoutOwnedBy(exec, A_SCOPE, workout(aBlock, w1Client)))?.id,
      w1.id,
      'FAM-1 4a-i: a replay after its block was hidden is still a replay, not a refusal',
    );
    await expectRejectedBy(
      'workouts_copied_from_pairing_check',
      () => raw({ copiedFromWorkoutId: w1!.id }),
      tx,
    );
  });
  console.log(
    "✓ FAM-1 4a-i: insertWorkoutOwnedBy writes into this household's live template block, answers a replay with the first row, refuses a legacy, hidden or foreign block and a foreign copy source; client_id is unique per block; lengths and provenance hold",
  );

  // ── (d) the week: composite FK, slot keys, weekday, idx, label ───────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const mk = async (scope: typeof A_SCOPE, slug: string) => {
      const clientId = newId();
      await insertProgramBlockOwnedBy(exec, scope, { clientId, slug, name: slug, notes: null });
      const blockId = (await programBlockByClientId(exec, scope, clientId))!.id;
      const w = (await insertWorkoutOwnedBy(exec, scope, {
        blockId,
        clientId: newId(),
        name: 'A',
        description: null,
      }))!;
      const w2 = (await insertWorkoutOwnedBy(exec, scope, {
        blockId,
        clientId: newId(),
        name: 'B',
        description: null,
      }))!;
      return { blockId, w: w.id, w2: w2.id };
    };
    const a = await mk(A_SCOPE, 'fam-1-4a-i-week-a');
    const other = await mk(A_SCOPE, 'fam-1-4a-i-week-other');
    const slot = (over: Partial<typeof schema.blockDayWorkouts.$inferInsert>) =>
      tx
        .insert(schema.blockDayWorkouts)
        .values({ blockId: a.blockId, weekday: 1, idx: 0, workoutId: a.w, ...over });

    await slot({});
    // A second slot at the same place (a DIFFERENT workout, so only the slot key can refuse it).
    await expectRejectedBy('uq_block_day_workouts_slot', () => slot({ workoutId: a.w2 }), tx);
    // The same workout twice in one day (a DIFFERENT idx, so only the once-per-day key can refuse it).
    await expectRejectedBy('uq_block_day_workouts_once_per_day', () => slot({ idx: 1 }), tx);
    // Hiding the slot frees both places.
    await tx
      .update(schema.blockDayWorkouts)
      .set({ deletedAt: new Date() })
      .where(eq(schema.blockDayWorkouts.blockId, a.blockId));
    await slot({});
    // Another block's workout (same household) can never be placed: the composite FK.
    await expectRejectedBy(
      'block_day_workouts_workout_block_fkey',
      () => slot({ weekday: 2, workoutId: other.w }),
      tx,
    );
    await expectRejectedBy(
      'block_day_workouts_weekday_check',
      () => slot({ weekday: 7, workoutId: a.w2 }),
      tx,
    );
    await expectRejectedBy('block_day_workouts_idx_check', () => slot({ weekday: 3, idx: -1 }), tx);
    await slot({ weekday: 4, label: astral(SLOT_LABEL_MAX) });
    await expectRejectedBy(
      'block_day_workouts_label_length_check',
      () => slot({ weekday: 5, label: astral(SLOT_LABEL_MAX + 1) }),
      tx,
    );
    await expectRejectedBy(
      'block_day_workouts_label_length_check',
      () => slot({ weekday: 5, label: ' ' }),
      tx,
    );
  });
  console.log(
    "✓ FAM-1 4a-i: a week slot names only its own block's workout; one slot per place and one per workout per day, a hidden slot freeing both; weekday, idx and label are bounded",
  );

  // ── (e) flagged: the two rules no constraint holds, and the erasure order ────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    assert.deepEqual(
      await workoutsOnNonTemplateBlocks(tx),
      [],
      'FAM-1 4a-i: no workout sits on a non-template block',
    );
    assert.deepEqual(
      await crossHouseholdWorkoutCopies(tx),
      [],
      'FAM-1 4a-i: no workout is copied across households',
    );

    const aClient = newId();
    await insertProgramBlockOwnedBy(exec, A_SCOPE, {
      clientId: aClient,
      slug: 'fam-1-4a-i-erase-a',
      name: 'A',
      notes: null,
    });
    const aBlock = (await programBlockByClientId(exec, A_SCOPE, aClient))!.id;
    const bClient = newId();
    await insertProgramBlockOwnedBy(exec, B_SCOPE, {
      clientId: bClient,
      slug: 'fam-1-4a-i-erase-b',
      name: 'B',
      notes: null,
    });
    const bBlock = (await programBlockByClientId(exec, B_SCOPE, bClient))!.id;
    const bWorkout = (await insertWorkoutOwnedBy(exec, B_SCOPE, {
      blockId: bBlock,
      clientId: newId(),
      name: 'B',
      description: null,
    }))!;
    const bCopy = (await insertWorkoutOwnedBy(exec, B_SCOPE, {
      blockId: bBlock,
      clientId: newId(),
      name: 'B copy',
      description: null,
      copiedFrom: { workoutId: bWorkout.id, programName: 'B' },
    }))!;
    await tx
      .insert(schema.blockDayWorkouts)
      .values({ blockId: bBlock, weekday: 0, idx: 0, workoutId: bWorkout.id });

    // Planted violations, written past the writer: each audit flags exactly its own.
    const [{ householdId: aHousehold }] = await tx
      .select({ householdId: schema.programBlocks.householdId })
      .from(schema.programBlocks)
      .where(eq(schema.programBlocks.id, aBlock));
    const [{ id: legacy }] = await tx
      .insert(schema.programBlocks)
      .values({
        publicId: newId(),
        householdId: aHousehold,
        slug: 'fam-1-4a-i-erase-legacy',
        name: 'L',
      })
      .returning({ id: schema.programBlocks.id });
    const [{ id: onLegacy }] = await tx
      .insert(schema.workouts)
      .values({ publicId: newId(), clientId: newId(), blockId: legacy, name: 'On legacy' })
      .returning({ id: schema.workouts.id });
    const [{ id: crossCopy }] = await tx
      .insert(schema.workouts)
      .values({
        publicId: newId(),
        clientId: newId(),
        blockId: aBlock,
        name: 'Copied across',
        copiedFromWorkoutId: bWorkout.id,
        copiedFromProgramName: 'B',
      })
      .returning({ id: schema.workouts.id });
    assert.deepEqual(
      await workoutsOnNonTemplateBlocks(tx),
      [onLegacy],
      'FAM-1 4a-i: a workout on a legacy block is flagged',
    );
    assert.deepEqual(
      await crossHouseholdWorkoutCopies(tx),
      [crossCopy],
      'FAM-1 4a-i: a cross-household copy is flagged',
    );

    // The runbook's order for B's program tables: week slots (9a), then workouts (9b), then blocks.
    // Out of order is refused by the FKs, so the order is load-bearing, not tidy.
    const bBlocks = tx
      .select({ id: schema.programBlocks.id })
      .from(schema.programBlocks)
      .where(eq(schema.programBlocks.id, bBlock));
    await expectRejectedBy(
      'block_day_workouts_workout_block_fkey',
      () => tx.delete(schema.workouts).where(inArray(schema.workouts.blockId, bBlocks)),
      tx,
    );
    await tx
      .delete(schema.blockDayWorkouts)
      .where(inArray(schema.blockDayWorkouts.blockId, bBlocks));
    await expectRejectedBy(
      'workouts_block_id_program_blocks_id_fk',
      () => tx.delete(schema.programBlocks).where(eq(schema.programBlocks.id, bBlock)),
      tx,
    );
    await tx.delete(schema.workouts).where(inArray(schema.workouts.blockId, bBlocks));
    await tx.delete(schema.programBlocks).where(eq(schema.programBlocks.id, bBlock));
    // The cross-household copy survives its source's deletion with the pointer NULL and the frozen
    // name kept, which is why the pre-flight must flag it BEFORE the delete (SET NULL is silent).
    const [kept] = await tx
      .select({
        from: schema.workouts.copiedFromWorkoutId,
        name: schema.workouts.copiedFromProgramName,
      })
      .from(schema.workouts)
      .where(eq(schema.workouts.id, crossCopy));
    assert.deepEqual(
      kept,
      { from: null, name: 'B' },
      'FAM-1 4a-i: a copy outlives its source with the name kept',
    );
    void bCopy;
  });
  console.log(
    "✓ FAM-1 4a-i: a workout on a non-template block and a cross-household copy are each flagged; the program tables erase in the runbook's order (slots, workouts, blocks), and out of order is refused",
  );
}

/**
 * FAM-1 step 1 (plan D10): the program fixtures are written ONLY when the seed is asked for them.
 *
 * In a rolled-back transaction: hard-delete the seed household's program (targets → prescriptions →
 * blocks; nothing else references them), then `seed(…, { fixtures: false })` must leave it empty and
 * `seed(…, { fixtures: true })` must put `LEGACY_PROGRAM_FIXTURE` back, every block, prescription and target.
 * The seed runs on the transaction's own handle (PGlite has one connection).
 */
async function verifyStep1(): Promise<void> {
  const seedBlocks = LEGACY_PROGRAM_FIXTURE.filter(
    (b) => b.householdPublicId === SEED_HOUSEHOLD_PUBLIC_ID,
  );
  assert.ok(
    seedBlocks.length > 0,
    'FAM-1 1: LEGACY_PROGRAM_FIXTURE has a block for the seed household',
  );
  const expected = {
    blocks: seedBlocks.map((b) => b.slug).sort(),
    prescriptions: seedBlocks.reduce((n, b) => n + b.prescriptions.length, 0),
    targets: seedBlocks.reduce(
      (n, b) => n + b.prescriptions.reduce((m, p) => m + p.targets.length, 0),
      0,
    ),
  };

  await rolledBack(async (tx) => {
    const [household] = await tx
      .select({ id: schema.households.id })
      .from(schema.households)
      .where(eq(schema.households.publicId, SEED_HOUSEHOLD_PUBLIC_ID));
    assert.ok(household, 'FAM-1 1: the seed household exists');

    const blocksOf = tx
      .select({ id: schema.programBlocks.id })
      .from(schema.programBlocks)
      .where(eq(schema.programBlocks.householdId, household.id));
    const prescriptionsOf = tx
      .select({ id: schema.prescriptions.id })
      .from(schema.prescriptions)
      .where(inArray(schema.prescriptions.blockId, blocksOf));

    const legacyBlocksOf = tx
      .select({ id: schema.programBlocks.id })
      .from(schema.programBlocks)
      .where(
        and(
          eq(schema.programBlocks.householdId, household.id),
          eq(schema.programBlocks.kind, PROGRAM_BLOCK_KIND.legacy),
        ),
      );
    const legacyPrescriptionsOf = tx
      .select({ id: schema.prescriptions.id })
      .from(schema.prescriptions)
      .where(inArray(schema.prescriptions.blockId, legacyBlocksOf));
    const workoutsOf = tx
      .select({ id: schema.workouts.id })
      .from(schema.workouts)
      .where(inArray(schema.workouts.blockId, blocksOf));
    const assignmentsOf = tx
      .select({ id: schema.programAssignments.id })
      .from(schema.programAssignments)
      .where(inArray(schema.programAssignments.blockId, blocksOf));

    /**
     * What the seed household's program holds now. The LEGACY rows (`LEGACY_PROGRAM_FIXTURE`: block slugs,
     * prescriptions, targets), and apart from them the fixture programs (FAM-1 6c-i, named by their
     * fixed client ids), with their workouts and assignments: every block of the household is one
     * or the other, so a program that is neither is still caught.
     */
    const program = async () => {
      const blocks = await tx
        .select({ slug: schema.programBlocks.slug, clientId: schema.programBlocks.clientId })
        .from(schema.programBlocks)
        .where(eq(schema.programBlocks.householdId, household.id));
      const [p] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.prescriptions)
        .where(inArray(schema.prescriptions.blockId, legacyBlocksOf));
      const [t] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.prescriptionTargets)
        .where(inArray(schema.prescriptionTargets.prescriptionId, legacyPrescriptionsOf));
      const [fp] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.prescriptions)
        .where(inArray(schema.prescriptions.workoutId, workoutsOf));
      const [w] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.workouts)
        .where(inArray(schema.workouts.id, workoutsOf));
      const [a] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.programAssignments)
        .where(inArray(schema.programAssignments.id, assignmentsOf));
      const fixtureIds = new Set<string>(SEED_PROGRAM_CLIENT_IDS);
      return {
        blocks: blocks
          .filter((b) => b.clientId === null || !fixtureIds.has(b.clientId))
          .map((b) => b.slug)
          .sort(),
        prescriptions: p.n,
        targets: t.n,
        fixturePrograms: blocks.filter((b) => b.clientId !== null && fixtureIds.has(b.clientId))
          .length,
        workouts: w.n,
        // The fixture programs' items: prescriptions of the household's workouts (legacy ones have none).
        fixturePrescriptions: fp.n,
        assignments: a.n,
      };
    };

    // Children before parents, every table a program owns (FAM-1 6c-i added the template rows).
    await tx
      .delete(schema.programAssignmentWeekdays)
      .where(inArray(schema.programAssignmentWeekdays.assignmentId, assignmentsOf));
    await tx
      .delete(schema.programAssignments)
      .where(inArray(schema.programAssignments.blockId, blocksOf));
    await tx
      .delete(schema.blockDayWorkouts)
      .where(inArray(schema.blockDayWorkouts.blockId, blocksOf));
    await tx
      .delete(schema.prescriptionQuantities)
      .where(inArray(schema.prescriptionQuantities.prescriptionId, prescriptionsOf));
    await tx
      .delete(schema.prescriptionTargets)
      .where(inArray(schema.prescriptionTargets.prescriptionId, prescriptionsOf));
    await tx.delete(schema.prescriptions).where(inArray(schema.prescriptions.blockId, blocksOf));
    await tx.delete(schema.workouts).where(inArray(schema.workouts.blockId, blocksOf));
    await tx.delete(schema.programBlocks).where(eq(schema.programBlocks.householdId, household.id));
    const none = { fixturePrograms: 0, workouts: 0, fixturePrescriptions: 0, assignments: 0 };
    assert.deepEqual(
      await program(),
      { blocks: [], prescriptions: 0, targets: 0, ...none },
      'FAM-1 1: the seed household holds no program before the seed runs',
    );

    const seedDb = asDb(tx);
    // Household-owned items: the fixture programs make some (`newItem`); production's seed must not.
    const householdItems = async () =>
      (
        await tx
          .select({ id: schema.movements.id })
          .from(schema.movements)
          .where(eq(schema.movements.householdId, household.id))
      ).length;
    const itemsBefore = await householdItems();
    // CAT-3 A2-ii (plan D3): its own savepoint, rolled back. Production's seed now writes the real
    // library, and the fixtures seed below must resolve the world over the test library alone, as
    // every fixtures database does; the real one's "Split squat" and "Hamstring stretch" log another
    // way and would skip their programs.
    await rolledBack(async (sp) => {
      await seed(asDb(sp), { fixtures: false });
      assert.deepEqual(
        await program(),
        { blocks: [], prescriptions: 0, targets: 0, ...none },
        'FAM-1 1: seed({ fixtures: false }) writes no program, which is how production seeds',
      );
      assert.equal(
        await householdItems(),
        itemsBefore,
        'FAM-1 1: seed({ fixtures: false }) writes no household item either',
      );
    }, tx);

    await seed(seedDb, { fixtures: true });
    assert.deepEqual(
      await program(),
      // The fixture world's programs, their workouts, and the seed athletes' stretches on them.
      {
        ...expected,
        fixturePrograms: SEED_PROGRAM_CLIENT_IDS.length,
        workouts: SEED_PROGRAM_COUNTS.workouts,
        fixturePrescriptions: SEED_PROGRAM_COUNTS.prescriptions,
        assignments: SEED_PROGRAM_COUNTS.assignments,
      },
      'FAM-1 1: seed({ fixtures: true }) writes LEGACY_PROGRAM_FIXTURE: every block, prescription and target',
    );
  });
  console.log(
    '✓ FAM-1 1: the seed writes the program only when asked for fixtures (production never asks)',
  );
}

// ── FAM-1 step 5b ───────────────────────────────────────────────────────────────────────────────────

async function verifyStep5b({ A_SCOPE }: VerifyContext): Promise<void> {
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const pg = asDb(tx);

    // A day role A's legacy block programs WITH a rendered target (sets set), and a kid of that
    // household to read it for.
    const [legacy] = await tx
      .select({
        dayRole: schema.prescriptions.dayRole,
        householdId: schema.programBlocks.householdId,
      })
      .from(schema.prescriptions)
      .innerJoin(schema.programBlocks, eq(schema.programBlocks.id, schema.prescriptions.blockId))
      .where(
        and(
          programBlockInHousehold(A_SCOPE),
          sql`${schema.programBlocks.kind} = ${PROGRAM_BLOCK_KIND.legacy} and ${schema.programBlocks.deletedAt} is null and ${schema.prescriptions.deletedAt} is null and ${schema.prescriptions.sets} is not null`,
        ),
      )
      .orderBy(schema.prescriptions.id)
      .limit(1);
    assert.ok(legacy, 'FAM-1 5b: a legacy prescription with a target exists');
    const [kid] = await tx
      .select({ publicId: schema.profiles.publicId })
      .from(schema.profiles)
      .where(
        sql`${schema.profiles.householdId} = ${legacy.householdId} and ${schema.profiles.kind} = ${PROGRAM_READ_KIND} and ${schema.profiles.deletedAt} is null`,
      )
      .orderBy(schema.profiles.id)
      .limit(1);
    assert.ok(kid, 'FAM-1 5b: a kid reads that program');
    const dayRole = legacy.dayRole as Parameters<typeof programDayRows>[1]['dayRole'];
    const read = { scope: A_SCOPE, profilePublicId: kid.publicId, dayRole };

    const rowsBefore = await programDayRows(pg, read);
    assert.ok(
      rowsBefore.length > 0,
      'FAM-1 5b: the legacy read returns rows (an adult would give [] on both sides)',
    );
    const legacyMovements = [...new Set(rowsBefore.map((r) => r.movementId))];

    // The worst case: a NEWER template block in the same household, with a prescription on the SAME
    // day role (legal in the database after 4b too; only the writer refuses it), a target, and a
    // movement the legacy block does not use.
    const clientId = newId();
    await insertProgramBlockOwnedBy(exec, A_SCOPE, {
      clientId,
      slug: 'fam-1-5b-template',
      name: 'T',
      notes: null,
    });
    const template = (await programBlockByClientId(exec, A_SCOPE, clientId))!;
    const [otherMovement] = await tx
      .select({ id: schema.movements.id })
      .from(schema.movements)
      .where(
        sql`${schema.movements.householdId} is null and ${schema.movements.id} not in (${sql.join(
          legacyMovements.map((m) => sql`${m}`),
          sql`, `,
        )})`,
      )
      .orderBy(schema.movements.id)
      .limit(1);
    await tx.insert(schema.prescriptions).values({
      publicId: newId(),
      blockId: template.id,
      dayRole,
      movementId: otherMovement.id,
      idx: 0,
      sets: 3,
      targetReps: '5',
    });
    // Control: unfiltered, the template block IS the newest block programming this day role.
    const [newest] = await tx
      .select({ id: schema.programBlocks.id })
      .from(schema.programBlocks)
      .innerJoin(schema.prescriptions, eq(schema.prescriptions.blockId, schema.programBlocks.id))
      .where(
        sql`${schema.programBlocks.householdId} = ${legacy.householdId} and ${schema.prescriptions.dayRole} = ${dayRole} and ${schema.programBlocks.deletedAt} is null`,
      )
      .orderBy(sql`${schema.programBlocks.id} desc`)
      .limit(1);
    assert.equal(
      newest.id,
      template.id,
      'FAM-1 5b: control — unfiltered, the template block would be the one read',
    );

    // Byte-identical legacy output with the template block present.
    assert.deepEqual(
      await programDayRows(pg, read),
      rowsBefore,
      'FAM-1 5b: programDayRows is byte-identical with a template block present',
    );
  });
  console.log(
    '✓ FAM-1 5b: programDayRows reads the legacy block only, byte-identical with a newer template block on the same day',
  );
}

// ── FAM-1 step 4a-ii ────────────────────────────────────────────────────────────────────────────────

// Runbook pre-flights (f) and (g), unscoped: one join each, in `src/erasure/preflight.ts` (PRIV-3 2a).
export { entriesOnForeignPrescriptions, sessionsOnForeignWorkouts };

/** Sessions naming a workout whose type is not `workout` (D6). Not a CHECK: A2 §6 does not authorize one. */
export async function workoutSessionsOfAnotherType(tx: VerifyTx): Promise<number[]> {
  const rows = await tx
    .select({ id: schema.sessions.id })
    .from(schema.sessions)
    .where(
      sql`${schema.sessions.workoutId} is not null and ${schema.sessions.sessionType} is distinct from ${SESSION_TYPE.workout}`,
    );
  return rows.map((r) => r.id);
}

/** Sessions naming a workout that also carry a `day_role` (A2 §6: it stays NULL on a template session). */
export async function workoutSessionsWithADayRole(tx: VerifyTx): Promise<number[]> {
  const rows = await tx
    .select({ id: schema.sessions.id })
    .from(schema.sessions)
    .where(
      sql`${schema.sessions.workoutId} is not null and ${schema.sessions.dayRole} is not null`,
    );
  return rows.map((r) => r.id);
}

async function verifyStep4aii({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  // ── (a) the bounds are pinned to their consts ─────────────────────────────────────────────────────
  await assertUpperBoundIs('sessions_workout_name_length_check', WORKOUT_NAME_MAX);
  await assertUpperBoundIs('supersets_prescription_group_length_check', SLOT_LABEL_MAX);
  await assertUpperBoundIs('entries_prescription_set_check', MAX_SETS_PER_MOVEMENT);

  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    // A template block and workout in A, and a prescription in that block; an existing strength
    // entry in a session is the template every probe row is cloned from, so each probe changes only
    // the columns it is about.
    const mkWorkout = async (scope: typeof A_SCOPE, slug: string) => {
      const blockId = await mkTemplateBlock(exec, scope, slug);
      const w = (await insertWorkoutOwnedBy(exec, scope, {
        blockId,
        clientId: newId(),
        name: 'Push day',
        description: null,
      }))!;
      return { blockId, workoutId: w.id };
    };
    const a = await mkWorkout(A_SCOPE, 'fam-1-4a-ii-a');

    const entryBase = await probeEntryBase(tx, a.blockId, 'FAM-1 4a-ii');
    const profileId = entryBase.profileId;
    const [{ householdId: entryHousehold }] = await tx
      .select({ householdId: schema.profiles.householdId })
      .from(schema.profiles)
      .where(eq(schema.profiles.id, profileId));
    const [{ householdId: aHousehold }] = await tx
      .select({ householdId: schema.programBlocks.householdId })
      .from(schema.programBlocks)
      .where(eq(schema.programBlocks.id, a.blockId));
    // The template entry's household must be A's, or the "foreign" audits below would be measuring
    // the wrong boundary.
    assert.equal(entryHousehold, aHousehold, "FAM-1 4a-ii: the probe entry is in A's household");

    // A TEMPLATE row (FAM-1 4b): its workout and a client_id, no day_role, the shape step 11b links
    // a logged row to. (A day-role row on a template block is legal, but it is the shape 4b flags.)
    const prescription = async (w: { blockId: number; workoutId: number }, idx: number) => {
      const [row] = await tx
        .insert(schema.prescriptions)
        .values({
          publicId: newId(),
          blockId: w.blockId,
          workoutId: w.workoutId,
          clientId: newId(),
          movementId: entryBase.movementId!,
          idx,
        })
        .returning({ id: schema.prescriptions.id });
      return row.id;
    };
    const pA = await prescription(a, 900);

    const session = (over: Partial<typeof schema.sessions.$inferInsert> = {}) =>
      tx
        .insert(schema.sessions)
        .values({
          publicId: newId(),
          clientId: newId(),
          profileId,
          activityDate: '2026-11-16',
          sessionType: SESSION_TYPE.workout,
          workoutId: a.workoutId,
          workoutName: 'Push day',
          ...over,
        })
        .returning({ id: schema.sessions.id });
    const entry = (over: Partial<typeof schema.entries.$inferInsert>) =>
      tx
        .insert(schema.entries)
        .values({
          ...entryBase,
          publicId: newId(),
          clientId: newId(),
          supersetId: null,
          supersetOrder: null,
          ...over,
        })
        .returning({ id: schema.entries.id });

    // ── (b) the session append arbiter, and the frozen name ────────────────────────────────────────
    const [s1] = await session();
    await expectRejectedBy(SESSION_WORKOUT_DAY_UNIQUE_INDEX, () => session(), tx);
    await session({ activityDate: '2026-11-17' }); // another day: accepted
    // Each key column is load-bearing: the same day with ANOTHER workout, and the same day and workout
    // for ANOTHER athlete, are both accepted (an index keyed on fewer columns would refuse them).
    const w2 = (await insertWorkoutOwnedBy(exec, A_SCOPE, {
      blockId: a.blockId,
      clientId: newId(),
      name: 'Pull day',
      description: null,
    }))!;
    await session({ workoutId: w2.id, workoutName: 'Pull day' });
    const [sibling] = await tx
      .select({ id: schema.profiles.id })
      .from(schema.profiles)
      .where(
        sql`${schema.profiles.householdId} = ${aHousehold} and ${schema.profiles.id} <> ${profileId} and ${schema.profiles.deletedAt} is null`,
      )
      .orderBy(schema.profiles.id)
      .limit(1);
    assert.ok(sibling, 'FAM-1 4a-ii: a second athlete exists in the household');
    await session({ profileId: sibling.id });
    await expectRejectedBy(
      'sessions_workout_name_length_check',
      () => session({ activityDate: '2026-11-18', workoutName: '  ' }),
      tx,
    );
    await expectRejectedBy(
      'sessions_workout_named_check',
      () => session({ activityDate: '2026-11-18', workoutName: null }),
      tx,
    );
    await expectRejectedBy(
      'sessions_workout_name_length_check',
      () => session({ activityDate: '2026-11-18', workoutName: astral(WORKOUT_NAME_MAX + 1) }),
      tx,
    );
    const [hiddenDay] = await session({ activityDate: '2026-11-19' });
    await tx
      .update(schema.sessions)
      .set({ deletedAt: new Date() })
      .where(eq(schema.sessions.id, hiddenDay.id));
    await session({ activityDate: '2026-11-19' }); // a hidden session frees its place

    // ── (c) the superset append arbiter ─────────────────────────────────────────────────────────────
    const superset = (over: Partial<typeof schema.supersets.$inferInsert> = {}) =>
      tx
        .insert(schema.supersets)
        .values({
          publicId: newId(),
          clientId: newId(),
          sessionId: s1.id,
          prescriptionGroup: 'A',
          ...over,
        })
        .returning({ id: schema.supersets.id });
    const [ss] = await superset();
    await expectRejectedBy(SUPERSET_PRESCRIPTION_GROUP_UNIQUE_INDEX, () => superset(), tx);
    const [ssB] = await superset({ prescriptionGroup: 'B' }); // another group: accepted
    await tx
      .update(schema.supersets)
      .set({ deletedAt: new Date() })
      .where(eq(schema.supersets.id, ssB.id));
    await assert.doesNotReject(
      tx.transaction(async (sp) => {
        await sp.insert(schema.supersets).values({
          publicId: newId(),
          clientId: newId(),
          sessionId: s1.id,
          prescriptionGroup: 'B',
        });
      }),
      'FAM-1 4a-ii: a hidden superset frees its group',
    );
    await expectRejectedBy(
      'supersets_prescription_group_length_check',
      () => superset({ prescriptionGroup: ' ' }),
      tx,
    );

    // ── (d) the row arbiter, and the one-way CHECKs ─────────────────────────────────────────────────
    const linked = { sessionId: s1.id, prescriptionId: pA, prescriptionSet: 1 };
    const [e1] = await entry(linked);
    await expectRejectedBy(ENTRY_PRESCRIPTION_SET_UNIQUE_INDEX, () => entry(linked), tx); // a second device's ✓
    await entry({ ...linked, prescriptionSet: 2 }); // the next set: accepted
    await tx
      .update(schema.entries)
      .set({ deletedAt: new Date() })
      .where(eq(schema.entries.id, e1.id));
    await assert.doesNotReject(
      tx.transaction(async (sp) => {
        await sp.insert(schema.entries).values({
          ...entryBase,
          publicId: newId(),
          clientId: newId(),
          supersetId: null,
          supersetOrder: null,
          ...linked,
        });
      }),
      'FAM-1 4a-ii: a hidden row frees its place in the row arbiter',
    );
    await expectRejectedBy(
      'entries_prescription_needs_set_check',
      () => entry({ sessionId: s1.id, prescriptionId: pA, prescriptionSet: null }),
      tx,
    );
    await expectRejectedBy(
      'entries_prescription_needs_session_check',
      () => entry({ sessionId: null, prescriptionId: pA, prescriptionSet: 3 }),
      tx,
    );
    await expectRejectedBy(
      'entries_prescription_set_check',
      () => entry({ ...linked, prescriptionSet: 0 }),
      tx,
    );
    await expectRejectedBy(
      'entries_prescription_set_check',
      () => entry({ ...linked, prescriptionSet: MAX_SETS_PER_MOVEMENT + 1 }),
      tx,
    );

    // ── (e) two sets of one superset member commit, and so does purging their prescription ──────────
    const pB = await prescription(a, 901);
    const member = { sessionId: s1.id, prescriptionId: pB, supersetId: ss.id, supersetOrder: 0 };
    await tx.insert(schema.entries).values({
      ...entryBase,
      publicId: newId(),
      clientId: newId(),
      ...member,
      prescriptionSet: 1,
    });
    await assert.doesNotReject(
      tx.transaction(async (sp) => {
        await sp.insert(schema.entries).values({
          ...entryBase,
          publicId: newId(),
          clientId: newId(),
          ...member,
          prescriptionSet: 2,
        });
      }),
      'FAM-1 4a-ii: two sets of one superset member commit (the superset-order index skips linked rows)',
    );
    // ADR 0008's purge: the prescription goes, its entries keep their snapshot and their set number,
    // and SET NULL leaves both rows at one superset place, which the recreated index must allow.
    await assert.doesNotReject(
      tx.transaction(async (sp) => {
        await sp.delete(schema.prescriptions).where(eq(schema.prescriptions.id, pB));
      }),
      'FAM-1 4a-ii: a purge with two logged sets of one superset member commits',
    );
    const kept = await tx
      .select({
        prescriptionId: schema.entries.prescriptionId,
        set: schema.entries.prescriptionSet,
      })
      .from(schema.entries)
      .where(eq(schema.entries.supersetId, ss.id));
    assert.deepEqual(
      kept.map((k) => [k.prescriptionId, k.set]).sort(),
      [
        [null, 1],
        [null, 2],
      ],
      'FAM-1 4a-ii: a purge clears the prescription and keeps each set number',
    );

    // ── (f) flagged: the cross-household pointers no constraint stops ───────────────────────────────
    assert.deepEqual(
      await sessionsOnForeignWorkouts(tx),
      [],
      "FAM-1 4a-ii: no session names another household's workout",
    );
    assert.deepEqual(
      await entriesOnForeignPrescriptions(tx),
      [],
      "FAM-1 4a-ii: no entry names another household's prescription",
    );
    assert.deepEqual(
      await workoutSessionsOfAnotherType(tx),
      [],
      'FAM-1 4a-ii: every session naming a workout is of type workout',
    );
    const bLive = await mkWorkout(B_SCOPE, 'fam-1-4a-ii-b2');
    const pForeign = await prescription(bLive, 902);
    const [foreignSession] = await session({
      activityDate: '2026-11-20',
      workoutId: bLive.workoutId,
    });
    const [foreignEntry] = await entry({
      sessionId: s1.id,
      prescriptionId: pForeign,
      prescriptionSet: 1,
    });
    const [otherType] = await session({
      activityDate: '2026-11-21',
      sessionType: SESSION_TYPES[0],
    });
    // The NULL branch: `<>` would miss this one; `IS DISTINCT FROM` flags it.
    const [noType] = await session({ activityDate: '2026-11-22', sessionType: null });
    const [withRole] = await session({ activityDate: '2026-11-23', dayRole: 'strength' });
    assert.deepEqual(
      await sessionsOnForeignWorkouts(tx),
      [foreignSession.id],
      "FAM-1 4a-ii: a session on another household's workout is flagged",
    );
    assert.deepEqual(
      await entriesOnForeignPrescriptions(tx),
      [foreignEntry.id],
      "FAM-1 4a-ii: an entry on another household's prescription is flagged",
    );
    assert.deepEqual(
      (await workoutSessionsOfAnotherType(tx)).sort((x, y) => x - y),
      [otherType.id, noType.id].sort((x, y) => x - y),
      'FAM-1 4a-ii: a workout session of another type, or of no type, is flagged',
    );
    assert.deepEqual(
      await workoutSessionsWithADayRole(tx),
      [withRole.id],
      'FAM-1 4a-ii: a workout session with a day role is flagged',
    );
  });
  console.log(
    "✓ FAM-1 4a-ii: the session, superset and row arbiters each refuse a twin and free a hidden place; each varies one key column at a time; a linked row names its set and has a session; two sets of one superset member commit, and so does their prescription's purge; cross-household pointers, a workout session of another or no type, and one with a day role are each flagged",
  );

  // ── (g) a purged workout leaves its session with the frozen name ──────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const clientId = newId();
    await insertProgramBlockOwnedBy(exec, A_SCOPE, {
      clientId,
      slug: 'fam-1-4a-ii-purge',
      name: 'P',
      notes: null,
    });
    const blockId = (await programBlockByClientId(exec, A_SCOPE, clientId))!.id;
    const w = (await insertWorkoutOwnedBy(exec, A_SCOPE, {
      blockId,
      clientId: newId(),
      name: 'Legs',
      description: null,
    }))!;
    const [profile] = await tx
      .select({ id: schema.profiles.id })
      .from(schema.profiles)
      .innerJoin(
        schema.programBlocks,
        eq(schema.programBlocks.householdId, schema.profiles.householdId),
      )
      .where(eq(schema.programBlocks.id, blockId))
      .orderBy(schema.profiles.id)
      .limit(1);
    const [s] = await tx
      .insert(schema.sessions)
      .values({
        publicId: newId(),
        clientId: newId(),
        profileId: profile.id,
        activityDate: '2026-11-16',
        sessionType: SESSION_TYPE.workout,
        workoutId: w.id,
        workoutName: 'Legs',
      })
      .returning({ id: schema.sessions.id });
    await tx.delete(schema.workouts).where(eq(schema.workouts.id, w.id));
    const [after] = await tx
      .select({ workoutId: schema.sessions.workoutId, workoutName: schema.sessions.workoutName })
      .from(schema.sessions)
      .where(eq(schema.sessions.id, s.id));
    assert.deepEqual(
      after,
      { workoutId: null, workoutName: 'Legs' },
      'FAM-1 4a-ii: a purged workout leaves its session, with the frozen name',
    );
  });
  console.log(
    '✓ FAM-1 4a-ii: a purged workout leaves its session with workout_id NULL and the frozen name kept',
  );
}

// ── FAM-1 step 4b ───────────────────────────────────────────────────────────────────────────────────

/**
 * Linked entries whose prescription is not in the workout their session names (plan §5 row 4b, owed
 * by 4a-ii's review): a legacy prescription, a session naming no workout, or another workout. With
 * `prescriptions.workout_id` in place, this is what stops a twin filed under another session, which
 * the row arbiter cannot see. Hidden rows are NOT excluded: a hidden mismatch is still a defect.
 * Against production the same query is run by hand (read-only).
 */
export async function entriesOnAnotherWorkoutsPrescriptions(tx: VerifyTx): Promise<number[]> {
  const res = await tx.execute(sql`
    SELECT e.id FROM entries e
      JOIN sessions s ON s.id = e.session_id
      JOIN prescriptions pr ON pr.id = e.prescription_id
     WHERE pr.workout_id IS NULL OR pr.workout_id IS DISTINCT FROM s.workout_id
     ORDER BY e.id`);
  return idsOf(res);
}

/**
 * Prescriptions on a TEMPLATE block with no workout (A2 §4, §10: "a template prescription with a
 * `day_role` is refused and flagged"). The XOR cannot see the block's kind, so this is the "flagged"
 * half; step 6a's writer is the "refused" half. Run by hand against production too.
 */
async function prescriptionsWithoutAWorkoutOnTemplateBlocks(tx: VerifyTx): Promise<number[]> {
  const res = await tx.execute(sql`
    SELECT pr.id FROM prescriptions pr
      JOIN program_blocks b ON b.id = pr.block_id
     WHERE b.kind = ${PROGRAM_BLOCK_KIND.template} AND pr.workout_id IS NULL
     ORDER BY pr.id`);
  return idsOf(res);
}

/**
 * Prescribed quantities on a LEGACY prescription (no workout). The table is a template item's
 * targets (D2); a legacy row's are `prescription_targets`. Nothing refuses one, so it is flagged.
 */
async function quantitiesOnLegacyPrescriptions(tx: VerifyTx): Promise<number[]> {
  const res = await tx.execute(sql`
    SELECT q.id FROM prescription_quantities q
      JOIN prescriptions pr ON pr.id = q.prescription_id
     WHERE pr.workout_id IS NULL
     ORDER BY q.id`);
  return idsOf(res);
}

async function verifyStep4b({ A_SCOPE }: VerifyContext): Promise<void> {
  // ── (a) shapes, and every bound pinned to its shared const ────────────────────────────────────────
  assert.equal(
    (await columnCatalogShape('prescriptions', 'day_role'))?.is_nullable,
    'YES',
    'FAM-1 4b: prescriptions.day_role is nullable (the XOR replaces NOT NULL)',
  );
  await assertUpperBoundIs('prescriptions_notes_length_check', FREE_TEXT_NOTE_MAX);
  await assertUpperBoundIs('prescriptions_rest_after_length_check', SLOT_LABEL_MAX);
  await assertUpperBoundIs('prescriptions_superset_label_length_check', SLOT_LABEL_MAX);
  await assertUpperBoundIs('prescriptions_target_reps_length_check', TARGET_REPS_MAX);
  await assertUpperBoundIs('prescriptions_sets_max_check', MAX_SETS_PER_MOVEMENT);
  await assertUpperBoundIs('prescriptions_superset_order_check', MAX_WORKOUT_ITEMS);
  // 🔴 11b copies superset_label into supersets.prescription_group: the two CHECKs must be the SAME
  // expression, not merely the same bound, or the ✓ fails with 23514 (plan §3 row 4b).
  assert.equal(
    (await constraintDef('prescriptions_superset_label_length_check')).replaceAll(
      'superset_label',
      'prescription_group',
    ),
    await constraintDef('supersets_prescription_group_length_check'),
    "FAM-1 4b: superset_label's CHECK is exactly supersets.prescription_group's",
  );
  console.log(
    '✓ FAM-1 4b: day_role is nullable; the six new bounds are pinned to their consts, and superset_label is bounded exactly as prescription_group is',
  );

  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    assert.deepEqual(
      await entriesOnAnotherWorkoutsPrescriptions(tx),
      [],
      "FAM-1 4b: on the seeded database, no entry names a prescription outside its session's workout",
    );
    assert.deepEqual(
      await prescriptionsWithoutAWorkoutOnTemplateBlocks(tx),
      [],
      'FAM-1 4b: on the seeded database, no template block holds a prescription without a workout',
    );
    assert.deepEqual(
      await quantitiesOnLegacyPrescriptions(tx),
      [],
      'FAM-1 4b: on the seeded database, no legacy prescription has a prescribed quantity',
    );

    // A template block with two workouts, and a second template block with one.
    const mkBlock = (slug: string) => mkTemplateBlock(exec, A_SCOPE, slug);
    const mkWorkout = async (blockId: number, name: string) =>
      (await insertWorkoutOwnedBy(exec, A_SCOPE, {
        blockId,
        clientId: newId(),
        name,
        description: null,
      }))!.id;
    const blockA = await mkBlock('fam-1-4b-a');
    const w1 = await mkWorkout(blockA, 'Push day');
    const w2 = await mkWorkout(blockA, 'Pull day');
    const blockB = await mkBlock('fam-1-4b-b');
    const w3 = await mkWorkout(blockB, 'Legs day');
    const [{ movementId }] = await tx
      .select({ movementId: schema.prescriptions.movementId })
      .from(schema.prescriptions)
      .orderBy(schema.prescriptions.id)
      .limit(1);
    const [legacy] = await tx
      .select({ id: schema.programBlocks.id })
      .from(schema.programBlocks)
      .where(eq(schema.programBlocks.kind, PROGRAM_BLOCK_KIND.legacy))
      .orderBy(schema.programBlocks.id)
      .limit(1);

    type PrescriptionInsert = typeof schema.prescriptions.$inferInsert;
    const tpl = (over: Partial<PrescriptionInsert> = {}) =>
      tx
        .insert(schema.prescriptions)
        .values({
          publicId: newId(),
          blockId: blockA,
          workoutId: w1,
          clientId: newId(),
          movementId,
          idx: 0,
          ...over,
        })
        .returning({ id: schema.prescriptions.id, clientId: schema.prescriptions.clientId });
    const legacyRow = (over: Partial<PrescriptionInsert> & { idx: number }) =>
      tx
        .insert(schema.prescriptions)
        .values({ publicId: newId(), blockId: legacy.id, dayRole: 'strength', movementId, ...over })
        .returning({ id: schema.prescriptions.id });

    // ── (b) the XOR, the client_id CHECK and the composite FK ──────────────────────────────────────
    const [p0] = await tpl();
    await expectRejectedBy(
      'prescriptions_day_role_xor_workout_check',
      () => tpl({ idx: 1, dayRole: 'strength' }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_day_role_xor_workout_check',
      () => legacyRow({ idx: 960, dayRole: null }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_template_client_id_check',
      () => tpl({ idx: 1, clientId: null }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_template_client_id_check',
      () => legacyRow({ idx: 960, clientId: newId() }),
      tx,
    );
    // A workout of ANOTHER block: the block a row names is its workout's, by the composite FK.
    await expectRejectedBy(
      'prescriptions_workout_block_fkey',
      () => tpl({ idx: 1, workoutId: w3 }),
      tx,
    );
    console.log(
      '✓ FAM-1 4b: a row names a day_role or a workout, exactly one; a template row has a client_id and a legacy row none; a workout of another block is refused',
    );

    // ── (c) the slot key, the client_id key, and a reorder through a band ──────────────────────────
    await expectRejectedBy(PRESCRIPTION_WORKOUT_SLOT_UNIQUE_INDEX, () => tpl({ idx: 0 }), tx);
    await tpl({ idx: 0, workoutId: w2 }); // same idx, another workout of the SAME block: accepted
    await tx
      .update(schema.prescriptions)
      .set({ deletedAt: new Date() })
      .where(eq(schema.prescriptions.id, p0.id));
    await assert.doesNotReject(
      tx.transaction(async () => {
        await tpl({ idx: 0 });
      }),
      'FAM-1 4b: a hidden row frees its slot',
    );
    // The client_id key: a twin in one workout is refused, even once its holder is HIDDEN (p0 is),
    // and the same id in another workout is accepted.
    await expectRejectedBy(
      PRESCRIPTION_WORKOUT_CLIENT_ID_UNIQUE_INDEX,
      () => tpl({ idx: 2, clientId: p0.clientId }),
      tx,
    );
    await tpl({ idx: 2, workoutId: w2, clientId: p0.clientId });
    // A reorder: swapping two places directly is refused (why 6a's shift-band exists); shifting both
    // up a band and back commits, and each row keeps its id and client_id.
    const [r1] = await tpl({ idx: 10 });
    const [r2] = await tpl({ idx: 11 });
    await expectRejectedBy(
      PRESCRIPTION_WORKOUT_SLOT_UNIQUE_INDEX,
      () =>
        tx.update(schema.prescriptions).set({ idx: 11 }).where(eq(schema.prescriptions.id, r1.id)),
      tx,
    );
    await tx
      .update(schema.prescriptions)
      .set({ idx: sql`${schema.prescriptions.idx} + 100` })
      .where(inArray(schema.prescriptions.id, [r1.id, r2.id]));
    await tx
      .update(schema.prescriptions)
      .set({ idx: 11 })
      .where(eq(schema.prescriptions.id, r1.id));
    await tx
      .update(schema.prescriptions)
      .set({ idx: 10 })
      .where(eq(schema.prescriptions.id, r2.id));
    const swapped = await tx
      .select({
        id: schema.prescriptions.id,
        idx: schema.prescriptions.idx,
        clientId: schema.prescriptions.clientId,
      })
      .from(schema.prescriptions)
      .where(inArray(schema.prescriptions.id, [r1.id, r2.id]))
      .orderBy(schema.prescriptions.idx);
    assert.deepEqual(
      swapped,
      [
        { id: r2.id, idx: 10, clientId: r2.clientId },
        { id: r1.id, idx: 11, clientId: r1.clientId },
      ],
      'FAM-1 4b: a reorder through a band keeps each row and its client_id',
    );
    console.log(
      '✓ FAM-1 4b: one live row per workout place (a hidden row frees it); a client_id is unique in its workout, hidden or not, and free in another; a reorder through a band keeps rows',
    );

    // ── (d) the text and number bounds; the template-only ones leave legacy rows alone ─────────────
    const at = (n: number) => 'x'.repeat(n);
    const group = { supersetLabel: 'a', supersetOrder: 1 };
    await tpl({ idx: 20, notes: at(FREE_TEXT_NOTE_MAX) });
    await expectRejectedBy(
      'prescriptions_notes_length_check',
      () => tpl({ idx: 21, notes: at(FREE_TEXT_NOTE_MAX + 1) }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_notes_length_check',
      () => tpl({ idx: 21, notes: '  ' }),
      tx,
    );
    await tpl({
      idx: 21,
      ...group,
      supersetLabel: at(SLOT_LABEL_MAX),
      restAfter: at(SLOT_LABEL_MAX),
    });
    await expectRejectedBy(
      'prescriptions_superset_label_length_check',
      () => tpl({ idx: 22, ...group, supersetLabel: at(SLOT_LABEL_MAX + 1) }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_rest_after_length_check',
      () => tpl({ idx: 22, ...group, restAfter: at(SLOT_LABEL_MAX + 1) }),
      tx,
    );
    // Never blank: 12a's DayPlan parses `restAfter` as a non-empty short text.
    await expectRejectedBy(
      'prescriptions_rest_after_length_check',
      () => tpl({ idx: 22, ...group, restAfter: ' ' }),
      tx,
    );
    await tpl({ idx: 22, targetReps: at(TARGET_REPS_MAX), sets: MAX_SETS_PER_MOVEMENT });
    await expectRejectedBy(
      'prescriptions_target_reps_length_check',
      () => tpl({ idx: 23, targetReps: at(TARGET_REPS_MAX + 1) }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_target_reps_length_check',
      () => tpl({ idx: 23, targetReps: ' ' }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_sets_max_check',
      () => tpl({ idx: 23, sets: MAX_SETS_PER_MOVEMENT + 1 }),
      tx,
    );
    // 🔴 The scoping, pinned: a LEGACY row keeps the archived block's 32-character reps and its set
    // count, as production's rows do. An all-rows CHECK would fail 0025's validating scan.
    await assert.doesNotReject(
      tx.transaction(async () => {
        await legacyRow({
          idx: 961,
          targetReps: '3 (top triple, then 2 back-offs)',
          sets: MAX_SETS_PER_MOVEMENT + 1,
        });
      }),
      "FAM-1 4b: a legacy row keeps the archived block's 32-character reps and 21 sets",
    );
    await tpl({ idx: 24, supersetLabel: 'b', supersetOrder: MAX_WORKOUT_ITEMS });
    await expectRejectedBy(
      'prescriptions_superset_order_check',
      () => tpl({ idx: 23, supersetLabel: 'a', supersetOrder: 0 }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_superset_order_check',
      () => tpl({ idx: 23, supersetLabel: 'a', supersetOrder: MAX_WORKOUT_ITEMS + 1 }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_superset_pair_check',
      () => tpl({ idx: 23, supersetLabel: 'a' }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_superset_pair_check',
      () => tpl({ idx: 23, supersetOrder: 1 }),
      tx,
    );
    await expectRejectedBy(
      'prescriptions_rest_after_needs_superset_check',
      () => tpl({ idx: 23, restAfter: '90 s' }),
      tx,
    );
    console.log(
      "✓ FAM-1 4b: notes, rest, group, reps, sets and group place are bounded at their consts on template rows; a legacy row keeps the archived block's 32-character reps",
    );

    // ── (e) prescription_quantities ────────────────────────────────────────────────────────────────
    const [pq] = await tpl({ idx: 30 });
    type QuantityInsert = typeof schema.prescriptionQuantities.$inferInsert;
    const quantity = (over: Partial<QuantityInsert> = {}) =>
      tx
        .insert(schema.prescriptionQuantities)
        .values({
          prescriptionId: pq.id,
          slot: QUANTITY_SLOT.primary,
          dimension: UNIT_DIMENSION_BY_CODE.lb,
          unit: 'lb',
          valueMin: null,
          ...over,
        })
        .returning({ id: schema.prescriptionQuantities.id });
    // Every (slot, unit) a tracking type can prescribe is writable: a pair missing from
    // quantity_slots would otherwise first show as a 23503 inside 6a's writer.
    for (const type of TRACKING_TYPES) {
      const { slot } = TRACKING_TYPE_FIELDS[type];
      if (!slot) continue;
      for (const unit of unitsForTrackingType(type)) {
        const [row] = await quantity({ slot, unit, dimension: UNIT_DIMENSION_BY_CODE[unit] });
        await tx
          .delete(schema.prescriptionQuantities)
          .where(eq(schema.prescriptionQuantities.id, row.id));
      }
    }
    await expectRejectedBy(
      'prescription_quantities_unit_dimension_fkey',
      () => quantity({ unit: 'in' }), // a length unit on a mass quantity
      tx,
    );
    await expectRejectedBy(
      'prescription_quantities_slot_dimension_fkey',
      () => quantity({ slot: QUANTITY_SLOT.distance }), // a mass on the distance slot
      tx,
    );
    const [q1] = await quantity(); // value_min NULL: "log in this unit, no target"
    await expectRejectedBy(PRESCRIPTION_QUANTITY_SLOT_UNIQUE_INDEX, () => quantity(), tx);
    await tx
      .update(schema.prescriptionQuantities)
      .set({ deletedAt: new Date() })
      .where(eq(schema.prescriptionQuantities.id, q1.id));
    await assert.doesNotReject(
      tx.transaction(async () => {
        await quantity({ valueMin: '95', valueMax: '115' }); // a range, once the hidden row freed the slot
      }),
      'FAM-1 4b: a hidden quantity frees its slot',
    );
    const one = {
      slot: QUANTITY_SLOT.distance,
      dimension: UNIT_DIMENSION_BY_CODE.yd,
      unit: 'yd' as const,
    };
    await expectRejectedBy(
      'prescription_quantities_value_min_check',
      () => quantity({ ...one, valueMin: '-1' }),
      tx,
    );
    await expectRejectedBy(
      'prescription_quantities_value_min_check',
      () => quantity({ ...one, valueMin: 'NaN' }),
      tx,
    );
    await expectRejectedBy(
      'prescription_quantities_value_max_check',
      () => quantity({ ...one, valueMin: '10', valueMax: '5' }),
      tx,
    );
    await expectRejectedBy(
      'prescription_quantities_value_max_check',
      () => quantity({ ...one, valueMin: null, valueMax: '5' }),
      tx,
    );
    // `'NaN' >= value_min` is TRUE in Postgres, so this arm is load-bearing on its own.
    await expectRejectedBy(
      'prescription_quantities_value_max_check',
      () => quantity({ ...one, valueMin: '10', valueMax: 'NaN' }),
      tx,
    );
    // Both ends the contract accepts are storable (`quantityValueSchema`: 0 … MAX_STORABLE_QUANTITY,
    // which is what numeric(8,3) holds), so a value the editor offers never fails the insert.
    await assert.doesNotReject(
      tx.transaction(async () => {
        const [zero] = await quantity({ ...one, valueMin: '0' });
        await tx
          .delete(schema.prescriptionQuantities)
          .where(eq(schema.prescriptionQuantities.id, zero.id));
        const top = String(MAX_STORABLE_QUANTITY);
        await quantity({ ...one, valueMin: top, valueMax: top });
      }),
      'FAM-1 4b: a quantity stores 0 and MAX_STORABLE_QUANTITY',
    );
    console.log(
      '✓ FAM-1 4b: every prescribable (slot, unit) is writable; a unit or slot of the wrong dimension is refused; one live quantity per slot (a hidden one frees it); a negative, NaN, inverted or half range is refused; 0 and the storable maximum are accepted',
    );

    // ── (f) the audits, each branch with its own control ───────────────────────────────────────────
    const entryBase = await probeEntryBase(tx, blockA, 'FAM-1 4b');
    let day = 0;
    const FROZEN_NAME = 'Push day'; // the name every probe session freezes, asserted after the purge
    const sessionOn = async (workoutId: number | null) => {
      day += 1;
      const [row] = await tx
        .insert(schema.sessions)
        .values({
          publicId: newId(),
          clientId: newId(),
          profileId: entryBase.profileId,
          activityDate: `2026-12-${String(day).padStart(2, '0')}`,
          sessionType: workoutId === null ? SESSION_TYPES[0] : SESSION_TYPE.workout,
          workoutId,
          workoutName: workoutId === null ? null : FROZEN_NAME,
        })
        .returning({ id: schema.sessions.id });
      return row.id;
    };
    type EntryInsert = typeof schema.entries.$inferInsert;
    const linked = async (
      sessionId: number,
      prescriptionId: number,
      over: Partial<EntryInsert> = {},
    ) => {
      const [row] = await tx
        .insert(schema.entries)
        .values({
          ...entryBase,
          publicId: newId(),
          clientId: newId(),
          supersetId: null,
          supersetOrder: null,
          sessionId,
          prescriptionId,
          prescriptionSet: 1,
          ...over,
        })
        .returning({ id: schema.entries.id });
      return row.id;
    };
    const [inW1] = await tpl({ idx: 40 });
    const [legacyP] = await legacyRow({ idx: 962 });
    const ok = await linked(await sessionOn(w1), inW1.id); // (a) its own workout: not flagged
    const otherWorkout = await linked(await sessionOn(w2), inW1.id); // (b) another workout
    const noWorkout = await linked(await sessionOn(null), inW1.id); // (c) `<>` would miss it
    const legacyLink = await linked(await sessionOn(null), legacyP.id); // (d) the IS NULL arm
    assert.deepEqual(
      await entriesOnAnotherWorkoutsPrescriptions(tx),
      [otherWorkout, noWorkout, legacyLink],
      "FAM-1 4b: an entry naming a prescription outside its session's workout is flagged, each branch",
    );
    void ok;
    const [onTemplate] = await legacyRow({ blockId: blockA, idx: 963 }); // a day-role row, but on a template block
    assert.deepEqual(
      await prescriptionsWithoutAWorkoutOnTemplateBlocks(tx),
      [onTemplate.id],
      'FAM-1 4b: a day-role row on a template block is legal to the XOR, and flagged here',
    );
    const [onLegacy] = await quantity({ prescriptionId: legacyP.id });
    assert.deepEqual(
      await quantitiesOnLegacyPrescriptions(tx),
      [onLegacy.id],
      'FAM-1 4b: a quantity on a legacy prescription is flagged',
    );
    console.log(
      "✓ FAM-1 4b: an entry outside its session's workout (another workout, none, a legacy row), a day-role row on a template block and a quantity on a legacy row are each flagged",
    );

    // ── (g) erasure and ADR 0008's purge: the order is load-bearing ────────────────────────────────
    // One child per refusal, so the constraint named is the only one that could fire.
    const blockE = await mkBlock('fam-1-4b-erase');
    const wE = await mkWorkout(blockE, 'Erase day');
    const [pE] = await tpl({ blockId: blockE, workoutId: wE, idx: 0 });
    await expectRejectedBy(
      'prescriptions_workout_block_fkey',
      () => tx.delete(schema.workouts).where(eq(schema.workouts.id, wE)),
      tx,
    );
    const [qE] = await quantity({ prescriptionId: pE.id, valueMin: '45' });
    await tx
      .update(schema.prescriptionQuantities)
      .set({ deletedAt: new Date() })
      .where(eq(schema.prescriptionQuantities.id, qE.id));
    await expectRejectedBy(
      'prescription_quantities_prescription_id_prescriptions_id_fk',
      () => tx.delete(schema.prescriptions).where(eq(schema.prescriptions.id, pE.id)),
      tx, // a HIDDEN quantity still refuses: the household delete counts and deletes hidden rows
    );
    const sE = await sessionOn(wE);
    const SNAPSHOT = '3 × 8 @ 45 lb'; // a real frozen prescription, so "kept" cannot pass on NULL = NULL
    const eE = await linked(sE, pE.id, { prescribedSnapshot: SNAPSHOT });
    // The purge, in its order: quantities, then the prescription, then the workout.
    await tx
      .delete(schema.prescriptionQuantities)
      .where(eq(schema.prescriptionQuantities.prescriptionId, pE.id));
    await tx.delete(schema.prescriptions).where(eq(schema.prescriptions.id, pE.id));
    await tx.delete(schema.workouts).where(eq(schema.workouts.id, wE));
    const [entryAfter] = await tx
      .select({
        prescriptionId: schema.entries.prescriptionId,
        set: schema.entries.prescriptionSet,
        snapshot: schema.entries.prescribedSnapshot,
      })
      .from(schema.entries)
      .where(eq(schema.entries.id, eE));
    assert.deepEqual(
      entryAfter,
      { prescriptionId: null, set: 1, snapshot: SNAPSHOT },
      'FAM-1 4b: a purged prescription leaves its entry with the set and the snapshot',
    );
    const [sessionAfter] = await tx
      .select({ workoutId: schema.sessions.workoutId, name: schema.sessions.workoutName })
      .from(schema.sessions)
      .where(eq(schema.sessions.id, sE));
    assert.deepEqual(
      sessionAfter,
      { workoutId: null, name: FROZEN_NAME },
      'FAM-1 4b: the purged workout leaves its session with the frozen name',
    );
  });
  console.log(
    "✓ FAM-1 4b: a workout with a prescription, and a prescription with a quantity (hidden or not), refuse deletion; quantities → prescription → workout commits and keeps the log's snapshot and name",
  );
}

// ── FAM-1 step 5 ────────────────────────────────────────────────────────────────────────────────────

/** Assignments to a block that is not a TEMPLATE block (A2 §1: refused by 6c's writer; flagged here). */
async function assignmentsOnLegacyBlocks(tx: VerifyTx): Promise<number[]> {
  return idsOf(
    await tx.execute(sql`
      SELECT a.id FROM program_assignments a
        JOIN program_blocks b ON b.id = a.block_id
       WHERE b.kind <> ${PROGRAM_BLOCK_KIND.template}
       ORDER BY a.id`),
  );
}

/**
 * The LATER of two live assignments of one athlete to one program whose inclusive ranges share a day:
 * the program would be due twice that day. The keys cannot see this (the open key ignores closed rows),
 * and off-and-on-again on one day makes it in the usual case (`schema.ts` → `programAssignments`).
 * Hidden rows are excluded on purpose: a program taken off before it started is hidden, and putting it
 * on again from the same day is the normal path, not an overlap.
 */
async function assignmentsOverlapping(tx: VerifyTx): Promise<number[]> {
  return idsOf(
    await tx.execute(sql`
      SELECT DISTINCT later.id FROM program_assignments later
        JOIN program_assignments earlier
          ON earlier.profile_id = later.profile_id AND earlier.block_id = later.block_id
         AND earlier.id < later.id
         AND earlier.deleted_at IS NULL AND later.deleted_at IS NULL
         AND later.active_from <= coalesce(earlier.active_to, 'infinity'::date)
         AND earlier.active_from <= coalesce(later.active_to, 'infinity'::date)
       ORDER BY later.id`),
  );
}

/** A live assignment with no live weekday row: on a program and never due, a silent blank. */
async function assignmentsWithoutWeekdays(tx: VerifyTx): Promise<number[]> {
  return idsOf(
    await tx.execute(sql`
      SELECT a.id FROM program_assignments a
       WHERE a.deleted_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM program_assignment_weekdays w
                          WHERE w.assignment_id = a.id AND w.deleted_at IS NULL)
       ORDER BY a.id`),
  );
}

/**
 * Every table reachable from `profiles` through FKs, at any depth (a grandchild such as `entry_sets`
 * included). The per-athlete erasure must name every one: a new table one hop down is as much the
 * athlete's as one with an FK to `profiles`.
 */
export async function tablesReachableFromProfiles(): Promise<string[]> {
  const keys = knownRows(
    rowsOf<{ fk: string; child: string; parent: string }>(
      await db.execute(sql`
      SELECT conname AS fk, conrelid::regclass::text AS child, confrelid::regclass::text AS parent
        FROM pg_constraint
       WHERE contype = 'f'`),
    ),
    (k) => ({ table: k.child, key: k.fk }),
  );
  // Filtered before the walk: a known table reached only through one this code cannot know is not reached.
  const reached = new Set(['profiles']);
  for (const parent of reached) {
    for (const k of keys) if (k.parent === parent) reached.add(k.child);
  }
  return [...reached].sort();
}

/** A household of a template block just made (verify reads the household through the block). */
async function householdOfBlock(tx: VerifyTx, blockId: number): Promise<number> {
  const [{ householdId }] = await tx
    .select({ householdId: schema.programBlocks.householdId })
    .from(schema.programBlocks)
    .where(eq(schema.programBlocks.id, blockId));
  return householdId!;
}

/** An app-created kid in `householdId` (not a seeded one: the seed would re-create a seeded profile). */
export async function mkKid(tx: VerifyTx, householdId: number, name: string): Promise<number> {
  const [row] = await tx
    .insert(schema.profiles)
    .values({ publicId: newId(), householdId, name, kind: PROFILE_KIND.kid })
    .returning({ id: schema.profiles.id });
  return row.id;
}

type AssignmentInsert = typeof schema.programAssignments.$inferInsert;
/**
 * An assignment row and the weekday rows given, each dated from the assignment's first day, as Put on
 * writes them (Beta 1 chunk 2w 2w4: `effective_from = from`).
 */
export async function mkAssignment(
  tx: VerifyTx,
  row: Pick<AssignmentInsert, 'blockId' | 'profileId'> & Partial<AssignmentInsert>,
  weekdays: readonly number[] = [],
): Promise<number> {
  const values = { publicId: newId(), idx: 0, activeFrom: '2026-11-02', ...row };
  const [a] = await tx
    .insert(schema.programAssignments)
    .values(values)
    .returning({ id: schema.programAssignments.id });
  for (const weekday of weekdays) {
    await tx
      .insert(schema.programAssignmentWeekdays)
      .values({ assignmentId: a.id, weekday, effectiveFrom: values.activeFrom });
  }
  return a.id;
}

async function verifyStep5({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  // ── (a) shapes, the weekday CHECK pinned to WEEKDAYS, and the catalog ─────────────────────────────
  assert.deepEqual(
    await columnCatalogShape('program_assignments', 'active_from'),
    { data_type: 'date', is_nullable: 'NO', column_default: null },
    'FAM-1 5: active_from is date NOT NULL',
  );
  assert.equal(
    (await columnCatalogShape('program_assignments', 'active_to'))?.is_nullable,
    'YES',
    'FAM-1 5: active_to is nullable (open)',
  );
  assert.equal(
    (await columnCatalogShape('program_assignment_weekdays', 'weekday'))?.data_type,
    'integer',
    'FAM-1 5: weekday is an integer',
  );
  await assertCheckCoversIntConst('program_assignment_weekdays_weekday_check', WEEKDAYS);
  // The database's own weekday agrees with `localWeekday` over a whole week, so a reader that computes
  // the weekday in SQL has the same origin (DOW, not ISODOW, whose Sunday is 7).
  for (let i = 0; i < 7; i += 1) {
    const day = `2026-10-${String(11 + i).padStart(2, '0')}`;
    const [{ d }] = rowsOf<{ d: number }>(
      await db.execute(sql`SELECT extract(dow from ${day}::date)::int AS d`),
    );
    assert.equal(
      Number(d),
      localWeekday(day),
      `FAM-1 5: Postgres's DOW and localWeekday agree on ${day}`,
    );
  }
  // Every table reachable from profiles by FK, at any depth, is one the erasure deletes.
  assert.deepEqual(
    await tablesReachableFromProfiles(),
    [...ATHLETE_GRAPH_TABLES].sort(),
    'FAM-1 5: every table reachable from profiles is in the per-athlete erasure, and nothing else is',
  );
  console.log(
    "✓ FAM-1 5: shapes; the weekday CHECK is WEEKDAYS; Postgres's weekday is localWeekday's; every table reachable from profiles is in the erasure",
  );

  // ── (b) the keys, one column at a time; take off, back on, and the order ───────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const blockA = await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-a');
    const blockA2 = await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-a2');
    const P = await mkKid(tx, await householdOfBlock(tx, blockA), 'Assignment probe');
    const assign = (over: Partial<AssignmentInsert> = {}) =>
      mkAssignment(tx, { blockId: blockA, profileId: P, ...over });
    // An insert the keys must ACCEPT, as an assertion, so a mutation that breaks it fails by name.
    const accepted = async (message: string, over: Partial<AssignmentInsert>) => {
      let id = 0;
      await assert.doesNotReject(
        tx.transaction(async () => {
          id = await assign(over);
        }),
        message,
      );
      return id;
    };
    const close = (id: number, activeTo: string) =>
      tx
        .update(schema.programAssignments)
        .set({ activeTo })
        .where(eq(schema.programAssignments.id, id));
    const hide = (id: number) =>
      tx
        .update(schema.programAssignments)
        .set({ deletedAt: new Date() })
        .where(eq(schema.programAssignments.id, id));
    const onDay = async (day: string) =>
      (
        await tx
          .select({ id: schema.programAssignments.id })
          .from(schema.programAssignments)
          .where(and(eq(schema.programAssignments.profileId, P), assignmentOnDay(day)))
          .orderBy(schema.programAssignments.idx, schema.programAssignments.id)
      ).map((r) => r.id);

    // CHECKs and FKs.
    await expectRejectedBy('program_assignments_idx_check', () => assign({ idx: -1 }), tx);
    await expectRejectedBy(
      'program_assignments_active_range_check',
      () => assign({ activeTo: '2026-11-01' }),
      tx,
    );
    await expectRejectedBy(
      'program_assignments_block_id_program_blocks_id_fk',
      () => assign({ blockId: 2_000_000_000 }),
      tx,
    );
    await expectRejectedBy(
      'program_assignments_profile_id_profiles_id_fk',
      () => assign({ profileId: 2_000_000_000 }),
      tx,
    );
    await expectRejectedBy(
      'program_assignment_weekdays_assignment_fkey',
      () =>
        tx
          .insert(schema.programAssignmentWeekdays)
          .values({ assignmentId: 2_000_000_000, weekday: 1, effectiveFrom: '2026-11-02' }),
      tx,
    );
    await accepted('FAM-1 5: a one-day program is legal (the last day is inclusive)', {
      blockId: await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-one-day'),
      idx: 9, // its own place: no other proof's key should be able to refuse it
      activeFrom: '2026-10-01',
      activeTo: '2026-10-01',
    });

    // The start key: a duplicate (profile, block, from) is refused; the open key: a second OPEN row for
    // one program with another start is refused; the order key: two open programs at one place.
    const first = await assign({ idx: 0 });
    await expectRejectedBy(
      ASSIGNMENT_START_UNIQUE_INDEX,
      () => assign({ idx: 5, activeTo: '2026-11-30' }),
      tx,
    );
    await expectRejectedBy(
      ASSIGNMENT_OPEN_UNIQUE_INDEX,
      () => assign({ idx: 5, activeFrom: '2026-11-09' }),
      tx,
    );
    await expectRejectedBy(
      ASSIGNMENT_ORDER_UNIQUE_INDEX,
      () => assign({ blockId: blockA2, idx: 0, activeFrom: '2026-11-09' }),
      tx,
    );
    await accepted('FAM-1 5: an open program on another block at another place is accepted', {
      blockId: blockA2,
      idx: 1,
      activeFrom: '2026-11-09',
    });

    // Off and on again THE SAME DAY, case 1 (it started today too): the closed row holds the start key.
    await close(first, '2026-11-02');
    await expectRejectedBy(ASSIGNMENT_START_UNIQUE_INDEX, () => assign({ idx: 2 }), tx);
    // A new row starting the NEXT day: the closed one kept as history. (Amendment 4's writer reopens on
    // the take-off day instead; this is the shape the keys allow for any later day.)
    const backOn = await accepted('FAM-1 5: back on from the next day is a new row', {
      idx: 2,
      activeFrom: '2026-11-03',
    });
    // The closed row freed its place in the order: an open program may take idx 0 now.
    const atZero = await accepted('FAM-1 5: a closed program frees its place in the order', {
      blockId: await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-a3'),
      idx: 0,
      activeFrom: '2026-11-02',
    });
    // On the take-off day the closed row and the open one at its old place are BOTH on, ordered (idx, id).
    assert.deepEqual(
      (await onDay('2026-11-02')).filter((id) => id === first || id === atZero),
      [first, atZero],
      'FAM-1 5: on its last day a closed program is still on, beside the one that took its place',
    );
    const nextDay = await onDay('2026-11-03');
    assert.ok(
      !nextDay.includes(first) && nextDay.includes(backOn),
      'FAM-1 5: the day after, only the new row is on',
    );
    // "Current" is per program: taken off today and back on tomorrow, BOTH rows are current today, and
    // only the new one tomorrow; a reader lists the program once (assignmentCurrentAsOf's docblock).
    const current = async (today: string) =>
      (
        await tx
          .select({ id: schema.programAssignments.id })
          .from(schema.programAssignments)
          .where(
            and(
              eq(schema.programAssignments.profileId, P),
              eq(schema.programAssignments.blockId, blockA),
              assignmentCurrentAsOf(today),
            ),
          )
          .orderBy(schema.programAssignments.id)
      ).map((r) => r.id);
    assert.deepEqual(
      await current('2026-11-02'),
      [first, backOn],
      'FAM-1 5: on its last day a closed row is still current, beside the row starting tomorrow',
    );
    assert.deepEqual(
      await current('2026-11-03'),
      [backOn],
      'FAM-1 5: the day after its last day, a closed row is no longer current',
    );

    // Off and on again THE SAME DAY, case 2 (the usual one: it started earlier). NO key refuses the
    // second row, and the program is on twice that day; only the overlap audit sees it.
    const blockLong = await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-long');
    const longOn = await assign({ blockId: blockLong, idx: 3, activeFrom: '2026-10-01' });
    await close(longOn, '2026-11-10');
    const again = await accepted(
      'FAM-1 5: off and on the same day after weeks is accepted by every key',
      {
        blockId: blockLong,
        idx: 4,
        activeFrom: '2026-11-10',
      },
    );
    const takeOffDay = await onDay('2026-11-10');
    assert.ok(
      takeOffDay.includes(longOn) && takeOffDay.includes(again),
      'FAM-1 5: both rows of that program are on its take-off day',
    );
    assert.ok(
      (await assignmentsOverlapping(tx)).includes(again),
      'FAM-1 5: the overlap audit flags the second row of a same-day off-and-on',
    );

    // A program taken off before it started is HIDDEN, and hiding frees all three keys: the same
    // start, the same place, open again.
    const [{ id: openA2 }] = await tx
      .select({ id: schema.programAssignments.id })
      .from(schema.programAssignments)
      .where(
        and(
          eq(schema.programAssignments.profileId, P),
          eq(schema.programAssignments.blockId, blockA2),
          sql`${schema.programAssignments.activeTo} is null and ${schema.programAssignments.deletedAt} is null`,
        ),
      );
    await hide(openA2);
    await accepted('FAM-1 5: a hidden assignment frees its start, its open slot and its place', {
      blockId: blockA2,
      idx: 1,
      activeFrom: '2026-11-09',
    });

    // The inference a writer relies on: ON CONFLICT naming the start key's columns and predicate is
    // inferred (no 42P10), and a replay of the same open row adds nothing.
    const replay = () =>
      tx.execute(sql`INSERT INTO program_assignments (public_id, block_id, profile_id, idx, active_from)
        VALUES (${newId()}, ${blockA}, ${P}, 9, '2026-12-20')
        ON CONFLICT (profile_id, block_id, active_from) WHERE deleted_at IS NULL DO NOTHING`);
    await close(backOn, '2026-12-01');
    await replay();
    await replay();
    const [{ n }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.programAssignments)
      .where(
        and(
          eq(schema.programAssignments.profileId, P),
          eq(schema.programAssignments.activeFrom, '2026-12-20'),
        ),
      );
    assert.equal(
      n,
      1,
      'FAM-1 5: ON CONFLICT on the start key is inferred and a replay adds nothing',
    );

    // Weekday rows: one live row per weekday, a hidden one frees it, and the CHECK refuses 7 and -1.
    const weekday = (assignmentId: number, w: number) =>
      tx
        .insert(schema.programAssignmentWeekdays)
        .values({ assignmentId, weekday: w, effectiveFrom: '2026-11-02' })
        .returning({ id: schema.programAssignmentWeekdays.id });
    await expectRejectedBy(
      'program_assignment_weekdays_weekday_check',
      () => weekday(atZero, 7),
      tx,
    );
    await expectRejectedBy(
      'program_assignment_weekdays_weekday_check',
      () => weekday(atZero, -1),
      tx,
    );
    const [wd] = await weekday(atZero, 1);
    const oldKey = 'uq_program_assignment_weekdays_assignment_weekday';
    await expectRejectedBy(
      accepts('weekday-old-key-name', await indexIsGone(tx, oldKey))
        ? 'uq_program_assignment_weekdays_period'
        : oldKey,
      () => weekday(atZero, 1),
      tx,
    );
    await tx
      .update(schema.programAssignmentWeekdays)
      .set({ deletedAt: new Date() })
      .where(eq(schema.programAssignmentWeekdays.id, wd.id));
    await assert.doesNotReject(
      tx.transaction(async () => {
        await weekday(atZero, 1);
      }),
      'FAM-1 5: a hidden weekday row frees its weekday',
    );
  });
  console.log(
    '✓ FAM-1 5: the CHECKs and FKs; one live row per start, one open row per program, one open program per place; off and on the same day is refused only when it also started that day, and otherwise accepted and flagged; a closed program is on and current on its last day; a hidden one frees all three keys; ON CONFLICT on the start key is inferred',
  );

  // ── (c) due on a day: the origin against literals, and every boundary ──────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const blockId = await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-due');
    const P = await mkKid(tx, await householdOfBlock(tx, blockId), 'Due probe');
    let place = 0;
    const mk = async (
      activeFrom: string,
      activeTo: string | null,
      weekdays: readonly number[],
      slug: string,
    ) => {
      place += 1;
      const b = slug === 'same' ? blockId : await mkTemplateBlock(exec, A_SCOPE, slug);
      return mkAssignment(
        tx,
        { blockId: b, profileId: P, idx: place, activeFrom, activeTo },
        weekdays,
      );
    };
    const dueOn = async (id: number, day: string) =>
      (
        await tx
          .select({ id: schema.programAssignments.id })
          .from(schema.programAssignments)
          .where(and(eq(schema.programAssignments.id, id), assignmentDueOn(day)))
      ).length === 1;
    // The origin, literals on the assertion side: a stored 1 is Monday 2026-10-12; a stored 0 is Sunday.
    const mondays = await mk('2026-10-01', null, [1], 'same');
    assert.equal(
      await dueOn(mondays, '2026-10-12'),
      true,
      'FAM-1 5: a stored 1 is due on Monday 2026-10-12',
    );
    assert.equal(
      await dueOn(mondays, '2026-10-11'),
      false,
      'FAM-1 5: a stored 1 is not due on Sunday',
    );
    assert.equal(
      await dueOn(mondays, '2026-10-13'),
      false,
      'FAM-1 5: a stored 1 is not due on Tuesday',
    );
    const sundays = await mk('2026-10-01', null, [0], 'fam-1-5-sun');
    assert.equal(
      await dueOn(sundays, '2026-10-11'),
      true,
      'FAM-1 5: a stored 0 is due on Sunday 2026-10-11',
    );
    // The range, inclusive at both ends.
    const ranged = await mk('2026-10-05', '2026-10-09', WEEKDAYS, 'fam-1-5-range');
    assert.equal(await dueOn(ranged, '2026-10-04'), false, 'FAM-1 5: not due before its first day');
    assert.equal(await dueOn(ranged, '2026-10-05'), true, 'FAM-1 5: due on its first day');
    assert.equal(
      await dueOn(ranged, '2026-10-09'),
      true,
      'FAM-1 5: due on its LAST day (inclusive)',
    );
    assert.equal(
      await dueOn(ranged, '2026-10-10'),
      false,
      'FAM-1 5: not due the day after its last',
    );
    // A hidden assignment is never due, whatever weekday rows it keeps; a hidden weekday row is not a day.
    const hidden = await mk('2026-10-01', null, WEEKDAYS, 'fam-1-5-hidden');
    await tx
      .update(schema.programAssignments)
      .set({ deletedAt: new Date() })
      .where(eq(schema.programAssignments.id, hidden));
    assert.equal(
      await dueOn(hidden, '2026-10-12'),
      false,
      'FAM-1 5: a hidden assignment is never due',
    );
    const hiddenDay = await mk('2026-10-01', null, [1], 'fam-1-5-hidden-day');
    await tx
      .update(schema.programAssignmentWeekdays)
      .set({ deletedAt: new Date() })
      .where(eq(schema.programAssignmentWeekdays.assignmentId, hiddenDay));
    assert.equal(
      await dueOn(hiddenDay, '2026-10-12'),
      false,
      'FAM-1 5: a hidden weekday row is not a due day',
    );
  });
  console.log(
    '✓ FAM-1 5: due on a day is a weekday lookup with 0 = Sunday (literals), inclusive at both ends of the range, never through a hidden assignment or a hidden weekday row',
  );

  // ── (c2) Beta 1 chunk 2w 2w4: due on a day follows the weekday row's own dates ──────────────────────
  // Each assignment is open from long before, so only the weekday row's period decides. Both ends
  // are inclusive; a row with no `effective_from` applies from its assignment's first day.
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const P = await mkKid(
      tx,
      await householdOfBlock(tx, await mkTemplateBlock(exec, A_SCOPE, 'chunk-2w-2w4-home')),
      'Dated weekday probe',
    );
    const D = '2026-10-12'; // a Monday: a stored 1
    let place = 0;
    const mondayRow = async (
      activeFrom: string,
      period: { effectiveFrom: string | null; effectiveTo: string | null },
      slug: string,
    ) => {
      place += 1;
      const blockId = await mkTemplateBlock(exec, A_SCOPE, slug);
      const id = await mkAssignment(tx, { blockId, profileId: P, idx: place, activeFrom });
      await tx
        .insert(schema.programAssignmentWeekdays)
        .values({ assignmentId: id, weekday: 1, ...period });
      return id;
    };
    const dueOn = async (id: number, day: string) =>
      (
        await tx
          .select({ id: schema.programAssignments.id })
          .from(schema.programAssignments)
          .where(and(eq(schema.programAssignments.id, id), assignmentDueOn(day)))
      ).length === 1;
    const fromD = await mondayRow(
      '2026-09-01',
      { effectiveFrom: D, effectiveTo: null },
      'chunk-2w-2w4-from',
    );
    assert.equal(await dueOn(fromD, D), true, 'chunk 2w 2w4: a weekday row from D is due on D');
    assert.equal(
      await dueOn(fromD, addDays(D, -7)),
      false,
      'chunk 2w 2w4: a weekday row from D is not due on the same weekday a week before D',
    );
    const toD = await mondayRow(
      '2026-09-01',
      { effectiveFrom: '2026-09-07', effectiveTo: D },
      'chunk-2w-2w4-to',
    );
    assert.equal(
      await dueOn(toD, D),
      true,
      'chunk 2w 2w4: a weekday row whose last day is D is due on D (the last day is inclusive)',
    );
    assert.equal(
      await dueOn(toD, addDays(D, 7)),
      false,
      'chunk 2w 2w4: a weekday row whose last day is D is not due on the same weekday a week after D',
    );
    // 🔴 The one deliberately UNDATED weekday row in these proofs: a row Put on wrote before chunk 2w
    // 2w4 has no `effective_from`, and is due from its assignment's first day. Migration (f) refuses
    // such a row and dates every old one, so it is written here in the state before (f): its CHECK is
    // dropped inside this rolled-back transaction. The read keeps the fallback until a later change
    // removes it. Every other fixture dates its rows, as Put on now writes them.
    await withoutWeekdayFromCheck(tx);
    const undated = await mondayRow(
      D,
      { effectiveFrom: null, effectiveTo: null },
      'chunk-2w-2w4-undated',
    );
    assert.equal(
      await dueOn(undated, D),
      true,
      'chunk 2w 2w4: a weekday row with no effective_from is due from its assignment’s first day',
    );
    assert.equal(
      await dueOn(undated, addDays(D, 7)),
      true,
      'chunk 2w 2w4: a weekday row with no effective_from stays due after its assignment’s first day',
    );
    assert.equal(
      await dueOn(undated, addDays(D, -7)),
      false,
      'chunk 2w 2w4: an undated weekday row is not due before its assignment starts (the assignment’s own bound)',
    );
  });
  console.log(
    '✓ chunk 2w 2w4: due on a day follows the weekday row’s dates, both ends inclusive; an undated row applies from its assignment’s first day',
  );

  // ── (d) the audits, each with positive and negative controls ───────────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    for (const [name, audit] of [
      ['legacy block', assignmentsOnLegacyBlocks],
      ['across households', assignmentsAcrossHouseholds],
      ['overlapping', assignmentsOverlapping],
      ['without weekdays', assignmentsWithoutWeekdays],
    ] as const) {
      assert.deepEqual(
        await audit(tx),
        [],
        `FAM-1 5: on the seeded database, no assignment is ${name}`,
      );
    }
    const blockId = await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-audit');
    const bBlock = await mkTemplateBlock(exec, B_SCOPE, 'fam-1-5-audit-b');
    const householdId = await householdOfBlock(tx, blockId);
    const [legacy] = await tx
      .select({ id: schema.programBlocks.id })
      .from(schema.programBlocks)
      .where(
        and(
          eq(schema.programBlocks.kind, PROGRAM_BLOCK_KIND.legacy),
          eq(schema.programBlocks.householdId, householdId),
        ),
      )
      .orderBy(schema.programBlocks.id)
      .limit(1);
    const P = await mkKid(tx, householdId, 'Audit probe');
    let place = 10;
    const assign = (over: Partial<AssignmentInsert>, weekdays: readonly number[] = [1]) =>
      mkAssignment(tx, { blockId, profileId: P, idx: (place += 1), ...over }, weekdays);
    // Negative controls: a closed row and one starting the day after its last day.
    await assign({ activeTo: '2026-11-08' });
    await assign({ activeFrom: '2026-11-09' });
    // A later-ID row with EARLIER dates, the day before the other's first: the audit's second arm.
    const reversedBlock = await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-reversed');
    await assign({ blockId: reversedBlock, activeFrom: '2026-12-01' });
    await assign({ blockId: reversedBlock, activeFrom: '2026-11-01', activeTo: '2026-11-30' });
    // A hidden row and a live one with the same start (taken off before it started, put on again).
    const hiddenBlock = await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-hidden-again');
    const hiddenFirst = await assign({ blockId: hiddenBlock, activeFrom: '2026-12-05' });
    await tx
      .update(schema.programAssignments)
      .set({ deletedAt: new Date() })
      .where(eq(schema.programAssignments.id, hiddenFirst));
    await assign({ blockId: hiddenBlock, activeFrom: '2026-12-05' });
    // A hidden assignment with no weekday row is not flagged by the weekday audit.
    const hiddenNoDays = await assign(
      { blockId: await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-hidden-nodays') },
      [],
    );
    await tx
      .update(schema.programAssignments)
      .set({ deletedAt: new Date() })
      .where(eq(schema.programAssignments.id, hiddenNoDays));
    // Positive controls, one per audit (the overlap one starts ON another row's last day).
    const onLegacy = await assign({ blockId: legacy.id });
    const across = await assign({ blockId: bBlock });
    const overlapBase = await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-overlap');
    await assign({ blockId: overlapBase, activeTo: '2026-11-10' });
    const overlap = await assign({ blockId: overlapBase, activeFrom: '2026-11-10' });
    const noDays = await assign(
      { blockId: await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-nodays') },
      [],
    );
    assert.deepEqual(
      await assignmentsOnLegacyBlocks(tx),
      [onLegacy],
      'FAM-1 5: an assignment to a legacy block is flagged',
    );
    assert.deepEqual(
      await assignmentsAcrossHouseholds(tx),
      [across],
      'FAM-1 5: an assignment across households is flagged',
    );
    assert.deepEqual(
      await assignmentsOverlapping(tx),
      [overlap],
      "FAM-1 5: a row starting on another's last day is flagged, the day after is not",
    );
    assert.deepEqual(
      await assignmentsWithoutWeekdays(tx),
      [noDays],
      'FAM-1 5: a live assignment with no weekday row is flagged',
    );
    // Hidden rows: still flagged by the legacy and cross-household audits (the runbook deletes hidden
    // rows too); excluded from the overlap and weekday audits, which the controls above prove.
    for (const id of [onLegacy, across]) {
      await tx
        .update(schema.programAssignments)
        .set({ deletedAt: new Date() })
        .where(eq(schema.programAssignments.id, id));
    }
    assert.deepEqual(
      await assignmentsOnLegacyBlocks(tx),
      [onLegacy],
      'FAM-1 5: a hidden legacy-block assignment is still flagged',
    );
    assert.deepEqual(
      await assignmentsAcrossHouseholds(tx),
      [across],
      'FAM-1 5: a hidden cross-household assignment is still flagged',
    );
  });
  console.log(
    '✓ FAM-1 5: an assignment to a legacy block, across households, overlapping another of its program, or with no weekday row is each flagged; the controls (closed then next day, reversed ids, hidden then again, hidden with no days) are not',
  );

  // ── (e) the household delete: out of order is refused by name; in order commits ───────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const blockId = await mkTemplateBlock(exec, A_SCOPE, 'fam-1-5-erase');
    const P = await mkKid(tx, await householdOfBlock(tx, blockId), 'Erase order probe');
    const [a] = await tx
      .insert(schema.programAssignments)
      .values({
        publicId: newId(),
        blockId,
        profileId: P,
        idx: 0,
        activeFrom: '2026-11-02',
        deletedAt: new Date(),
      })
      .returning({ id: schema.programAssignments.id });
    await tx.insert(schema.programAssignmentWeekdays).values({
      assignmentId: a.id,
      weekday: 3,
      effectiveFrom: '2026-11-02',
      deletedAt: new Date(),
    });
    // Every row here is HIDDEN: a hidden row still holds its FK.
    await expectRejectedBy(
      'program_assignment_weekdays_assignment_fkey',
      () => tx.delete(schema.programAssignments).where(eq(schema.programAssignments.id, a.id)),
      tx,
    );
    await tx
      .delete(schema.programAssignmentWeekdays)
      .where(eq(schema.programAssignmentWeekdays.assignmentId, a.id));
    await expectRejectedBy(
      'program_assignments_block_id_program_blocks_id_fk',
      () => tx.delete(schema.programBlocks).where(eq(schema.programBlocks.id, blockId)),
      tx,
    );
    await expectRejectedBy(
      'program_assignments_profile_id_profiles_id_fk',
      () => tx.delete(schema.profiles).where(eq(schema.profiles.id, P)),
      tx,
    );
    await tx.delete(schema.programAssignments).where(eq(schema.programAssignments.id, a.id));
    await tx.delete(schema.programBlocks).where(eq(schema.programBlocks.id, blockId));
    await tx.delete(schema.profiles).where(eq(schema.profiles.id, P));
  });
  console.log(
    "✓ FAM-1 5: an assignment (hidden or not) refuses its block's and its athlete's delete, and its weekday rows refuse its own; weekday rows, then assignments, then blocks and profiles commits",
  );
}

// ── Lane A tech-debt: four CHECKs added NOT VALID (0029), validated (0031) ────────────────────────

/** The four constraints 0029 added NOT VALID and 0031 validates, each with its table. */
const TECH_DEBT_CHECKS = [
  ['program_blocks', 'program_blocks_name_length_check'],
  ['ramp_targets', 'ramp_targets_target_value_not_nan_check'],
  ['entries', 'entries_value_num_check'],
  ['entry_set_quantities', 'entry_set_quantities_value_num_not_nan_check'],
] as const;

/**
 * Whether `conname` on `table` is validated, or `undefined` when there is no such constraint.
 * Scoped by table: `conname` is unique only per relation.
 */
async function isValidated(table: string, conname: string): Promise<boolean | undefined> {
  const [row] = rowsOf<{ convalidated: boolean }>(
    await db.execute(sql`SELECT convalidated FROM pg_constraint
      WHERE conname = ${conname} AND conrelid = ${table}::regclass`),
  );
  return row?.convalidated;
}

/**
 * A constraint is still NOT VALID. Use this, not a bare assertion: the migration that validates it runs
 * under this code first (`./last-deploy`), and names `proof` in its file.
 */
export async function assertNotYetValidated(
  proof: AcceptingProof,
  table: string,
  conname: string,
  message: string,
): Promise<void> {
  const validated = await isValidated(table, conname);
  if (accepts(proof, validated === true)) return;
  assert.equal(validated, false, message);
}

async function verifyTechDebtChecks({ A_SCOPE }: VerifyContext): Promise<void> {
  // ── (a) each exists and is VALIDATED by 0031, and the name bound is its const ──────────────────────
  // ⚠️ Read straight off the migrations, BEFORE (c) below drops and re-adds the name CHECK inside a
  // rolled-back transaction (the TEN-2c lesson, verify.ts: a re-added constraint would make this read
  // measure itself). (c) re-reads it afterwards, so a (c) that commits fails there. One assertion per
  // constraint, so a mutation that drops one VALIDATE is caught by that constraint's own message.
  for (const [table, conname] of TECH_DEBT_CHECKS) {
    assert.equal(
      await isValidated(table, conname),
      true,
      `lane A tech-debt: ${conname} is VALIDATED by 0031`,
    );
  }
  await assertUpperBoundIs('program_blocks_name_length_check', PROGRAM_NAME_MAX);
  console.log(
    '✓ lane A tech-debt: the program-name, NaN and entries-value CHECKs exist and are validated; the name bound is PROGRAM_NAME_MAX',
  );

  // ── (b) each refuses what it names, by name, and accepts the bounds ────────────────────────────────
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const blockId = await mkTemplateBlock(exec, A_SCOPE, 'td-checks');
    const householdId = await householdOfBlock(tx, blockId);
    const block = (name: string) =>
      tx
        .insert(schema.programBlocks)
        .values({ publicId: newId(), householdId, slug: `td-${newId()}`, name });
    // Code points, not bytes: astral characters are 4 bytes each, so a byte-counting CHECK fails here.
    await assert.doesNotReject(
      tx.transaction(async () => {
        await block(astral(PROGRAM_NAME_MAX));
        await block('L');
      }),
      'lane A tech-debt: a block name of PROGRAM_NAME_MAX code points, and of one, is accepted',
    );
    await expectRejectedBy(
      'program_blocks_name_length_check',
      () => block(astral(PROGRAM_NAME_MAX + 1)),
      tx,
    );
    await expectRejectedBy('program_blocks_name_length_check', () => block('   '), tx);

    // entries.value_num: refused negative and NaN, on an UPDATE of an existing reading.
    const [reading] = await tx
      .select({ id: schema.entries.id })
      .from(schema.entries)
      .where(sql`${schema.entries.valueNum} is not null`)
      .orderBy(schema.entries.id)
      .limit(1);
    assert.ok(reading, 'lane A tech-debt: a logged reading exists to probe');
    const setReading = (v: string) =>
      tx.update(schema.entries).set({ valueNum: v }).where(eq(schema.entries.id, reading.id));
    await expectRejectedBy('entries_value_num_check', () => setReading('-1'), tx);
    await expectRejectedBy('entries_value_num_check', () => setReading('NaN'), tx);
    await assert.doesNotReject(
      tx.transaction(async () => {
        await setReading('0');
      }),
      'lane A tech-debt: a reading of 0 is accepted',
    );

    // entry_set_quantities.value_num: NaN refused (the older `>= 0` CHECK admits it).
    const [quantity] = await tx
      .select({ id: schema.entrySetQuantities.id })
      .from(schema.entrySetQuantities)
      .orderBy(schema.entrySetQuantities.id)
      .limit(1);
    assert.ok(quantity, 'lane A tech-debt: a logged quantity exists to probe');
    await expectRejectedBy(
      'entry_set_quantities_value_num_not_nan_check',
      () =>
        tx
          .update(schema.entrySetQuantities)
          .set({ valueNum: 'NaN' })
          .where(eq(schema.entrySetQuantities.id, quantity.id)),
      tx,
    );

    // ramp_targets.target_value: NaN refused; a real target accepted.
    const P = await mkKid(tx, householdId, 'Ramp probe');
    const [{ metricKey }] = await tx
      .select({ metricKey: schema.metricDefinitions.key })
      .from(schema.metricDefinitions)
      .orderBy(schema.metricDefinitions.key)
      .limit(1);
    const ramp = (targetValue: string, weekStart: string) =>
      tx
        .insert(schema.rampTargets)
        .values({ publicId: newId(), profileId: P, metricKey, weekStart, targetValue });
    await expectRejectedBy(
      'ramp_targets_target_value_not_nan_check',
      () => ramp('NaN', '2026-11-09'),
      tx,
    );
    await assert.doesNotReject(
      tx.transaction(async () => {
        await ramp('10', '2026-11-16');
      }),
      'lane A tech-debt: a real ramp target is accepted',
    );
  });

  // ── (c) why the production read gates each merge, and what a failed 0031 needs ──────────────────
  // A demonstration of Postgres's behaviour on THIS constraint, not a guard on 0031 (no mutation makes
  // it red): it drops the migrated CHECK, plants a violator, re-adds the CHECK NOT VALID (as 0029 did),
  // and shows (1) the violator's soft delete is refused, so a failed 0031 is repaired by fixing the
  // value, never by hiding the row (0031's header), and (2) VALIDATE refuses the violator by name, so
  // one bad row aborts 0031. `pg_get_constraintdef` appends ` NOT VALID` to an unvalidated constraint,
  // so the re-added definition is asserted equal to the validated one plus that suffix: the copy below
  // cannot drift from 0029.
  const migratedDef = await constraintDef('program_blocks_name_length_check');
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const householdId = await householdOfBlock(
      tx,
      await mkTemplateBlock(exec, A_SCOPE, 'td-window'),
    );
    await tx.execute(
      sql`ALTER TABLE program_blocks DROP CONSTRAINT program_blocks_name_length_check`,
    );
    const [bad] = await tx
      .insert(schema.programBlocks)
      .values({
        publicId: newId(),
        householdId,
        slug: `td-${newId()}`,
        name: 'x'.repeat(PROGRAM_NAME_MAX + 1),
      })
      .returning({ id: schema.programBlocks.id });
    await tx.execute(sql`ALTER TABLE program_blocks ADD CONSTRAINT program_blocks_name_length_check
      CHECK (char_length(btrim(name)) >= 1 and char_length(name) <= 60) NOT VALID`); // DDL takes no parameter; the equality below ties this 60 to 0029's
    const [{ def: readded }] = rowsOf<{ def: string }>(
      await tx.execute(sql`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname = 'program_blocks_name_length_check'`),
    );
    assert.equal(
      readded,
      `${migratedDef} NOT VALID`,
      'lane A tech-debt: the re-added CHECK is exactly the migrated one, NOT VALID',
    );
    await expectRejectedBy(
      'program_blocks_name_length_check',
      () =>
        tx
          .update(schema.programBlocks)
          .set({ deletedAt: new Date() })
          .where(eq(schema.programBlocks.id, bad.id)),
      tx,
    );
    await expectRejectedBy(
      'program_blocks_name_length_check',
      () =>
        tx.execute(
          sql`ALTER TABLE program_blocks VALIDATE CONSTRAINT program_blocks_name_length_check`,
        ),
      tx,
    );
  });
  // (c) rolled back: the migrated constraint is still the one 0031 validated.
  assert.equal(
    await isValidated('program_blocks', 'program_blocks_name_length_check'),
    true,
    'lane A tech-debt: (c) left the migrated name CHECK as it was',
  );
  console.log(
    '✓ lane A tech-debt: a long or blank block name, a negative or NaN reading, a NaN quantity and a NaN ramp target are each refused by name; the bounds are accepted; and on an existing bad row a NOT VALID CHECK refuses its soft delete and VALIDATE refuses the row, which is why the production read gates each merge',
  );
}

// ── Beta 1 G1 chunk 1 (a): the value-origin columns and the never-copy mark ──────────────────────

/**
 * The six columns (a) adds, each with its table and catalog type. All nullable, no default: K4's five,
 * and `entries.amended` (spec § Delta 7), which every row before the G1 writers reads as "not amended".
 */
const CHUNK_1A_COLUMNS = [
  ['entries', 'amended', 'boolean'],
  ['entry_sets', 'reps_origin', 'text'],
  ['entry_sets', 'reps_origin_set', 'integer'],
  ['entry_set_quantities', 'value_origin', 'text'],
  ['entry_set_quantities', 'origin_set', 'integer'],
  ['entry_set_quantities', 'no_copy', 'boolean'],
] as const;

/**
 * Migration (a) (`docs/plans/beta1-g1-chunk-1-migrations.md` § (a)). Behaviour first, catalog last:
 * each CHECK refuses `'unknown'` (the READ-only origin, never stored) and set `0`, and accepts every
 * member, set `1` and NULL; then each origin CHECK's literals equal `VALUE_ORIGINS` both ways. The
 * parity read runs last because it also sees a member ADDED to a CHECK, which no probe here reaches
 * (mutation `760`), while a member dropped is already refused by the acceptance probe.
 *
 * Probes UPDATE an existing set and quantity inside {@link rolledBack}: the database holds logged
 * rows from `verify.ts`'s fixtures, and an UPDATE is checked exactly as an insert is.
 */
async function verifyChunk1a({ A_SCOPE }: VerifyContext): Promise<void> {
  for (const [table, column, type] of CHUNK_1A_COLUMNS) {
    assert.deepEqual(
      await columnCatalogShape(table, column),
      { data_type: type, is_nullable: 'YES', column_default: null },
      `chunk 1 (a): ${table}.${column} is a nullable ${type} with no default`,
    );
  }

  await rolledBack(async (tx) => {
    const [set] = await tx
      .select({ id: schema.entrySets.id })
      .from(schema.entrySets)
      .orderBy(schema.entrySets.id)
      .limit(1);
    const [quantity] = await tx
      .select({ id: schema.entrySetQuantities.id })
      .from(schema.entrySetQuantities)
      .orderBy(schema.entrySetQuantities.id)
      .limit(1);
    assert.ok(set && quantity, 'chunk 1 (a): a logged set and quantity exist to probe');

    // An insert that leaves `amended` to DEFAULT (what every deployed writer sends) stores NULL.
    const blockId = await mkTemplateBlock(asTx(tx), A_SCOPE, 'chunk-1a');
    const {
      amended: _amended,
      prescriptionId: _prescriptionId,
      prescriptionSet: _prescriptionSet,
      ...entryBase
    } = await probeEntryBase(tx, blockId, 'chunk 1 (a)');
    const [inserted] = await tx
      .insert(schema.entries)
      // Out of the template's superset slot, which uq_entries_superset_order keeps to one row.
      .values({
        ...entryBase,
        publicId: newId(),
        clientId: newId(),
        supersetId: null,
        supersetOrder: null,
      })
      .returning({ id: schema.entries.id, amended: schema.entries.amended });
    assert.equal(
      inserted.amended,
      null,
      'chunk 1 (a): an entries insert that omits amended stores NULL',
    );
    const setEntry = (v: Partial<typeof schema.entries.$inferInsert>) =>
      tx.update(schema.entries).set(v).where(eq(schema.entries.id, inserted.id));
    // TRUE or NULL, never FALSE: the revive clears the mark with NULL (board migrations-3).
    await expectRejectedBy('entries_amended_check', () => setEntry({ amended: false as true }), tx);
    await assert.doesNotReject(
      tx.transaction(async () => {
        await setEntry({ amended: true });
        await setEntry({ amended: null });
      }),
      'chunk 1 (a): entries.amended accepts TRUE and NULL',
    );
    const setSet = (v: Partial<typeof schema.entrySets.$inferInsert>) =>
      tx.update(schema.entrySets).set(v).where(eq(schema.entrySets.id, set.id));
    const setQuantity = (v: Partial<typeof schema.entrySetQuantities.$inferInsert>) =>
      tx
        .update(schema.entrySetQuantities)
        .set(v)
        .where(eq(schema.entrySetQuantities.id, quantity.id));

    // `unknown` reads as an origin (READ_VALUE_ORIGINS) but is a NULL column, never a stored word.
    await expectRejectedBy(
      'entry_sets_reps_origin_check',
      () => setSet({ repsOrigin: 'unknown' as ValueOrigin }),
      tx,
    );
    await expectRejectedBy(
      'entry_set_quantities_value_origin_check',
      () => setQuantity({ valueOrigin: 'unknown' as ValueOrigin }),
      tx,
    );
    await expectRejectedBy(
      'entry_sets_reps_origin_set_check',
      () => setSet({ repsOriginSet: 0 }),
      tx,
    );
    await expectRejectedBy(
      'entry_set_quantities_origin_set_check',
      () => setQuantity({ originSet: 0 }),
      tx,
    );
    // TRUE or NULL, never FALSE: a writer clears the mark with NULL (the read shape is `true | absent`).
    await expectRejectedBy(
      'entry_set_quantities_no_copy_check',
      () => setQuantity({ noCopy: false as true }),
      tx,
    );
    for (const origin of VALUE_ORIGINS) {
      await assert.doesNotReject(
        tx.transaction(async () => {
          await setSet({ repsOrigin: origin, repsOriginSet: 1 });
          await setQuantity({ valueOrigin: origin, originSet: 1, noCopy: true });
          await setSet({ repsOriginSet: 2 }); // `>= 1`, not `= 1`: a copy from set 2
          await setQuantity({ originSet: 2 });
        }),
        `chunk 1 (a): a set's reps_origin and a quantity's value_origin accept '${origin}', with set 1`,
      );
    }
    await assert.doesNotReject(
      tx.transaction(async () => {
        await setSet({ repsOrigin: null, repsOriginSet: null });
        await setQuantity({ valueOrigin: null, originSet: null, noCopy: null });
      }),
      'chunk 1 (a): every new column accepts NULL (a row logged before origins reads unknown)',
    );
  });

  await assertCheckCoversConst('entry_sets_reps_origin_check', VALUE_ORIGINS);
  await assertCheckCoversConst('entry_set_quantities_value_origin_check', VALUE_ORIGINS);
  console.log(
    "✓ chunk 1 (a): the six new columns (five origins, entries.amended) are nullable with no default, and an entries insert that omits amended stores NULL; 'unknown', set 0, no_copy FALSE and amended FALSE are refused by name, every VALUE_ORIGINS member, sets 1 and 2 and NULL accepted; both origin CHECKs equal VALUE_ORIGINS both ways",
  );
}

// ── Beta 1 G1 chunk 1 (d): the admissions table ─────────────────────────────────────────────────

/** The table's columns, with catalog type and nullability. No default except the two timestamps. */
const CHUNK_1D_COLUMNS = [
  ['email', 'text', 'YES'],
  ['expires_at', 'timestamp with time zone', 'NO'],
  ['used_at', 'timestamp with time zone', 'YES'],
  ['used_client_id', 'uuid', 'YES'],
  ['household_id', 'bigint', 'YES'],
] as const;

/**
 * Migration (d) (`docs/plans/beta1-g1-chunk-1-migrations.md` § (d), spec K13 and § Delta 4). Every
 * CHECK refuses one bad row per arm, by name; each bad row violates only that CHECK (and were one to
 * violate two, Postgres would report the first by name). Then the two keys: a second live
 * create admission for one email is refused, while a join and a create admission for one email
 * coexist (the predicate leaves joins out); and one `used_client_id` is refused twice. The erasure
 * side (P1, P2 and P7 with a planted row) is `verify/erasure.ts`'s.
 *
 * No writer exists yet (chunk 2w's), so the probes insert directly, inside {@link rolledBack}.
 */
async function verifyChunk1d(): Promise<void> {
  for (const [column, type, nullable] of CHUNK_1D_COLUMNS) {
    assert.deepEqual(
      await columnCatalogShape('admissions', column),
      { data_type: type, is_nullable: nullable, column_default: null },
      `chunk 1 (d): admissions.${column} is ${nullable === 'YES' ? 'a nullable' : 'a NOT NULL'} ${type} with no default`,
    );
  }

  await rolledBack(async (tx) => {
    const [household] = await tx
      .select({ id: schema.households.id })
      .from(schema.households)
      .orderBy(schema.households.id)
      .limit(1);
    assert.ok(household, 'chunk 1 (d): a household exists to probe');
    const expiresAt = new Date(Date.now() + 86_400_000);
    const used = { usedAt: new Date(), email: null, householdId: household.id };
    const add = (v: Partial<typeof schema.admissions.$inferInsert>) =>
      tx.insert(schema.admissions).values({ expiresAt, ...v });

    // The email's shape: lower-case, printable ASCII, and one unbroken token with an '@'. An unused
    // create row each. The no-break space (U+00A0) and zero-width space (U+200B) rows are the reason
    // the class is `[!-~]`, not `\S`: `\S` accepts a zero-width space under any ctype, and a no-break
    // space under a C or libc one, PGlite's (decision 5, 2026-12-11). Keep both rows.
    await expectRejectedBy(
      'admissions_email_shape_check',
      () => add({ email: 'Invitee@example.test' }),
      tx,
    );
    for (const email of ['', 'a b@c', 'a@b\t', 'nobody', 'a\u00a0b@c', 'a\u200b@c']) {
      await expectRejectedBy('admissions_email_shape_check', () => add({ email }), tx);
    }
    // The used pair, both ways. Each row is otherwise a valid used row (or a valid unused one).
    await expectRejectedBy(
      'admissions_used_pair_check',
      () => add({ ...used, usedClientId: null }),
      tx,
    );
    await expectRejectedBy(
      'admissions_used_pair_check',
      () => add({ email: 'pair@example.test', usedClientId: newId() }),
      tx,
    );
    // An unused row with no email.
    await expectRejectedBy('admissions_unused_has_email_check', () => add({}), tx);
    // A used row that kept its email, and a used row with no household.
    await expectRejectedBy(
      'admissions_used_cleared_check',
      () => add({ ...used, usedClientId: newId(), email: 'kept@example.test' }),
      tx,
    );
    await expectRejectedBy(
      'admissions_used_cleared_check',
      () => add({ ...used, usedClientId: newId(), householdId: null }),
      tx,
    );
    // A row used after it expired (decision 6, 2026-12-11).
    await expectRejectedBy(
      'admissions_used_before_expiry_check',
      () =>
        add({ ...used, usedClientId: newId(), expiresAt: new Date(used.usedAt.getTime() - 1000) }),
      tx,
    );
    // The household FK.
    await expectRejectedBy(
      'admissions_household_id_households_id_fk',
      () => add({ ...used, usedClientId: newId(), householdId: -1 }),
      tx,
    );

    // Each kind is storable: a create admission, a join admission, a used one; and an ASCII address
    // with punctuation, and a row used at the very instant it expires (the bound is inclusive).
    const clientId = newId();
    await assert.doesNotReject(
      tx.transaction(async () => {
        await add({ email: 'invitee@example.test' });
        await add({
          email: 'joiner@example.test',
          ...(await joinAdmissionValues(asTx(tx), household.id)),
        });
        await add({ ...used, usedClientId: clientId });
        await add({ email: "o'neil.a+b_c-d@sub.example.test" });
        await add({ ...used, usedClientId: newId(), expiresAt: used.usedAt });
      }),
      'chunk 1 (d): a create, a join and a used admission are each storable, as are an ASCII address with punctuation and a row used as it expires',
    );

    // The email key: a second live create admission for one email is refused, an expired one included
    // (D4: the correction replaces it in one transaction); a join for that email coexists.
    await expectRejectedBy(
      ADMISSION_LIVE_CREATE_EMAIL_UNIQUE_INDEX,
      () => add({ email: 'invitee@example.test' }),
      tx,
    );
    await add({ email: 'expired@example.test', expiresAt: new Date(Date.now() - 86_400_000) });
    await expectRejectedBy(
      ADMISSION_LIVE_CREATE_EMAIL_UNIQUE_INDEX,
      () => add({ email: 'expired@example.test' }),
      tx,
    );
    await assert.doesNotReject(
      tx.transaction(async () => {
        await add({
          email: 'invitee@example.test',
          ...(await joinAdmissionValues(asTx(tx), household.id)),
        });
      }),
      'chunk 1 (d): a join admission and a create admission for one email coexist',
    );

    // The client id key, not partial: one used_client_id is refused twice.
    await expectRejectedBy(
      ADMISSION_USED_CLIENT_ID_UNIQUE_INDEX,
      () => add({ ...used, usedClientId: clientId }),
      tx,
    );
    // …and the key carries no predicate (ADR 0008 3.4). The refusal above passes under a partial
    // index too (`WHERE used_client_id IS NOT NULL` still holds both rows), so the definition is read.
    const [clientIdKey] = (
      await tx.execute(
        sql`select indexdef from pg_indexes where indexname = ${ADMISSION_USED_CLIENT_ID_UNIQUE_INDEX}`,
      )
    ).rows as { indexdef: string }[];
    assert.equal(
      clientIdKey?.indexdef,
      `CREATE UNIQUE INDEX ${ADMISSION_USED_CLIENT_ID_UNIQUE_INDEX} ON public.admissions USING btree (used_client_id)`,
      'chunk 1 (d): the used_client_id key is unique on the column alone, with no WHERE',
    );
  });

  console.log(
    '✓ chunk 1 (d): admissions has its five columns as specified; each CHECK refuses one bad row per arm by name (an upper-case email, an empty one, an inner space, a trailing tab, no @, a no-break space, a zero-width space; used_at without the client id and the reverse; an unused row with no email; a used row that kept its email or has no household; a row used after it expired), and the FK refuses an unknown household; a create, a join and a used admission are storable, as are an ASCII address with punctuation and a row used as it expires; a second live create admission for one email is refused (an expired one too), a join for it coexists; one used_client_id is refused twice, by a key with no WHERE',
  );
}

// ── JOIN-1 PR 1: an invite's public id, its sender, and one live row per address ─────────────────

/**
 * `docs/plans/beta1-join.md`, J1 and PR 1. Each bad row breaks the shape CHECK alone, and the same row
 * with that one column put right is stored first, so no refusal can come from anything else. Then the
 * three keys. That an erasure deletes an invite before its sender is `verify/erasure.ts`'s P2.
 */
async function verifyJoinInvites(): Promise<void> {
  for (const [column, type] of [
    ['public_id', 'uuid'],
    ['invited_by_member_id', 'bigint'],
  ] as const) {
    assert.deepEqual(
      await columnCatalogShape('admissions', column),
      { data_type: type, is_nullable: 'YES', column_default: null },
      `JOIN-1 1: admissions.${column} is a nullable ${type} with no default`,
    );
  }

  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const expiresAt = new Date(Date.now() + 86_400_000);
    const newHousehold = async (name: string) => {
      const [row] = await tx
        .insert(schema.households)
        .values({ publicId: newId(), name })
        .returning({ id: schema.households.id });
      return row.id;
    };
    const householdId = await newHousehold('Invites');
    const join = await joinAdmissionValues(exec, householdId);
    const add = (v: Partial<typeof schema.admissions.$inferInsert>) =>
      tx.insert(schema.admissions).values({ expiresAt, ...v });
    const used = () => ({ usedAt: new Date(), usedClientId: newId(), householdId });
    const refusesShape = (v: Partial<typeof schema.admissions.$inferInsert>) =>
      expectRejectedBy(ADMISSION_JOIN_SHAPE_CHECK, () => add(v), tx);

    await assert.doesNotReject(
      tx.transaction(async () => {
        await add({ email: 'invite@example.test', ...join });
        await add({ email: 'create@example.test' });
        await add(used());
        await add({ ...used(), publicId: newId() });
      }),
      'JOIN-1 1: an invite, a create, a used create and a used invite (its public id kept, its sender cleared) are each storable',
    );

    // Unused: the three together or none. Every mix of them is refused.
    const { publicId, invitedByMemberId } = { ...join, publicId: newId() };
    const email = 'mixed@example.test';
    await refusesShape({ email, householdId });
    await refusesShape({ email, publicId });
    await refusesShape({ email, invitedByMemberId });
    await refusesShape({ email, householdId, publicId });
    await refusesShape({ email, householdId, invitedByMemberId });
    await refusesShape({ email, publicId, invitedByMemberId });
    // Used: the sender is cleared, with or without a public id.
    await refusesShape({ ...used(), invitedByMemberId });
    await refusesShape({ ...used(), publicId, invitedByMemberId });

    // The sender is a membership that exists, and its key does not cascade or clear (NO ACTION).
    await expectRejectedBy(
      'admissions_invited_by_member_id_household_members_id_fk',
      () => add({ email, householdId, publicId, invitedByMemberId: -1 }),
      tx,
    );
    await expectRejectedBy(
      'admissions_invited_by_member_id_household_members_id_fk',
      () =>
        tx
          .delete(schema.householdMembers)
          .where(eq(schema.householdMembers.id, join.invitedByMemberId)),
      tx,
    );

    // One public id names one row, a used invite's included: a replay reads it after the use.
    const keptId = newId();
    await add({ ...used(), publicId: keptId });
    await expectRejectedBy(
      ADMISSION_PUBLIC_ID_UNIQUE_INDEX,
      () => add({ email, ...join, publicId: keptId }),
      tx,
    );

    // One unused invite per household and address, an expired one included.
    await expectRejectedBy(
      ADMISSION_LIVE_JOIN_UNIQUE_INDEX,
      () => add({ email: 'invite@example.test', ...join, publicId: newId() }),
      tx,
    );
    await add({
      email: 'ended@example.test',
      ...join,
      publicId: newId(),
      expiresAt: new Date(Date.now() - 86_400_000),
    });
    await expectRejectedBy(
      ADMISSION_LIVE_JOIN_UNIQUE_INDEX,
      () => add({ email: 'ended@example.test', ...join, publicId: newId() }),
      tx,
    );
    const other = await joinAdmissionValues(exec, await newHousehold('Invites elsewhere'));
    await assert.doesNotReject(
      tx.transaction(async () => {
        await add({ email: 'invite@example.test', ...other });
        await add({ email: 'second@example.test', ...join, publicId: newId() });
      }),
      'JOIN-1 1: two households may invite one address, and one household two addresses',
    );
  });

  console.log(
    '✓ JOIN-1 1: admissions.public_id and invited_by_member_id are nullable with no default; an unused row holds a household, a public id and a sender together or none of them (each of the six mixes refused), and a used row names no sender; the sender is a real membership, which cannot be deleted while an invite names it; a public id names one row, a used one included; one household has one unused invite per address, an expired one included, and two households may invite one address',
  );
}

// ── Beta 1 G1 chunk 1 (b): the weekday dates, the change-id stamps and the backfill ─────────────────

/** The four columns (b) adds, with their catalog type. All nullable, no default (spec K7). */
const CHUNK_1B_COLUMNS = [
  ['effective_from', 'date'],
  ['effective_to', 'date'],
  ['opened_by_change_id', 'uuid'],
  ['closed_by_change_id', 'uuid'],
] as const;

const WEEKDAY_RANGE_CHECK = 'program_assignment_weekdays_effective_range_check';
const BACKFILL_BEGIN = '-- backfill:weekday-effective-from:begin';
const BACKFILL_END = '-- backfill:weekday-effective-from:end';
/** The guard's bound, as the plan approves it (§ (b)): above this many NULL rows the file rolls back. */
const WEEKDAY_BACKFILL_BOUND = 1000;

/**
 * A migration that carries the weekday backfill, found by its SLUG (the number is fixed at generation,
 * so it is not named here; the `verify/single-values.ts` precedent): its statements in order, comments
 * dropped, the backfill between its markers and its guard (the first `DO` block). (b) and (f) carry the
 * same block. 🔴 No TypeScript copy of either exists: a proof of a lookalike is not a proof of the
 * migration.
 */
function weekdayBackfillMigration(
  slug: string,
  label: string,
): { statements: string[]; backfill: string; guard: string } {
  const dir = new URL('../../migrations/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(`_${slug}.sql`));
  assert.equal(files.length, 1, `${label}: exactly one ${slug} migration ships`);
  const text = readFileSync(new URL(files[0], dir), 'utf8');

  const begins = text.split(BACKFILL_BEGIN).length - 1;
  const ends = text.split(BACKFILL_END).length - 1;
  assert.deepEqual(
    [begins, ends],
    [1, 1],
    `${label}: the backfill markers occur exactly once each`,
  );
  const backfill = text
    .slice(text.indexOf(BACKFILL_BEGIN) + BACKFILL_BEGIN.length, text.indexOf(BACKFILL_END))
    .trim();
  assert.match(
    backfill,
    /^UPDATE program_assignment_weekdays w SET effective_from = a\.active_from\b/,
    `${label}: the text between the markers is the backfill UPDATE`,
  );

  const statements = text.split('--> statement-breakpoint').map((part) =>
    part
      .split('\n')
      .filter((line) => line.trim() !== '' && !line.trim().startsWith('--'))
      .join('\n')
      .trim(),
  );
  const guard = statements.find((st) => st.startsWith('DO $$'));
  assert.ok(guard, `${label}: the migration ships its row guard`);
  return { statements, backfill, guard };
}

/** Migration (b)'s own text (§ (b)); its backfill is the file's last statement. */
function chunk1bMigration(): { statements: string[]; backfill: string; guard: string } {
  const migration = weekdayBackfillMigration('beta1_g1_1b_weekday_dates', 'chunk 1 (b)');
  // The last breakpoint chunk is exactly the marked text: a statement beside the markers would run in
  // production (node-postgres sends the chunk whole) and never here.
  assert.equal(
    migration.statements.at(-1),
    migration.backfill,
    'chunk 1 (b): the last statement is the marked backfill and nothing else',
  );
  return migration;
}

/**
 * The state before migration (f): its CHECK dropped, inside the caller's {@link rolledBack}
 * transaction, so a proof can store the NULL `effective_from` that (b), the undated read and (f)'s own
 * catch-up meet. `IF EXISTS`, so mutation 773 (no CHECK at all) still reaches (f)'s own proof.
 */
async function withoutWeekdayFromCheck(tx: VerifyTx): Promise<void> {
  await tx.execute(
    sql`ALTER TABLE program_assignment_weekdays DROP CONSTRAINT IF EXISTS ${sql.identifier(WEEKDAY_EFFECTIVE_FROM_NOT_NULL_CHECK)}`,
  );
}

/** The message and cause of a statement's failure, or `undefined` when it did not fail. */
async function failureOf(
  tx: VerifyTx,
  fn: (sp: VerifyTx) => Promise<unknown>,
): Promise<{ code?: string; constraint?: string; message: string } | undefined> {
  try {
    await tx.transaction(async (sp) => {
      await fn(sp);
    });
  } catch (e) {
    const cause = (e as { cause?: { code?: string; constraint?: string; message?: string } }).cause;
    return {
      code: cause?.code,
      constraint: cause?.constraint,
      message: cause?.message ?? String(e),
    };
  }
  return undefined;
}

/**
 * Migration (b) (`docs/plans/beta1-g1-chunk-1-migrations.md` § (b)). Migrations run before every
 * fixture (`verify.ts`), so no fixture can show the backfill ran: the proof runs the migration's own
 * backfill text against rows it inserts with NULL, one assignment `active_from` per case, so a wrong
 * join shows as a wrong date rather than merely a date. Then the range CHECK, then the guard at its
 * bound and one past it. Everything inside {@link rolledBack}.
 */
async function verifyChunk1b({ A_SCOPE }: VerifyContext): Promise<void> {
  for (const [column, type] of CHUNK_1B_COLUMNS) {
    assert.deepEqual(
      await columnCatalogShape('program_assignment_weekdays', column),
      { data_type: type, is_nullable: 'YES', column_default: null },
      `chunk 1 (b): program_assignment_weekdays.${column} is a nullable ${type} with no default`,
    );
  }

  const { statements, backfill, guard } = chunk1bMigration();
  await rolledBack(async (tx) => {
    // (b) met NULL rows; since (f) they are refused, so these proofs run in the state before it.
    await withoutWeekdayFromCheck(tx);
    const exec = asTx(tx);
    const blocks: number[] = [];
    for (const n of [1, 2, 3, 4])
      blocks.push(await mkTemplateBlock(exec, A_SCOPE, `chunk-1b-${n}`));
    const kid = await mkKid(tx, await householdOfBlock(tx, blocks[0]), 'Weekday dates probe');
    const gone = new Date('2026-11-30T12:00:00Z');
    // Four assignments, four different starts: two live, two soft-deleted.
    const starts = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-04-06'] as const;
    const assignment: number[] = [];
    for (const [i, activeFrom] of starts.entries()) {
      assignment.push(
        await mkAssignment(tx, {
          blockId: blocks[i],
          profileId: kid,
          idx: i,
          activeFrom,
          deletedAt: i >= 2 ? gone : null,
        }),
      );
    }
    const weekday = async (
      assignmentId: number,
      day: number,
      v: Partial<typeof schema.programAssignmentWeekdays.$inferInsert> = {},
    ) =>
      (
        await tx
          .insert(schema.programAssignmentWeekdays)
          .values({ assignmentId, weekday: day, ...v })
          .returning({
            id: schema.programAssignmentWeekdays.id,
            effectiveFrom: schema.programAssignmentWeekdays.effectiveFrom,
            effectiveTo: schema.programAssignmentWeekdays.effectiveTo,
            openedByChangeId: schema.programAssignmentWeekdays.openedByChangeId,
            closedByChangeId: schema.programAssignmentWeekdays.closedByChangeId,
          })
      )[0];

    // What the deployed putOn sends: no new column. Each stores NULL.
    const liveLive = await weekday(assignment[0], 1);
    assert.deepEqual(
      [
        liveLive.effectiveFrom,
        liveLive.effectiveTo,
        liveLive.openedByChangeId,
        liveLive.closedByChangeId,
      ],
      [null, null, null, null],
      'chunk 1 (b): a weekday insert that omits the four new columns stores NULL in each',
    );
    const cases = [
      [
        "dates a live weekday of a live assignment from that assignment's active_from",
        liveLive.id,
        starts[0],
      ],
      [
        "dates a soft-deleted weekday of a live assignment from that assignment's active_from",
        (await weekday(assignment[1], 2, { deletedAt: gone })).id,
        starts[1],
      ],
      [
        "dates a live weekday of a soft-deleted assignment from that assignment's active_from",
        (await weekday(assignment[2], 3)).id,
        starts[2],
      ],
      [
        "dates a soft-deleted weekday of a soft-deleted assignment from that assignment's active_from",
        (await weekday(assignment[3], 4, { deletedAt: gone })).id,
        starts[3],
      ],
      [
        'keeps the date of a row whose effective_from is already set',
        (await weekday(assignment[0], 5, { effectiveFrom: '2025-12-01' })).id,
        '2025-12-01',
      ],
    ] as const;
    const datesOf = async () =>
      new Map(
        (
          await tx
            .select({
              id: schema.programAssignmentWeekdays.id,
              from: schema.programAssignmentWeekdays.effectiveFrom,
            })
            .from(schema.programAssignmentWeekdays)
        ).map((r) => [r.id, r.from]),
      );

    // The migration's own text, verbatim, not interpolated input. PGlite reports `affectedRows`; the first
    // run's count shows the field is read at all, so the second run's 0 cannot be a missing field.
    const affected = async () =>
      ((await tx.execute(backfill)) as unknown as { affectedRows?: number }).affectedRows;
    const firstRun = await affected();
    const after = await datesOf();
    for (const [what, id, expected] of cases) {
      assert.equal(after.get(id), expected, `chunk 1 (b): the backfill ${what}`);
    }
    // After the cases: a backfill that skips one case fails on that case by name, not on this count.
    assert.ok(
      (firstRun ?? 0) >= 4,
      `chunk 1 (b): the first backfill run updates the four NULL probe rows at least (got ${firstRun})`,
    );
    assert.equal(
      [...after.values()].filter((d) => d === null).length,
      0,
      'chunk 1 (b): after the backfill no weekday row is left NULL (the fixtures’ rows included)',
    );
    assert.equal(await affected(), 0, 'chunk 1 (b): a second run of the backfill touches no row');
    assert.deepEqual(
      await datesOf(),
      after,
      'chunk 1 (b): a second run leaves every date as it was',
    );

    // The range: inclusive both ends, so a single-day period is from = to; reversed is refused by name.
    const setRange = (from: string, to: string) =>
      tx
        .update(schema.programAssignmentWeekdays)
        .set({ effectiveFrom: from, effectiveTo: to })
        .where(eq(schema.programAssignmentWeekdays.id, liveLive.id));
    assert.equal(
      await failureOf(tx, () => setRange('2026-05-04', '2026-05-04')),
      undefined,
      'chunk 1 (b): a single-day period (effective_to = effective_from) is accepted',
    );
    const reversed = await failureOf(tx, () => setRange('2026-05-04', '2026-05-03'));
    assert.deepEqual(
      [reversed?.code, reversed?.constraint],
      ['23514', WEEKDAY_RANGE_CHECK],
      'chunk 1 (b): a reversed period is refused with 23514 by the range CHECK',
    );
    // An open period, and a NULL start (the deployed putOn's row, until (f)), both pass.
    assert.equal(
      await failureOf(tx, (sp) =>
        sp
          .update(schema.programAssignmentWeekdays)
          .set({ effectiveFrom: null, effectiveTo: '2026-05-03' })
          .where(eq(schema.programAssignmentWeekdays.id, liveLive.id)),
      ),
      undefined,
      'chunk 1 (b): a period with no start yet (NULL effective_from) and a last day is accepted',
    );
    // The stamps hold any UUID (validated by the shared uuidSchema, not the database), each in its column.
    const opened = newId();
    const closed = newId();
    const stamped = await tx
      .update(schema.programAssignmentWeekdays)
      .set({ openedByChangeId: opened, closedByChangeId: closed })
      .where(eq(schema.programAssignmentWeekdays.id, liveLive.id))
      .returning({
        opened: schema.programAssignmentWeekdays.openedByChangeId,
        closed: schema.programAssignmentWeekdays.closedByChangeId,
      });
    assert.deepEqual(
      stamped,
      [{ opened, closed }],
      'chunk 1 (b): both change-id stamps store the UUID sent, each in its own column',
    );
  });

  // The guard: at the bound it passes, one past it the migration raises. Every NULL row counts: the
  // first 1,000 are soft-deleted (the live-only weekday key allows them), the 1,001st is live.
  await rolledBack(async (tx) => {
    await withoutWeekdayFromCheck(tx); // the state before (f), as above
    await tx.execute(backfill); // start from zero NULL rows: the fixtures' rows are dated first
    const block = await mkTemplateBlock(asTx(tx), A_SCOPE, 'chunk-1b-guard');
    const kid = await mkKid(tx, await householdOfBlock(tx, block), 'Weekday guard probe');
    const assignmentId = await mkAssignment(tx, { blockId: block, profileId: kid });
    await tx.execute(
      sql`insert into program_assignment_weekdays (assignment_id, weekday, deleted_at)
          select ${assignmentId}, g % 7, now() from generate_series(1, ${WEEKDAY_BACKFILL_BOUND}) g`,
    );
    assert.equal(
      await failureOf(tx, (sp) => sp.execute(guard)),
      undefined,
      `chunk 1 (b): the guard passes at ${WEEKDAY_BACKFILL_BOUND} NULL rows`,
    );
    // The 1,001st row is LIVE (the assignment holds no live weekday), so the raise depends on a live row
    // being counted, not only soft-deleted ones.
    await tx.insert(schema.programAssignmentWeekdays).values({ assignmentId, weekday: 0 });
    const tripped = await failureOf(tx, (sp) => sp.execute(guard));
    assert.match(
      tripped?.message ?? '(it did not raise)',
      /weekday backfill exceeds its approved bound of 1000 rows/,
      `chunk 1 (b): the guard raises at ${WEEKDAY_BACKFILL_BOUND + 1} NULL rows`,
    );
  });

  // The order is the guard's safety argument: the first ALTER takes ACCESS EXCLUSIVE, so the count the
  // guard reads is the count the UPDATE meets. The timeouts are pinned whole: a regenerate could move them.
  assert.deepEqual(
    statements.map((st) => (st.startsWith('SET ') ? st : st.split(/\s+/).slice(0, 2).join(' '))),
    [
      "SET lock_timeout = '5s';",
      "SET statement_timeout = '60s';",
      'ALTER TABLE',
      'ALTER TABLE',
      'ALTER TABLE',
      'ALTER TABLE',
      'ALTER TABLE',
      'DO $$',
      'UPDATE program_assignment_weekdays',
    ],
    'chunk 1 (b): the migration sets its timeouts, alters (taking the lock), guards, then backfills, in that order',
  );

  console.log(
    "✓ chunk 1 (b): the four weekday columns are nullable with no default, and an insert that omits them stores NULL; the migration alters, guards, then backfills; its own backfill text gives a live or soft-deleted weekday of a live or soft-deleted assignment that assignment's active_from, keeps a set date, leaves no NULL and changes nothing on a second run; a single-day period is accepted, and a start-less one too while (f)'s CHECK is dropped, a reversed one refused 23514 by name; the stamps store the UUID sent; a second run touches no row; the last statement is the marked backfill; the guard passes at 1000 NULL rows and raises at 1001 with a live row",
  );
}

// ── Beta 1 G1 chunk 1 (c): the workout_moves table ──────────────────────────────────────────────

/** The table's columns, with catalog type and nullability. No default except the two timestamps. */
const CHUNK_1C_COLUMNS = [
  ['change_id', 'uuid', 'NO'],
  ['profile_id', 'bigint', 'NO'],
  ['assignment_id', 'bigint', 'NO'],
  ['workout_id', 'bigint', 'NO'],
  ['first_due_day', 'date', 'NO'],
  ['from_day', 'date', 'NO'],
  ['to_day', 'date', 'NO'],
  ['reason', 'text', 'YES'],
  ['moved_by', 'bigint', 'YES'],
  ['superseded_at', 'timestamp with time zone', 'YES'],
  ['superseded_by_change_id', 'uuid', 'YES'],
  ['cleared_at', 'timestamp with time zone', 'YES'],
  ['cleared_by_client_id', 'uuid', 'YES'],
] as const;

/**
 * Migration (c) (`docs/plans/beta1-g1-chunk-1-migrations.md` § (c) and its 2026-12-16 amendment;
 * spec K6, K14). Every CHECK refuses one bad row per arm, by name, and the reason CHECK is pinned to
 * `MOVE_REASONS` both ways. Then the keys: the occurrence key refuses a second active row, while a
 * superseded row and a cleared row each let a new active row in (one conjunct each); a superseded row
 * may be cleared too (a move home clears the whole chain, RG23: no one-mark CHECK); one `change_id`
 * is refused twice. Last, deleting a member keeps their move and sets `moved_by` NULL. The erasure
 * side (P1, P2, P7, P8, the `moves` checks and pre-flight (j)) is `verify/erasure.ts`'s.
 *
 * No writer exists yet (chunk 2w's), so the probes insert directly, inside {@link rolledBack}.
 */
async function verifyChunk1c({ A_SCOPE }: VerifyContext): Promise<void> {
  for (const [column, type, nullable] of CHUNK_1C_COLUMNS) {
    assert.deepEqual(
      await columnCatalogShape('workout_moves', column),
      { data_type: type, is_nullable: nullable, column_default: null },
      `chunk 1 (c): workout_moves.${column} is ${nullable === 'YES' ? 'a nullable' : 'a NOT NULL'} ${type} with no default`,
    );
  }
  await assertCheckCoversConst('workout_moves_reason_check', MOVE_REASONS);

  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const blockId = await mkTemplateBlock(exec, A_SCOPE, 'chunk-1c');
    const householdId = await householdOfBlock(tx, blockId);
    const profileId = await mkKid(tx, householdId, 'Moves probe');
    const assignmentId = await mkAssignment(tx, { blockId, profileId });
    const [{ id: workoutId }] = await tx
      .insert(schema.workouts)
      .values({ publicId: newId(), clientId: newId(), blockId, name: 'Moved' })
      .returning({ id: schema.workouts.id });
    const [{ id: member }] = await tx
      .insert(schema.householdMembers)
      .values({
        publicId: newId(),
        householdId,
        clerkUserId: 'user_chunk_1c_probe',
        role: HOUSEHOLD_ROLE.member,
      })
      .returning({ id: schema.householdMembers.id });

    const occurrence = { profileId, assignmentId, workoutId, firstDueDay: '2026-12-07' };
    const row = (v: Partial<typeof schema.workoutMoves.$inferInsert> = {}) => ({
      changeId: newId(),
      ...occurrence,
      fromDay: '2026-12-07',
      toDay: '2026-12-09',
      reason: MOVE_REASON.rest,
      movedBy: member,
      ...v,
    });
    const addIn = (exec: VerifyTx, v: Partial<typeof schema.workoutMoves.$inferInsert> = {}) =>
      exec.insert(schema.workoutMoves).values(row(v));
    const add = (v: Partial<typeof schema.workoutMoves.$inferInsert> = {}) => addIn(tx, v);
    const at = new Date('2026-12-08T12:00:00Z');
    const superseded = { supersededAt: at, supersededByChangeId: newId() };
    const cleared = { clearedAt: at, clearedByClientId: newId(), reason: null, movedBy: null };

    // Each CHECK, one bad row per arm, otherwise valid; CHECKs run before the keys.
    await expectRejectedBy(
      'workout_moves_reason_check',
      () => add({ ...superseded, reason: 'holiday' as MoveReason }),
      tx,
    );
    await expectRejectedBy(
      'workout_moves_days_differ_check',
      () => add({ ...superseded, toDay: '2026-12-07' }),
      tx,
    );
    await expectRejectedBy(
      'workout_moves_superseded_pair_check',
      () => add({ supersededAt: at }),
      tx,
    );
    await expectRejectedBy(
      'workout_moves_superseded_pair_check',
      () => add({ supersededByChangeId: newId() }),
      tx,
    );
    await expectRejectedBy(
      'workout_moves_cleared_pair_check',
      () => add({ ...cleared, clearedByClientId: null }),
      tx,
    );
    await expectRejectedBy(
      'workout_moves_cleared_pair_check',
      () => add({ ...cleared, clearedAt: null }),
      tx,
    );
    await expectRejectedBy(
      'workout_moves_cleared_is_bare_check',
      () => add({ ...cleared, reason: MOVE_REASON.travel }),
      tx,
    );
    await expectRejectedBy(
      'workout_moves_cleared_is_bare_check',
      () => add({ ...cleared, movedBy: member }),
      tx,
    );

    // The chain K14 writes is storable: a first move later superseded, the active second move (no
    // reason: § Delta 2), and a move home that cleared the superseded row too (RG23).
    const first = row(superseded);
    await assert.doesNotReject(
      tx.transaction(async (sp) => {
        await sp.insert(schema.workoutMoves).values(first);
        await addIn(sp, { fromDay: '2026-12-09', toDay: '2026-12-10', reason: null });
      }),
      'chunk 1 (c): a superseded first move and an active second move with no reason are storable',
    );

    // The occurrence key: a second active row is refused…
    await expectRejectedBy(
      WORKOUT_MOVES_OCCURRENCE_UNIQUE_INDEX,
      () => add({ fromDay: '2026-12-10', toDay: '2026-12-11' }),
      tx,
    );
    // …a superseded row and a cleared row each stand beside the active one (one conjunct each)…
    await assert.doesNotReject(
      tx.transaction(async (sp) => {
        await addIn(sp, { ...superseded, fromDay: '2026-12-10', toDay: '2026-12-12' });
      }),
      'chunk 1 (c): a superseded row stands beside the active row of its occurrence',
    );
    await assert.doesNotReject(
      tx.transaction(async (sp) => {
        await addIn(sp, { ...cleared, fromDay: '2026-12-10', toDay: '2026-12-13' });
      }),
      'chunk 1 (c): a cleared row stands beside the active row of its occurrence',
    );
    // …and a superseded row takes a move home's mark too: a move home clears the whole chain.
    await assert.doesNotReject(
      tx.transaction(async (sp) => {
        await sp
          .update(schema.workoutMoves)
          .set({ clearedAt: at, clearedByClientId: newId(), reason: null, movedBy: null })
          .where(eq(schema.workoutMoves.changeId, first.changeId));
      }),
      'chunk 1 (c): a superseded row can also be cleared (a move home clears the whole chain)',
    );
    const [both] = await tx
      .select({ s: schema.workoutMoves.supersededAt, c: schema.workoutMoves.clearedAt })
      .from(schema.workoutMoves)
      .where(eq(schema.workoutMoves.changeId, first.changeId));
    assert.ok(
      both !== undefined && both.s !== null && both.c !== null,
      'chunk 1 (c): the cleared superseded row keeps both marks',
    );

    // The change_id key, not partial: one change_id is refused twice, whatever the row's state.
    await expectRejectedBy(
      WORKOUT_MOVES_CHANGE_ID_UNIQUE_INDEX,
      () => add({ ...superseded, changeId: first.changeId, firstDueDay: '2026-12-14' }),
      tx,
    );

    // Hard-deleting a member keeps their moves, with no actor (ON DELETE SET NULL). A removal is a
    // soft delete, which this FK never sees.
    const [kept] = await tx
      .insert(schema.workoutMoves)
      .values(row({ firstDueDay: '2026-12-15', fromDay: '2026-12-15', toDay: '2026-12-16' }))
      .returning({ id: schema.workoutMoves.id });
    await assert.doesNotReject(
      tx.transaction(async (sp) => {
        await sp.delete(schema.householdMembers).where(eq(schema.householdMembers.id, member));
      }),
      'chunk 1 (c): a member who moved a workout can be deleted',
    );
    const after = await tx
      .select({ movedBy: schema.workoutMoves.movedBy })
      .from(schema.workoutMoves)
      .where(eq(schema.workoutMoves.id, kept.id));
    assert.deepEqual(
      after,
      [{ movedBy: null }],
      'chunk 1 (c): deleting a member keeps their move and sets moved_by NULL',
    );
  });

  console.log(
    '✓ chunk 1 (c): workout_moves has its thirteen columns as specified; the reason CHECK is MOVE_REASONS both ways; each CHECK refuses one bad row per arm by name (an unknown reason; a move to the same day; each mark half-set, both ways; a cleared row with a reason or a mover); a superseded move and an active one with no reason are storable; a second active row of an occurrence is refused, while a superseded and a cleared row each stand beside it; a superseded row can also be cleared; one change_id is refused twice; deleting a member keeps their move with moved_by NULL',
  );
}

// ── Beta 1 13+ PR 3 (a13m): the adult's 13+ statement on household_members ─────────────────────

/** The two new columns, with catalog type and nullability. Neither has a default. */
const A13M_COLUMNS = [
  ['audience_statement_version', 'text', 'YES'],
  ['audience_statement_at', 'timestamp with time zone', 'YES'],
] as const;

/**
 * Migration `a13m` (`docs/plans/beta1-audience-13-plus-statement.md` § The migration and § Test plan).
 * The columns' applied types, tied back to `schema.ts`; the version CHECK pinned to
 * `AUDIENCE_STATEMENT_VERSIONS` both ways; then each CHECK refuses one bad row by name. The unknown version
 * carries a time, so only the version CHECK can refuse it: with no time the pair CHECK would fail too,
 * and the proof could pass for the wrong reason. NULL/NULL (an adult bound by hand) and `('v1', now)`
 * are storable. The erasure side (a statement on a live and a hidden membership is erased with its
 * household; another household's is untouched) is `verify/erasure.ts`'s.
 *
 * No writer exists yet (13+ PR 5's), so the probes insert directly, inside {@link rolledBack}.
 */
async function verifyA13m(): Promise<void> {
  for (const [column, type, nullable] of A13M_COLUMNS) {
    assert.deepEqual(
      await columnCatalogShape('household_members', column),
      { data_type: type, is_nullable: nullable, column_default: null },
      `a13m: household_members.${column} is a nullable ${type} with no default`,
    );
  }
  await assertCheckCoversConst(
    HOUSEHOLD_MEMBER_AUDIENCE_STATEMENT_VERSION_CHECK,
    AUDIENCE_STATEMENT_VERSIONS,
  );

  await rolledBack(async (tx) => {
    const [household] = await tx
      .select({ id: schema.households.id })
      .from(schema.households)
      .orderBy(schema.households.id)
      .limit(1);
    assert.ok(household, 'a13m: a household exists to probe');
    let n = 0;
    const add = (v: Partial<typeof schema.householdMembers.$inferInsert>) =>
      tx
        .insert(schema.householdMembers)
        .values({
          publicId: newId(),
          householdId: household.id,
          clerkUserId: `user_a13m_probe_${++n}`,
          role: HOUSEHOLD_ROLE.member,
          ...v,
        })
        .returning({ id: schema.householdMembers.id });
    const at = new Date();
    const [v1] = AUDIENCE_STATEMENT_VERSIONS;

    await expectRejectedBy(
      HOUSEHOLD_MEMBER_AUDIENCE_STATEMENT_VERSION_CHECK,
      () =>
        add({
          audienceStatementVersion: 'v2' as AudienceStatementVersion,
          audienceStatementAt: at,
        }),
      tx,
    );
    await expectRejectedBy(
      HOUSEHOLD_MEMBER_AUDIENCE_STATEMENT_PAIR_CHECK,
      () => add({ audienceStatementVersion: v1, audienceStatementAt: null }),
      tx,
    );
    await expectRejectedBy(
      HOUSEHOLD_MEMBER_AUDIENCE_STATEMENT_PAIR_CHECK,
      () => add({ audienceStatementVersion: null, audienceStatementAt: at }),
      tx,
    );

    const [byHand] = await add({});
    const [ticked] = await add({ audienceStatementVersion: v1, audienceStatementAt: at });
    const stored = await tx
      .select({
        id: schema.householdMembers.id,
        version: schema.householdMembers.audienceStatementVersion,
        at: schema.householdMembers.audienceStatementAt,
      })
      .from(schema.householdMembers)
      .where(inArray(schema.householdMembers.id, [byHand.id, ticked.id]))
      .orderBy(schema.householdMembers.id);
    assert.deepEqual(
      stored,
      [
        { id: byHand.id, version: null, at: null },
        { id: ticked.id, version: v1, at },
      ],
      'a13m: a membership with no statement and one with v1 and its time are both storable',
    );
  });

  console.log(
    '✓ a13m: household_members.audience_statement_version is a nullable text and audience_statement_at a nullable timestamptz, neither with a default; the version CHECK is AUDIENCE_STATEMENT_VERSIONS both ways; an unknown version with a time is refused by the version CHECK, and a version without a time or a time without a version by the pair CHECK; a membership with no statement and one with v1 and its time are storable',
  );
}

// ── Beta 1 G1 chunk 1 (e): which starter a program is a copy of ───────────────────────────────────

/**
 * Migration (e) (`docs/plans/beta1-g1-chunk-1-migrations.md` § (e)). The column's applied type; the
 * CHECK pinned to `STARTER_SLUGS` both ways; then the key: a second live copy in one household is
 * refused, while the same starter in another household, a new copy beside a hidden one, and any
 * number of blocks with no starter are storable. Every probe block has its own slug and client_id,
 * so only the constraint named can refuse it.
 *
 * No writer exists yet (`copyStarter`, chunk 2w), so the probes insert directly, inside
 * {@link rolledBack}, into two households of their own.
 */
async function verifyChunk1e(): Promise<void> {
  assert.deepEqual(
    await columnCatalogShape('program_blocks', 'starter_slug'),
    { data_type: 'text', is_nullable: 'YES', column_default: null },
    'chunk 1 (e): program_blocks.starter_slug is a nullable text with no default',
  );
  await assertCheckCoversConst(PROGRAM_BLOCK_STARTER_SLUG_CHECK, STARTER_SLUGS);

  await rolledBack(async (tx) => {
    const [mine, theirs] = await tx
      .insert(schema.households)
      .values([
        { publicId: newId(), name: 'Starter probe one' },
        { publicId: newId(), name: 'Starter probe two' },
      ])
      .returning({ id: schema.households.id });
    let n = 0;
    const add = async (householdId: number, starterSlug: StarterSlug | null) => {
      const [row] = await tx
        .insert(schema.programBlocks)
        .values({
          publicId: newId(),
          householdId,
          kind: PROGRAM_BLOCK_KIND.template,
          clientId: newId(),
          slug: `chunk-1e-probe-${++n}`,
          name: 'Starter probe',
          starterSlug,
        })
        .returning({ id: schema.programBlocks.id });
      return row!.id;
    };
    const starter = STARTER_SLUG.daily_five;

    await expectRejectedBy(
      PROGRAM_BLOCK_STARTER_SLUG_CHECK,
      () => add(mine!.id, 'not_a_starter' as StarterSlug),
      tx,
    );

    const first = await add(mine!.id, starter);
    await expectRejectedBy(PROGRAM_BLOCK_STARTER_UNIQUE_INDEX, () => add(mine!.id, starter), tx);
    const other = await add(theirs!.id, starter);
    const plain = [await add(mine!.id, null), await add(mine!.id, null)];

    await tx
      .update(schema.programBlocks)
      .set({ deletedAt: new Date() })
      .where(eq(schema.programBlocks.id, first));
    // Caught here so a key that ignores deleted_at fails with this sentence, not a bare 23505.
    let again: number | undefined;
    try {
      again = await tx.transaction(() => add(mine!.id, starter));
    } catch (e) {
      const { constraint } = (e as { cause?: { constraint?: string } }).cause ?? {};
      if (constraint !== PROGRAM_BLOCK_STARTER_UNIQUE_INDEX) throw e;
    }
    assert.ok(
      again,
      'chunk 1 (e): a household that deleted its copy of a starter can make another',
    );

    const stored = await tx
      .select({ id: schema.programBlocks.id, starterSlug: schema.programBlocks.starterSlug })
      .from(schema.programBlocks)
      .where(inArray(schema.programBlocks.householdId, [mine!.id, theirs!.id]))
      .orderBy(schema.programBlocks.id);
    assert.deepEqual(
      stored,
      [
        { id: first, starterSlug: starter },
        { id: other, starterSlug: starter },
        { id: plain[0], starterSlug: null },
        { id: plain[1], starterSlug: null },
        { id: again, starterSlug: starter },
      ],
      'chunk 1 (e): each block keeps the starter it was made from, or none',
    );
  });

  console.log(
    '✓ chunk 1 (e): program_blocks.starter_slug is a nullable text with no default; its CHECK is STARTER_SLUGS both ways and refuses another slug; a second live copy of a starter in one household is refused, while another household, a copy made after the first was deleted, and blocks with no starter are storable',
  );
}

// ── Beta 1 G1 chunk 1 (f): every weekday row has a first day ──────────────────────────────────────────

/**
 * Migration (f) (`docs/plans/beta1-g1-chunk-1-migrations.md` § (f), D5). Its CHECK refuses a NULL
 * `effective_from` on insert and on update, by name, and is NOT VALID until (g). Then (f)'s own copy of
 * the backfill, read from its file, against NULL rows written with the CHECK dropped inside the
 * rolled-back transaction (the rows (f) meets in production): one assignment start per case, soft-deleted
 * rows among them. Then the closing assertion, both ways; the statement order; and last, that (f)'s
 * guard and backfill are (b)'s byte for byte. That comparison runs after the behaviour, because
 * mutations 766, 778 and 784 break it too and must fail on the behaviour they break.
 */
async function verifyChunk1f({ A_SCOPE }: VerifyContext): Promise<void> {
  const label = 'chunk 1 (f)';
  const { statements, backfill, guard } = weekdayBackfillMigration(
    'beta1_g1_1f_effective_from_not_null',
    label,
  );

  // A row with no first day is refused, by name, on insert and on update (NOT VALID checks every write).
  await rolledBack(async (tx) => {
    const block = await mkTemplateBlock(asTx(tx), A_SCOPE, 'chunk-1f-refused');
    const kid = await mkKid(tx, await householdOfBlock(tx, block), 'Weekday first day probe');
    const assignmentId = await mkAssignment(tx, {
      blockId: block,
      profileId: kid,
      activeFrom: '2026-06-01',
    });
    const undated = await failureOf(tx, (sp) =>
      sp.insert(schema.programAssignmentWeekdays).values({ assignmentId, weekday: 1 }),
    );
    assert.deepEqual(
      [undated?.code, undated?.constraint],
      ['23514', WEEKDAY_EFFECTIVE_FROM_NOT_NULL_CHECK],
      `${label}: a weekday row with no effective_from is refused with 23514 by its CHECK`,
    );
    const [dated] = await tx
      .insert(schema.programAssignmentWeekdays)
      .values({ assignmentId, weekday: 1, effectiveFrom: '2026-06-01' })
      .returning({ id: schema.programAssignmentWeekdays.id });
    const cleared = await failureOf(tx, (sp) =>
      sp
        .update(schema.programAssignmentWeekdays)
        .set({ effectiveFrom: null })
        .where(eq(schema.programAssignmentWeekdays.id, dated!.id)),
    );
    assert.deepEqual(
      [cleared?.code, cleared?.constraint],
      ['23514', WEEKDAY_EFFECTIVE_FROM_NOT_NULL_CHECK],
      `${label}: clearing a stored effective_from is refused with 23514 by the same CHECK`,
    );
  });
  await assertNotYetValidated(
    'weekday-check-not-validated',
    'program_assignment_weekdays',
    WEEKDAY_EFFECTIVE_FROM_NOT_NULL_CHECK,
    `${label}: the CHECK is added NOT VALID (migration (g) validates it)`,
  );

  // (f)'s own CHECK, catch-up and closing assertion, verbatim from its file and in its order, against
  // the NULL rows it meets.
  const addCheck = statements.find((st) => st.startsWith('ALTER TABLE'));
  assert.equal(
    addCheck,
    `ALTER TABLE "program_assignment_weekdays" ADD CONSTRAINT "${WEEKDAY_EFFECTIVE_FROM_NOT_NULL_CHECK}" CHECK ("program_assignment_weekdays"."effective_from" is not null) NOT VALID;`,
    `${label}: the migration's one ALTER adds the CHECK, NOT VALID, and does nothing else`,
  );
  const closing = statements.at(-1)!;
  await rolledBack(async (tx) => {
    await withoutWeekdayFromCheck(tx);
    const exec = asTx(tx);
    const kid = await mkKid(
      tx,
      await householdOfBlock(tx, await mkTemplateBlock(exec, A_SCOPE, 'chunk-1f-home')),
      'Weekday catch-up probe',
    );
    const gone = new Date('2026-12-20T12:00:00Z');
    // Four assignments, four different starts: two live, two soft-deleted.
    const starts = ['2026-05-04', '2026-06-01', '2026-07-06', '2026-08-03'] as const;
    const assignment: number[] = [];
    for (const [i, activeFrom] of starts.entries()) {
      assignment.push(
        await mkAssignment(tx, {
          blockId: await mkTemplateBlock(exec, A_SCOPE, `chunk-1f-${i}`),
          profileId: kid,
          idx: i,
          activeFrom,
          deletedAt: i >= 2 ? gone : null,
        }),
      );
    }
    const weekday = async (
      assignmentId: number,
      day: number,
      v: Partial<typeof schema.programAssignmentWeekdays.$inferInsert> = {},
    ) =>
      (
        await tx
          .insert(schema.programAssignmentWeekdays)
          .values({ assignmentId, weekday: day, ...v })
          .returning({ id: schema.programAssignmentWeekdays.id })
      )[0]!.id;
    const cases = [
      ['a live weekday of a live assignment', await weekday(assignment[0], 1), starts[0]],
      [
        'a soft-deleted weekday of a live assignment',
        await weekday(assignment[1], 2, { deletedAt: gone }),
        starts[1],
      ],
      ['a live weekday of a soft-deleted assignment', await weekday(assignment[2], 3), starts[2]],
      [
        'a soft-deleted weekday of a soft-deleted assignment',
        await weekday(assignment[3], 4, { deletedAt: gone }),
        starts[3],
      ],
    ] as const;
    const kept = await weekday(assignment[0], 5, { effectiveFrom: '2026-09-07' });

    await tx.execute(addCheck); // NOT VALID: it must accept the NULL rows above
    await tx.execute(backfill);
    const dates = new Map(
      (
        await tx
          .select({
            id: schema.programAssignmentWeekdays.id,
            from: schema.programAssignmentWeekdays.effectiveFrom,
          })
          .from(schema.programAssignmentWeekdays)
      ).map((r) => [r.id, r.from]),
    );
    for (const [what, id, expected] of cases) {
      assert.equal(
        dates.get(id),
        expected,
        `${label}: the catch-up dates ${what} from that assignment's active_from`,
      );
    }
    assert.equal(dates.get(kept), '2026-09-07', `${label}: the catch-up keeps a date already set`);
    assert.equal(
      [...dates.values()].filter((d) => d === null).length,
      0,
      `${label}: after the catch-up no weekday row is left NULL (the fixtures' rows included)`,
    );
    assert.equal(
      await failureOf(tx, (sp) => sp.execute(closing)),
      undefined,
      `${label}: the closing assertion passes right after the catch-up`,
    );
  });

  // The closing assertion: silent while every row has a first day, P0004 while one does not.
  assert.match(
    closing,
    /^DO \$\$ BEGIN\s+IF EXISTS \(SELECT 1 FROM program_assignment_weekdays WHERE effective_from IS NULL\) THEN\s+RAISE EXCEPTION '[^']+' USING ERRCODE = 'assert_failure';\s+END IF;\s+END \$\$;$/,
    `${label}: the migration ends with its closing assertion, and nothing after it`,
  );
  await rolledBack(async (tx) => {
    assert.equal(
      await failureOf(tx, (sp) => sp.execute(closing)),
      undefined,
      `${label}: the closing assertion passes when every weekday row has a first day`,
    );
    await withoutWeekdayFromCheck(tx);
    const block = await mkTemplateBlock(asTx(tx), A_SCOPE, 'chunk-1f-closing');
    const kid = await mkKid(tx, await householdOfBlock(tx, block), 'Weekday closing probe');
    const assignmentId = await mkAssignment(tx, { blockId: block, profileId: kid });
    await tx
      .insert(schema.programAssignmentWeekdays)
      .values({ assignmentId, weekday: 6, deletedAt: new Date() });
    const tripped = await failureOf(tx, (sp) => sp.execute(closing));
    assert.deepEqual(
      [tripped?.code, /remain after the catch-up/.test(tripped?.message ?? '')],
      ['P0004', true],
      `${label}: the closing assertion raises P0004 while a row, a soft-deleted one included, has no first day`,
    );
  });

  // The order is the safety argument: the lock first, then the CHECK (no new NULL from here), then the
  // guard and the catch-up under that lock, then the assertion. The timeouts and the lock are pinned whole.
  assert.deepEqual(
    statements.map((st) =>
      st.startsWith('SET ') || st.startsWith('LOCK ') ? st : st.split(/\s+/).slice(0, 2).join(' '),
    ),
    [
      "SET lock_timeout = '2s';",
      "SET statement_timeout = '60s';",
      'LOCK TABLE program_assignment_weekdays IN ACCESS EXCLUSIVE MODE;',
      'ALTER TABLE',
      'DO $$',
      'UPDATE program_assignment_weekdays',
      'DO $$',
    ],
    `${label}: the migration locks, adds the CHECK, guards, catches up, then asserts, in that order`,
  );
  assert.equal(
    statements[5],
    backfill,
    `${label}: the marked catch-up is a statement of its own, with nothing beside it`,
  );

  // Last: (f) repeats (b)'s guard and backfill exactly, so the M8 rehearsal and (b)'s proofs cover both.
  const b = chunk1bMigration();
  assert.equal(guard, b.guard, `${label}: the guard is (b)'s, byte for byte`);
  assert.equal(backfill, b.backfill, `${label}: the catch-up is (b)'s backfill, byte for byte`);

  console.log(
    "✓ chunk 1 (f): a weekday row with no effective_from is refused 23514 by name, on insert and on update, and the CHECK is NOT VALID; (f)'s own ALTER is that CHECK and nothing else, and it accepts the NULL rows already stored; its catch-up gives a live or soft-deleted weekday of a live or soft-deleted assignment that assignment's active_from, keeps a set date and leaves no NULL; the closing assertion passes right after it and raises P0004 on a soft-deleted NULL; the file locks, adds the CHECK, guards, catches up and asserts in that order; its guard and catch-up are (b)'s byte for byte",
  );
}
