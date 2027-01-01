import { z } from 'zod';

import { supervisionSchema } from '../catalog/vocabulary';
import { isoDaySchema } from '../date';
import { keyBySelf } from '../enums';
import { DAY_FINAL, hiddenAtSchema } from '../hide';
import {
  movementLabelSchema,
  TRACKING_TYPE,
  type TrackingType,
  trackingTypeSchema,
} from '../movements';
import { ACTIVITIES } from '../history/words';
import { MAX_HOUSEHOLD_ATHLETES } from '../profiles';
import { SLOT_LABEL_MAX } from '../programming';
import { QUANTITY_SLOT } from '../quantity-slots';
import { MAX_SETS_PER_MOVEMENT } from '../strength-session';
import {
  type LengthUnit,
  MAX_REPS_PER_SET,
  QUANTITY_DECIMALS,
  quantityCeiling,
  type Unit,
  unitSchema,
} from '../units';
import {
  activityMinutesSchema,
  athleteLabelSchema,
  itemNoteSchema,
  lowerCaseUuidSchema,
  moveReasonSchema,
  nullableNoteSchema,
  prescribedQuantitiesSchema,
  prescribedTextSchema,
  quantityValueSchema,
  repsSchema,
  rowValuesSchema,
  setNumberSchema,
  shortTextSchema,
  slotLabelSchema,
  supersetGroupSchema,
  supersetSchema,
  TRACKING_TYPE_FIELDS,
  workoutNameSchema,
} from './pieces';
import { liveWorkoutRefSchema, occurrencesSchema, programRefSchema } from './program-shapes';
import { valueOriginsSchema } from './value-origins';

/**
 * The day page's shapes (FAM-1 plan §4): the day's workouts as the page shows them, and the row
 * writes. Lane C's screen and lane E's resolver and writers meet here.
 */

/**
 * Whether the athlete is on a program on the viewed day: `yes`; `not-this-day` (they are on one now
 * or start one later, but are not on one this day: "Not on a program on this day"); `never` (they
 * have no current program: "Not on a program.").
 *
 * ⚠️ **`never` does not mean they never had one.** An athlete taken off their last program reads
 * `never` from the next day, so the page's words for it say nothing about the past (maintainer,
 * orchestrator's chat, 2026-11-19: "Not on a program."; it read "Not on a program yet").
 *
 * **Today, `not-this-day` with `canGoForward` means they start a program tomorrow**: on today
 * `canGoForward` is exactly "on a program the next day". The page says "Starts on a program
 * tomorrow." for it (same answer). The plan cannot tell a later start day, so on any other day,
 * or with `canGoForward` false, the words stay "Not on a program on this day".
 * It reads `DayPlan.programs` and `currentPrograms`, which hold live programs only, so a hidden
 * program does not count: an athlete whose only program that day is hidden is not on one.
 */
export const ON_PROGRAM_STATES = ['yes', 'not-this-day', 'never'] as const;
export type OnProgram = (typeof ON_PROGRAM_STATES)[number];
export const onProgramSchema = z.enum(ON_PROGRAM_STATES);
export const ON_PROGRAM = keyBySelf(ON_PROGRAM_STATES);

/**
 * What gate 2 adds to each logged record on a day (spec § Delta 1, item 14). Optional, absent reads as
 * no. `addedLate`: added two to seven days after, as a forgotten set. `canCorrect`: this record can be
 * changed and deleted as the day was read; the write decides. `writable` keeps its meaning, a ✓.
 */
const RECORD_MARKS = {
  addedLate: z.literal(true).optional(),
  canCorrect: z.literal(true).optional(),
};
/** The notes on one item. Two when a prescription's own and its movement's meet (`itemKey`). */
const itemNotesSchema = z.array(itemNoteSchema).optional();

/** One row of an item: a set, or the single row of a Check, Count or Duration. */
const dayRowSchema = z
  .object({
    set: setNumberSchema,
    /**
     * PREVIOUS: what this athlete last logged for **the same item and the same set number**, on the
     * most recent day before this one that has such a row. It is the item's history, whichever
     * workout or program logged it, and it counts only rows logged in a program (rows with a
     * prescription), never old strength entries.
     *
     * **Tie-break:** when that day holds two such rows (one item in two workouts), the row logged
     * first (the earlier `created_at`, then the lower id).
     *
     * **"The same item" is the movement** (`itemPublicId`), not the prescription. So when one
     * workout holds a movement twice, both items show the same PREVIOUS for a set number. A known
     * limit: the fixtures key an item by its movement and cannot hold that case.
     *
     * `null` when there is none; always `null` on a day that is not writable (the page shows no
     * "last time" there); and always `null` on a row whose prescription was removed.
     */
    previous: rowValuesSchema.nullable(),
    /** `prescribedText` here is what the row was logged against, frozen (plan D7). */
    logged: z
      .object({
        entryPublicId: lowerCaseUuidSchema,
        values: rowValuesSchema,
        prescribedText: prescribedTextSchema,
        /**
         * How each number in `values` was derived (Beta 1 spec K4, K5). **Beside `values`, never
         * inside it**: `rowValuesSchema` is also the write input, and an origin is never taken from a
         * write. Absent: nothing stored for this row, or not produced yet. Read it with `originOf`,
         * which reads absence at any level as `unknown`.
         */
        origins: valueOriginsSchema.optional(),
        ...RECORD_MARKS,
      })
      .nullable(),
    /**
     * A set that was un-ticked, with what it held (Beta 1 spec K5, L5): only where `logged` is null,
     * on a writable day or one with `canAddForgotten`. It carries no entry id and no re-tick handle. On a
     * writable day a ✓ after a reload is a new ✓, which revives the entry (`rowWriteSchema`); on an older
     * one the handle is in the day's `deleted`. Absent on every other row.
     */
    unticked: z
      .object({ values: rowValuesSchema, origins: valueOriginsSchema.optional() })
      .optional(),
  })
  .refine((row) => row.logged === null || row.unticked === undefined, {
    message: 'A logged row carries no `unticked`.',
    path: ['unticked'],
  });

