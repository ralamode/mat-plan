import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

import { ACTIVITY_TYPE_KEYS } from '../catalog-seed';
import { addDays } from '../day';
import { dayPlanSchema } from '../program/day-shapes';
import { FREE_TEXT_NOTE_MAX } from '../text';
import { EXAMPLE } from '../test-support/contract-schemas';
import { valueKeys } from '../test-support/deep-keys';
import * as progressFixtures from '../progress/fixtures';
import * as progress from '../progress/shapes';
import { WEIGHT_CARRIED } from '../progress/words';
import * as quantitySlots from '../quantity-slots';
import * as fixtures from './fixtures';
import * as shapes from './shapes';
import { ACTIVITIES, activityMinutesFit, FORGOTTEN_SETS_MAX } from './words';
import * as writes from './writes';

const parses = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;
const { profile, clientId, day, entry, item, workout, hideToken } = EXAMPLE;
const values = { reps: 10, quantities: [] };

const all = { ...fixtures, ...progressFixtures };
const SCHEMA_OF: Record<keyof typeof all, z.ZodType> = {
  historyPageFirst: shapes.historyPageSchema,
  historyPageEmpty: shapes.historyPageSchema,
  dayWithGate2Records: dayPlanSchema,
  lastTimeToday: shapes.lastTimeSchema,
  lastTimeDetailBlocks: shapes.lastTimeDetailSchema,
  lastTimeDetailNever: shapes.lastTimeDetailSchema,
  deletedRecordsForOwner: shapes.deletedRecordsSchema,
  ADD_FORGOTTEN_SETS_RESULTS: writes.addForgottenSetsResultSchema,
  LOG_UNPLANNED_SET_RESULTS: writes.logUnplannedSetResultSchema,
  LOG_ACTIVITY_RESULTS: writes.logActivityResultSchema,
  AMEND_UNPLANNED_SET_RESULTS: writes.amendUnplannedSetResultSchema,
  AMEND_ACTIVITY_RESULTS: writes.amendActivityResultSchema,
  SET_ITEM_NOTE_RESULTS: writes.setItemNoteResultSchema,
  REMOVE_ITEM_NOTE_RESULTS: writes.removeItemNoteResultSchema,
  HIDE_ENTRIES_RESULTS: writes.hideEntriesResultSchema,
  RESTORE_HIDDEN_RESULTS: writes.restoreHiddenResultSchema,
  movementsLoggedTwo: progress.movementsLoggedSchema,
  movementsLoggedOnlyWeighIns: progress.movementsLoggedSchema,
  movementHistoryGoblet: progress.movementHistorySchema,
  bestsPullUps: progress.bestsSchema,
  bestsNone: progress.bestsSchema,
  weightSeriesThreeMonths: progress.weightSeriesSchema,
  weightSeriesEmpty: progress.weightSeriesSchema,
};
type Row = readonly [label: string, name: keyof typeof all, value: unknown];
// A group of results is named in capitals; a read's fixture is one value.
const BY_FIXTURE = (Object.keys(all) as Array<keyof typeof all>).flatMap((name): Row[] =>
  name === name.toUpperCase()
    ? Object.entries(all[name]).map(([one, value]): Row => [`${name}.${one}`, name, value])
    : [[name, name, all[name]]],
);

describe('the fixtures', () => {
  it.each(BY_FIXTURE)('%s parses to itself, and is frozen', (_label, name, value) => {
    expect(SCHEMA_OF[name].parse(value)).toEqual(value);
    expect(Object.isFrozen(value)).toBe(true);
  });
});

describe('History', () => {
  const page = fixtures.historyPageFirst;
  const read = (cards: readonly unknown[]) => parses(shapes.historyPageSchema, { ...page, cards });

  it('runs newest first, with a day’s one extras card last', () => {
    expect(read([...page.cards].reverse())).toBe(false);
    const extras = page.cards.find((card) => card.kind === 'extras');
    const activity = page.cards.find((card) => card.kind === 'activity' && card.minutes === 90);
    expect(read([activity, extras])).toBe(true);
    expect(read([extras, activity])).toBe(false);
    expect(read([extras, extras])).toBe(false);
  });

  it('🔴 drops a weight and a note’s words sent with a card', () => {
    const [card] = page.cards;
    const sent = { ...card, values, noteWords: 'Heels on a plate.' };
    const read = shapes.historyPageSchema.parse({ ...page, cards: [sent] });
    expect(read.cards).toEqual([card]);
  });

  it('takes a cursor only as it was written', () => {
    const after = { at: hideToken, publicId: entry };
    expect(parses(shapes.historyCursorSchema, { day, after })).toBe(true);
    expect(parses(shapes.historyCursorSchema, { day, after: null })).toBe(true);
    expect(parses(shapes.historyCursorSchema, { day })).toBe(false);
    // Milliseconds, a day that is no day, and a key it does not have.
    for (const at of ['2026-11-14T15:04:05.123Z', '2026-02-30T15:04:05.123456Z'])
      expect(parses(shapes.recordCursorSchema, { ...after, at }), at).toBe(false);
    expect(parses(shapes.recordCursorSchema, { ...after, day })).toBe(false);
  });
});

