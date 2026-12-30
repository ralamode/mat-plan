import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addDays,
  DEFAULT_BODYWEIGHT_UNIT,
  localWeekday,
  MASS_UNITS,
  MAX_REPS_PER_SET,
  PROFILE_KIND,
  TRACKING_TYPE,
} from '@mat-plan/shared';
import {
  familyProgram,
  heavyASupersets,
  todayTwoPrograms,
} from '@mat-plan/shared/program/fixtures';

import { PREVIEW_DAY_PLANS, previewHref } from '../app/design/program/preview-registry';
import { DAY_COPY, EXTRA_COPY, PROGRAM_COPY } from '../components/day/day-copy';
import { unitSuffix } from '../components/day/row-values';
import { WEIGH_IN_COPY } from '../components/day/weigh-in-copy';
import {
  AMEND_COPY,
  athleteRoutinePath,
  BODYWEIGHT_COPY,
  CLOSED_DAY_NOTICE,
  TICK_DOUBLE_TAP_MS,
  LIFE_COPY,
  LOOK_AHEAD_DAYS,
  MIN_TAP_TARGET_PX,
  ROUTINE_COPY,
  SAVE_FAILED,
} from '../lib/constants';
import { EARLY_TAP_ATTRIBUTE } from '../lib/early-tap';
import { LIFE_ACTIVITIES } from '../lib/life/life-activities';

import { expectNoAxeViolations, expectNoOverflowWithin, expectTapTargets } from './a11y-checks';
import {
  DESKTOP_VIEWPORT,
  expectDoubleText,
  expectHydrated,
  expectNoHorizontalOverflow,
  holdNavigation,
  HYDRATION_TIMEOUT_MS,
  MOBILE_VIEWPORT,
  NARROW_VIEWPORT,
  setDoubleText,
  settleAnimations,
  SMALLEST_VIEWPORT,
  TABLET_VIEWPORT,
} from './contexts';

import {
  addAthlete,
  archiveAdded,
  bodyweightSection,
  changeWeight,
  copyOntoEveryWeekday,
  createProgram,
  escapeRegExp,
  isoDaysAgo,
  lifeSection,
  logBodyweight,
  loggedWeight,
  logPractice,
  openCollapsed,
  openPrograms,
  PRACTICE_SHOWN,
  programRowTick,
  putOnFromToday,
  SEED_PROFILE_2_ROUTE,
  SEED_PROFILE_ROUTE,
  settled,
  shownWeight,
  dayLineText,
  dayNav,
} from './steps';

/**
 * The day page's workouts, end to end (FAM-1 12c, the contract's first end-to-end path).
 *
 * Athlete One is on the fixture world's Family program and its Stretching program (6c-i's seed).
 * Morning habits runs Monday to Saturday and holds a Check, a Duration and a Count; Sunday is its
 * rest day, so on a Sunday the ✓ test logs yesterday (Saturday), which is writable too. Stretching
 * runs every day, so every day has a row.
 *
 * Not reachable here: a day before yesterday. The page floors at the profile's first day, and the
 * e2e seeds profiles today (`day-navigation.spec.ts` records the same gap). `dayPageFlags` (unit)
 * and the row writer's window (`db:verify`) cover it.
 */

// The names come from the contract's fixtures, never re-typed (lane P, 2026-11-17).
const morning = todayTwoPrograms.workouts.find((w) =>
  w.items.some((i) => i.trackingType === 'count'),
)!;
const ROWS = {
  check: morning.items.find((i) => i.trackingType === 'check')!.name,
  duration: morning.items.find((i) => i.trackingType === 'duration')!.name,
  count: morning.items.find((i) => i.trackingType === 'count')!.name,
};

const LOG_PREFIX = DAY_COPY.logLabel('');
const today = () => isoDaysAgo(0);
/** The look-ahead notice's first sentence ("Coming up."), from the copy rather than re-typed. */
const COMING_UP = new RegExp(`^${PROGRAM_COPY.comingUp('', today()).split('.')[0]}\\.`);
/** A writable day with Morning habits: today, or yesterday when today is Sunday. */
const logDay = () => (localWeekday(today()) === 0 ? isoDaysAgo(1) : today());
const routeFor = (day: string) =>
  day === today() ? SEED_PROFILE_ROUTE : `${SEED_PROFILE_ROUTE}?d=${day}`;

const tick = (page: Page, item: string) => programRowTick(page, morning.name, item);
const ticks = (page: Page) => page.getByRole('button', { name: new RegExp(`^${LOG_PREFIX}`) });
/** Stretching (the fixture's second program) runs every day, so its workout has a row on any day. */
const stretching = todayTwoPrograms.currentPrograms[1]!;
const daily = todayTwoPrograms.workouts.find(
  (w) => w.programPublicId === stretching.programPublicId,
)!;
/**
 * A program row's ✓ on any day. Scoped to the workout: Bodyweight's and Life's ✓ are named
 * "Log …" too, and come first on the page until something is logged there.
 */
const anyTick = (page: Page) =>
  page
    .getByRole('region', { name: daily.name })
    .getByRole('button', { name: new RegExp(`^${LOG_PREFIX}`) })
    .first();

