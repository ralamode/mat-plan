import { describe, expect, it } from 'vitest';

import { LOAD_BASES, LOAD_BASIS, QUANTITY_SLOT, type LoadBasis } from '../quantity-slots';
import { convertWeight, type MassUnit } from '../units';
import {
  CHECK_WEIGHTS,
  keptProgramWeight,
  keptWeight,
  PROGRAM_REFUSALS,
  WEIGHT_OUTCOME,
  WEIGHT_OUTCOMES,
} from './actions';
import { fixtureIds } from './fixtures';
import type { KeptWeight } from './program-shapes';
import {
  changedWeights,
  isFarWeight,
  lastComparableWeight,
  prescribedWeights,
  programWeightsToCheck,
  SAVE_ASKS_ON,
  START_ASKS_ON,
  weightsToCheck,
  type LoggedWeight,
  type PrescribedWeight,
} from './weight-check';

/** The check on a prescribed weight (chunk 9 plan R19; the predicates are spec L9's). */

const { total, each_hand: hand, each_side: side } = LOAD_BASIS;
const w = (value: number, unit: MassUnit = 'lb', basis: LoadBasis | null = null) => ({
  value,
  unit,
  basis,
});
const set = (
  day: string,
  value: number,
  unit: MassUnit = 'lb',
  more: Partial<LoggedWeight> = {},
): LoggedWeight => ({ ...w(value, unit), day, noCopy: false, ...more });

describe('🔴 isFarWeight: the vectors', () => {
  it.each<[string, ReturnType<typeof w>, ReturnType<typeof w>, boolean]>([
    // Both say total: more than twice AND more than 20 lb (9 kg) above.
    ['total 45 after 20: twice and 25 over', w(45, 'lb', total), w(20, 'lb', total), true],
    ['total 40 after 20: twice, not more', w(40, 'lb', total), w(20, 'lb', total), false],
    ['total 25 after 5: 20 over, not more', w(25, 'lb', total), w(5, 'lb', total), false],
    ['total 25.5 after 5', w(25.5, 'lb', total), w(5, 'lb', total), true],
    ['total 14 kg after 5 kg: 9 over, not more', w(14, 'kg', total), w(5, 'kg', total), false],
    ['total 14.5 kg after 5 kg', w(14.5, 'kg', total), w(5, 'kg', total), true],
    ['total 180 after 100: 80 over, not twice', w(180, 'lb', total), w(100, 'lb', total), false],
    // Both say each hand, or each side: twice or more, whatever the margin.
    ['each hand 10 after 5', w(10, 'lb', hand), w(5, 'lb', hand), true],
    ['each side 9.5 after 5', w(9.5, 'lb', side), w(5, 'lb', side), false],
    // Either side unstated: either predicate asks.
    ['25 after 5, nothing stated', w(25), w(5), true],
    ['10 after 5, nothing stated: the each-hand rule', w(10), w(5), true],
    ['9.5 after 5, nothing stated', w(9.5), w(5), false],
    ['a stated total after an unstated 5', w(10, 'lb', total), w(5), true],
    ['an unstated 10 after a stated total', w(10), w(5, 'lb', total), true],
    // Two different stated bases are not compared.
    ['200 in total after 20 each hand', w(200, 'lb', total), w(20, 'lb', hand), false],
    ['200 each side after 20 each hand', w(200, 'lb', side), w(20, 'lb', hand), false],
    // Never far unless above the last one.
    ['0 after 0', w(0), w(0), false],
    ['5 after 0', w(5), w(0), true],
    ['0 after 0, each hand', w(0, 'lb', hand), w(0, 'lb', hand), false],
    ['lighter', w(20), w(60), false],
    // Two units, compared in the last weight's and never rounded.
    ['20 kg after 22 lb: 44.09 lb', w(20, 'kg'), w(22), true],
    ['20 kg after 22.1 lb: 44.09 lb is under 44.2', w(20, 'kg'), w(22.1), false],
    ['10 kg after 11.01 lb: 22.046 lb is over 22.02, and 22.0 is not', w(10, 'kg'), w(11.01), true],
    ['total 14 kg after 11 lb: 30.86 is 19.86 over', w(14, 'kg', total), w(11, 'lb', total), false],
    ['total 31 lb after 5 kg: 14.06 kg is 9.06 over', w(31, 'lb', total), w(5, 'kg', total), true],
  ])('%s', (_name, target, last, far) => {
    expect(isFarWeight(target, last)).toBe(far);
  });
});

