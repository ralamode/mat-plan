import { expect, type Page } from '@playwright/test';

// Relative imports only: the tsx-run screenshot script imports this (`holdNavigation`).
import { NAV_RAIL_COPY, PICKER_COPY } from '../lib/constants';

/**
 * Shared e2e context values (OSS-2). Kept dependency-light (no `@mat-plan/db`, unlike `steps.ts`).
 *
 * ⚠️ **`NO_GATE_STATE` was deleted at AUTH-1 1d, not renamed.** It was `{ cookies: [], origins: [] }`
 * — an empty jar, used to opt a spec OUT of the gate-authenticated `storageState`. There is no
 * authenticated state to opt out of any more: the harness session comes from the process env
 * (`E2E_SESSION_BYPASS_USER_ID`), which a cookie jar cannot override. 🔴 Renaming it
 * `NO_SESSION_STATE` would have asserted exactly that false property, which is why it is gone
 * instead. A spec that needs a stranger uses the SECOND SERVER, `SIGNED_OUT_ORIGIN` (`playwright.config.ts`).
 */

/** ~iPhone 14, the primary device — the a11y spec, the landing's above-the-fold check. */
export const MOBILE_VIEWPORT = { width: 390, height: 844 };

/**
 * The NARROWEST width AGENTS.md commits to ("every screen must work from ~360px up"). 390 is the
 * device; **360 is the contract**, and the two are not the same test — the strength set row's own
 * comments budget against the ~294px of usable width that only exists at 360.
 *
 * Lifted here at PROF-1 a-r, when `athletes.spec.ts` became the second spec to need it and declared
 * a copy whose comment read "mirrors `a11y.spec.ts`'s own constant" — a copy that knew it was one.
 */
export const NARROW_VIEWPORT = { width: 360, height: 780 };

/** The narrowest width the Beta 1 spec's L16 measures. The app's contract is {@link NARROW_VIEWPORT}. */
export const SMALLEST_VIEWPORT = { width: 320, height: 780 };

/** The browser's text size at 200%, twice Chromium's default of 16px. */
const DOUBLE_TEXT_PX = 32;

/**
 * Set the browser's own text setting to `px` (16 is 100%), on a page before or after it loads.
 * {@link setDoubleText} says why this setting and not a root `font-size`.
 */
export async function setTextSize(page: Page, px: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: px } });
}

/**
 * Set the browser's own text setting to 200%, for a phone viewport. Call it before the page loads,
 * and {@link expectDoubleText} after; on a page already open, call {@link doubleTextNow} instead.
 *
 * It is Chromium's font-size setting (`Page.setFontSizes` over CDP), the one a person changes: a
 * root `font-size` override leaves media queries at 16px, so a rem query (`narrow:`) would not see
 * it, and page zoom changes the viewport instead. Chromium only: the suite's only browser.
 */
export async function setDoubleText(page: Page): Promise<void> {
  await setTextSize(page, DOUBLE_TEXT_PX);
}

/**
 * {@link setDoubleText} took, in the page's text and in its rem media queries, so a setting that
 * silently failed to apply cannot pass as a fit. The query is `narrow:`'s, true up to 640px wide.
 */
export async function expectDoubleText(page: Page): Promise<void> {
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).fontSize),
    'the browser text setting is at 200%',
  ).toBe(`${DOUBLE_TEXT_PX}px`);
  expect(
    await page.evaluate(() => matchMedia('(max-width: 20rem)').matches),
    'the narrow layout sees the browser text setting',
  ).toBe(true);
}

/**
 * ~iPad Air portrait. **Below Tailwind's `lg` (64rem), so this is still the phone layout** — which
 * is the whole reason `UI-5` measures it: a tablet must not get a half-built desktop.
 *
 * Lifted here at `UI-5`, which would have been the THIRD copy of the pair (`a11y.spec.ts` and
 * `scripts/capture.ts` each had one) — the same trigger that lifted `NARROW_VIEWPORT`.
 */
export const TABLET_VIEWPORT = { width: 820, height: 1180 };

/** A laptop, and the only width at which the app shell's nav rail exists at all. */
export const DESKTOP_VIEWPORT = { width: 1280, height: 900 };

