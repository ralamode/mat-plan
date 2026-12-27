// @vitest-environment jsdom
import {
  MAX_SETS_PER_MOVEMENT,
  newId,
  quantityText,
  ROW_REFUSAL,
  supersetLabels,
  SUPERVISION_LABELS,
  type DayPlan,
} from '@mat-plan/shared';
import {
  closedDayLoggedOnly,
  coachLabelProgramEndingToday,
  futurePreview,
  heavyASupersets,
  todayTwoPrograms,
  yesterdayEditedAfterLogging,
  yesterdayHalfDone,
} from '@mat-plan/shared/program/fixtures';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { itemCountText } from '@/lib/constants';

import { DAY_COPY, refusalCopy, TYPED_PROBLEM_COPY } from './day-copy';
import {
  card,
  describedTexts,
  held,
  isTick,
  lb,
  makeMount,
  press,
  status,
  workout,
  openFolded,
} from './day-test-utils';
import { LOGGED_CARD_CLASS, TINT_CLASS } from './row-parts';
import { formatRowValues, spokenValues, unitSpoken, unitSuffix, valueParts } from './row-values';

const { mount, mountHeld, show } = makeMount(createFakeDayActions);

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockReset();
});

/** An item's set table, and its rows (header row first). */
const table = (el: HTMLElement) => within(el).getByRole('table');
const bodyRows = (el: HTMLElement) => within(table(el)).getAllByRole('row').slice(1);
const headers = (el: HTMLElement) =>
  within(table(el))
    .getAllByRole('columnheader')
    .map((h) => h.textContent);
/** The words a field's name ends with: the unit spoken, or "reps". */
const SPOKEN = { sec: unitSpoken('sec'), lb: unitSpoken('lb'), reps: DAY_COPY.reps.toLowerCase() };
const setTick = (el: HTMLElement, name: string, set: number) =>
  within(el).getByRole('button', { name: DAY_COPY.logLabel(DAY_COPY.setLabel(name, set)) });
const setField = (el: HTMLElement, name: string, set: number, spoken: string) =>
  within(el).getByRole<HTMLInputElement>('textbox', {
    name: DAY_COPY.fieldLabel(DAY_COPY.setLabel(name, set), spoken),
  });

function item(plan: DayPlan, workoutName: string, itemName: string) {
  const found = plan.workouts
    .find((w) => w.name === workoutName)
    ?.items.find((i) => i.name === itemName);
  if (!found) throw new Error(`no ${itemName} in ${workoutName}`);
  return found;
}

