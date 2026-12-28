import assert from 'node:assert/strict';

import {
  addDays,
  HOUSEHOLD_ROLE,
  MAX_MOVED_ONTO_DAY,
  type MoveWorkoutResult,
  newId,
  PROGRAM_REFUSAL,
  ROW_REFUSAL,
  type Weekday,
} from '@mat-plan/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';

import { schema } from '../../src/client';
import type { HouseholdScope } from '../../src/scope';
import { moveWorkout } from '../../src/writers/program';

import { athleteOnProgram, householdWith, race, RACE_DAY, type Write } from './fixture';
import type { RaceCase, RaceContext, Session } from './harness';

/**
 * **Moving a workout while something else happens to the same athlete** (Beta 1 G1 chunk 2w, 2w6;
 * spec § Workout occurrences → Locks). Every schedule write takes the athlete's profile row first,
 * and a ✓ takes it `FOR SHARE`, so each pair below runs one after the other: the second is judged on
 * what the first one stored. Without the lock both would be judged on the same old facts.
 *
 * What one move stores is `db:verify`'s (`../verify/move-workout.ts`).
 */

const T = '2w6 race';
const TODAY = RACE_DAY; // a Monday
const TUESDAY = addDays(TODAY, 1);
const THURSDAY = addDays(TODAY, 3);
const FRIDAY = addDays(TODAY, 4);

/** A workout due on each of Tuesday, Wednesday and Thursday, and a member's login to move them. */
const WORKOUTS = [
  { name: 'Tuesday work', weekday: 2, due: TUESDAY },
  { name: 'Wednesday work', weekday: 3, due: addDays(TODAY, 2) },
  { name: 'Thursday work', weekday: 4, due: THURSDAY },
] as const satisfies readonly { name: string; weekday: Weekday; due: string }[];
type WorkoutName = (typeof WORKOUTS)[number]['name'];

async function mover(ctx: RaceContext) {
  const setup = await ctx.open('the setup');
  const { id, scope, ids } = await householdWith(setup, ['Yard One']);
  const athlete = await athleteOnProgram(setup, id, ids[0]!, WORKOUTS);
  const clerkUserId = `user_move${newId().slice(-12)}`;
  await setup.db
    .insert(schema.householdMembers)
    .values({ publicId: newId(), householdId: id, clerkUserId, role: HOUSEHOLD_ROLE.owner });
  const moves =
    (name: WorkoutName, toDay: string, clientId = newId()): Write<MoveWorkoutResult> =>
    (exec, inScope) =>
      moveWorkout(
        exec,
        inScope,
        {
          clientId,
          profilePublicId: athlete.profilePublicId,
          workoutPublicId: athlete.workoutPublicId(name),
          firstDueDay: WORKOUTS.find((w) => w.name === name)!.due,
          toDay,
        },
        { today: TODAY, movedBy: { clerkUserId } },
      );
  return { setup, scope, ...athlete, moves };
}

const done = async (on: Session, scope: HouseholdScope, move: Write<MoveWorkoutResult>) =>
  assert.equal((await move(on.db, scope)).ok, true, `${T}: the setup's move is stored`);

/** The athlete's active moves: where each one is now, in the order they were made. */
const activeMoves = (on: Session, profileId: number) =>
  on.db
    .select({ changeId: schema.workoutMoves.changeId, toDay: schema.workoutMoves.toDay })
    .from(schema.workoutMoves)
    .where(
      and(
        eq(schema.workoutMoves.profileId, profileId),
        isNull(schema.workoutMoves.supersededAt),
        isNull(schema.workoutMoves.clearedAt),
      ),
    )
    .orderBy(asc(schema.workoutMoves.id));