// Tests that write the same rows run in order, each group on its own, so one failure does not hide
// the others' results.
test.describe('Morning habits rows', () => {
  test.describe.configure({ mode: 'serial' });

  test('✓, un-tick and re-tick save on a Check, a Duration and a Count', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(routeFor(logDay()));
    for (const item of Object.values(ROWS)) {
      // Start from un-ticked, whatever a retry left.
      if ((await tick(page, item).getAttribute('aria-pressed')) === 'true') {
        await tick(page, item).click();
        await settled(tick(page, item), false);
      }
      // An empty ✓ logs the prescription (D13). PERF-3: the action answers with `refresh()`, which
      // Next marks `x-action-revalidated: 2`; `1` would mean the router drops its prefetches again
      // and fetches every link on the page after each ✓ (a `revalidatePath` or a cookie write flips it).
      const answer = page.waitForResponse(
        (r) => r.request().method() === 'POST' && !!r.request().headers()['next-action'],
      );
      await tick(page, item).click();
      expect(
        (await answer).headers()['x-action-revalidated'],
        `${item}: refresh() only, so the router keeps its prefetches`,
      ).toBe('2');
      await settled(tick(page, item), true);
      await page.reload();
      await expect(tick(page, item), `${item}: the ✓ was saved`).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      await tick(page, item).click();
      await settled(tick(page, item), false);
      await page.reload();
      await expect(tick(page, item), `${item}: the un-tick was saved`).toHaveAttribute(
        'aria-pressed',
        'false',
      );

      await tick(page, item).click();
      await settled(tick(page, item), true);
      await page.reload();
      await expect(tick(page, item), `${item}: the re-tick was saved`).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }
  });

  /**
   * Day-page.md invariant 33. The chunks are held, not aborted: the page is on screen with React
   * absent, as on a slow network after a release, and then it arrives. Only here does the inline
   * script run under the real CSP and nonce.
   */
  test('a ✓ tapped before the page’s scripts arrive waits, then saves', async ({ page }) => {
    test.setTimeout(60_000);
    const box = tick(page, ROWS.check);
    await page.goto(routeFor(logDay()));
    await expectHydrated(page);
    if ((await box.getAttribute('aria-pressed')) === 'true') {
      await box.click();
      await settled(box, false);
    }

    let release = () => {};
    const released = new Promise<void>((done) => (release = done));
    await page.route('**/_next/static/chunks/**/*.js', async (route) => {
      await released;
      await route.continue();
    });
    await page.goto(routeFor(logDay()), { waitUntil: 'commit' });
    await box.click();
    await expect(box, 'the tap shows at once').toHaveAttribute(EARLY_TAP_ATTRIBUTE, '');
    await expect(box, 'never as logged: nothing is sent yet').toHaveAttribute(
      'aria-pressed',
      'false',
    );
    release();
    await settled(box, true);
    await expect(box).not.toHaveAttribute(EARLY_TAP_ATTRIBUTE, '');

    await page.unrouteAll({ behavior: 'wait' });
    await page.reload();
    await expect(box, 'the early ✓ was stored').toHaveAttribute('aria-pressed', 'true');
  });

  test('a ✓ in flight when the parent switches athlete is logged when they come back', async ({
    page,
  }) => {
    // The switcher is the phone's (from `lg` the nav rail lists the athletes).
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(routeFor(logDay()));
    const row = tick(page, ROWS.check);
    if ((await row.getAttribute('aria-pressed')) === 'true') {
      await row.click();
      await settled(row, false);
    }
    const switcher = page.getByRole('navigation', { name: PROGRAM_COPY.switcher });
    await row.click();
    // No wait for the save: the switch is the next tap.
    await switcher.locator(`a[href="${SEED_PROFILE_2_ROUTE}"]`).click();
    await page.waitForURL((u) => u.pathname === SEED_PROFILE_2_ROUTE);
    await page.goto(routeFor(logDay()));
    await expect(tick(page, ROWS.check)).toHaveAttribute('aria-pressed', 'true');
  });

  test('a tap during an un-tick’s save is kept, sent when it lands, and stored after a reload', async ({
    page,
  }) => {
    // PERF-3 PR 3: the un-tick's POST is held in the browser, so the second tap lands mid-save.
    await page.goto(routeFor(logDay()));
    const row = tick(page, ROWS.check);
    if ((await row.getAttribute('aria-pressed')) !== 'true') {
      await row.click();
      await settled(row, true);
    }
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const posts: string[] = [];
    await page.route('**/*', async (route) => {
      const request = route.request();
      if (request.method() !== 'POST' || !request.headers()['next-action']) {
        return route.continue();
      }
      posts.push(request.url());
      await gate;
      return route.continue();
    });
    await row.click();
    await expect(row).toHaveAttribute('aria-pressed', 'false');
    await expect(row).toHaveAttribute('aria-busy', 'true');
    // Past the double-tap guard, so this is a second tap, not a double tap.
    await page.waitForTimeout(TICK_DOUBLE_TAP_MS + 100);
    await row.click();
    // The ✓ follows the tap at once, still saving; nothing more is sent while the un-tick is held.
    await expect(row).toHaveAttribute('aria-pressed', 'true');
    await expect(row).toHaveAttribute('aria-busy', 'true');
    expect(posts).toHaveLength(1);
    release();
    await settled(row, true);
    expect(posts, 'the un-tick, then the kept ✓').toHaveLength(2);
    await page.unroute('**/*');
    await page.reload();
    await expect(tick(page, ROWS.check), 'the kept ✓ was stored').toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

/**
 * 🔴 **A switch between athletes keeps the switcher row's height** (td: the day skeleton's switcher
 * row). The skeleton used to reserve one 44px bar for the row, so at 390px the day nav jumped 52px
 * on every switch in the seed household, whose pills wrap to two rows. It now draws the row from the
 * rail's memory (`RememberedSwitcher`). A timing race cannot prove that, so the navigation's
 * RSC request is HELD, as `a11y.spec.ts` holds the rail's switch: the fallback is on screen for as
 * long as the test wants. A prefetch (`next-router-prefetch`) passes; only the navigation is held.
 *
 * ⚠️ **Specs run in parallel, and some add, archive or rename an athlete in this household.** The
 * geometry is compared only between two states of the SAME household; where another spec changed it
 * in between, that one comparison is skipped and says so in an annotation, never failed on a pixel
 * with no reason and never retried until it passes (lessons.md: retries hide parallel-spec races).
 */
test.describe('the athlete switcher through a switch', () => {
  // The switcher is the phone's (from `lg` the nav rail lists the athletes).
  test.use({ viewport: MOBILE_VIEWPORT });

  test('the loading page draws the same switcher row in the same place, and the day nav does not move', async ({
    page,
  }) => {
    await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });

    const switcher = page.getByRole('navigation', { name: PROGRAM_COPY.switcher });
    const pills = switcher.getByRole('link');
    const hrefsOf = () => pills.evaluateAll((links) => links.map((a) => a.getAttribute('href')));
    /** The household as the row draws it: who, in what order, under what label (a rename re-wraps). */
    const householdOf = () =>
      pills.evaluateAll((links) =>
        links.map((a) => `${a.getAttribute('href')} ${a.textContent ?? ''}`),
      );
    const skipped = (what: string) =>
      test.info().annotations.push({
        type: 'skipped-landing-check',
        description: `${what}: the seed household changed mid-test (a parallel spec)`,
      });
    const hrefs = await hrefsOf();
    const household = await householdOf();
    expect(hrefs.length, 'a switch needs a second athlete in the seed').toBeGreaterThan(1);
    const before = await switcher.boundingBox();
    const navTop = (await dayNav(page).boundingBox())?.y;
    expect(before, 'the switcher row is on screen at 390px').not.toBeNull();
    expect(navTop).toBeDefined();
    const target = pills.and(page.locator(':not([aria-current])')).first();
    const href = await target.getAttribute('href');
    expect(href).not.toBeNull();

    /** The navigation's RSC request to `href`, not a prefetch: the one request a switch makes. */
    const isNavigation = (request: { url(): string; headers(): Record<string, string> }) => {
      const headers = request.headers();
      return (
        new URL(request.url()).pathname === href &&
        'rsc' in headers &&
        !('next-router-prefetch' in headers)
      );
    };
    let navigations = 0;
    page.on('request', (request) => {
      if (isNavigation(request)) navigations += 1;
    });

    const { held, release } = await holdNavigation(page, href!);

    try {
      await target.click();
      await held;

      await expect(page.locator('main[aria-busy="true"]'), 'the fallback is on screen').toHaveCount(
        1,
      );
      await expect(switcher, 'one switcher row, drawn from memory').toHaveCount(1);
      await expect(
        switcher.locator(`a[href="${href}"]`),
        'the athlete being opened is marked',
      ).toHaveAttribute('aria-current', 'page');
      await expect(switcher.locator('[aria-current="page"]')).toHaveCount(1);
      // The memory is the rail's read (`listProfiles`), the row before the tap the day plan's: two
      // reads of one request, so an athlete added or archived between them is the one way the two can
      // hold different people. The same people in another order is a defect, and fails.
      const fallbackHrefs = await hrefsOf();
      if ([...fallbackHrefs].sort().join() === [...hrefs].sort().join()) {
        expect(fallbackHrefs, 'every athlete, as the page drew them').toEqual(hrefs);
        const during = await switcher.boundingBox();
        expect(during).not.toBeNull();
        for (const key of ['x', 'y', 'width', 'height'] as const) {
          expect(
            Math.abs(during![key] - before![key]),
            `the row's ${key} while the page loads`,
          ).toBeLessThanOrEqual(1);
        }
      } else {
        skipped("the fallback row's box");
      }

      // A second tap on the lit pill while the page loads must not start the navigation again.
      const sent = navigations;
      expect(sent, 'the held navigation was counted').toBeGreaterThan(0);
      await switcher.locator('[aria-current="page"]').click();
      await page.waitForTimeout(300);
      expect(navigations, 'a re-tap on the lit pill mid-load must not restart the request').toBe(
        sent,
      );
    } finally {
      release();
    }

    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
    await expect(switcher.locator(`a[href="${href}"]`)).toHaveAttribute('aria-current', 'page');
    // The landed row is a fresh read, seconds after the first: an athlete added, archived or renamed
    // by another spec in between can wrap it differently, so the day nav is compared only when the
    // household is the one the test started with (a rename keeps the hrefs and re-wraps the row).
    if ((await householdOf()).join('\n') === household.join('\n')) {
      const landedTop = (await dayNav(page).boundingBox())?.y;
      expect(landedTop).toBeDefined();
      expect(
        Math.abs(landedTop! - navTop!),
        'the landed day nav is where it was before the switch',
      ).toBeLessThanOrEqual(1);
    } else {
      skipped('the landed day nav');
    }
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });
});

test.describe('the daily stretch row', () => {
  test.describe.configure({ mode: 'serial' });

  test('past midnight on the device, a ✓ on the bare path pins the day it logged', async ({
    page,
  }) => {
    // The server's day is still today; the device's has moved on (`pinDayBeforeWrite`).
    await page.clock.setFixedTime(new Date(Date.now() + 24 * 60 * 60 * 1000));
    await page.goto(SEED_PROFILE_ROUTE);
    await expect(dayLineText(page, /^Today ·/)).toBeVisible();
    const row = anyTick(page);
    const pressed = (await row.getAttribute('aria-pressed')) === 'true';
    await row.click();
    await expect(page).toHaveURL((u) => u.searchParams.get('d') === today());
    await expect(dayLineText(page, /^Today ·/)).toBeVisible();
    await settled(anyTick(page), !pressed);
  });

  test('PROBE: an action’s revalidated render reads a replaceState’d ?d= (the pin depends on it)', async ({
    page,
  }) => {
    // Not a midnight run. Replace the URL by hand with another day, as the pin would, then write:
    // the render the action brings back must be the replaced URL's day, not the one loaded.
    await page.goto(SEED_PROFILE_ROUTE);
    await expect(dayLineText(page, /^Today ·/)).toBeVisible();
    const yesterday = isoDaysAgo(1);
    // `null`, exactly as `pinDayBeforeWrite` passes: Next's patched `replaceState` syncs its router
    // only for a call that does not carry its own `__NA` state (next/dist/client/components/app-router.js).
    await page.evaluate((d) => window.history.replaceState(null, '', `?d=${d}`), yesterday);
    await anyTick(page).click();
    await expect(page).toHaveURL((u) => u.searchParams.get('d') === yesterday);
    await expect(
      dayLineText(page, /^Yesterday ·/),
      'the revalidated render is the replaced ?d=; if it shows Today, the midnight pin cannot work',
    ).toBeVisible();
  });
});

test('tomorrow is look-ahead: Coming up, no ✓, no Bodyweight', async ({ page }) => {
  const tomorrow = addDays(today(), 1);
  await page.goto(SEED_PROFILE_ROUTE);
  const nav = dayNav(page);
  await nav.getByRole('link', { name: /^Next day/ }).click();
  await page.waitForURL((u) => u.searchParams.get('d') === tomorrow);
  await expect(dayLineText(page, /^Tomorrow ·/)).toBeVisible();
  // The tab's title is the day, never the athlete's name (D8), and it follows a page back and forth.
  // ⚠️ What Next's route announcer SAYS is not asserted: it reads `document.title` when the tree
  // commits, and a title still streaming in leaves it the page's <h1> instead (the athlete's name;
  // seen on CI, tech-debt "The route announcer sometimes says the athlete").
  await expect(page).toHaveTitle(/^Tomorrow · \w{3}, \w{3} \d{1,2}$/);
  await nav.getByRole('link', { name: /^Previous day/ }).click();
  await expect(page).toHaveTitle(/^Today ·/);
  await nav.getByRole('link', { name: /^Next day/ }).click();
  await page.waitForURL((u) => u.searchParams.get('d') === tomorrow);
  await expect(page.getByText(COMING_UP)).toBeVisible();
  await expect(page.getByText(CLOSED_DAY_NOTICE)).toHaveCount(0);
  await expect(ticks(page)).toHaveCount(0);
  await expect(bodyweightSection(page)).toHaveCount(0);
});

// The two round trips of a move, on a real page: the card leaves with the re-read, focus lands on the
// line that says so, and Move back brings the card home, so the day is left as it was. Which day it can
// go to and what each answer says are proven lower (`move-day-model.test.ts`, the case table).
test('a workout moves to another day from its card, and Move back brings it home', async ({
  page,
}) => {
  // The seeded week has nothing on a Sunday; a workout ahead is never started, so it can move.
  const tomorrow = addDays(today(), 1);
  const day = localWeekday(tomorrow) === 0 ? addDays(tomorrow, 1) : tomorrow;
  await page.goto(`${SEED_PROFILE_ROUTE}?d=${day}`);
  await expectHydrated(page);
  const open = page.getByRole('button', { name: /^Move day: / }).first();
  const label = (await open.getAttribute('aria-label'))!;
  const card = page.getByRole('button', { name: label, exact: true });
  await expect(card).toHaveCount(1);
  await card.click();
  const sheet = page.getByRole('dialog');
  // The days come first in the sheet, the reasons after.
  await sheet.getByRole('radio').first().check();
  await sheet.getByRole('button', { name: /^Move to / }).click();

  await expect(sheet).toHaveCount(0);
  const back = page.getByRole('button', { name: /^Move back to / });
  await expect(back).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('group').filter({ has: back })).toBeFocused();

  await back.click();
  await expect(card).toBeVisible();
  await expect(back).toHaveCount(0);
});

test('more than the look-ahead ahead renders today', async ({ page }) => {
  await page.goto(`${SEED_PROFILE_ROUTE}?d=${addDays(today(), LOOK_AHEAD_DAYS + 1)}`);
  await expect(dayLineText(page, /^Today ·/)).toBeVisible();
  // The title names the day shown, after the fallback, not the one asked for.
  await expect(page).toHaveTitle(/^Today ·/);
  // The last day it does show is still Coming up.
  await page.goto(`${SEED_PROFILE_ROUTE}?d=${addDays(today(), LOOK_AHEAD_DAYS)}`);
  await expect(page.getByText(COMING_UP)).toBeVisible();
});

// ── Change (FAM-1 12d) ─────────────────────────────────────────────────────────────────────────
//
// On Athlete Two, whose program rows no other spec writes. The workout is found by its superset
// list ("Superset A"), not by name: the page shows the movement names (the household's own items
// since CAT-3 F1-i, e.g. "Inverted row"), and the superset workout (Heavy A or Heavy B) runs Monday, Wednesday, Friday and
// Saturday, so today or yesterday always has one.

/** The superset itself: its own list, named "Superset A" (`workout-card.tsx`), holding its two items. */
const supersetWorkout = (page: Page) =>
  page.getByRole('list', { name: DAY_COPY.superset('A'), exact: true }).first();

/** Today, or yesterday when today has no superset workout. */
async function openSupersetDay(page: Page): Promise<void> {
  await page.goto(SEED_PROFILE_2_ROUTE);
  await expect(dayLineText(page, /^Today ·/)).toBeVisible();
  if ((await supersetWorkout(page).count()) === 0) {
    await page.goto(`${SEED_PROFILE_2_ROUTE}?d=${isoDaysAgo(1)}`);
    await expect(dayLineText(page, /^Yesterday ·/)).toBeVisible();
  }
  await expect(supersetWorkout(page)).toBeVisible();
}

