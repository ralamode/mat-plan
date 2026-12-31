import { z } from 'zod';

import { BODYWEIGHT_CONTEXTS } from '../bodyweight';
import { isoDaySchema } from '../date';
import { householdRoleSchema } from '../enums';
import { hiddenAtSchema } from '../hide';
import { movementLabelSchema } from '../movements';
import {
  activityMinutesSchema,
  athleteLabelSchema,
  lowerCaseUuidSchema,
  noteWordsSchema,
  programNameSchema,
  quantityValueSchema,
  rowValuesSchema,
  setNumberSchema,
  workoutNameSchema,
} from '../program/pieces';
import { SETS_WITH_AMOUNT } from '../program/day-shapes';
import { unitSchema } from '../units';
import { ACTIVITIES, DELETED_PAGE_SIZE, HISTORY_PAGE_SIZE, HISTORY_PAGES_MAX } from './words';

/**
 * **History, Last time and the deleted records** (Beta 1 gate 2, F0 group 2; spec § Reads).
 * `@mat-plan/shared/history/shapes`, never the root barrel. The writes are `./writes`.
 *
 * A read returns `schema.parse(value)`: a schema strips what does not belong only when it parses. No
 * card and no deleted record holds a weight or a note's words, so a value sent by mistake is dropped.
 */

const countSchema = z.number().int().nonnegative();
const someSchema = z.number().int().positive();

/**
 * One record's place in a list: a saved time to the microsecond, in the hide token's form, and the
 * record's public id for a tie. One schema for History and the deleted records. Strict, because it comes
 * back from an address; a bad one shows the first page. It is compared inside the group's own query,
 * never looked up.
 */
export const recordCursorSchema = z.strictObject({
  at: hiddenAtSchema,
  publicId: lowerCaseUuidSchema,
});
export type RecordCursor = z.infer<typeof recordCursorSchema>;

/** The last card shown. `after: null` is a day's extras card, which is always last in its day. */
export const historyCursorSchema = z.strictObject({
  day: isoDaySchema,
  after: recordCursorSchema.nullable(),
});
export type HistoryCursor = z.infer<typeof historyCursorSchema>;

const cardMovementsSchema = z.array(movementLabelSchema).min(1);
/** That a note was left, never its words. Present and `true`, or absent. */
const HAS_NOTE = { hasNote: z.literal(true).optional() };

/**
 * One recorded workout. `publicId` is its session's: the page's address names the card by it, to come
 * back to (AX6). `name` is as it was logged; `programName` is the program's own. `unplanned` reads "Strength,
 * not in a program"; a `name` of `null` without it is an old record, and reads "Workout".
 * `sets.of` is how many required sets that day asked for, 0 where all were optional, `null` where
 * nothing knows: never today's program.
 */
const workoutCardSchema = z
  .object({
    kind: z.literal('workout'),
    publicId: lowerCaseUuidSchema,
    day: isoDaySchema,
    name: workoutNameSchema.nullable(),
    programName: programNameSchema.nullable(),
    unplanned: z.literal(true).optional(),
    movements: cardMovementsSchema,
    sets: z.object({ done: someSchema, of: countSchema.nullable() }),
    addedLate: countSchema,
    ...HAS_NOTE,
  })
  .refine((card) => card.addedLate <= card.sets.done, 'only a logged set was added late')
  .refine(
    (card) => !card.unplanned || (card.name === null && card.programName === null),
    'training outside a program has no name of its own',
  );
const activityCardSchema = z.object({
  kind: z.literal('activity'),
  /** The record's own, for the same use as a workout card's. */
  publicId: lowerCaseUuidSchema,
  day: isoDaySchema,
  activity: z.enum(ACTIVITIES),
  minutes: activityMinutesSchema.nullable(),
});
/** All of a day's extras, and old sets that belong to no recorded workout: `count` of them. One a day. */
const extrasCardSchema = z.object({
  kind: z.literal('extras'),
  day: isoDaySchema,
  count: someSchema,
  movements: cardMovementsSchema,
});

/** History, newest first: only what has a live record. No weigh-in and no empty day. */
export const historyPageSchema = z
  .object({
    profilePublicId: lowerCaseUuidSchema,
    cards: z
      .array(
        z.discriminatedUnion('kind', [workoutCardSchema, activityCardSchema, extrasCardSchema]),
      )
      .max(HISTORY_PAGE_SIZE * HISTORY_PAGES_MAX),
    /** Where the next page starts; `null` at the end. */
    next: historyCursorSchema.nullable(),
  })
  .refine(
    ({ cards }) =>
      cards.every((card, i) => {
        const before = cards[i - 1];
        if (before === undefined) return true;
        return card.day < before.day || (card.day === before.day && before.kind !== 'extras');
      }),
    'cards run newest first, a day’s one extras card last',
  );
export type HistoryPage = z.infer<typeof historyPageSchema>;

/**
 * One record as it was logged: a set with its values, or an extra. `values` holds only what was
 * recorded: a number nobody recorded is absent, never 0. `set` is `null` where none was kept.
 * `fellShort`: went to failure short of the target. A skipped set is not a record here.
 */
