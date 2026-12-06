import {
  emptyWeek,
  SEED_PROFILE_2_PUBLIC_ID,
  SEED_PROFILE_4_PUBLIC_ID,
  SEED_PROFILE_PUBLIC_ID,
  type ProgramResult,
  type Weekday,
  WEEKDAYS,
  newId,
  PROGRAM_REFUSAL,
} from '@mat-plan/shared';
import {
  DAY_PLAN_FIXTURE_SOURCES,
  fixtureIds,
  programView,
  workoutDraft,
  type World,
} from '@mat-plan/shared/program/fixtures';

import { and, isNull } from 'drizzle-orm';

import type { CatalogMovement } from '@mat-plan/shared';
import { schema } from '../../client';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../executor';
import { isLiveProfile, programBlockByClientId } from '../ownership';
import { putOn } from './assign';
import { createProgram } from './create-program';
import { newItem } from './new-item';
import { saveWeek } from './save-week';
import { saveWorkout } from './save-workout';
import {
  SEED_E2E_ATHLETES,
  SEED_E2E_COUNTS,
  SEED_E2E_PROGRAM_CLIENT_ID,
  SEED_E2E_WORLD,
} from './seed-e2e';

/**
 * The world the program contract's fixtures are built from (the prototype's `seed()`), as the
 * `today-two-programs` fixture holds it: the same `seeded` world `programs-list` and `family-program`
 * are built from (`@mat-plan/shared/program/fixtures`).
 */
const FIXTURE_WORLD: World = DAY_PLAN_FIXTURE_SOURCES['today-two-programs'].world;

/**
 * The seed's athletes, by the fixture world's ids. Adult One (`a3`) has no seed profile, so
 * Adult One's program is seeded with nobody on it.
 */
export const SEED_FIXTURE_ATHLETES: Readonly<Record<string, string>> = {
  a1: SEED_PROFILE_PUBLIC_ID,
  a2: SEED_PROFILE_2_PUBLIC_ID,
};

/**
 * A fixture program's `client_id`: the contract's placeholder id for it. Fixed, so a second seed run
 * finds the program the first one made. It is never the program's `public_id`, which the writer
 * mints.
 */
export const seedFixtureProgramClientId = (programId: string) => fixtureIds.program(programId);

/**
 * What a seed run writes into an empty household whose seed athletes are live: workouts, and stretches
 * on programs. For a proof's expected counts, so they follow the fixture world.
 */
export const SEED_FIXTURE_COUNTS = {
  workouts: FIXTURE_WORLD.programs.flatMap((p) => p.workouts).length,
  prescriptions: FIXTURE_WORLD.programs
    .flatMap((p) => p.workouts)
    .reduce((n, w) => n + w.items.length, 0),
  assignments: Object.keys(SEED_FIXTURE_ATHLETES).reduce(
    (n, athlete) => n + (FIXTURE_WORLD.assign[athlete]?.length ?? 0),
    0,
  ),
} as const;

/** Every fixture program's `client_id`, for a proof that must tell the seed's programs from others. */
export const SEED_FIXTURE_PROGRAM_CLIENT_IDS: readonly string[] = FIXTURE_WORLD.programs.map((p) =>
  seedFixtureProgramClientId(p.id),
);

/**
 * Every program the test seed writes (the fixture world's and the e2e one), and what they hold: for
 * a proof that counts every seeded row of the household. The read deep-equals keep the world-only
 * consts above.
 */
export const SEED_PROGRAM_CLIENT_IDS: readonly string[] = [
  ...SEED_FIXTURE_PROGRAM_CLIENT_IDS,
  SEED_E2E_PROGRAM_CLIENT_ID,
];
export const SEED_PROGRAM_COUNTS = {
  workouts: SEED_FIXTURE_COUNTS.workouts + SEED_E2E_COUNTS.workouts,
  prescriptions: SEED_FIXTURE_COUNTS.prescriptions + SEED_E2E_COUNTS.prescriptions,
  assignments: SEED_FIXTURE_COUNTS.assignments + SEED_E2E_COUNTS.assignments,
} as const;

/**
 * For a refusal that can only be a bug in this module or a writer. State a person can make through
 * the app (an archived seed athlete, an item renamed to a fixture's name) is skipped with {@link skip}
 * instead: the preview database keeps what reviewers do, and `migrate-preview.yml` seeds it on every
 * push to `main`, where a throw would fail every run until the database is reset.
 */
