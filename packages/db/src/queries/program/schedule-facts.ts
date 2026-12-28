import {
  addDays,
  emptyWeek,
  MISSED_MOVE_WINDOW_DAYS,
  type MoveReason,
  type MoveWorkout,
  type Weekday,
} from '@mat-plan/shared';
import type { ScheduleFacts } from '@mat-plan/shared/program/dueness';
import { and, asc, eq, gte, inArray, isNotNull, isNull, or, type SQL, sql } from 'drizzle-orm';

import { schema } from '../../client';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../../writers/executor';
import { inHousehold, templateBlockIn } from '../../writers/ownership';
import { programRow } from '../day/program-rows';

/** A move row that is its occurrence's active one: neither superseded nor cleared (`isActiveMove`). */
export function isActiveMoveRow() {
  return and(isNull(schema.workoutMoves.supersededAt), isNull(schema.workoutMoves.clearedAt));
}

/**
 * **What the database holds about where an athlete's workouts are due** (Beta 1 G1 chunk 2w, D4), as
 * the `ScheduleFacts` the pure rules read (`@mat-plan/shared/program/dueness`, `schedule-rules`). The
 * day page and the program page hand it to `scheduleKeys`, the move writer to `decideMove`, and the ✓
 * to `workoutDueOn`. So a page and a write judge one set of facts by one set of rules.
 *
 * **One statement for every athlete asked about**: one row per athlete, each list built by a
 * subquery on that row. So an athlete's facts are one snapshot, and a page with many athletes sends
 * one read, not one per athlete.
 *
 * What each list holds, and why:
 *
 * - **Assignments:** live rows on this household's template blocks, **a hidden program's included**
 *   (`live: false`): the rules put a hidden program on no day, but a move of one still counts toward
 *   the cap (`schedule-rules.ts`).
 * - **Weekdays:** live rows. A row with no `effective_from` applies from its assignment's first day.
 * - **Moves:** the ACTIVE rows (neither superseded nor cleared), whatever their assignment. For a
 *   move being made (`moving`), **the marked rows too**: a retry is recognised by its own row, whatever
 *   happened to it since (`replayOf`).
 * - **Sets:** the days each workout has a program row on, live or un-ticked (`hide_reason` NULL in a
 *   live session), never a cleared day's. From the start of the move window, or from the earliest day a
 *   move **still inside the window** lands on when that is before it: a page asks about no earlier day,
 *   and an older move is refused whether or not it was started. So one old move never makes a page read
 *   every day logged since. For a move being made, the named occurrence's own day is read however old
 *   it is, because `started` is answered before `out_of_window`.
 *
 * 🔴 **`moved_by` is never selected** (which member moved it): no read returns it, and nothing here
 * needs it.
 *
 * `current` is each athlete's current programs in their order (`currentPrograms`), from the caller, so
 * the facts rank programs as the page lists them. The profile ids are the caller's, and are checked
 * against the scope again here. An athlete no longer live in the scope is absent from the answer.
 */