describe('Last time', () => {
  it('is from an earlier day, and nothing in it is from a later one', () => {
    const read = (change: object) =>
      parses(shapes.lastTimeSchema, {
        ...fixtures.lastTimeToday,
        items: [{ ...fixtures.lastTimeToday.items[0], ...change }],
      });
    expect(read({})).toBe(true);
    expect(read({ lastDay: fixtures.lastTimeToday.day })).toBe(false);
    expect(read({ previousDay: addDays(fixtures.lastTimeToday.day, -1) })).toBe(false);
    expect(read({ lastDay: null })).toBe(false);
  });

  it('🔴 has no movement’s name, and leaves out a number nobody recorded', () => {
    const detail = fixtures.lastTimeDetailBlocks;
    const sent = { ...detail, name: 'An old typed name' };
    expect(shapes.lastTimeDetailSchema.parse(sent)).toEqual(detail);
    expect(valueKeys(detail).has('name')).toBe(false);
    expect(detail.blocks[1]?.records[1]).toMatchObject({ values: { quantities: [] } });
  });
});

describe('the deleted records', () => {
  const list = fixtures.deletedRecordsForOwner;

  it('puts the soonest to go first', () => {
    const records = [...list.records].reverse();
    expect(parses(shapes.deletedRecordsSchema, { ...list, records })).toBe(false);
  });

  it('🔴 drops a value, a note and a login sent with one', () => {
    const [first] = list.records;
    const sent = {
      ...first,
      values,
      noteWords: 'Heels on a plate.',
      deletedBy: { who: 'left', email: 'one@example.com' },
    };
    const read = shapes.deletedRecordsSchema.parse({ ...list, records: [sent] });
    expect(read.records).toEqual([{ ...first, deletedBy: { who: 'left' } }]);
  });
});

describe('Progress', () => {
  it('names the kinds of added weight as gate 1b does, once it does', () => {
    const { WEIGHT_KINDS } = quantitySlots as { WEIGHT_KINDS?: readonly string[] };
    const [builtIn, ...added] = WEIGHT_CARRIED;
    expect(builtIn).toBe('built_in');
    expect(WEIGHT_KINDS ?? added).toEqual(added);
  });

  it('🔴 gives a best as its whole set, with the number it is best at', () => {
    const [heaviest] = progressFixtures.bestsPullUps.groups;
    const read = (groups: unknown[]) =>
      parses(progress.bestsSchema, { ...progressFixtures.bestsPullUps, groups });
    expect(read([heaviest])).toBe(true);
    expect(read([{ ...heaviest, values }])).toBe(false);
    expect(read([{ ...heaviest, day: undefined }])).toBe(false);
    // A weight nobody said the meaning of is in no group.
    expect(read([{ ...heaviest, basis: null }])).toBe(false);
    expect(read([heaviest, { ...heaviest, day }])).toBe(false);
    expect(read([heaviest, { ...heaviest, carried: 'built_in' }])).toBe(true);
  });

  it('runs weigh-ins oldest first inside their range, and drops a note', () => {
    const read = progressFixtures.weightSeriesThreeMonths;
    const [one] = read.series;
    const withReadings = (readings: readonly unknown[]) => ({
      ...read,
      series: [{ ...one, readings }],
    });
    const readings = one?.readings ?? [];
    expect(parses(progress.weightSeriesSchema, withReadings([...readings].reverse()))).toBe(false);
    const early = { ...readings[0], day: addDays(read.fromDay, -1) };
    expect(parses(progress.weightSeriesSchema, withReadings([early]))).toBe(false);
    const noted = withReadings(readings.map((r) => ({ ...r, note: 'After breakfast' })));
    expect(progress.weightSeriesSchema.parse(noted)).toEqual(read);
  });
});

