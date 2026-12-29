import { expect, type Page } from '@playwright/test';
import { SURE_GRACE_MS } from '@mat-plan/shared';

import { previewHref } from '../app/design/program/preview-registry';
import {
  addItemsText,
  EDITOR_COPY,
  ITEM_PICKER_COPY,
  weightsToCheckText,
} from '../components/program-builder/builder-text';
import { expectDoubleText, setDoubleText, settleAnimations, TABLET_VIEWPORT } from './contexts';

/** The two items the preview's athletes have logged (`EDITOR_WEIGHTS`): each is in here twice. */
const ITEMS = ['DB bench press', 'Goblet squat'];
/** The buttons a second tap must not meet, by the start of their names. */
const NEVER_UNDER = new RegExp(
  `^(Keep|${EDITOR_COPY.remove}|${EDITOR_COPY.linkNext}|${EDITOR_COPY.unlinkNext}|Join supersets)`,
);
/** How far a second tap slips. */
const SLIP = 15;

/**
 * Asks about four far weights in the preview's editor, then answers them with Keep, one real tap at
 * a time, and after each checks what is under the finger once the page has come to rest: never a
 * Keep, a Remove or a superset link, wherever across the button the tap was. Then it taps the same point again, past
 * the grace, and the count does not change.
 *
 * `orders`: the note tapped each time, the first open one, the second or the last. `places`: where its Keep is
 * on screen when tapped, a fraction of the room above the save bar; they take turns.
 */
export async function expectKeepsStayApart(
  page: Page,
  {
    width,
    height,
    doubled,
    orders,
    places = [1, 0.5, 0],
  }: {
    width: number;
    height: number;
    /** The browser's text at 200%. */
    doubled: boolean;
    orders: readonly ('first' | 'second' | 'last')[];
    places?: readonly number[];
  },
): Promise<void> {
  // Set up at a tablet's size, where the item picker has room whatever the text size.
  await page.setViewportSize(TABLET_VIEWPORT);
  if (doubled) await setDoubleText(page);
  await page.goto(
    previewHref({ screen: 'workout-editor', fixture: 'heavy-a-draft', failNext: false }),
  );
  await page.getByRole('button', { name: ITEM_PICKER_COPY.open }).click();
  const picker = page.getByRole('dialog', { name: ITEM_PICKER_COPY.title });
  for (const item of ITEMS) {
    await picker.getByRole('searchbox').fill(item);
    await picker.getByRole('checkbox', { name: new RegExp(`^${item}\\s*,`) }).click();
  }
  await picker.getByRole('button', { name: addItemsText(ITEMS.length) }).click();
  await expect(picker).toBeHidden();
  for (const item of ITEMS) {
    const card = page.getByRole('group', { name: new RegExp(`${item}$`) }).last();
    await card.getByLabel(EDITOR_COPY.sets, { exact: true }).fill('3');
    await card.getByLabel(EDITOR_COPY.unit, { exact: true }).selectOption('lb');
  }
  await page.setViewportSize({ width, height });
  // The check reads the phone layout's own query, which a tablet's width is past.
  if (doubled && width <= 640) await expectDoubleText(page);
  await settleAnimations(page);

  const save = page.getByRole('button', { name: EDITOR_COPY.save, exact: true });
  const bar = page.locator('div.sticky', { has: save });
  const notes = page.getByRole('group', { name: /Check the number/ });
  let value = 200;
  for (const order of orders) {
    value += 1;
    for (const item of ITEMS) {
      for (const card of await page.getByRole('group', { name: new RegExp(`${item}$`) }).all()) {
        await card.getByLabel(/^Weight/).fill(String(value));
      }
    }
    // A Save within the grace of the last round's Keep is ignored.
    await page.waitForTimeout(SURE_GRACE_MS + 50);
    await save.click();
    await expect(notes).toHaveCount(4);
    await expect(notes.first()).toBeFocused();

    for (let left = 4; left > 0; left--) {
      const at = `${width}px, ${doubled ? 200 : 100}% text, ${order} note, ${left} open`;
      const note =
        order === 'last' ? notes.last() : notes.nth(order === 'second' && left > 1 ? 1 : 0);
      const keep = note.getByRole('button').last();
      const place = places[(4 - left) % places.length]!;
      await keep.evaluate(
        (el, [barEl, share]) => {
          const box = el.getBoundingClientRect();
          const room = (barEl as HTMLElement).getBoundingClientRect().top - box.height - 8;
          window.scrollBy(0, box.top - Math.max(4, room * (share as number)));
        },
        [await bar.elementHandle(), place] as const,
      );
      await page.waitForTimeout(SURE_GRACE_MS + 50);
      const box = (await keep.boundingBox())!;
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.touchscreen.tap(x, y);
      await expect(notes, at).toHaveCount(left - 1);
      const met = await page.evaluate(
        async ([xs, ys]) => {
          for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
          return xs!.flatMap((px) =>
            ys!.map((py) => document.elementFromPoint(px, py)?.closest('button')?.ariaLabel ?? ''),
          );
        },
        [
          [box.x + 12, x, box.x + box.width - 12],
          [y - SLIP, y, y + SLIP],
        ],
      );
      expect(
        met.filter((name) => NEVER_UNDER.test(name)),
        `under the finger at ${at}`,
      ).toEqual([]);
      if (left === 1) break;
      // The note after the one answered, else the first left.
      await expect(notes.nth(order === 'second' && left > 2 ? 1 : 0), at).toBeFocused();
      if (left === 4) {
        await page.waitForTimeout(SURE_GRACE_MS + 50);
        await page.touchscreen.tap(x, y);
        await expect(notes, `a second tap at ${at}`).toHaveCount(left - 1);
        await expect(page.getByText(weightsToCheckText(left - 1), { exact: true })).toBeVisible();
      }
    }
  }
}

