import {
  entryUnitFor,
  fillRowWithOrigins,
  type HeldRow,
  hasSetRows,
  newId,
  type PrescribedTarget,
  type RestoreReason,
  ROW_REFUSAL,
  rowCopy,
  type RowCopy,
  type RowRefusal,
  type RowResult,
  type RowRetick,
  type RowUntick,
  type RowValues,
  type RowWrite,
  SESSION_TYPE,
  TRACKING_TYPE_FIELDS,
  type TrackingType,
} from '@mat-plan/shared';
import { and, asc, eq, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { Schema } from '../../client';
import { schema } from '../../client';
import { ENTRY_CLIENT_ID_UNIQUE_INDEX, ENTRY_PRESCRIPTION_SET_UNIQUE_INDEX } from '../../schema';
import { slotRevivePick } from '../../queries/day/held-row';
import { prescriptionTerms } from '../../queries/day/prescription-terms';
import { readRowValues, readStoredRows } from '../../queries/day/stored-row-values';
import {
  programRowOf,
  programRowSlot,
  workoutSessionSlot,
  workoutSupersetSlot,
} from '../../queries/day/program-rows';
import { rowDayOpen } from '../../queries/day/day-window';
import { isDueThatDay, isOnProgramThatDay, isScheduledOn } from '../../queries/day/scheduled';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../executor';
import { hideEntries, restoreHidden, UNHIDE } from '../hide';
import { athleteTemplateBlockIn, workoutIsLive } from '../ownership';
import { insertEntrySetRows } from '../session-rows';
import { isUniqueViolationOn } from '../unique-violation';
import {
  type ById,
  fitsItsType,
  openProfile,
  refuse,
  rowItem,
  rowTransaction,
  storedValues,
} from './row-steps';

/**
 * FAM-1 step 11b — **the row writer**: a ✓ on any row of a program workout, for all seven tracking
 * types (`logRow`), and its un-tick and re-tick (`untickRow`, `retickRow`). The plan is
 * [fam-1-11b-row-writer.md](../../../../../docs/plans/fam-1-11b-row-writer.md) (§ The contract, in
 * order); the invariants are in [day-writers.md](../../../../../docs/features/day-writers.md).
 *
 * - **Every writer runs in ONE transaction and answers a typed `RowResult`.** An expected case is
 *   never thrown at the caller; an unexpected database error is. `retry` is never answered here: it
 *   is the client's answer to a transport failure.
 * - 🔴 **A refusal leaves by a sentinel throw** (`RowRefused`, the `ItemRefused` pattern of
 *   `writers/hide.ts`), caught at the transaction's edge. So a refusal reached after the first insert
 *   (the session) commits nothing that write began.
 * - **The check order is the contract**, and `db:verify` proves each step with its own mutation
 *   (`verify/day.ts`): profile → window → replay (pinned) → workout → prescription → movement →
 *   due that day (Beta 1 P1, P2), or why not: scheduled, on the program, a weekday of theirs → set →
 *   values → writes.
 * - 🔴 **Every one of them joins the athlete's lock domain** (spec § Workout occurrences → Locks; chunk
 *   2w 2w4): step 1 takes the profile row `FOR SHARE`, under `lock_timeout`, before any entry lock
 *   (`openProfile`). So a ✓, an un-tick, a re-tick and a Change never interleave with a schedule
 *   write for the same athlete (`lockAthletes`, `FOR NO KEY UPDATE`, which waits on it), and two of
 *   them don't wait on each other's profile lock (on the same entry they still can).
 * - The caller supplies `today` (the athlete's active-timezone day) and the `workout_item` activity
 *   type id (resolved app-side, before the transaction), as SCALE-1 requires; nothing here reads a
 *   clock.
 */

// The named conjuncts (`programRowOf`, `workoutSessionSlot`, `workoutSupersetSlot`,
// `programRowSlot`) live in `queries/day/program-rows.ts` since 12a: a read does not import a writer.

// ── The shared steps ────────────────────────────────────────────────────────────────────────────────

/**
 * Steps 1 and 2, the same for all three writers: the profile, by `public_id` inside the scope
 * (`isLiveProfile`) → else `not_found`; archived → `closed_day` (its day page is read-only, as
 * `dayPageFlags` has it); a day outside the writable window (today and yesterday, never a day after
 * today, D32) → `closed_day`. Returns the profile's internal id.
 */
async function openRowDay(
  exec: Executor,
  args: { scope: HouseholdScope; today: string; profilePublicId: string; day: string },
): Promise<number> {
  const profile = await openProfile(exec, args);
  // Archived, or outside the window: the one rule the day resolver's `writable` reads too.
  if (!rowDayOpen(args.day, args.today, profile.archivedAt)) refuse(ROW_REFUSAL.closed_day);
  return profile.id;
}

/** Who holds a write's `client_id`, and whether it is THIS write. */
export type RowHolder =
  { held: false } | { held: true; pinned: boolean; entryId: number; entryPublicId: string };

/**
 * **Is this `client_id` already held, and is the holder this write?** Step 3, and again after an
 * entry insert that did not insert.
 *
 * 🔴 **Unguarded on purpose** (the classifier pattern of `writers/checkin.ts`): a HIDDEN holder is
 * a holder (D18: `answerHolder` answers it `own_hidden`), so it must not filter tombstones.
 *
 * 🔴 **Pinned**: the holder is this write only if it is a program row of this profile on this day
 * (`programRowOf`), for this set, against this prescription, in a session of this workout. A
 * `client_id` reused for anything else answers `not_found`, never `ok` with another row's values.
 * `verify/day.ts` 3c–3h prove each condition with its own mutation, except the program-row
 * condition's `prescription_set IS NOT NULL`: `prescription_set = write.set` alone already makes it
 * non-null, so dropping it changes no answer (3d has no patch of its own).
 */
export async function classifyRowHolder(
  exec: Executor,
  profileId: number,
  write: RowWrite,
): Promise<RowHolder> {
  const [holder] = await exec
    .select({
      id: schema.entries.id,
      publicId: schema.entries.publicId,
      pinned: sql<boolean>`coalesce(${and(
        programRowOf(profileId, write.day),
        eq(schema.entries.prescriptionSet, write.set),
        eq(schema.prescriptions.publicId, write.prescriptionPublicId),
        eq(schema.workouts.publicId, write.workoutPublicId),
      )}, false)`,
    })
    .from(schema.entries)
    .leftJoin(schema.prescriptions, eq(schema.prescriptions.id, schema.entries.prescriptionId))
    .leftJoin(schema.sessions, eq(schema.sessions.id, schema.entries.sessionId))
    .leftJoin(schema.workouts, eq(schema.workouts.id, schema.sessions.workoutId))
    .where(eq(schema.entries.clientId, write.clientId))
    .limit(1);
  if (!holder) return { held: false };
  return {
    held: true,
    pinned: holder.pinned === true,
    entryId: holder.id,
    entryPublicId: holder.publicId,
  };
}

/**
 * A held `client_id`'s answer: `ok` with what it stores, `own_hidden` (D18), or `not_found`.
 *
 * **A row amended since its ✓ answers `applied: false`** (Beta 1 G1 2w7, P79; spec § Delta 7): the
 * numbers are the row's as stored now, not this ✓'s. Any other live replay is the identical first
 * answer, with no `applied`.
 *
 * 🔴 **The entry is locked `FOR SHARE` before it is read.** Its hidden state, its flag and its numbers
 * are separate statements, and Change and un-tick both take the row `FOR UPDATE`. Without the lock a
 * Change committed between two of them would answer its new numbers as this ✓'s own
 * (`scripts/concurrency/amended-replay.ts`). Its `client_id` is read again there too: a new ✓ that
 * revived the entry since the classifier's read put its own on it, so this one is `slot_taken`.
 *
 * ⚠️ **The pin decides before liveness**: a HIDDEN row of another household holding the id answers
 * `not_found`, never `own_hidden`, which would say "your deleted row" about someone else's
 * (`verify/day.ts` 3i).
 */
async function answerHolder(
  exec: Executor,
  holder: Extract<RowHolder, { held: true }>,
  write: RowWrite,
): Promise<RowResult> {
  if (!holder.pinned) refuse(ROW_REFUSAL.not_found);
  const [row] = await exec
    .select({
      clientId: schema.entries.clientId,
      deletedAt: schema.entries.deletedAt,
      amended: schema.entries.amended,
    })
    .from(schema.entries)
    .where(eq(schema.entries.id, holder.entryId))
    .for('share');
  if (!row) refuse(ROW_REFUSAL.not_found);
  if (row.deletedAt !== null) refuse(ROW_REFUSAL.own_hidden);
  if (row.clientId !== write.clientId) refuse(ROW_REFUSAL.slot_taken);
  return {
    ok: true,
    entryPublicId: holder.entryPublicId,
    values: await storedValues(exec, holder.entryId),
    ...(row.amended ? { applied: false } : {}),
  };
}

/** The workout `rowWorkout` found, and whether it and its block are live. */
export type RowWorkout = { id: number; blockId: number; name: string; live: boolean };

/**
 * Step 4: **the workout a write names (by `public_id`, or by internal id for Change), if this athlete
 * may log it** — a workout on a template block
 * of the scope AND of the profile's own household (`athleteTemplateBlockIn`: `templateBlockIn` ∧
 * `programBlockOfProfile`).
 * `null` for foreign, missing, and hidden-and-foreign alike: the scope is in the WHERE and liveness
 * is read off the row, so another household's hidden workout is never told apart from a missing one.
 *
 * Exported so `db:verify` proves the two household conjuncts apart, where profile and scope disagree
 * (`verify/day.ts` 4d, 4e).
 */
export async function rowWorkout(
  exec: Executor,
  profileId: number,
  scope: HouseholdScope,
  workout: ById,
): Promise<RowWorkout | null> {
  const [row] = await exec
    .select({
      id: schema.workouts.id,
      blockId: schema.workouts.blockId,
      name: schema.workouts.name,
      live: workoutIsLive(),
    })
    .from(schema.workouts)
    .innerJoin(schema.programBlocks, eq(schema.programBlocks.id, schema.workouts.blockId))
    .where(
      and(
        'publicId' in workout
          ? eq(schema.workouts.publicId, workout.publicId)
          : eq(schema.workouts.id, workout.id),
        athleteTemplateBlockIn(scope, profileId),
      ),
    )
    .limit(1);
  if (!row) return null;
  return { id: row.id, blockId: row.blockId, name: row.name, live: row.live === true };
}

/**
 * The one live row an insert-then-reselect must find, or a throw: a broken natural key (two live
 * rows, or none after the insert) fails whatever the row order, never by picking one.
 */
function exactlyOneLive<T extends { id: number }>(rows: readonly T[], what: string): T {
  if (rows.length !== 1) throw new Error(`expected one live ${what}, found ${rows.length}`);
  return rows[0];
}

/**
 * **What an empty reps field on this ✓ copies** (Beta 1 L4; chunk 2 plan, 2c): the prescription's live
 * logged earlier sets in the athlete's session of this workout, handed to `rowCopy`, which picks the
 * nearest and gives way to the prescription's reps when they are equal. The pick is never made here,
 * so the ✓, the preview's fake and the screen's placeholder share one rule.
 *
 * The session is found by its natural key, never made: step 10 runs before the first write, so a
 * `bad_value` still commits nothing. An un-ticked set is hidden, so it is no source, and
 * `programRowOf` keeps a sibling's entry planted in the session out (runbook state (i)).
 *
 * No lock: one phone's ✓s arrive one at a time, and two phones at once may read the earlier sets
 * as they were just before the other phone's write. At worst that stores the old reps, or a farther
 * earlier set's (`copied` from it), or the prescription's as `prescribed`, or answers `bad_value`
 * where the prescription gives no reps.
 */
async function copySource(
  exec: Executor,
  args: {
    profileId: number;
    workoutId: number;
    prescriptionId: number;
    write: RowWrite;
    trackingType: TrackingType;
    target: PrescribedTarget | null;
  },
): Promise<RowCopy | null> {
  const { profileId, workoutId, prescriptionId, write, trackingType, target } = args;
  // Nothing to copy, so nothing to read: reps were sent, the type has none, or no set is earlier.
  if (write.values.reps !== undefined || write.set === 1) return null;
  if (!TRACKING_TYPE_FIELDS[trackingType].reps) return null;
  const earlier = await exec
    .select({ id: schema.entries.id, set: schema.entries.prescriptionSet })
    .from(schema.entries)
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.entries.sessionId))
    .where(
      and(
        programRowOf(profileId, write.day),
        workoutSessionSlot(profileId, write.day, workoutId),
        isNull(schema.sessions.deletedAt),
        isNull(schema.entries.deletedAt),
        eq(schema.entries.prescriptionId, prescriptionId),
        lt(schema.entries.prescriptionSet, write.set),
      ),
    );
  const stored = await readRowValues(
    exec,
    earlier.map((row) => row.id),
  );
  const rows = earlier.flatMap(({ id, set }) => {
    const values = stored.get(id);
    return set !== null && values ? [{ set, logged: { values } }] : [];
  });
  return rowCopy({ trackingType, target, rows }, write.set);
}

