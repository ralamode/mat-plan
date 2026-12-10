import { expect, test, type Page } from '@playwright/test';

import { SEED_PROFILE_4_PUBLIC_ID } from '@mat-plan/db';

import { DESKTOP_VIEWPORT, NARROW_VIEWPORT } from './contexts';
import { athleteEditPath, SETTINGS_PATH } from '@/lib/constants';

/**
 * **Rename's loading skeleton is Rename's shape** (`app/p/[profileId]/loading.tsx` → "One fallback,
 * three shapes"; the unit proofs are in `loading.test.tsx`).
 *
 * Opening Rename from Household settings streams the athlete fallback, not a Rename one: Next
 * shows the first loading boundary of the new subtree, which is `[profileId]/loading.tsx`. Until
 * this check, that fallback was always the day page's shape, so Rename's field and Save landed
 * where bars of other heights had been. The navigation's RSC request is HELD (as in `a11y.spec.ts`'s rail
 * switch), every bar's top is read inside the fallback, then the landed page's elements are read,
 * and the two lists must match. A prefetch passes; only the navigation itself is held.
 *
 * 🔴 **Seed athlete 4, by id.** The bars sit where a one-line heading puts them, and
 * `athletes.spec.ts` pads seed athletes 2 and 3 to 40-character names while it runs in parallel.
 * No spec renames or archives athlete 4.
 */

const href = `${athleteEditPath(SEED_PROFILE_4_PUBLIC_ID)}?from=${SETTINGS_PATH}`;

/** The tops (px, rounded) of the fallback's skeleton bars, in document order. */
const barTops = (page: Page) =>
  page
    .locator('main[aria-busy="true"] .animate-pulse')
    .evaluateAll((bars) => bars.map((b) => Math.round(b.getBoundingClientRect().top)));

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

for (const viewport of [NARROW_VIEWPORT, DESKTOP_VIEWPORT]) {
  test(`at ${viewport.width}px, Settings → Rename: the skeleton's bars sit where the form lands`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(SETTINGS_PATH, { waitUntil: 'networkidle' });
    const link = page.locator(`a[href="${href}"]`);
    await expect(link, 'Settings links to seed athlete 4’s Rename').toHaveCount(1);

    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    let markHeld = () => {};
    const held = new Promise<void>((resolve) => (markHeld = resolve));
    let holding = false;
    await page.route(
      (url) => url.pathname === athleteEditPath(SEED_PROFILE_4_PUBLIC_ID),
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
    try {
      await link.click();
      await held;
      await expect(page.locator('main[aria-busy="true"]'), 'the fallback is on screen').toHaveCount(
        1,
      );
      bars = await barTops(page);
    } finally {
      release();
    }

    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
    await expect(page.locator('main form input[name="name"]')).toBeVisible();
    const landed = await landedTops(page);
    expect(landed, 'every landed element was found').not.toContain(null);
    expect(bars, 'one bar per landed element, each at its top').toEqual(landed);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });
}
