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
import { EMPTY_EXTRA, extraFields, extraText, readExtra } from './extra-values';

/** An extra's fields, read by `dayExtraSchema`'s table (Beta 1 K9; chunk 3a L1-4). */

const ID = '0190c3a2-7b2c-7000-8000-000000000001';
const text = (sets: string, amount: string) => ({ sets, amount });

describe('extraFields', () => {
  it('gives each type its fields: none for a check, one value for a duration or a count', () => {
    expect(extraFields(TRACKING_TYPE.check, null)).toBeNull();
    expect(extraFields(TRACKING_TYPE.reps, null)).toMatchObject({ sets: true, whole: true });
    expect(extraFields(TRACKING_TYPE.weight_reps, 'lb')).toMatchObject({ sets: true, whole: true });
    expect(extraFields(TRACKING_TYPE.time_sets, 'sec')).toMatchObject({ sets: true, whole: false });
    expect(extraFields(TRACKING_TYPE.distance, 'm')).toMatchObject({
      sets: true,
      amountLabel: EXTRA_COPY.distanceIn('m'),
    });
    // No unit: nothing to store the number in, so no field.
    expect(extraFields(TRACKING_TYPE.distance, null)).toBeNull();
    expect(extraFields(TRACKING_TYPE.duration, 'sec')).toEqual({
      sets: false,
      amountLabel: EXTRA_COPY.minutes,
      whole: false,
    });
    expect(extraFields(TRACKING_TYPE.count, 'count')).toMatchObject({ sets: false, whole: true });
  });
});

describe('readExtra', () => {
  it('both empty is a plain ✓; a check sends neither, whatever was typed', () => {
    expect(readExtra(TRACKING_TYPE.reps, null, EMPTY_EXTRA)).toEqual({ ok: true });
    expect(readExtra(TRACKING_TYPE.check, null, text('3', '10'))).toEqual({ ok: true });
  });

  it('one filled alone marks the empty one with "Fill in both…"', () => {
    expect(readExtra(TRACKING_TYPE.reps, null, text('3', ' '))).toEqual({
      ok: false,
      errors: { amount: EXTRA_COPY.err.both },
    });
    expect(readExtra(TRACKING_TYPE.reps, null, text('', '15'))).toEqual({
      ok: false,
      errors: { sets: EXTRA_COPY.err.both },
    });
  });

  it('refuses what the writer would: sets out of range, decimal reps, zero, past the column', () => {
    const sets = EXTRA_COPY.err.sets(MAX_SETS_PER_MOVEMENT);
    expect(readExtra(TRACKING_TYPE.reps, null, text('0', '5'))).toMatchObject({ errors: { sets } });
    expect(
      readExtra(TRACKING_TYPE.reps, null, text(String(MAX_SETS_PER_MOVEMENT + 1), '5')),
    ).toMatchObject({ errors: { sets } });
    expect(readExtra(TRACKING_TYPE.reps, null, text('3', '10.5'))).toMatchObject({
      errors: { amount: EXTRA_COPY.err.reps(MAX_REPS_PER_SET) },
    });
    expect(readExtra(TRACKING_TYPE.time_sets, 'sec', text('3', '0'))).toMatchObject({
      errors: { amount: EXTRA_COPY.err.seconds },
    });
    expect(
      readExtra(TRACKING_TYPE.distance, 'm', text('1', String(MAX_STORABLE_QUANTITY + 1))),
    ).toMatchObject({ errors: { amount: EXTRA_COPY.err.distance } });
    expect(readExtra(TRACKING_TYPE.count, 'count', text('', '2.5'))).toMatchObject({
      errors: { amount: EXTRA_COPY.err.howMany(MAX_REPS_PER_SET) },
    });
  });

  it('refuses reps past the most one set may log, which the writer answers bad_value', () => {
    for (const type of [TRACKING_TYPE.reps, TRACKING_TYPE.weight_reps]) {
      expect(readExtra(type, null, text('3', String(MAX_REPS_PER_SET)))).toMatchObject({
        ok: true,
      });
      expect(readExtra(type, null, text('3', String(MAX_REPS_PER_SET + 1)))).toEqual({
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
      expect(readExtra(TRACKING_TYPE.duration, 'sec', text('9', typed)), typed).toEqual({
        ok: true,
        sets: 1,
        amount,
      });
    }
    expect(readExtra(TRACKING_TYPE.duration, 'sec', text('', '1441'))).toEqual({
      ok: false,
      errors: { amount: EXTRA_COPY.err.minutes },
    });
  });

  it('a count is one value, sent with one set', () => {
    expect(readExtra(TRACKING_TYPE.count, 'count', text('', '12'))).toEqual({
      ok: true,
      sets: 1,
      amount: 12,
    });
  });

  it('refuses a distance past its unit’s ceiling; with no unit it is a plain ✓', () => {
    const error = { ok: false, errors: { amount: EXTRA_COPY.err.distance } };
    expect(readExtra(TRACKING_TYPE.distance, 'mi', text('1', '100'))).toMatchObject({ ok: true });
    expect(readExtra(TRACKING_TYPE.distance, 'mi', text('1', '101'))).toEqual(error);
    expect(readExtra(TRACKING_TYPE.distance, null, text('1', '100'))).toEqual({ ok: true });
  });

  it('whatever it accepts, `addExtra`’s own schema accepts too, for every type', () => {
    for (const type of TRACKING_TYPES) {
      const unit =
        type === TRACKING_TYPE.distance ? 'm' : type === TRACKING_TYPE.count ? 'count' : null;
      const read = readExtra(type, unit, text('3', '12'));
      expect(read.ok, type).toBe(true);
      if (!read.ok) continue;
      const input = {
        clientId: ID,
        profilePublicId: ID,
        day: '2026-12-11',
        itemPublicId: ID,
        ...(read.sets === undefined ? {} : { sets: read.sets, amount: read.amount }),
      };
      expect(addExtraSchema.safeParse(input).success, type).toBe(true);
    }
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
    expect(extraText(extra({ sets: null, amount: null }))).toBe(EXTRA_COPY.plain);
  });
});
