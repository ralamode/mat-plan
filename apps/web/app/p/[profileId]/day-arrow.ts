import { formatDayLong } from '@/lib/date';

/**
 * The day nav's plain shared values: the markers `day-nav.tsx` (a server component) sets and
 * `day-nav-live.tsx` (the client island) finds its controls by, and the Today link's copy, which
 * `e2e/day-navigation.spec.ts` imports.
 *
 * 🔴 **This lives in a plain module on purpose, not in the `'use client'` island.** A non-component
 * value exported from a `'use client'` module reaches a SERVER component as a client reference, not
 * the value, so `{ [DAY_ARROW_ATTR]: … }` rendered no attribute at all, and the focus fix found
 * nothing. jsdom tests do not cross that boundary, so they passed; the e2e caught it.
 */
export const DAY_ARROW_ATTR = 'data-day-arrow';
export type DayArrowDirection = 'prev' | 'next';

/** Marks the Today link (L14), so the island can record a press on it. */
export const DAY_TODAY_ATTR = 'data-day-today';

/**
 * The Today link (L14; the accepted prototype's `day.todayLink` / `day.todayLinkLabel`). The name
 * takes the ISO day, so it carries the arrows' date format without each caller repeating it.
 */
export const DAY_TODAY_COPY = {
  text: 'Today',
  label: (today: string) => `Back to today, ${formatDayLong(today)}`,
} as const;

/**
 * The day nav's other words (BETA1-G1 chunk 0 PR 9): the arrows' names, the week strip's cells for a
 * screen reader, and the date line's relative words. Each takes the ISO day, or the date as the line
 * prints it; "Today" is {@link DAY_TODAY_COPY}'s, so the line and the link spell it once.
 */
export const DAY_NAV_COPY = {
  previous: (day: string) => `Previous day, ${formatDayLong(day)}`,
  next: (day: string) => `Next day, ${formatDayLong(day)}`,
  todayCell: (day: string) => `${formatDayLong(day)}, today`,
  unavailable: (day: string) => `${formatDayLong(day)}, not available`,
  today: (date: string) => `${DAY_TODAY_COPY.text} · ${date}`,
  yesterday: (date: string) => `Yesterday · ${date}`,
  tomorrow: (date: string) => `Tomorrow · ${date}`,
} as const;

/**
 * How long after a page turn the day is said. ⚠️ **Unmeasured.** It is an ORDERING margin behind
 * Next's assertive route alert, which fires in the commit that shows the new day; whether an engine
 * queues or drops a polite change spoken during that alert is the device check owed by the plan
 * (`docs/plans/td-day-route-announcer.md`). The only measured precedent is 60 ms, for a different
 * collision (`ANNOUNCE_AFTER_FOCUS_MS`).
 */
export const DAY_ANNOUNCE_DELAY_MS = 200;