describe('the writes', () => {
  const ids = { clientId, profilePublicId: profile };

  it('gives each forgotten set its own clientId, up to the limit', () => {
    const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
    const call = (clientIds: string[]) =>
      parses(writes.addForgottenSetsSchema, {
        profilePublicId: profile,
        day,
        workoutPublicId: workout,
        sets: clientIds.map((one) => ({
          clientId: one,
          prescriptionPublicId: item,
          set: 1,
          values,
        })),
      });
    const some = (n: number) => Array.from({ length: n }, (_, i) => id(i));
    expect(call(some(FORGOTTEN_SETS_MAX))).toBe(true);
    expect(call(some(FORGOTTEN_SETS_MAX + 1))).toBe(false);
    expect(call([])).toBe(false);
    expect(call([id(1), id(1)])).toBe(false);
  });

  it('names an unplanned set’s workout exactly one way', () => {
    const set = { ...ids, day, itemPublicId: item, values };
    const read = (names: object) => parses(writes.logUnplannedSetSchema, { ...set, ...names });
    expect(read({ sessionClientId: clientId })).toBe(true);
    expect(read({ sessionPublicId: entry })).toBe(true);
    expect(read({})).toBe(false);
    expect(read({ sessionClientId: clientId, sessionPublicId: entry })).toBe(false);
  });

  it('takes five activities by name, and each one’s own minutes', () => {
    const log = (activity: string, minutes: number | null | undefined) =>
      parses(writes.logActivitySchema, { ...ids, day, activity, minutes });
    for (const activity of ACTIVITIES) {
      const floor = activity === 'practice' ? 10 : 1;
      expect(
        [floor - 1, floor, 300, 301, null].map((m) => log(activity, m)),
        activity,
      ).toEqual([false, true, true, false, true]);
      expect(activityMinutesFit(activity, 30.5)).toBe(false);
    }
    // Left out is not "not timed", and a stored type's key is no name here.
    expect(log('walk', undefined)).toBe(false);
    expect(log(ACTIVITY_TYPE_KEYS.wrestling_practice, 90)).toBe(false);
  });

  it('corrects a set’s values or an extra’s amount, never a mix', () => {
    const read = (change: object) =>
      parses(writes.amendUnplannedSetSchema, { ...ids, entryPublicId: entry, ...change });
    expect(read({ values })).toBe(true);
    expect(read({ sets: 3, amount: 10 })).toBe(true);
    expect(read({ sets: null, amount: null })).toBe(true);
    expect(read({ sets: 3, amount: null })).toBe(false);
    expect(read({ values, sets: 3, amount: 10 })).toBe(false);
    expect(read({})).toBe(false);
  });

  it('takes a note of one line, and the version it saw even when there was none', () => {
    const note = { ...ids, sessionPublicId: entry, itemKey: item };
    const save = (noteWords: string, seenVersion: string | null | undefined = null) =>
      parses(writes.setItemNoteSchema, { ...note, noteWords, seenVersion });
    expect(save('x'.repeat(FREE_TEXT_NOTE_MAX))).toBe(true);
    expect(save('Heels on a plate.', hideToken)).toBe(true);
    for (const words of ['x'.repeat(FREE_TEXT_NOTE_MAX + 1), '  ', 'one\ntwo', 'a\u0000b'])
      expect(save(words), JSON.stringify(words)).toBe(false);
    expect(parses(writes.setItemNoteSchema, { ...note, noteWords: 'Heels on a plate.' })).toBe(
      false,
    );
    expect(parses(writes.removeItemNoteSchema, { ...note, seenVersion: null })).toBe(false);
  });

  it('🔴 brings nothing with `stale`, and only two workout names with `started`', () => {
    const stale = { ok: false, reason: 'stale', noteWords: 'Heels on a plate.' };
    for (const schema of [writes.setItemNoteResultSchema, writes.removeItemNoteResultSchema])
      expect(schema.parse(stale)).toEqual({ ok: false, reason: 'stale' });
    expect(parses(writes.restoreEntryResultSchema, { ok: false, reason: 'started' })).toBe(false);
    expect(parses(writes.removeItemNoteResultSchema, { ok: false, reason: 'not_started' })).toBe(
      false,
    );
  });
});