describe('set rows, PREVIOUS and Add set, per set', () => {
  it('a set item is a table: Set, Previous, a column per field, ✓; one row per set', () => {
    show(todayTwoPrograms);
    const neck = card('Morning habits', 'Neck bridge');
    expect(headers(neck)).toEqual([
      DAY_COPY.set,
      DAY_COPY.previous,
      DAY_COPY.secHeader,
      `✓${DAY_COPY.logged}`,
    ]);
    const plan = item(todayTwoPrograms, 'Morning habits', 'Neck bridge');
    expect(bodyRows(neck)).toHaveLength(plan.rows.length);
    // PREVIOUS: the same item and set number last time, per set.
    plan.rows.forEach((row, i) => {
      expect(bodyRows(neck)[i]!.textContent).toContain(formatRowValues(row.previous!));
    });
    expect(setField(neck, 'Neck bridge', 1, SPOKEN.sec).getAttribute('placeholder')).toBe('30');
  });

  it('a weight × reps set has a load and a reps field, in that order', () => {
    show(todayTwoPrograms);
    const press = card('Heavy B', 'Push press');
    expect(headers(press)).toEqual([
      DAY_COPY.set,
      DAY_COPY.previous,
      unitSuffix('lb'),
      DAY_COPY.reps,
      `✓${DAY_COPY.logged}`,
    ]);
    expect(setField(press, 'Push press', 1, SPOKEN.reps).getAttribute('inputmode')).toBe('numeric');
  });

  it('an empty ✓ on a set sends nothing typed and shows the prescription, for that set', async () => {
    const control = mount(todayTwoPrograms);
    const neck = card('Morning habits', 'Neck bridge');
    await press(setTick(neck, 'Neck bridge', 2));
    expect(control.actions.logRow.mock.calls[0]![0]).toMatchObject({
      set: 2,
      values: { quantities: [] },
    });
    // Previous (`30 s` last time), and now the logged number where the field was: bare, since the
    // column's header names the unit.
    expect(within(bodyRows(neck)[1]!).getByText(quantityText(30, 'sec'))).toBeTruthy();
    expect(within(bodyRows(neck)[1]!).getByText('30')).toBeTruthy();
    expect(within(bodyRows(neck)[1]!).queryByRole('textbox')).toBeNull();
    expect(setTick(neck, 'Neck bridge', 2).getAttribute('aria-pressed')).toBe('true');
  });

  it('a typed load and reps are both sent', async () => {
    const control = mount(todayTwoPrograms);
    const press_ = card('Heavy B', 'Push press');
    fireEvent.change(setField(press_, 'Push press', 1, SPOKEN.lb), { target: { value: '22.5' } });
    fireEvent.change(setField(press_, 'Push press', 1, SPOKEN.reps), { target: { value: '5' } });
    await press(setTick(press_, 'Push press', 1));
    expect(control.actions.logRow.mock.calls[0]![0]).toMatchObject({
      set: 1,
      values: { quantities: [lb(22.5)], reps: 5 },
    });
  });

  it('a bad number of reps is refused by the reps field, which takes focus', async () => {
    const control = mount(todayTwoPrograms);
    const pushUps = card('Morning habits', 'Push-ups');
    fireEvent.change(setField(pushUps, 'Push-ups', 1, SPOKEN.reps), { target: { value: '6.5' } });
    await press(setTick(pushUps, 'Push-ups', 1));
    expect(within(pushUps).getByText(TYPED_PROBLEM_COPY.not_a_number)).toBeTruthy();
    expect(document.activeElement).toBe(setField(pushUps, 'Push-ups', 1, SPOKEN.reps));
    expect(control.actions.logRow).not.toHaveBeenCalled();
  });

  it('"+ Add set" adds one empty row, focused; the button waits until it is ticked', async () => {
    const control = mount(todayTwoPrograms);
    const pushUps = () => card('Morning habits', 'Push-ups');
    const sets = item(todayTwoPrograms, 'Morning habits', 'Push-ups').rows.length;
    await press(within(pushUps()).getByRole('button', { name: DAY_COPY.addSetTo('Push-ups') }));
    expect(bodyRows(pushUps())).toHaveLength(sets + 1);
    expect(document.activeElement).toBe(setField(pushUps(), 'Push-ups', sets + 1, SPOKEN.reps));
    expect(
      within(pushUps()).queryByRole('button', { name: DAY_COPY.addSetTo('Push-ups') }),
    ).toBeNull();
    expect(status()).toBe(DAY_COPY.setAdded('Push-ups', sets + 1));

    fireEvent.change(setField(pushUps(), 'Push-ups', sets + 1, SPOKEN.reps), {
      target: { value: '12' },
    });
    await press(setTick(pushUps(), 'Push-ups', sets + 1));
    expect(control.actions.logRow.mock.calls[0]![0]).toMatchObject({
      set: sets + 1,
      values: { reps: 12 },
    });
    expect(
      within(pushUps()).getByRole('button', { name: DAY_COPY.addSetTo('Push-ups') }),
    ).toBeTruthy();
  });

  it('"+ Add set" numbers the new set past the highest shown, even with a gap', async () => {
    const gap = structuredClone(todayTwoPrograms);
    const pushUps = gap.workouts[0]!.items.find((i) => i.name === 'Push-ups')!;
    pushUps.rows = [pushUps.rows[0]!, { ...pushUps.rows[1]!, set: 5 }];
    // The answer is the test's: the preview's fake assumes rows without a gap (fakes.ts).
    const control = mount(gap, {
      wrap: () => ({
        logRow: async (input) => ({
          ok: true,
          entryPublicId: '00000000-0000-7000-8000-0000000000d6',
          values: { quantities: [], reps: input.values.reps },
        }),
      }),
    });
    const el = () => card('Morning habits', 'Push-ups');
    await press(within(el()).getByRole('button', { name: DAY_COPY.addSetTo('Push-ups') }));
    // The sentence itself, not the constant: it names the row's number, as "Remove set n"'s does.
    expect(status()).toBe('Set 6 of Push-ups added.');
    fireEvent.change(setField(el(), 'Push-ups', 6, SPOKEN.reps), { target: { value: '10' } });
    await press(setTick(el(), 'Push-ups', 6));
    expect(control.actions.logRow.mock.calls[0]![0]).toMatchObject({ set: 6 });
  });

  it('a fully logged set card drops its tint while a row shows a message', async () => {
    mount(yesterdayHalfDone, { failNext: true });
    openFolded();
    const neck = () => card('Morning habits', 'Neck bridge');
    expect(neck().classList.contains(TINT_CLASS)).toBe(true);
    await press(setTick(neck(), 'Neck bridge', 1));
    expect(within(neck()).getByText(refusalCopy(ROW_REFUSAL.retry, 'untick').message)).toBeTruthy();
    expect(neck().classList.contains(LOGGED_CARD_CLASS)).toBe(true);
    expect(neck().classList.contains(TINT_CLASS)).toBe(false);
  });

  it('a refused reps number is marked and focused in the reps field, not the load', async () => {
    const control = mount(todayTwoPrograms);
    const el = card('Heavy B', 'Push press');
    fireEvent.change(setField(el, 'Push press', 1, SPOKEN.lb), { target: { value: '25' } });
    fireEvent.change(setField(el, 'Push press', 1, SPOKEN.reps), { target: { value: '6.5' } });
    await press(setTick(el, 'Push press', 1));
    expect(document.activeElement).toBe(setField(el, 'Push press', 1, SPOKEN.reps));
    expect(setField(el, 'Push press', 1, SPOKEN.reps).getAttribute('aria-invalid')).toBe('true');
    expect(setField(el, 'Push press', 1, SPOKEN.lb).getAttribute('aria-invalid')).toBeNull();
    expect(control.actions.logRow).not.toHaveBeenCalled();
  });

  it('Enter on the load moves to the reps; Enter on the reps is the ✓', async () => {
    const control = mount(todayTwoPrograms);
    const el = card('Heavy B', 'Push press');
    const load = setField(el, 'Push press', 2, SPOKEN.lb);
    expect(load.getAttribute('enterkeyhint')).toBe('next');
    load.focus();
    fireEvent.keyDown(load, { key: 'Enter' });
    expect(document.activeElement).toBe(setField(el, 'Push press', 2, SPOKEN.reps));
    expect(control.actions.logRow).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.keyDown(setField(el, 'Push press', 2, SPOKEN.reps), { key: 'Enter' });
    });
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
  });

  it('a set’s sentences name the set', async () => {
    mount(todayTwoPrograms);
    await press(setTick(card('Morning habits', 'Neck bridge'), 'Neck bridge', 2));
    expect(status()).toBe(DAY_COPY.announce.logged(DAY_COPY.setLabel('Neck bridge', 2)));
  });

  it('after an un-tick, both fields untouched re-tick; a cleared reps field logs anew', async () => {
    const control = mount(yesterdayHalfDone);
    const el = () => card('Heavy A', 'DB bench press');
    await press(setTick(el(), 'DB bench press', 1));
    await press(setTick(el(), 'DB bench press', 1));
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.logRow).not.toHaveBeenCalled();
    await press(setTick(el(), 'DB bench press', 1));
    fireEvent.change(setField(el(), 'DB bench press', 1, SPOKEN.reps), { target: { value: '' } });
    await press(setTick(el(), 'DB bench press', 1));
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
  });

  it('an extra set un-ticked keeps its row for the visit, after the page drops it, and ticks back', async () => {
    const control = mount(yesterdayEditedAfterLogging);
    openFolded();
    const el = () => card('Morning habits', 'Push-ups');
    const last = item(yesterdayEditedAfterLogging, 'Morning habits', 'Push-ups').rows.at(-1)!.set;
    await press(setTick(el(), 'Push-ups', last));
    // The page's data, as the contract has it: a writable day lists only the extra sets logged.
    const next = structuredClone(control.plan);
    const pushUps = item(next, 'Morning habits', 'Push-ups');
    pushUps.rows = pushUps.rows.filter((r) => r.set !== last);
    await act(async () => control.setPlan(next));
    expect(setTick(el(), 'Push-ups', last).getAttribute('aria-pressed')).toBe('false');
    // It was stored, so it does not hold "+ Add set" back.
    expect(within(el()).getByRole('button', { name: DAY_COPY.addSetTo('Push-ups') })).toBeTruthy();
    await press(setTick(el(), 'Push-ups', last));
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
  });

  it('a set that arrives later (logged on another phone) also keeps its row once un-ticked', async () => {
    // The fake never saw that entry, so the un-tick is the test's: it succeeds, as the server's would.
    const control = mount(todayTwoPrograms, {
      wrap: () => ({
        untickRow: async (input) => ({
          ok: true,
          entryPublicId: input.entryPublicId,
          values: { quantities: [], reps: 12 },
          hiddenAt: '2026-11-16T12:00:00.000000Z',
        }),
      }),
    });
    const el = () => card('Morning habits', 'Push-ups');
    const before = item(todayTwoPrograms, 'Morning habits', 'Push-ups').rows.length;
    const extra = before + 1;
    const arrived = structuredClone(control.plan);
    item(arrived, 'Morning habits', 'Push-ups').rows.push({
      set: extra,
      previous: null,
      logged: {
        entryPublicId: '00000000-0000-7000-8000-0000000000e1',
        values: { quantities: [], reps: 12 },
        prescribedText: '3 × 15',
      },
    });
    await act(async () => control.setPlan(arrived));
    await press(setTick(el(), 'Push-ups', extra));
    const dropped = structuredClone(control.plan);
    const rows = item(dropped, 'Morning habits', 'Push-ups');
    rows.rows = rows.rows.filter((r) => r.set !== extra);
    await act(async () => control.setPlan(dropped));
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
    expect(setTick(el(), 'Push-ups', extra).getAttribute('aria-pressed')).toBe('false');
    expect(within(el()).queryByText(DAY_COPY.reload)).toBeNull();
  });

  it('Previous is two unbreakable parts, with the line free to break only between them', () => {
    show(todayTwoPrograms);
    const row = bodyRows(card('Heavy B', 'Push press'))[0]!;
    const previous = item(todayTwoPrograms, 'Heavy B', 'Push press').rows[0]!.previous!;
    const parts = [...row.querySelectorAll('.whitespace-nowrap')].map((n) => n.textContent);
    expect(parts).toEqual(valueParts(previous));
    expect(parts).toHaveLength(2);
  });

  it('"+ Add set" is offered one below the set limit', () => {
    const almost = structuredClone(todayTwoPrograms);
    const pushUps = almost.workouts[0]!.items.find((i) => i.name === 'Push-ups')!;
    pushUps.rows = Array.from({ length: MAX_SETS_PER_MOVEMENT - 1 }, (_, i) => ({
      set: i + 1,
      previous: null,
      logged: null,
    }));
    show(almost);
    expect(
      within(card('Morning habits', 'Push-ups')).getByRole('button', {
        name: DAY_COPY.addSetTo('Push-ups'),
      }),
    ).toBeTruthy();
  });

  it('a set the program cut, never logged, goes on a re-read; a logged one stays', async () => {
    const control = mount(todayTwoPrograms);
    const el = () => card('Morning habits', 'Push-ups');
    await press(setTick(el(), 'Push-ups', 1));
    const cut = structuredClone(control.plan);
    const pushUps = item(cut, 'Morning habits', 'Push-ups');
    pushUps.rows = pushUps.rows.filter((r) => r.set === 1);
    await act(async () => control.setPlan(cut));
    expect(bodyRows(el())).toHaveLength(1);
  });

  it('the ✓ takes focus when tapped, though a phone does not focus a tapped button', async () => {
    mount(todayTwoPrograms);
    const el = card('Morning habits', 'Push-ups');
    const reps = setField(el, 'Push-ups', 1, SPOKEN.reps);
    reps.focus();
    await act(async () => {
      fireEvent.click(setTick(el, 'Push-ups', 1));
    });
    expect(document.activeElement).toBe(setTick(card('Morning habits', 'Push-ups'), 'Push-ups', 1));
  });

  it('a row added here does not linger on a day that turns read-only', async () => {
    mount(todayTwoPrograms, {
      wrap: () => ({ logRow: async () => ({ ok: false, reason: ROW_REFUSAL.closed_day }) }),
    });
    const el = () => card('Morning habits', 'Push-ups');
    const sets = bodyRows(el()).length;
    await press(within(el()).getByRole('button', { name: DAY_COPY.addSetTo('Push-ups') }));
    await press(setTick(el(), 'Push-ups', 1));
    expect(bodyRows(el())).toHaveLength(sets);
  });

  it('no "+ Add set" at the set limit', () => {
    const full = structuredClone(todayTwoPrograms);
    const pushUps = full.workouts[0]!.items.find((i) => i.name === 'Push-ups')!;
    pushUps.rows = Array.from({ length: MAX_SETS_PER_MOVEMENT }, (_, i) => ({
      set: i + 1,
      previous: null,
      logged: null,
    }));
    show(full);
    expect(
      within(card('Morning habits', 'Push-ups')).queryByRole('button', {
        name: DAY_COPY.addSetTo('Push-ups'),
      }),
    ).toBeNull();
  });
});

