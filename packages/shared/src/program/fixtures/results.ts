import type { RowResult } from '../day-shapes';
import type {
  ChangeDaysResult,
  CheckProgramWeight,
  CopyStarterResult,
  ExtraResult,
  MoveWorkoutResult,
  PutOnResult,
  SaveWorkoutResult,
  SetupResult,
} from '../writes';
import { deepFreeze } from './build';
import { fixtureIds } from './ids';
import { FIXTURE_TODAY } from './world';

/**
 * **The named result values each lane builds against** (chunk 0 plan § PR 7's inventory; refresh
 * P49): one home for each, which the shape registry's examples import and PR 8's fakes deep-equal,
 * so a fixture and its fake cannot drift apart. Each parses by its result schema in
 * `results.test.ts`. Ids and days are the fixture world's: the extras are `extras-today`'s, the move
 * is `move-destination`'s, the Change days is `athlete-weekdays`' (`./index`).
 *
 * Deep-frozen: a consumer that changes one clones it first.
 */

const YESTERDAY = '2026-11-13';
const TOMORROW = '2026-11-15';

/**
 * Household setup, by K13's outcome table: **the five distinct values its rows reach.** The first
 * setup and a same-`clientId` retry answer `created` alike; `not_found` is another household's
 * `clientId` (chunk 0 plan § Amendment (2026-12-03)). The reserved `joined` row has no value: no G1
 * writer sets it. `invalid` is the schema's answer to any input, not a row of the table, so it is not
 * here.
 */
export const SETUP_RESULTS = deepFreeze({
  created: { ok: true, existed: false },
  existing: { ok: true, existed: true },
  notLinked: { ok: false, reason: 'not_linked' },
  notFound: { ok: false, reason: 'not_found' },
  retry: { ok: false, reason: 'retry' },
} satisfies Record<string, SetupResult>);

/** Copy the starter (K11): made now, already made by another attempt, and a refusal. */
export const COPY_STARTER_RESULTS = deepFreeze({
  created: { ok: true, programPublicId: fixtureIds.program('p940'), existed: false },
  existed: { ok: true, programPublicId: fixtureIds.program('p940'), existed: true },
  refused: { ok: false, reason: 'retry' },
} satisfies Record<string, CopyStarterResult>);

/** The three extra writes (K9): `extras-today`'s Push-ups added, removed and restored, and a refusal. */
export const EXTRA_RESULTS = deepFreeze({
  added: {
    ok: true,
    entryPublicId: fixtureIds.entry(1001),
    sets: 3,
    amount: 15,
    unit: null,
  },
  removed: {
    ok: true,
    entryPublicId: fixtureIds.entry(1001),
    sets: 3,
    amount: 15,
    unit: null,
    hiddenAt: '2026-11-14T18:30:00.000000Z',
  },
  restored: {
    ok: true,
    entryPublicId: fixtureIds.entry(1001),
    sets: 3,
    amount: 15,
    unit: null,
  },
  refused: { ok: false, reason: 'closed_day' },
} satisfies Record<string, ExtraResult>);

/**
 * Move a workout (K6, K14): `move-destination`'s move of Athlete Two's Heavy A from yesterday to
 * today, its move home, and a refusal (`limit_reached`: `moved-onto-a-full-day`'s Sunday).
 */
export const MOVE_WORKOUT_RESULTS = deepFreeze({
  moved: { ok: true, fromDay: YESTERDAY, toDay: FIXTURE_TODAY },
  movedHome: { ok: true, fromDay: FIXTURE_TODAY, toDay: YESTERDAY },
  refused: { ok: false, reason: 'limit_reached' },
} satisfies Record<string, MoveWorkoutResult>);

/** Change days (K7): `athlete-weekdays`' change, Friday dropped from tomorrow, and a refusal. */
export const CHANGE_DAYS_RESULTS = deepFreeze({
  changed: { ok: true, added: [], dropped: [5], from: TOMORROW },
  refused: { ok: false, reason: 'already_on_day' },
} satisfies Record<string, ChangeDaysResult>);

/**
 * Save a workout (chunk 9 plan R19): saved; Heavy A's DB bench press typed as 200 lb and its Goblet
 * squat as 80, far above what the two athletes last lifted (one in kilograms, one with nothing to
 * compare); and a refusal. ⚠️ The last weights are the preview seed's (`EDITOR_WEIGHTS`), not the
 * fixture world's logged sets: they are picked to show every line a note can have.
 */
