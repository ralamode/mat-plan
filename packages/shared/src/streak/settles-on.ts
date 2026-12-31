import { addDays } from '../day';
import { MISSED_MOVE_WINDOW_DAYS } from '../program/schedule';

/** How many days back work that was done and not logged can still be added (spec D9 and D25). */
export const FORGOTTEN_WORK_DAYS = 7;

/** A workout that sat on the day when it ended. */
export type SatOnDay = {
  /** The day it was first due: later than the day it sat on when it was pulled forward. */
  firstDueDay: string;
  /**
   * Whether a set of it was logged on the day before the day ended, un-ticked since or not. ⚠️ A set
   * added later does not count, so `occurrenceStarted`, which has no times, is not the answer alone.
   * Work in a replacement is not a start either: taking it off leaves this movable again.
   */
  started: boolean;
};

/**
 * **The day a day's result is final from** (spec § Capture and settle; Delta 2, item 2): the first one
 * on which nothing can change it any more. A workout pulled forward and not started can still be moved
 * until a week after it was first due, so it holds the day open longer: 8 to 14 days
 * (`FINAL_AFTER_DAYS`).
 *
 * ⚠️ **`sat` is the workouts as they stood when the day ended,** never as they stand now: a later move
 * does not change the date.
 */
export function settlesOn(day: string, sat: readonly SatOnDay[]): string {
  const held = sat.filter((o) => !o.started).map((o) => o.firstDueDay);
  // ISO days sort as text.
  const last = held.reduce((latest, d) => (d > latest ? d : latest), day);
  return addDays(last, Math.max(MISSED_MOVE_WINDOW_DAYS, FORGOTTEN_WORK_DAYS) + 1);
}
