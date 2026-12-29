import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { CALLER_WORD, OWNER_ACTIONS, RECENT_SIGN_IN_ACTIONS } from '../caller-words';
import { addDays } from '../day';
import { clearDayResultSchema, restoreClearResultSchema } from '../clear-day-shapes';
import { practiceAmendResultSchema } from '../practice-shapes';
import { rowResultSchema } from '../program';
import * as programFixtures from '../program/fixtures';
import * as pendingFixtures from '../program/fixtures/pending';
import * as results from '../program/fixtures/results';
import { MOVE_REASONS } from '../program/schedule';
import { extraResultSchema } from '../program/writes';
import { carriedKeys } from '../result-of';
import { RENAME_HOUSEHOLD_REFUSALS } from '../setup-shapes';
import { CONTRACT_SCHEMAS, EXAMPLE } from '../test-support/contract-schemas';
import {
  schemaNodesWhere,
  schemaPropertiesNamed,
  schemaPropertyNames,
  valueKeys,
} from '../test-support/deep-keys';
import { dayFactsSchema } from './facts';
import * as fixtures from './fixtures';
import * as shapes from './shapes';
import {
  BECAUSE_OUTCOME,
  DAY_BECAUSE,
  DAY_BECAUSES,
  DAY_OUTCOMES,
  EXCUSAL_MAX_DAYS,
  EXCUSAL_START_AHEAD_DAYS,
} from './words';

const jsonOf = (schema: z.ZodType) => z.toJSONSchema(schema, { io: 'input' });
const parses = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;
const { profile, clientId, day } = EXAMPLE;
const excusal = {
  clientId,
  profilePublicId: profile,
  fromDay: day,
  toDay: day,
  excusalReason: 'rest',
};

describe('the words', () => {
  it('has the verdict table’s ten lines in order, each with its outcome', () => {
    expect(Object.entries(BECAUSE_OUTCOME)).toEqual([
      ['not_tracked', 'untracked'],
      ['still_open', 'pending'],
      ['all_done', 'earned'],
      ['activity', 'earned'],
      ['excused', 'excused'],
      ['work_left', 'missed'],
      ['safety_withdrawal', 'neutral'],
      ['moved_away', 'neutral'],
      ['rest', 'neutral'],
      ['nothing_done', 'missed'],
    ]);
    expect(Object.keys(DAY_BECAUSE)).toEqual(DAY_BECAUSES);
    expect(new Set(Object.values(BECAUSE_OUTCOME))).toEqual(new Set(DAY_OUTCOMES));
    expect([EXCUSAL_MAX_DAYS, EXCUSAL_START_AHEAD_DAYS]).toEqual([31, 31]);
  });
});

const BY_FIXTURE: Array<[string, z.ZodType, unknown]> = [
  ['streakForOwner', shapes.streakForSchema, fixtures.streakForOwner],
  ['streakForMember', shapes.streakForSchema, fixtures.streakForMember],
  ['streakNeedsZone', shapes.streakForSchema, fixtures.streakNeedsZone],
  ['streakStartsTomorrow', shapes.streakForSchema, fixtures.streakStartsTomorrow],
  ['streakCalendarOwner', shapes.streakCalendarSchema, fixtures.streakCalendarOwner],
  ['streakCalendarMember', shapes.streakCalendarSchema, fixtures.streakCalendarMember],
  ['streakCalendarHidden', shapes.streakCalendarSchema, fixtures.streakCalendarHidden],
  ['streakSettingsOwner', shapes.streakSettingsSchema, fixtures.streakSettingsOwner],
  ['streakSettingsMember', shapes.streakSettingsSchema, fixtures.streakSettingsMember],
  ['excusalsOfOne', shapes.excusalsOfSchema, fixtures.excusalsOfOne],
  ['dayFactsWorkLeft', dayFactsSchema, fixtures.dayFactsWorkLeft],
  ['dayFactsPracticeStandingIn', dayFactsSchema, fixtures.dayFactsPracticeStandingIn],
  ...(
    [
      ['SET_TRAINING_ZONE_RESULTS', shapes.setTrainingZoneResultSchema],
      ['SET_STREAK_POLICY_RESULTS', shapes.setStreakPolicyResultSchema],
      ['SET_HIDE_COUNTERS_RESULTS', shapes.setHideCountersResultSchema],
      ['EXCUSE_DAYS_RESULTS', shapes.excuseDaysResultSchema],
      ['CHANGE_EXCUSAL_RESULTS', shapes.changeExcusalResultSchema],
      ['REVOKE_EXCUSAL_RESULTS', shapes.revokeExcusalResultSchema],
    ] as const
  ).flatMap(([group, schema]) =>
    Object.entries(fixtures[group]).map(([name, value]): [string, z.ZodType, unknown] => [
      `${group}.${name}`,
      schema,
      value,
    ]),
  ),
];