export const loggedRecordSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('set'),
    set: setNumberSchema.nullable(),
    values: rowValuesSchema,
    fellShort: z.literal(true).optional(),
    /** A band was used. It is no weight. */
    band: z.literal(true).optional(),
  }),
  z
    .object({
      kind: z.literal('extra'),
      sets: setNumberSchema.nullable(),
      amount: quantityValueSchema.positive().nullable(),
      unit: unitSchema.nullable(),
    })
    .refine(SETS_WITH_AMOUNT.check, { message: SETS_WITH_AMOUNT.message }),
]);
export type LoggedRecord = z.infer<typeof loggedRecordSchema>;

/**
 * Last time, in short, for each item on a day's page. Three days, usually one: `lastDay` is what the
 * sheet opens on; `previousDay` the latest earlier day it was done in a program, which every
 * `previous` on its rows is from; `offeredFrom` the day of the value an empty field takes.
 */
export const lastTimeSchema = z
  .object({
    profilePublicId: lowerCaseUuidSchema,
    day: isoDaySchema,
    items: z.array(
      z.object({
        itemPublicId: lowerCaseUuidSchema,
        lastDay: isoDaySchema.nullable(),
        previousDay: isoDaySchema.nullable(),
        offeredFrom: isoDaySchema.nullable(),
        ...HAS_NOTE,
      }),
    ),
  })
  .refine(
    ({ day, items }) =>
      items.every(({ lastDay, previousDay, offeredFrom, hasNote }) =>
        lastDay === null
          ? previousDay === null && offeredFrom === null && !hasNote
          : lastDay < day && [previousDay, offeredFrom].every((d) => d === null || d <= lastDay),
      ),
    'last time is an earlier day, and nothing is from a later one',
  );
export type LastTime = z.infer<typeof lastTimeSchema>;

/**
 * Last time in full, for one item: that day's records, in blocks. A recorded workout has one, or one for
 * each place the item had in it; a record in no workout is a block of its own. **No movement's name:** the page has today's, and an old typed one never comes back.
 */
export const lastTimeDetailSchema = z
  .object({
    itemPublicId: lowerCaseUuidSchema,
    /** `null`: never done before the day asked about. */
    lastDay: isoDaySchema.nullable(),
    blocks: z.array(
      z.object({
        /** As it was logged. `null` for extras, unplanned training and old records. */
        workoutName: workoutNameSchema.nullable(),
        records: z.array(loggedRecordSchema).min(1),
        /** One item can have two (`itemNoteSchema`). */
        notes: z.array(z.object({ noteWords: noteWordsSchema })),
      }),
    ),
  })
  .refine(
    (last) => (last.lastDay === null) === (last.blocks.length === 0),
    'a day has its records',
  );
export type LastTimeDetail = z.infer<typeof lastTimeDetailSchema>;

/** What a deleted record was, with no value and no note. `clear_day` is a whole day, as one row. */
const deletedWhatSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('set'),
    name: movementLabelSchema,
    set: setNumberSchema.nullable(),
    /** Un-ticked, not deleted: the list says which. */
    unticked: z.literal(true).optional(),
  }),
  z.object({ kind: z.literal('extra'), name: movementLabelSchema }),
  z.object({ kind: z.literal('activity'), activity: z.enum(ACTIVITIES) }),
  z.object({ kind: z.literal('weigh_in'), weighInName: z.enum(BODYWEIGHT_CONTEXTS) }),
  /** An old check-in, which no screen logs now. Its label is the catalog's. */
  z.object({ kind: z.literal('check_in'), name: movementLabelSchema }),
  z.object({ kind: z.literal('clear_day'), count: someSchema }),
]);

/**
 * Whose sign-in deleted it, as the group lists them now. The one place this is said, and only to an
 * Admin: no login, email or membership id.
 */
const deletedBySchema = z.discriminatedUnion('who', [
  z.object({ who: z.literal('adult'), role: householdRoleSchema, joinedOn: isoDaySchema }),
  z.object({ who: z.literal('left') }),
  z.object({ who: z.literal('not_recorded') }),
]);

/**
 * What is waiting to be erased, the soonest first. **Admins only, checked in the read: a Member is
 * answered as if the page were not there,** so there is no member's form.
 */
export const deletedRecordsSchema = z
  .object({
    records: z
      .array(
        z.object({
          /**
           * What Restore names, with `hiddenAt`. For a cleared day it is the lowest of its records' ids and
           * only orders the list: Restore all sends `restoreClearSchema`, the athlete, the day and the token.
           */
          entryPublicId: lowerCaseUuidSchema,
          hiddenAt: hiddenAtSchema,
          profilePublicId: lowerCaseUuidSchema,
          athleteName: athleteLabelSchema,
          archived: z.boolean(),
          day: isoDaySchema,
          what: deletedWhatSchema,
          deletedBy: deletedBySchema,
          /** The last whole day it can be restored, on the reader's calendar. */
          restoreUntil: isoDaySchema,
          /** `false`: its time is over and it is being erased. */
          canRestore: z.boolean(),
        }),
      )
      .max(DELETED_PAGE_SIZE)
      .refine(
        (records) =>
          records.every((r, i) => {
            const before = records[i - 1];
            return (
              before === undefined ||
              before.hiddenAt < r.hiddenAt ||
              (before.hiddenAt === r.hiddenAt && before.entryPublicId < r.entryPublicId)
            );
          }),
        'the soonest to go is first',
      ),
    /** How many there are in all: the link to the list shows it. Counted in the page's own statement. */
    total: countSchema,
    next: recordCursorSchema.nullable(),
  })
  .refine((read) => read.records.length <= read.total, 'the total counts at least this page');
export type DeletedRecords = z.infer<typeof deletedRecordsSchema>;
