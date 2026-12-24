import { CHILD_WEIGH_IN_EXCLUDED_WORDS, excludedWordsIn, PROFILE_KIND } from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import { BODYWEIGHT_COPY } from '@/lib/constants';
import { formatDayShort, minutesToClock } from '@/lib/date';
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
/**
 * The references: a weekday, as `lastTimeWhen` gives it; a dated one (P37's `formatDayShort` fixture,
 * so a date's digits are shown not to count as a figure); and one earlier today, with its time.
 */
const REF_WEEKDAY = 'Tue';
const REF_DAY = formatDayShort('2026-11-17');
const REF_TIME = minutesToClock(7 * 60 + 5);

/** Every line, rendered for the fixture. A new member is a type error here until it is added. */
const RENDERED: Record<keyof typeof WEIGH_IN_COPY, string[]> = {
  since: [REF_DAY, REF_WEEKDAY].map((day) =>
    WEIGH_IN_COPY.since(day, `−${w(KID.loss)}`, WEIGH_IN_COPY.less(w(KID.loss))),
  ),
  sinceOther: [WEIGH_IN_COPY.sinceOther(REF_DAY, formatValueUnit(32.2, 'kg'))],
  more: [WEIGH_IN_COPY.more(w(KID.loss))],
  less: [WEIGH_IN_COPY.less(w(KID.loss))],
  same: [WEIGH_IN_COPY.same],
  first: [WEIGH_IN_COPY.first],
  logged: [WEIGH_IN_COPY.logged(w(KID.weight))],
  announce: [
    WEIGH_IN_COPY.announce(WEIGH_IN_COPY.logged(w(KID.weight)), [
      WEIGH_IN_COPY.since(REF_WEEKDAY, `−${w(KID.loss)}`, WEIGH_IN_COPY.less(w(KID.loss))),
    ]),
    WEIGH_IN_COPY.announce(BODYWEIGHT_COPY.announcedChanged(w(KID.weight)), [
      WEIGH_IN_COPY.sinceOther(REF_DAY, formatValueUnit(32.2, 'kg')),
    ]),
    WEIGH_IN_COPY.announce(BODYWEIGHT_COPY.announcedLogged, [WEIGH_IN_COPY.first]),
  ],
  checkNumber: [
    WEIGH_IN_COPY.checkNumber(
      w(KID.weight),
      w(KID.loss),
      WEIGH_IN_COPY.refDay('Tuesday’s', w(KID.reference)),
    ),
    WEIGH_IN_COPY.checkNumber(
      w(KID.weight),
      w(KID.loss),
      WEIGH_IN_COPY.refToday(w(KID.reference), REF_TIME),
    ),
  ],
  refDay: [WEIGH_IN_COPY.refDay('Tuesday’s', w(KID.reference))],
  refToday: [
    WEIGH_IN_COPY.refToday(w(KID.reference)),
    WEIGH_IN_COPY.refToday(w(KID.reference), REF_TIME),
  ],
  otherUnit: [WEIGH_IN_COPY.otherUnit('kg')],
  saveValue: [WEIGH_IN_COPY.saveValue(w(KID.weight))],
  fixNumber: [WEIGH_IN_COPY.fixNumber],
};

/** The weights a line may name: the fixture's, its reference's and their difference (and the kg one). */
const ALLOWED_FIGURES = new Set([
  `${KID.weight} lb`,
  `${KID.reference} lb`,
  `${KID.loss} lb`,
  '32.2 kg',
]);

/** A weight's unit as one spelling: `lbs` and `pounds` are `lb`, `kgs` and `kilograms` are `kg`. */
const unitOf = (u: string) =>
  /^(lbs?|pounds?)$/i.test(u) ? 'lb' : /^(kgs?|kilograms?)$/i.test(u) ? 'kg' : 'oz';

/**
 * Figures a child's line may not carry: a weight that is not one of the allowed, or a percentage.
 * ⚠️ A number written in words ("two pounds") or as a fraction ("½ lb") is not read: the lines
 * take their weights from `formatValueUnit`, which writes digits.
 */
function forbiddenFigures(line: string): string[] {
  const weights = [
    ...line.matchAll(/(\d[\d,]*(?:\.\d+)?)[\s-]*(lbs?|kgs?|pounds?|kilograms?|oz|ounces?)\b/gi),
  ]
    .filter((m) => !ALLOWED_FIGURES.has(`${Number(m[1]!.replace(/,/g, ''))} ${unitOf(m[2]!)}`))
    .map((m) => m[0]);
  const percentages = [...line.matchAll(/\d+(?:\.\d+)?\s*(?:%|percent\b)/gi)].map((m) => m[0]);
  return [...weights, ...percentages];
}

