import { ACTIVITY_TYPE_KEYS, type ActivityTypeKey } from '../catalog-seed';
import type { DayFacts } from './facts';
import type { DayVerdict } from './shapes';
import {
  BECAUSE_OUTCOME,
  DAY_BECAUSE,
  DAY_FINALITY,
  DAY_OUTCOME,
  DAY_STAGE,
  type DayBecause,
  type DayFinality,
  type DayStage,
  OCCURRENCE_PLACE,
  STAND_IN_KIND,
  STAND_IN_PRACTICE_STATE,
  STREAK_POLICY,
} from './words';

/**
 * **What a day came to: the only place a verdict is computed** (Beta 1 gate 2, spec § The verdict).
 * Pure: facts in, a verdict out, no database and no clock. `vectors.json` holds the expected results,
 * which are the spec's: where this and a row disagree, this is wrong.
 */

type Occurrence = DayFacts['occurrences'][number];
type Row = Occurrence['rows'][number];

/**
 * Which activity can earn a day (spec § Words): training, never a measurement or a routine. A
 * `Record`, so a new type does not compile until it is placed here.
 *
 * The spec names kinds of training, not these keys. `rice_bucket` and `brush_teeth` are a reading.
 */
export const QUALIFIES: Readonly<Record<ActivityTypeKey, boolean>> = {
  [ACTIVITY_TYPE_KEYS.weigh_in]: false,
  [ACTIVITY_TYPE_KEYS.sc_lift]: true,
  [ACTIVITY_TYPE_KEYS.wake]: false,
  /** Grip work. */
  [ACTIVITY_TYPE_KEYS.rice_bucket]: true,
  [ACTIVITY_TYPE_KEYS.wrestling_practice]: true,
  [ACTIVITY_TYPE_KEYS.calisthenics]: true,
  /** Stance, ladder, shot and mobility drills, whatever its name says. */
  [ACTIVITY_TYPE_KEYS.brush_teeth]: true,
  /** Mental rehearsal: nothing physical is recorded. */
  [ACTIVITY_TYPE_KEYS.brain_rep]: false,
  [ACTIVITY_TYPE_KEYS.splits]: true,
  [ACTIVITY_TYPE_KEYS.shots]: true,
  [ACTIVITY_TYPE_KEYS.conditioning]: true,
  [ACTIVITY_TYPE_KEYS.workout_item]: true,
};

const FINALITY: Readonly<Record<DayStage, DayFinality>> = {
  [DAY_STAGE.today]: DAY_FINALITY.open,
  [DAY_STAGE.yesterday]: DAY_FINALITY.open,
  [DAY_STAGE.closed]: DAY_FINALITY.provisional,
  [DAY_STAGE.settled]: DAY_FINALITY.settled,
};

const requiredRows = (rows: readonly Row[]) =>
  rows.filter((row) => !row.optional && !row.withdrawn);

/** Each of the sets it prescribes, by number: sets 1, 2 and 4 do not finish a row of 3. */
const rowDone = (row: Row) =>
  Array.from({ length: row.sets }, (_, i) => i + 1).every((n) => row.setsConfirmed.includes(n));

/** A counting workout: its switch is on, and at least one row is required on this day. */
const isCounting = (o: Occurrence) => o.counts && requiredRows(o.rows).length > 0;

/** Its switch is on and it has a row that is not optional, withdrawn for safety or not. */
const wouldCount = (o: Occurrence) => o.counts && o.rows.some((row) => !row.optional);

/** It would be a counting workout, had every required row not been withdrawn for safety. */
const isWithdrawn = (o: Occurrence) => wouldCount(o) && !isCounting(o);

/**
 * A replacement is what counts while it stands in, whatever its own counting switch says (Delta 4,
 * item 1). With no required row of its own, one confirmed set of any row finishes it.
 *
 * A replacement whose required rows were all withdrawn has none left, so it is held to the same.
 */
function isDone({ rows, replacement }: Occurrence): boolean {
  if (replacement?.kind === STAND_IN_KIND.practice) {
    return replacement.state === STAND_IN_PRACTICE_STATE.completed;
  }
  const required = requiredRows((replacement ?? { rows }).rows);
  if (replacement && required.length === 0) {
    return replacement.rows.some((row) => row.setsConfirmed.length > 0);
  }
  return required.every(rowDone);
}

