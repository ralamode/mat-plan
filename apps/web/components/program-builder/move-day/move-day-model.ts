import {
  addDays,
  isoDayDiff,
  MAX_MOVED_ONTO_DAY,
  MISSED_MOVE_WINDOW_DAYS,
  MOVE_AHEAD_DAYS,
  type Occurrence,
} from '@mat-plan/shared';

import { localWeekStartIso } from '@/lib/date';

/**
 * **The Move day sheet's rules, as data** (BETA1-G1 P2a; plan `docs/plans/beta1-g1-p2-move-day-sheet.md`).
 * Pure: what the sheet lists and offers, from the athlete's occurrences and today. No React, so each
 * rule is tested as a row.
 *
 * The write decides (`decideMove`, which a screen may not import): these rules only keep a choice
 * the write is sure to refuse off the screen, and say why, in the write's order (`judge`'s step 8).
 * Two refusals the list cannot predict (`limit_reached`, a move home's `not_scheduled`; the shape's
 * P43 and RG45) come back as `Refused` marks.
 */

/**
 * Where the sheet's entries come from: one program's (the program page); one occurrence (the day
 * card), with the workout's name for when the list no longer has it; or what was missed on the
 * programs the athlete is on today (today's page, P3).
 */
export type MoveFrom =
  | { programPublicId: string }
  | { workoutPublicId: string; firstDueDay: string; name?: string }
  | { missedOnPrograms: readonly string[] };

/** K14's key: one occurrence of a workout, named by the workout and the day it was first due. */
export const occurrenceKey = (o: Pick<Occurrence, 'workoutPublicId' | 'firstDueDay'>) =>
  `${o.workoutPublicId} ${o.firstDueDay}`;

/** Moved or not is `onDay !== firstDueDay` (the shape's docblock): no flag says it. */
export const isMoved = (o: Occurrence) => o.onDay !== o.firstDueDay;

/** A move home is a move to the day it was first due (`moveWorkoutSchema`'s docblock). */
export const isHome = (o: Pick<Occurrence, 'firstDueDay'>, day: string) => day === o.firstDueDay;

/**
 * One entry of "Which day": a choice, or text with why it can't move (prototype A-01). Started
 * first: the write answers `started` before `out_of_window`.
 */
export type Entry =
  | { kind: 'movable'; occurrence: Occurrence }
  | { kind: 'started'; occurrence: Occurrence }
  | { kind: 'too_old'; occurrence: Occurrence };

/**
 * The entries the sheet lists, in the list's order (`occurrencesSchema`'s docblock): the program's,
 * on today or later, the one occurrence a fixed `from` names, or `missedOccurrences`, every one of
 * which can be picked.
 */
export function whichEntries(
  occurrences: readonly Occurrence[],
  from: MoveFrom,
  today: string,
): Entry[] {
  if ('missedOnPrograms' in from)
    return missedOccurrences(occurrences, from.missedOnPrograms, today).map((occurrence) => ({
      kind: 'movable',
      occurrence,
    }));
  const listed =
    'programPublicId' in from
      ? occurrences.filter((o) => o.programPublicId === from.programPublicId && o.onDay >= today)
      : occurrences.filter(
          (o) => o.workoutPublicId === from.workoutPublicId && o.firstDueDay === from.firstDueDay,
        );
  return listed.map((occurrence) => {
    if (occurrence.started) return { kind: 'started', occurrence };
    // First due before today − MISSED_MOVE_WINDOW_DAYS: listed, and every move of it is refused.
    if (isoDayDiff(today, occurrence.firstDueDay) > MISSED_MOVE_WINDOW_DAYS)
      return { kind: 'too_old', occurrence };
    return { kind: 'movable', occurrence };
  });
}

/** Whether the same workout is still to do today: the usual answer is to do that one. */
export const isDueAgain = (occurrences: readonly Occurrence[], o: Occurrence, today: string) =>
  occurrences.some(
    (x) => x.workoutPublicId === o.workoutPublicId && x.onDay === today && !x.started,
  );

/** Today is the last day the write takes a move of it. */
export const isLastDayToMove = (o: Pick<Occurrence, 'firstDueDay'>, today: string) =>
  isoDayDiff(today, o.firstDueDay) === MISSED_MOVE_WINDOW_DAYS;

