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
import { AMEND_COPY } from '@/lib/constants';

import { DAY_COPY, refusalCopy } from './day-copy';
import { card, field, held, lb, makeMount, press, status } from './day-test-utils';
import { spokenValues, valuesText } from './row-values';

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

describe('focus when a button on a set’s status line goes', () => {
  const NAME = DAY_COPY.setLabel(BENCH, 1);
  const bench = () => card(HEAVY, BENCH);
  const load = () => within(bench()).getAllByRole<HTMLInputElement>('textbox')[0]!;
  const button = (name: string) => within(bench()).queryByRole('button', { name })!;
  const cancel = () => button(AMEND_COPY.cancelLabel(NAME));
  const undo = () => button(DAY_COPY.change.undo);
  const retry = () => button(DAY_COPY.change.retry);
  const reload = () => button(DAY_COPY.reload);
  const base = itemOf(yesterdayHalfDone, HEAVY, BENCH).rows[0]!.logged!;
  const loadOf = (value: number): RowValues => ({ ...base.values, quantities: [lb(value)] });
  const savedAs = (value: number) => DAY_COPY.announce.savedAs(NAME, spokenValues(loadOf(value)));
  /** Another phone's Change: the same entry, new numbers. */
  const changedTo = (plan: DayPlan, value: number) => {
    const next: DayPlan = structuredClone(plan);
    itemOf(next, HEAVY, BENCH).rows[0]!.logged!.values = loadOf(value);
    return next;
  };
  const unscheduled = (plan: DayPlan): DayPlan => {
    const next: DayPlan = structuredClone(plan);
    next.workouts.find((w) => w.name === HEAVY)!.scheduled = false;
    return next;
  };
  /** Past the time a sentence stays beside the next one. */
  const later = () => vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 60_000);
  const type = (value: string) => {
    act(() => load().focus());
    fireEvent.change(load(), { target: { value } });
  };
  const save = () => press(within(bench()).getByRole('button', { name: DAY_COPY.logLabel(NAME) }));
  const onName = () => expect(document.activeElement).toBe(heading(HEAVY, BENCH));

  it.each([
    ['changed', (p: DayPlan) => changedTo(p, 41), savedAs(41)],
    [
      'un-ticked',
      (p: DayPlan) => readWith(p, HEAVY, BENCH, 1, null),
      DAY_COPY.announce.unticked(NAME),
    ],
  ])('Undo, the set %s on another phone: the name, and what is stored', async (_, read, said) => {
    const control = mount(yesterdayHalfDone, { change: true });
    type('40');
    await save();
    act(() => undo().focus());
    later();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await act(async () => control.setPlan(read(control.plan)));
    expect(undo()).toBeNull();
    onName();
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    expect(status()).toBe(said);
  });

  it('Undo, focused again while its own save is sent: only that save is said', async () => {
    const { hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    type('40');
    await save();
    later();
    const gate = (hold.gate = held());
    await press(undo());
    act(() => undo().focus());
    await gate.resolve();
    expect(undo()).toBeNull();
    onName();
    expect(status()).toBe(DAY_COPY.announce.changedBack(NAME, spokenValues(base.values)));
  });

  it.each([
    [
      'un-ticked',
      (p: DayPlan) => readWith(p, HEAVY, BENCH, 1, null),
      DAY_COPY.announce.unticked(NAME),
    ],
    ['logged anew', (p: DayPlan) => readWith(p, HEAVY, BENCH, 1, loadOf(41)), savedAs(41)],
    ['changed to what is typed', (p: DayPlan) => changedTo(p, 40), savedAs(40)],
    ['moved off this day', unscheduled, DAY_COPY.announce.savedAs(NAME, spokenValues(base.values))],
  ])('the ✕, the set %s: the name, and what is stored, once', async (_, read, said) => {
    const control = mount(yesterdayHalfDone, { change: true });
    type('40');
    act(() => cancel().focus());
    await act(async () => control.setPlan(read(control.plan)));
    expect(cancel()).toBeNull();
    onName();
    expect(status()).toBe(said);
    expect(control.actions.amendRow).not.toHaveBeenCalled();
  });

  it('Try again, the set changed on another phone: the typed number stays and is not sent', async () => {
    const { control, hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    hold.refuse = 'retry';
    type('40');
    await save();
    later();
    act(() => retry().focus());
    await act(async () => control.setPlan(changedTo(control.plan, 41)));
    expect(retry()).toBeNull();
    onName();
    expect(status()).toBe(DAY_COPY.announce.changedElsewhere(NAME, spokenValues(loadOf(41))));
    expect(load().value).toBe('40');
    expect(control.actions.amendRow).toHaveBeenCalledTimes(1);
  });

  it('Try again, taken away by the page catching up with this phone’s ✓: said to be unsaved', async () => {
    const plan = readWith(yesterdayHalfDone, HEAVY, BENCH, 1, null);
    const control = mount(plan, {
      change: true,
      wrap: () => ({
        logRow: async () => ({ ok: true, entryPublicId: ELSEWHERE_ENTRY, values: base.values }),
        amendRow: async () => ({ ok: false, reason: 'retry' }),
      }),
    });
    await save();
    type('40');
    // Past the double tap, and the grace after a save.
    later();
    await save();
    later();
    act(() => retry().focus());
    await act(async () => control.setPlan(readWith(plan, HEAVY, BENCH, 1, base.values)));
    expect(retry()).toBeNull();
    onName();
    expect(status()).toBe(
      DAY_COPY.announce.failed(NAME, DAY_COPY.change.notSaved(valuesText(base.values))),
    );
    expect(load().value).toBe('40');
  });

  it('Reload, the set logged anew on another phone: the name, and what is stored', async () => {
    const { control, hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    hold.refuse = 'not_found';
    type('40');
    await save();
    later();
    act(() => reload().focus());
    await act(async () => control.setPlan(readWith(control.plan, HEAVY, BENCH, 1, loadOf(41))));
    expect(reload()).toBeNull();
    onName();
    expect(status()).toBe(savedAs(41));
  });

  it('the ✕, its own save refused as out of date: only the refusal is said', async () => {
    const { hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    hold.refuse = 'not_found';
    type('40');
    const gate = (hold.gate = held());
    await save();
    act(() => cancel().focus());
    later();
    await gate.resolve();
    expect(cancel()).toBeNull();
    expect(reload()).not.toBeNull();
    onName();
    expect(status()).toBe(`${NAME}: ${refusalCopy('not_found', 'amend').message}`);
  });

  it('Reload, taken away by this phone’s own earlier un-tick: nothing is said again', async () => {
    // The page's data still shows the set logged: the un-tick's own refresh comes last.
    const control = mount(yesterdayHalfDone, {
      change: true,
      wrap: () => ({
        untickRow: async () => ({
          ok: true,
          entryPublicId: base.entryPublicId,
          values: base.values,
          hiddenAt: '2026-11-13T18:00:00.000Z',
        }),
        retickRow: async () => ({ ok: false, reason: 'slot_taken' }),
      }),
    });
    await save();
    later();
    await save();
    act(() => reload().focus());
    later();
    const before = status();
    await act(async () => control.setPlan(readWith(control.plan, HEAVY, BENCH, 1, null)));
    expect(reload()).toBeNull();
    onName();
    expect(status()).toBe(before);
    expect(before).not.toBe(DAY_COPY.announce.unticked(NAME));
  });

  it('Reload, focused again while this phone’s own ✓ is sent: only that ✓ is said', async () => {
    const plan = readWith(yesterdayHalfDone, HEAVY, BENCH, 1, null);
    const gate = held();
    let refuse = true;
    const control = mount(plan, {
      change: true,
      // The page's data comes after the answer, so the row alone knows the ✓ landed.
      wrap: () => ({
        logRow: async () => {
          if (refuse) return { ok: false, reason: 'program_changed' };
          return gate.after(async () => ({
            ok: true,
            entryPublicId: ELSEWHERE_ENTRY,
            values: base.values,
          }));
        },
      }),
    });
    await save();
    refuse = false;
    later();
    await save();
    act(() => reload()?.focus());
    await gate.resolve();
    await act(async () => control.setPlan(readWith(plan, HEAVY, BENCH, 1, base.values)));
    expect(reload()).toBeNull();
    onName();
    expect(status()).toBe(DAY_COPY.announce.logged(NAME));
  });

  it('the ✓, its workout moved off this day: the name, and nothing is said', async () => {
    const control = mount(yesterdayHalfDone, { change: true });
    const tick = within(bench()).getByRole('button', { name: DAY_COPY.logLabel(NAME) });
    act(() => tick.focus());
    await act(async () => control.setPlan(unscheduled(control.plan)));
    expect(tick.isConnected).toBe(false);
    onName();
    expect(status()).toBe('');
  });

  it('a message leaving beside the ✕: the ✕ is the same button, still focused', async () => {
    const { control, hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    hold.refuse = 'retry';
    type('40');
    await save();
    const same = cancel();
    act(() => same.focus());
    await act(async () => control.setPlan(changedTo(control.plan, 41)));
    expect(retry()).toBeNull();
    expect(cancel()).toBe(same);
    expect(document.activeElement).toBe(same);
  });

  it('a press on the ✕ as the message beside it leaves: it cancels, and nothing is sent', async () => {
    const { control, hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    hold.refuse = 'retry';
    type('40');
    await save();
    hold.refuse = null;
    later();
    const pressed = cancel();
    act(() => load().focus());
    // Safari: the field loses focus to nothing as the press begins, and the ✕ never takes it.
    fireEvent.pointerDown(pressed, { pointerId: 1 });
    act(() => load().blur());
    await act(async () => control.setPlan(changedTo(control.plan, 41)));
    fireEvent.pointerUp(window, { pointerId: 1 });
    // A browser sends no click to a button that is gone.
    await act(async () => void (pressed.isConnected && fireEvent.click(pressed)));
    await act(() => new Promise((done) => setTimeout(done, 500)));
    expect(control.actions.amendRow).toHaveBeenCalledTimes(1);
    expect(load().value).toBe('41');
  });

  describe('the ✕ pressed while the page changes (jsdom has no layout: places are given)', () => {
    const grace = () => act(() => new Promise((done) => setTimeout(done, 500)));
    const at = (top: number) => new DOMRect(300, top, 44, 44);
    /** A failed Change to 40, its field focused, and the ✕ under a finger at (320, 120). */
    async function pressed() {
      const { control, hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
      hold.refuse = 'retry';
      type('40');
      await save();
      hold.refuse = null;
      later();
      const x = cancel();
      const rect = vi.spyOn(x, 'getBoundingClientRect').mockReturnValue(at(100));
      act(() => load().focus());
      act(() => void fireEvent.pointerDown(x, { pointerId: 1 }));
      act(() => load().blur());
      const lift = (clientX: number, clientY: number) =>
        act(() => void fireEvent.pointerUp(window, { pointerId: 1, clientX, clientY }));
      return { control, x, rect, lift, sent: control.actions.amendRow };
    }
    const cancelled = DAY_COPY.announce.cancelled(NAME);

    it('🔴 the line holds still until the press ends, then shows what is stored', async () => {
      const { control, x, lift } = await pressed();
      const line = x.parentElement!.textContent;
      await act(async () => control.setPlan(changedTo(control.plan, 41)));
      expect(cancel()).toBe(x);
      expect(retry()).not.toBeNull();
      expect(x.parentElement!.textContent).toBe(line);
      lift(320, 120);
      await act(async () => void fireEvent.click(x));
      expect(retry()).toBeNull();
      expect(cancel()).toBeNull();
      expect(load().value).toBe('41');
      expect(status()).toContain(cancelled);
    });

    it('a held Try again sends nothing', async () => {
      const { control, sent } = await pressed();
      await act(async () => control.setPlan(changedTo(control.plan, 41)));
      await act(async () => void fireEvent.click(retry()));
      expect(sent).toHaveBeenCalledTimes(1);
    });

    it('🔴 another phone saves the same number: the ✕ stays until the press ends, and does nothing', async () => {
      const { control, x, lift, sent } = await pressed();
      await act(async () => control.setPlan(changedTo(control.plan, 40)));
      expect(cancel()).toBe(x);
      lift(320, 120);
      await act(async () => void fireEvent.click(x));
      expect(cancel()).toBeNull();
      expect(status()).not.toContain(cancelled);
      expect(document.activeElement).not.toBe(
        within(bench()).getByRole('button', { name: DAY_COPY.logLabel(NAME) }),
      );
      expect(sent).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['where the ✕ was', 320, 120],
      ['a little past where it was', 320, 154],
      ['where the ✕ is now', 320, 210],
    ])('🔴 the ✕ moved and no click came, the finger lifted %s: cancelled', async (_, x, y) => {
      const { rect, lift, sent } = await pressed();
      rect.mockReturnValue(at(180));
      lift(x, y);
      await grace();
      expect(load().value).toBe(valuesText(base.values).split(' ')[0]);
      expect(status()).toContain(cancelled);
      expect(sent).toHaveBeenCalledTimes(1);
    });

    it('🔴 the ✕ moved after the lift, before its click: cancelled', async () => {
      const { rect, lift, sent } = await pressed();
      lift(320, 120);
      rect.mockReturnValue(at(180));
      await grace();
      expect(status()).toContain(cancelled);
      expect(sent).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['dragged off a ✕ that moved', 180, 20, 400],
      ['a long press, the ✕ in its 1px pressed look', 101, 320, 120],
    ])('%s: called off, so the number is sent (D43)', async (_, top, x, y) => {
      const { rect, lift, sent } = await pressed();
      rect.mockReturnValue(at(top));
      lift(x, y);
      await grace();
      expect(status()).not.toContain(cancelled);
      expect(sent).toHaveBeenCalledTimes(2);
    });

    it('🔴 the click landing on another set’s ✓ that came under the finger: cancelled, that set untouched', async () => {
      const { control, rect, lift, sent } = await pressed();
      const other = within(bench()).getByRole('button', {
        name: DAY_COPY.logLabel(DAY_COPY.setLabel(BENCH, 2)),
      });
      const before = other.getAttribute('aria-pressed');
      rect.mockReturnValue(at(180));
      lift(320, 120);
      await act(async () => void fireEvent.click(other, { detail: 1, clientX: 320, clientY: 120 }));
      expect(other.getAttribute('aria-pressed')).toBe(before);
      expect(control.actions.logRow).not.toHaveBeenCalled();
      expect(control.actions.untickRow).not.toHaveBeenCalled();
      expect(status()).toContain(cancelled);
      expect(sent).toHaveBeenCalledTimes(1);
    });

    it('🔴 a long press, then a scroll: called off, so the number is sent (D43)', async () => {
      const { rect, lift, sent } = await pressed();
      lift(320, 120);
      vi.spyOn(window, 'scrollY', 'get').mockReturnValue(80);
      rect.mockReturnValue(at(20));
      await grace();
      expect(status()).not.toContain(cancelled);
      expect(sent).toHaveBeenCalledTimes(2);
    });

    it('the ✕ moved, then the press became a scroll: called off, so the number is sent (D43)', async () => {
      const { rect, sent } = await pressed();
      rect.mockReturnValue(at(180));
      await act(
        async () =>
          void fireEvent.pointerCancel(window, { pointerId: 1, clientX: 320, clientY: 120 }),
      );
      expect(status()).not.toContain(cancelled);
      expect(sent).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['a new tap', true, 1],
      ['a keyboard press', false, 0],
    ])('%s on another set’s ✓ after a missed lift goes through', async (_, tap, detail) => {
      const { control, rect, lift } = await pressed();
      const other = within(bench()).getByRole('button', {
        name: DAY_COPY.logLabel(DAY_COPY.setLabel(BENCH, 3)),
      });
      rect.mockReturnValue(at(180));
      lift(320, 120);
      if (tap) act(() => void fireEvent.pointerDown(other, { pointerId: 2 }));
      await act(async () => void fireEvent.click(other, { detail, clientX: 320, clientY: 120 }));
      expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    });

    it('🔴 a missed lift, then a press in this set’s other field at once: cancelled, and only the new number counts', async () => {
      const { rect, lift, sent } = await pressed();
      rect.mockReturnValue(at(180));
      lift(320, 120);
      const reps = within(bench()).getAllByRole<HTMLInputElement>('textbox')[1]!;
      act(() => void fireEvent.pointerDown(reps, { pointerId: 2 }));
      act(() => reps.focus());
      expect(status()).toContain(cancelled);
      expect(load().value).toBe(valuesText(base.values).split(' ')[0]);
      act(() => void fireEvent.change(reps, { target: { value: '3' } }));
      await act(async () => reps.blur());
      expect(sent).toHaveBeenCalledTimes(2);
      expect(sent.mock.lastCall![0].values).toEqual({ ...base.values, reps: 3 });
    });

    it('🔴 a missed lift, then a second press on the ✕ dragged off it: still cancelled, nothing sent', async () => {
      const { x, rect, lift, sent } = await pressed();
      rect.mockReturnValue(at(180));
      lift(320, 120);
      act(() => void fireEvent.pointerDown(x, { pointerId: 2 }));
      act(() => void fireEvent.pointerUp(window, { pointerId: 2, clientX: 20, clientY: 400 }));
      await grace();
      expect(status()).toContain(cancelled);
      expect(cancel()).toBeNull();
      expect(sent).toHaveBeenCalledTimes(1);
    });

    it('🔴 a long press on a still ✕, then a tap that moves the page: called off, so the number is sent (D43)', async () => {
      const { rect, lift, sent } = await pressed();
      lift(320, 120);
      const other = within(bench()).getAllByRole('textbox').at(-1)!;
      act(() => void fireEvent.pointerDown(other, { pointerId: 2 }));
      rect.mockReturnValue(at(180));
      await grace();
      expect(status()).not.toContain(cancelled);
      expect(sent).toHaveBeenCalledTimes(2);
    });

    it('🔴 a long press, a tap that moves the page, then the ✕ again: cancelled, nothing sent', async () => {
      const { x, rect, lift, sent } = await pressed();
      lift(320, 120);
      const other = within(bench()).getAllByRole('textbox').at(-1)!;
      act(() => void fireEvent.pointerDown(other, { pointerId: 2 }));
      act(() => other.focus());
      rect.mockReturnValue(at(180));
      act(() => void fireEvent.pointerDown(x, { pointerId: 3 }));
      act(() => void fireEvent.pointerUp(window, { pointerId: 3, clientX: 320, clientY: 200 }));
      await act(async () => void fireEvent.click(x));
      await grace();
      expect(status()).toContain(cancelled);
      expect(sent).toHaveBeenCalledTimes(1);
    });

    it('a right-click on the ✕ holds nothing', async () => {
      const control = mount(yesterdayHalfDone, { change: true });
      type('40');
      act(() => void fireEvent.pointerDown(cancel(), { pointerId: 1, button: 2 }));
      await act(async () => control.setPlan(changedTo(control.plan, 40)));
      expect(cancel()).toBeNull();
    });

    it.each([
      [
        'un-ticked the set',
        (p: DayPlan) => readWith(p, HEAVY, BENCH, 1, null),
        DAY_COPY.announce.unticked(NAME),
      ],
      ['saved the same number', (p: DayPlan) => changedTo(p, 40), savedAs(40)],
    ])('🔴 the ✕ focused, another phone %s mid-press: said once', async (_, read, said) => {
      const announced: string[] = [];
      const { control, x, lift } = await pressed();
      act(() => x.focus());
      const live = document.querySelector('[role="status"]')!;
      const seen = new MutationObserver(() => announced.push(live.textContent ?? ''));
      seen.observe(live, { childList: true, characterData: true, subtree: true });
      await act(async () => control.setPlan(read(control.plan)));
      lift(320, 120);
      await act(async () => void (x.isConnected && fireEvent.click(x)));
      await grace();
      seen.disconnect();
      expect(announced.filter((text) => text.includes(said))).toHaveLength(1);
      onName();
    });

    it('focus already in another set stays there when the missed tap cancels', async () => {
      const { rect, lift } = await pressed();
      rect.mockReturnValue(at(180));
      lift(320, 120);
      const elsewhere = within(bench()).getAllByRole<HTMLInputElement>('textbox').at(-1)!;
      act(() => elsewhere.focus());
      await grace();
      expect(status()).toContain(cancelled);
      expect(document.activeElement).toBe(elsewhere);
    });
  });

  it('a press on Undo held while a failing Undo is sent: sent once more, stored once', async () => {
    const gate = held();
    const sent: RowValues[] = [];
    const stored: RowValues[] = [];
    const control = mount(yesterdayHalfDone, {
      change: true,
      wrap: (a) => ({
        amendRow: async (input) => {
          sent.push(input.values);
          // The second send is the first Undo: it fails, and nothing is stored.
          if (sent.length === 2) return gate.after(async () => ({ ok: false, reason: 'retry' }));
          const result = await a.amendRow(input);
          if (result.ok) stored.push(result.values);
          return result;
        },
      }),
    });
    type('40');
    await save();
    later();
    const pressed = undo();
    await press(pressed);
    fireEvent.pointerDown(pressed);
    await gate.resolve();
    fireEvent.pointerUp(pressed);
    // A browser sends no click to a button that is gone.
    await act(async () => void (pressed.isConnected && fireEvent.click(pressed)));
    await act(() => new Promise((done) => setTimeout(done, 500)));
    const load40 = loadOf(40).quantities;
    const before = base.values.quantities;
    expect(sent.map((values) => values.quantities)).toEqual([load40, before, before]);
    expect(stored.map((values) => values.quantities)).toEqual([load40, before]);
    expect(itemOf(control.plan, HEAVY, BENCH).rows[0]!.logged!.values).toEqual(base.values);
    expect(undo()).toBeNull();
  });

  it('a failed Undo’s message arriving beside Undo: the same button', async () => {
    const { hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    type('40');
    await save();
    const same = undo();
    hold.refuse = 'retry';
    later();
    await press(same);
    expect(undo()).toBe(same);
  });

  it('the set itself cut by the program on a read-only day: the name, and nothing is said', async () => {
    const control = mount(yesterdayHalfDone, { change: true });
    type('40');
    act(() => cancel().focus());
    const next: DayPlan = structuredClone(control.plan);
    const item = itemOf(next, HEAVY, BENCH);
    // Read-only shows the page's rows alone, so a logged set can go too: nothing is said then.
    item.rows = item.rows.slice(1);
    await act(async () => control.setPlan({ ...next, writable: false }));
    onName();
    expect(status()).toBe('');
  });
});

describe('focus on a card’s other buttons', () => {
  const add = () => within(pushUps()).queryByRole('button', { name: DAY_COPY.addSetTo(PUSH_UPS) })!;

  it.each([
    ['the ✓', () => setTick(1)],
    ['“+ Add set”', add],
  ])('%s, the day turning read-only: the name, and nothing is said', async (_, target) => {
    const control = mount(todayTwoPrograms, { change: true });
    act(() => target().focus());
    await act(async () => control.setPlan({ ...control.plan, writable: false }));
    expect(document.activeElement).toBe(heading(HABITS, PUSH_UPS));
    expect(status()).toBe('');
  });

  it('“+ Add set”, its own press: the new set’s field has focus and the name never does', async () => {
    mount(todayTwoPrograms, { change: true });
    act(() => add().focus());
    const nameFocus = vi.spyOn(heading(HABITS, PUSH_UPS), 'focus');
    await press(add());
    expect(document.activeElement).toBe(within(pushUps()).getAllByRole('textbox').at(-1));
    expect(nameFocus).not.toHaveBeenCalled();
  });

  it('the ✓ whose own save closes the day: the closed notice has focus', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    hold.refuse = 'closed_day';
    await press(setTick(1));
    expect(document.activeElement?.textContent).toContain(DAY_COPY.closed);
  });

  it('a card with one row: its ✕ hands focus to the name too', async () => {
    const only = everyTypeOnce.workouts[0]!;
    const item = only.items.find((i) => i.trackingType === TRACKING_TYPE.duration)!;
    const values: RowValues = { quantities: [{ slot: 'primary', unit: item.unit!, value: 45 }] };
    const control = mount(readWith(everyTypeOnce, only.name, item.name, 1, values), {
      change: true,
    });
    const one = () => card(only.name, item.name);
    act(() => field(one()).focus());
    fireEvent.change(field(one()), { target: { value: '50' } });
    const cancel = within(one()).getByRole('button', { name: AMEND_COPY.cancelLabel(item.name) });
    act(() => cancel.focus());
    await act(async () => control.setPlan(readWith(control.plan, only.name, item.name, 1, null)));
    expect(document.activeElement).toBe(heading(only.name, item.name));
    expect(status()).toBe(DAY_COPY.announce.unticked(item.name));
  });
});
