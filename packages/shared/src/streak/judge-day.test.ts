import { describe, expect, it } from 'vitest';

import { ACTIVITY_TYPE_KEYS, type ActivityTypeKey } from '../catalog-seed';
import { fixtureIds } from '../program/fixtures/ids';
import { type DayFacts, dayFactsSchema } from './facts';
import { judgeDay, QUALIFIES } from './judge-day';
import { dayVerdictSchema } from './shapes';
import vectors from './vectors.json';
import { DAY_FINALITY, DAY_STAGES, type DayStage, STREAK_POLICIES } from './words';

type Occurrence = DayFacts['occurrences'][number];
type Row = Occurrence['rows'][number];

const FINALITY = {
  today: 'open',
  yesterday: 'open',
  closed: 'provisional',
  settled: 'settled',
} as const satisfies Record<DayStage, string>;

describe('judgeDay, held to the expected results', () => {
  const rows = vectors.flatMap(({ n, situation, facts, expected }) =>
    STREAK_POLICIES.map(
      (policy) =>
        [
          `${n} ${situation}, ${policy}`,
          dayFactsSchema.parse({ ...facts, policy }),
          expected[policy],
        ] as const,
    ),
  );

  it.each(rows)('%s', (_name, facts, expected) => {
    // Exact, so a `soFar` too many or too few fails.
    expect(judgeDay(facts)).toStrictEqual({ ...expected, finality: FINALITY[facts.stage] });
  });

  it.each(rows)('%s: at every stage the shape accepts it', (_name, facts) => {
    const closed = judgeDay({ ...facts, stage: 'closed' });
    for (const stage of DAY_STAGES) {
      const verdict = judgeDay({ ...facts, stage });
      expect(dayVerdictSchema.parse(verdict), stage).toStrictEqual(verdict);
      expect(verdict.finality, stage).toBe(FINALITY[stage]);
      if (!facts.tracked) {
        expect(verdict.outcome, stage).toBe('untracked');
      } else if (verdict.finality === DAY_FINALITY.open) {
        // An open day says what it would be closed, except that today never says "missed".
        const silent = stage === 'today' && closed.outcome === 'missed';
        expect(verdict.soFar, stage).toBe(silent ? undefined : closed.outcome);
      } else {
        expect(verdict, stage).toStrictEqual({ ...closed, finality: FINALITY[stage] });
      }
    }
  });
});

/*
 * What no expected result tells apart, one case each. Built here from the spec's words, on a closed,
 * tracked, schedule-based day.
 */
const row = (over: Partial<Row> = {}): Row => ({
  sets: 2,
  setsConfirmed: [],
  optional: false,
  withdrawn: false,
  ...over,
});
const DONE = row({ setsConfirmed: [1, 2] });
const workout = (key: string, over: Partial<Occurrence> = {}): Occurrence => ({
  workoutPublicId: fixtureIds.workout(key),
  counts: true,
  place: 'due',
  version: 1,
  picked: false,
  rows: [row()],
  replacement: null,
  ...over,
});
const because = (over: Partial<DayFacts>) =>
  judgeDay(
    dayFactsSchema.parse({
      day: '2026-11-09',
      tracked: true,
      stage: 'closed',
      policy: 'schedule_based',
      recognizedRest: false,
      excused: false,
      occurrences: [],
      activity: [],
      ...over,
    }),
  ).because;
const PRACTICE = { type: ACTIVITY_TYPE_KEYS.wrestling_practice, workoutCounts: null };

