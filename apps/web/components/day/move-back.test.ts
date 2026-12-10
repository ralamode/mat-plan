import {
  addDays,
  MISSED_MOVE_WINDOW_DAYS,
  MOVE_AHEAD_DAYS,
  type Occurrence,
} from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import { moveBackDay, reReadMoves, type ReReadMove } from './move-back';

const TODAY = '2026-12-14';
const W = '0190f0a0-0000-7000-8000-000000020001';
const OTHER_W = '0190f0a0-0000-7000-8000-000000020002';
const D = TODAY;
const T1 = addDays(TODAY, 2);
const T2 = addDays(TODAY, 4);

const move = (over: Partial<ReReadMove> = {}): ReReadMove => ({
  workoutPublicId: W,
  firstDueDay: D,
  fromDay: D,
  toDay: T1,
  canMoveBack: true,
  ...over,
});

// Owed line `:102` (P28, R21, RG45), moved here from packages/shared/src/program/owed.test.ts.
describe('moveBackDay: the line after a move offers Move back as the contract says', () => {
  describe('a move home (fromDay is the first due day): only from the re-read’s canMoveBack', () => {
    const request = { workoutPublicId: W, firstDueDay: D };
    const receipt = { fromDay: D, toDay: T1 };

    it('offers home when the re-read’s matching move has canMoveBack', () => {
      expect(moveBackDay(request, receipt, TODAY, [move()])).toBe(D);
    });

    it('offers nothing before the re-read lists the move', () => {
      expect(moveBackDay(request, receipt, TODAY, [])).toBeNull();
    });

    it('a retried move after a lost answer and a week edit: the re-read has no canMoveBack, so no Move back', () => {
      expect(moveBackDay(request, receipt, TODAY, [move({ canMoveBack: undefined })])).toBeNull();
    });

    it('a re-read whose active move is a later one (D → T1 replayed after T1 → T2) offers no move home', () => {
      expect(moveBackDay(request, receipt, TODAY, [move({ fromDay: T1, toDay: T2 })])).toBeNull();
    });

    it('another occurrence’s move with the same two days offers no move home', () => {
      const otherOccurrence = move({ firstDueDay: addDays(D, -7) });
      const otherWorkout = move({ workoutPublicId: OTHER_W });
      expect(moveBackDay(request, receipt, TODAY, [otherOccurrence, otherWorkout])).toBeNull();
    });

    it('a chained move ending on the same day (D → T2 → T1) offers no move home to D', () => {
      expect(moveBackDay(request, receipt, TODAY, [move({ fromDay: T2, toDay: T1 })])).toBeNull();
    });

    it('a matching move with a different toDay does not count', () => {
      expect(moveBackDay(request, receipt, TODAY, [move({ toDay: T2 })])).toBeNull();
    });
  });

  describe('a plain Move back (fromDay is not the first due day): from the receipt and the constants', () => {
    // First due last week, moved onto T1, now moved on to T2: back means T1, which is not home.
    const request = { workoutPublicId: W, firstDueDay: addDays(TODAY, -1) };

    it('offers fromDay with nothing re-read', () => {
      expect(moveBackDay(request, { fromDay: T1, toDay: T2 }, TODAY, [])).toBe(T1);
    });

    it('offers today', () => {
      expect(moveBackDay(request, { fromDay: TODAY, toDay: T2 }, TODAY, [])).toBe(TODAY);
    });

    it('never offers a past day, yesterday included', () => {
      const yesterday = addDays(TODAY, -1);
      const earlier = { ...request, firstDueDay: addDays(TODAY, -3) };
      expect(moveBackDay(earlier, { fromDay: yesterday, toDay: T2 }, TODAY, [])).toBeNull();
    });

    it('offers nothing for an occurrence first due before the missed-move window (out_of_window)', () => {
      const edge = { ...request, firstDueDay: addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS) };
      const old = { ...request, firstDueDay: addDays(TODAY, -MISSED_MOVE_WINDOW_DAYS - 1) };
      expect(moveBackDay(edge, { fromDay: T1, toDay: T2 }, TODAY, [])).toBe(T1);
      expect(moveBackDay(old, { fromDay: T1, toDay: T2 }, TODAY, [])).toBeNull();
    });

    it('offers the last day of the horizon, and nothing past it', () => {
      const last = addDays(TODAY, MOVE_AHEAD_DAYS);
      const past = addDays(TODAY, MOVE_AHEAD_DAYS + 1);
      expect(moveBackDay(request, { fromDay: last, toDay: T1 }, TODAY, [])).toBe(last);
      expect(moveBackDay(request, { fromDay: past, toDay: T1 }, TODAY, [])).toBeNull();
    });

    it('ignores a re-read’s canMoveBack, which belongs to moves home', () => {
      const notBack = move({ firstDueDay: request.firstDueDay, fromDay: T1, toDay: T2 });
      expect(
        moveBackDay(request, { fromDay: T1, toDay: T2 }, TODAY, [
          { ...notBack, canMoveBack: undefined },
        ]),
      ).toBe(T1);
    });
  });

  it('a receipt whose fromDay equals its toDay offers no Move back at all', () => {
    expect(
      moveBackDay({ workoutPublicId: W, firstDueDay: D }, { fromDay: T1, toDay: T1 }, TODAY, [
        move(),
      ]),
    ).toBeNull();
    expect(
      moveBackDay({ workoutPublicId: W, firstDueDay: D }, { fromDay: D, toDay: D }, TODAY, [
        move(),
      ]),
    ).toBeNull();
  });
});