const dayItemSchema = z.object({
  /** `null`: a logged row whose prescription has since been removed. Such an item has no `notes`. */
  prescriptionPublicId: lowerCaseUuidSchema.nullable(),
  itemPublicId: lowerCaseUuidSchema,
  name: movementLabelSchema,
  trackingType: trackingTypeSchema,
  /**
   * The library's label for a movement to learn with a coach (contract change C32, plan D40).
   * **Present exactly when the item is a library movement whose library entry carries the label;
   * absent otherwise, never `null`.** A library movement is one no household owns: a household's
   * own item never carries a label, whatever its name. The label follows the movement, so an item
   * whose prescription was removed (logged rows only) carries what a live item of that movement
   * would. The day page shows it on the item's row from `SUPERVISION_LABELS`, as the picker does.
   */
  supervision: supervisionSchema.optional(),
  /**
   * For display. The numbers a screen works with are `target`. The live prescription's text where
   * the live item shows; **where only logged rows show, what the item's first-logged row was
   * logged against** (the earliest `created_at`, then the lower id). Each row carries its own in
   * `logged.prescribedText`.
   */
  prescribedText: prescribedTextSchema,
  /**
   * The prescribed numbers: what a row's empty fields show as placeholders, and what an empty ✓
   * logs (plan D13). `reps` is the prescription's reps when they are a whole number, else `null`
   * (the row then asks for reps). A quantity's `value: null` means "log in this unit, no target".
   * An item whose prescription was removed has none: `{ reps: null, quantities: [] }`.
   */
  target: z.object({ reps: repsSchema.nullable(), quantities: prescribedQuantitiesSchema }),
  /**
   * How many sets the prescription calls for: the rows 1..N a writable day always shows. A row
   * whose `set` is above it is an added set (an extra), so a screen can move the workout's
   * `progress.total` when one is ticked or un-ticked without a read (PERF-3 1b; maintainer,
   * 2026-11-29). **`null` for a one-row type** (it has exactly one row, never an extra) **and for an
   * item whose prescription was removed** (its rows are all logged and none is prescribed). The
   * resolver's own count (`setsOf` in `day-plan.ts`), never re-derived from `prescribedText`.
   */
  prescribedSets: z.number().int().min(1).max(MAX_SETS_PER_MOVEMENT).nullable(),
  notes: nullableNoteSchema,
  /** The unit the item logs in; `null` for a Check and for Reps. */
  unit: unitSchema.nullable(),
  superset: supersetSchema,
  /**
   * The rows the page shows, in set order. A writable day: every prescribed set, plus any logged
   * beyond them. A closed day, or a workout that left the week: the logged rows only. A future day:
   * none. **An added set is a row only while it is logged**: un-ticked, it is gone from the next
   * read, so the set numbers may have a gap. Prescribed 3 with set 5 logged is rows 1, 2, 3 and 5:
   * set 4 is not a row and is not in the workout's `progress.total`.
   */
  rows: z.array(dayRowSchema).max(MAX_SETS_PER_MOVEMENT),
  /** Where a new note on this item goes (`setItemNote`). Absent: no note can be left here. */
  itemKey: lowerCaseUuidSchema.optional(),
  /** What an adult left about this item that day. Not `notes`, which is the program's text. */
  itemNotes: itemNotesSchema,
});

/**
 * **An extra as a day lists it** (Beta 1 spec K9): one item logged on the day outside any program.
 * It carries the item's own display fields, `supervision` included, and what was logged. It has no
 * prescription, so no `target`, no `prescribedText` and no rows. `sets` and `amount` are both
 * `null` for a plain ✓, and both numbers otherwise (`SETS_WITH_AMOUNT`).
 *
 * **`amount` is one number per set, and `unit` is ITS unit, never the unit the item logs in**
 * (chunk 0 plan P7; the Beta 1 prototype's extra sheet). By the item's type:
 *
 * | Type          | `amount`                                        | `unit`              |
 * | ------------- | ----------------------------------------------- | ------------------- |
 * | `check`       | none: a plain ✓                                 | `null`              |
 * | `reps`        | reps, a whole number to `MAX_REPS_PER_SET`      | `null`              |
 * | `weight_reps` | reps, a whole number; the load is never `amount` | `null`              |
 * | `time_sets`   | seconds                                         | `sec`               |
 * | `distance`    | a distance                                      | the one sent with it |
 * | `duration`    | seconds, as one value: `sets` is 1              | `sec`               |
 * | `count`       | a whole count, as one value: `sets` is 1        | `count` |
 *
 * A load on a `weight_reps` extra is G1b's own field (K9's `weight?`), so `{ sets: 3, amount: 10 }`
 * always reads "3 × 10", never "10 lb". `duration` and `count` have no sets of their own, so an
 * extra of either is one value with `sets: 1` (sequencing thread, 2026-12-01: accepting both costs
 * less than a picker that filters by type for extras only). `amount` is above 0: the writer answers
 * `bad_value` for anything this table does not allow.
 */
