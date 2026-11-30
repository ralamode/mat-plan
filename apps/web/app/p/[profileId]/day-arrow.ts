/**
 * Marks a day-nav arrow by its direction: `day-nav.tsx` (a server component) sets it, and
 * `day-nav-live.tsx` (the client island) finds the arrow by it.
 *
 * 🔴 **This lives in a plain module on purpose, not in the `'use client'` island.** A non-component
 * value exported from a `'use client'` module reaches a SERVER component as a client reference, not
 * the value, so `{ [DAY_ARROW_ATTR]: … }` rendered no attribute at all, and the focus fix found
 * nothing. jsdom tests do not cross that boundary, so they passed; the e2e caught it.
 */
export const DAY_ARROW_ATTR = 'data-day-arrow';
export type DayArrowDirection = 'prev' | 'next';
