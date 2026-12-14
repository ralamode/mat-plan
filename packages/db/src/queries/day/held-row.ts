import type { HideReason } from '@mat-plan/shared';
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';

import { schema } from '../../client';
import type { Executor } from '../../writers/executor';
import { programRowOf } from './program-rows';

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
 * - ⚠️ `hide.ts`'s `dropReasonOfItemsLeftHidden` nulls a cleared row's reason when its restore
 *   answers `slot_taken`. `slot_taken` means a live entry holds the slot, so once that one is hidden it
 *   is the newer hide, and the pick is right. That rests on `hide.ts`'s `HIDE_CLOCK`, read after the
 *   hide's lock: with `now()`, its transaction's START, an un-tick whose transaction opened before
 *   the Clear day and committed after the failed restore hid with an OLDER stamp, and the cleared
 *   row became the pick and counted as held (#1047 round 1). It holds while a transaction hides a
 *   program slot at most once, as every app path does: a later hide in one transaction reuses the
 *   first one's clock (delete-and-restore.md invariant 5).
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
 * One entry of a program row's slot, as `slotRevivePick` reads it. The hide time has its own alias,
 * last on the line: `no-bare-unhide.test.ts` reads a null after `deletedAt:` as an un-hide.
 */
export type SlotEntry = { id: number; hideReason: HideReason | null; deletedAt: HiddenAt };
type HiddenAt = Date | null;

/**
 * **The day form (chunk 2 plan D5, D8): each program row slot of the athlete's day whose revive pick
 * is held**, as the internal id of the held (hidden) entry, keyed by {@link heldSlotKey}. The day's
 * `unticked` read (`day-plan.ts`) calls it on a writable day; the ✓ calls the point form above on
 * the same slot, so the two cannot choose different entries (mutation 713 flips this form's pick).
 *
 * The slot is the ✓'s (`log-row.ts`, `revive()`): the athlete's program rows on the day, in the
 * LIVE session of a workout (one per profile, day and workout, `SESSION_WORKOUT_DAY_UNIQUE_INDEX`),
 * by prescription and set. A live entry in the slot means none. One statement, live and hidden
 * entries together; it takes no lock, so a ✓ or an un-tick racing it is settled where the row is
 * assembled (D8: a row with `logged` carries no `unticked`).
 *
 * The session is the athlete's own (`sessions.profile_id`), as the logged rows' read requires.
 * Takes an internal profile id the caller has already resolved in scope.
 */
export async function heldEntriesOnDay(
  exec: Executor,
  profileId: number,
  day: string,
): Promise<Map<string, number>> {
  const e = schema.entries;
  const s = schema.sessions;
  const rows = await exec
    .select({
      id: e.id,
      deletedAt: e.deletedAt,
      hideReason: e.hideReason,
      workoutId: s.workoutId,
      prescriptionId: e.prescriptionId,
      set: e.prescriptionSet,
    })
    .from(e)
    .innerJoin(s, eq(s.id, e.sessionId))
    .where(
      and(
        programRowOf(profileId, day),
        eq(s.profileId, profileId),
        eq(s.activityDate, day),
        isNull(s.deletedAt),
        isNotNull(s.workoutId),
        isNotNull(e.prescriptionId),
      ),
    )
    .orderBy(asc(e.id));

  const slots = new Map<string, SlotEntry[]>();
  for (const row of rows) {
    const key = heldSlotKey(row.workoutId!, row.prescriptionId!, row.set!);
    slots.set(key, [...(slots.get(key) ?? []), row]);
  }
  const held = new Map<string, number>();
  for (const [key, slot] of slots) {
    const picked = slotRevivePick(slot);
    if (picked?.held) held.set(key, picked.entry.id);
  }
  return held;
}

/** A program row slot of one day, as {@link heldEntriesOnDay} keys it: workout, prescription, set. */
export function heldSlotKey(workoutId: number, prescriptionId: number, set: number): string {
  return `${workoutId}:${prescriptionId}:${set}`;
}
