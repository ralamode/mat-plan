import { isoDayDiff } from '@mat-plan/shared/values';

import { APP_LOCALE } from '@/lib/i18n/locale';

/** How far back "Last time" stops naming the weekday and names the date instead. */
const WEEKDAY_RANGE = 6;

/**
 * From this many days back a date carries its year: "Nov 3" with no year always means the latest one,
 * so a season-old weigh-in never reads as weeks old. Counted in days, not by calendar year: Jan 2
 * seen on Dec 31 is a year back in the same year, and Dec 28 seen on Jan 4 is a week back in another.
 */
const YEAR_FROM = 300;

/**
 * `Nov 3`, or `Nov 3, 2025` from `YEAR_FROM` days before the viewed day. `month: 'long'` spells the
 * month out, for a line that is heard and never seen (`saidWhen`).
 */
export function shortDate(
  viewedDay: string,
  day: string,
  month: 'short' | 'long' = 'short',
): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(APP_LOCALE, {
    month,
    day: 'numeric',
    ...(needsYear(viewedDay, day) && { year: 'numeric' }),
    timeZone: 'UTC',
  });
}

/**
 * Whether `day` is far enough before the viewed day (or today) to say its year. `lib/date.ts` takes
 * it from here, never the reverse: this module stays free of zod, which that one imports.
 */
export const needsYear = (viewedDay: string, day: string): boolean =>
  isoDayDiff(viewedDay, day) >= YEAR_FROM;

/**
 * The day suffix of `Last time 72.5 lb · Tue` (V1-24 3b-bw, plan W1): `null` when the weigh-in was
 * the day before the viewed one, the weekday 2–6 days back, the date (`Nov 3`) from a week back, with
 * its year from `YEAR_FROM` days back.
 *
 * Formatted from the DAY STRING, anchored at UTC and formatted in UTC, never `new Date(day)` in the
 * runtime's zone, which west of UTC is the previous day (`packages/shared/src/day.ts`). The server
 * renders it, so the same string reaches every viewer.
 */
export function lastTimeWhen(viewedDay: string, lastDay: string): string | null {
  const back = isoDayDiff(viewedDay, lastDay);
  if (back <= 1) return null;
  return back <= WEEKDAY_RANGE
    ? new Date(`${lastDay}T00:00:00Z`).toLocaleDateString(APP_LOCALE, {
        weekday: 'short',
        timeZone: 'UTC',
      })
    : shortDate(viewedDay, lastDay);
}

/**
 * The day in L13's note, "Tuesday’s weigh-in, 70.9 lb" (BETA1-G1 3a, L2-2; the prototype's `refDay`,
 * `index.html:13768-13771`): the weekday, spelled out, up to six days back (the day before
 * included, unlike "Last time"), the date (`Nov 3`) from a week back. The same range and UTC
 * anchoring as `lastTimeWhen`, so the two lines name a day alike.
 *
 * Returned ready to stand before "weigh-in" (`WEIGH_IN_COPY.refDay`): "Tuesday’s", "Nov 3’s", and
 * "the Nov 3, 2025" once it carries a year, where a possessive ("2025’s") reads badly.
 */
export function noteWhen(viewedDay: string, refDay: string): string {
  if (needsYear(viewedDay, refDay)) return `the ${shortDate(viewedDay, refDay)}`;
  const name =
    isoDayDiff(viewedDay, refDay) <= WEEKDAY_RANGE
      ? new Date(`${refDay}T00:00:00Z`).toLocaleDateString(APP_LOCALE, {
          weekday: 'long',
          timeZone: 'UTC',
        })
      : shortDate(viewedDay, refDay);
  return `${name}’s`;
}

/**
 * The day in a logged weigh-in's change line, "Since Tue: +0.4 lb (0.4 lb more)" (BETA1-G1 3a, L2-1;
 * spec L12; the prototype's `sinceDay`, `index.html:8576`): the short weekday up to six days back,
 * the day before included (a change line always names its day, where "Last time" leaves the day
 * before unsaid), the date (`Nov 3`) from a week back, with its year as `lastTimeWhen` adds it. The
 * same range and UTC anchoring as the two above.
 */
export function sinceWhen(viewedDay: string, refDay: string): string {
  return isoDayDiff(viewedDay, refDay) <= 1
    ? new Date(`${refDay}T00:00:00Z`).toLocaleDateString(APP_LOCALE, {
        weekday: 'short',
        timeZone: 'UTC',
      })
    : lastTimeWhen(viewedDay, refDay)!;
}

/**
 * `sinceWhen`'s day as the weigh-in's announcement says it: "Wednesday", "November 3", "November 3,
 * 2025". Spelled out because it is heard and never seen, and a speech engine may read "Wed" or "Mar"
 * as a word. The same range and UTC anchoring, so the message and the line on screen name one day.
 */
export function saidWhen(viewedDay: string, refDay: string): string {
  return isoDayDiff(viewedDay, refDay) <= WEEKDAY_RANGE
    ? new Date(`${refDay}T00:00:00Z`).toLocaleDateString(APP_LOCALE, {
        weekday: 'long',
        timeZone: 'UTC',
      })
    : shortDate(viewedDay, refDay, 'long');
}
