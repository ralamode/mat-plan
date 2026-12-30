import { describe, expect, it } from 'vitest';

import { dayFactsSchema } from './facts';
import { dayVerdictSchema } from './shapes';
import vectors from './vectors.json';
import {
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
 * **The form of the 38 expected streak results**, not the rule: nothing here judges a day. They were
 * written from the spec's § Vectors before any `judgeDay` existed, and approved by someone who does
 * not build it. S1's evaluator has to match them, so a change to a row is a change to the spec first.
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
  it('are the spec’s 38, in its order, each with both policies and nothing else', () => {
    expect(vectors.map(({ n }) => n)).toEqual(Array.from({ length: 38 }, (_, i) => i + 1));
    expect(new Set(vectors.map(({ situation }) => situation)).size).toBe(38);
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
    const finality = pending ? DAY_FINALITY.open : DAY_FINALITY.provisional;
    // Holds the outcome to its reason's, and `soFar` to a pending day.
    expect(dayVerdictSchema.parse({ ...result, finality })).toEqual({ ...result, finality });
    expect(pending).toBe(day.stage === DAY_STAGE.today || day.stage === DAY_STAGE.yesterday);
    // A pending day says what it would be, except that today never says "missed": it leaves it out.
    if (pending && result.soFar === undefined) expect(day.stage).toBe(DAY_STAGE.today);
    if (day.stage === DAY_STAGE.today) expect(result.soFar).not.toBe(DAY_OUTCOME.missed);
  });

  it.each(byPolicy)('%s: work done in a workout is activity too', (_name, policy, facts) => {
    // `activity` is the one place "was there activity" is read from, so the two have to agree.
    const { occurrences, activity } = dayFactsSchema.parse({ ...facts, policy });
    const worked = occurrences.some(({ rows, replacement }) => {
      if (replacement?.kind === STAND_IN_KIND.practice)
        return replacement.state !== STAND_IN_PRACTICE_STATE.not_logged;
      return [...rows, ...(replacement?.rows ?? [])].some((row) => row.setsConfirmed.length > 0);
    });
    expect(activity.some(({ workoutCounts }) => workoutCounts !== null)).toBe(worked);
  });
});
