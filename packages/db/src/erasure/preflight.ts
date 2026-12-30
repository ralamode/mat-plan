import { PROFILE_KIND } from '@mat-plan/shared';
import { type SQL, sql } from 'drizzle-orm';

import { movementRefsIntoHousehold } from '../queries/movement-ownership';
import * as schema from '../schema';
import type { HouseholdScope } from '../scope';
import { idsOf, type Reads, rowsOf } from '../writers/executor';
import { templateBlockIn } from '../writers/ownership';
import { householdIdsOf, type IdIn } from './graph';

/**
 * The household erasure's pre-flights (a)–(h) and (j) (`PRIV-3` PR 2a; (j) Beta 1 G1 chunk 1 (c); `docs/runbooks.md` → "Delete a
 * household", step 3; `docs/plans/priv-3-guarded-deletion.md` D3).
 *
 * **One join per shape, three views of it.** Each shape below is the join the runbook's pre-flight of
 * that letter runs, written once, with the rows it is about passed in as a condition. Three views
 * read it:
 *
 * - the **census**, unscoped: "does any row anywhere have this shape". `db:verify` asserts it reads
 *   zero on the fixture world (`scripts/verify/schema.ts` re-exports these under their old names, so
 *   its call sites and `verify/day.ts` are unchanged);
 * - the **household check**, `householdPreflights(exec, scope)`: the same join, narrowed to rows that
 *   touch the household. The erasure core re-runs it inside its transaction, under the parent locks,
 *   and refuses on any non-zero count;
 * - the **athlete check**, `athletePreflightRows(exec, athlete)` (`PRIV-3` PR 3-i): the (a), (b),
 *   (c) and (h) shapes narrowed to one profile, read by the core at athlete grain. Not (d)–(g): each
 *   guards the delete of a household-grain row (a movement, a workout, a prescription), which the
 *   athlete grain never deletes; nor (j), which guards the delete of a member, which it never
 *   deletes either.
 *
 * And the **program check**, `programRefsRows(exec, { blocks }, except)` (`PRIV-3` PR 3b): every row
 * of anyone's that refers to a list of programs, by check (`PROGRAM_PREFLIGHT_CHECKS`), read by the
 * core at program grain and, with the athlete excepted, by the athlete report's `removable`. With
 * `{ workout }` (`PRIV-3` PR 3c, R3c-1) the same joins narrowed to one workout, read twice by
 * `workoutRefsRows`, once per half; and the **item check**, `itemRefsRows` (R3c-2).
 *
 * **Two halves at the workout and item grains** (R3c-0, V4): every check counts the household's own
 * rows (`own`: the household is told who and offered the alternative) apart from any other
 * household's (`foreign`: held for the maintainer, the household told nothing yet). The core refuses
 * a foreign row before an own one, across every check (`PREFLIGHT_HALVES`' order).
 *
 * **Which checks are the only guard.** (a), (b), (c), (d) and (h) find a row the delete would abort
 * on (`23503`) and name it first. **(e), (f), (g) and (j) are the only thing that stops a silent
 * loss**: each guards an `ON DELETE SET NULL` key (`graph.ts` → `NON_ABORTING_EDGES`), so without the
 * check the delete would null another household's pointer: for (e)–(g) leaving the household's typed
 * text on that family's row, for (j) erasing who recorded that family's move.
 *
 * **No `deleted_at` filter anywhere.** A hidden row still holds its foreign key.
 *
 * Every predicate on the household is the graph's own `householdRows`, so a check can never select
 * the household's rows by a different rule than the delete that follows it.
 */

/** The pre-flight letters, in the runbook's order. `i` is retired and never reused. */
export const PREFLIGHT_CHECKS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'j'] as const;
export type PreflightCheck = (typeof PREFLIGHT_CHECKS)[number];

/** The letters the athlete grain checks: the shapes that can straddle one profile's rows. */
export const ATHLETE_PREFLIGHT_CHECKS = [
  'a',
  'b',
  'c',
  'h',
] as const satisfies readonly PreflightCheck[];
export type AthletePreflightCheck = (typeof ATHLETE_PREFLIGHT_CHECKS)[number];

