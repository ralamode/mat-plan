// @vitest-environment jsdom
import {
  emptyWeek,
  PROGRAM_REFUSAL,
  SLOT_LABEL_MAX,
  type ProgramActions,
  type ProgramView,
} from '@mat-plan/shared';
import { familyProgram, newProgramEmpty } from '@mat-plan/shared/program/fixtures';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

import {
  addedOnText,
  BUILDER_COPY,
  EDITOR_COPY,
  hasItLabel,
  labelSetText,
  addOnLabel,
  moveOnLabel,
  removedRowText,
  removeFromLabel,
  restoredText,
  undoLabel,
  WEEK_COPY,
} from '../builder-text';
import { weekdayName } from '@/lib/date';
import { ProgramScreen } from '../program-screen';
import { tapClock } from '../test-taps';

afterEach(() => {
  cleanup();
  refresh.mockClear();
});

const id = (name: string) => familyProgram.workouts.find((w) => w.name === name)!.workoutPublicId;
const HEAVY_A = id('Heavy A');
const HEAVY_B = id('Heavy B');

function actions(extra: Partial<ProgramActions> = {}): ProgramActions {
  return {
    createProgram: vi.fn(),
    renameProgram: vi.fn(),
    saveWorkout: vi.fn(),
    saveWeek: vi.fn().mockResolvedValue({ ok: true }),
    copyWorkout: vi.fn(),
    newItem: vi.fn(),
    ...extra,
  };
}
const page = (extra: Partial<ProgramActions> = {}, program: ProgramView = familyProgram) => {
  const all = actions(extra);
  const view = render(<ProgramScreen program={program} actions={all} />);
  return { all, view };
};
/** A day's block: its heading row and its slots. */
const day = (weekday: number) =>
  screen.getByRole('heading', { level: 3, name: new RegExp(`^${weekdayName(weekday)}`) })
    .parentElement!.parentElement!;
/** The label field open under a slot's text, not the add form's: that one is in no row. */
const labelField = (text: HTMLElement) =>
  within(text.closest('li')!).queryByLabelText<HTMLInputElement>(/^Label/);
const slotNames = (weekday: number) =>
  within(day(weekday))
    .queryAllByRole('listitem')
    .map((li) =>
      li
        .querySelector('button')
        ?.textContent?.replace(`${WEEK_COPY.editLabel}: `, '')
        .replace('✎', ''),
    );
const sent = (all: ProgramActions, call = 0) => vi.mocked(all.saveWeek).mock.calls[call]![0].days;
const status = () => screen.getByRole('status').textContent;
const alerts = () =>
  screen
    .getAllByRole('alert')
    .map((el) => el.textContent)
    .filter(Boolean);
/** A save that waits until the test answers it. */
function held() {
  const answers: ((value: { ok: true } | { ok: false; reason: string }) => void)[] = [];
  const saveWeek = vi.fn(
    () => new Promise((resolve) => answers.push(resolve as (typeof answers)[number])),
  );
  return { saveWeek: saveWeek as unknown as ProgramActions['saveWeek'], answers };
}
const SATURDAY = ['MorningMorning habits', 'After lunchHeavy B', 'EveningConditioning'];