const dayExtraFieldsSchema = dayItemSchema
  .pick({ itemPublicId: true, name: true, trackingType: true, supervision: true })
  .extend({
    entryPublicId: lowerCaseUuidSchema,
    sets: setNumberSchema.nullable(),
    amount: quantityValueSchema.positive().nullable(),
    unit: unitSchema.nullable(),
    canCorrect: RECORD_MARKS.canCorrect,
  });

/**
 * **An extra's sets and amount come together, or not at all**: both "this many sets of this much",
 * or neither, a plain ✓. One rule for what `addExtra` sends, what a day lists and what a write
 * answers (absent and `null` both read as "not given").
 */
export const SETS_WITH_AMOUNT = {
  check: (extra: { sets?: number | null; amount?: number | null }) =>
    (extra.sets == null) === (extra.amount == null),
  message: 'an extra has both sets and an amount, or neither',
};

/** A unit is an amount's, so it is never sent without one (`addExtraSchema`, and an extra's correction). */
export const UNIT_WITH_AMOUNT = {
  check: (extra: { amount?: number | null; unit?: LengthUnit }) =>
    extra.unit === undefined || extra.amount != null,
  message: 'a unit comes with an amount',
};

/**
 * **Whether an extra of this type takes this many sets of this amount, in this unit**:
 * `dayExtraSchema`'s table as one function, so the writer, the day fake and "Add an extra" cannot
 * answer differently. A sent `unit` exactly when the type takes one (`extraTakesUnit`). No amount on
 * a `check`; whole reps, 1 to `MAX_REPS_PER_SET`; a whole count; one value (`sets: 1`) for a
 * `duration` or a `count`; and a quantity within its unit's `quantityCeiling`, the bound a program
 * row's has (`fillRowValues`), in at most the `QUANTITY_DECIMALS` places the column keeps (a smaller
 * amount would be stored as 0). A unit with no ceiling refuses. `false` is the writer's `bad_value`.
 *
 * For an extra with both numbers. One with neither is a plain ✓, which every type takes. `sets`
 * within `MAX_SETS_PER_MOVEMENT` is `addExtraSchema`'s to check.
 */
export function extraAmountFits(
  type: TrackingType,
  sent: { sets: number; amount: number; unit?: LengthUnit },
): boolean {
  const { sets, amount } = sent;
  if (!(amount > 0) || (sent.unit !== undefined) !== extraTakesUnit(type)) return false;
  const unit = extraUnit(type, sent.unit);
  switch (type) {
    case TRACKING_TYPE.check:
      return false;
    case TRACKING_TYPE.reps:
    case TRACKING_TYPE.weight_reps:
      return Number.isInteger(amount) && amount <= MAX_REPS_PER_SET;
    case TRACKING_TYPE.time_sets:
    case TRACKING_TYPE.distance:
      return quantityFits(unit, amount);
    case TRACKING_TYPE.duration:
      return sets === 1 && quantityFits(unit, amount);
    case TRACKING_TYPE.count:
      return sets === 1 && Number.isInteger(amount) && quantityFits(unit, amount);
  }
}

/** Whether an extra of this type is sent with its amount's unit: one whose amount is a distance. */
export function extraTakesUnit(type: TrackingType): boolean {
  return TRACKING_TYPE_FIELDS[type].slot === QUANTITY_SLOT.distance;
}

/**
 * The unit an extra's amount is stored in (`dayExtraSchema`'s table). ⚠️ Never the item's own
 * (`movements.unit_default`): a distance is in the unit the person picked, and a count is a count.
 */
export function extraUnit(type: TrackingType, sent: LengthUnit | undefined): Unit | null {
  switch (type) {
    case TRACKING_TYPE.check:
    case TRACKING_TYPE.reps:
    case TRACKING_TYPE.weight_reps:
      return null;
    case TRACKING_TYPE.time_sets:
    case TRACKING_TYPE.duration:
      return 'sec';
    case TRACKING_TYPE.distance:
      return sent ?? null;
    case TRACKING_TYPE.count:
      return 'count';
  }
}

function quantityFits(unit: Unit | null, amount: number): boolean {
  const ceiling = unit === null ? undefined : quantityCeiling(unit);
  // ⚠️ `undefined` is "no ceiling known", which refuses.
  return (
    ceiling !== undefined &&
    amount <= ceiling &&
    Number(amount.toFixed(QUANTITY_DECIMALS)) === amount
  );
}

export const dayExtraSchema = dayExtraFieldsSchema.refine(SETS_WITH_AMOUNT.check, {
  message: SETS_WITH_AMOUNT.message,
});
export type DayExtra = z.infer<typeof dayExtraSchema>;

/**
 * **One move of a workout, as a day lists it** (spec K6, K14; chunk 0 plan P28): the occurrence's
 * active move. `firstDueDay` is the day the occurrence was first due, which with the athlete and the
 * workout names it (K14); `fromDay` is the day this move took it from, and `toDay` the day it is on
 * now. A chained move (D → T1 → T2) lists one move, `fromDay` T1 and `toDay` T2. `reason` is there
 * when the person gave one. **Who moved it is never shown** (spec § Delta 2), so no key says.
 *
 * **`canMoveBack` is advisory, a fact of the read it came in:** present, and `true`, where Move back
 * would be accepted as the day was read (`canMoveBack` in `./schedule-rules` works it out), absent otherwise.
 * The write decides, with a refusal every screen handles. **The toast after a move** offers a plain
 * Move back to the receipt's `fromDay`, decided from the receipt and the constants (never a past
 * day); **a move home's Move back (when `fromDay` is the first due day) only from this flag on the
 * re-read**, because whether the workout is still regularly due at home is a fact only the server
 * has (P28). **The flag is the active move's,** so the toast reads it only when the re-read's move
 * has the request's `firstDueDay` and the receipt's `fromDay` and `toDay`: a replayed D → T1 whose
 * occurrence has since moved on to T2 re-reads T1 → T2, whose flag offers a return to T1, not D, and
 * another occurrence of the workout can carry the same two days. Where nothing was re-read, or the
 * move does not match, no move home is offered. **A receipt whose `fromDay` equals its `toDay`** (a
 * move to the day it was already on) offers no Move back at all.
 */
