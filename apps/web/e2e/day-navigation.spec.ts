import { PROFILE_KIND, PROFILE_KIND_LABELS } from '@mat-plan/shared';
import { expect, test, type Page } from '@playwright/test';

import {
  ADD_ATHLETE_PATH,
  ATHLETE_FORM_COPY,
  BODYWEIGHT_COPY,
  CLOSED_DAY_NOTICE,
  MIN_TAP_TARGET_PX,
  SETTINGS_COPY,
  SETTINGS_PATH,
  LOADING_LABEL,
} from '../lib/constants';
import {
  DAY_ANNOUNCE_DELAY_MS,
  DAY_ARROW_ATTR,
  DAY_TODAY_COPY,
  DAY_NAV_COPY,
} from '../app/p/[profileId]/day-arrow';
import { formatDayLong, localWeekStartIso } from '../lib/date';

import { expectLinkTargets, expectNoAxeViolations } from './a11y-checks';
import { DESKTOP_VIEWPORT, NARROW_VIEWPORT } from './contexts';

import {
  bodyweightSection,
  changePrefix,
  isoDaysAgo,
  openIfCollapsed,
  SEED_PROFILE_ROUTE,
  SEED_PROFILE_2_ROUTE,
  dayLineText,
  dayNav,
} from './steps';

/**
 * Today's cell in the week strip: a link named for its date and ", today". Other cells can be links
 * too (the days before it, and tomorrow while on a program), so the name is matched exactly.
 */
const todayCell = (page: Page) =>
  dayNav(page).getByRole('link', { name: DAY_NAV_COPY.todayCell(isoDaysAgo(0)), exact: true });

/** The Today link (L14), by the name the app gives it. */
const todayLink = (page: Page) =>
  dayNav(page).getByRole('link', { name: DAY_TODAY_COPY.label(isoDaysAgo(0)), exact: true });

/**
 * The arrows' boxes and the date line's x and width (not its height: today's long date wraps on
 * some dates), at the top of the page so a scroll cannot move them. L14: the Today row must not
 * move any of them.
 *
 * Each `y` is measured from the nav's own top ({@link fromNavTop}): below `lg` the athlete
 * switcher sits above the nav and lists the household's athletes, which specs on other workers add
 * and archive, so the whole nav can move between two measurements.
 */
async function arrowRow(page: Page) {
  expect(await page.evaluate(() => window.scrollY), 'measured at the top of the page').toBe(0);
  const nav = dayNav(page);
  const box = async (selector: string) => {
    const b = await nav.locator(selector).boundingBox();
    if (!b) throw new Error(`no box for ${selector}`);
    return b;
  };
  const navBox = await nav.boundingBox();
  if (!navBox) throw new Error('no box for the day nav');
  const line = await box(':scope > div:first-child > p');
  return {
    prev: fromNavTop(await box(`[${DAY_ARROW_ATTR}="prev"]`), navBox),
    next: fromNavTop(await box(`[${DAY_ARROW_ATTR}="next"]`), navBox),
    line: { x: line.x, width: line.width },
  };
}

/**
 * A box with its `y` taken from the nav's top instead of the viewport's. "Paging never moves an
 * arrow" is a promise about the nav's own layout; where the nav sits on the page depends on the
 * switcher above it, whose row count follows the shared e2e household (`fullyParallel`: another
 * worker archived an athlete between two loads and moved everything 104px, run 47264470167).
 */
function fromNavTop<T extends { y: number }>(box: T, nav: { y: number }): T {
  return { ...box, y: box.y - nav.y };
}

/** `arrowRow` at the design width and at desktop, then the viewport put back. */
async function arrowRowAtWidths(page: Page) {
  const original = page.viewportSize();
  const rows = [];
  for (const viewport of [NARROW_VIEWPORT, DESKTOP_VIEWPORT]) {
    await page.setViewportSize(viewport);
    rows.push(await arrowRow(page));
  }
  if (original) await page.setViewportSize(original);
  return rows;
}