describe('lastComparableWeight: the heaviest on the latest day that has one', () => {
  it('takes the latest day, not the heaviest day, whatever order the sets come in', () => {
    const sets = [set('2026-11-03', 50), set('2026-10-20', 200), set('2026-11-03', 60)];
    expect(lastComparableWeight(w(100), sets)).toEqual(sets[2]);
    expect(lastComparableWeight(w(100), [...sets].reverse())).toEqual(sets[2]);
  });

  it('weighs two units on one day against each other', () => {
    const [lb, kg] = [set('2026-11-03', 50), set('2026-11-03', 25, 'kg')];
    expect(lastComparableWeight(w(100), [lb, kg])).toBe(kg);
  });

  it('skips a marked set and a different stated basis, falling back to an earlier day', () => {
    const plain = set('2026-10-20', 40, 'lb', { basis: hand });
    const sets = [
      set('2026-11-04', 400, 'lb', { noCopy: true }),
      set('2026-11-03', 90, 'lb', { basis: total }),
      plain,
    ];
    expect(lastComparableWeight(w(100, 'lb', hand), sets)).toBe(plain);
    // With no basis on the target, the stated total is comparable.
    expect(lastComparableWeight(w(100), sets)).toBe(sets[1]);
  });

  it('🔴 of two equal weights on a day, takes the one that does not say what it counts', () => {
    const [stated, unstated] = [set('2026-11-03', 5, 'lb', { basis: total }), set('2026-11-03', 5)];
    for (const sets of [
      [stated, unstated],
      [unstated, stated],
    ]) {
      const last = lastComparableWeight(w(10, 'lb', total), sets)!;
      expect(last).toBe(unstated);
      expect(isFarWeight(w(10, 'lb', total), last)).toBe(true);
    }
  });

  it('is null with nothing logged, or nothing comparable', () => {
    expect(lastComparableWeight(w(100), [])).toBeNull();
    const marked = [set('2026-11-04', 400, 'lb', { noCopy: true })];
    expect(lastComparableWeight(w(100), marked)).toBeNull();
  });
});

const CARD = fixtureIds.prescriptionClient('w2', 'dbbench');
const OTHER_CARD = fixtureIds.prescriptionClient('w2', 'goblet');
const ITEM = fixtureIds.item('dbbench');
const card = (
  value: number | null,
  unit: 'lb' | 'kg' | 'sec' = 'lb',
  prescriptionClientId = CARD,
) => ({
  prescriptionClientId,
  itemPublicId: ITEM,
  quantities: [{ slot: QUANTITY_SLOT.primary, unit, value }],
});

describe('changedWeights: what a save would add or change', () => {
  it('leaves out a unit with no number, and a quantity that is not a weight', () => {
    expect(prescribedWeights([card(null), card(20, 'sec')])).toEqual([]);
    expect(prescribedWeights([card(0)])).toHaveLength(1);
  });

  it('lists a new card, a new number and a new unit, and not an unchanged weight', () => {
    expect(changedWeights([card(25)], [card(25)])).toEqual([]);
    expect(changedWeights([card(30)], [card(25)])).toHaveLength(1);
    expect(changedWeights([card(25, 'kg')], [card(25)])).toHaveLength(1);
    expect(changedWeights([card(25)], [card(null)])).toHaveLength(1);
    expect(
      changedWeights([card(25), card(25, 'lb', OTHER_CARD)], [card(25)]).map(
        (c) => c.prescriptionClientId,
      ),
    ).toEqual([OTHER_CARD]);
  });
});

