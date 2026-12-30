import {
  addDays,
  MONDAY_FIRST,
  PROGRAM_NAME_MAX,
  SEED_PROFILE_2_NAME,
  SEED_PROFILE_NAME,
  SURE_GRACE_MS,
  SLOT_LABEL_MAX,
} from '@mat-plan/shared';
import { familyProgram } from '@mat-plan/shared/program/fixtures';
import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  BUILDER_COPY,
  COPY_COPY,
  copyTitle,
  copyToLabel,
  EDITOR_COPY,
  FAR_WEIGHT_COPY,
  PUT_ON_COPY,
  putOnTitle,
  sameTargetsText,
  startingNamesText,
  startLabel,
  addOnLabel,
  removedRowText,
  removeFromLabel,
  undoLabel,
  WEEK_COPY,
  WEIGHTS_CHECK_COPY,
  weightsToCheckText,
} from '../components/program-builder/builder-text';
import {
  atTheBottomText,
  backOnText,
  dayWorkoutsLabel,
  daysLegend,
  MOVE_BACK_COPY,
  MOVE_SHEET_COPY,
  moveADayLabel,
  moveBackName,
  moveDayLabel,
  movedLineText,
  moveDaySaid,
  moveSheetTitle,
  moveToName,
  moveToLabel,
  whichLabel,
} from '../components/program-builder/move-copy';
import { PREVIEW_PROGRAM_VIEWS, previewHref } from '../app/design/program/preview-registry';
import { DOUBLE_TAP_MS } from '../components/ui/use-attempt';
import { MIN_TAP_TARGET_PX } from '../lib/constants';
import { PROGRAMS_PATH } from '../lib/program-routes';
import {
  expectLinkTargets,
  expectNoAxeViolations,
  expectNoOverflowWithin,
  expectTapTargets,
} from './a11y-checks';
import {
  DESKTOP_VIEWPORT,
  doubleTextNow,
  expectHydrated,
  expectNoHorizontalOverflow,
  NARROW_VIEWPORT,
  settleAnimations,
  SMALLEST_VIEWPORT,
  TABLET_VIEWPORT,
} from './contexts';
import { expectFixKeepsCursor, expectKeepsStayApart } from './far-weight-taps';
import { openPrograms } from './steps';

/**
 * FAM-1 7b-i and 7b-ii — the builder's four real pages (the Programs list, a program's page, a
 * workout's editor and a new workout), held to the
 * preview walk's bar (`program-preview-a11y.spec.ts`): axe in the real cascade, 44px controls, 44px
 * links (a row or a way back here, never a link inline in a sentence), and no sideways scroll at
 * 360px; then one desktop axe pass each, where the rail shows. Named `*.a11y.spec.ts` for the `a11y`
 * project (a phone, `bypassCSP` for axe's script).
 *
 * 🔴 **The program's id is found by tapping**, from Home through Programs to the fixture program,
 * never written here: ids are minted by the writer. One test saves: the Put-on dialog's scan
 * creates its own program, with a name as long as a name can be (FAM-1 15), and puts no one on it.
 */
test.use({ viewport: NARROW_VIEWPORT });

async function expectTheBar(page: Page, context: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);
  await expectNoAxeViolations(page, context);
  await expectTapTargets(page, context);
  await expectLinkTargets(page.getByRole('main'), context);
  await expectNoHorizontalOverflow(page, context);
}

/**
 * Resizes the page and waits until the page itself reports the new width. Read straight after
 * `setViewportSize`, a box could still have the previous layout: the Copy dialog's footer check
 * once read side-by-side buttons at 195px.
 */
async function resizeTo(page: Page, size: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(size);
  await page.waitForFunction((width) => window.innerWidth === width, size.width);
}

/**
 * Every day in a days grid shows its whole name inside its own box, and the box is at least 44px
 * wide: at 200% text the grid takes fewer columns rather than clip "Wed" (`DaysFieldset`'s container
 * query). The name is a `whitespace-nowrap` flex item, so a box too narrow for it shows as the
 * name's rectangle running past the box's padding, which the overflow checks cannot see.
 */
async function expectDayNamesFit(days: Locator, columns: number, context: string): Promise<void> {
  const cells = await days.locator('label:has(input[type="checkbox"])').evaluateAll((labels) =>
    labels.map((label) => {
      const box = label.getBoundingClientRect();
      const style = getComputedStyle(label);
      const left = box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
      const right = box.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
      const name = label.querySelector('span[aria-hidden]');
      const text = name?.getBoundingClientRect();
      return {
        name: (name?.textContent ?? '').trim(),
        top: Math.round(box.top),
        width: box.width,
        fits: !!text && text.width > 0 && text.left >= left - 0.5 && text.right <= right + 0.5,
      };
    }),
  );
  expect(cells, `${context}: seven days`).toHaveLength(7);
  for (const cell of cells) {
    expect(cell.fits, `${context}: "${cell.name}" fits inside its box`).toBe(true);
    expect(cell.width, `${context}: "${cell.name}" is at least 44px wide`).toBeGreaterThanOrEqual(
      44,
    );
  }
  // Which branch ran: the days on the first row (a width near a threshold could pass either way).
  expect(
    cells.filter((cell) => cell.top === cells[0]!.top),
    `${context}: ${columns} columns`,
  ).toHaveLength(columns);
}

/** The save bar's two buttons end inside it: a little past it, the page still doesn't scroll. */
async function expectInsideBar(bar: Locator, context: string): Promise<void> {
  const edges = await bar.evaluate((el) => ({
    bar: el.getBoundingClientRect().right,
    buttons: [...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect().right),
  }));
  expect(edges.buttons, `${context}: two buttons`).toHaveLength(2);
  expect(Math.max(...edges.buttons), `${context} end inside the bar`).toBeLessThanOrEqual(
    edges.bar + 0.5,
  );
}