/**
 * The checks the program grain runs (`PRIV-3` PR 3b, R3b-3), named for the rows they find rather than
 * lettered: they are not the runbook's household pre-flights. `PROGRAM_EDGES` (`graph.ts`) maps each
 * foreign key into a program that the walk does not delete to one of them.
 */
export const PROGRAM_PREFLIGHT_CHECKS = [
  'assignments',
  'targets',
  'sessions',
  'entries',
  'copies',
  'moves',
] as const;
export type ProgramPreflightCheck = (typeof PROGRAM_PREFLIGHT_CHECKS)[number];

/**
 * The checks the workout grain runs (`PRIV-3` PR 3c, R3c-1): the program grain's, narrowed to one
 * workout. `copies` is foreign only: a copy inside the household is kept, its link cleared, and listed
 * in the report's `copiesKept`. `assignments` is foreign only too, and guards no foreign key (an
 * assignment is to the program, never to a workout, and the walk deletes none): the household's own
 * athletes on the program lose a slot from their week, not data, so they are counted and told
 * (`openAssignmentsOn`, V3), never refused; another household's athlete assigned to the program
 * refuses, held for the maintainer _(maintainer, 2026-12-12)_. `WORKOUT_EDGES` (`graph.ts`) maps each
 * foreign key into the workout's rows that the walk does not delete to one of the others.
 */
export const WORKOUT_PREFLIGHT_CHECKS = [
  'assignments',
  'targets',
  'sessions',
  'entries',
  'copies',
  'moves',
] as const satisfies readonly ProgramPreflightCheck[];
export type WorkoutPreflightCheck = (typeof WORKOUT_PREFLIGHT_CHECKS)[number];

/**
 * The checks the item grain runs (`PRIV-3` PR 3c, R3c-2), the runbook's STOPs 2–4 named for the rows
 * they find: `logs` (an entry naming the item, live or hidden), `live` (a live prescription of it in
 * the household: own only), `foreign-prescriptions` (a prescription of it in another household's
 * program: foreign only), `targets` (any target on one of its prescriptions) and `logged-against` (any
 * entry on one of its prescriptions, whatever item that entry names). No `SET NULL` key into the
 * item's rows is left unchecked, so a removal changes no log at all. `ITEM_EDGES` (`graph.ts`) maps
 * each foreign key into the item's rows that the walk does not delete to one of them.
 */
export const ITEM_PREFLIGHT_CHECKS = [
  'logs',
  'live',
  'foreign-prescriptions',
  'targets',
  'logged-against',
] as const;
export type ItemPreflightCheck = (typeof ITEM_PREFLIGHT_CHECKS)[number];

/**
 * A check's two halves (R3c-0), **in the order the core refuses them**: a row of another household
 * (`foreign`) wins over the household's own (`own`) across every check, so a household is never told
 * who while another family's row is still there. A refusal names its half, never whose row.
 */
export const PREFLIGHT_HALVES = ['foreign', 'own'] as const;
export type PreflightHalf = (typeof PREFLIGHT_HALVES)[number];
/** One check's rows, by half. */
export type Halves<T> = { readonly own: T; readonly foreign: T };

export type { IdIn, Reads };

/** "Every row": the census view of a shape. */
export const everyRow: IdIn = () => sql`true`;

async function ids(exec: Reads, query: SQL): Promise<number[]> {
  return idsOf(await exec.execute(sql`${query} ORDER BY 1`));
}

/** The number of rows a query returns, as an int (`count(*)::int`: node-postgres returns a string). */
export async function countOf(exec: Reads, query: SQL): Promise<number> {
  return rowsOf<{ n: number }>(
    await exec.execute(sql`SELECT count(*)::int AS n FROM (${query}) q`),
  )[0].n;
}

// ── The shapes ───────────────────────────────────────────────────────────────────────────────────

/**
 * (a) A prescription target whose athlete and prescription are in different households. `about`
 * receives the target's profile and the prescription's block.
 */
export const targetsAcrossHouseholds = (about: (profile: SQL, block: SQL) => SQL) => sql`
  SELECT t.id FROM prescription_targets t
    JOIN prescriptions x ON x.id = t.prescription_id
    JOIN program_blocks b ON b.id = x.block_id
    JOIN profiles pr ON pr.id = t.profile_id
   WHERE b.household_id <> pr.household_id AND ${about(sql`t.profile_id`, sql`b.id`)}`;

