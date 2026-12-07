import { addDays, localWeekday, MONDAY_FIRST, type Weekday, weekdaySchema } from '../day';
import {
  activeMove,
  assignmentOn,
  assignmentsOn,
  covers,
  inMoveHorizon,
  inMoveWindow,
  isActiveMove,
  movableOccurrences,
  occurrencesOn,
  occurrenceStarted,
  regularlyDueOn,
  type ScheduleAssignment,
  type ScheduleFacts,
  type ScheduleMove,
} from './dueness';
import type { Occurrence } from './program-shapes';
import { MAX_MOVED_ONTO_DAY } from './schedule';
import type { ChangeDays, ChangeDaysResult, MoveWorkout, MoveWorkoutResult } from './writes';

/**
 * **What a schedule write does, and what a read may offer** (Beta 1 spec K6, K7, K14; chunk 0 plan,
 * `docs/plans/beta1-g1-chunk-0-refresh-pr-8.md` P54 to P57). Pure: facts in, a decision out, no
 * database and no clock (the caller passes `today`). `./dueness` answers "is it due"; this module
 * answers "may it move", "what changes" and "may Move back be offered", from the same facts.
 *
 * **Who reads it:** from PR 8b, the contract's fixture builder and the preview's fakes; then
 * chunk 2w's schedule writers, which map a decision's `write` to SQL under the profile lock and are held to
 * this module by the case table (owed). On its own subpath,
 * `@mat-plan/shared/program/schedule-rules`, never the barrel.
 *
 * **The order a move is answered in** is `PROGRAM_REFUSALS`' docblock (`./actions`). Steps 1 to 3
 * are the caller's (the transport's words, the schema, ownership, which needs the household); the
 * caller passes the program the workout belongs to, which it resolved at step 3, so a hidden
 * workout still finds its program. `decideMove` is steps 4 to 8.
 */

/** A move's success, or one of the words a move answers (`MOVE_WORKOUT_REFUSALS`). */
type MoveAnswer = MoveWorkoutResult;
type MoveSuccess = Extract<MoveAnswer, { ok: true }>;
type MoveRefusal = Extract<MoveAnswer, { ok: false }>;

/**
 * **What a move writes** (P55), for the writer to map to SQL and a fake to apply (`applyMove`).
 * Rows are named by their `clientId` (the move's `change_id`, unique per row).
 *
 * - `move`: insert one active row; `supersedes` is the occurrence's active row, marked with the new
 *   row's `clientId`, or `null` for a first move.
 * - `home`: mark every row of the occurrence that carries no marker yet, superseded ones included,
 *   with the move home's `clientId`, and drop each one's reason (and, in the database, `moved_by`:
 *   chunk 1 (c)'s `workout_moves_cleared_is_bare_check`). A row that already carries a marker keeps
 *   it, so an earlier move home is still recognised by its own id (RG43).
 */
export type MoveWrite =
  | { kind: 'move'; insert: ScheduleMove; supersedes: string | null }
  | { kind: 'home'; clientId: string; clears: string[] };

/** `decideMove`'s answer: the receipt or refusal, and what to write when there is something to. */
export type MoveDecision = { result: MoveAnswer; write?: MoveWrite };

/** The occurrence a move names (K14's key) and the day it is asked to go to. */
type MoveRequest = Pick<MoveWorkout, 'workoutPublicId' | 'firstDueDay' | 'toDay'>;

const refuse = (reason: MoveRefusal['reason']): MoveRefusal => ({ ok: false, reason });

/** The program an assignment row is of, or `undefined` for a row the facts do not hold. */
function programOfAssignment(facts: ScheduleFacts, assignmentId: string) {
  return facts.assignments.find((a) => a.assignmentId === assignmentId)?.programPublicId;
}

