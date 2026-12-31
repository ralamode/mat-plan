import { addDays } from '../day';
import { deepFreeze } from '../program/fixtures/build';
import { fixtureIds } from '../program/fixtures/ids';
import type { Bests, MovementHistory, MovementsLogged, WeightSeries } from './shapes';

/**
 * **Progress's named fixtures** (`@mat-plan/shared/progress/fixtures`). **All invented,** weigh-ins and
 * loads too: round steps, in the fixture world of `../program/fixtures`. Deep-frozen.
 */

const ONE = fixtureIds.athlete('a1');
const TWO = fixtureIds.athlete('a2');
const GOBLET = fixtureIds.item('goblet');
const PULLUP = fixtureIds.item('pullup');
const TODAY = '2026-11-14';
const back = (days: number) => addDays(TODAY, -days);
const lb = (value: number, slot: 'primary' | 'vest' = 'primary') =>
  ({ slot, unit: 'lb', value }) as const;

export const movementsLoggedTwo: MovementsLogged = deepFreeze({
  profilePublicId: ONE,
  movements: [
    { itemPublicId: GOBLET, name: 'Goblet squat', lastDay: back(5) },
    { itemPublicId: PULLUP, name: 'Pull-ups', lastDay: back(3) },
  ],
  total: 2,
  next: null,
  hasWeighIns: true,
});

/** Weigh-ins and no sets: the page still links to them. */
export const movementsLoggedOnlyWeighIns: MovementsLogged = deepFreeze({
  profilePublicId: TWO,
  movements: [],
  total: 0,
  next: null,
  hasWeighIns: true,
});

/** A set that fell short, one whose weight nobody recorded, an old one and an extra. There is an older page. */
export const movementHistoryGoblet: MovementHistory = deepFreeze({
  profilePublicId: ONE,
  itemPublicId: GOBLET,
  name: 'Goblet squat',
  records: [
    {
      day: back(3),
      entryPublicId: fixtureIds.entry(8204),
      record: { kind: 'extra', sets: 3, amount: 10, unit: null },
    },
    {
      day: back(5),
      entryPublicId: fixtureIds.entry(8203),
      record: { kind: 'set', set: 1, values: { reps: 10, quantities: [lb(35)] } },
    },
    {
      day: back(5),
      entryPublicId: fixtureIds.entry(8202),
      record: {
        kind: 'set',
        set: 2,
        values: { reps: 7, quantities: [lb(40)] },
        fellShort: true,
      },
    },
    {
      day: back(12),
      entryPublicId: fixtureIds.entry(8201),
      record: { kind: 'set', set: 1, values: { reps: 8, quantities: [] } },
    },
    // Old, in no recorded workout: the last of its day.
    {
      day: back(12),
      entryPublicId: fixtureIds.entry(8200),
      record: { kind: 'set', set: null, values: { reps: 8, quantities: [] } },
    },
  ],
  next: {
    day: back(12),
    sessionPublicId: null,
    itemKey: GOBLET,
    set: null,
    entryPublicId: fixtureIds.entry(8200),
  },
});

/** With a vest and without one are two groups. Sets nobody labelled are counted beside them. */
export const bestsPullUps: Bests = deepFreeze({
  profilePublicId: ONE,
  itemPublicId: PULLUP,
  groups: [
    {
      measure: 'heaviest',
      unit: 'lb',
      basis: 'total',
      carried: 'vest',
      onTopOfBodyweight: true,
      day: back(3),
      values: { reps: 1, quantities: [lb(20, 'vest')] },
      fellShort: true,
    },
    { measure: 'most_reps', day: back(24), values: { reps: 12, quantities: [] } },
  ],
  leftOut: [
    { why: 'band', sets: 6 },
    { why: 'unlabelled', sets: 41 },
  ],
});

/** Every set left out: no best, and the answer says why. */
export const bestsNone: Bests = deepFreeze({
  profilePublicId: ONE,
  itemPublicId: GOBLET,
  groups: [],
  leftOut: [{ why: 'unlabelled', sets: 3 }],
});

/** One name: `main` has one until gate 1b adds the rest. A change of unit stays as it was typed. */
export const weightSeriesThreeMonths: WeightSeries = deepFreeze({
  profilePublicId: ONE,
  range: '3_months',
  fromDay: back(91),
  toDay: TODAY,
  series: [
    {
      weighInName: 'morning',
      readings: [
        { day: back(60), value: 50, unit: 'kg' },
        { day: back(30), value: 110, unit: 'lb' },
        { day: back(1), value: 111, unit: 'lb' },
      ],
    },
  ],
  olderTo: back(92),
  newerTo: null,
});

export const weightSeriesEmpty: WeightSeries = deepFreeze({
  profilePublicId: TWO,
  range: '1_year',
  fromDay: back(364),
  toDay: TODAY,
  series: [],
  olderTo: null,
  newerTo: null,
});