describe('the fixtures', () => {
  it.each(BY_FIXTURE)('%s parses to itself, and is frozen', (_name, schema, value) => {
    expect(schema.parse(value)).toEqual(value);
    expect(Object.isFrozen(value)).toBe(true);
  });

  it('has every export in the table above', () => {
    const named = new Set(BY_FIXTURE.map(([name]) => name.split('.')[0]));
    expect([...named].sort()).toEqual(Object.keys(fixtures).sort());
  });
});

describe('a day’s verdict', () => {
  const earned = { outcome: 'earned', finality: 'settled', because: 'all_done' };
  const open = { outcome: 'pending', finality: 'open', because: 'still_open' };

  it('takes each reason with its own outcome only', () => {
    for (const because of DAY_BECAUSES) {
      for (const outcome of DAY_OUTCOMES) {
        const finality = outcome === 'pending' ? 'open' : 'provisional';
        expect(
          parses(shapes.dayVerdictSchema, { outcome, finality, because }),
          `${because} ${outcome}`,
        ).toBe(BECAUSE_OUTCOME[because] === outcome);
      }
    }
  });

  it('is pending exactly while open, and only then has a "so far"', () => {
    expect(parses(shapes.dayVerdictSchema, { ...open, finality: 'provisional' })).toBe(false);
    expect(parses(shapes.dayVerdictSchema, { ...earned, finality: 'open' })).toBe(false);
    expect(parses(shapes.dayVerdictSchema, { ...open, soFar: 'earned' })).toBe(true);
    expect(parses(shapes.dayVerdictSchema, { ...earned, soFar: 'earned' })).toBe(false);
    expect(parses(shapes.dayVerdictSchema, { ...open, soFar: 'pending' })).toBe(false);
  });
});

describe('streakFor', () => {
  const [first] = fixtures.streakForOwner.athletes;
  if (first?.streak.state !== 'tracked') throw new Error('the first athlete has a number');
  const tracked = first.streak;
  const read = (streak: object) =>
    parses(shapes.athleteStreakSchema, { profilePublicId: profile, streak });

  it('🔴 never says today is missed (vector 27)', () => {
    expect(read({ ...tracked, today: 'missed' })).toBe(false);
    expect(read({ ...tracked, today: null })).toBe(true);
    // Yesterday can.
    expect(read({ ...tracked, shown: 4, yesterday: { soFar: 'missed', workLeft: true } })).toBe(
      true,
    );
  });

  it('never shows less than the closed days, more than two above them, or more than the longest', () => {
    expect(read({ ...tracked, current: 4, shown: 3 })).toBe(false);
    expect(read({ ...tracked, current: 4, shown: 7 })).toBe(false);
    expect(read({ ...tracked, longest: 5 })).toBe(false);
  });

  it('🔴 drops every number a producer sends with hidden counters', () => {
    const { state: _, ...numbers } = tracked;
    const parsed = shapes.athleteStreakSchema.parse({
      profilePublicId: profile,
      streak: { state: 'hidden', ...numbers },
    });
    expect(parsed.streak).toEqual({ state: 'hidden' });
  });
});

describe('streakCalendar', () => {
  const month = fixtures.streakCalendarOwner;

  it('🔴 has no outcome on any day while counters are hidden, and one on each otherwise', () => {
    expect(parses(shapes.streakCalendarSchema, { ...month, countersHidden: true })).toBe(false);
    const { days } = fixtures.streakCalendarHidden;
    expect(parses(shapes.streakCalendarSchema, { ...month, days })).toBe(false);
    // The premise: the moves are still there, so the hidden form is not just an empty month.
    expect(days.some((d) => d.moves.length > 0)).toBe(true);
  });

  it('takes the month’s own days, each once, in order', () => {
    const days = [...month.days];
    expect(parses(shapes.streakCalendarSchema, { ...month, month: '2026-10' })).toBe(false);
    expect(parses(shapes.streakCalendarSchema, { ...month, days: [...days].reverse() })).toBe(
      false,
    );
    expect(parses(shapes.streakCalendarSchema, { ...month, days: [days[0], days[0]] })).toBe(false);
  });
});

