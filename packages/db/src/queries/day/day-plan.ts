import {
  addDays,
  type CatalogMovement,
  type DayExtra,
  type DayItem,
  type DayPlan,
  type DayRow,
  type DayWorkout,
  hasSetRows,
  type HeldRow,
  ON_PROGRAM,
  type RowValues,
  showsOnlyLogged,
  type Supervision,
  TRACKING_TYPE_FIELDS,
  type TrackingType,
  trackingTypeSchema,
  unitSchema,
} from '@mat-plan/shared';
import { inMoveHorizon, occurrencesOn, type ScheduleFacts } from '@mat-plan/shared/program/dueness';
import { type DayMoveKeys, scheduleKeys } from '@mat-plan/shared/program/schedule-rules';
import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';

import { schema } from '../../client';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../../writers/executor';
import {
  athleteTemplateBlockIn,
  isLiveProfile,
  movementIsAvailableTo,
  workoutIsLive,
} from '../../writers/ownership';
import { scheduleFacts } from '../program/schedule-facts';
import { shownItemName } from '../shown-item-name';
import { rowDayOpen } from './day-window';
import { type ExtraRow, readExtras } from './extras';
import { heldEntriesOnDay, heldSlotKey } from './held-row';
import {
  liveQuantities,
  type PrescriptionQuantityRow,
  prescriptionTerms,
} from './prescription-terms';
import { previousKey, type PreviousKey, previousRows } from './previous';
import { byFirstLogged, programItemKey, programRowOf } from './program-rows';
import {
  type DayAssignment,
  dayAssignments,
  movedInSlots,
  type WeekSlot,
  weekSlotsOn,
} from './scheduled';
import { readStoredRows } from './stored-row-values';

/**
 * FAM-1 step 12a — **the day resolver**: an athlete and a day → the `DayPlan` the day page shows,
 * every field but `athletes` (the DAL's, 12b). The plan is
 * [fam-1-12a-day-resolver.md](../../../../../docs/plans/fam-1-12a-day-resolver.md) (decisions R1–R8,
 * E1–E7, the field table); the field rules are `DayPlan`'s docblocks
 * (`packages/shared/src/program/day-shapes.ts`); the invariants are in
 * [day-writers.md](../../../../../docs/features/day-writers.md).
 *
 * **Two anchors (E1).** The LIVE branch (what is on the day) starts from the athlete's assignments,
 * on live template blocks of the scope and of the athlete's own household (`dayAssignments`). The
 * LOGGED branch (what was logged that day) starts from the athlete's program rows (`programRowOf`)
 * that carry a movement (E4), and reaches each row's workout and prescription through SCOPED
 * subqueries, dropping a row whose pointer is foreign. A read, no writes; one query per kind.
 *
 * Returns `null` for a profile that is not live in the scope, uniform with a missing one (no oracle).
 *
 * 🔴 **`exec` must be a POOL in the app** (PERF-3 PR 4, invariant 30 in
 * [day-writers.md](../../../../../docs/features/day-writers.md)). The resolver sends up to four
 * queries at once on whatever it is given. On the app's `db` (a pg `Pool`) each takes its own
 * connection. On a single node-postgres client or transaction they would be queued on one
 * connection by pg 8, which warns that calling `query` on a client already executing one is
 * deprecated, and pg 9 drops that queueing: the same trigger as `docs/tech-debt.md` → "The
 * seed's session timeouts are fired, not awaited". `db:verify` hands it a PGlite transaction, which serialises its own queries
 * and is unaffected. No guard: the `Executor` type admits transactions for the writers and for
 * `db:verify`, and a runtime check for a pg transaction would also refuse PGlite's, so this
 * docblock is the control.
 */

/** The day page's DayPlan without `athletes`, which the DAL adds. */
export type ResolvedDayPlan = Omit<DayPlan, 'athletes'>;

/** `all`: a writable day. `logged`: a day that is not writable, or a workout that left the week. `preview`: a future day. */
type Showing = 'all' | 'logged' | 'preview';

/** One live logged program row of the day, through E1's scoped joins. */
type LoggedRow = Awaited<ReturnType<typeof loggedRows>>[number];

/** A live prescription of a workout, with its live quantities' rows. */
type LivePrescription = {
  id: number;
  publicId: string;
  workoutId: number;
  movementId: number;
  idx: number;
  sets: number | null;
  targetReps: string | null;
  notes: string | null;
  restAfter: string | null;
  supersetLabel: string | null;
  supersetOrder: number | null;
  /** The LEFT JOIN's rows, as `liveQuantities` takes them. */
  quantities: PrescriptionQuantityRow[];
};

type Movement = {
  publicId: string;
  name: string;
  trackingType: TrackingType;
  /** The name of the household's OWN item; `null` for a library movement (`shownItemName`). */
  ownName: string | null;
  /** C32: the library's label for a GLOBAL movement whose entry carries one; absent otherwise. */
  supervision?: Supervision;
};

