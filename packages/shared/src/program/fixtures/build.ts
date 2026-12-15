import {
  addDays,
  dayOpenFor,
  isoDayDiff,
  localWeekday,
  MONDAY_FIRST,
  type Weekday,
  WEEKDAYS,
  weekdaySchema,
} from '../../day';
import { CATALOG_FIXTURE } from '../../catalog/fixture';
import type { Supervision } from '../../catalog/vocabulary';
import { TRACKING_TYPE, type TrackingType } from '../../movements';
import { UNIT_DIMENSION, unitSchema, type Unit } from '../../units';
import {
  programsByStay,
  showsOnlyLogged,
  type DayExtra,
  type DayItem,
  type DayPlan,
  type DayWorkout,
} from '../day-shapes';
import {
  assignmentsOn,
  movableOccurrences,
  occurrencesOn,
  type ScheduleAssignment,
  type ScheduleFacts,
  type ScheduleMove,
  type ScheduleWeekdayRow,
} from '../dueness';
import { prescribedTarget, TRACKING_TYPE_FIELDS, type RowValues } from '../pieces';
import { prescribedText } from '../prescribed-text';
import {
  emptyWeek,
  type ProgramList,
  type ProgramView,
  type WorkoutDraft,
  type WorkoutDraftItem,
} from '../program-shapes';
import { MOVE_AHEAD_DAYS } from '../schedule';
import { scheduleKeys, type DayMoveKeys } from '../schedule-rules';
import { fixtureIds, type FixtureItemKey } from './ids';
import type {
  ProtoEntry,
  ProtoItem,
  ProtoProgram,
  ProtoValues,
  ProtoWorkout,
  ProtoWorld,
} from './world';

/**
 * Turns the transcribed prototype (`./world`) into the contract's shapes, by the prototype's own
 * rules: `vDayProgram`, `renderWorkout`, `renderCard`, `removedCards`, `previous`, `vProgram`,
 * `openStart`, `openCopy` and `vPrograms` in `docs/prototypes/beta-0/index.html`.
 *
 * Fixture support only. This is NOT the day resolver (step 12a) or a query (6a, 6c): those are
 * written against the database and must deep-equal what this produces, which is the test that the
 * two sides mean the same thing.
 *
 * Where the contract decides something the prototype does differently, the contract wins and the
 * line says so: PREVIOUS is `null` on a day that is not writable, a closed day lists only workouts
 * with a logged row, and a rest is carried only for a superset that has an item showing.
 */

/** What a logged row was logged against, frozen when it was logged (plan D7; the prototype's `stamp`). */
export type Stamp = {
  text: string;
  name: string;
  /** The workout's name when the row was logged: what the session freezes (`sessions.workout_name`). */
  workout: string;
  unit: Unit | null;
  values: RowValues;
};

/** A world whose entries carry their stamps. An edit to the program afterwards leaves them alone. */
export type World = ProtoWorld & { stamps: Record<number, Stamp> };

/** The prototype's name for each type's quantity (`it.load`, `it.sec`, …). */
const PROTO_FIELD: Record<TrackingType, keyof ProtoValues | null> = {
  check: null,
  count: 'n',
  reps: null,
  weight_reps: 'load',
  duration: 'min',
  time_sets: 'sec',
  distance: 'dist',
};

export function programOf(world: ProtoWorld, id: string): ProtoProgram {
  const program = world.programs.find((p) => p.id === id);
  if (!program) throw new Error(`fixture world: no program ${id}`);
  return program;
}

export function workoutOf(program: ProtoProgram, wid: string): ProtoWorkout {
  const workout = program.workouts.find((w) => w.wid === wid);
  if (!workout) throw new Error(`fixture world: no workout ${wid} in ${program.id}`);
  return workout;
}

function weekdayOf(day: string): Weekday {
  return weekdaySchema.parse(localWeekday(day));
}

/**
 * Today and yesterday (plan D32), and never for an archived athlete: the row writer refuses them, so
 * their day reads like a closed one (`DayPlan.writable`; maintainer, 2026-11-17).
 */
function isWritable(world: ProtoWorld, athlete: string, day: string): boolean {
  const archived = world.athletes.find((a) => a.id === athlete)?.archived === true;
  return dayOpenFor({ archived }, day, world.today);
}

/** The unit an item logs in: fixed by its type, or the one its prescription names. */
function unitOf(world: ProtoWorld, item: ProtoItem): Unit | null {
  const { type } = world.catalog[item.iid];
  const fields = TRACKING_TYPE_FIELDS[type];
  if (fields.slot === null) return null;
  if (fields.unit !== null) return fields.unit;
  // The prototype's weights are all in pounds and name no unit; a Count and a Distance name their
  // own. A weight names one only where a fixture moved it off pounds (`unit-edited-after-logging`).
  const pounds = type === TRACKING_TYPE.weight_reps ? 'lb' : undefined;
  return unitSchema.parse(item.unit ?? pounds);
}

