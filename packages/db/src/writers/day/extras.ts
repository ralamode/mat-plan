import {
  type AddExtra,
  ENTRY_UNIT_WITHOUT_QUANTITY,
  type ExtraResult,
  newId,
  type RemoveExtra,
  type RestoreExtra,
  type RestoreReason,
  ROW_REFUSAL,
  type RowRefusal,
  rowOrigins,
  TRACKING_TYPE,
  type TrackingType,
  trackingTypeSchema,
} from '@mat-plan/shared';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { Schema } from '../../client';
import { schema } from '../../client';
import { rowDayOpen } from '../../queries/day/day-window';
import { type ExtraRow, extraSetRows, readExtras, roomForExtras } from '../../queries/day/extras';
import { dayAssignments } from '../../queries/day/scheduled';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../executor';
import { hideEntries, restoreHidden } from '../hide';
import { movementIsAvailableTo } from '../ownership';
import { insertEntrySetRows } from '../session-rows';
import { openProfile, openProfileExclusive, refuse, RowRefused } from './row-steps';

/**
 * Beta 1 G1 chunk 2w, **2w8 — extras are saved** (spec K9, L11;
 * [plan](../../../../../docs/plans/beta1-g1-chunk-2w-writers.md) § 2w8): `addExtra`, `removeExtra`
 * and `restoreExtra`, the real writers behind the day fake's three (`apps/web/app/design/program/fakes.ts`),
 * answering as it does, refusal by refusal and in its order. The read side, what an extra is as rows
 * and its per-type table, is `queries/day/extras.ts`.
 *
 * - **One transaction each, a typed `ExtraResult`.** A refusal leaves by the row writers' sentinel
 *   throw (`RowRefused`), so nothing a refused write began commits; an unexpected database error is
 *   thrown to the caller. `retry` is never answered here.
 * - **Every id is checked in the scope** (plan D9): the athlete by `isLiveProfile` (`openProfile`);
 *   the item by `movementIsAvailableTo` (a library movement, or one of this household's own, not
 *   hidden); an entry only as an extra of THIS athlete on THIS day (`extraOf`). Anything else is
 *   `not_found`, the same answer as an id that does not exist.
 * - **The movement's name is frozen on the entry**, as a ✓ freezes it, so this is a `movement_name`
 *   writer: it reads the item FOR KEY SHARE, the statement that reads the name, and joins
 *   `verifyLogLocksTheMovement`. It takes no entry lock, so a rename's order (movement, then
 *   entries) holds.
 * - The caller supplies `today` (the athlete's active-timezone day) and the `workout_item` activity
 *   type id; nothing here reads a clock.
 */

/** An extra write's transaction: a `RowRefused` becomes its typed answer. */
async function extraTransaction(
  db: NodePgDatabase<Schema>,
  fn: (tx: Executor) => Promise<ExtraResult>,
): Promise<ExtraResult> {
  try {
    return await db.transaction((tx) => fn(tx));
  } catch (error) {
    if (error instanceof RowRefused) return { ok: false, reason: error.reason };
    throw error;
  }
}

/** An extra as all three writes answer it: its stored numbers, and its token once hidden. */
function answer(extra: ExtraRow): ExtraResult {
  return {
    ok: true,
    entryPublicId: extra.publicId,
    sets: extra.sets,
    amount: extra.amount,
    unit: extra.unit,
    ...(extra.hiddenAt !== null ? { hiddenAt: extra.hiddenAt } : {}),
  };
}

/** One extra of this athlete on this day, live or hidden, by its public id; `undefined` if none. */
async function extraNamed(exec: Executor, profileId: number, day: string, entryPublicId: string) {
  const [extra] = await readExtras(exec, { profileId, day, entryPublicId });
  return extra;
}

// ── addExtra ────────────────────────────────────────────────────────────────────────────────────────

/**
 * **Log one item to today, outside any program** (K9). The check order is the fake's:
 *
 * 1. the athlete, in the scope → else `not_found`;
 * 2. archived, or a day that is not today → `closed_day` (extras are today's only, K9);
 * 3. a replay: an entry already holding this `clientId` answers as stored (its `hiddenAt` once a
 *    Remove hid it) when it is an extra of this athlete on this day, else `not_found` — before the
 *    item and the program, so a retry answers as the first call did;
 * 4. the item, available to the scope → else `not_found`;
 * 5. the amount, and a distance's unit, that its type takes (`extraSetRows`) → else `bad_value`;
 * 6. the athlete on a program that day (the day's `onProgram` is `yes`: the resolver's own
 *    `dayAssignments`, so the page and the write agree; a rest day of a program they are on is on
 *    it) → else `not_scheduled`;
 * 7. room for one more: the day has fewer than `MAX_DAY_EXTRAS` listed → else `limit_reached`. Counted
 *    under the athlete's exclusive lock (`openProfileExclusive`), so two phones cannot both be the 70th;
 * 8. the entry and its sets. Two attempts with one `clientId` for one athlete meet at step 1's lock, and
 *    the later one answers at step 3. For two athletes they meet `uq_entries_client_id` here: the insert
 *    skips (`ON CONFLICT DO NOTHING`), and the later one answers `not_found`, as step 3 would.
 */
