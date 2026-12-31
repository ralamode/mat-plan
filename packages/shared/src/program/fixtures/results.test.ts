import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

import { rowResultSchema } from '../day-shapes';
import {
  changeDaysResultSchema,
  checkProgramWeightSchema,
  copyStarterResultSchema,
  extraResultSchema,
  moveWorkoutResultSchema,
  putOnResultSchema,
  saveWorkoutResultSchema,
  setupResultSchema,
} from '../writes';
import {
  CHANGE_DAYS_RESULTS,
  COPY_STARTER_RESULTS,
  EXTRA_RESULTS,
  MOVE_WORKOUT_RESULTS,
  PUT_ON_RESULTS,
  RESTORE_CHECK_WEIGHTS,
  ROW_RESULTS,
  SAVE_WORKOUT_RESULTS,
  SETUP_RESULTS,
} from './pending';

/**
 * The named result values (chunk 0 PR 7b, P49): each parses by its own schema and comes back
 * unchanged, so a value that drifts from its shape fails here before a fake deep-equals it.
 */
const RESULTS: ReadonlyArray<[string, Record<string, unknown>, z.ZodType]> = [
  ['SETUP_RESULTS', SETUP_RESULTS, setupResultSchema],
  ['COPY_STARTER_RESULTS', COPY_STARTER_RESULTS, copyStarterResultSchema],
  ['EXTRA_RESULTS', EXTRA_RESULTS, extraResultSchema],
  ['MOVE_WORKOUT_RESULTS', MOVE_WORKOUT_RESULTS, moveWorkoutResultSchema],
  ['CHANGE_DAYS_RESULTS', CHANGE_DAYS_RESULTS, changeDaysResultSchema],
  ['ROW_RESULTS', ROW_RESULTS, rowResultSchema],
  ['SAVE_WORKOUT_RESULTS', SAVE_WORKOUT_RESULTS, saveWorkoutResultSchema],
  ['PUT_ON_RESULTS', PUT_ON_RESULTS, putOnResultSchema],
  ['RESTORE_CHECK_WEIGHTS', { ...RESTORE_CHECK_WEIGHTS }, checkProgramWeightSchema],
];

describe('every named result parses by its schema', () => {
  it.each(
    RESULTS.flatMap(([group, values, schema]) =>
      Object.entries(values).map(([name, value]) => [`${group}.${name}`, value, schema] as const),
    ),
  )('%s', (_name, value, schema) => {
    expect(schema.parse(value)).toEqual(value);
  });

  it('names at least one value in every group', () => {
    expect(RESULTS.filter(([, values]) => Object.keys(values).length === 0)).toEqual([]);
  });

  it('is frozen all the way down', () => {
    expect(Object.isFrozen(CHANGE_DAYS_RESULTS.changed.dropped)).toBe(true);
    expect(Object.isFrozen(ROW_RESULTS.replayed.values.quantities)).toBe(true);
  });
});

describe('setup: the five values K13’s table reaches, each once', () => {
  it('holds two successes and the three public refusals a row reaches, not `invalid`', () => {
    const values = Object.values(SETUP_RESULTS);
    expect(new Set(values.map((v) => JSON.stringify(v))).size).toBe(5);
    expect(values.filter((v) => v.ok).map((v) => v.ok && v.existed)).toEqual([false, true]);
    expect(values.flatMap((v) => (v.ok ? [] : [v.reason]))).toEqual([
      'not_linked',
      'not_found',
      'retry',
    ]);
    // The reserved `joined` row has no value: no G1 writer sets it.
    expect(values.some((v) => v.ok && 'joined' in v)).toBe(false);
  });
});

describe('each family covers its inventory row', () => {
  it('extras: added, removed (with its hide token), restored and a refusal', () => {
    expect(Object.keys(EXTRA_RESULTS)).toEqual(['added', 'removed', 'restored', 'refused']);
    expect(EXTRA_RESULTS.removed).toHaveProperty('hiddenAt');
    expect(EXTRA_RESULTS.restored).not.toHaveProperty('hiddenAt');
  });

  it('a move and its move home swap their days', () => {
    const { moved, movedHome } = MOVE_WORKOUT_RESULTS;
    expect(movedHome).toEqual({ ok: true, fromDay: moved.toDay, toDay: moved.fromDay });
  });

  it('a replayed row says so: `applied: false`', () => {
    expect(ROW_RESULTS.replayed).toMatchObject({ ok: true, applied: false });
  });

  it('so does a Change from an out-of-date screen', () => {
    expect(ROW_RESULTS.staleChange).toMatchObject({ ok: true, applied: false });
  });
});