export async function resolveDayPlan(
  exec: Executor,
  args: {
    scope: HouseholdScope;
    profilePublicId: string;
    day: string;
    today: string;
    /**
     * C32: the movement library the database was seeded from, read by slug for each GLOBAL movement's
     * `supervision` label. The DAL passes the library in effect (`CATALOG_LIBRARY`, K29); the proofs pass the test library.
     * Handed in, so the query never decides which library a database holds.
     */
    catalog: readonly CatalogMovement[];
  },
): Promise<ResolvedDayPlan | null> {
  const { scope, day, today } = args;

  const [profile] = await exec
    .select({ id: schema.profiles.id, archivedAt: schema.profiles.archivedAt })
    .from(schema.profiles)
    .where(isLiveProfile(args.profilePublicId, scope))
    .limit(1);
  if (!profile) return null;

  // R1: future first (the preview, archived or not); else writable only inside the window and not
  // archived (`rowDayOpen`, the writer's own rule); else logged rows only.
  const writable = rowDayOpen(day, today, profile.archivedAt);
  const future = day > today;
  // `showsOnlyLogged` (C23) is the one spelling of "this day shows only what was logged", shared with
  // the fixture builder and the day screen; a future day is checked inside it, so it previews.
  const scheduledShowing: Showing = showsOnlyLogged({ writable, future })
    ? 'logged'
    : future
      ? 'preview'
      : 'all';

  /**
   * The live prescriptions of the day's workouts, then their movements: what needs BOTH anchors.
   * The workouts whose live items show: every scheduled one, and a live workout that left the week.
   */
  const itemsOf = async (
    slots: readonly DueSlot[],
    logged: readonly LoggedRow[],
    extrasRead: Promise<readonly ExtraRow[]>,
  ) => {
    const scheduledIds = new Set(slots.map((s) => s.workoutId));
    const liveWorkoutIds = new Set([
      ...scheduledIds,
      ...logged.filter((r) => r.workoutId !== null && r.workoutLive).map((r) => r.workoutId!),
    ]);
    // The prescriptions do not wait for the extras: only the movement read needs both.
    const [prescriptions, extraRows] = await Promise.all([
      livePrescriptions(exec, [...liveWorkoutIds]),
      extrasRead,
    ]);

    // E2: one movement read, under `movementIsAvailableTo`, for the live items and the logged rows.
    const movements = await availableMovements(
      exec,
      scope,
      [
        ...prescriptions.map((p) => p.movementId),
        ...logged.flatMap((r) => (r.movementId === null ? [] : [r.movementId])),
        // Beta 1 G1 2w8: the day's extras, through the same read (E2), so one not available is dropped.
        ...extraRows.map((x) => x.movementId),
      ],
      supervisionBySlug(args.catalog),
    );
    return { prescriptions, movements, extraRows };
  };

  // ── The reads after the athlete: two branches, started together (PERF-3 PR 4) ──────────────────
  // The live branch (assignments, then the day's week slots) and the logged branch (the day's logged
  // rows, then their values) each need only the athlete and the day. The prescriptions wait for both
  // anchors, the movements for the prescriptions; the values run beside them. Every read is the query
  // it was, with the same arguments: only when it starts moved (day-writers.md invariant 30). The
  // logged rows' promise is read by both of its readers inside the one awaited `Promise.all`, so a
  // failure on either side rejects this call and nothing is left to reject unobserved.
  //
  // Beta 1 G1 chunk 2b (plan D8): on a writable day the held slots are read beside the logged rows,
  // and the held entries' numbers and origins ride the logged rows' one stored-values read, so the
  // un-ticked sets add one statement and no round trip.
  const loggedRead = loggedRows(exec, scope, profile.id, day);
  const heldRead = writable
    ? heldEntriesOnDay(exec, profile.id, day)
    : Promise.resolve(new Map<string, number>());
  // Beta 1 G1 2w8: the day's live extras start beside the anchors and are read by the time the
  // prescriptions are, so they add no round trip; their movements ride `itemsOf`'s one movement read.
  // In the outer `Promise.all` too, so a failure is observed whichever read fails first.
  const extrasRead = readExtras(exec, { profileId: profile.id, day, live: true });
  const [anchors, { stored, held }] = await Promise.all([
    Promise.all([liveAnchor(exec, scope, profile.id, { day, today }), loggedRead]).then(
      async ([live, logged]) => ({
        ...live,
        logged,
        ...(await itemsOf(live.slots, logged, extrasRead)),
      }),
    ),
    Promise.all([loggedRead, heldRead]).then(async ([logged, held]) => ({
      held,
      stored: await readStoredRows(exec, [...logged.map((r) => r.id), ...held.values()]),
    })),
    extrasRead,
  ]);
  const { assignments, current, onDay, slots, keys, logged, extraRows, prescriptions, movements } =
    anchors;
  const programOfBlock = new Map(onDay.map((p) => [p.blockId, p.programPublicId]));

  // E3: a live entry with no live set is a broken row.
  for (const row of logged) {
    if (!stored.has(row.id)) throw new Error(`program row entry ${row.id} has no live set`);
  }

  // Group the logged rows by workout: its id, or, once it is purged, its session.
  const byWorkout = new Map<string, LoggedRow[]>();
  for (const row of logged) {
    // E4 keeps a row without a movement out of the read; one here means the read lost it.
    if (row.movementId === null) throw new Error(`program row entry ${row.id} has no movement`);
    if (!movements.has(row.movementId)) continue; // E2
    const key = workoutKey(row);
    byWorkout.set(key, [...(byWorkout.get(key) ?? []), row]);
  }

  const drafts: WorkoutDraft[] = [
    ...slots.map((slot) => ({
      workoutId: slot.workoutId,
      programPublicId: programOfBlock.get(slot.blockId)!,
      workoutPublicId: slot.workoutPublicId,
      label: slot.label,
      liveName: slot.name,
      description: slot.description,
      scheduled: true,
      showing: scheduledShowing,
      prescriptions: prescriptions.filter((p) => p.workoutId === slot.workoutId),
      rows: byWorkout.get(`w:${slot.workoutId}`) ?? [],
      // Beta 1 P4: the move that brought it to this day, if one did.
      moved: keys.moved?.[slot.workoutPublicId],
    })),
    // R6: the workouts that left the week, in the order their first row that day was logged.
    ...[...byWorkout.entries()]
      .filter(([key]) => !slots.some((s) => `w:${s.workoutId}` === key))
      .map(([, rows]) => {
        const [first] = rows;
        // C21: an id only for what is live: the program's while its block is live, the workout's
        // while it and its block are. C24: read from the live block itself, not the day's
        // assignments, so a live workout logged on a day no assignment covers any more keeps both
        // (its program is then not in `programs`).
        return {
          programPublicId: first.blockLive ? first.programPublicId : null,
          workoutPublicId: first.workoutLive ? first.workoutPublicId : null,
          // R2: a workout that left the week has no label.
          label: null,
          liveName: null,
          // C21: a hidden program's or workout's has none; one that only left the week keeps it.
          description: first.workoutLive ? first.workoutDescription : null,
          scheduled: false,
          showing: 'logged' as const,
          prescriptions:
            first.workoutId !== null && first.workoutLive
              ? prescriptions.filter((p) => p.workoutId === first.workoutId)
              : [],
          // Shows only logged rows, so it holds no un-ticked set.
          workoutId: null,
          rows,
        };
      }),
  ];

  // PREVIOUS, one query for the day: on a writable day, for every live item's rows.
  const previousKeys: PreviousKey[] = writable
    ? drafts.flatMap((d) =>
        liveItemsOf(d, movements).flatMap(({ prescription, movement }) =>
          setsOf(prescription, movement.trackingType, d.rows).map((set) => ({
            movementId: prescription.movementId,
            set,
          })),
        ),
      )
    : [];
  const previous = await previousRows(exec, profile.id, day, previousKeys);

  const workouts = drafts
    .map((d) => dayWorkout(d, { movements, stored, held, previous, writable }))
    // On a day that shows only logged rows, a workout with none is absent.
    .filter((w, i) => drafts[i].showing !== 'logged' || w.items.length > 0);

  return {
    profilePublicId: args.profilePublicId,
    day,
    today,
    writable,
    future,
    onProgram: onDay.length
      ? ON_PROGRAM.yes
      : current.length
        ? ON_PROGRAM['not-this-day']
        : ON_PROGRAM.never,
    canGoForward: day < today || assignments.some((a) => a.onNextDay),
    // C37: `endsToday` is present, and `true`, only on a program ending today (Amendment 5's rank);
    // absent on one that stays.
    currentPrograms: current.map((p) => ({
      programPublicId: p.programPublicId,
      name: p.name,
      ...(programEndsToday(p, today) ? { endsToday: true as const } : {}),
    })),
    programs: onDay.map((p) => ({
      programPublicId: p.programPublicId,
      name: p.name,
      order: p.order,
    })),
    workouts,
    extras: dayExtras(extraRows, movements),
    movedAway: keys.movedAway ?? [],
    // P43: only on a day whose card can open Move day (yesterday to the end of the look-ahead).
    ...(day >= addDays(today, -1) && inMoveHorizon(day, today)
      ? { occurrences: keys.occurrences }
      : {}),
  };
}

