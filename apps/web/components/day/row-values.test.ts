import { QUANTITY_SLOT, quantityCeiling, UNIT_CODES, type DayItem } from '@mat-plan/shared';
import { everyTypeOnce } from '@mat-plan/shared/program/fixtures';
import { describe, expect, it } from 'vitest';

import { DAY_COPY } from './day-copy';
import { rowUnitLine } from './row-parts';

import {
  changeableFields,
  itemOtherUnit,
  changedText,
  copyNote,
  fieldText,
  formatRowValues,
  loggedInOtherUnit,
  otherUnitLoad,
  previousParts,
  readAmend,
  placeholderOf,
  readTyped,
  sameValues,
  textOf,
} from './row-values';

const primary = QUANTITY_SLOT.primary;
/** A row's fields with only the quantity typed. */
const q = (quantity: string) => ({ quantity, reps: '' });

const item = (name: string): DayItem => {
  const found = everyTypeOnce.workouts[0]!.items.find((i) => i.name === name);
  if (!found) throw new Error(`no item ${name}`);
  return found;
};
const splits = item('Splits stretch'); // duration, 5 min
const grip = item('Grip: rice bucket'); // check
const noTarget: DayItem = { ...splits, target: { reps: null, quantities: [] } };

describe('readTyped', () => {
  it('an empty field sends nothing and shows the prescription (plan D13)', () => {
    expect(readTyped(splits, q('  '))).toEqual({
      ok: true,
      values: { quantities: [] },
      shown: { quantities: [{ slot: primary, unit: 'min', value: 5 }] },
      empty: true,
      copiedFrom: null,
    });
  });

  it('an empty field with no prescribed number asks for one', () => {
    expect(readTyped(noTarget, q(''))).toEqual({
      ok: false,
      problem: 'missing',
      field: 'quantity',
    });
  });

  it('a Check sends nothing, whatever the text', () => {
    expect(readTyped(grip, q('x'))).toMatchObject({ ok: true, values: { quantities: [] } });
  });

  it.each(['-5', '1e3', '0x10', '5 min', '.', '5..5', '5.', '5.1234'])(
    'refuses %s as not a number',
    (text) => {
      expect(readTyped(splits, q(text))).toEqual({
        ok: false,
        problem: 'not_a_number',
        field: 'quantity',
      });
    },
  );

  it('refuses a number past the unit’s ceiling, and takes the ceiling itself', () => {
    expect(readTyped(splits, q('1441'))).toEqual({
      ok: false,
      problem: 'out_of_range',
      field: 'quantity',
    });
    expect(readTyped(splits, q('1440'))).toMatchObject({ ok: true, empty: false });
  });

  it('refuses any typed number in a unit with no declared ceiling (`quantityCeiling`’s rule)', () => {
    // Whichever unit has no ceiling today (step 3 gave `count` one): found, not named.
    const uncapped = UNIT_CODES.find((unit) => quantityCeiling(unit) === undefined);
    expect(uncapped, 'every unit has a ceiling now: this test has nothing to hold').toBeDefined();
    const noCeiling: DayItem = { ...item('Vest weight'), unit: uncapped! };
    expect(readTyped(noCeiling, q('3'))).toEqual({
      ok: false,
      problem: 'out_of_range',
      field: 'quantity',
    });
  });

  it.each([
    ['7', 7],
    [' 7.5 ', 7.5],
    ['.5', 0.5],
    ['5.125', 5.125],
    ['0', 0],
  ])('reads %s as %d in the item’s unit', (text, value) => {
    expect(readTyped(splits, q(text))).toMatchObject({
      ok: true,
      values: { quantities: [{ slot: primary, unit: 'min', value }] },
      empty: false,
    });
  });
});

