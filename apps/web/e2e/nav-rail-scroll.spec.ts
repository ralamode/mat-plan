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
 * checks that its target row starts below the fold, so a seed or layout change that stops the
 * overflow fails here instead of passing vacuously.
 *
 * 🔴 **Seed athletes by fixed id, never "the last row".** The list is ordered by id and the specs
 * run in parallel: four of them add athletes to this household and archive them later, so the last
 * row is usually another spec's temporary athlete. Those land below every seed athlete. The seed
 * rows can still change mid-test: `athletes.spec.ts` archives and restores seed athlete 3, and pads
 * seed athlete 2's name to 40 characters (a row about 40px taller), restoring it after each test.
 *
 * - **The switch** targets seed athlete 2 and scrolls its row to the list's TOP edge. A kept offset
 *   leaves it there; a fix that only revealed the marked row would move it to the bottom edge, so
 *   the strict check tells the two apart. (Scrolling it to the bottom edge would not: the reveal
 *   lands on the same offset.) Seed athletes 3 and 4 below it give the list room to scroll that far.
 *   The rows up to and including the target are read before the scroll and after landing. If they
 *   match (the usual case) the offset must be kept exactly; if another spec changed them in between,
 *   the kept offset no longer lines up, so only the row's visibility is asserted, and an annotation
 *   says why.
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
  // `networkidle`, as `a11y.spec.ts`'s rail switch waits: the offset listener is installed when
  // the rail hydrates, and a scroll before that is not remembered.
  await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });
  const href = athletePath(SEED_PROFILE_2_PUBLIC_ID);
  await expectBelowTheFold(page, href);

  const list = athleteList(page);
  const target = list.locator(`a[href="${href}"]`);
  const rowsBefore = await rowsThrough(list, href);

  // The parent scrolls the list until the athlete's row is at its top edge: the list only.
  await target.evaluate((el) => {
    const ul = el.closest('ul') as HTMLElement;
    ul.scrollTop += el.getBoundingClientRect().top - ul.getBoundingClientRect().top;
  });
  // The list's `scroll` event is dispatched on the next frame: let it reach the listener first.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  const before = await list.evaluate((el) => el.scrollTop);
  expect(before, 'the list was scrolled before the click').toBeGreaterThan(0);

  await target.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
  const landed = list.locator(`a[href="${href}"]`);
  await expect(landed).toHaveAttribute('aria-current', 'page');

  const rowsAfter = await rowsThrough(list, href);
  if (rowsAfter.join() === rowsBefore.join()) {
    expect(await list.evaluate((el) => el.scrollTop), 'the landed list did not move').toBe(before);
  } else {
    test.info().annotations.push({
      type: 'note',
      description: `another spec changed the rows through the target mid-test (${rowsBefore.join(' ')} → ${rowsAfter.join(' ')}); only the row's visibility is asserted`,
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
