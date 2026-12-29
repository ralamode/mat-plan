import { addExtraSchema } from '@mat-plan/shared/program/writes';
import {
  MAX_REPS_PER_SET,
  MAX_SETS_PER_MOVEMENT,
  MAX_STORABLE_QUANTITY,
  TRACKING_TYPE,
  TRACKING_TYPES,
} from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import { EXTRA_COPY } from './day-copy';
import {
  EMPTY_EXTRA,
  errorsAfterChange,
  extraFields,
  extraText,
  readExtra,
  type ExtraText,
} from './extra-values';

/** An extra's fields, read by `dayExtraSchema`'s table (Beta 1 K9; chunk 3a L1-4). */

const MOST_MILES = EXTRA_COPY.err.distanceMost('100 mi');
const ID = '0190c3a2-7b2c-7000-8000-000000000001';
const text = (sets: string, amount: string, unit: ExtraText['unit'] = '') => ({
  sets,
  amount,
  unit,
});

describe('extraFields', () => {
  it('gives each type its fields: none for a check, one value for a duration or a count', () => {
    expect(extraFields(TRACKING_TYPE.check)).toBeNull();
    expect(extraFields(TRACKING_TYPE.reps)).toMatchObject({ sets: true, whole: true });
    expect(extraFields(TRACKING_TYPE.weight_reps)).toMatchObject({ sets: true, whole: true });
    expect(extraFields(TRACKING_TYPE.time_sets)).toMatchObject({ sets: true, whole: false });
    expect(extraFields(TRACKING_TYPE.distance)).toMatchObject({
      sets: true,
      amountLabel: EXTRA_COPY.distance,
      whole: false,
      unit: true,
    });
    expect(extraFields(TRACKING_TYPE.duration)).toEqual({
      sets: false,
      amountLabel: EXTRA_COPY.minutes,
      whole: false,
      unit: false,
    });
    expect(extraFields(TRACKING_TYPE.count)).toMatchObject({ sets: false, whole: true });
  });
});

describe('readExtra', () => {
  it('both empty is a plain ✓; a check sends neither, whatever was typed', () => {
    expect(readExtra(TRACKING_TYPE.reps, EMPTY_EXTRA)).toEqual({ ok: true });
    expect(readExtra(TRACKING_TYPE.check, text('3', '10'))).toEqual({ ok: true });
  });

  it('one filled alone marks the empty one with "Fill in both…"', () => {
    expect(readExtra(TRACKING_TYPE.reps, text('3', ' '))).toEqual({
      ok: false,
      errors: { amount: EXTRA_COPY.err.both },
    });
    expect(readExtra(TRACKING_TYPE.reps, text('', '15'))).toEqual({
      ok: false,
      errors: { sets: EXTRA_COPY.err.both },
    });
  });

  it('refuses what the writer would: sets out of range, decimal reps, zero, past the column', () => {
    const sets = EXTRA_COPY.err.sets(MAX_SETS_PER_MOVEMENT);
    expect(readExtra(TRACKING_TYPE.reps, text('0', '5'))).toMatchObject({ errors: { sets } });
    expect(
      readExtra(TRACKING_TYPE.reps, text(String(MAX_SETS_PER_MOVEMENT + 1), '5')),
    ).toMatchObject({ errors: { sets } });
    expect(readExtra(TRACKING_TYPE.reps, text('3', '10.5'))).toMatchObject({
      errors: { amount: EXTRA_COPY.err.reps(MAX_REPS_PER_SET) },
    });
    expect(readExtra(TRACKING_TYPE.time_sets, text('3', '0'))).toMatchObject({
      errors: { amount: EXTRA_COPY.err.seconds },
    });
    expect(readExtra(TRACKING_TYPE.count, text('', '2.5'))).toMatchObject({
      errors: { amount: EXTRA_COPY.err.howMany(MAX_REPS_PER_SET) },
    });
  });

  it('refuses reps past the most one set may log, which the writer answers bad_value', () => {
    for (const type of [TRACKING_TYPE.reps, TRACKING_TYPE.weight_reps]) {
      expect(readExtra(type, text('3', String(MAX_REPS_PER_SET)))).toMatchObject({
        ok: true,
      });
      expect(readExtra(type, text('3', String(MAX_REPS_PER_SET + 1)))).toEqual({
        ok: false,
        errors: { amount: EXTRA_COPY.err.reps(MAX_REPS_PER_SET) },
      });
    }
  });

  it('a duration is typed in minutes and sent in seconds, one value with one set', () => {
    for (const [typed, amount] of [
      ['45', 2700],
      ['22.5', 1350],
      ['0.333', 19.98],
      ['1440', 86_400],
    ] as const) {
      expect(readExtra(TRACKING_TYPE.duration, text('9', typed)), typed).toEqual({
        ok: true,
        sets: 1,
        amount,
      });
    }
    expect(readExtra(TRACKING_TYPE.duration, text('', '1441'))).toEqual({
      ok: false,
      errors: { amount: EXTRA_COPY.err.minutes },
    });
  });

  it('a count is one value, sent with one set', () => {
    expect(readExtra(TRACKING_TYPE.count, text('', '12'))).toEqual({
      ok: true,
      sets: 1,
      amount: 12,
    });
  });

  it('a distance is sent with the unit picked, and with Sets empty it is one set', () => {
    const { distance } = TRACKING_TYPE;
    expect(readExtra(distance, text('', '2', 'mi'))).toEqual({
      ok: true,
      sets: 1,
      amount: 2,
      unit: 'mi',
    });
    expect(readExtra(distance, text('3', '40', 'yd'))).toEqual({
      ok: true,
      sets: 3,
      amount: 40,
      unit: 'yd',
    });
    // A unit picked with no number is still a plain ✓, and is not sent.
    expect(readExtra(distance, text('', '', 'mi'))).toEqual({ ok: true });
  });

  it.each([
    ['no unit picked', text('', '2'), { unit: EXTRA_COPY.err.unit }],
    ['Sets with no distance', text('3', '', 'mi'), { amount: EXTRA_COPY.err.distanceEmpty }],
    ['not a number', text('', 'far', 'mi'), { amount: EXTRA_COPY.err.distance }],
    ['zero, before the missing unit', text('', '0'), { amount: EXTRA_COPY.err.distance }],
    ['too many decimals', text('', '3.1071', 'mi'), { amount: EXTRA_COPY.err.distanceDecimals }],
    ['past the most in miles', text('', '150', 'mi'), { amount: MOST_MILES }],
    [
      'bad Sets and no unit, both marked',
      text('0', '2'),
      { sets: EXTRA_COPY.err.sets(MAX_SETS_PER_MOVEMENT), unit: EXTRA_COPY.err.unit },
    ],
  ])('a distance refused: %s', (_case, typed, errors) => {
    expect(readExtra(TRACKING_TYPE.distance, typed)).toEqual({ ok: false, errors });
  });

  it('refuses a distance past its unit’s most, and takes the most itself', () => {
    const { distance } = TRACKING_TYPE;
    expect(readExtra(distance, text('1', '100', 'mi'))).toMatchObject({ ok: true });
    expect(readExtra(distance, text('1', '101', 'mi'))).toEqual({
      ok: false,
      errors: { amount: MOST_MILES },
    });
    expect(readExtra(distance, text('1', String(MAX_STORABLE_QUANTITY + 1), 'm'))).toMatchObject({
      errors: { amount: EXTRA_COPY.err.distanceMost('10000 m') },
    });
  });

  it('the most is the picked unit’s: 150 is too far in miles and not in metres', () => {
    expect(MOST_MILES).toBe('Distance: at most 100 mi. Check the number and the unit.');
    expect(readExtra(TRACKING_TYPE.distance, text('', '150', 'm'))).toMatchObject({ ok: true });
  });

  it('whatever it accepts, `addExtra`’s own schema accepts too, for every type', () => {
    for (const type of TRACKING_TYPES) {
      const read = readExtra(type, text('3', '12', 'm'));
      expect(read.ok, type).toBe(true);
      if (!read.ok) continue;
      const input = {
        clientId: ID,
        profilePublicId: ID,
        day: '2026-12-11',
        itemPublicId: ID,
        ...{ sets: read.sets, amount: read.amount, unit: read.unit },
      };
      expect(addExtraSchema.safeParse(input).success, type).toBe(true);
    }
  });
});

