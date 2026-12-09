import { addDays, isoDayDiff, localWeekday, type Weekday, weekdaySchema } from '../day';
import type { Occurrence } from './program-shapes';
import { MISSED_MOVE_WINDOW_DAYS, MOVE_AHEAD_DAYS, type MoveReason } from './schedule';

/**
 * **Where a workout is due: Beta 1's rule, written once** (spec § Workout occurrences, K14; chunk 0
 * plan, `docs/plans/beta1-g1-chunk-0-refresh-pr-7.md` P45). Pure: facts in, answers out, no
 * database, no clock (the caller passes `today`).
 *
 * **Who reads it:** the contract's fixture builder (`./fixtures/build`, from PR 7a), PR 8's
 * `decideMove` and fakes, and chunk 2w's SQL, which is held to it by the case table (owed). It is
 * on its own subpath, `@mat-plan/shared/program/dueness`, not the barrel: no screen calls it. The
 * preview's fakes do, on the client (chunk 0 plan P58), and they alone in `apps/web`
 * (`program-imports.test.ts`). It is not zod-free (it imports `../day`), so `@mat-plan/shared/values` must never
 * re-export it.
 *
 * ⚠️ **Facts, never a screen's view of them.** `MOT-1` reads the same occurrence facts, so nothing
 * here takes a `DayPlan` or a `ProgramView`.
 */

/**
 * One assignment of the athlete to a program. `lastDay` is inclusive, as the database holds it.
 * **Live rows only**: a soft-deleted assignment is never a fact, as the resolver's read skips it.
 */
export type ScheduleAssignment = {
  assignmentId: string;
  programPublicId: string;
  from: string;
  lastDay: string | null;
};

/**
 * One weekday row of an assignment: the athlete does this program on `weekday` from `from` to
 * `lastDay` (inclusive). **Live rows only** (spec § Delta 1): a soft-deleted row was added and
 * dropped before it started (ADR 0007 §1), so it is never a fact here. A reader that needs its
 * stamps (PR 8's Change days replay) loads them apart.
 */
export type ScheduleWeekdayRow = {
  assignmentId: string;
  weekday: Weekday;
  from: string;
  lastDay: string | null;
};

/**
 * A program the athlete is on, or was. `workouts` holds its **live** workouts, in the program's
 * own order; `week` names each weekday's workouts in slot order. A hidden workout is in neither
 * list, so it is due nowhere (C21). `order` is the program's place among the athlete's current
 * programs (`DayPlan.programs[].order`), `null` for one they have since left. A hidden program is
 * on no day (`assignmentsOn`), and the resolver counts it as no current program either (PR 7b's
 * builder owes that).
 */
export type ScheduleProgram = {
  programPublicId: string;
  name: string;
  live: boolean;
  order: number | null;
  workouts: ReadonlyArray<{ workoutPublicId: string; name: string }>;
  week: Readonly<Record<Weekday, readonly string[]>>;
};

/**
 * One row of an occurrence's chain (K14). It is **active** with no `supersededByChangeId` and no
 * `clearedByClientId` (`isActiveMove`). `clientId` and the two markers are for PR 8's replay;
 * nothing in this module reads `clientId`.
 */
export type ScheduleMove = {
  assignmentId: string;
  workoutPublicId: string;
  firstDueDay: string;
  fromDay: string;
  toDay: string;
  reason?: MoveReason;
  clientId: string;
  supersededByChangeId?: string;
  clearedByClientId?: string;
};

/**
 * **One athlete's scheduling facts, across every program they are on** (P45): the cap and Move
 * day's destination rows count across programs, so the facts are per athlete, never per program.
 *
 * - `assignments` is in the rows' `(idx, id)` order, which ranks the programs since left on a day
 *   (`assignmentsOn`); a current program ranks by its `order`. `programs` is in no order.
 * - `sets` holds a logged set's program, workout and day, **live or un-ticked**: both count as
 *   started (RG38). The program is there for a set of a workout since hidden, which names no live
 *   workout (PR 8's Change days reads "a set of that program logged today", its P57).
 * - `archived`: an archived athlete has nothing movable (P42); their days are still due.
 */
