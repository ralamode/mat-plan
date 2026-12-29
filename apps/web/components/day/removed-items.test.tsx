// @vitest-environment jsdom
import { yesterdayEditedAfterLogging } from '@mat-plan/shared/program/fixtures';
import type { DayItem, DayPlan } from '@mat-plan/shared';
import { act, cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';

import { DAY_COPY } from './day-copy';
import { headingRow, isTick, makeMount, press, workout } from './day-test-utils';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(cleanup);

const { mount, mountHeld } = makeMount(createFakeDayActions);

/**
 * One movement removed from a workout twice in a day: logged, removed, added back, logged, removed.
 * The day read lists it as two items that differ only in their logged rows (`day-shapes.ts`,
 * "one per removed prescription"); that the writers and the read make this day is proven on a real
 * database by `packages/db/scripts/verify/day-plan.ts` ("two removed prescriptions of one movement
 * are two items"). The shared fixtures key an item by its movement, so they cannot hold it.
 */
const WORKOUT = 'Heavy A';
const NAME = 'Pull-up';
const itemsOf = (plan: DayPlan) => plan.workouts.find((w) => w.name === WORKOUT)!.items;
const removedIn = (plan: DayPlan) => itemsOf(plan).filter((i) => i.name === NAME);

function removedTwice(): DayPlan {
  const plan = structuredClone(yesterdayEditedAfterLogging);
  const [first] = removedIn(plan) as [DayItem];
  const second = structuredClone(first);
  second.rows = second.rows.slice(0, 1);
  const { logged } = second.rows[0]!;
  logged!.entryPublicId = '01936b2e-0000-7000-8000-0000000000f2';
  logged!.values.reps = first.rows[0]!.logged!.values.reps! + 11;
  itemsOf(plan).push(second);
  return plan;
}

/** The two cards, in the page's order. */
const cards = () =>
  within(workout(WORKOUT))
    .getAllByRole('heading', { level: 4, name: NAME })
    .map((heading) => heading.closest('li')!);
const ticks = (el: HTMLElement) => within(el).getAllByRole('button', { name: isTick });
const pressed = (el: HTMLElement) => ticks(el).map((t) => t.getAttribute('aria-pressed'));
/** What the page answers next: `edit` over the two items' rows, an item with none left out. */
async function refreshed(
  control: ReturnType<typeof mount>,
  edit: (first: DayItem, second: DayItem) => void,
) {
  const next = removedTwice();
  const [first, second] = removedIn(next) as [DayItem, DayItem];
  edit(first, second);
  const heavyA = next.workouts.find((w) => w.name === WORKOUT)!;
  heavyA.items = heavyA.items.filter((i) => i.name !== NAME || i.rows.length > 0);
  await act(async () => control.setPlan(next));
}

describe('one movement removed from a workout twice in a day', () => {
  const plan = removedTwice();
  const [first, second] = removedIn(plan) as [DayItem, DayItem];
  const repsOf = (i: DayItem) => String(i.rows[0]!.logged!.values.reps);
  const entryOf = (i: DayItem, row: number) => i.rows[row]!.logged!.entryPublicId;

  it('the day opens, with both items and each one’s own logged sets', () => {
    mount(plan);
    const [one, two] = cards();
    expect(cards()).toHaveLength(2);
    expect(first.rows.length).toBeGreaterThan(1);
    expect([pressed(one!), pressed(two!)]).toEqual([first.rows.map(() => 'true'), ['true']]);
    expect(within(one!).getAllByText(repsOf(first)).length).toBeGreaterThan(0);
    expect(within(one!).queryByText(repsOf(second))).toBeNull();
    expect(within(two!).getByText(repsOf(second))).toBeTruthy();
    expect(within(two!).queryByText(repsOf(first))).toBeNull();
    expect(screen.getAllByText(DAY_COPY.removed)).toHaveLength(2);
  });

  it('the first’s earliest set un-ticked and gone from the page: its card stays, and that set ticks back', async () => {
    const control = mount(plan);
    const [one, two] = cards();
    await press(ticks(one!)[0]!);
    expect([pressed(one!)[0], pressed(two!)[0]]).toEqual(['false', 'true']);
    await refreshed(control, (a) => void a.rows.shift());
    expect(cards()).toEqual([one, two]);
    expect([pressed(one!)[0], pressed(two!)[0]]).toEqual(['false', 'true']);
    await press(ticks(one!)[0]!);
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.retickRow.mock.calls[0]![0].entryPublicId).toBe(entryOf(first, 0));
    expect(control.actions.logRow).not.toHaveBeenCalled();
  });

  it('every set of the first un-ticked, so the page drops it: both cards stay in place, and it ticks back', async () => {
    const control = mount(plan);
    const [one, two] = cards();
    for (const t of ticks(one!)) await press(t);
    await refreshed(control, (a) => void (a.rows = []));
    // In the order first seen: the other's ✓ never slides to where the last tap was.
    expect(cards()).toEqual([one, two]);
    expect(pressed(one!)).toEqual(first.rows.map(() => 'false'));
    expect(pressed(two!)).toEqual(['true']);
    await press(ticks(one!)[0]!);
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.retickRow.mock.calls[0]![0].entryPublicId).toBe(entryOf(first, 0));
    // Ticked back: the page lists the first again, on the card it had.
    await refreshed(control, (a) => void (a.rows = a.rows.slice(0, 1)));
    expect(cards()).toEqual([one, two]);
    expect(pressed(one!)[0]).toBe('true');
  });

  it('the page lists the two the other way round (the first’s earliest set un-ticked): neither moves', async () => {
    const control = mount(plan);
    const [one, two] = cards();
    const next = removedTwice();
    const [a, b] = removedIn(next) as [DayItem, DayItem];
    a.rows.shift();
    const heavyA = next.workouts.find((w) => w.name === WORKOUT)!;
    heavyA.items = [...heavyA.items.filter((i) => i !== a && i !== b), b, a];
    await act(async () => control.setPlan(next));
    expect(cards()).toEqual([one, two]);
  });

  it('both items’ rows listed as one (their prescriptions purged): one card, no leftover', async () => {
    const control = mount(plan);
    const [one] = cards();
    // Renumbered, so each row shows: the read keeps both set 1s, and a set table shows one per number.
    await refreshed(control, (a, b) => {
      a.rows.push({ ...b.rows[0]!, set: a.rows.length + 1 });
      b.rows = [];
    });
    expect(cards()).toEqual([one]);
    expect(pressed(one!)).toEqual([...first.rows, 0].map(() => 'true'));
    // The second's set gone from the page: it was the one card's, so no card of its own comes back.
    await refreshed(control, (_, b) => void (b.rows = []));
    expect(cards()).toEqual([one]);
  });

  it('each card reports its own failed saves: a set 1 refused on both counts twice', async () => {
    const { control, hold } = mountHeld(plan);
    for (const el of cards()) await press(ticks(el)[0]!);
    hold.refuse = 'retry';
    for (const el of cards()) await press(ticks(el)[0]!);
    expect(control.actions.retickRow).toHaveBeenCalledTimes(2);
    expect(within(headingRow(WORKOUT)).getByText(DAY_COPY.notSaved(2))).toBeTruthy();
  });
});

describe('one movement removed once, on two phones', () => {
  it('a set another phone ticks back joins its card: un-ticked again, it leaves no second card', async () => {
    const start = structuredClone(yesterdayEditedAfterLogging);
    removedIn(start)[0]!.rows.splice(1);
    const phone = mount(start);
    /** The page lists only these of the item's sets. */
    const list = async (...sets: number[]) => {
      const next = structuredClone(yesterdayEditedAfterLogging);
      const [pull] = removedIn(next) as [DayItem];
      pull.rows = pull.rows.filter((row) => sets.includes(row.set));
      await act(async () => phone.setPlan(next));
    };
    await list(2);
    await list(1, 2);
    expect(cards()).toHaveLength(1);
    await list(1);
    expect(cards()).toHaveLength(1);
  });
});
