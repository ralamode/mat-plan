import { describe, expect, it } from 'vitest';

import { type DayFacts, dayFactsSchema } from './facts';
import { dayVerdictSchema } from './shapes';
import vectors from './vectors.json';
import {
  DAY_BECAUSE,
  DAY_BECAUSES,
  DAY_FINALITY,
  DAY_OUTCOME,
  DAY_STAGE,
  STAND_IN_KIND,
  STAND_IN_PRACTICE_STATE,
  STREAK_POLICIES,
  type StreakPolicy,
} from './words';

/**
 * **The form of the 43 expected streak results**, not the rule: nothing here judges a day. They were
 * written from the spec's § Vectors before any `judgeDay` existed, and whoever builds it neither
 * writes nor approves them. S1's evaluator has to match them, so a change to a row is a change to the spec first.
 *
 * No row says its finality, because the spec's table gives none.
 */

type Expected = { outcome: string; because: string; soFar?: string };
const EXPECTED_KEYS = ['outcome', 'because', 'soFar'];
const byPolicy = vectors.flatMap(({ n, situation, facts, expected }) =>
  Object.entries(expected as Record<StreakPolicy, Expected>).map(
    ([policy, result]) => [`${n} ${situation}, ${policy}`, policy, facts, result] as const,
  ),
);

describe('the vectors', () => {
  it('are numbered 1 to 43, each its own situation, with both policies and nothing else', () => {
    expect(vectors.map(({ n }) => n)).toEqual(Array.from({ length: 43 }, (_, i) => i + 1));
    expect(new Set(vectors.map(({ situation }) => situation)).size).toBe(43);
    for (const row of vectors) {
      expect(Object.keys(row)).toEqual(['n', 'situation', 'facts', 'expected']);
      expect(Object.keys(row.expected), row.situation).toEqual([...STREAK_POLICIES]);
    }
  });

  it('reach every line of the verdict table', () => {
    const reached = new Set(byPolicy.map(([, , , { because }]) => because));
    expect([...reached].sort()).toEqual([...DAY_BECAUSES].sort());
  });

  it.each(byPolicy)('%s: the facts and the result parse', (_name, policy, facts, result) => {
    // Strict, so a fact the contract does not have fails here, and so does a policy in the row's own.
    expect(facts).not.toHaveProperty('policy');
    const day = dayFactsSchema.parse({ ...facts, policy });
    expect(day).toEqual({ ...facts, policy });

    expect(EXPECTED_KEYS).toEqual(expect.arrayContaining(Object.keys(result)));
    const pending = result.outcome === DAY_OUTCOME.pending;
    const open = day.stage === DAY_STAGE.today || day.stage === DAY_STAGE.yesterday;
    const finality = open ? DAY_FINALITY.open : DAY_FINALITY.provisional;
    // Holds the outcome to its reason's, and `soFar` to a pending day.
    expect(dayVerdictSchema.parse({ ...result, finality })).toEqual({ ...result, finality });
    expect(pending).toBe(day.tracked && open);
    // A pending day says what it would be, except that today never says "missed": it leaves it out.
    if (pending && result.soFar === undefined) expect(day.stage).toBe(DAY_STAGE.today);
    if (day.stage === DAY_STAGE.today) expect(result.soFar).not.toBe(DAY_OUTCOME.missed);
  });

  it('never call a daily-activity day moved away or rest, which are schedule-based', () => {
    const daily = vectors.map(({ expected }) => expected.daily_activity.because);
    expect(daily).not.toContain(DAY_BECAUSE.moved_away);
    expect(daily).not.toContain(DAY_BECAUSE.rest);
  });

  it.each(byPolicy)('%s: work done in a workout is activity too', (_name, policy, facts) => {
    // `activity` is the one place "was there activity" is read from, so the two have to agree, down
    // to the counting switch of the workouts worked in. The facts don't hold the own switch of a workout
    // standing in, so its work may say `false` under a counting original; under one that is off, it must.
    const { occurrences, activity } = dayFactsSchema.parse({ ...facts, policy });
    const anySet = (rows: DayFacts['occurrences'][number]['rows']) =>
      rows.some((row) => row.setsConfirmed.length > 0);
    // For each piece of work, the switches its activity may carry.
    const worked = occurrences.flatMap(({ counts, rows, replacement }) => {
      const pieces = anySet(rows) ? [[counts]] : [];
      if (replacement?.kind === STAND_IN_KIND.practice) {
        if (replacement.state !== STAND_IN_PRACTICE_STATE.not_logged) pieces.push([counts]);
      } else if (replacement && anySet(replacement.rows)) {
        pieces.push(counts ? [true, false] : [false]);
      }
      return pieces;
    });
    const switches = activity.flatMap(({ workoutCounts }) => workoutCounts ?? []);
    // One switch per piece: every way to choose them, and the activity has to match one.
    const choices = worked.reduce<boolean[][]>(
      (sofar, allowed) => sofar.flatMap((chosen) => allowed.map((s) => [...chosen, s])),
      [[]],
    );
    expect(choices.map((chosen) => new Set(chosen))).toContainEqual(new Set(switches));
  });
});