describe('the writes', () => {
  it('takes an excusal of 1 to 31 days that runs forward', () => {
    const until = (n: number) =>
      parses(shapes.excuseDaysSchema, { ...excusal, toDay: addDays(day, n) });
    expect([-1, 0, 30, 31].map(until)).toEqual([false, true, true, false]);
    const { profilePublicId: _, ...rest } = excusal;
    const change = { ...rest, excusalPublicId: profile };
    expect(parses(shapes.changeExcusalSchema, change)).toBe(true);
    expect(parses(shapes.changeExcusalSchema, { ...change, toDay: addDays(day, 31) })).toBe(false);
  });

  it('takes the five reasons and no free text (ST12)', () => {
    for (const excusalReason of MOVE_REASONS) {
      expect(parses(shapes.excuseDaysSchema, { ...excusal, excusalReason })).toBe(true);
    }
    expect(parses(shapes.excuseDaysSchema, { ...excusal, excusalReason: 'a cold' })).toBe(false);
    expect(parses(shapes.excuseDaysSchema, { ...excusal, note: 'a cold' })).toBe(false);
  });

  it('🔴 refuses an athlete’s id on the group’s time zone', () => {
    const zone = { clientId, zone: 'America/New_York' };
    expect(parses(shapes.setTrainingZoneSchema, zone)).toBe(true);
    expect(parses(shapes.setTrainingZoneSchema, { ...zone, profilePublicId: profile })).toBe(false);
    expect(parses(shapes.setTrainingZoneSchema, { clientId, zone: 'a zone' })).toBe(false);
  });

  it('🔴 brings only days and an id with a refusal, never a reason', () => {
    expect(carriedKeys(shapes.EXCUSAL_CARRIES)).toEqual({
      settled: ['firstAllowedDay'],
      overlaps: ['excusalPublicId', 'fromDay', 'toDay'],
    });
    const sent = { ...fixtures.EXCUSE_DAYS_RESULTS.overlaps, excusalReason: 'rest' };
    expect(shapes.excuseDaysResultSchema.parse(sent)).toEqual(
      fixtures.EXCUSE_DAYS_RESULTS.overlaps,
    );
    // Revoking cannot meet another excusal.
    expect(parses(shapes.revokeExcusalResultSchema, fixtures.EXCUSE_DAYS_RESULTS.overlaps)).toBe(
      false,
    );
  });

  it('lets each owner action say `not_owner`, and each recent-sign-in action `confirm_again`', () => {
    const resultOfAction = (action: string) => {
      const entry = CONTRACT_SCHEMAS.find(({ name }) => name === `${action}ResultSchema`);
      if (!entry) throw new Error(`${action} has no registered result`);
      return entry.schema;
    };
    const { not_owner, confirm_again } = CALLER_WORD;
    for (const action of OWNER_ACTIONS) {
      expect(parses(resultOfAction(action), { ok: false, reason: not_owner }), action).toBe(true);
    }
    for (const action of RECENT_SIGN_IN_ACTIONS) {
      expect(parses(resultOfAction(action), { ok: false, reason: confirm_again }), action).toBe(
        true,
      );
    }
    // Any adult may hide the counters, so neither word is its answer.
    for (const reason of [not_owner, confirm_again]) {
      expect(parses(shapes.setHideCountersResultSchema, { ok: false, reason })).toBe(false);
    }
    expect(RENAME_HOUSEHOLD_REFUSALS).toContain(not_owner);
  });
});