describe('readTyped on a set with reps', () => {
  const bench = item('DB bench press'); // weight × reps, 4 × 8 @ 25 lb
  const pushUps = item('Push-ups'); // reps, 3 × 15

  it('both fields empty: sends nothing, shows the prescription’s load and whole reps', () => {
    expect(readTyped(bench, { quantity: '', reps: '' })).toEqual({
      ok: true,
      values: { quantities: [] },
      shown: { quantities: [{ slot: primary, unit: 'lb', value: 25 }], reps: 8 },
      empty: true,
      copiedFrom: null,
    });
  });

  it('typed reps and an empty load: sends the reps, the writer fills the load', () => {
    expect(readTyped(bench, { quantity: '', reps: '6' })).toMatchObject({
      ok: true,
      values: { quantities: [], reps: 6 },
      shown: { quantities: [{ value: 25 }], reps: 6 },
      empty: false,
    });
  });

  it.each(['6.5', '-6', '6 reps', '1e1'])('refuses %s as reps, by the reps field', (reps) => {
    expect(readTyped(pushUps, { quantity: '', reps })).toEqual({
      ok: false,
      problem: 'not_a_number',
      field: 'reps',
    });
  });

  it('refuses reps past the strength set’s limit', () => {
    expect(readTyped(pushUps, { quantity: '', reps: '1001' })).toMatchObject({
      ok: false,
      problem: 'out_of_range',
      field: 'reps',
    });
  });

  it('empty reps where the prescription’s are not whole asks for them', () => {
    const perSide: DayItem = { ...pushUps, target: { ...pushUps.target, reps: null } };
    expect(readTyped(perSide, { quantity: '', reps: '' })).toEqual({
      ok: false,
      problem: 'missing',
      field: 'reps',
    });
  });

  it('a set’s values as text, and a field’s text', () => {
    const set = { quantities: [{ slot: primary, unit: 'lb' as const, value: 22.5 }], reps: 10 };
    expect(formatRowValues(set)).toBe('22.5 lb × 10');
    expect(formatRowValues({ quantities: [], reps: 15 })).toBe('15');
    expect(fieldText(bench, set, 'quantity')).toBe('22.5');
    expect(fieldText(bench, set, 'reps')).toBe('10');
    expect(textOf(bench, set)).toEqual({ quantity: '22.5', reps: '10' });
  });

  it('a seconds quantity is spelled as the prescription spells it', () => {
    expect(formatRowValues({ quantities: [{ slot: primary, unit: 'sec', value: 30 }] })).toBe(
      '30 s',
    );
  });
});

describe('L15: PREVIOUS never shows a bare number beside a weight column', () => {
  const bench = item('DB bench press'); // weight × reps, in lb
  const pushUps = item('Push-ups'); // reps
  const repsOnly = { quantities: [], reps: 15 };

  it('a set logged with reps and no load reads "no weight × 15" beside a weight column', () => {
    expect(previousParts(bench, repsOnly)).toEqual([DAY_COPY.noWeight, '× 15']);
    expect(previousParts({ ...bench, unit: 'kg' }, repsOnly)).toEqual([DAY_COPY.noWeight, '× 15']);
  });

  it('a bare count stays where there is no weight column (Reps), and a load is shown as logged', () => {
    expect(previousParts(pushUps, repsOnly)).toEqual(['15']);
    const loaded = { quantities: [{ slot: primary, unit: 'lb' as const, value: 22.5 }], reps: 10 };
    expect(previousParts(bench, loaded)).toEqual(['22.5 lb', '× 10']);
  });

  it('time already carries its unit, and a quantity column that is not a weight never says "no weight"', () => {
    const plank: DayItem = { ...bench, trackingType: 'time_sets', unit: 'sec' };
    expect(
      previousParts(plank, { quantities: [{ slot: primary, unit: 'sec', value: 30 }] }),
    ).toEqual(['30 s']);
    expect(previousParts(plank, repsOnly)).toEqual(['15']);
  });
});

