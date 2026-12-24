/**
 * **The two graces of Beta 1's soft notes, and when a weight is far** (spec K8, L6, L9; chunk 0 plan
 * P9). Zod-free, and in their own module rather than `./bodyweight` (where K8 names them), because
 * they serve the soft notes (the weigh-in's note, `BODYWEIGHT_SOFT_CHANGE`) and the post-save ✓ (L6),
 * not only the weigh-in.
 *
 * **The graces are judged after the double-tap window, never instead of it.** A ✓ inside
 * `TICK_DOUBLE_TAP_MS` (`apps/web/lib/constants.ts`) of the tap before it is dropped first,
 * as it is today; a grace is only ever judged on a tap that survived that window. The three answer
 * different questions, and none replaces another. Lane L's plan for L6 and L13 confirms the order
 * against `components/day/use-row.ts`.
 *
 * Pinned by literal in `soft-notes.test.ts`.
 */

/**
 * After a soft note shows (the weigh-in's note past `BODYWEIGHT_SOFT_CHANGE`, L13; G1b's far-weight note, L9), a ✓ within this
 * many milliseconds of the note is ignored, and a later ✓ stores the value (K8).
 */
export const SURE_GRACE_MS = 1000;

/**
 * The post-save grace (K8, L6): a ✓ less than this many milliseconds after a logged set's field
 * finishes saving confirms the set and does not un-tick it.
 */
export const LATE_GRACE_MS = 700;

/**
 * **When a weight is far above another one** (K8, L9): the numbers `isFarWeight`
 * (`./program/weight-check`) compares by, for the check before a prescribed weight is saved and,
 * with L9, for the note on a logged one.
 *
 * - A total: more than `times` the last weight **and** more than `lb` (or `kg`) above it.
 * - One hand's or one side's: `eachTimes` the last weight or more, since a pair's total typed as one
 *   hand reads as double.
 */
export const FAR_WEIGHT = { times: 2, lb: 20, kg: 9, eachTimes: 2 } as const;