export async function scheduleFacts(
  exec: Executor,
  scope: HouseholdScope,
  athletes: ReadonlyArray<{ id: number; current: ReadonlyArray<{ blockId: number }> }>,
  today: string,
  /** The occurrence a move is being made of: the writer's facts, never a page's. */
  moving?: Pick<MoveWorkout, 'workoutPublicId' | 'firstDueDay'>,
): Promise<Map<number, ScheduleFacts>> {
  if (athletes.length === 0) return new Map();
  const profile = schema.profiles;
  const a = schema.programAssignments;
  const d = schema.programAssignmentWeekdays;
  const b = schema.programBlocks;
  const w = schema.workouts;
  const slot = schema.blockDayWorkouts;
  const m = schema.workoutMoves;
  const e = schema.entries;
  const s = schema.sessions;

  /** The block is the scope's, and in the household of the row's athlete (`programBlockOfProfile`). */
  const blockOfAthlete = and(templateBlockIn(scope), eq(b.householdId, profile.householdId));
  const liveAssignment = and(eq(a.profileId, profile.id), isNull(a.deletedAt), blockOfAthlete);

  const assignments = exec
    .select({
      id: sql`${a.id}`.as('id'),
      blockId: sql`${a.blockId}`.as('blockId'),
      from: sql`${a.activeFrom}`.as('from'),
      lastDay: sql`${a.activeTo}`.as('lastDay'),
    })
    .from(a)
    .innerJoin(b, eq(b.id, a.blockId))
    .where(liveAssignment)
    .orderBy(asc(a.idx), asc(a.id));
  const weekdays = exec
    .select({
      assignmentId: sql`${d.assignmentId}`.as('assignmentId'),
      weekday: sql`${d.weekday}`.as('weekday'),
      from: sql`coalesce(${d.effectiveFrom}, ${a.activeFrom})`.as('from'),
      lastDay: sql`${d.effectiveTo}`.as('lastDay'),
    })
    .from(d)
    .innerJoin(a, eq(a.id, d.assignmentId))
    .innerJoin(b, eq(b.id, a.blockId))
    .where(and(liveAssignment, isNull(d.deletedAt)))
    .orderBy(asc(d.id));
  const blockIds = exec
    .select({ id: a.blockId })
    .from(a)
    .where(and(eq(a.profileId, profile.id), isNull(a.deletedAt)));
  const programs = exec
    .select({
      blockId: sql`${b.id}`.as('blockId'),
      programPublicId: sql`${b.publicId}`.as('programPublicId'),
      name: sql`${b.name}`.as('name'),
      live: sql`${b.deletedAt} is null`.as('live'),
    })
    .from(b)
    .where(and(blockOfAthlete, inArray(b.id, blockIds)))
    .orderBy(asc(b.id));
  // In the order they were made, as the program page lists them.
  const workouts = exec
    .select({
      blockId: sql`${w.blockId}`.as('blockId'),
      workoutPublicId: sql`${w.publicId}`.as('workoutPublicId'),
      name: sql`${w.name}`.as('name'),
    })
    .from(w)
    .innerJoin(b, eq(b.id, w.blockId))
    .where(and(blockOfAthlete, inArray(b.id, blockIds), isNull(w.deletedAt)))
    .orderBy(asc(w.id));
  const slots = exec
    .select({
      blockId: sql`${slot.blockId}`.as('blockId'),
      weekday: sql`${slot.weekday}`.as('weekday'),
      workoutPublicId: sql`${w.publicId}`.as('workoutPublicId'),
    })
    .from(slot)
    .innerJoin(w, and(eq(w.id, slot.workoutId), isNull(w.deletedAt)))
    .innerJoin(b, eq(b.id, slot.blockId))
    .where(and(blockOfAthlete, inArray(b.id, blockIds), isNull(slot.deletedAt)))
    .orderBy(asc(slot.blockId), asc(slot.weekday), asc(slot.idx));

  const activeMove = and(eq(m.profileId, profile.id), isActiveMoveRow());
  const moves = exec
    .select({
      assignmentId: sql`${m.assignmentId}`.as('assignmentId'),
      workoutPublicId: sql`${w.publicId}`.as('workoutPublicId'),
      firstDueDay: sql`${m.firstDueDay}`.as('firstDueDay'),
      fromDay: sql`${m.fromDay}`.as('fromDay'),
      toDay: sql`${m.toDay}`.as('toDay'),
      reason: sql`${m.reason}`.as('reason'),
      clientId: sql`${m.changeId}`.as('clientId'),
      supersededByChangeId: sql`${m.supersededByChangeId}`.as('supersededByChangeId'),
      clearedByClientId: sql`${m.clearedByClientId}`.as('clearedByClientId'),
    })
    .from(m)
    .innerJoin(w, eq(w.id, m.workoutId))
    .innerJoin(b, eq(b.id, w.blockId))
    .where(and(moving ? eq(m.profileId, profile.id) : activeMove, blockOfAthlete))
    .orderBy(asc(m.id));
  const windowStart = addDays(today, -MISSED_MOVE_WINDOW_DAYS);
  const firstLanding = exec
    .select({ day: sql`min(${m.toDay})`.as('day') })
    .from(m)
    .where(and(activeMove, gte(m.firstDueDay, windowStart)));
  // `least` skips a NULL: an athlete with no such move reads from the window's start.
  const inReach = sql`${e.activityDate} >= least(${windowStart}::date, (${firstLanding}))`;
  // Where the named occurrence sits: its first due day, or where its active move lands.
  const ofTheMoved =
    moving &&
    and(
      eq(w.publicId, moving.workoutPublicId),
      or(
        eq(e.activityDate, moving.firstDueDay),
        inArray(
          e.activityDate,
          exec
            .select({ day: m.toDay })
            .from(m)
            .where(and(activeMove, eq(m.workoutId, w.id), eq(m.firstDueDay, moving.firstDueDay))),
        ),
      ),
    );
  const sets = exec
    .selectDistinct({
      programPublicId: sql`${b.publicId}`.as('programPublicId'),
      workoutPublicId: sql`${w.publicId}`.as('workoutPublicId'),
      day: sql`${e.activityDate}`.as('day'),
    })
    .from(e)
    .innerJoin(s, and(eq(s.id, e.sessionId), eq(s.profileId, e.profileId)))
    .innerJoin(w, eq(w.id, s.workoutId))
    .innerJoin(b, eq(b.id, w.blockId))
    .where(
      and(
        eq(e.profileId, profile.id),
        blockOfAthlete,
        programRow(),
        isNotNull(e.movementId),
        or(isNull(e.deletedAt), and(isNull(e.hideReason), isNull(s.deletedAt))),
        or(inReach, ofTheMoved),
      ),
    );

  const rows = await exec
    .select({
      id: profile.id,
      archivedAt: profile.archivedAt,
      assignments: listOf<AssignmentRow>(assignments.getSQL()),
      weekdays: listOf<WeekdayRow>(weekdays.getSQL()),
      programs: listOf<ProgramRow>(programs.getSQL()),
      workouts: listOf<WorkoutRow>(workouts.getSQL()),
      slots: listOf<SlotRow>(slots.getSQL()),
      moves: listOf<MoveRow>(moves.getSQL()),
      sets: listOf<ScheduleFacts['sets'][number]>(sets.getSQL()),
    })
    .from(profile)
    .where(
      and(
        inArray(
          profile.id,
          athletes.map((athlete) => athlete.id),
        ),
        inHousehold(scope),
        isNull(profile.deletedAt),
      ),
    );

  const currentOf = new Map(
    athletes.map((athlete) => [athlete.id, athlete.current.map((p) => p.blockId)]),
  );
  return new Map(
    rows.map((row) => [row.id, factsOfRow(row, currentOf.get(row.id) ?? [])] as const),
  );
}

