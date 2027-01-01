import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  EQUIPMENT,
  GATE_COLORS,
  HOUSEHOLD_ROLE,
  MODALITY,
  MOVE_REASONS,
  MOVEMENT_PATTERNS,
  MOVEMENT_SEED_PUBLIC_IDS,
  MUSCLE_ROLE,
  MUSCLES,
  newId,
  PROFILE_KIND,
  PROGRAM_BLOCK_KIND,
  QUANTITY_SLOT,
  SEED_HOUSEHOLD_PUBLIC_ID,
  SEED_PROFILE_2_PUBLIC_ID,
  SEED_PUBLIC_IDS,
  SESSION_TYPE,
  SESSION_TYPES,
  UNIT_DIMENSION,
  WEEKDAYS,
} from '@mat-plan/shared';
import { CATALOG_SLUGS } from '@mat-plan/shared/catalog/data';
import { eq, inArray, notInArray, sql, type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { stripComments } from '../../../shared/src/test-support/comments';
import { schema, type Database } from '../../src/client';
import {
  CORRECTIONS,
  CREATE_HOUSEHOLD_NAME,
  DELETE_LEGACY_MOVEMENTS_NAME,
  ERASE_ATHLETE_NAME,
  ERASE_HOUSEHOLD_NAME,
  ERASE_SEEDED_HOUSEHOLD_NAME,
  ERASURE_ACCOUNT_RECHECK_NAME,
  MOVEMENTS_OWNERSHIP_REPORT_NAME,
  REMOVE_ITEM_NAME,
  REMOVE_PROGRAMS_NAME,
  REMOVE_WORKOUT_NAME,
} from '../corrections/registry';
import { CREATE_HOUSEHOLD_ACCOUNTS_ENV } from '../corrections/accounts';
import {
  ATHLETE_ID_TAIL_LENGTH,
  ATHLETE_RUNBOOK_AFTER,
  ATHLETE_RUNBOOK_BEFORE,
  athleteApplyHint,
  BLOCKS_HEADING,
  blocksDigest,
  COMPARE_HEADING,
  elsewhereLine,
  ERASE_RECHECK_ACCOUNTS_ENV,
  ERASE_REQUESTER_ENV,
  ERASURE_TARGET_ENV,
  EXPECT_ATHLETE_BLOCKS,
  EXPECT_ATHLETE_ID_TAIL,
  EXPECT_ERASED_ROWS,
  EXPECT_REMOVE_PROGRAMS,
  KEPT_COPIES_LINE,
  NOT_FOUND,
  PERSONAL_HEADING,
  programsNotFound,
  REMOVABLE_MARK,
  REMOVAL_DIGEST_PREFIX,
  REMOVAL_HEADING,
  REMOVAL_RUNBOOK_AFTER,
  REMOVAL_RUNBOOK_BEFORE,
  removalDigest,
  PINNED_ENV_FALLBACKS,
  PRODUCTION_PIN_PREFIX,
  REHEARSAL_DB_HOST,
  REQUESTER_PREFIX,
  BLOCKED_SUMMARY,
  EXPECT_REMOVE_ITEM,
  EXPECT_REMOVE_WORKOUT,
  GRAIN_NOT_FOUND,
  HALVES_PREFIX,
  ITEM_REMOVAL_HEADING,
  itemRemovalDigest,
  ONE_REMOVAL_RUNBOOK,
  WORKOUT_KEPT_COPIES_LINE,
  WORKOUT_REMOVAL_HEADING,
  workoutRemovalDigest,
} from '../corrections/erasure-gates';
import { LEGACY_COUNT_ENV } from '../corrections/movement-gates';
import {
  CENSUS_REFERENCE_TABLES,
  foreignKeysIntoMovements,
  MOVEMENT_JOIN_TABLES,
  movementFkTable,
} from '../../src/queries/movement-ownership';
import { lineText } from '../corrections/summary';
import {
  ErasureAthleteNotInHousehold,
  ErasureCountMismatch,
  ErasureForeignRow,
  ErasureItemNotInHousehold,
  ErasurePreflightRefused,
  ErasureProgramNotInHousehold,
  ErasureTargetNotFound,
  ErasureWorkoutNotInHousehold,
  eraseHousehold,
  ATHLETE_LOCK_ORDER,
  HOUSEHOLD_GRAIN,
  ITEM_LOCK_ORDER,
  LOCK_ORDER,
  LOCK_SCOPES,
  PARENT_TABLES,
  PROGRAM_LOCK_ORDER,
  WORKOUT_LOCK_ORDER,
} from '../../src/erasure/erase';
import {
  ATHLETE_GRAPH,
  ATHLETE_GRAPH_TABLES,
  graphTableName,
  HOUSEHOLD_GRAPH,
  type IdIn,
  isAthleteGrain,
  isItemGrain,
  isProgramGrain,
  isWorkoutGrain,
  ITEM_EDGES,
  ITEM_GRAPH,
  ITEM_GRAPH_TABLES,
  NON_ABORTING_EDGES,
  PROGRAM_EDGES,
  PROGRAM_GRAPH_TABLES,
  REFERENCE_TABLES,
  WORKOUT_EDGES,
  WORKOUT_GRAPH_TABLES,
} from '../../src/erasure/graph';
import {
  ATHLETE_PREFLIGHT_CHECKS,
  type AthletePreflightCheck,
  athletePreflightRows,
  type Halves,
  ITEM_PREFLIGHT_CHECKS,
  type ItemPreflightCheck,
  movesRecordedAcrossHouseholds,
  PREFLIGHT_CHECKS,
  type PreflightCheck,
  type PreflightHalf,
  PROGRAM_PREFLIGHT_CHECKS,
  type ProgramPreflightCheck,
  programRefsRows,
  removableAfter,
  WORKOUT_PREFLIGHT_CHECKS,
  type WorkoutPreflightCheck,
} from '../../src/erasure/preflight';
import { type HouseholdScope } from '../../src/scope';
import { setLocalTimeouts, type Executor } from '../../src/writers/executor';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import {
  householdMemberInHousehold,
  householdRowIs,
  insertHouseholdMember,
  insertMovementOwnedBy,
  insertWorkoutOwnedBy,
} from '../../src/writers/ownership';
import {
  asOwner,
  asPg,
  asTx,
  db,
  idsOf,
  plantLegacyGlobals,
  rolledBack,
  rowsOf,
  type VerifyContext,
  type VerifyTx,
} from './harness';
import { knownRows } from './last-deploy';
import { mkAssignment, mkKid, mkTemplateBlock, probeEntryBase } from './schema';

/**
 * `db:verify` proofs for the household graph (`PRIV-3` PR 1, `docs/plans/priv-3-guarded-deletion.md`
 * → Test plan): `packages/db/src/erasure/graph.ts` against the live catalog, and its predicates
 * against a household holding a row in every table.
 *
 * - P1: the graph and the reference tables partition `public`;
 * - P2: graph order is child before parent for every FK, the non-aborting FKs are the allowlist, and
 *   the athlete-grain tables are `ATHLETE_GRAPH`, in its order;
 * - P7: the predicates partition households A and B, and a row straddling the two is matched by
 *   neither (the `AND` rows);
 * - P8: at athlete grain, the household form and step 5's per-profile scopes select the same rows.
 *
 * And the erasure core (`PRIV-3` PR 2a, `src/erasure/erase.ts`):
 *
 * - the lock set: `PARENT_TABLES` against `pg_constraint`; `LOCK_ORDER` and the lock mode pinned
 *   from the source (PGlite has one connection, so no proof can show a wait);
 * - P3: the core erases household H, hidden rows included, and leaves household K, the reference
 *   tables and the global movements exactly as they were; inside a caller's transaction that then
 *   throws, it erases nothing;
 * - P4: each pre-flight (a)–(h) and (j), planted alone, refuses naming itself and changes nothing;
 * - P5: a hidden household is erased (measured by raw id), on a committed run.
 *
 * The database is not pristine (`./harness` → `VerifyContext`), so nothing here asserts over a whole
 * table: only over what A's and B's predicates match and the ids this module planted, all rolled back.
 */
export async function verifyErasure(ctx: VerifyContext): Promise<void> {
  // The session starts with no timeouts (`migratePglite` resets what the last migration set), so a
  // guarded write's own `setLocalTimeouts` is the only way they can read back as held: mutation 335
  // relies on it. Read outside any transaction, where no fixture's `SET LOCAL` can reach.
  const [start] = rowsOf<{ lock: string; statement: string }>(
    await db.execute(
      sql`SELECT current_setting('lock_timeout') AS lock, current_setting('statement_timeout') AS statement`,
    ),
  );
  assert.deepEqual(
    [start?.lock, start?.statement],
    ['0', '0'],
    'PRIV-3 2a: the erasure proofs start from a session with no timeouts (migratePglite resets them)',
  );
  await verifyPartition();
  await verifyCatalog();
  await verifyHouseholdPartition(ctx);
  await verifyLocks();
  await verifyCoreErases();
  await verifyDeleteCountChecked();
  await verifyPreflightsRefuse();
  await verifyAthleteErasure(ctx);
  await verifyProgramRemoval(ctx);
  // After P6 and P6b, always (R3c-8, C6/C7): mutation 206's first red holds only while P6 runs first.
  await verifyWorkoutRemoval(ctx);
  await verifyItemRemoval(ctx);
  await verifyHiddenHouseholdErased();
  await verifyTimeoutsHold();
  await verifyOneShotErasure();
  await verifyHouseholdErasure();
  await verifyAthleteEntry(ctx);
  await verifyRemoveProgramsEntry(ctx);
  await verifyAccountRecheck();
  await verifyLegacyMovementDeletion();
  await verifyFreshStartCounts();
  // Last (PRIV-3 3c-ii): no earlier proof's first red moves.
  await verifyRemoveOneEntries(ctx);
}

const GRAPH_NAMES = HOUSEHOLD_GRAPH.map((g) => graphTableName(g.table));
const REFERENCE_NAMES = REFERENCE_TABLES.map(graphTableName);
const sorted = (xs: readonly string[]) => [...xs].sort();

// ── P1: every table is in exactly one list ───────────────────────────────────────────────────────
async function verifyPartition(): Promise<void> {
  // `public` only: drizzle's migration ledger lives in the `drizzle` schema and holds no person's data.
  const tables = rowsOf<{ t: string }>(
    await db.execute(sql`
      SELECT table_name AS t FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY 1`),
  ).map((r) => r.t);
  const listed = [...GRAPH_NAMES, ...REFERENCE_NAMES];
  assert.deepEqual(
    listed.filter((t, i) => listed.indexOf(t) !== i),
    [],
    'PRIV-3 1: P1 no table is listed twice across HOUSEHOLD_GRAPH and REFERENCE_TABLES',
  );
  assert.deepEqual(
    listed.filter((t) => !tables.includes(t)),
    [],
    'PRIV-3 1: P1 every table HOUSEHOLD_GRAPH and REFERENCE_TABLES name exists in public',
  );
  assert.deepEqual(
    knownRows(tables, (table) => ({ table })).filter((t) => !listed.includes(t)),
    [],
    'PRIV-3 1: P1 every table in public is in HOUSEHOLD_GRAPH or REFERENCE_TABLES',
  );
  const owned = rowsOf<{ t: string }>(
    await db.execute(sql`
      SELECT DISTINCT c.table_name AS t FROM information_schema.columns c
        JOIN information_schema.tables t
          ON t.table_schema = c.table_schema AND t.table_name = c.table_name
       WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
         AND c.column_name IN ('household_id', 'profile_id')
       ORDER BY 1`),
  ).map((r) => r.t);
  assert.deepEqual(
    knownRows(owned, (table) => ({ table })).filter((t) => !GRAPH_NAMES.includes(t)),
    [],
    'PRIV-3 1: P1 every table with a household_id or profile_id column is in HOUSEHOLD_GRAPH',
  );
  console.log(
    `✓ PRIV-3 1: P1 the ${GRAPH_NAMES.length} graph tables and ${REFERENCE_NAMES.length} reference tables partition public, and every household_id or profile_id table is in the graph`,
  );
}

// ── P2: the graph's order and its non-aborting edges, against pg_constraint ──────────────────────
async function verifyCatalog(): Promise<void> {
  const fks = knownRows(
    rowsOf<{ fk: string; child: string; parent: string; rule: string }>(
      await db.execute(sql`
      SELECT conname AS fk, conrelid::regclass::text AS child, confrelid::regclass::text AS parent,
             confdeltype AS rule
        FROM pg_constraint
       WHERE contype = 'f' AND connamespace = 'public'::regnamespace
       ORDER BY conname`),
    ),
    (f) => ({ table: f.child, key: f.fk }),
  );
  const intoGraph = fks.filter((f) => GRAPH_NAMES.includes(f.parent));
  // A self-FK (`workouts.copied_from_workout_id`) cannot be ordered against itself; it is a
  // non-aborting edge, and the allowlist below holds it.
  const outOfOrder = intoGraph
    .filter((f) => f.child !== f.parent)
    .filter(
      (f) =>
        !(
          GRAPH_NAMES.indexOf(f.child) >= 0 &&
          GRAPH_NAMES.indexOf(f.child) < GRAPH_NAMES.indexOf(f.parent)
        ),
    )
    .map((f) => `${f.fk}: ${f.child} → ${f.parent}`);
  assert.deepEqual(
    outOfOrder,
    [],
    'PRIV-3 1: P2 every FK into the graph comes from a graph table deleted before its parent',
  );
  // `a` NO ACTION and `r` RESTRICT both abort a delete that would orphan a row; the rest do not.
  const nonAborting = intoGraph.filter((f) => !['a', 'r'].includes(f.rule));
  assert.deepEqual(
    sorted(nonAborting.map((f) => f.fk)),
    sorted(NON_ABORTING_EDGES.map((e) => e.fk)),
    'PRIV-3 1: P2 the FKs into the graph that do not abort a delete are exactly NON_ABORTING_EDGES',
  );
  for (const e of NON_ABORTING_EDGES) {
    const rule = nonAborting.find((f) => f.fk === e.fk)!.rule;
    assert.equal(
      e.guard === 'cascade',
      rule === 'c',
      `PRIV-3 1: P2 ${e.fk} is guarded as a cascade exactly when it cascades`,
    );
  }
  assert.deepEqual(
    GRAPH_NAMES.filter(isAthleteGrain),
    [...ATHLETE_GRAPH_TABLES],
    "PRIV-3 1: P2 HOUSEHOLD_GRAPH's athlete-grain tables are ATHLETE_GRAPH's, in its order",
  );
  // PRIV-3 3b (R3b-8): the program grain. Its tables are the graph's, in graph order; every FK into
  // one of them comes from one EARLIER in its walk, or is in PROGRAM_EDGES, exactly, and each check
  // guards at least one edge. A new table pointing at a program's rows (migration (c)'s
  // `workout_moves`) turns this red until it is mapped to a check.
  assert.deepEqual(
    GRAPH_NAMES.filter(isProgramGrain),
    [...PROGRAM_GRAPH_TABLES],
    "PRIV-3 3b: R3b-8 HOUSEHOLD_GRAPH's program-grain tables are PROGRAM_GRAPH's, in its order",
  );
  const walkIndex = (t: string) => (PROGRAM_GRAPH_TABLES as readonly string[]).indexOf(t);
  const unwalked = fks
    .filter((f) => isProgramGrain(f.parent))
    .filter((f) => !(walkIndex(f.child) >= 0 && walkIndex(f.child) < walkIndex(f.parent)));
  assert.deepEqual(
    sorted(unwalked.map((f) => f.fk)),
    sorted(Object.keys(PROGRAM_EDGES)),
    'PRIV-3 3b: R3b-8 every FK into a program that the walk does not delete first is in PROGRAM_EDGES, and only those',
  );
  assert.deepEqual(
    sorted([...new Set(Object.values(PROGRAM_EDGES))]),
    sorted(PROGRAM_PREFLIGHT_CHECKS),
    'PRIV-3 3b: R3b-8 every program check guards at least one edge',
  );
  // A key the walk deletes first is exempt only while it aborts (NO ACTION or RESTRICT): a SET NULL
  // or CASCADE key between two program tables would change a row of an unlisted program unchecked.
  assert.deepEqual(
    sorted(
      fks
        .filter((f) => isProgramGrain(f.parent) && !unwalked.includes(f))
        .filter((f) => f.rule !== 'a' && f.rule !== 'r')
        .map((f) => f.fk),
    ),
    [],
    'PRIV-3 3b: R3b-8 every FK inside the program walk aborts the delete (NO ACTION or RESTRICT)',
  );
  // PRIV-3 3c-i (R3c-8): the workout and item grains, the same assertions each. That the workout
  // grain scopes every PROGRAM_GRAPH table but the block is a compile error otherwise
  // (`WORKOUT_SCOPES`' `satisfies`, C5); here each walk is graph order, every FK into it that it
  // does not delete first is its EDGES map exactly, each check guards an edge (but the workout's
  // `assignments`, which guards no key: the walk deletes no assignment, 3c-ii; and the item's `live`
  // and `foreign-prescriptions`, which guard the in-walk `prescriptions → movements` key), and every
  // key inside the walk aborts: the item walk deletes only H's prescriptions, so B's prescription of
  // M must abort `23503`, never be nulled or cascaded.
  const narrower = [
    grainEdges(fks, 'workout', WORKOUT_GRAPH_TABLES, isWorkoutGrain, WORKOUT_EDGES, {
      checks: WORKOUT_PREFLIGHT_CHECKS,
      edgeless: ['assignments'],
    }),
    grainEdges(fks, 'item', ITEM_GRAPH_TABLES, isItemGrain, ITEM_EDGES, {
      checks: ITEM_PREFLIGHT_CHECKS,
      edgeless: ['live', 'foreign-prescriptions'],
    }),
  ];
  const movementKey = fks.filter((f) => f.child === 'prescriptions' && f.parent === 'movements');
  assert.ok(
    movementKey.length === 1 &&
      ['a', 'r'].includes(movementKey[0].rule) &&
      (ITEM_GRAPH_TABLES as readonly string[]).indexOf('prescriptions') <
        (ITEM_GRAPH_TABLES as readonly string[]).indexOf('movements') &&
      !Object.keys(ITEM_EDGES).includes(movementKey[0].fk),
    'PRIV-3 3c-i: R3c-8 live and foreign-prescriptions guard the one prescriptions → movements key, which the item walk deletes first and which aborts',
  );
  console.log(
    `✓ PRIV-3 1: P2 every FK into the graph runs child before parent; the ${NON_ABORTING_EDGES.length} non-aborting FKs are the allowlist; the athlete-grain tables are ATHLETE_GRAPH, in order; PRIV-3 3b: R3b-8 the ${unwalked.length} FKs into a program the walk leaves are PROGRAM_EDGES; PRIV-3 3c-i: R3c-8 the ${narrower[0]} into a workout are WORKOUT_EDGES and the ${narrower[1]} into an item ITEM_EDGES, every key inside either walk aborting`,
  );
}

/**
 * R3c-8's catalog proof for one narrower grain (`PRIV-3` 3c-i): its tables are the graph's in graph
 * order; every FK into one of them that its walk does not delete first is in `edges`, exactly (the
 * self-FK `workouts.copied_from_workout_id` included: the walk deletes `workouts` last); every check
 * but `edgeless` guards an edge; and every FK inside the walk aborts. Returns the edge count.
 */
function grainEdges(
  fks: readonly { fk: string; child: string; parent: string; rule: string }[],
  grain: 'workout' | 'item',
  tables: readonly string[],
  isGrain: (t: string) => boolean,
  edges: Readonly<Record<string, string>>,
  { checks, edgeless }: { checks: readonly string[]; edgeless: readonly string[] },
): number {
  const NAME = grain.toUpperCase();
  assert.deepEqual(
    GRAPH_NAMES.filter(isGrain),
    [...tables],
    `PRIV-3 3c-i: R3c-8 HOUSEHOLD_GRAPH's ${grain}-grain tables are ${NAME}_GRAPH's, in its order`,
  );
  const walkIndex = (t: string) => tables.indexOf(t);
  const unwalked = fks
    .filter((f) => isGrain(f.parent))
    .filter((f) => !(walkIndex(f.child) >= 0 && walkIndex(f.child) < walkIndex(f.parent)));
  assert.deepEqual(
    sorted(unwalked.map((f) => f.fk)),
    sorted(Object.keys(edges)),
    `PRIV-3 3c-i: R3c-8 every FK into a ${grain}'s rows that its walk does not delete first is in ${NAME}_EDGES, and only those`,
  );
  assert.deepEqual(
    sorted([...new Set(Object.values(edges))]),
    sorted(checks.filter((c) => !edgeless.includes(c))),
    `PRIV-3 3c-i: R3c-8 every ${grain} check guards an edge of ${NAME}_EDGES${edgeless.length ? `, but ${edgeless.join(' and ')}` : ''}, and every edge maps to a check`,
  );
  assert.deepEqual(
    sorted(
      fks
        .filter((f) => isGrain(f.parent) && !unwalked.includes(f))
        .filter((f) => f.rule !== 'a' && f.rule !== 'r')
        .map((f) => f.fk),
    ),
    [],
    `PRIV-3 3c-i: R3c-8 every FK inside the ${grain} walk aborts the delete (NO ACTION or RESTRICT)`,
  );
  return unwalked.length;
}

// ── P7 and P8: the predicates against a household holding a row in every table ──────────────────

/** Two predicates, each parenthesized: drizzle's `and()` does not wrap its operands. */
const both = (x: SQL, y: SQL) => sql`(${x}) AND (${y})`;

/** The ids of `table` a predicate matches, ascending. */
async function idsMatching(tx: VerifyTx, g: (typeof HOUSEHOLD_GRAPH)[number], where: SQL) {
  return idsOf(
    await tx.execute(sql`SELECT ${g.table.id} AS id FROM ${g.table} WHERE ${where} ORDER BY 1`),
  );
}

/**
 * A move of `workoutId` for a profile on an assignment (Beta 1 G1 chunk 1 (c)). No writer stores one
 * yet (chunk 2w), so it is planted as the schema allows: the profile, the assignment and the workout
 * are taken as given, so a straddling row is one call. Returns its id.
 */
async function plantMove(
  tx: VerifyTx,
  row: {
    profileId: number;
    assignmentId: number;
    workoutId: number;
    movedBy?: number | null;
    firstDueDay?: string;
    toDay?: string;
  },
): Promise<number> {
  const day = row.firstDueDay ?? '2026-11-16';
  const [m] = await tx
    .insert(schema.workoutMoves)
    .values({
      changeId: newId(),
      profileId: row.profileId,
      assignmentId: row.assignmentId,
      workoutId: row.workoutId,
      firstDueDay: day,
      fromDay: day,
      toDay: row.toDay ?? '2026-11-17',
      reason: MOVE_REASONS[0],
      movedBy: row.movedBy ?? null,
    })
    .returning({ id: schema.workoutMoves.id });
  return m.id;
}

async function householdOf(tx: VerifyTx, blockId: number): Promise<number> {
  const [{ householdId }] = await tx
    .select({ householdId: schema.programBlocks.householdId })
    .from(schema.programBlocks)
    .where(eq(schema.programBlocks.id, blockId));
  return householdId!;
}

/**
 * A row of `scope`'s household in EVERY graph table, through the real writers where one exists, and
 * the ids planted, by table. The household row itself is the one table nothing inserts into.
 */
export async function populateEveryGraphTable(
  tx: VerifyTx,
  scope: HouseholdScope,
  label: string,
): Promise<{ householdId: number; planted: Map<string, number[]> }> {
  const exec = asTx(tx);
  const planted = new Map<string, number[]>();
  const plant = (t: Parameters<typeof graphTableName>[0], id: number) =>
    planted.set(graphTableName(t), [...(planted.get(graphTableName(t)) ?? []), id]);

  const blockId = await mkTemplateBlock(exec, scope, `${label}-block`);
  plant(schema.programBlocks, blockId);
  const householdId = await householdOf(tx, blockId);
  plant(schema.households, householdId);

  const memberPublicId = newId();
  await insertHouseholdMember(
    exec,
    scope,
    {
      publicId: memberPublicId,
      clerkUserId: `verify_${label}_${memberPublicId}`,
      role: HOUSEHOLD_ROLE.member,
    },
    { kind: 'byHand' },
  );
  const [member] = await tx
    .select({ id: schema.householdMembers.id })
    .from(schema.householdMembers)
    .where(eq(schema.householdMembers.publicId, memberPublicId));
  plant(schema.householdMembers, member.id);

  // Beta 1 G1 chunk 1 (d): no writer yet (chunk 2w's). A used admission, as setup leaves it (no email,
  // the household it made), and a join admission (unused, an email, the household it admits to, and
  // the member just planted as its sender, so a walk that deleted members first would abort).
  const expiresAt = new Date(Date.now() + 86_400_000);
  const admissionRows = await tx
    .insert(schema.admissions)
    .values([
      { expiresAt, usedAt: new Date(), usedClientId: newId(), householdId },
      {
        expiresAt,
        email: `join-${newId()}@verify.invalid`,
        householdId,
        publicId: newId(),
        invitedByMemberId: member.id,
      },
    ])
    .returning({ id: schema.admissions.id });
  for (const { id } of admissionRows) plant(schema.admissions, id);

  const movementPublicId = newId();
  await insertMovementOwnedBy(exec, scope, {
    publicId: movementPublicId,
    slug: `${label}-movement`,
    name: `${label} movement`,
    isBodyweight: false,
  });
  const [movement] = await tx
    .select({ id: schema.movements.id })
    .from(schema.movements)
    .where(eq(schema.movements.publicId, movementPublicId));
  plant(schema.movements, movement.id);
  // CAT-3 A1: one row in each join table, on this household's own movement (no writer makes one; the
  // planted rows exist only inside this rolled-back fixture). `.at(-1)`: mutation 321 drops the FIRST
  // muscle from the seed, and this fixture must not fail before its proof does.
  const [equipmentRow] = await tx
    .insert(schema.movementEquipment)
    .values({ movementId: movement.id, equipmentCode: EQUIPMENT.at(-1)! })
    .returning({ id: schema.movementEquipment.id });
  plant(schema.movementEquipment, equipmentRow.id);
  const [muscleRow] = await tx
    .insert(schema.movementMuscles)
    .values({ movementId: movement.id, muscleCode: MUSCLES.at(-1)!, role: MUSCLE_ROLE.primary })
    .returning({ id: schema.movementMuscles.id });
  plant(schema.movementMuscles, muscleRow.id);

  const kid = await mkKid(tx, householdId, `${label} athlete`);
  plant(schema.profiles, kid);

  const workout = (await insertWorkoutOwnedBy(exec, scope, {
    blockId,
    clientId: newId(),
    name: `${label} workout`,
    description: null,
  }))!;
  plant(schema.workouts, workout.id);
  const [slot] = await tx
    .insert(schema.blockDayWorkouts)
    .values({ blockId, weekday: 1, idx: 0, workoutId: workout.id })
    .returning({ id: schema.blockDayWorkouts.id });
  plant(schema.blockDayWorkouts, slot.id);
  const [prescription] = await tx
    .insert(schema.prescriptions)
    .values({
      publicId: newId(),
      blockId,
      workoutId: workout.id,
      clientId: newId(),
      movementId: movement.id,
      idx: 0,
    })
    .returning({ id: schema.prescriptions.id });
  plant(schema.prescriptions, prescription.id);
  const [quantity] = await tx
    .insert(schema.prescriptionQuantities)
    .values({
      prescriptionId: prescription.id,
      slot: QUANTITY_SLOT.primary,
      dimension: UNIT_DIMENSION.mass,
      unit: 'lb',
      valueMin: '45',
    })
    .returning({ id: schema.prescriptionQuantities.id });
  plant(schema.prescriptionQuantities, quantity.id);
  const [target] = await tx
    .insert(schema.prescriptionTargets)
    .values({ publicId: newId(), prescriptionId: prescription.id, profileId: kid, load: '45' })
    .returning({ id: schema.prescriptionTargets.id });
  plant(schema.prescriptionTargets, target.id);

  const assignment = await mkAssignment(tx, { blockId, profileId: kid }, [1]);
  plant(schema.programAssignments, assignment);
  const [weekday] = await tx
    .select({ id: schema.programAssignmentWeekdays.id })
    .from(schema.programAssignmentWeekdays)
    .where(eq(schema.programAssignmentWeekdays.assignmentId, assignment));
  plant(schema.programAssignmentWeekdays, weekday.id);
  // Beta 1 G1 chunk 1 (c): the athlete's move of the workout, recorded by the household's member.
  plant(
    schema.workoutMoves,
    await plantMove(tx, {
      profileId: kid,
      assignmentId: assignment,
      workoutId: workout.id,
      movedBy: member.id,
    }),
  );

  const [{ metricKey }] = await tx
    .select({ metricKey: schema.metricDefinitions.key })
    .from(schema.metricDefinitions)
    .orderBy(schema.metricDefinitions.key)
    .limit(1);
  const [readiness] = await tx
    .insert(schema.dayReadiness)
    .values({
      publicId: newId(),
      profileId: kid,
      readinessDate: '2026-11-10',
      gateColor: GATE_COLORS[0],
    })
    .returning({ id: schema.dayReadiness.id });
  plant(schema.dayReadiness, readiness.id);
  const [ramp] = await tx
    .insert(schema.rampTargets)
    .values({
      publicId: newId(),
      profileId: kid,
      metricKey,
      weekStart: '2026-11-09',
      targetValue: '10',
    })
    .returning({ id: schema.rampTargets.id });
  plant(schema.rampTargets, ramp.id);

  const [session] = await tx
    .insert(schema.sessions)
    .values({
      publicId: newId(),
      clientId: newId(),
      profileId: kid,
      activityDate: '2026-11-10',
      sessionType: SESSION_TYPES[0],
      workoutId: workout.id,
      workoutName: 'Probe workout',
    })
    .returning({ id: schema.sessions.id });
  plant(schema.sessions, session.id);
  const [superset] = await tx
    .insert(schema.supersets)
    .values({ publicId: newId(), clientId: newId(), sessionId: session.id })
    .returning({ id: schema.supersets.id });
  plant(schema.supersets, superset.id);

  // A strength entry's reference columns (unit, activity type, kind) from any live strength entry.
  // Its `movement_name` is another household's text, so it is not copied: the name is this fixture's.
  const [base] = await tx
    .select()
    .from(schema.entries)
    .where(
      sql`${schema.entries.kind} = 'strength' and ${schema.entries.movementId} is not null and ${schema.entries.metricKey} is null and ${schema.entries.deletedAt} is null`,
    )
    .orderBy(schema.entries.id)
    .limit(1);
  assert.ok(base, `PRIV-3 1: ${label} a strength entry exists to take reference columns from`);
  const [entry] = await tx
    .insert(schema.entries)
    .values({
      publicId: newId(),
      clientId: newId(),
      profileId: kid,
      activityDate: '2026-11-10',
      kind: base.kind,
      unit: base.unit,
      movementName: `${label} movement`,
      activityTypeId: base.activityTypeId,
      movementId: movement.id,
      sessionId: session.id,
      supersetId: superset.id,
      supersetOrder: 1,
      prescriptionId: prescription.id,
      prescriptionSet: 1,
    })
    .returning({ id: schema.entries.id });
  plant(schema.entries, entry.id);
  const [entrySet] = await tx
    .insert(schema.entrySets)
    .values({ publicId: newId(), clientId: newId(), entryId: entry.id, idx: 1 })
    .returning({ id: schema.entrySets.id });
  plant(schema.entrySets, entrySet.id);
  const [setQuantity] = await tx
    .insert(schema.entrySetQuantities)
    .values({
      clientId: newId(),
      entrySetId: entrySet.id,
      slot: QUANTITY_SLOT.primary,
      dimension: UNIT_DIMENSION.mass,
      unit: 'lb',
      valueNum: '45',
    })
    .returning({ id: schema.entrySetQuantities.id });
  plant(schema.entrySetQuantities, setQuantity.id);

  // The guard: a table added to the graph without a row here would pass P7 as empty.
  assert.deepEqual(
    sorted([...planted.keys()]),
    sorted(GRAPH_NAMES),
    `PRIV-3 1: P7 the ${label} fixture holds a row in every HOUSEHOLD_GRAPH table`,
  );
  return { householdId, planted };
}

/**
 * Hide every planted row in each graph table that has a `deleted_at` column, except `skip`, and
 * return the tables hidden.
 */
async function hidePlanted(
  tx: VerifyTx,
  planted: Map<string, number[]>,
  skip: readonly string[] = [],
): Promise<string[]> {
  const withDeletedAt = rowsOf<{ t: string }>(
    await tx.execute(sql`
      SELECT table_name AS t FROM information_schema.columns
       WHERE table_schema = 'public' AND column_name = 'deleted_at'`),
  ).map((r) => r.t);
  const hidden: string[] = [];
  for (const g of HOUSEHOLD_GRAPH) {
    const name = graphTableName(g.table);
    if (!withDeletedAt.includes(name) || skip.includes(name)) continue;
    const ids = sql.join(
      planted.get(name)!.map((id) => sql`${id}`),
      sql`, `,
    );
    await tx.execute(
      sql`UPDATE ${g.table} SET ${sql.identifier('deleted_at')} = now() WHERE ${g.table.id} IN (${ids})`,
    );
    hidden.push(name);
  }
  return hidden;
}

async function verifyHouseholdPartition({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  await rolledBack(async (tx) => {
    const { householdId: bHousehold, planted } = await populateEveryGraphTable(
      tx,
      B_SCOPE,
      'priv-3-1-b',
    );
    const aBlock = await mkTemplateBlock(asTx(tx), A_SCOPE, 'priv-3-1-a');
    const aHousehold = await householdOf(tx, aBlock);
    const aKid = await mkKid(tx, aHousehold, 'PRIV-3 1 straddling athlete');
    const bBlock = planted.get('program_blocks')![0];
    const bPrescription = planted.get('prescriptions')![0];

    // Two straddles, the shapes no writer makes: A's athlete on B's program.
    const [ptStraddle] = await tx
      .insert(schema.prescriptionTargets)
      .values({ publicId: newId(), prescriptionId: bPrescription, profileId: aKid, load: '45' })
      .returning({ id: schema.prescriptionTargets.id });
    const paStraddle = await mkAssignment(tx, { blockId: bBlock, profileId: aKid, idx: 1 }, [1]);
    const [paStraddleWeekday] = await tx
      .select({ id: schema.programAssignmentWeekdays.id })
      .from(schema.programAssignmentWeekdays)
      .where(eq(schema.programAssignmentWeekdays.assignmentId, paStraddle));
    // Beta 1 G1 chunk 1 (c): A's athlete's moves of B's workout, on the straddling assignment and on
    // B's own athlete's assignment. Each is matched by neither, so dropping either conjunct of the
    // move's predicate reddens one of them (mutation 1003 drops the assignment's).
    const bWorkout = planted.get('workouts')![0];
    const moveOnStraddle = await plantMove(tx, {
      profileId: aKid,
      assignmentId: paStraddle,
      workoutId: bWorkout,
    });
    const moveOnB = await plantMove(tx, {
      profileId: aKid,
      assignmentId: planted.get('program_assignments')![0],
      workoutId: bWorkout,
    });
    const byName = (name: string) => HOUSEHOLD_GRAPH.find((g) => graphTableName(g.table) === name)!;

    // (c) first: a straddle is the narrowest witness of an `AND` widened to `OR`.
    for (const [name, id] of [
      ['prescription_targets', ptStraddle.id],
      ['program_assignments', paStraddle],
      ['program_assignment_weekdays', paStraddleWeekday.id],
      ['workout_moves', moveOnStraddle],
      ['workout_moves', moveOnB],
    ] as const) {
      const g = byName(name);
      for (const [side, scope] of [
        ['A', A_SCOPE],
        ['B', B_SCOPE],
      ] as const) {
        assert.deepEqual(
          await idsMatching(tx, g, both(eq(g.table.id, id), g.householdRows(scope))),
          [],
          `PRIV-3 1: P7 a ${name} row straddling A and B is matched by neither household (${side})`,
        );
      }
    }

    // (a) no row of any graph table is matched by both households.
    for (const g of HOUSEHOLD_GRAPH) {
      const name = graphTableName(g.table);
      assert.deepEqual(
        await idsMatching(tx, g, both(g.householdRows(A_SCOPE), g.householdRows(B_SCOPE))),
        [],
        `PRIV-3 1: P7 no ${name} row is matched by both households`,
      );
    }

    // (b) every planted row is matched by B's predicate and not by A's: first live, then hidden, so a
    // `deleted_at` conjunct in any table's predicate goes red here.
    const assertPlantedMatchedByBAlone = async (phase: string) => {
      for (const g of HOUSEHOLD_GRAPH) {
        const name = graphTableName(g.table);
        for (const id of planted.get(name)!) {
          assert.deepEqual(
            await idsMatching(tx, g, both(eq(g.table.id, id), g.householdRows(B_SCOPE))),
            [id],
            `PRIV-3 1: P7 household B's planted ${name} row is matched by B (${phase})`,
          );
          assert.deepEqual(
            await idsMatching(tx, g, both(eq(g.table.id, id), g.householdRows(A_SCOPE))),
            [],
            `PRIV-3 1: P7 household B's planted ${name} row is not matched by A (${phase})`,
          );
        }
      }
    };
    await assertPlantedMatchedByBAlone('live');
    const hidden = await hidePlanted(tx, planted);
    assert.ok(
      hidden.length > 0,
      'PRIV-3 1: P7 the fixture hides its rows in the soft-delete tables',
    );
    await assertPlantedMatchedByBAlone('hidden');

    // The two new leaves, named: the household row and the membership.
    const households = byName('households');
    assert.deepEqual(
      await idsMatching(
        tx,
        households,
        both(
          householdRowIs(A_SCOPE),
          sql`${schema.households.id} IN (${aHousehold}, ${bHousehold})`,
        ),
      ),
      [aHousehold],
      "PRIV-3 1: P7 householdRowIs(A) matches A's household row and not B's",
    );
    assert.deepEqual(
      await idsMatching(
        tx,
        byName('household_members'),
        both(
          householdMemberInHousehold(A_SCOPE),
          eq(schema.householdMembers.id, planted.get('household_members')![0]),
        ),
      ),
      [],
      "PRIV-3 1: P7 householdMemberInHousehold(A) does not match B's member",
    );
    // Beta 1 G1 chunk 1 (d): an unused CREATE admission names no household, so no household's
    // erasure reaches it; only the admit correction's purge does (spec K13). Read through the graph
    // entry's own `householdRows`, which is what erasure runs, not through the predicate it wraps.
    const [createAdmission] = await tx
      .insert(schema.admissions)
      .values({
        email: 'create-priv-3-1@verify.invalid',
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning({ id: schema.admissions.id });
    for (const [side, scope] of [
      ['A', A_SCOPE],
      ['B', B_SCOPE],
    ] as const) {
      assert.deepEqual(
        await idsMatching(
          tx,
          byName('admissions'),
          both(
            eq(schema.admissions.id, createAdmission.id),
            byName('admissions').householdRows(scope),
          ),
        ),
        [],
        `PRIV-3 1: P7 an unused create admission is matched by no household (${side})`,
      );
    }
    console.log(
      `✓ PRIV-3 1: P7 with B holding a row in all ${GRAPH_NAMES.length} graph tables, no row is matched by both A and B, each planted row by B alone, and every straddle by neither; hidden and live alike (${hidden.length} soft-delete tables)`,
    );

    // ── P8: at athlete grain, the household form and step 5's scope select the same rows ──────────
    // A hidden athlete of B with only a hidden readiness row, and no session: the household form
    // must reach it through `profiles` as step 5's scope does, hidden rows included.
    const hiddenKid = await mkKid(tx, bHousehold, 'PRIV-3 1 hidden athlete');
    await tx
      .update(schema.profiles)
      .set({ deletedAt: new Date() })
      .where(eq(schema.profiles.id, hiddenKid));
    await tx.insert(schema.dayReadiness).values({
      publicId: newId(),
      profileId: hiddenKid,
      readinessDate: '2026-11-11',
      gateColor: GATE_COLORS[0],
      deletedAt: new Date(),
    });
    // B's athletes by the raw column, not by the predicate under test, hidden ones included. The
    // straddles belong to A's athlete, so neither enters B's sets on either side.
    // ⚠️ P8 holds only on data with no straddling row (the per-profile scope takes one, the `AND`
    // leaves it). A straddling B row that an earlier module COMMITTED would turn this red by design:
    // that is a row "Erase one athlete"'s pre-flight 2 would refuse.
    const bProfiles = (
      await tx
        .select({ id: schema.profiles.id })
        .from(schema.profiles)
        .where(eq(schema.profiles.householdId, bHousehold))
    ).map((r) => r.id);
    for (const { table, scope } of ATHLETE_GRAPH) {
      const union = new Set<number>();
      for (const p of bProfiles) {
        for (const id of idsOf(
          await tx.execute(sql`SELECT id FROM ${sql.identifier(table)} WHERE ${scope(p)}`),
        )) {
          union.add(id);
        }
      }
      const byScope = [...union].sort((x, y) => x - y);
      assert.ok(byScope.length > 0, `PRIV-3 1: P8 household B holds a row in ${table}`);
      const g = byName(table);
      assert.deepEqual(
        await idsMatching(tx, g, g.householdRows(B_SCOPE)),
        byScope,
        `PRIV-3 1: P8 the household form and step 5's scope select the same rows of ${table}`,
      );
    }
    console.log(
      `✓ PRIV-3 1: P8 for household B, each of the ${ATHLETE_GRAPH.length} athlete-grain tables selects the same ids by the household form as by step 5's per-athlete scopes`,
    );
  });
}

// ── PRIV-3 2a: the erasure core ─────────────────────────────────────────────────────────────────

async function newHousehold(tx: VerifyTx | typeof db, name: string): Promise<number> {
  const [row] = await tx
    .insert(schema.households)
    .values({ publicId: newId(), name })
    .returning({ id: schema.households.id });
  return row.id;
}

/** Each graph table's ids matched by `scope`'s predicate, by table name. */
async function idsByTable(tx: VerifyTx, scope: HouseholdScope): Promise<Record<string, number[]>> {
  const out: Record<string, number[]> = {};
  for (const g of HOUSEHOLD_GRAPH) {
    out[graphTableName(g.table)] = await idsMatching(tx, g, g.householdRows(scope));
  }
  return out;
}

/** Of the planted ids, those still present, by raw id (never through a predicate under test). */
async function stillThere(tx: VerifyTx, planted: Map<string, number[]>): Promise<number> {
  let n = 0;
  for (const g of HOUSEHOLD_GRAPH) {
    const ids = planted.get(graphTableName(g.table)) ?? [];
    if (ids.length === 0) continue;
    const list = sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    );
    n += rowsOf<{ n: number }>(
      await tx.execute(
        sql`SELECT count(*)::int AS n FROM ${g.table} WHERE ${g.table.id} IN (${list})`,
      ),
    )[0].n;
  }
  return n;
}

/** The reference tables and the global movements, as one comparable value. */
async function sharedRows(tx: VerifyTx): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const t of REFERENCE_TABLES) {
    out[graphTableName(t)] = rowsOf<{ d: string }>(
      await tx.execute(
        sql`SELECT count(*)::text || ':' || md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS d FROM ${t} x`,
      ),
    )[0].d;
  }
  out['movements (global)'] = idsOf(
    await tx.execute(
      sql`SELECT ${schema.movements.id} AS id FROM ${schema.movements} WHERE ${schema.movements.householdId} IS NULL ORDER BY 1`,
    ),
  ).join(',');
  // PRIV-3 2b (R2b-2): the global movements' join rows too, which the catalog compare guards.
  for (const [name, t] of [
    ['movement_equipment (global)', schema.movementEquipment],
    ['movement_muscles (global)', schema.movementMuscles],
  ] as const) {
    out[name] = idsOf(
      await tx.execute(
        sql`SELECT j.id AS id FROM ${t} j JOIN ${schema.movements} m ON m.id = j.movement_id WHERE m.household_id IS NULL ORDER BY 1`,
      ),
    ).join(',');
  }
  return out;
}

const NO_PREFLIGHT = Object.fromEntries(PREFLIGHT_CHECKS.map((c) => [c, 0]));

// ── The lock set and its order ───────────────────────────────────────────────────────────────────
async function verifyLocks(): Promise<void> {
  const keys = rowsOf<{ fk: string; child: string; parent: string }>(
    await db.execute(sql`
      SELECT conname AS fk, conrelid::regclass::text AS child, confrelid::regclass::text AS parent
        FROM pg_constraint
       WHERE contype = 'f' AND connamespace = 'public'::regnamespace`),
  );
  const parents = [
    ...new Set(knownRows(keys, (k) => ({ table: k.child, key: k.fk })).map((k) => k.parent)),
  ].filter((t) => GRAPH_NAMES.includes(t));
  assert.deepEqual(
    sorted(PARENT_TABLES.map(graphTableName)),
    sorted(parents),
    'PRIV-3 2a: PARENT_TABLES is exactly the graph tables some foreign key points into',
  );
  // The program writers lock `program_blocks`, then `profiles` (`writers/program/assign.ts`, lane
  // guide invariant 12); the core takes the same two first, then the household row, then the two
  // again (to hold any inserted before the household row was locked), then every other parent,
  // parent first.
  const parentNames = PARENT_TABLES.map(graphTableName);
  const first = ['program_blocks', 'profiles'];
  const expected = [
    ...first,
    'households',
    ...first,
    ...[...parentNames].reverse().filter((t) => !first.includes(t) && t !== 'households'),
  ];
  assert.deepEqual(
    LOCK_ORDER.map(graphTableName),
    expected,
    "PRIV-3 2a: the core locks program_blocks, then profiles, then the household, then both again, then the other parents parent first (the program writers' order)",
  );
  // PRIV-3 3-i: at athlete grain, LOCK_ORDER's athlete-grain tables once each, P's profile first,
  // and no household-grain row (no block, no household row).
  const athleteLocks = ATHLETE_LOCK_ORDER.map(graphTableName);
  assert.deepEqual(
    athleteLocks,
    [...new Set(expected.filter(isAthleteGrain))],
    "PRIV-3 3-i: the athlete grain locks LOCK_ORDER's athlete-grain tables, once each, in its order",
  );
  assert.ok(
    athleteLocks[0] === 'profiles' && athleteLocks.every(isAthleteGrain),
    "PRIV-3 3-i: the athlete grain locks P's profile first and no household-grain table",
  );
  // PRIV-3 3b (R3b-4, R3b-8): at program grain, LOCK_ORDER's program-grain tables once each, the
  // listed blocks first, no profile and no household row; and exactly the program tables some FK
  // points into (the parents R3b-8's walk and PROGRAM_EDGES reach), so a new child of a program's
  // table cannot be added without its parent joining the lock list.
  const programLocks = PROGRAM_LOCK_ORDER.map(graphTableName);
  assert.deepEqual(
    programLocks,
    [...new Set(expected.filter(isProgramGrain))],
    "PRIV-3 3b: the program grain locks LOCK_ORDER's program-grain tables, once each, in its order",
  );
  assert.deepEqual(
    sorted(programLocks),
    sorted(parents.filter(isProgramGrain)),
    'PRIV-3 3b: the program grain locks exactly the program tables a foreign key points into',
  );
  assert.ok(
    programLocks[0] === 'program_blocks' && programLocks.every(isProgramGrain),
    'PRIV-3 3b: the program grain locks the listed blocks first, and no profile or household row',
  );
  // PRIV-3 3c-i (R3c-1, R3c-2, R3c-8; C1/D5): each narrower grain locks the block first, through a
  // lock-only scope its walk never reaches, then the grain's tables some FK points into, parent
  // first (the program grain's order cut to one workout or one item), each once. (Its lock order is
  // defined as `LOCK_SCOPES`' tables, so the list `rowsFor` reads is the list pinned here; P6c and
  // P6d observe the ids each lock takes.)
  const narrowerLocks: string[] = [];
  for (const [grain, order, scopes, isGrain, tables] of [
    ['workout', WORKOUT_LOCK_ORDER, LOCK_SCOPES.workout, isWorkoutGrain, WORKOUT_GRAPH_TABLES],
    ['item', ITEM_LOCK_ORDER, LOCK_SCOPES.item, isItemGrain, ITEM_GRAPH_TABLES],
  ] as const) {
    const locks = order.map(graphTableName);
    assert.deepEqual(
      locks,
      ['program_blocks', ...new Set(expected.filter(isGrain))],
      `PRIV-3 3c-i: the ${grain} grain locks program_blocks first, then LOCK_ORDER's ${grain}-grain tables, once each, in its order`,
    );
    assert.deepEqual(
      sorted(locks.slice(1)),
      sorted(parents.filter(isGrain)),
      `PRIV-3 3c-i: the ${grain} grain locks exactly the ${grain} tables a foreign key points into, after the block`,
    );
    assert.ok(
      'lockOnly' in scopes[0] &&
        scopes.slice(1).every((l) => !('lockOnly' in l)) &&
        !(tables as readonly string[]).includes('program_blocks'),
      `PRIV-3 3c-i: the ${grain} grain reaches the block only through a lock-only scope, and its walk never deletes a block`,
    );
    narrowerLocks.push(`${grain}: ${locks.join(', ')}`);
  }
  // The mode and the place, from the source: PGlite has one connection, so no proof can show a wait.
  const src = readFileSync(new URL('../../src/erasure/erase.ts', import.meta.url), 'utf8');
  const lock = src.match(
    /for \(const t of lockOrderOf\(target\)\) \{\s*await tx\.execute\(\s*sql`SELECT \$\{t\.id\} FROM \$\{t\} WHERE \$\{rowsFor\(t, scope, target\)\} ORDER BY \$\{t\.id\} (FOR [A-Z ]+)`/,
  );
  assert.ok(
    lock,
    "PRIV-3 2a/3-i/3b: erase.ts locks each table of the grain's lock order in one statement, through rowsFor, in id order",
  );
  assert.equal(
    lock[1],
    'FOR UPDATE',
    'PRIV-3 2a: the core locks the parents FOR UPDATE (FOR NO KEY UPDATE lets a child insert through)',
  );
  assert.ok(
    /function lockOrderOf\(target: Target\): readonly GraphTable\[\] \{\s*switch \(target\.kind\) \{\s*case 'household':\s*return LOCK_ORDER;\s*case 'athlete':\s*return ATHLETE_LOCK_ORDER;\s*case 'programs':\s*return PROGRAM_LOCK_ORDER;/.test(
      src,
    ),
    'PRIV-3 3-i/3b: the household grain locks LOCK_ORDER, the athlete grain ATHLETE_LOCK_ORDER and the program grain PROGRAM_LOCK_ORDER',
  );
  assert.ok(
    /return PROGRAM_LOCK_ORDER;\s*case 'workout':\s*return WORKOUT_LOCK_ORDER;\s*case 'item':\s*return ITEM_LOCK_ORDER;\s*default:/.test(
      src,
    ),
    'PRIV-3 3c-i: the workout grain locks WORKOUT_LOCK_ORDER and the item grain ITEM_LOCK_ORDER',
  );
  // Every row-lock clause in the CODE (comments stripped): exactly the one statement above.
  const code = stripComments(src);
  assert.ok(
    !/\.for\(/.test(code) &&
      (code.match(/\bFOR\s+(?:NO\s+KEY\s+UPDATE|UPDATE|KEY\s+SHARE|SHARE)\b/gi) ?? []).length === 1,
    'PRIV-3 2a: erase.ts takes no other row lock',
  );
  const measured = src.indexOf('const m = await measure(tx, scope, target, true)');
  assert.ok(
    measured > 0 && src.indexOf(lock[0]) < measured,
    'PRIV-3 2a: the core locks before it re-runs the pre-flights',
  );
  // The target is resolved before the lock (its rows are what the lock takes) and AGAIN after it:
  // between the two an athlete may have been erased or moved to another household (the plan's DF2),
  // or a listed program removed.
  const reResolve = src.indexOf(
    'if (!sameTarget(await targetOf(tx, scope, grain), target)) {\n      throw targetMoved(grain);',
  );
  assert.ok(
    reResolve > src.indexOf(lock[0]) && reResolve < measured,
    'PRIV-3 3-i/3b: the core resolves the target again after the lock and before the pre-flights',
  );
  console.log(
    `✓ PRIV-3 2a/3-i/3b: the core locks the ${PARENT_TABLES.length} parent tables FOR UPDATE, program_blocks then profiles first and again after the household row, before its pre-flights; at athlete grain ${athleteLocks.length} tables, P's profile first; at program grain ${programLocks.join(', ')}; PRIV-3 3c-i: ${narrowerLocks.join('; ')}, the block through a lock-only scope; the target is resolved again after the lock`,
  );
}

// ── P3: the core erases H and nothing else ──────────────────────────────────────────────────────
async function verifyCoreErases(): Promise<void> {
  await rolledBack(async (tx) => {
    const H_SCOPE = householdScopeForScript(await newHousehold(tx, 'verify PRIV-3 2a H'));
    const K_SCOPE = householdScopeForScript(await newHousehold(tx, 'verify PRIV-3 2a K'));
    const h = asOwner(H_SCOPE, 'PRIV-3 2a: H');
    const live = await populateEveryGraphTable(tx, H_SCOPE, 'priv-3-2a-h');
    const hiddenSet = await populateEveryGraphTable(tx, H_SCOPE, 'priv-3-2a-h-hidden');
    // The second set hidden: block, workout, assignment, profile, entry, membership and the rest. The
    // household row stays live here; P5 erases a hidden one.
    const hiddenTables = await hidePlanted(tx, hiddenSet.planted, ['households']);
    const kSet = await populateEveryGraphTable(tx, K_SCOPE, 'priv-3-2a-k');
    // 13+ PR 3 (a13m): a 13+ statement on H's live membership, on its hidden one, and on K's, so the
    // two columns ride through the real delete. No writer yet (13+ PR 5's), so set directly.
    const statementMembers = [live, hiddenSet, kSet].map(
      (s) => s.planted.get('household_members')![0],
    );
    const [hLiveMember, hHiddenMember, kStatementMember] = statementMembers;
    const statementAt = new Date();
    await tx
      .update(schema.householdMembers)
      .set({
        audienceStatementVersion: CURRENT_AUDIENCE_STATEMENT_VERSION,
        audienceStatementAt: statementAt,
      })
      .where(inArray(schema.householdMembers.id, statementMembers));
    const statementsOf = (ids: number[]) =>
      tx
        .select({
          id: schema.householdMembers.id,
          version: schema.householdMembers.audienceStatementVersion,
          at: schema.householdMembers.audienceStatementAt,
          hidden: sql<boolean>`${schema.householdMembers.deletedAt} is not null`,
        })
        .from(schema.householdMembers)
        .where(inArray(schema.householdMembers.id, ids))
        .orderBy(schema.householdMembers.id);
    const statement = { version: CURRENT_AUDIENCE_STATEMENT_VERSION, at: statementAt };
    assert.deepEqual(
      await statementsOf([hLiveMember, hHiddenMember]),
      [
        { id: hLiveMember, ...statement, hidden: false },
        { id: hHiddenMember, ...statement, hidden: true },
      ],
      "a13m: H's live and hidden memberships each hold a 13+ statement before the erasure",
    );
    // One sign-in, hidden in H and live in K (the "freed slot"): the report must mark it.
    const shared = `verify_priv_3_2a_shared_${newId()}`;
    await tx.insert(schema.householdMembers).values([
      {
        publicId: newId(),
        householdId: live.householdId,
        clerkUserId: shared,
        role: HOUSEHOLD_ROLE.member,
        deletedAt: new Date(),
      },
    ]);
    const kMember = await tx
      .select({ householdId: schema.householdMembers.householdId })
      .from(schema.householdMembers)
      .where(householdMemberInHousehold(K_SCOPE))
      .limit(1);
    await tx.insert(schema.householdMembers).values({
      publicId: newId(),
      householdId: kMember[0].householdId,
      clerkUserId: shared,
      role: HOUSEHOLD_ROLE.member,
    });
    // Neither of these is live elsewhere, by the resolver's rule (member row AND household live):
    // a sign-in live in H and hidden in K, and one hidden in H and live in a HIDDEN household.
    const liveInH = `verify_priv_3_2a_live_in_h_${newId()}`;
    const inHiddenHousehold = `verify_priv_3_2a_hidden_household_${newId()}`;
    const hiddenHousehold = await newHousehold(tx, 'verify PRIV-3 2a hidden K2');
    await tx
      .update(schema.households)
      .set({ deletedAt: new Date() })
      .where(eq(schema.households.id, hiddenHousehold));
    await tx.insert(schema.householdMembers).values([
      {
        publicId: newId(),
        householdId: live.householdId,
        clerkUserId: liveInH,
        role: HOUSEHOLD_ROLE.member,
      },
      {
        publicId: newId(),
        householdId: kMember[0].householdId,
        clerkUserId: liveInH,
        role: HOUSEHOLD_ROLE.member,
        deletedAt: new Date(),
      },
      {
        publicId: newId(),
        householdId: live.householdId,
        clerkUserId: inHiddenHousehold,
        role: HOUSEHOLD_ROLE.member,
        deletedAt: new Date(),
      },
      {
        publicId: newId(),
        householdId: hiddenHousehold,
        clerkUserId: inHiddenHousehold,
        role: HOUSEHOLD_ROLE.member,
      },
    ]);
    // K's movement that nothing references, inserted LAST: the newest movement row in the database.
    // A walk that widened `movements` to another household's unreferenced row would delete it with no
    // foreign key to stop it; the core's household check must.
    await insertMovementOwnedBy(asTx(tx), K_SCOPE, {
      publicId: newId(),
      slug: 'priv-3-2a-k-orphan',
      name: 'priv-3-2a K orphan movement',
      isBodyweight: false,
    });

    const hBefore = await idsByTable(tx, H_SCOPE);
    const kBefore = await idsByTable(tx, K_SCOPE);
    const sharedBefore = await sharedRows(tx);

    // The dry run: counts, pre-flights and memberships; nothing changes.
    const dry = await eraseHousehold(asTx(tx), h, { apply: false, grain: HOUSEHOLD_GRAIN });
    assert.deepEqual(
      dry.counts,
      GRAPH_NAMES.map((t) => ({ table: t, rows: hBefore[t].length })),
      "PRIV-3 2a: P3 the dry run counts H's rows in every graph table, in graph order",
    );
    assert.ok(
      dry.counts.every((c) => c.rows > 0),
      'PRIV-3 2a: P3 H holds a row in every graph table',
    );
    assert.deepEqual(
      dry.preflights,
      NO_PREFLIGHT,
      'PRIV-3 2a: P3 every pre-flight reads zero on H',
    );
    assert.equal(dry.restorePoint, null, 'PRIV-3 2a: P3 a dry run reports no restore point');
    assert.deepEqual(
      await idsByTable(tx, H_SCOPE),
      hBefore,
      'PRIV-3 2a: P3 the dry run erases nothing',
    );
    assert.deepEqual(
      dry.members.filter((m) => m.liveElsewhere).map((m) => m.clerkUserId),
      [shared],
      'PRIV-3 2a: P3 the report marks exactly the sign-in that is live in another household (not one hidden there, nor one in a hidden household)',
    );
    assert.equal(
      dry.members.length,
      hBefore.household_members.length,
      'PRIV-3 2a: P3 the report lists every membership of H, hidden ones too',
    );

    // Inside a caller's transaction (CAT-3 R0's shape): the core completes, the caller throws, and
    // the whole erasure is rolled back with the caller's transaction.
    let inner: Awaited<ReturnType<typeof eraseHousehold>> | undefined;
    await assert.doesNotReject(
      rolledBack(async (callerTx) => {
        inner = await eraseHousehold(asTx(callerTx), h, { apply: true, grain: HOUSEHOLD_GRAIN });
      }, tx),
      'PRIV-3 2a: P3 the core erases household H, hidden rows included',
    );
    assert.deepEqual(
      inner?.counts,
      dry.counts,
      'PRIV-3 2a: P3 the core reports the per-table counts it deleted, equal to the dry run',
    );
    assert.equal(
      inner?.total,
      dry.total,
      'PRIV-3 2a: P3 the deleted total equals the dry run total',
    );
    assert.deepEqual(
      await idsByTable(tx, H_SCOPE),
      hBefore,
      "PRIV-3 2a: P3 a caller's throw after the core rolls the whole erasure back",
    );

    // The erasure, applied.
    const applied = await eraseHousehold(asTx(tx), h, { apply: true, grain: HOUSEHOLD_GRAIN });
    assert.ok(
      applied.applied && applied.restorePoint && applied.restorePoint.walLsn.length > 0,
      'PRIV-3 2a: P3 an applied run reports its restore point',
    );
    assert.deepEqual(
      applied.counts,
      dry.counts,
      'PRIV-3 2a: P3 the applied counts are the dry run',
    );
    assert.deepEqual(
      Object.values(await idsByTable(tx, H_SCOPE)).flat(),
      [],
      "PRIV-3 2a: P3 no graph table holds a row of H's afterwards",
    );
    assert.equal(
      (await stillThere(tx, live.planted)) + (await stillThere(tx, hiddenSet.planted)),
      0,
      'PRIV-3 2a: P3 every planted row of H is gone by raw id, hidden ones included',
    );
    assert.deepEqual(
      await idsByTable(tx, K_SCOPE),
      kBefore,
      "PRIV-3 2a: P3 household K's id sets are unchanged, table by table",
    );
    assert.deepEqual(
      await statementsOf([hLiveMember, hHiddenMember, kStatementMember]),
      [{ id: kStatementMember, ...statement, hidden: false }],
      "a13m: H's two statements are gone with their memberships, and K's member keeps its own",
    );
    assert.deepEqual(
      await sharedRows(tx),
      sharedBefore,
      'PRIV-3 2a: P3 the reference tables and the global movements are unchanged',
    );
    await assert.rejects(
      eraseHousehold(asTx(tx), h, { apply: true, grain: HOUSEHOLD_GRAIN }),
      ErasureTargetNotFound,
      'PRIV-3 2a: P3 a second run finds nothing to erase',
    );
    await assert.rejects(
      eraseHousehold(asTx(tx), h, { apply: false, grain: HOUSEHOLD_GRAIN }),
      ErasureTargetNotFound,
      'PRIV-3 2a: P3 a dry run of an erased household finds nothing',
    );
    console.log(
      `✓ PRIV-3 2a: P3 the core erases ${dry.total} rows of H across all ${GRAPH_NAMES.length} graph tables (hidden rows in ${hiddenTables.length} tables), leaves K, the reference tables and the global movements unchanged (K's 13+ statement too, while H's live and hidden ones go), rolls back with a caller that throws, and marks the sign-in live elsewhere`,
    );
  });
}

// ── P3b: a DELETE that removes fewer rows than it counted aborts the erasure ───────────────────
async function verifyDeleteCountChecked(): Promise<void> {
  await rolledBack(async (tx) => {
    const H_SCOPE = householdScopeForScript(await newHousehold(tx, 'verify PRIV-3 2a P3b H'));
    const h = asOwner(H_SCOPE, 'PRIV-3 2a: H');
    await populateEveryGraphTable(tx, H_SCOPE, 'priv-3-2a-p3b');
    // A trigger that silently skips every delete of one leaf table. Without the RETURNING-length
    // check the skipped rows would surface later as an untyped 23503 (day_readiness -> profiles);
    // the check names the table first, with a correct report. Rolled back with the transaction.
    await tx.execute(sql`
      CREATE FUNCTION verify_priv_3_2a_skip_delete() RETURNS trigger LANGUAGE plpgsql
        AS $$ BEGIN RETURN NULL; END $$`);
    await tx.execute(sql`
      CREATE TRIGGER verify_priv_3_2a_skip_delete BEFORE DELETE ON day_readiness
        FOR EACH ROW EXECUTE FUNCTION verify_priv_3_2a_skip_delete()`);
    let thrown: unknown;
    try {
      await eraseHousehold(asTx(tx), h, { apply: true, grain: HOUSEHOLD_GRAIN });
    } catch (e) {
      thrown = e;
    }
    assert.ok(
      thrown instanceof ErasureCountMismatch &&
        thrown.table === 'day_readiness' &&
        thrown.expected === 1 &&
        thrown.actual === 0,
      `PRIV-3 2a: P3b a DELETE that removes fewer rows than it counted aborts with ErasureCountMismatch on that table (threw: ${String((thrown as Error)?.message).slice(0, 120)})`,
    );
    console.log(
      '✓ PRIV-3 2a: P3b a DELETE that removes fewer rows than it counted aborts the erasure, naming the table',
    );
  });
}

// ── P4: each pre-flight refuses, naming itself, and changes nothing ─────────────────────────────
async function verifyPreflightsRefuse(): Promise<void> {
  await rolledBack(async (tx) => {
    const H_SCOPE = householdScopeForScript(await newHousehold(tx, 'verify PRIV-3 2a P4 H'));
    const K_SCOPE = householdScopeForScript(await newHousehold(tx, 'verify PRIV-3 2a P4 K'));
    const h = asOwner(H_SCOPE, 'PRIV-3 2a: H');
    const H = (await populateEveryGraphTable(tx, H_SCOPE, 'priv-3-2a-p4-h')).planted;
    const K = (await populateEveryGraphTable(tx, K_SCOPE, 'priv-3-2a-p4-k')).planted;
    const one = (m: Map<string, number[]>, t: string) => m.get(t)![0];

    /** A copy of `from`'s entry with no session, superset or prescription, then `values`. */
    const plantEntry = async (
      sp: VerifyTx,
      from: number,
      values: Partial<typeof schema.entries.$inferInsert>,
    ) => {
      const [base] = await sp.select().from(schema.entries).where(eq(schema.entries.id, from));
      const { id, ...rest } = base;
      void id;
      const [row] = await sp
        .insert(schema.entries)
        .values({
          ...rest,
          publicId: newId(),
          clientId: newId(),
          sessionId: null,
          supersetId: null,
          supersetOrder: null,
          prescriptionId: null,
          prescriptionSet: null,
          ...values,
        })
        .returning({ id: schema.entries.id });
      return row.id;
    };
    /** A nullable pointer the check guards: the planted row must still hold it after the refusal. */
    type Pointer = { table: PgTableWithId; id: number; column: string; value: number };
    type PgTableWithId = (typeof HOUSEHOLD_GRAPH)[number]['table'];
    const pointerOf = async (sp: VerifyTx, p: Pointer) =>
      Number(
        rowsOf<{ v: number | string | null }>(
          await sp.execute(
            sql`SELECT ${sql.identifier(p.column)} AS v FROM ${p.table} WHERE ${p.table.id} = ${p.id}`,
          ),
        )[0].v,
      );

    const cases: {
      check: PreflightCheck;
      what: string;
      plant: (sp: VerifyTx) => Promise<Pointer | null>;
    }[] = [
      {
        check: 'a',
        what: "K's athlete's target on H's prescription",
        plant: async (sp) => {
          await sp.insert(schema.prescriptionTargets).values({
            publicId: newId(),
            prescriptionId: one(H, 'prescriptions'),
            profileId: one(K, 'profiles'),
            load: '45',
          });
          return null;
        },
      },
      {
        check: 'a',
        what: "H's athlete's target on K's prescription",
        plant: async (sp) => {
          await sp.insert(schema.prescriptionTargets).values({
            publicId: newId(),
            prescriptionId: one(K, 'prescriptions'),
            profileId: one(H, 'profiles'),
            load: '45',
          });
          return null;
        },
      },
      {
        check: 'b',
        what: "K's athlete's entry in H's session",
        plant: async (sp) => {
          await plantEntry(sp, one(K, 'entries'), { sessionId: one(H, 'sessions') });
          return null;
        },
      },
      {
        check: 'c',
        what: "K's athlete's entry in H's superset",
        plant: async (sp) => {
          await plantEntry(sp, one(K, 'entries'), {
            sessionId: one(K, 'sessions'),
            supersetId: one(H, 'supersets'),
            supersetOrder: 2,
          });
          return null;
        },
      },
      {
        check: 'd',
        what: "K's athlete's entry on H's movement",
        plant: async (sp) => {
          await plantEntry(sp, one(K, 'entries'), { movementId: one(H, 'movements') });
          return null;
        },
      },
      {
        check: 'd',
        what: "K's prescription on H's movement",
        plant: async (sp) => {
          await sp
            .update(schema.prescriptions)
            .set({ movementId: one(H, 'movements') })
            .where(eq(schema.prescriptions.id, one(K, 'prescriptions')));
          return null;
        },
      },
      {
        check: 'e',
        what: "K's workout copied from H's workout",
        plant: async (sp) => {
          const id = one(K, 'workouts');
          await sp
            .update(schema.workouts)
            .set({ copiedFromWorkoutId: one(H, 'workouts'), copiedFromProgramName: 'P4 copy' })
            .where(eq(schema.workouts.id, id));
          return {
            table: schema.workouts,
            id,
            column: 'copied_from_workout_id',
            value: one(H, 'workouts'),
          };
        },
      },
      {
        check: 'f',
        what: "K's session naming H's workout",
        plant: async (sp) => {
          const id = one(K, 'sessions');
          await sp
            .update(schema.sessions)
            .set({ workoutId: one(H, 'workouts') })
            .where(eq(schema.sessions.id, id));
          return { table: schema.sessions, id, column: 'workout_id', value: one(H, 'workouts') };
        },
      },
      {
        check: 'g',
        what: "K's entry naming H's prescription",
        plant: async (sp) => {
          const id = one(K, 'entries');
          await sp
            .update(schema.entries)
            .set({ prescriptionId: one(H, 'prescriptions') })
            .where(eq(schema.entries.id, id));
          return {
            table: schema.entries,
            id,
            column: 'prescription_id',
            value: one(H, 'prescriptions'),
          };
        },
      },
      {
        check: 'h',
        what: "K's athlete's assignment to H's program",
        plant: async (sp) => {
          await mkAssignment(sp, {
            blockId: one(H, 'program_blocks'),
            profileId: one(K, 'profiles'),
            idx: 1,
          });
          return null;
        },
      },
      {
        check: 'h',
        what: "H's athlete's assignment to K's program",
        plant: async (sp) => {
          await mkAssignment(sp, {
            blockId: one(K, 'program_blocks'),
            profileId: one(H, 'profiles'),
            idx: 1,
          });
          return null;
        },
      },
      {
        // Beta 1 G1 chunk 1 (c): `moved_by` is `SET NULL`, so without (j) H's erasure would erase
        // who recorded K's move.
        check: 'j',
        what: "K's athlete's move recorded by H's member",
        plant: async (sp) => {
          const id = one(K, 'workout_moves');
          await sp
            .update(schema.workoutMoves)
            .set({ movedBy: one(H, 'household_members') })
            .where(eq(schema.workoutMoves.id, id));
          return {
            table: schema.workoutMoves,
            id,
            column: 'moved_by',
            value: one(H, 'household_members'),
          };
        },
      },
    ];

    for (const c of cases) {
      await rolledBack(async (sp) => {
        const pointer = await c.plant(sp);
        const before = [await idsByTable(sp, H_SCOPE), await idsByTable(sp, K_SCOPE)];
        let thrown: unknown;
        try {
          await eraseHousehold(asTx(sp), h, { apply: true, grain: HOUSEHOLD_GRAIN });
        } catch (e) {
          thrown = e;
        }
        assert.ok(
          thrown instanceof ErasurePreflightRefused && thrown.check === c.check,
          `PRIV-3 2a: P4 (${c.check}) ${c.what} refuses the erasure, naming (${c.check}) (threw: ${String((thrown as Error)?.message).slice(0, 120)})`,
        );
        if (c.check === 'j') {
          assert.equal(
            thrown.count,
            1,
            `PRIV-3 2a: P4 (${c.check}) ${c.what} refuses with its count`,
          );
        }
        assert.deepEqual(
          [await idsByTable(sp, H_SCOPE), await idsByTable(sp, K_SCOPE)],
          before,
          `PRIV-3 2a: P4 (${c.check}) the refusal changes no row of H or K`,
        );
        if (pointer) {
          assert.equal(
            await pointerOf(sp, pointer),
            pointer.value,
            `PRIV-3 2a: P4 (${c.check}) the planted row still points at H's row`,
          );
        }
        const dry = await eraseHousehold(asTx(sp), h, { apply: false, grain: HOUSEHOLD_GRAIN });
        assert.deepEqual(
          PREFLIGHT_CHECKS.filter((x) => dry.preflights[x] !== 0),
          [c.check],
          `PRIV-3 2a: P4 (${c.check}) the dry run reports (${c.check}) alone`,
        );
        if (c.check === 'j') {
          assert.equal(
            dry.preflights[c.check],
            1,
            `PRIV-3 2a: P4 (${c.check}) the dry run counts it once`,
          );
        }
      }, tx);
    }

    // (d) the other way: H's own entry on K's movement is erased with H, and is not refused.
    await rolledBack(async (sp) => {
      await plantEntry(sp, one(H, 'entries'), { movementId: one(K, 'movements') });
      await assert.doesNotReject(
        eraseHousehold(asTx(sp), h, { apply: true, grain: HOUSEHOLD_GRAIN }),
        "PRIV-3 2a: P4 (d) H's own entry on another household's movement does not refuse",
      );
      assert.equal(
        await stillThere(sp, new Map([['movements', [one(K, 'movements')]]])),
        1,
        "PRIV-3 2a: P4 (d) K's movement survives H's erasure",
      );
    }, tx);
    // (j) the other way: H's athlete's move recorded by K's member is H's row, erased with H; K's
    // member is not touched.
    await rolledBack(async (sp) => {
      await sp
        .update(schema.workoutMoves)
        .set({ movedBy: one(K, 'household_members') })
        .where(eq(schema.workoutMoves.id, one(H, 'workout_moves')));
      await assert.doesNotReject(
        eraseHousehold(asTx(sp), h, { apply: true, grain: HOUSEHOLD_GRAIN }),
        "PRIV-3 2a: P4 (j) H's athlete's move recorded by another household's member does not refuse",
      );
      assert.deepEqual(
        [
          await stillThere(sp, new Map([['workout_moves', [one(H, 'workout_moves')]]])),
          await stillThere(sp, new Map([['household_members', [one(K, 'household_members')]]])),
        ],
        [0, 1],
        "PRIV-3 2a: P4 (j) H's move is erased with H and K's member survives",
      );
    }, tx);
    // (j)'s census, unscoped (beside (e)–(h)'s): zero on the fixture world, which holds a move of
    // H's and K's each recorded by its own member, and exactly the planted move once one crosses.
    await rolledBack(async (sp) => {
      assert.deepEqual(
        await movesRecordedAcrossHouseholds(sp),
        [],
        'PRIV-3 2a: P4 (j) the census finds no move recorded across households on the fixture world',
      );
      await sp
        .update(schema.workoutMoves)
        .set({ movedBy: one(H, 'household_members') })
        .where(eq(schema.workoutMoves.id, one(K, 'workout_moves')));
      assert.deepEqual(
        await movesRecordedAcrossHouseholds(sp),
        [one(K, 'workout_moves')],
        'PRIV-3 2a: P4 (j) the census finds a move recorded by a member of another household',
      );
    }, tx);
    console.log(
      `✓ PRIV-3 2a: P4 each of ${cases.length} pre-flight cases, planted alone ((a) and (h) both ways, (d) by entry and by prescription), refuses the erasure naming itself and changes nothing (the SET NULL pointers of (e), (f), (g) and (j) included); (d) and (j) the other way erase`,
    );
  });
}

// ── P6: "Erase one athlete" through the core at athlete grain (PRIV-3 PR 3-i; FAM-1 step 5) ───────

/** P's ids in each athlete-grain table, by `ATHLETE_GRAPH`'s raw scope (never through the core). */
async function athleteIds(tx: VerifyTx, p: number): Promise<Record<string, number[]>> {
  const out: Record<string, number[]> = {};
  for (const { table, scope } of ATHLETE_GRAPH) {
    out[table] = idsOf(
      await tx.execute(sql`SELECT id FROM ${sql.identifier(table)} WHERE ${scope(p)} ORDER BY 1`),
    );
  }
  return out;
}

/** P's rows in each athlete-grain table as `id:md5(row)`, so a changed column shows, not only a gone row. */
async function athleteRowTexts(tx: VerifyTx, p: number): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const { table, scope } of ATHLETE_GRAPH) {
    out[table] = rowsOf<{ r: string }>(
      await tx.execute(
        sql`SELECT x.id::text || ':' || md5(x::text) AS r FROM ${sql.identifier(table)} x WHERE x.id IN (SELECT id FROM ${sql.identifier(table)} WHERE ${scope(p)}) ORDER BY x.id`,
      ),
    ).map((row) => row.r);
  }
  return out;
}

/** The program check's answer when nothing refers to the programs: every check empty. */
const NO_PROGRAM_REFS = Object.fromEntries(PROGRAM_PREFLIGHT_CHECKS.map((c) => [c, []]));
/** The condition "this profile id is `p`" (the `except` of `programRefsRows`, the athlete of the checks). */
const isProfile =
  (p: number): IdIn =>
  (id) =>
    sql`${id} = ${p}`;

const countsOf = (ids: Record<string, number[]>) =>
  Object.fromEntries(Object.entries(ids).map(([t, xs]) => [t, xs.length]));

/** The athlete grain for a profile id: the core takes its `public_id`. */
async function grainOf(tx: VerifyTx, profileId: number) {
  const [{ publicId }] = await tx
    .select({ publicId: schema.profiles.publicId })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, profileId));
  return { kind: 'athlete', profilePublicId: publicId } as const;
}

/** What a call threw, or `undefined`: so a wrong error fails an assertion that names the proof. */
async function thrownBy(fn: () => Promise<unknown>): Promise<unknown> {
  try {
    await fn();
  } catch (e) {
    return e;
  }
  return undefined;
}
const messageOf = (e: unknown) => String((e as Error | undefined)?.message).slice(0, 160);

/**
 * Household A's fixture for P6 (FAM-1 step 5's): two template programs, one shared and one only P is
 * on, and an athlete-making helper that gives a kid a row in every athlete-grain table (two entries,
 * one hidden; three assignments, one closed and one hidden), each row's count known in advance.
 */
async function athleteFamily(tx: VerifyTx, A_SCOPE: HouseholdScope) {
  const exec = asTx(tx);
  const sharedBlock = await mkTemplateBlock(exec, A_SCOPE, 'priv-3-3i-family');
  const onlyP = await mkTemplateBlock(exec, A_SCOPE, 'priv-3-3i-only-p');
  const householdId = await householdOf(tx, sharedBlock);
  const entryBase = await probeEntryBase(tx, sharedBlock, 'PRIV-3 3-i');
  // A prescription of household A's own, so every one of the athletes' rows is household A's: the
  // household graph erases a target with A only when its athlete AND its prescription are A's.
  const [aPrescription] = await tx
    .select({ prescriptionId: schema.prescriptions.id })
    .from(schema.prescriptions)
    .innerJoin(schema.programBlocks, eq(schema.programBlocks.id, schema.prescriptions.blockId))
    .where(eq(schema.programBlocks.householdId, householdId))
    .orderBy(schema.prescriptions.id)
    .limit(1);
  assert.ok(
    aPrescription,
    "PRIV-3 3-i: household A holds a prescription for the athletes' targets",
  );
  const { prescriptionId } = aPrescription;
  // Beta 1 G1 chunk 1 (c): a workout of the shared program, which each athlete's move names.
  const movedWorkout = (await insertWorkoutOwnedBy(exec, A_SCOPE, {
    blockId: sharedBlock,
    clientId: newId(),
    name: 'priv-3-3i moved workout',
    description: null,
  }))!;
  const [{ metricKey }] = await tx
    .select({ metricKey: schema.metricDefinitions.key })
    .from(schema.metricDefinitions)
    .orderBy(schema.metricDefinitions.key)
    .limit(1);
  const session = async (profileId: number, day: string) =>
    (
      await tx
        .insert(schema.sessions)
        .values({
          publicId: newId(),
          clientId: newId(),
          profileId,
          activityDate: day,
          sessionType: SESSION_TYPES[0],
        })
        .returning({ id: schema.sessions.id })
    )[0].id;
  const athlete = async (name: string, onBlocks: number[]) => {
    const id = await mkKid(tx, householdId, name);
    const sessionId = await session(id, '2026-11-10');
    const [ss] = await tx
      .insert(schema.supersets)
      .values({ publicId: newId(), clientId: newId(), sessionId })
      .returning({ id: schema.supersets.id });
    for (const hidden of [false, true]) {
      const [e] = await tx
        .insert(schema.entries)
        .values({
          ...entryBase,
          publicId: newId(),
          clientId: newId(),
          profileId: id,
          sessionId,
          supersetId: ss.id,
          supersetOrder: hidden ? 2 : 1,
          prescriptionId: null,
          prescriptionSet: null,
          deletedAt: hidden ? new Date() : null,
        })
        .returning({ id: schema.entries.id });
      const [es] = await tx
        .insert(schema.entrySets)
        .values({ publicId: newId(), clientId: newId(), entryId: e.id, idx: 1 })
        .returning({ id: schema.entrySets.id });
      await tx.insert(schema.entrySetQuantities).values({
        clientId: newId(),
        entrySetId: es.id,
        slot: QUANTITY_SLOT.primary,
        dimension: UNIT_DIMENSION.mass,
        unit: 'lb',
        valueNum: '45',
      });
    }
    await tx.insert(schema.dayReadiness).values({
      publicId: newId(),
      profileId: id,
      readinessDate: '2026-11-10',
      gateColor: GATE_COLORS[0],
    });
    await tx.insert(schema.rampTargets).values({
      publicId: newId(),
      profileId: id,
      metricKey,
      weekStart: '2026-11-09',
      targetValue: '10',
    });
    await tx
      .insert(schema.prescriptionTargets)
      .values({ publicId: newId(), prescriptionId, profileId: id, load: '45' });
    for (const [i, blockId] of onBlocks.entries()) {
      await mkAssignment(tx, { blockId, profileId: id, idx: i }, WEEKDAYS);
    }
    // A closed and a hidden assignment too: history and a program taken off before it started.
    const closed = await mkAssignment(
      tx,
      {
        blockId: sharedBlock,
        profileId: id,
        idx: 5,
        activeFrom: '2026-10-01',
        activeTo: '2026-10-31',
      },
      [2],
    );
    await mkAssignment(tx, {
      blockId: sharedBlock,
      profileId: id,
      idx: 6,
      activeFrom: '2026-12-01',
      deletedAt: new Date(),
    });
    // A move of the shared program's workout, on the closed assignment (history: a moved day).
    await plantMove(tx, {
      profileId: id,
      assignmentId: closed,
      workoutId: movedWorkout.id,
      firstDueDay: '2026-10-05',
      toDay: '2026-10-06',
    });
    return { id, sessionId, supersetId: ss.id };
  };
  /** The rows `athlete(name, blocks)` plants, per table, written out so no count checks itself. */
  const known = (blocks: number) => ({
    entry_set_quantities: 2,
    entry_sets: 2,
    entries: 2,
    supersets: 1,
    sessions: 1,
    day_readiness: 1,
    ramp_targets: 1,
    workout_moves: 1,
    prescription_targets: 1,
    program_assignment_weekdays: blocks * WEEKDAYS.length + 1,
    program_assignments: blocks + 2,
    profiles: 1,
  });
  return {
    exec,
    householdId,
    sharedBlock,
    onlyP,
    entryBase,
    session,
    athlete,
    known,
    publicIdOf: async (blockId: number) =>
      (
        await tx
          .select({ publicId: schema.programBlocks.publicId })
          .from(schema.programBlocks)
          .where(eq(schema.programBlocks.id, blockId))
      )[0].publicId,
  };
}

async function verifyAthleteErasure({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  const h = asOwner(A_SCOPE, 'PRIV-3 3-i: P6 household A');
  const k = asOwner(B_SCOPE, 'PRIV-3 3-i: P6 household B');

  // ── 1 · The survivors: P erased, the sibling, household A's other rows and B exactly as they were.
  // First and in its own savepoint (the plan's DS1): mutations 813 and 817 widen one table's scope,
  // and each must fail here, on the survivors or on the owner check, before any count is compared.
  await rolledBack(async (tx) => {
    const f = await athleteFamily(tx, A_SCOPE);
    const P = await f.athlete('Erase probe', [f.sharedBlock, f.onlyP]);
    const S = await f.athlete('Sibling probe', [f.sharedBlock]);
    // Two more programs P is on where the sibling's only assignment is closed, or hidden: neither
    // is "only P was on", so a report that read open, live assignments only would wrongly list them.
    for (const [i, sibling] of [
      { activeFrom: '2026-09-01', activeTo: '2026-09-30' },
      { activeFrom: '2026-12-01', deletedAt: new Date() },
    ].entries()) {
      const blockId = await mkTemplateBlock(f.exec, A_SCOPE, `priv-3-3i-sibling-${i}`);
      await mkAssignment(tx, { blockId, profileId: P.id, idx: 8 + i });
      await mkAssignment(tx, { blockId, profileId: S.id, idx: 8 + i, ...sibling });
    }
    const pIds = await athleteIds(tx, P.id);
    const siblingBefore = await athleteRowTexts(tx, S.id);
    const aBefore = await idsByTable(tx, A_SCOPE);
    const bBefore = await idsByTable(tx, B_SCOPE);
    const grain = await grainOf(tx, P.id);

    let report: Awaited<ReturnType<typeof eraseHousehold>> | undefined;
    const thrown = await thrownBy(async () => {
      report = await eraseHousehold(asTx(tx), h, { apply: true, grain });
    });
    assert.equal(
      thrown,
      undefined,
      `PRIV-3 3-i: P6 the core erases athlete P (threw: ${messageOf(thrown)})`,
    );
    assert.deepEqual(
      await athleteRowTexts(tx, S.id),
      siblingBefore,
      "PRIV-3 3-i: P6 the sibling's rows are exactly as they were",
    );
    assert.deepEqual(
      countsOf(await athleteIds(tx, P.id)),
      Object.fromEntries(ATHLETE_GRAPH_TABLES.map((t) => [t, 0])),
      'PRIV-3 3-i: P6 after the erasure P has no row in any athlete-grain table',
    );
    const aAfter = await idsByTable(tx, A_SCOPE);
    for (const t of GRAPH_NAMES) {
      const gone = new Set(pIds[t] ?? []);
      assert.deepEqual(
        aAfter[t],
        aBefore[t].filter((id) => !gone.has(id)),
        `PRIV-3 3-i: P6 household A's ${t} lost exactly P's rows`,
      );
    }
    assert.deepEqual(
      await idsByTable(tx, B_SCOPE),
      bBefore,
      "PRIV-3 3-i: P6 household B's rows are unchanged, table by table",
    );
    // The report is read under P's locks and BEFORE the walk deletes the assignments it depends on.
    assert.deepEqual(
      report?.grain === 'athlete' ? report.blocks : null,
      [await f.publicIdOf(f.onlyP)],
      'PRIV-3 3-i: P6 an applied run reports the program only P was on, read before the walk',
    );
    // The program grain's check (PRIV-3 PR 3b, `programRefsRows`), positive control: a sibling who
    // did a workout of the program only P was on (no assignment) is caught, because removing the
    // block would SET NULL their session's workout silently. Run after P's erasure, so its `except`
    // (P) is vacuous here; the `removable` proofs in P6b exercise it over P's live rows.
    const onlyPRefs = () =>
      programRefsRows(asTx(tx), { blocks: (id) => sql`${id} = ${f.onlyP}` }, isProfile(P.id));
    assert.deepEqual(
      await onlyPRefs(),
      NO_PROGRAM_REFS,
      'PRIV-3 3-i: P6 nobody else logged against the program only P was on',
    );
    const w = (await insertWorkoutOwnedBy(f.exec, A_SCOPE, {
      blockId: f.onlyP,
      clientId: newId(),
      name: 'Only P day',
      description: null,
    }))!;
    const [borrowed] = await tx
      .insert(schema.sessions)
      .values({
        publicId: newId(),
        clientId: newId(),
        profileId: S.id,
        activityDate: '2026-11-12',
        sessionType: SESSION_TYPE.workout,
        workoutId: w.id,
        workoutName: 'Only P day',
      })
      .returning({ id: schema.sessions.id });
    assert.deepEqual(
      await onlyPRefs(),
      { ...NO_PROGRAM_REFS, sessions: [borrowed.id] },
      "PRIV-3 3-i: P6 a sibling's session on a workout of a program only P was on is caught before its removal",
    );
  });

  // ── 2 · The resolve: an athlete outside the scope's household is not found, in both modes ────────
  await rolledBack(async (tx) => {
    const f = await athleteFamily(tx, A_SCOPE);
    const P = await f.athlete('Resolve probe', [f.sharedBlock]);
    const kBlock = await mkTemplateBlock(f.exec, B_SCOPE, 'priv-3-3i-resolve-k');
    const kAthlete = await mkKid(tx, await householdOf(tx, kBlock), 'Resolve probe K');
    const aBefore = await idsByTable(tx, A_SCOPE);
    const bBefore = await idsByTable(tx, B_SCOPE);
    const cases = [
      ["H's scope with K's athlete", h, await grainOf(tx, kAthlete)],
      ["K's scope with H's athlete", k, await grainOf(tx, P.id)],
      ['an unknown public_id', h, { kind: 'athlete', profilePublicId: newId() } as const],
    ] as const;
    for (const [what, scope, grain] of cases) {
      for (const apply of [true, false]) {
        const thrown = await thrownBy(() => eraseHousehold(asTx(tx), scope, { apply, grain }));
        assert.ok(
          thrown instanceof ErasureAthleteNotInHousehold,
          `PRIV-3 3-i: P6 ${what} refuses with ErasureAthleteNotInHousehold (${apply ? 'apply' : 'dry run'}; threw: ${messageOf(thrown)})`,
        );
      }
    }
    assert.deepEqual(
      [await idsByTable(tx, A_SCOPE), await idsByTable(tx, B_SCOPE)],
      [aBefore, bBefore],
      'PRIV-3 3-i: P6 a refused resolve changes no row of A or B',
    );
    // A household that is gone (its scope minted, its row then removed): the household's refusal,
    // the same in both modes, before any athlete is resolved.
    const gone = await newHousehold(tx, 'verify PRIV-3 3-i gone');
    const GONE_SCOPE = householdScopeForScript(gone);
    const goneScope = asOwner(GONE_SCOPE, 'PRIV-3 3-i: P6 a gone household');
    await tx.delete(schema.households).where(eq(schema.households.id, gone));
    for (const grain of [
      { kind: 'athlete', profilePublicId: newId() } as const,
      programs([newId()]),
    ]) {
      for (const apply of [true, false]) {
        const thrown = await thrownBy(() => eraseHousehold(asTx(tx), goneScope, { apply, grain }));
        assert.ok(
          thrown instanceof ErasureTargetNotFound,
          `PRIV-3 3-i/3b: P6 a household that is gone refuses with ErasureTargetNotFound at ${grain.kind} grain (${apply ? 'apply' : 'dry run'}; threw: ${messageOf(thrown)})`,
        );
      }
    }
  });

  // ── 3 · Each athlete pre-flight, planted alone, refuses naming itself and changes nothing ────────
  type Plant = (
    tx: VerifyTx,
    f: Awaited<ReturnType<typeof athleteFamily>>,
    P: Awaited<ReturnType<Awaited<ReturnType<typeof athleteFamily>>['athlete']>>,
    S: Awaited<ReturnType<Awaited<ReturnType<typeof athleteFamily>>['athlete']>>,
  ) => Promise<{ ids: number[] }>;
  const kPrescription = async (tx: VerifyTx) =>
    (await populateEveryGraphTable(tx, B_SCOPE, 'priv-3-3i-k')).planted.get('prescriptions')![0];
  const siblingEntry = async (
    tx: VerifyTx,
    f: Awaited<ReturnType<typeof athleteFamily>>,
    profileId: number,
    over: Partial<typeof schema.entries.$inferInsert>,
  ) =>
    (
      await tx
        .insert(schema.entries)
        .values({
          ...f.entryBase,
          publicId: newId(),
          clientId: newId(),
          profileId,
          supersetId: null,
          supersetOrder: null,
          prescriptionId: null,
          prescriptionSet: null,
          ...over,
        })
        .returning({ id: schema.entries.id })
    )[0].id;
  const letters: { check: AthletePreflightCheck; what: string; plant: Plant }[] = [
    {
      check: 'a',
      what: "P's target on another household's prescription",
      plant: async (tx, _f, P) => {
        const [t] = await tx
          .insert(schema.prescriptionTargets)
          .values({
            publicId: newId(),
            prescriptionId: await kPrescription(tx),
            profileId: P.id,
            load: '45',
          })
          .returning({ id: schema.prescriptionTargets.id });
        return { ids: [t.id] };
      },
    },
    {
      check: 'b',
      what: "a sibling's entry in P's session",
      plant: async (tx, f, P, S) => ({
        ids: [await siblingEntry(tx, f, S.id, { sessionId: P.sessionId })],
      }),
    },
    {
      check: 'c',
      what: "a sibling's entry, in the sibling's own session, in P's superset",
      plant: async (tx, f, P, S) => ({
        ids: [
          await siblingEntry(tx, f, S.id, {
            sessionId: S.sessionId,
            supersetId: P.supersetId,
            supersetOrder: 3,
          }),
        ],
      }),
    },
    {
      check: 'h',
      what: "P's assignment to another household's program",
      // A fresh program of B's that only P is on (by the stray), so a report that read every
      // household's programs would list it.
      plant: async (tx, f, P) => {
        const kBlock = await mkTemplateBlock(f.exec, B_SCOPE, 'priv-3-3i-stray-k');
        return { ids: [await mkAssignment(tx, { blockId: kBlock, profileId: P.id, idx: 7 }, [1])] };
      },
    },
  ];
  for (const c of letters) {
    await rolledBack(async (tx) => {
      const f = await athleteFamily(tx, A_SCOPE);
      const P = await f.athlete('Pre-flight probe', [f.sharedBlock, f.onlyP]);
      const S = await f.athlete('Pre-flight sibling', [f.sharedBlock]);
      const planted = await c.plant(tx, f, P, S);
      const grain = await grainOf(tx, P.id);
      const before = [await idsByTable(tx, A_SCOPE), await idsByTable(tx, B_SCOPE)];
      const thrown = await thrownBy(() => eraseHousehold(asTx(tx), h, { apply: true, grain }));
      assert.ok(
        thrown instanceof ErasurePreflightRefused && thrown.check === c.check,
        `PRIV-3 3-i: P6 (${c.check}) ${c.what} refuses the erasure, naming (${c.check}) (threw: ${messageOf(thrown)})`,
      );
      assert.deepEqual(
        [await idsByTable(tx, A_SCOPE), await idsByTable(tx, B_SCOPE)],
        before,
        `PRIV-3 3-i: P6 (${c.check}) the refusal changes no row of A or B`,
      );
      const dry = await eraseHousehold(asTx(tx), h, { apply: false, grain });
      assert.deepEqual(
        ATHLETE_PREFLIGHT_CHECKS.filter((x) => dry.preflights[x] !== 0),
        [c.check],
        `PRIV-3 3-i: P6 (${c.check}) the dry run reports (${c.check}) alone`,
      );
      // The planted row is never counted as P's: (a) and (h) are on B's program, which the household
      // conjunct in rowsFor leaves out even though the athlete scope (profile_id = P) takes them.
      assert.deepEqual(
        dry.counts,
        ATHLETE_GRAPH_TABLES.map((t) => ({ table: t, rows: f.known(2)[t] })),
        `PRIV-3 3-i: P6 (${c.check}) the dry run counts P's own rows only, the household conjunct leaving the planted row out`,
      );
      assert.deepEqual(
        (await athletePreflightRows(tx, (id) => sql`${id} = ${P.id}`))[c.check],
        planted.ids,
        `PRIV-3 3-i: P6 (${c.check}) athletePreflightRows finds exactly ${c.what}`,
      );
      // The report never offers another household's program, even one only P is on (by the stray).
      assert.deepEqual(
        dry.blocks,
        [await f.publicIdOf(f.onlyP)],
        "PRIV-3 3-i: P6 the report never lists another household's program",
      );
    });
  }

  // ── 4 · Known counts: a hidden athlete's rows, counted and deleted, equal what was planted ────────
  // Separate from case 1 (DS1): here the counts are compared with numbers written down in advance,
  // so a scope shared by the count and the delete cannot hide an undercount (CX4).
  await rolledBack(async (tx) => {
    const f = await athleteFamily(tx, A_SCOPE);
    const P = await f.athlete('Known-count probe', [f.sharedBlock, f.onlyP]);
    await f.athlete('Known-count sibling', [f.sharedBlock]);
    // A hidden athlete is erased like a live one: the resolve reads no deleted_at.
    await tx
      .update(schema.profiles)
      .set({ deletedAt: new Date() })
      .where(eq(schema.profiles.id, P.id));
    const planted = await athleteIds(tx, P.id);
    const known = f.known(2);
    assert.deepEqual(
      countsOf(planted),
      known,
      'PRIV-3 3-i: P6 the fixture planted the known number of P rows in each athlete-grain table',
    );
    const expected = ATHLETE_GRAPH_TABLES.map((t) => ({ table: t, rows: known[t] }));
    const grain = await grainOf(tx, P.id);
    const dry = await eraseHousehold(asTx(tx), h, { apply: false, grain });
    assert.equal(dry.grain, 'athlete', 'PRIV-3 3-i: P6 the report names its grain');
    assert.deepEqual(
      dry.counts,
      expected,
      "PRIV-3 3-i: P6 the dry run counts exactly P's planted rows, in ATHLETE_GRAPH order and no other table",
    );
    assert.deepEqual(
      dry.preflights,
      Object.fromEntries(ATHLETE_PREFLIGHT_CHECKS.map((c) => [c, 0])),
      'PRIV-3 3-i: P6 the dry run reads the athlete letters (a), (b), (c) and (h), each zero',
    );
    assert.deepEqual(dry.members, [], 'PRIV-3 3-i: P6 the athlete grain reports no membership');
    assert.deepEqual(
      dry.blocks,
      [await f.publicIdOf(f.onlyP)],
      'PRIV-3 3-i: P6 the report lists the program only P was ever on, not one a sibling was on',
    );
    assert.equal(dry.restorePoint, null, 'PRIV-3 3-i: P6 a dry run reports no restore point');
    const applied = await eraseHousehold(asTx(tx), h, { apply: true, grain });
    assert.deepEqual(
      applied.counts,
      expected,
      "PRIV-3 3-i: P6 the applied run deletes exactly P's planted rows, table by table",
    );
    assert.ok(
      applied.restorePoint && applied.restorePoint.walLsn.length > 0,
      'PRIV-3 3-i: P6 an applied run reports its restore point',
    );
    assert.equal(
      await stillThere(tx, new Map(Object.entries(planted))),
      0,
      'PRIV-3 3-i: P6 every planted row of the hidden athlete is gone by raw id',
    );
    const again = await thrownBy(() => eraseHousehold(asTx(tx), h, { apply: true, grain }));
    assert.ok(
      again instanceof ErasureAthleteNotInHousehold,
      `PRIV-3 3-i: P6 a second run finds no athlete to erase (threw: ${messageOf(again)})`,
    );
  });
  console.log(
    `✓ PRIV-3 3-i: P6 erasing one athlete through the core removes exactly their rows in all ${ATHLETE_GRAPH_TABLES.length} athlete-grain tables (a hidden athlete too), leaves a sibling, household A's other rows and household B as they were, refuses an athlete outside the household in both modes, refuses each of (a), (b), (c) and (h) planted alone, and lists only this household's program only they were on`,
  );
}

// ── P6b: the program grain (PRIV-3 PR 3b, the plan's R3b-7) ─────────────────────────────────────

/** Every graph row of a household as `id:md5(row)`, by table, so a nulled pointer shows, not only a gone row. */
async function graphRowTexts(
  tx: VerifyTx,
  scope: HouseholdScope,
): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const g of HOUSEHOLD_GRAPH) {
    out[graphTableName(g.table)] = rowsOf<{ r: string }>(
      await tx.execute(
        sql`SELECT x.id::text || ':' || md5(x::text) AS r FROM ${g.table} x WHERE x.id IN (SELECT ${g.table.id} FROM ${g.table} WHERE ${g.householdRows(scope)}) ORDER BY x.id`,
      ),
    ).map((row) => row.r);
  }
  return out;
}

/** `texts` without the rows whose id is in `drop`, by table. */
function withoutRows(
  texts: Record<string, string[]>,
  drop: ReadonlyMap<string, readonly number[]>,
): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(texts).map(([t, rows]) => [
      t,
      rows.filter((r) => !(drop.get(t) ?? []).includes(Number(r.split(':')[0]))),
    ]),
  );
}

/**
 * P6b's world. Household A: athlete P alone on `onlyP` and `onlyP2`, each with a workout, its day
 * slot, a prescription and its quantity; a copy of `onlyP`'s workout inside `onlyP` and one in
 * `onlyP2` (both removed with the list); a copy of it in A's `sharedBlock` (kept); P's own session,
 * entry and target on `onlyP`; sibling S on `sharedBlock`, which holds a prescription quantity of
 * its own. Household B: a program of its own, an athlete on it and a session of it. `removed` holds
 * the ids the removal of `[onlyP, onlyP2]` must delete, by table, written as they are planted so no
 * count checks itself.
 */
async function programFamily(tx: VerifyTx, A_SCOPE: HouseholdScope, B_SCOPE: HouseholdScope) {
  const f = await athleteFamily(tx, A_SCOPE);
  const onlyP2 = await mkTemplateBlock(f.exec, A_SCOPE, 'priv-3-3b-only-p2');
  const P = await f.athlete('Removal probe', [f.sharedBlock, f.onlyP, onlyP2]);
  const S = await f.athlete('Removal sibling', [f.sharedBlock]);
  const movementId = f.entryBase.movementId!;
  const removed = new Map<string, number[]>();
  const track = (t: string, id: number, listed: boolean) => {
    if (listed) removed.set(t, [...(removed.get(t) ?? []), Number(id)]);
  };

  /** A workout in `blockId` (a copy of `from`, if given), through the real writer. */
  const workout = async (
    scope: HouseholdScope,
    blockId: number,
    name: string,
    listed: boolean,
    from?: number,
  ) => {
    const w = (await insertWorkoutOwnedBy(asTx(tx), scope, {
      blockId,
      clientId: newId(),
      name,
      description: null,
      ...(from === undefined ? {} : { copiedFrom: { workoutId: from, programName: 'Only P' } }),
    }))!;
    track('workouts', w.id, listed);
    return w;
  };
  /** A program's day: a workout, its slot, a prescription and its quantity. */
  const programDay = async (
    scope: HouseholdScope,
    blockId: number,
    label: string,
    listed: boolean,
  ) => {
    const w = await workout(scope, blockId, `${label} day`, listed);
    const [slot] = await tx
      .insert(schema.blockDayWorkouts)
      .values({ blockId, weekday: 1, idx: 0, workoutId: w.id })
      .returning({ id: schema.blockDayWorkouts.id });
    track('block_day_workouts', slot.id, listed);
    const [x] = await tx
      .insert(schema.prescriptions)
      .values({
        publicId: newId(),
        blockId,
        workoutId: w.id,
        clientId: newId(),
        movementId,
        idx: 0,
      })
      .returning({ id: schema.prescriptions.id });
    track('prescriptions', x.id, listed);
    const [q] = await tx
      .insert(schema.prescriptionQuantities)
      .values({
        prescriptionId: x.id,
        slot: QUANTITY_SLOT.primary,
        dimension: UNIT_DIMENSION.mass,
        unit: 'lb',
        valueMin: '45',
      })
      .returning({ id: schema.prescriptionQuantities.id });
    track('prescription_quantities', q.id, listed);
    return { workoutId: w.id, workoutPublicId: w.publicId, prescriptionId: x.id };
  };
  /** A session of `workoutId` for a profile (hidden, if asked). */
  const sessionOn = async (profileId: number, workoutId: number | null, hidden = false) =>
    (
      await tx
        .insert(schema.sessions)
        .values({
          publicId: newId(),
          clientId: newId(),
          profileId,
          activityDate: '2026-11-12',
          sessionType: workoutId === null ? SESSION_TYPES[0] : SESSION_TYPE.workout,
          workoutId,
          workoutName: workoutId === null ? null : 'Only P day',
          deletedAt: hidden ? new Date() : null,
        })
        .returning({ id: schema.sessions.id })
    )[0].id;
  /** An entry on `prescriptionId` in `sessionId` (hidden, if asked). */
  const entryOn = async (
    profileId: number,
    sessionId: number,
    prescriptionId: number,
    hidden = false,
  ) =>
    (
      await tx
        .insert(schema.entries)
        .values({
          ...f.entryBase,
          publicId: newId(),
          clientId: newId(),
          profileId,
          sessionId,
          supersetId: null,
          supersetOrder: null,
          prescriptionId,
          prescriptionSet: 1,
          deletedAt: hidden ? new Date() : null,
        })
        .returning({ id: schema.entries.id })
    )[0].id;

  track('program_blocks', f.onlyP, true);
  track('program_blocks', onlyP2, true);
  const day = await programDay(A_SCOPE, f.onlyP, 'Only P', true);
  const day2 = await programDay(A_SCOPE, onlyP2, 'Only P2', true);
  await workout(A_SCOPE, f.onlyP, 'Only P copy inside', true, day.workoutId);
  await workout(A_SCOPE, onlyP2, 'Only P copy into P2', true, day.workoutId);
  const kept = await workout(A_SCOPE, f.sharedBlock, 'Only P copy kept', false, day.workoutId);
  await tx
    .update(schema.workouts)
    .set({ description: 'Kept copy notes', deletedAt: new Date() })
    .where(eq(schema.workouts.id, kept.id));
  await programDay(A_SCOPE, f.sharedBlock, 'Shared', false);
  // P's own rows on `onlyP`: the athlete erasure deletes them, and `removable` does not count them.
  const pSession = await sessionOn(P.id, day.workoutId);
  await entryOn(P.id, pSession, day.prescriptionId);
  await tx
    .insert(schema.prescriptionTargets)
    .values({ publicId: newId(), prescriptionId: day.prescriptionId, profileId: P.id, load: '50' });
  /** A profile's first assignment to a block (`athlete`'s open one, written first). */
  const assignmentOn = async (profileId: number, blockId: number) =>
    idsOf(
      await tx.execute(
        sql`SELECT id FROM program_assignments WHERE profile_id = ${profileId} AND block_id = ${blockId} ORDER BY id LIMIT 1`,
      ),
    )[0];
  // Beta 1 G1 chunk 1 (c): P's move of the listed program's workout, on P's assignment to it.
  await plantMove(tx, {
    profileId: P.id,
    assignmentId: await assignmentOn(P.id, f.onlyP),
    workoutId: day.workoutId,
  });

  const bBlock = await mkTemplateBlock(asTx(tx), B_SCOPE, 'priv-3-3b-b-program');
  const bDay = await programDay(B_SCOPE, bBlock, 'B', false);
  const bKid = await mkKid(tx, await householdOf(tx, bBlock), 'Removal probe B');
  await mkAssignment(tx, { blockId: bBlock, profileId: bKid, idx: 0 }, WEEKDAYS);
  const bSession = await sessionOn(bKid, bDay.workoutId);

  // `onlyP2` is hidden, with every row in it (a program the household removed in the app; the
  // writers hide removed cards, quantities and slots the same way). The grain removes it like a
  // live one: never a `deleted_at` conjunct (mutation 861).
  for (const hide of [
    sql`UPDATE prescription_quantities SET deleted_at = now()
         WHERE prescription_id IN (SELECT id FROM prescriptions WHERE block_id = ${onlyP2})`,
    sql`UPDATE prescriptions SET deleted_at = now() WHERE block_id = ${onlyP2}`,
    sql`UPDATE block_day_workouts SET deleted_at = now() WHERE block_id = ${onlyP2}`,
    sql`UPDATE workouts SET deleted_at = now() WHERE block_id = ${onlyP2}`,
    sql`UPDATE program_blocks SET deleted_at = now() WHERE id = ${onlyP2}`,
  ]) {
    await tx.execute(hide);
  }

  const publicIdOf = f.publicIdOf;
  return {
    ...f,
    onlyP2,
    P,
    S,
    day,
    day2,
    kept,
    bBlock,
    bKid,
    bSession,
    removed,
    sessionOn,
    entryOn,
    workout,
    assignmentOn,
    list: async () => [await publicIdOf(f.onlyP), await publicIdOf(onlyP2)],
  };
}

const programs = (blockPublicIds: readonly string[]) =>
  ({ kind: 'programs', blockPublicIds }) as const;

async function verifyProgramRemoval({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  const h = asOwner(A_SCOPE, 'PRIV-3 3b: P6b household A');

  // ── 1 · Before the erasure: the athlete report's `removable` (R3b-2, mutation 846) ──────────────
  await rolledBack(async (tx) => {
    const f = await programFamily(tx, A_SCOPE, B_SCOPE);
    const grain = await grainOf(tx, f.P.id);
    const list = await f.list();
    const before = await eraseHousehold(asTx(tx), h, { apply: false, grain });
    assert.deepEqual(
      before.removable,
      [...list].sort(),
      "PRIV-3 3b: P6b before the erasure the athlete report's removable holds both programs only P was on (P's own session, entry and target do not count)",
    );
  });
  const blockers: [
    string,
    (f: Awaited<ReturnType<typeof programFamily>>, tx: VerifyTx) => Promise<unknown>,
  ][] = [
    [
      "a sibling's session on a workout of a program only P was on",
      (f) => f.sessionOn(f.S.id, f.day.workoutId),
    ],
    [
      "a sibling's target on a prescription of a program only P was on",
      (f, tx) =>
        tx.insert(schema.prescriptionTargets).values({
          publicId: newId(),
          prescriptionId: f.day.prescriptionId,
          profileId: f.S.id,
          load: '30',
        }),
    ],
    [
      "a sibling's entry on a prescription of a program only P was on, in a session of no listed workout",
      (f) => f.entryOn(f.S.id, f.S.sessionId, f.day.prescriptionId),
    ],
  ];
  await rolledBack(async (tx) => {
    const f = await programFamily(tx, A_SCOPE, B_SCOPE);
    // A program of household B that nothing refers to: removable there, never here.
    const bBare = await mkTemplateBlock(asTx(tx), B_SCOPE, 'priv-3-3b-b-bare');
    const listed = [await f.publicIdOf(bBare), newId()];
    assert.deepEqual(
      await removableAfter(asTx(tx), A_SCOPE, listed, (id) => sql`${id} = ${f.P.id}`),
      [],
      "PRIV-3 3b: P6b removableAfter never answers yes for household B's program or an id that is no program (mutation 865)",
    );
  });
  for (const [what, plant] of blockers) {
    await rolledBack(async (tx) => {
      const f = await programFamily(tx, A_SCOPE, B_SCOPE);
      const grain = await grainOf(tx, f.P.id);
      const list = await f.list();
      await plant(f, tx);
      assert.deepEqual(
        (await eraseHousehold(asTx(tx), h, { apply: false, grain })).removable,
        [list[1]],
        `PRIV-3 3b: P6b ${what} drops it from removable, and only it`,
      );
    });
  }

  // ── 2 · The resolve: all or nothing, by position, in both modes (first: 835, 836, 841, 842) ──────
  await rolledBack(async (tx) => {
    const f = await programFamily(tx, A_SCOPE, B_SCOPE);
    const [legacy] = await tx
      .insert(schema.programBlocks)
      .values({
        publicId: newId(),
        householdId: f.householdId,
        kind: PROGRAM_BLOCK_KIND.legacy,
        slug: 'priv-3-3b-bare-legacy',
        name: 'Bare legacy',
      })
      .returning({ publicId: schema.programBlocks.publicId });
    const onlyP = await f.publicIdOf(f.onlyP);
    const cases: [string, readonly string[], (e: ErasureProgramNotInHousehold) => boolean][] = [
      [
        'a list with one id that does not resolve',
        [onlyP, newId()],
        (e) => e.listed === 2 && e.unresolved.join() === '2',
      ],
      ['a bare legacy block', [legacy.publicId], (e) => e.unresolved.join() === '1'],
      ["household B's program", [await f.publicIdOf(f.bBlock)], (e) => e.unresolved.join() === '1'],
      ['an empty list', [], (e) => e.listed === 0],
      [
        'a repeated id in another case, padded',
        [onlyP, ` ${onlyP.toUpperCase()} `],
        (e) => e.duplicates.join() === '2',
      ],
      [
        'a malformed id beside a good one (never reaches the query)',
        [onlyP, 'not-a-uuid'],
        (e) => e.listed === 2 && e.unresolved.join() === '2',
      ],
    ];
    const before = [await graphRowTexts(tx, A_SCOPE), await graphRowTexts(tx, B_SCOPE)];
    for (const [what, ids, named] of cases) {
      for (const apply of [false, true]) {
        const thrown = await thrownBy(() =>
          eraseHousehold(asTx(tx), h, { apply, grain: programs(ids) }),
        );
        assert.ok(
          thrown instanceof ErasureProgramNotInHousehold && named(thrown),
          `PRIV-3 3b: P6b ${what} refuses as not in the household, by position (${apply ? 'apply' : 'dry run'}; threw: ${messageOf(thrown)})`,
        );
      }
    }
    assert.deepEqual(
      [await graphRowTexts(tx, A_SCOPE), await graphRowTexts(tx, B_SCOPE)],
      before,
      'PRIV-3 3b: P6b a refused resolve changes no row of A or B',
    );
  });

  // ── 3 · The removal: exactly the listed programs, removed not hidden; the kept copy unlinked ────
  await rolledBack(async (tx) => {
    const f = await programFamily(tx, A_SCOPE, B_SCOPE);
    const erased = await eraseHousehold(asTx(tx), h, {
      apply: true,
      grain: await grainOf(tx, f.P.id),
    });
    assert.equal(
      erased.removable,
      null,
      "PRIV-3 3b: P6b the athlete erasure's applied report reads no removable (null)",
    );
    const list = await f.list();
    const aBefore = await graphRowTexts(tx, A_SCOPE);
    const bBefore = await graphRowTexts(tx, B_SCOPE);
    // The kept copy, every column but the link the removal clears.
    const keptRow = async () =>
      rowsOf<{ r: unknown }>(
        await tx.execute(
          sql`SELECT to_jsonb(x) - 'copied_from_workout_id' AS r FROM workouts x WHERE x.id = ${f.kept.id}`,
        ),
      )[0]?.r;
    const keptBefore = await keptRow();
    const known = Object.fromEntries(
      PROGRAM_GRAPH_TABLES.map((t) => [t, f.removed.get(t)?.length]),
    );

    // `onlyP2` is hidden, with every row in it: it resolves like a live program (mutation 861).
    const unresolved = await thrownBy(() =>
      eraseHousehold(asTx(tx), h, { apply: false, grain: programs(list) }),
    );
    assert.equal(
      unresolved,
      undefined,
      `PRIV-3 3b: P6b both listed programs resolve, the hidden one too (threw: ${messageOf(unresolved)})`,
    );
    const dry = await eraseHousehold(asTx(tx), h, { apply: false, grain: programs(list) });
    assert.deepEqual(
      dry.preflights,
      Object.fromEntries(PROGRAM_PREFLIGHT_CHECKS.map((c) => [c, 0])),
      'PRIV-3 3b: P6b nothing refers to the two programs once P is erased (a copy inside the household is kept, not refused)',
    );
    assert.deepEqual(
      dry.copiesKept,
      [f.kept.publicId],
      'PRIV-3 3b: P6b the dry run lists the copy kept in the shared program',
    );
    assert.deepEqual(
      (await eraseHousehold(asTx(tx), h, { apply: false, grain: programs([list[1]]) })).copiesKept,
      [],
      'PRIV-3 3b: P6b a program nothing outside the list was copied from keeps no copy',
    );

    let report: Awaited<ReturnType<typeof eraseHousehold>> | undefined;
    const thrown = await thrownBy(async () => {
      report = await eraseHousehold(asTx(tx), h, { apply: true, grain: programs(list) });
    });
    assert.ok(
      !(thrown instanceof ErasureForeignRow),
      `PRIV-3 3b: P6b every row the removal deletes is a listed program's (owner check; threw: ${messageOf(thrown)})`,
    );
    assert.equal(
      thrown,
      undefined,
      `PRIV-3 3b: P6b the core removes the two programs (threw: ${messageOf(thrown)})`,
    );
    for (const [t, ids] of f.removed) {
      assert.deepEqual(
        idsOf(
          await tx.execute(
            sql`SELECT id FROM ${sql.identifier(t)} WHERE id IN (${sql.join(
              ids.map((id) => sql`${id}`),
              sql`, `,
            )})`,
          ),
        ),
        [],
        `PRIV-3 3b: P6b the programs' ${t} rows are removed, not hidden`,
      );
    }
    const keptId = String(f.kept.id);
    const exceptKept = (texts: Record<string, string[]>) => ({
      ...texts,
      workouts: texts.workouts.filter((r) => r.split(':')[0] !== keptId),
    });
    const aAfter = await graphRowTexts(tx, A_SCOPE);
    assert.deepEqual(
      exceptKept(aAfter),
      exceptKept(withoutRows(aBefore, f.removed)),
      'PRIV-3 3b: P6b every other row of household A is exactly as it was, row by row',
    );
    const bAfter = await graphRowTexts(tx, B_SCOPE);
    assert.deepEqual(
      bAfter,
      bBefore,
      "PRIV-3 3b: P6b household B's rows are exactly as they were, row by row",
    );
    const [copy] = await tx
      .select({
        copiedFrom: schema.workouts.copiedFromWorkoutId,
        programName: schema.workouts.copiedFromProgramName,
        name: schema.workouts.name,
      })
      .from(schema.workouts)
      .where(eq(schema.workouts.id, f.kept.id));
    assert.deepEqual(
      copy,
      { copiedFrom: null, programName: 'Only P', name: 'Only P copy kept' },
      'PRIV-3 3b: P6b the copy in the shared program survives, its link cleared and its program name kept',
    );
    assert.deepEqual(
      await keptRow(),
      keptBefore,
      'PRIV-3 3b: P6b the kept copy is otherwise exactly as it was (description, deleted_at, every column but its link)',
    );
    assert.deepEqual(
      report?.grain === 'programs' ? report.copiesKept : null,
      [f.kept.publicId],
      'PRIV-3 3b: P6b the applied report lists the kept copy, read before the walk cleared its link',
    );
    // The counts after the row proofs, so a widened scope fails on the rows it took (838), not here.
    for (const [mode, r] of [
      ['dry run', dry],
      ['apply', report],
    ] as const) {
      assert.deepEqual(
        Object.fromEntries((r?.counts ?? []).map((c) => [c.table, c.rows])),
        known,
        `PRIV-3 3b: P6b the ${mode} counts exactly the rows planted in the two programs, per table`,
      );
    }
    // A second run: the programs are gone, so it is NOT FOUND, in both modes, and changes nothing.
    for (const apply of [false, true]) {
      const again = await thrownBy(() =>
        eraseHousehold(asTx(tx), h, { apply, grain: programs(list) }),
      );
      assert.ok(
        again instanceof ErasureProgramNotInHousehold &&
          again.unresolved.join() === '1,2' &&
          again.listed === 2,
        `PRIV-3 3b: P6b a second run is NOT FOUND (${apply ? 'apply' : 'dry run'}; threw: ${messageOf(again)})`,
      );
    }
    assert.deepEqual(
      [await graphRowTexts(tx, A_SCOPE), await graphRowTexts(tx, B_SCOPE)],
      [aAfter, bAfter],
      'PRIV-3 3b: P6b a second run changes nothing',
    );
  });

  // ── 4 · The checks: each planted alone refuses naming itself, in both modes, and changes nothing ─
  // Keyed by the foreign key each plant writes through, so a new key in PROGRAM_EDGES does not compile
  // without a row that refuses under the check it is mapped to (R3b-8: mapping a key is not enough).
  type Plant = (f: Awaited<ReturnType<typeof programFamily>>, tx: VerifyTx) => Promise<unknown>;
  const plants: Record<keyof typeof PROGRAM_EDGES, [string, Plant][]> = {
    program_assignments_block_id_program_blocks_id_fk: [
      [
        "S's hidden assignment to a listed program",
        (f, tx) =>
          mkAssignment(tx, {
            blockId: f.onlyP,
            profileId: f.S.id,
            idx: 20,
            activeFrom: '2026-12-01',
            deletedAt: new Date(),
          }),
      ],
    ],
    prescription_targets_prescription_id_prescriptions_id_fk: [
      [
        "S's own target on a listed program's prescription",
        (f, tx) =>
          tx.insert(schema.prescriptionTargets).values({
            publicId: newId(),
            prescriptionId: f.day.prescriptionId,
            profileId: f.S.id,
            load: '30',
          }),
      ],
    ],
    sessions_workout_id_workouts_id_fk: [
      [
        "S's hidden session of a listed program's workout",
        (f) => f.sessionOn(f.S.id, f.day.workoutId, true),
      ],
      [
        "household B's session of a listed program's workout",
        (f) => f.sessionOn(f.bKid, f.day.workoutId),
      ],
      [
        "S's session of the hidden listed program's hidden workout",
        (f) => f.sessionOn(f.S.id, f.day2.workoutId),
      ],
    ],
    entries_prescription_id_prescriptions_id_fk: [
      [
        "S's hidden entry on a listed program's prescription, in a session of no listed workout",
        (f) => f.entryOn(f.S.id, f.S.sessionId, f.day.prescriptionId, true),
      ],
      [
        "household B's entry on a listed program's prescription",
        (f) => f.entryOn(f.bKid, f.bSession, f.day.prescriptionId),
      ],
      [
        "S's entry on the hidden listed program's hidden prescription",
        (f) => f.entryOn(f.S.id, f.S.sessionId, f.day2.prescriptionId),
      ],
    ],
    workouts_copied_from_workout_id_workouts_id_fk: [
      [
        "a hidden copy of a listed program's workout in household B",
        // No writer copies across households (the copy writer refuses), so the row is planted as the
        // schema allows it: the shape the check exists for.
        (f, tx) =>
          tx.insert(schema.workouts).values({
            publicId: newId(),
            clientId: newId(),
            blockId: f.bBlock,
            name: 'B copy',
            copiedFromWorkoutId: f.day.workoutId,
            copiedFromProgramName: 'Only P',
            deletedAt: new Date(),
          }),
      ],
      [
        "a live copy of a listed program's workout in household B",
        (f, tx) =>
          tx.insert(schema.workouts).values({
            publicId: newId(),
            clientId: newId(),
            blockId: f.bBlock,
            name: 'B live copy',
            copiedFromWorkoutId: f.day.workoutId,
            copiedFromProgramName: 'Only P',
          }),
      ],
    ],
    // Beta 1 G1 chunk 1 (c), R3b-8: a move of another athlete's on a listed program's workout.
    workout_moves_workout_id_workouts_id_fk: [
      [
        "S's move of a listed program's workout, on S's own assignment",
        async (f, tx) =>
          plantMove(tx, {
            profileId: f.S.id,
            assignmentId: await f.assignmentOn(f.S.id, f.sharedBlock),
            workoutId: f.day.workoutId,
          }),
      ],
      [
        "household B's athlete's move of the hidden listed program's hidden workout",
        async (f, tx) =>
          plantMove(tx, {
            profileId: f.bKid,
            assignmentId: await f.assignmentOn(f.bKid, f.bBlock),
            workoutId: f.day2.workoutId,
          }),
      ],
    ],
  };
  const refusals = Object.entries(plants).flatMap(([fk, list]) => {
    assert.ok(list.length > 0, `PRIV-3 3b: P6b ${fk} has a planted refusal`);
    const check: ProgramPreflightCheck = PROGRAM_EDGES[fk as keyof typeof PROGRAM_EDGES];
    return list.map(([what, plant]) => [fk, what, check, plant] as const);
  });
  for (const [fk, what, check, plant] of refusals) {
    await rolledBack(async (tx) => {
      const f = await programFamily(tx, A_SCOPE, B_SCOPE);
      await eraseHousehold(asTx(tx), h, { apply: true, grain: await grainOf(tx, f.P.id) });
      // The plant writes a row through ITS key: the key's child table, read from the catalog, gains
      // exactly one row, so a plant copied under a new key (migration (c)) cannot stand in for it.
      const [child] = rowsOf<{ t: string }>(
        await tx.execute(
          sql`SELECT conrelid::regclass::text AS t FROM pg_constraint WHERE conname = ${fk}`,
        ),
      );
      const rowsIn = async () =>
        rowsOf<{ n: number }>(
          await tx.execute(sql`SELECT count(*)::int AS n FROM ${sql.identifier(child.t)}`),
        )[0].n;
      const childBefore = await rowsIn();
      await plant(f, tx);
      assert.equal(
        (await rowsIn()) - childBefore,
        1,
        `PRIV-3 3b: P6b ${what} writes one row through ${fk}`,
      );
      const list = await f.list();
      const before = [await graphRowTexts(tx, A_SCOPE), await graphRowTexts(tx, B_SCOPE)];
      const dry = await eraseHousehold(asTx(tx), h, { apply: false, grain: programs(list) });
      assert.deepEqual(
        dry.preflights,
        { ...Object.fromEntries(PROGRAM_PREFLIGHT_CHECKS.map((c) => [c, 0])), [check]: 1 },
        `PRIV-3 3b: P6b ${what}: the dry run counts it under \`${check}\` only`,
      );
      assert.deepEqual(
        dry.copiesKept,
        [f.kept.publicId],
        `PRIV-3 3b: P6b ${what}: copiesKept lists the household's own kept copy only, never another household's (mutations 860, 866)`,
      );
      const thrown = await thrownBy(() =>
        eraseHousehold(asTx(tx), h, { apply: true, grain: programs(list) }),
      );
      assert.ok(
        thrown instanceof ErasurePreflightRefused && thrown.check === check && thrown.count === 1,
        `PRIV-3 3b: P6b ${what} refuses as \`${check}\` with its count (threw: ${messageOf(thrown)})`,
      );
      assert.deepEqual(
        [await graphRowTexts(tx, A_SCOPE), await graphRowTexts(tx, B_SCOPE)],
        before,
        `PRIV-3 3b: P6b ${what}: the refusal changes no row of A or B`,
      );
    });
  }

  console.log(
    `✓ PRIV-3 3b: P6b the program grain removes exactly the listed programs (removed, not hidden), keeps and unlinks a copy in the household, leaves every other row of A and B as it was, refuses each of the ${PROGRAM_PREFLIGHT_CHECKS.length} checks naming itself, and resolves all or nothing; the athlete report's removable ignores P's own rows`,
  );
}

// ── P6c and P6d: the workout and item grains (PRIV-3 PR 3c-i, the plan's R3c-1, R3c-2, R3c-8) ────

const workoutGrain = (workoutPublicId: string) => ({ kind: 'workout', workoutPublicId }) as const;
const itemGrain = (movementPublicId: string) => ({ kind: 'item', movementPublicId }) as const;

/** `id, id, …` for an `IN (…)`. */
const idList = (ids: readonly number[]) =>
  sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );

/** Of `ids`, those still in `table`, by raw id (never through a predicate under test). */
async function presentIds(tx: VerifyTx, table: string, ids: readonly number[]): Promise<number[]> {
  if (ids.length === 0) return [];
  return idsOf(
    await tx.execute(
      sql`SELECT id FROM ${sql.identifier(table)} WHERE id IN (${idList(ids)}) ORDER BY 1`,
    ),
  );
}

/** The `public_id`s of `ids` in `table`, sorted. */
async function publicIdsOf(tx: VerifyTx, table: string, ids: readonly number[]): Promise<string[]> {
  return rowsOf<{ id: string }>(
    await tx.execute(
      sql`SELECT public_id::text AS id FROM ${sql.identifier(table)} WHERE id IN (${idList(ids)})`,
    ),
  )
    .map((r) => String(r.id))
    .sort();
}

/** A grain's halves (R3c-0), every check zero but those `set` names. */
function halvesOf(
  checks: readonly string[],
  set: Readonly<Partial<Record<string, Partial<Halves<number>>>>> = {},
): Record<string, Halves<number>> {
  return Object.fromEntries(checks.map((c) => [c, { own: 0, foreign: 0, ...set[c] }]));
}
const totalsOf = (halves: Record<string, Halves<number>>) =>
  Object.fromEntries(Object.entries(halves).map(([c, x]) => [c, x.own + x.foreign]));

/** Households A and B by row text, and the shared catalog: what a refusal may never change. */
async function worldOf(tx: VerifyTx, A_SCOPE: HouseholdScope, B_SCOPE: HouseholdScope) {
  return [
    await graphRowTexts(tx, A_SCOPE),
    await graphRowTexts(tx, B_SCOPE),
    await sharedRows(tx),
  ] as const;
}

/**
 * One refusal at the workout or item grain (R3c-8's first line: the class, the check, the half and
 * the count, in both modes). The dry run counts exactly `expected` by half, and its `preflights` are
 * both halves together; `--apply` throws `ErasurePreflightRefused` naming `refused`'s check, half and
 * count; and no row of A or B, nor the shared catalog, changes. Returns the dry run's report.
 */
async function assertRefused<
  R extends {
    halves: Readonly<Record<string, Halves<number>>>;
    preflights: Readonly<Record<string, number>>;
  },
>(
  proof: 'P6c' | 'P6d',
  what: string,
  {
    checks,
    expected,
    refused,
    run,
    world,
  }: {
    checks: readonly string[];
    expected: Readonly<Partial<Record<string, Partial<Halves<number>>>>>;
    refused: { check: string; half: PreflightHalf; count: number };
    run: (apply: boolean) => Promise<R>;
    world: () => Promise<unknown>;
  },
): Promise<R> {
  const before = await world();
  const dry = await run(false);
  const halves = halvesOf(checks, expected);
  const named = Object.entries(expected)
    .map(([c, x]) => `\`${c}\` (${Object.keys(x ?? {}).join(', ')})`)
    .join(' and ');
  assert.deepEqual(
    dry.halves,
    halves,
    `PRIV-3 3c-i: ${proof} ${what}: the dry run counts it by half under ${named} only`,
  );
  assert.deepEqual(
    dry.preflights,
    totalsOf(halves),
    `PRIV-3 3c-i: ${proof} ${what}: the dry run's preflights are both halves together`,
  );
  const thrown = await thrownBy(() => run(true));
  assert.ok(
    thrown instanceof ErasurePreflightRefused &&
      thrown.check === refused.check &&
      thrown.half === refused.half &&
      thrown.count === refused.count,
    `PRIV-3 3c-i: ${proof} ${what} refuses as ErasurePreflightRefused (\`${refused.check}\`, ${refused.half}, ${refused.count}) (threw: ${messageOf(thrown)})`,
  );
  assert.deepEqual(
    await world(),
    before,
    `PRIV-3 3c-i: ${proof} ${what}: the refusal changes no row of A or B, nor the shared catalog`,
  );
  return dry;
}

/**
 * The program rows P6c and P6d plant: a workout (a copy, if `from` is given) through the real
 * writer, the rest as the schema allows, as P6b's. `hidden` sets `deleted_at`, as the app's hide
 * does.
 */
function programPieces(tx: VerifyTx, entryBase: Awaited<ReturnType<typeof probeEntryBase>>) {
  const hide = async (table: string, ids: readonly number[]) => {
    for (const id of ids) {
      await tx.execute(
        sql`UPDATE ${sql.identifier(table)} SET deleted_at = now() WHERE id = ${id}`,
      );
    }
  };
  const workout = async (
    scope: HouseholdScope,
    blockId: number,
    name: string,
    from?: { workoutId: number; programName: string },
  ) => {
    const w = (await insertWorkoutOwnedBy(asTx(tx), scope, {
      blockId,
      clientId: newId(),
      name,
      description: null,
      ...(from === undefined ? {} : { copiedFrom: from }),
    }))!;
    return { id: Number(w.id), publicId: w.publicId };
  };
  /** A prescription of `movementId` in `workoutId`, and its quantity. */
  const prescription = async (
    blockId: number,
    workoutId: number,
    movementId: number,
    idx: number,
    hidden = false,
  ) => {
    const [x] = await tx
      .insert(schema.prescriptions)
      .values({ publicId: newId(), blockId, workoutId, clientId: newId(), movementId, idx })
      .returning({ id: schema.prescriptions.id });
    const [q] = await tx
      .insert(schema.prescriptionQuantities)
      .values({
        prescriptionId: x.id,
        slot: QUANTITY_SLOT.primary,
        dimension: UNIT_DIMENSION.mass,
        unit: 'lb',
        valueMin: '45',
      })
      .returning({ id: schema.prescriptionQuantities.id });
    if (hidden) {
      await hide('prescription_quantities', [q.id]);
      await hide('prescriptions', [x.id]);
    }
    return { prescriptionId: x.id, quantityId: q.id };
  };
  /**
   * A workout with two week slots, a prescription of `movementId` and its quantity, every row hidden
   * if asked; `rows` holds their ids by table, written as they are planted.
   */
  const day = async (
    scope: HouseholdScope,
    blockId: number,
    name: string,
    idx: number,
    movementId: number,
    hidden = false,
  ) => {
    const w = await workout(scope, blockId, name);
    const slots: number[] = [];
    for (const weekday of [1, 3]) {
      const [slot] = await tx
        .insert(schema.blockDayWorkouts)
        .values({ blockId, weekday, idx, workoutId: w.id })
        .returning({ id: schema.blockDayWorkouts.id });
      slots.push(slot.id);
    }
    const x = await prescription(blockId, w.id, movementId, 0, hidden);
    if (hidden) {
      await hide('block_day_workouts', slots);
      await hide('workouts', [w.id]);
    }
    const rows = new Map<string, number[]>([
      ['prescription_quantities', [x.quantityId]],
      ['prescriptions', [x.prescriptionId]],
      ['block_day_workouts', slots],
      ['workouts', [w.id]],
    ]);
    return { workoutId: w.id, workoutPublicId: w.publicId, prescriptionId: x.prescriptionId, rows };
  };
  /** A session of `workoutId` (or of no workout) for a profile, hidden if asked. */
  const sessionOn = async (profileId: number, workoutId: number | null, hidden = false) =>
    (
      await tx
        .insert(schema.sessions)
        .values({
          publicId: newId(),
          clientId: newId(),
          profileId,
          activityDate: '2026-11-12',
          sessionType: workoutId === null ? SESSION_TYPES[0] : SESSION_TYPE.workout,
          workoutId,
          workoutName: workoutId === null ? null : 'Probe workout',
          deletedAt: hidden ? new Date() : null,
        })
        .returning({ id: schema.sessions.id })
    )[0].id;
  /** An entry in `sessionId`, on a prescription and naming a movement if given, hidden if asked. */
  const entryOn = async (
    profileId: number,
    sessionId: number,
    on: { prescriptionId?: number; movementId?: number },
    hidden = false,
  ) =>
    (
      await tx
        .insert(schema.entries)
        .values({
          ...entryBase,
          publicId: newId(),
          clientId: newId(),
          profileId,
          sessionId,
          supersetId: null,
          supersetOrder: null,
          movementId: on.movementId ?? entryBase.movementId,
          prescriptionId: on.prescriptionId ?? null,
          prescriptionSet: on.prescriptionId === undefined ? null : 1,
          deletedAt: hidden ? new Date() : null,
        })
        .returning({ id: schema.entries.id })
    )[0].id;
  /** A target on `prescriptionId` for a profile, hidden if asked. */
  const target = (prescriptionId: number, profileId: number, hidden = false) =>
    tx.insert(schema.prescriptionTargets).values({
      publicId: newId(),
      prescriptionId,
      profileId,
      load: '40',
      deletedAt: hidden ? new Date() : null,
    });
  return { hide, workout, prescription, day, sessionOn, entryOn, target };
}

/** The rows one plant writes through `fk`: its child table, read from the catalog, gains exactly one. */
async function writesOneRowThrough(
  tx: VerifyTx,
  fk: string,
  plant: () => Promise<unknown>,
  message: string,
): Promise<void> {
  const [child] = rowsOf<{ t: string }>(
    await tx.execute(
      sql`SELECT conrelid::regclass::text AS t FROM pg_constraint WHERE conname = ${fk}`,
    ),
  );
  assert.ok(child, `${message} (no such key)`);
  const rowsIn = async () =>
    rowsOf<{ n: number }>(
      await tx.execute(sql`SELECT count(*)::int AS n FROM ${sql.identifier(child.t)}`),
    )[0].n;
  const before = await rowsIn();
  await plant();
  assert.equal((await rowsIn()) - before, 1, message);
}

/**
 * `exec`, except that inside the core's transaction each `FOR UPDATE` statement runs through `around`
 * (its transaction, and the statement itself to run). PGlite has one connection, so this is how a
 * proof sees, or acts between, the core's locks.
 */
function aroundEachLock(
  exec: Executor,
  around: (tx: Executor, run: () => Promise<unknown>) => Promise<unknown>,
): Executor {
  const dialect = new PgDialect();
  const inner = (tx: Executor): Executor =>
    new Proxy(tx, {
      get(t, key, receiver) {
        const value = Reflect.get(t, key, receiver) as unknown;
        if (key !== 'execute' || typeof value !== 'function') return value;
        return (query: SQL) => {
          const run = () => (value as (q: SQL) => Promise<unknown>).call(t, query);
          return /\bFOR UPDATE\b/.test(dialect.sqlToQuery(query).sql) ? around(t, run) : run();
        };
      },
    });
  return new Proxy(exec, {
    get(t, key, receiver) {
      const value = Reflect.get(t, key, receiver) as unknown;
      if (key !== 'transaction' || typeof value !== 'function') return value;
      return (fn: (tx: Executor) => Promise<unknown>, ...rest: unknown[]) =>
        (value as (...a: unknown[]) => Promise<unknown>).call(
          t,
          (tx: Executor) => fn(inner(tx)),
          ...rest,
        );
    },
  });
}

/**
 * `exec`, except that `change` runs inside the core's transaction just before its first `FOR UPDATE`:
 * after the first resolve, before the lock and the re-resolve (R3c-8: the re-resolve after the lock,
 * at each grain). This is how a proof moves the target between the two resolves. `fired` says the
 * change ran, so a lock that is never reached cannot pass vacuously.
 */
function changedAtTheLock(
  exec: Executor,
  change: (tx: Executor) => Promise<unknown>,
): { exec: Executor; fired: () => boolean } {
  let fired = false;
  const changed = aroundEachLock(exec, async (tx, run) => {
    if (!fired) {
      fired = true;
      await change(tx);
    }
    return run();
  });
  return { exec: changed, fired: () => fired };
}

/**
 * `exec`, recording the ids each of the core's `FOR UPDATE` statements returned, in the order it ran
 * them: the rows the core actually locked, not the scope a proof reads beside it.
 */
function locksTaken(exec: Executor): { exec: Executor; locks: number[][] } {
  const locks: number[][] = [];
  const observed = aroundEachLock(exec, async (_tx, run) => {
    const res = await run();
    locks.push(idsOf(res));
    return res;
  });
  return { exec: observed, locks };
}

/**
 * P6c's world (R3c-8, C6). Household A: W in the shared program (two week slots, a prescription and
 * its quantity); a sibling workout there carrying S's target, session and entry, and a copy of it in
 * household B; a copy of W in the same program and one in another (both kept); and a hidden W
 * (hidden slots, prescription and quantity) with a hidden copy in the other program (kept). Athlete
 * S (a kid) and an adult are each on the program by one open assignment (S also by a closed and a
 * hidden one). Household B mirrors it: a program with a workout and a sibling, an athlete on it with
 * a session, an entry and a target on the sibling, and a copy inside B. That athlete is NOT on A's
 * shared program: an assignment of theirs to it refuses (`assignments`' foreign half, planted alone
 * in section 4, _(maintainer, 2026-12-12)_).
 */
async function workoutFamily(tx: VerifyTx, A_SCOPE: HouseholdScope, B_SCOPE: HouseholdScope) {
  const f = await athleteFamily(tx, A_SCOPE);
  const p = programPieces(tx, f.entryBase);
  const movementId = f.entryBase.movementId!;
  const S = await f.athlete('Workout sibling', [f.sharedBlock]);
  const [adult] = await tx
    .insert(schema.profiles)
    .values({
      publicId: newId(),
      householdId: f.householdId,
      name: 'Workout adult',
      kind: PROFILE_KIND.adult,
    })
    .returning({ id: schema.profiles.id });
  const adultOpen = await mkAssignment(
    tx,
    { blockId: f.sharedBlock, profileId: adult.id, idx: 0 },
    WEEKDAYS,
  );
  // S's open assignment is `athlete`'s first (idx 0); its closed and hidden ones are idx 5 and 6.
  const [sOpen] = idsOf(
    await tx.execute(
      sql`SELECT id FROM program_assignments WHERE profile_id = ${S.id} AND block_id = ${f.sharedBlock} AND idx = 0`,
    ),
  );
  const other = await mkTemplateBlock(f.exec, A_SCOPE, 'priv-3-3c-i-other');
  const copiedFrom = (workoutId: number) => ({ workoutId, programName: 'Shared program' });

  const W = await p.day(A_SCOPE, f.sharedBlock, 'Workout W', 0, movementId);
  const sibling = await p.day(A_SCOPE, f.sharedBlock, 'Workout sibling', 1, movementId);
  await p.entryOn(S.id, await p.sessionOn(S.id, sibling.workoutId), {
    prescriptionId: sibling.prescriptionId,
  });
  await p.target(sibling.prescriptionId, S.id);
  const copies = [
    await p.workout(A_SCOPE, f.sharedBlock, 'W copy inside', copiedFrom(W.workoutId)),
    await p.workout(A_SCOPE, other, 'W copy in other', copiedFrom(W.workoutId)),
  ];
  const hiddenW = await p.day(A_SCOPE, f.sharedBlock, 'Hidden W', 2, movementId, true);
  const hiddenCopy = await p.workout(
    A_SCOPE,
    other,
    'Hidden W copy',
    copiedFrom(hiddenW.workoutId),
  );
  await p.hide('workouts', [hiddenCopy.id]);

  const bBlock = await mkTemplateBlock(asTx(tx), B_SCOPE, 'priv-3-3c-i-b-program');
  const bKid = await mkKid(tx, await householdOf(tx, bBlock), 'Workout probe B');
  const bOpen = await mkAssignment(tx, { blockId: bBlock, profileId: bKid, idx: 0 }, WEEKDAYS);
  const bW = await p.day(B_SCOPE, bBlock, 'B workout', 0, movementId);
  const bSibling = await p.day(B_SCOPE, bBlock, 'B sibling', 1, movementId);
  const bSession = await p.sessionOn(bKid, bSibling.workoutId);
  await p.entryOn(bKid, bSession, { prescriptionId: bSibling.prescriptionId });
  await p.target(bSibling.prescriptionId, bKid);
  await p.workout(B_SCOPE, bBlock, 'B copy inside', copiedFrom(bW.workoutId));
  // C6: the sibling's copy in B. No writer copies across households, so it is planted as the schema
  // allows it; a check that lost its workout conjunct would count it against W.
  await tx.insert(schema.workouts).values({
    publicId: newId(),
    clientId: newId(),
    blockId: bBlock,
    name: 'Sibling copy in B',
    copiedFromWorkoutId: sibling.workoutId,
    copiedFromProgramName: 'Shared program',
  });

  return {
    ...f,
    p,
    S,
    W,
    sibling,
    copies,
    hiddenW,
    hiddenCopy,
    bBlock,
    bKid,
    bW,
    bSession,
    sOpen,
    bOpen,
    assignments: await publicIdsOf(tx, 'program_assignments', [sOpen, adultOpen]),
  };
}
type WorkoutFamily = Awaited<ReturnType<typeof workoutFamily>>;

async function verifyWorkoutRemoval({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  const h = asOwner(A_SCOPE, 'PRIV-3 3c-i: P6c household A');
  const remove = (tx: VerifyTx, workoutPublicId: string, apply: boolean) =>
    eraseHousehold(asTx(tx), h, { apply, grain: workoutGrain(workoutPublicId) });
  const NO_HALVES = halvesOf(WORKOUT_PREFLIGHT_CHECKS);

  // ── 1 · The removal: W's rows gone, its copies kept and unlinked, every other row as it was ─────
  const removals: [
    string,
    (f: WorkoutFamily) => [WorkoutFamily['W'], { id: number; publicId: string }[]],
  ][] = [
    ['W', (f) => [f.W, f.copies]],
    ['the hidden W', (f) => [f.hiddenW, [f.hiddenCopy]]],
  ];
  for (const [what, pick] of removals) {
    await rolledBack(async (tx) => {
      const f = await workoutFamily(tx, A_SCOPE, B_SCOPE);
      const [w, kept] = pick(f);
      const keptIds = kept.map((c) => c.id).sort((x, y) => x - y);
      const keptPublicIds = kept.map((c) => c.publicId).sort();
      // The kept copies, every column but the link the removal clears.
      const keptRows = async () =>
        rowsOf<{ r: unknown }>(
          await tx.execute(
            sql`SELECT to_jsonb(x) - 'copied_from_workout_id' AS r FROM workouts x WHERE x.id IN (${idList(keptIds)}) ORDER BY x.id`,
          ),
        ).map((r) => r.r);
      const keptBefore = await keptRows();
      const [aBefore, bBefore, sharedBefore] = await worldOf(tx, A_SCOPE, B_SCOPE);
      const known = Object.fromEntries(WORKOUT_GRAPH_TABLES.map((t) => [t, w.rows.get(t)?.length]));
      const [blockOnly] = LOCK_SCOPES.workout;
      assert.deepEqual(
        idsOf(
          await tx.execute(
            sql`SELECT id FROM program_blocks WHERE ${blockOnly.lockOnly({ id: w.workoutId, blockId: f.sharedBlock })} ORDER BY 1`,
          ),
        ),
        [f.sharedBlock],
        `PRIV-3 3c-i: P6c the workout grain's lock-only scope takes exactly ${what}'s block`,
      );

      const dry = await remove(tx, w.workoutPublicId, false);
      assert.deepEqual(
        dry.halves,
        NO_HALVES,
        `PRIV-3 3c-i: P6c nothing refers to ${what}: every check zero, both halves (the sibling's target, session, entry and copy in B, and ${what}'s copies in the household, do not count)`,
      );
      assert.deepEqual(
        dry.preflights,
        totalsOf(NO_HALVES),
        `PRIV-3 3c-i: P6c the dry run's preflights for ${what} are each zero`,
      );
      assert.deepEqual(
        dry.copiesKept,
        keptPublicIds,
        `PRIV-3 3c-i: P6c the dry run lists ${what}'s copies in the household (one in its own program too), and only those`,
      );
      assert.deepEqual(
        dry.onProgram,
        { athletes: 2, adult: 1, child: 1 },
        `PRIV-3 3c-i: P6c the dry run counts the household's athletes with an open assignment to ${what}'s program, by kind`,
      );
      assert.deepEqual(
        dry.assignments,
        f.assignments,
        `PRIV-3 3c-i: P6c the dry run lists the household's open assignments to ${what}'s program, never a closed or hidden one`,
      );

      let report: Awaited<ReturnType<typeof remove>> | undefined;
      const observed = locksTaken(asTx(tx));
      const thrown = await thrownBy(async () => {
        report = await eraseHousehold(observed.exec, h, {
          apply: true,
          grain: workoutGrain(w.workoutPublicId),
        });
      });
      assert.ok(
        !(thrown instanceof ErasureForeignRow),
        `PRIV-3 3c-i: P6c every row the removal of ${what} deletes is its own (owner check; threw: ${messageOf(thrown)})`,
      );
      assert.equal(
        thrown,
        undefined,
        `PRIV-3 3c-i: P6c the core removes ${what} (threw: ${messageOf(thrown)})`,
      );
      assert.deepEqual(
        observed.locks,
        [[f.sharedBlock], [w.workoutId], [w.prescriptionId]],
        `PRIV-3 3c-i: P6c the core locks exactly ${what}'s block, then ${what}, then ${what}'s prescriptions, the rows each FOR UPDATE returned`,
      );
      for (const [t, ids] of w.rows) {
        assert.deepEqual(
          await presentIds(tx, t, ids),
          [],
          `PRIV-3 3c-i: P6c ${what}'s ${t} rows are removed, not hidden`,
        );
      }
      const [aAfter, bAfter, sharedAfter] = await worldOf(tx, A_SCOPE, B_SCOPE);
      const exceptKept = (texts: Record<string, string[]>) => ({
        ...texts,
        workouts: texts.workouts.filter((r) => !keptIds.includes(Number(r.split(':')[0]))),
      });
      assert.deepEqual(
        exceptKept(aAfter),
        exceptKept(withoutRows(aBefore, w.rows)),
        `PRIV-3 3c-i: P6c every other row of household A is exactly as it was after removing ${what}, row by row`,
      );
      assert.deepEqual(
        bAfter,
        bBefore,
        `PRIV-3 3c-i: P6c household B's rows are exactly as they were after removing ${what}, row by row`,
      );
      assert.deepEqual(
        sharedAfter,
        sharedBefore,
        `PRIV-3 3c-i: P6c the shared catalog is as it was after removing ${what}`,
      );
      const links = rowsOf<{ link: unknown; program: unknown }>(
        await tx.execute(
          sql`SELECT copied_from_workout_id AS link, copied_from_program_name AS program FROM workouts WHERE id IN (${idList(keptIds)}) ORDER BY id`,
        ),
      );
      assert.deepEqual(
        links,
        keptIds.map(() => ({ link: null, program: 'Shared program' })),
        `PRIV-3 3c-i: P6c ${what}'s copies survive, their link cleared and their program name kept`,
      );
      assert.deepEqual(
        await keptRows(),
        keptBefore,
        `PRIV-3 3c-i: P6c ${what}'s kept copies are otherwise exactly as they were (name, deleted_at, every column but the link)`,
      );
      assert.deepEqual(
        report?.copiesKept,
        keptPublicIds,
        `PRIV-3 3c-i: P6c the applied report lists ${what}'s kept copies, read before the walk cleared their link`,
      );
      // The counts after the row proofs, so a widened scope fails on the rows it took, not here.
      for (const [mode, r] of [
        ['dry run', dry],
        ['apply', report],
      ] as const) {
        assert.deepEqual(
          Object.fromEntries((r?.counts ?? []).map((c) => [c.table, c.rows])),
          known,
          `PRIV-3 3c-i: P6c the ${mode} counts exactly ${what}'s planted rows, per table`,
        );
      }
      for (const apply of [false, true]) {
        const again = await thrownBy(() => remove(tx, w.workoutPublicId, apply));
        assert.ok(
          again instanceof ErasureWorkoutNotInHousehold,
          `PRIV-3 3c-i: P6c a second removal of ${what} is NOT FOUND (${apply ? 'apply' : 'dry run'}; threw: ${messageOf(again)})`,
        );
      }
      assert.deepEqual(
        await worldOf(tx, A_SCOPE, B_SCOPE),
        [aAfter, bAfter, sharedAfter],
        `PRIV-3 3c-i: P6c a second removal of ${what} changes nothing`,
      );
    });
  }

  // ── 2 · The resolve: only a workout of the household's template programs, in both modes ─────────
  await rolledBack(async (tx) => {
    const f = await workoutFamily(tx, A_SCOPE, B_SCOPE);
    const [legacy] = await tx
      .insert(schema.programBlocks)
      .values({
        publicId: newId(),
        householdId: f.householdId,
        kind: PROGRAM_BLOCK_KIND.legacy,
        slug: 'priv-3-3c-i-legacy',
        name: 'Legacy program',
      })
      .returning({ id: schema.programBlocks.id });
    const [legacyWorkout] = await tx
      .insert(schema.workouts)
      .values({ publicId: newId(), clientId: newId(), blockId: legacy.id, name: 'Legacy workout' })
      .returning({ publicId: schema.workouts.publicId });
    const cases: [string, string][] = [
      ["a legacy program's workout", legacyWorkout.publicId],
      ["household B's workout", f.bW.workoutPublicId],
      ['a mistyped id', newId()],
      ['a malformed id (never reaches the query)', 'not-a-uuid'],
    ];
    const before = await worldOf(tx, A_SCOPE, B_SCOPE);
    for (const [what, id] of cases) {
      for (const apply of [false, true]) {
        const thrown = await thrownBy(() => remove(tx, id, apply));
        assert.ok(
          thrown instanceof ErasureWorkoutNotInHousehold,
          `PRIV-3 3c-i: P6c ${what} refuses as ErasureWorkoutNotInHousehold (${apply ? 'apply' : 'dry run'}; threw: ${messageOf(thrown)})`,
        );
      }
    }
    assert.deepEqual(
      await worldOf(tx, A_SCOPE, B_SCOPE),
      before,
      'PRIV-3 3c-i: P6c a refused resolve changes no row of A or B, nor the shared catalog',
    );
  });

  // ── 3 · An athlete put on the program after the dry run changes the report (V3; R3c-3's digest) ─
  await rolledBack(async (tx) => {
    const f = await workoutFamily(tx, A_SCOPE, B_SCOPE);
    const first = await remove(tx, f.W.workoutPublicId, false);
    const late = await mkKid(tx, f.householdId, 'Workout late athlete');
    const lateOpen = await mkAssignment(
      tx,
      { blockId: f.sharedBlock, profileId: late, idx: 0 },
      WEEKDAYS,
    );
    const second = await remove(tx, f.W.workoutPublicId, false);
    assert.deepEqual(
      [first.assignments, second.assignments],
      [
        f.assignments,
        [...f.assignments, ...(await publicIdsOf(tx, 'program_assignments', [lateOpen]))].sort(),
      ],
      "PRIV-3 3c-i: P6c an athlete put on W's program after the dry run changes the report's assignments (the digest's input, R3c-3)",
    );
    assert.deepEqual(
      second.onProgram,
      { athletes: 3, adult: 1, child: 2 },
      "PRIV-3 3c-i: P6c an athlete put on W's program after the dry run changes the report's count by kind",
    );
    const applied = await remove(tx, f.W.workoutPublicId, true);
    assert.deepEqual(
      applied.assignments,
      second.assignments,
      'PRIV-3 3c-i: P6c the applied report reads the open assignments as they are at the apply',
    );
  });

  // ── 4 · The checks: each planted alone, own then foreign, refuses naming its check and half ─────
  // Keyed by the foreign key each plant writes through, so a key added to WORKOUT_EDGES does not
  // compile without a row that refuses under its check. `copies` is foreign only: a copy inside the
  // household is kept (section 1), never a refusal. `assignments` is foreign only and guards no edge
  // (`edgeless` below): the household's own athletes on the program are section 1's world, which
  // removes W.
  type Plant = (f: WorkoutFamily, tx: VerifyTx) => Promise<unknown>;
  // A target is planted live and hidden, so a `deleted_at` filter on the arm turns red.
  const plants: Record<
    keyof typeof WORKOUT_EDGES,
    Partial<Record<PreflightHalf, [string, Plant][]>>
  > = {
    prescription_targets_prescription_id_prescriptions_id_fk: {
      own: [
        ["S's target on W's prescription", (f) => f.p.target(f.W.prescriptionId, f.S.id)],
        [
          "S's hidden target on W's prescription",
          (f) => f.p.target(f.W.prescriptionId, f.S.id, true),
        ],
      ],
      foreign: [
        [
          "household B's athlete's target on W's prescription",
          (f) => f.p.target(f.W.prescriptionId, f.bKid),
        ],
        [
          "household B's athlete's hidden target on W's prescription",
          (f) => f.p.target(f.W.prescriptionId, f.bKid, true),
        ],
      ],
    },
    sessions_workout_id_workouts_id_fk: {
      own: [["S's hidden session of W", (f) => f.p.sessionOn(f.S.id, f.W.workoutId, true)]],
      foreign: [
        [
          "household B's athlete's hidden session of W",
          (f) => f.p.sessionOn(f.bKid, f.W.workoutId, true),
        ],
      ],
    },
    entries_prescription_id_prescriptions_id_fk: {
      own: [
        [
          "S's hidden entry on W's prescription, in a session of no workout",
          (f) => f.p.entryOn(f.S.id, f.S.sessionId, { prescriptionId: f.W.prescriptionId }, true),
        ],
      ],
      foreign: [
        [
          "household B's athlete's hidden entry on W's prescription",
          (f) => f.p.entryOn(f.bKid, f.bSession, { prescriptionId: f.W.prescriptionId }, true),
        ],
      ],
    },
    workouts_copied_from_workout_id_workouts_id_fk: {
      foreign: [
        [
          'a hidden copy of W in household B',
          (f, tx) =>
            tx.insert(schema.workouts).values({
              publicId: newId(),
              clientId: newId(),
              blockId: f.bBlock,
              name: 'W copy in B',
              copiedFromWorkoutId: f.W.workoutId,
              copiedFromProgramName: 'Shared program',
              deletedAt: new Date(),
            }),
        ],
      ],
    },
    // Beta 1 G1 chunk 1 (c), R3c-7: a move of W refuses, own or foreign.
    workout_moves_workout_id_workouts_id_fk: {
      own: [
        [
          "S's move of W, on S's open assignment",
          (f, tx) =>
            plantMove(tx, { profileId: f.S.id, assignmentId: f.sOpen, workoutId: f.W.workoutId }),
        ],
      ],
      foreign: [
        [
          "household B's athlete's move of W",
          (f, tx) =>
            plantMove(tx, { profileId: f.bKid, assignmentId: f.bOpen, workoutId: f.W.workoutId }),
        ],
      ],
    },
  };
  // `assignments` (3c-ii, _(maintainer, 2026-12-12)_): another household's athlete assigned to W's
  // program, open, closed and hidden, each through the assignment's own key into the block. No app
  // path makes one, so each is planted as the schema allows. The report still counts and lists the
  // household's own athletes only.
  const bOnA =
    (more: Partial<typeof schema.programAssignments.$inferInsert>): Plant =>
    (f, tx) =>
      mkAssignment(tx, { blockId: f.sharedBlock, profileId: f.bKid, idx: 1, ...more });
  const edgeless: Record<
    'program_assignments_block_id_program_blocks_id_fk',
    [WorkoutPreflightCheck, Partial<Record<PreflightHalf, [string, Plant][]>>]
  > = {
    program_assignments_block_id_program_blocks_id_fk: [
      'assignments',
      {
        foreign: [
          ["household B's athlete's open assignment to W's program", bOnA({})],
          [
            "household B's athlete's closed assignment to W's program",
            bOnA({ idx: 2, activeTo: '2026-11-09' }),
          ],
          [
            "household B's athlete's hidden assignment to W's program",
            bOnA({ idx: 3, deletedAt: new Date() }),
          ],
        ],
      },
    ],
  };
  const halvesPlanted = (['own', 'foreign'] as const).flatMap((half) => [
    ...Object.entries(plants).flatMap(([fk, byHalf]) => {
      const check = WORKOUT_EDGES[fk as keyof typeof WORKOUT_EDGES];
      assert.ok(
        byHalf.foreign?.length && (check === 'copies' || byHalf.own?.length),
        `PRIV-3 3c-i: P6c ${fk} has a planted refusal for each half \`${check}\` counts`,
      );
      return (byHalf[half] ?? []).map((one) => [fk, check, half, ...one] as const);
    }),
    ...Object.entries(edgeless).flatMap(([fk, [check, byHalf]]) =>
      (byHalf[half] ?? []).map((one) => [fk, check, half, ...one] as const),
    ),
  ]);
  assert.deepEqual(
    WORKOUT_PREFLIGHT_CHECKS.filter((c) => !halvesPlanted.some(([, check]) => check === c)),
    [],
    'PRIV-3 3c-ii: P6c every workout check has a planted refusal',
  );
  for (const [fk, check, half, what, plant] of halvesPlanted) {
    await rolledBack(async (tx) => {
      const f = await workoutFamily(tx, A_SCOPE, B_SCOPE);
      await writesOneRowThrough(
        tx,
        fk,
        () => plant(f, tx),
        `PRIV-3 3c-i: P6c ${what} writes one row through ${fk}`,
      );
      const dry = await assertRefused('P6c', what, {
        checks: WORKOUT_PREFLIGHT_CHECKS,
        expected: { [check]: { [half]: 1 } },
        refused: { check, half, count: 1 },
        run: (apply) => remove(tx, f.W.workoutPublicId, apply),
        world: () => worldOf(tx, A_SCOPE, B_SCOPE),
      });
      assert.deepEqual(
        dry.copiesKept,
        f.copies.map((c) => c.publicId).sort(),
        `PRIV-3 3c-i: P6c ${what}: copiesKept lists the household's own copies only, never another household's`,
      );
      assert.deepEqual(
        [dry.onProgram, dry.assignments],
        [{ athletes: 2, adult: 1, child: 1 }, f.assignments],
        `PRIV-3 3c-ii: P6c ${what}: the report counts and lists the household's own athletes on the program only, never household B's`,
      );
    });
  }

  // ── 5 · Both halves: a foreign row wins, across every check (R3c-0) ─────────────────────────────
  const foreignWins: [
    string,
    Plant,
    Partial<Record<string, Partial<Halves<number>>>>,
    { check: string; count: number },
  ][] = [
    [
      "S's and household B's athlete's targets on W's prescription",
      async (f) => {
        await f.p.target(f.W.prescriptionId, f.S.id);
        await f.p.target(f.W.prescriptionId, f.bKid);
      },
      { targets: { own: 1, foreign: 1 } },
      { check: 'targets', count: 1 },
    ],
    [
      "S's target on W's prescription and household B's athlete's hidden session of W (a later check)",
      async (f) => {
        await f.p.target(f.W.prescriptionId, f.S.id);
        await f.p.sessionOn(f.bKid, f.W.workoutId, true);
      },
      { targets: { own: 1 }, sessions: { foreign: 1 } },
      { check: 'sessions', count: 1 },
    ],
    [
      "S's target on W's prescription and household B's athlete's open assignment to W's program",
      async (f, tx) => {
        await f.p.target(f.W.prescriptionId, f.S.id);
        await bOnA({})(f, tx);
      },
      { targets: { own: 1 }, assignments: { foreign: 1 } },
      { check: 'assignments', count: 1 },
    ],
  ];
  for (const [what, plant, expected, refused] of foreignWins) {
    await rolledBack(async (tx) => {
      const f = await workoutFamily(tx, A_SCOPE, B_SCOPE);
      await plant(f, tx);
      await assertRefused('P6c', `${what} (foreign wins)`, {
        checks: WORKOUT_PREFLIGHT_CHECKS,
        expected,
        refused: { ...refused, half: 'foreign' },
        run: (apply) => remove(tx, f.W.workoutPublicId, apply),
        world: () => worldOf(tx, A_SCOPE, B_SCOPE),
      });
    });
  }

  // ── 6 · The re-resolve after the lock (R3c-1): a workout put in W's place between the two ───────
  // W deleted and a workout of the same public_id written in the same block, just before the lock:
  // the re-resolve finds another row, so the core refuses as not found rather than walking the stale
  // id (whose rows are gone: the exactly-1 count would be the only thing left to refuse it).
  await rolledBack(async (tx) => {
    const block = await mkTemplateBlock(asTx(tx), A_SCOPE, 'priv-3-3c-i-race');
    const w = (await insertWorkoutOwnedBy(asTx(tx), A_SCOPE, {
      blockId: block,
      clientId: newId(),
      name: 'Raced workout',
      description: null,
    }))!;
    const raced = changedAtTheLock(asTx(tx), async (inner) => {
      await inner.execute(sql`DELETE FROM workouts WHERE id = ${w.id}`);
      await inner.execute(
        sql`INSERT INTO workouts (public_id, client_id, block_id, name) VALUES (${w.publicId}, ${newId()}, ${block}, 'Raced workout')`,
      );
    });
    const thrown = await thrownBy(() =>
      eraseHousehold(raced.exec, h, { apply: true, grain: workoutGrain(w.publicId) }),
    );
    assert.ok(
      raced.fired() && thrown instanceof ErasureWorkoutNotInHousehold,
      `PRIV-3 3c-i: P6c a workout put in W's place between the resolve and the lock refuses as ErasureWorkoutNotInHousehold (the re-resolve; fired: ${raced.fired()}; threw: ${messageOf(thrown)})`,
    );
  });

  console.log(
    `✓ PRIV-3 3c-i: P6c the workout grain removes exactly W (removed, not hidden; a hidden W too), keeps and unlinks its copies in the household and lists them, leaves the sibling, every other row of A and B and the shared catalog as they were, locks exactly W's block, W and W's prescriptions, reports only the household's own athletes on the program and refuses another household's (open, closed or hidden), refuses each of the ${WORKOUT_PREFLIGHT_CHECKS.length} checks planted alone (live and hidden), own then foreign, naming the check and half in both modes, lets a foreign row win, reports an athlete put on after the dry run, resolves only a workout of the household's template programs, and resolves it again after the lock`,
  );
}

/**
 * P6d's world (R3c-8, D4). Household A: its item M with equipment and muscle rows and a hidden
 * prescription (and its quantity) on a workout of the shared program; a sibling item of A's with
 * the same, a hidden prescription on the same workout; athlete S. A shared-catalog movement with
 * equipment and muscle rows. Household B: its own item with M's slug and join rows and a hidden
 * prescription of it, an athlete and a session.
 */
async function itemFamily(tx: VerifyTx, A_SCOPE: HouseholdScope, B_SCOPE: HouseholdScope) {
  const f = await athleteFamily(tx, A_SCOPE);
  const p = programPieces(tx, f.entryBase);
  const S = await f.athlete('Item sibling athlete', [f.sharedBlock]);
  const item = async (scope: HouseholdScope, slug: string, name: string) => {
    const publicId = newId();
    await insertMovementOwnedBy(asTx(tx), scope, { publicId, slug, name, isBodyweight: false });
    const [m] = await tx
      .select({ id: schema.movements.id })
      .from(schema.movements)
      .where(eq(schema.movements.publicId, publicId));
    const [equipment] = await tx
      .insert(schema.movementEquipment)
      .values({ movementId: m.id, equipmentCode: EQUIPMENT.at(-1)! })
      .returning({ id: schema.movementEquipment.id });
    const [muscle] = await tx
      .insert(schema.movementMuscles)
      .values({ movementId: m.id, muscleCode: MUSCLES.at(-1)!, role: MUSCLE_ROLE.primary })
      .returning({ id: schema.movementMuscles.id });
    return { id: Number(m.id), publicId, equipment: equipment.id, muscle: muscle.id };
  };
  const M = await item(A_SCOPE, 'priv-3-3c-i-item', 'Item probe');
  const day = await p.workout(A_SCOPE, f.sharedBlock, 'Item day');
  const mx = await p.prescription(f.sharedBlock, day.id, M.id, 0, true);
  const M2 = await item(A_SCOPE, 'priv-3-3c-i-item-sibling', 'Item probe sibling');
  await p.prescription(f.sharedBlock, day.id, M2.id, 1, true);
  const [catalog] = rowsOf<{ id: string }>(
    await tx.execute(sql`
      SELECT m.public_id::text AS id FROM movements m
       WHERE m.household_id IS NULL
         AND EXISTS (SELECT 1 FROM movement_equipment j WHERE j.movement_id = m.id)
         AND EXISTS (SELECT 1 FROM movement_muscles j WHERE j.movement_id = m.id)
       ORDER BY m.id LIMIT 1`),
  );
  assert.ok(
    catalog,
    'PRIV-3 3c-i: P6d the shared catalog holds a movement with equipment and muscle rows',
  );

  const bBlock = await mkTemplateBlock(asTx(tx), B_SCOPE, 'priv-3-3c-i-b-items');
  const bKid = await mkKid(tx, await householdOf(tx, bBlock), 'Item probe B');
  const bSession = await p.sessionOn(bKid, null);
  const bItem = await item(B_SCOPE, 'priv-3-3c-i-item', 'Item probe');
  const bDay = await p.workout(B_SCOPE, bBlock, 'B item day');
  await p.prescription(bBlock, bDay.id, bItem.id, 0, true);

  const removed = new Map<string, number[]>([
    ['prescription_quantities', [mx.quantityId]],
    ['prescriptions', [mx.prescriptionId]],
    ['movement_equipment', [M.equipment]],
    ['movement_muscles', [M.muscle]],
    ['movements', [M.id]],
  ]);
  return {
    ...f,
    p,
    S,
    M,
    mx,
    day,
    catalog: String(catalog.id),
    bBlock,
    bKid,
    bSession,
    bItem,
    bDay,
    removed,
  };
}
type ItemFamily = Awaited<ReturnType<typeof itemFamily>>;

async function verifyItemRemoval({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  const h = asOwner(A_SCOPE, 'PRIV-3 3c-i: P6d household A');
  const remove = (tx: VerifyTx, movementPublicId: string, apply: boolean) =>
    eraseHousehold(asTx(tx), h, { apply, grain: itemGrain(movementPublicId) });
  const NO_HALVES = halvesOf(ITEM_PREFLIGHT_CHECKS);

  // ── 1 · The removal: M's rows gone; the sibling item, B's item and the catalog unchanged ────────
  await rolledBack(async (tx) => {
    const f = await itemFamily(tx, A_SCOPE, B_SCOPE);
    const [aBefore, bBefore, sharedBefore] = await worldOf(tx, A_SCOPE, B_SCOPE);
    const known = Object.fromEntries(ITEM_GRAPH_TABLES.map((t) => [t, f.removed.get(t)?.length]));
    const [blocksOnly] = LOCK_SCOPES.item;
    assert.deepEqual(
      idsOf(
        await tx.execute(
          sql`SELECT id FROM program_blocks WHERE ${blocksOnly.lockOnly(f.M.id)} ORDER BY 1`,
        ),
      ),
      [f.sharedBlock],
      "PRIV-3 3c-i: P6d the item grain's lock-only scope takes exactly the blocks holding M's prescriptions",
    );
    // R3c-2, the typed-item case: the join tables and the movement are scoped through the
    // household's own movement, never by `movement_id = m` alone, so each of those scopes ALONE (before
    // the core ANDs the household form, which would hide the difference) reaches no row of a
    // shared-catalog item or of household B's item; a join table's reaches M's (the movement's own
    // row is the removal's, below, where the exactly-1 count holds it).
    const [catalogId] = idsOf(
      await tx.execute(sql`SELECT id FROM movements WHERE public_id = ${f.catalog}`),
    );
    const ownRow: Record<string, number[] | null> = {
      movement_equipment: [f.M.equipment],
      movement_muscles: [f.M.muscle],
      movements: null,
    };
    for (const g of ITEM_GRAPH.filter((x) => x.table in ownRow)) {
      const reach = async (m: number) =>
        idsOf(
          await tx.execute(
            sql`SELECT id FROM ${sql.identifier(g.table)} WHERE ${g.scope(m, A_SCOPE)} ORDER BY 1`,
          ),
        );
      assert.deepEqual(
        [
          ownRow[g.table] === null ? null : await reach(f.M.id),
          await reach(catalogId),
          await reach(f.bItem.id),
        ],
        [ownRow[g.table], [], []],
        `PRIV-3 3c-i: P6d ITEM_GRAPH's ${g.table} scope alone reaches no row of a shared-catalog item or of household B's item (never movement_id = M alone)`,
      );
    }

    const dry = await remove(tx, f.M.publicId, false);
    assert.deepEqual(
      dry.halves,
      NO_HALVES,
      'PRIV-3 3c-i: P6d nothing refers to M: every check zero, both halves (its hidden prescription is walked, not refused)',
    );
    assert.deepEqual(
      dry.preflights,
      totalsOf(NO_HALVES),
      "PRIV-3 3c-i: P6d the dry run's preflights for M are each zero",
    );
    let report: Awaited<ReturnType<typeof remove>> | undefined;
    const observed = locksTaken(asTx(tx));
    const thrown = await thrownBy(async () => {
      report = await eraseHousehold(observed.exec, h, {
        apply: true,
        grain: itemGrain(f.M.publicId),
      });
    });
    assert.ok(
      !(thrown instanceof ErasureForeignRow),
      `PRIV-3 3c-i: P6d every row the removal deletes is M's (owner check; threw: ${messageOf(thrown)})`,
    );
    assert.equal(
      thrown,
      undefined,
      `PRIV-3 3c-i: P6d the core removes M (threw: ${messageOf(thrown)})`,
    );
    assert.deepEqual(
      observed.locks,
      [[f.sharedBlock], [f.M.id], [f.mx.prescriptionId]],
      "PRIV-3 3c-i: P6d the core locks exactly the blocks holding M's prescriptions, then M, then M's prescriptions, the rows each FOR UPDATE returned",
    );
    for (const [t, ids] of f.removed) {
      assert.deepEqual(
        await presentIds(tx, t, ids),
        [],
        `PRIV-3 3c-i: P6d M's ${t} rows are removed, not hidden`,
      );
    }
    const [aAfter, bAfter, sharedAfter] = await worldOf(tx, A_SCOPE, B_SCOPE);
    assert.deepEqual(
      aAfter,
      withoutRows(aBefore, f.removed),
      "PRIV-3 3c-i: P6d every other row of household A is exactly as it was, row by row (the sibling item's included)",
    );
    assert.deepEqual(
      bAfter,
      bBefore,
      "PRIV-3 3c-i: P6d household B's rows are exactly as they were, row by row (its item with M's slug included)",
    );
    assert.deepEqual(
      sharedAfter,
      sharedBefore,
      'PRIV-3 3c-i: P6d the shared catalog, its movements and their join rows are as they were',
    );
    for (const [mode, r] of [
      ['dry run', dry],
      ['apply', report],
    ] as const) {
      assert.deepEqual(
        Object.fromEntries((r?.counts ?? []).map((c) => [c.table, c.rows])),
        known,
        `PRIV-3 3c-i: P6d the ${mode} counts exactly M's planted rows, per table`,
      );
    }
    for (const apply of [false, true]) {
      const again = await thrownBy(() => remove(tx, f.M.publicId, apply));
      assert.ok(
        again instanceof ErasureItemNotInHousehold,
        `PRIV-3 3c-i: P6d a second removal of M is NOT FOUND (${apply ? 'apply' : 'dry run'}; threw: ${messageOf(again)})`,
      );
    }
    assert.deepEqual(
      await worldOf(tx, A_SCOPE, B_SCOPE),
      [aAfter, bAfter, sharedAfter],
      'PRIV-3 3c-i: P6d a second removal of M changes nothing',
    );
  });

  // ── 2 · The resolve: only one of the household's own items, never the catalog's, in both modes ──
  await rolledBack(async (tx) => {
    const f = await itemFamily(tx, A_SCOPE, B_SCOPE);
    const cases: [string, string][] = [
      ['a shared-catalog item', f.catalog],
      ["household B's item with M's slug", f.bItem.publicId],
      ['a mistyped id', newId()],
      ['a malformed id (never reaches the query)', 'not-a-uuid'],
    ];
    const before = await worldOf(tx, A_SCOPE, B_SCOPE);
    for (const [what, id] of cases) {
      for (const apply of [false, true]) {
        const thrown = await thrownBy(() => remove(tx, id, apply));
        assert.ok(
          thrown instanceof ErasureItemNotInHousehold,
          `PRIV-3 3c-i: P6d ${what} refuses as ErasureItemNotInHousehold (${apply ? 'apply' : 'dry run'}; threw: ${messageOf(thrown)})`,
        );
      }
    }
    assert.deepEqual(
      await worldOf(tx, A_SCOPE, B_SCOPE),
      before,
      'PRIV-3 3c-i: P6d a refused resolve changes no row of A or B, nor the shared catalog',
    );
  });

  // ── 3 · The checks: each planted alone, own then foreign, refuses naming its check and half ─────
  // Keyed by check, so a check added to ITEM_PREFLIGHT_CHECKS does not compile without a plant.
  // `live` is own only and `foreign-prescriptions` foreign only (R3c-2). Household B's LIVE
  // prescription of M counts under `foreign-prescriptions` only, so `live`'s household conjunct is
  // discriminated; a target or a log against M's prescription is planted live and hidden, so a
  // `deleted_at` filter on its arm turns red.
  type Plant = (f: ItemFamily, tx: VerifyTx) => Promise<unknown>;
  const plants: Record<ItemPreflightCheck, [string, PreflightHalf, Plant][]> = {
    logs: [
      [
        "S's live entry naming M",
        'own',
        (f) => f.p.entryOn(f.S.id, f.S.sessionId, { movementId: f.M.id }),
      ],
      [
        "S's hidden entry naming M",
        'own',
        (f) => f.p.entryOn(f.S.id, f.S.sessionId, { movementId: f.M.id }, true),
      ],
      [
        "household B's athlete's live entry naming M",
        'foreign',
        (f) => f.p.entryOn(f.bKid, f.bSession, { movementId: f.M.id }),
      ],
      [
        "household B's athlete's hidden entry naming M",
        'foreign',
        (f) => f.p.entryOn(f.bKid, f.bSession, { movementId: f.M.id }, true),
      ],
    ],
    live: [
      [
        "a live prescription of M in household A's program",
        'own',
        (f) => f.p.prescription(f.sharedBlock, f.day.id, f.M.id, 2),
      ],
    ],
    'foreign-prescriptions': [
      [
        "household B's hidden prescription naming M",
        'foreign',
        (f) => f.p.prescription(f.bBlock, f.bDay.id, f.M.id, 1, true),
      ],
      [
        "household B's live prescription naming M",
        'foreign',
        (f) => f.p.prescription(f.bBlock, f.bDay.id, f.M.id, 1),
      ],
    ],
    targets: [
      [
        "S's target on M's hidden prescription",
        'own',
        (f) => f.p.target(f.mx.prescriptionId, f.S.id),
      ],
      [
        "household B's athlete's target on M's hidden prescription",
        'foreign',
        (f) => f.p.target(f.mx.prescriptionId, f.bKid),
      ],
      [
        "S's hidden target on M's hidden prescription",
        'own',
        (f) => f.p.target(f.mx.prescriptionId, f.S.id, true),
      ],
      [
        "household B's athlete's hidden target on M's hidden prescription",
        'foreign',
        (f) => f.p.target(f.mx.prescriptionId, f.bKid, true),
      ],
    ],
    'logged-against': [
      [
        "S's entry logged against M's hidden prescription, naming another movement",
        'own',
        (f) => f.p.entryOn(f.S.id, f.S.sessionId, { prescriptionId: f.mx.prescriptionId }),
      ],
      [
        "household B's athlete's entry logged against M's hidden prescription, naming another movement",
        'foreign',
        (f) => f.p.entryOn(f.bKid, f.bSession, { prescriptionId: f.mx.prescriptionId }),
      ],
      [
        "S's hidden entry logged against M's hidden prescription, naming another movement",
        'own',
        (f) => f.p.entryOn(f.S.id, f.S.sessionId, { prescriptionId: f.mx.prescriptionId }, true),
      ],
      [
        "household B's athlete's hidden entry logged against M's hidden prescription, naming another movement",
        'foreign',
        (f) => f.p.entryOn(f.bKid, f.bSession, { prescriptionId: f.mx.prescriptionId }, true),
      ],
    ],
  };
  // The key each plant writes through: its check's edge, or for `live` and `foreign-prescriptions`
  // the in-walk `prescriptions → movements` key they guard.
  const [movementKey] = rowsOf<{ fk: string }>(
    await db.execute(sql`
      SELECT conname AS fk FROM pg_constraint
       WHERE contype = 'f' AND conrelid = 'prescriptions'::regclass AND confrelid = 'movements'::regclass`),
  );
  const keyOf = (check: ItemPreflightCheck) =>
    Object.entries(ITEM_EDGES).find(([, c]) => c === check)?.[0] ?? movementKey.fk;
  const halvesPlanted = (['own', 'foreign'] as const).flatMap((half) =>
    ITEM_PREFLIGHT_CHECKS.flatMap((check) => {
      assert.ok(plants[check].length > 0, `PRIV-3 3c-i: P6d \`${check}\` has a planted refusal`);
      return plants[check]
        .filter(([, h]) => h === half)
        .map(([what, , plant]) => [check, half, what, plant] as const);
    }),
  );
  for (const [check, half, what, plant] of halvesPlanted) {
    await rolledBack(async (tx) => {
      const f = await itemFamily(tx, A_SCOPE, B_SCOPE);
      await writesOneRowThrough(
        tx,
        keyOf(check),
        () => plant(f, tx),
        `PRIV-3 3c-i: P6d ${what} writes one row through ${keyOf(check)}`,
      );
      await assertRefused('P6d', what, {
        checks: ITEM_PREFLIGHT_CHECKS,
        expected: { [check]: { [half]: 1 } },
        refused: { check, half, count: 1 },
        run: (apply) => remove(tx, f.M.publicId, apply),
        world: () => worldOf(tx, A_SCOPE, B_SCOPE),
      });
    });
  }

  // ── 4 · Both halves: a foreign row wins, across every check (R3c-0) ─────────────────────────────
  await rolledBack(async (tx) => {
    const f = await itemFamily(tx, A_SCOPE, B_SCOPE);
    await f.p.entryOn(f.S.id, f.S.sessionId, { movementId: f.M.id });
    await f.p.target(f.mx.prescriptionId, f.bKid);
    await assertRefused(
      'P6d',
      "S's entry naming M and household B's athlete's target on M's hidden prescription (a later check; foreign wins)",
      {
        checks: ITEM_PREFLIGHT_CHECKS,
        expected: { logs: { own: 1 }, targets: { foreign: 1 } },
        refused: { check: 'targets', half: 'foreign', count: 1 },
        run: (apply) => remove(tx, f.M.publicId, apply),
        world: () => worldOf(tx, A_SCOPE, B_SCOPE),
      },
    );
  });

  // ── 5 · The re-resolve after the lock (R3c-2): an item put in M's place between the two ─────────
  await rolledBack(async (tx) => {
    const bare = {
      publicId: newId(),
      slug: 'priv-3-3c-i-raced-item',
      name: 'Raced item',
      isBodyweight: false,
    };
    await insertMovementOwnedBy(asTx(tx), A_SCOPE, bare);
    const raced = changedAtTheLock(asTx(tx), async (inner) => {
      await inner.execute(sql`DELETE FROM movements WHERE public_id = ${bare.publicId}`);
      await insertMovementOwnedBy(inner, A_SCOPE, bare);
    });
    const thrown = await thrownBy(() =>
      eraseHousehold(raced.exec, h, { apply: true, grain: itemGrain(bare.publicId) }),
    );
    assert.ok(
      raced.fired() && thrown instanceof ErasureItemNotInHousehold,
      `PRIV-3 3c-i: P6d an item put in M's place between the resolve and the lock refuses as ErasureItemNotInHousehold (the re-resolve; fired: ${raced.fired()}; threw: ${messageOf(thrown)})`,
    );
  });

  console.log(
    `✓ PRIV-3 3c-i: P6d the item grain removes exactly M (its hidden prescription and quantity, its equipment and muscle rows), leaves a sibling item, household B's item with the same slug, every other row of A and B and the shared catalog as they were, locks exactly the blocks holding M's prescriptions, M and M's prescriptions, refuses each of the ${ITEM_PREFLIGHT_CHECKS.length} checks planted alone (live and hidden), own then foreign, naming the check and half in both modes, lets a foreign row win, resolves only the household's own item, and resolves it again after the lock`,
  );
}

// ── P5: a hidden household is erased (committed; measured by raw id) ─────────────────────────────
async function verifyHiddenHouseholdErased(): Promise<void> {
  // Committed, not rolled back, so the core runs as production runs it: its own transaction on a
  // database handle. It creates its own household and erases it, so nothing is left behind.
  const householdId = await newHousehold(db, 'verify PRIV-3 2a P5 hidden');
  const P5_SCOPE = householdScopeForScript(householdId);
  let planted = new Map<string, number[]>();
  await db.transaction(async (tx) => {
    planted = (await populateEveryGraphTable(tx, P5_SCOPE, 'priv-3-2a-p5')).planted;
    await tx
      .update(schema.households)
      .set({ deletedAt: new Date() })
      .where(eq(schema.households.id, householdId));
  });
  const executor: Executor = asPg;
  await assert.doesNotReject(
    eraseHousehold(executor, asOwner(P5_SCOPE, 'PRIV-3 2a: P5'), {
      apply: true,
      grain: HOUSEHOLD_GRAIN,
    }),
    'PRIV-3 2a: P5 the core erases a hidden household',
  );
  const left = await db.transaction(async (tx) => stillThere(tx, planted));
  assert.equal(left, 0, 'PRIV-3 2a: P5 every row of the hidden household is gone, by raw id');
  console.log('✓ PRIV-3 2a: P5 a hidden household is erased like a live one, on a committed run');
}

// ── the guarded-write timeouts hold inside a transaction, and refuse to run outside one ───────────
async function verifyTimeoutsHold(): Promise<void> {
  // Every migration ends with a session-level SET of both timeouts, and PGlite has one session.
  // migratePglite resets both after migrate(), but this proof resets them again itself, so it never
  // depends on what an earlier proof or migration left: a setLocalTimeouts that set nothing must not
  // read back a matching leftover and pass.
  const session = async (ex: Pick<typeof db, 'execute'>) =>
    rowsOf<{ lock: string; statement: string; held: boolean }>(
      await ex.execute(sql`
        SELECT current_setting('lock_timeout') AS lock,
               current_setting('statement_timeout') AS statement,
               current_setting('lock_timeout')::interval = '5s'::interval
           AND current_setting('statement_timeout')::interval = '60s'::interval AS held`),
    )[0]!;
  const before = await session(db);
  await db.execute(
    sql`SELECT set_config('lock_timeout', '0', false), set_config('statement_timeout', '0', false)`,
  );
  try {
    await rolledBack(async (tx) => {
      // The guard for this proof itself: EACH setting starts from a value setLocalTimeouts does not set.
      const start = await session(tx);
      assert.deepEqual(
        [start.lock, start.statement],
        ['0', '0'],
        'PRIV-3 2a: the timeouts proof starts from reset settings',
      );
      await assert.doesNotReject(
        setLocalTimeouts(tx, '60s'), // displayed as '1min': the check compares intervals
        'PRIV-3 2a: setLocalTimeouts sets both timeouts inside a transaction',
      );
      assert.equal(
        (await session(tx)).held,
        true,
        'PRIV-3 2a: inside the transaction both timeouts read back as set',
      );
    });
    // The guard for the outside-transaction case: it, too, must start from reset settings.
    const after = await session(db);
    assert.deepEqual(
      [after.lock, after.statement],
      ['0', '0'],
      'PRIV-3 2a: the outside-transaction case starts from reset settings',
    );
    await assert.rejects(
      setLocalTimeouts(db, '60s'),
      /did not hold/,
      'PRIV-3 2a: setLocalTimeouts outside a transaction throws instead of silently setting nothing',
    );
  } finally {
    await db.execute(
      sql`SELECT set_config('lock_timeout', ${before.lock}, false), set_config('statement_timeout', ${before.statement}, false)`,
    );
  }
  console.log('✓ PRIV-3 2a: setLocalTimeouts holds inside a transaction and throws outside one');
}

// ── CAT-3 R0: the fresh start's one-shot erasure of the seeded household ─────────────────────────
//
// Inside `rolledBack`, so the seeded household is back for anything after this module. The target
// is a remote-looking URL whose database is `postgres`, which is PGlite's `current_database()`, so
// the in-transaction check passes; `…/mat_plan` is the name-mismatch case. This module carries its
// own `withEnv` and console sink (verify.ts's are not exported; plan D1's file list).

const ERASE_CONSOLE = ['log', 'info', 'warn', 'error'] as const;
async function withEnv<T>(
  vars: Readonly<Record<string, string | undefined>>,
  fn: () => Promise<T>,
  sink?: string[],
): Promise<T> {
  const before = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  const consoleBefore = ERASE_CONSOLE.map((m) => console[m]);
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  if (sink) {
    for (const m of ERASE_CONSOLE) {
      console[m] = (...args: unknown[]) => {
        sink.push(args.map(String).join(' '));
      };
    }
  }
  try {
    return await fn();
  } finally {
    ERASE_CONSOLE.forEach((m, i) => {
      console[m] = consoleBefore[i]!;
    });
    for (const [k, v] of Object.entries(before)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const correctionNamed = (name: string) => {
  const c = CORRECTIONS.find((x) => x.name === name);
  assert.ok(c, `CAT-3 R0: the registry holds ${name}`);
  return c;
};

/** Every graph table's row count: "unchanged" means every one is equal. */
async function graphCounts(tx: VerifyTx): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const g of HOUSEHOLD_GRAPH) {
    const [row] = rowsOf<{ n: number }>(
      await tx.execute(sql`SELECT count(*)::int AS n FROM ${g.table}`),
    );
    out[graphTableName(g.table)] = row?.n ?? -1;
  }
  return out;
}

const REMOTE = `postgres://u:p@${REHEARSAL_DB_HOST}/postgres?sslmode=require`;
/** A copy of production on another host: it keeps every name, so only the pin can refuse it (CX2). */
const COPY_URL = 'postgres://u:p@ep-copy.invalid/postgres?sslmode=require';
/** `pg`'s env fallbacks, which the pinned path refuses (CX2): cleared so a developer's shell cannot redden a proof. */
const NO_PG_FALLBACKS: Record<string, undefined> = Object.fromEntries(
  PINNED_ENV_FALLBACKS.map((name) => [name, undefined]),
);
const NO_ERASE_ENV = {
  DATABASE_URL: undefined,
  [EXPECT_ERASED_ROWS]: undefined,
  ...NO_PG_FALLBACKS,
} as const;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

async function verifyOneShotErasure(): Promise<void> {
  const erase = correctionNamed(ERASE_SEEDED_HOUSEHOLD_NAME);
  await rolledBack(async (tx) => {
    // 🔴 Counts transaction opens, so the proof can tell the core ran INSIDE the entry's transaction
    // (a savepoint on its `tx`) from the core opening one of its own. Under PGlite both look alike: a
    // core handed the outer handle opens a savepoint that shadows the entry's, and the entry's
    // rollback still undoes it, so a total compare that guarded nothing would pass (DB-safety lens,
    // #708). In production that second transaction would be a second pooled connection that commits.
    const opens = { outer: 0, nested: 0 };
    // The config each OUTER transaction is opened with: PGlite drops it on a savepoint, so the proof
    // holds the skeleton to what it passes (#911).
    const configs: unknown[] = [];
    const counted = <T extends object>(target: T, onOpen: () => void, wrapInner: boolean): T =>
      new Proxy(target, {
        get(t, key, receiver) {
          const value = Reflect.get(t, key, receiver) as unknown;
          if (key !== 'transaction' || typeof value !== 'function') return value;
          return (fn: (inner: unknown) => Promise<unknown>, ...rest: unknown[]) => {
            onOpen();
            if (wrapInner) configs.push(rest[0]);
            return (value as (...a: unknown[]) => Promise<unknown>).call(
              t,
              (inner: object) =>
                fn(
                  wrapInner
                    ? counted(
                        inner,
                        () => {
                          opens.nested += 1;
                        },
                        false,
                      )
                    : inner,
                ),
              ...rest,
            );
          };
        },
      });
    const asDb = counted(
      tx,
      () => {
        opens.outer += 1;
      },
      true,
    ) as unknown as Database;
    const run = (env: Record<string, string | undefined>, apply: boolean, sink?: string[]) =>
      withEnv(
        { ...NO_ERASE_ENV, DATABASE_URL_UNPOOLED: REMOTE, ...env },
        () => erase.run(asDb, apply),
        sink,
      );

    // Refusals before connecting: the entry's gate is wired (erasure-gates.test.ts drives each branch).
    for (const [what, url, why] of [
      [
        'the preview',
        `postgres://u:p@${REHEARSAL_DB_HOST}/mat_plan_preview?sslmode=require`,
        /preview database/,
      ],
      ['a URL with no database name', `postgres://u:p@${REHEARSAL_DB_HOST}`, /names no database/],
      ['an unset direct string', undefined, /not set/],
    ] as const) {
      await assert.rejects(
        run({ DATABASE_URL_UNPOOLED: url }, false),
        why,
        `CAT-3 R0: the one-shot erasure refuses ${what}`,
      );
    }
    await assert.rejects(
      run({ DATABASE_URL_UNPOOLED: undefined, DATABASE_URL: REMOTE }, false),
      /not set/,
      'CAT-3 R0: the erasure reads the direct string only, never a DATABASE_URL fallback',
    );

    // A member in the seeded household, so "no account id is printed" has an account to leak: the
    // core's report carries members' Clerk ids (for 2b), and this entry must print none of them.
    const [seedRow] = await tx
      .select({ id: schema.households.id })
      .from(schema.households)
      .where(eq(schema.households.publicId, SEED_HOUSEHOLD_PUBLIC_ID));
    assert.ok(seedRow, 'CAT-3 R0: the seeded household is in the verify database');
    const SEED_SCOPE = householdScopeForScript(seedRow.id);
    await insertHouseholdMember(
      asTx(tx),
      SEED_SCOPE,
      {
        publicId: newId(),
        clerkUserId: 'user_verifyR0seedmember',
        role: HOUSEHOLD_ROLE.owner,
      },
      { kind: 'byHand' },
    );

    // The other-households line must count, not only print: one hidden and one live non-seed
    // household are planted, and the line must read the baseline plus one each.
    const othersOf = (lines: readonly string[]) => {
      const m = /^households not in SEED_PUBLIC_IDS: live (\d+), hidden (\d+)$/.exec(
        lines.find((l) => l.startsWith('households not in SEED_PUBLIC_IDS')) ?? '',
      );
      return m ? { live: Number(m[1]), hidden: Number(m[2]) } : null;
    };
    const baseline = othersOf((await run({}, false)).map(lineText));
    assert.ok(baseline, 'CAT-3 R0: the dry run prints the other households, live and hidden');
    await newHousehold(tx, 'r0-other-live');
    const hiddenOther = await newHousehold(tx, 'r0-other-hidden');
    await tx
      .update(schema.households)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.households.id, hiddenOther));

    // 🔴 HIDE the seeded household and one of its athletes: the entry must find and erase a
    // soft-deleted household too (D1), which a live-only lookup would report as "not here".
    await tx
      .update(schema.households)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.households.publicId, SEED_HOUSEHOLD_PUBLIC_ID));
    const [seedProfile] = await tx
      .select({ id: schema.profiles.id })
      .from(schema.profiles)
      .where(eq(schema.profiles.householdId, seedRow.id))
      .limit(1);
    assert.ok(seedProfile, 'CAT-3 R0: the seeded household has an athlete to hide');
    await tx
      .update(schema.profiles)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.profiles.id, seedProfile.id));

    // A pre-flight refusal reaches the operator by its letter, and every table is unchanged: (h), an
    // assignment of a seeded athlete to another household's program. Nested, so it is undone here.
    await rolledBack(async (inner) => {
      const kId = await newHousehold(inner, 'r0-preflight-k');
      const K_SCOPE = householdScopeForScript(kId);
      const block = await mkTemplateBlock(asTx(inner), K_SCOPE, 'r0-preflight-k-block');
      await mkAssignment(inner, { blockId: block, profileId: seedProfile.id, idx: 999 });
      const innerDb = inner as unknown as Database;
      const dryLines = (
        await withEnv({ ...NO_ERASE_ENV, DATABASE_URL_UNPOOLED: REMOTE }, () =>
          erase.run(innerDb, false),
        )
      ).map(lineText);
      assert.ok(
        dryLines.some((l) => /^pre-flight \(h\) 1: --apply WILL refuse/.test(l)),
        'CAT-3 R0: the dry run says which pre-flight will refuse --apply',
      );
      const total = Number(
        /total: (\d+)/.exec(dryLines.find((l) => l.startsWith('total: ')) ?? '')?.[1],
      );
      const kept = await graphCounts(inner);
      await assert.rejects(
        withEnv(
          { ...NO_ERASE_ENV, DATABASE_URL_UNPOOLED: REMOTE, [EXPECT_ERASED_ROWS]: String(total) },
          () => erase.run(innerDb, true),
        ),
        /pre-flight \(h\) found 1 row/,
        'CAT-3 R0: a pre-flight refusal names its letter and count',
      );
      assert.deepEqual(await graphCounts(inner), kept, 'CAT-3 R0: …and nothing is erased');
    }, tx);

    // The dry run: counts only, the total to give back, and nothing written.
    const before = await graphCounts(tx);
    const dryOut: string[] = [];
    configs.length = 0;
    const dry = (await run({}, false, dryOut)).map(lineText);
    // The literal, once, on the assertion side: comparing with the constant would be tautological.
    assert.deepEqual(
      configs,
      [{ isolationLevel: 'repeatable read', accessMode: 'read only' }],
      'CAT-3 R0: the dry run reads in one read-only snapshot (REPEATABLE READ READ ONLY)',
    );
    const totalLine = dry.find((l) => l.startsWith('total: '));
    assert.ok(totalLine, 'CAT-3 R0: the dry run prints the total');
    const total = Number(/total: (\d+)/.exec(totalLine)?.[1]);
    assert.ok(total > 0, 'CAT-3 R0: the dry run finds the seeded household and its rows');
    assert.deepEqual(
      othersOf(dry),
      { live: baseline.live + 1, hidden: baseline.hidden + 1 },
      'CAT-3 R0: the other-households line counts a planted live and a planted hidden household',
    );
    assert.deepEqual(await graphCounts(tx), before, 'CAT-3 R0: the dry run writes nothing');

    // --apply without this sitting's total, or with another one, refuses; every table unchanged.
    await assert.rejects(
      run({}, true),
      /needs EXPECT_ERASED_ROWS/,
      'CAT-3 R0: a bare --apply refuses',
    );
    await assert.rejects(
      run({ [EXPECT_ERASED_ROWS]: String(total + 1) }, true),
      /rolled back, nothing erased/,
      'CAT-3 R0: --apply with another total refuses',
    );
    assert.deepEqual(
      await graphCounts(tx),
      before,
      'CAT-3 R0: after a mismatched --apply every graph table is unchanged (the compare ran before any commit)',
    );

    // A connection that is not the database the URL names refuses inside the transaction.
    await assert.rejects(
      run(
        {
          DATABASE_URL_UNPOOLED: `postgres://u:p@${REHEARSAL_DB_HOST}/mat_plan?sslmode=require`,
          [EXPECT_ERASED_ROWS]: String(total),
        },
        true,
      ),
      /not the one the URL names/,
      "CAT-3 R0: --apply refuses when current_database() is not the URL's database",
    );

    // The erasure: the seeded household is gone, and no line names an account or a public_id.
    opens.outer = 0;
    opens.nested = 0;
    configs.length = 0;
    const appliedOut: string[] = [];
    const applied = (await run({ [EXPECT_ERASED_ROWS]: String(total) }, true, appliedOut)).map(
      lineText,
    );
    const [left] = rowsOf<{ n: number }>(
      await tx.execute(
        sql`SELECT count(*)::int AS n FROM households WHERE public_id = ${SEED_HOUSEHOLD_PUBLIC_ID}`,
      ),
    );
    assert.equal(left?.n, 0, 'CAT-3 R0: --apply erases the seeded household, hidden or live');
    assert.deepEqual(
      opens,
      { outer: 1, nested: 1 },
      "CAT-3 R0: the core runs inside the entry's transaction (one transaction, the core's savepoint on its tx)",
    );
    assert.deepEqual(configs, [undefined], 'CAT-3 R0: --apply opens a read-write transaction');
    assert.ok(
      applied.some((l) => l.startsWith(`total: ${total} `)),
      "CAT-3 R0: --apply erases exactly the dry run's total",
    );
    for (const line of [...dry, ...dryOut, ...applied, ...appliedOut]) {
      assert.ok(
        !/user_/.test(line) && !UUID.test(line),
        `CAT-3 R0: no account id or public_id is printed: ${line.slice(0, 40)}`,
      );
    }

    // Once the target is gone: a dry run notes it; --apply refuses.
    const again = (await run({}, false)).map(lineText);
    assert.ok(
      again.some((l) => l.includes('the seeded household is not here')),
      'CAT-3 R0: a dry run after the erasure says there is nothing to erase',
    );
    await assert.rejects(
      run({ [EXPECT_ERASED_ROWS]: '0' }, true),
      /not here/,
      'CAT-3 R0: --apply after the erasure refuses',
    );
  });

  // RC's half of the no-path gap: create-household refuses a URL that names no database.
  await withEnv(
    {
      DATABASE_URL: undefined,
      DATABASE_URL_UNPOOLED: `postgres://u:p@${REHEARSAL_DB_HOST}`,
      [CREATE_HOUSEHOLD_ACCOUNTS_ENV]: 'user_verifyr0nopath',
    },
    () =>
      assert.rejects(
        correctionNamed(CREATE_HOUSEHOLD_NAME).run(db as unknown as Database, false),
        /names no database/,
        'CAT-3 R0: create-household refuses a target URL that names no database',
      ),
  );
  console.log(
    '✓ CAT-3 R0: the one-shot erasure runs against production only, once, tied to its dry run, and prints counts only',
  );
}

// ── PRIV-3 2b-i: the standing household erasure, `erase-household` ──────────────────────────────
//
// Inside `rolledBack`, so nothing here persists. R0's proofs above already hold the shared skeleton
// (one transaction, the core inside it, the type-back total); these hold what `erase-household` adds:
// its target, the preview's dry run, the seed refusal, the PERSONAL block, the restore point, the
// migration check and the global catalog compare (plan → "Refresh · PR 2b", R2b-1 to R2b-5).

const NO_2B_ENV = {
  ...NO_PG_FALLBACKS,
  ...NO_ERASE_ENV,
  [ERASURE_TARGET_ENV.household]: undefined,
  [ERASURE_TARGET_ENV.athlete]: undefined,
  [ERASURE_TARGET_ENV.programs]: undefined,
  [EXPECT_REMOVE_PROGRAMS]: undefined,
  [ERASURE_TARGET_ENV.workout]: undefined,
  [ERASURE_TARGET_ENV.item]: undefined,
  [EXPECT_REMOVE_WORKOUT]: undefined,
  [EXPECT_REMOVE_ITEM]: undefined,
} as const;
const PREVIEW_URL = `postgres://u:p@${REHEARSAL_DB_HOST}/mat_plan_preview?sslmode=require`;

// `PRIV-3` 2b-ii, R2b-6: the account re-check. Its `no` permits a Clerk deletion outside the
// database, so every proof here is either the right answer by position, or a refusal that prints no
// answer at all. Inside `rolledBack`, so nothing persists.
async function verifyAccountRecheck(): Promise<void> {
  const recheck = correctionNamed(ERASURE_ACCOUNT_RECHECK_NAME);
  const NO_ANSWER = /no answer, so delete no account on this run/;
  // Its timeouts, pinned from the source: the pin also fixes their ORDER (before the first read),
  // which a read-back after the run cannot show.
  {
    const src = readFileSync(new URL('../corrections/registry.ts', import.meta.url), 'utf8');
    const start = src.indexOf('const erasureAccountRecheck: Correction = {');
    const body = src.slice(start, src.indexOf('\n};\n', start));
    // A live line, not a commented-out one.
    const timeouts = body.search(/^\s*await setLocalTimeouts\(tx, /m);
    assert.ok(
      start >= 0 && timeouts >= 0 && timeouts < body.indexOf('SELECT current_database()'),
      'PRIV-3 2b-ii: the re-check sets its timeouts before its first read',
    );
  }
  await rolledBack(async (tx) => {
    const asDb = tx as unknown as Database;
    // L is live; G is hidden. Four accounts, one per answer the re-check must give.
    const L_SCOPE = householdScopeForScript(await newHousehold(tx, 'recheck-2b-l'));
    const G_SCOPE = householdScopeForScript(await newHousehold(tx, 'recheck-2b-g'));
    const ids = {
      liveInLive: 'user_verify2biiLive',
      hiddenOnly: 'user_verify2biiHidden',
      liveInHidden: 'user_verify2biiInHidden',
      none: 'user_verify2biiNone',
    };
    for (const [scope, clerkUserId] of [
      [L_SCOPE, ids.liveInLive],
      [L_SCOPE, ids.hiddenOnly],
      [G_SCOPE, ids.liveInHidden],
    ] as const) {
      await insertHouseholdMember(
        asTx(tx),
        scope,
        {
          publicId: newId(),
          clerkUserId,
          role: HOUSEHOLD_ROLE.member,
        },
        { kind: 'byHand' },
      );
    }
    await tx
      .update(schema.householdMembers)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.householdMembers.clerkUserId, ids.hiddenOnly));
    await tx
      .update(schema.households)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.households.name, 'recheck-2b-g'));
    const list = [ids.liveInLive, ids.hiddenOnly, ids.liveInHidden, ids.none].join(' ');
    const run = (env: Record<string, string | undefined>, on: Database = asDb, sink?: string[]) =>
      withEnv(
        {
          ...NO_2B_ENV,
          DATABASE_URL_UNPOOLED: REMOTE,
          [ERASE_RECHECK_ACCOUNTS_ENV]: list,
          ...env,
        },
        () => recheck.run(on, false),
        sink,
      );

    // The transaction it opens: PGlite drops the config on a savepoint, so the proof holds the entry
    // to what it passes, against the literal (comparing with the constant would be tautological).
    const configs: unknown[] = [];
    const recorded = new Proxy(asDb, {
      get(t, key, receiver) {
        const value = Reflect.get(t, key, receiver) as unknown;
        if (key !== 'transaction' || typeof value !== 'function') return value;
        return (fn: unknown, ...rest: unknown[]) => {
          configs.push(rest[0]);
          return (value as (...a: unknown[]) => Promise<unknown>).call(t, fn, ...rest);
        };
      },
    });
    const sink: string[] = [];
    const out = (await run({}, recorded, sink)).map(lineText);
    assert.deepEqual(
      configs,
      [{ isolationLevel: 'repeatable read', accessMode: 'read only' }],
      'PRIV-3 2b-ii: the re-check reads in one read-only snapshot (REPEATABLE READ READ ONLY)',
    );
    assert.deepEqual(
      out.filter((l) => l.startsWith('account ')),
      [
        'account 1 of 4: a live membership: yes',
        'account 2 of 4: a live membership: no',
        'account 3 of 4: a live membership: yes',
        'account 4 of 4: a live membership: no',
      ],
      'PRIV-3 2b-ii: the re-check answers yes for a live membership, also in a hidden household, and no otherwise',
    );
    assert.ok(
      out.some((l) => /^households not in SEED_PUBLIC_IDS: live \d+, hidden \d+$/.test(l)),
      'PRIV-3 2b-ii: the re-check prints the households note the runbook compares',
    );
    for (const text of [...out, ...sink]) {
      assert.ok(
        !/user_/.test(text) && !UUID.test(text),
        'PRIV-3 2b-ii: the re-check prints positions only, no account id and no public_id',
      );
    }

    // The wrong database, by URL or by connection: refused, no answer printed.
    // Each by its own text: PGlite's database is `postgres`, so the observed-database arm alone would
    // refuse every URL here, and a generic match could not tell the preview's flag missing.
    for (const [url, what, reason] of [
      [
        'postgres://u:p@localhost/postgres',
        'a local target',
        /does not run against a local database; no answer, so delete no account/,
      ],
      [
        PREVIEW_URL,
        'the preview',
        /the target is the preview database: this erasure runs against production only; no answer/,
      ],
      // A URL naming another database than PGlite's is a connection to the wrong one.
      // CX2: a copy of production on another host passes every check above; the pin refuses it.
      [COPY_URL, 'a copy of production on another host', /not production's pinned host.*no answer/],
      [
        `postgres://u:p@${REHEARSAL_DB_HOST}/mat_plan?sslmode=require`,
        "an observed database that is not the URL's",
        /the connected database is not the one the URL names; no answer/,
      ],
    ] as const) {
      await assert.rejects(
        run({ DATABASE_URL_UNPOOLED: url }),
        reason,
        `PRIV-3 2b-ii: the re-check refuses ${what}`,
      );
    }

    // The input: empty, and a malformed id, by position.
    await assert.rejects(
      run({ [ERASE_RECHECK_ACCOUNTS_ENV]: undefined }),
      new RegExp(
        `^CorrectionRefusal: set ${ERASE_RECHECK_ACCOUNTS_ENV} .*; no answer, so delete no account on this run$`,
      ),
      "PRIV-3 2b-ii: an empty list refuses, naming the re-check's variable, with no answer",
    );
    await assert.rejects(
      run({ [ERASE_RECHECK_ACCOUNTS_ENV]: `${ids.none} ${ids.none}` }),
      /account 2 of 2 repeats account 1; no answer, so delete no account on this run$/,
      'PRIV-3 2b-ii: a repeated id refuses by position, with no answer',
    );
    await assert.rejects(
      run({ [ERASE_RECHECK_ACCOUNTS_ENV]: `${ids.none} not-an-id` }),
      /account 2 of 2 is not a Clerk user id; no answer/,
      'PRIV-3 2b-ii: a malformed id refuses by position',
    );

    // An unmigrated database: the ledger's last row gone.
    await rolledBack(async (inner) => {
      await inner.execute(
        sql`DELETE FROM drizzle.__drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations)`,
      );
      await assert.rejects(
        run({}, inner as unknown as Database),
        NO_ANSWER,
        'PRIV-3 2b-ii: the re-check refuses a migration mismatch',
      );
    }, tx);

    // No live household outside the seed: an empty database answers "no" for every account. With
    // every membership hidden as well, it is the last-household refusal (runbook step 6's rule).
    await rolledBack(async (inner) => {
      await inner
        .update(schema.households)
        .set({ deletedAt: sql`now()` })
        .where(notInArray(schema.households.publicId, [...SEED_PUBLIC_IDS]));
      await inner.update(schema.householdMembers).set({ deletedAt: sql`now()` });
      await assert.rejects(
        run({}, inner as unknown as Database),
        /^CorrectionRefusal: households not in SEED_PUBLIC_IDS: live 0, hidden [1-9]\d*; none of the 4 account\(s\) read has a live membership row; no answer\. docs\/runbooks\.md → "Delete a household and everyone in it": step 6 says which accounts this permits deleting$/,
        'PRIV-3 2b-ii: the re-check refuses a database with no live household',
      );
    }, tx);

    // …but a live membership row, in a seed or a hidden household, is one the answer would count:
    // then no rule acts, and the refusal is the ordinary one.
    await rolledBack(async (inner) => {
      await inner
        .update(schema.households)
        .set({ deletedAt: sql`now()` })
        .where(notInArray(schema.households.publicId, [...SEED_PUBLIC_IDS]));
      await assert.rejects(
        run({}, inner as unknown as Database),
        /an account still has a live membership row; no answer, so delete no account on this run$/,
        'PRIV-3 2b-ii: with no live household, a live membership row still gives no answer',
      );
    }, tx);

    // A failing membership read binds the Clerk ids: printed, they must not be.
    await rolledBack(async (inner) => {
      await inner.execute(sql`ALTER TABLE household_members RENAME TO verify_2bii_missing`);
      const err = await run({}, inner as unknown as Database).then(
        () => assert.fail('PRIV-3 2b-ii: the re-check fails when its read fails'),
        (e: unknown) => e as Error,
      );
      const printed = [err.message, err.stack ?? '', String(err.cause ?? '')].join('\n');
      assert.match(
        err.message,
        /erasure-account-recheck failed.*: 42P01 /,
        'PRIV-3 2b-ii: the failing re-check failed in its read, not at an earlier refusal',
      );
      assert.ok(!/user_/.test(printed), 'PRIV-3 2b-ii: a failing re-check prints no account id');
      assert.match(
        err.message,
        NO_ANSWER,
        'PRIV-3 2b-ii: a failing re-check says it gave no answer, not "nothing committed"',
      );
      assert.doesNotMatch(
        err.message,
        /nothing committed/,
        'PRIV-3 2b-ii: a failing re-check says it gave no answer, not "nothing committed"',
      );
    }, tx);
  });
}

async function verifyHouseholdErasure(): Promise<void> {
  // The skeleton's timeouts, pinned from the source: the pin also fixes their ORDER (before the first
  // read), which a read-back after the run cannot show.
  const skeleton = (() => {
    const src = readFileSync(new URL('../corrections/registry.ts', import.meta.url), 'utf8');
    const start = src.indexOf('async function runHouseholdErasure(');
    const body = src.slice(start, src.indexOf('\n}\n', start));
    const split = body.indexOf('const expected = parseExpectedRows(');
    return { dry: body.slice(0, split), apply: body.slice(split) };
  })();
  for (const [mode, part] of Object.entries(skeleton)) {
    const timeouts = part.indexOf('await setLocalTimeouts(tx, ');
    assert.ok(
      timeouts >= 0 && timeouts < part.indexOf('appliedMigrations(tx)'),
      `PRIV-3 2b: the ${mode === 'dry' ? 'dry run' : 'apply'} sets its timeouts before its first read`,
    );
  }

  const erase = correctionNamed(ERASE_HOUSEHOLD_NAME);
  await rolledBack(async (tx) => {
    const asDb = tx as unknown as Database;
    const run = (
      env: Record<string, string | undefined>,
      apply: boolean,
      sink?: string[],
      on: Database = asDb,
    ) =>
      withEnv(
        { ...NO_2B_ENV, DATABASE_URL_UNPOOLED: REMOTE, ...env },
        () => erase.run(on, apply),
        sink,
      );
    const texts = async (p: ReturnType<typeof run>) => (await p).map(lineText);

    // H: a kid, a live member and a member removed from H who is live in K.
    const hPublicId = newId();
    const [hRow] = await tx
      .insert(schema.households)
      .values({ publicId: hPublicId, name: 'erase-2b-h' })
      .returning({ id: schema.households.id });
    const H_SCOPE = householdScopeForScript(hRow.id);
    await mkKid(tx, hRow.id, 'erase-2b-kid');
    const K_SCOPE = householdScopeForScript(await newHousehold(tx, 'erase-2b-k'));
    await insertHouseholdMember(
      asTx(tx),
      H_SCOPE,
      {
        publicId: newId(),
        clerkUserId: 'user_verify2bLive',
        role: HOUSEHOLD_ROLE.owner,
      },
      { kind: 'byHand' },
    );
    await insertHouseholdMember(
      asTx(tx),
      H_SCOPE,
      {
        publicId: newId(),
        clerkUserId: 'user_verify2bMoved',
        role: HOUSEHOLD_ROLE.member,
      },
      { kind: 'byHand' },
    );
    await tx
      .update(schema.householdMembers)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.householdMembers.clerkUserId, 'user_verify2bMoved'));
    await insertHouseholdMember(
      asTx(tx),
      K_SCOPE,
      {
        publicId: newId(),
        clerkUserId: 'user_verify2bMoved',
        role: HOUSEHOLD_ROLE.member,
      },
      { kind: 'byHand' },
    );
    const target = { [ERASURE_TARGET_ENV.household]: hPublicId };

    // The input: unset, malformed, and two targets refuse, echoing nothing.
    for (const [what, env, why] of [
      ['an unset target', {}, /ERASE_HOUSEHOLD_PUBLIC_ID is not set/],
      [
        'a braced id',
        { [ERASURE_TARGET_ENV.household]: `{${hPublicId}}` },
        /is not a household id/,
      ],
      [
        'an athlete target beside it',
        { ...target, [ERASURE_TARGET_ENV.athlete]: newId() },
        /one target per sitting/,
      ],
    ] as const) {
      await assert.rejects(run(env, false), why, `PRIV-3 2b: erase-household refuses ${what}`);
    }

    // A local target refuses before connecting, in both modes.
    for (const apply of [false, true]) {
      await assert.rejects(
        run({ ...target, DATABASE_URL_UNPOOLED: 'postgres://u:p@localhost/postgres' }, apply),
        /does not run against a local database/,
        `PRIV-3 2b: erase-household refuses a local target (apply: ${apply})`,
      );
    }

    // The preview: the dry run runs and prints its accounts as counts only; --apply refuses it.
    const previewDry = await texts(run({ ...target, DATABASE_URL_UNPOOLED: PREVIEW_URL }, false));
    assert.ok(
      previewDry.some((l) => /^total: \d+ row\(s\)$/.test(l)),
      'PRIV-3 2b: a dry run against the preview runs',
    );
    assert.ok(
      previewDry.some((l) => l.startsWith('sign-in accounts: 2 (here: live 1, hidden 1')) &&
        !previewDry.some((l) => /user_/.test(l) || l === PERSONAL_HEADING),
      'PRIV-3 2b: against the preview the PERSONAL block prints counts only, no user_ id',
    );
    await assert.rejects(
      run({ ...target, DATABASE_URL_UNPOOLED: PREVIEW_URL, [EXPECT_ERASED_ROWS]: '1' }, true),
      /preview database: --apply does not run against the preview/,
      'PRIV-3 2b: --apply refuses a target URL that names the preview',
    );
    // CX2: a copy of production on another host keeps every name; --apply refuses it, its dry run reads
    // and says so, yes or no only.
    assert.ok(
      (await texts(run({ ...target, DATABASE_URL_UNPOOLED: COPY_URL }, false))).some((l) =>
        l.startsWith(
          `${PRODUCTION_PIN_PREFIX}no, so --apply refuses this target: the target host is not`,
        ),
      ),
      'PRIV-3 CX2: a dry run against a copy of production on another host says the pin does not match',
    );
    // Row 62 (mutation 848): the copy keeps production's accounts, so the ids are not printed there.
    const copyDry = await texts(run({ ...target, DATABASE_URL_UNPOOLED: COPY_URL }, false));
    assert.ok(
      copyDry.some((l) => l.startsWith('sign-in accounts: 2 (here: live 1, hidden 1')) &&
        !copyDry.some((l) => /user_/.test(l) || l === PERSONAL_HEADING),
      'PRIV-3 3b-ii: a dry run against a copy of production on another host prints the accounts as counts only, no PERSONAL block (idsPrintable)',
    );
    assert.ok(
      (await texts(run(target, false))).includes(`${PRODUCTION_PIN_PREFIX}yes`),
      'PRIV-3 CX2: a dry run against the pinned host says the pin matches',
    );
    await assert.rejects(
      run({ ...target, DATABASE_URL_UNPOOLED: COPY_URL, [EXPECT_ERASED_ROWS]: '1' }, true),
      /not production's pinned host/,
      'PRIV-3 CX2: --apply refuses a copy of production on another host',
    );

    // The seed refusal reads stored ids: the seeded household, and a non-seed household holding a
    // LIVE seed profile, refuse; once that profile is hidden, the dry run runs.
    await assert.rejects(
      run({ [ERASURE_TARGET_ENV.household]: SEED_HOUSEHOLD_PUBLIC_ID }, false),
      /a seed household or seed profile is not erased here/,
      'PRIV-3 2b: erase-household refuses the seeded household',
    );
    await rolledBack(async (inner) => {
      await inner
        .update(schema.profiles)
        .set({ householdId: hRow.id })
        .where(eq(schema.profiles.publicId, SEED_PROFILE_2_PUBLIC_ID));
      const innerDb = inner as unknown as Database;
      await assert.rejects(
        run(target, false, undefined, innerDb),
        /a seed household or seed profile is not erased here/,
        'PRIV-3 2b: a household holding a live seed profile refuses',
      );
      const kept = await graphCounts(inner);
      await assert.rejects(
        run({ ...target, [EXPECT_ERASED_ROWS]: '1' }, true, undefined, innerDb),
        /a seed household or seed profile is not erased here/,
        'PRIV-3 2b: --apply refuses a household holding a live seed profile',
      );
      assert.deepEqual(await graphCounts(inner), kept, 'PRIV-3 2b: …and erases nothing');
      await inner
        .update(schema.profiles)
        .set({ deletedAt: sql`now()` })
        .where(eq(schema.profiles.publicId, SEED_PROFILE_2_PUBLIC_ID));
      await run(target, false, undefined, innerDb);
    }, tx);

    // The migration check: a ledger ahead of or behind this checkout's journal is a note on the dry
    // run and a refusal under --apply, with every table unchanged.
    for (const [what, why, plant] of [
      [
        'a later migration in the ledger',
        /the database is ahead of this checkout: fetch main/i,
        (inner: VerifyTx) =>
          inner.execute(
            sql`INSERT INTO drizzle.__drizzle_migrations (hash, created_at) SELECT 'verify-2b', max(created_at) + 1 FROM drizzle.__drizzle_migrations`,
          ),
      ],
      [
        'the last migration missing from the ledger',
        /this checkout has a migration the database has not applied: wait for migrate\.yml/i,
        (inner: VerifyTx) =>
          inner.execute(
            sql`DELETE FROM drizzle.__drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations)`,
          ),
      ],
    ] as const) {
      await rolledBack(async (inner) => {
        await plant(inner);
        const innerDb = inner as unknown as Database;
        const dry = await texts(run(target, false, undefined, innerDb));
        assert.ok(
          dry.some((l) => l.startsWith('migration check: the database has ') && why.test(l)),
          `PRIV-3 2b: the dry run notes ${what}`,
        );
        const total = Number(
          /total: (\d+)/.exec(dry.find((l) => l.startsWith('total: ')) ?? '')?.[1],
        );
        const kept = await graphCounts(inner);
        await assert.rejects(
          run({ ...target, [EXPECT_ERASED_ROWS]: String(total) }, true, undefined, innerDb),
          why,
          `PRIV-3 2b: --apply refuses ${what}`,
        );
        assert.deepEqual(
          await graphCounts(inner),
          kept,
          `PRIV-3 2b: …and erases nothing (${what})`,
        );
      }, tx);
    }

    // The dry run: counts, the PERSONAL block with both marks, the total, and nothing written.
    const before = await graphCounts(tx);
    const dryOut: string[] = [];
    const dry = await texts(run(target, false, dryOut));
    assert.deepEqual(await graphCounts(tx), before, 'PRIV-3 2b: the dry run writes nothing');
    const total = Number(/total: (\d+)/.exec(dry.find((l) => l.startsWith('total: ')) ?? '')?.[1]);
    assert.ok(total > 0, 'PRIV-3 2b: the dry run finds the household and prints its total');
    const personal = (lines: readonly string[]) => {
      const at = lines.indexOf(PERSONAL_HEADING);
      return at < 0 ? [] : lines.slice(at + 1).filter((l) => l.startsWith('  user_'));
    };
    assert.deepEqual(
      personal(dry),
      [
        '  user_verify2bLive  here: live  elsewhere: no',
        '  user_verify2bMoved  here: hidden  elsewhere: yes',
      ],
      'PRIV-3 2b: the dry run prints each account once, under PERSONAL, with both marks',
    );
    assert.ok(
      !dry.some((l) => l.startsWith('migration check: ')),
      'PRIV-3 2b: on a migrated database the dry run prints no migration note',
    );

    // --apply: bare, or with another total, refuses; every table unchanged.
    await assert.rejects(
      run(target, true),
      /needs EXPECT_ERASED_ROWS/,
      'PRIV-3 2b: a bare --apply refuses',
    );
    await assert.rejects(
      run({ ...target, [EXPECT_ERASED_ROWS]: String(total + 1) }, true),
      /rolled back, nothing erased/,
      'PRIV-3 2b: --apply with another total refuses',
    );
    assert.deepEqual(await graphCounts(tx), before, 'PRIV-3 2b: …and erases nothing');

    // The global catalog compare: a trigger that deletes one global join row as the household row
    // goes makes --apply refuse and roll back, for each of the two join tables.
    for (const [table, key] of [
      ['movement_muscles', 'movementMuscles'],
      ['movement_equipment', 'movementEquipment'],
    ] as const) {
      await rolledBack(async (inner) => {
        const t = sql.identifier(table);
        const fn = sql.identifier(`verify_2b_shrink_${table}`);
        const [victim] = rowsOf<{ id: number }>(
          await inner.execute(
            sql`SELECT j.id AS id FROM ${t} j JOIN movements m ON m.id = j.movement_id WHERE m.household_id IS NULL ORDER BY j.id LIMIT 1`,
          ),
        );
        assert.ok(victim, `PRIV-3 2b: the verify database holds a global ${table} row`);
        await inner.execute(
          sql`CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN DELETE FROM ${t} WHERE id = (SELECT j.id FROM ${t} j JOIN movements m ON m.id = j.movement_id WHERE m.household_id IS NULL ORDER BY j.id LIMIT 1); RETURN OLD; END $$`,
        );
        await inner.execute(
          sql`CREATE TRIGGER ${fn} AFTER DELETE ON households FOR EACH ROW EXECUTE FUNCTION ${fn}()`,
        );
        const innerDb = inner as unknown as Database;
        await assert.rejects(
          run({ ...target, [EXPECT_ERASED_ROWS]: String(total) }, true, undefined, innerDb),
          new RegExp(`removed global catalog rows \\(${key}\\); rolled back, nothing erased`),
          `PRIV-3 2b: --apply refuses when a global catalog row disappears (${table})`,
        );
        const [still] = rowsOf<{ n: number }>(
          await inner.execute(
            sql`SELECT count(*)::int AS n FROM ${schema.households} WHERE public_id = ${hPublicId}`,
          ),
        );
        assert.equal(still?.n, 1, `PRIV-3 2b: …and the household is still there (${table})`);
      }, tx);
    }

    // A checkout ahead of the database: with a ledger mismatch on record, a graph table the database
    // lacks (renamed here) fails the dry run's count, and the operator sees the migration note with
    // the redacted SQLSTATE, not a bare failure.
    await rolledBack(async (inner) => {
      await inner.execute(
        sql`DELETE FROM drizzle.__drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations)`,
      );
      const leaf = sql.identifier(graphTableName(HOUSEHOLD_GRAPH[0].table));
      await inner.execute(sql`ALTER TABLE ${leaf} RENAME TO verify_2b_missing`);
      await assert.rejects(
        run(target, false, undefined, inner as unknown as Database),
        /migration check: the database has .*erase-household failed \(nothing committed.*\): 42P01 /s,
        'PRIV-3 2b: a dry run on a database behind its checkout reports the migration note and the SQLSTATE',
      );
    }, tx);

    // A migration that commits while the erasure runs: a trigger adds a ledger row as the household
    // row goes, after the first read, so only the re-read after the core can see it.
    await rolledBack(async (inner) => {
      await inner.execute(
        sql`CREATE FUNCTION verify_2b_migrate() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO drizzle.__drizzle_migrations (hash, created_at) SELECT 'verify-2b-during', max(created_at) + 1 FROM drizzle.__drizzle_migrations; RETURN OLD; END $$`,
      );
      await inner.execute(
        sql`CREATE TRIGGER verify_2b_migrate AFTER DELETE ON households FOR EACH ROW EXECUTE FUNCTION verify_2b_migrate()`,
      );
      await assert.rejects(
        run(
          { ...target, [EXPECT_ERASED_ROWS]: String(total) },
          true,
          undefined,
          inner as unknown as Database,
        ),
        /a migration was applied during the erasure: rolled back, nothing erased/,
        'PRIV-3 2b: --apply refuses when a migration commits during the erasure',
      );
      const [still] = rowsOf<{ n: number }>(
        await inner.execute(
          sql`SELECT count(*)::int AS n FROM ${schema.households} WHERE public_id = ${hPublicId}`,
        ),
      );
      assert.equal(still?.n, 1, 'PRIV-3 2b: …and the household is still there (migration)');
    }, tx);

    // A database error inside the erasure reaches the operator as a SQLSTATE and a constraint name
    // only: a trigger raises with a member's Clerk id in its message as the memberships go.
    await rolledBack(async (inner) => {
      await inner.execute(
        sql`CREATE FUNCTION verify_2b_raise() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'verify %', OLD.clerk_user_id; END $$`,
      );
      await inner.execute(
        sql`CREATE TRIGGER verify_2b_raise BEFORE DELETE ON household_members FOR EACH ROW EXECUTE FUNCTION verify_2b_raise()`,
      );
      const failure = await run(
        { ...target, [EXPECT_ERASED_ROWS]: String(total) },
        true,
        undefined,
        inner as unknown as Database,
      ).then(
        () => null,
        (err: unknown) => err,
      );
      assert.ok(
        failure instanceof Error &&
          // P0001 is RAISE EXCEPTION's own code: the planted error, not an earlier one, was redacted.
          /^erase-household failed \(nothing committed[^)]*\): P0001\b/.test(failure.message),
        'PRIV-3 2b: a database error inside the erasure prints only its code and constraint',
      );
      const shown = [failure.message, failure.stack ?? '', String(failure.cause ?? '')].join('\n');
      assert.ok(
        !/user_/.test(shown) && !UUID.test(shown),
        'PRIV-3 2b: …its message, stack and cause hold no account id and no public_id',
      );
    }, tx);

    // The erasure: the household is gone, K untouched, and only the PERSONAL block names an account.
    const kMembers = await tx
      .select({ id: schema.householdMembers.id })
      .from(schema.householdMembers)
      .where(householdMemberInHousehold(K_SCOPE));
    const appliedOut: string[] = [];
    const applied = await texts(
      run({ ...target, [EXPECT_ERASED_ROWS]: String(total) }, true, appliedOut),
    );
    const [left] = rowsOf<{ n: number }>(
      await tx.execute(
        sql`SELECT count(*)::int AS n FROM households WHERE public_id = ${hPublicId}`,
      ),
    );
    assert.equal(left?.n, 0, 'PRIV-3 2b: --apply erases the household');
    assert.ok(
      applied.some(
        (l) =>
          l ===
          `✓ erased ${dry.filter((x) => x.startsWith('would erase ')).length} table(s), ${total} row(s).`,
      ),
      "PRIV-3 2b: --apply erases exactly the dry run's total",
    );
    assert.ok(
      applied.includes(`${PRODUCTION_PIN_PREFIX}yes`),
      'PRIV-3 CX2: --apply prints the pin line the ledger records',
    );
    assert.deepEqual(
      personal(applied),
      [
        '  user_verify2bLive  here: live  elsewhere: no',
        '  user_verify2bMoved  here: hidden  elsewhere: yes',
      ],
      'PRIV-3 2b: --apply prints the PERSONAL block again, both marks',
    );
    assert.ok(
      applied.some((l) => /^restore point: .+ LSN [0-9A-F]+\/[0-9A-F]+$/.test(l)),
      'PRIV-3 2b: --apply prints the restore point',
    );
    assert.equal(
      (
        await tx
          .select({ id: schema.householdMembers.id })
          .from(schema.householdMembers)
          .where(householdMemberInHousehold(K_SCOPE))
      ).length,
      kMembers.length,
      "PRIV-3 2b: another household's membership of a removed member is untouched",
    );
    const again = await texts(run(target, false));
    // Counted, not matched against a set: a second copy of a PERSONAL line elsewhere must fail too.
    const withId = (lines: readonly string[]) => lines.filter((l) => /user_/.test(l));
    for (const out of [previewDry, dry, applied, again]) {
      assert.deepEqual(
        withId(out),
        personal(out),
        'PRIV-3 2b: an account id is printed only in the PERSONAL block, once per account',
      );
    }
    assert.deepEqual(
      withId([...dryOut, ...appliedOut]),
      [],
      'PRIV-3 2b: no account id reaches the console',
    );
    for (const line of [...previewDry, ...dry, ...dryOut, ...applied, ...appliedOut, ...again]) {
      assert.ok(!UUID.test(line), `PRIV-3 2b: no public_id is printed: ${line.slice(0, 40)}`);
    }

    // Once the household is gone: a dry run says NOT FOUND and prints the households note; --apply
    // refuses.
    assert.ok(
      again.some((l) => l.startsWith('NOT FOUND: no household has that id')) &&
        again.includes(`${PRODUCTION_PIN_PREFIX}yes`) &&
        again.some((l) => l.startsWith('households not in SEED_PUBLIC_IDS: ')),
      'PRIV-3 2b: a dry run after the erasure says NOT FOUND, with the pin line and the households note',
    );
    await assert.rejects(
      run({ ...target, [EXPECT_ERASED_ROWS]: '0' }, true),
      /the household is not here/,
      'PRIV-3 2b: --apply after the erasure refuses',
    );
  });
  console.log(
    '✓ PRIV-3 2b-i: erase-household refuses what it cannot recognise, reads the preview only to count, and prints accounts under PERSONAL only',
  );
}

// ── PRIV-3 3-ii: the standing athlete erasure, `erase-athlete` ───────────────────────────────────
//
// Inside `rolledBack`, so nothing here persists. The skeleton's own proofs are R0's and 2b's above;
// these hold what `erase-athlete` adds (plan → "Refresh · PR 3", R3-3 to R3-8): two ids, the
// requester and seed gates, two NOT FOUND texts, the restated id tail and programs digest, and what it
// prints. Its household is A, the seed household: the athlete is app-added, so the seed gate over the
// target profile's id passes it (R3-6), and P6's fixture (`athleteFamily`) gives known rows.

/** Both restatements present, so an --apply reaches the check a case is about (correctness 2). */
const PRESENT_RESTATEMENTS = {
  [EXPECT_ATHLETE_ID_TAIL]: 'abcd1234',
  [EXPECT_ATHLETE_BLOCKS]: 'none',
} as const;

const NO_3II_ENV = {
  ...NO_2B_ENV,
  [ERASE_REQUESTER_ENV]: undefined,
  [EXPECT_ATHLETE_ID_TAIL]: undefined,
  [EXPECT_ATHLETE_BLOCKS]: undefined,
} as const;

/** The athletes' names here: each must print under `COMPARE_HEADING` on a production dry run only. */
const ENTRY_NAMES = { p: 'Erase3iiProbe', s: 'Erase3iiSibling', k: 'Erase3iiOther' } as const;

/**
 * An entry's output in its three parts (PV1, PV2): the two lines under `COMPARE_HEADING`, the lines
 * under `BLOCKS_HEADING` up to the digest, and everything else.
 */
function athleteOutputParts(lines: readonly string[]) {
  const c = lines.indexOf(COMPARE_HEADING);
  const b = lines.indexOf(BLOCKS_HEADING);
  const d = lines.findIndex((l) => l.startsWith('programs digest: '));
  const inCompare = (i: number) => c >= 0 && i > c && i <= c + 2;
  const inBlocks = (i: number) => b >= 0 && i > b && i < d;
  return {
    compare: c < 0 ? null : lines.slice(c + 1, c + 3),
    blocks: b < 0 ? null : lines.slice(b + 1, d),
    rest: lines.filter((_, i) => !inCompare(i) && !inBlocks(i)),
  };
}

async function profilePublicIdOf(tx: VerifyTx, profileId: number): Promise<string> {
  return (await grainOf(tx, profileId)).profilePublicId;
}

async function verifyAthleteEntry({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  const erase = correctionNamed(ERASE_ATHLETE_NAME);
  /** Every output and refusal text below, with whether a compare block may print in it (PV1, PV2). */
  const seen: { what: string; lines: string[]; compare: boolean }[] = [];
  /** Every fixture athlete's id tail: its VALUE must not print outside a compare block (Codex 4). */
  const tails = new Set<string>();
  const tailOf = (publicId: string) => {
    const tail = publicId.slice(-ATHLETE_ID_TAIL_LENGTH);
    tails.add(tail);
    return tail;
  };
  const settle = (p: Promise<string[]>) =>
    p.then(
      (lines) => ({ lines, error: undefined as unknown }),
      (error: unknown) => ({ lines: [] as string[], error }),
    );

  /** One family per case: P on the shared program and one only P is on; S on the shared one. */
  const family = async (tx: VerifyTx) => {
    const f = await athleteFamily(tx, A_SCOPE);
    const P = await f.athlete(ENTRY_NAMES.p, [f.sharedBlock, f.onlyP]);
    const S = await f.athlete(ENTRY_NAMES.s, [f.sharedBlock]);
    const [{ publicId: aPublicId }] = await tx
      .select({ publicId: schema.households.publicId })
      .from(schema.households)
      .where(householdRowIs(A_SCOPE));
    const pPublicId = await profilePublicIdOf(tx, P.id);
    tailOf(pPublicId);
    tailOf(await profilePublicIdOf(tx, S.id));
    const asDb = tx as unknown as Database;
    /** The entry, as the runbook runs it: production's host, the two ids, `owner`. */
    const run = async (
      env: Record<string, string | undefined>,
      apply: boolean,
      on: Database = asDb,
    ): Promise<string[]> => {
      const sink: string[] = [];
      const vars = {
        ...NO_3II_ENV,
        DATABASE_URL_UNPOOLED: REMOTE,
        [ERASURE_TARGET_ENV.household]: aPublicId,
        [ERASURE_TARGET_ENV.athlete]: pPublicId,
        [ERASE_REQUESTER_ENV]: HOUSEHOLD_ROLE.owner,
        ...env,
      };
      const what = `${apply ? '--apply' : 'dry run'} ${JSON.stringify(Object.keys(env))}`;
      const out = await settle(
        withEnv(vars, async () => (await erase.run(on, apply)).map(lineText), sink),
      );
      // A dry run against production's host, once found, is the one place a compare block may print.
      const found = !out.lines.some((l) => l.startsWith('NOT FOUND: '));
      const production = vars.DATABASE_URL_UNPOOLED === REMOTE;
      seen.push({ what, lines: out.lines, compare: !apply && production && found });
      seen.push({ what: `${what} console`, lines: sink, compare: false });
      if (out.error !== undefined) {
        const e = out.error as Error;
        seen.push({
          what: `${what} refusal`,
          lines: [String(e.message), String(e.cause ?? '')],
          compare: false,
        });
        throw out.error;
      }
      return out.lines;
    };
    /** The operator's two steps (R3-10): a dry run, then --apply restating what it printed. */
    const twoSteps = async (env: Record<string, string | undefined> = {}, on: Database = asDb) => {
      const dry = await settle(run(env, false, on));
      const value = (prefix: string) =>
        dry.lines.find((l) => l.startsWith(prefix))?.slice(prefix.length) ?? '';
      const restated = {
        [EXPECT_ERASED_ROWS]: value('total: ').replace(/ row\(s\)$/, ''),
        [EXPECT_ATHLETE_ID_TAIL]: value('  id ends: '),
        [EXPECT_ATHLETE_BLOCKS]: value('programs digest: '),
      };
      const applied = await settle(run({ ...env, ...restated }, true, on));
      const threw = `dry run: ${messageOf(dry.error)}; --apply: ${messageOf(applied.error)}`;
      return { dry: dry.lines, applied, restated, threw };
    };
    return { f, P, S, aPublicId, pPublicId, run, twoSteps, asDb };
  };
  const refuses = async (p: Promise<unknown>, re: RegExp, what: string) => {
    const err = await thrownBy(() => p);
    assert.ok(
      err instanceof Error && re.test(err.message),
      `PRIV-3 3-ii: ${what} (got: ${err === undefined ? 'no refusal' : messageOf(err)})`,
    );
  };

  // ── 1 · Through --apply: P erased; the sibling, A's programs, A and B as they were (D1) ─────────
  // First (DS3): mutation 819 passes the household grain, which no grain refusal can catch.
  await rolledBack(async (tx) => {
    const { f, P, S, pPublicId, twoSteps, run } = await family(tx);
    const pIds = await athleteIds(tx, P.id);
    const siblingBefore = await athleteRowTexts(tx, S.id);
    const aBefore = await idsByTable(tx, A_SCOPE);
    const bBefore = await idsByTable(tx, B_SCOPE);
    const onlyP = await f.publicIdOf(f.onlyP);
    const steps = await twoSteps();
    assert.equal(
      steps.applied.error,
      undefined,
      `PRIV-3 3-ii: erase-athlete erases athlete P through a dry run and --apply (${steps.threw})`,
    );
    assert.deepEqual(
      await athleteRowTexts(tx, S.id),
      siblingBefore,
      "PRIV-3 3-ii: erase-athlete leaves the sibling's rows exactly as they were",
    );
    assert.deepEqual(
      countsOf(await athleteIds(tx, P.id)),
      Object.fromEntries(ATHLETE_GRAPH_TABLES.map((t) => [t, 0])),
      'PRIV-3 3-ii: after erase-athlete P has no row in any athlete-grain table',
    );
    const aAfter = await idsByTable(tx, A_SCOPE);
    for (const t of GRAPH_NAMES) {
      const gone = new Set(pIds[t] ?? []);
      assert.deepEqual(
        aAfter[t],
        aBefore[t].filter((id) => !gone.has(id)),
        `PRIV-3 3-ii: erase-athlete takes exactly P's rows from household A's ${t} (its programs and the household stay)`,
      );
    }
    assert.deepEqual(
      await idsByTable(tx, B_SCOPE),
      bBefore,
      "PRIV-3 3-ii: erase-athlete leaves household B's rows unchanged",
    );

    // What it printed. The dry run: the kind, the compare block, the programs block and digest.
    const known = f.known(2);
    const total = Object.values(known).reduce((a, n) => a + n, 0);
    const digest = blocksDigest([onlyP]);
    const tail = pPublicId.slice(-ATHLETE_ID_TAIL_LENGTH);
    assert.deepEqual(
      steps.restated,
      {
        [EXPECT_ERASED_ROWS]: String(total),
        [EXPECT_ATHLETE_ID_TAIL]: tail,
        [EXPECT_ATHLETE_BLOCKS]: digest,
      },
      "PRIV-3 3-ii: the dry run prints P's known total, P's id tail and the digest of the program only P was on",
    );
    const dry = athleteOutputParts(steps.dry);
    assert.ok(
      steps.dry.includes(`kind: ${PROFILE_KIND.kid}`),
      "PRIV-3 3-ii: the dry run prints the athlete's kind (V4)",
    );
    assert.deepEqual(
      dry.compare,
      [`  name: ${ENTRY_NAMES.p}`, `  id ends: ${tail}`],
      'PRIV-3 3-ii: the dry run prints the name and the id tail under COMPARE_HEADING (D6, PV1)',
    );
    assert.deepEqual(
      dry.blocks,
      [`  ${onlyP}${REMOVABLE_MARK}yes`],
      'PRIV-3 3-ii: under BLOCKS_HEADING, the public_id of the program only P was on, marked removable (3b-ii), and nothing else: no name, no internal id (PV2)',
    );
    assert.ok(
      steps.dry.includes(ATHLETE_RUNBOOK_BEFORE) && !steps.dry.includes(PERSONAL_HEADING),
      "PRIV-3 3-ii: the dry run points at the runbook's before-apply steps and prints no PERSONAL block",
    );
    const owner = `${REQUESTER_PREFIX}${HOUSEHOLD_ROLE.owner}`;
    assert.ok(
      steps.dry.includes(owner) && steps.applied.lines.includes(owner),
      'PRIV-3 3-ii: the dry run and --apply each print who asked (security 4)',
    );
    assert.ok(
      steps.dry.some((l) =>
        l.endsWith(`re-run with ${athleteApplyHint(total, [onlyP], { printIds: true })}.`),
      ),
      "PRIV-3 3-ii: the dry run's summary names the total, the digest and the id tail --apply restates (correctness 4)",
    );
    // --apply: the kind and the digest; no name, no tail, no programs block.
    const applied = steps.applied.lines;
    const applyParts = athleteOutputParts(applied);
    assert.ok(
      applied.includes(`kind: ${PROFILE_KIND.kid}`) &&
        applied.includes(`programs digest: ${digest}`) &&
        applyParts.compare === null &&
        applyParts.blocks === null,
      'PRIV-3 3-ii: --apply prints the kind and the digest, and no compare or programs block',
    );
    assert.ok(
      applied.includes(`✓ erased ${ATHLETE_GRAPH_TABLES.length} table(s), ${total} row(s).`) &&
        applied.some((l) => /^restore point: .+ LSN [0-9A-F]+\/[0-9A-F]+$/.test(l)) &&
        applied.includes(`${PRODUCTION_PIN_PREFIX}yes`) &&
        applied.includes(ATHLETE_RUNBOOK_AFTER),
      "PRIV-3 3-ii: --apply erases the dry run's total and prints the restore point, the pin and the after-apply pointer",
    );
    // The reconciliation the runbook's 4b and step 5 read (Codex 3): NOT FOUND, and in no household.
    const after = await run({}, false);
    assert.ok(
      after.includes(NOT_FOUND.athlete) && after.includes(lineText(elsewhereLine(false))),
      'PRIV-3 3-ii: a dry run after the commit says NOT FOUND for the athlete, and elsewhere: no',
    );
  });

  // ── 2 · A hidden, non-seed athlete is erased (CX7) ───────────────────────────────────────────────
  await rolledBack(async (tx) => {
    const { P, twoSteps } = await family(tx);
    await tx
      .update(schema.profiles)
      .set({ deletedAt: new Date() })
      .where(eq(schema.profiles.id, P.id));
    const planted = await athleteIds(tx, P.id);
    const steps = await twoSteps();
    assert.equal(
      steps.applied.error,
      undefined,
      `PRIV-3 3-ii: erase-athlete erases a hidden, non-seed athlete (CX7) (${steps.threw})`,
    );
    assert.equal(
      await stillThere(tx, new Map(Object.entries(planted))),
      0,
      'PRIV-3 3-ii: every row of the hidden athlete is gone, by raw id (CX7)',
    );
  });

  // ── 3 · Two NOT FOUND texts, no id: the dry run notes which missed and exits; --apply refuses ────
  await rolledBack(async (tx) => {
    const { f, run, aPublicId } = await family(tx);
    const kBlock = await mkTemplateBlock(f.exec, B_SCOPE, 'priv-3-3ii-not-found-k');
    const kHousehold = await householdOf(tx, kBlock);
    const kAthlete = await profilePublicIdOf(tx, await mkKid(tx, kHousehold, ENTRY_NAMES.k));
    tailOf(kAthlete);
    const [{ publicId: kPublicId }] = await tx
      .select({ publicId: schema.households.publicId })
      .from(schema.households)
      .where(eq(schema.households.id, kHousehold));
    const before = await graphCounts(tx);
    // `elsewhere`: whether the athlete id is in any household (Codex 3); `null`, no such line.
    for (const [what, env, missing, elsewhere] of [
      [
        "another household's athlete under H's id",
        { [ERASURE_TARGET_ENV.athlete]: kAthlete },
        'athlete',
        true,
      ],
      [
        "H's athlete under another household's id",
        { [ERASURE_TARGET_ENV.household]: kPublicId },
        'athlete',
        true,
      ],
      ['an unknown athlete id', { [ERASURE_TARGET_ENV.athlete]: newId() }, 'athlete', false],
      ['an unknown household id', { [ERASURE_TARGET_ENV.household]: newId() }, 'household', null],
    ] as const) {
      const dry = await settle(run(env, false));
      assert.ok(
        dry.lines.includes(NOT_FOUND[missing]) &&
          !dry.lines.includes(NOT_FOUND[missing === 'athlete' ? 'household' : 'athlete']) &&
          dry.lines.includes(`${PRODUCTION_PIN_PREFIX}yes`),
        `PRIV-3 3-ii: a dry run with ${what} says NOT FOUND for the ${missing}, the other text never (got: ${dry.error === undefined ? 'no NOT FOUND line' : messageOf(dry.error)})`,
      );
      const elsewhereLines = dry.lines.filter((l) =>
        [true, false].some((e) => l === lineText(elsewhereLine(e))),
      );
      assert.deepEqual(
        elsewhereLines,
        elsewhere === null ? [] : [lineText(elsewhereLine(elsewhere))],
        `PRIV-3 3-ii: a dry run with ${what} says elsewhere: ${elsewhere === null ? '(no line)' : elsewhere ? 'yes' : 'no'} (Codex 3)`,
      );
      await refuses(
        run(
          {
            ...env,
            [EXPECT_ERASED_ROWS]: '1',
            [EXPECT_ATHLETE_ID_TAIL]: kAthlete.slice(-ATHLETE_ID_TAIL_LENGTH),
            [EXPECT_ATHLETE_BLOCKS]: 'none',
          },
          true,
        ),
        missing === 'athlete'
          ? /^athlete not in this household: already erased, moved, or never here; nothing erased$/
          : /^the household is not here: already erased, or never here; nothing erased$/,
        `--apply with ${what} refuses as not found`,
      );
    }
    assert.deepEqual(await graphCounts(tx), before, 'PRIV-3 3-ii: NOT FOUND erases nothing');
    assert.notEqual(kPublicId, aPublicId, 'PRIV-3 3-ii: the NOT FOUND cases use two households');
    assert.ok(
      tails.has(kAthlete.slice(-ATHLETE_ID_TAIL_LENGTH)),
      "PRIV-3 3-ii: the privacy check knows K's tail, the athlete these runs are given",
    );
  });

  // ── 4 · Each variable missing or malformed refuses, naming the variable, never the value ────────
  await rolledBack(async (tx) => {
    const { pPublicId, run } = await family(tx);
    for (const [variable, why] of [
      [ERASURE_TARGET_ENV.household, /is not a household id/],
      [ERASURE_TARGET_ENV.athlete, /is not a profile id/],
    ] as const) {
      for (const apply of [false, true]) {
        await refuses(
          run({ [variable]: undefined }, apply),
          new RegExp(`^${variable} is not set: read it with read -rs`),
          `erase-athlete refuses ${variable} unset (${apply ? '--apply' : 'dry run'})`,
        );
        await refuses(
          run({ [variable]: `{${pPublicId}}` }, apply),
          new RegExp(`^${variable} ${why.source}`),
          `erase-athlete refuses ${variable} malformed (${apply ? '--apply' : 'dry run'})`,
        );
      }
    }
    for (const value of [undefined, HOUSEHOLD_ROLE.member, PROFILE_KIND.kid]) {
      await refuses(
        run({ [ERASE_REQUESTER_ENV]: value }, false),
        new RegExp(`^${ERASE_REQUESTER_ENV} must be owner or adult`),
        `erase-athlete refuses ${ERASE_REQUESTER_ENV}=${value ?? '(unset)'}`,
      );
    }
    // Correctness 2: a missing tail or digest refuses before the entry touches the database.
    const untouched = new Proxy(
      {},
      {
        get() {
          throw new Error('PRIV-3 3-ii: the entry reached the database');
        },
      },
    ) as unknown as Database;
    const restated = PRESENT_RESTATEMENTS;
    for (const variable of [EXPECT_ATHLETE_ID_TAIL, EXPECT_ATHLETE_BLOCKS]) {
      await refuses(
        run({ ...restated, [EXPECT_ERASED_ROWS]: '1', [variable]: undefined }, true, untouched),
        new RegExp(`^--apply needs ${variable}, .*; nothing erased$`),
        `erase-athlete --apply refuses without ${variable}, before it connects`,
      );
    }
    await refuses(
      run(restated, true),
      new RegExp(`needs ${EXPECT_ERASED_ROWS}`),
      `erase-athlete --apply refuses without ${EXPECT_ERASED_ROWS}`,
    );
  });

  // ── 5 · The requester: `adult` refuses on a child profile, in both modes (R3-5, V4) ────────────
  await rolledBack(async (tx) => {
    const { P, twoSteps, run } = await family(tx);
    const before = await graphCounts(tx);
    const adult = { [ERASE_REQUESTER_ENV]: PROFILE_KIND.adult };
    for (const apply of [false, true]) {
      await refuses(
        run({ ...adult, ...PRESENT_RESTATEMENTS, [EXPECT_ERASED_ROWS]: '1' }, apply),
        /^ERASE_REQUESTER is adult but this profile is not an adult's: stop and take it to the maintainer; never re-run it as owner; nothing erased$/,
        `erase-athlete refuses ${ERASE_REQUESTER_ENV}=adult on a child profile (${apply ? '--apply' : 'dry run'})`,
      );
    }
    assert.deepEqual(
      await graphCounts(tx),
      before,
      'PRIV-3 3-ii: a requester refusal erases nothing',
    );
    // The control: the same athlete, now an adult, is erased on its own request.
    await tx
      .update(schema.profiles)
      .set({ kind: PROFILE_KIND.adult })
      .where(eq(schema.profiles.id, P.id));
    const steps = await twoSteps(adult);
    assert.ok(
      steps.applied.error === undefined && steps.dry.includes(`kind: ${PROFILE_KIND.adult}`),
      `PRIV-3 3-ii: ${ERASE_REQUESTER_ENV}=adult on an adult profile erases it (${steps.threw})`,
    );
    const asked = `${REQUESTER_PREFIX}${PROFILE_KIND.adult}`;
    assert.ok(
      steps.dry.includes(asked) && steps.applied.lines.includes(asked),
      `PRIV-3 3-ii: the dry run and --apply print ${asked} (security 4)`,
    );
  });

  // ── 6 · A seed profile refuses at athlete grain, hidden or live (R3-6) ──────────────────────────
  await rolledBack(async (tx) => {
    const { run } = await family(tx);
    const seed = { [ERASURE_TARGET_ENV.athlete]: SEED_PROFILE_2_PUBLIC_ID };
    const before = await graphCounts(tx);
    for (const hidden of [false, true]) {
      if (hidden) {
        await tx
          .update(schema.profiles)
          .set({ deletedAt: new Date() })
          .where(eq(schema.profiles.publicId, SEED_PROFILE_2_PUBLIC_ID));
      }
      for (const apply of [false, true]) {
        await refuses(
          run({ ...seed, ...PRESENT_RESTATEMENTS, [EXPECT_ERASED_ROWS]: '1' }, apply),
          /^a seed household or seed profile is not erased here/,
          `erase-athlete refuses a ${hidden ? 'hidden' : 'live'} seed profile (${apply ? '--apply' : 'dry run'})`,
        );
      }
    }
    assert.deepEqual(await graphCounts(tx), before, 'PRIV-3 3-ii: a seed refusal erases nothing');
  });

  // ── 7 · The preview and a copy: the dry run prints counts only; --apply refuses the preview ─────
  await rolledBack(async (tx) => {
    const { run } = await family(tx);
    // Codex 1: a copy of production on another host is not production: the pin decides, not the name.
    const copy = await run({ DATABASE_URL_UNPOOLED: COPY_URL }, false);
    assert.ok(
      copy.includes(
        'programs only this athlete was on: 1 (removable: 1 of 1); ids are printed against production only',
      ) &&
        copy.some((l) => l.startsWith(`${PRODUCTION_PIN_PREFIX}no, `)) &&
        athleteOutputParts(copy).compare === null &&
        athleteOutputParts(copy).blocks === null,
      'PRIV-3 3-ii: a dry run against a copy of production prints counts only, beside production pin: no',
    );
    const preview = await run({ DATABASE_URL_UNPOOLED: PREVIEW_URL }, false);
    assert.ok(
      preview.includes(
        'programs only this athlete was on: 1 (removable: 1 of 1); ids are printed against production only',
      ) &&
        preview.some((l) => /^total: \d+ row\(s\)$/.test(l)) &&
        athleteOutputParts(preview).compare === null &&
        athleteOutputParts(preview).blocks === null,
      'PRIV-3 3-ii: a dry run against the preview prints counts only: no compare block, no programs ids',
    );
    // #968's hole, narrowed here too: no digest and no `NAME=value` to paste where the compare block
    // never printed (the zero-program case is the Tech-Debt row named in athleteLines' docblock).
    const countsOnlyHint = `re-run with ${athleteApplyHint(0, [], { printIds: false })}.`;
    for (const [what, lines] of [
      ['a copy of production', copy],
      ['the preview', preview],
    ] as const) {
      assert.ok(
        !lines.some((l) => l.startsWith('programs digest: ')),
        `PRIV-3 3-ii: a dry run against ${what} prints no programs digest (mutation 917)`,
      );
      assert.ok(
        lines.some((l) => l.endsWith(countsOnlyHint)) &&
          !lines.some((l) =>
            [EXPECT_ERASED_ROWS, EXPECT_ATHLETE_BLOCKS].some((v) => l.includes(`${v}=`)),
          ),
        `PRIV-3 3-ii: a dry run against ${what} names no value to paste, only where to get them (mutation 918)`,
      );
    }
    await refuses(
      run({ DATABASE_URL_UNPOOLED: PREVIEW_URL, [EXPECT_ERASED_ROWS]: '1' }, true),
      /preview database: --apply does not run against the preview/,
      'erase-athlete --apply refuses the preview',
    );
  });

  // ── 8 · --apply restates the dry run: a sibling's tail (CX1) and a stale digest (CX3) refuse ────
  // Each mismatch before its own missing case, so 822 and 823 redden on the mismatch.
  await rolledBack(async (tx) => {
    const { f, P, S, run } = await family(tx);
    const sTail = (await profilePublicIdOf(tx, S.id)).slice(-ATHLETE_ID_TAIL_LENGTH);
    const dry = await run({}, false);
    const value = (prefix: string) =>
      dry.find((l) => l.startsWith(prefix))?.slice(prefix.length) ?? '';
    const good = {
      [EXPECT_ERASED_ROWS]: value('total: ').replace(/ row\(s\)$/, ''),
      [EXPECT_ATHLETE_ID_TAIL]: value('  id ends: '),
      [EXPECT_ATHLETE_BLOCKS]: value('programs digest: '),
    };
    const pRows = await athleteRowTexts(tx, P.id);
    await refuses(
      run({ ...good, [EXPECT_ATHLETE_ID_TAIL]: sTail }, true),
      /^EXPECT_ATHLETE_ID_TAIL does not match this athlete: stop and compare with the request; nothing erased$/,
      "erase-athlete --apply refuses a sibling's id tail (CX1)",
    );
    await refuses(
      run({ ...good, [EXPECT_ATHLETE_ID_TAIL]: undefined }, true),
      /^--apply needs EXPECT_ATHLETE_ID_TAIL/,
      'erase-athlete --apply refuses without EXPECT_ATHLETE_ID_TAIL',
    );
    assert.deepEqual(
      await athleteRowTexts(tx, P.id),
      pRows,
      "PRIV-3 3-ii: a refused id tail leaves P's rows as they were",
    );
    // A program only P is on, put on after the dry run: the old digest is stale, the total current.
    const late = await mkTemplateBlock(f.exec, A_SCOPE, 'priv-3-3ii-late');
    await mkAssignment(tx, { blockId: late, profileId: P.id, idx: 9 });
    const current = await run({}, false);
    const currentTotal = /^total: (\d+) row\(s\)$/.exec(
      current.find((l) => l.startsWith('total: ')) ?? '',
    )?.[1];
    const latePRows = await athleteRowTexts(tx, P.id);
    await refuses(
      run({ ...good, [EXPECT_ERASED_ROWS]: currentTotal }, true),
      /^EXPECT_ATHLETE_BLOCKS does not match the programs only this athlete was on: rolled back, nothing erased/,
      'erase-athlete --apply refuses a stale programs digest with the current total (CX3)',
    );
    await refuses(
      run(
        { ...good, [EXPECT_ERASED_ROWS]: currentTotal, [EXPECT_ATHLETE_BLOCKS]: undefined },
        true,
      ),
      /^--apply needs EXPECT_ATHLETE_BLOCKS/,
      'erase-athlete --apply refuses without EXPECT_ATHLETE_BLOCKS',
    );
    assert.deepEqual(
      await athleteRowTexts(tx, P.id),
      latePRows,
      "PRIV-3 3-ii: a refused programs digest leaves P's rows as they were",
    );
  });

  // ── 9 · What every run above printed (PV1, PV2): no name, no public_id, no tail, no user_ id ────
  // outside the compare block of a production dry run and the programs block's id lines.
  const forbidden = Object.values(ENTRY_NAMES);
  let compares = 0;
  for (const { what, lines, compare } of seen) {
    const parts = athleteOutputParts(lines);
    if (!compare) {
      assert.ok(
        parts.compare === null && parts.blocks === null,
        `PRIV-3 3-ii: only a production dry run prints the compare and programs blocks (${what})`,
      );
    } else if (parts.compare !== null) {
      compares += 1;
      assert.ok(
        parts.compare.length === 2 &&
          parts.compare[0].startsWith('  name: ') &&
          /^ {2}id ends: [0-9a-f]{8}$/.test(parts.compare[1]) &&
          (parts.blocks ?? []).every(
            (l) =>
              l === '  none' ||
              new RegExp(`^  ${UUID.source}${REMOVABLE_MARK}(yes|no)$`, 'i').test(l),
          ),
        `PRIV-3 3-ii: the compare block holds the name and the id tail, the programs block ids only (${what})`,
      );
    }
    for (const line of parts.rest) {
      assert.ok(
        !UUID.test(line) &&
          !/user_/.test(line) &&
          !/id ends:/.test(line) &&
          ![...tails].some((t) => line.includes(t)) &&
          !forbidden.some((n) => line.includes(n)),
        `PRIV-3 3-ii: no name, public_id, id tail (label or value) or account id outside the compare and programs blocks (${what}: ${line.slice(0, 40)})`,
      );
    }
  }
  assert.ok(compares > 0, 'PRIV-3 3-ii: the privacy check read at least one compare block');
  console.log(
    "✓ PRIV-3 3-ii: erase-athlete erases one athlete (a hidden one too) through a dry run and --apply, leaves the sibling, the household and its programs, says which id was NOT FOUND and whether the athlete is in another household, refuses each bad variable (a missing restatement before connecting), an adult requester on a child, a seed profile, the preview, a sibling's id tail and a stale programs digest, prints counts only against a copy of production, prints who asked, and prints a name, a public_id or an id tail only in its compare and programs blocks",
  );
}

/** The ids `remove-programs` printed under `REMOVAL_HEADING`, its programs and its kept copies. */
function removalOutputParts(lines: readonly string[]) {
  const r = lines.indexOf(REMOVAL_HEADING);
  const k = lines.indexOf(KEPT_COPIES_LINE);
  const d = lines.findIndex((l) => l.startsWith(REMOVAL_DIGEST_PREFIX));
  const inBlock = (i: number) => r >= 0 && i > r && i < d;
  return {
    programs: r < 0 ? null : lines.slice(r + 1, k),
    copies: r < 0 ? null : lines.slice(k + 1, d),
    rest: lines.filter((_, i) => i !== r && !inBlock(i)),
  };
}

/**
 * `PRIV-3` 3b-ii (R3b-7): `remove-programs` through the registry, as the runbook runs it after an
 * athlete's erasure. P6b's world (`programFamily`) with P erased first, so the two programs only P
 * was on are what the household's "remove" answers list. The successful `--apply` runs first
 * (mutation 840's first red); the refusals follow, each on its own rolled-back family.
 */
async function verifyRemoveProgramsEntry({ A_SCOPE, B_SCOPE }: VerifyContext): Promise<void> {
  const entry = correctionNamed(REMOVE_PROGRAMS_NAME);
  const h = asOwner(A_SCOPE, 'PRIV-3 3b-ii: remove-programs');
  /** Every output and refusal, with whether a production dry run's id block may print in it. */
  const seen: { what: string; lines: string[]; ids: boolean }[] = [];
  const settle = (p: Promise<string[]>) =>
    p.then(
      (lines) => ({ lines, error: undefined as unknown }),
      (error: unknown) => ({ lines: [] as string[], error }),
    );

  /** P6b's world, P erased: `list` is the two programs only P was on, `kept` the copy outside. */
  const family = async (tx: VerifyTx) => {
    const f = await programFamily(tx, A_SCOPE, B_SCOPE);
    await eraseHousehold(asTx(tx), h, { apply: true, grain: await grainOf(tx, f.P.id) });
    const [{ publicId: aPublicId }] = await tx
      .select({ publicId: schema.households.publicId })
      .from(schema.households)
      .where(householdRowIs(A_SCOPE));
    const list = await f.list();
    const asDb = tx as unknown as Database;
    /** The entry, as step 5a runs it: production's host, the household and the list. */
    const run = async (
      env: Record<string, string | undefined>,
      apply: boolean,
      on: Database = asDb,
    ): Promise<string[]> => {
      const sink: string[] = [];
      const vars = {
        ...NO_2B_ENV,
        ...NO_3II_ENV,
        DATABASE_URL_UNPOOLED: REMOTE,
        [ERASURE_TARGET_ENV.household]: aPublicId,
        [ERASURE_TARGET_ENV.programs]: list.join(' '),
        ...env,
      };
      const what = `${apply ? '--apply' : 'dry run'} ${JSON.stringify(Object.keys(env))}`;
      const out = await settle(
        withEnv(vars, async () => (await entry.run(on, apply)).map(lineText), sink),
      );
      const production = vars.DATABASE_URL_UNPOOLED === REMOTE;
      seen.push({ what, lines: out.lines, ids: !apply && production });
      seen.push({ what: `${what} console`, lines: sink, ids: false });
      if (out.error !== undefined) {
        const e = out.error as Error;
        seen.push({
          what: `${what} refusal`,
          lines: [String(e.message), String(e.cause ?? '')],
          ids: false,
        });
        throw out.error;
      }
      return out.lines;
    };
    /** The dry run's total and digest, as the operator types them back. */
    const restated = (dry: readonly string[]) => {
      const value = (prefix: string) =>
        dry.find((l) => l.startsWith(prefix))?.slice(prefix.length) ?? '';
      return {
        [EXPECT_ERASED_ROWS]: value('total: ').replace(/ row\(s\)$/, ''),
        [EXPECT_REMOVE_PROGRAMS]: value(REMOVAL_DIGEST_PREFIX),
      };
    };
    return { f, aPublicId, list, run, restated, asDb };
  };
  const refuses = async (p: Promise<unknown>, re: RegExp, what: string) => {
    const err = await thrownBy(() => p);
    assert.ok(
      err instanceof Error && re.test(err.message),
      `PRIV-3 3b-ii: ${what} (got: ${err === undefined ? 'no refusal' : messageOf(err)})`,
    );
  };

  // ── 1 · Through --apply: exactly the listed programs go; A's other rows and B's stay (840) ──────
  await rolledBack(async (tx) => {
    const { f, list, run, restated } = await family(tx);
    const aBefore = await graphRowTexts(tx, A_SCOPE);
    const bBefore = await graphRowTexts(tx, B_SCOPE);
    const dry = await settle(run({}, false));
    const values = restated(dry.lines);
    const applied = await settle(run(values, true));
    assert.equal(
      applied.error,
      undefined,
      `PRIV-3 3b-ii: remove-programs removes the two programs through a dry run and --apply (dry run: ${messageOf(dry.error)}; --apply: ${messageOf(applied.error)})`,
    );
    // Every unlisted row of A keeps its text but the kept copy, whose link alone is cleared.
    const aAfter = await graphRowTexts(tx, A_SCOPE);
    const expected = withoutRows(aBefore, f.removed);
    const keptAt = (texts: Record<string, string[]>) =>
      texts.workouts.findIndex((r) => Number(r.split(':')[0]) === f.kept.id);
    const keptIndex = keptAt(expected);
    assert.ok(keptIndex >= 0 && keptAt(aAfter) >= 0, 'PRIV-3 3b-ii: the kept copy is still there');
    expected.workouts = expected.workouts.filter((_, i) => i !== keptIndex);
    aAfter.workouts = aAfter.workouts.filter((_, i) => i !== keptAt(aAfter));
    assert.deepEqual(
      aAfter,
      expected,
      "PRIV-3 3b-ii: remove-programs takes exactly the listed programs' rows from household A: the sibling, the household, its memberships, movements and other programs stay as they were",
    );
    assert.deepEqual(
      await graphRowTexts(tx, B_SCOPE),
      bBefore,
      "PRIV-3 3b-ii: remove-programs leaves household B's rows exactly as they were",
    );
    const [kept] = await tx
      .select({ from: schema.workouts.copiedFromWorkoutId })
      .from(schema.workouts)
      .where(eq(schema.workouts.id, f.kept.id));
    assert.equal(kept?.from, null, "PRIV-3 3b-ii: the kept copy's link is cleared");

    // What it printed. The dry run: the ids, the kept copy, the digest, the pointer.
    const parts = removalOutputParts(dry.lines);
    const digest = removalDigest(list, [f.kept.publicId]);
    const total = [...f.removed.values()].reduce((n, ids) => n + ids.length, 0);
    assert.deepEqual(
      parts.programs,
      [...list].sort().map((id) => `  ${id}`),
      'PRIV-3 3b-ii: the dry run lists the two programs under REMOVAL_HEADING, ids only',
    );
    assert.deepEqual(
      parts.copies,
      [`  ${f.kept.publicId}`],
      'PRIV-3 3b-ii: the dry run lists the kept copy after the programs',
    );
    assert.deepEqual(
      values,
      { [EXPECT_ERASED_ROWS]: String(total), [EXPECT_REMOVE_PROGRAMS]: digest },
      'PRIV-3 3b-ii: the dry run prints the planted total and the digest over the programs and the kept copy',
    );
    assert.ok(
      dry.lines.includes(REMOVAL_RUNBOOK_BEFORE) &&
        applied.lines.includes(REMOVAL_RUNBOOK_AFTER) &&
        !dry.lines.includes(PERSONAL_HEADING) &&
        !dry.lines.includes(BLOCKS_HEADING),
      "PRIV-3 3b-ii: the dry run and --apply point at the runbook's step 5a; no PERSONAL or athlete programs block",
    );
    assert.ok(
      applied.lines.includes(
        `✓ erased ${PROGRAM_GRAPH_TABLES.length} table(s), ${total} row(s).`,
      ) &&
        applied.lines.includes(`${REMOVAL_DIGEST_PREFIX}${digest}`) &&
        removalOutputParts(applied.lines).programs === null,
      'PRIV-3 3b-ii: --apply removes the dry run total, prints the digest, and prints no id',
    );
    // A second run: NOT FOUND by position, and nothing changes.
    const again = await run({}, false);
    assert.ok(
      again.includes(programsNotFound(2, [1, 2])),
      `PRIV-3 3b-ii: a dry run after the commit says NOT FOUND for both positions (got: ${again.join(' | ').slice(0, 200)})`,
    );
    await refuses(
      run(values, true),
      /^2 of 2 program\(s\) not found in this household \(position\(s\) 1, 2;/,
      'a second --apply refuses as not found, by position',
    );
  });

  // ── 2 · The input: each variable missing, malformed or repeated, and one target per sitting ────
  await rolledBack(async (tx) => {
    const { list, run } = await family(tx);
    const before = await graphCounts(tx);
    const L = ERASURE_TARGET_ENV.programs;
    for (const apply of [false, true]) {
      const at = apply ? { [EXPECT_ERASED_ROWS]: '1', [EXPECT_REMOVE_PROGRAMS]: 'x' } : {};
      const mode = apply ? '--apply' : 'dry run';
      await refuses(
        run({ ...at, [ERASURE_TARGET_ENV.athlete]: newId() }, apply),
        new RegExp(`^${ERASURE_TARGET_ENV.athlete} is set beside .*one target per sitting`),
        `remove-programs refuses ${ERASURE_TARGET_ENV.athlete} beside the list (${mode}; mutation 839)`,
      );
      for (const [what, value, re] of [
        ['unset', undefined, new RegExp(`^${L} is not set`)],
        ['a malformed id', `${list[0]} {${list[1]}}`, /program 2 of 2 is not a program id/],
        [
          'a repeat in another case',
          `${list[0]} ${list[0].toUpperCase()}`,
          /program 2 of 2 repeats program 1/,
        ],
      ] as const) {
        await refuses(
          run({ ...at, [L]: value }, apply),
          re,
          `remove-programs refuses ${L} ${what} (${mode})`,
        );
      }
      await refuses(
        run({ ...at, [ERASURE_TARGET_ENV.household]: undefined }, apply),
        new RegExp(`^${ERASURE_TARGET_ENV.household} is not set`),
        `remove-programs refuses ${ERASURE_TARGET_ENV.household} unset (${mode})`,
      );
    }
    // The list beside the other two entries refuses them (R2b-4, R3b-5).
    for (const name of [ERASE_HOUSEHOLD_NAME, ERASE_ATHLETE_NAME]) {
      await refuses(
        withEnv(
          {
            ...NO_2B_ENV,
            ...NO_3II_ENV,
            DATABASE_URL_UNPOOLED: REMOTE,
            [ERASURE_TARGET_ENV.household]: newId(),
            [ERASURE_TARGET_ENV.athlete]: name === ERASE_ATHLETE_NAME ? newId() : undefined,
            [ERASE_REQUESTER_ENV]: HOUSEHOLD_ROLE.owner,
            [L]: list.join(' '),
          },
          () => correctionNamed(name).run(tx as unknown as Database, false),
        ),
        new RegExp(`^${L} is set beside .*one target per sitting`),
        `${name} refuses while ${L} is set${name === ERASE_HOUSEHOLD_NAME ? ' (mutation 869)' : ''}`,
      );
    }
    assert.deepEqual(
      await graphCounts(tx),
      before,
      'PRIV-3 3b-ii: an input refusal erases nothing',
    );
  });

  // ── 3 · NOT FOUND by position; the preview and a copy print counts only; --apply's gates ────────
  await rolledBack(async (tx) => {
    const { list, run, restated } = await family(tx);
    const before = await graphCounts(tx);
    const missing = await run({ [ERASURE_TARGET_ENV.programs]: `${list[0]} ${newId()}` }, false);
    assert.ok(
      missing.includes(programsNotFound(2, [2])) && missing.includes(`${PRODUCTION_PIN_PREFIX}yes`),
      "PRIV-3 3b-ii: a list with an id that is not the household's is NOT FOUND at its position, on the dry run",
    );
    assert.ok(
      (await run({ [ERASURE_TARGET_ENV.household]: newId() }, false)).includes(NOT_FOUND.household),
      'PRIV-3 3b-ii: an unknown household is NOT FOUND',
    );
    for (const [what, url] of [
      ['the preview', PREVIEW_URL],
      ['a copy of production on another host', COPY_URL],
    ] as const) {
      const lines = await run({ DATABASE_URL_UNPOOLED: url }, false);
      assert.ok(
        lines.includes('programs: 2; copies kept: 1; ids are printed against production only') &&
          removalOutputParts(lines).programs === null,
        `PRIV-3 3b-ii: a dry run against ${what} prints counts only, no id`,
      );
      // Round 1 (Codex, db-safety): nothing --apply could restate without the ids read back.
      assert.ok(
        !lines.some(
          (l) => l.startsWith(REMOVAL_DIGEST_PREFIX) || l.includes(`${EXPECT_REMOVE_PROGRAMS}=`),
        ),
        `PRIV-3 3b-ii: a dry run against ${what} prints no removal digest (mutation 867)`,
      );
    }
    const values = restated(await run({}, false));
    await refuses(
      run({ ...values, DATABASE_URL_UNPOOLED: COPY_URL }, true),
      /not production's pinned host/,
      'remove-programs --apply refuses a copy of production on another host',
    );
    await refuses(
      run({ ...values, DATABASE_URL_UNPOOLED: PREVIEW_URL }, true),
      /preview database: --apply does not run against the preview/,
      'remove-programs --apply refuses the preview',
    );
    await refuses(
      run({ ...values, [EXPECT_ERASED_ROWS]: undefined }, true),
      new RegExp(`needs ${EXPECT_ERASED_ROWS}`),
      `remove-programs --apply refuses without ${EXPECT_ERASED_ROWS}`,
    );
    const untouched = new Proxy(
      {},
      {
        get() {
          throw new Error('PRIV-3 3b-ii: the entry reached the database');
        },
      },
    ) as unknown as Database;
    await refuses(
      run({ ...values, [EXPECT_REMOVE_PROGRAMS]: undefined }, true, untouched),
      new RegExp(`^--apply needs ${EXPECT_REMOVE_PROGRAMS}, .*; nothing erased$`),
      `remove-programs --apply refuses without ${EXPECT_REMOVE_PROGRAMS}, before it connects`,
    );
    await refuses(
      run({ ...values, [ERASURE_TARGET_ENV.programs]: `${list[0]} ${newId()}` }, true),
      /^1 of 2 program\(s\) not found in this household \(position\(s\) 2;/,
      "remove-programs --apply refuses a list with an id that is not the household's, by position",
    );
    assert.deepEqual(
      await graphCounts(tx),
      before,
      'PRIV-3 3b-ii: a refused removal erases nothing',
    );
  });

  // ── 4 · --apply restates the dry run: a copy made since refuses, the total unchanged (847) ──────
  await rolledBack(async (tx) => {
    const { f, list, run, restated } = await family(tx);
    const values = restated(await run({}, false));
    const L = ERASURE_TARGET_ENV.programs;
    // A second copy of the listed workout, into the shared program: a row no count of the walk sees.
    await f.workout(A_SCOPE, f.sharedBlock, 'Copied since the dry run', false, f.day.workoutId);
    const aBefore = await graphRowTexts(tx, A_SCOPE);
    await refuses(
      run(values, true),
      /^EXPECT_REMOVE_PROGRAMS does not match these programs and the copies they keep: rolled back, nothing erased/,
      'remove-programs --apply refuses a copy made since the dry run, with the same total (mutation 847)',
    );
    assert.deepEqual(
      await graphRowTexts(tx, A_SCOPE),
      aBefore,
      'PRIV-3 3b-ii: a refused digest changes no row of A',
    );
    // Read again after the copy above, so what follows restates a current dry run.
    const now = restated(await run({}, false));
    // Round 1 (db-safety P2-2): a list changed since the dry run, typed back with its own total and
    // the old digest. The added program has no workout, so the kept copies are the same and only the
    // digest's program half can refuse it.
    const extra = await f.publicIdOf(await mkTemplateBlock(f.exec, A_SCOPE, 'priv-3-3b-ii-extra'));
    const longer = `${list.join(' ')} ${extra}`;
    const own = restated(await run({ [L]: longer }, false));
    await refuses(
      run(
        {
          [L]: longer,
          [EXPECT_ERASED_ROWS]: own[EXPECT_ERASED_ROWS],
          [EXPECT_REMOVE_PROGRAMS]: now[EXPECT_REMOVE_PROGRAMS],
        },
        true,
      ),
      /^EXPECT_REMOVE_PROGRAMS does not match these programs/,
      "remove-programs --apply refuses the dry run's digest on a list with a program added since, with that list's own total and the same kept copies (mutation 868)",
    );
    // Round 1 (Codex P2): the right digest with a stale total.
    await refuses(
      run({ ...now, [EXPECT_ERASED_ROWS]: String(Number(now[EXPECT_ERASED_ROWS]) + 1) }, true),
      new RegExp(`but ${EXPECT_ERASED_ROWS} is `),
      'remove-programs --apply refuses a total unlike the dry run, with the right digest',
    );
    // A pre-flight: another athlete put on a listed program since. The dry run says so; --apply refuses.
    await mkAssignment(tx, { blockId: f.onlyP, profileId: f.S.id, idx: 7 });
    const dry = await run({}, false);
    assert.ok(
      dry.some((l) => /^pre-flight \(assignments\) 1: --apply WILL refuse/.test(l)),
      'PRIV-3 3b-ii: the dry run names the assignments check when an athlete is on a listed program',
    );
    await refuses(
      run(restated(dry), true),
      /^pre-flight \(assignments\) found 1 row\(s\) an athlete or another household depends on; nothing erased$/,
      'remove-programs --apply refuses a program an athlete is on, naming the check',
    );
  });

  // ── 5 · What every run printed: an id only in a production dry run's REMOVAL_HEADING block ─────
  let blocks = 0;
  for (const { what, lines, ids } of seen) {
    const parts = removalOutputParts(lines);
    if (!ids) {
      assert.equal(
        parts.programs,
        null,
        `PRIV-3 3b-ii: only a production dry run prints ids (${what})`,
      );
    } else if (parts.programs !== null) {
      blocks += 1;
      assert.ok(
        [...parts.programs, ...(parts.copies ?? [])].every(
          (l) => l === '  none' || new RegExp(`^  ${UUID.source}$`, 'i').test(l),
        ),
        `PRIV-3 3b-ii: the id block holds ids only (${what})`,
      );
    }
    for (const line of parts.rest) {
      assert.ok(
        !UUID.test(line) && !/user_/.test(line),
        `PRIV-3 3b-ii: no public_id or account id outside the id block (${what}: ${line.slice(0, 40)})`,
      );
      // Round 1 (privacy P2-5): no planted name either; `copied_from_program_name` ('Only P') is the
      // column that can read as a child's name.
      assert.ok(
        ![
          'Only P',
          'Removal probe',
          'Removal sibling',
          'priv-3-3b-',
          'priv-3-3i-',
          'Copied since',
          'Kept copy',
        ].some((n) => line.includes(n)),
        `PRIV-3 3b-ii: no program, workout or athlete name in the output (${what}: ${line.slice(0, 40)})`,
      );
    }
  }
  assert.ok(blocks > 0, 'PRIV-3 3b-ii: the privacy check read at least one id block');
  console.log(
    "✓ PRIV-3 3b-ii: remove-programs removes exactly the listed programs through a dry run and --apply (household A's other rows and B's unchanged, the kept copy unlinked), says NOT FOUND by position, refuses each bad variable, an athlete id beside the list (and the other entries refuse the list), the preview, a copy of production, a missing total or digest, a copy made since the dry run and a program an athlete is on, and prints ids only in a production dry run's removal block",
  );
}

// ── PRIV-3 3c-ii: `remove-workout` and `remove-item` through the registry ───────────────────────
//
// R3c-8's entry proofs, as 3b-ii's: P6c's and P6d's worlds, the entry run as the runbook runs it
// (production's host, the household and one id), the successful `--apply` first (mutation 912's
// first red), then each input refusal, the counts-only runs, the `--apply` gates and a change since
// the dry run. Run last, so no earlier proof's first red moves.

/** The ids `remove-workout` or `remove-item` printed under its heading, up to the digest. */
function oneRemovalOutputParts(lines: readonly string[], heading: string) {
  const r = lines.indexOf(heading);
  const d = lines.findIndex((l) => l.startsWith(REMOVAL_DIGEST_PREFIX));
  const inBlock = (i: number) => r >= 0 && i > r && i < d;
  return {
    block: r < 0 ? null : lines.slice(r + 1, d),
    rest: lines.filter((_, i) => i !== r && !inBlock(i)),
  };
}

/** Every name of households A's and B's athletes, programs, workouts and items: none may print. */
async function namesIn(tx: VerifyTx, scopes: readonly HouseholdScope[]): Promise<string[]> {
  const ids = scopes.map((s) => s.householdId);
  const households = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  return rowsOf<{ n: string }>(
    await tx.execute(sql`
      SELECT name AS n FROM profiles WHERE household_id IN (${households})
      UNION SELECT name FROM program_blocks WHERE household_id IN (${households})
      UNION SELECT w.name FROM workouts w JOIN program_blocks b ON b.id = w.block_id
             WHERE b.household_id IN (${households})
      UNION SELECT w.copied_from_program_name FROM workouts w JOIN program_blocks b ON b.id = w.block_id
             WHERE b.household_id IN (${households}) AND w.copied_from_program_name IS NOT NULL
      UNION SELECT name FROM movements WHERE household_id IN (${households})`),
  )
    .map((r) => String(r.n))
    .filter((n) => n.length >= 4);
}

/** What differs between the two entries' proofs; the steps are `verifyOneRemovalEntry`'s. */
type OneRemovalSpec = {
  grain: 'workout' | 'item';
  name: string;
  variable: string;
  expect: typeof EXPECT_REMOVE_WORKOUT | typeof EXPECT_REMOVE_ITEM;
  heading: string;
  /**
   * The world, and what a clean removal prints and takes: the target, the rows it removes, the id
   * block, the counts line and the digest; and the plants: one own check, one foreign check, and a
   * change since the dry run that a digest alone can see.
   */
  family: (tx: VerifyTx) => Promise<{
    target: string;
    removed: Map<string, number[]>;
    block: string[];
    counts: string;
    digest: (householdPublicId: string) => string;
    own: () => Promise<{ check: string; count: number }>;
    foreign: () => Promise<{ check: string; count: number }>;
    change: () => Promise<void>;
  }>;
};

async function verifyRemoveOneEntries(ctx: VerifyContext): Promise<void> {
  const { A_SCOPE, B_SCOPE } = ctx;
  await verifyOneRemovalEntry(ctx, {
    grain: 'workout',
    name: REMOVE_WORKOUT_NAME,
    variable: ERASURE_TARGET_ENV.workout,
    expect: EXPECT_REMOVE_WORKOUT,
    heading: WORKOUT_REMOVAL_HEADING,
    async family(tx) {
      const f = await workoutFamily(tx, A_SCOPE, B_SCOPE);
      const copies = f.copies.map((c) => c.publicId).sort();
      return {
        target: f.W.workoutPublicId,
        removed: f.W.rows,
        block: [
          `  ${f.W.workoutPublicId}`,
          WORKOUT_KEPT_COPIES_LINE,
          ...copies.map((c) => `  ${c}`),
        ],
        counts: 'copies kept: 2; on the program: 2 (adult 1, child 1)',
        digest: (household) =>
          workoutRemovalDigest(household, f.W.workoutPublicId, {
            copiesKept: copies,
            assignments: f.assignments,
          }),
        // The household's own athlete's target on W's prescription.
        own: async () => {
          await f.p.target(f.W.prescriptionId, f.S.id);
          return { check: 'targets', count: 1 };
        },
        // Household B's athlete's session of W.
        foreign: async () => {
          await f.p.sessionOn(f.bKid, f.W.workoutId);
          return { check: 'sessions', count: 1 };
        },
        // V3: an athlete put on W's program after the dry run, which no count of the walk sees.
        change: async () => {
          const late = await mkKid(tx, f.householdId, 'Entry late athlete');
          await mkAssignment(tx, { blockId: f.sharedBlock, profileId: late, idx: 0 }, WEEKDAYS);
        },
      };
    },
  });
  await verifyOneRemovalEntry(ctx, {
    grain: 'item',
    name: REMOVE_ITEM_NAME,
    variable: ERASURE_TARGET_ENV.item,
    expect: EXPECT_REMOVE_ITEM,
    heading: ITEM_REMOVAL_HEADING,
    async family(tx) {
      const f = await itemFamily(tx, A_SCOPE, B_SCOPE);
      const hidden = await publicIdsOf(tx, 'prescriptions', [f.mx.prescriptionId]);
      return {
        target: f.M.publicId,
        removed: f.removed,
        block: [`  ${f.M.publicId}`],
        counts: 'hidden workout items naming it: 1',
        digest: (household) =>
          itemRemovalDigest(household, f.M.publicId, { prescriptions: hidden }),
        // The household's own athlete's log naming M.
        own: async () => {
          await f.p.entryOn(f.S.id, await f.p.sessionOn(f.S.id, null), { movementId: f.M.id });
          return { check: 'logs', count: 1 };
        },
        // Household B's athlete's log naming M.
        foreign: async () => {
          await f.p.entryOn(f.bKid, f.bSession, { movementId: f.M.id });
          return { check: 'logs', count: 1 };
        },
        // A second hidden workout item naming M, made after the dry run: the total changes with it,
        // so the proof restates the new total beside the old digest.
        change: async () => {
          await f.p.prescription(f.sharedBlock, f.day.id, f.M.id, 2, true);
        },
      };
    },
  });
}

async function verifyOneRemovalEntry(
  { A_SCOPE, B_SCOPE }: VerifyContext,
  spec: OneRemovalSpec,
): Promise<void> {
  const tag = `PRIV-3 3c-ii: ${spec.name}`;
  const entry = correctionNamed(spec.name);
  const otherGrain = spec.grain === 'workout' ? 'item' : 'workout';
  const pointers = ONE_REMOVAL_RUNBOOK[spec.grain];
  /** Every output and refusal, with whether a production dry run's id block may print in it. */
  const seen: { what: string; lines: string[]; ids: boolean }[] = [];
  const names = new Set<string>();
  const settle = (p: Promise<string[]>) =>
    p.then(
      (lines) => ({ lines, error: undefined as unknown }),
      (error: unknown) => ({ lines: [] as string[], error }),
    );

  const family = async (tx: VerifyTx) => {
    const f = await spec.family(tx);
    for (const n of await namesIn(tx, [A_SCOPE, B_SCOPE])) names.add(n);
    const [{ publicId: aPublicId }] = await tx
      .select({ publicId: schema.households.publicId })
      .from(schema.households)
      .where(householdRowIs(A_SCOPE));
    const asDb = tx as unknown as Database;
    /** The entry, as the runbook runs it: production's host, the household and the one id. */
    const run = async (
      env: Record<string, string | undefined>,
      apply: boolean,
      on: Database = asDb,
    ): Promise<string[]> => {
      const sink: string[] = [];
      const vars = {
        ...NO_2B_ENV,
        ...NO_3II_ENV,
        DATABASE_URL_UNPOOLED: REMOTE,
        [ERASURE_TARGET_ENV.household]: aPublicId,
        [spec.variable]: f.target,
        ...env,
      };
      const what = `${apply ? '--apply' : 'dry run'} ${JSON.stringify(Object.keys(env))}`;
      const out = await settle(
        withEnv(vars, async () => (await entry.run(on, apply)).map(lineText), sink),
      );
      const production = vars.DATABASE_URL_UNPOOLED === REMOTE;
      seen.push({ what, lines: out.lines, ids: !apply && production });
      seen.push({ what: `${what} console`, lines: sink, ids: false });
      if (out.error !== undefined) {
        const e = out.error as Error;
        seen.push({
          what: `${what} refusal`,
          lines: [String(e.message), String(e.cause ?? '')],
          ids: false,
        });
        throw out.error;
      }
      return out.lines;
    };
    /** The dry run's total and digest, as the operator types them back. */
    const restated = (dry: readonly string[]) => {
      const value = (prefix: string) =>
        dry.find((l) => l.startsWith(prefix))?.slice(prefix.length) ?? '';
      return {
        [EXPECT_ERASED_ROWS]: value('total: ').replace(/ row\(s\)$/, ''),
        [spec.expect]: value(REMOVAL_DIGEST_PREFIX),
      };
    };
    return { ...f, aPublicId, run, restated, asDb };
  };
  const refuses = async (p: Promise<unknown>, re: RegExp, what: string) => {
    const err = await thrownBy(() => p);
    assert.ok(
      err instanceof Error && re.test(err.message),
      `${tag} ${what} (got: ${err === undefined ? 'no refusal' : messageOf(err)})`,
    );
  };
  /** Nothing `--apply` could restate: no digest, and no value of a restatement. */
  const noApplyValues = (lines: readonly string[]) =>
    !lines.some(
      (l) =>
        l.startsWith(REMOVAL_DIGEST_PREFIX) ||
        l.includes(`${spec.expect}=`) ||
        l.includes(`${EXPECT_ERASED_ROWS}=`),
    );

  // ── 1 · Through --apply: exactly the target's rows go; A's other rows and B's stay (912) ────────
  await rolledBack(async (tx) => {
    const f = await family(tx);
    const total = [...f.removed.values()].reduce((n, ids) => n + ids.length, 0);
    const bBefore = await graphRowTexts(tx, B_SCOPE);
    const dry = await settle(f.run({}, false));
    const values = f.restated(dry.lines);
    const applied = await settle(f.run(values, true));
    assert.equal(
      applied.error,
      undefined,
      `${tag} removes its target through a dry run and --apply (dry run: ${messageOf(dry.error)}; --apply: ${messageOf(applied.error)})`,
    );
    for (const [t, ids] of f.removed) {
      assert.deepEqual(await presentIds(tx, t, ids), [], `${tag}: the target's ${t} rows are gone`);
    }
    assert.deepEqual(
      await graphRowTexts(tx, B_SCOPE),
      bBefore,
      `${tag} leaves household B's rows exactly as they were`,
    );
    const digest = f.digest(f.aPublicId);
    assert.deepEqual(
      oneRemovalOutputParts(dry.lines, spec.heading).block,
      f.block,
      `${tag}: a production dry run prints the target's id (and a workout's kept copies) under its heading, ids only`,
    );
    assert.deepEqual(
      values,
      { [EXPECT_ERASED_ROWS]: String(total), [spec.expect]: digest },
      `${tag}: the dry run prints the planted total and the digest over the household, the target and its rows read under the lock`,
    );
    assert.ok(
      dry.lines.includes(f.counts) &&
        dry.lines.some((l) => l.startsWith(HALVES_PREFIX) && /^[^1-9]*$/.test(l)) &&
        applied.lines.includes(f.counts),
      `${tag}: both modes print the counts line and every check's halves, all 0`,
    );
    assert.ok(
      dry.lines.includes(pointers.before) &&
        applied.lines.includes(pointers.apply) &&
        !dry.lines.includes(PERSONAL_HEADING) &&
        !dry.lines.includes(BLOCKS_HEADING) &&
        !dry.lines.includes(REMOVAL_HEADING),
      `${tag}: the dry run and --apply point at the runbook's case; no other entry's block`,
    );
    assert.ok(
      applied.lines.includes(`✓ erased ${f.removed.size} table(s), ${total} row(s).`) &&
        applied.lines.includes(`${REMOVAL_DIGEST_PREFIX}${digest}`) &&
        oneRemovalOutputParts(applied.lines, spec.heading).block === null,
      `${tag}: --apply removes the dry run's total, prints the digest, and prints no id`,
    );
    // A second run: NOT FOUND, and nothing changes.
    const again = await f.run({}, false);
    assert.ok(
      again.includes(GRAIN_NOT_FOUND[spec.grain]) && noApplyValues(again),
      `${tag}: a dry run after the commit says NOT FOUND, with no id and no apply values`,
    );
    await refuses(
      f.run(values, true),
      new RegExp(`^${spec.grain} not found`),
      'a second --apply refuses as not found',
    );
  });

  // ── 2 · The input: each variable missing, malformed or a list; one target per sitting, both ways ─
  await rolledBack(async (tx) => {
    const f = await family(tx);
    const before = await graphCounts(tx);
    const V = spec.variable;
    for (const apply of [false, true]) {
      const at = apply ? { [EXPECT_ERASED_ROWS]: '1', [spec.expect]: 'x' } : {};
      const mode = apply ? '--apply' : 'dry run';
      for (const other of [
        ERASURE_TARGET_ENV.athlete,
        ERASURE_TARGET_ENV.programs,
        ERASURE_TARGET_ENV[otherGrain],
      ]) {
        await refuses(
          f.run({ ...at, [other]: newId() }, apply),
          new RegExp(`^${other} is set beside .*one target per sitting`),
          `refuses ${other} beside it (${mode}; mutation 904)`,
        );
      }
      for (const [what, value, re, n] of [
        ['unset', undefined, new RegExp(`^${V} is not set`), ''],
        ['malformed', `{${f.target}}`, new RegExp(`^${V} is not (a|an) ${spec.grain} id`), ''],
        [
          'a list',
          `${f.target} ${newId()}`,
          new RegExp(`^${V} holds more than one id: one ${spec.grain} per run`),
          '; mutation 905',
        ],
      ] as const) {
        await refuses(
          f.run({ ...at, [V]: value }, apply),
          re,
          `refuses ${V} ${what} (${mode}${n})`,
        );
      }
      await refuses(
        f.run({ ...at, [ERASURE_TARGET_ENV.household]: undefined }, apply),
        new RegExp(`^${ERASURE_TARGET_ENV.household} is not set`),
        `refuses ${ERASURE_TARGET_ENV.household} unset (${mode})`,
      );
    }
    // The other direction: every other entry refuses while this variable is set (derived, C8).
    const otherEntry = otherGrain === 'workout' ? REMOVE_WORKOUT_NAME : REMOVE_ITEM_NAME;
    for (const name of [
      ERASE_HOUSEHOLD_NAME,
      ERASE_ATHLETE_NAME,
      REMOVE_PROGRAMS_NAME,
      otherEntry,
    ]) {
      const mutation =
        name === ERASE_HOUSEHOLD_NAME && spec.grain === 'workout'
          ? ' (mutation 906)'
          : name === REMOVE_PROGRAMS_NAME && spec.grain === 'item'
            ? ' (mutation 907)'
            : '';
      await refuses(
        withEnv(
          {
            ...NO_2B_ENV,
            ...NO_3II_ENV,
            DATABASE_URL_UNPOOLED: REMOTE,
            [ERASURE_TARGET_ENV.household]: newId(),
            [ERASURE_TARGET_ENV.athlete]: name === ERASE_ATHLETE_NAME ? newId() : undefined,
            [ERASURE_TARGET_ENV.programs]: name === REMOVE_PROGRAMS_NAME ? newId() : undefined,
            [ERASURE_TARGET_ENV[otherGrain]]: name === otherEntry ? newId() : undefined,
            [ERASE_REQUESTER_ENV]: HOUSEHOLD_ROLE.owner,
            [V]: f.target,
          },
          () => correctionNamed(name).run(tx as unknown as Database, false),
        ),
        new RegExp(`^${V} is set beside .*one target per sitting`),
        `beside ${name}: ${name} refuses while ${V} is set${mutation}`,
      );
    }
    assert.deepEqual(await graphCounts(tx), before, `${tag}: an input refusal erases nothing`);
  });

  // ── 3 · Counts only: the preview, a copy, a check non-zero; --apply's gates ─────────────────────
  await rolledBack(async (tx) => {
    const f = await family(tx);
    const before = await graphCounts(tx);
    assert.ok(
      (await f.run({ [ERASURE_TARGET_ENV.household]: newId() }, false)).includes(
        NOT_FOUND.household,
      ),
      `${tag}: an unknown household is NOT FOUND`,
    );
    const missing = await f.run({ [spec.variable]: newId() }, false);
    assert.ok(
      missing.includes(GRAIN_NOT_FOUND[spec.grain]) && noApplyValues(missing),
      `${tag}: an id that is not the household's is NOT FOUND, with no apply values`,
    );
    for (const [what, url, n] of [
      ['the preview', PREVIEW_URL, ' (mutation 909)'],
      ['a copy of production on another host', COPY_URL, ' (mutation 913)'],
    ] as const) {
      const lines = await f.run({ DATABASE_URL_UNPOOLED: url }, false);
      assert.ok(
        lines.some(
          (l) => l.startsWith(f.counts) && l.endsWith('ids are printed against production only'),
        ) &&
          oneRemovalOutputParts(lines, spec.heading).block === null &&
          noApplyValues(lines),
        `${tag}: a dry run against ${what} prints counts only, no id, no digest and no apply values${n}`,
      );
    }
    const values = f.restated(await f.run({}, false));
    await refuses(
      f.run({ ...values, DATABASE_URL_UNPOOLED: COPY_URL }, true),
      /not production's pinned host/,
      '--apply refuses a copy of production on another host (the pin)',
    );
    await refuses(
      f.run({ ...values, DATABASE_URL_UNPOOLED: PREVIEW_URL }, true),
      /preview database: --apply does not run against the preview/,
      '--apply refuses the preview',
    );
    await refuses(
      f.run({ ...values, [EXPECT_ERASED_ROWS]: undefined }, true),
      new RegExp(`needs ${EXPECT_ERASED_ROWS}`),
      `--apply refuses without ${EXPECT_ERASED_ROWS}`,
    );
    const untouched = new Proxy(
      {},
      {
        get() {
          throw new Error(`${tag}: the entry reached the database`);
        },
      },
    ) as unknown as Database;
    await refuses(
      f.run({ ...values, [spec.expect]: undefined }, true, untouched),
      new RegExp(`^--apply needs ${spec.expect}, .*; nothing erased$`),
      `--apply refuses without ${spec.expect}, before it connects (mutation 911)`,
    );
    await refuses(
      f.run(
        { ...values, [EXPECT_ERASED_ROWS]: String(Number(values[EXPECT_ERASED_ROWS]) + 1) },
        true,
      ),
      new RegExp(`but ${EXPECT_ERASED_ROWS} is `),
      '--apply refuses a total unlike the dry run, with the right digest',
    );
    assert.deepEqual(await graphCounts(tx), before, `${tag}: a refused removal erases nothing`);
  });

  // A check non-zero, each half alone and then both: the dry run names it and prints no digest and
  // no apply values, against production too; --apply refuses as the core's typed refusal.
  for (const plant of ['own', 'foreign', 'both'] as const) {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const values = f.restated(await f.run({}, false));
      const own = plant === 'foreign' ? null : await f.own();
      const foreign = plant === 'own' ? null : await f.foreign();
      const refused = foreign ?? own!;
      const half = foreign ? 'foreign' : 'own';
      const dry = await f.run({}, false);
      const failing = dry.filter((l) => l.startsWith('pre-flight ('));
      assert.ok(
        failing.length === 1 &&
          failing[0].startsWith(`pre-flight (${refused.check}, ${half}) ${refused.count}`) &&
          !failing[0].includes(`, ${half === 'foreign' ? 'own' : 'foreign'})`),
        `${tag}: a dry run with ${plant === 'both' ? 'an own and a foreign row' : `an ${plant} row`} names only the ${half} half (foreign wins; mutation 914) (got: ${failing.join(' | ')})`,
      );
      assert.ok(
        noApplyValues(dry) &&
          oneRemovalOutputParts(dry, spec.heading).block === null &&
          dry.some((l) => l.includes(BLOCKED_SUMMARY)),
        `${tag}: a production dry run with a check non-zero prints no id, no digest and no apply values (${plant}; mutations 908, 910)`,
      );
      await refuses(
        f.run(values, true),
        half === 'foreign'
          ? new RegExp(
              `^pre-flight \\(${refused.check}, foreign\\) found ${refused.count} row\\(s\\) of another household; held for the maintainer`,
            )
          : new RegExp(`^pre-flight \\(${refused.check}, own\\) found ${refused.count} row\\(s\\)`),
        `--apply refuses a check non-zero as the core's typed refusal, naming its half (${plant})`,
      );
    });
  }

  // ── 4 · --apply restates the dry run: a change since refuses on the digest (900–903) ────────────
  await rolledBack(async (tx) => {
    const f = await family(tx);
    const values = f.restated(await f.run({}, false));
    await f.change();
    // The current total beside the old digest, so only the digest can refuse it.
    const now = f.restated(await f.run({}, false));
    const aBefore = await graphRowTexts(tx, A_SCOPE);
    await refuses(
      f.run({ ...values, [EXPECT_ERASED_ROWS]: now[EXPECT_ERASED_ROWS] }, true),
      new RegExp(
        `^${spec.expect} does not match this ${spec.grain}.*: rolled back, nothing erased`,
      ),
      `--apply refuses a change since the dry run, with the current total (${spec.grain === 'workout' ? 'an athlete put on the program; mutations 900, 902' : 'a hidden workout item naming it; mutations 901, 903'})`,
    );
    assert.deepEqual(
      await graphRowTexts(tx, A_SCOPE),
      aBefore,
      `${tag}: a refused digest changes no row of A`,
    );
    assert.notEqual(
      now[spec.expect],
      values[spec.expect],
      `${tag}: a fresh dry run prints a new digest after the change`,
    );
  });

  // ── 5 · What every run printed: an id only in a production dry run's block; never a name ───────
  let blocks = 0;
  for (const { what, lines, ids } of seen) {
    const parts = oneRemovalOutputParts(lines, spec.heading);
    if (!ids) {
      assert.equal(parts.block, null, `${tag}: only a production dry run prints ids (${what})`);
    } else if (parts.block !== null) {
      blocks += 1;
      assert.ok(
        parts.block.every(
          (l) =>
            l === '  none' ||
            l === KEPT_COPIES_LINE ||
            l === WORKOUT_KEPT_COPIES_LINE ||
            new RegExp(`^  ${UUID.source}$`, 'i').test(l),
        ),
        `${tag}: the id block holds ids only (${what})`,
      );
    }
    for (const line of parts.rest) {
      assert.ok(
        !UUID.test(line) && !/user_/.test(line),
        `${tag}: no public_id or account id outside the id block (${what}: ${line.slice(0, 40)})`,
      );
      const named = [...names].find((n) => line.includes(n));
      assert.equal(
        named,
        undefined,
        `${tag}: no athlete, program, workout or item name in the output (${what}: ${line.slice(0, 40)})`,
      );
    }
  }
  assert.ok(
    blocks > 0 && names.size > 0,
    `${tag}: the privacy check read an id block and the names`,
  );
  console.log(
    `✓ ${tag} removes exactly its one target through a dry run and --apply (household A's other rows and B's unchanged), says NOT FOUND with no id, refuses each bad variable and a list, refuses every other target variable beside it (and every other entry refuses it), prints counts only against the preview and a copy of production, prints each check's halves and no digest or apply values when one is non-zero (a foreign row winning), refuses the pin, a missing total or digest, a check non-zero (typed, by half) and a change since the dry run, and prints an id only in a production dry run's block, never a name`,
  );
}

// ── CAT-3 R1: the fresh start's step 5, and R4's counts ─────────────────────────────────────────
//
// Inside `rolledBack`, so every movement is back for anything after this module. The verify
// database's seeded entries and prescriptions point at legacy rows, so the success path first
// repoints them at a planted catalog row: what is left is exactly the shape step 5 meets after step 3.

const NO_LEGACY_ENV = Object.fromEntries(
  Object.values(LEGACY_COUNT_ENV).map((k) => [k, undefined]),
) as Record<string, undefined>;

/** The legacy rows by a hand predicate, independent of the entry's: global, and no modality or a seed id. */
async function legacyByHand(tx: VerifyTx) {
  const seedIds = [...MOVEMENT_SEED_PUBLIC_IDS];
  const [row] = rowsOf<{ movements: number; equipment: number; muscles: number }>(
    await tx.execute(sql`
      WITH l AS (
        SELECT id FROM movements
         WHERE household_id IS NULL
           AND (modality IS NULL OR public_id::text IN (${sql.join(
             seedIds.map((id) => sql`${id}`),
             sql`, `,
           )})))
      SELECT (SELECT count(*)::int FROM l) AS movements,
             (SELECT count(*)::int FROM movement_equipment WHERE movement_id IN (SELECT id FROM l)) AS equipment,
             (SELECT count(*)::int FROM movement_muscles WHERE movement_id IN (SELECT id FROM l)) AS muscles`),
  );
  return row!;
}

/** The three counts a dry run printed, by its own words. */
function printedCounts(lines: readonly string[]) {
  const n = (what: string) =>
    Number(
      new RegExp(`^would delete (\\d+) ${what}`).exec(
        lines.find((l) => l.includes(` ${what}`)) ?? '',
      )?.[1],
    );
  return {
    movements: n('legacy movements row'),
    equipment: n('movement_equipment row'),
    muscles: n('movement_muscles row'),
  };
}

async function verifyLegacyMovementDeletion(): Promise<void> {
  // (1) The reader against this module's hand list: a new FK into movements turns both red together.
  const fks = knownRows(await foreignKeysIntoMovements(db), (fk) => ({
    table: movementFkTable(fk),
    key: fk.name,
  }));
  assert.deepEqual(
    sorted(fks.map(movementFkTable)),
    sorted([...CENSUS_REFERENCE_TABLES, ...MOVEMENT_JOIN_TABLES]),
    "CAT-3 R1: the FKs into movements (pg_constraint) are exactly the census's tables plus the two join tables",
  );
  assert.ok(
    fks.every(
      (f) => f.columns.length === 1 && f.referencedColumns.join() === 'id' && f.deleteRule === 'a',
    ),
    'CAT-3 R1: every FK into movements today is one NO ACTION column onto movements.id',
  );
  // The census's hand list is the tables its joins read, not a third copy beside them.
  const census = readFileSync(
    new URL('../../src/queries/movement-ownership.ts', import.meta.url),
    'utf8',
  );
  const joins = census.slice(
    census.indexOf('const entryMovementRefs = '),
    census.indexOf('/**', census.indexOf('const prescriptionMovementRefs = ')),
  );
  assert.deepEqual(
    sorted([...joins.matchAll(/select count\(\*\)::int from (\w+) \w+\s/g)].map((m) => m[1]!)),
    sorted(CENSUS_REFERENCE_TABLES),
    "CAT-3 R1: CENSUS_REFERENCE_TABLES is exactly the tables the census's two joins read",
  );
  // Step 5 deletes join rows; a key INTO a join table would be a third level it does not read.
  const intoJoins = knownRows(
    rowsOf<{ fk: string; child: string }>(
      await db.execute(sql`
      SELECT conname AS fk, conrelid::regclass::text AS child FROM pg_constraint
       WHERE contype = 'f'
         AND confrelid IN ('public.movement_equipment'::regclass, 'public.movement_muscles'::regclass)`),
    ),
    (k) => ({ table: k.child, key: k.fk }),
  ).length;
  assert.equal(
    intoJoins,
    0,
    'CAT-3 R1: no foreign key points into movement_equipment or movement_muscles',
  );

  // (2) The lock and the locked-ids delete, from the source: PGlite has one connection, so no proof
  // can show a row committed after the lock (2a's lock mode is pinned the same way).
  const src = readFileSync(new URL('../corrections/registry.ts', import.meta.url), 'utf8');
  const start = src.indexOf('const deleteLegacyMovements: Correction = {');
  const entry = src.slice(start, src.indexOf('export const CORRECTIONS', start));
  const at = (needle: string) => entry.indexOf(needle);
  assert.ok(
    start >= 0 && at("for('update')") > 0,
    'CAT-3 R1: step 5 locks the legacy rows FOR UPDATE',
  );
  assert.ok(
    at('setLocalTimeouts(tx') >= 0 && at('setLocalTimeouts(tx') < at("for('update')"),
    'CAT-3 R1: step 5 sets its timeouts before it locks',
  );
  assert.ok(
    at("for('update')") < at('movementReferenceCounts(tx') &&
      at("for('update')") < at('foreignKeysIntoMovements(tx') &&
      at("for('update')") < at('legacyCounts(tx'),
    'CAT-3 R1: step 5 re-reads the keys, the references and the counts under the lock',
  );
  for (const target of [
    'schema.movementEquipment.movementId',
    'schema.movementMuscles.movementId',
    'schema.movements.id',
  ]) {
    assert.ok(
      entry.includes(`.where(inArray(${target}, locked))`),
      `CAT-3 R1: step 5 deletes by the locked ids only (${target})`,
    );
  }
  assert.equal(
    (entry.match(/\.delete\(/g) ?? []).length,
    3,
    'CAT-3 R1: step 5 runs exactly three deletes, each by the locked ids',
  );

  const step5 = correctionNamed(DELETE_LEGACY_MOVEMENTS_NAME);
  await rolledBack(async (tx) => {
    const asDb = tx as unknown as Database;
    const run = (env: Record<string, string | undefined>, apply: boolean, sink?: string[]) =>
      withEnv(
        { ...NO_LEGACY_ENV, DATABASE_URL: undefined, DATABASE_URL_UNPOOLED: REMOTE, ...env },
        () => step5.run(asDb, apply),
        sink,
      );
    const expectEnv = (c: { movements: number; equipment: number; muscles: number }) => ({
      [LEGACY_COUNT_ENV.movements]: String(c.movements),
      [LEGACY_COUNT_ENV.equipment]: String(c.equipment),
      [LEGACY_COUNT_ENV.muscles]: String(c.muscles),
    });
    const movementCount = async () =>
      rowsOf<{ n: number }>(await tx.execute(sql`SELECT count(*)::int AS n FROM movements`))[0]!.n;

    // The plant: a catalog row with join rows (must survive); a legacy row with NO modality and join
    // rows (D2-N1, defensive: `IS NOT TRUE` keeps it selected under a predicate that could be NULL); a seed row hand-UPDATEd to
    // carry a modality (D3's count 2, must go); a household's own row (must survive).
    const plantJoins = async (movementId: number) => {
      await tx
        .insert(schema.movementEquipment)
        .values({ movementId, equipmentCode: EQUIPMENT.at(-1)! });
      await tx
        .insert(schema.movementMuscles)
        .values({ movementId, muscleCode: MUSCLES.at(-1)!, role: MUSCLE_ROLE.primary });
    };
    const [catalog] = await tx
      .insert(schema.movements)
      .values({
        publicId: newId(),
        slug: 'cat3_r1_catalog',
        name: 'cat3_r1_catalog',
        modality: MODALITY.skill,
      })
      .returning({ id: schema.movements.id });
    await plantJoins(catalog!.id);
    const [legacy] = await tx
      .insert(schema.movements)
      .values({
        publicId: newId(),
        slug: 'cat3_r1_legacy',
        name: 'cat3_r1_legacy',
        pattern: MOVEMENT_PATTERNS[0],
      })
      .returning({ id: schema.movements.id });
    await plantJoins(legacy!.id);
    // CAT-3 F1-i: a fixtures database holds no old built-in, so the seed rows step 5 meets are planted
    // here, as production held them before the fresh start.
    await plantLegacyGlobals(tx);
    const [handUpdated] = rowsOf<{ id: number }>(
      await tx.execute(sql`
        UPDATE movements SET modality = ${MODALITY.skill}
         WHERE id = (SELECT id FROM movements WHERE household_id IS NULL AND public_id::text IN (${sql.join(
           [...MOVEMENT_SEED_PUBLIC_IDS].map((id) => sql`${id}`),
           sql`, `,
         )}) ORDER BY id LIMIT 1)
        RETURNING id`),
    );
    assert.ok(handUpdated, 'CAT-3 R1: the verify database holds a legacy seed movement');
    const owner = await newHousehold(tx, 'r1-owner');
    const [owned] = await tx
      .insert(schema.movements)
      .values({
        publicId: newId(),
        slug: 'cat3_r1_owned',
        name: 'cat3_r1_owned',
        householdId: owner,
      })
      .returning({ id: schema.movements.id });

    // Repoint the seed's references from every legacy row to the catalog row.
    const legacyIds = sql`(SELECT id FROM movements WHERE household_id IS NULL AND (modality IS NULL OR id = ${handUpdated.id}))`;
    await tx.execute(
      sql`UPDATE entries SET movement_id = ${catalog!.id} WHERE movement_id IN ${legacyIds}`,
    );
    await tx.execute(
      sql`UPDATE prescriptions SET movement_id = ${catalog!.id} WHERE movement_id IN ${legacyIds}`,
    );

    const byHand = await legacyByHand(tx);
    assert.ok(
      byHand.movements >= 2 && byHand.equipment >= 1,
      'CAT-3 R1: the plant holds legacy rows',
    );

    // The dry run: every count, no refusal, nothing written, counts only.
    const before = await movementCount();
    const dryOut: string[] = [];
    const dry = (await run({}, false, dryOut)).map(lineText);
    assert.deepEqual(
      printedCounts(dry),
      byHand,
      'CAT-3 R1: the dry run finds exactly the legacy rows and their join rows (the NULL-modality row and the hand-updated seed row included)',
    );
    assert.ok(
      dry.some((l) => /^references from entries\.movement_id, hidden rows included: 0$/.test(l)) &&
        dry.some((l) =>
          /^references from prescriptions\.movement_id, hidden rows included: 0$/.test(l),
        ),
      'CAT-3 R1: the dry run prints each reference count',
    );
    assert.ok(
      !dry.some((l) => l.startsWith('would refuse')),
      'CAT-3 R1: the dry run sees no refusal',
    );
    assert.equal(await movementCount(), before, 'CAT-3 R1: the dry run deletes nothing');

    // Each refusal, in a savepoint, under --apply with the dry run's counts; nothing deleted after it.
    const refusesApply = async (
      what: string,
      plant: (sp: VerifyTx) => Promise<void>,
      why: RegExp,
    ) => {
      await rolledBack(async (sp) => {
        await plant(sp);
        const spDb = sp as unknown as Database;
        const dryHere = (await withEnv(NO_LEGACY_ENV, () => step5.run(spDb, false))).map(lineText);
        assert.ok(
          dryHere.some((l) => l.startsWith('would refuse --apply: ') && why.test(l)),
          `CAT-3 R1: the dry run says --apply would refuse ${what}`,
        );
        assert.ok(
          dryHere.some((l) => l.startsWith('--apply would refuse (see the note above)')) &&
            !dryHere.some((l) => l.includes('EXPECT_LEGACY_')),
          `CAT-3 R1: a dry run that would refuse offers no counts to apply with (${what})`,
        );
        await assert.rejects(
          withEnv({ ...NO_LEGACY_ENV, DATABASE_URL_UNPOOLED: REMOTE, ...expectEnv(byHand) }, () =>
            step5.run(spDb, true),
          ),
          why,
          `CAT-3 R1: --apply refuses ${what}`,
        );
        const [{ n }] = rowsOf<{ n: number }>(
          await sp.execute(sql`SELECT count(*)::int AS n FROM movements`),
        );
        assert.equal(n, before, `CAT-3 R1: …and deletes nothing (${what})`);
      }, tx);
    };
    await refusesApply(
      'a reference from a table the census does not list, naming it',
      async (sp) => {
        await sp.execute(
          sql`CREATE TABLE cat3_r1_scratch (id int PRIMARY KEY, mv bigint REFERENCES movements (id))`,
        );
        await sp.execute(sql`INSERT INTO cat3_r1_scratch VALUES (1, ${legacy!.id})`);
      },
      /cat3_r1_scratch\.mv: 1 row\(s\) still reference/,
    );
    await refusesApply(
      'a hidden entry on a legacy row',
      async (sp) => {
        const [hidden] = rowsOf<{ id: number }>(
          await sp.execute(sql`
            UPDATE entries SET movement_id = ${legacy!.id}, deleted_at = now()
             WHERE id = (SELECT id FROM entries WHERE movement_id IS NOT NULL ORDER BY id LIMIT 1)
            RETURNING id`),
        );
        assert.ok(hidden, 'CAT-3 R1: the verify database holds a strength entry to hide');
      },
      /entries\.movement_id: 1 row\(s\) still reference/,
    );
    await refusesApply(
      'a multi-column FK into movements, never skipping it',
      async (sp) => {
        await sp.execute(sql`ALTER TABLE movements ADD CONSTRAINT cat3_r1_pair UNIQUE (id, slug)`);
        await sp.execute(
          sql`CREATE TABLE cat3_r1_pairs (mv bigint, slug text, FOREIGN KEY (mv, slug) REFERENCES movements (id, slug))`,
        );
      },
      /from cat3_r1_pairs into movements is not one column onto movements\.id/,
    );
    await refusesApply(
      'an FK into movements that does not abort a delete',
      async (sp) => {
        await sp.execute(
          sql`CREATE TABLE cat3_r1_setnull (mv bigint REFERENCES movements (id) ON DELETE SET NULL)`,
        );
      },
      /from cat3_r1_setnull into movements does not abort a delete/,
    );

    // A deleted count short of the locked count rolls back: a trigger that skips the planted legacy
    // row's delete (on movements only; on a join table the movement's delete would abort 23503 first).
    await rolledBack(async (sp) => {
      await sp.execute(sql`
        CREATE FUNCTION cat3_r1_skip() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF OLD.slug = 'cat3_r1_legacy' THEN RETURN NULL; END IF;
          RETURN OLD;
        END $$`);
      await sp.execute(
        sql`CREATE TRIGGER cat3_r1_skip BEFORE DELETE ON movements FOR EACH ROW EXECUTE FUNCTION cat3_r1_skip()`,
      );
      const spDb = sp as unknown as Database;
      await assert.rejects(
        withEnv({ ...NO_LEGACY_ENV, DATABASE_URL_UNPOOLED: REMOTE, ...expectEnv(byHand) }, () =>
          step5.run(spDb, true),
        ),
        /not the locked count: rolled back/,
        'CAT-3 R1: --apply refuses when the delete removes fewer movements than it locked',
      );
      const [{ n }] = rowsOf<{ n: number }>(
        await sp.execute(sql`SELECT count(*)::int AS n FROM movements`),
      );
      assert.equal(n, before, 'CAT-3 R1: …and deletes nothing (the short delete)');
    }, tx);

    // --apply reads the direct string only: unset, with a DATABASE_URL beside it, refuses.
    await assert.rejects(
      run({ ...expectEnv(byHand), DATABASE_URL_UNPOOLED: undefined, DATABASE_URL: REMOTE }, true),
      /DATABASE_URL_UNPOOLED is not set/,
      'CAT-3 R1: --apply refuses without DATABASE_URL_UNPOOLED, never falling back to DATABASE_URL',
    );
    await assert.rejects(
      run({ ...expectEnv(byHand), [LEGACY_COUNT_ENV.equipment]: '1.5' }, true),
      /EXPECT_LEGACY_EQUIPMENT is not a whole number/,
      'CAT-3 R1: --apply refuses a malformed count',
    );

    // --apply without the counts, or with another one, refuses; nothing deleted.
    await assert.rejects(
      run({}, true),
      /--apply needs EXPECT_LEGACY_MOVEMENTS/,
      'CAT-3 R1: a bare --apply refuses',
    );
    await assert.rejects(
      run(expectEnv({ ...byHand, movements: byHand.movements + 1 }), true),
      /EXPECT_LEGACY_MOVEMENTS is \d+: rolled back, nothing deleted/,
      'CAT-3 R1: --apply with another movements count refuses',
    );
    await assert.rejects(
      run(expectEnv({ ...byHand, muscles: byHand.muscles + 1 }), true),
      /EXPECT_LEGACY_MUSCLES is \d+: rolled back, nothing deleted/,
      'CAT-3 R1: --apply with another muscles count refuses',
    );
    assert.equal(
      await movementCount(),
      before,
      'CAT-3 R1: after a refused --apply nothing is deleted',
    );

    // The deletion.
    const appliedOut: string[] = [];
    const applied = (await run(expectEnv(byHand), true, appliedOut)).map(lineText);
    assert.deepEqual(
      await legacyByHand(tx),
      { movements: 0, equipment: 0, muscles: 0 },
      'CAT-3 R1: --apply deletes every legacy row and its join rows',
    );
    assert.equal(
      await movementCount(),
      before - byHand.movements,
      "CAT-3 R1: --apply deletes exactly the dry run's movements",
    );
    const survivors = rowsOf<{ id: number; eq: number; mu: number }>(
      await tx.execute(sql`
        SELECT m.id::int AS id,
               (SELECT count(*)::int FROM movement_equipment e WHERE e.movement_id = m.id) AS eq,
               (SELECT count(*)::int FROM movement_muscles u WHERE u.movement_id = m.id) AS mu
          FROM movements m WHERE m.id IN (${catalog!.id}, ${owned!.id}) ORDER BY m.id`),
    );
    assert.deepEqual(
      survivors.map((r) => [r.id, r.eq, r.mu]),
      [
        [catalog!.id, 1, 1],
        [owned!.id, 0, 0],
      ],
      "CAT-3 R1: a catalog row and its join rows, and a household's own row, survive",
    );
    for (const line of [...dry, ...dryOut, ...applied, ...appliedOut]) {
      assert.ok(
        !UUID.test(line) && !/cat3_r1_/.test(line),
        `CAT-3 R1: no public_id or slug is printed: ${line.slice(0, 40)}`,
      );
    }

    // A second run deletes nothing: the dry run and --apply (with no counts) both say so.
    const again = (await run({}, false)).map(lineText);
    assert.ok(
      again.some((l) => l.includes('nothing to do')),
      'CAT-3 R1: a dry run after the deletion says there is nothing to do',
    );
    const againApplied = (await run({}, true)).map(lineText);
    assert.ok(
      againApplied.some((l) => l.includes('nothing to do')),
      'CAT-3 R1: a second --apply deletes nothing and needs no counts',
    );
  });
  console.log(
    '✓ CAT-3 R1: step 5 deletes the legacy movements only, refuses any reference the catalog shows, ties --apply to its dry run, and prints counts only',
  );
}

/** One R4 line's numbers, by its label. */
async function r4Counts(tx: VerifyTx, n: 1 | 2 | 3 | 4): Promise<number[]> {
  const report = correctionNamed(MOVEMENTS_OWNERSHIP_REPORT_NAME);
  const lines = (await report.run(tx as unknown as Database, false)).map(lineText);
  const line = lines.find((l) => l.startsWith(`R4 (${n}) `)) ?? '';
  assert.ok(line, `CAT-3 R1: the report prints R4 (${n})`);
  return [...line.slice(line.lastIndexOf(':')).matchAll(/\d+/g)].map((m) => Number(m[0]));
}

async function verifyFreshStartCounts(): Promise<void> {
  await rolledBack(async (tx) => {
    // (1) hidden rows included: hiding a seeded household changes nothing; re-keying a seeded athlete
    // takes one off.
    const [h1, p1] = await r4Counts(tx, 1);
    assert.equal(h1, 1, 'CAT-3 R1: R4 (1) counts the one seeded household here');
    await tx
      .update(schema.households)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.households.publicId, SEED_HOUSEHOLD_PUBLIC_ID));
    const seedProfiles = rowsOf<{ id: number }>(
      await tx.execute(sql`
        SELECT id FROM profiles WHERE public_id::text IN (${sql.join(
          [...SEED_PUBLIC_IDS].map((id) => sql`${id}`),
          sql`, `,
        )}) ORDER BY id LIMIT 2`),
    );
    assert.equal(seedProfiles.length, 2, 'CAT-3 R1: the verify database holds two seeded profiles');
    await tx
      .update(schema.profiles)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.profiles.id, seedProfiles[0]!.id));
    assert.deepEqual(
      await r4Counts(tx, 1),
      [h1, p1!],
      'CAT-3 R1: R4 (1) counts a hidden seed household and a hidden seed profile',
    );
    await tx
      .update(schema.profiles)
      .set({ publicId: newId() })
      .where(eq(schema.profiles.id, seedProfiles[1]!.id));
    assert.deepEqual(
      await r4Counts(tx, 1),
      [h1, p1! - 1],
      'CAT-3 R1: R4 (1) counts seed-namespace profiles by public_id',
    );

    // (2) every row, a modality or not; (3) global rows that are not catalog rows. CAT-3 F1-i: the seed
    // rows are planted, since a fixtures database holds none.
    await plantLegacyGlobals(tx);
    const [m2] = await r4Counts(tx, 2);
    const [m3] = await r4Counts(tx, 3);
    await tx.execute(sql`
      UPDATE movements SET modality = ${MODALITY.skill}
       WHERE id = (SELECT id FROM movements WHERE household_id IS NULL AND modality IS NULL
                     AND public_id::text IN (${sql.join(
                       [...MOVEMENT_SEED_PUBLIC_IDS].map((id) => sql`${id}`),
                       sql`, `,
                     )}) ORDER BY id LIMIT 1)`);
    assert.deepEqual(
      [...(await r4Counts(tx, 2)), ...(await r4Counts(tx, 3))],
      [m2!, m3! - 1],
      'CAT-3 R1: R4 (2) still counts a seed row given a modality; R4 (3) no longer does',
    );

    // (4) read from the table: a catalog row on a missing slug takes one off; a household's row on one
    // does not.
    const [m4] = await r4Counts(tx, 4);
    const held = new Set(
      rowsOf<{ slug: string }>(await tx.execute(sql`SELECT slug FROM movements`)).map(
        (r) => r.slug,
      ),
    );
    const [free, other, plain, hiddenSlug] = [...CATALOG_SLUGS].filter((slug) => !held.has(slug));
    assert.ok(
      free && other && plain && hiddenSlug,
      'CAT-3 R1: four catalog slugs have no row here',
    );
    await tx.insert(schema.movements).values({
      publicId: newId(),
      slug: plain,
      name: plain,
      pattern: MOVEMENT_PATTERNS[0],
    });
    assert.deepEqual(
      await r4Counts(tx, 4),
      [m4!],
      'CAT-3 R1: R4 (4) does not count a global row with no modality as a catalog row',
    );
    await tx.insert(schema.movements).values({
      publicId: newId(),
      slug: hiddenSlug,
      name: hiddenSlug,
      modality: MODALITY.skill,
      deletedAt: sql`now()`,
    });
    assert.deepEqual(
      await r4Counts(tx, 4),
      [m4!],
      'CAT-3 R1: R4 (4) does not count a hidden catalog row as present',
    );
    const owner = await newHousehold(tx, 'r1-r4-owner');
    await tx
      .insert(schema.movements)
      .values({ publicId: newId(), slug: other, name: other, householdId: owner });
    assert.deepEqual(
      await r4Counts(tx, 4),
      [m4!],
      "CAT-3 R1: R4 (4) does not count a household's row as a catalog row",
    );
    await tx
      .insert(schema.movements)
      .values({ publicId: newId(), slug: free, name: free, modality: MODALITY.skill });
    assert.deepEqual(
      await r4Counts(tx, 4),
      [m4! - 1],
      'CAT-3 R1: R4 (4) counts catalog slugs with no live global catalog row, read from the table',
    );
  });
  console.log(
    '✓ CAT-3 R1: the report prints the fresh start’s four counts, each read from the table',
  );
}