export async function addExtra(
  db: NodePgDatabase<Schema>,
  args: { scope: HouseholdScope; today: string; activityTypeId: number; input: AddExtra },
): Promise<ExtraResult> {
  const { scope, today, input } = args;
  return extraTransaction(db, async (tx) => {
    // 1 · 2
    const profile = await openProfileExclusive(tx, {
      scope,
      profilePublicId: input.profilePublicId,
    });
    if (profile.archivedAt !== null || input.day !== today) refuse(ROW_REFUSAL.closed_day);

    // 3 — a replay, pinned to an extra of this athlete on this day.
    const replay = await heldBy(tx, profile.id, input);
    if (replay) return replay;

    // 4 — the item. FOR KEY SHARE: its name is frozen on the entry below, so a rename cannot commit
    //     in between (the ✓'s rule, day-writers.md invariant 34). This writer takes no entry lock.
    const [item] = await tx
      .select({
        id: schema.movements.id,
        name: schema.movements.name,
        trackingType: schema.movements.trackingType,
      })
      .from(schema.movements)
      .where(and(eq(schema.movements.publicId, input.itemPublicId), movementIsAvailableTo(scope)))
      .limit(1)
      .for('key share');
    if (!item) refuse(ROW_REFUSAL.not_found);
    const trackingType = trackingTypeSchema.parse(item.trackingType);

    // 5 — the amount, by the item's type.
    const rows = extraSetRows(trackingType, input);
    if (!rows) refuse(ROW_REFUSAL.bad_value);

    // 6 — on a program that day.
    const assignments = await dayAssignments(tx, scope, profile.id, { day: input.day, today });
    if (!assignments.some((a) => a.onDay)) refuse(ROW_REFUSAL.not_scheduled);

    // 7 — room for one more.
    if ((await roomForExtras(tx, profile.id, input.day)) === 0) refuse(ROW_REFUSAL.limit_reached);

    // 8 — the entry, then its sets (each number `typed`: the person sent it, chunk 2w plan D6).
    const [entry] = await tx
      .insert(schema.entries)
      .values({
        publicId: newId(),
        clientId: input.clientId,
        profileId: profile.id,
        activityDate: input.day,
        activityTypeId: args.activityTypeId,
        movementId: item.id,
        // Frozen as a ✓ freezes it: the history keeps the name it was logged under, and the legacy
        // `entries_shape_check` needs a name on a movement entry with no `kind`.
        movementName: item.name,
        unit: rows[0].quantities[0]?.unit ?? entryUnitWithoutAmount(trackingType),
      })
      .onConflictDoNothing()
      .returning({ id: schema.entries.id, publicId: schema.entries.publicId });
    if (!entry) {
      // Another attempt with this `clientId` committed first: answer as its replay.
      const again = await heldBy(tx, profile.id, input);
      if (again) return again;
      throw new Error(`extra client_id ${input.clientId} neither inserted nor held`);
    }
    await insertEntrySetRows(tx, {
      entryId: entry.id,
      sets: rows.map((row) => ({
        ...row,
        origins: rowOrigins(trackingType, row, row) ?? null,
      })),
    });
    const stored = await extraNamed(tx, profile.id, input.day, entry.publicId);
    if (!stored) throw new Error(`extra ${entry.publicId} not read back`);
    return answer(stored);
  });
}

/**
 * The entry unit of an extra with no number (a plain ✓): `count` for a reps type (what a Reps ✓
 * stores), else `bool`, done or not. An extra with a number stores its quantity's unit.
 */
function entryUnitWithoutAmount(trackingType: TrackingType) {
  return trackingType === TRACKING_TYPE.reps || trackingType === TRACKING_TYPE.weight_reps
    ? ENTRY_UNIT_WITHOUT_QUANTITY.reps
    : ENTRY_UNIT_WITHOUT_QUANTITY.check;
}

/**
 * **Who holds this `clientId`, as an answer** (step 3, and after an insert that skipped): the stored
 * extra when it is one of this athlete on this day, live or hidden; `not_found` for any other
 * holder (another athlete's entry, a program row, a weigh-in), so a reused id never answers with
 * another row's values; `undefined` when nobody holds it. Unguarded on purpose: a hidden holder is
 * an answer (its `hiddenAt`).
 */
async function heldBy(
  exec: Executor,
  profileId: number,
  input: Pick<AddExtra, 'clientId' | 'day'>,
): Promise<ExtraResult | undefined> {
  const [holder] = await exec
    .select({ publicId: schema.entries.publicId })
    .from(schema.entries)
    .where(eq(schema.entries.clientId, input.clientId))
    .limit(1);
  if (!holder) return undefined;
  const extra = await extraNamed(exec, profileId, input.day, holder.publicId);
  return extra ? answer(extra) : { ok: false, reason: ROW_REFUSAL.not_found };
}

