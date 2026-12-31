import { addDays, isMinuteOfDay, isoDaySchema, localWeekday } from '@mat-plan/shared';

import { needsYear } from './entries/last-time';
import { APP_LOCALE } from './i18n/locale';
import { localDateParts } from './local-day';

/**
 * Date helpers for the "declared date" of an entry (activity_date is a plain DATE,
 * not a timestamp).
 *
 * RULE (V1-6c): calendar dates & weekdays come from the ACTIVE IANA TIMEZONE; UTC is
 * only for exact moments (created_at/deleted_at timestamptz). "Today" is the local
 * calendar date in the active tz — never `new Date().toISOString().slice(0,10)` (that's
 * UTC, which rolls over mid-afternoon in the Pacific and shows tomorrow's workout).
 * These helpers are pure + injectable so the whole tz/DST matrix is fast unit tests; the
 * server resolves the active tz in `lib/active-timezone.ts`.
 */

/**
 * A declared date on the wire: `YYYY-MM-DD`.
 *
 * ⚠️ **Re-exported from `@mat-plan/shared` since `V1-9b` B1-1, not declared here.** The shared
 * package needed it for `hide.ts`'s wire schemas and cannot import from `apps/web`; two declarations
 * would be a day format free to disagree across the wire. Import it from either place — they are the
 * same object.
 */
export { isoDaySchema };

// Declared in `./local-day`, which loads no zod, for a client that may not (`/settings`).
export { deviceToday, localDayIso } from './local-day';

/**
 * Whole minutes since LOCAL midnight of `now` in `timeZone` (0–1439). The wall-clock projection
 * `wake` stores in `value_num` (V1-7) so the clock renders tz-free at read time. `hourCycle:'h23'`
 * (via `localDateParts`) makes 00:00 → 0 and 23:59 → 1439 — a 12-hour hour part would map midnight
 * to 720. DST-safe: the tz database resolves the wall time; this is the wake CLOCK time, which is
 * what "average wake time" wants (not elapsed minutes).
 */
export function localMinutesSinceMidnight(timeZone: string, now: Date = new Date()): number {
  const { hour, minute } = localDateParts(timeZone, now);
  return Number(hour) * 60 + Number(minute);
}

/**
 * Format minutes-since-midnight (0–1439) as a local 12-hour clock string ("6:52 AM"). tz-FREE by
 * design: the minutes are anchored at UTC epoch and formatted in UTC, so no zone re-enters (the same
 * discipline as `formatDayLong`) — the caller already projected the local wall time into the number.
 * A number that is not a minute of one day (`isMinuteOfDay`) comes back as itself, never a wrapped
 * clock: 1440 would otherwise read `12:00 AM`.
 */
export function minutesToClock(minutes: number): string {
  if (!isMinuteOfDay(minutes)) return String(minutes);
  return (
    new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'UTC',
    })
      .format(new Date(minutes * 60_000))
      // Modern ICU (>=72) separates the time from AM/PM with a NARROW NO-BREAK SPACE (U+202F);
      // JS \s matches it, so normalize to a plain space -> display/test/e2e read "6:52 AM".
      .replace(/\s/g, ' ')
  );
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

/**
 * The Monday that starts the ISO-week containing the calendar date `day` (`YYYY-MM-DD`).
 *
 * THE week-boundary seam (V1-6b-2): feed it a LOCAL day (`localDayIso(activeTz)`); V1-15 day-nav
 * and any dashboard ISO-week bucketing should reuse this, not re-encode weekday math. Monday-based
 * (ISO-8601), matching `ramp_targets.week_start`. Pure UTC-epoch integer-day arithmetic on the safe
 * `…T00:00:00Z` parse (NEVER `new Date("YYYY-MM-DD")`): `day` is already a bare local calendar date,
 * so no zone is reinterpreted and DST never enters — the Monday is always correct.
 */
export function localWeekStartIso(day: string): string {
  // `localWeekday` is 0=Sun … 6=Sat; Mon→0 … Sun→6 steps back to THIS week's Monday.
  return addDays(day, -((localWeekday(day) + 6) % 7));
}

/**
 * A day in a sentence, as the day page's date line names it: `today`, or `on Tue, Nov 10`
 * (`pastDayShort`, so with its year from 300 days back). Shared by every "… today / on <day>" line, so they cannot drift.
 */
export function onDayText(day: string, today: string): string {
  return day === today ? 'today' : `on ${pastDayShort(day, today)}`;
}

export const TODAY_SAID = 'today';
export const TOMORROW_SAID = 'tomorrow';
export const YESTERDAY_SAID = 'yesterday';

type ShortWeekday = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
/**
 * A day already said for the middle of a sentence: "today", "tomorrow", "yesterday", or a date in the
 * shape `daySaid` writes. `onDaySaid` refuses a plain `string` and "Today" (which it would turn into
 * "on Today"); a literal in the short date's shape passes. A type only, checked by `tsc`.
 */