/** A prototype value set as the contract's `RowValues`, for an item of this type and unit. */
function rowValues(world: ProtoWorld, item: ProtoItem, v: ProtoValues): RowValues {
  const { type } = world.catalog[item.iid];
  const fields = TRACKING_TYPE_FIELDS[type];
  const unit = unitOf(world, item);
  const field = PROTO_FIELD[type];
  const value = field === null ? undefined : v[field];
  return {
    ...(fields.reps && v.reps !== undefined ? { reps: v.reps } : {}),
    quantities:
      fields.slot === null || unit === null || value === undefined
        ? []
        : [{ slot: fields.slot, unit, value }],
  };
}

/**
 * The library's coach label for an item, as a key to spread: `{ supervision }` for a library
 * movement whose entry carries one, `{}` otherwise (`DayItem.supervision` is absent, never `null`).
 * A world item that names a library entry must be that entry, by name and tracking type.
 */
function supervisionOf(world: ProtoWorld, key: FixtureItemKey): { supervision?: Supervision } {
  const { library, name, type } = world.catalog[key];
  if (library === undefined) return {};
  const entry = CATALOG_FIXTURE.find((movement) => movement.slug === library);
  if (!entry || entry.name !== name || entry.trackingType !== type) {
    throw new Error(`fixture world: ${key} is not the test library's ${library}`);
  }
  return entry.supervision === undefined ? {} : { supervision: entry.supervision };
}

function draftItem(world: ProtoWorld, workout: ProtoWorkout, item: ProtoItem): WorkoutDraftItem {
  const { name, type } = world.catalog[item.iid];
  const fields = TRACKING_TYPE_FIELDS[type];
  const index = workout.items.indexOf(item);
  const group = item.ss;
  const inGroup = (other: ProtoItem) => group !== null && other.ss === group;
  const isLastOfGroup = !workout.items.slice(index + 1).some(inGroup);
  return {
    prescriptionClientId: fixtureIds.prescriptionClient(workout.wid, item.iid),
    itemPublicId: fixtureIds.item(item.iid),
    itemName: name,
    trackingType: type,
    sets: fields.sets ? (item.sets ?? null) : null,
    targetReps: fields.reps && item.reps !== undefined ? String(item.reps) : null,
    // The prescribed numbers are the item's own fields, so they convert as a logged row's do.
    quantities: rowValues(world, item, item).quantities,
    notes: item.note || null,
    superset:
      group === null
        ? null
        : { group, order: workout.items.slice(0, index).filter(inGroup).length + 1 },
    restAfter: group !== null && isLastOfGroup ? (workout.rests[group] ?? null) : null,
  };
}

/** Stamp every entry against the program as it stands now. Call once, on the seeded world. */
export function stamped(world: ProtoWorld): World {
  const stamps: World['stamps'] = {};
  for (const entry of world.entries) {
    const program = programOf(world, entry.prog);
    const workout = workoutOf(program, entry.wid);
    const item = workout.items.find((it) => it.iid === entry.iid);
    // Adult One's Easy run is in `mi`, which is not a unit until step 3 (see `ProtoItem`). It gets no
    // stamp, and a fixture that reaches it throws in `stampOf` rather than inventing a unit.
    if (!item || (item.unit !== undefined && !unitSchema.safeParse(item.unit).success)) continue;
    stamps[entry.n] = {
      text: prescribedText(draftItem(world, workout, item)),
      name: world.catalog[item.iid].name,
      workout: workout.name,
      unit: unitOf(world, item),
      values: rowValues(world, item, entry.v),
    };
  }
  return { ...world, stamps };
}

function stampOf(world: World, entry: ProtoEntry): Stamp {
  const stamp = world.stamps[entry.n];
  if (!stamp)
    throw new Error(`fixture world: e${entry.n} has no stamp (its unit is not a unit yet)`);
  return stamp;
}

/** The world's program behind a fixture public id: the facts name programs by public id. */
function programByPublicId(world: ProtoWorld, programPublicId: string): ProtoProgram {
  const program = world.programs.find((p) => fixtureIds.program(p.id) === programPublicId);
  if (!program) throw new Error(`fixture world: no program ${programPublicId}`);
  return program;
}

/**
 * The current assignments (on now, or starting later), in the athlete's order, **a program ending
 * today after every one that stays** (ADR 0007 Amendment 5; contract change C37): the sort is
 * stable, so each group keeps the athlete's order. Each program once, as the day's read places it:
 * by its row that stays, else by the one ending today (taken off today and put on again from
 * tomorrow is one program, and it stays).
 *
 * **A started program with a later end is not a state**: Take off is the only writer of an end, and
 * it ends on today. A world that holds one is refused here, so "has an end and has started", which
 * is how the day's read ranks a row, always means "ends today".
 */
function rankCurrent(assignments: readonly ScheduleAssignment[], today: string) {
  const current = assignments
    .filter((a) => a.lastDay === null || a.lastDay >= today)
    .map((a) => ({ ...a, endsToday: a.lastDay === today && a.from <= today }));
  for (const a of current) {
    if (a.lastDay !== null && a.lastDay !== today && a.from <= today) {
      throw new Error(
        `fixture world: ${a.programPublicId} has started and ends after today, which no writer makes`,
      );
    }
  }
  // The shape's own split (`programsByStay`), so the builder ranks as the fake's reorder does.
  const { staying, ending } = programsByStay(current);
  const ranked = [...staying, ...ending];
  return ranked.filter(
    (a, i) => ranked.findIndex((b) => b.programPublicId === a.programPublicId) === i,
  );
}

