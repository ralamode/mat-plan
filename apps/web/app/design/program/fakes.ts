import {
  addDays,
  dayOpenFor,
  assignDraftSchema,
  CHECK_WEIGHTS,
  copyDraftSchema,
  copyName,
  createProgramSchema,
  foldName,
  hasStarted,
  householdItemsFull,
  MAX_DAY_EXTRAS,
  MAX_DAY_SLOTS,
  MAX_PROGRAM_WORKOUTS,
  MONDAY_FIRST,
  emptyWeek,
  existingItem,
  fillRowValues,
  fillRowWithOrigins,
  loggedRowUnit,
  newId,
  newItemSchema,
  PROGRAM_REFUSAL,
  programOrderSchema,
  programsByStay,
  renameProgramSchema,
  ROW_REFUSAL,
  rowAmendSchema,
  rowCopy,
  rowOrigins,
  rowRetickSchema,
  rowUntickSchema,
  rowWriteSchema,
  saveWorkoutSchema,
  takeOffSchema,
  hasSetRows,
  weekDraftSchema,
  weekExceedsDaySlots,
  weekRepeatsAWorkout,
  ON_PROGRAM,
  showsOnlyLogged,
  extraAmountFits,
  type DayActions,
  type DayExtra,
  type DayItem,
  type DayPlan,
  type DayRow,
  type DayWorkout,
  type KeptProgramWeight,
  type ProgramActions,
  type ProgramList,
  type ProgramRefusal,
  type ProgramView,
  type QuantitySlot,
  type RowRefusal,
  type RowResult,
  type SaveWorkout,
  type SetupActions,
  type TrackingType,
  type Unit,
  type SetupRefusal,
  type WorkoutDraft,
  isCurrentAudienceStatement,
  publicSetupRefusal,
  SETUP_PUBLIC_REFUSAL,
  SETUP_REFUSAL,
  sameRowValues,
} from '@mat-plan/shared';
import { occurrencesOn, type ScheduleFacts } from '@mat-plan/shared/program/dueness';
import type { DayFakeSeed } from '@mat-plan/shared/program/fixtures/pending';
import { starterStandIn } from '@mat-plan/shared/program/fixtures';
import {
  applyChangeDays,
  applyMove,
  decideChangeDays,
  decideMove,
  scheduleKeys,
} from '@mat-plan/shared/program/schedule-rules';
import {
  changedWeights,
  programWeightsToCheck,
  SAVE_ASKS_ON,
  weightsToCheck,
  type LoggedWeight,
  type PrescribedWeight,
} from '@mat-plan/shared/program/weight-check';
import {
  addExtraSchema,
  changeDaysSchema,
  copyStarterSchema,
  moveWorkoutSchema,
  removeExtraSchema,
  restoreExtraSchema,
  setupHouseholdSchema,
  type ChangeDaysResult,
  type CopyStarterResult,
  type ExtraResult,
  type MoveWorkout,
  type MoveWorkoutResult,
} from '@mat-plan/shared/program/writes';

import type { MovementOptionDTO } from '@/lib/movements/movement-option';

/**
 * In-memory fakes of the contract's two actions objects (FAM-1 plan §4, §6), so a screen is fully
 * clickable on the preview route before any table exists.
 *
 * 🔴 **For the preview route and tests only. Nothing in production imports this module**
 * (`fakes.test.ts` scans for it). A production route passes the real actions it has, never a mix.
 *
 * Each fake holds a copy of the fixture it was made from, changes it by the accepted prototype's
 * rules (`docs/prototypes/beta-0/index.html`), answers with the contract's result types, and hands
 * the changed copy to `onChange`. That call stands in for the re-render a real action causes with
 * `revalidatePath`: the preview passes the new data back to the screen as props.
 *
 * **Thin on purpose.** A fake knows the one fixture it was given. It does not model a household,
 * so a write that names something outside the fixture answers `not_found`, and a rule that needs
 * the database (a unit's ceiling, an edit made by someone else) is the real writer's alone.
 *
 * `failNext()` makes the next call resolve `retry` and change nothing: the "✓ that fails" state.
 */

type Logged = NonNullable<DayRow['logged']>;

/** The switch every fake has: the next call fails once, then calls succeed again. */
function failSwitch() {
  let armed = false;
  return {
    failNext: () => void (armed = true),
    /** True once per `failNext()`. */
    failed: () => {
      const was = armed;
      armed = false;
      return was;
    },
  };
}

/**
 * **The first `clientId` wins** (chunk 0 plan P62): the rule a starter copy and a household setup
 * share. `of` says whether an id is the one that won, another one, or the first seen (`none`, until
 * `claim`). A refused attempt claims nothing, so its retry is judged again.
 */
function firstClientWins(wonBefore = false) {
  // Won before this fake (a seeded copy): no id of ours matches it, so every one is `other`.
  let winner: string | null = wonBefore ? '' : null;
  return {
    of: (clientId: string) => (winner === null ? 'none' : winner === clientId ? 'same' : 'other'),
    claim: (clientId: string) => void (winner = clientId),
  };
}

/**
 * **A move on one athlete's facts** (P59): step 3 finds the workout's program among the facts'
 * (a fake has no household, so a workout it does not hold is `not_found`; nor does it look among
 * hidden workouts, so a retry of a move of a since-hidden workout is `not_found` here where the
 * writer answers its receipt; no fake hides one, only a seed could), then `decideMove` is
 * steps 4 to 8 and `applyMove` its write. Facts that are `undefined` (a FAM-1 fixture) hold nothing.
 */
function moveOn(facts: ScheduleFacts | undefined, input: MoveWorkout, today: string) {
  const program = facts?.programs.find((p) =>
    p.workouts.some((w) => w.workoutPublicId === input.workoutPublicId),
  );
  if (!facts || !program) {
    return { result: { ok: false, reason: PROGRAM_REFUSAL.not_found } as MoveWorkoutResult, facts };
  }
  const { result, write } = decideMove(facts, program.programPublicId, input, today);
  return { result, facts: write ? applyMove(facts, write) : facts, wrote: write !== undefined };
}

/**
 * What the starter's copy finds (P77): a copy made before, or `atCap`, the contract's
 * `limit_reached`, which the real writer has no cap to answer today (`copyStarterResultSchema`).
 */
export type FakeStarterState = { copiedBefore?: boolean; atCap?: boolean };

/**
 * The stand-in starter's copy (7b): the first `clientId` copies it, any later one finds it. A
 * household whose seeded list already holds the copy has one: every call finds it. A household
 * `atCap` with no copy yet answers `limit_reached` and claims nothing (P77).
 */
function copyStarterOnce({ copiedBefore = false, atCap = false }: FakeStarterState = {}) {
  const copied = firstClientWins(copiedBefore);
  return (input: unknown): CopyStarterResult => {
    const parsed = copyStarterSchema.safeParse(input);
    if (!parsed.success) return { ok: false, reason: PROGRAM_REFUSAL.invalid };
    const seen = copied.of(parsed.data.clientId);
    if (seen === 'none' && atCap) return { ok: false, reason: PROGRAM_REFUSAL.limit_reached };
    if (seen === 'none') copied.claim(parsed.data.clientId);
    return { ok: true, programPublicId: starterStandIn.programPublicId, existed: seen === 'other' };
  };
}

export type FakeStarter = {
  copyStarter: NonNullable<ProgramActions['copyStarter']>;
  failNext(): void;
};

/** The starter screen's one write over a seed (P77), with the switch every fake has. */
export function createFakeStarterCopy(seed: FakeStarterState): FakeStarter {
  const { failNext, failed } = failSwitch();
  const copy = copyStarterOnce(seed);
  return {
    failNext,
    copyStarter: async (input) =>
      failed() ? { ok: false, reason: PROGRAM_REFUSAL.retry } : copy(input),
  };
}

/** Put a row where its set number belongs: rows are listed in set order, gaps allowed. */
function insertBySet(rows: DayRow[], row: DayRow): void {
  const at = rows.findIndex((r) => r.set > row.set);
  rows.splice(at === -1 ? rows.length : at, 0, row);
}

/**
 * A hide token in `hiddenAtSchema`'s format: UTC text with six fractional digits. The last three
 * count the tokens made, so two un-ticks in the same millisecond never share one (the real token
 * is a transaction's microsecond start time). Shared a token, the first un-tick's would have
 * restored an entry the second un-tick hid.
 */
let tokensMade = 0;
const hideToken = () =>
  new Date().toISOString().replace('Z', `${String(tokensMade++ % 1000).padStart(3, '0')}Z`);

export type FakeDay = {
  /** Every member, the optional ones included. */
  actions: Required<DayActions>;
  failNext(): void;
};