// ── logRow ──────────────────────────────────────────────────────────────────────────────────────────

/**
 * ✓ on a row: store it once, and answer with what was stored.
 *
 * `write` is parsed by `rowWriteSchema` in the action (12b). The steps, in order, are the plan's
 * (§ The contract, in order); each comment names its step.
 */
export async function logRow(
  db: NodePgDatabase<Schema>,
  args: {
    scope: HouseholdScope;
    /** The athlete's today, from the action; never computed here. */
    today: string;
    /** `ACTIVITY_TYPE_KEYS.workout_item`, resolved app-side before the transaction. */
    activityTypeId: number;
    write: RowWrite;
  },
): Promise<RowResult> {
  const { scope, write } = args;
  return rowTransaction(db, async (tx) => {
    // 1 · 2 — the profile, archived, and the window.
    const profileId = await openRowDay(tx, {
      scope,
      today: args.today,
      profilePublicId: write.profilePublicId,
      day: write.day,
    });

    // 3 — a replay, pinned. Before the program checks, so a replay answers as the first call did
    //     after the program changed.
    const earlier = await classifyRowHolder(tx, profileId, write);
    if (earlier.held) return answerHolder(tx, earlier, write);

    // 4 — the workout.
    const workout = await rowWorkout(tx, profileId, scope, { publicId: write.workoutPublicId });
    if (!workout) refuse(ROW_REFUSAL.not_found);
    if (!workout.live) refuse(ROW_REFUSAL.program_changed);

    // 5 · 6 — the prescription, IN this workout, and its movement (`rowItem`, shared with Change).
    //     The movement row FOR KEY SHARE: its name is copied onto the entry below, so a rename
    //     cannot commit in between. Taken before any entry lock (the revive's), the rename's order.
    const { prescription, quantities, movement, trackingType } = await rowItem(tx, scope, {
      prescription: { publicId: write.prescriptionPublicId },
      workoutId: workout.id,
      lockMovement: 'key share',
    });

    // 7 · 8 — due on this day: on its own weekday and not moved away, or moved here (Beta 1 P1 and
    //     P2; `isDueThatDay`, the day resolver's own rule). When it is not, the word, in this order:
    if (
      !(await isDueThatDay(tx, scope, {
        profileId,
        workoutPublicId: write.workoutPublicId,
        day: write.day,
        today: args.today,
      }))
    ) {
      // 7 — neither the workout's week nor a move puts it on this day.
      if (!(await isScheduledOn(tx, profileId, workout.blockId, workout.id, write.day))) {
        refuse(ROW_REFUSAL.not_scheduled);
      }
      // 8 — the athlete is not on this program on this day (step 5's assignment): the fake's answer
      //     for a workout missing from the athlete's day.
      if (!(await isOnProgramThatDay(tx, profileId, workout.blockId, write.day))) {
        refuse(ROW_REFUSAL.program_changed);
      }
      // 8b — on it, but not one of the athlete's weekdays that day, or moved to another day (spec
      //      K12: one predicate, one code).
      refuse(ROW_REFUSAL.not_scheduled);
    }

    // 9 — a set past 1 only on a type with set rows.
    if (write.set > 1 && !hasSetRows(trackingType)) refuse(ROW_REFUSAL.bad_value);

    // 10 — the values: the prescription fits its type, then the one fill rule, empty reps from the
    //      set before first (`copySource`, L4). The origins (chunk 2 plan D2, D5): the shared fill's,
    //      with nothing held here; a revive works them out again from its held row after its lock
    //      (below), so `bad_value` and the check order never read one.
    if (!fitsItsType(trackingType, quantities)) refuse(ROW_REFUSAL.bad_value);
    const fields = TRACKING_TYPE_FIELDS[trackingType];
    // The unit, target and text: `prescriptionTerms` (E5), the one function the day resolver's
    // heading also reads, so the snapshot below and the page cannot diverge.
    const { unit, target, text } = prescriptionTerms({
      trackingType,
      sets: prescription.sets,
      targetReps: prescription.targetReps,
      quantities,
    });
    // Read before the fill: a prescription with no reps can be filled by the copy alone.
    const copy = await copySource(tx, {
      profileId,
      workoutId: workout.id,
      prescriptionId: prescription.id,
      write,
      trackingType,
      target,
    });
    const filled = fillRowWithOrigins(
      { trackingType, unit },
      write.values,
      target,
      undefined,
      copy,
    );
    if (!filled) refuse(ROW_REFUSAL.bad_value);
    const { values } = filled;

    // 11 — the writes. The session: one live per (profile, day, workout), arbitrated by
    //      `SESSION_WORKOUT_DAY_UNIQUE_INDEX`; the re-select must find exactly one.
    await tx
      .insert(schema.sessions)
      .values({
        publicId: newId(),
        clientId: newId(),
        profileId,
        activityDate: write.day,
        sessionType: SESSION_TYPE.workout,
        workoutId: workout.id,
        workoutName: workout.name,
        dayRole: null,
      })
      .onConflictDoNothing();
    const { id: sessionId } = exactlyOneLive(
      await tx
        .select({ id: schema.sessions.id })
        .from(schema.sessions)
        .where(
          and(
            workoutSessionSlot(profileId, write.day, workout.id),
            isNull(schema.sessions.deletedAt),
          ),
        ),
      `session for workout ${workout.id}`,
    );

    // The superset, when the prescription is in a group: one live per (session, group).
    let supersetId: number | null = null;
    if (prescription.supersetLabel !== null) {
      await tx
        .insert(schema.supersets)
        .values({
          publicId: newId(),
          clientId: newId(),
          sessionId,
          prescriptionGroup: prescription.supersetLabel,
        })
        .onConflictDoNothing();
      supersetId = exactlyOneLive(
        await tx
          .select({ id: schema.supersets.id })
          .from(schema.supersets)
          .where(
            and(
              workoutSupersetSlot(sessionId, prescription.supersetLabel),
              isNull(schema.supersets.deletedAt),
            ),
          ),
        'superset for a group',
      ).id;
    }

    // The columns frozen on the entry when it is logged (D7), the same on an insert and a revive (S2):
    // the unit, the movement's name, the CURRENT group's superset row and the prescription as rendered.
    // `''` is a real snapshot (a Check) and stays `''`.
    const frozen = {
      unit: entryUnitFor(trackingType, unit),
      movementName: movement.name,
      supersetId,
      supersetOrder: supersetId === null ? null : prescription.supersetOrder,
      prescribedSnapshot: text,
    } satisfies Partial<typeof schema.entries.$inferInsert>;

    // The entry. Bare `ON CONFLICT DO NOTHING`: the `client_id` and the row arbiter
    // (`ENTRY_PRESCRIPTION_SET_UNIQUE_INDEX`) both skip it, and the branch below asks which.
    const insertEntry = () =>
      tx
        .insert(schema.entries)
        .values({
          publicId: newId(),
          clientId: write.clientId,
          profileId,
          activityDate: write.day,
          activityTypeId: args.activityTypeId,
          movementId: prescription.movementId,
          sessionId,
          prescriptionId: prescription.id,
          prescriptionSet: write.set,
          ...frozen,
        })
        .onConflictDoNothing()
        .returning({ id: schema.entries.id, publicId: schema.entries.publicId });

    /**
     * 🔴 **The revive (FAM-1 11c-ii, D35; plan 11c R1–R8).** A ✓ under a new `clientId` on a slot whose
     * latest entry is this athlete's own HIDDEN one brings that entry back with this ✓'s numbers,
     * instead of inserting a second entry beside it. Answers the revived entry, a `RowResult` the
     * classifier gave, or `null` (no revive: insert as 11b does).
     *
     * - **R2, the lock, scoped to the athlete:** `programRowOf` (this profile, this day) AND the slot,
     *   `FOR UPDATE`. A sibling's or another household's entry planted in this session (runbook state
     *   (i)) is never seen, so never revived.
     * - **R3, decided from the locked rows:** any live one means no revive (11b's insert and its
     *   arbiter answer: `slot_taken`, or this `clientId`'s own row). Otherwise the most recently
     *   hidden: `deleted_at` DESC, then `id` DESC, sorted HERE, after the lock (Postgres sorts a
     *   locking query before it locks, so an `ORDER BY deleted_at` would sort on pre-lock values).
     *   ⚠️ JS `Date` holds milliseconds and the column microseconds, so two hides under 1 ms apart tie
     *   and fall to `id DESC`; unreachable in practice, since a ✓ must come between two un-ticks.
     * - **R4, in a savepoint:** `UNHIDE` (which clears `hide_reason` in the same UPDATE, so a revive
     *   after Clear day passes `entries_hide_reason_hidden_check`), this ✓'s `clientId`, the columns
     *   frozen again, `updated_at`. `amended` is cleared HERE, never in `UNHIDE`, which a re-tick also
     *   uses: this ✓ is the entry's new one, so no Change is "since" it (spec § Delta 7), while a
     *   re-tick brings the amended row back as it was. The UPDATE repeats the profile conjunct (defence in depth; R2's is
     *   the one mutation 342 proves). Its 0-row arm (someone restored it first, so insert) is
     *   unreachable while R2's lock is held: defence that matters only if the lock is removed. A `23505` on
     *   `uq_entries_client_id`: this `clientId` landed elsewhere meanwhile, so the classifier answers.
     *   On the row arbiter: a live row now holds the set, so the insert answers. The entry's live set
     *   is soft-deleted, and this ✓'s set is written below as for any ✓, so a unit change (lb → kg)
     *   reaches the quantity row too.
     * - **R8:** the un-hide stays here, module-private. `hide.ts` is the only module that HIDES; this
     *   is the one other write of `entries.deleted_at`, and it only clears it, through `UNHIDE`.
     * - **The held row (chunk 2 plan D5):** the pick is `slotRevivePick`'s, the one rule the day's
     *   `unticked` read shares, and it is held only when its `hide_reason` is NULL (an un-tick, never
     *   a Clear day). Its numbers and origins are read **after the lock and before the savepoint
     *   soft-deletes its set**, so another phone's un-tick or revive cannot leave a stale origin, and
     *   returned for the set write below.
     */
    const revive = async (): Promise<
      { entry: { id: number; publicId: string }; held?: HeldRow } | { answer: RowResult } | null
    > => {
      const slot = await tx
        .select({
          id: schema.entries.id,
          deletedAt: schema.entries.deletedAt,
          hideReason: schema.entries.hideReason,
        })
        .from(schema.entries)
        .where(
          and(
            programRowOf(profileId, write.day),
            programRowSlot(sessionId, prescription.id, write.set),
          ),
        )
        .orderBy(asc(schema.entries.id))
        .for('update', { of: schema.entries });
      const picked = slotRevivePick(slot);
      if (!picked) return null;
      const pick = picked.entry;
      const held = picked.held ? (await readStoredRows(tx, [pick.id])).get(pick.id) : undefined;
      try {
        const revived = await tx.transaction(async (sp) => {
          const [row] = await sp
            .update(schema.entries)
            .set({
              ...UNHIDE,
              clientId: write.clientId,
              amended: null,
              ...frozen,
              updatedAt: sql`now()`,
            })
            .where(
              and(
                eq(schema.entries.id, pick.id),
                isNotNull(schema.entries.deletedAt),
                eq(schema.entries.profileId, profileId),
              ),
            )
            .returning({ id: schema.entries.id, publicId: schema.entries.publicId });
          if (!row) return null;
          await sp
            .update(schema.entrySets)
            .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
            .where(and(eq(schema.entrySets.entryId, row.id), isNull(schema.entrySets.deletedAt)));
          return row;
        });
        return revived ? { entry: revived, ...(held ? { held } : {}) } : null;
      } catch (error) {
        if (isUniqueViolationOn(error, [ENTRY_CLIENT_ID_UNIQUE_INDEX])) {
          const holder = await classifyRowHolder(tx, profileId, write);
          if (holder.held) return { answer: await answerHolder(tx, holder, write) };
          throw error;
        }
        if (isUniqueViolationOn(error, [ENTRY_PRESCRIPTION_SET_UNIQUE_INDEX])) return null;
        throw error;
      }
    };

    /** Revive, else insert: one place for the first attempt and the retry. */
    const place = async (): Promise<
      | { entry: { id: number; publicId: string } | undefined; held?: HeldRow }
      | { answer: RowResult }
    > => {
      const revived = await revive();
      if (revived) return revived;
      const [inserted] = await insertEntry();
      return { entry: inserted };
    };

    let placed = await place();
    if ('answer' in placed) return placed.answer;
    let entry = placed.entry;
    let held = placed.held;

    // Nothing inserted: the `client_id` is held (a concurrent first call), or the set is. Asked
    // after each miss, so a refusal is always answered, never thrown.
    const explainMiss = async (): Promise<RowResult | null> => {
      const holder = await classifyRowHolder(tx, profileId, write);
      if (holder.held) return answerHolder(tx, holder, write);
      const [taken] = await tx
        .select({ id: schema.entries.id })
        .from(schema.entries)
        .where(
          and(
            programRowSlot(sessionId, prescription.id, write.set),
            isNull(schema.entries.deletedAt),
          ),
        )
        .limit(1);
      if (taken) refuse(ROW_REFUSAL.slot_taken);
      return null;
    };
    if (!entry) {
      const answered = await explainMiss();
      if (answered) return answered;
      // 🔴 **Neither held nor taken: retried ONCE** (lane S's #578 pattern). Since 11c-ii the revive's
      // `FOR UPDATE` holds a live holder it read, so another phone's un-tick of THAT row waits; the
      // window is now an entry committed after the lock's snapshot, which the skipped insert met and
      // which is hidden by the time it is read. The retry goes back through the revive (plan 11c §
      // Proofs 11b's rewrite), so that entry is brought back rather than a second one inserted.
      placed = await place();
      if ('answer' in placed) return placed.answer;
      entry = placed.entry;
      held = placed.held;
      if (!entry) {
        // A second miss is explained the same way (a duplicate request that won the retry, or a third
        // phone's ✓ in between) before anything throws.
        const again = await explainMiss();
        if (again) return again;
        throw new Error(
          `row client_id ${write.clientId} neither inserted nor held, and its set is free`,
        );
      }
    }

    // The set row: one per ✓ (D3), with its origins (chunk 2 plan D2): the fill's, or, for a revive
    // of an un-ticked row, worked out again over what it held (L5). The numbers are step 10's; a held
    // row changes only the origins (`rowOrigins`), never the values or a refusal. The same `copy`
    // both times, so reps left empty on a revive keep `copied` too. A Check stores none.
    const origins = held
      ? fillRowWithOrigins({ trackingType, unit }, write.values, target, held, copy)?.origins
      : filled.origins;
    await insertEntrySetRows(tx, {
      entryId: entry.id,
      sets: [{ ...values, origins: origins ?? null }],
    });

    // 12 — answered from the stored row, read the one way a replay reads it: `numeric(8,3)` rounds
    //      (40.12345 is stored 40.123), so `values` itself would differ from the replay's answer.
    return { ok: true, entryPublicId: entry.publicId, values: await storedValues(tx, entry.id) };
  });
}

