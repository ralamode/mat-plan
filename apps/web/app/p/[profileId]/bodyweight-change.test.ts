import { DEFAULT_BODYWEIGHT_UNIT } from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import { formatValueUnit } from '@/lib/entries/format-value-unit';

import { WEIGH_IN_COPY } from '@/components/day/weigh-in-copy';

import { announceWeighIn, weighInChange } from './bodyweight-change';

// UNIT TIER. The change line's rounding to a tenth (L12 Simple). The rendered line, its sign and
// words, its day and the other-unit and first-weigh-in cases are the section's tests
// (bodyweight-section.test.tsx); this file pins only how a difference becomes a tenth.

const DAY = '2026-09-30';
/** The day before `DAY`, which the line names by its short weekday. */
const PRIOR_DAY = '2026-09-29';
const unit = DEFAULT_BODYWEIGHT_UNIT;

const change = (value: number, prior: number) =>
  weighInChange({ value, unit }, { value: prior, unit, day: PRIOR_DAY }, DAY);

/** The line for a difference of `tenths` tenths, built from the copy, never from the helper. */
function line(tenths: number): string {
  const amount = formatValueUnit(Math.abs(tenths) / 10, unit);
  if (tenths > 0) return WEIGH_IN_COPY.since('Tue', `+${amount}`, WEIGH_IN_COPY.more(amount));
  if (tenths < 0) return WEIGH_IN_COPY.since('Tue', `−${amount}`, WEIGH_IN_COPY.less(amount));
  return WEIGH_IN_COPY.since('Tue', amount, WEIGH_IN_COPY.same);
}

describe('weighInChange — a difference rounds to a tenth, a half away from zero', () => {
  it('a gain and a loss of the same size read alike, a half included', () => {
    // [before, after, the difference in tenths]. Each pair is mirrored below.
    for (const [before, after, tenths] of [
      [70, 70.25, 3], // a half: Math.round sent the loss to −0.2
      [70, 70.24, 2],
      [70, 70.26, 3],
      [70, 71.05, 11],
      [80.125, 80.175, 1], // a half of thousandths
      [70, 70.449, 4],
    ] as const) {
      expect(change(after, before), `${before} → ${after}`).toBe(line(tenths));
      expect(change(before, after), `${after} → ${before}`).toBe(line(-tenths));
    }
  });

  it('a true 0.05 is a tenth, whichever way, never "the same" by float error', () => {
    // 70.55 − 70.5 is 0.04999… in floating point, and 70.5 − 70.45 is 0.05000…1.
    expect(change(70.55, 70.5)).toBe(line(1));
    expect(change(70.65, 70.6)).toBe(line(1));
    expect(change(70.5, 70.55)).toBe(line(-1));
    expect(change(70.45, 70.5)).toBe(line(-1));
  });

  it('under a half of a tenth is "the same", with no sign either way', () => {
    expect(change(70.549, 70.5)).toBe(line(0));
    expect(change(70.5, 70.549)).toBe(line(0));
    expect(change(70.001, 70)).toBe(line(0));
    expect(change(70, 70.001)).toBe(line(0));
  });
});

describe('announceWeighIn — the same difference, said once (A-05)', () => {
  const DONE = 'Saved';
  const said = (value: number, prior: number) =>
    announceWeighIn(DONE, { value, unit }, { value: prior, unit, day: PRIOR_DAY }, DAY);

  it('names the day in full and gives the difference in words only', () => {
    expect(said(72, 70.5)).toBe('Saved. Since Tuesday: 1.5 lb more');
    expect(said(70.5, 72)).toBe('Saved. Since Tuesday: 1.5 lb less');
    expect(said(72, 72)).toBe('Saved. Since Tuesday: the same');
  });

  it('gives the same tenth and direction as the line on the row, halves included', () => {
    for (const [value, prior] of [
      [70.25, 70],
      [70, 70.25],
      [70.55, 70.5],
      [70.5, 70.549],
      [80.175, 80.125],
    ] as const) {
      const words = /\((.+)\)$/.exec(change(value, prior))![1]!;
      expect(said(value, prior), `${prior} → ${value}`).toBe(
        WEIGH_IN_COPY.announce(DONE, [WEIGH_IN_COPY.saidSince('Tuesday', words)]),
      );
    }
  });

  it('another unit names the earlier weigh-in as one; with none before, it is the first', () => {
    const kg = { value: 32, unit: 'kg', day: PRIOR_DAY } as const;
    expect(announceWeighIn(DONE, { value: 70.5, unit: 'lb' }, kg, DAY)).toBe(
      'Saved. Weigh-in on Tuesday: 32 kg, another unit',
    );
    expect(announceWeighIn(DONE, { value: 70.5, unit: 'lb' }, null, DAY)).toBe(
      WEIGH_IN_COPY.announce(DONE, [WEIGH_IN_COPY.first]),
    );
  });
});
