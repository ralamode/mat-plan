import { describe, expect, it } from 'vitest';

import { athletePath } from '@/lib/constants';

import { dayHref } from './day-href';

const PROFILE = '01982b00-0000-7000-8000-000000000001';
const TODAY = '2026-11-30';

describe('dayHref', () => {
  it('gives today the bare path, so a page left open past midnight links to the new today', () => {
    expect(dayHref(PROFILE, TODAY, TODAY)).toBe(athletePath(PROFILE));
  });

  it('names any other day in the address, past or future', () => {
    expect(dayHref(PROFILE, '2026-11-29', TODAY)).toBe(`${athletePath(PROFILE)}?d=2026-11-29`);
    expect(dayHref(PROFILE, '2026-12-01', TODAY)).toBe(`${athletePath(PROFILE)}?d=2026-12-01`);
  });

  it('adds nothing else and checks nothing: the day goes in as it was given', () => {
    // Callers pass real days: the viewed day, a day counted from it, or a stored move's. The day
    // nav's old inline rule did the same with an odd value, so sharing this one changed no address.
    expect(dayHref(PROFILE, '', TODAY)).toBe(`${athletePath(PROFILE)}?d=`);
    expect(dayHref(PROFILE, 'a&b=c', TODAY)).toBe(`${athletePath(PROFILE)}?d=a&b=c`);
  });
});
