import { TRACKING_TYPE } from '@mat-plan/shared';
import { CATALOG_FIXTURE_OPTIONS } from '@mat-plan/shared/catalog/fixture';
import { expect, test, type Locator, type Page } from '@playwright/test';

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
 * extra. Each test removes the extra it logs at the end, and first what a failed run left.
 */
test.use({ viewport: NARROW_VIEWPORT });
// One after the other: both write to the same athlete's day.
test.describe.configure({ mode: 'default' });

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
/** A distance: its unit is picked in the sheet, and is what a reload shows. */
const DISTANCE_ITEM = CATALOG_FIXTURE_OPTIONS.find(
  (o) =>
    o.trackingType === TRACKING_TYPE.distance &&
    CATALOG_FIXTURE_OPTIONS.filter((other) => other.name.startsWith(o.name)).length === 1,
)!.name;

const section = (page: Page) => page.getByRole('region', { name: EXTRA_COPY.heading });
const cards = (page: Page, item = ITEM) =>
  section(page).getByRole('heading', { level: 4, name: item, exact: true });
const remove = (page: Page, item = ITEM) =>
  section(page).getByRole('button', { name: EXTRA_COPY.removeLabel(item), exact: true });
const undo = (page: Page) =>
  section(page).getByRole('button', { name: EXTRA_COPY.undoLabel(ITEM), exact: true });

/** Removes what a run that failed left of either item. */
async function removeLeftovers(page: Page): Promise<void> {
  for (const item of [ITEM, DISTANCE_ITEM]) await removeAll(page, item);
}

/** Removes every extra of an item, one card at a time. */
async function removeAll(page: Page, item: string): Promise<void> {
  while ((await cards(page, item).count()) > 0) {
    const left = await cards(page, item).count();
    // The element, not a locator: a second tap can only meet the same card, never the next one.
    const removeFirst = await remove(page, item).first().elementHandle();
    // `toPass`: a tap before the page's script runs is lost.
    await expect(async () => {
      if ((await cards(page, item).count()) === left) await removeFirst?.click({ timeout: 2_000 });
      await expect(cards(page, item)).toHaveCount(left - 1, { timeout: 5_000 });
    }).toPass({ timeout: 30_000 });
  }
}

/** Opens "Add an extra" and picks `item`: its details sheet. */
async function openDetails(page: Page, item: string, onPickerOpen?: () => void): Promise<Locator> {
  const add = section(page).getByRole('button', { name: EXTRA_COPY.add, exact: true });
  const search = page.getByRole('dialog').getByRole('searchbox');
  await expect(async () => {
    if (!(await search.isVisible())) await add.click({ timeout: 2_000 });
    await expect(search).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
  onPickerOpen?.();
  await search.fill(item);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(`^${escapeRegExp(item)}\\b`) })
    .first()
    .click();
  const details = page.getByRole('dialog');
  await expect(details.getByRole('heading', { level: 3, name: item, exact: true })).toBeVisible();
  return details;
}

test('an extra is added, kept across a reload, removed, put back and removed', async ({ page }) => {
  test.setTimeout(90_000);
  const itemReads: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === LISTED_ITEMS_PATH) itemReads.push(request.method());
  });
  await page.goto(SEED_PROFILE_ROUTE);
  const add = section(page).getByRole('button', { name: EXTRA_COPY.add, exact: true });
  await expect(add).toBeVisible();
  await removeLeftovers(page);

  // The items load on the tap, never with the page.
  expect(itemReads).toEqual([]);
  // Read when the picker opens, before anything is typed, and only once.
  const details = await openDetails(page, ITEM, () => expect(itemReads).toEqual(['GET']));
  expect(itemReads).toEqual(['GET']);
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

test('a distance is kept in the unit picked for it, across a reload', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(SEED_PROFILE_ROUTE);
  await expect(
    section(page).getByRole('button', { name: EXTRA_COPY.add, exact: true }),
  ).toBeVisible();
  await removeLeftovers(page);

  const details = await openDetails(page, DISTANCE_ITEM);
  await details.getByLabel(EXTRA_COPY.distance).fill('2.5');
  await details.getByLabel(EXTRA_COPY.unit, { exact: true }).selectOption('mi');
  await details.getByRole('button', { name: EXTRA_COPY.submit, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(section(page).getByText('2.5 mi', { exact: true })).toBeVisible();

  await page.reload();
  await expect(cards(page, DISTANCE_ITEM)).toHaveCount(1);
  await expect(section(page).getByText('2.5 mi', { exact: true })).toBeVisible();
  await removeAll(page, DISTANCE_ITEM);
});
