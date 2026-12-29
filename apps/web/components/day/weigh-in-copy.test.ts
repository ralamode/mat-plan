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

/** The named weigh-ins, as a sentence names them. */
const WHATS = Object.values(WEIGH_IN_COPY.slotWhat);
const OFS = Object.values(WEIGH_IN_COPY.slotOf);
const PRE_PRACTICE = {
  slot: WEIGH_IN_COPY.slot['pre-practice'],
  of: WEIGH_IN_COPY.slotOf['pre-practice'],
  what: WEIGH_IN_COPY.slotWhat['pre-practice'],
};
/**
 * A group's own lines: its strings, its one-weight functions given `value`, and `given` for a member
 * that takes more. A member it cannot render throws, so none goes unread.
 */
const linesOf = (group: object, value: string, given: Record<string, string> = {}): string[] =>
  Object.entries(group).map(([key, line]: [string, unknown]) => {
    if (key in given) return given[key]!;
    if (typeof line === 'string') return line;
    if (typeof line === 'function' && line.length === 1) return String(line(value));
    throw new Error(`linesOf cannot render "${key}": pass it in \`given\``);
  });

/** Every line, rendered for the fixture. A new member is a type error here until it is added. */
const RENDERED: Record<keyof typeof WEIGH_IN_COPY, string[]> = {
  since: [REF_DAY, REF_WEEKDAY].map((day) =>
    WEIGH_IN_COPY.since(day, `−${w(KID.loss)}`, WEIGH_IN_COPY.less(w(KID.loss))),
  ),
  sinceOther: [WEIGH_IN_COPY.sinceOther(REF_DAY, formatValueUnit(32.2, 'kg'))],
  saidSince: ['Tuesday', 'November 17'].map((day) =>
    WEIGH_IN_COPY.saidSince(day, WEIGH_IN_COPY.less(w(KID.loss))),
  ),
  saidOther: [WEIGH_IN_COPY.saidOther('Tuesday', formatValueUnit(32.2, 'kg'))],
  more: [WEIGH_IN_COPY.more(w(KID.loss))],
  less: [WEIGH_IN_COPY.less(w(KID.loss))],
  same: [WEIGH_IN_COPY.same],
  first: [WEIGH_IN_COPY.first],
  logged: [WEIGH_IN_COPY.logged(w(KID.weight))],
  announce: [
    WEIGH_IN_COPY.announce(WEIGH_IN_COPY.logged(w(KID.weight)), [
      WEIGH_IN_COPY.saidSince('Tuesday', WEIGH_IN_COPY.less(w(KID.loss))),
    ]),
    WEIGH_IN_COPY.announce(BODYWEIGHT_COPY.announcedChanged(w(KID.weight)), [
      WEIGH_IN_COPY.saidOther('Tuesday', formatValueUnit(32.2, 'kg')),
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
  loggedAs: WHATS.map((what) => WEIGH_IN_COPY.loggedAs(what, w(KID.weight))),
  slot: Object.values(WEIGH_IN_COPY.slot),
  slotWhat: WHATS,
  slotOf: OFS,
  add: [WEIGH_IN_COPY.add],
  which: [WEIGH_IN_COPY.which],
  unadd: [WEIGH_IN_COPY.unadd],
  unaddLabel: OFS.map(WEIGH_IN_COPY.unaddLabel),
  unadded: WHATS.map(WEIGH_IN_COPY.unadded),
  logLabel: OFS.map(WEIGH_IN_COPY.logLabel),
  unitLabel: OFS.map(WEIGH_IN_COPY.unitLabel),
  blankLog: [WEIGH_IN_COPY.blankLog],
  taken: WHATS.map((what) => WEIGH_IN_COPY.taken(what, w(KID.weight))),
  slotCopy: linesOf(WEIGH_IN_COPY.slotCopy(PRE_PRACTICE.of, PRE_PRACTICE.what), w(KID.weight)),
  modeLine: [WEIGH_IN_COPY.modeLine],
  modeLink: [WEIGH_IN_COPY.modeLink],
  refDaySlot: [WEIGH_IN_COPY.refDaySlot('Tuesday’s', WEIGH_IN_COPY.slot.bedtime, w(KID.reference))],
  refSameDay: [undefined, REF_TIME].map((time) =>
    WEIGH_IN_COPY.refSameDay(PRE_PRACTICE.slot, w(KID.reference), time),
  ),
  refSameDayDefault: [undefined, REF_TIME].map((time) =>
    WEIGH_IN_COPY.refSameDayDefault(w(KID.reference), time),
  ),
  diff: [WEIGH_IN_COPY.practice, WEIGH_IN_COPY.overnight].map((line) =>
    WEIGH_IN_COPY.diff(line.name, `−${w(KID.loss)}`, line.less(w(KID.loss))),
  ),
  practice: linesOf(WEIGH_IN_COPY.practice, w(KID.loss), {
    from: WEIGH_IN_COPY.practice.from(w(KID.reference), w(KID.weight)),
  }),
  overnight: linesOf(WEIGH_IN_COPY.overnight, w(KID.loss), {
    from: WEIGH_IN_COPY.overnight.from(REF_WEEKDAY, w(KID.reference), w(KID.weight)),
  }),
  cant: [WEIGH_IN_COPY.cant(WEIGH_IN_COPY.practice.name)],
  cantMark: [WEIGH_IN_COPY.cantMark],
  cantSaid: [WEIGH_IN_COPY.cantSaid],
  cantWhy: [WEIGH_IN_COPY.cantWhy(WEIGH_IN_COPY.overnight.name, 'lb', 'kg')],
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

describe('the named weigh-ins (L12 Detailed, L13 Detailed)', () => {
  it('says which weigh-in was logged, and the default one as `logged` does', () => {
    expect(WEIGH_IN_COPY.loggedAs(PRE_PRACTICE.what, '70.5 lb')).toBe(
      'Before practice weigh-in logged: 70.5 lb',
    );
    expect(WEIGH_IN_COPY.loggedAs(WEIGH_IN_COPY.slotWhat.morning, '70.5 lb')).toBe(
      WEIGH_IN_COPY.logged('70.5 lb'),
    );
  });

  it('gives every weigh-in its own name, in each of the three places', () => {
    for (const names of [WEIGH_IN_COPY.slot, WEIGH_IN_COPY.slotWhat, WEIGH_IN_COPY.slotOf]) {
      expect(new Set(Object.values(names)).size).toBe(Object.keys(names).length);
    }
    expect(WEIGH_IN_COPY.logLabel(WEIGH_IN_COPY.slotOf.morning)).toBe(BODYWEIGHT_COPY.logLabel);
  });

  it('reads Practice and Overnight as plain differences over their two weigh-ins', () => {
    expect(RENDERED.diff).toEqual([
      'Practice: −0.4 lb (0.4 lb less after practice)',
      'Overnight: −0.4 lb (0.4 lb less in the morning)',
    ]);
    expect(WEIGH_IN_COPY.practice.more('0.4 lb')).toBe('0.4 lb more after practice');
    expect(WEIGH_IN_COPY.overnight.more('0.4 lb')).toBe('0.4 lb more in the morning');
    expect(RENDERED.practice).toContain('Before practice 70.9 lb → After practice 70.5 lb');
    expect(RENDERED.overnight).toContain('Before bed Tue 70.9 lb → Bodyweight 70.5 lb');
  });

  it('names a weigh-in’s controls and receipts as the default one’s are named', () => {
    const change = BODYWEIGHT_COPY.changeSubject;
    expect(linesOf(WEIGH_IN_COPY.slotCopy(change, BODYWEIGHT_COPY.heading), '70.5 lb')).toEqual([
      BODYWEIGHT_COPY.changeSubject,
      BODYWEIGHT_COPY.saveLabel,
      BODYWEIGHT_COPY.clearLabel,
      BODYWEIGHT_COPY.cancelLabel,
      BODYWEIGHT_COPY.clearHint,
      WEIGH_IN_COPY.blankLog,
      BODYWEIGHT_COPY.announcedLogged,
      BODYWEIGHT_COPY.announcedChanged('70.5 lb'),
      BODYWEIGHT_COPY.announcedCleared('70.5 lb'),
    ]);
  });

  it('says what is already logged, and what a far weight is measured from', () => {
    expect(WEIGH_IN_COPY.taken(PRE_PRACTICE.what, '70.5 lb')).toBe(
      'Before practice weigh-in is already logged (70.5 lb). Change that one, or pick another.',
    );
    expect(RENDERED.refDaySlot).toEqual(['Tuesday’s Before bed weigh-in, 70.9 lb']);
    expect(RENDERED.refSameDay[1]).toBe(`the Before practice weigh-in at ${REF_TIME}, 70.9 lb`);
  });

  it('names no day a past day’s page would make false', () => {
    const anyDay = (['diff', 'practice', 'overnight', 'refSameDay', 'refSameDayDefault'] as const)
      .flatMap((key) => RENDERED[key])
      .join(' ');
    expect(anyDay).not.toMatch(/today|tonight|this morning|last night/i);
  });

  it('says why two units have no difference', () => {
    expect(WEIGH_IN_COPY.cantWhy(WEIGH_IN_COPY.practice.name, 'lb', 'kg')).toBe(
      'Practice isn’t worked out across two units (lb and kg).',
    );
  });
});
