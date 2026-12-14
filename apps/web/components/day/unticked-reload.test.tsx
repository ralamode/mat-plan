// @vitest-environment jsdom
import { ROW_REFUSAL, type DayItem, type DayPlan } from '@mat-plan/shared';
import {
  PENDING_DAY_PLAN_FIXTURES,
  pendingDaySeed,
} from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';

import { DAY_COPY, refusalCopy } from './day-copy';
import { card, headingRow, makeMount, press } from './day-test-utils';
import { placeholderOf, spokenValues, unitSpoken } from './row-values';

/**
 * L5 across a reload (Beta 1 spec L5; chunk 3a plan § L1-1): a set the read lists as `unticked`
 * opens with the numbers it held, and a ✓ with nothing changed sends exactly those numbers, as a
 * new ✓ (no re-tick token survives a reload). The one exception (#962 E2): a held load in a unit
 * the item no longer has is left out, its field shows the prescription, and the ✓ stores that.
 */

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const { mount } = makeMount(createFakeDayActions);

afterEach(() => {
  cleanup();
  refresh.mockReset();
});

type Name = 'unticked-set' | 'unticked-yesterday';

/** The fixture's one un-ticked set, as the screen finds it. */
const CASES = {
  'unticked-set': { workout: 'Morning habits', item: 'Neck bridge' },
  'unticked-yesterday': { workout: 'Heavy A', item: 'DB bench press' },
} as const;

function fixture(name: Name, change?: (item: DayItem) => void): DayPlan {
  const plan = structuredClone(PENDING_DAY_PLAN_FIXTURES[name]) as DayPlan;
  const { workout, item } = CASES[name];
  const found = plan.workouts.find((w) => w.name === workout)!.items.find((i) => i.name === item)!;
  change?.(found);
  return plan;
}

const itemOf = (plan: DayPlan, name: Name) =>
  plan.workouts
    .find((w) => w.name === CASES[name].workout)!
    .items.find((i) => i.name === CASES[name].item)!;

const SET_1 = (name: Name) => DAY_COPY.setLabel(CASES[name].item, 1);
const set1 = (name: Name) => card(CASES[name].workout, CASES[name].item);
const fieldOf = (name: Name, spoken: string) =>
  within(set1(name)).getByRole<HTMLInputElement>('textbox', {
    name: DAY_COPY.fieldLabel(SET_1(name), spoken),
  });
const tickOf = (name: Name) =>
  within(set1(name)).getByRole('button', { name: DAY_COPY.logLabel(SET_1(name)) });

/** The screen over the fake, seeded with the fixture's facts (its hidden entry among them). */
function open(name: Name, plan: DayPlan = fixture(name)) {
  return mount(plan, { seed: pendingDaySeed(name) });
}

