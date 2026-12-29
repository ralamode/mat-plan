import type { DayItem, DayPlan, DayWorkout } from '@mat-plan/shared';
import { todayTwoPrograms, yesterdayEditedAfterLogging } from '@mat-plan/shared/program/fixtures';
import { describe, expect, it } from 'vitest';

import type { RowWriteKind } from './row-values';
import { shownProgress } from './shown-progress';
import { cardKeyOf, rowKeyOf, workoutKeyOf } from './use-row';

/** A workout of a fixture, its key as the screen makes it, and a way to name a row's report. */
function at(plan: DayPlan, workoutName: string) {
  const index = plan.workouts.findIndex((w) => w.name === workoutName);
  const workout = structuredClone(plan.workouts[index]!);
  const key = workoutKeyOf(workout, index);
  const item = (name: string): DayItem => {
    const found = workout.items.find((i) => i.name === name);
    if (!found) throw new Error(`no ${name} in ${workoutName}`);
    return found;
  };
  const row = (name: string, set: number) =>
    rowKeyOf(cardKeyOf(key, item(name).prescriptionPublicId!), { set });
  const count = (reports: Array<[string, boolean]>, of: DayWorkout = workout) => {
    const { done, total } = shownProgress(of, key, new Map(reports));
    return { done, total };
  };
  const saving = (writes: Array<[string, RowWriteKind]>) =>
    shownProgress(workout, key, new Map(), new Map(writes)).saving;
  return { workout, key, item, row, count, saving };
}

describe('shownProgress (PERF-3 1b)', () => {
  it('with no reports, the count is the page’s', () => {
    const { workout, count } = at(todayTwoPrograms, 'Morning habits');
    expect(count([])).toEqual(workout.progress);
  });

  it('a ✓ on a listed row adds to done; an un-tick takes from it; total stays', () => {
    const today = at(todayTwoPrograms, 'Morning habits');
    expect(today.count([[today.row('Push-ups', 2), true]])).toEqual({ done: 3, total: 10 });
    const edited = at(yesterdayEditedAfterLogging, 'Morning habits');
    expect(edited.count([[edited.row('Neck bridge', 1), false]])).toEqual({ done: 9, total: 10 });
  });

  it('the page catching up moves nothing: a report that agrees with the prop is not counted again', () => {
    const { workout, item, row, count } = at(todayTwoPrograms, 'Morning habits');
    const report: Array<[string, boolean]> = [[row('Push-ups', 2), true]];
    expect(count(report)).toEqual({ done: 3, total: 10 });
    // The page's data now shows the ✓ (and counts it); the row still reports logged.
    const caughtUp = structuredClone(workout);
    const push = caughtUp.items.find((i) => i.name === 'Push-ups')!;
    push.rows[1]!.logged = { ...item('Grip: rice bucket').rows[0]!.logged! };
    caughtUp.progress = { done: 3, total: 10 };
    expect(count(report, caughtUp)).toEqual({ done: 3, total: 10 });
  });

  it('an added set the page does not list counts in done and total together, only while logged', () => {
    const { row, count } = at(todayTwoPrograms, 'Morning habits');
    expect(count([[row('Push-ups', 4), true]])).toEqual({ done: 3, total: 11 });
    // Added but not ticked, or ticked then un-ticked before the page listed it: nothing.
    expect(count([[row('Push-ups', 4), false]])).toEqual({ done: 2, total: 10 });
  });

  it('an extra set the page lists leaves total with its un-tick, and comes back with its ✓', () => {
    const { workout, item, row, count } = at(yesterdayEditedAfterLogging, 'Morning habits');
    expect(item('Push-ups').prescribedSets).toBe(2);
    expect(count([[row('Push-ups', 3), false]])).toEqual({ done: 9, total: 9 });
    // The page drops the un-ticked extra (it is a row only while logged); a re-✓ adds it back.
    const dropped = structuredClone(workout);
    const push = dropped.items.find((i) => i.name === 'Push-ups')!;
    push.rows = push.rows.filter((r) => r.set !== 3);
    dropped.progress = { done: 9, total: 9 };
    expect(count([[row('Push-ups', 3), false]], dropped)).toEqual({ done: 9, total: 9 });
    expect(count([[row('Push-ups', 3), true]], dropped)).toEqual({ done: 10, total: 10 });
  });

  it('a prescribed set un-ticked keeps its place in total', () => {
    const { row, count } = at(yesterdayEditedAfterLogging, 'Morning habits');
    expect(count([[row('Push-ups', 2), false]])).toEqual({ done: 9, total: 10 });
  });

  it('a removed item counts in neither number, listed or not', () => {
    const { workout, row, count } = at(yesterdayEditedAfterLogging, 'Heavy A');
    expect(
      count([
        [row('Pull-up', 1), false],
        [row('Pull-up', 3), true],
      ]),
    ).toEqual(workout.progress);
  });

  it('a report under another workout’s key is not this workout’s', () => {
    const morning = at(todayTwoPrograms, 'Morning habits');
    const evening = at(todayTwoPrograms, 'Evening stretch');
    expect(morning.count([[evening.row('Hamstring stretch', 1), true]])).toEqual(
      morning.workout.progress,
    );
  });

  describe('saving: only a save that can change whether it is done (maintainer, 2026-11-30)', () => {
    it('a ✓ or un-tick of a prescribed set is saving; a Change is not', () => {
      const { row, saving } = at(yesterdayEditedAfterLogging, 'Morning habits');
      expect(saving([])).toBe(false);
      expect(saving([[row('Push-ups', 2), 'tick']])).toBe(true);
      expect(saving([[row('Push-ups', 1), 'untick']])).toBe(true);
      expect(saving([[row('Push-ups', 2), 'amend']])).toBe(false);
    });

    it('an extra or added set, a removed item and another workout never are', () => {
      const morning = at(yesterdayEditedAfterLogging, 'Morning habits');
      expect(morning.item('Push-ups').prescribedSets).toBe(2);
      expect(morning.saving([[morning.row('Push-ups', 3), 'untick']])).toBe(false); // listed extra
      expect(morning.saving([[morning.row('Push-ups', 5), 'tick']])).toBe(false); // added
      const heavy = at(yesterdayEditedAfterLogging, 'Heavy A');
      expect(heavy.saving([[heavy.row('Pull-up', 1), 'untick']])).toBe(false); // removed item
      const evening = at(todayTwoPrograms, 'Evening stretch');
      const today = at(todayTwoPrograms, 'Morning habits');
      expect(today.saving([[evening.row('Hamstring stretch', 1), 'tick']])).toBe(false);
    });
  });
});