export type ScheduleFacts = {
  archived: boolean;
  programs: readonly ScheduleProgram[];
  assignments: readonly ScheduleAssignment[];
  weekdays: readonly ScheduleWeekdayRow[];
  moves: readonly ScheduleMove[];
  sets: ReadonlyArray<{ programPublicId: string; workoutPublicId: string; day: string }>;
};

/** An occurrence as a day holds it: K14's key, where it sits, and its active move if it has one. */
export type DueOccurrence = {
  assignmentId: string;
  programPublicId: string;
  workoutPublicId: string;
  firstDueDay: string;
  onDay: string;
  move?: ScheduleMove;
};

/** Whether a period (an assignment or a weekday row, `lastDay` inclusive) covers `day`. */
export const covers = (period: { from: string; lastDay: string | null }, day: string) =>
  period.from <= day && (period.lastDay === null || day <= period.lastDay);

/**
 * Whether a move row is its occurrence's active one: neither superseded nor cleared. A cleared row
 * counts for nothing anywhere, and the cap counts active rows (PR 8's P56).
 */
export function isActiveMove(move: ScheduleMove) {
  return move.supersededByChangeId === undefined && move.clearedByClientId === undefined;
}

/** The live program that holds W live, or `undefined`: a hidden W, or W of a hidden program. */
function liveProgramOf(facts: ScheduleFacts, workoutPublicId: string) {
  return facts.programs.find(
    (p) => p.live && p.workouts.some((w) => w.workoutPublicId === workoutPublicId),
  );
}

/**
 * The athlete's assignment to this program whose period covers `day`, if any: **the row only.** A
 * hidden program's row is still returned; a caller that asks whether the athlete is on the program
 * adds the live parent (`liveProgramOf`, or `assignmentsOn`, which leaves it out).
 */
export function assignmentOn(
  facts: ScheduleFacts,
  programPublicId: string,
  day: string,
): ScheduleAssignment | undefined {
  return facts.assignments.find((a) => a.programPublicId === programPublicId && covers(a, day));
}

/**
 * **The assignments that cover `day`, one per program, in the day's program order**
 * (`DayPlan.programs`, the resolver's `programsOnDay`). A hidden program's assignment is left out,
 * as the resolver's join leaves it out. The current programs by their `order`,
 * then the programs since left by the covering row's place in `facts.assignments`. A program's
 * place among those it has left therefore depends on the day: taken off and put on again, it ranks
 * by whichever of its rows covers that day.
 */
export function assignmentsOn(facts: ScheduleFacts, day: string): ScheduleAssignment[] {
  const order = new Map(facts.programs.map((p) => [p.programPublicId, p.order]));
  const live = new Set(facts.programs.filter((p) => p.live).map((p) => p.programPublicId));
  const on = facts.assignments.filter(
    (a, i, all) =>
      covers(a, day) &&
      live.has(a.programPublicId) &&
      all.findIndex((b) => b.programPublicId === a.programPublicId && covers(b, day)) === i,
  );
  const rank = (a: ScheduleAssignment) => order.get(a.programPublicId) ?? null;
  return [
    ...on.filter((a) => rank(a) !== null).sort((x, y) => rank(x)! - rank(y)!),
    ...on.filter((a) => rank(a) === null),
  ];
}

/**
 * **Home's eligibility** (spec § Workout occurrences; RG45): the assignment covers `day`, W and its
 * program are live, a live weekday row of that assignment covers `day`, and the week has W on that
 * weekday. **It ignores W's own displacement**: W is regularly due at home while it is moved away.
 */
export function regularlyDueOn(facts: ScheduleFacts, workoutPublicId: string, day: string) {
  const program = liveProgramOf(facts, workoutPublicId);
  if (!program) return false;
  const assignment = assignmentOn(facts, program.programPublicId, day);
  if (!assignment) return false;
  const weekday = weekdaySchema.parse(localWeekday(day));
  return (
    facts.weekdays.some(
      (row) =>
        row.assignmentId === assignment.assignmentId && row.weekday === weekday && covers(row, day),
    ) && program.week[weekday].includes(workoutPublicId)
  );
}