/**
 * The athlete's assignments as the facts hold them, in the world's order (the rows' `(idx, id)`):
 * **the one place the world's `to`, the first day OFF a program, becomes `lastDay`**, the last day
 * ON it, as the database and the reads hold it. Every reading of a period below reads these.
 */
function assignmentsOf(world: ProtoWorld, athlete: string): ScheduleAssignment[] {
  return (world.assign[athlete] ?? []).map((a, i) => ({
    assignmentId: `${athlete}/${i}`,
    programPublicId: fixtureIds.program(a.prog),
    from: a.from,
    lastDay: lastDayOf(a.to),
  }));
}

const coversDay = (period: { from: string; lastDay: string | null }, day: string) =>
  period.from <= day && (period.lastDay === null || day <= period.lastDay);

/** A world's `to` (the first day off) as the facts' `lastDay` (the last day on). */
const lastDayOf = (to: string | undefined) => (to === undefined ? null : addDays(to, -1));

/**
 * The athlete's assignments to programs that are not hidden: a hidden program is on no day and is
 * no current program (C21), so it never ranks.
 */
function liveAssignmentsOf(world: ProtoWorld, athlete: string): ScheduleAssignment[] {
  return assignmentsOf(world, athlete).filter(
    (a) => programByPublicId(world, a.programPublicId).hidden !== true,
  );
}

/**
 * **Beta 1's facts are a G1 world's only** (P46): a world without `g1` holding a move, a weekday
 * row, an extra, an origin or an un-ticked set is refused, so no main fixture can change by them.
 */
function assertG1Facts(world: ProtoWorld) {
  if (world.g1) return;
  const held = (['moves', 'weekdays', 'extras', 'origins', 'unticked'] as const).filter(
    (key) => world[key] !== undefined,
  );
  if (held.length) throw new Error(`fixture world: ${held.join(', ')} without g1`);
}

/**
 * The athlete's weekday rows, **live rows only** (P45): an athlete-program pair the world gives no
 * weekdays trains all seven over each assignment's whole period (F67); one it gives weekdays trains
 * those, from each row's `from`, under the assignment of that program that covers it.
 */
function weekdayRowsOf(
  world: ProtoWorld,
  athlete: string,
  assignments: readonly ScheduleAssignment[],
): ScheduleWeekdayRow[] {
  // A weekday period that starts before every assignment of its program belongs to none, and would
  // be dropped silently: the world is wrong, so say so. One that starts after its assignment ended
  // is reachable (Change days from tomorrow, then taken off today) and is rightly dropped.
  for (const w of world.weekdays ?? []) {
    if (w.ath !== athlete) continue;
    const ofProgram = assignments.filter(
      (a) => programByPublicId(world, a.programPublicId).id === w.prog,
    );
    if (ofProgram.length > 0 && ofProgram.every((a) => w.from < a.from)) {
      throw new Error(
        `fixture world: ${athlete}'s ${w.prog} weekdays from ${w.from} start before its assignment`,
      );
    }
  }
  return assignments.flatMap((a) => {
    const prog = programByPublicId(world, a.programPublicId).id;
    const own = (world.weekdays ?? []).filter((w) => w.ath === athlete && w.prog === prog);
    if (own.length === 0) {
      return WEEKDAYS.map((weekday) => ({
        assignmentId: a.assignmentId,
        weekday,
        from: a.from,
        lastDay: a.lastDay,
      }));
    }
    return own
      .filter((w) => coversDay(a, w.from))
      .flatMap((w) =>
        w.days.map((weekday) => ({
          assignmentId: a.assignmentId,
          weekday,
          from: w.from,
          lastDay: lastDayOf(w.to),
        })),
      );
  });
}

/** The athlete's moves, each under its program's assignment that covers its first due day. */
function movesOf(
  world: ProtoWorld,
  athlete: string,
  assignments: readonly ScheduleAssignment[],
): ScheduleMove[] {
  return (world.moves ?? [])
    .filter((m) => m.ath === athlete)
    .map((m) => {
      const assignment = assignments.find(
        (a) => a.programPublicId === fixtureIds.program(m.prog) && coversDay(a, m.firstDueDay),
      );
      if (!assignment) throw new Error(`fixture world: move ${m.n} has no assignment`);
      return {
        assignmentId: assignment.assignmentId,
        workoutPublicId: fixtureIds.workout(m.wid),
        firstDueDay: m.firstDueDay,
        fromDay: m.fromDay,
        toDay: m.toDay,
        ...(m.reason ? { reason: m.reason } : {}),
        clientId: fixtureIds.moveClient(m.n),
        ...(m.clearedBy === undefined
          ? {}
          : { clearedByClientId: fixtureIds.moveClient(m.clearedBy) }),
      };
    });
}

