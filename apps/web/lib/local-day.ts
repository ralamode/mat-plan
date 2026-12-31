import { localDayIso } from '@mat-plan/shared/local-day';

/**
 * Today on this device, in the browser's own zone: for a client that must name a day as it is NOW,
 * not as it was when the page rendered (a page left open past midnight).
 *
 * Its own module, and the subpath rather than the barrel: `lib/date.ts` loads zod for its wire
 * schema, and Settings' client code may not. `lib/date.ts` re-exports this for every other caller.
 */
export function deviceToday(now: Date = new Date()): string {
  return localDayIso(Intl.DateTimeFormat().resolvedOptions().timeZone, now);
}
