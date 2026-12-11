import { describe, expect, it } from 'vitest';

import { lastTimeWhen, noteWhen, sinceWhen } from './last-time';

describe('lastTimeWhen — the day on "Last time" (V1-24 3b-bw, plan W1)', () => {
  it('names no day when the weigh-in was the day before', () => {
    expect(lastTimeWhen('2026-11-15', '2026-11-14')).toBeNull();
  });

  it('names the weekday from two to six days back', () => {
    expect(lastTimeWhen('2026-11-15', '2026-11-13')).toBe('Fri');
    expect(lastTimeWhen('2026-11-15', '2026-11-09')).toBe('Mon');
  });

  it('names the date from a week back', () => {
    expect(lastTimeWhen('2026-11-15', '2026-11-08')).toBe('Nov 8');
    expect(lastTimeWhen('2026-11-15', '2026-01-03')).toBe('Jan 3');
  });
});

describe('noteWhen — the day in the far weigh-in note (BETA1-G1 3a, L2-2)', () => {
  it('spells the weekday out from one to six days back, the day before included', () => {
    expect(noteWhen('2026-11-15', '2026-11-14')).toBe('Saturday');
    expect(noteWhen('2026-11-15', '2026-11-09')).toBe('Monday');
  });

  it('names the date from a week back, as "Last time" does', () => {
    expect(noteWhen('2026-11-15', '2026-11-08')).toBe(lastTimeWhen('2026-11-15', '2026-11-08'));
    expect(noteWhen('2026-11-15', '2026-01-03')).toBe('Jan 3');
  });
});

describe("sinceWhen — the day in a logged weigh-in's change line (BETA1-G1 3a, L2-1)", () => {
  it('names the short weekday from one to six days back, the day before included', () => {
    expect(sinceWhen('2026-11-15', '2026-11-14')).toBe('Sat');
    expect(sinceWhen('2026-11-15', '2026-11-09')).toBe('Mon');
    // Where "Last time" names a day, the two agree.
    expect(sinceWhen('2026-11-15', '2026-11-12')).toBe(lastTimeWhen('2026-11-15', '2026-11-12'));
  });

  it('names the date from a week back, as "Last time" and the note do', () => {
    expect(sinceWhen('2026-11-15', '2026-11-08')).toBe(noteWhen('2026-11-15', '2026-11-08'));
    expect(sinceWhen('2026-11-15', '2026-01-03')).toBe('Jan 3');
  });
});
