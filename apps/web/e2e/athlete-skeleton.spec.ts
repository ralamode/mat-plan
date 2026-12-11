import { expect, test, type Page } from '@playwright/test';

import { SEED_PROFILE_PUBLIC_ID } from '@mat-plan/db';
import { SEED_PROFILE_NAME } from '@mat-plan/shared';

import { DESKTOP_VIEWPORT, NARROW_VIEWPORT, TABLET_VIEWPORT } from './contexts';
import {
  athleteEditPath,
  athletePath,
  NAV_RAIL_COPY,
  SETTINGS_COPY,
  SETTINGS_PATH,
} from '@/lib/constants';

/**
 * **Rename's loading skeleton is Rename's shape** (`app/p/[profileId]/loading.tsx` → "One fallback,
 * three shapes"; the unit proofs are in `loading.test.tsx`).
 *
 * Opening Rename from Household settings streams an athlete fallback, not a Rename one: at phone
 * and tablet widths `[profileId]/loading.tsx`, at 1280px the outer `app/p/loading.tsx`, which draws
 * the same frame on an athlete's URL (the paragraph at 1280px, below). Until
 * this check, that fallback was always the day page's shape, so Rename's field and Save landed
 * where bars of other heights had been. The navigation's RSC request is HELD (as in `a11y.spec.ts`'s rail
 * switch), every bar's top is read inside the fallback, then the landed page's elements are read,
 * and the two lists must match. A prefetch passes; only the navigation itself is held.
 *
 * 🔴 **Seed athlete 1, by id.** The bars sit where a one-line heading puts them, and
 * `athletes.spec.ts` pads seed athletes 2 and 3 to 40-character names while it runs in parallel;
 * athlete 4 is reserved for the Change e2e (`seed-ids.ts`). No spec renames or archives athlete 1,
 * and this one only reads it.
 *
 * Its own file because no existing spec holds a navigation from Settings; `athletes.spec.ts` opens
 * Rename by URL. The tap waits for Settings' prefetch of Rename to settle, as a parent's would.
 *
 * **At 1280px too, and the column's box as well as the bars' tops.** There Next streams the OUTER
 * `app/p/loading.tsx` in most runs (4 of 5 on main; 1 of 5 at 820px), because the rail's
 * prefetches of the day pages tip the router to it (`FrameForRoute` in `nav-rail-memory.tsx`). That file drew the picker's skeleton with no rail,
 * so `<main>` sat at left 304, width 672, and jumped to 256 / 1024 when Rename landed; it now draws
 * the athlete's fallback on an athlete's URL. The bars' tops alone would not see that jump.
 * ⚠️ **Not deterministic:** with the fix reverted this case fails only when Next happens to stream
 * the outer file (4 runs of 5, measured). The guard that always fails is `app/p/loading.test.tsx`.
 */

const editPath = athleteEditPath(SEED_PROFILE_PUBLIC_ID);
const href = `${editPath}?from=${SETTINGS_PATH}`;

/** The tops (px, rounded) of the fallback's skeleton bars, in document order. */
const barTops = (page: Page) =>
  page
    .locator('main[aria-busy="true"] .animate-pulse')
    .evaluateAll((bars) => bars.map((b) => Math.round(b.getBoundingClientRect().top)));

/** The `<main>` box (left and width, px, rounded): the rail's column moves it at `lg`. */
const mainBox = (page: Page, selector: string) =>
  page.locator(selector).evaluate((main) => {
    const { left, width } = main.getBoundingClientRect();
    return { left: Math.round(left), width: Math.round(width) };
  });

/** The tops of the landed page's elements the bars stand in for, in the same order. */
const landedTops = (page: Page) =>
  page.locator('main').evaluate((main) => {
    const header = main.querySelector('header')!;
    const form = main.querySelector('form')!;
    const parts = [
      ...Array.from(header.children),
      form.querySelector('label'),
      form.querySelector('input[name="name"]'),
      form.querySelector('button[type="submit"]:not([hidden])'),
    ];
    return parts.map((el) => (el ? Math.round(el.getBoundingClientRect().top) : null));
  });

for (const viewport of [NARROW_VIEWPORT, TABLET_VIEWPORT, DESKTOP_VIEWPORT]) {
  test(`at ${viewport.width}px, Settings → Rename: the skeleton's column and bars sit where the form lands`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    // The held navigation shows a fallback only once Settings has prefetched Rename's route, so
    // wait for that prefetch rather than race it (the link sits near the fold at 360px).
    const prefetched = page.waitForRequest(
      (r) => new URL(r.url()).pathname === editPath && 'next-router-prefetch' in r.headers(),
    );
    await page.goto(SETTINGS_PATH, { waitUntil: 'networkidle' });
    const link = page.getByRole('link', {
      name: SETTINGS_COPY.editFor(SEED_PROFILE_NAME),
      exact: true,
    });
    await expect(link, 'Settings links to seed athlete 1’s Rename').toHaveAttribute('href', href);
    await prefetched;
    await page.waitForLoadState('networkidle');

    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    let markHeld = () => {};
    const held = new Promise<void>((resolve) => (markHeld = resolve));
    let holding = false;
    await page.route(
      (url) => url.pathname === editPath,
      async (route) => {
        const headers = route.request().headers();
        if (!holding && 'rsc' in headers && !('next-router-prefetch' in headers)) {
          holding = true;
          markHeld();
          await released;
        }
        await route.continue();
      },
    );

    let bars: number[];
    let box: { left: number; width: number };
    try {
      await link.click();
      await held;
      await expect(page.locator('main[aria-busy="true"]'), 'the fallback is on screen').toHaveCount(
        1,
      );
      if (viewport === DESKTOP_VIEWPORT) {
        // The column's box alone would pass with an empty one: the rail is drawn, from the memory
        // Settings wrote, and marks the athlete Rename lands on.
        await expect(
          page
            .getByRole('navigation', { name: NAV_RAIL_COPY.label })
            .locator(`a[href="${athletePath(SEED_PROFILE_PUBLIC_ID)}"]`),
          'the held fallback’s rail marks the athlete being opened',
        ).toHaveAttribute('aria-current', 'page');
      }
      bars = await barTops(page);
      box = await mainBox(page, 'main[aria-busy="true"]');
    } finally {
      release();
    }

    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
    await expect(page.locator('main form input[name="name"]')).toBeVisible();
    const landed = await landedTops(page);
    expect(landed, 'every landed element was found').not.toContain(null);
    expect(bars, 'one bar per landed element, each at its top').toEqual(landed);
    expect(box, 'the fallback reserves the landed page’s column (the rail’s, at lg)').toEqual(
      await mainBox(page, 'main'),
    );
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });
}