/**
 * The app shell's nav rail (`UI-5`). It is `hidden lg:flex`, so below `lg` this resolves to
 * **zero** elements — which is what the phone specs assert, and why the locator is shared rather
 * than spelled out in each.
 */
export const navRail = (page: Page) => page.getByRole('navigation', { name: NAV_RAIL_COPY.label });

/** The picker's `<h1>` — what "landed on the app home" looks like. */
export const pickerHeading = (page: Page) =>
  page.getByRole('heading', { name: PICKER_COPY.heading, exact: true, level: 1 });

/**
 * **The horizontal-overflow check, once** (PROF-1 b).
 *
 * 🔴 **It was written three times before this.** `a11y.spec.ts` had it as a private function,
 * `athletes.spec.ts` had it inline inside a loop, and PROF-1 b was about to add a third — which is
 * the maintainer's N4 rule exactly: a block that appears twice gets parameterized at the second copy.
 *
 * Why it exists at all: `expectTapTargets` measures control **height**, so a row that runs off the
 * side of a phone passes every other scan in the suite. `scrollWidth > clientWidth` is the one
 * measurement that catches it, and it is opt-in per test rather than part of the `ROUTES` loop
 * because it needs a narrow viewport and a page in the state being measured.
 */
export async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(() => {
    const d = document.documentElement;
    return { scrollWidth: d.scrollWidth, clientWidth: d.clientWidth };
  });
  expect(
    overflow.scrollWidth,
    `${label}: the page scrolls horizontally ` +
      `(scrollWidth ${overflow.scrollWidth} > clientWidth ${overflow.clientWidth})`,
  ).toBeLessThanOrEqual(overflow.clientWidth);
}

/**
 * Every running animation settled: a cancelled one rejects `finished`, and has settled all the same.
 *
 * Call it after a change of text size and before measuring. The shared `Button` transitions every
 * property, so its text and padding grow over the frames after the change: measured at once, a
 * button that will run past the screen still fits.
 */
export async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        // An infinite animation (decoration, e.g. falling snow) never finishes; wait for the rest.
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) =>
          a.finished.catch(() => {
            /* A cancelled animation rejects with AbortError, and has settled all the same. */
          }),
        ),
    ),
  );
}

/**
 * {@link setDoubleText} on a page that is already open: waits until the page shows the setting (the
 * check retries, as it takes a moment to apply) and its layout has settled.
 */
export async function doubleTextNow(page: Page): Promise<void> {
  await setDoubleText(page);
  await expect(() => expectDoubleText(page)).toPass({ timeout: 5_000 });
  await settleAnimations(page);
}

/**
 * Holds the navigation to `pathname` (its RSC request; a prefetch, `next-router-prefetch`, passes)
 * until `release()`, so a `loading.tsx` fallback stays on screen for as long as a test asserts it. A
 * timing race cannot prove what a fallback shows. `held` resolves once the request is caught. Call
 * `release()` in a `finally`, or a failed assertion leaves the request hanging.
 */
export async function holdNavigation(page: Page, pathname: string) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let markHeld = () => {};
  const held = new Promise<void>((resolve) => (markHeld = resolve));
  let holding = false;
  await page.route(
    (url) => url.pathname === pathname,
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
  return { held, release };
}

/** How long a loaded page may take to hydrate: past it `expectHydrated` fails and says so. */
export const HYDRATION_TIMEOUT_MS = 5_000;

/**
 * React has taken over the page: `<main>` and every control and table cell in it carry React's own
 * key. Until then a typed value or a tap can be lost, and a value written into a cell is replaced. The
 * key is React's internal name, so an upgrade that renames it fails here.
 */
export async function expectHydrated(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const main = document.querySelector('main');
          return (
            main !== null &&
            [main, ...main.querySelectorAll('button, input, td')].every((el) =>
              Object.keys(el).some((key) => key.startsWith('__reactFiber$')),
            )
          );
        }),
      {
        message: 'the page has hydrated (every control and cell carries React’s __reactFiber$ key)',
        timeout: HYDRATION_TIMEOUT_MS,
      },
    )
    .toBe(true);
}
