import { expect, test } from '@playwright/test';

import { DAY_COPY } from '../components/day/day-copy';
import { MOVE_SHEET_COPY } from '../components/program-builder/move-copy';

import { expectNoAxeViolations, expectNoOverflowWithin, expectTapTargets } from './a11y-checks';
import {
  expectDoubleText,
  expectHydrated,
  expectNoHorizontalOverflow,
  NARROW_VIEWPORT,
  setDoubleText,
  settleAnimations,
} from './contexts';
import { SEED_PROFILE_ROUTE } from './steps';

/**
 * Today's button over the Move day sheet (P3), on the real page. Its own file because it joins two
 * lanes' screens, and no lane's file imports another's (`test/lane-imports.test.ts`).
 */

// The seeded athlete's programs started in November and run Monday to Saturday, and nothing before
// yesterday can be logged, so the last 7 days always hold a missed workout with a day to go to. Read
// only: it picks both choices and cancels.
test('🔴 a missed workout can be picked from today at every phone width and at 200% text', async ({
  page,
}) => {
  const button = page.getByRole('button', { name: DAY_COPY.missedMove.open, exact: true });
  const sheet = page.getByRole('dialog');
  const check = async (at: string) => {
    await expect(button).toBeVisible();
    await expectNoHorizontalOverflow(page, `missed workout, ${at}`);
    await expectTapTargets(page, `today, ${at}`);
    await button.click();
    // Its two questions in order: which workout, then which day.
    const which = sheet.getByRole('group', { name: MOVE_SHEET_COPY.missedWhich });
    // The sheet loads on demand: wait for its list, or "none checked" holds before it is there.
    await expect(which.getByRole('radio').first()).toBeVisible();
    await expect(which.getByRole('radio', { checked: true })).toHaveCount(0);
    await which.getByRole('radio').first().check();
    await sheet.getByRole('group', { name: MOVE_SHEET_COPY.to }).getByRole('radio').first().check();
    await settleAnimations(page);
    await expectNoHorizontalOverflow(page, `missed workout, ${at}`);
    await expectNoOverflowWithin(sheet, `missed sheet, ${at}`);
    await expectNoAxeViolations(page, `missed sheet, ${at}`);
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(button).toBeFocused();
  };
  for (const viewport of [NARROW_VIEWPORT, { width: 195, height: 422 }]) {
    await page.setViewportSize(viewport);
    await page.goto(SEED_PROFILE_ROUTE);
    await expectHydrated(page);
    await check(`${viewport.width}px`);
  }
  await page.setViewportSize(NARROW_VIEWPORT);
  await setDoubleText(page);
  await page.goto(SEED_PROFILE_ROUTE);
  await expectHydrated(page);
  await expectDoubleText(page);
  await check('200% text');
});