/** The table's seen-only rows (`aria-hidden`): a small card's "Set N" and "Previous:" lines. */
const seenOnly = (el: HTMLElement) => [
  ...table(el).querySelectorAll('tbody tr[aria-hidden="true"]'),
];
const previousLines = (el: HTMLElement) =>
  seenOnly(el).filter((tr) => tr.textContent!.startsWith(DAY_COPY.previousLine));

describe("a small card's own lines, seen only (chunk 3a L1-6)", () => {
  it('each set has a "Set N" line above its row and a "Previous:" line under it, out of the accessibility tree', () => {
    show(todayTwoPrograms);
    const press = card('Heavy B', 'Push press');
    const plan = item(todayTwoPrograms, 'Heavy B', 'Push press');
    // One row per set to assistive technology, as at every width: the lines add none.
    expect(bodyRows(press)).toHaveLength(plan.rows.length);
    plan.rows.forEach((row, i) => {
      const setRow = bodyRows(press)[i]!;
      // Above it, "Set N" (its row header says the same to a screen reader).
      const above = setRow.previousElementSibling!;
      expect(above.getAttribute('aria-hidden')).toBe('true');
      expect(above.textContent).toBe(DAY_COPY.setLine(row.set));
      // Under it, Previous, in the parts the column shows.
      const under = setRow.nextElementSibling!;
      expect(under.getAttribute('aria-hidden')).toBe('true');
      expect(under.textContent).toBe(
        `${DAY_COPY.previousLine} ${valueParts(row.previous!).join(' ')}`,
      );
      // The Previous cell keeps its text for a screen reader.
      expect(within(setRow).getAllByRole('cell')[0]!.textContent).toBe(
        valueParts(row.previous!).join(' '),
      );
    });
  });

  it('no "Previous:" line for a set with no Previous (an added set), and none on a day that cannot be written', async () => {
    mount(todayTwoPrograms);
    const pushUps = () => card('Morning habits', 'Push-ups');
    const sets = item(todayTwoPrograms, 'Morning habits', 'Push-ups').rows.length;
    expect(previousLines(pushUps())).toHaveLength(sets);
    await press(within(pushUps()).getByRole('button', { name: DAY_COPY.addSetTo('Push-ups') }));
    expect(bodyRows(pushUps())).toHaveLength(sets + 1);
    expect(previousLines(pushUps())).toHaveLength(sets);
    cleanup();
    // A day that cannot be written whose rows DO carry a Previous (D33 hides it there), so this
    // half fails if the line's `showPrevious` guard goes.
    const readOnly = { ...todayTwoPrograms, writable: false };
    expect(readOnly.workouts.some((w) => w.items.some((i) => i.rows.some((r) => r.previous)))).toBe(
      true,
    );
    show(readOnly);
    expect(document.querySelectorAll('table').length).toBeGreaterThan(0);
    const lines = [...document.querySelectorAll('tbody tr[aria-hidden="true"]')];
    expect(lines.filter((tr) => tr.textContent!.startsWith(DAY_COPY.previousLine))).toEqual([]);
  });

  it('a status line stays directly under its set, before the "Previous:" line (the ✕ under the ✓)', async () => {
    mount(todayTwoPrograms);
    const press = () => card('Heavy B', 'Push press');
    const load = within(press()).getAllByRole('textbox')[0]!;
    fireEvent.change(load, { target: { value: 'abc' } });
    await act(async () => {
      fireEvent.click(setTick(press(), 'Push press', 1));
    });
    const setRow = bodyRows(press())[0]!;
    const next = setRow.nextElementSibling!;
    expect(next.getAttribute('aria-hidden')).toBeNull();
    expect(next.nextElementSibling!.textContent!.startsWith(DAY_COPY.previousLine)).toBe(true);
  });
});

describe('L7: "Remove set n" on an added set never logged (chunk 3a L1-5)', () => {
  const PUSH_UPS = 'Push-ups';
  const pushUps = () => card('Morning habits', PUSH_UPS);
  const sets = item(todayTwoPrograms, 'Morning habits', PUSH_UPS).rows.length;
  const added = sets + 1;
  const addSet = () =>
    within(pushUps()).queryByRole('button', { name: DAY_COPY.addSetTo(PUSH_UPS) });
  const removeSet = () =>
    within(pushUps()).queryByRole('button', { name: DAY_COPY.removeSetLabel(PUSH_UPS, added) });
  async function addOne() {
    await press(addSet()!);
    expect(bodyRows(pushUps())).toHaveLength(added);
  }

  it('takes "+ Add set"’s place; it removes the row, says so, and focus goes back to "+ Add set"', async () => {
    const control = mount(todayTwoPrograms);
    await addOne();
    expect(addSet()).toBeNull();
    const remove = removeSet()!;
    // The visible text starts its accessible name (WCAG 2.5.3); the name adds the item.
    expect(remove.textContent).toBe(DAY_COPY.removeSet(added));
    expect(DAY_COPY.removeSetLabel(PUSH_UPS, added).startsWith(DAY_COPY.removeSet(added))).toBe(
      true,
    );
    fireEvent.change(setField(pushUps(), PUSH_UPS, added, SPOKEN.reps), {
      target: { value: '12' },
    });

    await press(remove);
    expect(bodyRows(pushUps())).toHaveLength(sets);
    expect(status()).toBe(DAY_COPY.setRemoved(PUSH_UPS, added));
    expect(document.activeElement).toBe(addSet());
    expect(control.actions.logRow).not.toHaveBeenCalled();

    // The typed 12 went with it: the next added set opens empty.
    await addOne();
    expect(setField(pushUps(), PUSH_UPS, added, SPOKEN.reps).value).toBe('');
  });

  it('is gone once the set is logged, and a set ticked then un-ticked gets none: it was stored', async () => {
    mount(todayTwoPrograms);
    await addOne();
    fireEvent.change(setField(pushUps(), PUSH_UPS, added, SPOKEN.reps), {
      target: { value: '12' },
    });
    await press(setTick(pushUps(), PUSH_UPS, added));
    expect(removeSet()).toBeNull();
    expect(addSet()).toBeTruthy();

    await press(setTick(pushUps(), PUSH_UPS, added));
    expect(setTick(pushUps(), PUSH_UPS, added).getAttribute('aria-pressed')).toBe('false');
    expect(bodyRows(pushUps())).toHaveLength(added);
    // Its ✓ re-ticks it, so no Remove; it was stored, so it does not hold "+ Add set" back.
    expect(removeSet()).toBeNull();
    expect(addSet()).toBeTruthy();
  });

  it('after an extra set is un-ticked, "+ Add set" adds the next number, one at a time', async () => {
    mount(todayTwoPrograms);
    await addOne();
    await press(setTick(pushUps(), PUSH_UPS, added));
    await press(setTick(pushUps(), PUSH_UPS, added));

    await press(addSet()!);
    expect(bodyRows(pushUps())).toHaveLength(added + 1);
    expect(document.activeElement).toBe(setField(pushUps(), PUSH_UPS, added + 1, SPOKEN.reps));
    // The new one was never stored: it waits for its ✓, and can be removed.
    expect(addSet()).toBeNull();
    await press(
      within(pushUps()).getByRole('button', {
        name: DAY_COPY.removeSetLabel(PUSH_UPS, added + 1),
      }),
    );
    expect(bodyRows(pushUps())).toHaveLength(added);
    expect(document.activeElement).toBe(addSet());
  });

  it('"+ Add set" stays in place while an un-ticked extra set is ticked back', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    await addOne();
    await press(setTick(pushUps(), PUSH_UPS, added));
    await press(setTick(pushUps(), PUSH_UPS, added));
    const button = addSet();
    expect(button).toBeTruthy();

    hold.gate = held();
    await press(setTick(pushUps(), PUSH_UPS, added));
    expect(addSet()).toBe(button);
    await hold.gate.resolve();
    expect(setTick(pushUps(), PUSH_UPS, added).getAttribute('aria-pressed')).toBe('true');
    expect(addSet()).toBe(button);
  });

  it('is not offered after another phone un-ticks the set, once the page has shown it logged', async () => {
    const control = mount(todayTwoPrograms);
    await addOne();
    fireEvent.change(setField(pushUps(), PUSH_UPS, added, SPOKEN.reps), {
      target: { value: '12' },
    });
    await press(setTick(pushUps(), PUSH_UPS, added));
    const shown = item(control.plan, 'Morning habits', PUSH_UPS).rows.find((r) => r.set === added);
    expect(shown?.logged?.values.reps).toBe(12);

    // The fresh data after the other phone's un-tick: a writable day lists only the extra sets
    // logged. Nothing else "Remove set" reads says the set was stored; only `wasStored` does.
    const fresh = structuredClone(control.plan);
    const pushUpsRows = item(fresh, 'Morning habits', PUSH_UPS);
    pushUpsRows.rows = pushUpsRows.rows.filter((r) => r.set !== added);
    await act(async () => control.setPlan(fresh));
    expect(setTick(pushUps(), PUSH_UPS, added).getAttribute('aria-pressed')).toBe('false');
    expect(control.actions.untickRow).not.toHaveBeenCalled();
    expect(removeSet()).toBeNull();
    expect(addSet()).toBeTruthy();
  });

  it('is not offered while its ✓ is saving', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    await addOne();
    hold.gate = held();
    fireEvent.change(setField(pushUps(), PUSH_UPS, added, SPOKEN.reps), {
      target: { value: '12' },
    });
    await press(setTick(pushUps(), PUSH_UPS, added));
    expect(removeSet()).toBeNull();
    expect(addSet()).toBeNull();
    await hold.gate.resolve();
    expect(removeSet()).toBeNull();
  });

  it('is offered after a refusal that says nothing was stored, and clears its "not saved"', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    await addOne();
    hold.refuse = ROW_REFUSAL.not_scheduled;
    await press(setTick(pushUps(), PUSH_UPS, added));
    expect(
      within(pushUps()).getByText(refusalCopy(ROW_REFUSAL.not_scheduled, 'tick').message),
    ).toBeTruthy();
    expect(within(workout('Morning habits')).getByText(DAY_COPY.notSaved(1))).toBeTruthy();

    await press(removeSet()!);
    expect(bodyRows(pushUps())).toHaveLength(sets);
    expect(within(workout('Morning habits')).queryByText(DAY_COPY.notSaved(1))).toBeNull();
  });

  it.each([
    ['a `retry` refusal', ROW_REFUSAL.retry],
    ['an `own_hidden` refusal', ROW_REFUSAL.own_hidden],
    // Another phone logged this set (correctness review of L1-5, P1-1).
    ['a `slot_taken` refusal', ROW_REFUSAL.slot_taken],
  ] as const)('is never offered after %s: the set may be stored (UX P1-1)', async (_, reason) => {
    const { hold } = mountHeld(todayTwoPrograms);
    await addOne();
    hold.refuse = reason;
    await press(setTick(pushUps(), PUSH_UPS, added));
    expect(setTick(pushUps(), PUSH_UPS, added).getAttribute('aria-pressed')).toBe('false');
    expect(removeSet()).toBeNull();
    expect(addSet()).toBeNull();
  });

  it('is not offered while a tap is kept behind its ✓: the row shows un-ticked, but a write is going', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    await addOne();
    hold.gate = held();
    fireEvent.change(setField(pushUps(), PUSH_UPS, added, SPOKEN.reps), {
      target: { value: '12' },
    });
    await press(setTick(pushUps(), PUSH_UPS, added));
    // A second tap during the save is kept: the ✓ reads un-ticked at once (invariant 22).
    await press(setTick(pushUps(), PUSH_UPS, added));
    expect(setTick(pushUps(), PUSH_UPS, added).getAttribute('aria-pressed')).toBe('false');
    expect(removeSet()).toBeNull();
    await hold.gate.resolve();
  });

  it('is never offered after a ✓ whose answer was lost (the action threw)', async () => {
    mount(todayTwoPrograms, {
      wrap: () => ({
        logRow: async () => {
          throw new Error('offline');
        },
      }),
    });
    await addOne();
    await press(setTick(pushUps(), PUSH_UPS, added));
    expect(
      within(pushUps()).getByText(refusalCopy(ROW_REFUSAL.retry, 'tick').message),
    ).toBeTruthy();
    expect(removeSet()).toBeNull();
  });

  it('a prescribed set the page lists is never removable, logged or not', () => {
    mount(todayTwoPrograms);
    expect(
      within(pushUps()).queryByRole('button', { name: (name) => name.startsWith('Remove set') }),
    ).toBeNull();
  });
});