/**
 * **What was missed and can still move** (P3): on a day before today, nothing logged, first due
 * inside the window, with some day in reach that does not have it. Newest first, those due again
 * today after the rest. The button and the sheet both read this, so the button never opens an empty list.
 *
 * `programPublicIds` are the programs the athlete is on today that do not end today: the write refuses
 * every day outside the start a workout was due under, so one from a program they left never moves.
 */
export function missedOccurrences(
  occurrences: readonly Occurrence[],
  programPublicIds: readonly string[],
  today: string,
): Occurrence[] {
  const again = (o: Occurrence) => Number(isDueAgain(occurrences, o, today));
  return occurrences
    .filter(
      (o) =>
        o.onDay < today &&
        !o.started &&
        isoDayDiff(today, o.firstDueDay) <= MISSED_MOVE_WINDOW_DAYS &&
        programPublicIds.includes(o.programPublicId) &&
        hasADayToMoveTo(occurrences, o.workoutPublicId, today),
    )
    .sort((a, b) => again(a) - again(b) || isoDayDiff(b.onDay, a.onDay));
}

/**
 * What a destination day is, the first match winning: the write's refusals first, as text, then
 * the choices.
 */
export type TargetKind =
  /** The day the picked workout is on now. */
  | 'here'
  /** Another occurrence of the same workout is on it (`already_on_day`). */
  | 'already_has'
  /** Its home, after a first move the write would not take back (`canMoveBack` absent). */
  | 'home_not_offered'
  /** Refused while the sheet was open (`limit_reached` on the day, or this workout's home). */
  | 'refused'
  /** Its home: a choice, never capped. */
  | 'home'
  /** Already `MAX_MOVED_ONTO_DAY` moved workouts on it, as the list counts them (P43). */
  | 'full'
  | 'rest'
  /** A started entry on it: only today can have one. */
  | 'started_on'
  | 'has';

/** The kinds a person can pick. */
const CHOOSABLE: ReadonlySet<TargetKind> = new Set(['home', 'rest', 'started_on', 'has']);

export type TargetRow = {
  day: string;
  week: 'this' | 'next';
  kind: TargetKind;
  choosable: boolean;
  /** The names of the workouts on that day, every program, in the list's order. */
  workouts: string[];
  /** A `refused` row's line, as the answer said it. */
  refusedLine?: string;
};

/**
 * Refusals the sheet met while open, kept until it closes: a `limit_reached` marks the day (the
 * cap is per day); a move home's `not_scheduled` marks that workout's home only (`homeMarkKey`),
 * so another workout can still take the day.
 */
export type Refused = {
  days: ReadonlyMap<string, string>;
  homes: ReadonlyMap<string, string>;
};

export const NO_REFUSALS: Refused = { days: new Map(), homes: new Map() };

/** A home's refusal is keyed by the occurrence and the day. */
export const homeMarkKey = (o: Occurrence, day: string) => `${occurrenceKey(o)} ${day}`;

/**
 * Whether a day card offers Move day for a workout: some day in reach does not have it yet. One due
 * every day is on all of them, and its sheet would list no choice. Judged on the days alone, so
 * logging a set never makes the card's line come or go.
 */
export function hasADayToMoveTo(
  occurrences: readonly Occurrence[],
  workoutPublicId: string,
  today: string,
): boolean {
  const on = new Set(
    occurrences.filter((o) => o.workoutPublicId === workoutPublicId).map((o) => o.onDay),
  );
  return moveToDays(today).some((day) => !on.has(day));
}

/** The days "Move to" lists: today to today + `MOVE_AHEAD_DAYS`, as far as the day page opens. */
export function moveToDays(today: string): string[] {
  return Array.from({ length: MOVE_AHEAD_DAYS + 1 }, (_, i) => addDays(today, i));
}

/**
 * "Move to"'s rows for the picked occurrence. `occurrences` is the athlete's whole list, every
 * program: a destination counts the whole day (P42).
 */