describe('sameValues, textOf and formatRowValues', () => {
  const five = { quantities: [{ slot: primary, unit: 'min' as const, value: 5 }] };

  it('5 and 5.0 are one value', () => {
    const typed = readTyped(splits, q('5.0'));
    expect(typed.ok && sameValues(typed.values, five)).toBe(true);
    expect(sameValues(five, { quantities: [] })).toBe(false);
  });

  it('a row’s values as field text and as display text', () => {
    expect(textOf(splits, five)).toEqual(q('5'));
    expect(textOf(grip, { quantities: [] })).toEqual(q(''));
    expect(formatRowValues(five)).toBe('5 min');
    expect(formatRowValues({ quantities: [{ slot: primary, unit: 'count', value: 12 }] })).toBe(
      '12',
    );
  });
});

describe('readAmend (Change, 13b-ii)', () => {
  const bench: DayItem = {
    ...splits,
    name: 'DB bench press',
    trackingType: 'weight_reps',
    unit: 'lb',
    target: { reps: 8, quantities: [{ slot: primary, unit: 'lb', value: 25 }] },
  };
  const logged = { quantities: [{ slot: primary, unit: 'lb' as const, value: 27.5 }], reps: 8 };

  it('sends every number, the typed ones and the rest as logged', () => {
    expect(readAmend(bench, { quantity: '30', reps: '8' }, logged)).toEqual({
      send: { quantities: [{ slot: primary, unit: 'lb', value: 30 }], reps: 8 },
      kept: [],
    });
  });

  it('a blank keeps its own logged number, never the prescription, and the other field is sent', () => {
    expect(readAmend(bench, { quantity: '30', reps: '' }, logged)).toEqual({
      send: { quantities: [{ slot: primary, unit: 'lb', value: 30 }], reps: 8 },
      kept: [{ field: 'reps', problem: 'missing', typed: '' }],
    });
  });

  it('nothing to send when no number moved, or none could be read', () => {
    expect(readAmend(bench, { quantity: '27.50', reps: '8' }, logged).send).toBeNull();
    expect(readAmend(bench, { quantity: 'x', reps: '8.5' }, logged)).toEqual({
      send: null,
      kept: [
        { field: 'quantity', problem: 'not_a_number', typed: 'x' },
        { field: 'reps', problem: 'not_a_number', typed: '8.5' },
      ],
    });
  });

  it('🔴 never sends what the amend writer refuses, whoever calls it: a number the type has no field for', () => {
    // A second quantity, in a slot weight × reps does not have: readAmend carries the row's other
    // quantities over untouched, so only the writer's rule stops it going out.
    const extra = {
      quantities: [
        ...logged.quantities,
        { slot: QUANTITY_SLOT.distance, unit: 'yd' as const, value: 40 },
      ],
      reps: 8,
    };
    expect(readAmend(bench, { quantity: '30', reps: '8' }, extra).send).toBeNull();
  });

  it('empty load and reps, reps not whole: asks for the reps, which the prescription cannot fill', () => {
    const ranged: DayItem = { ...bench, target: { ...bench.target, reps: null } };
    expect(readTyped(ranged, { quantity: '', reps: '' })).toEqual({
      ok: false,
      problem: 'missing',
      field: 'reps',
    });
  });

  it('a blank field the prescription cannot fill is named before a bad number after it', () => {
    const noLoad: DayItem = { ...bench, target: { reps: 8, quantities: [] } };
    expect(readTyped(noLoad, { quantity: '', reps: 'x' })).toEqual({
      ok: false,
      problem: 'missing',
      field: 'quantity',
    });
  });

  it('a row missing a number its type has, or over the ceiling, is not changed in place', () => {
    expect(changeableFields(bench, { quantities: logged.quantities })).toEqual([]); // no reps
    const over = quantityCeiling('lb')! + 1;
    expect(
      changeableFields(bench, {
        quantities: [{ slot: primary, unit: 'lb', value: over }],
        reps: 8,
      }),
    ).toEqual([]);
  });

  it('a load over the unit’s ceiling is kept, not sent', () => {
    const over = String(quantityCeiling('lb')! + 1);
    expect(readAmend(bench, { quantity: over, reps: '8' }, logged)).toEqual({
      send: null,
      kept: [{ field: 'quantity', problem: 'out_of_range', typed: over }],
    });
  });

  it('🔴 a row logged in another unit offers its reps only, never its load (12d-iii, D44)', () => {
    expect(changeableFields(bench, logged)).toEqual(['quantity', 'reps']);
    expect(changeableFields({ ...bench, unit: 'kg' }, logged)).toEqual(['reps']);
    expect(changeableFields(grip, { quantities: [] })).toEqual([]);
    // Logged as reps only, on what is now weight × reps: no load to send.
    expect(changeableFields(bench, { quantities: [], reps: 8 })).toEqual([]);
    // Logged as another type (reps on what is now a Duration): no numbers it no longer has.
    expect(
      changeableFields(splits, {
        quantities: logged.quantities.map((q) => ({ ...q, unit: 'min' as const })),
        reps: 8,
      }),
    ).toEqual([]);
    // Over the logged unit's ceiling, judged in that unit as the writer does (C28): nothing.
    const over = quantityCeiling('lb')! + 1;
    expect(
      changeableFields(
        { ...bench, unit: 'kg' },
        { quantities: [{ slot: primary, unit: 'lb', value: over }], reps: 8 },
      ),
    ).toEqual([]);
  });

  it('a distance logged in another unit has no reps to offer: it stays text (12d-iii, D44)', () => {
    const sprint: DayItem = {
      ...splits,
      name: 'Sprints',
      trackingType: 'distance',
      unit: 'm',
      target: { reps: null, quantities: [{ slot: QUANTITY_SLOT.distance, unit: 'm', value: 40 }] },
    };
    const inYards = {
      quantities: [{ slot: QUANTITY_SLOT.distance, unit: 'yd' as const, value: 40 }],
    };
    expect(changeableFields({ ...sprint, unit: 'yd' }, inYards)).toEqual(['quantity']);
    expect(changeableFields(sprint, inYards)).toEqual([]);
  });

  it('🔴 a reps-only Change sends the load as logged, in its own unit, judged in that unit', () => {
    const benchKg: DayItem = { ...bench, unit: 'kg' };
    // The load's field is absent (textOf leaves it out): only the reps are read.
    expect(readAmend(benchKg, { quantity: '', reps: '6' }, logged, ['reps'])).toEqual({
      send: { quantities: logged.quantities, reps: 6 },
      kept: [],
    });
    // Unchanged reps send nothing; a bad number keeps the logged one, and names only the reps.
    expect(readAmend(benchKg, { quantity: '', reps: '8' }, logged, ['reps'])).toEqual({
      send: null,
      kept: [],
    });
    expect(readAmend(benchKg, { quantity: '', reps: 'x' }, logged, ['reps'])).toEqual({
      send: null,
      kept: [{ field: 'reps', problem: 'not_a_number', typed: 'x' }],
    });
    // Without the fields shown, the hidden load reads as blank and the kg item refuses the lb row:
    // the typed reps would vanish. That is why the fields are passed.
    expect(readAmend(benchKg, { quantity: '', reps: '6' }, logged).send).toBeNull();
  });

  it('the Changed line prints only what moved', () => {
    const to = { ...logged, quantities: [{ ...logged.quantities[0]!, value: 30 }] };
    expect(changedText(bench, logged, to)).toEqual({ from: '27.5 lb', to: '30 lb' });
    expect(changedText(bench, logged, { ...logged, reps: 6 })).toEqual({ from: '8', to: '6 reps' });
    expect(changedText(bench, logged, { ...to, reps: 6 })).toEqual({
      from: '27.5 lb × 8',
      to: '30 lb × 6',
    });
  });
});