/**
 * Day navigation (V1-15).
 *
 * Motivated by a real confusion: the maintainer logged a session from a tab left open overnight and could not
 * tell which date it wrote to. The date is now in the URL, so the question is answerable by looking.
 */

test('yesterday is reachable even on a profile created today', async ({ page }) => {
  // The e2e seeds profiles TODAY. Flooring at `created_at` alone would clamp yesterday away — while
  // the server still ACCEPTS a write for it. So the floor is never later than the earliest writable
  // day, and `‹` is a live link here rather than a dead control.
  await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });
  const nav = dayNav(page);
  await expect(nav.getByRole('link', { name: /^Previous day/ })).toBeVisible();
});

test('a dated URL renders that day, and paging forward from it returns toward today', async ({
  page,
}) => {
  // `?d=` is the feature: the day is IN THE ADDRESS, so "which date did this log to?" is answerable
  // by looking rather than by reasoning about when the tab was opened.
  await page.goto(`${SEED_PROFILE_ROUTE}?d=${isoDaysAgo(1)}`, { waitUntil: 'networkidle' });

  const nav = dayNav(page);
  await nav.getByRole('link', { name: /^Next day/ }).click();
  await page.waitForURL((u) => !u.searchParams.has('d'));

  // Back on today, the canonical URL carries no `?d=` at all.
  await expect(dayLineText(page, /^Today ·/)).toBeVisible();
});

test('yesterday KEEPS its forms — the UI must not be stricter than the server', async ({
  page,
}) => {
  // The server accepts a write for today and yesterday (resolveDeclaredDay). A UI that hid
  // yesterday's forms would refuse what the endpoint allows — and it is exactly how the maintainer's
  // 09/29 session, submitted on 09/30 from a stale tab, succeeded.
  await page.goto(`${SEED_PROFILE_ROUTE}?d=${isoDaysAgo(1)}`, { waitUntil: 'networkidle' });
  // The date line names it (FAM-1 12c, v12's day label), so a pinned tab opened the next morning
  // says it is yesterday.
  await expect(dayLineText(page, /^Yesterday ·/)).toBeVisible();
  // A writable day offers the weigh-in: the field, or once logged, Change. A read-only day shows
  // neither, so this is the assertion that can fail.
  const section = bodyweightSection(page);
  // The export spec may have logged that day first, so it can arrive folded (FAM-1 12c-iii).
  await openIfCollapsed(section, BODYWEIGHT_COPY.heading);
  await expect(
    section
      .getByLabel(BODYWEIGHT_COPY.weightLabel, { exact: true })
      .or(section.getByRole('button', { name: changePrefix(BODYWEIGHT_COPY.changeSubject) })),
  ).toBeVisible();
  await expect(page.getByText(CLOSED_DAY_NOTICE)).toHaveCount(0);
});

// ⚠️ The "logging is closed" state needs a profile OLDER than the write window, and the e2e seeds
// profiles today — so the floor clamps any `?d=` back into the writable range and the notice is
// unreachable here. The gating logic is unit-tested (`isWritableDay`), but this path has no e2e.
// Closing it needs a backdated fixture profile; noted rather than left as a silent gap.