/**
 * **Step 5: the horizon** (`PROGRAM_REFUSALS`' order). A `toDay` or a `firstDueDay` further ahead
 * than the day page opens is an input out of range: `invalid`. It runs after the replay lookup, so
 * a retry from a device whose day is one behind the first call's still answers its receipt. A
 * caller that needs it apart from `decideMove` (2w's writer) runs it after ownership and the replay.
 */
export function moveHorizonRefusal(request: MoveRequest, today: string): MoveRefusal | undefined {
  return inMoveHorizon(request.toDay, today) && inMoveHorizon(request.firstDueDay, today)
    ? undefined
    : refuse('invalid');
}

/**
 * **Step 4: the replay** (P55; spec § Replay contract). It reads the program's move rows by
 * `clientId`, never what is due now: first as a move home's marker (RG43), whose `fromDay` is the
 * cleared chain's one row that was active when it was cleared (P24); then as a row's own id, which
 * answers `moved_home` once a move home cleared it (RG40), else that row's two days (RG22).
 *
 * **A row whose assignment the facts no longer hold is read too, when its workout is the request's
 * program's:** Take off removes a start still to come (a soft delete), and a move of that
 * assignment must still answer its receipt. Such a row counts nowhere else (not the cap, not an
 * occurrence). The writer therefore loads the athlete's move rows whatever their assignment (owed
 * to 2w).
 */
function replayOf(facts: ScheduleFacts, programPublicId: string, input: MoveWorkout) {
  const { clientId, workoutPublicId } = input;
  // An unknown assignment's row has no program of its own; its workout names one. It is kept when
  // that workout is the request's, or one of the request's program's workouts, so the lookup has
  // the same program scope as a held assignment's rows (§ Replay contract).
  const workouts = new Set(
    facts.programs
      .find((p) => p.programPublicId === programPublicId)
      ?.workouts.map((w) => w.workoutPublicId),
  );
  workouts.add(workoutPublicId);
  const rows = facts.moves.filter((m) => {
    const program = programOfAssignment(facts, m.assignmentId);
    return (
      program === programPublicId || (program === undefined && workouts.has(m.workoutPublicId))
    );
  });
  const cleared = rows.filter((m) => m.clearedByClientId === clientId);
  if (cleared.length) {
    // The writes leave exactly one; the last row stands in for broken facts rather than throwing.
    const last = cleared.find((m) => m.supersededByChangeId === undefined) ?? cleared.at(-1)!;
    return { ok: true, fromDay: last.toDay, toDay: last.firstDueDay } satisfies MoveSuccess;
  }
  const own = rows.find((m) => m.clientId === clientId);
  if (!own) return undefined;
  if (own.clearedByClientId !== undefined) return refuse('moved_home');
  return { ok: true, fromDay: own.fromDay, toDay: own.toDay } satisfies MoveSuccess;
}

/**
 * **The occurrence a move names** (K14's key is the assignment, W and `firstDueDay`; P56, as built):
 * the program's assignment covering `firstDueDay`, with its active row of W there, or W regularly
 * due there, as `./dueness` resolves it. Only when that finds nothing, an active row of another
 * assignment of the program: its own assignment ended before `firstDueDay` (a move earlier than
 * home, then Take off). A row of an ended assignment never takes over the new assignment's
 * occurrence.
 */
function occurrenceFor(
  facts: ScheduleFacts,
  programPublicId: string,
  workoutPublicId: string,
  firstDueDay: string,
): { assignment: ScheduleAssignment; active: ScheduleMove | undefined } | undefined {
  const covering = assignmentOn(facts, programPublicId, firstDueDay);
  if (covering) {
    const key = { assignmentId: covering.assignmentId, workoutPublicId, firstDueDay };
    const active = activeMove(facts, key);
    if (active || regularlyDueOn(facts, workoutPublicId, firstDueDay)) {
      return { assignment: covering, active };
    }
  }
  const other = facts.moves.find(
    (m) =>
      isActiveMove(m) &&
      m.workoutPublicId === workoutPublicId &&
      m.firstDueDay === firstDueDay &&
      programOfAssignment(facts, m.assignmentId) === programPublicId,
  );
  const assignment = other && facts.assignments.find((a) => a.assignmentId === other.assignmentId);
  return other && assignment ? { assignment, active: other } : undefined;
}