/** The superset's two items, by their headings ("A1 Push press" → "Push press"). */
async function supersetItems(page: Page): Promise<[string, string]> {
  const headings = await supersetWorkout(page).getByRole('heading', { level: 4 }).allTextContents();
  const names = headings.map((h) => h.replace(/^[A-Z]+\d+\s*/, '').trim());
  return [names[0]!, names[1]!];
}

/** Set 1 of an item: its ✓, and its number field (the load, or reps). */
const setOne = (item: string) => DAY_COPY.setLabel(item, 1);
const setTick = (page: Page, item: string) =>
  page.getByRole('button', { name: DAY_COPY.logLabel(setOne(item)), exact: true });
const loadField = (page: Page, item: string) =>
  page.getByRole('textbox', { name: new RegExp(`^${escapeRegExp(setOne(item))}, in (?!reps$)`) });
const repsField = (page: Page, item: string) =>
  page.getByRole('textbox', { name: `${setOne(item)}, in reps`, exact: true });

/** Focus leaves the row: a Change is sent when focus leaves the row from one of its fields. */
const leaveRow = (page: Page) => page.getByRole('heading', { level: 1 }).click();

/** Set 1 logged, whatever a retry left. */
async function ensureLogged(page: Page, item: string): Promise<void> {
  const button = setTick(page, item);
  if ((await button.getAttribute('aria-pressed')) !== 'true') {
    await button.click();
    await settled(button, true);
  }
}

test.describe('Change on real data', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ viewport: NARROW_VIEWPORT });

  test('a weight × reps set and its superset partner change, Undo puts it back, and a reload keeps it', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openSupersetDay(page);
    const [loaded, partner] = await supersetItems(page);

    // The load: change it, Undo, change it again, then reload.
    await ensureLogged(page, loaded);
    const was = await loadField(page, loaded).inputValue();
    const next = String(Number(was) + 5);
    await loadField(page, loaded).fill(next);
    // Typed over: "Not saved yet. Was …" until focus leaves the row.
    await expect(supersetWorkout(page).getByText(DAY_COPY.change.notSavedLead)).toBeVisible();
    await expectNoAxeViolations(page, 'Change, typed over, 360px');
    await expectTapTargets(page, 'Change, typed over, 360px');
    await expectNoHorizontalOverflow(page, 'Change, typed over');

    await leaveRow(page);
    await expect(supersetWorkout(page).getByText(/^Changed .* → /)).toBeVisible();
    await expectNoAxeViolations(page, 'Change, changed with Undo, 360px');
    await expectTapTargets(page, 'Change, changed with Undo, 360px');
    await expectNoHorizontalOverflow(page, 'Change, changed with Undo');

    // Undo's baseline lasts one page visit, so it is checked before any reload.
    await supersetWorkout(page).getByRole('button', { name: DAY_COPY.change.undo }).first().click();
    await expect(loadField(page, loaded)).toHaveValue(was);
    await expect(supersetWorkout(page).getByText(/^Changed back to /)).toBeVisible();

    await loadField(page, loaded).fill(next);
    await leaveRow(page);
    await expect(supersetWorkout(page).getByText(/^Changed .* → /)).toBeVisible();
    await page.reload();
    await expect(loadField(page, loaded), `${loaded}: the Change was saved`).toHaveValue(next);

    // The superset partner's reps, the same way.
    await ensureLogged(page, partner);
    const reps = await repsField(page, partner).inputValue();
    const moreReps = String(Number(reps) + 1);
    await repsField(page, partner).fill(moreReps);
    await leaveRow(page);
    await expect(supersetWorkout(page).getByText(/^Changed .* → /)).toBeVisible();
    await page.reload();
    await expect(repsField(page, partner), `${partner}: the Change was saved`).toHaveValue(
      moreReps,
    );
  });

  test('a ✓ just after a Change saved keeps the set logged; one well after it un-ticks (L6)', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openSupersetDay(page);
    const [, partner] = await supersetItems(page);
    await ensureLogged(page, partner);
    const button = setTick(page, partner);
    /**
     * Changes the reps, then taps the ✓ `afterMs` after the "Changed" line appears, timed in the
     * page (a test-side wait would add a round trip of its own), and answers what the ✓ shows
     * two frames after the tap.
     */
    async function changeThenTap(afterMs: number): Promise<string | null> {
      const reps = Number(await repsField(page, partner).inputValue());
      await repsField(page, partner).fill(String(reps + 1));
      await button.evaluate((el, ms) => {
        const card = el.closest('li')!;
        const shows = () => /^Changed .* → /m.test(card.innerText);
        const w = window as unknown as { lateTap?: Promise<string | null> };
        w.lateTap = new Promise((resolve) => {
          const observer = new MutationObserver(() => {
            if (!shows()) return;
            observer.disconnect();
            setTimeout(() => {
              (el as HTMLElement).click();
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve(el.getAttribute('aria-pressed'))),
              );
            }, ms);
          });
          observer.observe(card, { subtree: true, childList: true, characterData: true });
        });
      }, afterMs);
      await leaveRow(page);
      return page.evaluate(
        () => (window as unknown as { lateTap: Promise<string | null> }).lateTap,
      );
    }

    // Inside the grace (`LATE_GRACE_MS`, 700 ms): the ✓ confirms what the Change saved.
    expect(await changeThenTap(300), 'a ✓ 300 ms after the Change landed').toBe('true');
    await settled(button, true);
    // Well past it: the ✓ is an un-tick again.
    expect(await changeThenTap(1500), 'a ✓ 1500 ms after the Change landed').toBe('false');
    await settled(button, false);
    await ensureLogged(page, partner);
  });

  test('a blank keeps the old number and says so (plan §8)', async ({ page }) => {
    await openSupersetDay(page);
    const [, partner] = await supersetItems(page);
    await ensureLogged(page, partner);
    const reps = await repsField(page, partner).inputValue();
    await repsField(page, partner).fill('');
    await leaveRow(page);
    await expect(
      supersetWorkout(page).getByText(/^Kept .*: enter a number to change it\.$/),
    ).toBeVisible();
    await expect(repsField(page, partner)).toHaveValue(reps);
    await expectNoAxeViolations(page, 'Change, kept, 360px');
    await expectTapTargets(page, 'Change, kept, 360px');
    await expectNoHorizontalOverflow(page, 'Change, kept');
    // What was stored, not only what the field shows: nothing was sent.
    await page.reload();
    await expect(repsField(page, partner), `${partner}: a blank changed nothing`).toHaveValue(reps);
  });
});

// ── The set before's reps, and an un-ticked set's numbers (BETA1-G1 slice 1: L4, L5) ─────────────
//
// Chunk 3a's L1-e, slice 1's e2e over the live page, now that 2c's writer copies (#1144). On this
// run's own athlete and program, as Program order's journey is: every ✓ and un-tick here changes
// what a later visit to the day shows, so it never touches a seeded athlete. The program holds the
// fixture's Heavy A on every weekday, so the run passes whatever day it is. The item is found on the
// page, not by the fixture's name: the copy takes the household's own items (CAT-3 F1-i).

/** The fixture's Heavy A: the workout with a weight × reps item, whose items run three sets or more. */
const heavy = heavyASupersets.workouts.find((w) =>
  w.items.some((i) => i.trackingType === TRACKING_TYPE.weight_reps),
)!;
/** A reps field's spoken unit, as the field's name ends ("… set 2, in reps"). */
const REPS_SPOKEN = DAY_COPY.reps.toLowerCase();
/**
 * A logged set's description that names "as set n" as its own sentence, never inside an unlogged
 * field's hint ("12 reps, as set 1") or "as set 10". The cell keeps the space before the number as a
 * non-breaking one, and Playwright does not normalise text for a regex.
 */
const asSet = (n: number) =>
  new RegExp(`(^|\\s)${escapeRegExp(DAY_COPY.asSet(n)).replace(/ /g, '\\s')}($|\\s)`);

test.describe('Copied reps and held numbers on real data', () => {
  test.use({ viewport: NARROW_VIEWPORT });

  const added: string[] = [];
  test.afterEach(async ({ page }) => {
    test.setTimeout(60_000);
    await archiveAdded(page, added.splice(0));
  });

  test('an empty reps field takes the set before’s (L4), and an un-ticked set keeps its numbers (L5), across a reload', async ({
    page,
  }, info) => {
    test.setTimeout(180_000);
    const stamp = `${Date.now().toString(36)}${info.workerIndex}`;
    const athlete = `E2E copy athlete ${stamp}`;
    const program = `E2E copy ${stamp}`;

    // 1. A program with Heavy A on every weekday; a new athlete on it from today.
    await openPrograms(page);
    await createProgram(page, program);
    const programPage = new URL(page.url()).pathname;
    await copyOntoEveryWeekday(page, {
      from: familyProgram.name,
      workout: heavy.name,
      to: program,
    });
    await addAthlete(page, athlete, PROFILE_KIND.kid, added);
    await expect(page.getByRole('heading', { name: athlete, level: 1 })).toBeVisible();
    const dayPage = page.url();
    await page.goto(programPage);
    await putOnFromToday(page, program, athlete);
    // Pinned to today's date, so a run that crosses midnight reloads the day it logged.
    await page.goto(`${dayPage}?d=${today()}`);

    // 2. The first item with a reps field on sets 1 to 3, by its field's name ("<item> set 1, in reps").
    const workout = page.getByRole('region', { name: heavy.name, exact: true });
    await expect(workout).toBeVisible();
    const setOneSuffix = DAY_COPY.fieldLabel(DAY_COPY.setLabel('', 1), REPS_SPOKEN);
    const setOneReps = workout.getByRole('textbox', {
      name: new RegExp(`${escapeRegExp(setOneSuffix)}$`),
    });
    await expect(setOneReps.first()).toBeVisible();
    const names = await setOneReps.evaluateAll((fields) =>
      fields.map((f) => f.getAttribute('aria-label') ?? ''),
    );
    const reps = (item: string, set: number) =>
      workout.getByRole('textbox', {
        name: DAY_COPY.fieldLabel(DAY_COPY.setLabel(item, set), REPS_SPOKEN),
        exact: true,
      });
    const tickOf = (item: string, set: number) =>
      workout.getByRole('button', {
        name: DAY_COPY.logLabel(DAY_COPY.setLabel(item, set)),
        exact: true,
      });
    let item = '';
    for (const name of names) {
      const candidate = name.slice(0, -setOneSuffix.length);
      if ((await reps(candidate, 3).count()) === 1) {
        item = candidate;
        break;
      }
    }
    expect(item, `an item of ${heavy.name} with three sets of reps`).not.toBe('');

    // 3. L4: set 1 logged with reps that differ from the prescription's; sets 2 on show them as
    //    their placeholder, described by the hint, with the copy line.
    const placeholder = await reps(item, 2).getAttribute('placeholder');
    expect(placeholder, `set 2's placeholder is the prescription's reps`).toMatch(/^\d+$/);
    const typed = Number(placeholder) + 2;
    await reps(item, 1).fill(String(typed));
    await tickOf(item, 1).click();
    await settled(tickOf(item, 1), true);
    for (const set of [2, 3]) {
      await expect(reps(item, set), `set ${set} shows the copy, not a value`).toHaveValue('');
      await expect(reps(item, set)).toHaveAttribute('placeholder', String(typed));
      await expect(reps(item, set)).toHaveAccessibleDescription(DAY_COPY.repsHint(typed, 1));
    }
    let sets = 3;
    while ((await reps(item, sets + 1).count()) === 1) sets += 1;
    await expect(workout.getByText(DAY_COPY.copyLine(2, sets, 1, String(typed)))).toBeVisible();
    await expectNoAxeViolations(page, 'copied reps, muted, 360px');
    await expectNoHorizontalOverflow(page, 'copied reps, muted');

    // 4. ✓ set 2 untouched: it stores set 1's reps, "as set 1", and a reload keeps both.
    await tickOf(item, 2).click();
    await settled(tickOf(item, 2), true);
    for (const when of ['after the ✓', 'after a reload']) {
      await expect(reps(item, 2), `${when}: set 2 holds set 1's reps`).toHaveValue(String(typed));
      await expect(reps(item, 2), `${when}: and says so`).toHaveAccessibleDescription(asSet(1));
      if (when === 'after the ✓') await page.reload();
    }

    // 4b. L5 with L4: set 2, a copied set, un-ticked and reloaded holds set 1's reps; ✓'d untouched
    //     it still says "as set 1", so the held origin went back with it.
    await tickOf(item, 2).click();
    await settled(tickOf(item, 2), false);
    await page.reload();
    await expect(tickOf(item, 2), 'set 2: the un-tick was saved').toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(reps(item, 2), 'set 2: the held copy').toHaveValue(String(typed));
    await tickOf(item, 2).click();
    await settled(tickOf(item, 2), true);
    await page.reload();
    await expect(reps(item, 2), 'set 2: re-ticked, still copied').toHaveAccessibleDescription(
      asSet(1),
    );

    // 5. L5: set 3 typed, ✓, un-ticked; after a reload its field holds what it held, and a ✓ with
    //    the field untouched stores that number.
    const held = String(typed + 1);
    await reps(item, 3).fill(held);
    await tickOf(item, 3).click();
    await settled(tickOf(item, 3), true);
    await tickOf(item, 3).click();
    await settled(tickOf(item, 3), false);
    await page.reload();
    await expect(tickOf(item, 3), 'the un-tick was saved').toHaveAttribute('aria-pressed', 'false');
    await expect(reps(item, 3), 'the un-ticked set keeps its number').toHaveValue(held);
    await tickOf(item, 3).click();
    await settled(tickOf(item, 3), true);
    await page.reload();
    await expect(tickOf(item, 3), 'the re-tick was saved').toHaveAttribute('aria-pressed', 'true');
    await expect(reps(item, 3), 'with the number it held').toHaveValue(held);
  });
});