/**
 * `DayActions` over one `DayPlan` fixture. The prototype's rules:
 *
 * - ✓ logs a row. An empty ✓ on a prescribed row logs the prescription, except its reps, which copy
 *   the nearest logged earlier set's when they differ (`rowCopy`, L2, R1); a value that is not a number
 *   (anything `rowWriteSchema` refuses) is `bad_value`, and so is a number the prescription cannot
 *   supply. A set past the prescribed ones is "+ Add set".
 * - A retry under the same `clientId` answers as the first call did; once its row is un-ticked that
 *   `clientId` answers `own_hidden`.
 * - Un-tick hides the entry and answers with its `hiddenAt` token; re-tick under that token puts
 *   the same entry back. A prescribed set keeps its row, not logged, with what it held in
 *   `unticked` (K5, L5); an added set, and a set whose prescription was removed, leave the list
 *   (invariant 13), the latter's item with it once it has no rows. Re-tick puts each back where it
 *   was: the row in set order, the item at its place in the workout's original item order.
 * - **A replay of a ✓** (P79, chunk 0 PR 13): while its entry is hidden, `own_hidden`; once the
 *   entry was amended since its current ✓, the row as stored with `applied: false`; otherwise the
 *   identical first answer. The "amended" flag is set by an amend and cleared by a revive, the
 *   stand-in for the writer's `entries.amended` flag.
 * - **Origins** (P80) are `rowOrigins`', the rule the live writer shares: a ✓ derives them over the
 *   row's `unticked`, an amend over the row as logged. Empty reps are `copied` from the set before
 *   (`rowCopy`, R1), as the live writer copies them (chunk 2c). `last` comes only from a fixture.
 * - **A slot holds at most one entry** (plan D35): a new ✓ on a set whose entry was un-ticked brings
 *   THAT entry back, as a new ✓ would have made it but for its id, and the entry answers to the new
 *   `clientId` from then on. A `clientId` an earlier revive replaced is forgotten, as the real
 *   writer forgets it (the entry stores one): see `rowWriteSchema` for what a replay of one does.
 *   So a re-tick that arrives afterwards finds its entry live and answers with it. (`slot_taken` on
 *   a re-tick is the real writer's answer for a slot another entry holds, which the fake cannot
 *   reach: a seeded hidden entry's attempt token is internal, so no write can replay it.)
 * - Change replaces a logged row's numbers; a blank or a non-number keeps the old ones (`bad_value`).
 * - A day that is not writable refuses every row write (`closed_day`), and so does a workout that
 *   has left the week (`not_scheduled`): both show their logged rows, read-only.
 * - A row whose item has left the workout can be un-ticked and ticked back, not changed
 *   (`program_changed`).
 * - Reorder takes the full order, and the day's workouts follow it.
 */