function must<T extends object>(result: ProgramResult<T>, what: string): { ok: true } & T {
  // Fixed text: it names the fixture step, never a value from the database.
  if (!result.ok) throw new Error(`seedProgramFixtures: ${what} refused (${result.reason})`);
  return result;
}

/** Fixed text: a fixture key and the reason, never a name or a value from the database. */
function skip(what: string, why: string): void {
  console.warn(`seedProgramFixtures: skipped ${what}: ${why}`);
}

/**
 * Seed the FIXTURE family's programs into one household: the programs, workouts and weeks the
 * program contract's named fixtures describe, and the seed's athletes on them, from the days the
 * fixtures say (`docs/plans/fam-1-family-program.md` §4, "Named fixtures"; FAM-1 step 6c-i).
 *
 * **Built with the real program writers**, so what is seeded is what a person could have made:
 * `createProgram`, `newItem` (an item the household or the catalog already has is reused, as the
 * picker would), `saveWorkout`, `saveWeek` and `putOn`. `putOn` is given each start day as its
 * `today`, so a start in the past is the start a person made that day.
 *
 * Lane A's step 1 calls it from `src/seed.ts` when `SEED_FIXTURES=1` (D10: only the test seed writes
 * fixture programs; production never does). Logged rows are not seeded.
 *
 * @param db    The seed's database handle, or an open transaction.
 * @param scope The household to seed into, as its owner. The CALLER resolves it: `seed.ts` already
 *              resolves the root household, and is one of the modules allowed to mint a scope
 *              (`writers/household-scope-script.ts` → "Who may call it"). This module must not mint
 *              one, and must not take a household id.
 *
 * **Idempotent: a program the household already has (by its fixed `client_id`, live or removed) is
 * left as it is**, with its workouts, week and athletes, whatever was done to it since. A seed
 * athlete who is archived or removed is put on nothing, and a program one of whose items the
 * household already has under another type is not written; each is a warning, not a failure. A run
 * that fails writes nothing: it is one transaction.
 */
export async function seedProgramFixtures(
  db: Executor,
  scope: HouseholdScope,
  /**
   * The library the world's items resolve over (CAT-3 K29): the one this seed run wrote, which is the
   * one the app reads on this database (`CATALOG_FIXTURE` with the flag). Required, as `newItem`'s is.
   */
  library: readonly CatalogMovement[],
): Promise<void> {
  await db.transaction(async (tx) => {
    const items = new Map<string, { itemPublicId: string; name: string }>();
    await seedWorld(
      tx,
      scope,
      items,
      FIXTURE_WORLD,
      SEED_FIXTURE_ATHLETES,
      seedFixtureProgramClientId,
      library,
    );
    // The e2e program (`seed-e2e.ts`, not a contract fixture) only with its athlete live and
    // active: a run before the profile exists never leaves the program with nobody on it.
    if (await liveActive(tx, scope, SEED_PROFILE_4_PUBLIC_ID)) {
      await seedWorld(
        tx,
        scope,
        items,
        SEED_E2E_WORLD,
        SEED_E2E_ATHLETES,
        () => SEED_E2E_PROGRAM_CLIENT_ID,
        library,
      );
    } else {
      skip('the e2e program', 'its athlete is not a live, active athlete of the household');
    }
  });
}

/** A live, not archived athlete of the household, by public id. */
async function liveActive(tx: Executor, scope: HouseholdScope, profilePublicId: string) {
  const [live] = await tx
    .select({ id: schema.profiles.id })
    .from(schema.profiles)
    .where(and(isLiveProfile(profilePublicId, scope), isNull(schema.profiles.archivedAt)));
  return Boolean(live);
}

/**
 * One world's programs, workouts, weeks and athletes (the fixture world, or the e2e one), with every
 * skip the module docblock lists. `items` is shared across worlds, so an item is made once.
 */