/** Home → Programs → the fixture program, by taps; answers the program page's URL. */
async function reachProgram(page: Page): Promise<string> {
  await openPrograms(page);
  await page.getByRole('link', { name: familyProgram.name }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(familyProgram.name);
  return page.url();
}

test('the Programs list and a program’s page meet the a11y bar at 360px', async ({ page }) => {
  await page.goto(PROGRAMS_PATH);
  await expectTheBar(page, 'Programs list');
  await reachProgram(page);
  await expectTheBar(page, 'program page');
});

/** From the fixture program's page: its "Heavy A" editor, then back, then "+ New workout". */
async function reachWorkouts(page: Page): Promise<{ workout: string; newWorkout: string }> {
  const program = await reachProgram(page);
  const workouts = page.getByRole('region', { name: BUILDER_COPY.workouts });
  await workouts.getByRole('link', { name: /^Heavy A/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EDITOR_COPY.editWorkout);
  const workout = page.url();
  await page.goto(program);
  await workouts.getByRole('link', { name: BUILDER_COPY.newWorkout }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EDITOR_COPY.newWorkout);
  return { workout, newWorkout: page.url() };
}

test('a workout’s editor and a new workout meet the a11y bar at 360px', async ({ page }) => {
  const { workout } = await reachWorkouts(page);
  await expectTheBar(page, 'new workout');
  await page.goto(workout);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EDITOR_COPY.editWorkout);
  await expectTheBar(page, 'workout editor');
});

test('the week’s add form keeps every day name inside its box at 200% text', async ({ page }) => {
  // The narrowest days grid (the form's border and padding inside the page gutter), and the one
  // that shows "has it", the widest second line: a workout already in the week is chosen.
  await reachProgram(page);
  let day: number | undefined;
  for (const d of MONDAY_FIRST) {
    const add = page.getByRole('button', { name: addOnLabel(d), exact: true });
    if ((await add.count()) && !(await add.getAttribute('aria-disabled'))) {
      day = d;
      await add.click();
      break;
    }
  }
  expect(day, 'a day with room for another workout').toBeDefined();
  const form = page.getByRole('form', { name: addOnLabel(day!) });
  // By its value: on a day that already has it, the option reads "Heavy A (already on …)".
  const select = form.getByLabel(WEEK_COPY.workout, { exact: true });
  const heavyA = await select
    .locator('option', { hasText: 'Heavy A' })
    .first()
    .getAttribute('value');
  await select.selectOption(heavyA!);
  const days = form.getByRole('group', { name: WEEK_COPY.days });
  await expect(days.getByText(WEEK_COPY.hasIt, { exact: true }).first()).toBeVisible();
  // A 302px grid at 360px; 153px at 195px (200% text on a 390px phone); 148px at 190px, exactly
  // 9.25rem: three 44px boxes with "has it", the tightest; 138px at 180px (a 360px phone).
  await expectDayNamesFit(days, 4, 'add form days at 360px');
  for (const [width, columns] of [
    [195, 3],
    [190, 3],
    [180, 2],
  ] as const) {
    await resizeTo(page, { width, height: 2 * width });
    await expectDayNamesFit(days, columns, `add form days at ${width}px`);
    await expectNoHorizontalOverflow(page, `the week’s add form at ${width}px`);
  }
  await page.setViewportSize(NARROW_VIEWPORT);
});

test('the Copy dialog meets the a11y bar at 360px', async ({ page }) => {
  await reachProgram(page);
  await page.getByRole('button', { name: copyToLabel('Heavy A') }).click();
  const dialog = page.getByRole('dialog', { name: copyTitle('Heavy A') });
  await expect(dialog).toBeVisible();
  await expectNoAxeViolations(page, 'Copy dialog');
  await expectTapTargets(page, 'Copy dialog');
  // The sheet is fixed: the document-level check cannot see inside it.
  await expectNoOverflowWithin(dialog, 'Copy dialog');

  // The footer: side by side at 360px; stacked, action first, at 200% zoom on a 390px phone (195
  // CSS px), where two columns would clip "Cancel" (`SheetFormFooter`'s container query).
  const action = dialog.getByRole('button', { name: COPY_COPY.copy, exact: true });
  const cancel = dialog.getByRole('button', { name: BUILDER_COPY.cancel, exact: true });
  const [a, c] = [await action.boundingBox(), await cancel.boundingBox()];
  expect(a && c && Math.abs(a.y - c.y) < 2, 'the footer buttons sit side by side at 360px').toBe(
    true,
  );
  await resizeTo(page, { width: 195, height: 422 });
  // Polled: on the visual viewport's resize event the sheet shortens and, below 480px of height, its
  // footer stops being pinned. That can land between the two reads.
  await expect
    .poll(
      async () => {
        const [a2, c2] = [await action.boundingBox(), await cancel.boundingBox()];
        return !!a2 && !!c2 && c2.y >= a2.y + a2.height;
      },
      { message: 'Cancel sits under the action at 195px' },
    )
    .toBe(true);
  await expectNoOverflowWithin(dialog, 'Copy dialog at 195px');
  // The days: three columns at 195px (a 163px grid) and at 180px (200% text on a 360px phone: a
  // 148px grid, exactly 9.25rem, so three 44px boxes, the tightest), two at 176px (144px); four
  // back at 360px.
  const days = dialog.getByRole('group', { name: COPY_COPY.days });
  for (const [width, columns] of [
    [195, 3],
    [180, 3],
    [176, 2],
  ] as const) {
    await resizeTo(page, { width, height: 2 * width });
    await expectDayNamesFit(days, columns, `Copy dialog days at ${width}px`);
    await expectNoOverflowWithin(dialog, `Copy dialog at ${width}px`);
  }
  await resizeTo(page, NARROW_VIEWPORT);
  await expectDayNamesFit(days, 4, 'Copy dialog days at 360px');
});

test('the Put-on dialog meets the a11y bar at 360px, with the longest program name', async ({
  page,
}, info) => {
  // One unbroken token, as long as a name can be, unique per run (nothing can be deleted, and CI
  // retries): it must wrap in the title, the hints and Start, never push the sheet sideways.
  const stamp = `E2E${Date.now().toString(36)}${info.workerIndex}`;
  const name = stamp + 'x'.repeat(PROGRAM_NAME_MAX - stamp.length);
  await page.goto(PROGRAMS_PATH);
  await page.getByRole('button', { name: BUILDER_COPY.createProgram }).click();
  await page.getByLabel(BUILDER_COPY.programName, { exact: true }).fill(name);
  await page.getByRole('button', { name: BUILDER_COPY.create, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);

  await page.getByRole('button', { name: PUT_ON_COPY.open }).click();
  const dialog = page.getByRole('dialog', { name: putOnTitle(name) });
  await expect(dialog).toBeVisible();
  // Someone ticked: "Starting: …", the order hint naming the program, and Start naming it too.
  const box = dialog.locator('input[type="checkbox"]:not([aria-disabled])').first();
  await box.check();
  // Whoever was first: their name is the checkbox's label (`aria-labelledby`).
  const who = await box.evaluate(
    (el) => document.getElementById(el.getAttribute('aria-labelledby') ?? '')?.textContent ?? '',
  );
  await expect(dialog.getByText(startingNamesText([who]))).toBeVisible();
  await expectNoAxeViolations(page, 'Put-on dialog');
  await expectTapTargets(page, 'Put-on dialog');
  await expectNoOverflowWithin(dialog, 'Put-on dialog');
});

test('the Put-on dialog asking for days meets the a11y bar at 360px (Beta 1 spec P1)', async ({
  page,
}) => {
  // The preview route: its fake carries Change days, so the dialog asks for days there and not yet
  // on a real page (board answer programs-pages-1). An open dialog is a state no fixture loads, so
  // the preview walk does not see it (`program-preview-a11y.spec.ts`).
  const fixture = 'athlete-weekdays';
  const view = PREVIEW_PROGRAM_VIEWS[fixture];
  await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
  await page.getByRole('button', { name: PUT_ON_COPY.open }).click();
  const dialog = page.getByRole('dialog', { name: putOnTitle(view.name) });
  await expect(dialog).toBeVisible();
  const adult = view.candidates.find((c) => !c.on)!;
  await dialog.getByRole('checkbox', { name: adult.name, exact: true }).check();
  await expect(dialog.getByRole('group', { name: daysLegend(adult.name) })).toBeVisible();
  // Monday only: the picked-days list and the line naming what it leaves out both show.
  const monday = view.week[1].map(
    (slot) => view.workouts.find((w) => w.workoutPublicId === slot.workoutPublicId)!.name,
  );
  await dialog.getByRole('checkbox', { name: dayWorkoutsLabel(1, monday), exact: true }).check();
  await expectNoAxeViolations(page, 'Put-on dialog with days');
  await expectTapTargets(page, 'Put-on dialog with days');
  await expectNoOverflowWithin(dialog, 'Put-on dialog with days');
  // Put on's days at the Copy dialog's widths: the same sheet body, so the same grid.
  const days = dialog.getByRole('group', { name: daysLegend(adult.name) });
  await expectDayNamesFit(days, 4, 'Put-on days at 360px');
  for (const [width, columns] of [
    [195, 3],
    [180, 3],
    [176, 2],
  ] as const) {
    await resizeTo(page, { width, height: 2 * width });
    await expectDayNamesFit(days, columns, `Put-on days at ${width}px`);
    await expectNoOverflowWithin(dialog, `Put-on dialog with days at ${width}px`);
  }
  await page.setViewportSize(NARROW_VIEWPORT);
});

test('Move a day meets the a11y bar at 360px: its rows and its sheet (Beta 1 spec P2)', async ({
  page,
}) => {
  // The preview route: a fixture's days are fixed, a real page's are not. An open sheet is a state no fixture loads, so the preview walk does not see it.
  const fixture = 'occurrences-two-programs';
  const view = PREVIEW_PROGRAM_VIEWS[fixture];
  const [athlete] = view.athletes;
  await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
  const trigger = page.getByRole('button', { name: moveADayLabel(athlete!.name), exact: true });
  await expect(trigger).toBeVisible();

  // The row's controls take their own line under the name, so a name keeps its width at 360px.
  const row = page.getByRole('listitem').filter({ has: trigger });
  const name = row.getByRole('link', { name: athlete!.name, exact: true });
  const [n, t] = [await name.boundingBox(), await trigger.boundingBox()];
  expect(n && t && t.y >= n.y + n.height, 'Move a day sits under the name at 360px').toBe(true);
  await expectNoHorizontalOverflow(page, 'Who’s on it with Move a day');
  // At 200% zoom on a 390px phone (195 CSS px) the two buttons wrap rather than overflow.
  await resizeTo(page, { width: 195, height: 422 });
  await expectNoHorizontalOverflow(page, 'Who’s on it with Move a day at 195px');
  await page.setViewportSize(NARROW_VIEWPORT);

  await trigger.click();
  const dialog = page.getByRole('dialog', { name: moveSheetTitle({ name: athlete!.name }) });
  await expect(dialog).toBeVisible();
  const which = dialog.getByRole('group', { name: MOVE_SHEET_COPY.which });
  await which
    .getByRole('radio', { name: whichLabel(view.today, view.today, 'Heavy B'), exact: true })
    .check();
  const tomorrow = addDays(view.today, 1);
  await dialog
    .getByRole('group', { name: MOVE_SHEET_COPY.to })
    .getByRole('radio', { name: moveDayLabel(tomorrow, view.today), exact: true })
    .check();
  await expectNoAxeViolations(page, 'Move day sheet');
  await expectTapTargets(page, 'Move day sheet');
  await expectNoOverflowWithin(dialog, 'Move day sheet');
});

test('the bar with Move back meets the a11y bar at 360px and 195px (Beta 1 spec P2, P2b)', async ({
  page,
}) => {
  const fixture = 'occurrences-two-programs';
  const view = PREVIEW_PROGRAM_VIEWS[fixture];
  const [athlete] = view.athletes;
  const tomorrow = addDays(view.today, 1);
  await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
  const trigger = page.getByRole('button', { name: moveADayLabel(athlete!.name), exact: true });
  // A plain move: Conditioning, already moved onto today, moves on to tomorrow.
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: moveSheetTitle({ name: athlete!.name }) });
  await dialog
    .getByRole('group', { name: MOVE_SHEET_COPY.which })
    .getByRole('radio', { name: whichLabel(view.today, view.today, 'Conditioning'), exact: true })
    .check();
  await dialog
    .getByRole('group', { name: MOVE_SHEET_COPY.to })
    .getByRole('radio', { name: moveDayLabel(tomorrow, view.today), exact: true })
    .check();
  await dialog.getByRole('button', { name: /^Move to/ }).click();
  await expect(dialog).toBeHidden();

  const back = page.getByRole('button', { name: new RegExp(`^${MOVE_BACK_COPY.moveBack} to`) });
  await expect(back).toBeVisible();
  // The visible line is the bar's live region's first node (no aria-hidden twin), the pointer its
  // second, hidden from sight only; the bar is the sticky block holding the region and the button.
  const bar = page.locator('div.sticky', { has: back });
  const region = bar.getByRole('status');
  const moved = movedLineText({
    name: athlete!.name,
    workout: 'Conditioning',
    from: 'today',
    to: 'tomorrow',
  });
  const line = region.getByText(moved, { exact: true });
  const pointer = region.getByText(atTheBottomText(MOVE_BACK_COPY.moveBack));
  await expect(line).toBeVisible();
  expect(await line.evaluate((el) => !!el.closest('[aria-hidden="true"]'))).toBe(false);
  expect(
    await pointer.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.width <= 1 && r.height <= 1 && getComputedStyle(el).position === 'absolute';
    }),
    'the pointer is sr-only: in the region, taking no space',
  ).toBe(true);
  // What the browser exposes: the line, then the pointer, once each (the twin is gone, not hidden).
  const exposed = await region.ariaSnapshot();
  test.info().annotations.push({ type: 'status region', description: exposed });
  const [at, then] = [
    exposed.indexOf(moved),
    exposed.indexOf(atTheBottomText(MOVE_BACK_COPY.moveBack)),
  ];
  expect(at >= 0 && then > at, `the line, then the pointer:\n${exposed}`).toBe(true);
  expect(exposed.split(moved).length, `the line once:\n${exposed}`).toBe(2);
  expect(
    exposed.split(atTheBottomText(MOVE_BACK_COPY.moveBack)).length,
    `the pointer once:\n${exposed}`,
  ).toBe(2);
  await expect(page.getByText(moved, { exact: true })).toHaveCount(1);
  await expect(trigger).toBeFocused();
  await expectNoAxeViolations(page, 'the bar with Move back');
  await expectTapTargets(page, 'the bar with Move back');
  await expectNoHorizontalOverflow(page, 'the bar with Move back');
  const [l, b] = [await line.boundingBox(), await back.boundingBox()];
  expect(l && b && b.x >= l.x + l.width && b.y < l.y + l.height, 'Move back beside the line').toBe(
    true,
  );
  // The row's Moved line, the workout's own day first.
  await expect(page.getByRole('listitem').filter({ hasText: /^Moved: Conditioning/ })).toHaveCount(
    1,
  );

  // 200% zoom on a 390px phone: the button stacks under the line, and the bar grows over nothing.
  await resizeTo(page, { width: 195, height: 422 });
  await expectNoHorizontalOverflow(page, 'the bar with Move back at 195px');
  // Polled: the bar moves up with the page's bottom edge, and it can move between the two reads.
  await expect
    .poll(
      async () => {
        const [l2, b2] = [await line.boundingBox(), await back.boundingBox()];
        return !!l2 && !!b2 && b2.y >= l2.y + l2.height - 1;
      },
      { message: 'Move back under the line at 195px' },
    )
    .toBe(true);
  await expect(trigger).toBeFocused();
  await expect
    .poll(
      async () => {
        const [t, r] = [await trigger.boundingBox(), await bar.boundingBox()];
        return !!t && !!r && t.y + t.height <= r.y;
      },
      { message: 'the focused trigger clears the bar at 195px' },
    )
    .toBe(true);

  // Still at 195px: a control near the bottom, focused, scrolls clear of the bar at its real
  // height. Only a bar taller than the 7rem fallback's margin (7.5rem) tells the two apart.
  expect(
    (await bar.boundingBox())!.height,
    'the bar is taller than the fallback margin, or this check proves nothing',
  ).toBeGreaterThan(7.5 * 16);
  // It starts under the bar, partly on screen: one wholly off screen is centred on focus, which
  // clears the bar whatever its margin, and proves nothing.
  const last = page.getByRole('region', { name: BUILDER_COPY.week }).getByRole('button').last();
  await last.evaluate((el) =>
    window.scrollBy(0, el.getBoundingClientRect().top - (window.innerHeight - 20)),
  );
  const [c0, r0] = [(await last.boundingBox())!, (await bar.boundingBox())!];
  expect(c0.y, 'the control starts under the bar').toBeGreaterThan(r0.y);
  expect(c0.y, 'and partly on screen').toBeLessThan(page.viewportSize()!.height);
  await last.focus();
  await expect
    .poll(
      async () => {
        const [c, r] = [await last.boundingBox(), await bar.boundingBox()];
        return !!c && !!r && c.y + c.height <= r.y;
      },
      { message: 'a focused control near the bottom clears the bar at 195px' },
    )
    .toBe(true);
});

