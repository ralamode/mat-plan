import { expect, test, type Locator, type Page } from '@playwright/test';

import { SEED_PROFILE_2_PUBLIC_ID, SEED_PROFILE_4_PUBLIC_ID } from '@mat-plan/db';

import { DESKTOP_VIEWPORT, navRail } from './contexts';
import { SEED_PROFILE_ROUTE } from './steps';
import { athletePath, NAV_RAIL_COPY } from '@/lib/constants';

/**
 * **The rail's athlete list keeps its place through a switch** (`nav-rail-memory.tsx` → "The
 * athlete list's scroll offset"; its unit proofs are in `nav-rail-memory.test.tsx`).
 *
 * The list scrolls on its own once its athletes do not fit beside Programs and Settings: about nine
 * on a 1366×768 laptop. The seed's household is far smaller, and the e2e database's 25 athlete
 * slots are shared by every spec, so instead of adding athletes this file makes the WINDOW short:
 * at the rail's width (`lg`, 1280 here) and 260px tall, the list shows about one row. Each test
 * checks that the list overflows (seed athlete 4's row starts below the fold), so a seed or layout
 * change that stops the overflow fails here instead of passing vacuously.
 *
 * 🔴 **Seed athletes by fixed id, never "the last row".** The list is ordered by id and the specs
 * run in parallel: four of them add athletes to this household and archive them later, so the last
 * row is usually another spec's temporary athlete. Those land below every seed athlete. The seed
 * rows can still change mid-test: `athletes.spec.ts` archives and restores seed athlete 3, and pads
 * seed athlete 2's name to 40 characters (a row about 40px taller), restoring it after each test.
 *
 * - **The switch** starts on seed athlete 4, targets seed athlete 2 and scrolls its row to the
 *   MIDDLE of the list, clear of both edges. A kept offset leaves it there. A fix that only revealed
 *   the marked row would move it to an edge: the bottom one from offset 0 or from no memory, the
 *   top one from a stale offset below it (athlete 4's, say). So the strict check tells a kept offset
 *   from any other, whatever the memory held before. (Scrolling it to either edge would not: from one
 *   side the reveal lands on the same offset.) Seed athletes 3 and 4 below it give the list room to
 *   scroll that far.
 *   It waits for the client before it scrolls: the offset listener is installed when the rail
 *   hydrates, and a scroll before that is not remembered. The signal is the rail's own: on a hard
 *   load the rail reveals athlete 4's row in the same layout effect that installs the listener
 *   (`RememberRail`: `trackRail()`, then `placeRailList()`), so once the list has left offset 0 the
 *   listener is there. (`networkidle` only made that likely.)
 *   The strict check runs only when it can tell the two apart, and otherwise asserts the row's
 *   visibility, with an annotation that says why. Two things stop it telling them apart: another
 *   spec changing the rows up to and including the target between the scroll and landing (read
 *   before and after: the kept offset no longer lines up), and a target row with no room to sit
 *   clear of both edges (athlete 2 while `athletes.spec.ts` holds its long name, taller than the
 *   list), which is then scrolled to the top edge, where the reveal top-aligns it too.
 * - **The hard load** opens seed athlete 4. No spec renames or archives it, and its reveal is
 *   computed when it mounts, so changes above it cannot move it.
 */