const dayMoveSchema = z.object({
  fromDay: isoDaySchema,
  toDay: isoDaySchema,
  firstDueDay: isoDaySchema,
  reason: moveReasonSchema.optional(),
  canMoveBack: z.literal(true).optional(),
});

const dayWorkoutSchema = z.object({
  /**
   * **An id here is one the household can use now.** `programPublicId` is non-null only for a
   * live program; `workoutPublicId` only for a live workout of a live program. Once the program or
   * the workout is hidden or purged its id is `null` and the frozen `name` remains (contract change
   * C21). A hidden workout under a live program keeps `programPublicId`. For a scheduled workout
   * the program is always one of `DayPlan.programs`.
   *
   * **A logged workout that is no longer live** (its program or the workout itself hidden or
   * purged) shares two things with one that left the week, `scheduled: false` and `label: null`,
   * and goes further: `description: null`, every item built as a removed item is
   * (`prescriptionPublicId: null`, from its entries alone), and `progress` 0 of 0. A workout that
   * merely left the week is still live: it keeps its description, its live items and its count.
   * So nothing of a hidden program's own text reappears. Hiding is reversible and the plan is a
   * read: un-hide the program and the ids are back.
   *
   * **Liveness decides this, never the assignment** (contract change C24). A live workout of a
   * live program that was logged on a day no live assignment covers any more (the athlete's start
   * was removed after a row was hidden, and the row then came back) is shown as one that left the
   * week: both ids non-null, its description, live items and count kept, logged rows only. Its
   * program is not in `DayPlan.programs` for that day, and the screen names none. `onProgram`
   * still says what the assignments say: if that was the athlete's only program that day, they
   * are not on a program, and the logged workout shows beneath that line.
   */
  programPublicId: lowerCaseUuidSchema.nullable(),
  workoutPublicId: lowerCaseUuidSchema.nullable(),
  /**
   * The heading of the workout's slot on the week, or `null` when the slot has none. **`null` for
   * a workout that left the week**: the label was the slot's, and the slot is gone _(maintainer,
   * 2026-11-17)_. `null` too for any workout that is not scheduled: one no longer live, and one
   * on a program the athlete is not on that day (its slot is not theirs). A scheduled workout on
   * a closed day shows its slot's label as it is now.
   */
  label: slotLabelSchema,
  /**
   * The workout's live name where the live workout shows (a scheduled workout on a writable or a
   * future day). **Where only logged rows show (a closed day, a workout that left the week), the
   * session's frozen name** (`sessions.workout_name`, plan D7: the page and the export agree),
   * so a later rename does not rewrite an old day.
   */
  name: workoutNameSchema,
  /** The live workout's description; `null` when it has none, or when the workout is no longer live. */
  description: nullableNoteSchema,
  /**
   * `false`: logged on this day, but no longer on the week, or no longer live (a hidden workout is
   * never scheduled, even while its slot is still on the week), or on a program the athlete is
   * not on that day. It shows its logged rows only.
   */
  scheduled: z.boolean(),
  /**
   * "6 of 10": `done` is the logged rows, `total` the prescribed rows plus any logged beyond them,
   * over the workout's live items. It counts the whole workout even where `items` shows only what
   * was logged, so a closed day can still say how much of the workout was done. Rows logged against
   * a removed prescription are in neither number.
   * **A workout that is no longer live has no live items, so it is 0 of 0** (C21).
   */
  progress: z.object({ done: z.number().int().min(0), total: z.number().int().min(0) }),
  /**
   * In the workout's order, then any item whose prescription was removed. **Where only logged rows
   * show (a closed day, a workout that left the week), an item with no logged row is absent.**
   *
   * **Removed items: one per removed prescription**, in the order their first row was logged. Rows
   * whose prescription has been purged (no id left to group by) group by movement. Each is built
   * from its entries alone (plan D7): the frozen name and prescribed text of its lowest-numbered
   * set's entry (the first logged, if two share a number), no target, no notes, no superset, no
   * PREVIOUS. **It is its own item even when the workout holds the same movement again**: the rows
   * belong to the prescription they were logged against, never to a later one of that movement.
   * (The fixtures key an item by its movement, so they cannot hold that case; the day resolver's
   * own proof does.) Its `unit` is the unit its entries were stored in, and `null` when its
   * type has no quantity (a Check, Reps): decided by the type, since a Count may log in `count`.
   */
  items: z.array(dayItemSchema),
  /** A superset's rest, keyed by its `group`. Only for a group that has an item in `items`. */
  restAfter: z.record(supersetGroupSchema, shortTextSchema(SLOT_LABEL_MAX)),
  /**
   * **Set when this workout was moved onto this day** (spec K6; chunk 0 plan P28): the move that
   * brought it, whose `toDay` is this day. Absent on a workout that is here by the week. **When the
   * workout is due here by the week and a moved occurrence of it lands here too, the day lists it
   * once,** and that one entry is the moved occurrence, with `moved` set. Only a live workout of a
   * live program carries it. Produced since chunk 2w 2w5; still optional (chunk 0 plan P2).
   *
   * **An occurrence's `firstDueDay`** (K14, what `moveWorkoutSchema` names it by) is `moved.firstDueDay`
   * here, and **the day itself for a workout with no `moved`**: an unmoved workout is on its first due day.
   */
  moved: dayMoveSchema.optional(),
  /** This day's recorded workout, once it has a live set: what a note is left on. Absent before. */
  sessionPublicId: lowerCaseUuidSchema.optional(),
});

