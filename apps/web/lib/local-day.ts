/**
 * **The local calendar day of an instant**, and no import: `lib/date.ts` loads zod for its wire
 * schema, and Settings' client code may not. The rule these follow is that file's docblock, which
 * re-exports the two days for every other caller.
 */

/**
 * The LOCAL date+time parts of the instant `now`, in `timeZone` — the shared `formatToParts`
 * primitive `localDayIso` and `localMinutesSinceMidnight` both build on (engine-proof: assembled
 * by part `type`, no reliance on a locale's format string). `hourCycle: 'h23'` so midnight is hour
 * `00` (not `12` on a 12-hour locale, nor `24` on `h24`). Uses the platform tz database → DST and
 * no-DST zones (Arizona, Hawaii) are handled without any manual offset math.
 */
export function localDateParts(timeZone: string, now: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  };
}

/**
 * The LOCAL calendar date (`YYYY-MM-DD`) of the instant `now`, in `timeZone`. NEVER
 * `toISOString().slice` (UTC) and NEVER `new Date("YYYY-MM-DD")` (parsed as UTC midnight).
 */
export function localDayIso(timeZone: string, now: Date = new Date()): string {
  const { year, month, day } = localDateParts(timeZone, now);
  return `${year}-${month}-${day}`;
}

/**
 * Today on this device, in the browser's own zone: for a client that must name a day as it is NOW,
 * not as it was when the page rendered (a page left open past midnight).
 */
export function deviceToday(now: Date = new Date()): string {
  return localDayIso(Intl.DateTimeFormat().resolvedOptions().timeZone, now);
}
