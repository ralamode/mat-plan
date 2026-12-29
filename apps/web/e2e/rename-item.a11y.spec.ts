import { MOVEMENT_NAME_MAX } from '@mat-plan/shared';
import { expect, test, type Page } from '@playwright/test';

import { RENAME_COPY as COPY } from '../app/settings/movements/rename-copy';
import { BUILDER_COPY, ITEM_PICKER_COPY } from '../components/program-builder/builder-text';
import { SETTINGS_MOVEMENTS_PATH, SETTINGS_PATH } from '../lib/constants';
import { expectNoAxeViolations, expectTapTargets } from './a11y-checks';
import { expectNoHorizontalOverflow, NARROW_VIEWPORT } from './contexts';
import { createProgram, makeNewItem, openPrograms } from './steps';

/**
 * Renaming an exercise a group added (`MOV-1`), end to end: made in the program builder, renamed on
 * its own screen, undone, refused for a library movement's name, and met by someone else's rename.
 * Each state is scanned at 360px, and for overflow at 195px too (200% text on a 390px phone).
 *
 * 🔴 **Names are unique per run**: an item cannot be deleted, and CI retries once.
 */
test.use({ viewport: NARROW_VIEWPORT });

const DOUBLE_TEXT_WIDTH = { width: 195, height: 780 };
/** In the library a test database holds (`CATALOG_FIXTURE`). */
const LIBRARY_NAME = 'Squat jump';

async function check(page: Page, state: string) {
  await expectNoAxeViolations(page, state);
  await expectTapTargets(page, state);
  await expectNoHorizontalOverflow(page, `${state} at 360px`);
  await page.setViewportSize(DOUBLE_TEXT_WIDTH);
  await expectNoHorizontalOverflow(page, `${state} at 195px`);
  await page.setViewportSize(NARROW_VIEWPORT);
}

const renameOf = (page: Page, name: string) =>
  page.getByRole('button', { name: COPY.renameFor(name), exact: true });
const field = (page: Page) => page.getByLabel(COPY.field, { exact: true });

/** Opens the item's form and saves `to`. Tapped until the form is there: a first tap can land before
 *  the page hydrates. */
async function rename(page: Page, from: string, to: string) {
  await expect(async () => {
    await renameOf(page, from).click({ timeout: 1_000 });
    await expect(field(page)).toBeFocused({ timeout: 1_000 });
  }).toPass();
  await field(page).fill(to);
  await page.getByRole('button', { name: COPY.save, exact: true }).click();
}

test('a group renames an exercise it added, undoes it, and is told when it can’t', async ({
  page,
  context,
}, info) => {
  const stamp = `${Date.now().toString(36)}${info.workerIndex}`;
  const typo = `Porch Jumpz ${stamp}`;
  const fixed = `Porch Jump ${stamp}`;
  const long = `Step ${stamp} ${'over the long beam '.repeat(8)}`
    .slice(0, MOVEMENT_NAME_MAX)
    .trim();

  await openPrograms(page);
  await createProgram(page, `E2E items ${stamp}`);
  await page
    .getByRole('region', { name: BUILDER_COPY.workouts })
    .getByRole('link', { name: BUILDER_COPY.newWorkout })
    .click();
  await page.waitForURL(/\/workouts\/new$/);
  await page.getByRole('button', { name: ITEM_PICKER_COPY.open }).click();
  const picker = page.getByRole('dialog', { name: ITEM_PICKER_COPY.title });
  await makeNewItem(picker, typo);
  await makeNewItem(picker, long);

  await page.goto(SETTINGS_PATH);
  await page.getByRole('link', { name: COPY.settingsLink }).click();
  await expect(page).toHaveURL(SETTINGS_MOVEMENTS_PATH);
  await expect(renameOf(page, typo)).toBeVisible();
  await check(page, 'custom items');

  await rename(page, typo, LIBRARY_NAME);
  await expect(field(page)).toHaveAccessibleDescription(
    new RegExp(COPY.catalogName(LIBRARY_NAME, typo).slice(0, 40)),
  );
  await expect(field(page)).toBeFocused();
  await check(page, 'a refused name, in the open form');

  await field(page).fill(fixed);
  await field(page).press('Enter');
  const undo = page.getByRole('button', { name: COPY.undoFor(typo), exact: true });
  await expect(undo).toBeFocused();
  await expect(renameOf(page, fixed)).toBeVisible();
  await check(page, 'a saved name, with Undo');

  await undo.click();
  await expect(renameOf(page, typo)).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: COPY.undone(typo) })).toHaveCount(1);

  // Someone else renames it while this form is open.
  const other = await context.newPage();
  await other.goto(SETTINGS_MOVEMENTS_PATH);
  await renameOf(page, typo).click();
  await rename(other, typo, fixed);
  await expect(renameOf(other, fixed)).toBeVisible();
  await other.close();
  await field(page).fill(`Porch Hop ${stamp}`);
  await page.getByRole('button', { name: COPY.save, exact: true }).click();
  await expect(renameOf(page, fixed)).toBeFocused();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    COPY.stale(`Porch Hop ${stamp}`),
  );
  await check(page, 'a name that had already changed');

  // Saved, not only drawn.
  await page.reload();
  await expect(renameOf(page, fixed)).toBeVisible();
});
