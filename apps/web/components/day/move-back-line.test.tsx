// @vitest-environment jsdom
import {
  addDays,
  type DayActions,
  type DayPlan,
  type MoveWorkout,
  type MoveWorkoutResult,
} from '@mat-plan/shared';
import { PENDING_DAY_PLAN_FIXTURES } from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DAY_COPY } from './day-copy';
import { DayScreen } from './day-screen';
import { useDayMove } from './use-move-toast';
import { useWorkoutOccurrence } from './workout-occurrence';

/**
 * **The line after a move, with Move back** (Beta 1 P2; chunk 3a L1-3b). A stand-in for the
 * integration's Move day control reads `useDayMove()` and does what lane P's sheet does: send the
 * move, then call `onDone` once focus is back. A re-render with a new plan is the refresh.
 */

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockClear();
});

type Name = 'moved-onto-a-due-day' | 'today-with-occurrences';
const fixture = (name: Name) => structuredClone(PENDING_DAY_PLAN_FIXTURES[name]) as DayPlan;

const noRow = () => Promise.reject(new Error('no row write in these tests'));
function actionsWith(moveWorkout?: DayActions['moveWorkout']): DayActions {
  return {
    logRow: noRow,
    untickRow: noRow,
    retickRow: noRow,
    ...(moveWorkout ? { moveWorkout } : {}),
  };
}

/** Lane P's sheet, reduced to what the day sees: one move to `toDay`, then `onDone`. */
function Control({ toDay, reason }: { toDay: string; reason?: MoveWorkout['reason'] }) {
  const occurrence = useWorkoutOccurrence();
  const move = useDayMove();
  if (!occurrence || !move) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        const result = await move.moveWorkout({
          clientId: '0190f0a0-0000-7000-8000-000000020101',
          profilePublicId: '00000000-0000-7000-8000-000000000001',
          workoutPublicId: occurrence.workoutPublicId,
          firstDueDay: occurrence.firstDueDay,
          toDay,
          ...(reason ? { reason } : {}),
        });
        if (result.ok) move.onDone({ line: 'the sheet’s line', stale: false });
      }}
    >
      {`Move ${occurrence.name}`}
    </button>
  );
}

/** The day over a stubbed `moveWorkout` answering `answers` in turn. */
function show(
  plan: DayPlan,
  toDay: string,
  answers: MoveWorkoutResult[],
  reason?: MoveWorkout['reason'],
) {
  const sent: MoveWorkout[] = [];
  const moveWorkout = vi.fn(async (input: MoveWorkout) => {
    sent.push(input);
    const next = answers.shift();
    if (!next) throw new Error('dropped');
    return next;
  });
  const view = render(
    <DayScreen
      plan={plan}
      actions={actionsWith(moveWorkout)}
      moveControl={<Control toDay={toDay} reason={reason} />}
    />,
  );
  const rerender = (next: DayPlan) =>
    view.rerender(
      <DayScreen
        plan={next}
        actions={actionsWith(moveWorkout)}
        moveControl={<Control toDay={toDay} reason={reason} />}
      />,
    );
  return { sent, rerender };
}

async function tap(name: string | RegExp) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

const group = (text: string) => screen.getByRole('group', { name: text });