/** The active row of one occurrence (K14's key), if it is moved. A cleared row is never active. */
export function activeMove(
  facts: ScheduleFacts,
  key: { assignmentId: string; workoutPublicId: string; firstDueDay: string },
): ScheduleMove | undefined {
  return facts.moves.find(
    (m) =>
      isActiveMove(m) &&
      m.assignmentId === key.assignmentId &&
      m.workoutPublicId === key.workoutPublicId &&
      m.firstDueDay === key.firstDueDay,
  );
}

/**
 * The active moves that land W on `day` and are due there: **the move branch's live-parent
 * conjuncts** are the move's own assignment covering `day` and W live in a live program. It reads
 * neither the week nor the weekdays, so a later edit never makes a moved occurrence not due.
 *
 * ⚠️ **At most one, by the writes:** a second move of W onto a day that holds W answers
 * `already_on_day`. Facts that break that keep the earliest `firstDueDay`; the other occurrence is
 * then due nowhere (a case pins which wins; chunk 2w's `db:verify` owes the invariant).
 */
function movesLandingOn(facts: ScheduleFacts, workoutPublicId: string, day: string) {
  const program = liveProgramOf(facts, workoutPublicId);
  if (!program) return [];
  return facts.moves
    .filter(
      (m) =>
        isActiveMove(m) &&
        m.workoutPublicId === workoutPublicId &&
        m.toDay === day &&
        facts.assignments.some(
          (a) =>
            a.assignmentId === m.assignmentId &&
            a.programPublicId === program.programPublicId &&
            covers(a, day),
        ),
    )
    .sort((x, y) => (x.firstDueDay < y.firstDueDay ? -1 : x.firstDueDay > y.firstDueDay ? 1 : 0));
}

/**
 * **`workoutDueOn(W, D)`** (spec § Workout occurrences): W is regularly due on D and no active move
 * has taken that occurrence away; **or** an active move of W lands on D. Each branch carries its
 * own live-parent conjuncts (`regularlyDueOn`, `movesLandingOn`).
 */
export function workoutDueOn(facts: ScheduleFacts, workoutPublicId: string, day: string) {
  return occurrenceOf(facts, workoutPublicId, day) !== undefined;
}

/** W's one occurrence on `day`: a moved-in one first (P42: listed once, the moved one), else home. */
function occurrenceOf(
  facts: ScheduleFacts,
  workoutPublicId: string,
  day: string,
): DueOccurrence | undefined {
  const [move] = movesLandingOn(facts, workoutPublicId, day);
  if (move) {
    const programPublicId = liveProgramOf(facts, workoutPublicId)!.programPublicId;
    const { assignmentId, firstDueDay } = move;
    return { assignmentId, programPublicId, workoutPublicId, firstDueDay, onDay: day, move };
  }
  if (!regularlyDueOn(facts, workoutPublicId, day)) return undefined;
  const programPublicId = liveProgramOf(facts, workoutPublicId)!.programPublicId;
  const { assignmentId } = assignmentOn(facts, programPublicId, day)!;
  if (activeMove(facts, { assignmentId, workoutPublicId, firstDueDay: day })) return undefined;
  return { assignmentId, programPublicId, workoutPublicId, firstDueDay: day, onDay: day };
}

/**
 * **The day's occurrences, one per workout** (P42's order): by the day's program order
 * (`assignmentsOn`); within
 * a program, its regularly due workouts in that weekday's slot order, then its moved-in ones by
 * `firstDueDay`, then the program's `workouts` order. A workout regularly due and moved in is
 * listed once, as the moved one, in the moved-in place.
 */
