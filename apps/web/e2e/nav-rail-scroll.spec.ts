import { expect, test, type Locator, type Page } from '@playwright/test';

import { DESKTOP_VIEWPORT, navRail } from './contexts';
import { SEED_PROFILE_ROUTE } from './steps';
import { NAV_RAIL_COPY } from '@/lib/constants';

/**
 * **The rail's athlete list keeps its place through a switch** (`nav-rail-memory.tsx` → "The
 * athlete list's scroll offset"; its unit proofs are in `nav-rail-memory.test.tsx`).
 *
 * The list scrolls on its own once its athletes do not fit beside Programs and Settings: about nine
 * on a 1366×768 laptop. The seed's household is far smaller, and the e2e database's 25 athlete
 * slots are shared by every spec, so instead of adding athletes this file makes the WINDOW short:
 * at the rail's width (`lg`, 1280 here) and 320px tall, the seed's athletes already overflow. Each
 * test checks that first, so a seed or layout change that stops the overflow fails here instead
 * of passing vacuously.
 */
test.use({
  viewport: { width: DESKTOP_VIEWPORT.width, height: 320 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
});

const athleteList = (page: Page) =>
  navRail(page).getByRole('list', { name: NAV_RAIL_COPY.athletes });

/** Whether the athlete row linking to `href` sits whole inside the list's visible box. */
const rowInView = (list: Locator, href: string) =>
  list.evaluate((ul, target) => {
    const row = ul.querySelector(`a[href="${target}"]`);
    if (!row) return false;
    const box = ul.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
  }, href);

async function expectListOverflows(page: Page) {
  const list = athleteList(page);
  await expect(list).toBeVisible();
  const { scrollHeight, clientHeight } = await list.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  expect(
    scrollHeight,
    'the athlete list must scroll at this height, or this test proves nothing',
  ).toBeGreaterThan(clientHeight);
}

test('a switch from a scrolled athlete list keeps the list where it was', async ({ page }) => {
  // `networkidle`, as `a11y.spec.ts`'s rail switch waits: the offset listener is installed when
  // the rail hydrates, and a scroll before that is not remembered.
  await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });
  await expectListOverflows(page);

  const list = athleteList(page);
  const target = list.getByRole('link').and(page.locator(':not([aria-current])')).last();
  const href = await target.getAttribute('href');
  expect(href).not.toBeNull();

  // The parent scrolls the list down to the athlete, as a wheel would: the list only.
  await target.evaluate((el) => {
    const ul = el.closest('ul') as HTMLElement;
    ul.scrollTop += el.getBoundingClientRect().bottom - ul.getBoundingClientRect().bottom;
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

  expect(await list.evaluate((el) => el.scrollTop), 'the landed list did not move').toBe(before);
  expect(await rowInView(list, href ?? ''), 'the clicked athlete is still in view').toBe(true);
});

test('opening an athlete further down the list shows its row', async ({ page }) => {
  await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'load' });
  await expectListOverflows(page);
  const href = await athleteList(page).getByRole('link').last().getAttribute('href');
  expect(href).not.toBeNull();

  // A fresh load (a bookmark, a typed URL): the tab remembers no offset.
  await page.goto(href ?? '', { waitUntil: 'load' });
  const list = athleteList(page);
  const marked = list.locator('[aria-current="page"]');
  await expect(marked).toHaveAttribute('href', href ?? '');
  await expect
    .poll(() => rowInView(list, href ?? ''), { message: 'the marked athlete is in view' })
    .toBe(true);
});