type AssignmentRow = { id: number; blockId: number; from: string; lastDay: string | null };
type WeekdayRow = { assignmentId: number; weekday: Weekday; from: string; lastDay: string | null };
type ProgramRow = { blockId: number; programPublicId: string; name: string; live: boolean };
type WorkoutRow = { blockId: number; workoutPublicId: string; name: string };
type SlotRow = { blockId: number; weekday: Weekday; workoutPublicId: string };
type MoveRow = {
  assignmentId: number;
  workoutPublicId: string;
  firstDueDay: string;
  fromDay: string;
  toDay: string;
  reason: MoveReason | null;
  clientId: string;
  supersededByChangeId: string | null;
  clearedByClientId: string | null;
};

/**
 * A subquery's rows as one JSON list, in its order, `[]` for none. A date in it is JSON's ISO day,
 * whatever the session's `DateStyle`.
 */
function listOf<T>(rows: SQL) {
  return sql<
    T[]
  >`(select coalesce(json_agg(row_to_json(listed)), '[]'::json) from (${rows}) listed)`;
}

function factsOfRow(
  row: {
    archivedAt: Date | null;
    assignments: AssignmentRow[];
    weekdays: WeekdayRow[];
    programs: ProgramRow[];
    workouts: WorkoutRow[];
    slots: SlotRow[];
    moves: MoveRow[];
    sets: ScheduleFacts['sets'][number][];
  },
  current: readonly number[],
): ScheduleFacts {
  const publicIdOf = new Map(row.programs.map((p) => [p.blockId, p.programPublicId]));
  return {
    archived: row.archivedAt !== null,
    programs: row.programs.map(({ blockId, programPublicId, name, live }) => {
      const week = emptyWeek<string>();
      for (const s of row.slots) if (s.blockId === blockId) week[s.weekday].push(s.workoutPublicId);
      const order = current.indexOf(blockId);
      return {
        programPublicId,
        name,
        live,
        order: order < 0 ? null : order,
        workouts: row.workouts
          .filter((w) => w.blockId === blockId)
          .map((w) => ({ workoutPublicId: w.workoutPublicId, name: w.name })),
        week,
      };
    }),
    assignments: row.assignments.map((a) => ({
      assignmentId: String(a.id),
      programPublicId: publicIdOf.get(a.blockId)!,
      from: a.from,
      lastDay: a.lastDay,
    })),
    weekdays: row.weekdays.map((d) => ({ ...d, assignmentId: String(d.assignmentId) })),
    moves: row.moves.map(
      ({ reason, assignmentId, supersededByChangeId, clearedByClientId, ...move }) => ({
        ...move,
        assignmentId: String(assignmentId),
        ...(reason ? { reason } : {}),
        ...(supersededByChangeId ? { supersededByChangeId } : {}),
        ...(clearedByClientId ? { clearedByClientId } : {}),
      }),
    ),
    sets: row.sets,
  };
}