describe('a set card follows its rows at the tap, not the page (PERF-3 1a)', () => {
  /** Whether a class list carries every class of the tint. */
  const hasTint = (classes: string) =>
    TINT_CLASS.split(' ').every((c) => classes.split(/\s+/).includes(c));
  const tinted = (el: HTMLElement) => el.classList.contains(TINT_CLASS);
  const looksDone = (el: HTMLElement) => el.classList.contains(LOGGED_CARD_CLASS);
  const pushUps = () => card('Morning habits', 'Push-ups');
  const pushUpSets = item(todayTwoPrograms, 'Morning habits', 'Push-ups').rows.map((r) => r.set);
  const lastSet = pushUpSets[pushUpSets.length - 1]!;
  /** Ticks every Push-ups set but the last, each answered: the card is one ✓ from done. */
  async function allButLast() {
    for (const set of pushUpSets.slice(0, -1)) await press(setTick(pushUps(), 'Push-ups', set));
    expect(tinted(pushUps())).toBe(false);
  }

  it('the last set ticked tints the card while its write is still in flight', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    await allButLast();
    const gate = (hold.gate = held());
    await press(setTick(pushUps(), 'Push-ups', lastSet));
    expect(setTick(pushUps(), 'Push-ups', lastSet).getAttribute('aria-busy')).toBe('true');
    expect(looksDone(pushUps())).toBe(true);
    expect(tinted(pushUps())).toBe(true);
    await gate.resolve();
    expect(tinted(pushUps())).toBe(true);
  });

  it('un-ticking a set of a done card un-tints it while its write is still in flight', async () => {
    const { hold } = mountHeld(yesterdayHalfDone);
    openFolded();
    const neck = () => card('Morning habits', 'Neck bridge');
    expect(tinted(neck())).toBe(true);
    const gate = (hold.gate = held());
    await press(setTick(neck(), 'Neck bridge', 1));
    expect(setTick(neck(), 'Neck bridge', 1).getAttribute('aria-busy')).toBe('true');
    expect(looksDone(neck())).toBe(false);
    expect(tinted(neck())).toBe(false);
    await gate.resolve();
    expect(tinted(neck())).toBe(false);
  });

  it('a refused ✓ takes the tint back with the row', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    await allButLast();
    const gate = (hold.gate = held());
    hold.refuse = ROW_REFUSAL.retry;
    await press(setTick(pushUps(), 'Push-ups', lastSet));
    expect(tinted(pushUps())).toBe(true);
    await gate.resolve();
    expect(setTick(pushUps(), 'Push-ups', lastSet).getAttribute('aria-pressed')).toBe('false');
    // Not done, not merely untinted for the message: the refused set is not counted as logged.
    expect(looksDone(pushUps())).toBe(false);
    expect(tinted(pushUps())).toBe(false);
  });

  it('a ✓ refused as a closed day leaves no tint, with no message to hide it', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    await allButLast();
    const gate = (hold.gate = held());
    hold.refuse = ROW_REFUSAL.closed_day;
    await press(setTick(pushUps(), 'Push-ups', lastSet));
    await gate.resolve();
    expect(within(pushUps()).queryByRole('button', { name: isTick })).toBeNull();
    expect(looksDone(pushUps())).toBe(false);
    expect(tinted(pushUps())).toBe(false);
  });

  it('a row that leaves stops counting, and its write settling later reports nothing', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms);
    await allButLast();
    const gate = (hold.gate = held());
    hold.refuse = ROW_REFUSAL.retry;
    await press(setTick(pushUps(), 'Push-ups', lastSet));
    expect(tinted(pushUps())).toBe(true);
    // The program cuts the set (never logged in the page's data, so not kept), then puts it back.
    const before = structuredClone(control.plan);
    const cut = structuredClone(before);
    const cutItem = item(cut, 'Morning habits', 'Push-ups');
    cutItem.rows = cutItem.rows.filter((r) => r.set !== lastSet);
    await act(async () => control.setPlan(cut));
    expect(bodyRows(pushUps())).toHaveLength(pushUpSets.length - 1);
    await act(async () => control.setPlan(before));
    // A new row for the set, which reads the page's data: not logged, so the card is not done.
    expect(setTick(pushUps(), 'Push-ups', lastSet).getAttribute('aria-pressed')).toBe('false');
    expect(tinted(pushUps())).toBe(false);
    // Another phone logs the set; then the old row's held ✓ is refused. That row has left, so its
    // refusal must not un-tint a card whose rows all show logged.
    const elsewhere = structuredClone(before);
    const elsewhereItem = item(elsewhere, 'Morning habits', 'Push-ups');
    const first = elsewhereItem.rows[0]!.logged!;
    elsewhereItem.rows = elsewhereItem.rows.map((r) =>
      r.set === lastSet ? { ...r, logged: { ...first, entryPublicId: newId() } } : r,
    );
    await act(async () => control.setPlan(elsewhere));
    expect(tinted(pushUps())).toBe(true);
    await gate.resolve();
    expect(tinted(pushUps())).toBe(true);
  });

  it('a card agrees with a row the page’s data changed during its write', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms);
    await allButLast();
    const gate = (hold.gate = held());
    hold.refuse = ROW_REFUSAL.retry;
    await press(setTick(pushUps(), 'Push-ups', lastSet));
    // Another phone logs the set while this phone's ✓ is in flight; then this one is refused.
    const elsewhere = structuredClone(control.plan);
    const elsewhereItem = item(elsewhere, 'Morning habits', 'Push-ups');
    const first = elsewhereItem.rows[0]!.logged!;
    elsewhereItem.rows = elsewhereItem.rows.map((r) =>
      r.set === lastSet ? { ...r, logged: { ...first, entryPublicId: newId() } } : r,
    );
    await act(async () => control.setPlan(elsewhere));
    await gate.resolve();
    // The row shows the other phone's set as logged, so the card looks done with it.
    expect(setTick(pushUps(), 'Push-ups', lastSet).getAttribute('aria-pressed')).toBe('true');
    expect(looksDone(pushUps())).toBe(true);
  });

  it('a refused un-tick on a done card changes the card once, never tinting it under the message', async () => {
    const { hold } = mountHeld(yesterdayHalfDone);
    openFolded();
    const neck = () => card('Morning habits', 'Neck bridge');
    const gate = (hold.gate = held());
    hold.refuse = ROW_REFUSAL.retry;
    await press(setTick(neck(), 'Neck bridge', 1));
    expect(tinted(neck())).toBe(false);
    // Every class the card holds across the answer, including any React writes and replaces
    // before the paint (jsdom does not paint, so each DOM write stands for a frame that might).
    const el = neck();
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((batch) => records.push(...batch));
    observer.observe(el, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    await gate.resolve();
    records.push(...observer.takeRecords());
    observer.disconnect();
    expect(within(neck()).getByText(refusalCopy(ROW_REFUSAL.retry, 'untick').message)).toBeTruthy();
    const classes = [...records.map((r) => r.oldValue ?? ''), el.className];
    expect(classes.filter(hasTint)).toEqual([]);
    expect(records.length).toBeLessThanOrEqual(1);
    expect(looksDone(el)).toBe(true);
  });

  it('a ✓ commits the card’s tint in the same render as the row’s dashed ✓, not one after', async () => {
    // Pins `start`'s report: without it the layout effect still tints the card before the paint,
    // but one commit later, which a commit-time read sees.
    const out = { check: null as (() => void) | null, busyCommits: 0, behind: 0 };
    const { hold } = mountHeld(todayTwoPrograms, () => out.check?.());
    await allButLast();
    hold.gate = held();
    out.check = () => {
      const tick = setTick(pushUps(), 'Push-ups', lastSet);
      if (tick.getAttribute('aria-busy') !== 'true') return;
      out.busyCommits++;
      if (!tinted(pushUps())) out.behind++;
    };
    await press(setTick(pushUps(), 'Push-ups', lastSet));
    out.check = null;
    expect(out.busyCommits).toBeGreaterThan(0);
    expect(out.behind).toBe(0);
    await hold.gate.resolve();
  });

  it('a refused ✓ commits the card’s untint in the same render as the row’s empty ✓', async () => {
    // Pins `fail`'s report, as the test above pins `start`'s.
    const out = { check: null as (() => void) | null, emptyCommits: 0, behind: 0 };
    const { hold } = mountHeld(todayTwoPrograms, () => out.check?.());
    await allButLast();
    const gate = (hold.gate = held());
    hold.refuse = ROW_REFUSAL.retry;
    await press(setTick(pushUps(), 'Push-ups', lastSet));
    out.check = () => {
      if (setTick(pushUps(), 'Push-ups', lastSet).getAttribute('aria-pressed') !== 'false') return;
      out.emptyCommits++;
      if (looksDone(pushUps())) out.behind++;
    };
    await gate.resolve();
    out.check = null;
    expect(out.emptyCommits).toBeGreaterThan(0);
    expect(out.behind).toBe(0);
  });

  it('a row showing a message still keeps the tint off a card whose rows all show logged', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    await allButLast();
    // A refused un-tick: set 1 still shows logged, with its message.
    hold.refuse = ROW_REFUSAL.retry;
    await press(setTick(pushUps(), 'Push-ups', 1));
    expect(
      within(pushUps()).getByText(refusalCopy(ROW_REFUSAL.retry, 'untick').message),
    ).toBeTruthy();
    hold.refuse = null;
    const gate = (hold.gate = held());
    await press(setTick(pushUps(), 'Push-ups', lastSet));
    expect(looksDone(pushUps())).toBe(true);
    expect(tinted(pushUps())).toBe(false);
    await gate.resolve();
    expect(looksDone(pushUps())).toBe(true);
    expect(tinted(pushUps())).toBe(false);
  });
});