// ── Programs ──────────────────────────────────────────────────────────────────────────────────────

export type ProgramOnDay = { blockId: number; programPublicId: string; name: string };

/**
 * A current program with its PLACING row's days (the row `currentPrograms` placed it by), so a reader
 * that shows "since" or "last day" (lane P's `readProgramView`) takes them from here instead of
 * re-deriving the rank rule.
 */
export type CurrentProgram = ProgramOnDay & { activeFrom: string; activeTo: string | null };

export type CurrentProgramRow = Pick<
  DayAssignment,
  | 'id'
  | 'blockId'
  | 'programPublicId'
  | 'programName'
  | 'idx'
  | 'activeFrom'
  | 'activeTo'
  | 'current'
>;

/**
 * `DayPlan.currentPrograms` (R7): each program the athlete is on now or starts later, ONCE, placed
 * by its open or upcoming row's `idx`, else by its closed row's (`schema.ts` → `programAssignments`).
 * **Ordered `(rank, idx, id)`** (ADR 0007 Amendment 5): every program that stays (an open or upcoming
 * row) comes before every program ending today, then by `idx`, then by row id.
 * Exported within `queries/day/` for step 6c's program order, its second consumer.
 */
export function currentPrograms(
  assignments: readonly CurrentProgramRow[],
  today: string,
): CurrentProgram[] {
  const placing = new Map<number, CurrentProgramRow>();
  // 0: an open row, or one starting after today; 1: a row closing today or later.
  const rank = (a: CurrentProgramRow) => (programEndsToday(a, today) ? 1 : 0);
  for (const a of assignments) {
    if (!a.current) continue;
    const held = placing.get(a.blockId);
    // `assignments` is in `(idx, id)` order, so the first row of a rank is its lowest.
    if (!held || rank(a) < rank(held)) placing.set(a.blockId, a);
  }
  // ⚠️ RANK FIRST (ADR 0007 Amendment 5, the maintainer, 2026-11-18). A put-on compacts the OPEN rows'
  // `idx` (`writers/program/assign.ts`) and leaves a row closing today where it was, so `(idx, id)`
  // could let an unrelated put-on swap two programs (lane P's #588 review). Ranking first keeps every
  // program that stays in its own `idx` order, whatever the ids, and puts the ones ending today after.
  return [...placing.values()]
    .sort((x, y) => rank(x) - rank(y) || x.idx - y.idx || x.id - y.id)
    .map((a) => ({
      blockId: a.blockId,
      programPublicId: a.programPublicId,
      name: a.programName,
      activeFrom: a.activeFrom,
      activeTo: a.activeTo,
    }));
}

