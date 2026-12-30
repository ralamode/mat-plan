import assert from 'node:assert/strict';

import {
  ACTIVITY_TYPE_KEYS,
  movementSlug,
  newId,
  PROFILE_KIND,
  TRACKING_TYPE,
  type Weekday,
  WEEKDAYS,
} from '@mat-plan/shared';
import { eq } from 'drizzle-orm';

import { schema } from '../../src/client';
import type { HouseholdScope } from '../../src/scope';
import type { Executor } from '../../src/writers/executor';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { logRow } from '../../src/writers/day';
import {
  insertMovementOwnedBy,
  insertProgramBlockOwnedBy,
  insertWorkoutOwnedBy,
  programBlockByClientId,
} from '../../src/writers/ownership';

import { inFlight, type RaceContext, type Session, waitUntilBlocked } from './harness';

/**
 * **What the race cases share:** a household and an athlete of its own, and the race itself, where
 * the winner's writer answers inside a transaction its session holds open and the loser must be
 * reported blocked by that session before the winner commits.
 */

/** One writer of a race, run on whichever session the race gives it. */
export type Write<T> = (exec: Executor, scope: HouseholdScope) => Promise<T>;

/** A household holding one item of its own per name. */
export async function householdWith(on: Session, names: readonly string[]) {
  const [row] = await on.db
    .insert(schema.households)
    .values({ publicId: newId(), name: 'The Race' })
    .returning({ id: schema.households.id });
  const scope = householdScopeForScript(row!.id);
  const ids: string[] = [];
  for (const name of names) {
    const publicId = newId();
    await insertMovementOwnedBy(on.db, scope, {
      publicId,
      slug: movementSlug(name),
      name,
      isBodyweight: false,
      trackingType: TRACKING_TYPE.reps,
    });
    ids.push(publicId);
  }
  return { id: row!.id, scope, ids };
}

export async function race<W, L>(
  ctx: RaceContext,
  observer: Session,
  scope: HouseholdScope,
  winner: Write<W>,
  loser: Write<L>,
  what: string,
): Promise<{ won: W; lost: L }> {
  const first = await ctx.open('the winning write');
  const second = await ctx.open('the losing write');
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let answered!: (value: W) => void;
  const wonAnswer = new Promise<W>((resolve) => {
    answered = resolve;
  });
  const held = inFlight(
    first.db.transaction(async (tx) => {
      answered(await winner(tx, scope));
      await released;
    }),
  );
  const won = await Promise.race([
    wonAnswer,
    held.promise.then(() =>
      assert.fail(`${what}: the winner's transaction ended before answering`),
    ),
  ]);
  const losing = inFlight(loser(second.db, scope));
  try {
    await waitUntilBlocked(observer, second, first, losing, what);
  } finally {
    release();
  }
  await held.promise;
  return { won, lost: await losing.promise };
}

/** The Monday every {@link athleteOnProgram} starts on: the races' today. */
export const RACE_DAY = '2026-11-16';
export const RACE_MONDAY_WEEKDAY: Weekday = 1;

/**
 * An athlete on one program since {@link RACE_DAY}, training every weekday, with each of `workouts`
 * on its weekday and holding one set of `movementPublicId`. `ticks(name)` is the ✓ of that set, on
 * {@link RACE_DAY}.
 */
export async function athleteOnProgram(
  on: Session,
  householdId: number,
  movementPublicId: string,
  workouts: readonly { name: string; weekday: Weekday }[],
) {
  const scope = householdScopeForScript(householdId);
  const blockClientId = newId();
  const profilePublicId = newId();
  const [movement] = await on.db
    .select({ id: schema.movements.id })
    .from(schema.movements)
    .where(eq(schema.movements.publicId, movementPublicId));
  await insertProgramBlockOwnedBy(on.db, scope, {
    clientId: blockClientId,
    slug: 'race',
    name: 'Race',
    notes: null,
  });
  const blockId = (await programBlockByClientId(on.db, scope, blockClientId))!.id;
  const ids = new Map<string, { workoutPublicId: string; prescriptionPublicId: string }>();
  for (const { name, weekday } of workouts) {
    const prescriptionPublicId = newId();
    const workout = (await insertWorkoutOwnedBy(on.db, scope, {
      blockId,
      clientId: newId(),
      name,
      description: null,
    }))!;
    await on.db
      .insert(schema.blockDayWorkouts)
      .values({ blockId, weekday, idx: 0, workoutId: workout.id });
    await on.db.insert(schema.prescriptions).values({
      publicId: prescriptionPublicId,
      clientId: newId(),
      blockId,
      workoutId: workout.id,
      movementId: movement!.id,
      idx: 0,
      sets: 1,
      targetReps: '5',
    });
    ids.set(name, { workoutPublicId: workout.publicId, prescriptionPublicId });
  }
  const [profile] = await on.db
    .insert(schema.profiles)
    .values({
      publicId: profilePublicId,
      name: 'Race athlete',
      kind: PROFILE_KIND.kid,
      householdId,
    })
    .returning({ id: schema.profiles.id });
  const [assignment] = await on.db
    .insert(schema.programAssignments)
    .values({
      publicId: newId(),
      profileId: profile!.id,
      blockId,
      idx: 0,
      activeFrom: RACE_DAY,
      activeTo: null,
    })
    .returning({ id: schema.programAssignments.id });
  // Its seven weekday rows, dated from its first day, as Put on writes them: the ✓ is refused
  // `not_scheduled` on a weekday with no row in effect (Beta 1 chunk 2w 2w4).
  await on.db.insert(schema.programAssignmentWeekdays).values(
    WEEKDAYS.map((weekday) => ({
      assignmentId: assignment!.id,
      weekday,
      effectiveFrom: RACE_DAY,
    })),
  );
  const [activity] = await on.db
    .select({ id: schema.activityTypes.id })
    .from(schema.activityTypes)
    .where(eq(schema.activityTypes.key, ACTIVITY_TYPE_KEYS.workout_item));
  const idsOf = (name: string) => {
    const found = ids.get(name);
    if (!found) throw new Error(`no workout "${name}" in this race's program`);
    return found;
  };
  /** A ✓ under its own `clientId`: a second call of one ✓ is a retry of it. */
  const ticks = (name: string): Write<Awaited<ReturnType<typeof logRow>>> => {
    const clientId = newId();
    // The writer opens its own transaction; inside the race's it is a savepoint.
    return (exec, inScope) =>
      logRow(exec as Session['db'], {
        scope: inScope,
        today: RACE_DAY,
        activityTypeId: activity!.id,
        write: {
          clientId,
          profilePublicId,
          day: RACE_DAY,
          ...idsOf(name),
          set: 1,
          values: { quantities: [] },
        },
      });
  };
  return {
    profileId: profile!.id,
    profilePublicId,
    activityTypeId: activity!.id,
    workoutPublicId: (name: string) => idsOf(name).workoutPublicId,
    ticks,
  };
}

/** A program with one workout holding `movementPublicId`, an athlete on it, and a ✓ on its set 1. */
export async function loggableItem(on: Session, householdId: number, movementPublicId: string) {
  const { ticks, profileId, profilePublicId, activityTypeId } = await athleteOnProgram(
    on,
    householdId,
    movementPublicId,
    [{ name: 'Yard day', weekday: RACE_MONDAY_WEEKDAY }],
  );
  return { newTick: () => ticks('Yard day'), profileId, profilePublicId, activityTypeId };
}