describe('a day that cannot be written', () => {
  it('a closed day: what was logged, with no Previous column, field, ✓ or Add set (D33)', () => {
    show(closedDayLoggedOnly);
    const neck = card('Morning habits', 'Neck bridge');
    expect(headers(neck)).toEqual([DAY_COPY.set, DAY_COPY.secHeader, `✓${DAY_COPY.logged}`]);
    expect(within(neck).queryAllByRole('textbox')).toHaveLength(0);
    expect(within(neck).queryAllByRole('button')).toHaveLength(0);
    const logged = item(closedDayLoggedOnly, 'Morning habits', 'Neck bridge').rows;
    expect(bodyRows(neck)).toHaveLength(logged.length);
    expect(within(bodyRows(neck)[0]!).getByText(DAY_COPY.logged)).toBeTruthy();
  });

  it('yesterday, writable, keeps the Previous column', () => {
    show(yesterdayHalfDone);
    expect(headers(card('Heavy A', 'DB bench press'))).toContain(DAY_COPY.previous);
  });

  it('future-preview renders read-only cards: items, no rows, and the workout’s size', () => {
    show(futurePreview);
    expect(screen.queryAllByRole('table')).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: isTick })).toHaveLength(0);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    for (const w of futurePreview.workouts) {
      expect(within(workout(w.name)).getByText(itemCountText(w.items.length))).toBeTruthy();
    }
  });
});

describe('supersets', () => {
  it('heavy-a-supersets renders linked supersets with their rest', () => {
    show(heavyASupersets);
    const heavyA = heavyASupersets.workouts.find((w) => w.name === 'Heavy A')!;
    const section = workout('Heavy A');
    for (const [group, letter] of [
      ['a', 'A'],
      ['b', 'B'],
    ] as const) {
      const list = within(section).getByRole('list', { name: DAY_COPY.superset(letter) });
      const names = heavyA.items.filter((i) => i.superset?.group === group).map((i) => i.name);
      expect(
        within(list)
          .getAllByRole('heading', { level: 4 })
          .map((h) => h.textContent),
      ).toEqual(names.map((name, i) => `${letter}${i + 1} ${name}`));
      expect(within(section).getByText(DAY_COPY.rest(heavyA.restAfter[group]!))).toBeTruthy();
    }
  });

  it('superset letters are ordinal: group b reads A1, A2 when group a is gone', () => {
    show(yesterdayEditedAfterLogging);
    const heavyA = yesterdayEditedAfterLogging.workouts.find((w) => w.name === 'Heavy A')!;
    expect(heavyA.items.some((i) => i.superset?.group === 'a')).toBe(false);
    expect(supersetLabels(heavyA.items).filter(Boolean)).toEqual(['A1', 'A2']);
    const list = within(workout('Heavy A')).getByRole('list', { name: DAY_COPY.superset('A') });
    expect(
      within(list)
        .getAllByRole('heading', { level: 4 })
        .map((h) => h.textContent),
    ).toEqual(['A1 Goblet squat', 'A2 Sprawls']);
  });
});

