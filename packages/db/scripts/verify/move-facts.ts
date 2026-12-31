import assert from 'node:assert/strict';

import { addDays, newId, WEEKDAYS } from '@mat-plan/shared';
import type { World } from '@mat-plan/shared/program/fixtures';
import { eq, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import type { VerifyTx } from './harness';
import { accepts, indexIsGone } from './last-deploy';

/**
 * **A G1 world's moves and weekday periods as rows** (Beta 1 G1 chunk 2w, 2w5), for the day's proofs
 * (`day-plan.ts`) and the program page's (`program.ts`). By direct insert: a world's moves are dated
 * from its own today, in states `moveWorkout` would refuse to make in one step, and no writer dates
 * weekday periods yet (`changeDays`, 2w9). `assignments` is keyed `athlete/place in their list`,
 * as `factsOf` names one.
 */
type Assignments = ReadonlyMap<string, number>;

/**
 * Replace an assignment's seven weekday rows with the periods the world gives that athlete
 * and program. A pair the world names no weekdays for keeps the seven (F67).
 */
export async function seedWeekdays(
  tx: VerifyTx,
  world: World,
  assignments: Assignments,
): Promise<void> {
  const d = schema.programAssignmentWeekdays;
  // An ended period beside an open one of the same weekday is legal once migration (h) replaces this
  // unique key with one that holds `effective_from`. Dropped here as (h) will; the proof rolls back.
  if (world.weekdays?.some((w) => w.to !== undefined)) {
    const oldKey = 'uq_program_assignment_weekdays_assignment_weekday';
    if (!accepts('move-facts-drops-old-weekday-key', await indexIsGone(tx, oldKey))) {
      await tx.execute(sql`drop index ${sql.identifier(oldKey)}`);
    }
  }
  for (const [athlete, list] of Object.entries(world.assign)) {
    for (const [idx, a] of list.entries()) {
      const periods = (world.weekdays ?? []).filter((w) => w.ath === athlete && w.prog === a.prog);
      if (periods.length === 0) continue;
      const assignmentId = assignments.get(`${athlete}/${idx}`)!;
      await tx.delete(d).where(eq(d.assignmentId, assignmentId));
      for (const period of periods) {
        for (const weekday of WEEKDAYS.filter((k) => period.days.includes(k))) {
          await tx.insert(d).values({
            assignmentId,
            weekday,
            effectiveFrom: period.from,
            effectiveTo: period.to ? addDays(period.to, -1) : null,
          });
        }
      }
    }
  }
}

/** Every move of the world, under the assignment that covers its first due day; a cleared one bare. */
export async function seedMoves(
  tx: VerifyTx,
  world: World,
  at: {
    assignments: Assignments;
    profileIdOf: (athlete: string) => number;
    workoutIdOf: (wid: string) => number;
  },
): Promise<void> {
  for (const move of world.moves ?? []) {
    const idx = (world.assign[move.ath] ?? []).findIndex(
      (a) =>
        a.prog === move.prog &&
        a.from <= move.firstDueDay &&
        (a.to === undefined || move.firstDueDay < a.to),
    );
    assert.ok(idx >= 0, `G1 2w5: move ${move.n} is of an assignment that covers its first due day`);
    const cleared = move.clearedBy !== undefined;
    await tx.insert(schema.workoutMoves).values({
      changeId: newId(),
      profileId: at.profileIdOf(move.ath),
      assignmentId: at.assignments.get(`${move.ath}/${idx}`)!,
      workoutId: at.workoutIdOf(move.wid),
      firstDueDay: move.firstDueDay,
      fromDay: move.fromDay,
      toDay: move.toDay,
      reason: cleared ? null : (move.reason ?? null),
      clearedAt: cleared ? new Date() : null,
      clearedByClientId: cleared ? newId() : null,
    });
  }
}