/** One movement's sets in training outside a program. Its sets are entries with no prescription. */
const dayUnplannedItemSchema = dayItemSchema
  .pick({
    itemPublicId: true,
    name: true,
    trackingType: true,
    supervision: true,
    unit: true,
    itemKey: true,
    itemNotes: true,
  })
  .extend({
    sets: z
      .array(
        z.object({
          entryPublicId: lowerCaseUuidSchema,
          set: setNumberSchema,
          values: rowValuesSchema,
          canCorrect: RECORD_MARKS.canCorrect,
        }),
      )
      .max(MAX_SETS_PER_MOVEMENT),
  })
  // An item whose sets were all deleted is listed while it has a note, or nobody could remove the note.
  .refine((item) => item.sets.length > 0 || (item.itemNotes?.length ?? 0) > 0, {
    message: 'an unplanned item has a set or a note',
  });

/** One activity on a day. `minutes: null` is "not timed", never zero. */
const dayActivitySchema = z.object({
  entryPublicId: lowerCaseUuidSchema,
  activity: z.enum(ACTIVITIES),
  minutes: activityMinutesSchema.nullable(),
  canCorrect: RECORD_MARKS.canCorrect,
});

/**
 * A deleted record that keeps its place on the day until it is erased, for every adult: what it was and
 * what Put back sends (`restoreHiddenSchema`). **No value and not who.** `canRestore` is `false` once its
 * 30 days are over ("Being erased").
 */
const deletedOnDay = {
  entryPublicId: lowerCaseUuidSchema,
  hiddenAt: hiddenAtSchema,
  canRestore: z.boolean(),
};
const dayDeletedSchema = z.discriminatedUnion('kind', [
  z.object({
    ...deletedOnDay,
    kind: z.literal('set'),
    sessionPublicId: lowerCaseUuidSchema.nullable(),
    /** `null` for a set outside a program, or whose prescription is gone. */
    prescriptionPublicId: lowerCaseUuidSchema.nullable(),
    itemPublicId: lowerCaseUuidSchema,
    name: movementLabelSchema,
    /** As it was logged: the only heading left when every set of the workout is deleted. */
    workoutName: workoutNameSchema.nullable(),
    set: setNumberSchema.nullable(),
    /**
     * Un-ticked, not deleted. On a `writable` day only the row's own `unticked` says so, and this list
     * leaves the set out.
     */
    unticked: z.literal(true).optional(),
  }),
  z.object({
    ...deletedOnDay,
    kind: z.literal('extra'),
    itemPublicId: lowerCaseUuidSchema,
    name: movementLabelSchema,
  }),
  z.object({ ...deletedOnDay, kind: z.literal('activity'), activity: z.enum(ACTIVITIES) }),
]);

/**
 * One athlete's day: day resolver + DAL → the day screen.
 *
 * `workouts` is in the page's order: the day's programs in `programs`' order (the athlete's own;
 * a program since left comes last), then each program's week order (plan D8; a label never
 * sorts): its regularly due workouts in that weekday's slot order, then the ones moved in, by
 * first due day and then the program's `workouts` order (chunk 0 plan P42, as `occurrencesSchema`
 * orders them); then any workout that left the week, those in the order their first row that day was
 * logged, whichever program they are in. **On a closed day a workout
 * with no logged row is absent**; a writable or future day lists every scheduled workout.
 * Bodyweight, Life and the "Day cleared" banner are not here: they are lane S's own sections,
 * composed beside the day screen.
 */