describe('one workout twice on a day', () => {
  const old = (over: Partial<Occurrence> = {}) => workout('w1', { version: 1, ...over });
  const latest = (over: Partial<Occurrence> = {}) => workout('w1', { version: 2, ...over });

  it('goes by the version picked, whichever comes first', () => {
    const pickedDone = { picked: true, rows: [DONE] };
    expect(because({ occurrences: [old(pickedDone), latest()] })).toBe('all_done');
    expect(because({ occurrences: [latest(), old(pickedDone)] })).toBe('all_done');
    expect(because({ occurrences: [old({ picked: true }), latest({ rows: [DONE] })] })).toBe(
      'work_left',
    );
  });

  it('asks for nothing when the version picked is switched off, or for what it withdrew', () => {
    expect(because({ occurrences: [old(), latest({ picked: true, counts: false })] })).toBe(
      'nothing_done',
    );
    const withdrawn = { picked: true, rows: [row({ withdrawn: true })] };
    expect(because({ occurrences: [old(), latest(withdrawn)] })).toBe('safety_withdrawal');
    const unpicked = old({ rows: [row({ withdrawn: true })] });
    expect(because({ occurrences: [unpicked, latest({ picked: true, counts: false })] })).toBe(
      'nothing_done',
    );
  });

  it('is one commitment: a second workout is still its own', () => {
    const twice = [old({ rows: [DONE] }), old({ rows: [DONE] })];
    expect(because({ occurrences: twice })).toBe('all_done');
    expect(because({ occurrences: [...twice, workout('w2')] })).toBe('work_left');
  });

  it('is done by what stands in for either of two matching versions', () => {
    const standIn = { replacement: { kind: 'workout' as const, rows: [DONE] } };
    expect(because({ occurrences: [old(standIn), old()] })).toBe('all_done');
    expect(because({ occurrences: [old(), old(standIn)] })).toBe('all_done');
    // Matching versions leave nothing to pick, so a pick on the other one changes nothing.
    expect(because({ occurrences: [old({ picked: true }), old(standIn)] })).toBe('all_done');
  });

  it('is done by what stands in for the version picked of two different ones', () => {
    const replaced = (rows: Row[]) =>
      latest({ picked: true, replacement: { kind: 'workout', rows } });
    expect(because({ occurrences: [old(), replaced([DONE])] })).toBe('all_done');
    expect(because({ occurrences: [old(), replaced([row()])] })).toBe('work_left');
  });

  it('still owes the other version when the replaced one is withdrawn, until the replacement is done', () => {
    const gone = { picked: true, rows: [row({ withdrawn: true })] };
    const replaced = (rows: Row[]) => latest({ ...gone, replacement: { kind: 'workout', rows } });
    expect(because({ occurrences: [old(), replaced([row()])] })).toBe('work_left');
    expect(because({ occurrences: [old(), replaced([DONE])] })).toBe('all_done');
    const byPractice = latest({ ...gone, replacement: { kind: 'practice', state: 'not_logged' } });
    expect(because({ occurrences: [old(), byPractice] })).toBe('work_left');
    // Withdrawn as well, or with nothing standing in, the other version is not owed.
    const oldGone = old({ rows: gone.rows });
    expect(because({ occurrences: [oldGone, replaced([row()])] })).toBe('safety_withdrawal');
    expect(because({ occurrences: [old(), latest(gone)] })).toBe('safety_withdrawal');
  });

  it('of two different versions with none picked, neither is done', () => {
    // The first logged set is the pick (Delta 3, item 8), so the facts should never hold this.
    expect(because({ occurrences: [old({ rows: [DONE] }), latest()] })).toBe('work_left');
  });

  it('does not take a version that moved away for one the day asks for', () => {
    const moved = old({ place: 'moved_away', rows: [DONE] });
    expect(because({ occurrences: [moved, latest()] })).toBe('work_left');
    expect(because({ occurrences: [moved, latest({ rows: [DONE] })] })).toBe('all_done');
  });
});

describe('a workout standing in for another', () => {
  const standIn = (rows: Row[], over: Partial<Occurrence> = {}) =>
    workout('w1', { replacement: { kind: 'workout', rows }, ...over });

  it('has to finish its own required rows; an optional one does not do it', () => {
    const optionalDone = row({ optional: true, setsConfirmed: [1, 2] });
    expect(because({ occurrences: [standIn([row(), optionalDone])] })).toBe('work_left');
    expect(because({ occurrences: [standIn([DONE, row({ optional: true })])] })).toBe('all_done');
  });

  it('is what counts, so sets of the original do not finish the day', () => {
    expect(because({ occurrences: [standIn([row()], { rows: [DONE] })] })).toBe('work_left');
  });

  it('is not done with nothing in it', () => {
    expect(because({ occurrences: [standIn([])] })).toBe('work_left');
  });

  it('with its required rows all withdrawn, is not done until a set is confirmed', () => {
    const gone = row({ withdrawn: true });
    expect(because({ occurrences: [standIn([gone])] })).toBe('work_left');
    const optionalDone = row({ optional: true, setsConfirmed: [1] });
    expect(because({ occurrences: [standIn([gone, optionalDone])] })).toBe('all_done');
    // A set from before the withdrawal finishes it too.
    const before = row({ withdrawn: true, setsConfirmed: [1] });
    expect(because({ occurrences: [standIn([before])] })).toBe('all_done');
    // The original withdrawn as well: nothing is owed, and one confirmed set still finishes it.
    expect(because({ occurrences: [standIn([gone], { rows: [gone] })] })).toBe('safety_withdrawal');
    expect(because({ occurrences: [standIn([before], { rows: [gone] })] })).toBe('all_done');
  });

  describe.each(STREAK_POLICIES)('for a workout withdrawn for safety, under %s', (policy) => {
    const gone = { rows: [row({ withdrawn: true })] };
    const switchedOff = [{ type: 'workout_item' as const, workoutCounts: false }];

    it('earns the day once finished, whatever its own switch says', () => {
      const occurrences = [standIn([DONE], gone)];
      expect(because({ occurrences, activity: switchedOff, policy })).toBe('all_done');
    });

    it('leaves the day neutral with nothing logged in it, or while unfinished and switched off', () => {
      expect(because({ occurrences: [standIn([row()], gone)], policy })).toBe('safety_withdrawal');
      const occurrences = [standIn([row({ setsConfirmed: [1] })], gone)];
      expect(because({ occurrences, activity: switchedOff, policy })).toBe('safety_withdrawal');
    });

    it('earns the day as activity once a set of a switched-on one is logged', () => {
      const occurrences = [standIn([row({ setsConfirmed: [1] })], gone)];
      const activity = [{ type: 'workout_item' as const, workoutCounts: true }];
      expect(because({ occurrences, activity, policy })).toBe('activity');
    });

    it('is finished by a practice ticked completed; its minutes alone are activity', () => {
      const practice = (state: 'completed' | 'logged' | 'not_logged') =>
        workout('w1', { ...gone, replacement: { kind: 'practice', state } });
      const activity = [{ type: 'wrestling_practice' as const, workoutCounts: true }];
      expect(because({ occurrences: [practice('completed')], activity, policy })).toBe('all_done');
      expect(because({ occurrences: [practice('logged')], activity, policy })).toBe('activity');
      expect(because({ occurrences: [practice('not_logged')], policy })).toBe('safety_withdrawal');
    });

    it('does not cover another workout left undone', () => {
      const occurrences = [standIn([DONE], gone), workout('w2')];
      expect(because({ occurrences, policy })).toBe('work_left');
    });
  });

  it('a practice with nothing logged is not done', () => {
    const occurrences = [workout('w1', { replacement: { kind: 'practice', state: 'not_logged' } })];
    expect(because({ occurrences })).toBe('work_left');
  });
});