/**
 * **The world as one athlete's scheduling facts** (`../dueness`; plan P46), from `assignmentsOf`.
 *
 * - `programs`: each program the athlete is on or was, with `order` its place in `rankCurrent`,
 *   `null` for one they have since left or one that is hidden (`live: false`).
 * - `weekdays`: `weekdayRowsOf`; `moves`: `movesOf`. A world without `g1` has neither (P46).
 * - `sets`: the athlete's logged rows and un-ticked sets, by workout and day: both are started (RG38).
 */
export function factsOf(world: ProtoWorld, athlete: string): ScheduleFacts {
  assertG1Facts(world);
  const assignments = assignmentsOf(world, athlete);
  const current = rankCurrent(liveAssignmentsOf(world, athlete), world.today).map(
    (a) => a.programPublicId,
  );
  return {
    archived: world.athletes.find((a) => a.id === athlete)?.archived === true,
    programs: [...new Set(assignments.map((a) => a.programPublicId))].map((programPublicId) => {
      const program = programByPublicId(world, programPublicId);
      const order = current.indexOf(programPublicId);
      return {
        programPublicId,
        name: program.name,
        live: program.hidden !== true,
        order: order < 0 ? null : order,
        workouts: program.workouts.map((w) => ({
          workoutPublicId: fixtureIds.workout(w.wid),
          name: w.name,
        })),
        week: WEEKDAYS.reduce((week, k) => {
          week[k] = program.week[k].map((slot) => fixtureIds.workout(slot.wid));
          return week;
        }, emptyWeek<string>()),
      };
    }),
    assignments,
    weekdays: weekdayRowsOf(world, athlete, assignments),
    moves: movesOf(world, athlete, assignments),
    sets: [...world.entries, ...(world.unticked ?? [])]
      .filter((e) => e.ath === athlete)
      .map((e) => ({
        programPublicId: fixtureIds.program(e.prog),
        workoutPublicId: fixtureIds.workout(e.wid),
        day: e.day,
      })),
  };
}

/** The athlete's current programs, ranked (`rankCurrent`), each with its world id. */
function currentPrograms(world: World, athlete: string) {
  return rankCurrent(liveAssignmentsOf(world, athlete), world.today).map((a) => ({
    ...a,
    prog: programByPublicId(world, a.programPublicId).id,
  }));
}

/** The programs the athlete is on that day, in the day's order (`assignmentsOn`), by world id. */
function programsOn(world: World, facts: ScheduleFacts, day: string) {
  return assignmentsOn(facts, day).map((a) => ({
    prog: programByPublicId(world, a.programPublicId).id,
  }));
}

function programRef(world: World, programId: string) {
  return {
    programPublicId: fixtureIds.program(programId),
    name: programOf(world, programId).name,
  };
}

/**
 * PREVIOUS: the same item and set number on the most recent earlier day. When the item was logged
 * twice that day (Splits stretch is in two workouts), the row logged first is the one, as the
 * prototype's scan finds it.
 *
 * `null` on a day that is not writable: the contract's rule. (The prototype still fills the
 * Previous column of a closed day's set rows; it hides "Last time" there.)
 */
function previous(world: World, athlete: string, iid: FixtureItemKey, set: number, day: string) {
  if (!isWritable(world, athlete, day)) return null;
  let best: ProtoEntry | null = null;
  for (const entry of world.entries) {
    if (entry.ath !== athlete || entry.iid !== iid || entry.set !== set || entry.day >= day)
      continue;
    if (!best || entry.day > best.day) best = entry;
  }
  return best ? stampOf(world, best).values : null;
}

function loggedRow(world: World, entry: ProtoEntry) {
  const stamp = stampOf(world, entry);
  const origins = world.g1 ? world.origins?.[entry.n] : undefined;
  return {
    entryPublicId: fixtureIds.entry(entry.n),
    values: stamp.values,
    prescribedText: stamp.text,
    ...(origins ? { origins } : {}),
  };
}

/**
 * The set this row un-ticked, if any (K5, L5): only on a row with nothing logged, where every row
 * shows (a writable day). Its values convert as a logged row's do.
 */
function untickedRow(
  world: World,
  where: { athlete: string; day: string; prog: string; wid: string },
  item: ProtoItem,
  set: number,
) {
  const found = (world.unticked ?? []).find(
    (u) =>
      u.ath === where.athlete &&
      u.day === where.day &&
      u.prog === where.prog &&
      u.wid === where.wid &&
      u.iid === item.iid &&
      u.set === set,
  );
  if (!found) return {};
  const values = heldValues(world, item, found);
  return { unticked: { values, ...(found.origins ? { origins: found.origins } : {}) } };
}

/**
 * An un-ticked set's numbers, in the unit it was logged in, which a later edit of the prescription
 * leaves alone. An item whose unit is its prescription's (a weight, a count, a distance) must name
 * it on the set, or a later unit edit would silently re-read the set's numbers in the new unit.
 */
function heldValues(world: ProtoWorld, item: ProtoItem, found: UntickedSet): RowValues {
  const fields = TRACKING_TYPE_FIELDS[world.catalog[item.iid].type];
  if (fields.slot !== null && fields.unit === null && !found.unit) {
    throw new Error(`fixture world: un-ticked ${item.iid} set ${found.set} names no unit`);
  }
  return rowValues(world, found.unit ? { ...item, unit: found.unit } : item, found.v);
}