export const dayPlanSchema = z.object({
  profilePublicId: lowerCaseUuidSchema,
  day: isoDaySchema,
  /**
   * The athlete's today, so the screen can say Today, Yesterday or Tomorrow. The DAL works it out
   * and hands it to the day resolver, which returns it here.
   */
  today: isoDaySchema,
  /**
   * `writable` is today or yesterday only (`inWritableWindow(day, today)`); a future day never is
   * (plan D32). **An archived athlete's day is never writable**: the row writer refuses them, so
   * their today reads like a closed day, with only what was logged _(maintainer, 2026-11-17)_. So
   * `writable` is true exactly where the row writer would accept a ✓ for this athlete and day.
   * The rule is `dayOpenFor(athlete, day, today)` (`../day.ts`, C34); the resolver and the row
   * writer switch to it in lane E's PR.
   * A future day is the same for an archived athlete as for anyone: read-only, showing what is
   * coming. **The plan does not say the athlete is archived**: the page knows it from the profile
   * and says it once, in its own notice.
   *
   * **The day resolver sets `writable`, `future` and `canGoForward`** from the `today` it is
   * given, so one proof against the fixtures covers all three (contract change C17). The DAL adds
   * only `athletes`.
   */
  writable: z.boolean(),
  future: z.boolean(),
  /**
   * The household's athletes who are not archived, for the switcher: the list the picker shows.
   * An archived athlete is not in it, on their own day either. Added by the DAL, not the day
   * resolver.
   */
  athletes: z
    .array(z.object({ profilePublicId: lowerCaseUuidSchema, name: athleteLabelSchema }))
    .max(MAX_HOUSEHOLD_ATHLETES),
  onProgram: onProgramSchema,
  /** Look-ahead goes forward only while the athlete is on a program the next day. */
  canGoForward: z.boolean(),
  /**
   * The athlete's CURRENT programs, in their own order: every program they are on now or start
   * later, whatever the viewed day. This is the list the Program order dialog shows and
   * `ProgramOrder` must be a permutation of.
   */
  /**
   * `endsToday` (contract change C37) is present, and `true`, exactly on a program whose last day
   * is today: the athlete has started it and comes off it after today. Those are the ones ADR 0007
   * Amendment 5 sorts after every program that stays, so they are last here. Absent on a program
   * that stays, one that starts later included. The Reorder dialog lists such a program with no
   * arrows, since no order can move it up. `programsByStay` splits the list on it.
   *
   * The day's read ranks a row "has an end and has started"; that is the same set, because Take
   * off is the only writer of an end and it ends on today.
   */
  currentPrograms: z.array(programRefSchema.extend({ endsToday: z.literal(true).optional() })),
  /**
   * Live programs only, here and in `currentPrograms`: a hidden program is in neither (C21).
   *
   * The programs the athlete is on THIS day, in the order the page lists them. `order` is the
   * program's index in `currentPrograms`; `null` for a program they have since come off, which
   * sorts after the current ones. Programs since left keep their own order among themselves
   * (their assignment's `idx`, then its id). **Current is a property of the program**: one the
   * athlete came off and is on again has its `order` on a day of the earlier stretch too.
   */
  programs: z.array(programRefSchema.extend({ order: z.number().int().min(0).nullable() })),
  workouts: z.array(dayWorkoutSchema).refine(
    // With no live set the workout's record is deleted, and its notes leave every screen with it (LT7).
    (workouts) =>
      workouts.every(
        ({ sessionPublicId, items }) =>
          items.every((item) => (item.itemNotes?.length ?? 0) === 0) ||
          (sessionPublicId !== undefined &&
            items.some((item) => item.rows.some((row) => row.logged !== null))),
      ),
    'a note is on a workout with a live set',
  ),
  /**
   * The extras logged on this day (K9), in the order they were logged. Produced since chunk 2w
   * 2w8; still optional (chunk 0 plan P2): absent reads as none, so the FAM-1 fixtures keep
   * parsing. A removed extra is not listed.
   */
  extras: z.array(dayExtraSchema).optional(),
  /**
   * **The workouts moved away from this day, their home** (spec P4's "Moved to …"; chunk 0 plan
   * P28): each occurrence first due here whose active move took it elsewhere, with that move, in
   * the order `workouts` would list them. It is listed on its home day only, so a chained move (D →
   * T1 → T2) reads "Moved to T2" on D, and T1 lists nothing. **A moved-away workout is not in
   * `workouts`,** so the shipped screens neither render nor count it. **Only a live workout of a
   * live program is listed**, which is why its ids are never `null` (C21). **Optional until chunk 2w
   * produces it** (chunk 0 plan P2): absent reads as none.
   */
  movedAway: z.array(dayMoveSchema.extend(liveWorkoutRefSchema.shape)).optional(),
  /**
   * **The athlete's occurrences, as Move day lists them, as of `today`** (chunk 0 plan P43): the list Move day and
   * the missed-workout sheet read, the program view's own. **Set on every day a card can open Move
   * day** (yesterday, today and the days up to `MOVE_AHEAD_DAYS` ahead), always the list as of
   * `today` whichever of those days is read, and **absent on every other day**. Absent also means
   * not computed (before chunk 2w); `[]` means none. The sheet reads the entries with `onDay`
   * before today, most recent first; Move day reads the athlete's entries of its program for its
   * list, and all of them for the destination rows (with the two gaps `occurrencesSchema` states).
   */
  occurrences: occurrencesSchema.optional(),
  /** Strength logged outside any program that day, one for each recorded workout (gate 2, S3). */
  unplanned: z
    .array(
      z.object({
        sessionPublicId: lowerCaseUuidSchema,
        // With no live set the workout is deleted, and its notes leave every screen with it (LT7).
        items: z
          .array(dayUnplannedItemSchema)
          .refine(
            (items) => items.some((item) => item.sets.length > 0),
            'a workout has a live set',
          ),
      }),
    )
    .optional(),
  /** Practices, walks and the rest, in the order they were logged (gate 2, S3). */
  activities: z.array(dayActivitySchema).optional(),
  /**
   * Records deleted one at a time and not yet erased (gate 2, S3). A cleared day's are not here: they are
   * its one line, with Restore all. Nor are weigh-ins, whose section is not in this plan.
   */
  deleted: z.array(dayDeletedSchema).optional(),
  /**
   * `true` on a day two to seven days back where a forgotten set can be added (`addForgottenSets`) as
   * the day was read; the write decides. Never on a `writable` day, which has the ✓.
   */
  canAddForgotten: z.literal(true).optional(),
});
export type DayPlan = z.infer<typeof dayPlanSchema>;

/**
 * **A day that shows only what was logged**: not writable, and not a future day. That is a day
 * before yesterday, and an archived athlete's today or yesterday (contract change C23).
 *
 * On such a day a workout nobody logged is absent from `workouts`, an item with no logged row is
 * absent from its workout, and PREVIOUS is `null`. A future day is not one: it shows what is
 * coming, with no rows. Nor is a day where a forgotten set can be added: it shows what is missing. One function, so the fixture builder, the day resolver and the day screen
 * (its "No workouts logged on <day>." line) ask the same question the same way.
 */
