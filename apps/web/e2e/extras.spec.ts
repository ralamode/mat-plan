import { TRACKING_TYPE } from '@mat-plan/shared';
import { CATALOG_FIXTURE_OPTIONS } from '@mat-plan/shared/catalog/fixture';
import { expect, test, type Page } from '@playwright/test';

import { DAY_COPY, EXTRA_COPY } from '../components/day/day-copy';
import { MIN_TAP_TARGET_PX } from '../lib/constants';
import { LISTED_ITEMS_PATH } from '../lib/program-routes';

import { expectNoAxeViolations } from './a11y-checks';
import { expectNoHorizontalOverflow, NARROW_VIEWPORT } from './contexts';
import { escapeRegExp, SEED_PROFILE_ROUTE } from './steps';

/**
 * **Extras, live** (BETA1-G1 2w8): the page, the items read and the three writes against the
 * database, at 360px. The sheets' layout, and Remove and Undo over the fake, are `day-page.spec.ts`'s.
 *
 * Athlete One is on the seed's Stretching program, which runs every day, so today always takes an
 * extra. The one extra this logs is removed at the end, and one a retry left is removed first.
 */
test.use({ viewport: NARROW_VIEWPORT });

/**
 * Typed in minutes and stored in seconds, so a reload shows the conversion made both ways. No other
 * item's name starts with its name, so the picker's row is found by it.
 */
const ITEM = CATALOG_FIXTURE_OPTIONS.find(
  (o) =>
    o.trackingType === TRACKING_TYPE.duration &&
    CATALOG_FIXTURE_OPTIONS.filter((other) => other.name.startsWith(o.name)).length === 1,
)!.name;
const MINUTES = '22.5';
const SHOWN = `${MINUTES} min`;

const section = (page: Page) => page.getByRole('region', { name: EXTRA_COPY.heading });
const cards = (page: Page) =>
  section(page).getByRole('heading', { level: 4, name: ITEM, exact: true });
const remove = (page: Page) =>
  section(page).getByRole('button', { name: EXTRA_COPY.removeLabel(ITEM), exact: true });
const undo = (page: Page) =>
  section(page).getByRole('button', { name: EXTRA_COPY.undoLabel(ITEM), exact: true });

test('an extra is added, kept across a reload, removed, put back and removed', async ({ page }) => {
  test.setTimeout(90_000);
  const itemReads: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === LISTED_ITEMS_PATH) itemReads.push(request.method());
  });
  await page.goto(SEED_PROFILE_ROUTE);
  const add = section(page).getByRole('button', { name: EXTRA_COPY.add, exact: true });
  await expect(add).toBeVisible();
  while ((await cards(page).count()) > 0) {
    const left = await cards(page).count();
    // The element, not a locator: a second tap can only meet the same card, never the next one.
    const removeFirst = await remove(page).first().elementHandle();
    // `toPass`: a tap before the page's script runs is lost.
    await expect(async () => {
      if ((await cards(page).count()) === left) await removeFirst?.click({ timeout: 2_000 });
      await expect(cards(page)).toHaveCount(left - 1, { timeout: 5_000 });
    }).toPass({ timeout: 30_000 });
  }

  // The items load on the tap, never with the page.
  expect(itemReads).toEqual([]);
  const search = page.getByRole('dialog').getByRole('searchbox');
  await expect(async () => {
    if (!(await search.isVisible())) await add.click({ timeout: 2_000 });
    await expect(search).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
  expect(itemReads).toEqual(['GET']);
  await search.fill(ITEM);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(`^${escapeRegExp(ITEM)}\\b`) })
    .first()
    .click();
  const details = page.getByRole('dialog');
  await expect(details.getByRole('heading', { level: 3, name: ITEM, exact: true })).toBeVisible();
  await details.getByLabel(EXTRA_COPY.minutes).fill(MINUTES);
  await details.getByRole('button', { name: EXTRA_COPY.submit, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(cards(page)).toHaveCount(1);
  await expect(section(page).getByText(SHOWN, { exact: true })).toBeVisible();

  await page.reload();
  await expect(cards(page)).toHaveCount(1);
  await expect(section(page).getByText(SHOWN, { exact: true })).toBeVisible();
  await expect(section(page).getByText(DAY_COPY.logged, { exact: true })).toBeVisible();
  const box = await remove(page).boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);
  await expectNoHorizontalOverflow(page, 'a day with an extra');
  await expectNoAxeViolations(page, 'a day with an extra');

  await expect(async () => {
    if (!(await undo(page).isVisible())) await remove(page).click({ timeout: 2_000 });
    await expect(undo(page)).toBeFocused({ timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
  await expect(cards(page)).toHaveCount(0);
  await undo(page).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(undo(page)).toHaveCount(0);

  await remove(page).click();
  await expect(undo(page)).toBeVisible();
  await page.reload();
  await expect(add).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
});