// An athlete on NO program (FAM-1 12c): look-ahead goes forward only while on a program, so
// forward stops at today and a future `?d=` renders today. The seed athletes are on the fixture
// world's programs (6c-i) and Athlete Three belongs to the archive specs, so this test adds its own
// athlete, as `bodyweight-receipt.spec.ts` does: one per run, well inside `MAX_HOUSEHOLD_ATHLETES`.
test('on no program, forward stops at today, the future renders today, and a malformed date does too', async ({
  page,
}, testInfo) => {
  const name = `12C-NAV ${testInfo.workerIndex}-${testInfo.retry} ${Date.now().toString(36)}`;
  await page.goto(ADD_ATHLETE_PATH, { waitUntil: 'networkidle' });
  await page
    .getByRole('radio', { name: new RegExp(`^${PROFILE_KIND_LABELS[PROFILE_KIND.kid]}`) })
    .check();
  await page.getByLabel(ATHLETE_FORM_COPY.nameLabel).fill(name);
  await page.getByRole('button', { name: ATHLETE_FORM_COPY.add }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  const route = new URL(page.url()).pathname;

  // A disabled button rather than a missing control, so the bound is visible.
  const nav = dayNav(page);
  await expect(nav.getByRole('button', { name: /^Next day/ })).toBeDisabled();
  // L14: no Today link on today; the same locator finds it on Yesterday below.
  await expect(todayLink(page)).toHaveCount(0);
  const onToday = await arrowRowAtWidths(page);

  // At a bound, focus stays on the arrow pressed, and the day is said (tech debt: "The route
  // announcer sometimes says the athlete, not the day"; the same arrow, maintainer 2026-11-30). By
  // keyboard: ‹ from Today reaches Yesterday, this profile's floor, so ‹ becomes the bound there.
  await nav.getByRole('link', { name: /^Previous day/ }).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => u.searchParams.has('d'));
  await expect(nav.getByRole('button', { name: /^Previous day/ })).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: /^Yesterday · / })).toBeAttached();

  // L14: off today, the Today link shows on its own row, and the arrows and the date line stay put.
  await expect(todayLink(page)).toBeVisible();
  expect(await arrowRowAtWidths(page)).toEqual(onToday);
  await expectLinkTargets(nav, 'the day nav, off today');
  await expectNoAxeViolations(page, 'the day page, off today (the Today link)');
  expect((await todayLink(page).boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(
    MIN_TAP_TARGET_PX,
  );
  // …and back: › reaches Today, where › is the bound on no program.
  await nav.getByRole('link', { name: /^Next day/ }).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => !u.searchParams.has('d'));
  await expect(nav.getByRole('button', { name: /^Next day/ })).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: /^Today · / })).toBeAttached();

  // L14: Today, by keyboard, from Yesterday. The link is gone on today, so focus lands on today's
  // cell, which names the day (the island does not say it again).
  await nav.getByRole('link', { name: /^Previous day/ }).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => u.searchParams.has('d'));
  // The island has said "Yesterday · …" and still holds it: Today must drop it and say nothing.
  const dayLine = page.getByRole('status').filter({ hasText: /^(Today|Yesterday) · / });
  await expect(dayLine).toHaveText(/^Yesterday · /);
  await todayLink(page).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => !u.searchParams.has('d'));
  await expect(dayLineText(page, /^Today ·/)).toBeVisible();
  await expect(todayCell(page)).toBeFocused();
  // Quiet through a real App Router commit, not only a jsdom rerender (ChatGPT's P2-01 on #887):
  // past the island's delay, its region holds no day line. Next's own announcer is not asserted.
  await page.waitForTimeout(DAY_ANNOUNCE_DELAY_MS * 3);
  await expect(dayLine).toHaveCount(0);

  for (const bad of [
    `?d=${isoDaysAgo(-1)}`,
    `?d=${isoDaysAgo(-5)}`,
    '?d=not-a-date',
    '?d=09292026',
  ]) {
    await page.goto(`${route}${bad}`, { waitUntil: 'networkidle' });
    await expect(dayLineText(page, /^Today ·/), bad).toBeVisible();
  }

  // Archived again, so later specs' pickers, rail and switcher do not list it.
  await page.goto(SETTINGS_PATH, { waitUntil: 'networkidle' });
  const archive = page.getByRole('button', { name: SETTINGS_COPY.archiveFor(name) });
  await archive.click();
  await expect(archive).toHaveCount(0);
});