async function seedWorld(
  tx: Executor,
  scope: HouseholdScope,
  items: Map<string, { itemPublicId: string; name: string }>,
  world: World,
  athletes: Readonly<Record<string, string>>,
  clientIdOf: (programId: string) => string,
  library: readonly CatalogMovement[],
): Promise<void> {
  const itemFor = async (key: keyof World['catalog']) => {
    const known = items.get(key);
    if (known) return known;
    const { name, type } = world.catalog[key];
    const result = await newItem(tx, scope, { name, trackingType: type }, library);
    // The household's item cap is state a person can make: skipped, never thrown.
    if (!result.ok && result.reason === PROGRAM_REFUSAL.limit_reached) return null;
    const made = must(result, `item ${key}`);
    // An item found by name keeps its own type; a fixture's quantities fit only the fixture's.
    if (made.trackingType !== type) return null;
    const found = { itemPublicId: made.itemPublicId, name: made.name };
    items.set(key, found);
    return found;
  };

  const made = new Map<string, string>();
  for (const program of world.programs) {
    const clientId = clientIdOf(program.id);
    if (await programBlockByClientId(tx, scope, clientId)) continue;

    // Every item first, so a program whose item cannot be used writes no program at all.
    const real = new Map<string, { itemPublicId: string; name: string }>();
    for (const workout of program.workouts) {
      for (const item of workout.items) {
        const found = await itemFor(item.iid);
        if (found) real.set(item.iid, found);
      }
    }
    const unusable = program.workouts.flatMap((w) => w.items).find((item) => !real.has(item.iid));
    if (unusable) {
      skip(
        `program ${program.id}`,
        `item ${unusable.iid} exists with another tracking type, or the household is at its item cap`,
      );
      continue;
    }

    const created = await createProgram(tx, scope, { clientId, name: program.name });
    // A person's own program already has this name: theirs stays, the fixture is left out.
    if (!created.ok && created.reason === PROGRAM_REFUSAL.name_taken) {
      skip(`program ${program.id}`, 'the household has a program of that name');
      continue;
    }
    const { programPublicId } = must(created, `program ${program.id}`);

    const workoutIds = new Map<string, string>();
    for (const workout of program.workouts) {
      const draft = workoutDraft(world, program.id, workout.wid);
      // One statement at a time: a transaction is one connection.
      const itemsOf = [];
      for (const [i, item] of workout.items.entries()) {
        const { itemPublicId, name } = real.get(item.iid)!;
        itemsOf.push({
          ...draft.items[i]!,
          prescriptionClientId: newId(),
          itemPublicId,
          itemName: name,
        });
      }
      const { workoutPublicId } = must(
        await saveWorkout(tx, scope, {
          ...draft,
          programPublicId,
          workoutClientId: newId(),
          workoutPublicId: null,
          items: itemsOf,
        }),
        `workout ${workout.wid}`,
      );
      workoutIds.set(fixtureIds.workout(workout.wid), workoutPublicId);
    }

    const { week } = programView(world, program.id);
    const days = emptyWeek();
    for (const weekday of WEEKDAYS) {
      days[weekday as Weekday] = week[weekday].map((slot) => ({
        ...slot,
        workoutPublicId: workoutIds.get(slot.workoutPublicId)!,
      }));
    }
    must(await saveWeek(tx, scope, { programPublicId, days }), `week of ${program.id}`);
    made.set(program.id, programPublicId);
  }

  // Each athlete's programs, in the world's order. `putOn` places each by the Programs list
  // (D41), and the world lists them in that order, so the seeded order is the world's.
  // Only onto programs made in this run: a program seeded before keeps the athletes it has now.
  for (const [athlete, assigned] of Object.entries(world.assign)) {
    const profilePublicId = athletes[athlete];
    if (!profilePublicId) continue;
    // A seed athlete a person archived or removed is not put back on anything.
    if (!(await liveActive(tx, scope, profilePublicId))) {
      skip(`athlete ${athlete}`, 'not a live, active athlete of the household');
      continue;
    }
    for (const stretch of assigned) {
      const programPublicId = made.get(stretch.prog);
      if (!programPublicId) continue;
      // Every stretch the seeded world holds is open (`to` unset); a closed one would need Take off.
      if (stretch.to !== undefined) {
        throw new Error('seedProgramFixtures: a closed stretch needs Take off (step 6d)');
      }
      must(
        await putOn(
          tx,
          scope,
          {
            programPublicId,
            profilePublicIds: [profilePublicId],
            from: stretch.from,
            weekdays: [...WEEKDAYS],
          },
          stretch.from,
        ),
        `${athlete} on ${stretch.prog}`,
      );
    }
  }
}