export function targetRows(
  occurrences: readonly Occurrence[],
  picked: Occurrence,
  today: string,
  refused: Refused = NO_REFUSALS,
): TargetRow[] {
  const thisWeek = localWeekStartIso(today);
  return moveToDays(today).map((day) => {
    const on = occurrences.filter((o) => o.onDay === day);
    const row = (kind: TargetKind, refusedLine?: string): TargetRow => ({
      day,
      week: localWeekStartIso(day) === thisWeek ? 'this' : 'next',
      kind,
      choosable: CHOOSABLE.has(kind),
      workouts: on.map((o) => o.name),
      ...(refusedLine === undefined ? {} : { refusedLine }),
    });
    if (day === picked.onDay) return row('here');
    // `day` is not where this occurrence is, so the workout on it is another occurrence.
    if (on.some((o) => o.workoutPublicId === picked.workoutPublicId)) return row('already_has');
    if (isHome(picked, day)) {
      // `canMoveBack` is advisory: a chained move's home is offered and the write decides.
      if (picked.fromDay === picked.firstDueDay && !picked.canMoveBack)
        return row('home_not_offered');
      const homeRefused = refused.homes.get(homeMarkKey(picked, day));
      if (homeRefused !== undefined) return row('refused', homeRefused);
      return row('home');
    }
    if (on.filter(isMoved).length >= MAX_MOVED_ONTO_DAY) return row('full');
    const dayRefused = refused.days.get(day);
    if (dayRefused !== undefined) return row('refused', dayRefused);
    if (!on.length) return row('rest');
    if (on.some((o) => o.started)) return row('started_on');
    return row('has');
  });
}

/**
 * The other programs' names with a workout on the day the picked one leaves: "{programs} stays on
 * {from}." Empty when there are none.
 */
export function stillOn(occurrences: readonly Occurrence[], picked: Occurrence): string[] {
  const names = occurrences
    .filter((o) => o.onDay === picked.onDay && o.programPublicId !== picked.programPublicId)
    .map((o) => o.programName);
  return [...new Set(names)];
}

/**
 * **Whether the page offers Move back after a move** (BETA1-G1 P2b; spec P2's toast rule;
 * `dayMoveSchema`'s docblock, `day-shapes.ts`). One function, so the program page's bar and the day
 * card's toast decide it the same way (spec § Delta 6, decision 10). Three answers, because a move
 * whose `fromDay` is the first due day (Move back would be a move home) is decided by the re-read's
 * `canMoveBack`, which is not known until the page has re-read:
 *
 * 1. The receipt's `fromDay` equals its `toDay` (nothing moved): `no`.
 * 2. Its `fromDay` is the request's `firstDueDay`: the re-read entry with the request's workout and
 *    first due day, the receipt's `fromDay` and its `toDay`. Found with `canMoveBack`: `yes`; found
 *    without: `no`; not found (the list from before the move, or none): `wait`. The missed
 *    workout's window and "still due at home" are facts the flag carries.
 * 3. Otherwise a plain Move back: `yes` to the receipt's `fromDay` when it is today or later (never
 *    a past day), else `no`.
 */
export type MoveBackOffer = { kind: 'yes'; toDay: string } | { kind: 'no' } | { kind: 'wait' };

export function moveBackOffer(
  request: { workoutPublicId: string; firstDueDay: string },
  receipt: { fromDay: string; toDay: string },
  occurrences: readonly Occurrence[] | undefined,
  today: string,
): MoveBackOffer {
  if (receipt.fromDay === receipt.toDay) return { kind: 'no' };
  if (receipt.fromDay === request.firstDueDay) {
    const entry = occurrences?.find(
      (o) =>
        o.workoutPublicId === request.workoutPublicId &&
        o.firstDueDay === request.firstDueDay &&
        o.fromDay === receipt.fromDay &&
        o.onDay === receipt.toDay,
    );
    if (!entry) return { kind: 'wait' };
    return entry.canMoveBack ? { kind: 'yes', toDay: receipt.fromDay } : { kind: 'no' };
  }
  return receipt.fromDay >= today ? { kind: 'yes', toDay: receipt.fromDay } : { kind: 'no' };
}

/**
 * **The "Moved" lines under an athlete's row** (P2b): one program's moved entries on today or
 * later, in the list's order. Each names the workout's own day (`firstDueDay`), never a chained
 * move's middle day: the row describes where the workout belongs and where it is now.
 */
export function movedOn(
  occurrences: readonly Occurrence[] | undefined,
  programPublicId: string,
  today: string,
): Occurrence[] {
  return (occurrences ?? []).filter(
    (o) => o.programPublicId === programPublicId && isMoved(o) && o.onDay >= today,
  );
}