export function createFakeDayActions(
  fixture: DayPlan,
  onChange?: (plan: DayPlan) => void,
  seed?: DayFakeSeed,
): FakeDay {
  const plan = structuredClone(fixture);
  const { failNext, failed } = failSwitch();
  const today = seed?.today ?? plan.today;
  /** The athlete's facts (P59): the session's ✓s and moves are kept in them. None for FAM-1. */
  let facts = seed && structuredClone(seed.facts);
  /** Workouts that left the day by a move, and the seed's arrivals, by id: one that comes back is this. */
  const away = new Map<string | null, DayWorkout>(
    seed?.arrivals.map((w) => [w.workoutPublicId, structuredClone(w)]),
  );
  /** Extras removed in the session, by entry, with the token their Remove answered. */
  const hiddenExtras = new Map<string, { hiddenAt: string; extra: DayExtra }>();
  /** Each extra's place in the order it was logged (`DayPlan.extras`): the seed's, then each add. */
  const loggedAt = new Map(plan.extras?.map((e, i) => [e.entryPublicId, i]));
  const byLogged = (a: DayExtra, b: DayExtra) =>
    (loggedAt.get(a.entryPublicId) ?? 0) - (loggedAt.get(b.entryPublicId) ?? 0);
  /** An extra's `clientId` → the entry it made. */
  const extraAttempts = new Map<string, string>();
  const copyStarter = copyStarterOnce();
  /** `clientId` → the entry that ✓ made. */
  const attempts = new Map<string, string>();
  /** Un-ticked entries, by id, with the row each came from. */
  const hidden = new Map<
    string,
    { hiddenAt: string; logged: Logged; workout: DayWorkout; item: DayItem; row: DayRow }
  >();
  /** Entries amended since their current ✓ (P79): the stand-in for the writer's `amended` flag. */
  const amended = new Set<string>();
  /** Each item's place in its workout's item order as the fake was made, so a dropped one returns there. */
  const itemPlace = new Map<DayItem, number>();
  for (const workout of [...plan.workouts, ...away.values()]) {
    workout.items.forEach((item, at) => itemPlace.set(item, at));
  }
  // The seed's un-ticked sets have entries behind them (P81): registered as hidden, holding this
  // plan's own item and row, so a ✓ on the set revives that entry as the writer does.
  for (const entry of seed?.hidden ?? []) {
    const workout = plan.workouts.find((w) => w.workoutPublicId === entry.workoutPublicId);
    const item = workout?.items.find((i) => i.prescriptionPublicId === entry.prescriptionPublicId);
    const row = item?.rows.find((r) => r.set === entry.set);
    if (!workout || !item || !row?.unticked) {
      throw new Error(`day fake: the seed's hidden ${entry.entryPublicId} has no un-ticked row`);
    }
    const { values, origins } = row.unticked;
    hidden.set(entry.entryPublicId, {
      hiddenAt: hideToken(),
      logged: {
        entryPublicId: entry.entryPublicId,
        values,
        prescribedText: item.prescribedText,
        ...(origins && { origins }),
      },
      workout,
      item,
      row,
    });
  }

  /**
   * A set past the prescribed ones (`DayItem.prescribedSets`, PERF-3 1b): one "+ Add set" made, or
   * one the fixture already holds. The contract lists such a row only while it is logged
   * (`dayItemSchema.rows`), so un-ticking one takes the row away and ticking it back returns it, as
   * the real read does. A one-row type (`prescribedSets: null`) has no extra set.
   */
  const isExtra = (item: DayItem, row: DayRow) =>
    item.prescribedSets !== null && row.set > item.prescribedSets;

  const refuse = (reason: RowRefusal): RowResult => ({ ok: false, reason });
  const done = (logged: Logged, hiddenAt?: string): RowResult => ({
    ok: true,
    entryPublicId: logged.entryPublicId,
    values: logged.values,
    ...(hiddenAt && { hiddenAt }),
  });
  /**
   * After every write, the day's schedule keys again (P59), so a flag never offers what the rule
   * would then refuse. After a move, also which workouts the day lists: one leaving is kept by id,
   * one arriving is the kept one or the seed's, in `occurrencesOn`'s order before any that left the
   * week.
   */
  function rederive(moved: boolean) {
    if (!facts) return;
    const keys = scheduleKeys(facts, today, plan.day);
    if (moved) {
      const due = occurrencesOn(facts, plan.day).map((o) => o.workoutPublicId);
      for (const w of plan.workouts) {
        const id = w.workoutPublicId;
        if (w.scheduled && id && !due.includes(id)) away.set(id, w);
      }
      const onDay = (id: string) =>
        plan.workouts.find((w) => w.scheduled && w.workoutPublicId === id) ?? away.get(id);
      const arriving = due.flatMap((id) => {
        const w = onDay(id);
        return w && (!showsOnlyLogged(plan) || w.items.length > 0) ? [w] : [];
      });
      for (const w of arriving) if (w.workoutPublicId) away.delete(w.workoutPublicId);
      // A workout shown as left the week that a move brings back is one card, the arriving one: the
      // seed built it with that day's logged rows, as the builder lists it once (`dayPlan`).
      const back = new Set(arriving.map((w) => w.workoutPublicId));
      const left = plan.workouts.filter((w) => !w.scheduled && !back.has(w.workoutPublicId));
      plan.workouts = [...arriving, ...left];
    }
    for (const w of plan.workouts) {
      const keysOf = w.workoutPublicId ? keys.moved?.[w.workoutPublicId] : undefined;
      if (w.scheduled && keysOf) w.moved = keysOf;
      else delete w.moved;
    }
    plan.movedAway = keys.movedAway ?? [];
    if (plan.occurrences) plan.occurrences = keys.occurrences;
  }
  /**
   * Remove and Undo's day (K9): another athlete is `not_found`; a day outside the writable window
   * (or an archived athlete) is `closed_day`, before any entry is looked up; then a day this fake
   * does not hold is outside its fixture, `not_found`.
   */
  const extraWindow = (input: { profilePublicId: string; day: string }) => {
    if (input.profilePublicId !== plan.profilePublicId) return ROW_REFUSAL.not_found;
    const open = dayOpenFor({ archived: facts?.archived ?? false }, input.day, today);
    if (!open || (input.day === plan.day && !plan.writable)) return ROW_REFUSAL.closed_day;
    return input.day === plan.day ? undefined : ROW_REFUSAL.not_found;
  };
  const changed = (moved = false) => {
    rederive(moved);
    onChange?.(structuredClone(plan));
  };
  const mine = (input: { profilePublicId: string; day?: string }) =>
    input.profilePublicId === plan.profilePublicId &&
    (input.day === undefined || input.day === plan.day);

  function live(entryPublicId: string) {
    for (const workout of plan.workouts) {
      for (const item of workout.items) {
        const row = item.rows.find((r) => r.logged?.entryPublicId === entryPublicId);
        if (row?.logged) return { workout, item, row, logged: row.logged };
      }
    }
    return null;
  }
  /** The athlete's un-ticked entry on one set of an item, if there is one. */
  const hiddenOn = (item: DayItem, set: number) =>
    [...hidden.values()].find((gone) => gone.item === item && gone.row.set === set);
  /** "6 of 10" counts live items only: a removed prescription's rows are in neither number. */
  const count = (workout: DayWorkout, item: DayItem, by: 1 | -1) => {
    if (item.prescriptionPublicId) workout.progress.done += by;
  };

  return {
    failNext,
    actions: {
      async logRow(input) {
        if (failed()) return refuse(ROW_REFUSAL.retry);
        const parsed = rowWriteSchema.safeParse(input);
        if (!parsed.success) return refuse(ROW_REFUSAL.bad_value);
        const write = parsed.data;
        if (!mine(write)) return refuse(ROW_REFUSAL.not_found);
        if (!plan.writable) return refuse(ROW_REFUSAL.closed_day);

        // A replay (P79): hidden first, then amended since its ✓, then the identical first answer.
        const earlier = attempts.get(write.clientId);
        if (earlier) {
          const found = hidden.has(earlier) ? null : live(earlier);
          if (!found) return refuse(ROW_REFUSAL.own_hidden);
          if (!amended.has(earlier)) return done(found.logged);
          const { entryPublicId, values } = found.logged;
          return { ok: true, entryPublicId, values, applied: false };
        }

        const workout = plan.workouts.find((w) => w.workoutPublicId === write.workoutPublicId);
        const item = workout?.items.find(
          (i) => i.prescriptionPublicId === write.prescriptionPublicId,
        );
        // A workout a move took off this day is no longer due on it: `not_scheduled`, not a change.
        if (!workout && away.has(write.workoutPublicId)) return refuse(ROW_REFUSAL.not_scheduled);
        if (!workout || !item) return refuse(ROW_REFUSAL.program_changed);
        if (!workout.scheduled) return refuse(ROW_REFUSAL.not_scheduled);
        // The values before the slot, as the real writer has it (plan step 11b): it has no slot
        // pre-check, and learns a set is taken from the database's arbiter at the insert. So a bad
        // number on a set that is already logged answers `bad_value`, not `slot_taken`.
        let row = item.rows.find((r) => r.set === write.set);
        // Over an un-ticked set, a number sent unchanged keeps what it held (P80, L5); empty reps
        // copy the nearest logged earlier set's, unless they equal the prescription's (L2, L4, R1).
        const filled = fillRowWithOrigins(
          item,
          write.values,
          item.target,
          row?.logged ? undefined : row?.unticked,
          rowCopy(item, write.set),
        );
        if (!filled) return refuse(ROW_REFUSAL.bad_value);
        if (row?.logged) return refuse(ROW_REFUSAL.slot_taken);
        const { values, origins } = filled;

        if (!row) {
          // "+ Add set": only a type logged set by set has a second row. Any set number the schema
          // allows may be logged if it has no logged row: the screen numbers an added set past the
          // highest it SHOWS, and it keeps an un-ticked row for the page visit, so its numbers can
          // run ahead of the rows listed here. The row is made because it is being logged; none is
          // made for a set nobody logged (`dayItemSchema.rows`), so the numbers may have gaps.
          if (!hasSetRows(item.trackingType)) return refuse(ROW_REFUSAL.bad_value);
          row = { set: write.set, previous: null, logged: null };
          insertBySet(item.rows, row);
          workout.progress.total += 1;
        }
        // One entry per slot (plan D35): the athlete's own un-ticked entry on this set comes back
        // with this ✓'s numbers; only a set that never had one gets a new entry.
        const revived = hiddenOn(item, write.set);
        if (revived) {
          hidden.delete(revived.logged.entryPublicId);
          // The entry answers to this ✓ from now on; the ✓ it was first logged under names nothing.
          for (const [clientId, entry] of attempts) {
            if (entry === revived.logged.entryPublicId) attempts.delete(clientId);
          }
          // A revive is the entry's new ✓: an amend before it is not "since" it (P79).
          amended.delete(revived.logged.entryPublicId);
        }
        // A revived entry is what a new ✓ would have made, numbers and the text it is frozen
        // against, with one difference: it keeps its id.
        row.logged = {
          entryPublicId: revived ? revived.logged.entryPublicId : newId(),
          values,
          prescribedText: item.prescribedText,
          ...(origins && { origins }),
        };
        delete row.unticked;
        count(workout, item, 1);
        attempts.set(write.clientId, row.logged.entryPublicId);
        // A ✓ in the session counts as `started` (P59); an un-tick keeps it there, as RG38 does.
        const { programPublicId, workoutPublicId } = workout;
        if (facts && programPublicId && workoutPublicId)
          facts = {
            ...facts,
            sets: [...facts.sets, { programPublicId, workoutPublicId, day: plan.day }],
          };
        changed();
        return done(row.logged);
      },

      async untickRow(input) {
        if (failed()) return refuse(ROW_REFUSAL.retry);
        // Input the schema refuses is `bad_value`, as the real action answers it (12b's `writeRow`);
        // `not_found` is for an entry that is not this athlete's on this day (C31).
        const parsed = rowUntickSchema.safeParse(input);
        if (!parsed.success) return refuse(ROW_REFUSAL.bad_value);
        if (!mine(parsed.data)) return refuse(ROW_REFUSAL.not_found);
        if (!plan.writable) return refuse(ROW_REFUSAL.closed_day);
        const { entryPublicId } = parsed.data;

        const already = hidden.get(entryPublicId);
        if (already) return done(already.logged, already.hiddenAt);
        const found = live(entryPublicId);
        if (!found) return refuse(ROW_REFUSAL.not_found);
        if (!found.workout.scheduled) return refuse(ROW_REFUSAL.not_scheduled);

        const hiddenAt = hideToken();
        hidden.set(entryPublicId, { hiddenAt, ...found });
        found.row.logged = null;
        count(found.workout, found.item, -1);
        const removed = found.item.prescriptionPublicId === null;
        if (isExtra(found.item, found.row) || removed) {
          // An added set, or a set whose prescription was removed, that is no longer logged is no
          // longer a row (invariant 13); a removed prescription's item goes with its last row. Such
          // rows are in neither progress number, so only an added set changes the total.
          found.item.rows.splice(found.item.rows.indexOf(found.row), 1);
          if (isExtra(found.item, found.row)) found.workout.progress.total -= 1;
          if (removed && found.item.rows.length === 0) {
            found.workout.items.splice(found.workout.items.indexOf(found.item), 1);
          }
        } else {
          // A prescribed set keeps its row, with what it held (K5, L5).
          const { values, origins } = found.logged;
          found.row.unticked = { values, ...(origins && { origins }) };
        }
        changed();
        return done(found.logged, hiddenAt);
      },

      async retickRow(input) {
        if (failed()) return refuse(ROW_REFUSAL.retry);
        // As un-tick: a token `hiddenAtSchema` refuses (a wrong shape, or no real instant, as
        // 30 February) is `bad_value`, and nothing is read or changed (C31).
        const parsed = rowRetickSchema.safeParse(input);
        if (!parsed.success) return refuse(ROW_REFUSAL.bad_value);
        if (!mine(parsed.data)) return refuse(ROW_REFUSAL.not_found);
        if (!plan.writable) return refuse(ROW_REFUSAL.closed_day);
        const { entryPublicId, hiddenAt } = parsed.data;

        const gone = hidden.get(entryPublicId);
        if (!gone) {
          const found = live(entryPublicId);
          return found ? done(found.logged) : refuse(ROW_REFUSAL.not_found);
        }
        if (gone.hiddenAt !== hiddenAt) return refuse(ROW_REFUSAL.not_found);
        // A ✓ on this set since the un-tick would have brought this very entry back (`logRow`), so
        // an entry still hidden here has an un-logged set: its own row, or none (an added set).
        if (!gone.workout.items.includes(gone.item)) {
          // Its item left with its last row: back at its place in the original item order.
          const place = itemPlace.get(gone.item) ?? 0;
          const at = gone.workout.items.findIndex((i) => (itemPlace.get(i) ?? 0) > place);
          gone.workout.items.splice(at === -1 ? gone.workout.items.length : at, 0, gone.item);
        }
        const holder = gone.item.rows.find((r) => r.set === gone.row.set);

        if (!holder) {
          // An added set, or a removed prescription's, comes back as a row, in set order.
          insertBySet(gone.item.rows, gone.row);
          if (isExtra(gone.item, gone.row)) gone.workout.progress.total += 1;
        }
        delete gone.row.unticked;
        gone.row.logged = gone.logged;
        hidden.delete(entryPublicId);
        count(gone.workout, gone.item, 1);
        changed();
        return done(gone.logged);
      },

      async amendRow(input) {
        if (failed()) return refuse(ROW_REFUSAL.retry);
        const parsed = rowAmendSchema.safeParse(input);
        if (!parsed.success) return refuse(ROW_REFUSAL.bad_value);
        if (!mine(parsed.data)) return refuse(ROW_REFUSAL.not_found);
        const found = live(parsed.data.entryPublicId);
        if (!found) return refuse(ROW_REFUSAL.not_found);
        if (!plan.writable) return refuse(ROW_REFUSAL.closed_day);
        if (!found.workout.scheduled) return refuse(ROW_REFUSAL.not_scheduled);
        // A row whose item left the workout can be un-ticked and ticked back, nothing more.
        if (!found.item.prescriptionPublicId) return refuse(ROW_REFUSAL.program_changed);
        // No prescription to fall back on: a blank keeps the number that is there. The numbers
        // are judged against the row as it was LOGGED, as the writer does (C28): its type's
        // fields, in the unit it was stored in, which is not the item's once that was edited.
        const { trackingType } = found.item;
        const stored = { trackingType, unit: loggedRowUnit(trackingType, found.logged.values) };
        const values = fillRowValues(stored, parsed.data.values, null);
        if (!values) return refuse(ROW_REFUSAL.bad_value);
        // Another phone changed the row since the screen read it: nothing is written, as the writer.
        const { seenValues } = parsed.data;
        const now = found.logged.values;
        if (seenValues && !sameRowValues(seenValues, now) && !sameRowValues(values, now)) {
          return { ...done(found.logged), applied: false as const };
        }

        // A changed number is typed and loses its mark; the rest keep theirs (P80, L9).
        const origins = rowOrigins(trackingType, values, parsed.data.values, found.logged);
        found.logged.values = values;
        if (origins) found.logged.origins = origins;
        else delete found.logged.origins;
        amended.add(found.logged.entryPublicId);
        changed();
        return done(found.logged);
      },

      async reorderPrograms(input) {
        if (failed()) return { ok: false, reason: PROGRAM_REFUSAL.retry };
        const parsed = programOrderSchema.safeParse(input);
        if (!parsed.success) return { ok: false, reason: PROGRAM_REFUSAL.invalid };
        if (!mine(parsed.data)) return { ok: false, reason: PROGRAM_REFUSAL.not_found };
        const ids = parsed.data.programPublicIds;
        const current = plan.currentPrograms;
        const ordered = ids.flatMap((id) => current.filter((p) => p.programPublicId === id));
        if (ordered.length !== current.length || ids.length !== current.length) {
          return { ok: false, reason: PROGRAM_REFUSAL.invalid };
        }

        // A program ending today stays after every one that stays, whatever order was asked for:
        // the day's read sorts it there (ADR 0007 Amendment 5; C37), so the fake does too.
        const { staying, ending } = programsByStay(ordered);
        const kept = [...staying, ...ending];
        const order = kept.map((p) => p.programPublicId);
        // The athlete's order, then each program's own week order; what left the week stays last.
        const place = (id: string | null) => (id && order.includes(id) ? order.indexOf(id) : null);
        const last = order.length;
        plan.currentPrograms = kept;
        plan.programs = plan.programs
          .map((p) => ({ ...p, order: place(p.programPublicId) }))
          .sort((a, b) => (a.order ?? last) - (b.order ?? last));
        const rank = (w: DayWorkout) =>
          w.scheduled ? (place(w.programPublicId) ?? last) : last + 1;
        plan.workouts.sort((a, b) => rank(a) - rank(b));
        // The facts hold the athlete's order too, so a later re-read sorts by this one (P59).
        if (facts) {
          const ranked = facts;
          facts = {
            ...ranked,
            programs: ranked.programs.map((p) =>
              order.includes(p.programPublicId)
                ? { ...p, order: order.indexOf(p.programPublicId) }
                : p,
            ),
          };
        }
        changed();
        return { ok: true };
      },

      async moveWorkout(input) {
        if (failed()) return { ok: false, reason: PROGRAM_REFUSAL.retry };
        const parsed = moveWorkoutSchema.safeParse(input);
        if (!parsed.success) return { ok: false, reason: PROGRAM_REFUSAL.invalid };
        const mineFacts = mine(parsed.data) ? facts : undefined;
        const decided = moveOn(mineFacts, parsed.data, today);
        if (decided.wrote) {
          facts = decided.facts;
          changed(true);
        }
        return decided.result;
      },

      async copyStarter(input) {
        if (failed()) return { ok: false, reason: PROGRAM_REFUSAL.retry };
        return copyStarter(input);
      },

      // Extras, by K9's table (P62): today only, a known item, an amount its type allows, and an
      // athlete on a program that day; Remove and Undo within the writable window.
      async addExtra(input) {
        if (failed()) return refuseExtra(ROW_REFUSAL.retry);
        const parsed = addExtraSchema.safeParse(input);
        if (!parsed.success) return refuseExtra(ROW_REFUSAL.bad_value);
        const add = parsed.data;
        if (add.profilePublicId !== plan.profilePublicId) return refuseExtra(ROW_REFUSAL.not_found);
        if (add.day !== today || facts?.archived) return refuseExtra(ROW_REFUSAL.closed_day);
        // Today, but not the day this fake holds: outside its fixture.
        if (add.day !== plan.day) return refuseExtra(ROW_REFUSAL.not_found);
        const earlier = extraAttempts.get(add.clientId);
        if (earlier) {
          // A retry answers the stored entry (K9), with its `hiddenAt` once a Remove hid it.
          const extra = plan.extras?.find((e) => e.entryPublicId === earlier);
          const gone = hiddenExtras.get(earlier);
          if (extra) return extraDone(extra);
          if (gone) return extraDone(gone.extra, gone.hiddenAt);
          return refuseExtra(ROW_REFUSAL.not_found);
        }
        const item = seed?.items.find((i) => i.itemPublicId === add.itemPublicId);
        if (!item) return refuseExtra(ROW_REFUSAL.not_found);
        if (add.amount !== undefined && !amountFits(item, add.sets, add.amount)) {
          return refuseExtra(ROW_REFUSAL.bad_value);
        }
        if (plan.onProgram !== ON_PROGRAM.yes) return refuseExtra(ROW_REFUSAL.not_scheduled);
        if ((plan.extras?.length ?? 0) >= MAX_DAY_EXTRAS) {
          return refuseExtra(ROW_REFUSAL.limit_reached);
        }

        const { unit, ...display } = item;
        const extra: DayExtra = {
          ...display,
          entryPublicId: newId(),
          sets: add.sets ?? null,
          amount: add.amount ?? null,
          unit: add.amount === undefined ? null : unit,
        };
        loggedAt.set(extra.entryPublicId, loggedAt.size);
        plan.extras = [...(plan.extras ?? []), extra];
        extraAttempts.set(add.clientId, extra.entryPublicId);
        changed();
        return extraDone(extra);
      },

      async removeExtra(input) {
        if (failed()) return refuseExtra(ROW_REFUSAL.retry);
        const parsed = removeExtraSchema.safeParse(input);
        if (!parsed.success) return refuseExtra(ROW_REFUSAL.bad_value);
        const outside = extraWindow(parsed.data);
        if (outside) return refuseExtra(outside);
        const { entryPublicId } = parsed.data;
        const already = hiddenExtras.get(entryPublicId);
        if (already) return extraDone(already.extra, already.hiddenAt);
        const at = plan.extras?.findIndex((e) => e.entryPublicId === entryPublicId) ?? -1;
        const extra = plan.extras?.[at];
        if (!plan.extras || !extra) return refuseExtra(ROW_REFUSAL.not_found);

        const hiddenAt = hideToken();
        hiddenExtras.set(entryPublicId, { hiddenAt, extra });
        plan.extras = plan.extras.filter((e) => e !== extra);
        changed();
        return extraDone(extra, hiddenAt);
      },

      async restoreExtra(input) {
        if (failed()) return refuseExtra(ROW_REFUSAL.retry);
        const parsed = restoreExtraSchema.safeParse(input);
        if (!parsed.success) return refuseExtra(ROW_REFUSAL.bad_value);
        const outside = extraWindow(parsed.data);
        if (outside) return refuseExtra(outside);
        const { entryPublicId } = parsed.data;
        // Recognised by state, as a re-tick is: an extra that is live answers as it is.
        const live = plan.extras?.find((e) => e.entryPublicId === entryPublicId);
        if (live) return extraDone(live);
        const gone = hiddenExtras.get(entryPublicId);
        if (!gone) return refuseExtra(ROW_REFUSAL.not_found);
        if ((plan.extras?.length ?? 0) >= MAX_DAY_EXTRAS) {
          return refuseExtra(ROW_REFUSAL.limit_reached);
        }

        hiddenExtras.delete(entryPublicId);
        plan.extras = [...(plan.extras ?? []), gone.extra].sort(byLogged);
        changed();
        return extraDone(gone.extra);
      },
    },
  };
}