// ── untickRow ───────────────────────────────────────────────────────────────────────────────────────

/**
 * Un-tick: hide a logged program row through `hideEntries`, and answer with its token. Un-ticking a
 * row already hidden answers its existing token (`hideEntries` reads it the one way).
 */
export async function untickRow(
  db: NodePgDatabase<Schema>,
  args: { scope: HouseholdScope; today: string; input: RowUntick },
): Promise<RowResult> {
  const { scope, input } = args;
  return rowTransaction(db, async (tx) => {
    // 1 · 2
    const profileId = await openRowDay(tx, {
      scope,
      today: args.today,
      profilePublicId: input.profilePublicId,
      day: input.day,
    });

    // 3 — a program row of this athlete on this day, live or hidden.
    const [entry] = await tx
      .select({
        id: schema.entries.id,
        deletedAt: schema.entries.deletedAt,
        workoutId: schema.workouts.id,
        blockId: schema.workouts.blockId,
      })
      .from(schema.entries)
      .leftJoin(schema.sessions, eq(schema.sessions.id, schema.entries.sessionId))
      .leftJoin(schema.workouts, eq(schema.workouts.id, schema.sessions.workoutId))
      .where(
        and(eq(schema.entries.publicId, input.entryPublicId), programRowOf(profileId, input.day)),
      )
      .limit(1);
    if (!entry) refuse(ROW_REFUSAL.not_found);

    // 4 — a live row whose workout left the week that day (or was purged) is not un-ticked, unless
    //     a move put it there (`isScheduledOn`).
    if (entry.deletedAt === null) {
      const scheduled =
        entry.workoutId !== null &&
        entry.blockId !== null &&
        (await isScheduledOn(tx, profileId, entry.blockId, entry.workoutId, input.day));
      if (!scheduled) refuse(ROW_REFUSAL.not_scheduled);
    }

    // 5 — the hide, then the numbers it hid. Read AFTER `hideEntries` takes the entry's lock, so an
    //     un-tick racing a Change (11c-i) answers the numbers it actually hid, which are what a
    //     re-tick brings back.
    const hidden = await hideEntries(tx, {
      profilePublicId: input.profilePublicId,
      scope,
      day: input.day,
      entryPublicIds: [input.entryPublicId],
    });
    if ('notFound' in hidden) refuse(ROW_REFUSAL.not_found);
    const values = await storedValues(tx, entry.id);
    return { ok: true, entryPublicId: input.entryPublicId, values, hiddenAt: hidden.hiddenAt };
  });
}

