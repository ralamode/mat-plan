import { and, inArray, isNotNull, sql } from 'drizzle-orm';

import { schema } from '../../client';
import type { Executor } from '../executor';

/** The least time a cleared move or a removed weekday row is kept, for a retry to be recognised by. */
export const SCHEDULE_HISTORY_HOURS = 48;

/**
 * **The purge every schedule write ends with** (Beta 1 spec § The way back; chunk 2w, 2w6): these
 * athletes' **cleared moves** and **soft-deleted weekday rows**, hard-deleted once they are older than
 * `SCHEDULE_HISTORY_HOURS`. Until then a retry finds its own row (`replayOf`); after, it is a new write,
 * which the spec's replay contract states as a limit.
 *
 * - **Never a row that still says something:** an active move, a superseded one whose occurrence was
 *   not moved home, and a live weekday row all stay.
 * - It runs in the caller's transaction, under `lockAthletes`, **after the caller's own write**, so a
 *   refused call purges nothing. Move day, Put on and Take off call it; Change days will.
 * - The age is the database's clock against its own `now()` stamps, so no device's clock decides it.
 * - It names rows by the athlete, whatever the assignment's state: a removed start's rows go too.
 */
export async function purgeScheduleHistory(
  tx: Executor,
  profileIds: readonly number[],
): Promise<void> {
  const m = schema.workoutMoves;
  const d = schema.programAssignmentWeekdays;
  const a = schema.programAssignments;
  const cutoff = sql`now() - make_interval(hours => ${SCHEDULE_HISTORY_HOURS})`;
  await tx
    .delete(m)
    .where(
      and(
        inArray(m.profileId, [...profileIds]),
        isNotNull(m.clearedAt),
        sql`${m.clearedAt} < ${cutoff}`,
      ),
    );
  await tx.delete(d).where(
    and(
      inArray(
        d.assignmentId,
        tx
          .select({ id: a.id })
          .from(a)
          .where(inArray(a.profileId, [...profileIds])),
      ),
      isNotNull(d.deletedAt),
      sql`${d.deletedAt} < ${cutoff}`,
    ),
  );
}