describe('errorsAfterChange', () => {
  const { distance } = TRACKING_TYPE;

  it('a pick clears "choose one", and a "too far" the new unit allows', () => {
    const noUnit = { unit: EXTRA_COPY.err.unit };
    expect(errorsAfterChange(distance, noUnit, text('', '2', 'mi'))).toEqual({});
    expect(errorsAfterChange(distance, { amount: MOST_MILES }, text('', '150', 'm'))).toEqual({});
  });

  it('keeps what is still wrong, in the new unit’s words, and marks nothing new', () => {
    expect(errorsAfterChange(distance, { amount: MOST_MILES }, text('', '6000', 'ft'))).toEqual({
      amount: EXTRA_COPY.err.distanceMost('5280 ft'),
    });
    const noUnit = { unit: EXTRA_COPY.err.unit };
    expect(errorsAfterChange(distance, noUnit, text('', '150', 'mi'))).toEqual({});
  });
});

describe('extraText', () => {
  const extra = (over: Partial<Parameters<typeof extraText>[0]>) => ({
    trackingType: TRACKING_TYPE.reps,
    sets: 3,
    amount: 15,
    unit: null,
    ...over,
  });

  it('reads as the card shows it', () => {
    expect(extraText(extra({}))).toBe('3 × 15');
    expect(
      extraText(extra({ trackingType: TRACKING_TYPE.time_sets, amount: 30, unit: 'sec' })),
    ).toBe('3 × 30 s');
    expect(extraText(extra({ trackingType: TRACKING_TYPE.distance, amount: 100, unit: 'm' }))).toBe(
      '3 × 100 m',
    );
    expect(
      extraText(
        extra({ trackingType: TRACKING_TYPE.duration, sets: 1, amount: 1350, unit: 'sec' }),
      ),
    ).toBe('22.5 min');
    const distance = { trackingType: TRACKING_TYPE.distance, unit: 'mi' } as const;
    expect(extraText(extra({ ...distance, sets: 1, amount: 2 }))).toBe('2 mi');
    expect(extraText(extra({ sets: 1 }))).toBe('1 × 15');
    expect(extraText(extra({ sets: null, amount: null }))).toBe(EXTRA_COPY.plain);
  });
});
