import { addDays, type Occurrence } from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import { moveBackOffer } from '@/components/program-builder/move-day/move-day-model';

/**
 * **Owed line `:102`, the day toast's Move back** (P28, R21, RG45; moved here from
 * `packages/shared/src/program/owed.test.ts`). The day page offers Move back by the program page's
 * own rule, `moveBackOffer` (one function for both, spec § Delta 6, decision 10), read against the
 * day plan's `occurrences`. Every case the line names is here, so the day's half stays proved
 * whatever the program page's own tests choose to cover. `wait` and `no` both show no button.
 */

const TODAY = '2026-12-14';
const W = '0190f0a0-0000-7000-8000-000000020001';
const OTHER_W = '0190f0a0-0000-7000-8000-000000020002';
const P = '0190f0a0-0000-7000-8000-000000020003';
const D = TODAY;
const T1 = addDays(TODAY, 2);
const T2 = addDays(TODAY, 4);

/** A moved occurrence as the re-read lists it: first due D, moved D → T1, Move back allowed. */
const entry = (over: Partial<Occurrence> = {}): Occurrence => ({
  programPublicId: P,
  workoutPublicId: W,
  name: 'Heavy A',
  programName: 'Kids',
  firstDueDay: D,
  fromDay: D,
  onDay: T1,
  canMoveBack: true,
  ...over,
});

/** The day the button goes back to, or `null` for no button. */
function backTo(
  request: { workoutPublicId: string; firstDueDay: string },
  receipt: { fromDay: string; toDay: string },
  occurrences: readonly Occurrence[] | undefined,
): string | null {
  const offer = moveBackOffer(request, receipt, occurrences, TODAY);
  return offer.kind === 'yes' ? offer.toDay : null;
}

describe('the day toast’s Move back (owed line :102)', () => {
  describe('a move home (fromDay is the first due day): only from the re-read’s canMoveBack', () => {
    const request = { workoutPublicId: W, firstDueDay: D };
    const receipt = { fromDay: D, toDay: T1 };

    it('offers home when the re-read’s matching entry has canMoveBack', () => {
      expect(backTo(request, receipt, [entry()])).toBe(D);
    });

    it('offers nothing before the re-read lists the move, or with no list', () => {
      expect(backTo(request, receipt, [])).toBeNull();
      expect(backTo(request, receipt, undefined)).toBeNull();
    });

    it('a retried move after a lost answer and a week edit: no canMoveBack on the re-read, so no Move back', () => {
      expect(backTo(request, receipt, [entry({ canMoveBack: undefined })])).toBeNull();
    });

    it('a re-read whose active move is a later one (D → T1 replayed after T1 → T2) offers no move home', () => {
      expect(backTo(request, receipt, [entry({ fromDay: T1, onDay: T2 })])).toBeNull();
    });

    it('a chain back onto the same day (D → T2 → T1) offers no move home to D', () => {
      expect(backTo(request, receipt, [entry({ fromDay: T2, onDay: T1 })])).toBeNull();
    });

    it('another occurrence’s move with the same two days offers no move home', () => {
      const otherOccurrence = entry({ firstDueDay: addDays(D, -7) });
      const otherWorkout = entry({ workoutPublicId: OTHER_W });
      expect(backTo(request, receipt, [otherOccurrence, otherWorkout])).toBeNull();
    });
  });

  describe('a plain Move back (fromDay is not the first due day): from the receipt', () => {
    // First due earlier, moved onto T1, now moved on to T2: back means T1, which is not home.
    const request = { workoutPublicId: W, firstDueDay: addDays(TODAY, -3) };

    it('offers fromDay with nothing re-read, and today', () => {
      expect(backTo(request, { fromDay: T1, toDay: T2 }, [])).toBe(T1);
      expect(backTo(request, { fromDay: TODAY, toDay: T2 }, [])).toBe(TODAY);
    });

    it('never offers a past day, yesterday included', () => {
      expect(backTo(request, { fromDay: addDays(TODAY, -1), toDay: T2 }, [])).toBeNull();
    });
  });

  it('a receipt whose fromDay equals its toDay offers no Move back at all', () => {
    const request = { workoutPublicId: W, firstDueDay: D };
    expect(backTo(request, { fromDay: T1, toDay: T1 }, [entry()])).toBeNull();
    expect(backTo(request, { fromDay: D, toDay: D }, [entry()])).toBeNull();
  });
});
