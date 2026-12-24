import { expect, test, type Page } from '@playwright/test';

import { SEED_PROFILE_PUBLIC_ID } from '@mat-plan/db';
import { SEED_PROFILE_NAME } from '@mat-plan/shared';

import {
  DESKTOP_VIEWPORT,
  holdNavigation,
  NARROW_VIEWPORT,
  navRail,
  TABLET_VIEWPORT,
} from './contexts';
import { dayNav } from './steps';
import {
  athleteEditPath,
  athletePath,
  LOADING_LABEL,
  SETTINGS_COPY,
  SETTINGS_PATH,
} from '@/lib/constants';
import { PROGRAMS_PATH } from '@/lib/program-routes';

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

    const { held, release } = await holdNavigation(page, editPath);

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
          navRail(page).locator(`a[href="${athletePath(SEED_PROFILE_PUBLIC_ID)}"]`),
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

/**
 * **The same check for the day page, opened from the side menu at 1280px.** A click on an athlete in
 * the rail from Settings or Programs enters `/p/…` from outside it, where Next can stream the outer
 * `app/p/loading.tsx` (the docblock at the top), so the column, the rail's mark and the header's
 * bars must be the day page's whichever file it picks. Only the header's bars: below the day nav the
 * skeleton is a guess at a notice and two sections, which this athlete's day need not match.
 * ⚠️ The same limit as above: with the outer file wrong, this fails only when Next streams it.
 */
for (const [from, path] of [
  ['Settings', SETTINGS_PATH],
  ['Programs', PROGRAMS_PATH],
] as const) {
  test(`at ${DESKTOP_VIEWPORT.width}px, ${from} → an athlete in the rail: the skeleton's column and header sit where the day page lands`, async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    const dayPath = athletePath(SEED_PROFILE_PUBLIC_ID);
    // The response, not the request: a click before it lands finds no fallback to show.
    const prefetched = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === dayPath && 'next-router-prefetch' in r.request().headers(),
    );
    await page.goto(path, { waitUntil: 'networkidle' });
    await (await prefetched).finished();

    const marked = navRail(page).locator('[aria-current="page"]');
    const { held, release } = await holdNavigation(page, dayPath);
    let bars: number[];
    let box: { left: number; width: number };
    try {
      await navRail(page).locator(`a[href="${dayPath}"]`).click();
      await held;
      await expect(page.locator('main[aria-busy="true"]'), 'the fallback is on screen').toHaveCount(
        1,
      );
      await expect(marked, 'the held fallback’s rail marks one row').toHaveCount(1);
      await expect(marked, 'and it is the athlete being opened').toHaveAttribute('href', dayPath);
      // The header's stack is the element after the screen-reader "Loading…"; its switcher bar is
      // `display: none` at this width, so it has no height.
      bars = await page
        .locator('main')
        .getByText(LOADING_LABEL, { exact: true })
        .evaluate((el) =>
          Array.from(el.nextElementSibling!.children)
            .map((bar) => bar.getBoundingClientRect())
            .filter(({ height }) => height > 0)
            .map(({ top }) => Math.round(top)),
        );
      box = await mainBox(page, 'main[aria-busy="true"]');
    } finally {
      release();
    }

    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
    await expect(dayNav(page)).toBeVisible();
    // The back link, the name, then the day nav's two rows: the arrows and the week strip.
    const landed = await dayNav(page).evaluate((nav) => {
      const header = nav.closest('header')!;
      const parts = [header.querySelector('a'), header.querySelector('h1'), ...nav.children];
      return parts.map((el) => (el ? Math.round(el.getBoundingClientRect().top) : null));
    });
    expect(bars, 'one bar per part of the header, each at its top').toEqual(landed);
    expect(box, 'the fallback reserves the landed page’s column, beside the rail').toEqual(
      await mainBox(page, 'main'),
    );
    await expect(marked, 'the landed rail marks the same athlete').toHaveAttribute('href', dayPath);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });
}