test.use({
  viewport: { width: DESKTOP_VIEWPORT.width, height: 260 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
});

const athleteList = (page: Page) =>
  navRail(page).getByRole('list', { name: NAV_RAIL_COPY.athletes });

/**
 * Whether the athlete row linking to `href` is in the list's view: whole, or, for a row taller than
 * the list (a wrapped long name), its top (the name) at the list's top, as the reveal places it.
 */
const rowInView = (list: Locator, href: string) =>
  list.evaluate((ul, target) => {
    const row = ul.querySelector(`a[href="${target}"]`);
    if (!row) return false;
    const box = ul.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    if (r.height > box.height) return Math.abs(r.top - box.top) <= 1;
    return r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
  }, href);

/** The rows up to and including the one linking to `href`: each one's link and rounded height. */
const rowsThrough = (list: Locator, href: string) =>
  list.evaluate((ul, target) => {
    const rows = Array.from(ul.children);
    const end = rows.findIndex((li) => li.querySelector(`a[href="${target}"]`) !== null);
    return rows
      .slice(0, end + 1)
      .map(
        (li) =>
          `${li.querySelector('a')?.getAttribute('href')}:${Math.round(li.getBoundingClientRect().height)}`,
      );
  }, href);

/**
 * Whether the row linking to `href` is shorter than the list by at least 2px: room to sit a pixel
 * clear of each edge, where a reveal never leaves it (`placeRailList` brings a row to an edge, and
 * top-aligns one taller than the list). Only then can a kept offset and a reveal end on different
 * offsets from any starting point.
 */
const rowFitsTheList = (list: Locator, href: string) =>
  list.evaluate((ul, target) => {
    const row = ul.querySelector(`a[href="${target}"]`);
    if (!row) return false;
    return row.getBoundingClientRect().height <= ul.getBoundingClientRect().height - 2;
  }, href);

/** Whether the row linking to `href` sits inside the list's view, clear of both edges. */
const rowClearOfEdges = (list: Locator, href: string) =>
  list.evaluate((ul, target) => {
    const row = ul.querySelector(`a[href="${target}"]`);
    if (!row) return false;
    const box = ul.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return r.top >= box.top + 1 && r.bottom <= box.bottom - 1;
  }, href);

/** The test's own premise: at offset 0 the row for `href` is not wholly in the list's view. */
async function expectBelowTheFold(page: Page, href: string) {
  const list = athleteList(page);
  await expect(list).toBeVisible();
  expect(await list.evaluate((el) => el.scrollTop), 'the list starts at the top').toBe(0);
  expect(
    await rowInView(list, href),
    'the target row must start below the fold at this height, or this test proves nothing',
  ).toBe(false);
}

test('a switch from a scrolled athlete list keeps the list where it was', async ({ page }) => {
  await page.goto(athletePath(SEED_PROFILE_4_PUBLIC_ID), { waitUntil: 'load' });
  const list = athleteList(page);
  await expect(list).toBeVisible();
  // The client's own signal (see the docblock): the rail reveals athlete 4 in the layout effect that
  // installs the offset listener. A list that never leaves 0 does not overflow, and fails here.
  await expect
    .poll(() => list.evaluate((el) => el.scrollTop), {
      message:
        'the rail revealed athlete 4: it has hydrated and the list overflows (if this fails alone, the hard-load test below names the reveal)',
    })
    .toBeGreaterThan(0);
  const revealed = await list.evaluate((el) => el.scrollTop);

  const href = athletePath(SEED_PROFILE_2_PUBLIC_ID);
  const target = list.locator(`a[href="${href}"]`);
  const rowsBefore = await rowsThrough(list, href);
  const fits = await rowFitsTheList(list, href);

  // The parent scrolls the list until the athlete's row sits in its middle (or, with no room for
  // that, at its top edge): the list only.
  await target.evaluate((el) => {
    const ul = el.closest('ul') as HTMLElement;
    const box = ul.getBoundingClientRect();
    const row = el.getBoundingClientRect();
    const inset = Math.max(0, Math.floor((box.height - row.height) / 2));
    ul.scrollTop += row.top - box.top - inset;
  });
  // The list's `scroll` event is dispatched on the next frame: let it reach the listener first.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  const before = await list.evaluate((el) => el.scrollTop);
  expect(before, 'the parent’s scroll moved the list before the click').not.toBe(revealed);
  if (fits) {
    expect(
      await rowClearOfEdges(list, href),
      'the target row sits clear of both edges, where no reveal would put it',
    ).toBe(true);
  }

  await target.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
  const landed = list.locator(`a[href="${href}"]`);
  await expect(landed).toHaveAttribute('aria-current', 'page');

  const rowsAfter = await rowsThrough(list, href);
  const rowsKept = rowsAfter.join() === rowsBefore.join();
  if (rowsKept && fits) {
    expect(await list.evaluate((el) => el.scrollTop), 'the landed list did not move').toBe(before);
  } else {
    const why = [
      ...(rowsKept
        ? []
        : [
            `another spec changed the rows through the target mid-test (${rowsBefore.join(' ')} → ${rowsAfter.join(' ')})`,
          ]),
      ...(fits
        ? []
        : [
            'the target row has no room to sit clear of both edges (another spec gave it a long name), so a kept offset and a reveal land the same',
          ]),
    ];
    test.info().annotations.push({
      type: 'note',
      description: `${why.join('; ')}: only the row's visibility is asserted`,
    });
  }
  expect(await rowInView(list, href), 'the clicked athlete is still in view').toBe(true);
});

test('opening an athlete further down the list shows its row', async ({ page }) => {
  await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'load' });
  const href = athletePath(SEED_PROFILE_4_PUBLIC_ID);
  await expectBelowTheFold(page, href);

  // A fresh load (a bookmark, a typed URL): the tab remembers no offset.
  await page.goto(href, { waitUntil: 'load' });
  const list = athleteList(page);
  await expect(list.locator('[aria-current="page"]')).toHaveAttribute('href', href);
  await expect
    .poll(() => rowInView(list, href), { message: 'the marked athlete is in view' })
    .toBe(true);
});