test('a first move’s late line lifts the focused control clear; a move home offers Move to {weekday} (P2b)', async ({
  page,
}) => {
  const fixture = 'occurrences-two-programs';
  const view = PREVIEW_PROGRAM_VIEWS[fixture];
  const [athlete] = view.athletes;
  const tomorrow = addDays(view.today, 1);
  const trigger = page.getByRole('button', { name: moveADayLabel(athlete!.name), exact: true });
  const bar = page.locator('[data-status-bar]');
  const scrollY = () => page.evaluate(() => window.scrollY);
  async function moveHeavyB(from: string, to: string) {
    const dialog = page.getByRole('dialog', { name: moveSheetTitle({ name: athlete!.name }) });
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole('group', { name: MOVE_SHEET_COPY.which })
      .getByRole('radio', { name: whichLabel(from, view.today, 'Heavy B'), exact: true })
      .check();
    await dialog
      .getByRole('group', { name: MOVE_SHEET_COPY.to })
      .getByRole('radio', { name: moveDayLabel(to, view.today), exact: true })
      .check();
    await dialog.getByRole('button', { name: /^Move to/ }).click();
    await expect(dialog).toBeHidden();
  }

  // 200% zoom on a 390px phone. The trigger is focused, then scrolled to rest 8px above the
  // one-line bar, where the first move's line, which waits for the re-read, will grow over it.
  await page.setViewportSize({ width: 195, height: 422 });
  await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
  // Hydrated, and the bar measured: the root carries its height (set from script only).
  await expect
    .poll(() =>
      bar.evaluate((el) => el.parentElement?.style.getPropertyValue('--status-bar-h') ?? ''),
    )
    .not.toBe('');
  await trigger.focus();
  await trigger.evaluate((el) => {
    const bar = document.querySelector('[data-status-bar]')!.getBoundingClientRect();
    window.scrollBy(0, el.getBoundingClientRect().bottom - (bar.top - 8));
  });
  const [t0, b0] = [(await trigger.boundingBox())!, (await bar.boundingBox())!];
  expect(t0.y + t0.height, 'the trigger clears the bar before the move').toBeLessThanOrEqual(b0.y);
  expect(t0.y + t0.height, 'the trigger sits just above the bar').toBeGreaterThan(b0.y - 24);
  await page.keyboard.press('Enter');
  // A first move: Heavy B, on its own day today, to tomorrow.
  await moveHeavyB(view.today, tomorrow);
  const said = { name: athlete!.name, workout: 'Heavy B' };
  const back = page.getByRole('button', {
    name: moveBackName(moveDaySaid(view.today, view.today), said),
    exact: true,
  });
  await expect(back).toBeVisible();
  await expect(
    page.getByText(
      movedLineText({
        ...said,
        from: moveDaySaid(view.today, view.today),
        to: moveDaySaid(tomorrow, view.today),
      }),
      { exact: true },
    ),
  ).toBeVisible();
  await expect(trigger).toBeFocused();
  await expect
    .poll(
      async () => {
        const [t, r] = [await trigger.boundingBox(), await bar.boundingBox()];
        return !!t && !!r && t.y + t.height <= r.y;
      },
      { message: 'the focused trigger clears the bar the late line grew' },
    )
    .toBe(true);
  await expectNoHorizontalOverflow(page, 'a first move’s bar at 195px');

  // A move home from the sheet, at 360px: the button says where it goes, not "Move back".
  await page.setViewportSize(NARROW_VIEWPORT);
  await trigger.click();
  await moveHeavyB(tomorrow, view.today);
  const toTomorrow = page.getByRole('button', {
    name: moveToName(moveDaySaid(tomorrow, view.today), said),
    exact: true,
  });
  await expect(toTomorrow).toHaveText(moveToLabel(tomorrow, view.today));
  await expect(
    page.getByText(
      backOnText({
        ...said,
        from: moveDaySaid(tomorrow, view.today),
        to: moveDaySaid(view.today, view.today),
        past: false,
      }),
      { exact: true },
    ),
  ).toBeVisible();
  await expect(back).toHaveCount(0);
  await expectNoAxeViolations(page, 'the bar after a move home');
  await expectTapTargets(page, 'the bar after a move home');
  await expectNoHorizontalOverflow(page, 'the bar after a move home');

  // Focusing the bar's own button never scrolls the page: it takes no bar-height scroll margin.
  await page.evaluate(() => window.scrollTo(0, 200));
  const room = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight - window.scrollY,
  );
  expect(room, 'room to scroll down, or a jump could not show').toBeGreaterThan(
    (await bar.boundingBox())!.height,
  );
  await toTomorrow.focus();
  await expect(toTomorrow).toBeFocused();
  expect(await scrollY(), 'focusing the bar’s button keeps the page where it was').toBe(200);
});