describe('a plain Move back (the move left a day that is not the workout’s first due day)', () => {
  // Conditioning, first due 11-12, moved onto today (11-14); moving it on to 11-16 makes back "today".
  const plan = () => fixture('moved-onto-a-due-day');
  const later = (p: DayPlan) => addDays(p.today, 2);

  it('says the move, takes focus, and offers Move back to the day it left', async () => {
    const p = plan();
    show(p, later(p), [{ ok: true, fromDay: p.day, toDay: later(p) }]);
    await tap('Move Conditioning');
    const text = DAY_COPY.moveLine.moved('Conditioning', p.day, later(p), p.today);
    expect(document.activeElement).toBe(group(text));
    expect(screen.getByRole('button', { name: DAY_COPY.moveBackLabel('today') }).textContent).toBe(
      DAY_COPY.moveBack,
    );
    // Its own words, never the sheet's.
    expect(screen.queryByText('the sheet’s line')).toBeNull();
  });

  it('sends the same occurrence back to the day it left, then says so with no Move back and keeps focus', async () => {
    const p = plan();
    const { sent } = show(p, later(p), [
      { ok: true, fromDay: p.day, toDay: later(p) },
      { ok: true, fromDay: later(p), toDay: p.day },
    ]);
    await tap('Move Conditioning');
    await tap(DAY_COPY.moveBackLabel('today'));
    const [move, back] = sent;
    expect(back).toMatchObject({
      profilePublicId: move!.profilePublicId,
      workoutPublicId: move!.workoutPublicId,
      // The occurrence's first due day, not the day it left: the two differ here.
      firstDueDay: '2026-11-12',
      toDay: p.day,
    });
    expect(back!.clientId).not.toBe(move!.clientId);
    const text = DAY_COPY.moveLine.back('Conditioning', p.day, p.today);
    expect(document.activeElement).toBe(group(text));
    expect(screen.queryByRole('button', { name: DAY_COPY.moveBackLabel('today') })).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it('a Move back that found it already there says so, not that this tap did it', async () => {
    const p = plan();
    show(p, later(p), [
      { ok: true, fromDay: p.day, toDay: later(p) },
      { ok: true, fromDay: p.day, toDay: p.day },
    ]);
    await tap('Move Conditioning');
    await tap(DAY_COPY.moveBackLabel('today'));
    expect(document.activeElement).toBe(
      group(DAY_COPY.moveLine.backElsewhere('Conditioning', p.day, p.today)),
    );
    expect(screen.queryByRole('button', { name: /Move back/ })).toBeNull();
  });

  it('Move back’s answer, still open after midnight, is said again for the new day', async () => {
    const p = plan();
    const { rerender } = show(p, later(p), [
      { ok: true, fromDay: p.day, toDay: later(p) },
      { ok: true, fromDay: later(p), toDay: p.day },
    ]);
    await tap('Move Conditioning');
    await tap(DAY_COPY.moveBackLabel('today'));
    expect(group('Conditioning is back today.')).toBeTruthy();
    rerender({ ...p, today: addDays(p.today, 1) });
    expect(group('Conditioning was moved back to yesterday.')).toBeTruthy();
  });

  it('a dropped Move back keeps the button and its attempt, and says so', async () => {
    const p = plan();
    const { sent } = show(p, later(p), [{ ok: true, fromDay: p.day, toDay: later(p) }]);
    await tap('Move Conditioning');
    const button = screen.getByRole('button', { name: DAY_COPY.moveBackLabel('today') });
    button.focus();
    await tap(DAY_COPY.moveBackLabel('today'));
    expect(group(DAY_COPY.moveLine.failed)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain(DAY_COPY.moveLine.failed);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: DAY_COPY.moveBackLabel('today') }),
    );
    await tap(DAY_COPY.moveBackLabel('today'));
    expect(sent[2]!.clientId).toBe(sent[1]!.clientId);
  });

  it('a refused Move back says why, has no button, re-reads, and takes focus', async () => {
    const p = plan();
    show(p, later(p), [
      { ok: true, fromDay: p.day, toDay: later(p) },
      { ok: false, reason: 'started' },
    ]);
    await tap('Move Conditioning');
    await tap(DAY_COPY.moveBackLabel('today'));
    const text = DAY_COPY.moveLine.started('Conditioning', later(p), p.today);
    expect(document.activeElement).toBe(group(text));
    expect(screen.queryByRole('button', { name: /Move back/ })).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it('each new line’s Move back is a new attempt, never the last line’s clientId', async () => {
    const p = plan();
    const there = { ok: true as const, fromDay: p.day, toDay: later(p) };
    const back = { ok: true as const, fromDay: later(p), toDay: p.day };
    const { sent } = show(p, later(p), [there, back, there, back]);
    await tap('Move Conditioning');
    await tap(DAY_COPY.moveBackLabel('today'));
    await tap('Move Conditioning');
    await tap(DAY_COPY.moveBackLabel('today'));
    expect(sent.map((input) => input.toDay)).toEqual([later(p), p.day, later(p), p.day]);
    expect(sent[3]!.clientId).not.toBe(sent[1]!.clientId);
  });

  // The move's own rule decides, not whether the day takes a ✓: every day ahead takes none, so tying the
  // two hid Move back on all six (2w6's plan, UX finding B2). The write refuses a move back it can't make.
  it('🔴 a day that stops taking a ✓ under the page keeps Move back', async () => {
    const p = plan();
    const { rerender } = show(p, later(p), [{ ok: true, fromDay: p.day, toDay: later(p) }]);
    await tap('Move Conditioning');
    rerender({ ...p, writable: false });
    expect(screen.getByRole('button', { name: DAY_COPY.moveBackLabel('today') })).toBeTruthy();
  });

  it('🔴 a day that takes no ✓ from the start offers Move back', async () => {
    const p = { ...plan(), writable: false };
    show(p, later(p), [{ ok: true, fromDay: p.day, toDay: later(p) }]);
    await tap('Move Conditioning');
    expect(screen.getByRole('button', { name: DAY_COPY.moveBackLabel('today') })).toBeTruthy();
  });
});

describe('a move home’s Move back (the move left the workout’s first due day)', () => {
  // Heavy B, due today (11-14), moved to 11-16: back would be home, so only the re-read can offer it.
  const W = (p: DayPlan) => p.workouts.find((w) => w.name === 'Heavy B')!;
  const later = (p: DayPlan) => addDays(p.today, 2);
  /** The re-read after the move: Heavy B has left today and is listed as moved away. */
  function reRead(p: DayPlan, canMoveBack: boolean): DayPlan {
    const w = W(p);
    return {
      ...p,
      workouts: p.workouts.filter((x) => x !== w),
      movedAway: [
        {
          programPublicId: w.programPublicId!,
          workoutPublicId: w.workoutPublicId!,
          name: w.name,
          fromDay: p.day,
          toDay: later(p),
          firstDueDay: p.day,
          ...(canMoveBack ? { canMoveBack: true as const } : {}),
        },
      ],
    };
  }

  it('offers nothing until the re-read, then Move back from its canMoveBack', async () => {
    const p = fixture('today-with-occurrences');
    const { rerender } = show(p, later(p), [{ ok: true, fromDay: p.day, toDay: later(p) }]);
    await tap('Move Heavy B');
    expect(document.activeElement).toBe(
      group(DAY_COPY.moveLine.moved('Heavy B', p.day, later(p), p.today)),
    );
    expect(screen.queryByRole('button', { name: /Move back/ })).toBeNull();
    rerender(reRead(p, true));
    expect(screen.getByRole('button', { name: DAY_COPY.moveBackLabel('today') })).toBeTruthy();
  });

  it('a re-read with no canMoveBack offers no Move back', async () => {
    const p = fixture('today-with-occurrences');
    const { rerender } = show(p, later(p), [{ ok: true, fromDay: p.day, toDay: later(p) }]);
    await tap('Move Heavy B');
    rerender(reRead(p, false));
    expect(screen.queryByRole('button', { name: /Move back/ })).toBeNull();
  });

  it('a dropped Move back whose offer a later re-read withdraws says it couldn’t confirm, not "try again"', async () => {
    const p = fixture('today-with-occurrences');
    const { rerender } = show(p, later(p), [{ ok: true, fromDay: p.day, toDay: later(p) }]);
    await tap('Move Heavy B');
    rerender(reRead(p, true));
    await tap(DAY_COPY.moveBackLabel('today'));
    expect(group(DAY_COPY.moveLine.failed)).toBeTruthy();
    // The lost answer had landed: the next re-read has Heavy B home again, so nothing to offer.
    rerender(p);
    expect(group(DAY_COPY.moveLine.unconfirmed)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Move back/ })).toBeNull();
  });

  it('a home Move back refused not_scheduled says the workout is no longer due at home', async () => {
    const p = fixture('today-with-occurrences');
    const { rerender } = show(p, later(p), [
      { ok: true, fromDay: p.day, toDay: later(p) },
      { ok: false, reason: 'not_scheduled' },
    ]);
    await tap('Move Heavy B');
    rerender(reRead(p, true));
    await tap(DAY_COPY.moveBackLabel('today'));
    const text = DAY_COPY.moveLine.notDue('Heavy B', p.day, later(p), p.today);
    expect(document.activeElement).toBe(group(text));
  });
});