describe('🔴 weightsToCheck: who is named, and when it asks again', () => {
  const [one, two, three] = ['a1', 'a2', 'a3'].map((id) => ({
    profilePublicId: fixtureIds.athlete(id),
    name: id,
  }));
  const weight = prescribedWeights([card(200)])[0]!;
  /** One is far, Two has nothing logged, Three is near. */
  const LOGGED: Record<string, LoggedWeight[]> = {
    [one!.profilePublicId]: [set('2026-11-03', 60)],
    [three!.profilePublicId]: [set('2026-11-03', 190)],
  };
  const check = (
    kept: KeptWeight[] = [],
    over: Partial<Parameters<typeof weightsToCheck>[0]> = {},
  ) =>
    weightsToCheck({
      weights: [weight],
      athletes: [two!, one!, three!],
      logged: (id) => LOGGED[id] ?? [],
      kept,
      asksOn: SAVE_ASKS_ON,
      ...over,
    });
  const far = {
    outcome: WEIGHT_OUTCOME.far,
    ...one!,
    last: { value: 60, unit: 'lb', day: '2026-11-03' },
  };
  const noHistory = { outcome: WEIGHT_OUTCOME.no_history, ...two! };
  const asked = [
    {
      prescriptionClientId: CARD,
      slot: QUANTITY_SLOT.primary,
      value: 200,
      unit: 'lb' as const,
      athletes: [far, noHistory],
    },
  ];
  const kept = (over: Partial<KeptWeight> = {}): KeptWeight => ({
    prescriptionClientId: CARD,
    slot: QUANTITY_SLOT.primary,
    value: 200,
    unit: 'lb',
    athletes: [
      { profilePublicId: one!.profilePublicId, last: { value: 60, unit: 'lb' } },
      { profilePublicId: two!.profilePublicId, last: null },
    ],
    ...over,
  });
  const BOTH = START_ASKS_ON;

  it('names the far athletes first, then those with nothing to compare, and never a near one', () => {
    expect(check()).toEqual(asked);
  });

  it('a save does not ask about no history alone; a write that asks on it does', () => {
    const alone = { athletes: [two!, three!] };
    expect(check([], alone)).toEqual([]);
    expect(check([], { ...alone, asksOn: BOTH })).toEqual([{ ...asked[0], athletes: [noHistory] }]);
    expect(check([], { athletes: [three!], asksOn: BOTH })).toEqual([]);
    expect(check([], { athletes: [], asksOn: BOTH })).toEqual([]);
  });

  it('a kept weight is not asked about again', () => {
    // What a screen sends back for the note it showed is what the check takes.
    expect(keptWeight(check()[0]!)).toEqual(kept());
    expect(check([kept()])).toEqual([]);
    expect(check([kept()], { asksOn: BOTH })).toEqual([]);
  });

  it.each<[string, Partial<KeptWeight>]>([
    ['another number', { value: 210 }],
    ['another unit', { unit: 'kg' }],
    ['another card', { prescriptionClientId: OTHER_CARD }],
    ['another slot', { slot: QUANTITY_SLOT.vest }],
    ['without the far athlete', { athletes: kept().athletes.slice(1) }],
    [
      'with another last weight',
      { athletes: [{ profilePublicId: one!.profilePublicId, last: { value: 55, unit: 'lb' } }] },
    ],
    [
      'with the last weight in another unit',
      { athletes: [{ profilePublicId: one!.profilePublicId, last: { value: 60, unit: 'kg' } }] },
    ],
    [
      'shown as having nothing to compare',
      { athletes: [{ profilePublicId: one!.profilePublicId, last: null }] },
    ],
  ])('a weight kept as %s is asked about again, whole', (_name, over) => {
    expect(check([kept(over)])).toEqual(asked);
  });

  it('an athlete shown with no history who has logged since is asked about again', () => {
    const since = { ...LOGGED, [two!.profilePublicId]: [set('2026-11-05', 50)] };
    const [again] = check([kept()], { logged: (id) => since[id] ?? [] });
    expect(again!.athletes.map((a) => a.outcome)).toEqual(['far', 'far']);
    // Kept without them, when the write asks on no history: also asked.
    const onlyOne = kept({ athletes: kept().athletes.slice(0, 1) });
    expect(check([onlyOne])).toEqual([]);
    expect(check([onlyOne], { asksOn: BOTH })).toEqual(asked);
  });

  it('gives the last weight in the target’s unit too, rounded to show, only when units differ', () => {
    const inKg: PrescribedWeight = { ...weight, value: 100, unit: 'kg' };
    const [asks] = check([], { weights: [inKg], athletes: [one!] });
    expect(asks!.athletes[0]).toEqual({ ...far, last: { ...far.last, inTargetUnit: 27.2 } });
    expect(convertWeight(60, 'lb', 'kg')).toBeCloseTo(27.2155, 4);
  });
});

