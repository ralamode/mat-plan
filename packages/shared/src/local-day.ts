/**
 * **The local calendar day of an instant, and which time zone names are taken.** No import: Settings'
 * client code reaches this through `@mat-plan/shared/local-day` and may not load zod.
 *
 * RULE (V1-6c): a calendar date comes from a time zone, never from UTC. Moved here from
 * `apps/web/lib/` (Beta 1 gate 2, S1 A1), so the database package and the app read one rule. Which
 * zone is the caller's: the app's `lib/active-timezone.ts`, or an athlete's history (`./training-day`).
 */

/**
 * The LOCAL date+time parts of the instant `now`, in `timeZone` — the shared `formatToParts`
 * primitive `localDayIso` and the app's `localMinutesSinceMidnight` both build on (engine-proof:
 * assembled by part `type`, no reliance on a locale's format string). `hourCycle: 'h23'` so midnight
 * is hour `00` (not `12` on a 12-hour locale, nor `24` on `h24`). Uses the platform tz database → DST
 * and no-DST zones (Arizona, Hawaii) are handled without any manual offset math.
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
 * True iff `tz` is a resolvable IANA zone NAME. Dependency-free: the Intl constructor throws
 * `RangeError` on an unknown zone (more portable than `Intl.supportedValuesOf`). Used to validate
 * the client-supplied `tz` cookie before it's ever fed to date math.
 *
 * ⚠️ **A name, not a signed offset.** Intl also accepts a bare offset (`+05:00`, `-0500`).
 * Postgres reads a bare offset with the sign REVERSED (POSIX: `+05` is five hours WEST), so the same
 * cookie would name two different days on the two sides the moment a query does zone math with it.
 * So this passes an `Area/Location` name (which includes `Etc/GMT+5`, whose sign both sides read the
 * same way), exactly `UTC`, or a ZERO offset: a device set to GMT reports `+00:00`
 * (`resolvedOptions().timeZone`), and a zero offset has no sign to reverse. Abbreviations without a
 * `/` (`EST`, `GMT`) are refused too, not because their sign is reversed but because a real device
 * reports the canonical name instead. What a refusal means is the caller's: `active-timezone.ts`
 * falls back to the default zone, `screenshot-ephemeral.ts` exits.
 */
const ZERO_OFFSET = /^[+-]00(?::?00)?$/;

export function isIanaTimeZone(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  if (tz !== 'UTC' && !ZERO_OFFSET.test(tz) && !tz.includes('/')) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
