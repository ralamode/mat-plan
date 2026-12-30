import { type SQL, sql } from 'drizzle-orm';
import { getTableConfig, type PgColumn, type PgTable } from 'drizzle-orm/pg-core';

import * as schema from '../schema';
import type { HouseholdScope } from '../scope';
import type {
  ItemPreflightCheck,
  PreflightCheck,
  ProgramPreflightCheck,
  WorkoutPreflightCheck,
  WorkoutRef,
} from './preflight';
import {
  admissionInHousehold,
  householdMemberInHousehold,
  householdRowIs,
  inHousehold,
  movementInHousehold,
  programBlockInHousehold,
} from '../writers/ownership';

/**
 * The household graph (`PRIV-3` PR 1): every table that holds a household's data, in the order a
 * delete must walk it, each with the predicate that selects one household's rows.
 *
 * **What it is for.** Erasing a household, or one athlete inside it, is a sequence of `DELETE`s that
 * must name every table and must run child before parent, or a foreign key aborts it. That list was a
 * hand table in `docs/runbooks.md`; this is the list as code, so a proof can hold it against the
 * catalog. `OPS-3`'s restore walks the same list: forward to extract, reversed to re-insert.
 *
 * **What proves it** (`db:verify`, `scripts/verify/erasure.ts`):
 *
 * - P1: every table in `public` is in exactly one of `HOUSEHOLD_GRAPH` and `REFERENCE_TABLES`, and
 *   every table with a `household_id` or `profile_id` column is in the graph;
 * - P2: every foreign key into a graph table comes from a graph table at a LOWER index (child before
 *   parent), and the keys whose delete rule is neither `NO ACTION` nor `RESTRICT` are exactly
 *   `NON_ABORTING_EDGES`;
 * - P7: the predicates partition the households — no row is matched by two of them, and a row that
 *   straddles two households is matched by neither;
 * - P2, at program grain (`PRIV-3` PR 3b, R3b-8): `PROGRAM_GRAPH` is the graph's program tables in
 *   graph order, and every foreign key into one of them comes from a table earlier in that walk or
 *   is in `PROGRAM_EDGES`, exactly; at the workout and item grains (`PRIV-3` PR 3c, R3c-8) the same
 *   for `WORKOUT_GRAPH` against `WORKOUT_EDGES` and `ITEM_GRAPH` against `ITEM_EDGES`;
 * - P8: at athlete grain, the household form selects the same rows as `ATHLETE_GRAPH`'s scopes.
 *   ⚠️ Only on data with no straddling row: an athlete's target or assignment on another
 *   household's program is taken by the per-profile scope and left by the `AND`. "Erase one
 *   athlete"'s pre-flight 2 refuses such a row before any delete, which is what makes the two agree.
 *
 * **Why three rows use `AND`.** `prescription_targets` and `program_assignments` each point at a
 * profile AND at a program, and `workout_moves` at a profile AND at an assignment; the two can belong
 * to different households (no writer makes one, but the schema allows it). The predicate requires
 * both to be the household's. A straddling row is then
 * matched by neither household and is left behind, so the delete of the parent it points into aborts
 * with `23503`: the erasure fails closed instead of taking another family's row. `OR` would delete it.
 *
 * **Never a `deleted_at` conjunct.** A hidden row is still a row the erasure removes
 * (`scripts/corrections/README.md`, the deletion rules).
 *
 * Not re-exported from `src/index.ts`: nothing in the app erases a household.
 */

/** One table of the graph and the rows of it that belong to a household. */
export type HouseholdGraphTable = {
  readonly table: PgTable & { id: PgColumn };
  /** The household's rows of `table`. Hidden rows included; never a `deleted_at` conjunct. */
  readonly householdRows: (scope: HouseholdScope) => SQL;
};

/** A condition on an id expression: "this id is one of the rows a check is about". */
export type IdIn = (id: SQL) => SQL;

