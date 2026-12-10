import { describe, expect, it } from 'vitest';

import {
  LOOK_AHEAD_DAYS,
  MAX_MOVED_ONTO_DAY,
  MISSED_MOVE_WINDOW_DAYS,
  MOVE_AHEAD_DAYS,
  MOVE_REASON,
  MOVE_REASON_LABELS,
  MOVE_REASONS,
} from './schedule';

/**
 * The move's limits and reasons (Beta 1 spec K6, K14; chunk 0 plan, PR 5, P22), each pinned once,
 * by literal, beside its value. A change to one is a decision, so a test says so.
 */
describe('a move’s limits (K6, K14)', () => {
  it('looks six days ahead: the rest of the coming week (maintainer, 2026-11-17)', () => {
    expect(LOOK_AHEAD_DAYS).toBe(6);
  });

  it('moves a workout no further ahead than the day page opens', () => {
    // ⚠️ This cannot tell `= LOOK_AHEAD_DAYS` from a second `6`: both are the number 6. The source
    // line holds the two together (plan P22); this pins the value a move is checked against.
    expect(MOVE_AHEAD_DAYS).toBe(6);
  });

  it('lets a missed workout move for seven days, and puts at most two moved workouts on a day', () => {
    expect(MISSED_MOVE_WINDOW_DAYS).toBe(7);
    expect(MAX_MOVED_ONTO_DAY).toBe(2);
  });

  it('names five reasons, in the sheet’s order, each with a named member', () => {
    expect(MOVE_REASONS).toEqual(['rest', 'competition', 'travel', 'family', 'other']);
    expect(Object.values(MOVE_REASON)).toEqual([...MOVE_REASONS]);
  });

  it('labels each reason once, in words a person reads', () => {
    expect(MOVE_REASON_LABELS).toEqual({
      rest: 'Rest',
      competition: 'Competition',
      travel: 'Travel',
      family: 'Family',
      other: 'Other',
    });
    expect(Object.keys(MOVE_REASON_LABELS)).toEqual([...MOVE_REASONS]);
  });
});