type UntickedSet = NonNullable<ProtoWorld['unticked']>[number];

/**
 * **What an un-ticked set held, as a ✓ would have sent it** (chunk 2b): the values the day's read
 * hands back in its row's `unticked`, so `db:verify`'s world writer can log the set with them and
 * un-tick it. Against the program as it stands now, as the read's row is.
 */
export function untickedValues(world: ProtoWorld, found: UntickedSet): RowValues {
  const item = workoutOf(programOf(world, found.prog), found.wid).items.find(
    (it) => it.iid === found.iid,
  );
  if (!item) throw new Error(`fixture world: un-ticked ${found.iid} is not in ${found.wid}`);
  return heldValues(world, item, found);
}

/** `all`: a writable day. `logged`: a closed day, or a workout that left the week. `preview`: a future day. */
type Showing = 'all' | 'logged' | 'preview';

function dayWorkout(
  world: World,
  athlete: string,
  day: string,
  program: ProtoProgram,
  slot: { wid: string; label: string },
  scheduled: boolean,
  showing: Showing,
  moved?: DayMoveKeys,
): DayWorkout {
  const workout = workoutOf(program, slot.wid);
  const logged = world.entries.filter(
    (e) => e.ath === athlete && e.day === day && e.prog === program.id && e.wid === workout.wid,
  );
  const items: DayItem[] = [];
  // Over the live items, whatever `items` ends up showing: the prototype's "6 of 10".
  const progress = { done: 0, total: 0 };

  for (const item of workout.items) {
    const draft = draftItem(world, workout, item);
    const mine = logged.filter((e) => e.iid === item.iid);
    // Every prescribed set, plus each LOGGED set beyond them (`DayItem.rows`): an added set is a row
    // only while it is logged, so a gap below a logged extra set is not a row and is not counted.
    // A type with one row (a Check, a Count, a Duration) has exactly that row.
    const hasSets = TRACKING_TYPE_FIELDS[draft.trackingType].sets;
    const prescribed = hasSets ? (item.sets ?? 1) : 1;
    const sets = [
      ...Array.from({ length: prescribed }, (_, i) => i + 1),
      ...mine
        .map((e) => e.set)
        .filter((set) => hasSets && set > prescribed)
        .sort((a, b) => a - b),
    ];
    progress.total += sets.length;
    progress.done += mine.length;
    const rows =
      showing === 'preview'
        ? []
        : sets
            .map((set) => {
              const entry = mine.find((e) => e.set === set);
              const where = { athlete, day, prog: program.id, wid: workout.wid };
              return {
                set,
                previous: previous(world, athlete, item.iid, set, day),
                logged: entry ? loggedRow(world, entry) : null,
                ...(!entry && showing === 'all' ? untickedRow(world, where, item, set) : {}),
              };
            })
            .filter((row) => showing === 'all' || row.logged !== null);
    if (showing === 'logged' && rows.length === 0) continue;

    // Where only logged rows show, the heading is what the item's first-logged row was logged
    // against (`DayItem.prescribedText`); each row still carries its own.
    const [firstLoggedRow] = [...mine].sort((x, y) => x.n - y.n);
    const heading =
      showing === 'logged' && firstLoggedRow
        ? stampOf(world, firstLoggedRow).text
        : prescribedText(draft);
    items.push({
      prescriptionPublicId: fixtureIds.prescription(workout.wid, item.iid),
      itemPublicId: draft.itemPublicId,
      name: draft.itemName,
      trackingType: draft.trackingType,
      ...supervisionOf(world, item.iid),
      prescribedText: heading,
      target: prescribedTarget(draft.targetReps, draft.quantities),
      // The resolver's rule (`prescribedSetsOf`): the prescribed count, `null` for a one-row type.
      prescribedSets: hasSets ? prescribed : null,
      notes: draft.notes,
      unit: unitOf(world, item),
      superset: draft.superset,
      rows,
    });
  }

  // Rows logged against an item that has since left the workout: built from the entry alone, with
  // no target, no instructions, no superset and no PREVIOUS (plan D7).
  const liveKeys = workout.items.map((it) => it.iid);
  const removedKeys = [...new Set(logged.map((e) => e.iid).filter((k) => !liveKeys.includes(k)))];
  for (const key of removedKeys) {
    const rows = logged.filter((e) => e.iid === key).sort((a, b) => a.set - b.set);
    const [firstRow] = rows;
    if (!firstRow) continue;
    const first = stampOf(world, firstRow);
    items.push({
      prescriptionPublicId: null,
      itemPublicId: fixtureIds.item(key),
      name: first.name,
      trackingType: world.catalog[key].type,
      // The label follows the movement, not the prescription that is gone.
      ...supervisionOf(world, key),
      prescribedText: first.text,
      target: { reps: null, quantities: [] },
      prescribedSets: null,
      notes: null,
      unit: first.unit,
      superset: null,
      rows: rows.map((e) => ({ set: e.set, previous: null, logged: loggedRow(world, e) })),
    });
  }

  // A group left with one item is dissolved, and its rest goes with it (plan D14). And a rest is
  // carried only for a group that has an item showing: no rest for a superset that is not there.
  const groupSize = (group: string) => workout.items.filter((it) => it.ss === group).length;
  const shownGroups = new Set(items.map((it) => it.superset?.group));
  // Where only logged rows show, the name is the session's frozen one (`sessions.workout_name`,
  // plan D7: the page and the export agree), so a later rename does not rewrite an old day. Here
  // that is the first logged row's stamp: every stamp of a day carries the same workout name.
  const [firstLogged] = [...logged].sort((a, b) => a.n - b.n);
  const frozenName =
    showing === 'logged' && firstLogged ? stampOf(world, firstLogged).workout : null;
  return {
    programPublicId: fixtureIds.program(program.id),
    workoutPublicId: fixtureIds.workout(workout.wid),
    label: slot.label || null,
    name: frozenName ?? workout.name,
    description: workout.desc || null,
    scheduled,
    progress,
    items,
    restAfter: Object.fromEntries(
      Object.entries(workout.rests).filter(
        ([group]) => groupSize(group) > 1 && shownGroups.has(group),
      ),
    ),
    // The move that brought it here, with its `canMoveBack` (P28, P56: `scheduleKeys`).
    ...(moved ? { moved } : {}),
  };
}