/** (h) An assignment whose athlete and program are in different households. */
export const assignmentsAcross = (about: (profile: SQL, block: SQL) => SQL) => sql`
  SELECT a.id FROM program_assignments a
    JOIN profiles pr ON pr.id = a.profile_id
    JOIN program_blocks b ON b.id = a.block_id
   WHERE pr.household_id <> b.household_id AND ${about(sql`a.profile_id`, sql`b.id`)}`;

/** (b) An entry of an athlete OUTSIDE `athletes` in a session of an athlete inside it. */
export const strayEntriesInSessions = (athletes: IdIn) => sql`
  SELECT e.id FROM entries e
   WHERE NOT ${athletes(sql`e.profile_id`)}
     AND e.session_id IN (SELECT s.id FROM sessions s WHERE ${athletes(sql`s.profile_id`)})`;

/** (c) An entry of an athlete OUTSIDE `athletes` in a superset of an athlete inside it. */
export const strayEntriesInSupersets = (athletes: IdIn) => sql`
  SELECT e.id FROM entries e
   WHERE NOT ${athletes(sql`e.profile_id`)}
     AND e.superset_id IN (SELECT ss.id FROM supersets ss
                             JOIN sessions s ON s.id = ss.session_id
                            WHERE ${athletes(sql`s.profile_id`)})`;

/**
 * (e) A workout copied from a workout in ANOTHER household. `source` receives the source's block and
 * the source itself (R3c-1, C7: the workout grain narrows to one source workout; a one-argument
 * condition, the household's and the census's, reads the block only).
 */
const workoutCopiesAcross = (source: (block: SQL, workout: SQL) => SQL) => sql`
  SELECT w.id FROM workouts w
    JOIN program_blocks b ON b.id = w.block_id
    JOIN workouts src ON src.id = w.copied_from_workout_id
    JOIN program_blocks sb ON sb.id = src.block_id
   WHERE b.household_id <> sb.household_id AND ${source(sql`sb.id`, sql`src.id`)}`;

/** (f) A session whose workout is in another household than its athlete. `program` gets the block. */
const sessionsOnForeign = (program: IdIn) => sql`
  SELECT s.id FROM sessions s
    JOIN profiles p ON p.id = s.profile_id
    JOIN workouts w ON w.id = s.workout_id
    JOIN program_blocks b ON b.id = w.block_id
   WHERE p.household_id <> b.household_id AND ${program(sql`b.id`)}`;

/** (g) An entry whose prescription is in another household than its athlete. */
const entriesOnForeign = (program: IdIn) => sql`
  SELECT e.id FROM entries e
    JOIN profiles p ON p.id = e.profile_id
    JOIN prescriptions pr ON pr.id = e.prescription_id
    JOIN program_blocks b ON b.id = pr.block_id
   WHERE p.household_id <> b.household_id AND ${program(sql`b.id`)}`;

/**
 * (j) A move whose athlete is in another household than the member who recorded it (Beta 1 G1
 * chunk 1 (c)). `members` gets the member. No writer makes one today: no writer stores who moved a
 * workout (chunk 2w 2w6). One can arise only if a writer fills `moved_by` and a profile changes
 * household (`ID-1` item 4).
 */
const movesRecordedAcross = (members: IdIn) => sql`
  SELECT m.id FROM workout_moves m
    JOIN profiles p ON p.id = m.profile_id
    JOIN household_members hm ON hm.id = m.moved_by
   WHERE p.household_id <> hm.household_id AND ${members(sql`hm.id`)}`;

// ── The censuses (unscoped; `db:verify` asserts each reads zero on the fixture world) ────────────

/** Workouts copied from a workout in ANOTHER household (A2 §2, §8). Pre-flight (e), unscoped. */
export const crossHouseholdWorkoutCopies = (exec: Reads) =>
  ids(exec, workoutCopiesAcross(everyRow));
