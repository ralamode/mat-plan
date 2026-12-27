import { expect, test, type Locator } from '@playwright/test';

import { previewHref } from '../app/design/program/preview-registry';
import { EDITOR_COPY } from '../components/program-builder/builder-text';
import {
  doubleTextNow,
  expectDoubleText,
  expectHydrated,
  expectNoHorizontalOverflow,
  NARROW_VIEWPORT,
  setDoubleText,
  settleAnimations,
  SMALLEST_VIEWPORT,
} from './contexts';

/**
 * The workout editor's number fields at large text (`item-card.tsx`): a typed weight shows whole,
 * and linking two exercises leaves the fields where they are. On the preview route, so nothing is
 * saved. Named `*.a11y.spec.ts` for the `a11y` project.
 */
const EDITOR = previewHref({
  screen: 'workout-editor',
  fixture: 'heavy-a-draft',
  failNext: false,
});

/** The widest weight a card is likely to hold: a loaded barbell in half pounds. */
const WIDE_WEIGHT = '1002.5';

/** What Chromium keeps for a select's own arrow, inside its padding, at any text size (measured). */
const SELECT_ARROW_PX = 17;

/**
 * Each field of a card's grid: where it is, and its room for text against its text's width. The room
 * is taken from the box, not `clientWidth`, which in Chromium leaves an input's padding out and a
 * select's in.
 */
const fieldBoxes = (card: Locator) =>
  card
    .locator('.grid')
    .locator('input, select')
    .evaluateAll(
      (fields, arrow) =>
        (fields as (HTMLInputElement | HTMLSelectElement)[]).map((field) => {
          const style = getComputedStyle(field);
          const context = document.createElement('canvas').getContext('2d')!;
          context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          const text =
            field instanceof HTMLSelectElement ? field.selectedOptions[0]!.text : field.value;
          const { x, y, width } = field.getBoundingClientRect();
          const { paddingLeft, paddingRight, borderLeftWidth, borderRightWidth } = style;
          const room = [paddingLeft, paddingRight, borderLeftWidth, borderRightWidth].reduce(
            (left, side) => left - parseFloat(side),
            field instanceof HTMLSelectElement ? width - arrow : width,
          );
          return { text, x, y, width, room, needs: context.measureText(text).width };
        }),
      SELECT_ARROW_PX,
    );

test('a weight shows whole in the workout editor at 320px, at normal text and at 200%', async ({
  page,
}) => {
  await page.setViewportSize(SMALLEST_VIEWPORT);
  await page.goto(EDITOR);
  await expectHydrated(page);
  const card = page.getByRole('group', { name: /DB bench press$/ });
  await card.getByLabel(/^Weight/).fill(WIDE_WEIGHT);
  await card.getByLabel(EDITOR_COPY.unit, { exact: true }).selectOption('kg');

  // The grid turns at 16rem: 256px at normal text, between these pages' 258px and 248px grids. Real
  // phones reach it by enlarged text, so 200% comes last (it stays on).
  for (const { width, doubled, columns } of [
    { width: NARROW_VIEWPORT.width, doubled: false, columns: 2 },
    { width: SMALLEST_VIEWPORT.width, doubled: false, columns: 2 },
    { width: 300, doubled: false, columns: 2 },
    { width: 290, doubled: false, columns: 1 },
    { width: NARROW_VIEWPORT.width, doubled: true, columns: 1 },
    { width: SMALLEST_VIEWPORT.width, doubled: true, columns: 1 },
  ]) {
    const state = `${width}px${doubled ? ' with 200% text' : ''}`;
    await page.setViewportSize({ ...SMALLEST_VIEWPORT, width });
    if (doubled) await doubleTextNow(page);
    await settleAnimations(page);
    const boxes = await fieldBoxes(card);
    expect(
      boxes.map((box) => box.text),
      `${state}: sets, reps, weight, unit`,
    ).toHaveLength(4);
    expect(boxes[2]!.text, `${state}: the weight`).toBe(WIDE_WEIGHT);
    for (const box of boxes) {
      expect(box.room, `${state}: "${box.text}" shows whole`).toBeGreaterThanOrEqual(box.needs);
    }
    expect(new Set(boxes.map((box) => Math.round(box.x))).size, `${state}: columns`).toBe(columns);
    expect(new Set(boxes.map((box) => Math.round(box.y))).size, `${state}: rows`).toBe(4 / columns);
    await expectNoHorizontalOverflow(page, `the workout editor at ${state}`);
  }
});

test('a refusal sits under its own field one to a row, and after the fields two to a row', async ({
  page,
}) => {
  await page.setViewportSize(NARROW_VIEWPORT);
  await page.goto(EDITOR);
  await expectHydrated(page);
  const card = page.getByRole('listitem').filter({
    has: page.getByRole('group', { name: /DB bench press$/ }),
  });
  const sets = card.getByLabel(EDITOR_COPY.sets, { exact: true });
  await sets.fill('');
  await page.getByRole('button', { name: EDITOR_COPY.save, exact: true }).click();
  await expect(sets).toBeFocused();
  const refusal = card.locator(`#${await sets.getAttribute('aria-describedby')}`);
  await expect(refusal).toBeVisible();

  for (const doubled of [false, true]) {
    const state = `360px${doubled ? ' with 200% text' : ''}`;
    if (doubled) await doubleTextNow(page);
    await settleAnimations(page);
    const fields = await fieldBoxes(card);
    const columns = new Set(fields.map((box) => Math.round(box.x))).size;
    expect(columns, `${state}: columns`).toBe(doubled ? 1 : 2);
    const [setsBox, said] = [(await sets.boundingBox())!, (await refusal.boundingBox())!];
    if (doubled) {
      // The grid's own gap, no more. Measured on main before this: 472px below Sets, under the bar.
      const gap = await card
        .locator('.grid')
        .evaluate((grid) => parseFloat(getComputedStyle(grid).rowGap));
      expect(
        said.y - (setsBox.y + setsBox.height),
        `${state}: right under Sets`,
      ).toBeLessThanOrEqual(gap + 0.5);
      expect(said.y + said.height, `${state}: above Reps`).toBeLessThanOrEqual(fields[1]!.y);
    } else {
      const lowest = Math.max(
        ...(await card
          .locator('.grid')
          .locator('input, select')
          .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().bottom))),
      );
      expect(said.y, `${state}: after every field`).toBeGreaterThanOrEqual(lowest);
    }
  }
});

test('linking or unlinking two exercises keeps the card’s fields in place at 200% text', async ({
  page,
}) => {
  await page.setViewportSize(SMALLEST_VIEWPORT);
  await setDoubleText(page);
  await page.goto(EDITOR);
  await expectHydrated(page);
  await expectDoubleText(page);
  const card = page.getByRole('listitem').filter({
    has: page.getByRole('group', { name: /DB bench press$/ }),
  });
  const across = async () => {
    await settleAnimations(page);
    return (await fieldBoxes(card)).map(({ x, width }) => ({ x, width }));
  };
  const border = () => card.evaluate((el) => getComputedStyle(el).borderLeftWidth);

  // The fixture's first two exercises are linked. One tap shows both states: a second one would fall
  // within the editor's double-tap guard.
  const linked = await across();
  expect(linked, 'sets, reps, weight, unit').toHaveLength(4);
  expect(await border(), 'linked: the superset’s rule').toBe('4px');
  await card.getByRole('button', { name: new RegExp(`^${EDITOR_COPY.unlinkNext}`) }).click();
  await expect.poll(border, 'unlinked: a plain border').toBe('1px');
  expect(await across(), 'the fields are where they were').toEqual(linked);
});
