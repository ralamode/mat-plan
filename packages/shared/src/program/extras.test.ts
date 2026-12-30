import { describe, expect, it } from 'vitest';

import { SUPERVISION_KIND } from '../catalog/vocabulary';
import { TRACKING_TYPE, TRACKING_TYPES, type TrackingType } from '../movements';
import { QUANTITY_SLOT } from '../quantity-slots';
import { EXAMPLE } from '../test-support/contract-schemas';
import {
  LENGTH_UNITS,
  type LengthUnit,
  MAX_REPS_PER_SET,
  quantityCeiling,
  type Unit,
} from '../units';
import { PROGRAM_REFUSAL, TRANSPORT_REFUSALS, type TransportRefusal } from './actions';
import {
  dayExtraSchema,
  extraAmountFits,
  extraTakesUnit,
  extraUnit,
  ROW_REFUSALS,
  rowResultSchema,
  rowUntickSchema,
} from './day-shapes';
import { STARTER_SLUG } from './program-shapes';
import {
  addExtraSchema,
  copyStarterResultSchema,
  copyStarterSchema,
  extraResultSchema,
  removeExtraSchema,
  restoreExtraSchema,
} from './writes';

/** The extras' writes (Beta 1 spec K9) and the starter's (K11): chunk 0 plan, PR 2. */

const {
  profile: A_PROFILE,
  item: AN_ITEM,
  entry: AN_ENTRY,
  clientId: A_CLIENT_ID,
  program: A_PROGRAM,
  day: A_DAY,
  hideToken: A_HIDE_TOKEN,
} = EXAMPLE;

const anExtra = {
  clientId: A_CLIENT_ID,
  profilePublicId: A_PROFILE,
  day: A_DAY,
  itemPublicId: AN_ITEM,
};
const anUntick = { profilePublicId: A_PROFILE, day: A_DAY, entryPublicId: AN_ENTRY };
const anExtraSuccess = { ok: true, entryPublicId: AN_ENTRY, sets: 3, amount: 10, unit: null };

describe('extraAmountFits: which numbers an extra of each type takes (dayExtraSchema’s table)', () => {
  /** Per type: the unit sent and the one stored, a decimal, two sets, and the most one set takes. */
  const TABLE = {
    check: { stored: null, decimal: false, twoSets: false, most: null },
    reps: { stored: null, decimal: false, twoSets: true, most: MAX_REPS_PER_SET },
    weight_reps: { stored: null, decimal: false, twoSets: true, most: MAX_REPS_PER_SET },
    time_sets: { stored: 'sec', decimal: true, twoSets: true, most: quantityCeiling('sec')! },
    distance: {
      unit: 'mi',
      stored: 'mi',
      decimal: true,
      twoSets: true,
      most: quantityCeiling('mi')!,
    },
    // An extra's duration is in seconds, whatever unit the item logs in.
    duration: { stored: 'sec', decimal: true, twoSets: false, most: quantityCeiling('sec')! },
    count: { stored: 'count', decimal: false, twoSets: false, most: quantityCeiling('count')! },
  } satisfies Record<
    TrackingType,
    {
      unit?: LengthUnit;
      stored: Unit | null;
      decimal: boolean;
      twoSets: boolean;
      most: number | null;
    }
  >;

  it.each(TRACKING_TYPES)('%s', (type) => {
    const row: { unit?: LengthUnit } & (typeof TABLE)[TrackingType] = TABLE[type];
    const { unit, stored, decimal, twoSets, most } = row;
    const fits = (sets: number, amount: number) => extraAmountFits(type, { sets, amount, unit });
    expect(fits(1, 12)).toBe(most !== null);
    expect(fits(1, 12.5)).toBe(decimal);
    expect(fits(1, 12.125)).toBe(decimal);
    expect(fits(2, 12)).toBe(twoSets);
    if (most !== null) {
      expect(fits(1, most), 'the most').toBe(true);
      expect(fits(1, most + 1), 'past the most').toBe(false);
    }
    // No type takes zero, a negative, or more decimals than the column keeps (0.0004 is stored as 0).
    for (const amount of [0, -1, 0.0004, 1.0005])
      expect(fits(1, amount), String(amount)).toBe(false);
    // The unit the other way round: a distance with none, any other type with one.
    const wrong = unit === undefined ? ('mi' as const) : undefined;
    expect(extraAmountFits(type, { sets: 1, amount: 12, unit: wrong })).toBe(false);
    expect(extraTakesUnit(type)).toBe(unit !== undefined);
    expect(extraUnit(type, unit)).toBe(stored);
  });

  it('a distance sent with no unit has none, and is not given one', () => {
    expect(extraUnit('distance', undefined)).toBeNull();
    expect(extraAmountFits('distance', { sets: 1, amount: 12 })).toBe(false);
  });

  it.each(LENGTH_UNITS)('a distance in %s is held to that unit’s most', (unit) => {
    const amount = quantityCeiling(unit)!;
    expect(extraAmountFits('distance', { sets: 1, amount, unit })).toBe(true);
    expect(extraAmountFits('distance', { sets: 1, amount: amount + 1, unit })).toBe(false);
  });
});