/** Sessions whose workout is in ANOTHER household than the session's profile (A2 §6). (f), unscoped. */
export const sessionsOnForeignWorkouts = (exec: Reads) => ids(exec, sessionsOnForeign(everyRow));
/** Entries whose prescription is in ANOTHER household than the entry's profile (A3). (g), unscoped. */
export const entriesOnForeignPrescriptions = (exec: Reads) => ids(exec, entriesOnForeign(everyRow));
/** Assignments whose athlete and program are in different households. (h), unscoped. */
export const assignmentsAcrossHouseholds = (exec: Reads) => ids(exec, assignmentsAcross(everyRow));
/** Moves recorded by a member of ANOTHER household than the move's athlete. (j), unscoped. */
export const movesRecordedAcrossHouseholds = (exec: Reads) =>
  ids(exec, movesRecordedAcross(everyRow));

// ── The household check ──────────────────────────────────────────────────────────────────────────

/**
 * Every pre-flight for one household, as counts. Zero everywhere is the only state the core erases
 * from. (d) counts only the direction that aborts: another household's entry or prescription on H's
 * movement. H's row on another household's movement is deleted with H, and is not refused. (j) counts
 * only the direction that would be nulled: another household's move recorded by H's member. H's move
 * recorded by another household's member is deleted with H.
 */
export async function householdPreflights(
  exec: Reads,
  scope: HouseholdScope,
): Promise<Record<PreflightCheck, number>> {
  const athletes = householdIdsOf(schema.profiles, scope);
  const blocks = householdIdsOf(schema.programBlocks, scope);
  // Either side in H: the target or assignment of H's athlete on another program, or of another
  // household's athlete on H's program. Both are left by the `AND` predicate and abort later.
  const eitherSide = (profile: SQL, block: SQL) => sql`(${athletes(profile)} OR ${blocks(block)})`;
  return {
    a: await countOf(exec, targetsAcrossHouseholds(eitherSide)),
    b: await countOf(exec, strayEntriesInSessions(athletes)),
    c: await countOf(exec, strayEntriesInSupersets(athletes)),
    d: await movementRefsIntoHousehold(exec, householdIdsOf(schema.movements, scope)),
    e: await countOf(exec, workoutCopiesAcross(blocks)),
    f: await countOf(exec, sessionsOnForeign(blocks)),
    g: await countOf(exec, entriesOnForeign(blocks)),
    h: await countOf(exec, assignmentsAcross(eitherSide)),
    j: await countOf(exec, movesRecordedAcross(householdIdsOf(schema.householdMembers, scope))),
  };
}

// ── The athlete check (`PRIV-3` PR 3-i) ──────────────────────────────────────────────────────────

/**
 * The rows that stop one athlete's erasure, by letter, ids ascending. Zero everywhere is the only
 * state the core erases an athlete from. `athlete` is the condition "this profile id is the
 * athlete's":
 *
 * - (a) the athlete's prescription target on another household's prescription;
 * - (b) another athlete's entry in the athlete's session (usually a sibling's);
 * - (c) another athlete's entry in the athlete's superset;
 * - (h) the athlete's assignment to another household's program.
 *
 * Each is a row the athlete's walk leaves behind, so the delete of the athlete's session, superset or
 * profile would abort on it (`23503`); the check names it first.
 */
export async function athletePreflightRows(
  exec: Reads,
  athlete: IdIn,
): Promise<Record<AthletePreflightCheck, number[]>> {
  const theirs = (profile: SQL) => athlete(profile);
  return {
    a: await ids(exec, targetsAcrossHouseholds(theirs)),
    b: await ids(exec, strayEntriesInSessions(athlete)),
    c: await ids(exec, strayEntriesInSupersets(athlete)),
    h: await ids(exec, assignmentsAcross(theirs)),
  };
}

/**
 * **The programs only this athlete was ever on**, by `public_id`, sorted: this household's TEMPLATE
 * blocks (`templateBlockIn`, live or hidden) with at least one assignment, every one of which (open,
 * closed or hidden) is the athlete's. The household is asked keep-or-remove for each (FAM-1 step 5).
 * Scoped to the household, so a stray assignment to another family's block never offers that
 * family's program. 🔴 Ids only: no name and no internal id leaves this function.
 */
export async function blocksOnlyThisAthleteWasOn(
  exec: Reads,
  scope: HouseholdScope,
  athlete: IdIn,
): Promise<string[]> {
  const b = schema.programBlocks;
  return rowsOf<{ id: string }>(
    await exec.execute(sql`
      SELECT ${b.publicId} AS id FROM ${b}
       WHERE ${templateBlockIn(scope)}
         AND EXISTS (SELECT 1 FROM program_assignments a WHERE a.block_id = ${b.id})
         AND NOT EXISTS (SELECT 1 FROM program_assignments a
                          WHERE a.block_id = ${b.id} AND NOT ${athlete(sql`a.profile_id`)})`),
  )
    .map((r) => String(r.id))
    .sort();
}

