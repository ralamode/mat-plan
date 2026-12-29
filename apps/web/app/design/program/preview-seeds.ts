import { QUANTITY_SLOT, SETUP_REFUSAL } from '@mat-plan/shared';
import {
  FIXTURE_ITEMS,
  fixtureIds,
  heavyADraft,
  starterStandIn,
  type FixtureItemKey,
} from '@mat-plan/shared/program/fixtures';

import type { FakeLoggedWeight, FakeProgramState, FakeSetupState, FakeStarterState } from './fakes';

/**
 * **The onboarding screens' preview states** (chunk 0 PR 13, P77): fake seeds, not read fixtures,
 * because setup and the starter read nothing a fixture holds; each state is what the fake will
 * answer. One seed per public result, prefixed so every link name on the index stays unique. A
 * `retry` is not a seed: it is the route's "the next write fails" (`FAILING`).
 *
 * **Result-seeded:** once lane O builds the screens, loading one shows the form and a starter
 * seed's result shows after a tap. Every setup result leaves the preview on a tap (`created` for
 * the new household's page, the rest for `/p`), so setup's not-linked, not-found and
 * statement-outdated outcomes are checked in O-6's component test and `fakes.test.ts`, not here; setup's on-screen states are a
 * typed `invalid` and `FAILING`. Each seed carries a fixed `clientId`, so the server-rendered page and the
 * client agree, and the used-elsewhere seed can name it.
 *
 * Data only, like `preview-registry.ts`, which reads these names: types from the fakes, nothing else.
 */

/** A fixed, made-up id per seed: never a fixture id (`fixtureIds`), never a row's. */
const seedClientId = (n: number) => `0193a000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export const SETUP_SEEDS = {
  'setup-created': { clientId: seedClientId(1), state: { member: false, admission: 'create' } },
  'setup-existed': {
    clientId: seedClientId(2),
    state: { member: true, admission: SETUP_REFUSAL.admission_used },
  },
  'setup-not-linked': {
    clientId: seedClientId(3),
    state: { member: false, admission: SETUP_REFUSAL.no_admission },
  },
  'setup-not-found': {
    clientId: seedClientId(4),
    state: { member: false, admission: 'create', usedElsewhere: [seedClientId(4)] },
  },
  /** A page older than the 13+ statement's wording: Create loads the page again. */
  'setup-statement-outdated': {
    clientId: seedClientId(5),
    state: { member: false, admission: 'create', statementOutdated: true },
  },
} as const satisfies Record<string, { clientId: string; state: FakeSetupState }>;

export const STARTER_SEEDS = {
  'starter-first-copy': { clientId: seedClientId(11), state: { copiedBefore: false } },
  'starter-existed': { clientId: seedClientId(12), state: { copiedBefore: true } },
  'starter-limit-reached': { clientId: seedClientId(13), state: { atCap: true } },
} as const satisfies Record<string, { clientId: string; state: FakeStarterState }>;

const logged = (
  athlete: string,
  item: FixtureItemKey,
  day: string,
  value: number,
  unit: FakeLoggedWeight['unit'],
): FakeLoggedWeight => ({
  profilePublicId: fixtureIds.athlete(athlete),
  itemPublicId: fixtureIds.item(item),
  slot: QUANTITY_SLOT.primary,
  day,
  value,
  unit,
  basis: null,
  noCopy: false,
});

/**
 * **What the workout editor's save checks a weight against** (chunk 9 plan R19): Heavy A as stored,
 * and what the Family program's two athletes logged of it. Athlete Two lifts in kilograms and has
 * never logged a Goblet squat, so 200 lb there and on the DB bench press shows every line a note has
 * (`SAVE_WORKOUT_RESULTS.checkWeights`). **Adult One is for Put on** (R20): not on the Family program,
 * with a light DB bench press logged and no Goblet squat, so starting them asks about both
 * (`PUT_ON_RESULTS.checkWeights`). ⚠️ Only Heavy A's weights are here, so Put on asks about no other
 * workout's: the long list is `LONG_LIST_WEIGHTS`, on another program.
 */
export const EDITOR_WEIGHTS: NonNullable<FakeProgramState['weights']> = {
  stored: [heavyADraft],
  logged: [
    logged('a1', 'dbbench', '2026-11-13', 25, 'lb'),
    logged('a1', 'dbbench', '2026-11-13', 20, 'lb'),
    logged('a2', 'dbbench', '2026-11-11', 10, 'kg'),
    logged('a1', 'goblet', '2026-11-13', 30, 'lb'),
    logged('a3', 'dbbench', '2026-11-13', 10, 'lb'),
  ],
};

/** The lifts every workout prescribes in `LONG_LIST_WEIGHTS`: the first two have been logged. */
const LONG_LIST_LIFTS = ['dbbench', 'goblet', 'pushpress', 'splitsq'] as const;

/** One weighted card of the long list: Heavy A's first, as another lift at 200 lb. */
const heavyCard = (key: (typeof LONG_LIST_LIFTS)[number], workout: number) => {
  const itemPublicId = fixtureIds.item(key);
  const [card] = heavyADraft.items;
  return {
    ...card!,
    prescriptionClientId: fixtureIds.prescriptionClient(`w${9401 + workout}`, key),
    itemPublicId,
    itemName: FIXTURE_ITEMS.find((item) => item.itemPublicId === itemPublicId)!.name,
    quantities: card!.quantities.map((quantity) => ({ ...quantity, value: 200 })),
    superset: null,
    restAfter: null,
  };
};

/**
 * **A long list for Put on to ask about** (chunk 9 plan R20), on the `starter-stand-in` program:
 * nobody is on it, so several people can be started at once. Each of its four workouts prescribes
 * the four lifts above at 200 lb, so starting Athlete One and Athlete Two asks about sixteen weights,
 * with far and never-logged lines for both. ⚠️ Made up to fill a screen: the program's page still
 * counts its own fixture's items, which these are not.
 */
export const LONG_LIST_WEIGHTS: NonNullable<FakeProgramState['weights']> = {
  stored: starterStandIn.workouts.map(({ workoutPublicId, name }, workout) => ({
    ...heavyADraft,
    programPublicId: starterStandIn.programPublicId,
    workoutClientId: fixtureIds.workoutClient(`w${9401 + workout}`),
    workoutPublicId,
    name,
    items: LONG_LIST_LIFTS.map((key) => heavyCard(key, workout)),
  })),
  logged: EDITOR_WEIGHTS.logged,
};