describe('dayFinal, on every save that can reach a final day (ST8)', () => {
  it.each([
    ['a row', rowResultSchema, results.ROW_RESULTS.replayed],
    ['an extra', extraResultSchema, results.EXTRA_RESULTS.added],
    ['a practice', practiceAmendResultSchema, { ok: true }],
    ['a clear', clearDayResultSchema, { ok: true, count: 1 }],
    ['a clear’s undo', restoreClearResultSchema, { ok: true, restored: 1, keptHidden: 0 }],
  ] as Array<[string, z.ZodType, object]>)('%s: true or absent', (_name, schema, saved) => {
    expect(schema.parse(saved)).not.toHaveProperty('dayFinal');
    expect(schema.parse({ ...saved, dayFinal: true })).toHaveProperty('dayFinal', true);
    expect(parses(schema, { ...saved, dayFinal: false })).toBe(false);
  });
});

/**
 * **Private values have one place** (plan § PRs 4, 8, 9 and 10). A walk over every registered schema,
 * so a shape added later is held with no edit here. It proves the name only: ST14's and LG7's
 * database proofs hold the value.
 */
describe('a private value has one place', () => {
  /** Who may name an excusal's reason: the two writes that take it, and the owner's own read. */
  const REASON_HOLDERS = ['changeExcusalSchema', 'excusalsOfSchema', 'excuseDaysSchema'];
  /** Who has a move's reason, or is that list of words: on `main` before this. */
  const MOVE_HOLDERS = [
    'dayPlanSchema',
    'moveReasonSchema',
    'moveWorkoutSchema',
    'occurrenceSchema',
    'occurrencesSchema',
    'programViewSchema',
    'tolerantDayPlanSchema',
  ];
  /** A sign-in's id, under any name it has had or the provider gives it. */
  const LOGIN_KEYS = ['authUserId', 'clerkId', 'clerkUserId', 'loginId', 'sessionId', 'userId'];
  const CLIENT_KEYS = ['saveClientId', 'sessionClientId'];
  const isTheFive = (node: Record<string, unknown>) =>
    Array.isArray(node.enum) && MOVE_REASONS.every((r) => (node.enum as unknown[]).includes(r));

  it('🔴 names an excusal’s reason in its three holders and nowhere else', () => {
    const holders = CONTRACT_SCHEMAS.filter(({ schema }) =>
      schemaPropertyNames(jsonOf(schema)).has('excusalReason'),
    );
    expect(holders.map(({ name }) => name).sort()).toEqual(REASON_HOLDERS);
  });

  it('🔴 types nothing else as the five reasons, whatever its key', () => {
    const typed = CONTRACT_SCHEMAS.filter(
      ({ schema }) => schemaNodesWhere(jsonOf(schema), isTheFive).length > 0,
    ).map(({ name }) => name);
    expect(typed.sort()).toEqual([...REASON_HOLDERS, ...MOVE_HOLDERS].sort());
    // The control: a reason under another key is found, inside a nullable.
    const leak = z.object({ days: z.array(z.object({ why: z.enum(MOVE_REASONS).nullable() })) });
    expect(schemaNodesWhere(jsonOf(leak), isTheFive)).toHaveLength(1);
  });

  it('names no sign-in id anywhere, and no save’s id in what is sent back', () => {
    for (const { name, schema, class: schemaClass } of CONTRACT_SCHEMAS) {
      const keys = schemaPropertyNames(jsonOf(schema));
      const banned = schemaClass === 'input' ? LOGIN_KEYS : [...LOGIN_KEYS, ...CLIENT_KEYS];
      expect(
        banned.filter((key) => keys.has(key)),
        name,
      ).toEqual([]);
    }
  });

  it('holds no sign-in provider’s id in any fixture’s values', () => {
    // `user_2abc…`: the provider's prefix, then a long run of letters and digits.
    const PROVIDER_ID = /\b(?:user|sess|org|orgmem|orginv|inv|idn|client|sia|sua)_[A-Za-z0-9]{12,}/;
    const all = JSON.stringify([fixtures, programFixtures, pendingFixtures, results]);
    expect(all.length).toBeGreaterThan(100_000);
    expect(all).not.toMatch(PROVIDER_ID);
    expect(`"user_${'2abcDEF'.repeat(3)}"`).toMatch(PROVIDER_ID);
  });

  it('gives a member the calendar without a reason, or a sign one exists beyond "excused"', () => {
    expect(valueKeys(fixtures.streakCalendarMember).has('excusalReason')).toBe(false);
    expect(schemaPropertiesNamed(jsonOf(shapes.streakCalendarSchema), 'excusalPublicId')).toEqual(
      [],
    );
  });
});