const refuseExtra = (reason: RowRefusal): ExtraResult => ({ ok: false, reason });
const extraDone = (extra: DayExtra, hiddenAt?: string): ExtraResult => {
  const { entryPublicId, sets, amount, unit } = extra;
  return { ok: true, entryPublicId, sets, amount, unit, ...(hiddenAt && { hiddenAt }) };
};

/**
 * Whether an extra's amount is one its item's type takes: the shared rule, so the fake refuses what
 * the writer refuses. `addExtraSchema` sends `sets` with every `amount`.
 */
function amountFits(
  item: { trackingType: TrackingType; unit: Unit | null },
  sets: number | undefined,
  amount: number,
) {
  return sets !== undefined && extraAmountFits(item, sets, amount);
}

/** What the program builder's screens read, held by the fake between calls. */
export type FakeProgramState = {
  /** The Programs list. */
  programs: ProgramList;
  /**
   * The one program whose page or editor is on screen, or `null` on the Programs list. Its `today`
   * is the fake's clock: the day a copy is stamped with, and the first day a program can start.
   */
  program: ProgramView | null;
  /** The item picker's options. */
  items: MovementOptionDTO[];
  /**
   * Each athlete's scheduling facts, by public id (P59; `pendingProgramFacts`): a move, Change days,
   * Put on, Take off, a week edit, a rename and a saved or copied workout keep them, and each
   * athlete's `days` and `occurrences` on the view are re-derived from them. Absent for a FAM-1 fixture, whose moves are `not_found`.
   */
  facts?: Record<string, ScheduleFacts>;
  /**
   * What the check on a prescribed weight reads (chunk 9 plan R19): the workouts as stored, so a save
   * knows which weights it changes (a save updates them) and Put on what the program prescribes
   * (R20), and what each athlete logged. Absent: the fake checks nothing.
   */
  weights?: { stored: WorkoutDraft[]; logged: FakeLoggedWeight[] };
};