for (const doubled of [false, true]) {
  test(`🔴 one point, tapped slowly again and again, never keeps the next far weight: ${doubled ? 200 : 100}% text (chunk 9 plan P8)`, async ({
    page,
  }) => {
    test.slow();
    for (const viewport of [SMALLEST_VIEWPORT, TABLET_VIEWPORT]) {
      await expectKeepsStayApart(page, { ...viewport, doubled, orders: ['second', 'last'] });
    }
  });
}

for (const { viewport, doubled, places } of [
  // Not Fix at the very top at normal text, nor a first card with the page at its top: the page
  // can't scroll enough there, and another field can still be under the finger.
  { viewport: NARROW_VIEWPORT, doubled: false, places: [1, 0.5] },
  { viewport: TABLET_VIEWPORT, doubled: false, places: [1, 0.5] },
  { viewport: SMALLEST_VIEWPORT, doubled: true, places: [1, 0.5, 0] },
]) {
  test(`a second tap where Fix was keeps the cursor in the weight: ${viewport.width}px, ${doubled ? 200 : 100}% text (chunk 9 plan P8)`, async ({
    page,
  }) => {
    test.slow();
    await expectFixKeepsCursor(page, { ...viewport, doubled, places });
  });
}

for (const viewport of [NARROW_VIEWPORT, TABLET_VIEWPORT]) {
  test(`the answered save shows the far weight’s exercise above its note: ${viewport.width}px`, async ({
    page,
  }) => {
    // The note's words name only the number: where the card's heading and the whole note fit above
    // the save bar, the page rests with both in view (`focusNote`). At 200% text a note alone is
    // taller than the room, and its own top rests at the screen's (the fit test below).
    await page.setViewportSize(viewport);
    await page.goto(
      previewHref({ screen: 'workout-editor', fixture: 'heavy-a-draft', failNext: false }),
    );
    await expectHydrated(page);
    const card = page.getByRole('listitem').filter({
      has: page.getByRole('group', { name: /Goblet squat$/ }),
    });
    await card.getByLabel(/^Weight/).fill('200');
    const save = page.getByRole('button', { name: EDITOR_COPY.save, exact: true });
    await save.click();
    const note = card.getByRole('group', { name: /Check the number/ });
    await expect(note).toBeFocused();
    const bar = page.locator('div.sticky', { has: save });
    const heading = card.getByRole('heading', { name: /Goblet squat$/ });
    await settleAnimations(page);
    const [h, n, b] = [
      (await heading.boundingBox())!,
      (await note.boundingBox())!,
      (await bar.boundingBox())!,
    ];
    expect(h.y, 'the heading is on screen').toBeGreaterThanOrEqual(0);
    expect(n.y + n.height, 'the whole note clears the save bar').toBeLessThanOrEqual(b.y);
  });
}