/**
 * **A G1 world's day keys** (P46): `extras` (in the order logged), and from `scheduleKeys` (P56)
 * `movedAway` (each active move of an occurrence first due here that took it elsewhere, in its
 * order) and `occurrences` (P43: the list as of today, on the days a card can open Move day, and
 * absent on the others). `extras` and `movedAway` are always there, `[]` for none.
 */
function g1DayKeys(
  world: World,
  athlete: string,
  day: string,
  keys: ReturnType<typeof scheduleKeys>,
) {
  const extras = (world.extras ?? [])
    .filter((e) => e.ath === athlete && e.day === day)
    .sort((x, y) => x.n - y.n)
    .map((e) => ({
      entryPublicId: fixtureIds.entry(e.n),
      itemPublicId: fixtureIds.item(e.iid),
      name: world.catalog[e.iid].name,
      trackingType: world.catalog[e.iid].type,
      ...supervisionOf(world, e.iid),
      sets: e.sets ?? null,
      amount: e.amount ?? null,
      unit: e.unit ?? null,
    }));
  const ahead = isoDayDiff(day, world.today);
  return {
    extras,
    movedAway: keys.movedAway ?? [],
    ...(ahead >= -1 && ahead <= MOVE_AHEAD_DAYS ? { occurrences: keys.occurrences } : {}),
  };
}

export function dayPlan(world: World, athlete: string, day: string): DayPlan {
  const writable = isWritable(world, athlete, day);
  const future = day > world.today;
  const facts = factsOf(world, athlete);
  // The G1 schedule keys, derived once (P56); a world without `g1` has none.
  const keys = world.g1 ? scheduleKeys(facts, world.today, day) : undefined;
  const current = currentPrograms(world, athlete);
  // One order for `programs` and for `workouts`: the programs the athlete is on this day, the
  // current ones in their own order, then any they have since come off, in theirs
  // (`DayPlan.programs`), which is `assignmentsOn`'s. **Current is a property of a program, not of
  // an assignment row**: an athlete taken off a program and put on it again is on a current program
  // on a day of the earlier stretch too, so this matches by program.
  const orderOf = (a: { prog: string }) => current.findIndex((c) => c.prog === a.prog);
  const on = programsOn(world, facts, day);

  // What is due that day, by the rule (`occurrencesOn`): the athlete's program order, then each
  // program's own week order. A label never sorts. A workout's label is its slot's on this weekday,
  // moved in or not; a moved-in workout with no slot here carries none, as a workout that left the
  // week carries none.
  const weekday = weekdayOf(day);
  const slots = occurrencesOn(facts, day).map((o) => {
    const program = programByPublicId(world, o.programPublicId);
    const wid = program.workouts.find((w) => fixtureIds.workout(w.wid) === o.workoutPublicId)!.wid;
    const slot = program.week[weekday].find((s) => s.wid === wid);
    return { program, slot: slot ?? { wid, label: '' }, scheduled: true, move: o.move };
  });
  // A workout logged on this day but no longer on the week still shows, after the others.
  for (const entry of world.entries) {
    if (entry.ath !== athlete || entry.day !== day) continue;
    const program = programOf(world, entry.prog);
    if (program.hidden) {
      throw new Error(
        `fixture world: e${entry.n} is a row of hidden ${program.id}, not built here`,
      );
    }
    if (slots.some((s) => s.program === program && s.slot.wid === entry.wid)) continue;
    // No label: it was the slot's heading, and the slot is gone (maintainer, 2026-11-17). The
    // prototype shows the label the slot had; the database keeps a workout's name, not that.
    const slot = { wid: entry.wid, label: '' };
    slots.push({ program, slot, scheduled: false, move: undefined });
  }

  const showing = (scheduled: boolean): Showing =>
    future ? 'preview' : writable && scheduled ? 'all' : 'logged';
  return {
    profilePublicId: fixtureIds.athlete(athlete),
    day,
    today: world.today,
    writable,
    future,
    // The switcher's list, as the picker lists a household: an archived athlete is not in it,
    // their own day included (`DayPlan.athletes`).
    athletes: unarchived(world).map((a) => ({
      profilePublicId: fixtureIds.athlete(a.id),
      name: a.name,
    })),
    onProgram: on.length ? 'yes' : current.length ? 'not-this-day' : 'never',
    canGoForward: !(day >= world.today && programsOn(world, facts, addDays(day, 1)).length === 0),
    currentPrograms: current.map((a) => ({
      ...programRef(world, a.prog),
      // Present, and `true`, only on a program ending today; absent on one that stays (C37).
      ...(a.endsToday ? { endsToday: true as const } : {}),
    })),
    programs: on.map((a) => {
      const order = orderOf(a);
      return { ...programRef(world, a.prog), order: order < 0 ? null : order };
    }),
    workouts: slots
      .map((s) =>
        dayWorkout(
          world,
          athlete,
          day,
          s.program,
          s.slot,
          s.scheduled,
          showing(s.scheduled),
          s.move && keys?.moved?.[s.move.workoutPublicId],
        ),
      )
      // The contract's rule: where only what was logged shows, a workout nobody logged is not listed.
      .filter((workout) => !showsOnlyLogged({ writable, future }) || workout.items.length > 0),
    ...(keys ? g1DayKeys(world, athlete, day, keys) : {}),
  };
}

