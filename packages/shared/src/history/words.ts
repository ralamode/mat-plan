import { keyBySelf } from '../key-by-self';
import { PRACTICE_MINUTES_MAX, PRACTICE_MINUTES_MIN } from '../values';

/**
 * **The words of History and of what is logged outside a program** (Beta 1 gate 2, F0 group 2).
 * Zod-free, on its own subpath, `@mat-plan/shared/history/words`.
 */

/**
 * What `logActivity` takes. A list, never any key. `practice` is the stored type
 * `wrestling_practice`; `mobility` is a kind of training, not the readiness check of the same name.
 */
export const ACTIVITIES = ['practice', 'competition', 'conditioning', 'walk', 'mobility'] as const;
export type Activity = (typeof ACTIVITIES)[number];
export const ACTIVITY = keyBySelf(ACTIVITIES);

/** Minutes, for any activity but practice, whose own limits are older. */
export const ACTIVITY_MINUTES = { min: 1, max: 300 } as const;

/** Whether this activity takes these minutes. `null` is "not timed", which is a real answer. */
export function activityMinutesFit(activity: Activity, minutes: number | null): boolean {
  if (minutes === null) return true;
  const { min, max } =
    activity === ACTIVITY.practice
      ? { min: PRACTICE_MINUTES_MIN, max: PRACTICE_MINUTES_MAX }
      : ACTIVITY_MINUTES;
  return Number.isInteger(minutes) && minutes >= min && minutes <= max;
}

/** The most sets one `addForgottenSets` call takes. Each has its own answer. */
export const FORGOTTEN_SETS_MAX = 50;

/** History's cards on a page, and deleted records'. */
export const HISTORY_PAGE_SIZE = 30;
/** Coming back from a day reads every page that was shown, up to this many, in one request (AX6). */
export const HISTORY_PAGES_MAX = 5;
export const DELETED_PAGE_SIZE = 50;

/**
 * Why a write here did not happen. Every word is one the row contract or a gate 2 rule already has.
 *
 * - `bad_value`: the input failed its schema, or a number is missing that nothing could fill.
 * - `not_found`: not this athlete's, another group's, or never there. One answer for all (ADR 0006).
 *   Also the transport's "no session".
 * - `retry`: the transport's rate limit, or a write that saved nothing and can be sent again.
 * - `closed_day`: the day is outside the action's window, or the athlete is archived.
 * - `slot_taken`: a live record already holds that place.
 * - `own_hidden`: a repeat of a save whose record has been deleted since. It is never brought back.
 * - `not_started`: a forgotten set's workout was not due that day and has no live set. On a note, the
 *   workout has no live set.
 * - `started`: the day already has the other version of this workout.
 * - `day_taken`: that day already has a practice. Until its one-a-day index is dropped (S3).
 * - `limit_reached`: that movement already has `MAX_SETS_PER_MOVEMENT` sets there, deleted ones included. On
 *   a restore, the day already has `MAX_DAY_EXTRAS` extras.
 * - `changed`: it is not what the sender saw. Nothing was written.
 * - `expired`: its 30 days are over, judged from the day in the token.
 * - `stale`: the note there now is not the one the sender saw. It carries nothing: the page reads the
 *   newer note.
 */
export const HISTORY_REFUSAL = keyBySelf([
  'bad_value',
  'not_found',
  'retry',
  'closed_day',
  'slot_taken',
  'own_hidden',
  'not_started',
  'started',
  'day_taken',
  'limit_reached',
  'changed',
  'expired',
  'stale',
] as const);
export type HistoryRefusal = keyof typeof HISTORY_REFUSAL;