test('a save that asks about two far weights fits at 320px and at 200% text (chunk 9 plan P8)', async ({
  page,
}) => {
  // The preview route: the real save does not ask yet (R19 b), the preview's fake does. Athlete Two
  // lifts in kilograms and has no Goblet squat, so the two notes show every line a note has.
  await page.goto(
    previewHref({ screen: 'workout-editor', fixture: 'heavy-a-draft', failNext: false }),
  );
  for (const item of ['DB bench press', 'Goblet squat']) {
    await page
      .getByRole('group', { name: new RegExp(`${item}$`) })
      .getByLabel(/^Weight/)
      .fill('200');
  }
  await resizeTo(page, { width: 320, height: 640 });
  const save = page.getByRole('button', { name: EDITOR_COPY.save, exact: true });
  await save.click();
  const notes = page.getByRole('group', { name: /Check the number/ });
  await expect(notes).toHaveCount(2);
  await expect(page.getByText(weightsToCheckText(2), { exact: true })).toBeVisible();
  await expect(notes.first()).toBeFocused();
  await expect(notes.first()).toContainText(FAR_WEIGHT_COPY.everyone);
  const bar = page.locator('div.sticky', { has: save });
  // The focused note's top is on screen and clear of the save bar.
  await expect
    .poll(async () => {
      const [n, b] = [await notes.first().boundingBox(), await bar.boundingBox()];
      return !!n && !!b && n.y >= 0 && n.y < b.y;
    })
    .toBe(true);
  await expectNoAxeViolations(page, 'far-weight notes');
  await expectTapTargets(page, 'far-weight notes at 320px');
  await expectNoHorizontalOverflow(page, 'far-weight notes at 320px');

  // 320px, then 320px with the browser's own text at 200% (Chromium's font-size setting over CDP,
  // as the day page's L16 walk does: a root font-size override would leave media queries at 16px).
  // Every line wraps inside its note, and the two buttons stay stacked, full width and 44px tall.
  for (const doubled of [false, true]) {
    const state = doubled ? '320px at 200% text' : '320px';
    if (doubled) {
      await doubleTextNow(page);
      await expectNoHorizontalOverflow(page, 'far-weight notes at 320px with 200% text');
    }
    for (const note of await notes.all()) {
      await expectNoOverflowWithin(note, `a far-weight note at ${state}`);
      const box = (await note.boundingBox())!;
      const buttons = await note.getByRole('button').all();
      expect(buttons, `two buttons at ${state}`).toHaveLength(2);
      const [fix, keep] = [(await buttons[0]!.boundingBox())!, (await buttons[1]!.boundingBox())!];
      expect(keep.y, `Keep under Fix at ${state}`).toBeGreaterThanOrEqual(fix.y + fix.height - 1);
      for (const b of [fix, keep]) {
        expect(b.height, `a note's button is 44px tall at ${state}`).toBeGreaterThanOrEqual(44);
        expect(b.x + b.width, `a note's button inside its note at ${state}`).toBeLessThanOrEqual(
          box.x + box.width + 0.5,
        );
      }
    }
  }

  // Still at 200% text: the bar's two pairs of buttons, and the width the app promises.
  await expectInsideBar(bar, 'Cancel and Save');
  await page.getByRole('button', { name: BUILDER_COPY.cancel, exact: true }).click();
  await expect(page.getByText(EDITOR_COPY.discardQuestion, { exact: true })).toBeVisible();
  await settleAnimations(page);
  await expectNoHorizontalOverflow(page, 'the discard question at 320px with 200% text');
  await expectInsideBar(page.locator('form div.sticky'), 'the discard question');
  await page.getByRole('button', { name: EDITOR_COPY.keepEditing, exact: true }).click();
  await expect(save).toBeVisible();
  await resizeTo(page, NARROW_VIEWPORT);
  await settleAnimations(page);
  await expectNoHorizontalOverflow(page, 'far-weight notes at 360px with 200% text');
});