/** An item an extra may be logged against (F80): its display fields, and the unit an amount of it is in. */
export type ExtraItem = Pick<DayExtra, 'itemPublicId' | 'name' | 'trackingType' | 'supervision'> & {
  unit: Unit | null;
};

/**
 * **What the day fake needs beyond its `DayPlan`** (chunk 0 plan P59, F80): the athlete's facts and
 * the fake's clock, each movable occurrence's workout as it would read on the shown day (one that
 * arrives by a move comes from here), and the items an extra may name, as a picker lists them.
 */
export type DayFakeSeed = {
  today: string;
  facts: ScheduleFacts;
  arrivals: DayWorkout[];
  items: ExtraItem[];
  /**
   * The entries behind the day's un-ticked sets (K5, L5; chunk 0 PR 13, P81): a ✓ on one of these
   * sets brings that entry back, as the writer does (`rowWriteSchema`, plan D35), so the fake can
   * answer with ITS id. The fake reads the values from the row's `unticked`. Absent: none.
   */
  hidden?: Array<{
    entryPublicId: string;
    workoutPublicId: string;
    prescriptionPublicId: string;
    set: number;
  }>;
};

/** An extra's `unit` by its item's type (`dayExtraSchema`'s table); `undefined` when the world names none. */
function extraUnit(world: ProtoWorld, key: FixtureItemKey): Unit | null | undefined {
  const { type } = world.catalog[key];
  const fields = TRACKING_TYPE_FIELDS[type];
  if (fields.slot === null || type === TRACKING_TYPE.weight_reps) return null;
  // A type measured only in time is in seconds, whatever unit it shows by default (dayExtraSchema's
  // table). A count may be a time too, but takes its item's own unit, below.
  const [only, ...more] = fields.dimensions;
  if (only === UNIT_DIMENSION.time && more.length === 0) return 'sec';
  // A distance or a count is in the item's own unit: the one a prescription of it names.
  const named = world.programs
    .flatMap((p) => p.workouts.flatMap((w) => w.items))
    .find((item) => item.iid === key && item.unit !== undefined);
  return named?.unit === undefined ? undefined : unitSchema.parse(named.unit);
}

/** The day fake's seed for one athlete's day of a G1 world (P59): built here, with the read it seeds. */
export function dayFakeSeed(world: World, athlete: string, day: string): DayFakeSeed {
  const facts = factsOf(world, athlete);
  const future = day > world.today;
  const showing: Showing = future ? 'preview' : isWritable(world, athlete, day) ? 'all' : 'logged';
  const weekday = weekdayOf(day);
  const seen = new Set<string>();
  const arrivals = movableOccurrences(facts, world.today).flatMap((o) => {
    if (seen.has(o.workoutPublicId)) return [];
    seen.add(o.workoutPublicId);
    const program = programByPublicId(world, o.programPublicId);
    const workout = program.workouts.find((w) => fixtureIds.workout(w.wid) === o.workoutPublicId)!;
    const slot = program.week[weekday].find((s) => s.wid === workout.wid);
    return [
      dayWorkout(
        world,
        athlete,
        day,
        program,
        slot ?? { wid: workout.wid, label: '' },
        true,
        showing,
      ),
    ];
  });
  const keys = Object.keys(world.catalog) as FixtureItemKey[];
  const items = keys.flatMap((key) => {
    const unit = extraUnit(world, key);
    if (unit === undefined) return [];
    const { name, type } = world.catalog[key];
    const item = { itemPublicId: fixtureIds.item(key), name, trackingType: type };
    return [{ ...item, ...supervisionOf(world, key), unit }];
  });
  const hidden = (world.unticked ?? [])
    .filter((u) => u.ath === athlete && u.day === day)
    .map((u) => ({
      entryPublicId: fixtureIds.entry(u.n),
      workoutPublicId: fixtureIds.workout(u.wid),
      prescriptionPublicId: fixtureIds.prescription(u.wid, u.iid),
      set: u.set,
    }));
  return { today: world.today, facts, arrivals, items, ...(hidden.length > 0 && { hidden }) };
}

