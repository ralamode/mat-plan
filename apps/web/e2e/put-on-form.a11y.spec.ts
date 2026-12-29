import { expect, test, type Locator, type Page } from '@playwright/test';

import { PREVIEW_PROGRAM_VIEWS, previewHref } from '../app/design/program/preview-registry';
import {
  fromText,
  PUT_ON_COPY,
  putOnTitle,
  startLabel,
  WEIGHTS_CHECK_COPY,
} from '../components/program-builder/builder-text';
import { dayWorkoutsLabel, everyProgramDayLabel } from '../components/program-builder/move-copy';
import { MONDAY_FIRST } from '@mat-plan/shared';
import { expectNoOverflowWithin } from './a11y-checks';
import { doubleTextNow, settleAnimations } from './contexts';

/**
 * Put on's form in a real browser: what jsdom can't show, its layout at large text and a browser's
 * own submit on Enter. On the preview route, whose fake asks for days (the live page doesn't yet).
 */
const fixture = 'athlete-weekdays';
const view = PREVIEW_PROGRAM_VIEWS[fixture];
const adult = view.candidates.find((c) => !c.on)!;

async function openPutOn(page: Page) {
  await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
  await page.getByRole('button', { name: PUT_ON_COPY.open }).click();
  const dialog = page.getByRole('dialog', { name: putOnTitle(view.name) });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Whether the middle of this control is what a finger there would touch. */
const inReach = (control: Locator) =>
  control.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === el;
  });

// The panel was 640px tall and its pinned footer up to 635 of them: the row just tapped, and the
// day the refusal asks for, were behind it.
for (const [width, height] of [
  [320, 640],
  [360, 640],
  [390, 844],
] as const) {
  test(`Put on at ${width}x${height} with 200% text: the row tapped and the day asked for are in view`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const dialog = await openPutOn(page);
    await doubleTextNow(page);
    const who = dialog.getByRole('checkbox', { name: adult.name, exact: true });
    await who.click();
    await settleAnimations(page);
    expect(await inReach(who), 'the row just tapped').toBe(true);

    const start = dialog.getByRole('button', { name: startLabel(1, view.name), exact: true });
    await start.scrollIntoViewIfNeeded();
    // Inactive until a day is picked; a tap says so, which Playwright's own click waits out.
    await start.click({ force: true });
    const asked = page.locator('input:focus');
    await expect(asked).toHaveAttribute('type', 'checkbox');
    expect(await inReach(asked), 'the day the refusal asks for').toBe(true);
    await expectNoOverflowWithin(dialog, `Put on at ${width}px with 200% text`);
  });
}

test('Enter on a name, a day or a start day never starts the program; on Start it does', async ({
  page,
}) => {
  const dialog = await openPutOn(page);
  const who = dialog.getByRole('checkbox', { name: adult.name, exact: true });
  await who.check();
  const programDays = MONDAY_FIRST.filter((d) => view.week[d].length);
  const everyDay = dialog.getByRole('button', { name: everyProgramDayLabel(programDays) });
  await everyDay.press('Enter');
  await expect(everyDay).toHaveAttribute('aria-disabled', 'true');
  const monday = view.week[1].map(
    (slot) => view.workouts.find((w) => w.workoutPublicId === slot.workoutPublicId)!.name,
  );
  const day = dialog.getByRole('checkbox', { name: dayWorkoutsLabel(1, monday), exact: true });
  await expect(day).toBeChecked();
  const start = dialog.getByRole('button', { name: startLabel(1, view.name), exact: true });
  const today = dialog.getByRole('radio', { name: fromText('today', view.today), exact: true });
  // Marks a submit of the form, whatever the answer is: a wait for "nothing" could pass too early.
  await dialog.locator('form').evaluate((form) => {
    form.addEventListener('submit', () => form.ownerDocument.body.setAttribute('data-sent', ''));
  });
  for (const field of [who, day, today]) {
    await field.press('Enter');
    // A browser submits within the key press itself, so it would be marked by now.
    await expect(page.locator('body')).not.toHaveAttribute('data-sent');
  }
  await start.press('Enter');
  await expect(page.locator('body')).toHaveAttribute('data-sent');
  await expect(page.getByRole('dialog', { name: WEIGHTS_CHECK_COPY.title })).toBeVisible();
});