/** What `judge` found to write: a move from the day the occurrence is on, or a move home. */
type Plan =
  | { kind: 'move'; assignmentId: string; fromDay: string; active: ScheduleMove | undefined }
  | { kind: 'home'; rows: ScheduleMove[] };

/**
 * **Steps 6 to 8** (P56): liveness first, then the occurrence, the no-op, then P2's words in their
 * order. It calls `./dueness` and repeats none of it.
 */
function judge(
  facts: ScheduleFacts,
  programPublicId: string,
  request: MoveRequest,
  today: string,
): { result: MoveRefusal } | { result: MoveSuccess; plan?: Plan } {
  const { workoutPublicId: w, firstDueDay, toDay } = request;
  // Step 6. An archived athlete, or a workout not live in a live program, has no occurrence.
  const program = facts.programs.find((p) => p.programPublicId === programPublicId);
  const live = program?.live && program.workouts.some((x) => x.workoutPublicId === w);
  if (facts.archived || !live) return { result: refuse('not_found') };
  // With an active row it exists whatever the week says now (RG45's `not_scheduled`, not this).
  const occurrence = occurrenceFor(facts, programPublicId, w, firstDueDay);
  if (!occurrence) return { result: refuse('not_found') };
  // The ruling's bounds are this occurrence's assignment, never another of the program (P56).
  const { assignment, active } = occurrence;
  const onDay = active ? active.toDay : firstDueDay;
  // Step 7: already there. Nothing to write, and the receipt's two days are that day.
  if (toDay === onDay) return { result: { ok: true, fromDay: onDay, toDay } };
  // Step 8: P2's words, in P2's order.
  const home = toDay === firstDueDay;
  if (occurrenceStarted(facts, w, onDay)) return { result: refuse('started') };
  if (!inMoveWindow(firstDueDay, today)) return { result: refuse('out_of_window') };
  if (!home && toDay < today) return { result: refuse('past_day') };
  // Every day must sit inside the occurrence's assignment (ruled 2026-12-05: § Open questions
  // (PR 8), 1), and home must still be regularly due, so a move home never leaves W due nowhere.
  // For home the first conjunct is defence in depth: `occurrenceFor` only names an assignment that
  // covers home, or a fallback row whose home is not regularly due.
  if (!covers(assignment, toDay) || (home && !regularlyDueOn(facts, w, toDay))) {
    return { result: refuse('not_scheduled') };
  }
  // `toDay` differs from where this occurrence is, so any occurrence of W there is another one.
  if (occurrencesOn(facts, toDay).some((o) => o.workoutPublicId === w)) {
    return { result: refuse('already_on_day') };
  }
  const result: MoveSuccess = { ok: true, fromDay: onDay, toDay };
  if (home) {
    const rows = facts.moves.filter(
      (m) =>
        m.assignmentId === assignment.assignmentId &&
        m.workoutPublicId === w &&
        m.firstDueDay === firstDueDay &&
        m.clearedByClientId === undefined,
    );
    return { result, plan: { kind: 'home', rows } };
  }
  // The cap: active rows onto `toDay`, across programs, due there or not (spec § the cap). This
  // occurrence's own active row is elsewhere (`onDay`), so the count is the day's after the write
  // less this one.
  // A row of a removed start (its assignment not in the facts) is the replay's only.
  const onto = facts.moves.filter(
    (m) =>
      isActiveMove(m) &&
      m.toDay === toDay &&
      programOfAssignment(facts, m.assignmentId) !== undefined,
  ).length;
  if (onto >= MAX_MOVED_ONTO_DAY) return { result: refuse('limit_reached') };
  return {
    result,
    plan: { kind: 'move', assignmentId: assignment.assignmentId, fromDay: onDay, active },
  };
}