/** The graph's own predicate for `t`'s household rows. Throws for a table outside the graph. */
export function householdRowsOf(t: PgTable, scope: HouseholdScope): SQL {
  const g = HOUSEHOLD_GRAPH.find((x) => x.table === t);
  if (!g) throw new Error(`PRIV-3: ${graphTableName(t)} is not in HOUSEHOLD_GRAPH`);
  return g.householdRows(scope);
}

/** `id IN (the household's rows of t)`, by the graph's own predicate. Throws as `householdRowsOf`. */
export function householdIdsOf(t: PgTable & { id: PgColumn }, scope: HouseholdScope): IdIn {
  const where = householdRowsOf(t, scope);
  return (id) => sql`${id} IN (SELECT ${t.id} FROM ${t} WHERE ${where})`;
}

/** The table's SQL name, from drizzle's own config, so no name is re-typed beside its table. */
export function graphTableName(t: PgTable): string {
  return getTableConfig(t).name;
}

// ── The athlete grain: one profile's rows (FAM-1 step 5) ─────────────────────────────────────────

/**
 * 🔴 **"Erase one athlete" as ONE ordered list** (FAM-1 step 5; ADR 0007 A2 §8, §10): child before
 * parent; a hidden row is still erased, so no `deleted_at` filter anywhere. Each scope selects one
 * profile's rows by its internal id. The runbook types no table of it: `erase-athlete` runs it
 * through the core (`PRIV-3` 3-ii), and the runbook points at the household's reference table for
 * the order. P2 requires it to be `HOUSEHOLD_GRAPH`'s athlete-grain tables in graph order.
 *
 * ⚠️ The scopes take an internal id and check no household. The erasure core (`erase.ts`, `PRIV-3`
 * PR 3-i) resolves `p` from a `public_id` inside its `HouseholdScope` first, and ANDs each scope with
 * the table's household form, so a scope here can never reach outside the household.
 */
const P_ENTRIES = (p: number) => sql`(SELECT id FROM entries WHERE profile_id = ${p})`;
const P_SESSIONS = (p: number) => sql`(SELECT id FROM sessions WHERE profile_id = ${p})`;
const P_ASSIGNMENTS = (p: number) =>
  sql`(SELECT id FROM program_assignments WHERE profile_id = ${p})`;
export const ATHLETE_GRAPH = [
  {
    table: 'entry_set_quantities',
    scope: (p: number) =>
      sql`entry_set_id IN (SELECT id FROM entry_sets WHERE entry_id IN ${P_ENTRIES(p)})`,
  },
  { table: 'entry_sets', scope: (p: number) => sql`entry_id IN ${P_ENTRIES(p)}` },
  { table: 'entries', scope: (p: number) => sql`profile_id = ${p}` },
  { table: 'supersets', scope: (p: number) => sql`session_id IN ${P_SESSIONS(p)}` },
  { table: 'sessions', scope: (p: number) => sql`profile_id = ${p}` },
  { table: 'day_readiness', scope: (p: number) => sql`profile_id = ${p}` },
  { table: 'ramp_targets', scope: (p: number) => sql`profile_id = ${p}` },
  { table: 'workout_moves', scope: (p: number) => sql`profile_id = ${p}` },
  { table: 'prescription_targets', scope: (p: number) => sql`profile_id = ${p}` },
  {
    table: 'program_assignment_weekdays',
    scope: (p: number) => sql`assignment_id IN ${P_ASSIGNMENTS(p)}`,
  },
  { table: 'program_assignments', scope: (p: number) => sql`profile_id = ${p}` },
  { table: 'profiles', scope: (p: number) => sql`id = ${p}` },
] as const;
export const ATHLETE_GRAPH_TABLES = ATHLETE_GRAPH.map((r) => r.table);

/** Whether a graph table is athlete grain: one of `ATHLETE_GRAPH`'s tables. Derived, never stored. */
export function isAthleteGrain(name: string): boolean {
  return (ATHLETE_GRAPH_TABLES as readonly string[]).includes(name);
}

// ── The program grain: a list of the household's template programs (`PRIV-3` PR 3b) ─────────────