test("the week's controls fit at 320px and at 200% text, with a form open too", async ({
  page,
}) => {
  const fixture = 'athlete-weekdays';
  await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
  const week = page.getByRole('region', { name: BUILDER_COPY.week, exact: true });
  const slot = week.getByRole('listitem').first();
  const name = slot.getByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) });
  // By position: ↑ ↓ ✕ are the slot's other three buttons while its label is closed.
  const controls = [1, 2, 3].map((n) => slot.getByRole('button').nth(n));

  await resizeTo(page, { width: 320, height: 640 });
  for (const doubled of [false, true]) {
    const state = `the week at 320px${doubled ? ' with 200% text' : ''}`;
    if (doubled) await doubleTextNow(page);
    await expectNoHorizontalOverflow(page, state);
    const column = (await week.boundingBox())!;
    const text = (await name.boundingBox())!;
    for (const control of controls) {
      const box = (await control.boundingBox())!;
      expect(box.width, `${state}: 44px wide`).toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);
      expect(box.x + box.width, `${state}: inside the column`).toBeLessThanOrEqual(
        column.x + column.width + 0.5,
      );
      // Beside the name at normal text; under it, and touching it, at 200%.
      if (doubled) expect(box.y, `${state}: under the name`).toBeCloseTo(text.y + text.height, 0);
      else expect(box.x, `${state}: beside the name`).toBeGreaterThanOrEqual(text.x + text.width);
    }
  }

  // Both small forms, still at 200%. Their buttons are held to the right, so a pair too wide spills
  // out on the left, where the page's own overflow check cannot see it.
  await name.click();
  await week.getByRole('button', { name: addOnLabel(1), exact: true }).click();
  await settleAnimations(page);
  await expectNoHorizontalOverflow(page, 'the week at 320px with 200% text and both forms open');
  const cancels = await week.getByRole('button', { name: BUILDER_COPY.cancel, exact: true }).all();
  expect(cancels, 'the label editor and the add form are open').toHaveLength(2);
  for (const cancel of cancels) {
    const spill = await cancel.evaluate((button) => {
      const form = button.parentElement!.parentElement!;
      const { borderLeftWidth, paddingLeft } = getComputedStyle(form);
      const inner =
        form.getBoundingClientRect().left + parseFloat(borderLeftWidth) + parseFloat(paddingLeft);
      return inner - button.getBoundingClientRect().left;
    });
    expect(spill, 'Cancel starts inside its form’s padding').toBeLessThanOrEqual(0.5);
  }
});

test('no word in the week’s rows breaks across lines at large text, "… removed" included', async ({
  page,
}) => {
  const fixture = 'athlete-weekdays';
  await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
  const week = page.getByRole('region', { name: BUILDER_COPY.week, exact: true });
  const [workout, saturday] = ['Conditioning', 6];
  const undo = week.getByRole('button', { name: undoLabel(workout, saturday), exact: true });
  await expect(async () => {
    const remove = week.getByRole('button', {
      name: removeFromLabel(workout, saturday),
      exact: true,
    });
    if (!(await undo.isVisible())) await remove.click({ timeout: 500 });
    await expect(undo).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  const removedRow = undo.locator('xpath=ancestor::li');
  await expect(removedRow).toContainText(removedRowText(workout));

  const expectWholeWords = async (state: string) => {
    await settleAnimations(page);
    await expectNoHorizontalOverflow(page, state);
    const words = await week.getByRole('listitem').evaluateAll((rows) =>
      rows.flatMap((row) => {
        const found: { word: string; lines: number }[] = [];
        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.parentElement!.closest('.sr-only')) continue;
          for (const match of node.textContent!.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            const tops = [...range.getClientRects()].map((rect) => Math.round(rect.top));
            found.push({ word: match[0], lines: new Set(tops).size });
          }
        }
        return found;
      }),
    );
    expect(
      words.map(({ word }) => word),
      `${state}: the rows were read`,
    ).toContain(workout);
    expect(
      words.filter(({ lines }) => lines !== 1),
      `${state}: no word is broken`,
    ).toEqual([]);
    const row = (await removedRow.boundingBox())!;
    const button = (await undo.boundingBox())!;
    expect(button.x + button.width, `${state}: Undo is inside its row`).toBeLessThanOrEqual(
      row.x + row.width,
    );
  };

  // Normal text: Undo beside the text, so the row is no taller than Undo.
  await resizeTo(page, NARROW_VIEWPORT);
  await expectWholeWords('the week at 360px');
  expect((await removedRow.boundingBox())!.height, 'no taller than Undo at 360px').toBeCloseTo(
    MIN_TAP_TARGET_PX,
    0,
  );
  // 200% zoom on a 390px and a 360px phone.
  for (const width of [195, 180]) {
    await resizeTo(page, { width, height: 2 * width });
    await expectWholeWords(`the week at ${width}px`);
  }
  await doubleTextNow(page);
  for (const width of [390, 360, 320]) {
    await resizeTo(page, { width, height: 780 });
    await expectWholeWords(`the week at ${width}px with 200% text`);
  }
});

