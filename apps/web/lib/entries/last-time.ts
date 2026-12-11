import { isoDayDiff } from '@mat-plan/shared';

import { APP_LOCALE } from '@/lib/i18n/locale';

/** How far back "Last time" stops naming the weekday and names the date instead. */
const WEEKDAY_RANGE = 6;

/**
 * The day suffix of `Last time 72.5 lb · Tue` (V1-24 3b-bw, plan W1): `null` when the weigh-in was
 * the day before the viewed one, the weekday 2–6 days back, the date (`Nov 3`) from a week back.
 *
 * Formatted from the DAY STRING, anchored at UTC and formatted in UTC, never `new Date(day)` in the
 * runtime's zone, which west of UTC is the previous day (`packages/shared/src/day.ts`). The server
 * renders it, so the same string reaches every viewer.
 */
export function lastTimeWhen(viewedDay: string, lastDay: string): string | null {
  const back = isoDayDiff(viewedDay, lastDay);
  if (back <= 1) return null;
  const date = new Date(`${lastDay}T00:00:00Z`);
  return back <= WEEKDAY_RANGE
    ? date.toLocaleDateString(APP_LOCALE, { weekday: 'short', timeZone: 'UTC' })
    : date.toLocaleDateString(APP_LOCALE, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/**
 * The day in L13's note, "Tuesday’s weigh-in, 70.9 lb" (BETA1-G1 3a, L2-2; the prototype's `refDay`,
 * `index.html:13768-13771`): the weekday, spelled out, up to six days back (the day before
 * included, unlike "Last time"), the date (`Nov 3`) from a week back. The same range and UTC
 * anchoring as `lastTimeWhen`, so the two lines name a day alike.
 */
export function noteWhen(viewedDay: string, refDay: string): string {
  const date = new Date(`${refDay}T00:00:00Z`);
  return isoDayDiff(viewedDay, refDay) <= WEEKDAY_RANGE
    ? date.toLocaleDateString(APP_LOCALE, { weekday: 'long', timeZone: 'UTC' })
    : date.toLocaleDateString(APP_LOCALE, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/**
 * The day in a logged weigh-in's change line, "Since Tue: +0.4 lb (0.4 lb more)" (BETA1-G1 3a, L2-1;
 * spec L12; the prototype's `sinceDay`, `index.html:8576`): the short weekday up to six days back,
 * the day before included (a change line always names its day, where "Last time" leaves the day
 * before unsaid), the date (`Nov 3`) from a week back. The same range and UTC anchoring as the two
 * above.
 */
export function sinceWhen(viewedDay: string, refDay: string): string {
  return isoDayDiff(viewedDay, refDay) <= 1
    ? new Date(`${refDay}T00:00:00Z`).toLocaleDateString(APP_LOCALE, {
        weekday: 'short',
        timeZone: 'UTC',
      })
    : lastTimeWhen(viewedDay, refDay)!;
}
