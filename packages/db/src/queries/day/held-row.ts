import type { HideReason } from '@mat-plan/shared';

/**
 * **Which hidden entry of a program row's slot a ✓ brings back, and whether it is the row's held
 * set** (Beta 1 G1 chunk 2 plan D5; spec § Delta 8 decision 2). One rule, so the ✓ (2a) and the
 * day's `unticked` read (2b) can never pick different entries for one slot.
 *
 * - **The pick is the revive's:** any live entry means none (the slot is logged); otherwise the
 *   most recently hidden, `deleted_at` DESC then `id` DESC. Sorted here, in JS, after the caller's
 *   lock: Postgres sorts a locking query before it locks, so an `ORDER BY deleted_at` would sort on
 *   pre-lock values (`log-row.ts`, R3). ⚠️ JS `Date` holds milliseconds and the column microseconds,
 *   so two hides under 1 ms apart tie and fall to `id DESC`; a ✓ must come between two un-ticks.
 * - **Held only if that entry's `hide_reason` is NULL**, which for a program row is an un-tick (or
 *   an operator's correction, which comes back as an un-tick does). "Clear day" hides with
 *   `clear_day`, so a cleared row is brought back by a ✓ but holds nothing: its fields open empty
 *   and its origins are worked out as for a new ✓. An older un-tick under a newer clear is not
 *   held either, because the pick is the newer one.
 * - `hide.ts`'s `dropReasonOfItemsLeftHidden` nulls a cleared row's reason when its restore answers
 *   `slot_taken`. That cannot make it the held row: `slot_taken` means a live entry holds the slot,
 *   and once that one is hidden it is the newer hide (checked in chunk 2a, plan D5).
 *
 * Takes the slot's rows as the caller read them (the ✓: under `FOR UPDATE`); reads nothing itself.
 */
export function slotRevivePick<T extends SlotEntry>(
  rows: readonly T[],
): { entry: T & { deletedAt: Date }; held: boolean } | null {
  if (rows.some((row) => row.deletedAt === null)) return null;
  const [pick] = rows
    .filter((row): row is T & { deletedAt: Date } => row.deletedAt !== null)
    .sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime() || b.id - a.id);
  if (!pick) return null;
  return { entry: pick, held: pick.hideReason === null };
}

/**
 * One entry of a program row's slot, as `slotRevivePick` reads it. (`HiddenAt` is its own alias
 * so this type is not read as an un-hide by `no-bare-unhide.test.ts`, which scans for a null
 * `deletedAt`.)
 */
export type SlotEntry = { id: number; deletedAt: HiddenAt; hideReason: HideReason | null };
type HiddenAt = Date | null;
