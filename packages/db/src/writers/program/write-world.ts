import {
  emptyWeek,
  newId,
  PROGRAM_REFUSAL,
  type ProgramResult,
  type Weekday,
  WEEKDAYS,
} from '@mat-plan/shared';
import {
  fixtureIds,
  programView,
  workoutDraft,
  type FixtureItemKey,
  type World,
} from '@mat-plan/shared/program/fixtures';
import type { StarterSlug } from '@mat-plan/shared/program/starters';

import type { HouseholdScope } from '../../scope';
import type { Executor } from '../executor';
import { programBlockByClientId } from '../ownership';
import { createProgram } from './create-program';
import { saveWeek } from './save-week';
import { saveWorkout } from './save-workout';

/** An item a world's key resolves to: the household's or the library's, as the picker lists it. */
export type WorldItem = { itemPublicId: string; name: string };

/**
 * What writing one world program came to. `exists`: the household already holds a block under its
 * `client_id` (live or removed), left as it is. `unusable_item`: an item key resolved to nothing.
 * `name_taken`: the household has a program of that name. `raced`: another request's program was
 * made between this call's checks and its insert, under this `clientId` or this name; the caller
 * reads again. Only `written` wrote anything.
 */
export type WorldProgramOutcome =
  | { written: true; programPublicId: string }
  | { written: false; why: 'exists' | 'name_taken' | 'raced' }
  | { written: false; why: 'unusable_item'; itemKey: FixtureItemKey };

/**
 * For a refusal that can only be a bug in this module or a writer: the world's own data, which
 * every caller holds to the contract's shapes. Fixed text: a world key and the reason, never a name
 * or a value from the database.
 */
function must<T extends object>(result: ProgramResult<T>, what: string): { ok: true } & T {
  if (!result.ok) throw new Error(`writeWorldProgram: ${what} refused (${result.reason})`);
  return result;
}

/**
 * **Write one program of a fixture `World` into a household, through the real program writers**
 * (spec K11; chunk 2w plan § 2w10, extracted from `seedProgramFixtures`): `createProgram`,
 * `saveWorkout` for each workout and `saveWeek`, so what is written is what a person could have
 * made. Nobody is put on it: a caller that wants athletes runs `putOn` itself.
 *
 * Two callers: the test seed (`./seed-fixtures.ts`), which resolves each item by name through
 * `newItem` and skips what it cannot write; and `copyStarter` (`./copy-starter.ts`), which resolves
 * each by its library slug and answers or throws instead.
 *
 * 1. **A block under `clientId`**, live or removed: `exists`, nothing written.
 * 2. **Every item first** (`itemFor`, the caller's), so a program whose item cannot be used writes
 *    no program at all: `unusable_item`.
 * 3. **The program**, with `starterSlug` when it is a starter's copy; a name the household already
 *    uses: `name_taken`. A plain `createProgram` takes no lock of a caller's, so it can win the
 *    `clientId` or the name first: `raced` for a starter's copy, and nothing goes into that other
 *    program. (The seed passes no `starterSlug`, so its own check can't tell.)
 * 4. **Each workout, then the week.**
 *
 * Call it inside the caller's transaction: a run that fails partway leaves nothing, because the
 * caller's transaction rolls back. One statement at a time: a transaction is one connection.
 */
export async function writeWorldProgram(
  tx: Executor,
  scope: HouseholdScope,
  world: World,
  programId: string,
  options: {
    clientId: string;
    itemFor: (key: FixtureItemKey) => Promise<WorldItem | null>;
    starterSlug?: StarterSlug;
  },
): Promise<WorldProgramOutcome> {
  const { clientId, itemFor, starterSlug } = options;
  const program = world.programs.find((p) => p.id === programId);
  if (!program) throw new Error(`writeWorldProgram: no program ${programId} in the world`);
  if (await programBlockByClientId(tx, scope, clientId)) return { written: false, why: 'exists' };

  const real = new Map<FixtureItemKey, WorldItem>();
  for (const workout of program.workouts) {
    for (const item of workout.items) {
      const found = await itemFor(item.iid);
      if (found) real.set(item.iid, found);
    }
  }
  const unusable = program.workouts.flatMap((w) => w.items).find((item) => !real.has(item.iid));
  if (unusable) return { written: false, why: 'unusable_item', itemKey: unusable.iid };

  const created = await createProgram(
    tx,
    scope,
    { clientId, name: program.name },
    starterSlug === undefined ? {} : { starterSlug },
  );
  if (!created.ok && created.reason === PROGRAM_REFUSAL.name_taken) {
    return { written: false, why: 'name_taken' };
  }
  if (
    !created.ok &&
    (created.reason === PROGRAM_REFUSAL.retry || created.reason === PROGRAM_REFUSAL.not_found)
  ) {
    return { written: false, why: 'raced' };
  }
  const { programPublicId } = must(created, `program ${program.id}`);
  // `createProgram` answers a `clientId` with whatever program holds it. One without this starter's
  // mark is another request's: it is never written into.
  const block = await programBlockByClientId(tx, scope, clientId);
  if ((block?.starterSlug ?? null) !== (starterSlug ?? null)) {
    return { written: false, why: 'raced' };
  }

  const workoutIds = new Map<string, string>();
  for (const workout of program.workouts) {
    const draft = workoutDraft(world, program.id, workout.wid);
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
  return { written: true, programPublicId };
}