describe('H9 (12d-ii): a load logged in another unit is typed again, never filled', () => {
  const benchKg: DayItem = {
    ...splits,
    name: 'DB bench press',
    trackingType: 'weight_reps',
    unit: 'kg',
    target: { reps: 8, quantities: [{ slot: primary, unit: 'kg', value: 30 }] },
  };
  const loggedLb = { quantities: [{ slot: primary, unit: 'lb' as const, value: 27.5 }], reps: 8 };
  const loggedKg = { quantities: [{ slot: primary, unit: 'kg' as const, value: 12.5 }], reps: 8 };

  it('names the other unit’s load, and nothing for one in the item’s unit', () => {
    expect(otherUnitLoad(benchKg, loggedLb)).toBe('27.5 lb');
    expect(loggedInOtherUnit(benchKg, loggedLb)).toBe(true);
    expect(otherUnitLoad(benchKg, loggedKg)).toBeNull();
    expect(loggedInOtherUnit(benchKg, { quantities: [], reps: 8 })).toBe(false);
  });

  it('with fillQuantity off, a blank load is other_unit on the load field', () => {
    expect(readTyped(benchKg, { quantity: '', reps: '6' }, { fillQuantity: false })).toEqual({
      ok: false,
      problem: 'other_unit',
      field: 'quantity',
    });
  });

  it('with fillQuantity off, blank reps still fill from the prescription and a typed load is read', () => {
    const read = readTyped(benchKg, { quantity: '12.5', reps: '' }, { fillQuantity: false });
    expect(read.ok && read.values).toEqual({
      quantities: [{ slot: primary, unit: 'kg', value: 12.5 }],
    });
  });

  it('a Check is unaffected by the flag', () => {
    expect(readTyped(grip, { quantity: '', reps: '' }, { fillQuantity: false }).ok).toBe(true);
  });
});

