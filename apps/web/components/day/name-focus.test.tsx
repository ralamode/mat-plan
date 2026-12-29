// @vitest-environment jsdom
import { hasSetRows, TRACKING_TYPE, type DayPlan, type RowValues } from '@mat-plan/shared';
import {
  everyTypeOnce,
  todayTwoPrograms,
  yesterdayHalfDone,
} from '@mat-plan/shared/program/fixtures';
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';

import { DAY_COPY } from './day-copy';
import { card, field, held, lb, makeMount, press, status } from './day-test-utils';
import { spokenValues } from './row-values';

/**
 * A control that a refresh takes away under focus while its card stays: focus goes to the exercise's
 * name, with no scroll (day-page.md invariant 24). A set the program cuts is `collapse.test.tsx`'s.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const { mount, mountHeld } = makeMount(createFakeDayActions);
const HABITS = 'Morning habits';
const PUSH_UPS = 'Push-ups';
const HEAVY = 'Heavy A';
const BENCH = 'DB bench press';

const itemOf = (plan: DayPlan, workoutName: string, itemName: string) =>
  plan.workouts.find((w) => w.name === workoutName)!.items.find((i) => i.name === itemName)!;

/** A logged row as the page's data has it, taken from a fixture's own. */
const storedShape = itemOf(yesterdayHalfDone, HEAVY, BENCH).rows[0]!.logged!;
const ELSEWHERE_ENTRY = '01930000-0000-7000-8000-0000000000e9';

/** The next read, after another phone logged (`values`) or un-ticked (`null`) a set. */
function readWith(
  plan: DayPlan,
  workoutName: string,
  itemName: string,
  set: number,
  values: RowValues | null,
): DayPlan {
  const next: DayPlan = structuredClone(plan);
  const item = itemOf(next, workoutName, itemName);
  const logged = values && {
    ...storedShape,
    entryPublicId: ELSEWHERE_ENTRY,
    prescribedText: item.prescribedText,
    values,
  };
  const row = item.rows.find((r) => r.set === set);
  if (row) row.logged = logged;
  else item.rows.push({ set, previous: null, logged });
  return next;
}
const reps = (n: number): RowValues => ({ quantities: [], reps: n });
const heading = (workoutName: string, itemName: string) =>
  within(card(workoutName, itemName)).getByRole('heading', { level: 4 });
const pushUps = () => card(HABITS, PUSH_UPS);
const setTick = (set: number) =>
  within(pushUps()).getByRole('button', {
    name: DAY_COPY.logLabel(DAY_COPY.setLabel(PUSH_UPS, set)),
  });
const firstField = () => within(pushUps()).getAllByRole<HTMLInputElement>('textbox')[0]!;