// ── Program order (FAM-1 15c) ────────────────────────────────────────────────────────────────────
//
// 🔴 **On this run's own athlete and programs, never a seeded athlete or a fixture program**, so a
// reorder never changes the order another spec reads (`fullyParallel`, one shared database). The
// names carry the run's stamp, so a retry builds its own world rather than finding the last one's
// (nothing can be deleted). Each program holds one fixture workout copied onto every day of the
// week, so the run passes whatever day it is. Spends one of the household's athlete slots a run, as
// the builder-to-day journey does (`program-day-journey.spec.ts`).

/**
 * The workouts in the order the day page lists them: their regions, each named by the workout's
 * bare name. Not their headings' text, which also holds the slot's label and, on a two-program
 * day, the program (td-day-section-bands).
 */
const workoutRegions = (page: Page) =>
  page
    .getByRole('region', { name: DAY_COPY.heading, exact: true })
    .getByRole('region')
    // The day's extras are a section here too, and not a workout.
    .filter({ hasNot: page.getByRole('heading', { name: EXTRA_COPY.heading, exact: true }) });
/**
 * The programs line ("Programs:" then "A ›", "B ›"), whose names are links to their program pages
 * (D49): the label's container, which holds the list of links.
 */
const programsLine = (page: Page) =>
  page.getByText(PROGRAM_COPY.lineLabel(2), { exact: true }).locator('..');

test.describe('Program order on real data', () => {
  test.use({ viewport: NARROW_VIEWPORT });

  /** This run's athlete, archived after the test so the picker does not fill with them. */
  const added: string[] = [];
  test.afterEach(async ({ page }) => {
    test.setTimeout(60_000);
    await archiveAdded(page, added.splice(0));
  });

  test('an athlete on two programs moves one down, and the day page follows, after a reload too', async ({
    page,
  }, info) => {
    test.setTimeout(180_000);
    const stamp = `${Date.now().toString(36)}${info.workerIndex}`;
    const athlete = `E2E order athlete ${stamp}`;
    const programs = [
      { name: `E2E order one ${stamp}`, from: familyProgram.name, workout: morning.name, path: '' },
      { name: `E2E order two ${stamp}`, from: stretching.name, workout: daily.name, path: '' },
    ];

    // 1. Two programs, each with a fixture workout on all seven weekdays.
    for (const program of programs) {
      await openPrograms(page);
      await createProgram(page, program.name);
      program.path = new URL(page.url()).pathname;
      await copyOntoEveryWeekday(page, {
        from: program.from,
        workout: program.workout,
        to: program.name,
      });
    }

    // 2. A new athlete, put on both from today.
    await addAthlete(page, athlete, PROFILE_KIND.kid, added);
    await expect(page.getByRole('heading', { name: athlete, level: 1 })).toBeVisible();
    const dayPage = page.url();
    for (const program of programs) {
      await page.goto(program.path);
      await putOnFromToday(page, program.name, athlete);
    }

    // 3. Program order, from their day page, holds the a11y bar at 360px.
    await page.goto(dayPage);
    await page.getByRole('button', { name: PROGRAM_COPY.order, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: PROGRAM_COPY.orderTitle(athlete) });
    await expect(dialog).toBeVisible();
    await expectNoAxeViolations(page, 'Program order, 360px');
    await expectTapTargets(page, 'Program order, 360px');
    await expectNoOverflowWithin(dialog, 'Program order dialog');

    // The starting order is the dialog's, never assumed: Put on places a program where it sits in
    // the Programs list, which this spec does not control.
    const listed = await dialog.getByRole('listitem').allTextContents();
    const [first, second] = listed.map((text) => programs.find((p) => text.includes(p.name)));
    expect(first && second && first !== second, `two programs listed, got ${listed}`).toBe(true);
    const moved = [second!, first!];

    // 4. ↓ on the first. Focus stays on the arrow, and the move is announced once it has saved.
    const down = dialog.getByRole('button', {
      name: PROGRAM_COPY.moveDown(first!.name),
      exact: true,
    });
    await down.click();
    await expect(
      dialog.getByRole('status').filter({ hasText: PROGRAM_COPY.moved(first!.name, 2, 2) }),
    ).toHaveCount(1);
    await expect(down).toBeFocused();
    await expect(dialog.getByRole('listitem')).toHaveText(
      moved.map((p) => new RegExp(escapeRegExp(p.name))),
    );
    await dialog.getByRole('button', { name: PROGRAM_COPY.done, exact: true }).click();
    await expect(dialog).toBeHidden();

    // 5. The programs line and the workouts follow, before a reload and after one. Each name on the
    //    line links to its program's page; the journey reads the links and does not follow them.
    const expectOrder = async (when: string) => {
      const links = programsLine(page).getByRole('link');
      // By accessible name: each link's text ends in an aria-hidden " ›" (15c PR 1), which the
      // name leaves out and `toHaveText` would not.
      await expect(links, `${when}: the programs line`).toHaveCount(moved.length);
      for (const [index, program] of moved.entries()) {
        await expect(links.nth(index), `${when}: link ${index + 1}`).toHaveAccessibleName(
          program.name,
        );
        await expect(links.nth(index)).toHaveAttribute('href', program.path);
      }
      const regions = workoutRegions(page);
      await expect(regions, `${when}: the workouts`).toHaveCount(moved.length);
      for (const [index, program] of moved.entries()) {
        await expect(regions.nth(index), `${when}: workout ${index + 1}`).toHaveAccessibleName(
          program.workout,
        );
        // A two-program day: the heading names the program between the slot's label (if the
        // copy has one) and the workout, in a real browser (Playwright's name computation).
        await expect(
          regions.nth(index).getByRole('heading', { level: 3 }),
          `${when}: workout ${index + 1}'s heading`,
        ).toHaveAccessibleName(
          new RegExp(`^(?:.+, )?${escapeRegExp(program.name)}, ${escapeRegExp(program.workout)}$`),
        );
      }
    };
    await expectOrder('after the move');
    // At 360px nothing on the line runs past the screen. Only the ordinary wrap: this run's names
    // are short, so the long-unbroken-name case is the unit tests' (`wrap-anywhere`, `min-w-11`).
    await expectNoOverflowWithin(programsLine(page), 'the programs line');
    await expectTapTargets(page, 'the day page with its programs line, 360px');
    // The links themselves: `expectTapTargets` leaves links out, so each name is measured here.
    for (const link of await programsLine(page).getByRole('link').all()) {
      const box = await link.boundingBox();
      expect(box?.height ?? 0, 'a program link is 44px tall').toBeGreaterThanOrEqual(
        MIN_TAP_TARGET_PX,
      );
      expect(box?.width ?? 0, 'a program link is 44px wide').toBeGreaterThanOrEqual(
        MIN_TAP_TARGET_PX,
      );
    }
    await page.reload();
    await expectOrder('after a reload');
  });
});

// ── A finished workout folds to one line (FAM-1 12c-iii) ─────────────────────────────────────────
//
// On this run's own athlete and program, as Program order's journey is: finishing a workout changes
// what every later visit to that day shows, so it never touches a seeded athlete.

/** One of the band's computed styles (`border-top-width` and the like). */
const styleOf = (el: Locator, prop: string) =>
  el.evaluate((node, p) => getComputedStyle(node).getPropertyValue(p), prop);

/** The page gutter on a phone (`PAGE_GUTTER_CLASS`'s `px-4`), and at or below 20rem (`narrow:px-2`). */
const PHONE_GUTTER_PX = 16;
const NARROW_GUTTER_PX = 8;

/**
 * The workout's band (td-day-section-bands, A8 and A9), measured on an open workout at 360px and
 * back: full-bleed with the slot on its own line on a phone; inset, rounded and the slot beside the
 * heading at 820px; under forced colours (confirmed by `matchMedia`, so an emulation that did not
 * apply cannot pass) a heavier top and bottom border than without. At 320px, where the page gutter
 * narrows (R10), still full-bleed, with its heading on the page column's left edge.
 */