test('the weights Put on asks about fit at 320px and at 200% text (chunk 9 plan P9)', async ({
  page,
}) => {
  // The preview route: the real action does not ask yet (R20 b), the preview's fake does.
  const fixture = 'athlete-weekdays';
  const view = PREVIEW_PROGRAM_VIEWS[fixture];
  await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
  await page.getByRole('button', { name: PUT_ON_COPY.open }).click();
  const form = page.getByRole('dialog', { name: putOnTitle(view.name) });
  const adult = view.candidates.find((c) => !c.on)!;
  await form.getByRole('checkbox', { name: adult.name, exact: true }).check();
  const monday = view.week[1].map(
    (slot) => view.workouts.find((w) => w.workoutPublicId === slot.workoutPublicId)!.name,
  );
  await form.getByRole('checkbox', { name: dayWorkoutsLabel(1, monday), exact: true }).check();
  await resizeTo(page, { width: 320, height: 640 });
  await form.getByRole('button', { name: startLabel(1, view.name), exact: true }).click();

  const dialog = page.getByRole('dialog', { name: WEIGHTS_CHECK_COPY.title });
  await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();
  const farRow = dialog
    .getByRole('heading', { level: 3, name: WEIGHTS_CHECK_COPY.farHeading })
    .locator('xpath=..')
    .getByRole('listitem')
    .first();
  const back = dialog.getByRole('button', { name: WEIGHTS_CHECK_COPY.goBack });
  const startWith = dialog.getByRole('button', { name: WEIGHTS_CHECK_COPY.startWith });
  await expect(farRow).toBeInViewport({ ratio: 1 });
  await expect(startWith).toBeInViewport({ ratio: 1 });
  await expectNoAxeViolations(page, 'the weight check');
  await expectTapTargets(page, 'the weight check at 320px');

  // The longest the data allows, which no fixture holds, written into the page: a 40-character name
  // with nowhere to break, a second athlete, a 60-character workout and fifteen weights.
  await farRow.evaluate((row) => {
    const lines = row.querySelectorAll('li');
    const line = lines[lines.length - 1]!;
    const long = line.cloneNode(true) as HTMLElement;
    long.textContent = `${'W'.repeat(40)}’s last, 100 kg (220.5 lb) on Dec 22`;
    line.after(long);
    row.querySelector('p')!.textContent =
      `${'Lower '.repeat(10).trim()} · ${'M'.repeat(40)}, 200 lb`;
    for (let n = 0; n < 14; n++) row.after(row.cloneNode(true));
  });
  for (const doubled of [false, true]) {
    const state = `the weight check at 320px${doubled ? ' with 200% text' : ''}`;
    if (doubled) await doubleTextNow(page);
    await expectNoOverflowWithin(dialog, state);
    // At the top, some of the first far weight shows, whatever the footer's height: at 200% text a
    // pinned footer covered every one of them while Start stayed in view.
    await dialog.getByRole('heading', { level: 2 }).focus();
    await farRow.evaluate((row) => {
      let scroller = row.parentElement!;
      while (getComputedStyle(scroller).overflowY !== 'auto') scroller = scroller.parentElement!;
      scroller.scrollTop = 0;
    });
    const seen = await farRow.evaluate((row) => {
      const box = row.getBoundingClientRect();
      const at = document.elementFromPoint(box.left + 4, box.top + 12);
      return !!at && row.contains(at);
    });
    expect(seen, `${state}: the first far weight is in view`).toBe(true);
    // Both buttons can be reached, stacked, each the footer's full width and 44px tall.
    await startWith.scrollIntoViewIfNeeded();
    const [b, s] = [(await back.boundingBox())!, (await startWith.boundingBox())!];
    expect(s.y, `${state}: Start under Go back`).toBeGreaterThanOrEqual(b.y + b.height);
    for (const box of [b, s]) {
      expect(box.height, `${state}: 44px`).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width, `${state}: the footer's padding`).toBe(320 - box.x);
    }
    // Last, once the layout has settled, that the sheet is the screen: everything above would also
    // hold inside a sheet wider than it.
    const sheet = (await dialog.boundingBox())!;
    expect([sheet.x, sheet.width], `${state}: the sheet is the screen`).toEqual([0, 320]);
  }
});

