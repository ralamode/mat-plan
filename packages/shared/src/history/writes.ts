import { z } from 'zod';

import { isoDaySchema } from '../date';
import { DAY_FINAL, hiddenAtSchema } from '../hide';
import { TRANSPORT_REFUSALS } from '../program/actions';
import { SETS_WITH_AMOUNT, UNIT_WITH_AMOUNT } from '../program/day-shapes';
import {
  activityMinutesSchema,
  lowerCaseUuidSchema,
  noteWordsSchema,
  quantityValueSchema,
  rowValuesSchema,
  setNumberSchema,
  workoutNameSchema,
} from '../program/pieces';
import { resultOf } from '../result-of';
import { LENGTH_UNITS } from '../units';
import { ACTIVITIES, activityMinutesFit, FORGOTTEN_SETS_MAX, HISTORY_REFUSAL } from './words';

/**
 * **What is logged late or outside a program, the corrections, and an item's note** (Beta 1 gate 2, F0
 * group 2). `@mat-plan/shared/history/writes`, never the root barrel. Shapes only: no writer yet.
 *
 * Deleting and restoring keep their inputs, `hideEntriesSchema` and `restoreHiddenSchema` (`../hide`),
 * for every kind of record and any day. Their results are here.
 */

/*
 * What a late repeat answers, the same `clientId` arriving again after something else changed what it
 * wrote. It is recognized before the day, the workout or the version is judged, so a repeat of a save
 * that worked never answers `closed_day`, `not_started` or `started`. It is a repeat only when the
 * record it made is this athlete's, on this day: any other answers `not_found` (ADR 0006).
 *
 * - `logUnplannedSet`, `logActivity`, and each set of `addForgottenSets` (its id is on the record it
 *   made). Unchanged since: the first answer again. Corrected since (`entries.amended`): what is stored
 *   now, with `applied: false`. Deleted since: `own_hidden`, as a ✓ has it, and it stays deleted. Once
 *   the record is erased its id is free, and the day's window answers `closed_day`.
 * - `setItemNote` (its id is kept beside the note until the next save), sent with the same words: `ok`
 *   while the note is still the one that save wrote, even if the workout's sets were deleted since. Changed since: `stale`.
 *   The same id with other words is a new save.
 * - A note's FIRST save (`seenVersion: null`), repeated after someone removed that note: `stale`, and
 *   nothing is written (ADR 0010). ⚠️ The version cannot show this: no note was seen and none is there.
 *   S5 keeps a mark to know it by, the id of the save that made the note (spec § Delta 4, item 5).
 * - `removeItemNote`, and the amends (known by state): already so answers the same success.
 */

const { bad_value, not_found, retry, closed_day, own_hidden } = HISTORY_REFUSAL;
const APPLIED = { applied: z.literal(false).optional() };
const COMMON = [bad_value, not_found, retry] as const;
TRANSPORT_REFUSALS satisfies Record<string, (typeof COMMON)[number]>;

const athleteWrite = { clientId: lowerCaseUuidSchema, profilePublicId: lowerCaseUuidSchema };

/**
 * One set of `addForgottenSets`. `values` as a ✓ has it: a number left out is filled, and where
 * nothing can fill it the set answers `bad_value` and asks for the number.
 */
const forgottenSetSchema = z.strictObject({
  clientId: lowerCaseUuidSchema,
  prescriptionPublicId: lowerCaseUuidSchema,
  set: setNumberSchema,
  values: rowValuesSchema,
});

/**
 * Sets done two to seven days ago and not logged. **The `clientId` is each set's, not the call's.**
 * On a day that offers two versions of the workout, `workoutPublicId` names both: the day each was first
 * due tells them apart, and F0's programs shapes add that key here and to the ✓ alike.
 */
export const addForgottenSetsSchema = z.strictObject({
  profilePublicId: lowerCaseUuidSchema,
  day: isoDaySchema,
  workoutPublicId: lowerCaseUuidSchema,
  sets: z
    .array(forgottenSetSchema)
    .min(1)
    .max(FORGOTTEN_SETS_MAX)
    .refine((sets) => new Set(sets.map((set) => set.clientId)).size === sets.length, {
      message: 'each set has its own clientId',
    }),
});
export type AddForgottenSets = z.infer<typeof addForgottenSetsSchema>;

