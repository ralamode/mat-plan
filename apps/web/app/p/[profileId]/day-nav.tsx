import { addDays, isoDayDiff } from '@mat-plan/shared';
import { DAY_NAV_LABEL, LOOK_AHEAD_DAYS, TICK_FOCUS_CLASS } from '@/lib/constants';
import Link from 'next/link';

import { dayHref } from '@/components/day/day-href';
import { formatDayLong, formatDayShort, localWeekStartIso, pastDayShort } from '@/lib/date';

import {
  DAY_ARROW_ATTR,
  DAY_TODAY_ATTR,
  DAY_NAV_COPY,
  DAY_TODAY_COPY,
  type DayArrowDirection,
} from './day-arrow';
import { DayNavLive } from './day-nav-live';

/**
 * The date line, and the controls that move it (V1-15).
 *
 * **This REPLACES the header's `<p>Today · {date}</p>`** — it does not sit beside it. The date has
 * exactly one home, and `formatDayLong` vs `formatDayShort` is chosen by `dayLine`. Off today the
 * short form ("Yesterday · Mon, Nov 16", ~160px) fits the 224px between the arrows at 360px, as it
 * does with the year a day about a year back carries ("Sun, Nov 9, 2025", `pastDayShort`). Today
 * keeps the long form (~250px), which wraps to two 20px lines there: inside the 44px row, so
 * nothing moves, and the full date is worth the second line on the day it is logged.
 *
 * A server component — two `<Link>`s and seven more. Paging is a navigation, not a fetch, which is
 * also the cheapest answer to "don't hammer the API": one render per tap, and the week strip turns a
 * 9-tap journey into 2. Its one client island, `DayNavLive`, wraps it to say the day after a turn
 * and to keep focus on an arrow at a bound (`day-nav-live.tsx`).
 */
/**
 * Which days the arrows and the week strip reach (FAM-1 12c): one rule for both, so a link labelled
 * "Thursday" never renders another day.
 *
 * - **Back:** to the same effective floor `resolveViewedDay` uses: never later than the earliest
 *   writable day, or the arrows would disable a day the resolver would render (and the server would
 *   accept).
 * - **Forward:** to today, and past it only as look-ahead: one day further while the athlete is on
 *   a program the next day (`DayPlan.canGoForward`, the resolver's), and never past today plus
 *   `LOOK_AHEAD_DAYS`. A future day already being
 *   viewed, and the days between it and today, stay reachable.
 * - **The viewed day is always reachable**, so the strip always carries one `aria-current`.
 */
export function dayNavBounds(args: {
  day: string;
  today: string;
  floor: string;
  canGoForward: boolean;
}) {
  const { day, today, floor, canGoForward } = args;
  const earliestWritable = addDays(today, -1);
  const effectiveFloor = isoDayDiff(floor, earliestWritable) < 0 ? floor : earliestWritable;
  // The furthest forward day: today, the viewed day if it is later, then one more on look-ahead.
  const viewedOrToday = isoDayDiff(day, today) > 0 ? day : today;
  const stepped =
    canGoForward && isoDayDiff(addDays(day, 1), today) > 0 ? addDays(day, 1) : viewedOrToday;
  // Never past the horizon (`LOOK_AHEAD_DAYS`, maintainer 2026-11-17), whatever the program holds.
  const horizon = addDays(today, LOOK_AHEAD_DAYS);
  const forwardLimit = isoDayDiff(stepped, horizon) > 0 ? horizon : stepped;
  const reachable = (d: string) =>
    d === day || (isoDayDiff(d, effectiveFloor) >= 0 && isoDayDiff(d, forwardLimit) <= 0);
  return {
    reachable,
    canGoBack: reachable(addDays(day, -1)),
    canGoForward: reachable(addDays(day, 1)),
  };
}

function relativeDay(day: string, today: string, todayDate: (day: string) => string): string {
  const offset = isoDayDiff(day, today);
  if (offset === 0) return DAY_NAV_COPY.today(todayDate(day));
  if (offset === -1) return DAY_NAV_COPY.yesterday(formatDayShort(day));
  if (offset === 1) return DAY_NAV_COPY.tomorrow(formatDayShort(day));
  return pastDayShort(day, today);
}

/** The date line: v12's `dayLabel`, short off-today so it fits between the arrows at 360px. */
export function dayLine(day: string, today: string): string {
  return relativeDay(day, today, formatDayLong);
}