describe('the other answers', () => {
  it('a move to the day it was already on says nothing changed, and that a picked reason was not saved', async () => {
    const p = fixture('today-with-occurrences');
    show(p, p.day, [{ ok: true, fromDay: p.day, toDay: p.day }], 'travel');
    await tap('Move Heavy B');
    const text = [
      DAY_COPY.moveLine.already('Heavy B', p.day, p.today),
      DAY_COPY.moveLine.reasonNotSaved,
    ].join(' ');
    expect(document.activeElement).toBe(group(text));
    expect(screen.queryByRole('button', { name: /Move back/ })).toBeNull();
  });

  it('a stale answer shows the sheet’s line, with no Move back, and takes focus', async () => {
    const p = fixture('today-with-occurrences');
    function Stale() {
      const move = useDayMove();
      return (
        <button
          type="button"
          onClick={() => move!.onDone({ line: 'changed elsewhere', stale: true })}
        >
          stale
        </button>
      );
    }
    render(
      <DayScreen
        plan={p}
        actions={actionsWith(async () => ({ ok: true, fromDay: p.day, toDay: p.day }))}
        moveControl={<Stale />}
      />,
    );
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'stale' })[0]!);
    });
    expect(document.activeElement).toBe(group('changed elsewhere'));
    expect(screen.queryByRole('button', { name: /Move back/ })).toBeNull();
  });

  it('a route without moveWorkout hands the control no move, and no line shows', () => {
    const p = fixture('today-with-occurrences');
    function Probe() {
      return <span>{useDayMove() === null ? 'no move' : 'move'}</span>;
    }
    render(<DayScreen plan={p} actions={actionsWith()} moveControl={<Probe />} />);
    expect(screen.getAllByText('no move').length).toBeGreaterThan(0);
    expect(screen.queryByText('move')).toBeNull();
    expect(screen.queryByRole('group')).toBeNull();
  });
});