export function showsOnlyLogged(
  day: Pick<DayPlan, 'writable' | 'future' | 'canAddForgotten'>,
): boolean {
  return !day.writable && !day.future && day.canAddForgotten !== true;
}

/**
 * **A day's current programs, split by whether they stay**: `ending` holds each program whose last
 * day is today (`endsToday: true`, contract change C37), `staying` every other one, a program that
 * starts later included. Each list keeps the order it was given.
 *
 * `[...staying, ...ending]` is the order `DayPlan.currentPrograms` is in (ADR 0007 Amendment 5), so
 * for a list read from a plan it gives the list back. The Program order dialog lists `staying`
 * with arrows and `ending` below them with none; a reorder puts `ending` last whatever was asked.
 * One function, so the fixture builder, the fake and the day screen split the list the same way.
 *
 * It takes any list whose members may carry `endsToday`, and hands back the members' own type.
 */
export function programsByStay<Program extends { readonly endsToday?: boolean }>(
  programs: readonly Program[],
): { staying: Program[]; ending: Program[] } {
  return {
    staying: programs.filter((program) => program.endsToday !== true),
    ending: programs.filter((program) => program.endsToday === true),
  };
}

/**
 * The parts of a day, by name: one of `DayPlan.workouts`, one of its `items`, one of an item's
 * `rows`. Derived from the schemas above, so they are `DayPlan['workouts'][number]` and so on;
 * import these rather than re-deriving them.
 */
export type DayWorkout = z.infer<typeof dayWorkoutSchema>;
export type DayItem = z.infer<typeof dayItemSchema>;
export type DayRow = z.infer<typeof dayRowSchema>;

/**
 * ✓ on a row. **`clientId` is one ✓ attempt**: a retry reuses it; a ✓ after an un-tick mints a new
 * one, because the old one answers `own_hidden` while its entry is hidden.
 *
 * **`values` holds what was typed. An absent `reps`, or a slot with no quantity, is the writer's to
 * fill** (plan D13). In G1a, in L2's order (spec § Delta 1): reps from the nearest earlier logged
 * set, origin `copied`, unless it equals what the field would show
 * anyway (then the base below) or that set is marked never-copy (then the rest of the list); else
 * the prescription's, `prescribed`. The writer answers `bad_value` for a number left out where no
 * source has one. G1a copies no quantity; G1b's weights follow the rest of L2's list (G1b's Delta). The rule is `rowCopy` and
 * `fillRowWithOrigins` (`value-origins.ts`), the one place it lives (spec § Delta 7, decision 3),
 * and the live writer and the preview's fake both follow it. So an empty ✓ on a prescribed row sends `{ quantities: [] }`,
 * and the result's `values` says what was written. A ✓ on a row that carries `unticked` sends the
 * held numbers: one sent unchanged keeps its held origin (L5), a changed one is `typed`, and one
 * left out is filled as above, never from the held row. ⚠️ A held quantity in a unit the item no
 * longer has (the prescription's unit changed after the un-tick) is NOT sent: the writer refuses a
 * unit other than the item's (`bad_value`), so that ✓ leaves the quantity out and takes the
 * prescription's, in the item's unit, origin `prescribed`, as a new ✓ would (spec § Delta 7,
 * decision 2).
 *
 * **`set` is any set number (`setNumberSchema`) that has no logged row: a prescribed set, or an
 * added one.** The writer does not require an added set to be the next number. The screen numbers
 * an added set one past the highest it SHOWS, and it keeps an un-ticked row for the page visit, so
 * its numbers can run ahead of the rows the read lists; refusing those would refuse a valid ✓. A
 * set whose row is logged answers `slot_taken`. Only a type with set rows (`hasSetRows`) has a set
 * past 1: on any other type that is `bad_value`.
 *
 * 🔴 **A slot holds at most one entry** (plan D35; a slot is one athlete, day, prescription and
 * set). Program rows only: bodyweight and practice are single values with their own writers,
 * and a re-entry there is a new row. A ✓ under a NEW `clientId`, on a set with no logged row
 * whose entry the athlete un-ticked (or that Clear day hid), does not add a second entry: the
 * writer brings that entry back and
 * writes this ✓ on it, in one transaction, and answers with ITS `entryPublicId`. **The entry is
 * then exactly what a new ✓ would have made, but for its id**: this ✓'s numbers, filled from the
 * prescription as for any ✓, and the prescription's text as it reads now (`prescribedText` is
 * frozen again at the revive, since the prescription may have been edited since the first ✓). A ✓
 * that is refused (`closed_day`, `not_scheduled`, `program_changed`, `bad_value`) leaves the hidden
 * entry hidden and untouched.
 *
 * **What a replay does, by which `clientId` it carries.** The entry stores one `clientId`, and a
 * revive replaces it with the reviving ✓'s.
 * - The entry's CURRENT `clientId`, after the checks before the replay lookup (the open day; the held
 *   entry's own workout, prescription and set, else `not_found`): `own_hidden` while it is hidden. While it is live, a
 *   retry answers as the first call did unless the row was amended since (a nullable
 *   flag `entries.amended`, set TRUE by every accepted amend, cleared by the revive), when it answers
 *   `{ ok: true, applied: false }` with the row as stored (spec § Delta 7, decision 1). It never
 *   revives.
 * - A `clientId` a revive replaced is not remembered anywhere. Replayed while the set is logged it
 *   is a ✓ on a logged set (`slot_taken`). ⚠️ Replayed after the set has been un-ticked AGAIN it
 *   cannot be told from a new ✓, and revives the entry with that old attempt's numbers. This is a
 *   known and accepted limit (plan D35): the day screen never re-sends an attempt after a later
 *   action on its row and there is no offline queue; a transport that can replay old attempts
 *   must first keep the replaced ids.
 */