/**
 * The page's title: the date line, short on every day ("Today · Fri, Nov 20"), so a phone's tab
 * and the route announcer's arrival alert are not the long form. A day about a year back adds its
 * year (`pastDayShort`).
 */
export function dayTitle(day: string, today: string): string {
  return relativeDay(day, today, formatDayShort);
}

export function DayNav({
  profileId,
  day,
  today,
  floor,
  canGoForward = false,
}: {
  profileId: string;
  /** The day being viewed. */
  day: string;
  /** The active-tz today. */
  today: string;
  /** The profile's first day — the backward bound. */
  floor: string;
  /** Look-ahead: the athlete is on a program the next day (`DayPlan.canGoForward`). */
  canGoForward?: boolean;
}) {
  const href = (d: string) => dayHref(profileId, d, today);
  const bounds = dayNavBounds({ day, today, floor, canGoForward });

  const prev = addDays(day, -1);
  const next = addDays(day, 1);

  // The viewed day's week, Monday-first. Pure date arithmetic — ZERO new queries, which is what let
  // this come forward from the brainstorm's v1.x into v1: two chevrons cost 9 taps to reach last
  // Tuesday, and each tap is a full dynamic render.
  const weekStart = localWeekStartIso(day);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <DayNavLive day={day} title={dayTitle(day, today)}>
      <nav aria-label={DAY_NAV_LABEL} className="flex flex-col gap-2">
        {/* At a larger root text size this row was wider than the phone (td: the arrows' row at 200%
          text): two 88px arrows and 32px of gaps left the date under its longest word, which pushed
          › off the screen. So only what is not text stays in px: the arrows' WIDTH (`NAV_BOX_CLASS`)
          and the 8px gap. At 200% that leaves the date 360 − 64 − 88 − 16 = 192px at 360, and 152px
          at 320, over "Wednesday," (~147px); `break-words` is the net for a longer word. The arrows'
          HEIGHT stays rem (the skeleton's bars are rem) and they sit at the top (`items-start`), so a
          date that wraps to more lines on one day than another never moves them (the strip below
          still moves: day-page.md invariant 28). At 100% nothing changes: the gap was 8px and the
          arrows 44px already. */}
        <div className="flex items-start gap-[8px]">
          <DayArrow
            to={bounds.canGoBack ? href(prev) : null}
            label={DAY_NAV_COPY.previous(prev)}
            glyph="‹"
            direction="prev"
          />
          {/* The date itself is not a link — it is the current state, and a link to where you already
            are is a control that does nothing. */}
          <p className="text-muted-foreground min-w-0 flex-1 self-center text-center text-sm break-words">
            {dayLine(day, today)}
          </p>
          <DayArrow
            to={bounds.canGoForward ? href(next) : null}
            label={DAY_NAV_COPY.next(next)}
            glyph="›"
            direction="next"
          />
        </div>

        {/* 328px / 7 = 46.9px. `gap-0.5` (6 × 2px = 12px) leaves 45.1px each — over the 44px bar, but
          only just, which is why the arithmetic is written down rather than left to flex-wrap. */}
        <ul className="flex items-stretch gap-0.5">
          {week.map((d) => {
            const isViewed = d === day;
            const reachable = bounds.reachable(d);
            const weekday = new Intl.DateTimeFormat('en-US', {
              weekday: 'narrow',
              timeZone: 'UTC',
            }).format(new Date(`${d}T00:00:00Z`));
            return (
              <li key={d} className="flex-1">
                {reachable ? (
                  <Link
                    href={href(d)}
                    // `true`, not `date`: "the current date" read on the viewed day contradicted the
                    // ", today" on today's cell once look-ahead put them apart (12c review).
                    aria-current={isViewed ? 'true' : undefined}
                    aria-label={d === today ? DAY_NAV_COPY.todayCell(d) : formatDayLong(d)}
                    className={`${TICK_FOCUS_CLASS} flex min-h-11 items-center justify-center rounded-md border text-sm ${
                      isViewed
                        ? // The athlete switcher's mark for "current", one row up: the viewed day is
                          // the strongest mark in the strip, today's underline the second.
                          'bg-primary text-primary-foreground border-primary font-medium'
                        : 'border-input hover:bg-accent'
                    } ${
                      // Today, marked by more than colour: once look-ahead reaches past it, it is no
                      // longer simply the last day that can be opened (FAM-1 12c).
                      d === today ? 'underline decoration-2 underline-offset-4' : ''
                    }`}
                  >
                    {weekday}
                  </Link>
                ) : (
                  // Present but disabled, never absent: a gap in the strip reads as a rendering bug,
                  // and a screen reader should hear that the day exists and is unavailable.
                  <span
                    aria-disabled="true"
                    className="text-muted-foreground/40 border-input/40 flex min-h-11 items-center justify-center rounded-md border text-sm"
                  >
                    {/* One letter names two days ("T", "S"), so a screen reader hears the date. */}
                    <span aria-hidden="true">{weekday}</span>
                    <span className="sr-only">{DAY_NAV_COPY.unavailable(d)}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        {/* L14: back to today from any other day, on a row of its own so the arrows never move. Not
          rendered on today (a link to where you are does nothing). After a press, `DayNavLive` moves
          focus to today's cell, which this link no longer sits under. */}
        {day !== today ? (
          <div className="flex justify-end">
            <Link
              href={href(today)}
              // The arrows' reason: force-dynamic, so a prefetch buys a skeleton, not data.
              prefetch={false}
              // Not to the top: the person pressed this in the nav, and the island then focuses
              // today's cell, which Next's scroll-to-top would push below the fold on a short screen
              // at large text (external review of #887, P2-03; the e2e "short screen" case).
              scroll={false}
              aria-label={DAY_TODAY_COPY.label(today)}
              {...{ [DAY_TODAY_ATTR]: '' }}
              className={`${NAV_LINK_CLASS} px-3 text-sm font-semibold`}
            >
              {DAY_TODAY_COPY.text}
            </Link>
          </div>
        ) : null}
      </nav>
    </DayNavLive>
  );
}

/**
 * The day nav's control box: the arrows and the Today link share it, so they read as one set.
 *
 * ⚠️ **The minimum width is `MIN_TAP_TARGET_PX` in px, not `min-w-11`'s rem**, so a larger root
 * text size does not double the arrows and squeeze the date off the row (see the arrows' row). A
 * Tailwind class cannot read the constant, hence the literal. The height stays rem.
 */
const NAV_BOX_CLASS = 'flex min-h-11 min-w-[44px] items-center justify-center rounded-md border';
/** A live link in that box (the arrows, Today). */
const NAV_LINK_CLASS = `${TICK_FOCUS_CLASS} hover:bg-accent border-input ${NAV_BOX_CLASS}`;

/**
 * One chevron.
 *
 * A **`<button aria-disabled="true">`** at the bound rather than a `<span>`: a screen reader
 * announces it as unavailable instead of skipping it silently, and `INTERACTIVE` in the a11y spec
 * catches a `<button>`, so its 44px is actually measured.
 *
 * ⚠️ **`aria-disabled`, not `disabled`, since 2026-11-30** _(maintainer: the focus target at a
 * bound)_. #166 chose `disabled`, which cannot hold focus: the `<Link>` pressed to reach the bound
 * is replaced by this button, focus fell to `<body>`, and a keyboard or switch user lost their place.
 * `DayNavLive` now moves focus to this same arrow, so a repeat press is a no-op. `tabIndex={-1}`
 * keeps it out of the Tab order, as `disabled` did; it has no `onClick`, so it does nothing.
 *
 * Dimmed with a **muted foreground token**, never `opacity-40` — a 40%-opacity glyph is a live
 * `color-contrast` failure, and that is a rule the gate does catch.
 */
function DayArrow({
  to,
  label,
  glyph,
  direction,
}: {
  to: string | null;
  label: string;
  glyph: string;
  direction: DayArrowDirection;
}) {
  const glyphClass = 'text-lg leading-none';
  const marker = { [DAY_ARROW_ATTR]: direction };
  if (!to) {
    return (
      <button
        type="button"
        aria-disabled="true"
        tabIndex={-1}
        aria-label={label}
        {...marker}
        className={`${TICK_FOCUS_CLASS} ${NAV_BOX_CLASS} ${glyphClass} text-muted-foreground`}
      >
        {glyph}
      </button>
    );
  }
  return (
    // `prefetch={false}`: these are two of nine links on the page, and the route is force-dynamic —
    // prefetching them buys a skeleton, not data, and costs a request per link entering the viewport.
    <Link
      href={to}
      prefetch={false}
      aria-label={label}
      {...marker}
      className={`${NAV_LINK_CLASS} ${glyphClass}`}
    >
      {glyph}
    </Link>
  );
}