/** One logged set's weight, by athlete, item and slot. */
export type FakeLoggedWeight = LoggedWeight & {
  profilePublicId: string;
  itemPublicId: string;
  slot: QuantitySlot;
};
/** One athlete's sets of a weight's movement and slot, as the check asks for them. */
const setsOf =
  (logged: readonly FakeLoggedWeight[]) => (profilePublicId: string, weight: PrescribedWeight) =>
    logged.filter(
      (set) =>
        set.profilePublicId === profilePublicId &&
        set.itemPublicId === weight.itemPublicId &&
        set.slot === weight.slot,
    );

export type FakePrograms = {
  /** Every member, the optional ones included. */
  actions: Required<ProgramActions>;
  failNext(): void;
};

/**
 * Two names a person would read as the same one (plan D5): compared by `foldName`, as the writers
 * compare them, never by `===`. "heavy a" is "Heavy A".
 */
const sameName = (a: string, b: string) => foldName(a) === foldName(b);

/**
 * `ProgramActions` over the fixtures of one builder screen. The prototype's rules:
 *
 * - Every input is parsed by the contract's own schema; a failure is `invalid` (an empty name, no
 *   athlete picked, a start day that is not today or tomorrow).
 * - A program's name is its own in the household, and a workout's in its program: `name_taken`.
 *   Names are compared folded (`foldName`), so a change of case or spacing is still the same name.
 * - A save that sends `keptWeights` asks before it stores a weight far above what an athlete on the
 *   program last logged: `check_weights`, last of its refusals, over the seed's `weights` (R19).
 * - A replayed create, save or copy (the same client id) answers as the first call did and adds
 *   nothing.
 * - A week names a workout at most once a day: `once_per_day`.
 * - A household's own items, a program's workouts and a weekday's workouts each have a cap
 *   (`MAX_HOUSEHOLD_ITEMS`, `MAX_PROGRAM_WORKOUTS`, `MAX_DAY_SLOTS`): a write that would pass one
 *   is `limit_reached` (C35). An edit, a replay and a new item that names an existing one are
 *   never capped, and for a create the cap is judged before the name.
 * - A copy made inside one program is renamed `… (copy)` within the name's limit; where it came
 *   from is the program's name on the day of the copy, frozen.
 * - A new item whose name matches an existing one (folded, likewise) selects that item, with its
 *   own type.
 * - Put on starts today or tomorrow and skips whoever is already on it, except someone whose last
 *   day is today: for them it undoes the Take off. Take off ends after today; a start that has not
 *   begun, or that began today with no set in the athlete's facts, is removed instead. It answers
 *   which (`lastDay`).
 * - A Put on that sends `keptWeights` asks before anyone starts, about the program's weights that are
 *   far above a new athlete's last or that they have nothing to compare with (R20).
 * - A copy never makes a second workout of one name in a program: that is `name_taken`, and a copy
 *   may carry its own name.
 */