/** `IN (…)` over a list of internal block ids. The core never builds one from an empty list. */
export const blockList = (blocks: readonly number[]) =>
  sql`(${sql.join(
    blocks.map((b) => sql`${b}`),
    sql`, `,
  )})`;

/**
 * 🔴 **"Remove a program" as ONE ordered list** (`PRIV-3` PR 3b, the plan's R3b-2): the rows a
 * template program owns, child before parent, each scope selecting the rows of a list of blocks by
 * their internal ids. A hidden row is still removed, so no `deleted_at` filter anywhere.
 *
 * The program's athlete-grain rows (`prescription_targets`, `workout_moves`,
 * `program_assignment_weekdays`, `program_assignments`) are NOT walked: after the athlete erasure
 * any row there is another athlete's, so the core refuses it (`programRefsRows`'s `assignments`,
 * `targets` and `moves`), never deletes it. P2 requires the list to be `HOUSEHOLD_GRAPH`'s order; R3b-8 holds every foreign key into it
 * against the walk and `PROGRAM_EDGES`.
 *
 * ⚠️ As `ATHLETE_GRAPH`, the scopes check no household: the core resolves the blocks inside its
 * scope through `templateBlockIn` and ANDs each scope with the table's household form.
 */
export const PROGRAM_GRAPH = [
  {
    table: 'prescription_quantities',
    scope: (b: readonly number[]) =>
      sql`prescription_id IN (SELECT id FROM prescriptions WHERE block_id IN ${blockList(b)})`,
  },
  { table: 'prescriptions', scope: (b: readonly number[]) => sql`block_id IN ${blockList(b)}` },
  {
    table: 'block_day_workouts',
    scope: (b: readonly number[]) => sql`block_id IN ${blockList(b)}`,
  },
  { table: 'workouts', scope: (b: readonly number[]) => sql`block_id IN ${blockList(b)}` },
  { table: 'program_blocks', scope: (b: readonly number[]) => sql`id IN ${blockList(b)}` },
] as const;
export const PROGRAM_GRAPH_TABLES = PROGRAM_GRAPH.map((r) => r.table);

/** Whether a graph table is program grain: one of `PROGRAM_GRAPH`'s tables. Derived, never stored. */
export function isProgramGrain(name: string): boolean {
  return (PROGRAM_GRAPH_TABLES as readonly string[]).includes(name);
}

/**
 * 🔴 **Every foreign key into a `PROGRAM_GRAPH` table that the walk does not delete first**, by
 * constraint name, with the check that refuses a row of it (`PROGRAM_PREFLIGHT_CHECKS`). The other
 * keys into the program's tables come from a `PROGRAM_GRAPH` table earlier in the walk. R3b-8
 * (`db:verify`) holds the two sets against `pg_constraint`, exactly: a new table pointing at a
 * program's rows turns it red until it is mapped to a check (migration (c)'s `workout_moves`, mapped
 * to `moves`).
 */
export const PROGRAM_EDGES = {
  program_assignments_block_id_program_blocks_id_fk: 'assignments',
  prescription_targets_prescription_id_prescriptions_id_fk: 'targets',
  sessions_workout_id_workouts_id_fk: 'sessions',
  entries_prescription_id_prescriptions_id_fk: 'entries',
  workouts_copied_from_workout_id_workouts_id_fk: 'copies',
  workout_moves_workout_id_workouts_id_fk: 'moves',
} as const satisfies Record<string, ProgramPreflightCheck>;

// ── The workout grain: one workout of one of the household's template programs (`PRIV-3` PR 3c) ──

type ProgramGraphTable = (typeof PROGRAM_GRAPH)[number]['table'];

/**
 * The workout grain's scope for every `PROGRAM_GRAPH` table but the block (R3c-1, C5): a scope MAP,
 * so a table added to `PROGRAM_GRAPH` does not compile until the workout grain scopes it (a filtered
 * deep-equal in `db:verify` would be a tautology). Each selects the rows of one workout `W` of block
 * `B` by internal id. **`block_id = B` is implied three times** (by the composite keys
 * `(workout_id, block_id)` of the two child tables, and by `workouts`' primary key): each stays as
 * defence in depth, with no mutation (X9).
 */