/**
 * **Whether a move is allowed, and what it writes** (P55): steps 4 to 8 of `PROGRAM_REFUSALS`'
 * order. `programPublicId` is the program the caller resolved for the workout at step 3. A replay
 * and the no-op answer with no `write`; so does every refusal.
 */
export function decideMove(
  facts: ScheduleFacts,
  programPublicId: string,
  input: MoveWorkout,
  today: string,
): MoveDecision {
  const replay = replayOf(facts, programPublicId, input);
  if (replay) return { result: replay };
  const horizon = moveHorizonRefusal(input, today);
  if (horizon) return { result: horizon };
  const judged = judge(facts, programPublicId, input, today);
  if (!('plan' in judged) || !judged.plan) return { result: judged.result };
  const { plan } = judged;
  if (plan.kind === 'home') {
    const clears = plan.rows.map((m) => m.clientId);
    return { result: judged.result, write: { kind: 'home', clientId: input.clientId, clears } };
  }
  const insert: ScheduleMove = {
    assignmentId: plan.assignmentId,
    workoutPublicId: input.workoutPublicId,
    firstDueDay: input.firstDueDay,
    fromDay: plan.fromDay,
    toDay: input.toDay,
    ...(input.reason ? { reason: input.reason } : {}),
    clientId: input.clientId,
  };
  return {
    result: judged.result,
    write: { kind: 'move', insert, supersedes: plan.active?.clientId ?? null },
  };
}

/**
 * **A move's meaning on the facts** (P54), for the fakes and the vectors; the writer maps the same
 * `write` to SQL. Returns new facts; the ones passed in are not changed.
 */
export function applyMove(facts: ScheduleFacts, write: MoveWrite): ScheduleFacts {
  if (write.kind === 'move') {
    const moves = facts.moves.map((m) =>
      m.clientId === write.supersedes ? { ...m, supersededByChangeId: write.insert.clientId } : m,
    );
    return { ...facts, moves: [...moves, write.insert] };
  }
  const clears = new Set(write.clears);
  const moves = facts.moves.map((m) => {
    if (!clears.has(m.clientId)) return m;
    const { reason: _dropped, ...bare } = m;
    return { ...bare, clearedByClientId: write.clientId };
  });
  return { ...facts, moves };
}

/**
 * **Whether Move back may be offered for an active move** (P56): the horizon and `judge` against
 * the move's `fromDay`, with no replay. So it is exactly whether `decideMove` would accept Move back
 * against these facts: a move home when `fromDay` is the first due day, else one more move. A
 * `fromDay` outside the occurrence's assignment is `false`. **Advisory:** the write decides.
 */
export function canMoveBack(facts: ScheduleFacts, move: ScheduleMove, today: string): boolean {
  const programPublicId = programOfAssignment(facts, move.assignmentId);
  if (!isActiveMove(move) || programPublicId === undefined) return false;
  // Only the move of the occurrence a request names: a row of an ended assignment offers nothing.
  const named = occurrenceFor(facts, programPublicId, move.workoutPublicId, move.firstDueDay);
  if (named?.active?.clientId !== move.clientId) return false;
  const request = { ...move, toDay: move.fromDay };
  if (moveHorizonRefusal(request, today)) return false;
  return judge(facts, programPublicId, request, today).result.ok;
}

/** A Change days' answer: the receipt or refusal (`CHANGE_DAYS_REFUSALS`). */
type ChangeDaysAnswer = ChangeDaysResult;
type ChangeDaysSuccess = Extract<ChangeDaysAnswer, { ok: true }>;

/**
 * **What a Change days writes** (P57): from `from`, `added` weekdays open a row each and `dropped`
 * ones end theirs, by K7's row rule (`applyChangeDays`). Monday first, either possibly empty, never
 * both empty (an unchanged Change days writes nothing).
 */
export type ChangeDaysWrite = {
  assignmentId: string;
  from: string;
  added: Weekday[];
  dropped: Weekday[];
};