async function expectBand(page: Page, region: Locator, heading: Locator, collapse: Locator) {
  const box = async (el: Locator) => (await el.boundingBox())!;
  const band = await box(region);
  expect(band.x, 'the band bleeds to the left edge at 360px').toBe(0);
  expect(band.width, 'and spans the viewport').toBe(NARROW_VIEWPORT.width);
  expect((await box(heading)).x, 'the page gutter is not narrowed at 360px').toBe(PHONE_GUTTER_PX);
  await expectNoHorizontalOverflow(page, 'a workout band, 360px');
  const below = (await box(heading)).y + (await box(heading)).height;
  expect(
    (await box(collapse)).y,
    'Collapse on its own line under the heading',
  ).toBeGreaterThanOrEqual(below - 1);

  await page.emulateMedia({ forcedColors: 'active' });
  expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
  for (const side of ['border-top', 'border-bottom']) {
    expect(await styleOf(region, `${side}-style`), `${side}, forced colours`).toBe('solid');
    expect(await styleOf(region, `${side}-width`), `${side}, forced colours`).toBe('2px');
  }
  await page.emulateMedia({ forcedColors: 'none' });
  expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(false);
  for (const side of ['border-top', 'border-bottom']) {
    expect(await styleOf(region, `${side}-width`), side).toBe('1px');
  }

  await page.setViewportSize(TABLET_VIEWPORT);
  const workouts = page.getByRole('region', { name: DAY_COPY.heading, exact: true });
  expect((await box(region)).x, 'inset at 820px, inside the gutter').toBe((await box(workouts)).x);
  expect(await styleOf(region, 'border-top-left-radius')).not.toBe('0px');
  expect(await styleOf(region, 'border-left-width')).toBe('1px');
  const headingBottom = (await box(heading)).y + (await box(heading)).height;
  expect((await box(collapse)).y, 'Collapse beside the heading at 820px').toBeLessThan(
    headingBottom,
  );

  await page.setViewportSize(SMALLEST_VIEWPORT);
  const smallest = await box(region);
  expect(smallest.x, 'the band bleeds to the left edge at 320px').toBe(0);
  expect(smallest.width, 'and spans the viewport at 320px').toBe(SMALLEST_VIEWPORT.width);
  expect((await box(workouts)).x, 'the page gutter narrows at 320px').toBe(NARROW_GUTTER_PX);
  expect((await box(heading)).x, "the band's heading lines up with the page at 320px").toBe(
    NARROW_GUTTER_PX,
  );
  await expectNoHorizontalOverflow(page, 'a workout band, 320px');
  await page.setViewportSize(NARROW_VIEWPORT);
}

/**
 * The slot label the fold journey's copy carries, so its heading's name proves the label in a real
 * browser. No comma: the folded line's name pattern takes one comma-free label.
 */
const FOLD_SLOT_LABEL = 'Before practice';

test.describe('A finished workout on real data', () => {
  test.use({ viewport: NARROW_VIEWPORT });

  const added: string[] = [];
  test.afterEach(async ({ page }) => {
    test.setTimeout(60_000);
    await archiveAdded(page, added.splice(0));
  });

  test('finished during a visit it stays open; coming back it is one line; it opens and folds, at 360px', async ({
    page,
  }, info) => {
    test.setTimeout(180_000);
    const stamp = `${Date.now().toString(36)}${info.workerIndex}`;
    const athlete = `E2E fold athlete ${stamp}`;
    const program = `E2E fold ${stamp}`;

    // 1. A program with the daily stretch on every weekday; a new athlete on it from today.
    await openPrograms(page);
    await createProgram(page, program);
    const programPage = new URL(page.url()).pathname;
    await copyOntoEveryWeekday(page, {
      from: stretching.name,
      workout: daily.name,
      to: program,
      label: FOLD_SLOT_LABEL,
    });
    await addAthlete(page, athlete, PROFILE_KIND.kid, added);
    // The add has landed on their day page before its URL is read, or Put on finds no such athlete.
    await expect(page.getByRole('heading', { name: athlete, level: 1 })).toBeVisible();
    const dayPage = page.url();
    await page.goto(programPage);
    await putOnFromToday(page, program, athlete);
    await page.goto(dayPage);

    // 2. Every row ticked during this visit: the workout stays open, now offering Collapse.
    const region = page.getByRole('region', { name: daily.name, exact: true });
    const collapse = region.getByRole('button', { name: DAY_COPY.collapseLabel(daily.name) });
    // The first ✓ not yet pressed, each time: the query's matches shrink as rows are ticked.
    // `count()` does not wait: the day page may still be streaming in behind its skeleton.
    await expect(region).toBeVisible();
    const open = region.getByRole('button', { pressed: false });
    await expect(open.first()).toBeVisible();
    const rows = await open.count();
    expect(rows, 'the daily stretch has rows to tick').toBeGreaterThan(0);
    for (let left = rows; left > 0; left--) {
      await open.first().click();
      await expect(open).toHaveCount(left - 1);
    }
    await expect(collapse).toBeVisible();
    await expect(region.getByRole('heading').getByRole('button', { expanded: false })).toHaveCount(
      0,
    );

    // 2b. The workout is a band (td-day-section-bands). Its heading is named by what it shows, in
    // a real browser (Playwright's name computation): the copy's slot label, then the name, exactly
    // (one program, so no program).
    const heading = region.getByRole('heading', { level: 3 });
    await expect(heading).toHaveAccessibleName(`${FOLD_SLOT_LABEL}, ${daily.name}`);
    await expectBand(page, region, heading, collapse);

    // 3. Coming back (a reload): one line, the region still named for the workout, at 360px.
    await page.reload();
    const line = region.getByRole('heading').getByRole('button', { expanded: false });
    // Named "name, label, count" in a real browser too; and the folded body's ✓s are not reachable.
    // The slot's label (if the copy has one) sits between; the parts are joined by ", " exactly.
    const lineName = new RegExp(
      `^${escapeRegExp(daily.name)}(, [^,]+)?, ${escapeRegExp(DAY_COPY.progress(rows, rows))}$`,
    );
    await expect(line).toHaveAccessibleName(lineName);
    // Folded, the heading is the line alone, so it is named as the line is: Playwright's name
    // computation reads the button's label (jsdom's does not; collapse.test.tsx asserts structure).
    await expect(region.getByRole('heading', { level: 3 })).toHaveAccessibleName(lineName);
    await expect(region.getByRole('button', { pressed: true })).toHaveCount(0);
    await openCollapsed(region, daily.name);
    await expectNoAxeViolations(page, 'a finished workout, opened, 360px');
    await expectTapTargets(page, 'a finished workout, opened, 360px');
    await expectNoHorizontalOverflow(page, 'a finished workout, opened, 360px');
    await collapse.click();
    await expect(line).toBeFocused();
    await expectNoAxeViolations(page, 'a finished workout, folded, 360px');
    await expectTapTargets(page, 'a finished workout, folded, 360px');
    await expectNoHorizontalOverflow(page, 'a finished workout, folded, 360px');
  });
});

// ── Bodyweight and Life fold to one line (FAM-1 12c-iii PR 2) ───────────────────────────────────
//
// On this run's own athlete: a logged weight and practice change every later visit to that day. A
// new athlete's routine is strength only (`NEUTRAL_DEFAULT_KEYS`), so it adds Wrestling practice
// first, or the page has no Life section.

test.describe('Bodyweight and Life on real data', () => {
  test.use({ viewport: NARROW_VIEWPORT });

  const added: string[] = [];
  test.afterEach(async ({ page }) => {
    test.setTimeout(60_000);
    await archiveAdded(page, added.splice(0));
  });

  test('logged during a visit they stay open; coming back each is one line; Bodyweight opens, holds Collapse while changing, and folds, at 360px', async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    const athlete = `E2E fold sections ${Date.now().toString(36)}${info.workerIndex}-${info.retry}`;
    const practice = LIFE_ACTIVITIES[0].label;

    // 1. A new athlete, with Wrestling practice in the routine.
    await addAthlete(page, athlete, PROFILE_KIND.kid, added);
    await expect(page.getByRole('heading', { name: athlete, level: 1 })).toBeVisible();
    const dayPage = page.url();
    const athleteId = new URL(dayPage).pathname.split('/')[2]!;
    await page.goto(athleteRoutinePath(athleteId), { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: `+ ${practice}`, exact: true }).click();
    await page.getByRole('button', { name: ROUTINE_COPY.save, exact: true }).click();
    await expect(page.locator('form').getByRole('status')).toHaveText(ROUTINE_COPY.saved);

    // 2. Both logged during this visit: both stay open, each now offering Collapse.
    await page.goto(dayPage, { waitUntil: 'networkidle' });
    const bodyweight = bodyweightSection(page);
    const life = lifeSection(page);
    const WEIGHT = '64.5';
    await logBodyweight(page, WEIGHT);
    await logPractice(page);
    const collapseOf = (region: Locator, name: string) =>
      region.getByRole('button', { name: DAY_COPY.collapseLabel(name), exact: true });
    const lineOf = (region: Locator) =>
      region.getByRole('heading').getByRole('button', { expanded: false });
    await expect(collapseOf(bodyweight, BODYWEIGHT_COPY.heading)).toBeVisible();
    await expect(collapseOf(life, LIFE_COPY.heading)).toBeVisible();
    await expect(lineOf(bodyweight)).toHaveCount(0);
    await expect(lineOf(life)).toHaveCount(0);

    // 3. Coming back: a day away and back with DayNav (a client-side change of day, where the page
    // itself does not remount), then a reload. Two lines each time, each region still named by its
    // heading alone. A new athlete can view yesterday (`day-navigation.spec.ts`).
    const nav = dayNav(page);
    await nav.getByRole('link', { name: /^Previous day/ }).click();
    await page.waitForURL((u) => u.searchParams.has('d'));
    await nav.getByRole('link', { name: /^Next day/ }).click();
    await page.waitForURL((u) => !u.searchParams.has('d'));
    await expect(lineOf(bodyweight)).toBeVisible();
    await expect(lineOf(life)).toBeVisible();
    await page.reload({ waitUntil: 'networkidle' });
    // The athlete's only weigh-in, so the line's detail is the first one's change line (L12).
    await expect(lineOf(bodyweight)).toHaveAccessibleName(
      `${BODYWEIGHT_COPY.heading}, ${WEIGH_IN_COPY.first}, ${shownWeight(WEIGHT)}`,
    );
    await expect(lineOf(life)).toHaveAccessibleName(
      `${LIFE_COPY.heading}, ${practice} ${PRACTICE_SHOWN}`,
    );
    await expectNoAxeViolations(page, 'Bodyweight and Life folded, 360px');
    await expectTapTargets(page, 'Bodyweight and Life folded, 360px');
    await expectNoHorizontalOverflow(page, 'Bodyweight and Life folded, 360px');

    // 4. Open Bodyweight; while its Change is open, no Collapse; the change saves; it returns.
    await openCollapsed(bodyweight, BODYWEIGHT_COPY.heading);
    await expectNoAxeViolations(page, 'Bodyweight opened, 360px');
    await expectTapTargets(page, 'Bodyweight opened, 360px');
    await expectNoHorizontalOverflow(page, 'Bodyweight opened, 360px');
    await changeWeight(page, WEIGHT).click();
    const editor = bodyweight.getByLabel(AMEND_COPY.valueLabel(DEFAULT_BODYWEIGHT_UNIT), {
      exact: true,
    });
    await expect(editor).toBeFocused();
    await expect(collapseOf(bodyweight, BODYWEIGHT_COPY.heading)).toHaveCount(0);
    const CORRECTED = '65';
    await editor.fill(CORRECTED);
    await bodyweight.getByRole('button', { name: BODYWEIGHT_COPY.saveLabel, exact: true }).click();
    await expect(changeWeight(page, CORRECTED)).toBeFocused({ timeout: 15_000 });
    await expect(loggedWeight(page, CORRECTED)).toBeVisible();

    // 5. Collapse: one line again, showing the new weight, with focus on it.
    await collapseOf(bodyweight, BODYWEIGHT_COPY.heading).click();
    await expect(lineOf(bodyweight)).toBeFocused();
    await expect(lineOf(bodyweight)).toHaveAccessibleName(
      `${BODYWEIGHT_COPY.heading}, ${WEIGH_IN_COPY.first}, ${shownWeight(CORRECTED)}`,
    );
  });
});