test('a tap on a day in the week strip opens it and marks it, and a tap on today comes back', async ({
  page,
}) => {
  await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });
  const nav = dayNav(page);
  const today = isoDaysAgo(0);
  const yesterday = isoDaysAgo(1);
  // Another day in today's (Monday-first) week that the strip links to: yesterday, or on a Monday
  // tomorrow, which this athlete reaches as look-ahead (the seed puts them on a program).
  // Only Mondays run that branch; day-page.spec.ts's 'tomorrow is look-ahead' covers it every day.
  const isMonday = localWeekStartIso(yesterday) !== localWeekStartIso(today);
  const other = isMonday ? isoDaysAgo(-1) : yesterday;
  const otherCell = nav.getByRole('link', { name: formatDayLong(other), exact: true });

  // aria-current is how a screen reader user knows which day they are on (`true`, since FAM-1 12c:
  // "date" read as "the current date" beside today's own ", today"). Exactly one, on the viewed day.
  const viewed = nav.locator('[aria-current="true"]');
  await expect(viewed).toHaveCount(1);
  await expect(todayCell(page)).toHaveAttribute('aria-current', 'true');

  // Tap 1: the other day opens, and the mark moves to its cell.
  await otherCell.click();
  await page.waitForURL((u) => u.searchParams.get('d') === other);
  await expect(dayLineText(page, isMonday ? /^Tomorrow ·/ : /^Yesterday ·/)).toBeVisible();
  await expect(otherCell).toHaveAttribute('aria-current', 'true');
  await expect(todayCell(page)).not.toHaveAttribute('aria-current');
  await expect(viewed).toHaveCount(1);

  // Tap 2: today's cell opens today on the bare path, and the mark comes back with it.
  await todayCell(page).click();
  await page.waitForURL((u) => !u.searchParams.has('d'));
  await expect(dayLineText(page, /^Today ·/)).toBeVisible();
  await expect(todayCell(page)).toHaveAttribute('aria-current', 'true');
  await expect(otherCell).not.toHaveAttribute('aria-current');
  await expect(viewed).toHaveCount(1);
});

