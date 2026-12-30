// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  CLEAR_DAY_COPY,
  CLOSED_DAY_NOTICE,
  MISSED_ON_TODAY_NOTICE,
  NOTICE_CLASS,
} from '@/lib/constants';

import { ClosedDayNotice, missedMovesFromToday } from './closed-day-notice';

afterEach(cleanup);

describe('ClosedDayNotice', () => {
  it('says the past day is locked, and nothing more when the day was not cleared', () => {
    const { container } = render(<ClosedDayNotice clearedLine={null} />);
    expect(screen.getByText(CLOSED_DAY_NOTICE)).toBeTruthy();
    expect(container.querySelectorAll('p')).toHaveLength(1);
    // In the page's notice box, as the archived and coming-up notices are.
    expect(container.firstElementChild!.className).toContain(NOTICE_CLASS);
  });

  it('adds the cleared line after it', () => {
    const cleared = CLEAR_DAY_COPY.closedCleared(3);
    const { container } = render(<ClosedDayNotice clearedLine={cleared} />);
    const lines = [...container.querySelectorAll('p')].map((p) => p.textContent);
    expect(lines).toEqual([CLOSED_DAY_NOTICE, cleared]);
  });

  it('says where a missed workout can be moved from, only when the page says it still can', () => {
    const { rerender } = render(<ClosedDayNotice clearedLine={null} />);
    expect(screen.queryByText(MISSED_ON_TODAY_NOTICE)).toBeNull();
    rerender(<ClosedDayNotice clearedLine={null} missedOnToday />);
    expect(screen.getByText(MISSED_ON_TODAY_NOTICE)).toBeTruthy();
  });
});

describe('missedMovesFromToday', () => {
  const plan = (day: string, orders: (number | null)[]) => ({
    today: '2026-11-14',
    day,
    programs: orders.map((order, i) => ({ programPublicId: `p${i}`, name: `P${i}`, order })),
  });

  it('while the day is in the window and had a program the athlete is still on', () => {
    expect(missedMovesFromToday(plan('2026-11-12', [0]))).toBe(true);
    expect(missedMovesFromToday(plan('2026-11-07', [null, 0]))).toBe(true);
    expect(missedMovesFromToday(plan('2026-11-06', [0]))).toBe(false);
    expect(missedMovesFromToday(plan('2026-11-12', [null]))).toBe(false);
    expect(missedMovesFromToday(plan('2026-11-12', []))).toBe(false);
  });
});
