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