describe('focus when another phone logs the set someone is typing in', () => {
  it.each([true, false])(
    'goes to the name with no scroll, and says what is stored (Change: %s)',
    async (change) => {
      const control = mount(todayTwoPrograms, { change });
      act(() => firstField().focus());
      fireEvent.change(firstField(), { target: { value: '15' } });
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      await act(async () => control.setPlan(readWith(control.plan, HABITS, PUSH_UPS, 1, reps(12))));
      expect(document.activeElement).toBe(heading(HABITS, PUSH_UPS));
      expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
      expect(status()).toBe(
        DAY_COPY.announce.savedAs(DAY_COPY.setLabel(PUSH_UPS, 1), spokenValues(reps(12))),
      );
    },
  );

  it('focus on that set’s ✓, or on another set’s field: nothing moves and nothing is said', async () => {
    const control = mount(todayTwoPrograms, { change: true });
    const on = setTick(1);
    act(() => on.focus());
    await act(async () => control.setPlan(readWith(control.plan, HABITS, PUSH_UPS, 1, reps(12))));
    expect(document.activeElement).toBe(on);
    const other = within(pushUps()).getAllByRole('textbox').at(-1)!;
    act(() => other.focus());
    await act(async () => control.setPlan(readWith(control.plan, HABITS, PUSH_UPS, 2, reps(9))));
    expect(document.activeElement).toBe(other);
    expect(status()).toBe('');
  });

  it('focus moved somewhere as the field goes: it stays there, and nothing is said', async () => {
    let moveTo: HTMLElement | null = null;
    const control = mount(todayTwoPrograms, { change: true, onCommit: () => moveTo?.focus() });
    act(() => firstField().focus());
    moveTo = setTick(2);
    await act(async () => control.setPlan(readWith(control.plan, HABITS, PUSH_UPS, 1, reps(12))));
    expect(document.activeElement).toBe(moveTo);
    expect(status()).toBe('');
  });

  it('this phone’s own ✓ by Enter: focus is on the ✓, and only its own sentence is said', async () => {
    const { hold } = mountHeld(todayTwoPrograms, undefined, { change: true });
    const gate = (hold.gate = held());
    act(() => firstField().focus());
    fireEvent.change(firstField(), { target: { value: '15' } });
    await act(async () => {
      fireEvent.keyDown(firstField(), { key: 'Enter' });
    });
    expect(document.activeElement).toBe(setTick(1));
    await gate.resolve();
    expect(document.activeElement).toBe(setTick(1));
    expect(status()).toBe(DAY_COPY.announce.logged(DAY_COPY.setLabel(PUSH_UPS, 1)));
  });

  it('brought by the read another set’s ✓ asked for: both sentences are heard', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms);
    const gate = (hold.gate = held());
    await press(setTick(2));
    act(() => firstField().focus());
    await gate.resolve();
    const own = status()!;
    expect(own).not.toBe('');
    await act(async () => control.setPlan(readWith(control.plan, HABITS, PUSH_UPS, 1, reps(12))));
    expect(status()).toBe(
      `${own} ${DAY_COPY.announce.savedAs(DAY_COPY.setLabel(PUSH_UPS, 1), spokenValues(reps(12)))}`,
    );
  });

  it('its own ✓ still saving: never said to be saved', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    hold.gate = held();
    // The ✓ takes focus on a press; held off here, so the field goes while it has focus.
    vi.spyOn(setTick(1), 'focus').mockImplementation(() => {});
    act(() => firstField().focus());
    await act(async () => {
      fireEvent.click(setTick(1));
    });
    expect(document.activeElement).toBe(heading(HABITS, PUSH_UPS));
    expect(status()).toBe('');
  });

  it('the day read-only in the same read: focus moves, and nothing is said', async () => {
    const control = mount(todayTwoPrograms, { change: true });
    act(() => firstField().focus());
    await act(async () =>
      control.setPlan({
        ...readWith(control.plan, HABITS, PUSH_UPS, 1, reps(12)),
        writable: false,
      }),
    );
    expect(document.activeElement).toBe(heading(HABITS, PUSH_UPS));
    expect(status()).toBe('');
  });

  it('the day closing under another set’s field: the closed notice has focus', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    const gate = (hold.gate = held());
    hold.refuse = 'closed_day';
    await press(setTick(1));
    act(() => within(pushUps()).getAllByRole('textbox').at(-1)!.focus());
    await gate.resolve();
    expect(document.activeElement?.textContent).toContain(DAY_COPY.closed);
  });
});