/** Every day fixture the preview route can load, in the registry's order. */
const DAY_FIXTURES = Object.keys(PREVIEW_DAY_PLANS);
/**
 * The states walked at the wide sizes, where no L1-6 rule applies (only `sm:` changes the workout
 * header): the 25-athlete household, a superset (the 272px card), every item type, the two-program day.
 */
const WIDE_FIXTURES = [
  'worst-case-day',
  'heavy-a-supersets',
  'every-type-once',
  'today-two-programs',
] as const;
/** A day whose set tables reach `two-line:` at 320px with 200% text (a superset: 272px of card). */
const LAYOUT_FIXTURE = 'heavy-a-supersets';
/** A writable day with logged and unlogged weight × reps sets. */
const WIDEST_FIELDS_FIXTURE = 'yesterday-half-done';
/** Plan §8's "A ✓ that fails": the registry's failing day state. */
const FAILING_FIXTURE = 'today-two-programs';
/** A folded line (`CollapsedLine`): the button inside a part's heading, closed. */
const FOLDED_LINE = ':is(h2, h3) > button[aria-expanded="false"][aria-controls]';
/**
 * A folded line's name keeps at least this many characters a line (`0`s in its own font), or its
 * longest word whole if that is shorter: a word of up to eight letters is never broken, and a name
 * is never squeezed a letter at a time beside its count (#1010's 35px column).
 */
const READABLE_NAME_CH = 8;
const EXTRAS_FIXTURE = 'extras-today';
/** An extra with two fields (sets and reps) in the preview's picker. */
const EXTRA_WITH_FIELDS = 'Push-ups';
/** One with Distance and Unit side by side. */
const EXTRA_WITH_UNIT = 'Sprints';
const CLOSED_FIXTURE = 'closed-day-logged-only';
/**
 * L4 (chunk 3a § L1-2): a weight × reps item with four unlogged sets (6 reps at 20 lb), where set 2
 * logs a number other than the prescription's, so sets 3–4 copy it. The preview passes `copiesReps`.
 */
const COPY_FIXTURE = 'today-two-programs';
const COPY_ITEM = 'Push press';
const COPY_REPS = '12';
/** The widest value each field takes (`set-table.tsx` sizes the compact columns for them). */
const WIDEST_LOAD = '1012.5';
const WIDEST_REPS = String(MAX_REPS_PER_SET);
/** What a test may spend on one state: a page load and its measurements. */
const STATE_BUDGET_MS = 2_500;
/**
 * What one step may spend before it is recorded as a failure and the walk goes on, so one stuck
 * action cannot use the whole test's timeout and lose the report of every other state. Well inside
 * the test's spare 30s; the longest step (the extras sheets) takes a few seconds.
 */
const STEP_TIMEOUT_MS = 17_000;
/** One tap's wait for its control, inside `tapUntilShown`'s retry. */
const TAP_TIMEOUT_MS = 2_000;
/** How long `tapUntilShown` goes on trying, or until its step ends if that is sooner. */
const TAP_RETRY_MS = STEP_TIMEOUT_MS - HYDRATION_TIMEOUT_MS - 2_000;
/** Matches a set's own line ("Set 2") for any set, from the copy that renders it. */
const ANY_SET = 987;
const SET_LINE = new RegExp(
  `^${escapeRegExp(DAY_COPY.setLine(ANY_SET)).replace(String(ANY_SET), '\\d+')}$`,
);

/**
 * Which layout a size must put a set table in (`day-page.md` invariant 31), so a check that passes
 * because the intended layout never applied cannot pass: `full` shows neither seen-only line;
 * `compact` shows a "Previous:" line under each set that has one; `two-line` shows that and "Set N"
 * on its own line.
 */
type SetLayout = 'full' | 'compact' | 'two-line';

/**
 * **BETA1-G1 3a, L1-7 — the day page fits every width it is used at, with large text** (spec L16;
 * plan § L1-7; the layout is `day-page.md` invariant 31, built in L1-6). On the preview route, so
 * every day state the contract names is reached without a database: each day fixture, then the
 * states only taps reach.
 *
 * **The sizes** (UX lens, L1-7): 390px and 320px with the browser's default text (320px is where the
 * page gutter narrows, R10); 390px and 320px with the browser's text at 200% (390px is the one-line
 * `compact:` row with 17px to spare, the tightest; 320px is `two-line:`); every fixture at each.
 * 820px and 1280px walk the named wide states only, since no rule of L1-6's applies there.
 *
 * **200% text is Chromium's own font-size setting**, set and checked by `contexts.ts`
 * (`setDoubleText` says why that one).
 *
 * What each state is measured for, beyond the page's own sideways scroll:
 * - each set table's right edge at or inside its card's content box: the tables are `table-fixed`,
 *   so columns that add up past the card widen the table into the card's padding, which no other
 *   check sees (3a review log, U2-S2');
 * - each visible cell holding its content (`scrollWidth <= clientWidth`); a zero-width cell only when
 *   all its text is screen-reader-only (the deliberate zero-width Set and Previous columns);
 * - each field holding the widest value it takes (`1012.5` in a load, `1000` in reps), typed in,
 *   in the day's sets and in the Add an extra sheet (a cell check cannot see inside an input);
 * - each visible control at least 44px wide as well as tall (the ✓ and the Change ✕ in a compact
 *   card are sized to exactly that; `expectTapTargets` measures height only);
 * - with 200% text, nothing in a card past the card's right edge;
 * - each folded line's name at least `READABLE_NAME_CH` characters wide, or its longest word whole
 *   (a name broken a letter per line overflows nothing, so no check above sees it).
 *
 * A failure names its size and state and the walk goes on, so one run lists every state that is
 * wrong; a step that hangs fails after `STEP_TIMEOUT_MS`, never the whole test's timeout. ⚠️ Not reachable here: the line after a move with Move back (the preview passes no Move day
 * control until the move integration wires one; Tech-Debt "The day page's line after a move has no
 * screenshots"). It is `position: fixed`-free today; if it becomes fixed, `shown()` below skips it.
 */
