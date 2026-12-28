import { and, eq, inArray, isNull, type SQL, sql } from 'drizzle-orm';
import type { PgUpdateSetSource } from 'drizzle-orm/pg-core';

import { isoDaySchema, PROGRAM_REFUSAL, type MoveWorkoutResult } from '@mat-plan/shared';
import { decideMove, type MoveWrite } from '@mat-plan/shared/program/schedule-rules';
import { moveWorkoutSchema } from '@mat-plan/shared/program/writes';

import { schema } from '../../client';
import { scheduleFacts } from '../../queries/program/schedule-facts';
import { WORKOUT_MOVES_CHANGE_ID_UNIQUE_INDEX } from '../../schema';
import type { HouseholdScope } from '../../scope';
import { type Executor, setLocalLockTimeout } from '../executor';
import { athleteTemplateBlockIn, liveMemberOf } from '../ownership';
import { isUniqueViolationOn } from '../unique-violation';
import { lockAthletes } from './assign';
import { purgeScheduleHistory } from './purge-schedule';

const refuse = (reason: Extract<MoveWorkoutResult, { ok: false }>['reason']) => ({
  ok: false as const,
  reason,
});

/**
 * `ProgramActions.moveWorkout`'s and `DayActions.moveWorkout`'s writer (Beta 1 G1 chunk 2w, 2w6; spec
 * P2, P3, K6, K14): move one occurrence of a workout to another day, or back to its own. `today` is
 * the athlete's today and `movedBy` the signed-in login, both the caller's: neither is ever the body's.
 * What is stored is that login's membership of this household (`liveMemberOf`).
 *
 * **It decides nothing itself.** The order it answers in is `PROGRAM_REFUSALS`' docblock; steps 4 to 8
 * are `decideMove`'s, over `scheduleFacts` read under the lock, and this maps its `write` to SQL:
 *
 * - **a move** marks the occurrence's active row superseded, then inserts the new active one. In that
 *   order: `uq_workout_moves_occurrence` holds one active row an occurrence;
 * - **a move home** marks every row of the chain that has no `cleared_at` yet, superseded ones
 *   included, and drops each one's `reason` and `moved_by` (`workout_moves_cleared_is_bare_check`). An
 *   earlier move home's marker is never overwritten, so its own retry is still recognised (RG43).
 *
 * **Locks: the athlete's profile row** (`lockAthletes`), before anything about the schedule is read. A
 * ✓ takes the same row `FOR SHARE`, so a set is never logged on a day a move is taking away, and two
 * moves run one after the other: the cap and `already_on_day` are judged on what the first one stored.
 * No program lock: a program edit is outside this domain (spec § Workout occurrences → Locks).
 * `lock_timeout` bounds the wait, as for the day's writers.
 *
 * **A `clientId` stored for another athlete or program** is no replay (the lookup is this program's
 * rows), so the insert meets the unique index: `not_found`, written nothing, never a throw. A move home
 * inserts nothing, so it is made whoever's id it carries.
 */