describe('addExtra', () => {
  it('takes sets and an amount together, or neither, and refuses one alone', () => {
    expect(addExtraSchema.safeParse(anExtra).success).toBe(true);
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 3, amount: 10 }).success).toBe(true);
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 3 }).success).toBe(false);
    expect(addExtraSchema.safeParse({ ...anExtra, amount: 10 }).success).toBe(false);
  });

  it('takes a length unit with an amount, and refuses any other unit or one alone', () => {
    const sent = { ...anExtra, sets: 1, amount: 2 };
    for (const unit of LENGTH_UNITS)
      expect(addExtraSchema.parse({ ...sent, unit })).toEqual({ ...sent, unit });
    for (const unit of ['lb', 'sec', 'count', 'km', null])
      expect(addExtraSchema.safeParse({ ...sent, unit }).success, String(unit)).toBe(false);
    expect(addExtraSchema.safeParse({ ...anExtra, unit: 'mi' }).success).toBe(false);
  });

  it('bounds the amount as any stored quantity, and sets as any set number', () => {
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 3, amount: -1 }).success).toBe(false);
    // Above 0, as the prototype's sheet requires. Whole for reps is the writer's check (the type).
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 3, amount: 0 }).success).toBe(false);
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 3, amount: 10.5 }).success).toBe(true);
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 0, amount: 10 }).success).toBe(false);
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 1.5, amount: 10 }).success).toBe(false);
  });

  it('needs its clientId: one attempt, the entry’s client_id', () => {
    const { clientId: _, ...withoutId } = anExtra;
    expect(addExtraSchema.safeParse(withoutId).success).toBe(false);
  });
});

describe('removeExtra and restoreExtra', () => {
  it.each([
    ['removeExtra', removeExtraSchema],
    ['restoreExtra', restoreExtraSchema],
  ] as const)('%s is un-tick’s three fields and a clientId', (_, schema) => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      [...Object.keys(rowUntickSchema.shape), 'clientId'].sort(),
    );
    expect(schema.parse({ ...anUntick, clientId: A_CLIENT_ID })).toEqual({
      ...anUntick,
      clientId: A_CLIENT_ID,
    });
    // Without it, refused: each new write carries one (K12), even where G1 does not look it up.
    expect(schema.safeParse(anUntick).success).toBe(false);
  });
});

