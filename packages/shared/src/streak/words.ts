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
export const DAY_BECAUSE = keyBySelf([
  'not_tracked',
  'still_open',
  'all_done',
  'activity',
  'excused',
  'work_left',
  'safety_withdrawal',
  'moved_away',
  'rest',
  'nothing_done',
] as const satisfies readonly DayBecause[]);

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
 */
export const STREAK_STATES = ['needs_zone', 'stopped', 'starts', 'hidden', 'tracked'] as const;
export const STREAK_STATE = keyBySelf(STREAK_STATES);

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