describe('a superset after an item is added above it', () => {
  it('keeps what was typed in it: the group is not remounted', async () => {
    const control = mount(todayTwoPrograms);
    const el = () => card('Heavy B', 'Push press');
    fireEvent.change(setField(el(), 'Push press', 1, SPOKEN.lb), { target: { value: '33' } });
    const next = structuredClone(control.plan);
    const heavyB = next.workouts.find((w) => w.name === 'Heavy B')!;
    const extra = structuredClone(heavyB.items.find((i) => i.name === 'Split squat')!);
    extra.prescriptionPublicId = '00000000-0000-7000-8000-0000000000f1';
    extra.name = 'Warm-up squat';
    heavyB.items.unshift(extra);
    await act(async () => control.setPlan(next));
    expect(setField(el(), 'Push press', 1, SPOKEN.lb).value).toBe('33');
  });
});

describe('a superset with one item shown', () => {
  it('keeps its container, label and rest, as v12 does', () => {
    const one = structuredClone(todayTwoPrograms);
    const heavyB = one.workouts.find((w) => w.name === 'Heavy B')!;
    heavyB.items = heavyB.items.filter((i) => i.name !== 'Inverted row');
    show(one);
    const list = within(workout('Heavy B')).getByRole('list', { name: DAY_COPY.superset('A') });
    expect(within(list).getByRole('heading', { level: 4 }).textContent).toBe('A1 Push press');
    expect(within(workout('Heavy B')).getByText(DAY_COPY.rest(heavyB.restAfter.a!))).toBeTruthy();
  });
});

describe('after the program was edited (D7)', () => {
  const plan = yesterdayEditedAfterLogging;

  it('an edited prescription shows the live one, and says what the logged rows were against', () => {
    show(plan);
    const bench = item(plan, 'Heavy A', 'DB bench press');
    const against = bench.rows.find((r) => r.logged)!.logged!.prescribedText;
    expect(against).not.toBe(bench.prescribedText);
    const el = card('Heavy A', 'DB bench press');
    expect(within(el).getByText(bench.prescribedText)).toBeTruthy();
    expect(within(el).getByText(DAY_COPY.loggedAgainst(against))).toBeTruthy();
  });

  it('a set logged beyond a reduced count still shows as a row', () => {
    show(plan);
    openFolded();
    const pushUps = item(plan, 'Morning habits', 'Push-ups');
    expect(pushUps.prescribedText).toBe('2 × 15');
    expect(bodyRows(card('Morning habits', 'Push-ups'))).toHaveLength(pushUps.rows.length);
    expect(pushUps.rows.length).toBeGreaterThan(2);
  });

  it('a removed item keeps its logged rows, with no fields, Previous or Add set, and ✓ to un-tick', () => {
    show(plan);
    const pull = item(plan, 'Heavy A', 'Pull-up');
    expect(pull.prescriptionPublicId).toBeNull();
    const el = card('Heavy A', 'Pull-up');
    expect(within(el).getByText(DAY_COPY.removed)).toBeTruthy();
    expect(within(el).queryAllByRole('textbox')).toHaveLength(0);
    expect(within(el).queryByRole('button', { name: DAY_COPY.addSetTo('Pull-up') })).toBeNull();
    // Previous is for choosing what to log; a removed item cannot be logged again.
    expect(headers(el)).not.toContain(DAY_COPY.previous);
    expect(bodyRows(el)).toHaveLength(pull.rows.length);
    expect(setTick(el, 'Pull-up', 1).getAttribute('aria-pressed')).toBe('true');
  });

  it('a removed item’s set un-ticks to its kept numbers, and ticks back the same entry', async () => {
    const control = mount(plan);
    const el = () => card('Heavy A', 'Pull-up');
    const logged = item(plan, 'Heavy A', 'Pull-up').rows[0]!.logged!;
    await press(setTick(el(), 'Pull-up', 1));
    expect(setTick(el(), 'Pull-up', 1).getAttribute('aria-pressed')).toBe('false');
    expect(within(bodyRows(el())[0]!).getByText(String(logged.values.reps))).toBeTruthy();
    await press(setTick(el(), 'Pull-up', 1));
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.logRow).not.toHaveBeenCalled();
  });

  it('🔴 an un-ticked load logged in another unit must be typed again: never the prescription’s (H9)', async () => {
    const changed = structuredClone(yesterdayHalfDone);
    const bench = changed.workouts
      .find((w) => w.name === 'Heavy A')!
      .items.find((i) => i.name === 'DB bench press')!;
    bench.unit = 'kg';
    bench.target = { ...bench.target, quantities: [{ ...lb(30), unit: 'kg' }] };
    const control = mount(changed);
    const el = () => card('Heavy A', 'DB bench press');
    await press(setTick(el(), 'DB bench press', 1));
    // The field is in kg: the lb number is not put in it.
    expect(setField(el(), 'DB bench press', 1, unitSpoken('kg')).value).toBe('');
    // 12d-iii: the row's line survives the un-tick and says what it held, in words, and that the ✓
    // puts it back. It asks for no conversion (plan U1.2). The ✓ and the load field point at it.
    const line = (canPutBack: boolean) =>
      DAY_COPY.otherUnit(unitSpoken('lb'), unitSpoken('kg'), {
        noun: DAY_COPY.otherUnitNoun.load,
        unticked: { was: spokenValues({ quantities: [lb(27.5)] }), canPutBack },
      });
    expect(line(true)).not.toMatch(/enter/i);
    expect(describedTexts(setTick(el(), 'DB bench press', 1))).toContain(line(true));
    expect(describedTexts(setField(el(), 'DB bench press', 1, unitSpoken('kg')))).toContain(
      line(true),
    );
    // Only the reps fixed, the load left blank: before H9 (12d-ii) this ✓ sent no load and the
    // writer stored the prescription's 30 kg for a lift logged in lb. Now nothing is sent, and the
    // row asks for the weight.
    fireEvent.change(setField(el(), 'DB bench press', 1, SPOKEN.reps), { target: { value: '7' } });
    // Typed over, the ✓ no longer puts it back: the line stops offering it.
    expect(describedTexts(setTick(el(), 'DB bench press', 1))).toContain(line(false));
    await press(setTick(el(), 'DB bench press', 1));
    expect(control.actions.logRow).not.toHaveBeenCalled();
    // The refusal names both units; the line steps aside rather than stack a second message.
    expect(describedTexts(setTick(el(), 'DB bench press', 1))).not.toContain(line(false));
    // Both units named, so the old unit's number is not typed into the new unit's field.
    const load = setField(el(), 'DB bench press', 1, unitSpoken('kg'));
    expect(
      within(el()).getByText(
        DAY_COPY.retypeLoad(spokenValues({ quantities: [lb(27.5)] }), unitSpoken('kg')),
      ),
    ).toBeTruthy();
    expect(load.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(load);
    // No prescription shows in the field: an empty ✓ here is refused, not filled.
    expect(load.getAttribute('placeholder')).toBeNull();
    // Typed, it is sent as typed, in the item's unit.
    fireEvent.change(setField(el(), 'DB bench press', 1, unitSpoken('kg')), {
      target: { value: '12.5' },
    });
    await press(setTick(el(), 'DB bench press', 1));
    const sent = control.actions.logRow.mock.calls[0]![0].values;
    expect(sent.quantities).toEqual([{ ...lb(12.5), unit: 'kg' }]);
    expect(sent.reps).toBe(7);
    // Logged in kg now: set 1 has no other-unit line any more.
    expect(
      describedTexts(setTick(el(), 'DB bench press', 1)).some((t) =>
        t.includes(DAY_COPY.otherUnitNoun.load),
      ),
    ).toBe(false);
  });

  it('H9 ends once the row is logged again: a later un-tick, now in the item’s unit, fills as D13 says', async () => {
    const changed = structuredClone(yesterdayHalfDone);
    const bench = changed.workouts
      .find((w) => w.name === 'Heavy A')!
      .items.find((i) => i.name === 'DB bench press')!;
    bench.unit = 'kg';
    bench.target = { ...bench.target, quantities: [{ ...lb(30), unit: 'kg' }] };
    const control = mount(changed);
    const el = () => card('Heavy A', 'DB bench press');
    const load = () => setField(el(), 'DB bench press', 1, unitSpoken('kg'));
    await press(setTick(el(), 'DB bench press', 1)); // un-tick the lb row
    fireEvent.change(load(), { target: { value: '12.5' } });
    await press(setTick(el(), 'DB bench press', 1)); // logged again, in kg
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    await press(setTick(el(), 'DB bench press', 1)); // un-tick the kg row
    fireEvent.change(load(), { target: { value: '' } });
    await press(setTick(el(), 'DB bench press', 1));
    expect(control.actions.logRow).toHaveBeenCalledTimes(2);
    expect(control.actions.logRow.mock.calls[1]![0].values.quantities).toEqual([]);
  });

  it('a same-unit row still fills an empty load from the prescription after an un-tick (D13 unchanged)', async () => {
    const control = mount(yesterdayHalfDone);
    const el = () => card('Heavy A', 'DB bench press');
    await press(setTick(el(), 'DB bench press', 1));
    fireEvent.change(setField(el(), 'DB bench press', 1, SPOKEN.lb), { target: { value: '' } });
    fireEvent.change(setField(el(), 'DB bench press', 1, SPOKEN.reps), { target: { value: '7' } });
    await press(setTick(el(), 'DB bench press', 1));
    const sent = control.actions.logRow.mock.calls[0]![0].values;
    expect(sent.quantities).toEqual([]);
    expect(sent.reps).toBe(7);
  });

  it('🔴 an un-ticked number is cleared if the item’s unit changes after, and still re-ticks', async () => {
    const control = mount(yesterdayHalfDone);
    const el = () => card('Heavy A', 'DB bench press');
    await press(setTick(el(), 'DB bench press', 1));
    expect(setField(el(), 'DB bench press', 1, SPOKEN.lb).value).not.toBe('');
    const next = structuredClone(control.plan);
    item(next, 'Heavy A', 'DB bench press').unit = 'kg';
    await act(async () => control.setPlan(next));
    expect(setField(el(), 'DB bench press', 1, unitSpoken('kg')).value).toBe('');
    await press(setTick(el(), 'DB bench press', 1));
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.logRow).not.toHaveBeenCalled();
  });

  it('a removed item whose every set is un-ticked keeps its card when the page drops it', async () => {
    const control = mount(plan);
    const el = () => card('Heavy A', 'Pull-up');
    const sets = item(plan, 'Heavy A', 'Pull-up').rows.map((r) => r.set);
    for (const set of sets) await press(setTick(el(), 'Pull-up', set));
    const next = structuredClone(control.plan);
    const heavyA = next.workouts.find((w) => w.name === 'Heavy A')!;
    heavyA.items = heavyA.items.filter((i) => i.name !== 'Pull-up');
    await act(async () => control.setPlan(next));
    expect(setTick(el(), 'Pull-up', sets[0]!).getAttribute('aria-pressed')).toBe('false');
    await press(setTick(el(), 'Pull-up', sets[0]!));
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
  });

  it('a removed item dropped by the page while still logged here neither looks done nor pressed', async () => {
    const control = mount(plan);
    const next = structuredClone(control.plan);
    const heavyA = next.workouts.find((w) => w.name === 'Heavy A')!;
    heavyA.items = heavyA.items.filter((i) => i.name !== 'Pull-up');
    await act(async () => control.setPlan(next));
    const el = card('Heavy A', 'Pull-up');
    expect(el.classList.contains(LOGGED_CARD_CLASS)).toBe(false);
    expect(el.classList.contains(TINT_CLASS)).toBe(false);
    expect(setTick(el, 'Pull-up', 1).getAttribute('aria-pressed')).toBe('false');
  });

  it('a load logged in another unit than the item’s now keeps its unit (D7)', () => {
    const changed = structuredClone(yesterdayHalfDone);
    const bench = changed.workouts
      .find((w) => w.name === 'Heavy A')!
      .items.find((i) => i.name === 'DB bench press')!;
    bench.unit = 'kg';
    show(changed);
    const logged = bench.rows[0]!.logged!.values.quantities[0]!;
    const row = bodyRows(card('Heavy A', 'DB bench press'))[0]!;
    // The eye reads the code (`27.5 lb`); a screen reader hears the word (12d-iii, plan U2.5).
    const code = within(row).getByText(unitSuffix(logged.unit));
    expect(code.getAttribute('aria-hidden')).toBe('true');
    const cell = code.parentElement!.cloneNode(true) as HTMLElement;
    cell.querySelectorAll('.sr-only').forEach((el) => el.remove());
    expect(cell.textContent).toBe(quantityText(logged.value, logged.unit));
    expect(within(row).getByText(unitSpoken(logged.unit)).className).toContain('sr-only');
  });
});