describe('L17: a child’s weigh-in lines stay a plain difference', () => {
  it('the fixture is a child’s profile, with a loss', () => {
    expect(KID.kind).toBe('kid');
    expect(KID.weight).toBeLessThan(KID.reference);
    expect(KID.loss).toBeCloseTo(KID.reference - KID.weight);
  });

  it('renders at least one line for every member', () => {
    expect(Object.keys(RENDERED).sort()).toEqual(Object.keys(WEIGH_IN_COPY).sort());
    for (const [key, lines] of Object.entries(RENDERED))
      expect(lines.length, key).toBeGreaterThan(0);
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
    ['a rate', '0.5 lb over the weekend'],
    ['a hyphenated amount', 'a 3-lb cushion by Friday'],
    ['ounces', '8 oz lighter by Friday'],
    ['a thousands comma', '1,000 lb'],
    ['an amount left', '3 lb more until 80 lb'],
    ['an amount left, in plural units', '2 lbs more until 80 lbs'],
    ['the fixture’s weight in the other unit', '70.5 kg'],
    ['a percentage', '1.2% lighter'],
    ['a percentage in words', '1.2 percent lighter'],
  ])('the figure clause finds %s with no listed word: "%s"', (_, line) => {
    expect(excludedWordsIn(line)).toEqual([]);
    expect(forbiddenFigures(line)).not.toEqual([]);
  });

  // A rate that uses only the allowed difference: the figure clause passes it, so the words must not.
  it.each([
    '0.4 lb less each day',
    '0.4 lb daily',
    '0.4 lb weekly',
    '0.4 lb/day',
    '0.4 lb per wk',
    '0.4 lb per practice',
    '0.4 lb monthly',
    '0.4 lb less between practices',
    '0.4 lb more to reach 70.5 lb',
  ])('the word list finds a rate on the allowed difference: "%s"', (line) => {
    expect(forbiddenFigures(line)).toEqual([]);
    expect(excludedWordsIn(line)).not.toEqual([]);
  });
});

describe('the lines (L12 Simple, L13)', () => {
  it('reads as the prototype’s, the percentage dropped', () => {
    expect(RENDERED.since[1]).toBe('Since Tue: −0.4 lb (0.4 lb less)');
    expect(
      WEIGH_IN_COPY.checkNumber('77.9 lb', '7 lb', WEIGH_IN_COPY.refDay('Tuesday’s', '70.9 lb')),
    ).toBe('Check the number: 77.9 lb is 7 lb from Tuesday’s weigh-in, 70.9 lb.');
    expect(RENDERED.refToday[1]).toBe(`today’s earlier weigh-in at ${REF_TIME}, 70.9 lb`);
  });
});

describe('the announcement (A-05, the prototype’s bw.logged and bw.announce)', () => {
  const done = WEIGH_IN_COPY.logged('70.5 lb');
  const since = RENDERED.since[1]!;

  it('names the weight that was logged', () => {
    expect(done).toBe(`${BODYWEIGHT_COPY.announcedLogged}: 70.5 lb`);
  });

  it('puts the change line after what the ✓ did', () => {
    expect(WEIGH_IN_COPY.announce(done, [since])).toBe(`${done}. Since Tue: −0.4 lb (0.4 lb less)`);
  });

  it('joins two lines the way the prototype does', () => {
    expect(WEIGH_IN_COPY.announce(done, [since, WEIGH_IN_COPY.first])).toBe(
      `${done}. ${since}. First weigh-in`,
    );
  });

  it('is what the ✓ did alone when there is no line, or only empty ones', () => {
    expect(WEIGH_IN_COPY.announce(done, [])).toBe(done);
    expect(WEIGH_IN_COPY.announce(done, ['', null, undefined])).toBe(done);
    expect(WEIGH_IN_COPY.announce(done, [null, since, ''])).toBe(`${done}. ${since}`);
  });

  it('gives a done that already ends in a full stop no second one', () => {
    const cleared = BODYWEIGHT_COPY.announcedCleared('70.5 lb');
    expect(cleared.endsWith('.')).toBe(true);
    expect(WEIGH_IN_COPY.announce(cleared, [since])).toBe(`${cleared} ${since}`);
  });
});