describe('the order of the lines', () => {
  const withdrawn = workout('w1', { rows: [row({ withdrawn: true })] });
  const moved = workout('w2', { place: 'moved_away' });

  it('excused comes after activity, and before a withdrawal, a move and rest', () => {
    const occurrences = [withdrawn, moved];
    expect(because({ excused: true, occurrences, recognizedRest: true })).toBe('excused');
    expect(because({ excused: true, occurrences, activity: [PRACTICE] })).toBe('activity');
  });

  it('a withdrawal comes before a move, and a move before rest', () => {
    expect(because({ occurrences: [withdrawn, moved], recognizedRest: true })).toBe(
      'safety_withdrawal',
    );
    expect(because({ occurrences: [moved], recognizedRest: true })).toBe('moved_away');
  });

  it('a workout moved away and withdrawn since is still a move, which daily activity ignores', () => {
    const gone = { ...withdrawn, place: 'moved_away' as const };
    expect(because({ occurrences: [gone] })).toBe('moved_away');
    expect(because({ occurrences: [gone], policy: 'daily_activity' })).toBe('nothing_done');
    const optional = { ...gone, rows: [row({ optional: true })] };
    expect(because({ occurrences: [optional] })).toBe('nothing_done');
  });

  it('a withdrawn workout leaves activity to earn the day', () => {
    expect(because({ occurrences: [withdrawn], activity: [PRACTICE] })).toBe('activity');
  });

  it('nothing about a switched-off workout is a withdrawal or a move', () => {
    const off = { counts: false };
    expect(because({ occurrences: [{ ...withdrawn, ...off }] })).toBe('nothing_done');
    expect(because({ occurrences: [{ ...moved, ...off }] })).toBe('nothing_done');
    // Nor is an optional row withdrawn: it was never owed.
    const optional = workout('w1', { rows: [row({ optional: true, withdrawn: true })] });
    expect(because({ occurrences: [optional] })).toBe('nothing_done');
  });
});

describe('what counts as activity', () => {
  it.each(Object.entries(QUALIFIES))('%s: %s', (type, qualifies) => {
    const activity = (workoutCounts: boolean | null) => [
      { type: type as ActivityTypeKey, workoutCounts },
    ];
    const earned = qualifies ? 'activity' : 'nothing_done';
    expect(because({ activity: activity(null) })).toBe(earned);
    expect(because({ activity: activity(true) })).toBe(earned);
    expect(because({ activity: activity(false) })).toBe('nothing_done');
  });

  it('leaves out what is not training', () => {
    const out = Object.entries(QUALIFIES).flatMap(([type, yes]) => (yes ? [] : [type]));
    expect(out).toEqual(['weigh_in', 'wake', 'brain_rep']);
  });

  it('a switched-off workout beside a practice does not cancel it', () => {
    const off = { type: ACTIVITY_TYPE_KEYS.workout_item, workoutCounts: false };
    expect(because({ activity: [off, PRACTICE] })).toBe('activity');
  });
});
