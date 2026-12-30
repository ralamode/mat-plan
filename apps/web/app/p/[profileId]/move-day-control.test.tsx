// @vitest-environment jsdom
import {
  addDays,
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
import { moveDayLabel, moveSheetTitle } from '@/components/program-builder/move-copy';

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