export function workoutDraft(world: World, programId: string, wid: string): WorkoutDraft {
  const workout = workoutOf(programOf(world, programId), wid);
  return {
    programPublicId: fixtureIds.program(programId),
    workoutClientId: fixtureIds.workoutClient(wid),
    workoutPublicId: fixtureIds.workout(wid),
    name: workout.name,
    description: workout.desc || null,
    items: workout.items.map((item) => draftItem(world, workout, item)),
  };
}

/** The household's athletes as every list shows them: the ones who are not archived. */
const unarchived = (world: World) => world.athletes.filter((a) => !a.archived);

/** The household's programs as every list shows them: a hidden one is in none (C21). */
const livePrograms = (world: World) => world.programs.filter((p) => !p.hidden);

export function programList(world: World): ProgramList {
  return livePrograms(world).map((program) => ({
    ...programRef(world, program.id),
    // Who is on it, of the athletes who are not archived (C36): as every list of a household.
    athletes: unarchived(world)
      .filter((a) => currentPrograms(world, a.id).some((asg) => asg.prog === program.id))
      .map((a) => a.name),
  }));
}

export function programView(world: World, programId: string): ProgramView {
  const program = programOf(world, programId);
  const namesOf = (athlete: string) =>
    currentPrograms(world, athlete).map((a) => programOf(world, a.prog).name);
  const assignmentOf = (athlete: string) =>
    currentPrograms(world, athlete).find((a) => a.prog === programId);
  return {
    ...programRef(world, programId),
    today: world.today,
    // An archived athlete is in neither list (C36): their assignment stays, and so they are back
    // on the page when restored. Put on would refuse them, so they are no candidate either.
    athletes: unarchived(world).flatMap((a) => {
      const assignment = assignmentOf(a.id);
      if (!assignment) return [];
      return {
        profilePublicId: fixtureIds.athlete(a.id),
        name: a.name,
        since: assignment.from,
        lastDay: assignment.lastDay,
        alsoOn: namesOf(a.id).filter((name) => name !== program.name),
        ...g1AthleteKeys(world, a.id, programId),
      };
    }),
    candidates: unarchived(world).map((a) => ({
      profilePublicId: fixtureIds.athlete(a.id),
      name: a.name,
      on: assignmentOf(a.id) !== undefined,
      keeps: namesOf(a.id),
    })),
    workouts: program.workouts.map((workout) => ({
      workoutPublicId: fixtureIds.workout(workout.wid),
      name: workout.name,
      itemCount: workout.items.length,
      // Monday first, as the program page lists a week.
      usedOn: MONDAY_FIRST.filter((k) => program.week[k].some((s) => s.wid === workout.wid)),
      copiedFrom: workout.from ? { programName: workout.from.prog, on: workout.from.on } : null,
    })),
    week: Object.fromEntries(
      WEEKDAYS.map((k) => [
        k,
        program.week[k].map((s) => ({
          workoutPublicId: fixtureIds.workout(s.wid),
          label: s.label || null,
        })),
      ]),
    ) as ProgramView['week'],
    otherPrograms: livePrograms(world)
      .filter((other) => other.id !== programId)
      .map((other) => programRef(world, other.id)),
  };
}

/**
 * **A G1 world's athlete keys on a program page** (P46), from `scheduleKeys` (P56): `days`, the
 * weekdays in effect from the day a Change days made now would take effect (`changeDaysFrom`),
 * absent where none is; and `occurrences`, their list as of today across every program (P43).
 */
function g1AthleteKeys(world: World, athlete: string, programId: string) {
  if (!world.g1) return {};
  const keys = scheduleKeys(factsOf(world, athlete), world.today);
  const days = keys.days[fixtureIds.program(programId)];
  return { ...(days ? { days } : {}), occurrences: keys.occurrences };
}

/**
 * The prototype's `normalize`: a group that is no longer one consecutive run splits, and a group
 * left with one item dissolves.
 */
export function normalizeSupersets(items: ProtoItem[]): void {
  const seen = new Set<string>();
  let prev: string | null = null;
  let n = 0;
  for (const item of items) {
    if (item.ss && item.ss !== prev && seen.has(item.ss)) item.ss = `${item.ss}_${++n}`;
    if (item.ss) seen.add(item.ss);
    prev = item.ss;
  }
  for (const item of items) {
    if (item.ss && items.filter((other) => other.ss === item.ss).length < 2) item.ss = null;
  }
}

/**
 * Freezes a fixture all the way down: one object is shared by every test in a process. Here, not
 * in `index.ts`, so a fixture module that `index.ts` re-exports (`later-build.ts`) can use it
 * without an import cycle.
 */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

/** A copy of the world to edit, with the same stamps: an edit never rewrites what was logged. */
export function edit(world: World, change: (draft: World) => void): World {
  const draft = structuredClone(world);
  change(draft);
  return draft;
}