/**
 * **A program ends today** (ADR 0007 Amendment 5; C37): its placing row has a last day and has
 * started. The one rule for `currentPrograms`' rank (such programs sort after every one that stays)
 * and for `DayPlan.currentPrograms[].endsToday`, so the two can never disagree.
 */
function programEndsToday(
  row: { activeFrom: string; activeTo: string | null },
  today: string,
): boolean {
  return row.activeTo !== null && row.activeFrom <= today;
}

/**
 * `DayPlan.programs` (R6, R7): the programs on the viewed day, once each. The current ones by their
 * `currentPrograms` order, then the ones since left, by `(idx, id)`.
 */
function programsOnDay(
  assignments: readonly DayAssignment[],
  orderOf: ReadonlyMap<number, number>,
): (ProgramOnDay & { order: number | null })[] {
  const seen = new Map<number, DayAssignment>();
  for (const a of assignments) if (a.onDay && !seen.has(a.blockId)) seen.set(a.blockId, a);
  const on = [...seen.values()];
  const ref = (a: DayAssignment) => ({
    blockId: a.blockId,
    programPublicId: a.programPublicId,
    name: a.programName,
    order: orderOf.get(a.blockId) ?? null,
  });
  return [
    ...on
      .filter((a) => orderOf.has(a.blockId))
      .sort((x, y) => orderOf.get(x.blockId)! - orderOf.get(y.blockId)!),
    ...on.filter((a) => !orderOf.has(a.blockId)),
  ].map(ref);
}

// ── The reads ─────────────────────────────────────────────────────────────────────────────────────

/**
 * **The live anchor** (E1): the athlete's assignments, the programs they place, and the workouts due
 * on the day, in `(program order, idx)` order. Two reads in a row, since the slots are read for the
 * blocks the assignments put on the day; the schedule facts are read beside the slots. The resolver
 * starts it beside the logged rows (PERF-3 PR 4).
 *
 * **Moves (Beta 1 P4, chunk 2w 2w5).** `scheduleKeys` over the facts answers which moves brought a
 * workout here, which took one away, and what may be moved. The week's slots stay the list of what is
 * due at home, as the ✓ reads them (`isScheduledOn`), less those a move took away; a moved-in workout
 * follows its program's slots, in `occurrencesOn`'s order (P42). A third read, for the moved-in
 * workouts' rows, runs only on a day that has one.
 *
 * **Weekdays (Beta 1 P1, chunk 2w 2w4).** A program's week slots are listed only where one of its rows is
 * due on the day (`DayAssignment.dueOnDay`: a weekday row in effect that day), so a weekday the athlete
 * doesn't train it lists none of its workouts, and a past day keeps the weekdays in effect on it. The
 * program is still on the day (`programs`, `onProgram`): on it, with nothing due from it.
 */