describe('itemOtherUnit (#688 follow-up)', () => {
  const run: DayItem = {
    ...splits,
    name: 'Easy run',
    trackingType: 'distance',
    unit: 'm',
    target: { reps: null, quantities: [{ slot: QUANTITY_SLOT.distance, unit: 'm', value: 400 }] },
    rows: [],
  };
  const row = (set: number, unit: 'm' | 'yd' | 'mi', value: number) => ({
    set,
    previous: null,
    logged: {
      entryPublicId: `00000000-0000-7000-8000-00000000000${set}`,
      values: { quantities: [{ slot: QUANTITY_SLOT.distance, unit, value }] },
      prescribedText: '400 m',
    },
  });

  it('names the one other unit the logged rows hold; none when all are in the item’s unit', () => {
    expect(itemOtherUnit({ ...run, rows: [row(1, 'yd', 400), row(2, 'yd', 440)] })).toBe('yd');
    expect(itemOtherUnit({ ...run, rows: [row(1, 'm', 400)] })).toBeNull();
    expect(itemOtherUnit({ ...run, rows: [] })).toBeNull();
  });

  it('two other units: none, so each row keeps its own line (one sentence names one unit)', () => {
    expect(itemOtherUnit({ ...run, rows: [row(1, 'yd', 400), row(2, 'mi', 1)] })).toBeNull();
  });
});

describe('rowUnitLine (#688 follow-up)', () => {
  /** A row's `otherUnit` as `useRow` reports it; nothing else of the row matters here. */
  const rowIn = (from: 'yd' | 'm', unticked = false) =>
    ({
      otherUnit: {
        from,
        to: 'mi',
        unticked: unticked ? { was: '40 yards', canPutBack: true } : null,
      },
    }) as unknown as Parameters<typeof rowUnitLine>[0];
  const note = { id: 'note', unit: 'yd' as const };

  it('a logged row in the note’s unit points at the note and shows no line', () => {
    expect(rowUnitLine(rowIn('yd'), 'row', note)).toEqual({ id: 'note', own: false });
  });

  it('a row in another unit than the note names keeps its own line (its own data ran ahead)', () => {
    expect(rowUnitLine(rowIn('m'), 'row', note)).toEqual({ id: 'row-unit', own: true });
  });

  it('an un-ticked row keeps its own line; no note means its own line too', () => {
    expect(rowUnitLine(rowIn('yd', true), 'row', note).own).toBe(true);
    expect(rowUnitLine(rowIn('yd'), 'row', undefined).own).toBe(true);
  });
});