describe('an un-ticked set after a reload (L5)', () => {
  it('today: the field holds the held seconds, and an untouched ✓ sends exactly them', async () => {
    const plan = fixture('unticked-set');
    const held = itemOf(plan, 'unticked-set').rows[0]!.unticked!.values;
    const control = open('unticked-set', plan);
    expect(fieldOf('unticked-set', unitSpoken('sec')).value).toBe('30');

    await press(tickOf('unticked-set'));
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(control.actions.logRow.mock.calls[0]![0].values).toEqual(held);
    // A new ✓: nothing survives a reload to re-tick with.
    expect(control.actions.retickRow).not.toHaveBeenCalled();
  });

  it('yesterday: the load and the reps hold their numbers, and an untouched ✓ sends exactly them', async () => {
    const plan = fixture('unticked-yesterday');
    const held = itemOf(plan, 'unticked-yesterday').rows[0]!.unticked!.values;
    const control = open('unticked-yesterday', plan);
    expect(fieldOf('unticked-yesterday', unitSpoken('lb')).value).toBe('25');
    expect(fieldOf('unticked-yesterday', DAY_COPY.reps.toLowerCase()).value).toBe('8');

    await press(tickOf('unticked-yesterday'));
    expect(control.actions.logRow.mock.calls[0]![0].values).toEqual(held);
  });

  it('holds what the set held, not the prescription: a held 25 s goes out as 25 s (control)', async () => {
    const plan = fixture('unticked-set', (item) => {
      item.rows[0]!.unticked!.values = {
        quantities: [{ slot: 'primary', unit: 'sec', value: 25 }],
      };
    });
    const control = open('unticked-set', plan);
    expect(fieldOf('unticked-set', unitSpoken('sec')).value).toBe('25');
    await press(tickOf('unticked-set'));
    expect(control.actions.logRow.mock.calls[0]![0].values).toEqual({
      quantities: [{ slot: 'primary', unit: 'sec', value: 25 }],
    });
  });

  it('a number typed over a held one is what the ✓ sends', async () => {
    const control = open('unticked-yesterday');
    fireEvent.change(fieldOf('unticked-yesterday', DAY_COPY.reps.toLowerCase()), {
      target: { value: '6' },
    });
    await press(tickOf('unticked-yesterday'));
    expect(control.actions.logRow.mock.calls[0]![0].values).toEqual({
      reps: 6,
      quantities: [{ slot: 'primary', unit: 'lb', value: 25 }],
    });
  });

  // Moved from packages/shared/src/program/owed.test.ts (#962 E2, E13).
  it('a held load in a unit the item no longer has is left out: its field shows the prescription, and the ✓ stores that', async () => {
    const plan = fixture('unticked-yesterday', (item) => {
      // The prescription moved to kg after the un-tick; the set still holds 25 lb.
      item.unit = 'kg';
      item.target = { ...item.target, quantities: [{ slot: 'primary', unit: 'kg', value: 12.5 }] };
    });
    const item = itemOf(plan, 'unticked-yesterday');
    const control = open('unticked-yesterday', plan);
    const load = fieldOf('unticked-yesterday', unitSpoken('kg'));
    // The held 25 is never shown in a kg field as if it would be stored.
    expect(load.value).toBe('');
    expect(load.placeholder).toBe(placeholderOf(item, 'quantity'));
    expect(fieldOf('unticked-yesterday', DAY_COPY.reps.toLowerCase()).value).toBe('8');
    expect(screen.queryByDisplayValue('25')).toBeNull();
    // The dropped load is named, never offered back: the ✓ will store the prescription's (UX P1-1).
    const line = DAY_COPY.otherUnit(unitSpoken('lb'), unitSpoken('kg'), {
      noun: DAY_COPY.otherUnitNoun.load,
      unticked: {
        was: spokenValues({ quantities: [{ slot: 'primary', unit: 'lb', value: 25 }] }),
        canPutBack: false,
        logs: spokenValues({ quantities: [{ slot: 'primary', unit: 'kg', value: 12.5 }] }),
      },
    });
    const lineId = within(set1('unticked-yesterday')).getByText(line).id;
    expect(lineId).not.toBe('');
    // The field and the ✓ point at it, so a screen reader hears why the load is not 25.
    expect(load.getAttribute('aria-describedby')?.split(' ')).toContain(lineId);
    expect(tickOf('unticked-yesterday').getAttribute('aria-describedby')?.split(' ')).toContain(
      lineId,
    );
    expect(line).not.toMatch(/put it back/);
    // It says what the ✓ stores (lane/day-page/held-unit-after-reload)…
    expect(line).toMatch(/Tap ✓ to log 12\.5 kilograms\.$/);

    await press(tickOf('unticked-yesterday'));
    // No quantity: the writer fills the prescription's, in kg.
    expect(control.actions.logRow.mock.calls[0]![0].values).toEqual({ reps: 8, quantities: [] });
  });

  it('a load typed in the new unit turns “Tap ✓ to log 12.5 kilograms” into “what you typed”, which is what goes', async () => {
    const plan = fixture('unticked-yesterday', (item) => {
      item.unit = 'kg';
      item.target = { ...item.target, quantities: [{ slot: 'primary', unit: 'kg', value: 12.5 }] };
    });
    const control = open('unticked-yesterday', plan);
    const was = spokenValues({ quantities: [{ slot: 'primary', unit: 'lb', value: 25 }] });
    const line = (logs: string) =>
      DAY_COPY.otherUnit(unitSpoken('lb'), unitSpoken('kg'), {
        noun: DAY_COPY.otherUnitNoun.load,
        unticked: { was, canPutBack: false, logs },
      });
    const logs = spokenValues({ quantities: [{ slot: 'primary', unit: 'kg', value: 12.5 }] });
    expect(within(set1('unticked-yesterday')).getByText(line(logs))).toBeTruthy();

    fireEvent.change(fieldOf('unticked-yesterday', unitSpoken('kg')), { target: { value: '11' } });
    expect(within(set1('unticked-yesterday')).queryByText(line(logs))).toBeNull();
    // Replaced, not removed, so the rows below do not move under a thumb.
    expect(within(set1('unticked-yesterday')).getByText(line(DAY_COPY.typedLoad))).toBeTruthy();
    await press(tickOf('unticked-yesterday'));
    expect(control.actions.logRow.mock.calls[0]![0].values).toEqual({
      reps: 8,
      quantities: [{ slot: 'primary', unit: 'kg', value: 11 }],
    });
  });

  it('🔴 a held load is cleared when the item’s unit changes after the page opened (UX P1-2)', async () => {
    const control = open('unticked-yesterday');
    expect(fieldOf('unticked-yesterday', unitSpoken('lb')).value).toBe('25');
    // Another phone moves the prescription to kg; the page's data refreshes under the open row.
    const next = structuredClone(control.plan);
    const item = itemOf(next, 'unticked-yesterday');
    item.unit = 'kg';
    item.target = { ...item.target, quantities: [{ slot: 'primary', unit: 'kg', value: 12.5 }] };
    act(() => control.setPlan(next));
    // 25 typed for pounds must never go out as 25 kg.
    expect(fieldOf('unticked-yesterday', unitSpoken('kg')).value).toBe('');
    await press(tickOf('unticked-yesterday'));
    expect(control.actions.logRow.mock.calls[0]![0].values).toEqual({ reps: 8, quantities: [] });
  });

  it('a refused ✓ keeps the held numbers and the other-unit line, and the retry reuses its clientId', async () => {
    const plan = fixture('unticked-yesterday', (item) => {
      item.unit = 'kg';
      item.target = { ...item.target, quantities: [{ slot: 'primary', unit: 'kg', value: 12.5 }] };
    });
    const control = mount(plan, { seed: pendingDaySeed('unticked-yesterday'), failNext: true });
    const line = DAY_COPY.otherUnit(unitSpoken('lb'), unitSpoken('kg'), {
      noun: DAY_COPY.otherUnitNoun.load,
      unticked: {
        was: spokenValues({ quantities: [{ slot: 'primary', unit: 'lb', value: 25 }] }),
        canPutBack: false,
        logs: spokenValues({ quantities: [{ slot: 'primary', unit: 'kg', value: 12.5 }] }),
      },
    });
    const reps = () => fieldOf('unticked-yesterday', DAY_COPY.reps.toLowerCase());

    await press(tickOf('unticked-yesterday'));
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(
      within(set1('unticked-yesterday')).getByText(refusalCopy(ROW_REFUSAL.retry, 'tick').message),
    ).toBeTruthy();
    // Still un-ticked, still holding what the read said, the dropped load still named.
    expect(tickOf('unticked-yesterday').getAttribute('aria-pressed')).toBe('false');
    expect(reps().value).toBe('8');
    expect(fieldOf('unticked-yesterday', unitSpoken('kg')).value).toBe('');
    expect(within(set1('unticked-yesterday')).getByText(line)).toBeTruthy();

    await press(tickOf('unticked-yesterday'));
    expect(control.actions.logRow).toHaveBeenCalledTimes(2);
    const [first, second] = control.actions.logRow.mock.calls.map(([input]) => input);
    // The same numbers, so the same attempt: a retry the server can match to the first.
    expect(second!.values).toEqual(first!.values);
    expect(second!.clientId).toBe(first!.clientId);
    expect(tickOf('unticked-yesterday').getAttribute('aria-pressed')).toBe('true');
  });

  // lane/day-page/held-row-progress-test: a held row shows numbers, but it is not done.
  it.each(['unticked-set', 'unticked-yesterday'] as const)(
    '%s: the held row is not counted as done, stays in the total, and its ✓ adds one',
    async (name) => {
      const plan = fixture(name);
      const workout = plan.workouts.find((w) => w.name === CASES[name].workout)!;
      const row = itemOf(plan, name).rows[0]!;
      // The read's shape: held numbers, no stored entry.
      expect(row.unticked).toBeDefined();
      expect(row.logged).toBeNull();
      // Both numbers counted from the rows themselves (prescribed items; done = a stored entry),
      // not from the page's own `progress`, so a fixture that counted the held row as done, or
      // left it out of the total, would fail here.
      const rows = workout.items
        .filter((item) => item.prescriptionPublicId !== null)
        .flatMap((item) => item.rows);
      const logged = rows.filter((r) => r.logged !== null).length;
      const total = rows.length;
      // Room for the ✓ to add one and still show a number, not "Done ✓".
      expect(logged + 1).toBeLessThan(total);
      open(name, plan);
      // The count's own element, matched whole: "0 of 17" must not match "10 of 17".
      const count = (done: number) =>
        within(headingRow(CASES[name].workout)).getByText(DAY_COPY.progress(done, total));
      expect(count(logged)).toBeTruthy();

      // The ✓ is what makes it done: the count moves by exactly one.
      await press(tickOf(name));
      expect(count(logged + 1)).toBeTruthy();
    },
  );

  it('a set with no `unticked` opens empty, as before', () => {
    const plan = fixture('unticked-yesterday', (item) => {
      delete item.rows[0]!.unticked;
    });
    // No seed: its hidden entry would have no un-ticked row to belong to.
    mount(plan);
    expect(fieldOf('unticked-yesterday', unitSpoken('lb')).value).toBe('');
    expect(fieldOf('unticked-yesterday', DAY_COPY.reps.toLowerCase()).value).toBe('');
  });
});
