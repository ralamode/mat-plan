// @vitest-environment jsdom
import {
  addDays,
  MISSED_MOVE_WINDOW_DAYS,
  MOVE_AHEAD_DAYS,
  type DayPlan,
  type MoveWorkout,
  type MoveWorkoutResult,
} from '@mat-plan/shared';
import {
  PENDING_DAY_PLAN_FIXTURES,
  pendingDaySeed,
} from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { DAY_COPY } from '@/components/day/day-copy';
import { SHEET_COPY } from '@/components/ui/sheet';
import {
  dueAgainText,
  missedSheetTitle,
  MOVE_SHEET_COPY,
  moveDayLabel,
  moveSheetTitle,
  noMissedLeftText,
  whichLabel,
} from '@/components/program-builder/move-copy';

import { DayWithMoves, moveDaySheet } from './move-day-control';

/**
 * Move day on the day page (Beta 1 chunk 2w 2w6): the card's button opens the sheet for its own
 * occurrence, the day says the line after it, and the button is offered only where a move can be made.
 * The sheet's rules are `move-day-sheet.test.tsx`'s, the line's `move-back-line.test.tsx`'s.
 */
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

beforeAll(async () => {
  // As the idle prefetch leaves it: a tap opens at once. The wait is `move-day-loading.test.tsx`'s.
  await moveDaySheet.get();
  Element.prototype.scrollIntoView ??= () => {};
});
beforeEach(() => {
  // A close pops the sheet's history entry; in jsdom that popstate can land after the next sheet opens.
  window.history.replaceState(null, '');
  vi.spyOn(window.history, 'back').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const NAME = 'Athlete One';
const plan = () => structuredClone(PENDING_DAY_PLAN_FIXTURES['move-destination']) as DayPlan;
const button = (name: string) => screen.queryByRole('button', { name: `Move day: ${name}` });

function show(
  p: DayPlan,
  move: (input: MoveWorkout) => Promise<MoveWorkoutResult> = vi.fn(),
  { archived = false, wired = true } = {},
) {
  const fake = createFakeDayActions(p, undefined, pendingDaySeed('move-destination'));
  const { moveWorkout: _, ...rest } = fake.actions;
  const actions = wired ? { ...rest, moveWorkout: move } : rest;
  return render(
    <DayWithMoves shown plan={p} actions={actions} athleteName={NAME} archived={archived} />,
  );
}

/** A workout on this day that is not a moved one, with a day in reach it can go to. */
function movable(p: DayPlan) {
  const card = p.workouts.find((w) => !w.moved && w.workoutPublicId && button(w.name))!;
  const taken = p
    .occurrences!.filter((o) => o.workoutPublicId === card.workoutPublicId)
    .map((o) => o.onDay);
  return { card, taken };
}

const openSheet = (name: string) => {
  fireEvent.click(button(name)!);
  return screen.getByRole('dialog', { name: moveSheetTitle({ workout: name }) });
};

/** Picks the first day the sheet offers and sends it. */
function moveToFirst(sheet: HTMLElement, today: string) {
  const day = Array.from({ length: MOVE_AHEAD_DAYS + 1 }, (_, i) => addDays(today, i)).find((d) =>
    within(sheet).queryByRole('radio', { name: moveDayLabel(d, today) }),
  )!;
  fireEvent.click(within(sheet).getByRole('radio', { name: moveDayLabel(day, today) }));
  fireEvent.click(within(sheet).getByRole('button', { name: /^Move to/ }));
  return day;
}

describe('the card’s Move day', () => {
  it('🔴 sends that card’s own occurrence, and the day says the line, focused', async () => {
    const p = plan();
    const move = vi.fn(async (input: MoveWorkout) => ({
      ok: true as const,
      fromDay: p.day,
      toDay: input.toDay,
    }));
    show(p, move);
    const { card } = movable(p);
    const day = moveToFirst(openSheet(card.name), p.today);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(move.mock.calls[0]![0]).toMatchObject({
      profilePublicId: p.profilePublicId,
      workoutPublicId: card.workoutPublicId,
      firstDueDay: p.day,
      toDay: day,
    });
    const line = await screen.findByText(DAY_COPY.moveLine.moved(card.name, p.day, day, p.today));
    await waitFor(() => expect(document.activeElement!.contains(line)).toBe(true));
  });

  it('a workout moved here is named by the day it was first due, not by this one', () => {
    const p = plan();
    const moved = p.workouts.find((w) => w.moved)!;
    const move = vi.fn(async () => ({ ok: false as const, reason: 'retry' as const }));
    show(p, move);
    moveToFirst(openSheet(moved.name), p.today);
    expect(move).toHaveBeenCalledWith(
      expect.objectContaining({ firstDueDay: moved.moved!.firstDueDay }),
    );
  });

  it('🔴 cancelled on its way but stored: the day still says it moved', async () => {
    const p = plan();
    let answer!: (result: MoveWorkoutResult) => void;
    show(p, () => new Promise((resolve) => (answer = resolve)));
    const { card } = movable(p);
    const sheet = openSheet(card.name);
    const day = moveToFirst(sheet, p.today);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => answer({ ok: true, fromDay: p.day, toDay: day }));
    expect(screen.getByText(DAY_COPY.moveLine.moved(card.name, p.day, day, p.today))).toBeTruthy();
  });

  it('🔴 cancelled but stored while another card’s sheet is open: said once that sheet closes', async () => {
    const p = plan();
    let answer!: (result: MoveWorkoutResult) => void;
    show(p, () => new Promise((resolve) => (answer = resolve)));
    const { card } = movable(p);
    const other = p.workouts.find((w) => w.name !== card.name && button(w.name))!;
    const sheet = openSheet(card.name);
    const day = moveToFirst(sheet, p.today);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const second = openSheet(other.name);
    await act(async () => answer({ ok: true, fromDay: p.day, toDay: day }));
    const said = DAY_COPY.moveLine.moved(card.name, p.day, day, p.today);
    expect(screen.queryByText(said)).toBeNull();
    fireEvent.click(within(second).getByRole('button', { name: 'Cancel' }));
    const line = await screen.findByText(said);
    await waitFor(() => expect(document.activeElement!.contains(line)).toBe(true));
  });

  it('Cancel says nothing and gives focus back to the card’s button', async () => {
    const p = plan();
    const move = vi.fn();
    show(p, move);
    const { card } = movable(p);
    button(card.name)!.focus();
    fireEvent.click(within(openSheet(card.name)).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(document.activeElement).toBe(button(card.name)));
    expect(move).not.toHaveBeenCalled();
  });
});

describe('where Move day is offered', () => {
  const anyButton = () => screen.queryAllByRole('button', { name: /^Move day: / });

  it('not for an archived athlete, not without the write, not on a day without the list', () => {
    show(plan());
    expect(anyButton().length).toBeGreaterThan(0);
    cleanup();
    show(plan(), undefined, { archived: true });
    expect(anyButton()).toEqual([]);
    cleanup();
    show(plan(), undefined, { wired: false });
    expect(anyButton()).toEqual([]);
    cleanup();
    const p = plan();
    delete p.occurrences;
    show(p);
    expect(anyButton()).toEqual([]);
  });

  it('🔴 not on a workout already on every day it could go to, and the card keeps no empty line', () => {
    const p = plan();
    show(p);
    const { card } = movable(p);
    cleanup();
    const one = p.occurrences!.find((o) => o.workoutPublicId === card.workoutPublicId)!;
    p.occurrences = Array.from({ length: MOVE_AHEAD_DAYS + 1 }, (_, i) => {
      const day = addDays(p.today, i);
      return { ...one, firstDueDay: day, onDay: day };
    });
    show(p);
    expect(button(card.name)).toBeNull();
  });

  it('🔴 not on a workout whose program ends today: every later day would be refused', () => {
    const p = plan();
    show(p);
    const { card } = movable(p);
    cleanup();
    const program = p.occurrences!.find((o) => o.workoutPublicId === card.workoutPublicId)!;
    p.currentPrograms = p.currentPrograms.map((c) =>
      c.programPublicId === program.programPublicId ? { ...c, endsToday: true as const } : c,
    );
    show(p);
    expect(button(card.name)).toBeNull();
  });
});

describe('today’s "Move a missed workout…"', () => {
  const missedButton = () => screen.queryByRole('button', { name: DAY_COPY.missedMove.open });
  const sheet = () => screen.getByRole('dialog', { name: missedSheetTitle(NAME) });
  const open = () => {
    fireEvent.click(missedButton()!);
    return sheet();
  };
  /** Today's plan with one workout missed two days ago, and nothing else in the past. */
  function withMissed() {
    const p = plan();
    p.day = p.today;
    const day = addDays(p.today, -2);
    const program = p.programs[0]!;
    const missed = {
      programPublicId: program.programPublicId,
      programName: program.name,
      workoutPublicId: '0193b3a0-0000-7000-8000-00000000abcd',
      name: 'Missed one',
      firstDueDay: day,
      onDay: day,
    };
    p.occurrences = [missed, ...p.occurrences!.filter((o) => o.onDay >= p.today)];
    return { p, missed };
  }

  it('🔴 sends the missed occurrence once a workout and a day are picked, and the day says it', async () => {
    const { p, missed } = withMissed();
    const move = vi.fn(async (input: MoveWorkout) => ({
      ok: true as const,
      fromDay: missed.onDay,
      toDay: input.toDay,
    }));
    show(p, move);
    const dialog = open();
    // Nothing is picked for the person, even with one entry.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));
    // The field's error and the footer's live line, in the same words.
    expect(within(dialog).getAllByText(MOVE_SHEET_COPY.missedNeedWhich)).toHaveLength(2);
    expect(within(dialog).queryByText(MOVE_SHEET_COPY.needWhich)).toBeNull();
    expect(move).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('radio', { name: whichLabel(missed.onDay, p.today, missed.name) }),
    );
    const day = moveToFirst(dialog, p.today);
    const line = await screen.findByText(
      DAY_COPY.moveLine.moved(missed.name, missed.onDay, day, p.today),
    );
    expect(move.mock.calls[0]![0]).toMatchObject({
      workoutPublicId: missed.workoutPublicId,
      firstDueDay: missed.firstDueDay,
      toDay: day,
    });
    // Not the page itself, which contains every line.
    await waitFor(() =>
      expect(
        document.activeElement !== document.body && document.activeElement!.contains(line),
      ).toBe(true),
    );
  });

  it('says a workout is due again today, and what is usually done then', () => {
    const { p, missed } = withMissed();
    p.occurrences!.push({ ...missed, firstDueDay: p.today, onDay: p.today });
    show(p);
    const dialog = open();
    const radio = within(dialog).getByRole('radio', {
      name: whichLabel(missed.onDay, p.today, missed.name),
      description: new RegExp(MOVE_SHEET_COPY.dueAgain),
    });
    expect(within(dialog).queryByText(dueAgainText(missed.name))).toBeNull();
    fireEvent.click(radio);
    expect(within(dialog).getByText(dueAgainText(missed.name))).toBeTruthy();
  });

  it('🔴 names the program among several, says the last day, and a lost pick asks for a workout', () => {
    const { p, missed } = withMissed();
    const old = addDays(p.today, -MISSED_MOVE_WINDOW_DAYS);
    const other = { ...missed, workoutPublicId: '0193b3a0-0000-7000-8000-00000000abce' };
    p.programs = [
      { programPublicId: missed.programPublicId, name: missed.programName, order: 0 },
      { programPublicId: 'p-other', name: 'Other program', order: 1 },
    ];
    p.currentPrograms = p.programs.map(({ order: _, ...program }) => program);
    p.occurrences!.push({ ...other, name: 'Older', firstDueDay: old, onDay: old });
    // Due again today as well: both hints show.
    p.occurrences!.push({ ...other, name: 'Older', firstDueDay: p.today, onDay: p.today });
    const { rerender } = show(p);
    const dialog = open();
    expect(within(dialog).getByText(MOVE_SHEET_COPY.missedIntro)).toBeTruthy();
    const older = within(dialog).getByRole('radio', {
      name: whichLabel(old, p.today, 'Older'),
      description: `${missed.programName} · ${MOVE_SHEET_COPY.dueAgain} · ${MOVE_SHEET_COPY.lastDay}`,
    });
    fireEvent.click(older);
    const after = { ...p, occurrences: p.occurrences!.filter((o) => o.name !== 'Older') };
    const fake = createFakeDayActions(after, undefined, pendingDaySeed('move-destination'));
    rerender(
      <DayWithMoves
        shown
        plan={after}
        actions={{ ...fake.actions, moveWorkout: vi.fn() }}
        athleteName={NAME}
        archived={false}
      />,
    );
    expect(
      within(dialog).getAllByText(MOVE_SHEET_COPY.missedNeedWhich, { exact: false }).length,
    ).toBeGreaterThan(0);
  });

  it('🔴 not for a program that ends today: every later day would be refused', () => {
    const { p, missed } = withMissed();
    p.currentPrograms = p.currentPrograms.map((c) =>
      c.programPublicId === missed.programPublicId ? { ...c, endsToday: true as const } : c,
    );
    show(p);
    expect(missedButton()).toBeNull();
  });

  it('🔴 the last one goes while the sheet is open: said, and Cancel leaves focus in the workouts', async () => {
    const { p, missed } = withMissed();
    const { rerender } = show(p);
    // Move with nothing picked: the error goes with the list, and nothing points to it after.
    fireEvent.click(within(open()).getByRole('button', { name: /^Move/ }));
    expect(sheet().querySelector('[aria-invalid]')).not.toBeNull();
    const after = { ...p, occurrences: p.occurrences!.filter((o) => o.name !== missed.name) };
    const fake = createFakeDayActions(after, undefined, pendingDaySeed('move-destination'));
    rerender(
      <DayWithMoves
        shown
        plan={after}
        actions={{ ...fake.actions, moveWorkout: vi.fn() }}
        athleteName={NAME}
        archived={false}
      />,
    );
    expect(within(sheet()).getByText(noMissedLeftText(NAME))).toBeTruthy();
    expect(sheet().querySelector('[aria-invalid]')).toBeNull();
    // The footer's Close, which stands in for Cancel once nothing is left to move.
    fireEvent.click(within(sheet()).getAllByRole('button', { name: SHEET_COPY.close }).at(-1)!);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: DAY_COPY.heading })),
    );
    expect(missedButton()).toBeNull();
  });

  it('only on today’s page, for an athlete who is not archived, while something was missed', () => {
    const { p, missed } = withMissed();
    show(p);
    expect(missedButton()).not.toBeNull();
    cleanup();
    show(p, undefined, { archived: true });
    expect(missedButton()).toBeNull();
    cleanup();
    show({ ...p, day: addDays(p.today, 1) });
    expect(missedButton()).toBeNull();
    cleanup();
    show({ ...p, occurrences: p.occurrences!.filter((o) => o.name !== missed.name) });
    expect(missedButton()).toBeNull();
  });
});