export type SaidDay =
  | typeof TODAY_SAID
  | typeof TOMORROW_SAID
  | typeof YESTERDAY_SAID
  | `${ShortWeekday}, ${string} ${number}`;

/**
 * A day inside a move's sentences: "today", "tomorrow", "yesterday", or the date. The day page's
 * move line and the program page's both say it with this.
 */
export function daySaid(day: string, today: string): SaidDay {
  if (day === today) return TODAY_SAID;
  if (day === addDays(today, 1)) return TOMORROW_SAID;
  if (day === addDays(today, -1)) return YESTERDAY_SAID;
  // `formatDayShort` is "Tue, Nov 17", which `Intl` can only type as a string.
  return formatDayShort(day) as SaidDay;
}

/**
 * A said day where English puts "on" before a date only: "is back today", "is back on Tue, Nov 17"
 * (never "on today"). Takes `daySaid`'s answer, since most lines get their days already said.
 */
export const onDaySaid = (said: SaidDay): string =>
  said === TODAY_SAID || said === TOMORROW_SAID || said === YESTERDAY_SAID ? said : `on ${said}`;

/**
 * The day a workout keeps, after "stays": "set for" today or a later day, "on" a day that has passed
 * ("stays on yesterday"), where "set for" would read as a booking.
 */
export const keptDaySaid = (day: string, today: string): string =>
  `${day < today ? 'on' : 'set for'} ${daySaid(day, today)}`;

/**
 * Human-readable long date from a `YYYY-MM-DD` calendar date.
 *
 * Anchored at UTC midnight and formatted in UTC BY DESIGN — and it deliberately takes NO
 * `timeZone` param. A bare calendar date has exactly one weekday, tz-invariant, so this
 * renders it correctly; re-interpreting the date-only value through a zone here would
 * reintroduce an off-by-one. The active tz belongs in computing the day (`localDayIso`),
 * never in formatting it. Feed this the LOCAL day so the header weekday matches the plan.
 */
export function formatDayShort(iso: string): string {
  // `Tue, Sep 22` ≈ 90px against `formatDayLong`'s ≈ 240px. The nav row carries two 44px arrows
  // inside 328px (the Today link has its own row, L14), so the long form does not fit off-today. Same UTC anchoring and the
  // same no-timeZone-param reasoning as the long form below.
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

export function formatDayLong(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

/**
 * A short day with no-break spaces inside it, "Fri,\u00a0Nov\u00a020", so a wrapping line (Home's
 * tile, the Put-on dialog) never splits the date across two lines (15 PR 3's UX review).
 */
export const unbrokenDay = (day: string) => formatDayShort(day).replace(/ /g, '\u00a0');

/** ", 2025" for a day about a year or more before `today` (`needsYear`), else nothing. */
const yearAfter = (day: string, today: string) =>
  needsYear(today, day) ? `, ${day.slice(0, 4)}` : '';

/** `formatDayShort` for a day that may be long past: "Sun, Nov 9", or "Sun, Nov 9, 2025". */
export const pastDayShort = (day: string, today: string): string =>
  `${formatDayShort(day)}${yearAfter(day, today)}`;

/**
 * A day named on another day's page (a moved workout's lines): `formatDayShort`, with its year when
 * the page's heading carries one (`pastDayShort` of the page's day), so a page about a year back
 * never mixes "Sun, Nov 9, 2025" with "Sat, Nov 8". `unbroken` keeps the whole date, year included,
 * on one line: a link that wraps then breaks before the date, never before the year.
 */
export function dayOnPage(day: string, page: { day: string; today: string }, unbroken = false) {
  const year = needsYear(page.today, page.day) ? day.slice(0, 4) : null;
  if (!unbroken) return year ? `${formatDayShort(day)}, ${year}` : formatDayShort(day);
  return year ? `${unbrokenDay(day)},\u00a0${year}` : unbrokenDay(day);
}

/** `unbrokenDay` with `pastDayShort`'s year, after an ordinary space: the line may break there. */
export const unbrokenPastDay = (day: string, today: string): string =>
  `${unbrokenDay(day)}${yearAfter(day, today)}`;

/**
 * An athlete's last day, the one rule for "Who's on it" and the Put-on dialog: "last day today" when
 * it is today (as recorded, C15; Take off only ever writes today), else the date.
 */
export const lastDayText = (day: string, today: string) =>
  `last day ${day === today ? 'today' : unbrokenDay(day)}`;

/** A weekday's name, from a fixed week that starts on a Sunday (2026-11-15). */
export function weekdayName(weekday: number, style: 'long' | 'short' = 'long'): string {
  return new Intl.DateTimeFormat(APP_LOCALE, { weekday: style, timeZone: 'UTC' }).format(
    new Date(Date.UTC(2026, 10, 15 + weekday)),
  );
}
