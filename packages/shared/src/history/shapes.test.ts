import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ACTIVITY_TYPE_KEYS } from '../catalog-seed';
import { addDays } from '../day';
import { dayPlanSchema, showsOnlyLogged } from '../program/day-shapes';
import { carriedKeys } from '../result-of';
import { FREE_TEXT_NOTE_MAX } from '../text';
import { EXAMPLE } from '../test-support/contract-schemas';
import { schemaPropertiesNamed, schemaPropertyNames, valueKeys } from '../test-support/deep-keys';
import * as progressFixtures from '../progress/fixtures';
import * as progress from '../progress/shapes';
import { MOVEMENT_HISTORY_PAGE_SIZE, WEIGHT_CARRIED } from '../progress/words';
import * as quantitySlots from '../quantity-slots';
import * as fixtures from './fixtures';
import * as shapes from './shapes';
import {
  ACTIVITIES,
  activityMinutesFit,
  FORGOTTEN_SETS_MAX,
  HISTORY_PAGE_SIZE,
  HISTORY_PAGES_MAX,
  HISTORY_REFUSAL,
} from './words';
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
    expect(read([{ ...extras, count: undefined }])).toBe(false);
  });

  it('🔴 drops a weight and a note’s words sent with a card', () => {
    expect(new Set(page.cards.map(({ kind }) => kind)).size).toBe(3);
    const cards = page.cards.map((card) => ({ ...card, values, noteWords: 'Heels on a plate.' }));
    expect(shapes.historyPageSchema.parse({ ...page, cards }).cards).toEqual(page.cards);
  });

  it('takes the pages that coming back reads at once, and no more', () => {
    const [walk] = page.cards;
    const cards = Array.from({ length: HISTORY_PAGE_SIZE * HISTORY_PAGES_MAX }, () => walk);
    expect(read(cards)).toBe(true);
    expect(read([...cards, walk])).toBe(false);
  });

  it('names a workout’s and an activity’s card, to come back to', () => {
    for (const card of page.cards)
      expect(read([{ ...card, publicId: undefined }]), card.kind).toBe(card.kind === 'extras');
  });

  it('holds a workout card’s numbers and names to each other', () => {
    const workoutCard = page.cards.find((card) => card.kind === 'workout');
    const card = (change: object) => read([{ ...workoutCard, ...change }]);
    expect(card({ sets: { done: 1, of: 0 }, addedLate: 1 })).toBe(true);
    expect(card({ sets: { done: 1, of: 9 }, addedLate: 2 })).toBe(false);
    expect(card({ sets: { done: 0, of: 9 }, addedLate: 0 })).toBe(false);
    expect(card({ unplanned: true })).toBe(false);
    expect(card({ unplanned: true, name: null })).toBe(false);
    expect(card({ unplanned: true, name: null, programName: null })).toBe(true);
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
    expect(read({ previousDay: null, offeredFrom: addDays(fixtures.lastTimeToday.day, -1) })).toBe(
      false,
    );
    const never = { lastDay: null, previousDay: null, offeredFrom: null };
    expect(read(never)).toBe(true);
    for (const more of [
      { previousDay: fixtures.lastTimeToday.items[0]?.previousDay },
      { offeredFrom: fixtures.lastTimeToday.items[0]?.offeredFrom },
      { hasNote: true },
    ])
      expect(read({ ...never, ...more }), JSON.stringify(more)).toBe(false);
  });

  it('🔴 has no movement’s name, and leaves out a number nobody recorded', () => {
    const detail = fixtures.lastTimeDetailBlocks;
    const sent = { ...detail, name: 'An old typed name' };
    expect(shapes.lastTimeDetailSchema.parse(sent)).toEqual(detail);
    expect(valueKeys(detail).has('name')).toBe(false);
    expect(detail.blocks[1]?.records[1]).toMatchObject({ values: { quantities: [] } });
    const banded = { kind: 'set', set: 1, values, band: true };
    expect(shapes.loggedRecordSchema.parse(banded)).toEqual(banded);
    expect(parses(shapes.lastTimeDetailSchema, { ...detail, blocks: [] })).toBe(false);
    expect(parses(shapes.lastTimeDetailSchema, { ...detail, lastDay: null })).toBe(false);
  });
});