test.describe('the Today link on a phone (L14)', () => {
  test.use({ hasTouch: true });

  test("a tap lands on today's cell with no focus ring, and its row fits at 200% text", async ({
    page,
  }) => {
    await page.goto(`${SEED_PROFILE_ROUTE}?d=${isoDaysAgo(1)}`, { waitUntil: 'networkidle' });

    // At the design width with doubled text, the Today row itself does not overflow. (The arrows'
    // row above it is a separate, older question: tech debt, not L14.)
    await page.setViewportSize(NARROW_VIEWPORT);
    // An inline style on <html>, as movement-picker.a11y.spec.ts does: the CSP refuses addStyleTag.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    // Boxes, not scrollWidth: the row is `justify-end`, so a too-wide link spills off its START
    // edge, which is never scrollable, and scrollWidth would not see it.
    const fits = await todayLink(page).evaluate((link) => {
      const l = link.getBoundingClientRect();
      const r = link.parentElement!.getBoundingClientRect();
      return l.left >= r.left && l.right <= r.right;
    });
    expect(fits, 'the Today link spills out of its row at 200% text').toBe(true);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });

    // A thumb, not a keyboard: focus still moves to today's cell (the link is gone), and the
    // programmatic focus after a touch must not draw the 3px focus-visible ring.
    await todayLink(page).tap();
    await page.waitForURL((u) => !u.searchParams.has('d'));
    await expect(todayCell(page)).toBeFocused();
    // What is painted, not only the browser's heuristic: a `focus:` (not `focus-visible:`) class
    // would draw the ring after every tap and still leave `:focus-visible` false.
    const ring = await todayCell(page).evaluate((el) => ({
      focusVisible: el.matches(':focus-visible'),
      outline: getComputedStyle(el).outlineStyle,
    }));
    expect(ring).toEqual({ focusVisible: false, outline: 'none' });
  });

  test("by keyboard on a short screen at 200% text, today's cell is scrolled into view", async ({
    page,
  }) => {
    // ChatGPT's P2-03 on #887: the cell is a row ABOVE the link that held focus, so with the link at
    // the top of a short screen it can start off the top. An arrow keeps `preventScroll`; Today
    // lets the browser bring the cell into view.
    await page.setViewportSize({ width: NARROW_VIEWPORT.width, height: 320 });
    await page.goto(`${SEED_PROFILE_ROUTE}?d=${isoDaysAgo(1)}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await todayLink(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await todayLink(page).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL((u) => !u.searchParams.has('d'));
    await expect(todayCell(page)).toBeFocused();
    // Wholly visible, not a sliver: a partly hidden focused cell is the bug.
    await expect(todayCell(page)).toBeInViewport({ ratio: 1 });
  });
});

/**
 * 🔴 **The skeleton reserves the Today row for a dated URL** (td: the day skeleton's height off
 * today). It is what a reload, a shared link or an arrival from another athlete shows (on ‹ with its
 * request held the old day stayed on screen; a prefetched strip tap was not probed), and it drew
 * today's shape, so a day other than today landed 52px taller. A race cannot prove a skeleton's
 * height, so the navigation is a soft one with its RSC request HELD, as `day-page.spec.ts` holds a
 * switch. It starts on the OTHER athlete's day page: from outside `/p/…` (Settings) Next shows
 * `app/p/loading.tsx` instead, the boundary above the first segment that changes. Desktop: the
 * switcher row (phone only) is not in play. Today is the control: same skeleton, no Today row.
 */
test.describe('the loading skeleton reserves the day nav the page lands with', () => {
  test.use({ viewport: DESKTOP_VIEWPORT });

  /** The root layout's live region (`loading-announcer.tsx`): a child of `body`, so outside `main`. */
  const loadingRegion = (page: Page) => page.locator('body > [role="status"]');

  for (const [what, query] of [
    ['today', ''],
    ['yesterday', `?d=${isoDaysAgo(1)}`],
  ] as const) {
    test(`${what}: the skeleton's header ends where the landed day nav ends`, async ({ page }) => {
      await page.goto(SEED_PROFILE_2_ROUTE, { waitUntil: 'networkidle' });
      const target = `${SEED_PROFILE_ROUTE}${query}`;
      const isNavigation = (request: { url(): string; headers(): Record<string, string> }) => {
        const headers = request.headers();
        return (
          new URL(request.url()).pathname === SEED_PROFILE_ROUTE &&
          'rsc' in headers &&
          !('next-router-prefetch' in headers)
        );
      };
      let release = () => {};
      const released = new Promise<void>((resolve) => (release = resolve));
      let markHeld = () => {};
      const held = new Promise<void>((resolve) => (markHeld = resolve));
      let holding = false;
      await page.route(
        (url) => url.pathname === SEED_PROFILE_ROUTE,
        async (route) => {
          if (!holding && isNavigation(route.request())) {
            holding = true;
            markHeld();
            await released;
          }
          await route.continue();
        },
      );

      let skeletonBottom: number;
      try {
        // A soft navigation, as a `<Link>` makes: the switcher's links open today, never a `?d=`.
        await page.evaluate((href) => {
          (window as unknown as { next: { router: { push(h: string): void } } }).next.router.push(
            href,
          );
        }, target);
        await held;
        await expect(
          page.locator('main[aria-busy="true"]'),
          'the fallback is on screen',
        ).toHaveCount(1);
        // The skeleton's header stack: the element after its screen-reader "Loading…". Scoped to
        // `main`: the root layout's live region says "Loading…" too once the fallback is slow.
        skeletonBottom = await page
          .locator('main')
          .getByText(LOADING_LABEL, { exact: true })
          .evaluate((el) => el.nextElementSibling!.getBoundingClientRect().bottom);
        // The held fallback is a slow load, so the screen reader is told, from the root layout's
        // region: outside `main` and its `aria-busy` (`loading-announcer.tsx`).
        await expect(loadingRegion(page), 'a slow load is announced').toHaveText(LOADING_LABEL);
      } finally {
        release();
      }

      await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
      await expect(loadingRegion(page), 'the region empties when the page lands').toHaveText('');
      const landed = await dayNav(page).boundingBox();
      expect(landed).not.toBeNull();
      expect(
        Math.abs(landed!.y + landed!.height - skeletonBottom),
        `the day nav lands where its skeleton ended (${what})`,
      ).toBeLessThanOrEqual(1);
    });
  }
});