export const rowWriteSchema = z.object({
  clientId: lowerCaseUuidSchema,
  profilePublicId: lowerCaseUuidSchema,
  day: isoDaySchema,
  workoutPublicId: lowerCaseUuidSchema,
  prescriptionPublicId: lowerCaseUuidSchema,
  set: setNumberSchema,
  values: rowValuesSchema,
});
export type RowWrite = z.infer<typeof rowWriteSchema>;

/**
 * Un-tick: hides the entry, and answers with its `hiddenAt` token. `day` is the entry's day; the
 * writer holds it to the writable window, so a crafted request for an older or a future day answers
 * `closed_day`, and one naming an entry that is not this athlete's on that day answers `not_found`.
 */
export const rowUntickSchema = z.object({
  profilePublicId: lowerCaseUuidSchema,
  day: isoDaySchema,
  entryPublicId: lowerCaseUuidSchema,
});
export type RowUntick = z.infer<typeof rowUntickSchema>;

/**
 * Re-tick in the same page visit: restores the entry hidden under this token, with the numbers it
 * had. Bounded as un-tick is. An entry that is already live again (a new ✓ on its set brought it
 * back, `rowWriteSchema`) answers with the entry as it is now; `slot_taken` is for a set that
 * another entry holds.
 */
export const rowRetickSchema = z.object({
  profilePublicId: lowerCaseUuidSchema,
  day: isoDaySchema,
  entryPublicId: lowerCaseUuidSchema,
  hiddenAt: hiddenAtSchema,
});
export type RowRetick = z.infer<typeof rowRetickSchema>;

/**
 * Change a logged row's numbers in place. The writable window is taken from the entry's own day.
 *
 * **`values` holds every number the row's tracking type has** (`TRACKING_TYPE_FIELDS`): the reps
 * where the type has reps, and the one quantity in the type's slot, **in the unit the row was
 * logged in** (`loggedRowUnit`; contract change C28). That is the unit the item logs in unless the
 * prescription's unit was edited after the row was logged: a row logged in lb is changed in lb,
 * and a number in the item's new unit answers `bad_value`.
 * Unlike `RowWrite`, nothing is filled in from the prescription: a field left out is a blank, and a
 * blank answers `bad_value` and keeps the number that is there (plan §8, "Change keeps the old
 * number if the new one is blank or not a number").
 *
 * ⚠️ **The writer enforces this, not the schema.** Which fields are required depends on the item's
 * tracking type, and this input names an entry, not an item: only the writer, which reads the
 * entry, knows the type. The schema checks that each number given is a number in range.
 *
 * **`seenValues` is the row as the screen showed it when this was sent** (Undo included): every
 * number the read returned for the row, exactly as read. When the stored row is neither that nor
 * `values` already, someone else changed it: nothing is written, and the answer is `applied: false`
 * with the row as stored. A guard only: never stored and never logged. Optional for good, as a page
 * loaded before it shipped sends none and its Change is written as it always was, and the sync route
 * sends none (ADR 0010, § Delta 2026-12-30).
 */
export const rowAmendSchema = z.object({
  profilePublicId: lowerCaseUuidSchema,
  entryPublicId: lowerCaseUuidSchema,
  values: rowValuesSchema,
  seenValues: rowValuesSchema.optional(),
});
export type RowAmend = z.infer<typeof rowAmendSchema>;

/**
 * Why a row write did not happen. Typed, never thrown. `limit_reached` is `addExtra`'s and
 * `restoreExtra`'s alone: the day already has `MAX_DAY_EXTRAS`.
 */
export const ROW_REFUSALS = [
  'program_changed',
  'not_scheduled',
  'closed_day',
  'bad_value',
  'slot_taken',
  'own_hidden',
  'limit_reached',
  'not_found',
  'retry',
] as const;
export type RowRefusal = (typeof ROW_REFUSALS)[number];
export const rowRefusalSchema = z.enum(ROW_REFUSALS);
export const ROW_REFUSAL = keyBySelf(ROW_REFUSALS);

/**
 * What every row write resolves to. `values` is the row as it is now stored, with the prescription's
 * numbers filled in where the write left them out. `hiddenAt` is set by an un-tick.
 *
 * **`applied: false`: the answer is the row as stored, not this write's effect** (ADR 0010 §5, which
 * this follows; chunk 0 plan P11). A losing write (a Change whose `seenValues` are out of date), and a replay of a ✓ whose row has since been
 * amended, answer it, with `values` as the row is stored now: that is ADR 0010's `current`, so no
 * second key holds the same row. **A replay of a ✓ whose row is not amended since answers the
 * identical original success, with no `applied`** ("amended" is the act, not a value comparison), so a lost response's retry gets exactly the first answer.
 * Never `true`: present and false, or absent, as `endsToday` is present and true.
 */
export const rowResultSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    entryPublicId: lowerCaseUuidSchema,
    values: rowValuesSchema,
    hiddenAt: hiddenAtSchema.optional(),
    applied: z.literal(false).optional(),
    ...DAY_FINAL,
  }),
  z.object({ ok: z.literal(false), reason: rowRefusalSchema }),
]);
export type RowResult = z.infer<typeof rowResultSchema>;