describe('the deleted records', () => {
  const list = fixtures.deletedRecordsForOwner;

  it('puts the soonest to go first', () => {
    const records = [...list.records].reverse();
    expect(parses(shapes.deletedRecordsSchema, { ...list, records })).toBe(false);
    for (const total of [undefined, list.records.length - 1])
      expect(parses(shapes.deletedRecordsSchema, { ...list, total }), String(total)).toBe(false);
    // Two deleted in one moment go by id.
    const tied = [5, 4].map((i) => ({ ...list.records[i], hiddenAt: hideToken }));
    expect(parses(shapes.deletedRecordsSchema, { ...list, records: tied })).toBe(false);
    expect(parses(shapes.deletedRecordsSchema, { ...list, records: tied.reverse() })).toBe(true);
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
    // Every key the whole read can ever have: no value, unit or note among them.
    const keys = schemaPropertyNames(z.toJSONSchema(shapes.deletedRecordsSchema));
    expect([...keys].sort()).toEqual(
      (
        'activity archived at athleteName canRestore count day deletedBy entryPublicId hiddenAt joinedOn ' +
        'kind name next profilePublicId publicId records restoreUntil role set total unticked weighInName ' +
        'what who'
      ).split(' '),
    );
    // Every key "who" can ever have.
    const [deletedBy] = schemaPropertiesNamed(
      z.toJSONSchema(shapes.deletedRecordsSchema),
      'deletedBy',
    );
    expect([...schemaPropertyNames(deletedBy)].sort()).toEqual(['joinedOn', 'role', 'who']);
  });
});