// ── retickRow ───────────────────────────────────────────────────────────────────────────────────────

/**
 * A restore's answer as a row's. A `Record` over every `RestoreReason`, so a new restore reason is a
 * compile error here rather than a silent `ok`. `null` is `ok`.
 */
const RETICK_REFUSAL: Record<RestoreReason, RowRefusal | null> = {
  ok: null,
  slot_taken: ROW_REFUSAL.slot_taken,
  changed: ROW_REFUSAL.not_found,
  // Not reachable: a re-tick is today's or yesterday's, and its delete is younger still.
  expired: ROW_REFUSAL.not_found,
  not_found: ROW_REFUSAL.not_found,
};

/**
 * Re-tick in the same page visit: restore the row hidden under `hiddenAt`, through `restoreHidden`.
 *
 * It does not check the schedule, unlike `untickRow`, matching the fake: a re-tick only puts back
 * what was there a moment before.
 */
export async function retickRow(
  db: NodePgDatabase<Schema>,
  args: { scope: HouseholdScope; today: string; input: RowRetick },
): Promise<RowResult> {
  const { scope, input } = args;
  return rowTransaction(db, async (tx) => {
    // 1 · 2
    const profileId = await openRowDay(tx, {
      scope,
      today: args.today,
      profilePublicId: input.profilePublicId,
      day: input.day,
    });

    // 3 — a program row, so a hidden weigh-in is never restored through the row action.
    const [entry] = await tx
      .select({ id: schema.entries.id })
      .from(schema.entries)
      .where(
        and(eq(schema.entries.publicId, input.entryPublicId), programRowOf(profileId, input.day)),
      )
      .limit(1);
    if (!entry) refuse(ROW_REFUSAL.not_found);

    // 4 — the restore. A set ticked again meanwhile hits the row arbiter: `slot_taken`
    //     (`hide.ts` → `RESTORE_SLOT_INDEXES`).
    const [restored] = await restoreHidden(tx, {
      profilePublicId: input.profilePublicId,
      scope,
      day: input.day,
      hiddenAt: input.hiddenAt,
      entryPublicIds: [input.entryPublicId],
    });
    const refusal = RETICK_REFUSAL[restored.reason];
    if (refusal !== null) refuse(refusal);
    return {
      ok: true,
      entryPublicId: input.entryPublicId,
      values: await storedValues(tx, entry.id),
    };
  });
}
