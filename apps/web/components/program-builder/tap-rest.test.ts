import { describe, expect, it } from 'vitest';

import { clearingScroll, TAP_SLACK } from './tap-rest';

const FAR = { up: 1000, down: 1000 };

describe('clearingScroll: the smallest scroll that takes every control from under a point', () => {
  it('stays put when nothing is near the point', () => {
    expect(clearingScroll(300, [{ top: 400, bottom: 444 }], FAR)).toBe(0);
    expect(clearingScroll(300, [], FAR)).toBe(0);
  });

  it('takes the shorter way round a control', () => {
    // 280–324 round 300: down by 324 − 300 + 24, up by 300 + 24 − 280.
    expect(clearingScroll(300, [{ top: 280, bottom: 324 }], FAR)).toBe(280 - 300 - TAP_SLACK);
    expect(clearingScroll(300, [{ top: 270, bottom: 314 }], FAR)).toBe(314 - 300 + TAP_SLACK);
  });

  it('goes the other way when the page ends first', () => {
    const span = [{ top: 280, bottom: 324 }];
    expect(clearingScroll(300, span, { up: 10, down: 1000 })).toBe(324 - 300 + TAP_SLACK);
    expect(clearingScroll(300, span, { up: 10, down: 10 })).toBeNull();
  });

  it('never clears one control by bringing another under the point', () => {
    const spans = [
      { top: 280, bottom: 324 },
      { top: 230, bottom: 274 },
    ];
    const by = clearingScroll(300, spans, FAR)!;
    expect(by).toBe(324 - 300 + TAP_SLACK);
  });
});