export function createFakeProgramActions(
  seed: FakeProgramState,
  onChange?: (state: FakeProgramState) => void,
): FakePrograms {
  const state = structuredClone(seed);
  const { failNext, failed } = failSwitch();
  /** Client id → the id its first call minted. */
  const minted = new Map<string, string>();
  /** The names of the workouts this fake has copied into each OTHER program. */
  const copiedInto = new Map<string, string[]>();
  // The starts a Take off removed, as `program:profile`: a repeat of that call answers the same.
  const removedStarts = new Set<string>();
  /**
   * The programs ahead of one a Take off ended, as `program:profile` → their ids: an undo puts it
   * back after the last of them that still stays (D41, as the writer does for a Take off this
   * fake made; a seed's ending assignment has no record, so its undo puts it after the others).
   */
  const endedPlaces = new Map<string, string[]>();
  /** A Change days' athlete, program and `clientId` → its answer, recorded only when it wrote (RG46 (b)). */
  const changedDays = new Map<string, Extract<ChangeDaysResult, { ok: true }>>();
  const copyStarter = copyStarterOnce({
    copiedBefore: seed.programs.some((p) => p.programPublicId === starterStandIn.programPublicId),
  });

  const refuse = (reason: ProgramRefusal) => ({ ok: false, reason }) as const;
  /** A refusal that keeps its word's literal type, for a member whose result takes a subset. */
  const no = <R extends ProgramRefusal>(reason: R) => ({ ok: false, reason }) as const;
  /** Each athlete on the view: `days` and `occurrences` from their facts, as the builder derives them. */
  function rederive() {
    const view = state.program;
    if (!view || !state.facts) return;
    for (const athlete of view.athletes) {
      const facts = state.facts[athlete.profilePublicId];
      if (!facts) continue;
      const keys = scheduleKeys(facts, view.today);
      const days = keys.days[view.programPublicId];
      if (days) athlete.days = days;
      else delete athlete.days;
      athlete.occurrences = keys.occurrences;
    }
  }
  const changed = () => {
    rederive();
    onChange?.(structuredClone(state));
  };
  /** Change one athlete's facts, when the fake holds them. */
  const editFacts = (profilePublicId: string, edit: (facts: ScheduleFacts) => ScheduleFacts) => {
    const facts = state.facts?.[profilePublicId];
    if (state.facts && facts) state.facts[profilePublicId] = edit(facts);
  };
  /** The view's program as the facts name it: its workouts and week by id (`ScheduleProgram`). */
  const asFacts = (view: ProgramView) => ({
    programPublicId: view.programPublicId,
    name: view.name,
    live: true,
    order: null,
    workouts: view.workouts.map(({ workoutPublicId, name }) => ({ workoutPublicId, name })),
    week: MONDAY_FIRST.reduce((week, k) => {
      week[k] = view.week[k].map((slot) => slot.workoutPublicId);
      return week;
    }, emptyWeek<string>()),
  });
  /**
   * The athlete's current programs renumbered in their order, a program ending today after every
   * one that stays (C37, as the day's read and `programsByStay` rank them).
   */
  const rerank = (f: ScheduleFacts, today: string): ScheduleFacts => {
    const runsOn = (id: string, test: (lastDay: string | null) => boolean) =>
      f.assignments.some((a) => a.programPublicId === id && test(a.lastDay));
    const current = f.programs
      .filter((p) => p.order !== null)
      .sort((a, b) => a.order! - b.order!)
      .map((p) => ({
        id: p.programPublicId,
        endsToday:
          runsOn(p.programPublicId, (d) => d === today) &&
          !runsOn(p.programPublicId, (d) => d === null || d > today),
      }));
    const { staying, ending } = programsByStay(current);
    const order = [...staying, ...ending].map((p) => p.id);
    return {
      ...f,
      programs: f.programs.map((p) =>
        order.includes(p.programPublicId) ? { ...p, order: order.indexOf(p.programPublicId) } : p,
      ),
    };
  };
  /**
   * The program on screen, as each athlete's facts hold it: its name, workouts and week, from the
   * view (P59), after any write that changes one of them. Its `order` and `live` are the athlete's.
   */
  const syncProgram = (view: ProgramView) => {
    const program = asFacts(view);
    for (const id of Object.keys(state.facts ?? {})) {
      editFacts(id, (f) => ({
        ...f,
        programs: f.programs.map((p) =>
          p.programPublicId === program.programPublicId
            ? { ...program, order: p.order, live: p.live }
            : p,
        ),
      }));
    }
  };
  /**
   * The weights a save asks about (R19): each new or changed one, for everyone on the program as of
   * today or starting later. The view lists no archived athlete.
   */
  const weightsToAsk = (view: ProgramView, saved: SaveWorkout, workoutPublicId: string | null) => {
    if (!state.weights) return [];
    const { stored, logged } = state.weights;
    const before = stored.find((w) => w.workoutPublicId === workoutPublicId);
    return weightsToCheck({
      weights: changedWeights(saved.items, before?.items ?? []),
      athletes: view.athletes.filter((a) => a.lastDay === null || a.lastDay >= view.today),
      logged: setsOf(logged),
      kept: saved.keptWeights ?? [],
      asksOn: SAVE_ASKS_ON,
    });
  };
  /**
   * The weights Put on asks about (R20): every one in the program, for the athletes it would newly
   * put on, never one already on it. Nothing to ask without the seed's `weights`.
   */
  const weightsToAskOnStart = (
    view: ProgramView,
    athletes: ProgramView['candidates'],
    kept: readonly KeptProgramWeight[],
  ) => {
    if (!state.weights) return [];
    const { stored, logged } = state.weights;
    return programWeightsToCheck({
      workouts: view.workouts.flatMap(({ workoutPublicId, name }) => {
        const cards = stored.find((w) => w.workoutPublicId === workoutPublicId)?.items;
        return cards ? [{ programName: view.name, workoutPublicId, workoutName: name, cards }] : [];
      }),
      athletes,
      logged: setsOf(logged),
      kept,
    });
  };
  /**
   * A copy's cards join the workouts as stored, as the writer copies the source's rows: the same
   * items and weights, each card under a new id, the workout under the copy's `clientId`. Without
   * this, the copy's first save compares every weight as new, and Put on asks about none of them. A
   * source this fake holds no cards for (only the seed's are held) copies none.
   */
  const storeCopy = (
    sourcePublicId: string,
    copy: {
      programPublicId: string;
      workoutClientId: string;
      workoutPublicId: string;
      name: string;
    },
  ) => {
    if (!state.weights) return;
    const source = state.weights.stored.find((w) => w.workoutPublicId === sourcePublicId);
    if (!source) return;
    const items = source.items.map((item) => ({ ...item, prescriptionClientId: newId() }));
    const draft = { ...source, ...copy, items };
    state.weights.stored = [...state.weights.stored, draft];
  };
  const listed = (programPublicId: string) =>
    state.programs.find((p) => p.programPublicId === programPublicId);
  /** The program on screen, when it is the one this write names. */
  const shown = (programPublicId: string) =>
    state.program?.programPublicId === programPublicId ? state.program : null;
  /** Monday first: the order `ProgramView.workouts[].usedOn` lists weekdays in. */
  const usedOn = (view: ProgramView, workoutPublicId: string) =>
    MONDAY_FIRST.filter((k) => view.week[k].some((s) => s.workoutPublicId === workoutPublicId));

  return {
    failNext,
    actions: {
      async createProgram(input) {
        if (failed()) return refuse(PROGRAM_REFUSAL.retry);
        const parsed = createProgramSchema.safeParse(input);
        if (!parsed.success) return refuse(PROGRAM_REFUSAL.invalid);
        const { clientId, name } = parsed.data;
        const replayed = minted.get(clientId);
        if (replayed) return { ok: true, programPublicId: replayed };
        if (state.programs.some((p) => sameName(p.name, name))) {
          return refuse(PROGRAM_REFUSAL.name_taken);
        }

        const programPublicId = newId();
        minted.set(clientId, programPublicId);
        state.programs.push({ programPublicId, name, athletes: [] });
        changed();
        return { ok: true, programPublicId };
      },

      async renameProgram(input) {
        if (failed()) return refuse(PROGRAM_REFUSAL.retry);
        const parsed = renameProgramSchema.safeParse(input);
        if (!parsed.success) return refuse(PROGRAM_REFUSAL.invalid);
        const { programPublicId, name } = parsed.data;
        const entry = listed(programPublicId);
        if (!entry) return refuse(PROGRAM_REFUSAL.not_found);
        if (state.programs.some((p) => p !== entry && sameName(p.name, name))) {
          return refuse(PROGRAM_REFUSAL.name_taken);
        }

        const was = entry.name;
        entry.name = name;
        const view = shown(programPublicId);
        if (view) {
          view.name = name;
          // "Put someone on" names the programs each athlete keeps. A copy's "from" stays frozen.
          for (const c of view.candidates) c.keeps = c.keeps.map((k) => (k === was ? name : k));
        }
        for (const id of Object.keys(state.facts ?? {})) {
          editFacts(id, (f) => ({
            ...f,
            programs: f.programs.map((p) =>
              p.programPublicId === programPublicId ? { ...p, name } : p,
            ),
          }));
        }
        changed();
        return { ok: true };
      },

      async saveWorkout(draft) {
        if (failed()) return refuse(PROGRAM_REFUSAL.retry);
        const parsed = saveWorkoutSchema.safeParse(draft);
        if (!parsed.success) return refuse(PROGRAM_REFUSAL.invalid);
        const saved = parsed.data;
        if (!listed(saved.programPublicId)) return refuse(PROGRAM_REFUSAL.not_found);
        const view = shown(saved.programPublicId);
        const known = saved.workoutPublicId ?? minted.get(saved.workoutClientId) ?? null;
        const existing = view?.workouts.find((w) => w.workoutPublicId === known);
        if (view && saved.workoutPublicId && !existing) return refuse(PROGRAM_REFUSAL.not_found);
        // A NEW workout in a full program (C35). An edit and a replay have `existing`.
        if (view && !existing && view.workouts.length >= MAX_PROGRAM_WORKOUTS) {
          return refuse(PROGRAM_REFUSAL.limit_reached);
        }
        if (view?.workouts.some((w) => w !== existing && sameName(w.name, saved.name))) {
          return refuse(PROGRAM_REFUSAL.name_taken);
        }
        // Last, and before any write (R19). A save without the list is not checked.
        const weights = saved.keptWeights && view ? weightsToAsk(view, saved, known) : [];
        if (weights.length > 0) return { ok: false, reason: CHECK_WEIGHTS, weights };

        const workoutPublicId = known ?? newId();
        minted.set(saved.workoutClientId, workoutPublicId);
        if (state.weights) {
          const { keptWeights: _, ...draft } = saved;
          const others = state.weights.stored.filter((w) => w.workoutPublicId !== workoutPublicId);
          state.weights.stored = [...others, { ...draft, workoutPublicId }];
        }
        const summary = { name: saved.name, itemCount: saved.items.length };
        if (existing) Object.assign(existing, summary);
        else view?.workouts.push({ workoutPublicId, ...summary, usedOn: [], copiedFrom: null });
        if (view) syncProgram(view);
        changed();
        return { ok: true, workoutPublicId };
      },

      async saveWeek(draft) {
        if (failed()) return refuse(PROGRAM_REFUSAL.retry);
        const parsed = weekDraftSchema.safeParse(draft);
        if (!parsed.success) {
          // A repeat first, whatever else is wrong; then a weekday past its cap (C35).
          if (weekRepeatsAWorkout(draft)) return refuse(PROGRAM_REFUSAL.once_per_day);
          return refuse(
            weekExceedsDaySlots(draft) ? PROGRAM_REFUSAL.limit_reached : PROGRAM_REFUSAL.invalid,
          );
        }
        const view = shown(parsed.data.programPublicId);
        const known = new Set(view?.workouts.map((w) => w.workoutPublicId));
        const slots = Object.values(parsed.data.days).flat();
        if (!view || slots.some((slot) => !known.has(slot.workoutPublicId))) {
          return refuse(PROGRAM_REFUSAL.not_found);
        }

        view.week = parsed.data.days;
        for (const workout of view.workouts) workout.usedOn = usedOn(view, workout.workoutPublicId);
        // A week edit is every athlete's on the program (P59): their facts get the new week.
        syncProgram(view);
        changed();
        return { ok: true };
      },

      async copyWorkout(draft) {
        if (failed()) return refuse(PROGRAM_REFUSAL.retry);
        const parsed = copyDraftSchema.safeParse(draft);
        if (!parsed.success) return refuse(PROGRAM_REFUSAL.invalid);
        const copy = parsed.data;
        const view = state.program;
        const source = view?.workouts.find((w) => w.workoutPublicId === copy.workoutPublicId);
        if (!view || !source || !listed(copy.toProgramPublicId)) {
          return refuse(PROGRAM_REFUSAL.not_found);
        }
        const replayed = minted.get(copy.clientId);
        if (replayed) return { ok: true, workoutPublicId: replayed };

        const workoutPublicId = newId();
        // A copy into another program lands on that program's page, which is not on screen.
        if (copy.toProgramPublicId === view.programPublicId) {
          // A copy is a new workout: a full program refuses it, before its name is looked at (C35).
          // (Another program's workouts are not in this fake's state, so only this one is counted.)
          if (view.workouts.length >= MAX_PROGRAM_WORKOUTS) {
            return refuse(PROGRAM_REFUSAL.limit_reached);
          }
          // So does a weekday it would go on that is already full: the whole copy, nothing written.
          if (copy.weekdays.some((k) => view.week[k].length >= MAX_DAY_SLOTS)) {
            return refuse(PROGRAM_REFUSAL.limit_reached);
          }
          const name = copy.name ?? copyName(source.name);
          if (view.workouts.some((w) => sameName(w.name, name))) {
            return refuse(PROGRAM_REFUSAL.name_taken);
          }
          minted.set(copy.clientId, workoutPublicId);
          storeCopy(source.workoutPublicId, {
            programPublicId: view.programPublicId,
            workoutClientId: copy.clientId,
            workoutPublicId,
            name,
          });
          for (const k of copy.weekdays) view.week[k].push({ workoutPublicId, label: copy.label });
          view.workouts.push({
            workoutPublicId,
            name,
            itemCount: source.itemCount,
            usedOn: usedOn(view, workoutPublicId),
            copiedFrom: { programName: view.name, on: view.today },
          });
          syncProgram(view);
        } else {
          // Another program's workouts are in this fake's state only as the athletes' facts hold
          // them (a seed's) and as this fake has copied there: a name in either is the clash, and
          // the dialog then asks for a name (maintainer, 2026-11-16). Its caps are not counted.
          const name = copy.name ?? source.name;
          const there = copiedInto.get(copy.toProgramPublicId) ?? [];
          const held = Object.values(state.facts ?? {}).flatMap(
            (f) =>
              f.programs.find((p) => p.programPublicId === copy.toProgramPublicId)?.workouts ?? [],
          );
          if ([...there, ...held.map((w) => w.name)].some((taken) => sameName(taken, name))) {
            return refuse(PROGRAM_REFUSAL.name_taken);
          }
          copiedInto.set(copy.toProgramPublicId, [...there, name]);
          minted.set(copy.clientId, workoutPublicId);
          const { toProgramPublicId: programPublicId } = copy;
          const workoutClientId = copy.clientId;
          storeCopy(source.workoutPublicId, {
            programPublicId,
            workoutClientId,
            workoutPublicId,
            name,
          });
          // That program's own facts take the copy and its weekdays, for whoever is on it (P59).
          for (const id of Object.keys(state.facts ?? {})) {
            editFacts(id, (f) => ({
              ...f,
              programs: f.programs.map((p) => {
                if (p.programPublicId !== copy.toProgramPublicId) return p;
                const week = { ...p.week };
                for (const k of copy.weekdays) week[k] = [...week[k], workoutPublicId];
                return { ...p, workouts: [...p.workouts, { workoutPublicId, name }], week };
              }),
            }));
          }
        }
        changed();
        return { ok: true, workoutPublicId };
      },

      async newItem(input) {
        if (failed()) return refuse(PROGRAM_REFUSAL.retry);
        const parsed = newItemSchema.safeParse(input);
        if (!parsed.success) return refuse(PROGRAM_REFUSAL.invalid);
        const { name, trackingType } = parsed.data;
        // An item is "the same movement" by the picker's rule (`existingItem`), which is looser than
        // a name's fold: "push ups" is Push-ups, and a catalog item's alias ("RDL") is that item,
        // and so is an abbreviation that spells it ("db row").
        const existing = existingItem(
          // The catalog flag is the picker's tie-break (`movement-picker.tsx` maps it the same way).
          state.items.map((item) => ({ ...item, isCatalog: item.owner === 'catalog' })),
          name,
        );
        if (existing) {
          const { publicId: itemPublicId, name: itsName, trackingType: itsType } = existing;
          const { owner, unitDefault, isBodyweight } = existing;
          return {
            ok: true,
            itemPublicId,
            name: itsName,
            trackingType: itsType,
            existed: true,
            owner,
            unitDefault,
            isBodyweight,
          };
        }

        // The household's own items only, by the contract's one count (invariant 30).
        if (householdItemsFull(state.items)) return refuse(PROGRAM_REFUSAL.limit_reached);

        const itemPublicId = newId();
        state.items.push({
          publicId: itemPublicId,
          name,
          trackingType,
          owner: 'household',
          unitDefault: null,
          isBodyweight: false,
        });
        changed();
        return {
          ok: true,
          itemPublicId,
          name,
          trackingType,
          existed: false,
          owner: 'household',
          unitDefault: null,
          isBodyweight: false,
        };
      },

      async putOn(draft) {
        if (failed()) return refuse(PROGRAM_REFUSAL.retry);
        const parsed = assignDraftSchema.safeParse(draft);
        if (!parsed.success) return refuse(PROGRAM_REFUSAL.invalid);
        const { programPublicId, profilePublicIds, from, weekdays } = parsed.data;
        const view = shown(programPublicId);
        if (!view) return refuse(PROGRAM_REFUSAL.not_found);
        if (from !== view.today && from !== addDays(view.today, 1)) {
          return refuse(PROGRAM_REFUSAL.invalid);
        }
        const picked = profilePublicIds.map((id) =>
          view.candidates.find((c) => c.profilePublicId === id),
        );
        if (picked.some((c) => !c)) return refuse(PROGRAM_REFUSAL.not_found);
        const { keptWeights } = parsed.data;
        const starting = picked.flatMap((c) => (c && !c.on ? [c] : []));
        const weights = keptWeights ? weightsToAskOnStart(view, starting, keptWeights) : [];
        if (weights.length > 0) return { ok: false, reason: CHECK_WEIGHTS, weights };

        // The new program takes its place in the household's order among the ones they keep.
        const rank = (name: string) => state.programs.findIndex((p) => p.name === name);
        for (const candidate of picked) {
          if (!candidate) continue;
          if (candidate.on) {
            // On it already. If Take off gave them a last day, Put on undoes that: they stay on
            // with no gap, one stretch, whichever day was picked (maintainer, 2026-11-16).
            const athlete = view.athletes.find(
              (a) => a.profilePublicId === candidate.profilePublicId,
            );
            if (athlete) athlete.lastDay = null;
            editFacts(candidate.profilePublicId, (f) => {
              const undone = f.assignments.find(
                (a) => a.programPublicId === programPublicId && a.lastDay === view.today,
              )?.assignmentId;
              const reopen = <T extends { assignmentId: string; lastDay: string | null }>(
                row: T,
              ) =>
                row.assignmentId === undone && row.lastDay === view.today
                  ? { ...row, lastDay: null }
                  : row;
              // Its weekday rows reopen only if they ended with it (a seed's can): when one runs
              // past today, those ending today were closed by a Change days and stay closed (K7).
              const endedWithIt = !f.weekdays.some(
                (w) => w.assignmentId === undone && (w.lastDay === null || w.lastDay > view.today),
              );
              // ⚠️ A seed whose Change days from tomorrow came with a Take off today has no rows
              // from tomorrow (the builder drops rows after the assignment), so its undo reopens the
              // old ones; no pending fixture is that world, and in the session the rows are kept.
              const reopened = rerank(
                {
                  ...f,
                  assignments: f.assignments.map(reopen),
                  weekdays: endedWithIt ? f.weekdays.map(reopen) : f.weekdays,
                },
                view.today,
              );
              // Back in its place: after the last program ahead of it at the Take off that is
              // still current (D41). ⚠️ With no record (a seed's assignment ending today) it goes
              // after the programs that stay, where the writer would put it back in its old place;
              // no pending fixture has one.
              const key = `${programPublicId}:${candidate.profilePublicId}`;
              const ahead = endedPlaces.get(key);
              if (!ahead) return reopened;
              endedPlaces.delete(key);
              const order = reopened.programs
                .filter((p) => p.order !== null && p.programPublicId !== programPublicId)
                .sort((a, b) => a.order! - b.order!)
                .map((p) => p.programPublicId);
              let after = -1;
              order.forEach((id, i) => void (ahead.includes(id) && (after = i)));
              order.splice(after + 1, 0, programPublicId);
              const placed = {
                ...reopened,
                programs: reopened.programs.map((p) =>
                  order.includes(p.programPublicId)
                    ? { ...p, order: order.indexOf(p.programPublicId) }
                    : p,
                ),
              };
              // Never behind a program that ends today (C37).
              return rerank(placed, view.today);
            });
            continue;
          }
          const { profilePublicId, name, keeps } = candidate;
          const later = keeps.findIndex((kept) => rank(kept) > rank(view.name));
          const at = later < 0 ? keeps.length : later;
          const nowKeeps = [...keeps.slice(0, at), view.name, ...keeps.slice(at)];
          // Put on keeps its weekdays in the facts (P62), so the re-read has `days`; the program
          // takes its rank among the ones the athlete keeps, as `keeps` lists them.
          const assignmentId = newId();
          const ranked = (p: ScheduleFacts['programs'][number]) =>
            nowKeeps.includes(p.name) ? { ...p, order: nowKeeps.indexOf(p.name) } : p;
          editFacts(profilePublicId, (f) =>
            rerank(
              {
                ...f,
                programs: (f.programs.some((p) => p.programPublicId === programPublicId)
                  ? f.programs
                  : [...f.programs, asFacts(view)]
                ).map(ranked),
                assignments: [
                  ...f.assignments,
                  { assignmentId, programPublicId, from, lastDay: null },
                ],
                weekdays: [
                  ...f.weekdays,
                  ...weekdays.map((weekday) => ({ assignmentId, weekday, from, lastDay: null })),
                ],
              },
              view.today,
            ),
          );
          view.athletes.push({ profilePublicId, name, since: from, lastDay: null, alsoOn: keeps });
          candidate.keeps = nowKeeps;
          candidate.on = true;
          listed(programPublicId)?.athletes.push(name);
        }
        // Who's on it reads in the household's order, which is the candidates', on the page and the list.
        const place = view.candidates.map((c) => c.profilePublicId);
        view.athletes.sort(
          (a, b) => place.indexOf(a.profilePublicId) - place.indexOf(b.profilePublicId),
        );
        const names = view.candidates.map((c) => c.name);
        listed(programPublicId)?.athletes.sort((a, b) => names.indexOf(a) - names.indexOf(b));
        changed();
        return { ok: true };
      },

      async takeOff(input) {
        if (failed()) return refuse(PROGRAM_REFUSAL.retry);
        const parsed = takeOffSchema.safeParse(input);
        if (!parsed.success) return refuse(PROGRAM_REFUSAL.invalid);
        const { programPublicId, profilePublicId } = parsed.data;
        const view = shown(programPublicId);
        const athlete = view?.athletes.find((a) => a.profilePublicId === profilePublicId);
        // A repeat of a Take off that removed the start answers as the first did (`takeOffSchema`).
        const startKey = `${programPublicId}:${profilePublicId}`;
        if (view && !athlete && removedStarts.has(startKey)) return { ok: true, lastDay: null };
        if (!view || !athlete) return refuse(PROGRAM_REFUSAL.not_found);

        // A start that has not begun, or that begins today with nothing logged under it, is removed:
        // nothing says they were ever on it (`takeOffSchema`). The fake knows what is logged only
        // from the athlete's facts, whose sets hold un-ticked rows too, so an un-ticked set keeps a
        // start dated today here where the real writer would remove it. With no facts, nothing is.
        const loggedToday = state.facts?.[profilePublicId]?.sets.some(
          (set) => set.programPublicId === programPublicId && set.day === view.today,
        );
        const removed =
          !hasStarted(athlete, view.today) || (athlete.since === view.today && !loggedToday);
        const start = (a: { programPublicId: string; lastDay: string | null }) =>
          a.programPublicId === programPublicId && a.lastDay === null;
        editFacts(profilePublicId, (f) => {
          const ending = f.assignments.find(start)?.assignmentId;
          if (removed) {
            return {
              ...f,
              assignments: f.assignments.filter((a) => a.assignmentId !== ending),
              weekdays: f.weekdays.filter((w) => w.assignmentId !== ending),
            };
          }
          // The assignment ends today; its weekday rows stay as they are, bounded by it, so a Put on
          // that undoes this Take off has its weekdays back (as the writer leaves them).
          // A repeat, with nothing left open to end, changes nothing (as the writer returns early).
          if (ending === undefined) return f;
          const assignments = f.assignments.map((a) =>
            a.assignmentId === ending ? { ...a, lastDay: view.today } : a,
          );
          const ranked = f.programs
            .filter((p) => p.order !== null)
            .sort((a, b) => a.order! - b.order!)
            .map((p) => p.programPublicId);
          endedPlaces.set(startKey, ranked.slice(0, Math.max(0, ranked.indexOf(programPublicId))));
          return rerank({ ...f, assignments }, view.today);
        });
        if (removed) {
          removedStarts.add(startKey);
          view.athletes = view.athletes.filter((a) => a !== athlete);
          const candidate = view.candidates.find((c) => c.profilePublicId === profilePublicId);
          if (candidate) {
            candidate.on = false;
            candidate.keeps = candidate.keeps.filter((kept) => kept !== view.name);
          }
          const entry = listed(programPublicId);
          if (entry) entry.athletes = entry.athletes.filter((name) => name !== athlete.name);
        } else {
          // They stay listed until the end of today, with today as their last day.
          athlete.lastDay = view.today;
        }
        changed();
        return { ok: true, lastDay: removed ? null : view.today };
      },

      async moveWorkout(input) {
        if (failed()) return no(PROGRAM_REFUSAL.retry);
        const parsed = moveWorkoutSchema.safeParse(input);
        if (!parsed.success) return no(PROGRAM_REFUSAL.invalid);
        const { profilePublicId } = parsed.data;
        const today = state.program?.today;
        if (!today) return no(PROGRAM_REFUSAL.not_found);
        const decided = moveOn(state.facts?.[profilePublicId], parsed.data, today);
        if (decided.wrote && decided.facts) {
          editFacts(profilePublicId, () => decided.facts!);
          changed();
        }
        return decided.result;
      },

      async changeDays(input) {
        if (failed()) return no(PROGRAM_REFUSAL.retry);
        const parsed = changeDaysSchema.safeParse(input);
        if (!parsed.success) return no(PROGRAM_REFUSAL.invalid);
        const { clientId, profilePublicId, programPublicId } = parsed.data;
        const facts = state.facts?.[profilePublicId];
        const today = state.program?.today;
        if (!facts || !today) return no(PROGRAM_REFUSAL.not_found);
        // The replay is the caller's (P57): only a Change days that wrote is recorded (RG46 (b)).
        // Scoped to the athlete and program its rows are stamped on: another's is not a replay.
        const key = `${profilePublicId}:${programPublicId}:${clientId}`;
        const replayed = changedDays.get(key);
        if (replayed) return replayed;
        const { result, write } = decideChangeDays(facts, programPublicId, parsed.data, today);
        if (write && result.ok) {
          changedDays.set(key, result);
          editFacts(profilePublicId, (f) => applyChangeDays(f, write));
          changed();
        }
        return result;
      },

      async copyStarter(input) {
        if (failed()) return no(PROGRAM_REFUSAL.retry);
        const result = copyStarter(input);
        const listedAlready = result.ok && listed(result.programPublicId);
        if (result.ok && !listedAlready) {
          state.programs.push({
            programPublicId: result.programPublicId,
            name: starterStandIn.name,
            athletes: [],
          });
          changed();
        }
        return result;
      },
    },
  };
}

