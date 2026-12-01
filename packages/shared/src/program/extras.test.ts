import { describe, expect, it } from 'vitest';

import { SUPERVISION_KIND } from '../catalog/vocabulary';
import { TRACKING_TYPE } from '../movements';
import { QUANTITY_SLOT } from '../quantity-slots';
import { TRANSPORT_REFUSALS, type TransportRefusal } from './actions';
import {
  addExtraSchema,
  dayExtraSchema,
  extraResultSchema,
  removeExtraSchema,
  restoreExtraSchema,
  ROW_REFUSALS,
  rowResultSchema,
  rowUntickSchema,
} from './day-shapes';
import { fixtureIds } from './fixtures';
import { copyStarterResultSchema, copyStarterSchema } from './program-shapes';

/** The extras' writes (Beta 1 spec K9) and the starter's (K11): chunk 0 plan, PR 2. */

const A_PROFILE = fixtureIds.athlete('a1');
const AN_ITEM = fixtureIds.item('grip');
const AN_ENTRY = fixtureIds.entry(1);
const A_CLIENT_ID = fixtureIds.entry(7001);
const A_PROGRAM = fixtureIds.program('p1');
const A_DAY = '2026-11-14';

const anExtra = {
  clientId: A_CLIENT_ID,
  profilePublicId: A_PROFILE,
  day: A_DAY,
  itemPublicId: AN_ITEM,
};
const anUntick = { profilePublicId: A_PROFILE, day: A_DAY, entryPublicId: AN_ENTRY };
const anExtraSuccess = { ok: true, entryPublicId: AN_ENTRY, sets: 3, amount: 10, unit: null };

describe('addExtra', () => {
  it('takes sets and an amount together, or neither, and refuses one alone', () => {
    expect(addExtraSchema.safeParse(anExtra).success).toBe(true);
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 3, amount: 10 }).success).toBe(true);
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 3 }).success).toBe(false);
    expect(addExtraSchema.safeParse({ ...anExtra, amount: 10 }).success).toBe(false);
  });

  it('bounds the amount as any stored quantity, and sets as any set number', () => {
    expect(addExtraSchema.safeParse({ ...anExtra, sets: 3, amount: -1 }).success).toBe(false);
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
});

describe('what an extra write answers', () => {
  it('takes every row refusal, and no other word', () => {
    for (const reason of ROW_REFUSALS) {
      expect(extraResultSchema.safeParse({ ok: false, reason }).success).toBe(true);
    }
    expect(extraResultSchema.safeParse({ ok: false, reason: 'started' }).success).toBe(false);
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
    const removed = { ...anExtraSuccess, hiddenAt: '2026-11-14T15:04:05.123456Z' };
    expect(extraResultSchema.parse(removed)).toEqual(removed);
  });
});

describe('copyStarter', () => {
  it('takes a clientId and nothing else: G1 has one starter', () => {
    expect(Object.keys(copyStarterSchema.shape)).toEqual(['clientId']);
    expect(copyStarterSchema.parse({ clientId: A_CLIENT_ID, starterSlug: 'daily-five' })).toEqual({
      clientId: A_CLIENT_ID,
    });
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