export const SAVE_WORKOUT_RESULTS = deepFreeze({
  saved: { ok: true, workoutPublicId: fixtureIds.workout('w2') },
  checkWeights: {
    ok: false,
    reason: 'check_weights',
    weights: [
      {
        prescriptionClientId: fixtureIds.prescriptionClient('w2', 'dbbench'),
        slot: 'primary',
        value: 200,
        unit: 'lb',
        athletes: [
          {
            outcome: 'far',
            profilePublicId: fixtureIds.athlete('a1'),
            name: 'Athlete One',
            last: { value: 25, unit: 'lb', day: YESTERDAY },
          },
          {
            outcome: 'far',
            profilePublicId: fixtureIds.athlete('a2'),
            name: 'Athlete Two',
            last: { value: 10, unit: 'kg', day: '2026-11-11', inTargetUnit: 22 },
          },
        ],
      },
      {
        prescriptionClientId: fixtureIds.prescriptionClient('w2', 'goblet'),
        slot: 'primary',
        value: 80,
        unit: 'lb',
        athletes: [
          {
            outcome: 'far',
            profilePublicId: fixtureIds.athlete('a1'),
            name: 'Athlete One',
            last: { value: 30, unit: 'lb', day: YESTERDAY },
          },
          {
            outcome: 'no_history',
            profilePublicId: fixtureIds.athlete('a2'),
            name: 'Athlete Two',
          },
        ],
      },
    ],
  },
  refused: { ok: false, reason: 'name_taken' },
} satisfies Record<string, SaveWorkoutResult>);

/**
 * Put someone on a program (chunk 9 plan R20): done; Adult One starting the Family program, whose DB
 * bench press is far above their last and whose Goblet squat they have never logged; and a refusal.
 * The last weight is the preview seed's (`EDITOR_WEIGHTS`), as above.
 */
export const PUT_ON_RESULTS = deepFreeze({
  done: { ok: true },
  checkWeights: {
    ok: false,
    reason: 'check_weights',
    weights: [
      {
        prescriptionClientId: fixtureIds.prescriptionClient('w2', 'dbbench'),
        slot: 'primary',
        value: 25,
        unit: 'lb',
        athletes: [
          {
            outcome: 'far',
            profilePublicId: fixtureIds.athlete('a3'),
            name: 'Adult One',
            last: { value: 10, unit: 'lb', day: YESTERDAY },
          },
        ],
        programName: 'Family program',
        workoutPublicId: fixtureIds.workout('w2'),
        workoutName: 'Heavy A',
        itemName: 'DB bench press',
      },
      {
        prescriptionClientId: fixtureIds.prescriptionClient('w2', 'goblet'),
        slot: 'primary',
        value: 30,
        unit: 'lb',
        athletes: [
          {
            outcome: 'no_history',
            profilePublicId: fixtureIds.athlete('a3'),
            name: 'Adult One',
          },
        ],
        programName: 'Family program',
        workoutPublicId: fixtureIds.workout('w2'),
        workoutName: 'Heavy A',
        itemName: 'Goblet squat',
      },
    ],
  },
  refused: { ok: false, reason: 'not_found' },
} satisfies Record<string, PutOnResult>);

/**
 * Restore an athlete (chunk 9 plan R20): the `checkWeights` its action answers for Athlete Two, still
 * on two programs, with one far weight in kilograms and one they have never logged. There is no fake
 * for Restore, so a screen's test answers its mocked action with this. **A shape to draw, not the
 * fixture world's own answer:** those workouts do not hold these weights. The list itself is the one
 * Put on shows, whose preview is where its layout is seen in a browser.
 */
export const RESTORE_CHECK_WEIGHTS = deepFreeze([
  {
    prescriptionClientId: fixtureIds.prescriptionClient('w2', 'dbbench'),
    slot: 'primary',
    value: 200,
    unit: 'lb',
    athletes: [
      {
        outcome: 'far',
        profilePublicId: fixtureIds.athlete('a2'),
        name: 'Athlete Two',
        last: { value: 10, unit: 'kg', day: '2026-11-11', inTargetUnit: 22 },
      },
    ],
    programName: 'Family program',
    workoutPublicId: fixtureIds.workout('w2'),
    workoutName: 'Heavy A',
    itemName: 'DB bench press',
  },
  {
    prescriptionClientId: fixtureIds.prescriptionClient('w5', 'goblet'),
    slot: 'primary',
    value: 30,
    unit: 'lb',
    athletes: [
      { outcome: 'no_history', profilePublicId: fixtureIds.athlete('a2'), name: 'Athlete Two' },
    ],
    programName: 'Stretching',
    workoutPublicId: fixtureIds.workout('w5'),
    workoutName: 'Evening stretch',
    itemName: 'Goblet squat',
  },
] satisfies CheckProgramWeight[]);

/**
 * A replay whose row has since been amended (K5; `rowResultSchema`'s docblock): `unticked-set`'s
 * Neck bridge, entry 1101, was brought back by a ✓ at 30 seconds, then amended to 45, and that ✓'s
 * lost response is retried (the path `fakes.test.ts` drives, chunk 0 PR 13, P81). The answer is the row as stored now, with `applied: false`. A replay of a row that is
 * unchanged answers the original success instead, with no `applied`, so it has no value here.
 */
export const ROW_RESULTS = deepFreeze({
  replayed: {
    ok: true,
    entryPublicId: fixtureIds.entry(1101),
    values: { quantities: [{ slot: 'primary', unit: 'sec', value: 45 }] },
    applied: false,
  },
  /** A Change from an out-of-date screen (`rowAmendSchema`'s `seenValues`): another phone's 35 stays. */
  staleChange: {
    ok: true,
    entryPublicId: fixtureIds.entry(1101),
    values: { quantities: [{ slot: 'primary', unit: 'sec', value: 35 }] },
    applied: false,
  },
} satisfies Record<string, RowResult>);
