import { keyBySelf } from '../key-by-self';

/**
 * **When a workout can be moved, and how far a day looks ahead** (Beta 1 spec K6, K14; chunk 0
 * plan, PR 5, P21). **Values only, and zod-free:** `@mat-plan/shared/values` re-exports them for
 * client components (its header has the rule), so nothing here may import zod, and no function
 * belongs here. Where a workout is due (chunk 0 PR 7's rule) and whether a move is allowed (PR 8's
 * `decideMove`) live elsewhere. The program barrel re-exports them too.
 *
 * Pinned by literal in `schedule.test.ts`, each beside its value.
 */

/**
 * How far past today the day page looks ahead (FAM-1 12c; maintainer, 2026-11-17: "6 days ahead",
 * the rest of the coming week). The forward arrow and the week strip stop at today plus this, and a
 * later `?d=` renders today. **It bounds a move as well as a view:** a move is never further ahead
 * than the day page opens (`MOVE_AHEAD_DAYS`). `apps/web/lib/constants.ts` re-exports it, so the
 * day page reads it where it always has.
 */
export const LOOK_AHEAD_DAYS = 6;

/**
 * The furthest ahead a workout may be moved, counted from today: **the day page's look-ahead, never
 * a second number** (maintainer, 2026-11-30). A move past it answers `invalid` (`PROGRAM_REFUSALS`'
 * order docblock, `./actions`). ⚠️ This line is the only thing that holds the two together: a test
 * comparing them compares two numbers, which a second `6` would pass (plan P22).
 */
export const MOVE_AHEAD_DAYS = LOOK_AHEAD_DAYS;

/**
 * How far back a missed workout may still be moved, in days, counted from the occurrence's first
 * due day (K14). Further back answers `out_of_window`.
 */
export const MISSED_MOVE_WINDOW_DAYS = 7;

/**
 * The most moved workouts one day may hold for one athlete, across their programs (K6): active moved
 * destinations, counted as they stand after the write. One more answers `limit_reached`; a move home
 * adds none, so it is never refused by it (RG03).
 */
export const MAX_MOVED_ONTO_DAY = 2;

/**
 * Why a workout was moved, when the person says (K6): optional, one of these, and never free text.
 * Migration (c)'s CHECK and `MOT-1` read the same list.
 */
export const MOVE_REASONS = ['rest', 'competition', 'travel', 'family', 'other'] as const;
export type MoveReason = (typeof MOVE_REASONS)[number];
export const MOVE_REASON = keyBySelf(MOVE_REASONS);

/**
 * **Each reason as a person reads it** (the accepted prototype's reason set; board
 * `lane/contract-shapes/move-reason-labels`). One map for every surface that names a reason: the
 * Move day sheet's choices and the day page's "· {reason}" lines. `satisfies Record<MoveReason,
 * string>` makes a new member of `MOVE_REASONS` a compile error here, never a surface that renders a
 * raw value, as `PROFILE_KIND_LABELS` does. Display only: nothing branches on these words.
 */
export const MOVE_REASON_LABELS = {
  rest: 'Rest',
  competition: 'Competition',
  travel: 'Travel',
  family: 'Family',
  other: 'Other',
} as const satisfies Record<MoveReason, string>;