describe('the copy from the set before (L4, chunk 3a § L1-2)', () => {
  const bench = item('DB bench press'); // weight × reps, 4 × 8 @ 25 lb
  const copy = { reps: 12, set: 2 };

  it('an empty reps field shows the copy as its placeholder, and the prescription without one', () => {
    expect(placeholderOf(bench, 'reps', copy)).toBe('12');
    expect(placeholderOf(bench, 'reps', null)).toBe('8');
    expect(placeholderOf(bench, 'reps')).toBe('8');
    // Reps only: the load keeps the prescription's.
    expect(placeholderOf(bench, 'quantity', copy)).toBe('25');
  });

  it('an empty ✓ sends no reps and shows the copy it will store', () => {
    expect(readTyped(bench, { quantity: '', reps: '' }, { copy })).toEqual({
      ok: true,
      values: { quantities: [] },
      shown: { quantities: [{ slot: primary, unit: 'lb', value: 25 }], reps: 12 },
      empty: true,
      // The set the stored reps will say they came from: the writer's rule, predicted.
      copiedFrom: 2,
    });
  });

  it('typed reps are never replaced by the copy, and say no set', () => {
    expect(readTyped(bench, { quantity: '', reps: '6' }, { copy })).toMatchObject({
      ok: true,
      values: { reps: 6 },
      shown: { reps: 6 },
      copiedFrom: null,
    });
  });

  it('reps sent as an un-ticked set held them keep its copy’s set (L5); changed, they are typed', () => {
    const held = {
      values: { quantities: [], reps: 12 },
      origins: { quantities: [], reps: { origin: 'copied' as const, set: 1 } },
    };
    expect(readTyped(bench, { quantity: '', reps: '12' }, { held })).toMatchObject({
      ok: true,
      copiedFrom: 1,
    });
    expect(readTyped(bench, { quantity: '', reps: '11' }, { held })).toMatchObject({
      ok: true,
      copiedFrom: null,
    });
  });

  it('a copy fills reps the prescription has no whole number for', () => {
    const ranged: DayItem = { ...bench, target: { ...bench.target, reps: null } };
    expect(readTyped(ranged, { quantity: '', reps: '' })).toMatchObject({
      ok: false,
      problem: 'missing',
      field: 'reps',
    });
    expect(readTyped(ranged, { quantity: '', reps: '' }, { copy })).toMatchObject({
      ok: true,
      values: { quantities: [] },
      shown: { reps: 12 },
    });
  });

  it('a copy equal to the prescription gives way to it (L2)', () => {
    expect(
      readTyped(bench, { quantity: '', reps: '' }, { copy: { reps: 8, set: 1 } }),
    ).toMatchObject({ ok: true, shown: { reps: 8 }, copiedFrom: null });
  });

  it('the logged cell says "as set n" while set n shows the same reps, "copied" otherwise', () => {
    const source = { quantities: [], reps: 12 };
    expect(copyNote(2, 12, source)).toBe(DAY_COPY.asSet(2));
    expect(copyNote(2, 12, null)).toBe(DAY_COPY.copied);
    expect(copyNote(2, 12, { quantities: [], reps: 10 })).toBe(DAY_COPY.copied);
    expect(copyNote(null, 12, source)).toBeNull();
    expect(copyNote(2, undefined, source)).toBeNull();
  });
});
