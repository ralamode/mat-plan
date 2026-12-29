import {
  type HeldRow,
  ROW_REFUSAL,
  type RowRefusal,
  type RowResult,
  type RowValues,
  TRACKING_TYPE_FIELDS,
  type TrackingType,
  trackingTypeSchema,
  unitsForTrackingType,
} from '@mat-plan/shared';
import { and, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { Schema } from '../../client';
import { schema } from '../../client';
import { liveQuantities, type PrescribedQuantity } from '../../queries/day/prescription-terms';
import { readStoredRows } from '../../queries/day/stored-row-values';
import type { HouseholdScope } from '../../scope';
import { setLocalLockTimeout, type Executor } from '../executor';
import { isLiveProfile, movementIsAvailableTo } from '../ownership';

/**
 * The steps the day's row writers share (FAM-1 11c, plan S1): `logRow`, `untickRow` and
 * `retickRow` (`log-row.ts`, 11b) and `amendRow` (`amend-row.ts`, 11c-i). Lifted out of `log-row.ts`
 * unchanged, so Change runs the same checks as a ✓ rather than a copy of them.
 *
 * ⚠️ Not exported from `writers/day/index.ts`: each step runs inside its caller's transaction, and
 * the ids it takes are ones the caller already proved owned.
 */

/** Why a refused row write did not happen, thrown so the transaction rolls back. Never escapes. */
export class RowRefused extends Error {
  constructor(readonly reason: RowRefusal) {
    super(`row write refused: ${reason}`);
    this.name = 'RowRefused';
  }
}

/** Refuse from inside a writer's transaction: everything it began is rolled back. */
export function refuse(reason: RowRefusal): never {
  throw new RowRefused(reason);
}

/** Run one writer's transaction, turning a `RowRefused` into its typed answer. */
export async function rowTransaction(
  db: NodePgDatabase<Schema>,
  fn: (tx: Executor) => Promise<RowResult>,
): Promise<RowResult> {
  try {
    return await db.transaction((tx) => fn(tx));
  } catch (error) {
    if (error instanceof RowRefused) return { ok: false, reason: error.reason };
    throw error;
  }
}

/**
 * Step 1: **the profile, by `public_id` inside the scope** (`isLiveProfile`), else `not_found`.
 * Returns its internal id and `archived_at`, which the window check reads. Split from the window
 * (11c, S1) because Change learns its day from the entry, after it has found it.
 *
 * 🔴 **The athlete's lock domain** (spec § Workout occurrences → Locks; Beta 1 chunk 2w 2w4). Every
 * logging write (✓, un-tick, re-tick, Change) starts here, so this is where it takes the profile row
 * `FOR SHARE`: first, before any entry lock (profile before entries, the erasure's order and
 * `clearDay`'s), after `lock_timeout` (`setLocalLockTimeout`), so a ✓ behind a stuck profile writer
 * (an erasure mid-flight) throws 55P03 after `LOCK_TIMEOUT` instead of hanging. A schedule write
 * (`lockAthletes`, `FOR NO KEY UPDATE`) waits on it and it on the schedule write, so a ✓ never lands
 * between a schedule write's check and its write; two logging writes share it, so neither waits on the
 * other's profile lock (on the same entry they still can). ⚠️ The bound covers every later lock wait in the transaction too (an entry's `FOR UPDATE`
 * behind another phone's un-tick), as it does for `clearDay`. `db:verify` pins the mode, the order and
 * the timeout from this source (PGlite cannot show a wait).
 */
export async function openProfile(
  exec: Executor,
  args: { scope: HouseholdScope; profilePublicId: string },
): Promise<{ id: number; archivedAt: Date | null }> {
  await setLocalLockTimeout(exec);
  const [profile] = await exec
    .select({ id: schema.profiles.id, archivedAt: schema.profiles.archivedAt })
    .from(schema.profiles)
    .where(isLiveProfile(args.profilePublicId, args.scope))
    .limit(1)
    .for('share');
  if (!profile) refuse(ROW_REFUSAL.not_found);
  return profile;
}

/**
 * `openProfile` for a write that **counts before it writes** (Add an extra and its Undo, against
 * `MAX_DAY_EXTRAS`): the same row, `FOR NO KEY UPDATE`, so two of them for one athlete run one after
 * the other. Under `openProfile`'s shared lock both would read the same count and both would write.
 * It is taken first, never raised from the shared lock: two writers raising it would deadlock.
 */
export async function openProfileExclusive(
  exec: Executor,
  args: { scope: HouseholdScope; profilePublicId: string },
): Promise<{ id: number; archivedAt: Date | null }> {
  await setLocalLockTimeout(exec);
  const [profile] = await exec
    .select({ id: schema.profiles.id, archivedAt: schema.profiles.archivedAt })
    .from(schema.profiles)
    .where(isLiveProfile(args.profilePublicId, args.scope))
    .limit(1)
    .for('no key update');
  if (!profile) refuse(ROW_REFUSAL.not_found);
  return profile;
}

/**
 * What one stored row holds, with its origins, read the one way (`readStoredRows`). A program row
 * always has a set. Change reads the row it replaces through it (chunk 2 plan D2).
 */
export async function storedRow(exec: Executor, entryId: number): Promise<HeldRow> {
  const row = (await readStoredRows(exec, [entryId])).get(entryId);
  if (!row) throw new Error(`program row entry ${entryId} has no live set`);
  return row;
}

/** What one stored row holds, its numbers only: a ✓'s and a Change's answer, and a replay's. */
export async function storedValues(exec: Executor, entryId: number): Promise<RowValues> {
  return (await storedRow(exec, entryId)).values;
}

/**
 * **Does the prescription's quantity fit its tracking type?** Every live quantity is in the type's
 * slot and in a unit the type may use (`unitsForTrackingType`, the editor's own list: the fixed unit
 * where the type has one); and a type whose unit comes from the prescription has one. A malformed
 * prescription (a Duration in `lb`) answers `bad_value` rather than storing a wrong row or reaching
 * `entryUnitFor`'s throw.
 */
export function fitsItsType(trackingType: TrackingType, quantities: readonly PrescribedQuantity[]) {
  const fields = TRACKING_TYPE_FIELDS[trackingType];
  const units = unitsForTrackingType(trackingType);
  const fits = quantities.every((q) => q.slot === fields.slot && units.includes(q.unit));
  const unitKnown = fields.slot === null || fields.unit !== null || quantities.length > 0;
  return fits && unitKnown;
}

/** A row found by its `public_id` (from a request) or by internal id (read off an owned row). */
export type ById = { publicId: string } | { id: number };

/** What `rowItem` found: the prescription, its live quantities and its movement's type. */
export type RowItem = {
  prescription: {
    id: number;
    movementId: number;
    sets: number | null;
    targetReps: string | null;
    supersetLabel: string | null;
    supersetOrder: number | null;
  };
  quantities: PrescribedQuantity[];
  movement: { name: string };
  trackingType: TrackingType;
};

/** What `rowItem` is asked for: the prescription, and the workout it must belong to. */
type RowItemArgs = { prescription: ById; workoutId: number };

/**
 * Steps 5 and 6: **the prescription, IN this workout, and its movement.**
 *
 * - The prescription is named by `public_id` (a ✓) or by internal id (Change, which read it off its
 *   own locked entry), and must belong to `workoutId`: a mismatched pair is `not_found`. Its live
 *   quantities come in the same statement. A hidden one is `program_changed`.
 * - The movement is re-checked inside the transaction against the household
 *   (`movementIsAvailableTo`), else `not_found`.
 * - `lockMovement: 'key share'` reads the movement row `FOR KEY SHARE`, in the same statement. Only
 *   `logRow` passes it: it copies `movement.name` onto the entry, so a rename of the movement (which
 *   locks the row `FOR UPDATE` before it rewrites the entries) must not commit between this read and
 *   that write. A ✓ in flight finishes first and its entry is renamed with the rest; a later ✓ waits
 *   and reads the new name. It conflicts with nothing but `FOR UPDATE` and a delete or key change of
 *   the row: an entry insert's foreign-key check already takes the same lock, later. 🔴 `amendRow`
 *   must never pass it: it locks its entry before this read, the reverse of the rename's order
 *   (movement, then entries), so the two could deadlock; and it never writes the name.
 * - **Only the locked call's type returns `movement.name`** (the overloads; the value is there at
 *   run time either way), so a caller cannot copy a name it read unlocked without a cast.
 *   `verify/day.ts` (`verifyLogLocksTheMovement`) pins which callers lock.
 */
export async function rowItem(
  exec: Executor,
  scope: HouseholdScope,
  args: RowItemArgs & { lockMovement: 'key share' },
): Promise<RowItem>;
export async function rowItem(
  exec: Executor,
  scope: HouseholdScope,
  args: RowItemArgs,
): Promise<Omit<RowItem, 'movement'>>;
export async function rowItem(
  exec: Executor,
  scope: HouseholdScope,
  args: RowItemArgs & { lockMovement?: 'key share' },
): Promise<RowItem> {
  // 5 — the prescription, IN this workout (a mismatched pair is `not_found`), with its live
  //     quantities in the same statement.
  const rows = await exec
    .select({
      id: schema.prescriptions.id,
      deletedAt: schema.prescriptions.deletedAt,
      movementId: schema.prescriptions.movementId,
      sets: schema.prescriptions.sets,
      targetReps: schema.prescriptions.targetReps,
      supersetLabel: schema.prescriptions.supersetLabel,
      supersetOrder: schema.prescriptions.supersetOrder,
      slot: schema.prescriptionQuantities.slot,
      unit: schema.prescriptionQuantities.unit,
      valueMin: schema.prescriptionQuantities.valueMin,
      valueMax: schema.prescriptionQuantities.valueMax,
    })
    .from(schema.prescriptions)
    .leftJoin(
      schema.prescriptionQuantities,
      and(
        eq(schema.prescriptionQuantities.prescriptionId, schema.prescriptions.id),
        isNull(schema.prescriptionQuantities.deletedAt),
      ),
    )
    .where(
      and(
        'publicId' in args.prescription
          ? eq(schema.prescriptions.publicId, args.prescription.publicId)
          : eq(schema.prescriptions.id, args.prescription.id),
        eq(schema.prescriptions.workoutId, args.workoutId),
      ),
    );
  const prescription = rows[0];
  if (!prescription) refuse(ROW_REFUSAL.not_found);
  if (prescription.deletedAt !== null) refuse(ROW_REFUSAL.program_changed);
  // Its live quantities as numbers; two in one slot throw (`liveQuantities`, E5).
  const quantities = liveQuantities(prescription.id, rows);

  // 6 — the movement, re-checked inside the transaction against the household; locked when the
  //     caller copies its name (`lockMovement`, above).
  const movementRead = exec
    .select({ name: schema.movements.name, trackingType: schema.movements.trackingType })
    .from(schema.movements)
    .where(and(eq(schema.movements.id, prescription.movementId), movementIsAvailableTo(scope)))
    .limit(1);
  const [movement] = await (args.lockMovement ? movementRead.for(args.lockMovement) : movementRead);
  if (!movement) refuse(ROW_REFUSAL.not_found);
  return {
    prescription: {
      id: prescription.id,
      movementId: prescription.movementId,
      sets: prescription.sets,
      targetReps: prescription.targetReps,
      supersetLabel: prescription.supersetLabel,
      supersetOrder: prescription.supersetOrder,
    },
    quantities,
    movement: { name: movement.name },
    trackingType: trackingTypeSchema.parse(movement.trackingType),
  };
}