const WORKOUT_SCOPES = {
  prescription_quantities: (w: WorkoutRef) =>
    sql`prescription_id IN (SELECT id FROM prescriptions WHERE workout_id = ${w.id} AND block_id = ${w.blockId})`,
  prescriptions: (w: WorkoutRef) => sql`workout_id = ${w.id} AND block_id = ${w.blockId}`,
  block_day_workouts: (w: WorkoutRef) => sql`workout_id = ${w.id} AND block_id = ${w.blockId}`,
  workouts: (w: WorkoutRef) => sql`id = ${w.id} AND block_id = ${w.blockId}`,
} as const satisfies Record<Exclude<ProgramGraphTable, 'program_blocks'>, (w: WorkoutRef) => SQL>;

/**
 * 🔴 **"Remove one workout" as ONE ordered list** (`PRIV-3` PR 3c, the plan's R3c-1): `PROGRAM_GRAPH`'s
 * order without the block, each table scoped by `WORKOUT_SCOPES`. A hidden row is still removed, so no
 * `deleted_at` filter anywhere. The block itself is never walked: the core locks it first through a
 * lock-only scope (`erase.ts` → `LOCK_SCOPES`). As `PROGRAM_GRAPH`, the scopes check no household:
 * the core resolves `W` through the household's template blocks and ANDs each scope with the table's
 * household form.
 */
export const WORKOUT_GRAPH = PROGRAM_GRAPH.flatMap((r) =>
  r.table === 'program_blocks' ? [] : [{ table: r.table, scope: WORKOUT_SCOPES[r.table] }],
);
export const WORKOUT_GRAPH_TABLES = WORKOUT_GRAPH.map((r) => r.table);

/** Whether a graph table is workout grain: one of `WORKOUT_GRAPH`'s tables. Derived, never stored. */
export function isWorkoutGrain(name: string): boolean {
  return (WORKOUT_GRAPH_TABLES as readonly string[]).includes(name);
}

/**
 * 🔴 **Every foreign key into a `WORKOUT_GRAPH` table that the walk does not delete first**, by
 * constraint name, with the check that refuses a row of it (`WORKOUT_PREFLIGHT_CHECKS`): as
 * `PROGRAM_EDGES` less the assignment key, which points at the block (the workout grain's
 * `assignments` check, foreign only, guards no key: the walk deletes no assignment). `workouts`' own
 * copy key is here because the walk deletes `workouts` last. R3c-8 holds it against `pg_constraint`,
 * exactly: migration (c)'s `workout_moves` is mapped to `moves` (R3c-7).
 */
export const WORKOUT_EDGES = {
  prescription_targets_prescription_id_prescriptions_id_fk: 'targets',
  sessions_workout_id_workouts_id_fk: 'sessions',
  entries_prescription_id_prescriptions_id_fk: 'entries',
  workouts_copied_from_workout_id_workouts_id_fk: 'copies',
  workout_moves_workout_id_workouts_id_fk: 'moves',
} as const satisfies Record<string, WorkoutPreflightCheck>;

// ── The item grain: one of the household's own typed items (`PRIV-3` PR 3c) ─────────────────────

/**
 * The household's movement `m`, as a subquery: `id = m AND household_id = H`. The join tables are
 * scoped through it, never by `movement_id = m` alone (`runbooks.md`, the typed-item case), so a
 * scope can never reach a shared-catalog row's equipment or muscles (`household_id IS NULL` matches
 * no household).
 */
const householdMovement = (m: number, s: HouseholdScope) =>
  sql`(SELECT ${schema.movements.id} FROM ${schema.movements} WHERE ${schema.movements.id} = ${m} AND ${movementInHousehold(s)})`;