export function occurrencesOn(facts: ScheduleFacts, day: string): DueOccurrence[] {
  const weekday = weekdaySchema.parse(localWeekday(day));
  const programs = new Map(facts.programs.map((p) => [p.programPublicId, p]));
  return assignmentsOn(facts, day).flatMap(({ programPublicId }) => {
    const program = programs.get(programPublicId);
    if (!program) return [];
    const found = program.workouts
      .map((w) => occurrenceOf(facts, w.workoutPublicId, day))
      .filter((o): o is DueOccurrence => o?.programPublicId === program.programPublicId);
    const slot = (o: DueOccurrence) => program.week[weekday].indexOf(o.workoutPublicId);
    const home = found.filter((o) => !o.move).sort((x, y) => slot(x) - slot(y));
    // Stable: `found` is in the program's `workouts` order, the last tie-break.
    const movedIn = found
      .filter((o) => o.move)
      .sort((x, y) => (x.firstDueDay < y.firstDueDay ? -1 : x.firstDueDay > y.firstDueDay ? 1 : 0));
    return [...home, ...movedIn];
  });
}

/** Whether W has a set logged on `day`, live or un-ticked: what `started` means (RG38). */
export function occurrenceStarted(facts: ScheduleFacts, workoutPublicId: string, day: string) {
  return facts.sets.some((s) => s.workoutPublicId === workoutPublicId && s.day === day);
}

/**
 * Whether an occurrence first due on `firstDueDay` may still be moved (K14): first due on or after
 * today − `MISSED_MOVE_WINDOW_DAYS`. Past it, a move answers `out_of_window`.
 */
export function inMoveWindow(firstDueDay: string, today: string) {
  return isoDayDiff(today, firstDueDay) <= MISSED_MOVE_WINDOW_DAYS;
}

/**
 * Whether `day` is no further ahead than a move may reach (P54): today + `MOVE_AHEAD_DAYS`, the day
 * page's look-ahead. **The one spelling of the horizon:** `movableOccurrences` lists up to it and
 * PR 8a's `moveHorizonRefusal` answers `invalid` past it. The past side is `inMoveWindow`'s.
 */
export function inMoveHorizon(day: string, today: string) {
  return isoDayDiff(day, today) <= MOVE_AHEAD_DAYS;
}

/**
 * **The athlete's movable occurrences, as Move day lists them** (P42; `occurrencesSchema`'s
 * docblock is the read's statement of it): every occurrence on a day up to today +
 * `MOVE_AHEAD_DAYS` (`inMoveHorizon`) that sits on or after today − `MISSED_MOVE_WINDOW_DAYS` or was first due on or
 * after it; a past day's started one left out; ordered by `onDay`, then `occurrencesOn`'s order.
 * `[]` for an archived athlete. `canMoveBack` is not set here: `scheduleKeys`
 * (`./schedule-rules`) adds it, `decideMove` asked about the move's `fromDay` (P56).
 */
export function movableOccurrences(facts: ScheduleFacts, today: string): Occurrence[] {
  if (facts.archived) return [];
  const windowStart = addDays(today, -MISSED_MOVE_WINDOW_DAYS);
  // An occurrence pulled earlier than home and missed can sit before the window and still be in it.
  const first = facts.moves
    .filter((m) => isActiveMove(m) && m.firstDueDay >= windowStart)
    .reduce((earliest, m) => (m.toDay < earliest ? m.toDay : earliest), windowStart);
  const programName = new Map(facts.programs.map((p) => [p.programPublicId, p.name]));
  const workoutName = new Map(
    facts.programs.flatMap((p) => p.workouts.map((w) => [w.workoutPublicId, w.name] as const)),
  );
  const listed: Occurrence[] = [];
  for (let day = first; inMoveHorizon(day, today); day = addDays(day, 1)) {
    for (const o of occurrencesOn(facts, day)) {
      if (o.onDay < windowStart && o.firstDueDay < windowStart) continue;
      const started = occurrenceStarted(facts, o.workoutPublicId, o.onDay);
      if (started && o.onDay < today) continue;
      listed.push({
        programPublicId: o.programPublicId,
        workoutPublicId: o.workoutPublicId,
        name: workoutName.get(o.workoutPublicId)!,
        programName: programName.get(o.programPublicId)!,
        firstDueDay: o.firstDueDay,
        onDay: o.onDay,
        ...(o.move ? { fromDay: o.move.fromDay } : {}),
        ...(o.move?.reason ? { reason: o.move.reason } : {}),
        ...(started ? { started: true as const } : {}),
      });
    }
  }
  return listed;
}
