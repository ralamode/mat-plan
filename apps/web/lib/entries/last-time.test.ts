import { describe, expect, it } from 'vitest';

import { WEIGH_IN_COPY } from '@/components/day/weigh-in-copy';

import { lastTimeWhen, noteWhen, saidWhen, sinceWhen } from './last-time';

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
    expect(lastTimeWhen('2026-11-15', '2026-03-03')).toBe('Mar 3');
  });

  it('adds the year from 300 days back, whichever calendar year it falls in', () => {
    // 299 and 300 days back, in the same year.
    expect(lastTimeWhen('2026-11-15', '2026-01-20')).toBe('Jan 20');
    expect(lastTimeWhen('2026-11-15', '2026-01-19')).toBe('Jan 19, 2026');
    // 363 days back in the same year, and 7 days back across New Year.
    expect(lastTimeWhen('2026-12-31', '2026-01-02')).toBe('Jan 2, 2026');
    expect(lastTimeWhen('2027-01-04', '2026-12-28')).toBe('Dec 28');
    // Over a year back, where the date alone read as recent.
    expect(lastTimeWhen('2026-12-10', '2025-11-03')).toBe('Nov 3, 2025');
  });
});

describe('noteWhen — the day in the far weigh-in note (BETA1-G1 3a, L2-2)', () => {
  it('spells the weekday out from one to six days back, the day before included', () => {
    expect(noteWhen('2026-11-15', '2026-11-14')).toBe('Saturday’s');
    expect(noteWhen('2026-11-15', '2026-11-09')).toBe('Monday’s');
  });

  it('names the date from a week back, as "Last time" does', () => {
    expect(noteWhen('2026-11-15', '2026-11-08')).toBe('Nov 8’s');
    expect(noteWhen('2026-11-15', '2026-01-20')).toBe('Jan 20’s');
  });

  it('drops the possessive once the date carries its year', () => {
    expect(noteWhen('2026-11-15', '2026-01-19')).toBe('the Jan 19, 2026');
    expect(WEIGH_IN_COPY.refDay(noteWhen('2026-12-10', '2025-11-03'), '70.9 lb')).toBe(
      'the Nov 3, 2025 weigh-in, 70.9 lb',
    );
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
    expect(sinceWhen('2026-11-15', '2026-11-08')).toBe('Nov 8');
    expect(sinceWhen('2026-11-15', '2026-01-20')).toBe('Jan 20');
    expect(sinceWhen('2026-12-10', '2025-11-03')).toBe('Nov 3, 2025');
  });
});

describe("saidWhen — the day in the weigh-in's announcement, spelled out", () => {
  it('names the whole weekday from one to six days back', () => {
    expect(saidWhen('2026-11-15', '2026-11-14')).toBe('Saturday');
    expect(saidWhen('2026-11-15', '2026-11-09')).toBe('Monday');
  });

  it('names the whole month from a week back, with the year when the line on screen has it', () => {
    expect(saidWhen('2026-11-15', '2026-11-08')).toBe('November 8');
    expect(saidWhen('2026-11-15', '2026-01-20')).toBe('January 20');
    expect(saidWhen('2026-12-10', '2025-11-03')).toBe('November 3, 2025');
  });
});