/**
 * **The open assignments to one program** (`PRIV-3` PR 3c, V3): live and with no last day
 * (`active_to IS NULL`, the rows `openAssignments` reads), by `public_id`, sorted, and their athletes
 * counted by `profiles.kind` (output, never a permission). The workout grain's report: an assignment
 * is to the program, and the athletes on it lose a slot from their week, not data, so this is not a
 * check. Under `apply` it is read after the block lock, which `putOn` and `takeOff` wait at.
 * Scoped to the household's own athletes (`householdIdsOf(profiles)`): another household's athlete
 * on a shared program is neither counted nor listed here: it refuses as `assignments`' foreign half
 * (`workoutRefsRows`) _(maintainer, 2026-12-12)_.
 */
export async function openAssignmentsOn(
  exec: Reads,
  scope: HouseholdScope,
  blockId: number,
): Promise<{
  onProgram: { athletes: number; adult: number; child: number };
  assignments: string[];
}> {
  const rows = rowsOf<{ id: string; profile: number | string; kind: string }>(
    await exec.execute(sql`
      SELECT a.public_id AS id, a.profile_id AS profile, p.kind AS kind
        FROM program_assignments a JOIN profiles p ON p.id = a.profile_id
       WHERE a.block_id = ${blockId} AND a.deleted_at IS NULL AND a.active_to IS NULL
         AND ${householdIdsOf(schema.profiles, scope)(sql`a.profile_id`)}`),
  );
  const athletes = (kind?: string) =>
    new Set(rows.filter((r) => kind === undefined || r.kind === kind).map((r) => String(r.profile)))
      .size;
  return {
    onProgram: {
      athletes: athletes(),
      adult: athletes(PROFILE_KIND.adult),
      child: athletes(PROFILE_KIND.kid),
    },
    assignments: rows.map((r) => String(r.id)).sort(),
  };
}

// ── The program check (`PRIV-3` PR 3b) ───────────────────────────────────────────────────────────

/** One workout, by internal id, and its block: the workout grain's target (R3c-1). */
export type WorkoutRef = { readonly id: number; readonly blockId: number };

/**
 * What `programRefsRows` is about (C7): a list of programs (`blocks`, the condition "this block id is
 * one of them"), or one workout of one program.
 */
export type ProgramRefsScope = { readonly blocks: IdIn } | { readonly workout: WorkoutRef };

/**
 * **The rows that stop a program's removal**, by check, ids ascending (R3b-3). `scope.blocks` is the
 * condition "this block id is one of the programs"; `except` is "this profile's rows do not count"
 * (the athlete report's `removable`, read before the athlete's own rows are erased), or `null` (the
 * core, after the erasure: every row counts).
 *
 * - `assignments`: any assignment to a listed program, hidden or closed (`NO ACTION`: names the cause
 *   of the `23503` the delete would hit);
 * - `targets`: any athlete's own target on a listed program's prescription (`NO ACTION`, as above);
 * - `sessions`: any session of a listed program's workout (`SET NULL`: the only guard against
 *   unlinking another athlete's log silently);
 * - `entries`: any entry on a listed program's prescription (`SET NULL`, as above);
 * - `copies`: a copy of a listed program's workout in ANOTHER household (`SET NULL`: another family's
 *   row would change). A copy inside the household is kept, its link cleared: not a refusal;
 * - `moves`: any move of a listed program's workout (`NO ACTION`: names the cause of the `23503`;
 *   Beta 1 G1 chunk 1 (c), R3b-8).
 *
 * **With `scope.workout`** (`PRIV-3` PR 3c, R3c-1, C7) every arm but `assignments` is narrowed to one
 * workout of one block: each arm hands its condition the block AND the workout column, since
 * `workoutCopiesAcross` is shared with (e) and the census. `assignments` is narrowed to the workout's
 * block (an assignment is to the program, never to a workout): the same join, so the workout grain's
 * foreign half and the program grain's check cannot select assignments by different rules.
 *
 * One join per shape, so a mutation on a shape reaches the core and `db:verify`'s P6 alike. 🔴 **No
 * arm filters `deleted_at`**: a hidden row still holds its foreign key.
 */