// ── removeExtra and restoreExtra ──────────────────────────────────────────────────────────────────

/**
 * Steps 1–3 of Remove and Undo, the fake's `extraWindow` then its lookup: the athlete in the scope
 * (`not_found`); archived or outside the writable window, today and yesterday (`rowDayOpen`, the
 * row writers' rule) → `closed_day`, before any entry is looked up; then the extra by its id, an
 * extra of this athlete on this day, live or hidden → else `not_found`. `open` is the athlete's lock:
 * shared for Remove, exclusive for Undo, which counts.
 */
async function openExtra(
  exec: Executor,
  open: typeof openProfile,
  args: { scope: HouseholdScope; today: string; input: RemoveExtra | RestoreExtra },
): Promise<{ profileId: number; extra: ExtraRow }> {
  const { input } = args;
  const profile = await open(exec, {
    scope: args.scope,
    profilePublicId: input.profilePublicId,
  });
  if (!rowDayOpen(input.day, args.today, profile.archivedAt)) refuse(ROW_REFUSAL.closed_day);
  const extra = await extraNamed(exec, profile.id, input.day, input.entryPublicId);
  if (!extra) refuse(ROW_REFUSAL.not_found);
  return { profileId: profile.id, extra };
}

/**
 * **Remove an extra** (K9, K12): hide it through `hideEntries`, the un-tick's path, and answer its
 * token. Recognised by state: a hidden extra answers the token it was hidden under, so a repeat (or
 * a second device) answers the same.
 */
export async function removeExtra(
  db: NodePgDatabase<Schema>,
  args: { scope: HouseholdScope; today: string; input: RemoveExtra },
): Promise<ExtraResult> {
  const { scope, input } = args;
  return extraTransaction(db, async (tx) => {
    const { extra } = await openExtra(tx, openProfile, args);
    // Cleared with its day by another phone: its Undo would be refused (`restoreExtra`), so no token.
    if (extra.clearedWithDay) refuse(ROW_REFUSAL.not_found);
    if (extra.hiddenAt !== null) return answer(extra);
    const hidden = await hideEntries(tx, {
      profilePublicId: input.profilePublicId,
      scope,
      day: input.day,
      entryPublicIds: [input.entryPublicId],
    });
    if ('notFound' in hidden) refuse(ROW_REFUSAL.not_found);
    return answer({ ...extra, hiddenAt: hidden.hiddenAt });
  });
}

/**
 * A restore's answer as an extra's. A `Record` over every `RestoreReason`, so a new reason is a
 * compile error here. `null` is `ok`. `changed` is an extra hidden again under a newer token since
 * it was read (a Remove from another device): not this Undo's to bring back.
 */
const RESTORE_REFUSAL: Record<RestoreReason, RowRefusal | null> = {
  ok: null,
  slot_taken: ROW_REFUSAL.slot_taken,
  changed: ROW_REFUSAL.not_found,
  // Not reachable: an Undo is today's or yesterday's, and its delete is younger still.
  expired: ROW_REFUSAL.not_found,
  not_found: ROW_REFUSAL.not_found,
};

/**
 * **Undo a Remove** (K9): bring a hidden extra back through `restoreHidden`, under the token it is
 * hidden under now (the input names none). Recognised by state, as a re-tick is: a live extra
 * answers as it is. It keeps its place in the day's list (the list is in logged order).
 *
 * **An extra cleared with its day is not this Undo's** (`not_found`): one phone removes it, another
 * puts it back and clears the day, and the first phone's old Undo must not undo part of the clear.
 * Clear this day has its own Undo, which brings all of it back.
 *
 * **A full day refuses it** (`limit_reached`), and the extra stays removed: remove-and-restore would
 * otherwise pass `MAX_DAY_EXTRAS`. Asked again once there is room, it restores.
 */
export async function restoreExtra(
  db: NodePgDatabase<Schema>,
  args: { scope: HouseholdScope; today: string; input: RestoreExtra },
): Promise<ExtraResult> {
  const { scope, input } = args;
  return extraTransaction(db, async (tx) => {
    const { profileId, extra } = await openExtra(tx, openProfileExclusive, args);
    if (extra.hiddenAt === null) return answer(extra);
    if (extra.clearedWithDay) refuse(ROW_REFUSAL.not_found);
    if ((await roomForExtras(tx, profileId, input.day)) === 0) refuse(ROW_REFUSAL.limit_reached);
    const [restored] = await restoreHidden(tx, {
      profilePublicId: input.profilePublicId,
      scope,
      day: input.day,
      hiddenAt: extra.hiddenAt,
      entryPublicIds: [input.entryPublicId],
    });
    const refusal = restored ? RESTORE_REFUSAL[restored.reason] : ROW_REFUSAL.not_found;
    if (refusal !== null) refuse(refusal);
    return answer({ ...extra, hiddenAt: null });
  });
}
