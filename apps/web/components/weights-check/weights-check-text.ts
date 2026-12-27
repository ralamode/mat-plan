import type { Unit } from '@mat-plan/shared';
import { quantityText } from '@mat-plan/shared/values';

import { shortDate } from '@/lib/entries/last-time';
import { formatList, plural } from '@/lib/i18n/plural';

/**
 * **The words of a weight check** (chunk 9 plan P9 and P10): what Put on's and Restore's lists both
 * say, and the builder's far-weight note where it says the same. In no lane's directory, since
 * Settings and the program builder may not import each other's files (`test/lane-imports.test.ts`),
 * and zod-free, since Settings loads no zod (`test/client-routes-are-zod-free.test.ts`):
 * `zod-free.test.ts` here holds it. `builder-text.ts` re-exports these for the builder's own screens.
 */

/** A number and its unit, never split across two lines: "200\u00a0lb" (the editor's `quantityText`). */
export const unbrokenQuantity = (value: number, unit: Unit) =>
  quantityText(value, unit).replace(' ', '\u00a0');

/**
 * One athlete's line: "Athlete One’s last, 25 lb on Dec 22". In another unit, their weight first
 * and the prescribed unit's in brackets: "10 kg (22 lb)". The machine converts only to show; it
 * never changes the number typed.
 */
export function farLastText(
  athlete: {
    name: string;
    last: { value: number; unit: Unit; day: string; inTargetUnit?: number };
  },
  targetUnit: Unit,
  today: string,
): string {
  const { last } = athlete;
  const converted =
    last.inTargetUnit !== undefined && last.unit !== targetUnit
      ? ` (${unbrokenQuantity(last.inTargetUnit, targetUnit)})`
      : '';
  return `${athlete.name}’s last, ${unbrokenQuantity(last.value, last.unit)}${converted} on ${shortDate(today, last.day)}`;
}

/** The weight check before anyone starts (chunk 9 plan P9): its title, headings and buttons. */
export const WEIGHTS_CHECK_COPY = {
  title: 'Check these weights',
  /** Said, and shown first, when a second answer differs from what was kept. */
  changedSince: 'The weights changed. Check them again.',
  /** Beside a weight that is new or different since the last list. */
  changed: 'Changed',
  farHeading: 'Far above their last',
  noneHeading: 'Nothing to compare with yet',
  noneIntro: 'There is no logged weight to compare. Is each number right for them?',
  noneFar: 'No logged weights to compare these with. Check each number yourself.',
  toChange:
    'To change a weight, close this and open its workout. What you picked here is kept. Everyone on the program gets the new number.',
  /** The tick box after the list: "tick", since "check" here means reading the weights. */
  confirm: 'I’ve checked these weights',
  /** In the footer, always, ticked or not: it must never appear or go, which would move the buttons. */
  tickFirst: 'To start, tick the box under the list.',
  goBack: 'Go back',
  startWith: 'Start with these weights',
  tooMany: 'Too many weights to start at once. Go back and pick fewer athletes.',
} as const;

/** "Lower A · Bench press": which workout to open to change it. */
export const itemInWorkoutText = (workout: string, item: string) => `${workout} · ${item}`;

/** "Bench press, 200 lb", the number and its unit never split. */
export const itemWeightText = (item: string, value: number, unit: Unit) =>
  `${item}, ${unbrokenQuantity(value, unit)}`;

/** Under "Nothing to compare with yet" when every weight there names the same athletes. */
export const noneForAllText = (names: readonly string[]) =>
  plural(names.length, {
    one: `${formatList(names)} has no logged weight to compare. Is each number right for them?`,
    other: `${formatList(names)} have no logged weight to compare. Is each number right for them?`,
  });

/**
 * The line above "Start with these weights": how many weights are far, over whose last, and how
 * many have nothing to compare with. A second athlete is a count, never a list: the names are in
 * the body, and this line stays in view.
 */
export function weightsSummaryText(farAthletes: readonly string[], far: number, none: number) {
  if (!far) return WEIGHTS_CHECK_COPY.noneFar;
  const whose =
    farAthletes.length === 1
      ? `${farAthletes[0]}’s last`
      : `what ${farAthletes.length} athletes last lifted`;
  const farText = plural(far, {
    one: `1 weight is far above ${whose}.`,
    other: `${far} weights are far above ${whose}.`,
  });
  if (!none) return farText;
  const noneText = plural(none, {
    one: '1 has nothing to compare with.',
    other: `${none} have nothing to compare with.`,
  });
  return `${farText} ${noneText}`;
}
