import { describe, expect, it } from 'vitest';

import { clearingScroll, restingScroll, TAP_SLACK } from './tap-rest';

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

describe('restingScroll: the smallest scroll that rests words under a point, a field in view', () => {
  const VIEW = { top: 8, bottom: 600 };
  const FIELD = { top: 200, bottom: 244 };
  const WORDS = { top: 260, bottom: 400 };

  it('stays put when the words are there already', () => {
    expect(restingScroll(300, WORDS, FIELD, VIEW, FAR)).toBe(0);
  });

  it('brings the words down or up to the point, a slip from their ends', () => {
    expect(restingScroll(450, WORDS, FIELD, VIEW, FAR)).toBe(400 - TAP_SLACK - 450);
    expect(restingScroll(240, WORDS, FIELD, VIEW, FAR)).toBe(260 + TAP_SLACK - 240);
  });

  it('answers null rather than push the field out of view, or past the page', () => {
    expect(restingScroll(50, WORDS, FIELD, VIEW, FAR)).toBeNull();
    // Above the bar as well: the words would need the field 60px lower than it may go.
    expect(restingScroll(580, WORDS, FIELD, { top: 8, bottom: 260 }, FAR)).toBeNull();
    expect(restingScroll(450, WORDS, FIELD, VIEW, { up: 73, down: 1000 })).toBeNull();
    expect(restingScroll(450, WORDS, FIELD, VIEW, { up: 74, down: 1000 })).toBe(-74);
  });

  it('rests a field shorter than two slips by its middle', () => {
    expect(restingScroll(100, FIELD, FIELD, VIEW, FAR)).toBe(222 - 100);
  });
});
