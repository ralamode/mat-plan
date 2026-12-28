import type { DayItem } from '@mat-plan/shared';

/** An item as the workout shows it, with its key there (`cardKeyOf`). */
export type ShownItem = { key: string; item: DayItem };

/**
 * Which box each card sits in, for this visit. A box is the element around a superset's cards. React
 * remounts a card whose parent changes, and a remounted card loses its typed number and its focus, so
 * a box outlives its superset: cards that were in one stay in it, drawn plain, once another phone has
 * taken the pair apart.
 *
 * `made` counts the boxes made so far. A box is named by it and never by its group: the builder
 * hands a freed group key to the next pair, whose box would then share a key with the kept one.
 */
export type SupersetBoxes = { of: ReadonlyMap<string, string>; made: number };

export const NO_BOXES: SupersetBoxes = { of: new Map(), made: 0 };

const groupOf = (shown: ShownItem | undefined) => shown?.item.superset?.group ?? null;

/**
 * The boxes for the page's latest items. **The data decides order and grouping; a box only follows
 * it:** one box holds neighbours that are all of one superset or all of none. A superset takes a box
 * one of its cards was already in, else a new one. Cards in no superset stay in the box they had
 * while it is free. A card that fits neither moves out, and is remounted.
 */
export function boxesAfter(before: SupersetBoxes, items: readonly ShownItem[]): SupersetBoxes {
  const runs: ShownItem[][] = [];
  items.forEach((shown, i) => {
    const above = items[i - 1];
    const joins =
      above !== undefined &&
      groupOf(above) === groupOf(shown) &&
      (groupOf(shown) !== null || before.of.get(above.key) === before.of.get(shown.key));
    if (joins) runs.at(-1)!.push(shown);
    else runs.push([shown]);
  });
  const of = new Map<string, string>();
  const used = new Set<string>();
  let made = before.made;
  for (const run of runs) {
    let box = run
      .map(({ key }) => before.of.get(key))
      .find((held) => held !== undefined && !used.has(held));
    if (box === undefined && groupOf(run[0]) !== null) box = `superset:${made++}`;
    if (box === undefined) continue;
    used.add(box);
    for (const { key } of run) of.set(key, box);
  }
  return { of, made };
}

/** The cards in the order shown, neighbours of one box together, every other card alone (`null`). */
export function runsOf(items: readonly ShownItem[], boxes: SupersetBoxes) {
  const runs: Array<{ box: string | null; cards: Array<ShownItem & { index: number }> }> = [];
  items.forEach((shown, index) => {
    const box = boxes.of.get(shown.key) ?? null;
    const last = runs.at(-1);
    if (box !== null && last?.box === box) last.cards.push({ ...shown, index });
    else runs.push({ box, cards: [{ ...shown, index }] });
  });
  return runs;
}