test.describe('the day page at every width, and at 320px with 200% text (L16)', () => {
  const SIZES = [
    { name: '390px', viewport: MOBILE_VIEWPORT, doubleText: false, all: true, layout: 'full' },
    {
      name: '320px',
      viewport: SMALLEST_VIEWPORT,
      doubleText: false,
      all: true,
      layout: 'full',
    },
    {
      name: '390px at 200% text',
      viewport: MOBILE_VIEWPORT,
      doubleText: true,
      all: true,
      layout: 'compact',
    },
    {
      name: '320px at 200% text',
      viewport: SMALLEST_VIEWPORT,
      doubleText: true,
      all: true,
      layout: 'two-line',
    },
    { name: '820px', viewport: TABLET_VIEWPORT, doubleText: false, all: false, layout: 'full' },
    {
      name: '1280px',
      viewport: DESKTOP_VIEWPORT,
      doubleText: false,
      all: false,
      layout: 'full',
    },
  ] as const satisfies readonly {
    name: string;
    viewport: { width: number; height: number };
    doubleText: boolean;
    all: boolean;
    layout: SetLayout;
  }[];

  for (const size of SIZES) {
    test(`every day state fits at ${size.name}`, async ({ page }) => {
      const fixtures = size.all ? DAY_FIXTURES : WIDE_FIXTURES;
      test.setTimeout((fixtures.length + 9) * STATE_BUDGET_MS + 30_000);
      await page.setViewportSize(size.viewport);
      if (size.doubleText) await setDoubleText(page);

      const failures: string[] = [];
      const fail = (label: string, error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        // The assertion's own text and its received value, without the stack.
        failures.push(`${size.name} · ${label}: ${message.split('\n    at ')[0]}`);
      };
      type TapUntil = (
        control: Locator,
        shows: Locator,
        canTap?: () => Promise<boolean>,
      ) => Promise<void>;
      const step = async (label: string, body: (tapUntil: TapUntil) => Promise<void>) => {
        // Each step's own deadline, handed to its body: a body left running after its step was given
        // up on must not tap by the next step's.
        const endsAt = Date.now() + STEP_TIMEOUT_MS;
        const tapUntil: TapUntil = (control, shows, canTap) =>
          tapUntilShown(control, shows, endsAt, canTap);
        // A step that times out is recorded once: its body, left running, may fail later (when the
        // next step navigates away), and that second report is dropped.
        let over = false;
        try {
          await test.step(
            label,
            async () => {
              try {
                await body(tapUntil);
              } catch (error) {
                if (!over) fail(label, error);
              }
            },
            { timeout: STEP_TIMEOUT_MS },
          );
        } catch (error) {
          over = true;
          fail(label, error);
        } finally {
          over = true;
        }
      };
      const measure = (label: string) => expectDayFits(page, `${size.name} · ${label}`, size);
      let tables = 0;
      let folded = 0;

      // Once before the walk and outside a step: if hydration can never be seen (React renamed its
      // key), the test stops here with that message instead of waiting it out in every state.
      await openDayPreview(page, fixtures[0]!, size.doubleText);

      for (const fixture of fixtures) {
        await step(fixture, async () => {
          await openDayPreview(page, fixture, size.doubleText);
          tables += await measure(fixture);
          folded += await page.getByRole('main').locator(FOLDED_LINE).count();
        });
      }

      // Not vacuous: the walk measured set tables, and the intended layout is the one on screen.
      await step('the set tables are in the layout this size gets', async () => {
        expect(tables, 'set tables measured').toBeGreaterThan(0);
        // The wide sizes walk named states, none with a finished workout; six day fixtures have one.
        if (size.all) expect(folded, 'folded lines measured').toBeGreaterThan(0);
        await openDayPreview(page, LAYOUT_FIXTURE, size.doubleText);
        // The seen-only lines a set table can add: rendered at every size, shown only in their layout.
        const lines = async (text: RegExp) => {
          const rows = page.getByRole('main').locator('table tr[aria-hidden="true"]', {
            hasText: text,
          });
          return rows.evaluateAll((all) => ({
            rendered: all.length,
            shown: all.filter((row) => (row as HTMLElement).offsetParent !== null).length,
          }));
        };
        const setLines = await lines(SET_LINE);
        const previousLines = await lines(new RegExp(`^${escapeRegExp(DAY_COPY.previousLine)}\\s`));
        // Not vacuous at a size that hides them: the fixture's sets have a Previous to show.
        expect(previousLines.rendered, '"Previous:" lines rendered').toBeGreaterThan(0);
        if (size.layout === 'two-line') expect(setLines.shown, '"Set N" lines').toBeGreaterThan(0);
        else expect(setLines.shown, '"Set N" lines').toBe(0);
        if (size.layout === 'full') expect(previousLines.shown, '"Previous:" lines').toBe(0);
        else expect(previousLines.shown, '"Previous:" lines').toBeGreaterThan(0);
      });

      // The widest value in every field: an unlogged set's, and a logged set's typed over (Change's
      // wider border, invariant 31), on a day that has both.
      await step('every field holds its widest value', async () => {
        await openDayPreview(page, WIDEST_FIELDS_FIXTURE, size.doubleText);
        const main = page.getByRole('main');
        // Each field by its own name, never its position: leaving a typed-over row re-renders it.
        const fields: { field: Locator; logged: boolean }[] = [];
        for (const field of await main.locator('table input').all()) {
          if (!(await field.isVisible()) || !(await field.isEditable())) continue;
          const logged = await field.evaluate(
            (el) => el.closest('tr')?.querySelector('button[aria-pressed="true"]') != null,
          );
          const name = (await field.getAttribute('aria-label')) ?? '';
          expect(name, 'the name of a set table field').not.toBe('');
          fields.push({ field: main.getByRole('textbox', { name, exact: true }), logged });
        }
        expect(fields.filter((f) => !f.logged).length, 'unlogged fields').toBeGreaterThan(0);
        expect(fields.filter((f) => f.logged).length, 'logged fields').toBeGreaterThan(0);
        // Logged last: leaving a typed-over row sends its Change, so the last one stays typed over.
        for (const { field } of [...fields].sort((a, b) => Number(a.logged) - Number(b.logged))) {
          await field.fill(await widestFor(field));
        }
        await expect(main.getByText(DAY_COPY.change.notSavedLead).first()).toBeVisible();
        // Still the widest values: a reset or re-render would leave a short one, which always fits.
        await expectFieldsHoldWidest(fields.map((f) => f.field));
        await expectFieldsHoldTheirText(main, 'every field typed');
        await measure('every field typed');
      });

      // A set's ✓, not a single-value card's: the refusal line and Reload under a set row.
      await step('a ✓ that fails', async (tapUntil) => {
        await openDayPreview(page, FAILING_FIXTURE, size.doubleText, true);
        const main = page.getByRole('main');
        // Fixed by name once found, so neither locator moves when the ✓ changes state.
        const first = main
          .locator('table')
          .filter({ has: page.locator('button[aria-pressed="false"]') })
          .first();
        const caption = ((await first.locator('caption').textContent()) ?? '').trim();
        const table = main.locator('table', {
          has: page.locator('caption', { hasText: new RegExp(`^${escapeRegExp(caption)}$`) }),
        });
        const tickName =
          (await table
            .locator('button[aria-pressed="false"]')
            .first()
            .getAttribute('aria-label')) ?? '';
        const tick = table.getByRole('button', { name: tickName, exact: true });
        const failed = table.getByText(SAVE_FAILED);
        // The workout's heading row: its count, "1 not saved" and Collapse (held while it shows).
        const header = main
          .locator('section:has(> [data-workout-header])')
          .filter({
            has: page.locator('caption', { hasText: new RegExp(`^${escapeRegExp(caption)}$`) }),
          })
          .locator('> [data-workout-header]');
        await settleAnimations(page);
        const heightBefore = (await header.boundingBox())?.height;
        // Tapped again only while still un-ticked with no refusal: never a second tap on a save in flight.
        await tapUntil(
          tick,
          failed,
          async () => (await tick.getAttribute('aria-pressed')) === 'false',
        );
        await measure('a ✓ that fails');
        await expectNotSavedInPlace(header, DAY_COPY.notSaved(1), heightBefore, size.doubleText);
      });

      // L4: the copy line under a set table, then a copied set's "as set 2" under its logged reps
      // (invariant 31: its own small line, which breaks only after "as").
      await step(
        'a set that copies the set before: its line, then "as set 2"',
        async (tapUntil) => {
          await openDayPreview(page, COPY_FIXTURE, size.doubleText);
          const table = page
            .getByRole('main')
            .locator('table', { has: page.locator('caption', { hasText: COPY_ITEM }) });
          const reps = (set: number) =>
            table.getByRole('textbox', {
              name: DAY_COPY.fieldLabel(
                DAY_COPY.setLabel(COPY_ITEM, set),
                DAY_COPY.reps.toLowerCase(),
              ),
              exact: true,
            });
          const tickOf = (set: number, pressed: boolean) =>
            table.getByRole('button', {
              name: DAY_COPY.logLabel(DAY_COPY.setLabel(COPY_ITEM, set)),
              exact: true,
              pressed,
            });
          // Tapped again only while un-ticked: a second tap on a ticked ✓ would un-tick it.
          const tickSet = (set: number) => tapUntil(tickOf(set, false), tickOf(set, true));
          await reps(2).fill(COPY_REPS);
          await tickSet(2);
          await expect(
            page
              .getByRole('main')
              .getByText(DAY_COPY.copyLine(3, 4, 2, COPY_REPS), { exact: true }),
          ).toBeVisible();
          await expect(reps(3)).toHaveAttribute('placeholder', COPY_REPS);
          await measure('a copy line under a set table');
          await tickSet(3);
          await expect(table.getByText(/^as\s+set\s+2$/)).toBeVisible();
          await measure('a copied set, "as set 2"');
        },
      );

      await step('extras: Add an extra, both sheets, the widest numbers', async (tapUntil) => {
        await openDayPreview(page, EXTRAS_FIXTURE, size.doubleText);
        const sheet = page.getByRole('dialog');
        await tapUntil(
          page.getByRole('button', { name: EXTRA_COPY.add, exact: true }),
          sheet.getByRole('searchbox'),
        );
        await expectSheetFits(page, sheet, `${size.name} · the extra picker`, size);
        await sheet.getByRole('searchbox').fill(EXTRA_WITH_FIELDS);
        await sheet
          .getByRole('button', { name: new RegExp(`^${escapeRegExp(EXTRA_WITH_FIELDS)}\\b`) })
          .first()
          .click();
        const details = page.getByRole('dialog');
        await expect(
          details.getByRole('heading', { level: 3, name: EXTRA_WITH_FIELDS }),
        ).toBeVisible();
        const fields = await details.locator('input:not([type=hidden])').all();
        expect(fields.length, 'the extra’s fields').toBeGreaterThan(0);
        for (const field of fields) await field.fill(await widestFor(field));
        await expectFieldsHoldWidest(fields);
        await expectFieldsHoldTheirText(details, `${size.name} · the extra's numbers`);
        await expectSheetFits(page, details, `${size.name} · the extra's numbers`, size);
      });

      await step('extras: a distance and its unit', async (tapUntil) => {
        await openDayPreview(page, EXTRAS_FIXTURE, size.doubleText);
        const sheet = page.getByRole('dialog');
        await tapUntil(
          page.getByRole('button', { name: EXTRA_COPY.add, exact: true }),
          sheet.getByRole('searchbox'),
        );
        await sheet.getByRole('searchbox').fill(EXTRA_WITH_UNIT);
        await sheet
          .getByRole('button', { name: new RegExp(`^${escapeRegExp(EXTRA_WITH_UNIT)}\\b`) })
          .first()
          .click();
        const distance = sheet.getByLabel(EXTRA_COPY.distance);
        const unit = sheet.getByLabel(EXTRA_COPY.unit, { exact: true });
        await distance.fill(WIDEST_LOAD);
        // The longest label.
        await unit.selectOption('cm');
        await expectFieldsHoldWidest([distance]);
        await expectFieldsHoldTheirText(sheet, `${size.name} · a distance`);
        await expectSelectHoldsItsText(unit, `${size.name} · Unit`);
        await expectSheetFits(page, sheet, `${size.name} · a distance`, size);
        const [a, b] = [(await distance.boundingBox())!, (await unit.boundingBox())!];
        expect(b.height, `${size.name}: Unit's height`).toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);
        if (!size.doubleText) expect(Math.abs(a.y - b.y), `${size.name}: one row`).toBeLessThan(1);
      });

      await step('extras: Remove, then Undo', async (tapUntil) => {
        await openDayPreview(page, EXTRAS_FIXTURE, size.doubleText);
        const main = page.getByRole('main');
        // The item's name from the first Remove's label, so both buttons are found by their full copy.
        const removeLead = EXTRA_COPY.removeLabel('');
        const label =
          (await main
            .getByRole('button', { name: new RegExp(`^${escapeRegExp(removeLead)}`) })
            .first()
            .getAttribute('aria-label')) ?? '';
        const item = label.slice(removeLead.length);
        expect(item, 'the extra Remove names').not.toBe('');
        const remove = main.getByRole('button', { name: label, exact: true });
        const undo = main.getByRole('button', { name: EXTRA_COPY.undoLabel(item), exact: true });
        await tapUntil(remove, undo);
        await measure('an extra removed, with Undo');
        await tapUntil(undo, remove);
        await measure('an extra put back');
      });

      if (size.doubleText) {
        // A layout-capacity probe of the CSS, not app behaviour: no closed day the e2e can reach
        // holds a six-character load (the fixtures' are short, and the live page floors at the
        // profile's first day), so the widest values are written into one closed day's logged cells
        // and the table measured (board day-page-11; Tech-Debt "A read-only day's set table at
        // 320px with 200% text has no width for its logged values").
        await step('a closed day with the widest logged values (probe)', async () => {
          await openDayPreview(page, CLOSED_FIXTURE, true);
          const main = page.getByRole('main');
          // Each widened value is marked with what it should read, so a re-render that put the
          // short value back (or a new element) is caught after the measurement.
          const written = await main.evaluate(
            (root, widest) => {
              let count = 0;
              let suffixed = 0;
              for (const table of root.querySelectorAll('table')) {
                const headers = [...table.querySelectorAll('thead th')].map((th) =>
                  (th.textContent ?? '').trim(),
                );
                for (const cell of table.querySelectorAll('tbody td')) {
                  const value = cell.querySelector('span.font-medium');
                  if (!value?.textContent?.trim()) continue;
                  const header = headers[(cell as HTMLTableCellElement).cellIndex] ?? '';
                  if (header === widest.repsHeader) {
                    value.textContent = widest.reps;
                  } else {
                    // One load under a weight column is shown as logged in the other unit, its
                    // code after a space (`QuantityCellText`), the widest a logged load reads.
                    const other = widest.massSuffixes.find((code) => code !== header);
                    if (suffixed === 0 && widest.massSuffixes.includes(header) && other) {
                      value.textContent = `${widest.load} `;
                      const code = document.createElement('span');
                      code.setAttribute('aria-hidden', 'true');
                      code.textContent = other;
                      value.append(code);
                      suffixed++;
                    } else {
                      value.textContent = widest.load;
                    }
                  }
                  value.setAttribute('data-l16-widest', value.textContent ?? '');
                  count++;
                }
              }
              return { count, suffixed };
            },
            {
              load: WIDEST_LOAD,
              reps: WIDEST_REPS,
              repsHeader: DAY_COPY.reps,
              massSuffixes: MASS_UNITS.map(unitSuffix),
            },
          );
          expect(written.count, 'logged values to widen').toBeGreaterThan(0);
          expect(written.suffixed, 'a logged load shown with its other unit').toBe(1);
          await measure('a closed day, widest logged values');
          const kept = await main
            .locator('[data-l16-widest]')
            .evaluateAll(
              (values) =>
                values.filter((v) => v.textContent === v.getAttribute('data-l16-widest')).length,
            );
          expect(kept, 'widened values still on the page after the measurement').toBe(
            written.count,
          );
        });
      }

      expect(failures, `day states that do not fit at ${size.name}`).toEqual([]);
    });
  }
});

/** One day fixture on the preview route, rendered, with the text setting checked when it is 200%. */
async function openDayPreview(
  page: Page,
  fixture: string,
  doubleText: boolean,
  failNext = false,
): Promise<void> {
  await page.goto(previewHref({ screen: 'day', fixture, failNext }));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/\S/);
  await expect(page.getByRole('main')).toBeVisible();
  await page.waitForLoadState('load');
  // The fields are sized in Geist: measure once it has loaded, never in the fallback font.
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expectHydrated(page);
  if (doubleText) await expectDoubleText(page);
}