async function liveAnchor(
  exec: Executor,
  scope: HouseholdScope,
  profileId: number,
  dates: { day: string; today: string },
) {
  const assignments = await dayAssignments(exec, scope, profileId, dates);
  const current = currentPrograms(assignments, dates.today);
  const orderOf = new Map(current.map((p, i) => [p.blockId, i]));
  const onDay = programsOnDay(assignments, orderOf);
  const programRank = new Map(onDay.map((p, i) => [p.blockId, i]));
  const blockIds = onDay.map((p) => p.blockId);
  // Beta 1 P1 (chunk 2w 2w4): a program's week slots are listed only on a day one of its rows is due,
  // a weekday row in effect that day (`dueOnDay`), the predicate the ✓ asks (`isDueThatDay`). Every
  // program's slots are read, so a workout moved onto a weekday its program is not due keeps its label.
  const dueBlocks = new Set(assignments.filter((a) => a.dueOnDay).map((a) => a.blockId));
  const [weekSlots, factsById] = await Promise.all([
    weekSlotsOn(exec, blockIds, dates.day),
    scheduleFacts(exec, scope, [{ id: profileId, current }], dates.today),
  ]);
  const facts = factsById.get(profileId) ?? NO_FACTS;
  const keys = scheduleKeys(facts, dates.today, dates.day);
  const movedIn = occurrencesOn(facts, dates.day)
    .filter((o) => o.move)
    .map((o) => o.workoutPublicId);
  const elsewhere = new Set([...movedIn, ...(keys.movedAway ?? []).map((m) => m.workoutPublicId)]);
  const arrivals = new Map(
    (await movedInSlots(exec, blockIds, movedIn)).map((w) => [w.workoutPublicId, w]),
  );
  // Stable: within a program, the week's slots by `idx`, then the moved-in ones in their order.
  const slots: DueSlot[] = [
    ...weekSlots
      .filter((slot) => dueBlocks.has(slot.blockId) && !elsewhere.has(slot.workoutPublicId))
      .sort((x, y) => x.idx - y.idx),
    ...movedIn.flatMap((id) => {
      const workout = arrivals.get(id);
      // Its label is its own slot's on this weekday, where it has one.
      const label = weekSlots.find((slot) => slot.workoutPublicId === id)?.label ?? null;
      return workout ? [{ ...workout, label }] : [];
    }),
  ].sort((x, y) => programRank.get(x.blockId)! - programRank.get(y.blockId)!);
  return { assignments, current, onDay, slots, keys };
}

/** A workout due on the day: a week slot's, or a moved-in one's. */
type DueSlot = Omit<WeekSlot, 'idx'>;

/** An athlete removed between two of the resolver's reads: nothing is due, moved or movable. */
const NO_FACTS: ScheduleFacts = {
  archived: true,
  programs: [],
  assignments: [],
  weekdays: [],
  moves: [],
  sets: [],
};

/**
 * **The day's logged program rows** (E1's logged anchor, E3, E4), in the order they were logged
 * (`created_at`, then id).
 *
 * Anchored on the athlete: `programRowOf(profileId, day)` ∧ a movement (E4) ∧ live (E3). Each row's
 * workout and prescription are LEFT JOINed through a SCOPED subquery, each joined to ITS OWN block
 * under `templateBlockIn(scope)` ∧ `programBlockOfProfile`. 🔴 **The drop is in the WHERE, on the raw
 * FK, testing the id the scoped subquery PROJECTS**: a pointer that is set but did not resolve in scope
 * is foreign (runbook (f), (g)), and the row is dropped. A NULL pointer (a purge) keeps the row, with
 * null ids (`day-shapes.ts`). An ON condition could only null the joined columns, never drop the row.
 */
async function loggedRows(exec: Executor, scope: HouseholdScope, profileId: number, day: string) {
  const e = schema.entries;
  const s = schema.sessions;
  const b = schema.programBlocks;
  const w = schema.workouts;
  const p = schema.prescriptions;

  const scopedWorkout = exec
    .select({
      id: w.id,
      publicId: w.publicId,
      description: w.description,
      blockId: w.blockId,
      programPublicId: sql<string>`${b.publicId}`.as('program_public_id'),
      blockLive: sql<boolean>`(${b.deletedAt} is null)`.as('block_live'),
      live: sql<boolean>`${workoutIsLive()}`.as('workout_live'),
    })
    .from(w)
    .innerJoin(b, eq(b.id, w.blockId))
    .where(athleteTemplateBlockIn(scope, profileId))
    .as('scoped_workout');
  const scopedPrescription = exec
    .select({ id: p.id, publicId: p.publicId })
    .from(p)
    .innerJoin(b, eq(b.id, p.blockId))
    .where(athleteTemplateBlockIn(scope, profileId))
    .as('scoped_prescription');

  return exec
    .select({
      id: e.id,
      publicId: e.publicId,
      set: e.prescriptionSet,
      createdAt: e.createdAt,
      snapshot: e.prescribedSnapshot,
      unit: e.unit,
      movementName: e.movementName,
      movementId: e.movementId,
      sessionId: s.id,
      frozenName: s.workoutName,
      workoutId: scopedWorkout.id,
      workoutPublicId: scopedWorkout.publicId,
      workoutDescription: scopedWorkout.description,
      workoutLive: scopedWorkout.live,
      workoutBlockId: scopedWorkout.blockId,
      programPublicId: scopedWorkout.programPublicId,
      blockLive: scopedWorkout.blockLive,
      prescriptionId: scopedPrescription.id,
      prescriptionPublicId: scopedPrescription.publicId,
    })
    .from(e)
    .leftJoin(s, eq(s.id, e.sessionId))
    .leftJoin(scopedWorkout, eq(scopedWorkout.id, s.workoutId))
    .leftJoin(scopedPrescription, eq(scopedPrescription.id, e.prescriptionId))
    .where(
      and(
        programRowOf(profileId, day),
        isNotNull(e.movementId),
        isNull(e.deletedAt),
        // The entry's session is this athlete's own (runbook pre-flight (i)): a session of another
        // profile never lends its frozen name.
        or(isNull(e.sessionId), eq(s.profileId, profileId)),
        or(isNull(s.workoutId), isNotNull(scopedWorkout.id)),
        or(isNull(e.prescriptionId), isNotNull(scopedPrescription.id)),
      ),
    )
    .orderBy(asc(e.createdAt), asc(e.id));
}