export async function programRefsRows(
  exec: Reads,
  of: ProgramRefsScope,
  except: IdIn | null,
): Promise<Record<ProgramPreflightCheck, number[]>> {
  const counted = (profile: SQL) => (except === null ? sql`true` : sql`NOT ${except(profile)}`);
  const about: (block: SQL, workout: SQL) => SQL =
    'blocks' in of
      ? of.blocks
      : (block: SQL, workout: SQL) =>
          sql`(${block} = ${of.workout.blockId} AND ${workout} = ${of.workout.id})`;
  const refs = {
    targets: await ids(
      exec,
      sql`SELECT t.id FROM prescription_targets t JOIN prescriptions x ON x.id = t.prescription_id
           WHERE ${about(sql`x.block_id`, sql`x.workout_id`)} AND ${counted(sql`t.profile_id`)}`,
    ),
    sessions: await ids(
      exec,
      sql`SELECT s.id FROM sessions s JOIN workouts w ON w.id = s.workout_id
           WHERE ${about(sql`w.block_id`, sql`w.id`)} AND ${counted(sql`s.profile_id`)}`,
    ),
    entries: await ids(
      exec,
      sql`SELECT e.id FROM entries e JOIN prescriptions x ON x.id = e.prescription_id
           WHERE ${about(sql`x.block_id`, sql`x.workout_id`)} AND ${counted(sql`e.profile_id`)}`,
    ),
    copies: await ids(exec, workoutCopiesAcross(about)),
    moves: await ids(
      exec,
      sql`SELECT m.id FROM workout_moves m JOIN workouts w ON w.id = m.workout_id
           WHERE ${about(sql`w.block_id`, sql`w.id`)} AND ${counted(sql`m.profile_id`)}`,
    ),
  };
  const program: IdIn =
    'blocks' in of ? of.blocks : (block) => sql`${block} = ${of.workout.blockId}`;
  return {
    assignments: await ids(
      exec,
      sql`SELECT a.id FROM program_assignments a
           WHERE ${program(sql`a.block_id`)} AND ${counted(sql`a.profile_id`)}`,
    ),
    ...refs,
  };
}

/**
 * **The rows that stop one workout's removal**, by check and half, ids ascending (R3c-1, R3c-0):
 * `programRefsRows` with `{ workout }`, read once for the household's own athletes' rows and once
 * for everyone else's (its `except` is the half that does not count). `copies` is foreign only: a
 * copy inside the household is kept (`copiesKept`), never a refusal, so its own half is empty.
 *
 * `assignments` is foreign only as well _(maintainer, 2026-12-12)_: the household's own athletes on
 * the program are counted and told (`openAssignmentsOn`), never refused, so its own half is empty;
 * any assignment of another household's athlete to the workout's program refuses, held for the
 * maintainer. No app path makes one (`putOn` refuses an athlete outside the household), so it fails
 * closed on a state nothing should create. 🔴 **Open, closed or hidden alike**, like every other arm
 * here (no `deleted_at` or `active_to` filter): the ruling names an open one as the case that must
 * refuse, and a closed or hidden one is the same impossible state, so the check holds it too rather
 * than deciding which foreign row is harmless.
 */
export async function workoutRefsRows(
  exec: Reads,
  scope: HouseholdScope,
  workout: WorkoutRef,
): Promise<Record<WorkoutPreflightCheck, Halves<number[]>>> {
  const ours = householdIdsOf(schema.profiles, scope);
  const own = await programRefsRows(exec, { workout }, (p) => sql`NOT ${ours(p)}`);
  const foreign = await programRefsRows(exec, { workout }, ours);
  return {
    assignments: { own: [], foreign: foreign.assignments },
    targets: { own: own.targets, foreign: foreign.targets },
    sessions: { own: own.sessions, foreign: foreign.sessions },
    entries: { own: own.entries, foreign: foreign.entries },
    copies: { own: [], foreign: foreign.copies },
    moves: { own: own.moves, foreign: foreign.moves },
  };
}