const isWithdrawnAndReplaced = (o: Occurrence) => isWithdrawn(o) && o.replacement !== null;

/**
 * Work that finishes its commitment. A withdrawn workout asks for nothing, but a finished replacement
 * of it still earns the day: a withdrawal never makes a day worse.
 */
const isFinished = (o: Occurrence) => (isCounting(o) || isWithdrawnAndReplaced(o)) && isDone(o);

type Asked = 'done' | 'left' | 'withdrawn' | 'nothing';

/**
 * What one workout asks of the day, from every occurrence of it that is due. Twice on a day is one
 * commitment (Delta 2, item 8). Matching versions share their sets, so either is enough. Of two
 * different ones only the picked one is asked for; until one is picked, neither is done.
 *
 * A finished replacement of either matching version finishes both. ⚠️ Whoever builds the facts marks a
 * version that has a live replacement as picked: nothing here can tell. Withdrawn, with that
 * replacement unfinished, it no longer lets the other version go: the other is still owed.
 */
function askedOf(due: readonly Occurrence[]): Asked {
  const differ = new Set(due.map((o) => o.version)).size > 1;
  const picked = due.filter((o) => o.picked);
  const undecided = differ && picked.length === 0;
  const asked = differ && !undecided ? picked : due;

  if (!undecided && asked.some(isFinished)) return 'done';
  if (asked.some(isCounting)) return 'left';
  if (asked.some(isWithdrawnAndReplaced) && due.some(isCounting)) return 'left';
  return asked.some(isWithdrawn) ? 'withdrawn' : 'nothing';
}

type ClosedBecause = Exclude<
  DayBecause,
  typeof DAY_BECAUSE.not_tracked | typeof DAY_BECAUSE.still_open
>;

/**
 * Line 8's "counting occurrence was moved away". One withdrawn for safety since still counts as moved,
 * so a withdrawal never turns the day it left into a missed one.
 */
const leftTheDay = (o: Occurrence) => o.place === OCCURRENCE_PLACE.moved_away && wouldCount(o);

/** Lines 3 to 10 of the table: what the day comes to once it has closed. */
function closedBecause(facts: DayFacts): ClosedBecause {
  const due = facts.occurrences.filter((o) => o.place === OCCURRENCE_PLACE.due);
  const workouts = [...new Set(due.map((o) => o.workoutPublicId))];
  const asks = workouts.map((id) => askedOf(due.filter((o) => o.workoutPublicId === id)));
  const workLeft = asks.includes('left');
  const committed = workLeft || asks.includes('done');
  const scheduleBased = facts.policy === STREAK_POLICY.schedule_based;

  if (committed && !workLeft) return DAY_BECAUSE.all_done;
  // Only where nothing was asked for, so extra work never covers a workout left undone.
  if (!committed && facts.activity.some((a) => QUALIFIES[a.type] && a.workoutCounts !== false)) {
    return DAY_BECAUSE.activity;
  }
  if (facts.excused) return DAY_BECAUSE.excused;
  if (workLeft) return DAY_BECAUSE.work_left;
  if (asks.includes('withdrawn')) return DAY_BECAUSE.safety_withdrawal;
  if (scheduleBased && facts.occurrences.some(leftTheDay)) return DAY_BECAUSE.moved_away;
  if (scheduleBased && facts.recognizedRest) return DAY_BECAUSE.rest;
  return DAY_BECAUSE.nothing_done;
}

/** The verdict of one day: the first line of the table that applies, which `because` names. */
export function judgeDay(facts: DayFacts): DayVerdict {
  const finality = FINALITY[facts.stage];
  const verdict = (because: DayBecause) => ({
    outcome: BECAUSE_OUTCOME[because],
    finality,
    because,
  });

  if (!facts.tracked) return verdict(DAY_BECAUSE.not_tracked);
  const closed = closedBecause(facts);
  if (finality !== DAY_FINALITY.open) return verdict(closed);

  const soFar = BECAUSE_OUTCOME[closed];
  // Today never says "missed": there is still time.
  if (facts.stage === DAY_STAGE.today && soFar === DAY_OUTCOME.missed) {
    return verdict(DAY_BECAUSE.still_open);
  }
  return { ...verdict(DAY_BECAUSE.still_open), soFar };
}