export const MOVE_RACE_CASES: readonly RaceCase[] = [
  // First, because only the athlete's lock makes these two wait: two moves of ONE workout would also
  // wait on its unique index, so a lost lock would not show there as a missing wait (patch 1167).
  {
    name: 'move: two workouts moved at once onto a day with room for one: the second is refused (P3)',
    async run(ctx) {
      const { setup, scope, profileId, moves } = await mover(ctx);
      assert.equal(MAX_MOVED_ONTO_DAY, 2, `${T}: one move leaves room for one more`);
      await done(setup, scope, moves('Tuesday work', FRIDAY));
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        moves('Wednesday work', FRIDAY),
        moves('Thursday work', FRIDAY),
        `${T}: the third move waits for the second`,
      );
      assert.equal(won.ok, true, `${T}: the second move onto the day is made`);
      assert.deepEqual(
        lost,
        { ok: false, reason: PROGRAM_REFUSAL.limit_reached },
        `${T}: the cap holds under two moves at once`,
      );
      assert.equal(
        (await activeMoves(setup, profileId)).length,
        MAX_MOVED_ONTO_DAY,
        `${T}: the refused move is not stored`,
      );
    },
  },
  {
    name: 'move: one workout moved to two days at once: the later move is where it is (RG02)',
    async run(ctx) {
      const { setup, scope, profileId, moves } = await mover(ctx);
      const [first, second] = [newId(), newId()];
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        moves('Tuesday work', THURSDAY, first),
        moves('Tuesday work', FRIDAY, second),
        `${T}: the second move waits for the first`,
      );
      assert.deepEqual(
        won,
        { ok: true, fromDay: TUESDAY, toDay: THURSDAY },
        `${T}: the first move is made`,
      );
      assert.deepEqual(
        lost,
        { ok: true, fromDay: THURSDAY, toDay: FRIDAY },
        `${T}: the second move leaves the day the first one put it on`,
      );
      assert.deepEqual(
        await activeMoves(setup, profileId),
        [{ changeId: second, toDay: FRIDAY }],
        `${T}: one active move, the later one`,
      );
      const [superseded] = await setup.db
        .select({ by: schema.workoutMoves.supersededByChangeId })
        .from(schema.workoutMoves)
        .where(eq(schema.workoutMoves.changeId, first));
      assert.equal(superseded?.by, second, `${T}: the first move is superseded by the second`);
    },
  },
  {
    name: 'move: a ✓ while its workout is being moved home: the ✓ is refused',
    async run(ctx) {
      const { setup, scope, profileId, moves, ticks } = await mover(ctx);
      await done(setup, scope, moves('Tuesday work', TODAY));
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        moves('Tuesday work', TUESDAY),
        ticks('Tuesday work'),
        `${T}: the ✓ waits for the move home`,
      );
      assert.equal(won.ok, true, `${T}: the move home is made`);
      assert.deepEqual(
        lost,
        { ok: false, reason: ROW_REFUSAL.not_scheduled },
        `${T}: a ✓ behind a move home is refused`,
      );
      assert.deepEqual(
        await setup.db
          .select({ id: schema.entries.id })
          .from(schema.entries)
          .where(eq(schema.entries.profileId, profileId)),
        [],
        `${T}: no set is logged on a day its workout has left`,
      );
    },
  },
  {
    name: 'move: a move home while a set of the workout is being logged: the move home is refused',
    async run(ctx) {
      const { setup, scope, profileId, moves, ticks } = await mover(ctx);
      await done(setup, scope, moves('Tuesday work', TODAY));
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        ticks('Tuesday work'),
        moves('Tuesday work', TUESDAY),
        `${T}: the move home waits for the ✓`,
      );
      assert.equal(won.ok, true, `${T}: the set is logged`);
      assert.deepEqual(
        lost,
        { ok: false, reason: PROGRAM_REFUSAL.started },
        `${T}: a move home behind a ✓ is refused`,
      );
      assert.equal(
        (await activeMoves(setup, profileId)).length,
        1,
        `${T}: the workout stays where its set is`,
      );
    },
  },
];