/**
 * 🔴 **The arrows' row fits at 200% root text, at 360 and at 320px** (td: the day-nav arrows' row
 * overflows at 200% text). `html { font-size: 200% }` models a browser's font-size setting, which
 * doubles rem; it is not iOS Safari's page zoom, which shrinks the viewport instead. Before the fix
 * both arrows were 88px wide (rem), and the date could not shrink under its longest word, so ›
 * ended at x 365–372 on a 360px screen.
 *
 * Scoped to the nav: at 200% the page itself still scrolls sideways at the set tables, which are
 * not this row's (a separate tech-debt candidate).
 */
test.describe('the day nav at 200% root text', () => {
  for (const width of [NARROW_VIEWPORT.width, 320]) {
    test(`at ${width}px the arrows stay inside the nav and keep their boxes from today to yesterday`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: NARROW_VIEWPORT.height });
      const measure = async (query: string) => {
        await page.goto(`${SEED_PROFILE_ROUTE}${query}`, { waitUntil: 'networkidle' });
        // An inline style on <html>, as the L14 cases do: the CSP refuses addStyleTag.
        await page.evaluate(() => {
          document.documentElement.style.fontSize = '200%';
        });
        return dayNav(page).evaluate((nav, attr) => {
          const box = (el: Element) => {
            const b = el.getBoundingClientRect();
            return { x: b.x, y: b.y, width: b.width, height: b.height, right: b.right };
          };
          const line = nav.querySelector(':scope > div:first-child > p')!;
          // A word drawn on two lines is a word broken in the middle: one rect per line it touches.
          const brokenWords: string[] = [];
          const text = line.firstChild!;
          const words = (text.textContent ?? '').matchAll(/\S+/g);
          for (const word of words) {
            const range = document.createRange();
            range.setStart(text, word.index);
            range.setEnd(text, word.index + word[0].length);
            if (range.getClientRects().length > 1) brokenWords.push(word[0]);
          }
          return {
            nav: box(nav),
            prev: box(nav.querySelector(`[${attr}="prev"]`)!),
            next: box(nav.querySelector(`[${attr}="next"]`)!),
            brokenWords,
            viewport: window.innerWidth,
          };
        }, DAY_ARROW_ATTR);
      };

      const today = await measure('');
      const yesterday = await measure(`?d=${isoDaysAgo(1)}`);
      for (const [day, m] of [
        ['today', today],
        ['yesterday', yesterday],
      ] as const) {
        expect(m.prev.x, `${day}: ‹ inside the nav`).toBeGreaterThanOrEqual(m.nav.x - 1);
        expect(m.next.right, `${day}: › inside the nav`).toBeLessThanOrEqual(m.nav.right + 1);
        expect(m.nav.right, `${day}: the nav inside the screen`).toBeLessThanOrEqual(m.viewport);
        expect(m.prev.width, `${day}: ‹ keeps its tap target`).toBeGreaterThanOrEqual(
          MIN_TAP_TARGET_PX,
        );
        // At 320 a long weekday or month may break as a last resort; at the design width none does.
        if (width === NARROW_VIEWPORT.width) expect(m.brokenWords, `${day}: words`).toEqual([]);
      }
      // L14's rule at large text too: paging between days never moves an arrow, within the nav
      // (`fromNavTop`: the switcher above it follows the shared household).
      for (const arrow of ['prev', 'next'] as const) {
        const [todayBox, yesterdayBox] = [
          fromNavTop(today[arrow], today.nav),
          fromNavTop(yesterday[arrow], yesterday.nav),
        ];
        for (const key of ['x', 'y', 'width', 'height'] as const) {
          expect(
            Math.abs(todayBox[key] - yesterdayBox[key]),
            `${arrow}'s ${key}, today against yesterday`,
          ).toBeLessThanOrEqual(1);
        }
      }
    });
  }
});