/**
 * 🔴 **"Remove one typed item" as ONE ordered list** (`PRIV-3` PR 3c, the plan's R3c-2): the rows of
 * one of the household's own movements `m`, child before parent, in `HOUSEHOLD_GRAPH`'s order. A
 * hidden row is still removed, so no `deleted_at` filter anywhere.
 *
 * - `prescription_quantities` and `prescriptions`: the prescriptions naming `m` (on the household's
 *   programs, by the core's household conjunct; every one hidden, since a live one refuses);
 * - `movement_equipment`, `movement_muscles`: through `householdMovement`;
 * - `movements`: `id = m AND household_id = H`, exactly one row.
 *
 * 🔴 **Never `household_id = NULL`** (`runbooks.md`, the typed-item case): no scope here, and no
 * statement of the core, ever moves an item into the shared catalog. The core resolves `m` inside its
 * scope and ANDs each scope with the table's household form.
 */
export const ITEM_GRAPH = [
  {
    table: 'prescription_quantities',
    scope: (m: number) =>
      sql`prescription_id IN (SELECT id FROM prescriptions WHERE movement_id = ${m})`,
  },
  { table: 'prescriptions', scope: (m: number) => sql`movement_id = ${m}` },
  {
    table: 'movement_equipment',
    scope: (m: number, s: HouseholdScope) => sql`movement_id IN ${householdMovement(m, s)}`,
  },
  {
    table: 'movement_muscles',
    scope: (m: number, s: HouseholdScope) => sql`movement_id IN ${householdMovement(m, s)}`,
  },
  {
    table: 'movements',
    scope: (m: number, s: HouseholdScope) => sql`id = ${m} AND ${movementInHousehold(s)}`,
  },
] as const;
export const ITEM_GRAPH_TABLES = ITEM_GRAPH.map((r) => r.table);

/** Whether a graph table is item grain: one of `ITEM_GRAPH`'s tables. Derived, never stored. */
export function isItemGrain(name: string): boolean {
  return (ITEM_GRAPH_TABLES as readonly string[]).includes(name);
}

/**
 * 🔴 **Every foreign key into an `ITEM_GRAPH` table that the walk does not delete first**, by
 * constraint name, with the check that refuses a row of it (`ITEM_PREFLIGHT_CHECKS`). `live` and
 * `foreign-prescriptions` guard no edge: both guard the in-walk `prescriptions_movement_id…` key (a
 * live prescription the walk would delete, another household's it would abort on). R3c-8 holds the
 * map against `pg_constraint`, exactly.
 */
export const ITEM_EDGES = {
  entries_movement_id_movements_id_fk: 'logs',
  prescription_targets_prescription_id_prescriptions_id_fk: 'targets',
  entries_prescription_id_prescriptions_id_fk: 'logged-against',
} as const satisfies Record<string, ItemPreflightCheck>;

// ── The household grain: every row of one household ──────────────────────────────────────────────

// The id sets the predicates reach through. Each is the parent's own predicate, so a child can never
// be scoped by a weaker rule than its parent. A two-part predicate carries its own parentheses:
// drizzle's `and()` does not wrap its operands, so a caller's `and(eq(id, n), householdRows(s))`
// must not be able to re-associate it.
const profilesOf = (s: HouseholdScope) =>
  sql`(SELECT ${schema.profiles.id} FROM ${schema.profiles} WHERE ${inHousehold(s)})`;
const blocksOf = (s: HouseholdScope) =>
  sql`(SELECT ${schema.programBlocks.id} FROM ${schema.programBlocks} WHERE ${programBlockInHousehold(s)})`;
const entryRows = (s: HouseholdScope) => sql`${schema.entries.profileId} IN ${profilesOf(s)}`;
const entriesOf = (s: HouseholdScope) =>
  sql`(SELECT ${schema.entries.id} FROM ${schema.entries} WHERE ${entryRows(s)})`;
const entrySetRows = (s: HouseholdScope) => sql`${schema.entrySets.entryId} IN ${entriesOf(s)}`;
const sessionRows = (s: HouseholdScope) => sql`${schema.sessions.profileId} IN ${profilesOf(s)}`;
const prescriptionRows = (s: HouseholdScope) =>
  sql`${schema.prescriptions.blockId} IN ${blocksOf(s)}`;