/**
 * **The day a Change days made now applies from** (P30, P57): today, or tomorrow when a set of
 * that program is logged today for the athlete, **live or un-ticked, as `started` counts it** (ruled
 * 2026-12-05: § Open questions (PR 8), 2), and never before the athlete's start. `undefined` when
 * the athlete is on the program on no day from then (never put on, or taken off before it).
 *
 * The assignment is the one covering today, else the next to start. `ProgramView`'s `days.from` and
 * `changeDaysResultSchema`'s `from` are this day.
 */
export function changeDaysFrom(
  facts: ScheduleFacts,
  programPublicId: string,
  today: string,
): { assignment: ScheduleAssignment; from: string } | undefined {
  const logged = facts.sets.some((s) => s.programPublicId === programPublicId && s.day === today);
  const effective = logged ? addDays(today, 1) : today;
  const ahead = facts.assignments
    .filter((a) => a.programPublicId === programPublicId && (a.lastDay ?? today) >= today)
    .sort((x, y) => (x.from < y.from ? -1 : x.from > y.from ? 1 : 0));
  const current = ahead.find((a) => covers(a, today)) ?? ahead[0];
  if (!current) return undefined;
  const from = current.from > effective ? current.from : effective;
  return covers(current, from) ? { assignment: current, from } : undefined;
}

/** The weekdays an assignment's live rows put in effect on `day`, Monday first. */
function weekdaysOn(facts: ScheduleFacts, assignmentId: string, day: string): Weekday[] {
  const on = new Set(
    facts.weekdays
      .filter((row) => row.assignmentId === assignmentId && covers(row, day))
      .map((row) => row.weekday),
  );
  return MONDAY_FIRST.filter((weekday) => on.has(weekday));
}

/**
 * **K7's row rule** (P57), from `from`: a changed weekday's live rows whose period reaches `from`
 * end there. One that starts on or after `from` is soft-deleted (so it leaves the facts, which hold
 * live rows only), any other is closed the day before `from`. A row that ended before `from` is
 * never touched. An added weekday opens a new row from `from`: a weekday added back is always a new
 * row, never a revived one. **An added weekday's row still to come is replaced** (soft-deleted, then
 * the new row opens from `from`): it exists when `from` moved earlier than the change that wrote it
 * (a second device whose day is behind), and two live rows of one weekday must never overlap (K7).
 * Returns new facts.
 */
export function applyChangeDays(facts: ScheduleFacts, write: ChangeDaysWrite): ScheduleFacts {
  const changed = new Set([...write.added, ...write.dropped]);
  const weekdays = facts.weekdays.flatMap((row) => {
    const ends =
      row.assignmentId === write.assignmentId &&
      changed.has(row.weekday) &&
      (row.lastDay === null || row.lastDay >= write.from);
    if (!ends) return [row];
    return row.from >= write.from ? [] : [{ ...row, lastDay: addDays(write.from, -1) }];
  });
  const opened = write.added.map((weekday) => ({
    assignmentId: write.assignmentId,
    weekday,
    from: write.from,
    lastDay: null,
  }));
  return { ...facts, weekdays: [...weekdays, ...opened] };
}

/**
 * **Whether a Change days is allowed, and what it writes** (P57). **The replay is the caller's,**
 * before this: the writer by both stamps, soft-deleted rows included (bound (a)); a fake by the
 * `clientId`s it recorded, which it records only when this returned a write (RG46 (b)).
 *
 * An archived athlete, a hidden program and an athlete not on the program from `from` answer
 * `not_found`. The set in effect on `from` answers the no-op success, even when another device
 * changed a later day (a weekday row still to come that is not sent is left alone). **All or nothing:** when the
 * change makes a workout regularly due on a day an active move of it in that program already lands
 * it on (not due there before, due after: the spec's "becomes"), the whole change is
 * `already_on_day`. A week edit that already made it so is not refused.
 */