describe('Progress', () => {
  it('names the kinds of added weight as gate 1b does, once it does', () => {
    // Migration (b)'s CHECK, as chunk 7's plan lists it, until its const is here to read.
    const planned = ['held', 'pack', 'vest', 'ankle', 'wrist', 'ankle_wrist'];
    const { WEIGHT_KINDS } = quantitySlots as { WEIGHT_KINDS?: readonly string[] };
    expect(WEIGHT_CARRIED).toEqual(['built_in', ...(WEIGHT_KINDS ?? planned)]);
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

  it('🔴 puts a set only under the measure it was best at', () => {
    const { profilePublicId, itemPublicId } = progressFixtures.bestsPullUps;
    const read = (group: object) =>
      parses(progress.bestsSchema, {
        profilePublicId,
        itemPublicId,
        groups: [{ day, ...group }],
        leftOut: [],
      });
    const q = (slot: string, unit: string, value: number) => ({ slot, unit, value });
    const lb = (value: number, slot = 'primary') => q(slot, 'lb', value);
    const heaviest = (...quantities: object[]) =>
      read({
        measure: 'heaviest',
        unit: 'lb',
        basis: 'total',
        carried: 'built_in',
        onTopOfBodyweight: false,
        values: { reps: 5, quantities },
      });
    expect(heaviest(lb(95))).toBe(true);
    expect(heaviest(lb(95), lb(0, 'vest'))).toBe(true);
    expect(heaviest(lb(0))).toBe(false);
    // A sled: its distance beside its weight.
    expect(heaviest(lb(95), q('distance', 'm', 20))).toBe(true);
    expect(heaviest(lb(95), lb(20, 'vest'))).toBe(false);
    expect(heaviest(q('primary', 'kg', 95))).toBe(false);
    const other = (
      measure: string,
      unit: string | undefined,
      reps: number | undefined,
      on: object[],
    ) => read({ measure, unit, values: { reps, quantities: on } });
    expect(other('most_reps', undefined, 12, [lb(0)])).toBe(true);
    expect(other('most_reps', undefined, 12, [lb(20)])).toBe(false);
    expect(other('most_reps', undefined, undefined, [])).toBe(false);
    expect(other('longest', 'sec', undefined, [q('primary', 'sec', 60)])).toBe(true);
    expect(other('longest', 'sec', undefined, [q('primary', 'sec', 60), lb(20, 'vest')])).toBe(
      false,
    );
    expect(other('longest', 'sec', 5, [q('primary', 'sec', 60)])).toBe(false);
    expect(other('farthest', 'm', undefined, [q('primary', 'm', 40)])).toBe(true);
  });

  it('counts each reason once, and at least the movements it lists', () => {
    const [out] = progressFixtures.bestsPullUps.leftOut;
    const leftOut = [out, out];
    expect(parses(progress.bestsSchema, { ...progressFixtures.bestsPullUps, leftOut })).toBe(false);
    const list = progressFixtures.movementsLoggedTwo;
    expect(parses(progress.movementsLoggedSchema, { ...list, total: 1 })).toBe(false);
    const history = progressFixtures.movementHistoryGoblet;
    const records = [...history.records].reverse();
    expect(parses(progress.movementHistorySchema, { ...history, records })).toBe(false);
    const most = MOVEMENT_HISTORY_PAGE_SIZE * HISTORY_PAGES_MAX;
    const some = (n: number) => Array.from({ length: n }, () => history.records[0]);
    expect(parses(progress.movementHistorySchema, { ...history, records: some(most) })).toBe(true);
    expect(parses(progress.movementHistorySchema, { ...history, records: some(most + 1) })).toBe(
      false,
    );
  });

  it('🔴 puts no name in a cursor, which an address holds', () => {
    const cursor = { itemPublicId: item };
    expect(parses(progress.movementsCursorSchema, cursor)).toBe(true);
    expect(parses(progress.movementsCursorSchema, { ...cursor, name: 'Goblet squat' })).toBe(false);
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
    const late = { ...readings[0], day: addDays(read.toDay, 1) };
    expect(parses(progress.weightSeriesSchema, withReadings([late]))).toBe(false);
    const twice = { ...read, series: [one, one] };
    expect(parses(progress.weightSeriesSchema, twice)).toBe(false);
    const range = (days: number) => ({ ...read, series: [], fromDay: addDays(read.toDay, -days) });
    expect([-1, 0, 366, 367].map((n) => parses(progress.weightSeriesSchema, range(n)))).toEqual([
      false,
      true,
      true,
      false,
    ]);
    const noted = withReadings(readings.map((r) => ({ ...r, note: 'After breakfast' })));
    expect(progress.weightSeriesSchema.parse(noted)).toEqual(read);
  });
});

describe('the day read', () => {
  const read = fixtures.dayWithGate2Records;

  it('lists an unplanned item with no set only while it has a note', () => {
    const [training] = read.unplanned ?? [];
    const plank = training?.items.find((one) => one.sets.length === 0);
    const live = training?.items.find((one) => one.sets.length > 0);
    const withItem = (one: object) => ({
      ...read,
      unplanned: [{ ...training, items: [live, one] }],
    });
    expect(parses(dayPlanSchema, withItem({ ...plank }))).toBe(true);
    expect(parses(dayPlanSchema, withItem({ ...plank, itemNotes: [] }))).toBe(false);
    expect(parses(dayPlanSchema, withItem({ ...plank, itemNotes: undefined }))).toBe(false);
    // 🔴 With no live set at all the workout is deleted, and its note is shown nowhere (LT7).
    const deleted = { ...read, unplanned: [{ ...training, items: [plank] }] };
    expect(parses(dayPlanSchema, deleted)).toBe(false);
  });

  it('🔴 shows no note on a planned workout with no live set (LT7)', () => {
    const at = read.workouts.findIndex((one) => one.items.some((i) => i.itemNotes?.length));
    const noted = read.workouts[at]!;
    const withWorkout = (one: object) => ({
      ...read,
      workouts: read.workouts.map((was, i) => (i === at ? one : was)),
    });
    const untick = (keepNotes: boolean) =>
      noted.items.map(({ itemNotes, ...one }) => ({
        ...one,
        ...(keepNotes && { itemNotes }),
        rows: one.rows.map((row) => ({ ...row, logged: null })),
      }));
    const { sessionPublicId: _, ...noSession } = noted;
    expect(parses(dayPlanSchema, withWorkout(noted))).toBe(true);
    expect(parses(dayPlanSchema, withWorkout(noSession))).toBe(false);
    // The session's id alone is not enough: a read that forgot the deleted ones would still send it.
    expect(parses(dayPlanSchema, withWorkout({ ...noted, items: untick(true) }))).toBe(false);
    // The premise: without the notes, that same workout is still listed.
    expect(parses(dayPlanSchema, withWorkout({ ...noSession, items: untick(false) }))).toBe(true);
  });

  it('🔴 keeps a deleted record’s place with no value and not who', () => {
    const common = ['canRestore', 'entryPublicId', 'hiddenAt', 'kind'];
    const keysOf: Record<string, string[]> = {
      set: [
        ...common,
        'itemPublicId',
        'name',
        'prescriptionPublicId',
        'sessionPublicId',
        'set',
        'unticked',
        'workoutName',
      ],
      activity: [...common, 'activity'],
      extra: [...common, 'itemPublicId', 'name'],
    };
    expect(new Set(read.deleted?.map(({ kind }) => kind))).toEqual(new Set(Object.keys(keysOf)));
    for (const one of read.deleted ?? []) {
      const numbers = { values, minutes: 90, sets: 3, amount: 10, unit: 'lb' };
      const sent = { ...one, ...numbers, deletedBy: { who: 'left' }, noteWords: 'Heels up.' };
      expect(dayPlanSchema.parse({ ...read, deleted: [sent] }).deleted).toEqual([one]);
      const keys = Object.keys(one.kind === 'set' ? { unticked: undefined, ...one } : one);
      expect(keys.sort()).toEqual([...(keysOf[one.kind] ?? [])].sort());
    }
    // Every key the schema can have, so one added to it fails here, not only one added to the fixture.
    const [deleted] = schemaPropertiesNamed(
      z.toJSONSchema(dayPlanSchema, { io: 'input' }),
      'deleted',
    );
    expect([...schemaPropertyNames(deleted)].sort()).toEqual(
      [...new Set(Object.values(keysOf).flat())].sort(),
    );
  });

  it('shows what is missing on a day a forgotten set can be added to', () => {
    expect(showsOnlyLogged(read)).toBe(false);
    expect(showsOnlyLogged({ ...read, canAddForgotten: undefined })).toBe(true);
  });
});

describe('the writes', () => {
  const ids = { clientId, profilePublicId: profile };
  const COMMON = ['bad_value', 'not_found', 'retry'];

  it.each<[string, z.ZodType, string[]]>([
    [
      'forgottenSet',
      writes.forgottenSetResultSchema,
      [
        'bad_value',
        'not_found',
        'closed_day',
        'own_hidden',
        'slot_taken',
        'not_started',
        'started',
      ],
    ],
    ['addForgottenSets', writes.addForgottenSetsResultSchema, COMMON],
    [
      'logUnplannedSet',
      writes.logUnplannedSetResultSchema,
      [...COMMON, 'closed_day', 'own_hidden', 'limit_reached'],
    ],
    [
      'logActivity',
      writes.logActivityResultSchema,
      [...COMMON, 'closed_day', 'own_hidden', 'day_taken'],
    ],
    ['amendUnplannedSet', writes.amendUnplannedSetResultSchema, [...COMMON, 'closed_day']],
    ['amendActivity', writes.amendActivityResultSchema, [...COMMON, 'closed_day', 'changed']],
    [
      'setItemNote',
      writes.setItemNoteResultSchema,
      [...COMMON, 'closed_day', 'not_started', 'stale'],
    ],
    ['removeItemNote', writes.removeItemNoteResultSchema, [...COMMON, 'stale']],
    ['hideEntries', writes.hideEntriesResultSchema, [...COMMON, 'closed_day']],
    [
      'restoreEntry',
      writes.restoreEntryResultSchema,
      ['not_found', 'changed', 'expired', 'started', 'slot_taken', 'limit_reached'],
    ],
    ['restoreHidden', writes.restoreHiddenResultSchema, COMMON],
  ])('%s refuses with exactly its own words', (_name, schema, words) => {
    const names = { workoutName: 'Upper A', pickedFirstDueDay: day, ownFirstDueDay: null };
    const taken = Object.keys(HISTORY_REFUSAL).filter((reason) =>
      parses(schema, { ok: false, reason, ...names }),
    );
    expect(taken.sort()).toEqual([...words].sort());
  });

  it('gives each forgotten set its own clientId, up to the limit', () => {
    const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
    const call = (clientIds: string[], set: number | null = 1) =>
      parses(writes.addForgottenSetsSchema, {
        profilePublicId: profile,
        day,
        workoutPublicId: workout,
        sets: clientIds.map((one) => ({
          clientId: one,
          prescriptionPublicId: item,
          set,
          values,
        })),
      });
    const some = (n: number) => Array.from({ length: n }, (_, i) => id(i));
    expect(call(some(FORGOTTEN_SETS_MAX))).toBe(true);
    expect(call(some(FORGOTTEN_SETS_MAX + 1))).toBe(false);
    expect(call([])).toBe(false);
    expect(call([id(1), id(1)])).toBe(false);
    for (const set of [0, 21, null]) expect(call([id(1)], set), String(set)).toBe(false);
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

  it('corrects an extra distance with its unit, and sends no unit without an amount', () => {
    const read = (change: object) =>
      parses(writes.amendUnplannedSetSchema, { ...ids, entryPublicId: entry, ...change });
    expect(read({ sets: 1, amount: 2.5, unit: 'mi' })).toBe(true);
    expect(read({ sets: 1, amount: 2.5, unit: 'lb' })).toBe(false);
    expect(read({ sets: null, amount: null, unit: 'mi' })).toBe(false);
    expect(read({ values, unit: 'mi' })).toBe(false);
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

  it('🔴 brings nothing with `stale`, and a name and two days with `started`', () => {
    const stale = { ok: false, reason: 'stale', noteWords: 'Heels on a plate.' };
    for (const schema of [writes.setItemNoteResultSchema, writes.removeItemNoteResultSchema])
      expect(schema.parse(stale)).toEqual({ ok: false, reason: 'stale' });
    expect(parses(writes.restoreEntryResultSchema, { ok: false, reason: 'started' })).toBe(false);
    expect(carriedKeys(writes.RESTORE_CARRIES)).toEqual({
      started: ['workoutName', 'pickedFirstDueDay', 'ownFirstDueDay'],
    });
    expect(parses(writes.removeItemNoteResultSchema, { ok: false, reason: 'not_started' })).toBe(
      false,
    );
  });
});