const prescriptionsOf = (s: HouseholdScope) =>
  sql`(SELECT ${schema.prescriptions.id} FROM ${schema.prescriptions} WHERE ${prescriptionRows(s)})`;
const assignmentRows = (s: HouseholdScope) =>
  sql`(${schema.programAssignments.profileId} IN ${profilesOf(s)} AND ${schema.programAssignments.blockId} IN ${blocksOf(s)})`;
// CAT-3 A1. No `deleted_at` filter, as `blocksOf`: a hidden movement's join rows are still the
// household's, and a global movement (household_id NULL) is matched by no household.
const movementsOf = (s: HouseholdScope) =>
  sql`(SELECT ${schema.movements.id} FROM ${schema.movements} WHERE ${movementInHousehold(s)})`;

/**
 * 🔴 **Every household table, child before parent.** Order is step 4 of the runbook's "Delete a
 * household", renumbered; P2 holds it against `pg_constraint`. Filtered to athlete grain it is `ATHLETE_GRAPH`.
 */
export const HOUSEHOLD_GRAPH: readonly HouseholdGraphTable[] = [
  {
    table: schema.entrySetQuantities,
    householdRows: (s) =>
      sql`${schema.entrySetQuantities.entrySetId} IN (SELECT ${schema.entrySets.id} FROM ${schema.entrySets} WHERE ${entrySetRows(s)})`,
  },
  { table: schema.entrySets, householdRows: entrySetRows },
  { table: schema.entries, householdRows: entryRows },
  {
    table: schema.supersets,
    householdRows: (s) =>
      sql`${schema.supersets.sessionId} IN (SELECT ${schema.sessions.id} FROM ${schema.sessions} WHERE ${sessionRows(s)})`,
  },
  { table: schema.sessions, householdRows: sessionRows },
  {
    table: schema.dayReadiness,
    householdRows: (s) => sql`${schema.dayReadiness.profileId} IN ${profilesOf(s)}`,
  },
  {
    table: schema.rampTargets,
    householdRows: (s) => sql`${schema.rampTargets.profileId} IN ${profilesOf(s)}`,
  },
  {
    // Beta 1 G1 chunk 1 (c). AND: a move of H's athlete on another household's assignment (or of
    // another household's athlete on H's) is matched by neither. No workout conjunct, and nothing ties
    // the workout to the assignment's block yet (a writer-queue proof): a move on H's assignment of
    // another household's workout goes with H, and that household's erasure aborts on the FK first.
    table: schema.workoutMoves,
    householdRows: (s) =>
      sql`(${schema.workoutMoves.profileId} IN ${profilesOf(s)} AND ${schema.workoutMoves.assignmentId} IN (SELECT ${schema.programAssignments.id} FROM ${schema.programAssignments} WHERE ${assignmentRows(s)}))`,
  },
  {
    // AND: a target of H's athlete on another household's prescription is matched by neither.
    table: schema.prescriptionTargets,
    householdRows: (s) =>
      sql`(${schema.prescriptionTargets.profileId} IN ${profilesOf(s)} AND ${schema.prescriptionTargets.prescriptionId} IN ${prescriptionsOf(s)})`,
  },
  {
    table: schema.prescriptionQuantities,
    householdRows: (s) =>
      sql`${schema.prescriptionQuantities.prescriptionId} IN ${prescriptionsOf(s)}`,
  },
  { table: schema.prescriptions, householdRows: prescriptionRows },
  {
    table: schema.blockDayWorkouts,
    householdRows: (s) => sql`${schema.blockDayWorkouts.blockId} IN ${blocksOf(s)}`,
  },
  {
    table: schema.workouts,
    householdRows: (s) => sql`${schema.workouts.blockId} IN ${blocksOf(s)}`,
  },
  {
    table: schema.programAssignmentWeekdays,
    householdRows: (s) =>
      sql`${schema.programAssignmentWeekdays.assignmentId} IN (SELECT ${schema.programAssignments.id} FROM ${schema.programAssignments} WHERE ${assignmentRows(s)})`,
  },
  // AND: an assignment of H's athlete to another household's block is matched by neither.
  { table: schema.programAssignments, householdRows: assignmentRows },
  { table: schema.programBlocks, householdRows: (s) => programBlockInHousehold(s) },
  // CAT-3 A1 (runbook steps 10a, 10b): a library movement's equipment and muscles. Only the rows of a
  // movement the household owns; a global movement's rows are reference data and survive a deletion.
  {
    table: schema.movementEquipment,
    householdRows: (s) => sql`${schema.movementEquipment.movementId} IN ${movementsOf(s)}`,
  },
  {
    table: schema.movementMuscles,
    householdRows: (s) => sql`${schema.movementMuscles.movementId} IN ${movementsOf(s)}`,
  },
  { table: schema.movements, householdRows: (s) => movementInHousehold(s) },
  { table: schema.profiles, householdRows: (s) => inHousehold(s) },
  // Beta 1 G1 chunk 1 (d): a used admission and a join admission name the household. An unused
  // create admission names none, and only the admit correction's purge removes it (K13). Before
  // `household_members`: an unused invite names its sender (`invited_by_member_id`, NO ACTION).
  { table: schema.admissions, householdRows: (s) => admissionInHousehold(s) },
  { table: schema.householdMembers, householdRows: (s) => householdMemberInHousehold(s) },
  { table: schema.households, householdRows: (s) => householdRowIs(s) },
];

