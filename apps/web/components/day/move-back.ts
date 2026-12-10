import {
  isoDayDiff,
  MISSED_MOVE_WINDOW_DAYS,
  MOVE_AHEAD_DAYS,
  type DayPlan,
  type MoveWorkout,
} from '@mat-plan/shared';

/**
 * **Whether the line after a move offers Move back, and to which day** (Beta 1 chunk 3a L1-3b; P28,
 * R21, RG45). The rule is the contract's, `dayMoveSchema`'s docblock
 * (`packages/shared/src/program/day-shapes.ts`), and the program page's toast owes the same one
 * (owed line "chunk 4a (lane P)" in `packages/shared/src/program/owed.test.ts`): it should import
 * this rather than spell it again.
 *
 * - **A receipt whose `fromDay` equals its `toDay`** (the workout was already there): none.
 * - **A move home** (going back to `fromDay` would be the occurrence's first due day): only from
 *   `canMoveBack` on a re-read move with the request's workout and `firstDueDay` and the receipt's
 *   two days. Whether the workout is still regularly due at home is the server's fact; a re-read
 *   whose active move is a later one, or another occurrence's, does not match.
 * - **Otherwise a plain Move back to `fromDay`**, from the receipt and the constants: never a past
 *   day, never past the move horizon, and never for an occurrence first due before the missed-move
 *   window (the write's `out_of_window`). Both bounds are spelled here with `isoDayDiff` because a
 *   screen may not import the schedule rules (`dueness.ts`'s `inMoveHorizon` and `inMoveWindow`;
 *   the import pins in `apps/web/test/program-imports.test.ts`).
 *
 * The write still decides: every refusal is handled where Move back is sent.
 */
export type MoveBackRequest = Pick<MoveWorkout, 'workoutPublicId' | 'firstDueDay'>;
export type MoveReceipt = { fromDay: string; toDay: string };

/** A move as a re-read lists it: `DayPlan.movedAway`'s entries, and a card's `moved`. */
export type ReReadMove = {
  workoutPublicId: string | null;
  firstDueDay: string;
  fromDay: string;
  toDay: string;
  canMoveBack?: true;
};

export function moveBackDay(
  request: MoveBackRequest,
  receipt: MoveReceipt,
  today: string,
  reRead: readonly ReReadMove[],
): string | null {
  const { fromDay, toDay } = receipt;
  if (fromDay === toDay) return null;
  if (fromDay === request.firstDueDay) {
    const match = reRead.find(
      (m) =>
        m.workoutPublicId === request.workoutPublicId &&
        m.firstDueDay === request.firstDueDay &&
        m.fromDay === fromDay &&
        m.toDay === toDay,
    );
    return match?.canMoveBack ? fromDay : null;
  }
  const ahead = isoDayDiff(fromDay, today);
  const inWindow = isoDayDiff(today, request.firstDueDay) <= MISSED_MOVE_WINDOW_DAYS;
  return inWindow && ahead >= 0 && ahead <= MOVE_AHEAD_DAYS ? fromDay : null;
}

/**
 * Every move a day plan carries: the ones that left it, the ones moved onto it, and the athlete's
 * moved occurrences as Move day lists them (`onDay` is the active move's `toDay`). The last is the
 * only place a move of another day's occurrence shows, and it is what the program page has.
 */
export function reReadMoves(
  plan: Pick<DayPlan, 'movedAway' | 'workouts' | 'occurrences'>,
): ReReadMove[] {
  return [
    ...(plan.occurrences ?? []).flatMap((o) =>
      o.fromDay ? [{ ...o, fromDay: o.fromDay, toDay: o.onDay }] : [],
    ),
    ...(plan.movedAway ?? []),
    ...plan.workouts.flatMap((w) =>
      w.moved ? [{ ...w.moved, workoutPublicId: w.workoutPublicId }] : [],
    ),
  ];
}
