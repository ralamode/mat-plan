import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { CURRENT_AUDIENCE_STATEMENT_VERSION } from '../audience-statement';
import { ACTIVITY_TYPE_KEYS } from '../catalog-activity-types';
import { CLEAR_DAY_CONFIRM_WORD, clearDaySchema } from '../clear-day-shapes';
import { TRACKING_TYPE } from '../movements';
import { editPracticeSchema, logPracticeSchema } from '../practice-shapes';
import { setItemNoteSchema } from '../history/writes';
import { CONTRACT_SCHEMAS, EXAMPLE } from '../test-support/contract-schemas';
import { inputHas, isFreeText } from '../test-support/deep-keys';
import { heavyADraft } from './fixtures';
import {
  copyDraftSchema,
  createProgramSchema,
  emptyWeek,
  newItemSchema,
  renameProgramSchema,
  saveWorkoutSchema,
  weekDraftSchema,
} from './program-shapes';
import {
  addExtraSchema,
  movementRenameSchema,
  renameHouseholdSchema,
  setupHouseholdSchema,
} from './writes';

/**
 * Every text a person types into the program builder, with a control character inside it.
 *
 * A NUL that parses reaches Postgres, which refuses it, and the action then THROWS instead of
 * answering `invalid` (`shortTextSchema`'s doc comment in `pieces.ts`). So the write schemas refuse
 * one in every typed field, not only in the fields that happened to be built on a strict helper.
 * A field added to a write schema belongs in this table.
 */
const NUL = 'Feet\u0000flat';
const ESC = 'Feet\u001bflat';
const [item] = heavyADraft.items;
if (!item) throw new Error('heavy-a-draft has no items');
const programPublicId = heavyADraft.programPublicId;
/** Any valid id: these cases are about the text beside it. */
const anyId = programPublicId;

const typed: Array<[string, (text: string) => boolean]> = [
  [
    'a program name, on create',
    (t) => createProgramSchema.safeParse({ clientId: anyId, name: t }).success,
  ],
  [
    'a program name, on rename',
    (t) => renameProgramSchema.safeParse({ programPublicId, name: t }).success,
  ],
  [
    'a new item name',
    (t) => newItemSchema.safeParse({ name: t, trackingType: TRACKING_TYPE.check }).success,
  ],
  [
    'an item’s new name, on rename',
    (t) =>
      movementRenameSchema.safeParse({ movementPublicId: anyId, name: t, seenName: 'Feet flat' })
        .success,
  ],
  [
    'a group’s new name, on rename',
    (t) => renameHouseholdSchema.safeParse({ name: t, seenName: 'Feet flat' }).success,
  ],
  [
    'the group name a rename saw',
    (t) => renameHouseholdSchema.safeParse({ name: 'Feet flat', seenName: t }).success,
  ],
  ['a workout name', (t) => saveWorkoutSchema.safeParse({ ...heavyADraft, name: t }).success],
  [
    'a workout description',
    (t) => saveWorkoutSchema.safeParse({ ...heavyADraft, description: t }).success,
  ],
  [
    'an item’s instructions',
    (t) => saveWorkoutSchema.safeParse({ ...heavyADraft, items: [{ ...item, notes: t }] }).success,
  ],
  [
    'an item’s reps',
    (t) =>
      saveWorkoutSchema.safeParse({
        ...heavyADraft,
        items: [{ ...item, targetReps: t.slice(0, 10) }],
      }).success,
  ],
  [
    'an item’s rest',
    (t) =>
      saveWorkoutSchema.safeParse({ ...heavyADraft, items: [{ ...item, restAfter: t }] }).success,
  ],
  [
    'a superset’s group key',
    (t) =>
      saveWorkoutSchema.safeParse({
        ...heavyADraft,
        items: [{ ...item, superset: { group: t, order: 1 } }],
      }).success,
  ],
  [
    'a week slot’s label',
    (t) =>
      weekDraftSchema.safeParse({
        programPublicId,
        days: { ...emptyWeek(), 1: [{ workoutPublicId: anyId, label: t }] },
      }).success,
  ],
  [
    'a copied workout’s label',
    (t) =>
      copyDraftSchema.safeParse({
        clientId: anyId,
        workoutPublicId: anyId,
        toProgramPublicId: anyId,
        weekdays: [1],
        label: t,
      }).success,
  ],
  [
    'the note on an item',
    (t) =>
      setItemNoteSchema.safeParse({
        clientId: anyId,
        profilePublicId: anyId,
        sessionPublicId: anyId,
        itemKey: anyId,
        noteWords: t,
        seenVersion: null,
      }).success,
  ],
  [
    'a household name, on setup',
    (t) =>
      setupHouseholdSchema.safeParse({
        clientId: anyId,
        name: t,
        audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
      }).success,
  ],
];

describe('the write schemas refuse a control character in every typed text', () => {
  it.each(typed)('%s', (_name, accepts) => {
    expect(accepts('Feet flat')).toBe(true);
    expect(accepts(NUL)).toBe(false);
    expect(accepts(ESC)).toBe(false);
  });
});

const clear = { profilePublicId: EXAMPLE.profile, day: EXAMPLE.day };
const amend = { profilePublicId: EXAMPLE.profile, entryId: EXAMPLE.entry, seenValue: 60 };
const practice = {
  activityKey: ACTIVITY_TYPE_KEYS.wrestling_practice,
  profileId: EXAMPLE.profile,
  clientId: EXAMPLE.clientId,
  day: EXAMPLE.day,
};