describe('an answer that arrives late, after another move', () => {
  // Naming the workout before the write has no case: the sheet is in the card, so losing it changes
  // nothing on screen (the card leaves and no line shows, or it stays and the re-read names it).

  // Conditioning left its first due day before (so it has Move back at once); Heavy B is due today.
  const plan = () => fixture('moved-onto-a-due-day');
  const later = (p: DayPlan) => addDays(p.today, 2);
  const there = (p: DayPlan): MoveWorkoutResult => ({ ok: true, fromDay: p.day, toDay: later(p) });
  const movedText = (p: DayPlan, workout: string) =>
    DAY_COPY.moveLine.moved(workout, p.day, later(p), p.today);

  /**
   * The sheet in its two steps: Move sends the write, Close is its `onDone` once focus is back. A
   * cancelled sheet is never closed here, as the real one then never calls `onDone`.
   */
  function TwoStep({ toDay }: { toDay: string }) {
    const occurrence = useWorkoutOccurrence();
    const move = useDayMove();
    if (!occurrence || !move) return null;
    const { workoutPublicId, firstDueDay, name } = occurrence;
    return (
      <>
        <button
          type="button"
          onClick={() =>
            void move.moveWorkout({
              clientId: '0190f0a0-0000-7000-8000-000000020102',
              profilePublicId: '00000000-0000-7000-8000-000000000001',
              workoutPublicId,
              firstDueDay,
              toDay,
            })
          }
        >{`Move ${name}`}</button>
        <button
          type="button"
          onClick={() => move.onDone({ line: 'the sheet’s line', stale: false })}
        >{`Close ${name}`}</button>
      </>
    );
  }

  /** The day over a `moveWorkout` whose nth write stays in flight until `answer(n, …)` or `drop(n)`. */
  function showHeld(p: DayPlan) {
    const held: { resolve(result: MoveWorkoutResult): void; reject(error: Error): void }[] = [];
    const moveWorkout = () =>
      new Promise<MoveWorkoutResult>((resolve, reject) => held.push({ resolve, reject }));
    render(
      <DayScreen
        plan={p}
        actions={actionsWith(moveWorkout)}
        moveControl={<TwoStep toDay={later(p)} />}
      />,
    );
    return {
      answer: (n: number, result: MoveWorkoutResult) => act(async () => held[n]!.resolve(result)),
      drop: (n: number) => act(async () => held[n]!.reject(new Error('dropped'))),
    };
  }

  it('a cancelled move that lands after the next one does not give the line its workout', async () => {
    const p = plan();
    const { answer } = showHeld(p);
    await tap('Move Conditioning'); // Cancelled in flight: its sheet never closes with an answer.
    await tap('Move Heavy B');
    await answer(1, there(p));
    await answer(0, there(p));
    await tap('Close Heavy B');
    expect(group(movedText(p, 'Heavy B'))).toBeTruthy();
  });

  /**
   * Conditioning moved, its Move back in flight, then Heavy B moved: the line is Heavy B's. Actions
   * are sent one at a time, but closing a sheet is a history move, which lets the next write go
   * before this one answers (Heavy B's sheet opened, cancelled, then opened again).
   */
  async function replaceTheLine(p: DayPlan) {
    const held = showHeld(p);
    await tap('Move Conditioning');
    await held.answer(0, there(p));
    await tap('Close Conditioning');
    await tap(DAY_COPY.moveBackLabel('today'));
    await tap('Move Heavy B');
    await held.answer(2, there(p));
    await tap('Close Heavy B');
    expect(group(movedText(p, 'Heavy B'))).toBeTruthy();
    return held;
  }

  it('a Move back that lands after a newer move leaves the newer move’s line', async () => {
    const p = plan();
    const { answer } = await replaceTheLine(p);
    await answer(1, { ok: true, fromDay: later(p), toDay: p.day });
    expect(group(movedText(p, 'Heavy B'))).toBeTruthy();
  });

  it('a Move back dropped after a newer move leaves the newer move’s line', async () => {
    const p = plan();
    const { drop } = await replaceTheLine(p);
    await drop(1);
    expect(group(movedText(p, 'Heavy B'))).toBeTruthy();
  });

  it('a Move back dropped after a newer move is not announced: its button has gone', async () => {
    const p = plan();
    const { drop } = await replaceTheLine(p);
    await drop(1);
    expect(screen.getByRole('status').textContent).not.toContain(DAY_COPY.moveLine.failed);
  });
});

