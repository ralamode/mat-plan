import { describe, expect, it } from 'vitest';

import { DAY_COPY, WEIGHT_COPY } from './day-copy';

const { basisSaid, kindSaid } = WEIGHT_COPY;
const SET = DAY_COPY.setLabel('Squat', 2);

describe('a weight field’s name (L1, L16)', () => {
  it('says the kind, the unit and the basis', () => {
    expect(WEIGHT_COPY.field(SET, 'pounds', { kind: kindSaid.vest })).toBe(
      'Squat set 2, vest, in pounds',
    );
    expect(WEIGHT_COPY.field(SET, 'pounds', { basis: basisSaid.each_hand })).toBe(
      'Squat set 2, in pounds, each hand',
    );
  });

  it('has a word for each stored kind and basis', () => {
    expect(kindSaid).toEqual({
      held: 'held weight',
      pack: 'backpack',
      vest: 'vest',
      ankle: 'ankle weights',
      wrist: 'wrist weights',
      ankle_wrist: 'ankle and wrist weights',
    });
    expect(basisSaid).toEqual({ total: 'total', each_hand: 'each hand', each_side: 'each side' });
  });

  it('is today’s name when a column has neither', () => {
    expect(WEIGHT_COPY.field(SET, 'pounds')).toBe(DAY_COPY.fieldLabel(SET, 'pounds'));
  });

  it('differs for every kind, so two columns in a row never share one', () => {
    const names = [undefined, ...Object.values(kindSaid)].map((kind) =>
      WEIGHT_COPY.field(SET, 'pounds', { kind }),
    );
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('a weight as a ✓ says it (L2, L4)', () => {
  it('keeps the kind, the basis and the source with their own number', () => {
    expect(WEIGHT_COPY.value('20 pounds', { kind: kindSaid.vest })).toBe('vest 20 pounds');
    const each = WEIGHT_COPY.value('25 pounds', { basis: basisSaid.each_hand });
    expect(each).toBe('25 pounds each hand');
    expect(WEIGHT_COPY.copied(each, 1)).toBe('25 pounds each hand copied from set 1');
    expect(WEIGHT_COPY.prescribed('25 pounds')).toBe('25 pounds as prescribed');
    expect(WEIGHT_COPY.last('25 pounds')).toBe('25 pounds as last time');
    expect(WEIGHT_COPY.noKind(kindSaid.ankle)).toBe('no ankle weights');
  });

  it('names both columns in order', () => {
    expect(WEIGHT_COPY.header(WEIGHT_COPY.noKindSaid, kindSaid.vest)).toBe(
      'Weights, left to right: main weight, then vest',
    );
  });
});

describe('a weight added after sets are logged (L8)', () => {
  it('names one set', () => {
    expect(WEIGHT_COPY.late([1])).toBe(
      'Set 1 is already logged and stays logged. If it had this weight too, type it in that set’s new field.',
    );
  });

  it('names each logged set, never a range over one still to do', () => {
    expect(WEIGHT_COPY.late([1, 3])).toBe(
      'Sets 1 and 3 are already logged and stay logged. If they had this weight too, type it in each set’s new field.',
    );
  });
});