/** What the setup screen's caller holds (P61), in the writer's words. */
export type FakeSetupState = {
  /** Already a member of a household: setup answers `existed: true`. */
  member: boolean;
  /** A create admission (`create`), or why there is none usable (`SetupRefusal`). */
  admission: 'create' | SetupRefusal;
  /** `clientId`s another household's setup used. */
  usedElsewhere?: readonly string[];
  /**
   * The page is older than the 13+ statement's wording: setup answers `statement_outdated`. A seeded
   * state, because the one listed version is the current one, so no parsed input can reach it.
   */
  statementOutdated?: true;
};

export type FakeSetup = { actions: SetupActions; failNext(): void };

/**
 * `SetupActions` over the caller's state (P61), answering `setupHousehold` by the table in
 * `setupResultSchema`'s docblock, in its order: the same `clientId` first (the identical first
 * result), a member (`existed: true`), a 13+ statement that is not the current one
 * (`statement_outdated`, whatever the admission is), another household's `clientId` (`not_found` with a create
 * admission, else `not_linked`, and the admission is left as it was), then the admission: a create
 * one makes the household, any other is its public word (`publicSetupRefusal`).
 */
export function createFakeSetupActions(seed: FakeSetupState): FakeSetup {
  const state = structuredClone(seed);
  const { failNext, failed } = failSwitch();
  const made = firstClientWins();
  return {
    failNext,
    actions: {
      async setupHousehold(input) {
        if (failed()) return { ok: false, reason: SETUP_PUBLIC_REFUSAL.retry };
        const parsed = setupHouseholdSchema.safeParse(input);
        if (!parsed.success) return { ok: false, reason: SETUP_PUBLIC_REFUSAL.invalid };
        const { clientId, audienceStatement } = parsed.data;
        if (made.of(clientId) === 'same') return { ok: true, existed: false };
        if (state.member) return { ok: true, existed: true };
        if (state.statementOutdated || !isCurrentAudienceStatement(audienceStatement)) {
          return { ok: false, reason: SETUP_PUBLIC_REFUSAL.statement_outdated };
        }
        if (state.usedElsewhere?.includes(clientId)) {
          const reason =
            state.admission === 'create'
              ? SETUP_PUBLIC_REFUSAL.not_found
              : SETUP_PUBLIC_REFUSAL.not_linked;
          return { ok: false, reason };
        }
        if (state.admission !== 'create') {
          return { ok: false, reason: publicSetupRefusal(state.admission) };
        }
        made.claim(clientId);
        state.member = true;
        state.admission = SETUP_REFUSAL.admission_used;
        return { ok: true, existed: false };
      },
    },
  };
}