describe('DAY_COPY.moveLine says its days as a sentence does', () => {
  // The program page's rule (#1063): "on" before a date only, "set for" where a day is kept.
  const TODAY = '2026-12-14';
  const TOMORROW = '2026-12-15';
  const DATE = '2026-12-17';

  it('back: "on" before a date only', () => {
    expect(DAY_COPY.moveLine.back('Heavy B', TODAY, TODAY)).toBe('Heavy B is back today.');
    expect(DAY_COPY.moveLine.back('Heavy B', TOMORROW, TODAY)).toBe('Heavy B is back tomorrow.');
    expect(DAY_COPY.moveLine.back('Heavy B', DATE, TODAY)).toBe('Heavy B is back on Thu, Dec 17.');
  });

  it('notDue: the home day takes "on" only as a date; the day it stays on is "set for"', () => {
    expect(DAY_COPY.moveLine.notDue('Heavy B', TODAY, TOMORROW, TODAY)).toBe(
      'Heavy B isn’t due today any more, so it stays set for tomorrow.',
    );
    expect(DAY_COPY.moveLine.notDue('Heavy B', DATE, TODAY, TODAY)).toBe(
      'Heavy B isn’t due on Thu, Dec 17 any more, so it stays set for today.',
    );
  });

  it('started and already: "set for" the day, never "on today"; a started past day stays "on" it', () => {
    expect(DAY_COPY.moveLine.started('Heavy B', TODAY, TODAY)).toBe(
      'Heavy B has been started, so it stays set for today.',
    );
    expect(DAY_COPY.moveLine.started('Heavy B', '2026-12-12', TODAY)).toBe(
      'Heavy B has been started, so it stays on Sat, Dec 12.',
    );
    expect(DAY_COPY.moveLine.already('Heavy B', TODAY, TODAY)).toBe(
      'Heavy B is already set for today. Nothing changed.',
    );
    expect(DAY_COPY.moveLine.already('Heavy B', DATE, TODAY)).toBe(
      'Heavy B is already set for Thu, Dec 17. Nothing changed.',
    );
  });

  // A missed workout's Move back goes to a day before today, and a line can stay open past midnight.
  it('a day before today: never "is back yesterday" or "set for yesterday"', () => {
    const YESTERDAY = '2026-12-13';
    const { back, backElsewhere, already, started, notDue, moved } = DAY_COPY.moveLine;
    expect(back('Heavy B', YESTERDAY, TODAY)).toBe('Heavy B was moved back to yesterday.');
    expect(back('Heavy B', '2026-12-12', TODAY)).toBe('Heavy B was moved back to Sat, Dec 12.');
    expect(backElsewhere('Heavy B', YESTERDAY, TODAY)).toBe(
      'Heavy B was already moved back to yesterday. Nothing changed.',
    );
    expect(already('Heavy B', YESTERDAY, TODAY)).toBe(
      'Heavy B was already set for yesterday. Nothing changed.',
    );
    expect(started('Heavy B', YESTERDAY, TODAY)).toBe(
      'Heavy B has been started, so it stays on yesterday.',
    );
    expect(notDue('Heavy B', YESTERDAY, TODAY, TODAY)).toBe(
      'Heavy B is no longer planned for yesterday, so it stays set for today.',
    );
    expect(notDue('Heavy B', TODAY, YESTERDAY, TODAY)).toBe(
      'Heavy B isn’t due today any more, so it stays on yesterday.',
    );
    expect(moved('Heavy B', YESTERDAY, TODAY, TODAY)).toBe(
      'Moved Heavy B from yesterday to today.',
    );
  });

  // Already there: another phone, or this one's own move that landed after Cancel. Never who.
  it('backElsewhere: it was already there, and nothing changed', () => {
    expect(DAY_COPY.moveLine.backElsewhere('Heavy B', TODAY, TODAY)).toBe(
      'Heavy B is already back today. Nothing changed.',
    );
    expect(DAY_COPY.moveLine.backElsewhere('Heavy B', DATE, TODAY)).toBe(
      'Heavy B is already back on Thu, Dec 17. Nothing changed.',
    );
  });

  it('moved: "from … to …" takes the bare days', () => {
    expect(DAY_COPY.moveLine.moved('Heavy B', TODAY, DATE, TODAY)).toBe(
      'Moved Heavy B from today to Thu, Dec 17.',
    );
  });
});