/**
 * The live prescriptions of these workouts, with their live quantities, in `(workout, idx)` order.
 * The workout ids come from the live anchor or the scoped workout subquery; the composite FK
 * (`prescriptions_workout_block_fkey`) keeps each prescription in its workout's block.
 */
async function livePrescriptions(
  exec: Executor,
  workoutIds: readonly number[],
): Promise<LivePrescription[]> {
  if (workoutIds.length === 0) return [];
  const p = schema.prescriptions;
  const q = schema.prescriptionQuantities;
  const rows = await exec
    .select({
      id: p.id,
      publicId: p.publicId,
      workoutId: p.workoutId,
      movementId: p.movementId,
      idx: p.idx,
      sets: p.sets,
      targetReps: p.targetReps,
      notes: p.notes,
      restAfter: p.restAfter,
      supersetLabel: p.supersetLabel,
      supersetOrder: p.supersetOrder,
      slot: q.slot,
      unit: q.unit,
      valueMin: q.valueMin,
      valueMax: q.valueMax,
    })
    .from(p)
    .leftJoin(q, and(eq(q.prescriptionId, p.id), isNull(q.deletedAt)))
    .where(and(inArray(p.workoutId, [...workoutIds]), isNull(p.deletedAt)))
    .orderBy(asc(p.workoutId), asc(p.idx), asc(p.id), asc(q.id));
  const byId = new Map<number, LivePrescription>();
  for (const r of rows) {
    let held = byId.get(r.id);
    if (!held) {
      held = { ...r, workoutId: r.workoutId!, quantities: [] };
      byId.set(r.id, held);
    }
    held.quantities.push({
      slot: r.slot,
      unit: r.unit,
      valueMin: r.valueMin,
      valueMax: r.valueMax,
    });
  }
  return [...byId.values()];
}

/** E2: the movements of these ids that the scope may use (`movementIsAvailableTo`), by id. */
async function availableMovements(
  exec: Executor,
  scope: HouseholdScope,
  ids: readonly number[],
  labels: ReadonlyMap<string, Supervision>,
): Promise<Map<number, Movement>> {
  const found = new Map<number, Movement>();
  if (ids.length === 0) return found;
  const m = schema.movements;
  const rows = await exec
    .select({
      id: m.id,
      publicId: m.publicId,
      name: m.name,
      trackingType: m.trackingType,
      slug: m.slug,
      householdId: m.householdId,
    })
    .from(m)
    .where(and(inArray(m.id, [...new Set(ids)]), movementIsAvailableTo(scope)));
  for (const r of rows) {
    // C32: only a GLOBAL movement (no household) reads the library; a household's own item on
    // the same slug never carries a label.
    const supervision = r.householdId === null ? labels.get(r.slug) : undefined;
    found.set(r.id, {
      publicId: r.publicId,
      name: r.name,
      ownName: r.householdId === null ? null : r.name,
      trackingType: trackingTypeSchema.parse(r.trackingType),
      ...(supervision ? { supervision } : {}),
    });
  }
  return found;
}

/**
 * **The day's extras as `DayPlan.extras` lists them** (Beta 1 G1 chunk 2w, 2w8; spec K9): each live
 * extra, in the order it was logged (`readExtras`), with its item's display fields read live from
 * the movement row (E2: one whose movement the scope can no longer use is dropped, as a logged row
 * is). What it holds is `extraValuesOf`'s, the writer's own read, so the list and a write's answer
 * agree.
 */
function dayExtras(
  rows: readonly ExtraRow[],
  movements: ReadonlyMap<number, Movement>,
): DayExtra[] {
  return rows.flatMap((row) => {
    const movement = movements.get(row.movementId);
    if (!movement) return [];
    return [
      {
        itemPublicId: movement.publicId,
        name: movement.name,
        trackingType: movement.trackingType,
        ...(movement.supervision ? { supervision: movement.supervision } : {}),
        entryPublicId: row.publicId,
        sets: row.sets,
        amount: row.amount,
        unit: row.unit,
      },
    ];
  });
}

/** C32: each library entry's label, by slug; an entry with none is left out. */
function supervisionBySlug(catalog: readonly CatalogMovement[]): Map<string, Supervision> {
  return new Map(catalog.flatMap((e) => (e.supervision ? [[e.slug, e.supervision] as const] : [])));
}

/** C32: the item's `supervision` key, present only when the movement carries a label. */
function supervisionOf(movement: Movement): Pick<DayItem, 'supervision'> {
  return movement.supervision ? { supervision: movement.supervision } : {};
}

// ── Assembly ──────────────────────────────────────────────────────────────────────────────────────

/** A workout the page lists, before its items are built. */
type WorkoutDraft = {
  /** The scheduled workout's internal id, which keys its held slots; `null` for one that left the week. */
  workoutId: number | null;
  programPublicId: string | null;
  workoutPublicId: string | null;
  label: string | null;
  /** The live name, for a scheduled workout; `null` for one that left the week. */
  liveName: string | null;
  description: string | null;
  scheduled: boolean;
  showing: Showing;
  prescriptions: LivePrescription[];
  /** Its live logged rows, in logged order, after E2. */
  rows: LoggedRow[];
  /** The active move that brought it to this day; absent on one due here by its week. */
  moved?: DayMoveKeys;
};

