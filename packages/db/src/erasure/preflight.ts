import { type SQL, sql } from 'drizzle-orm';

import { movementRefsIntoHousehold } from '../queries/movement-ownership';
import * as schema from '../schema';
import type { HouseholdScope } from '../scope';
import { idsOf, type Reads, rowsOf } from '../writers/executor';
import { templateBlockIn } from '../writers/ownership';
import { householdIdsOf, type IdIn } from './graph';

/**
 * The household erasure's pre-flights (a)–(h) (`PRIV-3` PR 2a; `docs/runbooks.md` → "Delete a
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
 *   athlete grain never deletes.
 *
 * And the **program check**, `programRefsRows(exec, blocks, except)` (`PRIV-3` PR 3b): every row of
 * anyone's that refers to a list of programs, by check (`PROGRAM_PREFLIGHT_CHECKS`), read by the core
 * at program grain and, with the athlete excepted, by the athlete report's `removable`.
 *
 * **Which checks are the only guard.** (a), (b), (c), (d) and (h) find a row the delete would abort
 * on (`23503`) and name it first. **(e), (f) and (g) are the only thing that stops a silent loss**:
 * each guards an `ON DELETE SET NULL` key (`graph.ts` → `NON_ABORTING_EDGES`), so without the check
 * the delete would null another household's pointer and leave the household's typed text on that
 * family's row.
 *
 * **No `deleted_at` filter anywhere.** A hidden row still holds its foreign key.
 *
 * Every predicate on the household is the graph's own `householdRows`, so a check can never select
 * the household's rows by a different rule than the delete that follows it.
 */

/** The pre-flight letters, in the runbook's order. */
export const PREFLIGHT_CHECKS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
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
] as const;
export type ProgramPreflightCheck = (typeof PROGRAM_PREFLIGHT_CHECKS)[number];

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

/** (e) A workout copied from a workout in ANOTHER household. `source` receives the source's block. */
const workoutCopiesAcross = (source: IdIn) => sql`
  SELECT w.id FROM workouts w
    JOIN program_blocks b ON b.id = w.block_id
    JOIN workouts src ON src.id = w.copied_from_workout_id
    JOIN program_blocks sb ON sb.id = src.block_id
   WHERE b.household_id <> sb.household_id AND ${source(sql`sb.id`)}`;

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

// ── The household check ──────────────────────────────────────────────────────────────────────────

/**
 * Every pre-flight for one household, as counts. Zero everywhere is the only state the core erases
 * from. (d) counts only the direction that aborts: another household's entry or prescription on H's
 * movement. H's row on another household's movement is deleted with H, and is not refused.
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

// ── The program check (`PRIV-3` PR 3b) ───────────────────────────────────────────────────────────

/**
 * **The rows that stop a program's removal**, by check, ids ascending (R3b-3). `blocks` is the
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
 *   row would change). A copy inside the household is kept, its link cleared: not a refusal.
 *
 * One join per shape, so a mutation on a shape reaches the core and `db:verify`'s P6 alike. 🔴 **No
 * arm filters `deleted_at`**: a hidden row still holds its foreign key.
 */
export async function programRefsRows(
  exec: Reads,
  blocks: IdIn,
  except: IdIn | null,
): Promise<Record<ProgramPreflightCheck, number[]>> {
  const counted = (profile: SQL) => (except === null ? sql`true` : sql`NOT ${except(profile)}`);
  return {
    assignments: await ids(
      exec,
      sql`SELECT a.id FROM program_assignments a
           WHERE ${blocks(sql`a.block_id`)} AND ${counted(sql`a.profile_id`)}`,
    ),
    targets: await ids(
      exec,
      sql`SELECT t.id FROM prescription_targets t JOIN prescriptions x ON x.id = t.prescription_id
           WHERE ${blocks(sql`x.block_id`)} AND ${counted(sql`t.profile_id`)}`,
    ),
    sessions: await ids(
      exec,
      sql`SELECT s.id FROM sessions s JOIN workouts w ON w.id = s.workout_id
           WHERE ${blocks(sql`w.block_id`)} AND ${counted(sql`s.profile_id`)}`,
    ),
    entries: await ids(
      exec,
      sql`SELECT e.id FROM entries e JOIN prescriptions x ON x.id = e.prescription_id
           WHERE ${blocks(sql`x.block_id`)} AND ${counted(sql`e.profile_id`)}`,
    ),
    copies: await ids(exec, workoutCopiesAcross(blocks)),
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
    const refs = await programRefsRows(exec, (id) => sql`${id} = ${blockId}`, athlete);
    if (PROGRAM_PREFLIGHT_CHECKS.every((c) => refs[c].length === 0)) out.push(publicId);
  }
  return out.sort();
}