/** One set's own answer. Every rule about the day is here, so a repeat beside a new set keeps its own. */
export const forgottenSetResultSchema = resultOf(
  { entryPublicId: lowerCaseUuidSchema, values: rowValuesSchema, ...APPLIED },
  [
    bad_value,
    not_found,
    closed_day,
    own_hidden,
    HISTORY_REFUSAL.slot_taken,
    HISTORY_REFUSAL.not_started,
    HISTORY_REFUSAL.started,
  ],
  {},
);
export type ForgottenSetResult = z.infer<typeof forgottenSetResultSchema>;

/**
 * One answer for each set, in the order they were sent. One bad set never loses the others. A refusal of
 * the whole call saved nothing. No `dayFinal`: this window shuts before its day can be final.
 */
export const addForgottenSetsResultSchema = resultOf(
  { sets: z.array(forgottenSetResultSchema).min(1).max(FORGOTTEN_SETS_MAX) },
  COMMON,
  {},
);
export type AddForgottenSetsResult = z.infer<typeof addForgottenSetsResultSchema>;

/**
 * One set outside any program, today or yesterday. The first makes the workout. It is named by the
 * phone's own `sessionClientId` until an answer brings its public id, then by either: exactly one is sent.
 */
export const logUnplannedSetSchema = z
  .strictObject({
    ...athleteWrite,
    day: isoDaySchema,
    sessionClientId: lowerCaseUuidSchema.optional(),
    sessionPublicId: lowerCaseUuidSchema.optional(),
    itemPublicId: lowerCaseUuidSchema,
    values: rowValuesSchema,
  })
  .refine((set) => (set.sessionClientId === undefined) !== (set.sessionPublicId === undefined), {
    message: 'a set names its workout one way',
  });
export type LogUnplannedSet = z.infer<typeof logUnplannedSetSchema>;
export const logUnplannedSetResultSchema = resultOf(
  {
    entryPublicId: lowerCaseUuidSchema,
    sessionPublicId: lowerCaseUuidSchema,
    set: setNumberSchema,
    values: rowValuesSchema,
    ...APPLIED,
  },
  [...COMMON, closed_day, own_hidden, HISTORY_REFUSAL.limit_reached],
  {},
);
export type LogUnplannedSetResult = z.infer<typeof logUnplannedSetResultSchema>;

/**
 * One activity, today or yesterday. `minutes` is always sent: `null` says nobody timed it, and never
 * deletes. Until the one-a-day index is dropped, the writer answers `bad_value` to a practice without
 * them, and `day_taken` to a second one.
 */
export const logActivitySchema = z
  .strictObject({
    ...athleteWrite,
    day: isoDaySchema,
    activity: z.enum(ACTIVITIES),
    minutes: activityMinutesSchema.nullable(),
  })
  .refine(({ activity, minutes }) => activityMinutesFit(activity, minutes), {
    message: 'those minutes do not fit that activity',
  });
export type LogActivity = z.infer<typeof logActivitySchema>;
export const logActivityResultSchema = resultOf(
  {
    entryPublicId: lowerCaseUuidSchema,
    activity: z.enum(ACTIVITIES),
    minutes: activityMinutesSchema.nullable(),
    ...APPLIED,
  },
  [...COMMON, closed_day, own_hidden, HISTORY_REFUSAL.day_taken],
  {},
);
export type LogActivityResult = z.infer<typeof logActivityResultSchema>;

/**
 * Correct a set outside a program, on a day of any age: an unplanned set's `values`, every number its
 * type has, or an extra's `sets` and `amount`, both `null` for a plain ✓. The writer reads which it is.
 * An extra's distance comes with its `unit`, as `addExtraSchema` sends it, so a wrong unit can be put
 * right; every other type has none to send (`extraAmountFits`, which answers `bad_value`).
 */
export const amendUnplannedSetSchema = z.union([
  z.strictObject({ ...athleteWrite, entryPublicId: lowerCaseUuidSchema, values: rowValuesSchema }),
  z
    .strictObject({
      ...athleteWrite,
      entryPublicId: lowerCaseUuidSchema,
      sets: setNumberSchema.nullable(),
      amount: quantityValueSchema.positive().nullable(),
      unit: z.enum(LENGTH_UNITS).optional(),
    })
    .refine(SETS_WITH_AMOUNT.check, { message: SETS_WITH_AMOUNT.message })
    .refine(UNIT_WITH_AMOUNT.check, { message: UNIT_WITH_AMOUNT.message }),
]);
export type AmendUnplannedSet = z.infer<typeof amendUnplannedSetSchema>;
const amended = { entryPublicId: lowerCaseUuidSchema, ...DAY_FINAL };
export const amendUnplannedSetResultSchema = resultOf(amended, [...COMMON, closed_day], {});
export type AmendUnplannedSetResult = z.infer<typeof amendUnplannedSetResultSchema>;