/**
 * "N not saved" came without moving the rows (invariant 24): the heading row is as tall as before.
 * With 200% text (a `compact:` band) the chip is on one line in Collapse's slot, which a held
 * Collapse leaves empty, at its top and right edge; on the count's line, a two-digit count wrapped
 * it at 320px. With normal text it stays on the count's line.
 */
async function expectNotSavedInPlace(
  header: Locator,
  chipText: string,
  heightBefore: number | undefined,
  inSlot: boolean,
): Promise<void> {
  await expect(header.getByText(chipText, { exact: true })).toBeVisible();
  const at = await header.evaluate((row, text) => {
    const box = (el: Element | null | undefined) => {
      const r = el?.getBoundingClientRect();
      return r ? { top: r.top, bottom: r.bottom, right: r.right, height: r.height } : null;
    };
    const chip = [...row.querySelectorAll('span')].find((el) => el.textContent === text);
    return {
      height: row.getBoundingClientRect().height,
      chip: box(chip),
      count: box(chip?.closest('p')),
      collapse: box(row.querySelector('button')),
      lineHeight: chip ? parseFloat(getComputedStyle(chip).lineHeight) : 0,
    };
  }, chipText);
  expect(at.height, 'the heading row is as tall as before "N not saved"').toBeCloseTo(
    heightBefore ?? -1,
    0,
  );
  const { chip, count, collapse } = at;
  expect(chip, 'the chip').not.toBeNull();
  expect(chip!.height, 'the chip is one line').toBeLessThan(at.lineHeight * 1.5);
  if (inSlot) {
    expect(collapse, 'Collapse keeps its slot').not.toBeNull();
    expect(chip!.top, 'the chip starts at the top of Collapse’s slot').toBeCloseTo(
      collapse!.top,
      0,
    );
    expect(chip!.bottom, 'and ends inside it').toBeLessThanOrEqual(collapse!.bottom + 0.5);
    expect(chip!.right, 'at its right edge').toBeCloseTo(collapse!.right, 0);
  } else {
    expect(count!.height, 'the count and the chip are one line').toBeLessThan(at.lineHeight * 1.5);
    expect(chip!.top, 'the chip is on the count’s line').toBeGreaterThanOrEqual(count!.top - 0.5);
    expect(chip!.bottom, 'the chip is on the count’s line').toBeLessThanOrEqual(
      count!.bottom + 0.5,
    );
  }
}

/** The widest value a field takes: a whole-number field's, or a decimal one's. */
async function widestFor(field: Locator): Promise<string> {
  return (await field.getAttribute('inputmode')) === 'numeric' ? WIDEST_REPS : WIDEST_LOAD;
}

/** Each field still holds the widest value it takes, so the measurement after is of that value. */
async function expectFieldsHoldWidest(fields: readonly Locator[]): Promise<void> {
  for (const field of fields) await expect(field).toHaveValue(await widestFor(field));
}

/**
 * Tap `control` until `shows` is visible: a tap before the page hydrates does nothing (as
 * `openCollapsed` in `steps.ts` handles), so a step would otherwise fail on timing and be hidden by
 * CI's retry. `canTap` says when another tap is safe (a ✓ already saving must not be tapped again).
 */
async function tapUntilShown(
  control: Locator,
  shows: Locator,
  stepEndsAt: number,
  canTap: () => Promise<boolean> = async () => true,
): Promise<void> {
  // `toPass` stops waiting at its deadline but does not stop the pass it is in, and a step that times
  // out does not stop its body: so no tap starts that could outlive either, and land on the next
  // step's page. At least 1ms, since Playwright reads 0 as no limit.
  const retryFor = Math.max(1, Math.min(TAP_RETRY_MS, stepEndsAt - Date.now()));
  const lastTapAt = Date.now() + retryFor - TAP_TIMEOUT_MS;
  await expect(async () => {
    const tap = !(await shows.isVisible()) && (await control.isVisible()) && (await canTap());
    if (tap && Date.now() < lastTapAt) await control.click({ timeout: TAP_TIMEOUT_MS });
    await expect(shows).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: retryFor });
}

/** No field in `root` clips the text it holds. */
async function expectFieldsHoldTheirText(root: Locator, label: string): Promise<void> {
  const clipped = await root.evaluate((el) =>
    [...el.querySelectorAll('input')]
      .filter((input) => input.offsetParent !== null && input.scrollWidth > input.clientWidth)
      .map(
        (input) =>
          `"${input.getAttribute('aria-label') ?? input.name}" holds "${input.value}" in ` +
          `${input.clientWidth}px (needs ${input.scrollWidth}px)`,
      ),
  );
  expect(clipped, `${label}: fields that clip their value`).toEqual([]);
}

/**
 * The select is wide enough for the option it shows. A select never reports overflow (its
 * `scrollWidth` is its `clientWidth` however much is cut), so it is measured against a copy of itself
 * at its natural width, holding only that option.
 */
async function expectSelectHoldsItsText(select: Locator, label: string): Promise<void> {
  const { has, needs } = await select.evaluate((el: HTMLSelectElement) => {
    const twin = el.cloneNode(true) as HTMLSelectElement;
    twin.replaceChildren(new Option(el.selectedOptions[0]!.text));
    twin.style.cssText = 'position:absolute;visibility:hidden;width:max-content;min-width:0';
    el.parentElement!.append(twin);
    const width = twin.offsetWidth;
    twin.remove();
    return { has: el.offsetWidth, needs: width };
  });
  expect(has, `${label}: the select's width against its text's`).toBeGreaterThanOrEqual(needs);
}

/** An open sheet: nothing wider than its box, the page not scrolling sideways, 44px controls. */
async function expectSheetFits(
  page: Page,
  sheet: Locator,
  label: string,
  size: { doubleText: boolean },
): Promise<void> {
  await settleAnimations(page);
  await expectNoOverflowWithin(sheet, label);
  await expectNoHorizontalOverflow(page, label);
  expect(
    await sheet.evaluate(misfits, {
      doubleText: size.doubleText,
      tables: false,
      minTarget: MIN_TAP_TARGET_PX,
      foldedLine: FOLDED_LINE,
      readableNameCh: READABLE_NAME_CH,
    }),
    `${label}: what does not fit`,
  ).toEqual([]);
}

/**
 * L16's measurements on the day as it stands (the describe above lists them and why). Returns how
 * many set tables it measured.
 */
async function expectDayFits(
  page: Page,
  label: string,
  size: { doubleText: boolean },
): Promise<number> {
  await settleAnimations(page);
  await expectNoHorizontalOverflow(page, label);
  const main = page.getByRole('main');
  expect(
    await main.evaluate(misfits, {
      doubleText: size.doubleText,
      tables: true,
      minTarget: MIN_TAP_TARGET_PX,
      foldedLine: FOLDED_LINE,
      readableNameCh: READABLE_NAME_CH,
    }),
    `${label}: what does not fit`,
  ).toEqual([]);
  return main.locator('table').count();
}

/**
 * What in `root` does not fit, as one line each: run in the page (`Locator.evaluate`), so it is
 * self-contained. With `tables`, each set table against its card, and each cell against its content.
 */
function misfits(
  root: Element,
  opts: {
    doubleText: boolean;
    tables: boolean;
    minTarget: number;
    foldedLine: string;
    readableNameCh: number;
  },
): string[] {
  const found: string[] = [];
  const name = (el: Element) =>
    `<${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim().slice(0, 30)}"`;
  /**
   * Inside a screen-reader-only box, by its computed style rather than its class, so a variant
   * (`compact:sr-only`, `two-line:sr-only`) counts: `sr-only` is an absolute box 1px wide.
   */
  const srOnly = (el: Element | null) => {
    for (let at = el; at && at !== root; at = at.parentElement) {
      if (getComputedStyle(at).position === 'absolute' && at.getBoundingClientRect().width <= 1)
        return true;
    }
    return false;
  };
  const shown = (el: Element) =>
    !el.closest('[hidden]') && !srOnly(el) && (el as HTMLElement).offsetParent !== null;
  /** Text a sighted person sees: any text node not inside a screen-reader-only box. */
  const seenText = (el: Element) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (node.textContent?.trim() && !srOnly(node.parentElement)) return true;
    return false;
  };
  const contentRight = (box: Element) => {
    const style = getComputedStyle(box);
    return (
      box.getBoundingClientRect().right -
      parseFloat(style.borderRightWidth) -
      parseFloat(style.paddingRight)
    );
  };
  if (opts.tables) {
    for (const table of root.querySelectorAll('table')) {
      const card = table.closest('li');
      if (!card || !shown(table)) continue;
      const past = table.getBoundingClientRect().right - contentRight(card);
      if (past > 0.5)
        found.push(`a set table ends ${Math.round(past)}px past its card's content box`);
      for (const cell of table.querySelectorAll('td, th')) {
        if (!shown(cell)) continue;
        if (cell.clientWidth === 0) {
          if (seenText(cell)) found.push(`${name(cell)} shows text in a zero-width column`);
          continue;
        }
        if (cell.scrollWidth > cell.clientWidth)
          found.push(`${name(cell)} needs ${cell.scrollWidth}px in a ${cell.clientWidth}px cell`);
      }
    }
  }
  for (const control of root.querySelectorAll(
    'button, [role="button"], input:not([type="hidden"]), select',
  )) {
    if (!shown(control)) continue;
    const box = control.getBoundingClientRect();
    if (box.width < opts.minTarget - 0.5 || box.height < opts.minTarget - 0.5)
      found.push(`${name(control)} is ${Math.round(box.width)}×${Math.round(box.height)}px`);
  }
  for (const line of root.querySelectorAll(opts.foldedLine)) {
    const nameOf = line.querySelector<HTMLElement>('[id]');
    if (!nameOf || !shown(line)) continue;
    // Text widths in the name's own font, off screen: the shorter of its longest word and the floor.
    const style = getComputedStyle(nameOf);
    const ruler = document.createElement('span');
    ruler.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${style.font};letter-spacing:${style.letterSpacing}`;
    document.body.append(ruler);
    const widthOf = (text: string) => {
      ruler.textContent = text;
      return ruler.getBoundingClientRect().width;
    };
    const words = (nameOf.textContent ?? '').split(/\s+/).filter(Boolean);
    const longestWord = Math.max(0, ...words.map(widthOf));
    const floor = widthOf('0'.repeat(opts.readableNameCh));
    ruler.remove();
    const needs = Math.min(longestWord, floor);
    const width = nameOf.getBoundingClientRect().width;
    if (width < needs - 0.5)
      found.push(
        `${name(nameOf)}, a folded line's name, is ${Math.round(width)}px wide (needs ${Math.round(needs)}px)`,
      );
  }
  if (opts.doubleText) {
    for (const card of root.querySelectorAll('li')) {
      if (!shown(card)) continue;
      const edge = card.getBoundingClientRect().right;
      for (const el of card.querySelectorAll('*')) {
        if (shown(el) && el.getBoundingClientRect().right > edge + 1)
          found.push(`${name(el)} runs past its card's edge`);
      }
    }
  }
  return found;
}