describe('the week editor (FAM-1 10)', () => {
  it('+ Add opens a form under the day: the workout has no default, and Add waits for one', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: addOnLabel(1) }));
    const form = screen.getByRole('form', { name: addOnLabel(1) });
    const select = within(form).getByLabelText(WEEK_COPY.workout) as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(document.activeElement).toBe(select);
    expect(
      within(form).getByRole('button', { name: WEEK_COPY.addButton }).getAttribute('aria-disabled'),
    ).toBe('true');
    expect(within(form).getByRole('option', { name: 'Heavy A (already on Monday)' })).toBeTruthy();
  });

  it('adding to several days skips the days that have it, and says so', async () => {
    const { all } = page();
    fireEvent.click(screen.getByRole('button', { name: addOnLabel(1) }));
    const form = screen.getByRole('form', { name: addOnLabel(1) });
    fireEvent.change(within(form).getByLabelText(WEEK_COPY.workout), {
      target: { value: HEAVY_A },
    });
    // Monday and Friday have it: shown ticked, and inactive.
    const monday = within(form).getByRole('checkbox', { name: hasItLabel(1) });
    expect(monday.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(within(form).getByRole('checkbox', { name: 'Tuesday' }));
    fireEvent.click(within(form).getByRole('checkbox', { name: 'Sunday' }));
    fireEvent.click(within(form).getByRole('button', { name: WEEK_COPY.addButton }));
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalledTimes(1));
    const days = sent(all);
    expect(days[2].at(-1)).toEqual({ workoutPublicId: HEAVY_A, label: null });
    expect(days[0]).toEqual([{ workoutPublicId: HEAVY_A, label: null }]);
    expect(days[1]).toEqual(familyProgram.week[1]);
    await waitFor(() => expect(status()).toBe(addedOnText('Heavy A', [2, 0], [1, 5])));
    expect(status()).toBe('Heavy A added on Tue and Sun. Already on Mon and Fri, so skipped.');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: addOnLabel(1) }));
  });

  it('only days that have it: the form says to pick another, focuses one, and sends nothing', () => {
    const { all } = page();
    fireEvent.click(screen.getByRole('button', { name: addOnLabel(1) }));
    const form = screen.getByRole('form', { name: addOnLabel(1) });
    fireEvent.change(within(form).getByLabelText(WEEK_COPY.workout), {
      target: { value: HEAVY_A },
    });
    const label = within(form).getByLabelText(/^Label/);
    label.focus();
    // Whether the refusal is on screen each time focus lands: the day it lands on is described by it.
    const saidOnFocus: boolean[] = [];
    form.addEventListener('focusin', () =>
      saidOnFocus.push(within(form).queryByRole('alert') !== null),
    );
    fireEvent.submit(form);
    expect(saidOnFocus).toEqual([true]);
    const said = within(form).getByRole('alert');
    expect(said.textContent).toBe(WEEK_COPY.pickADay);
    // Monday has it, so Tuesday is the first day that can be ticked.
    expect(document.activeElement).toBe(within(form).getByRole('checkbox', { name: 'Tuesday' }));

    // Refused again, from the label again: a new alert, so it is heard, and focus moves again.
    label.focus();
    fireEvent.submit(form);
    expect(within(form).getByRole('alert')).not.toBe(said);
    expect(document.activeElement).toBe(within(form).getByRole('checkbox', { name: 'Tuesday' }));
    expect(all.saveWeek).not.toHaveBeenCalled();

    // A day ticked takes the refusal away; the hint in its place is not an alert.
    fireEvent.click(within(form).getByRole('checkbox', { name: 'Tuesday' }));
    expect(within(form).queryByRole('alert')).toBeNull();
    expect(within(form).getByText(WEEK_COPY.oncePerDay)).toBeTruthy();
  });

  it('a workout on every day: the refusal focuses the first day', () => {
    const everyDay = { workoutPublicId: HEAVY_A, name: 'Heavy A', label: null };
    const week = Object.fromEntries(
      Object.keys(familyProgram.week).map((day) => [day, [everyDay]]),
    ) as unknown as ProgramView['week'];
    page({}, { ...familyProgram, week });
    fireEvent.click(screen.getByRole('button', { name: addOnLabel(1) }));
    const form = screen.getByRole('form', { name: addOnLabel(1) });
    fireEvent.change(within(form).getByLabelText(WEEK_COPY.workout), {
      target: { value: HEAVY_A },
    });
    fireEvent.submit(form);
    expect(within(form).getByRole('alert').textContent).toBe(WEEK_COPY.pickADay);
    expect(document.activeElement).toBe(
      within(form).getByRole('checkbox', { name: hasItLabel(1) }),
    );
  });

  it('a held Enter in the add form submits once', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: addOnLabel(1) }));
    const form = screen.getByRole('form', { name: addOnLabel(1) });
    const tuesday = within(form).getByRole('checkbox', { name: 'Tuesday' });
    // `fireEvent` answers false when the browser's own action (here, the submit) was prevented.
    expect(fireEvent.keyDown(tuesday, { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(tuesday, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(tuesday, { key: 'a', repeat: true })).toBe(true);
  });

  it('↑ moves a slot up within its day, saves the whole week, and keeps focus on the button', async () => {
    const { all } = page();
    // Nothing focused, as Safari leaves it after a tap: the editor must put focus on the button.
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    expect(slotNames(6)).toEqual([
      'After lunchHeavy B',
      'MorningMorning habits',
      'EveningConditioning',
    ]);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }),
    );
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalled());
    expect(sent(all)[6].map((s) => s.workoutPublicId)[0]).toBe(HEAVY_B);
  });

  it('✕ leaves "… removed · Undo" in place; Undo puts it back where it was', async () => {
    const { all } = page();
    const clock = tapClock();
    clock.tap(screen.getByRole('button', { name: removeFromLabel('Heavy B', 6) }));
    const undo = within(day(6)).getByRole('button', { name: undoLabel('Heavy B', 6) });
    expect(document.activeElement).toBe(undo);
    expect(within(day(6)).getByText(removedRowText('Heavy B'))).toBeTruthy();
    // The row stays where the slot was: second, between the other two.
    expect(slotNames(6)).toEqual(['MorningMorning habits', WEEK_COPY.undo, 'EveningConditioning']);
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalledTimes(1));
    expect(sent(all)[6].map((s) => s.workoutPublicId)).not.toContain(HEAVY_B);
    // A double tap on ✕ lands on Undo: it is the same tap.
    clock.again(undo);
    expect(all.saveWeek).toHaveBeenCalledTimes(1);
    clock.tap(within(day(6)).getByRole('button', { name: undoLabel('Heavy B', 6) }));
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalledTimes(2));
    expect(sent(all, 1)).toEqual(familyProgram.week);
    expect(slotNames(6)).toEqual([
      'MorningMorning habits',
      'After lunchHeavy B',
      'EveningConditioning',
    ]);
    // Focus on the slot's text, not its ✕: a double tap on Undo must not remove it again.
    expect(document.activeElement?.tagName).toBe('BUTTON');
    expect(document.activeElement?.textContent).toContain('Heavy B');
    clock.again(screen.getByRole('button', { name: removeFromLabel('Heavy B', 6) }));
    expect(all.saveWeek).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(status()).toBe(restoredText('Heavy B', 6)));
  });

  it('a label is edited by tapping the slot, and focus comes back to it', async () => {
    const { all } = page();
    const text = within(day(6)).getAllByRole('button', {
      name: new RegExp(`^${WEEK_COPY.editLabel}`),
    })[1]!;
    fireEvent.click(text);
    const field = within(day(6)).getByLabelText(/^Label/) as HTMLInputElement;
    expect(field.value).toBe('After lunch');
    // Focused in the same tap, so a phone raises its keyboard.
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: 'Dawn' } });
    fireEvent.click(within(day(6)).getByRole('button', { name: BUILDER_COPY.save }));
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalled());
    expect(sent(all)[6][1]).toEqual({ workoutPublicId: HEAVY_B, label: 'Dawn' });
    expect(document.activeElement?.tagName).toBe('BUTTON');
    expect(document.activeElement?.textContent).toContain('Heavy B');
  });

  it('the open label editor is a group named by its workout, with a label or without one', () => {
    const week = emptyWeek();
    week[6] = [
      { workoutPublicId: HEAVY_A, label: 'Dawn' },
      { workoutPublicId: HEAVY_B, label: null },
    ];
    page({}, { ...familyProgram, week });
    const texts = within(day(6)).getAllByRole('button', {
      name: new RegExp(`^${WEEK_COPY.editLabel}`),
    });
    const clock = tapClock();
    for (const [index, name] of ['Heavy A', 'Heavy B'].entries()) {
      clock.tap(texts[index]!);
      // One editor is open at a time, in its own workout's row.
      const box = within(day(6)).getByRole('group');
      expect(box).toBe(within(texts[index]!.closest('li')!).getByRole('group', { name }));
      expect(within(box).getByLabelText(/^Label/)).toBe(document.activeElement);
      expect(within(box).getByRole('button', { name: BUILDER_COPY.save })).toBeDefined();
    }
  });

  it('a held Enter never opens the add form again after a successful add', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: addOnLabel(1) }));
    const form = screen.getByRole('form', { name: addOnLabel(1) });
    fireEvent.change(within(form).getByLabelText(WEEK_COPY.workout), {
      target: { value: HEAVY_B },
    });
    fireEvent.submit(form);
    const add = screen.getByRole('button', { name: addOnLabel(1) });
    expect(document.activeElement).toBe(add);
    // A prevented keydown is a click the browser never makes. A fresh Enter still opens the form.
    expect(fireEvent.keyDown(add, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(add, { key: 'Enter' })).toBe(true);
  });

  it('a held Enter opens a label and leaves it open; held from Save, it does not open it again', () => {
    const { all } = page();
    const text = within(day(6)).getAllByRole('button', {
      name: new RegExp(`^${WEEK_COPY.editLabel}`),
    })[1]!;
    expect(fireEvent.keyDown(text, { key: 'Enter' })).toBe(true);
    fireEvent.click(text);
    const field = within(day(6)).getByLabelText(/^Label/);
    // Still held in the field: neither a Save nor a form's own submit.
    expect(fireEvent.keyDown(field, { key: 'Enter', repeat: true })).toBe(false);
    expect(field.isConnected).toBe(true);
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(field.isConnected).toBe(false);
    expect(document.activeElement).toBe(text);
    expect(fireEvent.keyDown(text, { key: 'Enter', repeat: true })).toBe(false);
    expect(all.saveWeek).not.toHaveBeenCalled();
  });

  it('a double tap on + Add or ✕ never removes the workout that lands under it', async () => {
    const { all } = page();
    const clock = tapClock();
    const cross = (name: string) => screen.getByRole('button', { name: removeFromLabel(name, 6) });

    clock.tap(screen.getByRole('button', { name: addOnLabel(6) }));
    clock.again(cross('Morning habits'));
    expect(slotNames(6)).toEqual(SATURDAY);
    expect(all.saveWeek).not.toHaveBeenCalled();
    // Removing the second workout takes the first's Undo row away, and the third moves up.
    clock.tap(cross('Morning habits'));
    clock.tap(cross('Heavy B'));
    clock.again(cross('Conditioning'));
    expect(slotNames(6)).toEqual([WEEK_COPY.undo, 'EveningConditioning']);
    // A new tap still removes.
    clock.tap(cross('Conditioning'));
    expect(slotNames(6)).toEqual([WEEK_COPY.undo]);
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalledTimes(2));
  });

  it('a double tap on ✕, Undo or + Add never opens the label that lands under it', () => {
    page();
    const clock = tapClock();
    const text = (index: number) =>
      within(day(6)).getAllByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) })[
        index
      ]!;
    const field = () => within(day(6)).queryByLabelText(/^Label/);

    clock.tap(screen.getByRole('button', { name: removeFromLabel('Heavy B', 6) }));
    clock.again(text(1));
    expect(field()).toBeNull();
    clock.tap(screen.getByRole('button', { name: undoLabel('Heavy B', 6) }));
    clock.again(text(1));
    expect(field()).toBeNull();
    clock.tap(screen.getByRole('button', { name: addOnLabel(6) }));
    clock.again(text(0));
    // The add form is open and has a label of its own: the slot's is what must not be.
    expect(labelField(text(0))).toBeNull();
    clock.tap(text(0));
    expect(labelField(text(0))).toBeTruthy();
  });

  describe('a double tap on a form’s button does nothing to what lands under it', () => {
    const cross = () => screen.getByRole('button', { name: removeFromLabel('Heavy B', 6) });
    const up = () => screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) });
    const down = () => screen.getByRole('button', { name: moveOnLabel('down', 'Heavy B', 6) });
    const label = (index: number) =>
      within(day(6)).getAllByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) })[
        index
      ]!;
    const button = (name: string) => within(day(6)).getByRole('button', { name });
    /** What the second tap can land on, tried one by one: none of it may act. */
    const nothingActs = (all: ProgramActions, clock: ReturnType<typeof tapClock>) => {
      const before = { rows: slotNames(6), saves: vi.mocked(all.saveWeek).mock.calls.length };
      for (const target of [cross(), up(), down(), label(0)]) clock.again(target);
      clock.again(screen.getByRole('button', { name: addOnLabel(1) }));
      expect(slotNames(6)).toEqual(before.rows);
      expect(vi.mocked(all.saveWeek).mock.calls.length).toBe(before.saves);
      expect(labelField(label(0))).toBeNull();
      expect(screen.queryByRole('form', { name: addOnLabel(1) })).toBeNull();
      // A new tap still acts.
      clock.tap(up());
      expect(slotNames(6)[0]).toContain('Heavy B');
    };

    it.each([BUILDER_COPY.save, BUILDER_COPY.cancel])('the label editor’s %s', (name) => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(label(0));
      clock.tap(button(name));
      nothingActs(all, clock);
    });

    it('Enter in the label, a phone’s Go', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(label(0));
      clock.enter(within(day(6)).getByLabelText(/^Label/));
      nothingActs(all, clock);
    });

    it('a refused Save, whose field may scroll the page', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(label(0));
      fireEvent.change(within(day(6)).getByLabelText(/^Label/), {
        target: { value: 'x'.repeat(SLOT_LABEL_MAX + 1) },
      });
      clock.tap(button(BUILDER_COPY.save));
      clock.again(cross());
      expect(slotNames(6)).toEqual(SATURDAY);
      expect(all.saveWeek).not.toHaveBeenCalled();
    });

    it('the add form’s Cancel', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(screen.getByRole('button', { name: addOnLabel(6) }));
      clock.tap(button(BUILDER_COPY.cancel));
      nothingActs(all, clock);
    });

    it('the add form’s Add', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(screen.getByRole('button', { name: addOnLabel(2) }));
      const form = screen.getByRole('form', { name: addOnLabel(2) });
      fireEvent.change(within(form).getByLabelText(WEEK_COPY.workout), {
        target: { value: HEAVY_B },
      });
      clock.submit(form);
      expect(screen.queryByRole('form', { name: addOnLabel(2) })).toBeNull();
      nothingActs(all, clock);
    });

    it('+ Add, when Undo takes its place', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(cross());
      clock.tap(screen.getByRole('button', { name: addOnLabel(6) }));
      const undo = () => screen.getByRole('button', { name: undoLabel('Heavy B', 6) });
      clock.again(undo());
      expect(all.saveWeek).toHaveBeenCalledTimes(1);
      clock.tap(undo());
      expect(slotNames(6)).toEqual(SATURDAY);
    });

    it('+ Add, when the new form’s own Add or Cancel takes its place', () => {
      // One workout, so the form opens with it chosen and Add would send it.
      const only = familyProgram.workouts.filter((w) => w.workoutPublicId === HEAVY_A);
      const { all } = page({}, { ...familyProgram, workouts: only, week: emptyWeek() });
      const clock = tapClock();
      const form = () => screen.queryByRole('form', { name: addOnLabel(2) });
      clock.tap(screen.getByRole('button', { name: addOnLabel(2) }));
      clock.submitAgain(form()!);
      clock.again(within(form()!).getByRole('button', { name: BUILDER_COPY.cancel }));
      expect(form()).toBeTruthy();
      expect(all.saveWeek).not.toHaveBeenCalled();
      clock.submit(form()!);
      expect(all.saveWeek).toHaveBeenCalledTimes(1);
    });

    it('+ Add, when a day or a suggestion of the new form takes its place', () => {
      page();
      const clock = tapClock();
      clock.tap(screen.getByRole('button', { name: addOnLabel(2) }));
      const form = within(screen.getByRole('form', { name: addOnLabel(2) }));
      const box = form.getByRole<HTMLInputElement>('checkbox', { name: weekdayName(4) });
      const field = form.getByLabelText<HTMLInputElement>(/^Label/);
      clock.again(box);
      expect(box.checked).toBe(false);
      clock.again(box.closest('label')!);
      clock.again(form.getByRole('button', { name: 'Morning' }));
      expect(box.checked).toBe(false);
      expect(field.value).toBe('');
      clock.tap(box);
      expect(box.checked).toBe(true);
    });

    it('+ Add, when the rows of another day take its place', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(screen.getByRole('button', { name: addOnLabel(1) }));
      clock.again(up());
      clock.again(screen.getByRole('button', { name: addOnLabel(2) }));
      expect(all.saveWeek).not.toHaveBeenCalled();
      expect(screen.queryByRole('form', { name: addOnLabel(2) })).toBeNull();
    });

    it('a refused Add, whose field may scroll the page', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(screen.getByRole('button', { name: addOnLabel(2) }));
      clock.submit(screen.getByRole('form', { name: addOnLabel(2) }));
      expect(screen.getByLabelText(WEEK_COPY.workout).getAttribute('aria-invalid')).toBe('true');
      clock.again(cross());
      clock.again(up());
      expect(all.saveWeek).not.toHaveBeenCalled();
    });

    it('Undo, when the restored workout’s ↓ takes its place', () => {
      page();
      const clock = tapClock();
      clock.tap(cross());
      clock.tap(screen.getByRole('button', { name: undoLabel('Heavy B', 6) }));
      clock.again(down());
      expect(slotNames(6)).toEqual(SATURDAY);
      clock.tap(down());
      expect(slotNames(6)[2]).toContain('Heavy B');
    });

    describe('a tap that opens a label, when another row takes its place', () => {
      it.each([
        ['✕', () => cross()],
        ['↑', () => up()],
        ['↓', () => down()],
        ['another label', () => label(2)],
      ])('%s does nothing', (_, target) => {
        const { all } = page();
        const clock = tapClock();
        clock.tap(label(0));
        clock.again(target());
        expect(slotNames(6)).toEqual(SATURDAY);
        expect(all.saveWeek).not.toHaveBeenCalled();
        expect([0, 1, 2].map((n) => !!labelField(label(n)))).toEqual([true, false, false]);
        // A new tap still acts.
        clock.tap(cross());
        expect(all.saveWeek).toHaveBeenCalledTimes(1);
      });

      it('Undo does nothing', () => {
        page();
        const clock = tapClock();
        const undo = () => screen.getByRole('button', { name: undoLabel('Heavy B', 6) });
        clock.tap(cross());
        clock.tap(label(0));
        clock.again(undo());
        expect(screen.queryByRole('button', { name: removeFromLabel('Heavy B', 6) })).toBeNull();
        clock.tap(undo());
        expect(slotNames(6)).toEqual(SATURDAY);
      });

      it('the label’s own suggestions, Save and Cancel do nothing', () => {
        const { all } = page();
        const clock = tapClock();
        clock.tap(label(0));
        const field = within(day(6)).getByLabelText<HTMLInputElement>(/^Label/);
        for (const name of ['Evening', BUILDER_COPY.save, BUILDER_COPY.cancel])
          clock.again(button(name));
        expect(field.value).toBe('Morning');
        expect(field.isConnected).toBe(true);
        clock.tap(button('Evening'));
        expect(field.value).toBe('Evening');
        expect(all.saveWeek).not.toHaveBeenCalled();
      });

      it('the same text keeps its field focused, and + Add still answers', () => {
        page();
        const clock = tapClock();
        clock.tap(label(0));
        // Pressing it again closes nothing, so it doesn't say it is expanded.
        expect(label(0).hasAttribute('aria-expanded')).toBe(false);
        label(0).focus();
        clock.again(label(0));
        expect(document.activeElement).toBe(within(day(6)).getByLabelText(/^Label/));
        clock.again(screen.getByRole('button', { name: addOnLabel(1) }));
        expect(screen.getByRole('form', { name: addOnLabel(1) })).toBeTruthy();
      });
    });

    it('but ↑ and + Add still answer a quick tap after ✕, and ↑ after ↑', () => {
      page();
      const clock = tapClock();
      clock.tap(screen.getByRole('button', { name: removeFromLabel('Morning habits', 6) }));
      clock.again(down());
      expect(slotNames(6)).toEqual(['EveningConditioning', 'After lunchHeavy B']);
      clock.again(up());
      expect(slotNames(6)).toEqual(['After lunchHeavy B', 'EveningConditioning']);
      clock.tap(cross());
      clock.again(screen.getByRole('button', { name: addOnLabel(1) }));
      expect(screen.getByRole('form', { name: addOnLabel(1) })).toBeTruthy();
    });
  });

  it('a held Enter on ✕ or Undo acts once', () => {
    page();
    const repeat = { key: 'Enter', repeat: true };
    const cross = screen.getByRole('button', { name: removeFromLabel('Heavy B', 6) });
    // `fireEvent` answers false when the browser's own click was prevented.
    expect(fireEvent.keyDown(cross, repeat)).toBe(false);
    expect(fireEvent.keyDown(cross, { key: 'Enter' })).toBe(true);
    fireEvent.click(cross);
    const undo = screen.getByRole('button', { name: undoLabel('Heavy B', 6) });
    expect(fireEvent.keyDown(undo, repeat)).toBe(false);
    expect(fireEvent.keyDown(undo, { key: 'Enter' })).toBe(true);
  });

  it('Enter in the label editor saves the label, and a phone’s key says so', async () => {
    const { all } = page();
    fireEvent.click(
      within(day(6)).getAllByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) })[1]!,
    );
    const field = within(day(6)).getByLabelText(/^Label/);
    expect(field.getAttribute('enterkeyhint')).toBe('go');
    fireEvent.change(field, { target: { value: 'Dawn' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalledTimes(1));
    expect(sent(all)[6][1]).toEqual({ workoutPublicId: HEAVY_B, label: 'Dawn' });
    expect(within(day(6)).queryByLabelText(/^Label/)).toBeNull();
  });

  it('a stale page is refused: the week goes back, and the bar says to reload', async () => {
    page({
      saveWeek: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.once_per_day }),
    });
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    await waitFor(() => expect(alerts()).toEqual([WEEK_COPY.stale]));
    // The page's week is the stale one: the latest is fetched, as the message says.
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('a not_found refusal is a stale page too', async () => {
    page({ saveWeek: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.not_found }) });
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    await waitFor(() => expect(alerts()).toEqual([WEEK_COPY.stale]));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(slotNames(6)).toEqual([
      'MorningMorning habits',
      'After lunchHeavy B',
      'EveningConditioning',
    ]);
  });

  it('a change made while a save is out is sent when it returns, with both', async () => {
    let answer!: (value: { ok: true }) => void;
    const saveWeek = vi
      .fn()
      .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
      .mockResolvedValue({ ok: true });
    const { all } = page({ saveWeek });
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy A', 1) }));
    expect(saveWeek).toHaveBeenCalledTimes(1);
    answer({ ok: true });
    await waitFor(() => expect(saveWeek).toHaveBeenCalledTimes(2));
    const latest = sent(all, 1);
    expect(latest[6][0]!.workoutPublicId).toBe(HEAVY_B);
    expect(latest[1][0]!.workoutPublicId).toBe(HEAVY_A);
  });

  it('with no workouts, no day offers + Add, and the week says why once', () => {
    page({}, newProgramEmpty);
    expect(screen.queryByRole('button', { name: addOnLabel(1) })).toBeNull();
    expect(screen.getAllByText(WEEK_COPY.noWorkouts)).toHaveLength(1);
  });

  it('a new week from the page replaces the editor’s own copy, once its save is back', async () => {
    const { all, view } = page();
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    const week = { ...familyProgram.week, 0: [{ workoutPublicId: HEAVY_A, label: 'Copied' }] };
    view.rerender(<ProgramScreen program={{ ...familyProgram, week }} actions={all} />);
    expect(slotNames(0)).toEqual(['CopiedHeavy A']);
    // The page's week, not the editor's copy: Saturday as the page has it.
    expect(slotNames(6)).toEqual([
      'MorningMorning habits',
      'After lunchHeavy B',
      'EveningConditioning',
    ]);
  });

  it('a save that throws (a dropped connection) is a retry: the week goes back, and the next change is sent', async () => {
    const saveWeek = vi
      .fn()
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockResolvedValue({ ok: true });
    page({ saveWeek });
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    await waitFor(() => expect(alerts()).toEqual([WEEK_COPY.failed]));
    expect(slotNames(6)).toEqual(SATURDAY);
    expect(refresh).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy A', 1) }));
    await waitFor(() => expect(saveWeek).toHaveBeenCalledTimes(2));
  });

  it('a refusal drops a change queued on top of it; the next change is sent on its own', async () => {
    const { saveWeek, answers } = held();
    const { all } = page({ saveWeek });
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy A', 1) }));
    answers[0]!({ ok: false, reason: PROGRAM_REFUSAL.retry });
    await waitFor(() => expect(alerts()).toEqual([WEEK_COPY.failed]));
    expect(saveWeek).toHaveBeenCalledTimes(1);
    expect(slotNames(1)).toEqual(['MorningMorning habits', 'After schoolHeavy A']);
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('down', 'Morning habits', 3) }));
    expect(saveWeek).toHaveBeenCalledTimes(2);
    expect(sent(all, 1)[6]).toEqual(familyProgram.week[6]);
    expect(sent(all, 1)[3][1]!.workoutPublicId).toBe(familyProgram.week[3][0]!.workoutPublicId);
    // When it is back, the dropped change is not sent after it.
    answers[1]!({ ok: true });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(saveWeek).toHaveBeenCalledTimes(2);
  });

  it('a week the page brings while a save is out shows once the save is back', async () => {
    const { saveWeek, answers } = held();
    const { all, view } = page({ saveWeek });
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    const week = { ...familyProgram.week, 0: [{ workoutPublicId: HEAVY_A, label: 'Copied' }] };
    view.rerender(<ProgramScreen program={{ ...familyProgram, week }} actions={all} />);
    // Still the editor's own week while its save is out.
    expect(slotNames(6)[0]).toBe('After lunchHeavy B');
    answers[0]!({ ok: true });
    await waitFor(() => expect(slotNames(0)).toEqual(['CopiedHeavy A']));
  });

  it('Undo puts the slot back into the week as it is now, keeping a change that came since', async () => {
    const { all, view } = page();
    const clock = tapClock();
    clock.tap(screen.getByRole('button', { name: removeFromLabel('Heavy B', 6) }));
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalledTimes(1));
    const week = { ...sent(all), 0: [{ workoutPublicId: HEAVY_A, label: 'Copied' }] };
    view.rerender(<ProgramScreen program={{ ...familyProgram, week }} actions={all} />);
    clock.tap(within(day(6)).getByRole('button', { name: undoLabel('Heavy B', 6) }));
    await waitFor(() => expect(all.saveWeek).toHaveBeenCalledTimes(2));
    expect(sent(all, 1)[0]).toEqual(week[0]);
    expect(sent(all, 1)[6]).toEqual(familyProgram.week[6]);
  });

  it('removing a day’s last slot leaves Undo at the end of the day', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: removeFromLabel('Conditioning', 6) }));
    expect(slotNames(6)).toEqual(['MorningMorning habits', 'After lunchHeavy B', WEEK_COPY.undo]);
  });

  it('↓ moves a slot down; at either end the bar says so and nothing is sent', async () => {
    const { all } = page();
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('down', 'Conditioning', 6) }));
    await waitFor(() => expect(status()).toBe(EDITOR_COPY.alreadyLast));
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Morning habits', 6) }));
    await waitFor(() => expect(status()).toBe(EDITOR_COPY.alreadyFirst));
    expect(all.saveWeek).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('down', 'Morning habits', 6) }));
    expect(slotNames(6)).toEqual([
      'After lunchHeavy B',
      'MorningMorning habits',
      'EveningConditioning',
    ]);
  });

  it('Add with no workout chosen says so on the select, and sends nothing', () => {
    const { all } = page();
    const clock = tapClock();
    clock.tap(screen.getByRole('button', { name: addOnLabel(1) }));
    const form = screen.getByRole('form', { name: addOnLabel(1) });
    clock.submit(form);
    const select = within(form).getByLabelText(WEEK_COPY.workout);
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(select.getAttribute('aria-describedby')!)!.textContent).toBe(
      WEEK_COPY.chooseWorkout,
    );
    expect(all.saveWeek).not.toHaveBeenCalled();
  });

  it('a label the endpoint would refuse is said on the field, and costs nothing', () => {
    const { all } = page();
    fireEvent.click(
      within(day(6)).getAllByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) })[1]!,
    );
    const field = within(day(6)).getByLabelText(/^Label/) as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'Dawn\tpatrol' } });
    fireEvent.click(within(day(6)).getByRole('button', { name: BUILDER_COPY.save }));
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(within(day(6)).getByText(WEEK_COPY.labelInvalid)).toBeTruthy();
    expect(all.saveWeek).not.toHaveBeenCalled();
  });

  it('the suggestion that is the label now looks chosen, and only it', () => {
    page();
    const edit = within(day(6)).getAllByRole('button', {
      name: new RegExp(WEEK_COPY.editLabel),
    })[0]!;
    const clock = tapClock();
    clock.tap(edit);
    const suggestion = (name: string) => within(day(6)).getByRole('button', { name });
    expect(suggestion('Morning').getAttribute('aria-pressed')).toBe('true');
    expect(suggestion('Morning').classList).toContain('inset-ring-1');
    expect(suggestion('Evening').classList).not.toContain('inset-ring-1');
    clock.tap(suggestion('Evening'));
    expect(suggestion('Evening').classList).toContain('inset-ring-1');
    expect(suggestion('Morning').classList).not.toContain('inset-ring-1');
  });

  describe('tapping the workout’s text again while its label is open', () => {
    const text = () =>
      within(day(6)).getAllByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) })[1]!;
    const field = () => within(day(6)).getByLabelText<HTMLInputElement>(/^Label/);
    const selection = () => [field().selectionStart, field().selectionEnd];

    it('keeps what was typed, and the cursor where it was, on every later tap', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(text());
      fireEvent.change(field(), { target: { value: 'Dawn' } });
      // Not the end, where jsdom puts it after a change: a cursor moved there would pass too.
      field().setSelectionRange(1, 1);
      // Two taps, each a new one: the third must not select the text, or the next key replaces it.
      for (let i = 0; i < 2; i++) {
        text().focus();
        clock.tap(text());
        expect(field().value).toBe('Dawn');
        expect(document.activeElement).toBe(field());
        expect(selection()).toEqual([1, 1]);
      }
      expect(all.saveWeek).not.toHaveBeenCalled();
    });

    it('a quick second tap that lands on Save is the same tap; a new one saves what was typed', async () => {
      const { all } = page();
      const clock = tapClock();
      const save = () => within(day(6)).getByRole('button', { name: BUILDER_COPY.save });
      clock.tap(text());
      fireEvent.change(field(), { target: { value: 'Dawn' } });
      clock.tap(text());
      // Focusing the field can raise the keyboard and move the page, as when it opened.
      clock.again(save());
      expect(field().value).toBe('Dawn');
      expect(all.saveWeek).not.toHaveBeenCalled();
      clock.tap(save());
      await waitFor(() => expect(all.saveWeek).toHaveBeenCalled());
      expect(sent(all)[6][1]).toEqual({ workoutPublicId: HEAVY_B, label: 'Dawn' });
    });

    it('keeps a refusal on the field, as it is about the text still there', () => {
      const { all } = page();
      const clock = tapClock();
      const long = 'x'.repeat(SLOT_LABEL_MAX + 1);
      clock.tap(text());
      fireEvent.change(field(), { target: { value: long } });
      clock.tap(within(day(6)).getByRole('button', { name: BUILDER_COPY.save }));
      expect(alerts()).toContain(WEEK_COPY.labelInvalid);
      clock.tap(text());
      expect(field().value).toBe(long);
      expect(alerts()).toContain(WEEK_COPY.labelInvalid);
      expect(all.saveWeek).not.toHaveBeenCalled();
    });

    it('still selects the label when nothing was typed, as it did when it opened', () => {
      page();
      const clock = tapClock();
      clock.tap(text());
      expect(selection()).toEqual([0, 'After lunch'.length]);
      field().setSelectionRange(2, 2);
      text().focus();
      clock.tap(text());
      expect(field().value).toBe('After lunch');
      expect(selection()).toEqual([0, 'After lunch'.length]);
    });
  });

  describe('opening another workout’s label while one is open', () => {
    const text = (index: number) =>
      within(day(6)).getAllByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) })[
        index
      ]!;
    const type = (index: number, value: string) =>
      fireEvent.change(labelField(text(index))!, { target: { value } });

    it('saves what was typed in the first, says so, and opens the second, focused', async () => {
      // Sent, and said, once the second field has focus: a screen reader could cut it short.
      let focused: Element | null = null;
      const saveWeek = vi.fn(async () => {
        focused = document.activeElement;
        return { ok: true as const };
      });
      const { all } = page({ saveWeek });
      const clock = tapClock();
      clock.tap(text(0));
      type(0, 'Dawn');
      clock.tap(text(1));
      expect(labelField(text(0))).toBeNull();
      expect(slotNames(6)).toEqual(['DawnMorning habits', ...SATURDAY.slice(1)]);
      expect(labelField(text(1))!.value).toBe('After lunch');
      expect(document.activeElement).toBe(labelField(text(1)));
      expect(focused).toBe(labelField(text(1)));
      await waitFor(() => expect(status()).toBe(labelSetText('Morning habits', 6, 'Dawn')));
      expect(all.saveWeek).toHaveBeenCalledTimes(1);
      const [first, ...rest] = familyProgram.week[6];
      expect(sent(all)[6]).toEqual([{ ...first, label: 'Dawn' }, ...rest]);
    });

    it('the save ends a pending Undo, as any change but a removal does', () => {
      page();
      const clock = tapClock();
      const undo = () => screen.queryByRole('button', { name: undoLabel('Conditioning', 6) });
      clock.tap(screen.getByRole('button', { name: removeFromLabel('Conditioning', 6) }));
      clock.tap(text(0));
      type(0, 'Dawn');
      expect(undo()).toBeTruthy();
      clock.tap(text(1));
      expect(undo()).toBeNull();
    });

    it('a workout removed with its label open, then added back, keeps the label it was given', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(text(0));
      type(0, 'Dawn');
      clock.tap(screen.getByRole('button', { name: removeFromLabel('Morning habits', 6) }));
      clock.tap(screen.getByRole('button', { name: addOnLabel(6) }));
      const form = screen.getByRole('form', { name: addOnLabel(6) });
      fireEvent.change(within(form).getByLabelText(WEEK_COPY.workout), {
        target: { value: id('Morning habits') },
      });
      fireEvent.change(within(form).getByLabelText(/^Label/), { target: { value: 'Noon' } });
      clock.submit(form);
      expect(labelField(text(2))).toBeNull();
      clock.tap(text(0));
      expect(slotNames(6).at(-1)).toBe('NoonMorning habits');
      expect(all.saveWeek).toHaveBeenCalledTimes(1);
    });

    it('sends nothing when nothing was typed, or the label ends as it was', () => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(text(0));
      clock.tap(text(1));
      type(1, 'Dawn');
      type(1, 'After lunch');
      clock.tap(text(2));
      expect(labelField(text(2))).toBeTruthy();
      expect(all.saveWeek).not.toHaveBeenCalled();
    });

    it('a label that can’t be saved stays open with its message, and the tap’s repeat does nothing', () => {
      const { all } = page();
      const clock = tapClock();
      // A pasted tab: the field's own cap stops a long one.
      const refused = 'Dawn\tpatrol';
      clock.tap(text(0));
      type(0, refused);
      clock.tap(text(1));
      expect(labelField(text(1))).toBeNull();
      expect(labelField(text(0))!.value).toBe(refused);
      expect(document.activeElement).toBe(labelField(text(0)));
      expect(alerts()).toContain(WEEK_COPY.labelInvalid);
      // The message moves the rows, and focusing the field can move the page.
      clock.again(within(day(6)).getByRole('button', { name: BUILDER_COPY.cancel }));
      clock.again(screen.getByRole('button', { name: removeFromLabel('Heavy B', 6) }));
      clock.again(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
      clock.again(screen.getByRole('button', { name: addOnLabel(1) }));
      expect(screen.queryByRole('form', { name: addOnLabel(1) })).toBeNull();
      expect(labelField(text(0))!.value).toBe(refused);
      expect(slotNames(6)).toEqual(SATURDAY);
      expect(all.saveWeek).not.toHaveBeenCalled();
    });

    it.each([
      ['that could be saved', 'Dawn'],
      ['that can’t be saved', 'Dawn\tpatrol'],
    ])('a label %s, its workout removed, is dropped, and the second still opens', (_, typed) => {
      const { all } = page();
      const clock = tapClock();
      clock.tap(text(0));
      type(0, typed);
      clock.tap(screen.getByRole('button', { name: removeFromLabel('Morning habits', 6) }));
      expect(all.saveWeek).toHaveBeenCalledTimes(1);
      clock.tap(text(0));
      expect(labelField(text(0))!.value).toBe('After lunch');
      expect(all.saveWeek).toHaveBeenCalledTimes(1);
    });
  });

  it('Escape closes the label editor; an unchanged label sends nothing', () => {
    const { all } = page();
    const text = () =>
      within(day(6)).getAllByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) })[1]!;
    fireEvent.click(text());
    fireEvent.keyDown(within(day(6)).getByLabelText(/^Label/), { key: 'Escape' });
    expect(within(day(6)).queryByLabelText(/^Label/)).toBeNull();
    expect(document.activeElement).toBe(text());
    fireEvent.click(text());
    fireEvent.click(within(day(6)).getByRole('button', { name: BUILDER_COPY.save }));
    expect(all.saveWeek).not.toHaveBeenCalled();
  });

  it('the status bar says that changes save as they are made', () => {
    page();
    expect(screen.getByText(BUILDER_COPY.savesAsYouGo)).toBeTruthy();
  });

  it('a queued change stays on screen when the first save’s week arrives before it is back', async () => {
    const { saveWeek, answers } = held();
    const { all, view } = page({ saveWeek });
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy A', 1) }));
    answers[0]!({ ok: true });
    await waitFor(() => expect(saveWeek).toHaveBeenCalledTimes(2));
    // The first save's week, as the page refreshes it, while the second is out.
    view.rerender(
      <ProgramScreen program={{ ...familyProgram, week: sent(all, 0) }} actions={all} />,
    );
    answers[1]!({ ok: true });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(slotNames(1)[0]).toBe('After schoolHeavy A');
  });

  it('a refused removal puts focus on the slot it puts back, not the page', async () => {
    page({ saveWeek: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.retry }) });
    fireEvent.click(screen.getByRole('button', { name: removeFromLabel('Heavy B', 6) }));
    await waitFor(() => expect(alerts()).toEqual([WEEK_COPY.failed]));
    expect(document.activeElement).toBe(
      within(day(6)).getAllByRole('button', { name: new RegExp(`^${WEEK_COPY.editLabel}`) })[1],
    );
  });

  it('with one workout not on the day, the form chooses it; its label is checked too', () => {
    const week = {
      ...familyProgram.week,
      1: familyProgram.workouts
        .slice(0, 3)
        .map((w) => ({ workoutPublicId: w.workoutPublicId, label: null })),
    };
    const { all } = page({}, { ...familyProgram, week });
    fireEvent.click(screen.getByRole('button', { name: addOnLabel(1) }));
    const form = screen.getByRole('form', { name: addOnLabel(1) });
    expect((within(form).getByLabelText(WEEK_COPY.workout) as HTMLSelectElement).value).toBe(
      familyProgram.workouts[3]!.workoutPublicId,
    );
    const label = within(form).getByLabelText(/^Label/);
    expect(label.getAttribute('enterkeyhint')).toBe('go');
    fireEvent.change(label, { target: { value: 'Late\tnight' } });
    fireEvent.click(within(form).getByRole('button', { name: WEEK_COPY.addButton }));
    expect(label.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(label);
    expect(all.saveWeek).not.toHaveBeenCalled();
  });

  it('Cancel and Escape close the add form and return focus to its + Add', () => {
    page();
    const clock = tapClock();
    const add = () => screen.getByRole('button', { name: addOnLabel(1) });
    clock.tap(add());
    clock.tap(
      within(screen.getByRole('form', { name: addOnLabel(1) })).getByRole('button', {
        name: BUILDER_COPY.cancel,
      }),
    );
    expect(document.activeElement).toBe(add());
    clock.tap(add());
    fireEvent.keyDown(screen.getByRole('form', { name: addOnLabel(1) }), { key: 'Escape' });
    expect(screen.queryByRole('form', { name: addOnLabel(1) })).toBeNull();
    expect(document.activeElement).toBe(add());
  });

  it('the bar’s idle line gives way to a message', async () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: moveOnLabel('up', 'Heavy B', 6) }));
    await waitFor(() => expect(status()).not.toBe(''));
    expect(screen.queryByText(BUILDER_COPY.savesAsYouGo)).toBeNull();
  });
});