describe('🔴 programWeightsToCheck: before someone starts, or starts again (R20)', () => {
  const athlete = { profilePublicId: fixtureIds.athlete('a1'), name: 'a1' };
  const workout = (key: string, value: number) => ({
    programName: 'Spring',
    workoutPublicId: fixtureIds.workout(key),
    workoutName: `Workout ${key}`,
    cards: [{ ...card(value), itemName: 'Squat' }],
  });
  // One card id in two workouts: only its workout tells them apart.
  const workouts = [workout('w3', 200), workout('w2', 150)];
  const check = (
    kept: Parameters<typeof programWeightsToCheck>[0]['kept'] = [],
    sets: LoggedWeight[] = [],
  ) => programWeightsToCheck({ workouts, athletes: [athlete], logged: () => sets, kept });

  it('asks on no history alone, in the workouts’ order, and says where each weight sits', () => {
    expect(check()).toEqual(
      workouts.map(({ cards: [c], ...place }) => ({
        ...place,
        itemName: 'Squat',
        prescriptionClientId: CARD,
        slot: QUANTITY_SLOT.primary,
        value: c!.quantities[0]!.value,
        unit: 'lb',
        athletes: [{ outcome: WEIGHT_OUTCOME.no_history, ...athlete }],
      })),
    );
    expect(check([], [set('2026-11-03', 60)]).map((w) => w.athletes[0]!.outcome)).toEqual([
      'far',
      'far',
    ]);
    expect(check([], [set('2026-11-03', 190)])).toEqual([]);
  });

  it('a weight kept in one workout keeps nothing in another that has the same card id', () => {
    const [first, second] = check();
    expect(check([first!, second!].map(keptProgramWeight))).toEqual([]);
    expect(check([keptProgramWeight(first!)])).toEqual([first, second]);
    // The same number too, so nothing but the workout differs.
    const moved = { ...keptProgramWeight(second!), workoutPublicId: first!.workoutPublicId };
    expect(check([keptProgramWeight(first!), moved])).toEqual([first, second]);
  });

  it('🔴 one still to keep answers the whole list, so keeping what is shown always finishes', () => {
    const [first] = check();
    const again = check([keptProgramWeight(first!)]);
    expect(again).toHaveLength(2);
    expect(check(again.map(keptProgramWeight))).toEqual([]);
  });
});

describe('the words', () => {
  it('pins the outcomes, the bases and the save’s own word, which is no program refusal', () => {
    expect(WEIGHT_OUTCOMES).toEqual(['near', 'far', 'no_history']);
    expect(LOAD_BASES).toEqual(['total', 'each_hand', 'each_side']);
    expect(CHECK_WEIGHTS).toBe('check_weights');
    expect(PROGRAM_REFUSALS).not.toContain(CHECK_WEIGHTS);
    expect(SAVE_ASKS_ON).toEqual(['far']);
    expect(START_ASKS_ON).toEqual(['far', 'no_history']);
  });
});
