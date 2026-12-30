import { isoDayDiff } from './iso-day-diff';

/**
 * **How long a deleted record can be put back: the one rule for "30 days"** (ADR 0008, Amendment 3,
 * point 2). The delete's day is day 0. A restore works through day 30 and answers `expired` from day 31,
 * and the purge erases by the same comparison, so it never takes a record that could still come back.
 *
 * **Whole days, both UTC,** because the hide token is UTC text: no phone's or group's time zone moves
 * the end. A screen that names the end shows the last full LOCAL day before it, which can be the 29th.
 *
 * The database judges with this rule's SQL twin (`packages/db/src/queries/records-kept.ts`), on its own
 * clock. One table of cases holds the two together: `./records-kept-cases`.
 *
 * A date to show (the last day it can be put back) is worked out here too, when a screen needs one, with
 * its own column in the cases: a second `+ 1` elsewhere is the mistake the table exists to catch.
 *
 * Zod-free, on its own subpath, `@mat-plan/shared/records-kept`.
 */
export const RECORDS_KEPT_DAYS = 30;

/** Whether the 30 days of a record deleted at `hiddenAt` (a hide token, `hiddenAtSchema`) are over. */
export function keptDaysOver(hiddenAt: string, now: Date): boolean {
  return isoDayDiff(utcDay(now.toISOString()), utcDay(hiddenAt)) > RECORDS_KEPT_DAYS;
}

/** The day of a UTC timestamp's text. */
const utcDay = (utcText: string) => utcText.slice(0, 10);