export function decideChangeDays(
  facts: ScheduleFacts,
  programPublicId: string,
  input: Pick<ChangeDays, 'weekdays'>,
  today: string,
): { result: ChangeDaysAnswer; write?: ChangeDaysWrite } {
  const live = facts.programs.some((p) => p.programPublicId === programPublicId && p.live);
  const at = live && !facts.archived ? changeDaysFrom(facts, programPublicId, today) : undefined;
  if (!at) return { result: { ok: false, reason: 'not_found' } };
  const { assignment, from } = at;
  const before = new Set(weekdaysOn(facts, assignment.assignmentId, from));
  const wanted = new Set(input.weekdays);
  // P57: the set in effect on `from` is the no-op, whatever another device wrote for a later day
  // (a device a day behind cannot see a change still to come, so its unchanged save reverts none).
  if (wanted.size === before.size && [...wanted].every((d) => before.has(d))) {
    return { result: { ok: true, added: [], dropped: [], from } };
  }
  // A changed save from a device whose day is behind the one that wrote the rows sees `from` earlier
  // than they were written for. A weekday sent is kept only when its row covering `from` runs on (open-ended, or
  // followed by a row still to come); otherwise it is added from `from`, and `applyChangeDays`
  // closes or replaces what is there, so the sent set holds from `from` and no two rows overlap.
  // A row still to come of a weekday NOT sent is left alone: the sheet never showed it.
  const rowsOf = (d: Weekday) =>
    facts.weekdays.filter((r) => r.assignmentId === assignment.assignmentId && r.weekday === d);
  const runsOn = (d: Weekday) =>
    rowsOf(d).some((r) => r.lastDay === null && r.from <= from) ||
    (before.has(d) && rowsOf(d).some((r) => r.from > from));
  const added = MONDAY_FIRST.filter((d) => wanted.has(d) && !runsOn(d));
  const dropped = MONDAY_FIRST.filter((d) => before.has(d) && !wanted.has(d));
  const result: ChangeDaysSuccess = { ok: true, added, dropped, from };
  if (!added.length && !dropped.length) return { result };
  const write: ChangeDaysWrite = { assignmentId: assignment.assignmentId, from, added, dropped };
  const after = applyChangeDays(facts, write);
  const becomesDue = facts.moves.some(
    (m) =>
      isActiveMove(m) &&
      programOfAssignment(facts, m.assignmentId) === programPublicId &&
      // The move branch's conjunct: the row's own assignment covers where it lands.
      facts.assignments.some((a) => a.assignmentId === m.assignmentId && covers(a, m.toDay)) &&
      !regularlyDueOn(facts, m.workoutPublicId, m.toDay) &&
      regularlyDueOn(after, m.workoutPublicId, m.toDay),
  );
  if (becomesDue) return { result: { ok: false, reason: 'already_on_day' } };
  return { result, write };
}

/** A move as a day lists it (`dayMoveSchema`), with its advisory flag. */
export type DayMoveKeys = {
  fromDay: string;
  toDay: string;
  firstDueDay: string;
  reason?: ScheduleMove['reason'];
  canMoveBack?: true;
};

/** One `DayPlan.movedAway` entry: the workout that left this day, and its move. */
export type MovedAwayKeys = DayMoveKeys & {
  programPublicId: string;
  workoutPublicId: string;
  name: string;
};

/**
 * **The G1 schedule keys, derived once** (P56), for the builder and both fakes, which switch to it
 * in PR 8b (until then `./fixtures/build` derives them itself):
 *
 * - `occurrences`: `movableOccurrences`, each moved one with its `canMoveBack`;
 * - `days`: per program the athlete is on from `changeDaysFrom`'s day, the weekdays in effect then
 *   and that day (`ProgramView.athletes[].days`); a program with no weekday in effect is absent;
 * - for a `day`, `moved` (by workout: the active move that brought it there) and `movedAway`.
 *
 * **`movedAway`'s order** (PR 8a decides it; Tech-Debt (Beta 1) "movedAway's order is
 * unspecified…"): the order the day would list the workouts at home. By the day's program order,
 * then that weekday's slot order, then the program's `workouts` order; **a program not on the day,
 * or a workout the week no longer holds on that weekday, sorts after the ones that are,** as a
 * moved-in workout sorts after the regularly due ones (P42).
 */