export async function moveWorkout(
  exec: Executor,
  scope: HouseholdScope,
  input: unknown,
  { today, movedBy }: { today: string; movedBy: { clerkUserId: string } },
): Promise<MoveWorkoutResult> {
  if (!isoDaySchema.safeParse(today).success) {
    throw new Error('moveWorkout needs today as an ISO day');
  }
  // 2 — the shape. The parse hands every id back in lower case (C25; lane guide invariant 15).
  const parsed = moveWorkoutSchema.safeParse(input);
  if (!parsed.success) return refuse(PROGRAM_REFUSAL.invalid);
  const move = parsed.data;

  try {
    return await exec.transaction(async (tx) => {
      await setLocalLockTimeout(tx);
      // 3 — ownership only: an archived athlete and a hidden workout of theirs pass, so a retry still
      //     finds its move (`decideMove` refuses a new move of either).
      const athletes = await lockAthletes(tx, scope, [move.profilePublicId], { archivedToo: true });
      if (!athletes) return refuse(PROGRAM_REFUSAL.not_found);
      const athleteId = athletes[0]!.id;
      const workout = await movableWorkout(tx, scope, athleteId, move.workoutPublicId);
      if (!workout) return refuse(PROGRAM_REFUSAL.not_found);

      // 4 to 8.
      const facts = await scheduleFacts(tx, scope, [{ id: athleteId, current: [] }], today, move);
      const { result, write } = decideMove(
        facts.get(athleteId)!,
        workout.programPublicId,
        move,
        today,
      );
      if (!write) return result;
      await store(tx, write, {
        profileId: athleteId,
        workoutId: workout.id,
        // Read in the insert itself; `null` once the login is no longer a member.
        movedBy: sql`(${tx
          .select({ id: schema.householdMembers.id })
          .from(schema.householdMembers)
          .where(liveMemberOf(scope, movedBy.clerkUserId))
          .limit(1)})`,
      });
      await purgeScheduleHistory(tx, [athleteId]);
      return result;
    });
  } catch (error) {
    // The whole transaction rolled back, the superseded marker included.
    if (isUniqueViolationOn(error, WORKOUT_MOVES_CHANGE_ID_UNIQUE_INDEX)) {
      return refuse(PROGRAM_REFUSAL.not_found);
    }
    throw error;
  }
}

/**
 * Step 3's workout, hidden or not, on a template block of the scope and of the athlete's own household
 * (`athleteTemplateBlockIn`), with the program it names. `null` for any other id.
 */
async function movableWorkout(
  tx: Executor,
  scope: HouseholdScope,
  profileId: number,
  workoutPublicId: string,
): Promise<{ id: number; programPublicId: string } | null> {
  const [row] = await tx
    .select({ id: schema.workouts.id, programPublicId: schema.programBlocks.publicId })
    .from(schema.workouts)
    .innerJoin(schema.programBlocks, eq(schema.programBlocks.id, schema.workouts.blockId))
    .where(
      and(eq(schema.workouts.publicId, workoutPublicId), athleteTemplateBlockIn(scope, profileId)),
    )
    .limit(1);
  return row ?? null;
}

/** `decideMove`'s `write`, as SQL. Every row is named by its `change_id` and pinned to the athlete. */
async function store(
  tx: Executor,
  write: MoveWrite,
  by: { profileId: number; workoutId: number; movedBy: SQL },
): Promise<void> {
  const m = schema.workoutMoves;
  const mark = async (changeIds: readonly string[], set: PgUpdateSetSource<typeof m>) => {
    const marked = await tx
      .update(m)
      .set({ ...set, updatedAt: sql`now()` })
      .where(
        and(
          eq(m.profileId, by.profileId),
          inArray(m.changeId, [...changeIds]),
          isNull(m.clearedAt),
        ),
      )
      .returning({ id: m.id });
    // Read under the same lock a moment ago, so a short count is a bug: thrown, so nothing is kept.
    if (marked.length !== changeIds.length) {
      throw new Error(`moveWorkout marked ${marked.length} of ${changeIds.length} rows`);
    }
  };
  if (write.kind === 'home') {
    return mark(write.clears, {
      clearedAt: sql`now()`,
      clearedByClientId: write.clientId,
      reason: null,
      movedBy: null,
    });
  }
  const { insert, supersedes } = write;
  if (supersedes) {
    await mark([supersedes], {
      supersededAt: sql`now()`,
      supersededByChangeId: insert.clientId,
    });
  }
  await tx.insert(m).values({
    changeId: insert.clientId,
    profileId: by.profileId,
    assignmentId: Number(insert.assignmentId),
    workoutId: by.workoutId,
    firstDueDay: insert.firstDueDay,
    fromDay: insert.fromDay,
    toDay: insert.toDay,
    reason: insert.reason ?? null,
    movedBy: by.movedBy,
  });
}
