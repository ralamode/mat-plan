import { keyBySelf } from '../key-by-self';

/**
 * **The streak's words** (Beta 1 gate 2, spec § The streak contract). Zod-free, for a client component:
 * `@mat-plan/shared/streak/words`. The schemas on them are in `./facts` and `./shapes`. F0 ships
 * words and shapes only: the rule that judges a day is S1's.
 */

export const DAY_OUTCOMES = [
  'untracked',
  'pending',
  'earned',
  'excused',
  'missed',
  'neutral',
] as const;
export type DayOutcome = (typeof DAY_OUTCOMES)[number];
export const DAY_OUTCOME = keyBySelf(DAY_OUTCOMES);

/** `open`: today and yesterday. `provisional`: closed, and can still change. `settled`: final (D8). */
export const DAY_FINALITIES = ['open', 'provisional', 'settled'] as const;
export type DayFinality = (typeof DAY_FINALITIES)[number];
export const DAY_FINALITY = keyBySelf(DAY_FINALITIES);

/**
 * **Why a day has its outcome: the verdict table's ten lines, in its order**, each with the outcome
 * that line gives. The first that applies names the day.
 *
 * 1. `not_tracked`: outside every tracking period, or a date a zone change skipped.
 * 2. `still_open`: today or yesterday.
 * 3. `all_done`: something was asked for, and all of it was done.
 * 4. `activity`: nothing was asked for, and there was qualifying activity.
 * 5. `excused`: an excusal covers the day. Never its reason.
 * 6. `work_left`: something asked for was not done.
 * 7. `safety_withdrawal`: what was asked for was withdrawn for safety.
 * 8. `moved_away`: schedule-based, and a counting workout was moved off the day.
 * 9. `rest`: schedule-based, and a recognized rest day.
 * 10. `nothing_done`: anything else.
 */
export const BECAUSE_OUTCOME = {
  not_tracked: 'untracked',
  still_open: 'pending',
  all_done: 'earned',
  activity: 'earned',
  excused: 'excused',
  work_left: 'missed',
  safety_withdrawal: 'neutral',
  moved_away: 'neutral',
  rest: 'neutral',
  nothing_done: 'missed',
} as const satisfies Record<string, DayOutcome>;
export type DayBecause = keyof typeof BECAUSE_OUTCOME;
export const DAY_BECAUSES = Object.keys(BECAUSE_OUTCOME) as DayBecause[];
export const DAY_BECAUSE = keyBySelf(DAY_BECAUSES);

/** The two lines that end a streak. */
export const ENDED_BECAUSES = [
  'work_left',
  'nothing_done',
] as const satisfies readonly DayBecause[];

/** Set per athlete (D4). `daily_activity`: a planned rest day with no activity counts as missed. */
export const STREAK_POLICIES = ['schedule_based', 'daily_activity'] as const;
export type StreakPolicy = (typeof STREAK_POLICIES)[number];
export const STREAK_POLICY = keyBySelf(STREAK_POLICIES);

/**
 * What a read says instead of, or with, the number, for one athlete:
 * - `needs_zone`: no time zone is confirmed yet.
 * - `stopped`: the group asked for its streak records to stop. Nothing asks for the zone again.
 * - `starts`: the zone is known and tracking has not begun.
 * - `hidden`: counters are hidden for this athlete. No number is sent.
 * - `tracked`: the numbers.
 *
 * Where two apply, `stopped` first, then this list's order.
 */
export const STREAK_STATES = ['needs_zone', 'stopped', 'starts', 'hidden', 'tracked'] as const;
export const STREAK_STATE = keyBySelf(STREAK_STATES);

/**
 * The group's time zone, whether or not it has an athlete yet. `needed`: an owner is asked. `stopped`:
 * the group asked for its streak records to stop, so nobody is.
 */
export const GROUP_ZONES = ['needed', 'confirmed', 'stopped'] as const;
export type GroupZone = (typeof GROUP_ZONES)[number];
export const GROUP_ZONE = keyBySelf(GROUP_ZONES);

/** Where a day is when it is judged: open twice over, closed and changeable, or final. */
export const DAY_STAGES = ['today', 'yesterday', 'closed', 'settled'] as const;
export type DayStage = (typeof DAY_STAGES)[number];
export const DAY_STAGE = keyBySelf(DAY_STAGES);

/** Whether an occurrence asks this day for its work, or sat on it and is on another now. */
export const OCCURRENCE_PLACES = ['due', 'moved_away'] as const;
export type OccurrencePlace = (typeof OCCURRENCE_PLACES)[number];
export const OCCURRENCE_PLACE = keyBySelf(OCCURRENCE_PLACES);

/** A practice standing in for a workout: only `completed`, its tick, is done. `logged` has minutes. */
export const STAND_IN_PRACTICE_STATES = ['not_logged', 'logged', 'completed'] as const;
export type StandInPracticeState = (typeof STAND_IN_PRACTICE_STATES)[number];
export const STAND_IN_PRACTICE_STATE = keyBySelf(STAND_IN_PRACTICE_STATES);

/** What stands in for a workout: another workout, or a practice. */
export const STAND_IN_KINDS = ['workout', 'practice'] as const;
export type StandInKind = (typeof STAND_IN_KINDS)[number];
export const STAND_IN_KIND = keyBySelf(STAND_IN_KINDS);

/** A mark in the month view: a workout moved onto the day, or off it. */
export const MOVE_MARKS = ['moved_here', 'moved_away'] as const;
export type MoveMark = (typeof MOVE_MARKS)[number];
export const MOVE_MARK = keyBySelf(MOVE_MARKS);

/**
 * How long after a day it is final, at least and at most (spec § Capture and settle). Numbers of their
 * own, because the date is stored when the day ends: if a move window changes, these only widen, so
 * an old month still reads. `shapes.test.ts` ties them to today's windows.
 */
export const FINAL_AFTER_DAYS = { min: 8, max: 14 } as const;

/** The longest excusal, both days counted, and the furthest ahead one may start. */
export const EXCUSAL_MAX_DAYS = 31;
export const EXCUSAL_START_AHEAD_DAYS = 31;

/**
 * Why a streak write did not happen, beside the caller's two (`../caller-words`):
 * - `invalid`: the input, a zone that does not exist, or an excusal starting too far ahead.
 * - `not_found`: an id that is not the caller's group's, one that does not exist, an excusal already
 *   revoked (to change it), or no session. One answer for all (ADR 0006).
 * - `retry`: over the rate limit, or the write could not finish. Nothing the caller asked for was stored.
 * - `stopped`: the group asked for its streak records to stop, so no zone is taken. The operator clears it.
 * - `settled`: a day named is final. Comes with `firstAllowedDay`.
 * - `overlaps`: another excusal covers one of the days. Comes with that one's id and two days.
 */
export const STREAK_REFUSAL = keyBySelf([
  'invalid',
  'not_found',
  'retry',
  'stopped',
  'settled',
  'overlaps',
] as const);