/**
 * Correct an activity's minutes, on a day of any age. `minutes: null` means "not timed" and never
 * deletes. `seenMinutes` is what the form showed; if that is not what is stored, the answer is `changed`.
 */
export const amendActivitySchema = z.strictObject({
  ...athleteWrite,
  entryPublicId: lowerCaseUuidSchema,
  minutes: activityMinutesSchema.nullable(),
  seenMinutes: z.number().int().nullable(),
});
export type AmendActivity = z.infer<typeof amendActivitySchema>;
export const amendActivityResultSchema = resultOf(
  amended,
  [...COMMON, closed_day, HISTORY_REFUSAL.changed],
  {},
);
export type AmendActivityResult = z.infer<typeof amendActivityResultSchema>;

/** The recorded workout and the item in it: a note's address (`itemNoteSchema`). */
const noteAddress = {
  ...athleteWrite,
  sessionPublicId: lowerCaseUuidSchema,
  itemKey: lowerCaseUuidSchema,
};

/** Leave or change the note on one item. `seenVersion` is always sent: `null` says none was there. */
export const setItemNoteSchema = z.strictObject({
  ...noteAddress,
  noteWords: noteWordsSchema,
  seenVersion: hiddenAtSchema.nullable(),
});
export type SetItemNote = z.infer<typeof setItemNoteSchema>;
/** `closed_day` is an archived athlete's: a note can be left on any day with a live set. */
export const setItemNoteResultSchema = resultOf(
  { version: hiddenAtSchema },
  [...COMMON, closed_day, HISTORY_REFUSAL.not_started, HISTORY_REFUSAL.stale],
  {},
);
export type SetItemNoteResult = z.infer<typeof setItemNoteResultSchema>;

/** Remove a note, erased at once. Any adult, on any day, an archived athlete's too. */
export const removeItemNoteSchema = z.strictObject({ ...noteAddress, seenVersion: hiddenAtSchema });
export type RemoveItemNote = z.infer<typeof removeItemNoteSchema>;
export const removeItemNoteResultSchema = resultOf({}, [...COMMON, HISTORY_REFUSAL.stale], {});
export type RemoveItemNoteResult = z.infer<typeof removeItemNoteResultSchema>;

/** What `hideEntriesSchema`'s delete answers, for a record of any kind on a day of any age. */
export const hideEntriesResultSchema = resultOf(
  { hiddenAt: hiddenAtSchema, ...DAY_FINAL },
  [...COMMON, closed_day],
  {},
);
export type HideEntriesResult = z.infer<typeof hideEntriesResultSchema>;

/**
 * What `started` brings. Two versions of one workout share its name, so what tells them apart is the day
 * each was first due: the version the day has, and the one the deleted set belongs to. `null` where the
 * session never recorded it.
 */
export const RESTORE_CARRIES = {
  started: {
    workoutName: workoutNameSchema,
    pickedFirstDueDay: isoDaySchema.nullable(),
    ownFirstDueDay: isoDaySchema.nullable(),
  },
};
/**
 * One record's own answer to a restore. The first that fits, in this order: live again is the success;
 * deleted again since, and that delete still inside its own 30 days, `changed`; `expired`; `started`;
 * `slot_taken`; `limit_reached`, an extra on a day that is full (`MAX_DAY_EXTRAS`). Nothing live is ever
 * replaced.
 */
export const restoreEntryResultSchema = resultOf(
  { entryPublicId: lowerCaseUuidSchema },
  [
    not_found,
    HISTORY_REFUSAL.changed,
    HISTORY_REFUSAL.expired,
    HISTORY_REFUSAL.started,
    HISTORY_REFUSAL.slot_taken,
    HISTORY_REFUSAL.limit_reached,
  ],
  RESTORE_CARRIES,
);
export type RestoreEntryResult = z.infer<typeof restoreEntryResultSchema>;

/**
 * What `restoreHiddenSchema`'s restore answers: one answer for each id, in the order sent, a repeated id
 * once. An archived athlete's record can come back too, so `closed_day` is not an answer.
 */
export const restoreHiddenResultSchema = resultOf(
  { entries: z.array(restoreEntryResultSchema).min(1), ...DAY_FINAL },
  COMMON,
  {},
);
export type RestoreHiddenResult = z.infer<typeof restoreHiddenResultSchema>;