function workoutKey(row: LoggedRow): string {
  if (row.workoutId !== null) return `w:${row.workoutId}`;
  if (row.sessionId === null) throw new Error(`program row entry ${row.id} has no session`);
  return `s:${row.sessionId}`;
}

/**
 * E6: a workout's live items in page order. A superset sits at its first member's `idx`; its members
 * are ordered by `(superset_order, idx)`. An item whose movement is not available is absent (E2).
 */
function liveItemsOf(draft: WorkoutDraft, movements: ReadonlyMap<number, Movement>) {
  const live = draft.prescriptions.flatMap((prescription) => {
    const movement = movements.get(prescription.movementId);
    return movement ? [{ prescription, movement }] : [];
  });
  const groupStart = new Map<string, number>();
  for (const { prescription: p } of live) {
    if (p.supersetLabel === null) continue;
    groupStart.set(p.supersetLabel, Math.min(groupStart.get(p.supersetLabel) ?? p.idx, p.idx));
  }
  const place = (p: LivePrescription) =>
    p.supersetLabel === null ? p.idx : groupStart.get(p.supersetLabel)!;
  return live.sort(
    ({ prescription: x }, { prescription: y }) =>
      place(x) - place(y) ||
      (x.supersetOrder ?? 0) - (y.supersetOrder ?? 0) ||
      x.idx - y.idx ||
      x.id - y.id,
  );
}

/** R3, R7: the prescribed sets 1..N (one row for a one-row type), then each LOGGED set beyond N. */
function setsOf(
  prescription: LivePrescription,
  trackingType: TrackingType,
  rows: readonly LoggedRow[],
): number[] {
  if (!hasSetRows(trackingType)) return [1];
  const prescribed = prescribedSetsOf(prescription, trackingType)!;
  const extra = rows
    .filter((r) => r.prescriptionId === prescription.id && r.set! > prescribed)
    .map((r) => r.set!)
    .sort((a, b) => a - b);
  return [...Array.from({ length: prescribed }, (_, i) => i + 1), ...extra];
}

/**
 * The item's `prescribedSets`: the sets 1..N `setsOf` always shows, or `null` for a one-row type.
 * ONE count, so the rows the page shows and the number a screen compares a row's set to agree.
 */
function prescribedSetsOf(
  prescription: LivePrescription,
  trackingType: TrackingType,
): number | null {
  return hasSetRows(trackingType) ? (prescription.sets ?? 1) : null;
}

/** The first-logged of some rows: the lowest set where `bySet`, else the earliest; `created_at`, then id. */
function firstOf(rows: readonly LoggedRow[], bySet = false): LoggedRow | undefined {
  return [...rows].sort(byFirstLogged(bySet))[0];
}

function snapshotOf(row: LoggedRow): string {
  if (row.snapshot === null) throw new Error(`program row entry ${row.id} has no snapshot`);
  return row.snapshot;
}

/** D7: the stored numbers, and their origins when any is stored (a pre-G1 row has none). */
function loggedOf(row: LoggedRow, stored: ReadonlyMap<number, HeldRow>): DayRow['logged'] {
  const { values, origins } = stored.get(row.id)!;
  return {
    entryPublicId: row.publicId,
    values,
    prescribedText: snapshotOf(row),
    ...(origins ? { origins } : {}),
  };
}

/**
 * D8: a row's `unticked`, set here, where the row is assembled, so a row a racing ✓ made live
 * carries `logged` and never both. Only on a writable day's scheduled workout, only for a PRESCRIBED
 * set (1..N, or a one-row type's one row), and only where D5's day form holds the slot. An added
 * set's or a removed prescription's hidden row is on no list (P78): an added set beyond N shows
 * only while it is logged (R3), and a removed prescription has no live item.
 */
function untickedOf(
  draft: WorkoutDraft,
  prescription: LivePrescription,
  set: number,
  prescribedSets: number | null,
  ctx: {
    stored: ReadonlyMap<number, HeldRow>;
    held: ReadonlyMap<string, number>;
    writable: boolean;
  },
): HeldRow | undefined {
  if (!ctx.writable || draft.showing !== 'all' || draft.workoutId === null) return undefined;
  if (set > (prescribedSets ?? 1)) return undefined;
  const entryId = ctx.held.get(heldSlotKey(draft.workoutId, prescription.id, set));
  if (entryId === undefined) return undefined;
  const row = ctx.stored.get(entryId);
  if (!row) throw new Error(`held program row entry ${entryId} has no live set`);
  return row;
}

