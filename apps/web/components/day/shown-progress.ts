import { MAX_SETS_PER_MOVEMENT, type DayWorkout } from '@mat-plan/shared';

import { rowKeyOf } from './use-row';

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
 */
export function shownProgress(
  workout: DayWorkout,
  workoutKey: string,
  shown: ReadonlyMap<string, boolean>,
): { done: number; total: number } {
  let { done, total } = workout.progress;
  for (const item of workout.items) {
    if (item.prescriptionPublicId === null) continue;
    const listed = new Set(item.rows.map((row) => row.set));
    for (const row of item.rows) {
      const report = shown.get(rowKeyOf(workoutKey, item, row));
      const was = row.logged !== null;
      if (report === undefined || report === was) continue;
      done += report ? 1 : -1;
      const extra = item.prescribedSets !== null && row.set > item.prescribedSets;
      if (extra && was) total -= 1;
    }
    // Rows shown this visit beyond the page's: set numbers run 1..MAX_SETS_PER_MOVEMENT.
    for (let set = 1; set <= MAX_SETS_PER_MOVEMENT; set++) {
      if (listed.has(set) || shown.get(rowKeyOf(workoutKey, item, { set })) !== true) continue;
      done += 1;
      total += 1;
    }
  }
  return { done, total };
}