describe('focus when a logged set’s Change field goes', () => {
  const change = () => within(card(HEAVY, BENCH)).getAllByRole('textbox')[0]!;

  it('un-ticked on another phone: the name, and that it is un-checked', async () => {
    const control = mount(yesterdayHalfDone, { change: true });
    act(() => change().focus());
    await act(async () => control.setPlan(readWith(control.plan, HEAVY, BENCH, 1, null)));
    expect(document.activeElement).toBe(heading(HEAVY, BENCH));
    expect(status()).toBe(DAY_COPY.announce.unticked(DAY_COPY.setLabel(BENCH, 1)));
  });

  it('beside this phone’s own sentence: both are heard', async () => {
    const { control, hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    const gate = (hold.gate = held());
    const open = within(card(HEAVY, BENCH)).getAllByRole('button', { pressed: false }).at(-1)!;
    await press(open);
    act(() => change().focus());
    await gate.resolve();
    const own = status()!;
    expect(own).not.toBe('');
    await act(async () => control.setPlan(readWith(control.plan, HEAVY, BENCH, 1, null)));
    expect(status()).toBe(`${own} ${DAY_COPY.announce.unticked(DAY_COPY.setLabel(BENCH, 1))}`);
  });

  it('its load moved to another unit while typed over: what is stored is said once', async () => {
    const control = mount(yesterdayHalfDone, { change: true });
    act(() => change().focus());
    fireEvent.change(change(), { target: { value: '30' } });
    const next: DayPlan = structuredClone(control.plan);
    const { values } = itemOf(next, HEAVY, BENCH).rows[0]!.logged!;
    values.quantities[0] = { ...lb(14), unit: 'kg' };
    await act(async () => control.setPlan(next));
    expect(document.activeElement).toBe(heading(HEAVY, BENCH));
    expect(status()).toBe(
      DAY_COPY.announce.savedAs(DAY_COPY.setLabel(BENCH, 1), spokenValues(values)),
    );
  });
});

describe('a card with one row (a hold, a count)', () => {
  const only = everyTypeOnce.workouts[0]!;
  const item = only.items.find(
    (i) => i.trackingType === TRACKING_TYPE.duration && !hasSetRows(i.trackingType),
  )!;
  const it_ = () => card(only.name, item.name);
  const values: RowValues = { quantities: [{ slot: 'primary', unit: item.unit!, value: 45 }] };
  const logged = (plan: DayPlan) => readWith(plan, only.name, item.name, 1, values);
  const start = () => {
    const plan: DayPlan = structuredClone(everyTypeOnce);
    itemOf(plan, only.name, item.name).rows[0]!.logged = null;
    return plan;
  };

  it('logged on another phone while someone types: the name, and what is stored', async () => {
    const control = mount(start(), { change: true });
    act(() => field(it_()).focus());
    await act(async () => control.setPlan(logged(control.plan)));
    expect(document.activeElement).toBe(heading(only.name, item.name));
    expect(status()).toBe(DAY_COPY.announce.savedAs(item.name, spokenValues(values)));
  });

  it('un-ticked on another phone with focus in its Change: the name, and that it is un-checked', async () => {
    const control = mount(logged(start()), { change: true });
    act(() => field(it_()).focus());
    await act(async () => control.setPlan(readWith(control.plan, only.name, item.name, 1, null)));
    expect(document.activeElement).toBe(heading(only.name, item.name));
    expect(status()).toBe(DAY_COPY.announce.unticked(item.name));
  });

  it('a typed Change is sent when focus goes to the name, as to anywhere outside the row', async () => {
    const control = mount(logged(start()), { change: true });
    act(() => field(it_()).focus());
    fireEvent.change(field(it_()), { target: { value: '50' } });
    await act(async () => heading(only.name, item.name).focus());
    expect(control.actions.amendRow).toHaveBeenCalledTimes(1);
  });
});

describe('focus when “Remove set n” goes by itself', () => {
  const count = itemOf(todayTwoPrograms, HABITS, PUSH_UPS).rows.length;
  const added = count + 1;
  const button = (name: string) => within(pushUps()).queryByRole('button', { name });
  const remove = () => button(DAY_COPY.removeSetLabel(PUSH_UPS, added));
  async function addOne() {
    await press(button(DAY_COPY.addSetTo(PUSH_UPS))!);
    act(() => remove()!.focus());
    // Past the time a sentence stays beside the next, so "Set n added" is not in what is read below.
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 60_000);
  }
  const savedAs = (set: number, n: number) =>
    DAY_COPY.announce.savedAs(DAY_COPY.setLabel(PUSH_UPS, set), spokenValues(reps(n)));

  it.each([
    ['the program lists it', added, null, DAY_COPY.setListed(PUSH_UPS, added)],
    ['another phone logged it', added, reps(12), savedAs(added, 12)],
    ['another phone logged a later set', added + 1, reps(10), savedAs(added + 1, 10)],
  ])('%s: the name, and why', async (_, set, values, sentence) => {
    const control = mount(todayTwoPrograms, { change: true });
    await addOne();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await act(async () => control.setPlan(readWith(control.plan, HABITS, PUSH_UPS, set, values)));
    expect(remove()).toBeNull();
    expect(document.activeElement).toBe(heading(HABITS, PUSH_UPS));
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    expect(status()).toBe(sentence);
  });

  it('beside this phone’s own sentence: both are heard', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms);
    await addOne();
    const gate = (hold.gate = held());
    await press(setTick(1));
    act(() => remove()!.focus());
    await gate.resolve();
    const own = status()!;
    expect(own).not.toBe('');
    await act(async () => control.setPlan(readWith(control.plan, HABITS, PUSH_UPS, added, null)));
    expect(status()).toBe(`${own} ${DAY_COPY.setListed(PUSH_UPS, added)}`);
  });

  it('the day turning read-only: the name, and nothing is said', async () => {
    const control = mount(todayTwoPrograms);
    await addOne();
    const before = status();
    const listed = readWith(control.plan, HABITS, PUSH_UPS, added, null);
    await act(async () => control.setPlan({ ...listed, writable: false }));
    expect(document.activeElement).toBe(heading(HABITS, PUSH_UPS));
    expect(status()).toBe(before);
  });

  it('its own press: “+ Add set” takes focus and the name never does', async () => {
    mount(todayTwoPrograms);
    await addOne();
    const nameFocus = vi.spyOn(heading(HABITS, PUSH_UPS), 'focus');
    await press(remove()!);
    expect(document.activeElement).toBe(button(DAY_COPY.addSetTo(PUSH_UPS)));
    expect(nameFocus).not.toHaveBeenCalled();
    expect(status()).toBe(DAY_COPY.setRemoved(PUSH_UPS, added));
  });

  it('its set’s ✓ saving: the name, and nothing is said', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    await addOne();
    hold.gate = held();
    const before = status();
    await act(async () => {
      const click = new MouseEvent('click', { bubbles: true, cancelable: true });
      // Safari does not focus a tapped button; the ✓ focuses itself, so put focus back first.
      vi.spyOn(setTick(added), 'focus').mockImplementation(() => {});
      fireEvent(setTick(added), click);
    });
    expect(remove()).toBeNull();
    expect(document.activeElement).toBe(heading(HABITS, PUSH_UPS));
    expect(status()).toBe(before);
  });
});