describe('the coach label (12c-ii, D40)', () => {
  const plan = coachLabelProgramEndingToday;
  const barbell = plan.workouts.find((w) => w.name === 'Barbell day')!;

  it('a movement the library labels for a coach shows the label under its name, outside the heading', () => {
    show(plan);
    const supervised = barbell.items.find((i) => i.supervision)!;
    const item = card(barbell.name, supervised.name);
    // The heading's name stays the movement's: the rows are found by it (`e2e/steps.ts`).
    const heading = within(item).getByRole('heading', { level: 4, name: supervised.name });
    const label = within(item).getByText(SUPERVISION_LABELS[supervised.supervision!]);
    expect(heading.contains(label)).toBe(false);
    expect(heading.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The ✓'s name is unchanged: the label informs and never gates the row.
    const ticks = within(item).getAllByRole('button', {
      name: new RegExp(`^${DAY_COPY.logLabel(supervised.name)}`),
    });
    expect(ticks.length).toBeGreaterThan(0);
  });

  it('a movement without the label shows none', () => {
    show(plan);
    for (const other of barbell.items.filter((i) => !i.supervision)) {
      expect(
        within(card(barbell.name, other.name)).queryByText(SUPERVISION_LABELS.coach),
      ).toBeNull();
    }
  });

  it('the label stays on an item whose prescription was removed, on the logged tint', () => {
    show(plan);
    const removed = plan.workouts.flatMap((w) =>
      w.items.filter((i) => i.prescriptionPublicId === null && i.supervision),
    );
    expect(removed.length).toBeGreaterThan(0);
    const workoutName = plan.workouts.find((w) => w.items.includes(removed[0]!))!.name;
    expect(
      within(card(workoutName, removed[0]!.name)).getByText(SUPERVISION_LABELS.coach),
    ).toBeTruthy();
  });
});

describe('L4: an empty reps field copies the set before (chunk 3a § L1-2)', () => {
  // Heavy B's Push press: four sets of 6 reps at 20 lb, none logged.
  const NAME = 'Push press';
  const pp = () => card('Heavy B', NAME);
  const reps = (set: number) => setField(pp(), NAME, set, SPOKEN.reps);
  const tickOf = (set: number) => setTick(pp(), NAME, set);
  /** What a logged set's reps cell says of a copy ("as set 1", "copied"), or null. */
  const noteOf = (set: number) =>
    tickOf(set)
      .closest('tr')!
      .querySelector('span.block, label.block')
      ?.textContent?.replace(/ /g, ' ') ?? null;
  const line = (from: number, to: number, n: number, value: number) =>
    DAY_COPY.copyLine(from, to, n, String(value));
  async function logSet(set: number, value: string) {
    fireEvent.change(reps(set), { target: { value } });
    await press(tickOf(set));
  }

  it('is off unless the page copies: the placeholder stays the prescription’s, and no line', async () => {
    mount(todayTwoPrograms);
    await logSet(1, '8');
    expect(reps(2).getAttribute('placeholder')).toBe('6');
    expect(within(pp()).queryByText(line(2, 4, 1, 8))).toBeNull();
    expect(describedTexts(reps(2))).toEqual([]);
  });

  it('shows the copy as a muted placeholder, never a value, described by its hint, with the copy line', async () => {
    mount(todayTwoPrograms, { copiesReps: true });
    // Nothing logged before set 2 yet: the prescription's, as today.
    expect(reps(2).getAttribute('placeholder')).toBe('6');
    await logSet(1, '8');
    expect(within(pp()).getByText(line(2, 4, 1, 8)).tagName).toBe('P');
    for (const set of [2, 3, 4]) {
      expect(reps(set).getAttribute('placeholder')).toBe('8');
      expect(reps(set).value).toBe('');
      expect(reps(set).className.split(/\s+/)).toContain('placeholder:text-muted-foreground');
      // One sentence each, not the line again (plan § L1-2; #1066 UX P2-2).
      expect(describedTexts(reps(set))).toEqual([DAY_COPY.repsHint(8, 1)]);
    }
    // Reps only, never a load.
    expect(setField(pp(), NAME, 2, SPOKEN.lb).getAttribute('placeholder')).toBe('20');
    // Typed over, the field is described by nothing of the copy, and keeps what was typed.
    fireEvent.change(reps(2), { target: { value: '7' } });
    expect(reps(2).value).toBe('7');
    expect(describedTexts(reps(2))).toEqual([]);
    // The line still names the sets that copy: set 2 is typed, so 3–4.
    expect(within(pp()).getByText(line(3, 4, 1, 8))).toBeTruthy();
  });

  it('a copy equal to the prescription’s reps is no copy: no line, the prescription’s placeholder', async () => {
    mount(todayTwoPrograms, { copiesReps: true });
    await logSet(1, '6');
    expect(reps(2).getAttribute('placeholder')).toBe('6');
    expect(describedTexts(reps(2))).toEqual([]);
    expect(within(pp()).queryByText(/copy set/)).toBeNull();
  });

  it('an empty ✓ sends no reps, shows the copy "as set 1", and says it was copied', async () => {
    const control = mount(todayTwoPrograms, { copiesReps: true });
    await logSet(1, '8');
    await press(tickOf(2));
    // The muted number is never sent: the writer fills it, stored `copied` (value-origins.ts).
    expect(control.actions.logRow.mock.calls[1]![0].values).toEqual({ quantities: [] });
    expect(within(tickOf(2).closest('tr')!).getByText('8')).toBeTruthy();
    expect(noteOf(2)).toBe(DAY_COPY.asSet(1));
    expect(status()).toBe(DAY_COPY.announce.loggedCopied(DAY_COPY.setLabel(NAME, 2), 1));
    // The page's data has caught up (the fake stores the origin): it still says so.
    const stored = item(control.plan, 'Heavy B', NAME).rows.find((r) => r.set === 2)!.logged;
    expect(stored?.origins?.reps).toEqual({ origin: 'copied', set: 1 });
    expect(noteOf(2)).toBe(DAY_COPY.asSet(1));
    // Set 1 typed, never copied: nothing under it.
    expect(noteOf(1)).toBeNull();
  });

  it('a number typed equal to the copy is typed: no note, and a plain sentence', async () => {
    const control = mount(todayTwoPrograms, { copiesReps: true });
    await logSet(1, '8');
    await logSet(2, '8');
    expect(control.actions.logRow.mock.calls[1]![0].values).toEqual({ quantities: [], reps: 8 });
    expect(noteOf(2)).toBeNull();
    expect(status()).toBe(DAY_COPY.announce.logged(DAY_COPY.setLabel(NAME, 2)));
  });

  it('reads "copied" once set 1 is un-ticked, and "as set 1" again when it is ticked back', async () => {
    mount(todayTwoPrograms, { copiesReps: true });
    await logSet(1, '8');
    await press(tickOf(2));
    await press(tickOf(1));
    expect(tickOf(1).getAttribute('aria-pressed')).toBe('false');
    expect(noteOf(2)).toBe(DAY_COPY.copied);
    // Set 1's field holds 8 again (L5): ✓ untouched re-ticks it.
    await press(tickOf(1));
    expect(noteOf(2)).toBe(DAY_COPY.asSet(1));
  });

  it('an un-ticked copied set ✓’d back unchanged keeps "as set 1"', async () => {
    const control = mount(todayTwoPrograms, { copiesReps: true });
    await logSet(1, '8');
    await press(tickOf(2));
    await press(tickOf(2));
    expect(reps(2).value).toBe('8');
    await press(tickOf(2));
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
    expect(noteOf(2)).toBe(DAY_COPY.asSet(1));
  });

  it('where the page offers Change, the note sits under the logged reps field until it is typed over', async () => {
    mount(todayTwoPrograms, { copiesReps: true, change: true });
    await logSet(1, '8');
    await press(tickOf(2));
    // A logged set's reps are a Change field here (the live page's shape since 12d).
    expect(reps(2).value).toBe('8');
    expect(noteOf(2)).toBe(DAY_COPY.asSet(1));
    // The note describes the field and sits inside its 44px box, over its bottom padding, so the
    // row keeps its height when the save answers (#1066 UX P1-1, P2-3); taps pass through it.
    const note = tickOf(2).closest('tr')!.querySelector('span.block')!;
    expect(describedTexts(reps(2))).toContain(note.textContent);
    expect(note.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['absolute', 'pointer-events-none']),
    );
    expect(reps(2).className.split(/\s+/)).toEqual(expect.arrayContaining(['h-11', 'pb-4']));
    fireEvent.change(reps(2), { target: { value: '9' } });
    expect(noteOf(2)).toBeNull();
    // Typed over, no padding is kept for it.
    expect(reps(2).className.split(/\s+/)).not.toContain('pb-4');
  });

  it('names only the sets that copy: a typed set between them splits the line', async () => {
    mount(todayTwoPrograms, { copiesReps: true });
    await logSet(1, '8');
    fireEvent.change(reps(3), { target: { value: '7' } });
    expect(within(pp()).getByText(line(2, 2, 1, 8))).toBeTruthy();
    expect(within(pp()).getByText(line(4, 4, 1, 8))).toBeTruthy();
    expect(within(pp()).queryByText(line(2, 4, 1, 8))).toBeNull();
  });

  it('copies what the writer will hold, not what a tap kept behind a save shows (#1066 F1)', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms, undefined, { copiesReps: true });
    await logSet(1, '8');
    const gate = (hold.gate = held());
    await logSet(2, '10');
    // A second tap a second later: an un-tick kept until set 2's save answers and sent after it,
    // so set 3's ✓, sent before it, is filled by the writer from set 2's 10.
    await press(tickOf(2));
    expect(reps(3).getAttribute('placeholder')).toBe('10');
    expect(within(pp()).getByText(line(3, 4, 2, 10))).toBeTruthy();
    await press(tickOf(3));
    expect(noteOf(3)).toBe(DAY_COPY.asSet(2));
    await gate.resolve();
    const stored = item(control.plan, 'Heavy B', NAME).rows.find((r) => r.set === 3)!.logged;
    expect(stored?.values.reps).toBe(10);
    expect(stored?.origins?.reps).toEqual({ origin: 'copied', set: 2 });
    // Set 2's kept un-tick has gone through: set 3 keeps 10, no longer what set 2 shows.
    await waitFor(() => expect(control.actions.untickRow).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(noteOf(3)).toBe(DAY_COPY.copied));
  });

  it('while a Change to set 1 saves, set 2 offers its new reps, the ones a ✓ then stores', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms, undefined, {
      copiesReps: true,
      change: true,
    });
    await logSet(1, '10');
    expect(reps(2).getAttribute('placeholder')).toBe('10');
    const gate = (hold.gate = held());
    // A ✓ tap while a number is typed over saves the Change.
    await logSet(1, '12');
    expect(control.actions.amendRow).toHaveBeenCalledTimes(1);
    expect(reps(2).getAttribute('placeholder')).toBe('12');
    expect(describedTexts(reps(2))).toEqual([DAY_COPY.repsHint(12, 1)]);
    await press(tickOf(2));
    await gate.resolve();
    const stored = item(control.plan, 'Heavy B', NAME).rows.find((r) => r.set === 2)!.logged;
    expect(stored?.values.reps).toBe(12);
    expect(stored?.origins?.reps).toEqual({ origin: 'copied', set: 1 });
  });

  it('a refused Change to set 1 puts set 2 back to the reps that are stored', async () => {
    const { hold } = mountHeld(todayTwoPrograms, undefined, { copiesReps: true, change: true });
    await logSet(1, '10');
    const gate = (hold.gate = held());
    await logSet(1, '12');
    expect(reps(2).getAttribute('placeholder')).toBe('12');
    hold.refuse = ROW_REFUSAL.retry;
    await gate.resolve();
    expect(reps(2).getAttribute('placeholder')).toBe('10');
  });

  it('a fast ✓ on set 3 while set 2 saves copies what set 2 shows, not the page’s data', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms, undefined, { copiesReps: true });
    const gate = (hold.gate = held());
    await logSet(2, '9');
    expect(tickOf(2).getAttribute('aria-busy')).toBe('true');
    expect(reps(3).getAttribute('placeholder')).toBe('9');
    expect(describedTexts(reps(3))).toEqual([DAY_COPY.repsHint(9, 2)]);
    expect(within(pp()).getByText(line(3, 4, 2, 9))).toBeTruthy();
    // Set 1, before any logged set, copies nothing.
    expect(reps(1).getAttribute('placeholder')).toBe('6');
    await press(tickOf(3));
    expect(control.actions.logRow.mock.calls[1]![0]).toMatchObject({ set: 3 });
    expect(control.actions.logRow.mock.calls[1]![0].values).toEqual({ quantities: [] });
    expect(noteOf(3)).toBe(DAY_COPY.asSet(2));
    await gate.resolve();
    const stored = item(control.plan, 'Heavy B', NAME).rows.find((r) => r.set === 3)!.logged;
    expect(stored?.values.reps).toBe(9);
    expect(stored?.origins?.reps).toEqual({ origin: 'copied', set: 2 });
    expect(noteOf(3)).toBe(DAY_COPY.asSet(2));
  });
});