export function scheduleKeys(
  facts: ScheduleFacts,
  today: string,
  day?: string,
): {
  occurrences: Occurrence[];
  days: Record<string, { weekdays: Weekday[]; from: string }>;
  moved?: Record<string, DayMoveKeys>;
  movedAway?: MovedAwayKeys[];
} {
  const flag = (move: ScheduleMove) =>
    canMoveBack(facts, move, today) ? { canMoveBack: true as const } : {};
  const keysOf = (move: ScheduleMove): DayMoveKeys => {
    const { fromDay, toDay, firstDueDay, reason } = move;
    return { fromDay, toDay, firstDueDay, ...(reason ? { reason } : {}), ...flag(move) };
  };
  // A moved occurrence is listed only when a request with its key names its row: a leftover row
  // of an ended assignment can share (workout, firstDueDay) with the new assignment's occurrence,
  // and the wire key cannot tell the two apart (owed to PR 11's Delta).
  const occurrences = movableOccurrences(facts, today).flatMap((o) => {
    if (o.fromDay === undefined) return [o];
    const named = occurrenceFor(facts, o.programPublicId, o.workoutPublicId, o.firstDueDay);
    const move = named?.active;
    return move && move.toDay === o.onDay ? [{ ...o, ...flag(move) }] : [];
  });
  const days: Record<string, { weekdays: Weekday[]; from: string }> = {};
  for (const program of facts.programs) {
    if (!program.live || facts.archived) continue;
    const at = changeDaysFrom(facts, program.programPublicId, today);
    const weekdays = at ? weekdaysOn(facts, at.assignment.assignmentId, at.from) : [];
    if (at && weekdays.length) days[program.programPublicId] = { weekdays, from: at.from };
  }
  if (day === undefined) return { occurrences, days };

  const moved = Object.fromEntries(
    occurrencesOn(facts, day).flatMap((o) => (o.move ? [[o.workoutPublicId, keysOf(o.move)]] : [])),
  );
  const programRank = assignmentsOn(facts, day).map((a) => a.programPublicId);
  const weekday = weekdaySchema.parse(localWeekday(day));
  const after = (n: number) => (n < 0 ? Number.MAX_SAFE_INTEGER : n);
  const away = facts.moves.flatMap((move) => {
    if (!isActiveMove(move) || move.firstDueDay !== day || move.toDay === day) return [];
    const program = facts.programs.find(
      (p) => p.live && p.workouts.some((w) => w.workoutPublicId === move.workoutPublicId),
    );
    const index = program?.workouts.findIndex((w) => w.workoutPublicId === move.workoutPublicId);
    if (!program || index === undefined) return [];
    // Only the occurrence a day lists: a row of an ended assignment never shadows the new one's.
    const named = occurrenceFor(facts, program.programPublicId, move.workoutPublicId, day);
    if (named?.active?.clientId !== move.clientId) return [];
    const rank = [
      after(programRank.indexOf(program.programPublicId)),
      after(program.week[weekday].indexOf(move.workoutPublicId)),
      index,
    ];
    const entry: MovedAwayKeys = {
      programPublicId: program.programPublicId,
      workoutPublicId: move.workoutPublicId,
      name: program.workouts[index]!.name,
      ...keysOf(move),
    };
    return [{ rank, entry }];
  });
  const byRank = (x: { rank: number[] }, y: { rank: number[] }) =>
    x.rank.reduce((found, n, i) => found || n - y.rank[i]!, 0);
  return { occurrences, days, moved, movedAway: away.sort(byRank).map((a) => a.entry) };
}