/**
 * The reference data: owned by no household, never erased, and what a restore target must already
 * hold before `OPS-3` re-inserts a household into it (with every `household_id IS NULL` movement the
 * household references, and those movements' equipment and muscle rows, which no household's
 * `householdRows` match and an extract therefore never carries).
 *
 * ⚠️ **The fresh start's one exception (`CAT-3` R1):** step 5, `delete-legacy-movements-2026-11-20`,
 * deletes the OLD global movements (not catalog rows) and their join rows, while nothing references
 * them. No erasure does; it is the only path that removes reference data. So an extract taken before
 * the fresh start may name global movements that no longer exist: never restore one after it.
 */
export const REFERENCE_TABLES: readonly PgTable[] = [
  schema.units,
  schema.equipment,
  schema.muscles,
  schema.quantitySlots,
  schema.activityTypeCategories,
  schema.activityTypes,
  schema.metricDefinitions,
];

/**
 * Every foreign key into a graph table whose delete rule is neither `NO ACTION` nor `RESTRICT`, with
 * what makes it safe. Those two abort a delete that would orphan a row, which is the fail-closed
 * default; these do not, so each needs a reason the erasure cannot silently lose or keep a row.
 *
 * - `cascade`: the child is in the graph, below its parent, so the cascade removes only rows the walk
 *   removes anyway;
 * - `e`, `f`, `g`, `j`: `SET NULL` keys, each refused first by the runbook pre-flight of that letter
 *   ("Delete a household", step 3): (e) a workout copied from H's workout into another household,
 *   (f) another household's session of H's workout, (g) another household's entry on H's
 *   prescription, (j) another household's move recorded by a member of H (Beta 1 G1 chunk 1 (c)).
 *   A removed member is only hidden, so their moves keep naming them; H's erasure deletes H's moves
 *   before H's members, and never nulls another household's row. (`i` is retired and never reused.)
 */
export const NON_ABORTING_EDGES = [
  { fk: 'entries_prescription_id_prescriptions_id_fk', guard: 'g' },
  { fk: 'entry_set_quantities_entry_set_id_entry_sets_id_fk', guard: 'cascade' },
  { fk: 'entry_sets_entry_id_entries_id_fk', guard: 'cascade' },
  { fk: 'sessions_workout_id_workouts_id_fk', guard: 'f' },
  { fk: 'workouts_copied_from_workout_id_workouts_id_fk', guard: 'e' },
  { fk: 'workout_moves_moved_by_household_members_id_fk', guard: 'j' },
] as const satisfies readonly {
  fk: string;
  guard: 'cascade' | Extract<PreflightCheck, 'e' | 'f' | 'g' | 'j'>;
}[];