/** Texts that are read as a number or as one fixed word, with one each accepts. */
const readAsAValue: Array<[string, string, (text: string) => boolean]> = [
  [
    'a practice’s minutes, on log',
    '90',
    (t) => logPracticeSchema.safeParse({ ...practice, minutes: t }).success,
  ],
  [
    'a practice’s minutes, on amend',
    '90',
    (t) => editPracticeSchema.safeParse({ ...amend, value: t }).success,
  ],
  [
    'the word that confirms a clear',
    CLEAR_DAY_CONFIRM_WORD,
    (t) => clearDaySchema.safeParse({ ...clear, confirm: t }).success,
  ],
];

describe('a text read as a number or a fixed word refuses a NUL and an ESC (a tab or line break at an end is trimmed)', () => {
  it.each(readAsAValue)('%s', (_name, accepted, accepts) => {
    expect(accepts(accepted)).toBe(true);
    for (const control of ['\u0000', '\u001b']) {
      // Inside the text, at its end, and alone (a blank amend clears, so alone must not be blank).
      expect(accepts(`${accepted[0]}${control}${accepted.slice(1)}`)).toBe(false);
      expect(accepts(`${accepted}${control}`)).toBe(false);
      expect(accepts(control)).toBe(false);
    }
  });
});

/**
 * The schemas the tables above parse, by their registry names, and the one input whose texts it
 * holds through another schema. The discovery below requires every input that takes text to be one
 * of these, so a write added to the contract with a text field, on the barrel or on the
 * `/program/writes` subpath, fails here until its field is in the table. (A required NAME also
 * belongs in `visible-names.test.ts`.)
 */
const HELD = new Set([
  'createProgramSchema',
  'renameProgramSchema',
  'newItemSchema',
  'saveWorkoutSchema',
  'weekDraftSchema',
  'copyDraftSchema',
  // What the editor LOADS: its texts are `saveWorkoutSchema`'s, which the table holds.
  'workoutDraftSchema',
  'setupHouseholdSchema',
  // Its `name`; its `seenName` is not typed (the last block below).
  'movementRenameSchema',
  // Each a number or a fixed word: the second table. `logPracticeSchema`'s `day` is the last block's.
  'logPracticeSchema',
  'editPracticeSchema',
  'clearDaySchema',
  // Both names: a group's `seenName` is held to the name rule, so it is in the table like any text.
  'renameHouseholdSchema',
  'setItemNoteSchema',
]);
const takesText = (schema: z.ZodType) => inputHas(schema, isFreeText);

describe('every registered input that takes text is in this table', () => {
  it('finds each input with a typed text, the subpath’s included, and holds it', () => {
    const inputs = CONTRACT_SCHEMAS.filter((entry) => entry.class === 'input');
    // The premise: the subpath's writes are registered inputs, so the discovery reaches them.
    expect(inputs.map((entry) => entry.name)).toEqual(
      expect.arrayContaining(['addExtraSchema', 'removeExtraSchema', 'copyStarterSchema']),
    );
    const withText = inputs.filter((entry) => takesText(entry.schema)).map((entry) => entry.name);
    expect(withText.length).toBeGreaterThan(5);
    for (const name of withText) expect(HELD.has(name), `${name} takes text`).toBe(true);
  });

  it('would catch a moved write that gained a text field (control)', () => {
    // An id, a day, a hide token and a number are not typed text; a note is.
    expect(takesText(addExtraSchema)).toBe(false);
    expect(takesText(addExtraSchema.safeExtend({ note: z.string().max(200) }))).toBe(true);
  });
});

describe('the strings in a write schema that are NOT typed', () => {
  /**
   * `items[].itemName` rides along in a saved draft so the editor can show the card, and is a LABEL
   * read from the catalog (`movementLabelSchema`): an old name may hold a comma or a tab, so it is
   * not tightened here. It is safe only because the writer never stores it: `saveWorkout` takes the
   * item by `itemPublicId` and reads its name and type from the database. Lane P's step 6a owes the
   * proof of that; this case exists so the gap is a decision, not an oversight.
   */
  it('an item’s name on a saved draft accepts what the catalog may hold, by design', () => {
    const withName = (itemName: string) =>
      saveWorkoutSchema.safeParse({ ...heavyADraft, items: [{ ...item, itemName }] }).success;
    expect(withName('Push-ups, strict')).toBe(true);
    expect(withName(NUL)).toBe(true);
  });

  /**
   * A rename's `seenName` is the stored name the form was shown, sent back. An older row may hold a
   * character today's rule refuses, and refusing it here would stop the rename that fixes it. It is
   * safe because the writer only compares it with the stored name in memory: it reaches no query.
   */
  it('the name a rename saw accepts what an older row may hold, by design', () => {
    const saw = (seenName: string) =>
      movementRenameSchema.safeParse({ movementPublicId: anyId, name: 'Feet flat', seenName })
        .success;
    expect(saw(NUL)).toBe(true);
  });

  /**
   * A practice's `day` is a plain string here because its action reads the day through
   * `resolveDeclaredDay` (apps/web), whose first step is `isoDaySchema`, so no other text reaches a
   * query. That action's own tests hold it; this case exists so the gap is a decision.
   */
  it('a practice’s day accepts any text, by design: its action parses the day itself', () => {
    const on = (day: string) =>
      logPracticeSchema.safeParse({ ...practice, day, minutes: '90' }).success;
    expect(on(NUL)).toBe(true);
  });
});
