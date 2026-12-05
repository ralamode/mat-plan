import { CHILD_WEIGH_IN_EXCLUDED_WORDS, excludedWordsIn, PROFILE_KIND } from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import { formatDayShort } from '@/lib/date';
import { formatValueUnit } from '@/lib/entries/format-value-unit';

import { WEIGH_IN_COPY } from './weigh-in-copy';

/**
 * L17 (Beta 1 spec § Delta 2; chunk 0 plan, PR 9, P37): every weigh-in line, rendered for a child's
 * profile with a loss, stays a plain difference. It fails on any word from
 * `CHILD_WEIGH_IN_EXCLUDED_WORDS`, and on any figure that is a rate or an amount left to lose: a weight
 * that is not the fixture's weight, its reference or their difference, or any percentage. Chunk 3a's
 * L17 test extends this one, and G1b's lines join it.
 */

/** A child's profile that weighed in lighter than at the reference. */
const KID = {
  kind: PROFILE_KIND.kid,
  weight: 70.5,
  reference: 70.9,
  loss: 0.4,
  unit: 'lb',
} as const;

const w = (n: number) => formatValueUnit(n, KID.unit);
/** A dated reference, as the line shows it, and one earlier today with its time. */
const REF_DAY = formatDayShort('2026-11-17');
const REF_TIME = '7:05';

/** Every line, rendered for the fixture. A new member is a type error here until it is added. */
const RENDERED: Record<keyof typeof WEIGH_IN_COPY, string[]> = {
  since: [WEIGH_IN_COPY.since(REF_DAY, `−${w(KID.loss)}`, WEIGH_IN_COPY.less(w(KID.loss)))],
  sinceOther: [WEIGH_IN_COPY.sinceOther(REF_DAY, formatValueUnit(32.2, 'kg'))],
  more: [WEIGH_IN_COPY.more(w(KID.loss))],
  less: [WEIGH_IN_COPY.less(w(KID.loss))],
  same: [WEIGH_IN_COPY.same],
  first: [WEIGH_IN_COPY.first],
  checkNumber: [
    WEIGH_IN_COPY.checkNumber(
      w(KID.weight),
      w(KID.loss),
      WEIGH_IN_COPY.refDay('Tue', w(KID.reference)),
    ),
    WEIGH_IN_COPY.checkNumber(
      w(KID.weight),
      w(KID.loss),
      WEIGH_IN_COPY.refToday(w(KID.reference), REF_TIME),
    ),
  ],
  refDay: [WEIGH_IN_COPY.refDay('Tue', w(KID.reference))],
  refToday: [
    WEIGH_IN_COPY.refToday(w(KID.reference)),
    WEIGH_IN_COPY.refToday(w(KID.reference), REF_TIME),
  ],
  otherUnit: [WEIGH_IN_COPY.otherUnit('kg')],
  saveValue: [WEIGH_IN_COPY.saveValue(w(KID.weight))],
  fixNumber: [WEIGH_IN_COPY.fixNumber],
};

/** The weights a line may name: the fixture's, its reference's and their difference (and the kg one). */
const ALLOWED_FIGURES = new Set([KID.weight, KID.reference, KID.loss, 32.2]);

/** Figures a child's line may not carry: a weight that is not one of the allowed, or a percentage. */
function forbiddenFigures(line: string): string[] {
  const weights = [...line.matchAll(/(\d+(?:\.\d+)?)\s*(?:lb|kg|pounds?|kilograms?)\b/gi)]
    .filter((m) => !ALLOWED_FIGURES.has(Number(m[1])))
    .map((m) => m[0]);
  const percentages = [...line.matchAll(/\d+(?:\.\d+)?\s*%/g)].map((m) => m[0]);
  return [...weights, ...percentages];
}

describe('L17: a child’s weigh-in lines stay a plain difference', () => {
  it('the fixture is a child’s profile, with a loss', () => {
    expect(KID.kind).toBe('kid');
    expect(KID.weight).toBeLessThan(KID.reference);
  });

  for (const [key, lines] of Object.entries(RENDERED)) {
    for (const line of lines) {
      it(`${key}: "${line}" carries no excluded word and no other figure`, () => {
        expect(excludedWordsIn(line)).toEqual([]);
        expect(forbiddenFigures(line)).toEqual([]);
      });
    }
  }

  it('the list is the one the matcher reads', () => {
    for (const word of CHILD_WEIGH_IN_EXCLUDED_WORDS) {
      expect(excludedWordsIn(`x ${word} x`), word).toContain(word);
    }
  });

  // The figure clause on its own: none of these carries a listed word, so only it can fail them.
  it.each([
    ['a rate', '0.5 lb daily'],
    ['an amount left', '3 lb more to reach 80 lb'],
    ['a percentage', '1.2% lighter'],
  ])('the figure clause finds %s with no listed word: "%s"', (_, line) => {
    expect(excludedWordsIn(line)).toEqual([]);
    expect(forbiddenFigures(line)).not.toEqual([]);
  });
});

describe('the lines (L12 Simple, L13)', () => {
  it('reads as the prototype’s, the percentage dropped', () => {
    expect(RENDERED.since[0]).toBe('Since Tue, Nov 17: −0.4 lb (0.4 lb less)');
    expect(
      WEIGH_IN_COPY.checkNumber('77.9 lb', '7 lb', WEIGH_IN_COPY.refDay('Tuesday', '70.9 lb')),
    ).toBe('Check the number: 77.9 lb is 7 lb from Tuesday’s weigh-in, 70.9 lb.');
    expect(RENDERED.refToday[1]).toBe('today’s earlier weigh-in at 7:05, 70.9 lb');
  });
});