test('🔴 one point, tapped slowly again and again, never starts the program (chunk 9 plan P9)', async ({
  page,
}) => {
  // Past the double-tap grace, a second tap on Start landed on "Start with these weights".
  const fixture = 'athlete-weekdays';
  const view = PREVIEW_PROGRAM_VIEWS[fixture];
  await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
  await page.getByRole('button', { name: PUT_ON_COPY.open }).click();
  const form = page.getByRole('dialog', { name: putOnTitle(view.name) });
  const adult = view.candidates.find((c) => !c.on)!;
  await form.getByRole('checkbox', { name: adult.name, exact: true }).check();
  const monday = view.week[1].map(
    (slot) => view.workouts.find((w) => w.workoutPublicId === slot.workoutPublicId)!.name,
  );
  await form.getByRole('checkbox', { name: dayWorkoutsLabel(1, monday), exact: true }).check();
  const dialog = page.getByRole('dialog', { name: WEIGHTS_CHECK_COPY.title });
  const startWith = dialog.getByRole('button', { name: WEIGHTS_CHECK_COPY.startWith });
  const box = dialog.getByRole('checkbox', { name: WEIGHTS_CHECK_COPY.confirm });

  const opener = (await form
    .getByRole('button', { name: startLabel(1, view.name), exact: true })
    .boundingBox())!;
  const [x, y] = [opener.x + opener.width / 2, opener.y + opener.height / 2];
  await page.touchscreen.tap(x, y);
  await expect(dialog).toBeVisible();
  // The hazard is still there at this size: without the tick, this tap would start the program.
  const under = await startWith.evaluate(
    (el, at) => el.contains(document.elementFromPoint(...at)),
    [x, y] as [number, number],
  );
  expect(under, 'Start with these weights is under the tap that opened the list').toBe(true);
  for (let tap = 0; tap < 3; tap++) {
    await page.waitForTimeout(SURE_GRACE_MS + 100);
    await page.touchscreen.tap(x, y);
  }
  await expect(dialog).toBeVisible();
  await expect(startWith).toHaveAttribute('aria-disabled', 'true');

  // Nothing moves on a tick, an untick or a tap on the inactive Start: if it did, one point could
  // meet the box and then an active Start. Real taps, on the box's words, with the box itself still
  // below the fold: there the browser's own label tap scrolls it into view. A short screen's footer
  // scrolls with the list, so Start could arrive under the finger.
  const words = dialog.getByText(WEIGHTS_CHECK_COPY.confirm, { exact: true });
  for (const [width, height, doubled] of [
    [360, 430, false],
    [360, 780, true],
  ] as const) {
    const at = `${width}x${height}${doubled ? ', 200% text' : ''}`;
    await page.setViewportSize({ width, height });
    // The sheet's layout changes below 480px of height; `resizeTo` waits for the width alone.
    await page.waitForFunction((h) => window.visualViewport?.height === h, height);
    if (doubled) await doubleTextNow(page);
    const places = async () => [await box.boundingBox(), await startWith.boundingBox()];
    /** The places once the last resize has stopped moving them. */
    const settledPlaces = async () => {
      let last = await places();
      await expect
        .poll(async () => {
          const [was, now] = [JSON.stringify(last), await places()];
          last = now;
          return JSON.stringify(now) === was;
        })
        .toBe(true);
      return last;
    };
    await settledPlaces();
    // Scrolls the list until only the top 8px of the box's row show, and answers a point on it.
    const point = await box.evaluate((el) => {
      const row = el.closest('label')!;
      let scroller = row.parentElement!;
      while (!/auto|scroll/.test(getComputedStyle(scroller).overflowY))
        scroller = scroller.parentElement!;
      const { offsetLeft, offsetTop, height: seen } = window.visualViewport!;
      const bottom = Math.min(scroller.getBoundingClientRect().bottom, offsetTop + seen);
      scroller.scrollTop += row.getBoundingClientRect().top - (bottom - 8);
      const { left, top } = row.getBoundingClientRect();
      // A tap is placed in what is seen; the page under the sheet can be wider than that at 200%.
      return {
        x: left + 60 - offsetLeft,
        y: top + 5 - offsetTop,
        hidden: el.getBoundingClientRect().top >= bottom,
      };
    });
    expect(point.hidden, `${at}: the box is below the fold, its words are not`).toBe(true);
    const before = await settledPlaces();
    for (const checked of [true, false]) {
      await page.touchscreen.tap(point.x, point.y);
      await expect(box, at).toBeChecked({ checked });
      expect(await places(), `${at}, ticked: ${checked}`).toEqual(before);
    }
    await words.scrollIntoViewIfNeeded();
    await startWith.scrollIntoViewIfNeeded();
    const settled = await settledPlaces();
    const start = settled[1]!;
    // Start marks its own click: the slow taps above already brought up "tick the box", and an untick
    // brings it back, so the message says nothing about whether this tap landed.
    await startWith.evaluate((el, mark) => {
      el.addEventListener('click', () => el.setAttribute('data-tapped', mark), { once: true });
    }, at);
    await page.touchscreen.tap(start.x + start.width / 2, start.y + start.height / 2);
    await expect(startWith, `${at}: the tap landed on Start`).toHaveAttribute('data-tapped', at);
    await expect(
      dialog.getByRole('status').filter({ hasText: WEIGHTS_CHECK_COPY.tickFirst }),
    ).toHaveCount(1);
    expect(await places(), `${at}, a tap on the inactive Start`).toEqual(settled);
  }
});

test('all four pages pass axe at desktop width, with the rail', async ({ page }) => {
  const { workout, newWorkout } = await reachWorkouts(page);
  const program = await reachProgram(page);
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.goto(PROGRAMS_PATH);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(BUILDER_COPY.programs);
  await expectNoAxeViolations(page, 'Programs list, desktop');
  await page.goto(program);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(familyProgram.name);
  await expectNoAxeViolations(page, 'program page, desktop');
  await page.goto(workout);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EDITOR_COPY.editWorkout);
  await expectNoAxeViolations(page, 'workout editor, desktop');
  await page.goto(newWorkout);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EDITOR_COPY.newWorkout);
  await expectNoAxeViolations(page, 'new workout, desktop');
});

test('when two start together, the shared-targets line is in view with Start at 360×640', async ({
  page,
}, info) => {
  // A short phone: the line must sit with Start in the pinned footer, not below the fold of the
  // form, so a parent cannot tap Start without seeing it (UX P1-U1). Its own program, so the two
  // seeded athletes who are never archived are both candidates whatever else runs. Nothing is put on.
  await page.setViewportSize({ width: 360, height: 640 });
  const name = `E2E targets ${Date.now().toString(36)}${info.workerIndex}`;
  await page.goto(PROGRAMS_PATH);
  await page.getByRole('button', { name: BUILDER_COPY.createProgram }).click();
  await page.getByLabel(BUILDER_COPY.programName, { exact: true }).fill(name);
  await page.getByRole('button', { name: BUILDER_COPY.create, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await page.getByRole('button', { name: PUT_ON_COPY.open }).click();
  const dialog = page.getByRole('dialog', { name: putOnTitle(name) });
  await expect(dialog).toBeVisible();
  for (const athlete of [SEED_PROFILE_NAME, SEED_PROFILE_2_NAME]) {
    await dialog.getByRole('checkbox', { name: athlete, exact: true }).check();
  }
  await expect(dialog.getByText(sameTargetsText(name))).toBeInViewport();
});

for (const typed of [false, true])
  test(`opening a label in the week keeps its workout under the thumb when the one above ${typed ? 'is saved' : 'closes'}`, async ({
    page,
  }) => {
    const fixture = 'athlete-weekdays';
    await page.setViewportSize(NARROW_VIEWPORT);
    await page.goto(previewHref({ screen: 'program', fixture, failNext: false }));
    // An iPhone's Safari has no scroll anchoring to hide the jump, so neither does this.
    await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });
    const week = page.getByRole('region', { name: BUILDER_COPY.week, exact: true });
    const texts = week.getByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) });
    const above = texts.first();
    const tapped = texts.nth(5);
    const fieldUnder = (text: Locator) => text.locator('xpath=ancestor::li').getByRole('textbox');
    await expect(async () => {
      await above.click();
      await expect(fieldUnder(above)).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    // At the cap, so the label it leaves behind wraps and changes the height of the row above.
    const label = 'long label '.repeat(SLOT_LABEL_MAX).slice(0, SLOT_LABEL_MAX).trim();
    if (typed) await fieldUnder(above).fill(label);

    // Past the double-tap guard: this is a separate tap.
    await page.waitForTimeout(DOUBLE_TAP_MS);
    // High on the screen, so focusing the field under it needs no scroll of the browser's own.
    await tapped.evaluate((node) => window.scrollBy(0, node.getBoundingClientRect().top - 150));
    const before = (await tapped.boundingBox())!;
    const point = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
    await page.mouse.click(point.x, point.y);
    await expect(fieldUnder(above)).toHaveCount(0);
    await expect(fieldUnder(tapped)).toBeVisible();
    if (typed) await expect(above).toContainText(label);
    expect((await tapped.boundingBox())!.y, 'the tapped text stays put').toBeCloseTo(before.y, 0);
  });