describe('an extra as a day lists it', () => {
  it('keeps the coach label and drops a target, which an extra does not have', () => {
    const listed = {
      itemPublicId: AN_ITEM,
      name: 'Grip',
      trackingType: TRACKING_TYPE.check,
      supervision: SUPERVISION_KIND.coach,
      unit: null,
      entryPublicId: AN_ENTRY,
      sets: null,
      amount: null,
    };
    const parsed = dayExtraSchema.parse({ ...listed, target: { reps: 8, quantities: [] } });
    expect(parsed).toEqual(listed);
    expect(parsed).not.toHaveProperty('target');
  });

  it('lists sets and an amount together, or neither, as addExtra sends them and the write answers', () => {
    const listed = {
      ...anExtraSuccess,
      itemPublicId: AN_ITEM,
      name: 'Grip',
      trackingType: TRACKING_TYPE.reps,
    };
    const { ok: _, ...asListed } = listed;
    expect(dayExtraSchema.safeParse(asListed).success).toBe(true);
    expect(dayExtraSchema.safeParse({ ...asListed, sets: null, amount: null }).success).toBe(true);
    expect(dayExtraSchema.safeParse({ ...asListed, amount: null }).success).toBe(false);
    expect(dayExtraSchema.safeParse({ ...asListed, sets: null }).success).toBe(false);
    expect(extraResultSchema.safeParse({ ...anExtraSuccess, amount: null }).success).toBe(false);
    expect(extraResultSchema.safeParse({ ...anExtraSuccess, sets: null }).success).toBe(false);
  });
});

describe('what an extra write answers', () => {
  it('takes every row refusal, and no other word', () => {
    for (const reason of ROW_REFUSALS) {
      expect(extraResultSchema.safeParse({ ok: false, reason }).success).toBe(true);
    }
    expect(
      extraResultSchema.safeParse({ ok: false, reason: PROGRAM_REFUSAL.started }).success,
    ).toBe(false);
  });

  it('is its own result: a stray values key is dropped, not kept', () => {
    // zod drops a key the schema does not name (chunk 0 plan F4); it does not refuse it.
    const parsed = extraResultSchema.parse({ ...anExtraSuccess, values: { quantities: [] } });
    expect(parsed).toEqual(anExtraSuccess);
    expect(parsed).not.toHaveProperty('values');
  });

  it('refuses a row’s success, so a row’s result cannot stand in for an extra’s', () => {
    const aRowSuccess = {
      ok: true,
      entryPublicId: AN_ENTRY,
      values: { reps: 8, quantities: [{ slot: QUANTITY_SLOT.primary, unit: 'lb', value: 25 }] },
    };
    // The premise: it is a row's success.
    expect(rowResultSchema.safeParse(aRowSuccess).success).toBe(true);
    expect(extraResultSchema.safeParse(aRowSuccess).success).toBe(false);
  });

  it('carries the token a Remove hid the extra at', () => {
    const removed = { ...anExtraSuccess, hiddenAt: A_HIDE_TOKEN };
    expect(extraResultSchema.parse(removed)).toEqual(removed);
  });
});

describe('copyStarter', () => {
  it('takes a clientId and nothing else: G1 has one starter', () => {
    expect(Object.keys(copyStarterSchema.shape)).toEqual(['clientId']);
    // Even a real slug is dropped: no input reads one at G1.
    expect(
      copyStarterSchema.parse({ clientId: A_CLIENT_ID, starterSlug: STARTER_SLUG.daily_five }),
    ).toStrictEqual({ clientId: A_CLIENT_ID });
  });

  it('answers the copy, and whether the household already had it (P12)', () => {
    for (const existed of [true, false]) {
      const answer = { ok: true, programPublicId: A_PROGRAM, existed };
      expect(copyStarterResultSchema.parse(answer)).toEqual(answer);
    }
    expect(
      copyStarterResultSchema.safeParse({ ok: true, programPublicId: A_PROGRAM }).success,
    ).toBe(false);
  });
});

describe('a transport’s refusal answers both new writes', () => {
  it.each(Object.values(TRANSPORT_REFUSALS))(
    '%s parses as an extra’s and a starter’s',
    (reason) => {
      const refusal: TransportRefusal = { ok: false, reason };
      expect(extraResultSchema.parse(refusal)).toEqual(refusal);
      expect(copyStarterResultSchema.parse(refusal)).toEqual(refusal);
    },
  );
});