/**
 * Taps "Fix the number" in the preview's editor, then the same point again, fast and past the grace:
 * the cursor stays in the weight field, which stays in view above the save bar. `shares` are how far
 * across Fix the tap is: Fix is full width, and beside the weight there can be a unit.
 */
export async function expectFixKeepsCursor(
  page: Page,
  {
    width,
    height,
    doubled,
    places,
    shares = [0.25, 0.5, 0.75],
  }: {
    width: number;
    height: number;
    doubled: boolean;
    /** Where Fix is on screen when tapped, a fraction of the room above the save bar. */
    places: readonly number[];
    shares?: readonly number[];
  },
): Promise<void> {
  await page.setViewportSize({ width, height });
  if (doubled) await setDoubleText(page);
  for (const place of places) {
    for (const share of shares) {
      const at = `${width}px, ${doubled ? 200 : 100}% text, Fix at ${place} down, ${share} across`;
      await page.goto(
        previewHref({ screen: 'workout-editor', fixture: 'heavy-a-draft', failNext: false }),
      );
      if (doubled) await expectDoubleText(page);
      const card = page.getByRole('group', { name: new RegExp(`${ITEMS[1]}$`) });
      const weight = card.getByLabel(/^Weight/);
      await weight.fill('200');
      const save = page.getByRole('button', { name: EDITOR_COPY.save, exact: true });
      const bar = page.locator('div.sticky', { has: save });
      await save.click();
      const note = page.getByRole('group', { name: /Check the number/ });
      await expect(note).toBeFocused();
      const fix = note.getByRole('button').first();
      await settleAnimations(page);
      await fix.evaluate(
        (el, [barEl, down]) => {
          const box = el.getBoundingClientRect();
          const room = (barEl as HTMLElement).getBoundingClientRect().top - box.height - 8;
          window.scrollBy(0, box.top - Math.max(4, room * (down as number)));
        },
        [await bar.elementHandle(), place] as const,
      );
      await page.waitForTimeout(SURE_GRACE_MS + 50);
      const box = (await fix.boundingBox())!;
      const [x, y] = [box.x + box.width * share, box.y + box.height / 2];
      await page.touchscreen.tap(x, y);
      await expect(fix, at).toHaveCount(0);
      await expect(weight, at).toBeFocused();
      const [field, barBox] = [(await weight.boundingBox())!, (await bar.boundingBox())!];
      expect(field.y, `the weight field is on screen: ${at}`).toBeGreaterThanOrEqual(0);
      expect(field.y + field.height, `the weight field clears the bar: ${at}`).toBeLessThanOrEqual(
        barBox.y,
      );
      for (const wait of [200, SURE_GRACE_MS + 50]) {
        await page.waitForTimeout(wait);
        await page.touchscreen.tap(x, y);
        // A frame for a wrong target to take focus, or the check would pass before it does.
        await page.evaluate(() => new Promise(requestAnimationFrame));
        await expect(weight, `tapped again ${wait}ms later: ${at}`).toBeFocused();
      }
    }
  }
}
