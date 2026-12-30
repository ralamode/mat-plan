import { describe, expect, it } from 'vitest';

import { addDays } from '../day';
import { isoDayDiff } from '../iso-day-diff';
import { MOVE_AHEAD_DAYS } from '../program/schedule';
import { FORGOTTEN_WORK_DAYS, settlesOn } from './settles-on';
import { FINAL_AFTER_DAYS } from './words';

const DAY = '2026-11-09';
const pulled = (days: number, started = false) => ({ firstDueDay: addDays(DAY, days), started });

describe('settlesOn', () => {
  it.each([
    ['nothing on the day', [], '2026-11-17'],
    ['a workout first due that day', [pulled(0)], '2026-11-17'],
    ['one moved here from an earlier day', [pulled(-5)], '2026-11-17'],
    ['one pulled forward six days, not started (ST21)', [pulled(6)], '2026-11-23'],
    ['the same one, started there (ST21)', [pulled(6, true)], '2026-11-17'],
    ['two pulled forward: the later holds it', [pulled(4), pulled(2)], '2026-11-21'],
    ['the later one started, the other not', [pulled(4, true), pulled(2)], '2026-11-19'],
  ])('%s', (_name, sat, expected) => {
    expect(settlesOn(DAY, sat)).toBe(expected);
  });

  it('crosses a month, a year and a leap day', () => {
    expect(settlesOn('2026-12-28', [])).toBe('2027-01-05');
    expect(settlesOn('2028-02-24', [])).toBe('2028-03-03');
  });

  it('stays inside the days the calendar accepts, however far a move reaches', () => {
    for (let ahead = -MOVE_AHEAD_DAYS; ahead <= MOVE_AHEAD_DAYS; ahead++) {
      const after = isoDayDiff(settlesOn(DAY, [pulled(ahead)]), DAY);
      expect(after).toBeGreaterThanOrEqual(FINAL_AFTER_DAYS.min);
      expect(after).toBeLessThanOrEqual(FINAL_AFTER_DAYS.max);
    }
  });

  it('pins how long forgotten work can be added (D9)', () => {
    expect(FORGOTTEN_WORK_DAYS).toBe(7);
  });
});