/**
 * **The rows that stop one typed item's removal**, by check and half, ids ascending (R3c-2, R3c-0).
 * `movementId` is the household's own movement, resolved inside the scope by the core. The halves
 * split on whose row it is: an entry's or a target's athlete, a prescription's program.
 *
 * - `logs`: any entry naming the item, live or hidden (STOP 2, and STOP 4's entry half; Q10);
 * - `live`: a LIVE prescription of the item in the household's programs (STOP 3: taken out in the app
 *   first). Own only; its one `deleted_at` conjunct is the check's meaning, not a filter: every hidden
 *   prescription is walked, and the other checks count hidden rows too;
 * - `foreign-prescriptions`: a prescription of the item in another household's program (STOP 4).
 *   Foreign only (C4): the walk deletes only the household's prescriptions, so another's must refuse
 *   here or abort `23503` on the movement;
 * - `targets`: any target on one of the item's prescriptions (`NO ACTION`);
 * - `logged-against`: any entry on one of the item's prescriptions, whatever item it names (`SET
 *   NULL`: the only guard against unlinking a log silently).
 *
 * 🔴 **No arm filters `deleted_at`** but `live`.
 */
export async function itemRefsRows(
  exec: Reads,
  scope: HouseholdScope,
  movementId: number,
): Promise<Record<ItemPreflightCheck, Halves<number[]>>> {
  const ours = householdIdsOf(schema.profiles, scope);
  const blocks = householdIdsOf(schema.programBlocks, scope);
  const theirs: IdIn = (p) => sql`NOT ${ours(p)}`;
  const split = async (shape: (half: IdIn) => SQL): Promise<Halves<number[]>> => ({
    own: await ids(exec, shape(ours)),
    foreign: await ids(exec, shape(theirs)),
  });
  return {
    logs: await split(
      (half) =>
        sql`SELECT e.id FROM entries e WHERE e.movement_id = ${movementId} AND ${half(sql`e.profile_id`)}`,
    ),
    live: {
      own: await ids(
        exec,
        sql`SELECT x.id FROM prescriptions x
             WHERE x.movement_id = ${movementId} AND ${blocks(sql`x.block_id`)}
               AND x.deleted_at IS NULL`,
      ),
      foreign: [],
    },
    'foreign-prescriptions': {
      own: [],
      foreign: await ids(
        exec,
        sql`SELECT x.id FROM prescriptions x
             WHERE x.movement_id = ${movementId} AND NOT ${blocks(sql`x.block_id`)}`,
      ),
    },
    targets: await split(
      (half) =>
        sql`SELECT t.id FROM prescription_targets t JOIN prescriptions x ON x.id = t.prescription_id
             WHERE x.movement_id = ${movementId} AND ${half(sql`t.profile_id`)}`,
    ),
    'logged-against': await split(
      (half) =>
        sql`SELECT e.id FROM entries e JOIN prescriptions x ON x.id = e.prescription_id
             WHERE x.movement_id = ${movementId} AND ${half(sql`e.profile_id`)}`,
    ),
  };
}

/**
 * **Which of the athlete's programs the program grain could remove** (R3b-2, R3b-3): the `public_id`s
 * among `blocks` (`blocksOnlyThisAthleteWasOn`'s) on which `programRefsRows(…, except = athlete)`
 * finds nothing, so the athlete's own sessions, entries and targets do not count and anyone else's
 * row, or a copy in another household, does. Each id is resolved first through `templateBlockIn`,
 * the core's own resolve: one that is not this household's template program is left out, never
 * answered "removable" because nothing refers to a program that is not there. Sorted, ids only.
 */
export async function removableAfter(
  exec: Reads,
  scope: HouseholdScope,
  blocks: readonly string[],
  athlete: IdIn,
): Promise<string[]> {
  const b = schema.programBlocks;
  const out: string[] = [];
  for (const publicId of blocks) {
    const [blockId] = await ids(
      exec,
      sql`SELECT ${b.id} FROM ${b} WHERE ${templateBlockIn(scope)} AND ${b.publicId} = ${publicId}`,
    );
    if (blockId === undefined) continue;
    const refs = await programRefsRows(exec, { blocks: (id) => sql`${id} = ${blockId}` }, athlete);
    if (PROGRAM_PREFLIGHT_CHECKS.every((c) => refs[c].length === 0)) out.push(publicId);
  }
  return out.sort();
}
