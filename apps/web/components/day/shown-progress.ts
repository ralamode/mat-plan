import { MAX_SETS_PER_MOVEMENT, type DayWorkout } from '@mat-plan/shared';

import type { RowWriteKind } from './row-values';
import { cardKeyOf, rowKeyOf } from './use-row';

/**
 * A workout's count as its rows show it, at the tap (PERF-3 1b; plan `perf-3b-page-rerender.md`
 * § PR 1): the page's `progress`, corrected by what each row reports it shows (`shown`, keyed by
 * `rowKeyOf`; day-page.md invariant 26).
 *
 * - **Each report is compared with the row's prop now, never kept as a delta**: a row whose report
 *   agrees with the page's data moves nothing, so the page catching up never counts a ✓ twice.
 * - **Only items with a prescription count**, as the page's own count: a removed item's rows are in
 *   neither number.
 * - **A row the page does not list** (an added set, or an extra set the page dropped once un-ticked)
 *   counts only while it reports logged, and then in `done` and `total` together, as the page will.
 * - **An extra set** (`set` above the item's `prescribedSets`) that the page lists as logged leaves
 *   `total` with its un-tick, as the page drops its row then.
 *
 * `saving`: a ✓ or un-tick in flight that can change whether the workout is done, so "Done ✓"
 * waits for it (maintainer, 2026-11-30: only a save that can change done-ness holds it). That is
 * a row of a prescribed item within its prescription: an extra or added set moves `done` and
 * `total` together, and a removed item's rows count in neither, so their saves never hold it. A
 * Change never does either (`amend`). Collapse is held for any write through `busy`, not this.
 */
export function shownProgress(
  workout: DayWorkout,
  workoutKey: string,
  shown: ReadonlyMap<string, boolean>,
  inFlight: ReadonlyMap<string, RowWriteKind> = new Map(),
): { done: number; total: number; saving: boolean } {
  let { done, total } = workout.progress;
  let saving = false;
  for (const item of workout.items) {
    if (item.prescriptionPublicId === null) continue;
    const cardKey = cardKeyOf(workoutKey, item.prescriptionPublicId);
    const listed = new Set(item.rows.map((row) => row.set));
    for (const row of item.rows) {
      const key = rowKeyOf(cardKey, row);
      const extra = item.prescribedSets !== null && row.set > item.prescribedSets;
      const write = inFlight.get(key);
      if (!extra && write !== undefined && write !== 'amend') saving = true;
      const report = shown.get(key);
      const was = row.logged !== null;
      if (report === undefined || report === was) continue;
      done += report ? 1 : -1;
      if (extra && was) total -= 1;
    }
    // Rows shown this visit beyond the page's: set numbers run 1..MAX_SETS_PER_MOVEMENT.
    for (let set = 1; set <= MAX_SETS_PER_MOVEMENT; set++) {
      if (listed.has(set) || shown.get(rowKeyOf(cardKey, { set })) !== true) continue;
      done += 1;
      total += 1;
    }
  }
  return { done, total, saving };
}