describe('reReadMoves: both places a day plan carries a move', () => {
  it('lists movedAway entries and each card’s moved, with the card’s workout', () => {
    const away = { ...move(), workoutPublicId: W, programPublicId: OTHER_W, name: 'Heavy A' };
    const here = { fromDay: D, toDay: T1, firstDueDay: D, canMoveBack: true as const };
    const moves = reReadMoves({
      movedAway: [away],
      workouts: [{ workoutPublicId: OTHER_W, moved: here }, { workoutPublicId: W }] as never,
    });
    expect(moves).toEqual([away, { ...here, workoutPublicId: OTHER_W }]);
  });

  it('reads an absent movedAway as none', () => {
    expect(reReadMoves({ workouts: [] })).toEqual([]);
  });

  it('lists each moved occurrence, its onDay as toDay, and no unmoved one', () => {
    const base = {
      programPublicId: OTHER_W,
      workoutPublicId: W,
      name: 'Heavy A',
      programName: 'Kids',
    } satisfies Partial<Occurrence>;
    const moved: Occurrence = {
      ...base,
      firstDueDay: addDays(D, 1),
      onDay: T2,
      fromDay: addDays(D, 1),
      canMoveBack: true,
    };
    const unmoved: Occurrence = { ...base, firstDueDay: T1, onDay: T1 };
    expect(reReadMoves({ workouts: [], occurrences: [moved, unmoved] })).toEqual([
      { ...moved, toDay: T2 },
    ]);
  });

  it('a move home of another day’s occurrence is offered from the occurrences list alone', () => {
    // Moved from its own day (D + 1) to T2 through the missed or day sheet: no card, no movedAway here.
    const home = addDays(D, 1);
    const occurrence: Occurrence = {
      programPublicId: OTHER_W,
      workoutPublicId: W,
      name: 'Heavy A',
      programName: 'Kids',
      firstDueDay: home,
      onDay: T2,
      fromDay: home,
      canMoveBack: true,
    };
    const plan = { workouts: [], occurrences: [occurrence] };
    const request = { workoutPublicId: W, firstDueDay: home };
    expect(moveBackDay(request, { fromDay: home, toDay: T2 }, TODAY, reReadMoves(plan))).toBe(home);
  });
});