function dayWorkout(
  draft: WorkoutDraft,
  ctx: {
    movements: ReadonlyMap<number, Movement>;
    stored: ReadonlyMap<number, HeldRow>;
    /** The held slots' entries (`heldEntriesOnDay`); empty on a day that is not writable. */
    held: ReadonlyMap<string, number>;
    previous: ReadonlyMap<string, RowValues>;
    writable: boolean;
  },
): DayWorkout {
  const { showing } = draft;
  const live = liveItemsOf(draft, ctx.movements);
  const items: DayItem[] = [];
  // Over the workout's live items, whatever `items` ends up showing.
  const progress = { done: 0, total: 0 };
  const claimed = new Set<number>();

  // The superset groups of the live items, in E6 order: `superset.order` is the place in the group.
  const members = new Map<string, LivePrescription[]>();
  for (const { prescription: p } of live) {
    if (p.supersetLabel === null) continue;
    members.set(p.supersetLabel, [...(members.get(p.supersetLabel) ?? []), p]);
  }

  for (const { prescription, movement } of live) {
    const mine = draft.rows.filter((r) => r.prescriptionId === prescription.id);
    for (const r of mine) claimed.add(r.id);
    const terms = prescriptionTerms({
      trackingType: movement.trackingType,
      sets: prescription.sets,
      targetReps: prescription.targetReps,
      quantities: liveQuantities(prescription.id, prescription.quantities),
    });
    const hasSets = hasSetRows(movement.trackingType);
    const prescribedSets = prescribedSetsOf(prescription, movement.trackingType);
    const all = setsOf(prescription, movement.trackingType, draft.rows).map((set) => {
      // R7: a one-row type has exactly one row, whatever its entries' set numbers.
      const entry = hasSets ? mine.find((r) => r.set === set) : firstOf(mine, true);
      const logged = entry ? loggedOf(entry, ctx.stored) : null;
      const unticked =
        logged === null ? untickedOf(draft, prescription, set, prescribedSets, ctx) : undefined;
      return {
        set,
        previous: ctx.writable
          ? (ctx.previous.get(previousKey({ movementId: prescription.movementId, set })) ?? null)
          : null,
        logged,
        ...(unticked ? { unticked } : {}),
      };
    });
    progress.total += all.length;
    progress.done += all.filter((row) => row.logged !== null).length;
    const rows =
      showing === 'preview'
        ? []
        : showing === 'all'
          ? all
          : all.filter((row) => row.logged !== null);
    if (showing === 'logged' && rows.length === 0) continue;

    const group = prescription.supersetLabel;
    items.push({
      prescriptionPublicId: prescription.publicId,
      itemPublicId: movement.publicId,
      name: movement.name,
      trackingType: movement.trackingType,
      ...supervisionOf(movement),
      // Where only logged rows show, the heading is what the first-logged row was logged against.
      prescribedText: showing === 'logged' ? snapshotOf(firstOf(mine)!) : terms.text,
      target: terms.target,
      prescribedSets: prescribedSetsOf(prescription, movement.trackingType),
      notes: prescription.notes,
      unit: terms.unit,
      superset:
        group === null ? null : { group, order: members.get(group)!.indexOf(prescription) + 1 },
      rows,
    });
  }

  // R4: the rows logged against a prescription no longer live in this workout, one item per
  // prescription (the movement once it is purged), in first-logged order, after the live items.
  const removed = new Map<string, LoggedRow[]>();
  for (const row of draft.rows) {
    if (claimed.has(row.id)) continue;
    const key = programItemKey(row);
    removed.set(key, [...(removed.get(key) ?? []), row]);
  }
  for (const rows of removed.values()) {
    const first = firstOf(rows, true)!;
    const movement = ctx.movements.get(first.movementId!)!;
    items.push({
      prescriptionPublicId: null,
      itemPublicId: movement.publicId,
      name: shownItemName(movement.ownName, first.movementName) ?? movement.name,
      trackingType: movement.trackingType,
      // C32: it follows the MOVEMENT, so a removed prescription's item carries it too.
      ...supervisionOf(movement),
      prescribedText: snapshotOf(first),
      target: { reps: null, quantities: [] },
      // No live prescription: every row is logged and none is prescribed.
      prescribedSets: null,
      notes: null,
      unit:
        TRACKING_TYPE_FIELDS[movement.trackingType].slot === null
          ? null
          : unitSchema.parse(first.unit),
      superset: null,
      rows: [...rows]
        .sort(byFirstLogged(true))
        .map((row) => ({ set: row.set!, previous: null, logged: loggedOf(row, ctx.stored) })),
    });
  }

  // A rest only for a group of two or more with an item showing (D14), off its last member.
  const shown = new Set(items.flatMap((it) => (it.superset ? [it.superset.group] : [])));
  const restAfter: Record<string, string> = {};
  for (const [group, list] of members) {
    const rest = list[list.length - 1]!.restAfter;
    if (list.length > 1 && shown.has(group) && rest !== null) restAfter[group] = rest;
  }

  // R2: where only logged rows show, the session's frozen name; else the live one.
  const firstLogged = firstOf(draft.rows);
  const frozen = showing === 'logged' && firstLogged ? firstLogged.frozenName : null;
  const name = frozen ?? draft.liveName;
  if (name === null) throw new Error('a workout that left the week has no frozen name');
  return {
    programPublicId: draft.programPublicId,
    workoutPublicId: draft.workoutPublicId,
    label: draft.label,
    name,
    description: draft.description,
    scheduled: draft.scheduled,
    progress,
    items,
    restAfter,
    ...(draft.moved ? { moved: draft.moved } : {}),
  };
}
