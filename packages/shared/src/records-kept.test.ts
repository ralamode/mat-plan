import { describe, expect, it } from 'vitest';

import { hiddenAtSchema } from './hide';
import { keptDaysOver, RECORDS_KEPT_DAYS } from './records-kept';
import { RECORDS_KEPT_CASES } from './records-kept-cases';

describe('how long a deleted record can be put back', () => {
  // The contract's number, pinned once: the notice, the purge and the screens all say 30.
  it('is 30 days', () => {
    expect(RECORDS_KEPT_DAYS).toBe(30);
  });

  it.each(RECORDS_KEPT_CASES)('$name', ({ hiddenAt, now, over }) => {
    expect(keptDaysOver(hiddenAt, new Date(now))).toBe(over);
  });

  it('is judged on real hide tokens, and the table holds both answers', () => {
    for (const { hiddenAt, now } of RECORDS_KEPT_CASES) {
      expect(hiddenAtSchema.safeParse(hiddenAt).success).toBe(true);
      expect(hiddenAtSchema.safeParse(now).success).toBe(true);
    }
    expect(new Set(RECORDS_KEPT_CASES.map((c) => c.over))).toEqual(new Set([true, false]));
  });
});
