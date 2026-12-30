import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ADMISSION_EMAIL_MAX_LENGTH } from '../admission-email';
import { CALLER_WORD, OWNER_ACTIONS, RECENT_SIGN_IN_ACTIONS } from '../caller-words';
import { isoDaySchema } from '../date';
import { addDays } from '../day';
import { clearDayResultSchema, restoreClearResultSchema } from '../clear-day-shapes';
import * as groupFixtures from '../group/fixtures';
import * as historyFixtures from '../history/fixtures';
import * as historyWrites from '../history/writes';
import { practiceAmendResultSchema } from '../practice-shapes';
import * as progressFixtures from '../progress/fixtures';
import { dayPlanSchema, rowResultSchema } from '../program';
import * as programFixtures from '../program/fixtures';
import * as pendingFixtures from '../program/fixtures/pending';
import * as results from '../program/fixtures/results';
import { lowerCaseUuidSchema, noteWordsSchema } from '../program/pieces';
import { MISSED_MOVE_WINDOW_DAYS, MOVE_AHEAD_DAYS, MOVE_REASONS } from '../program/schedule';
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
  DAY_BECAUSES,
  DAY_OUTCOMES,
  ENDED_BECAUSES,
  EXCUSAL_MAX_DAYS,
  EXCUSAL_START_AHEAD_DAYS,
  FINAL_AFTER_DAYS,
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
    expect(new Set(Object.values(BECAUSE_OUTCOME))).toEqual(new Set(DAY_OUTCOMES));
    // A window that grew past these has to widen them; one that shrank leaves them.
    expect(FINAL_AFTER_DAYS.min).toBeLessThanOrEqual(MISSED_MOVE_WINDOW_DAYS + 1);
    expect(FINAL_AFTER_DAYS.max).toBeGreaterThanOrEqual(
      MISSED_MOVE_WINDOW_DAYS + 1 + MOVE_AHEAD_DAYS,
    );
    expect([EXCUSAL_MAX_DAYS, EXCUSAL_START_AHEAD_DAYS]).toEqual([31, 31]);
  });
});

const BY_FIXTURE: Array<[string, z.ZodType, unknown]> = [
  ['streakForOwner', shapes.streakForSchema, fixtures.streakForOwner],
  ['streakForMember', shapes.streakForSchema, fixtures.streakForMember],
  ['streakNeedsZone', shapes.streakForSchema, fixtures.streakNeedsZone],
  ['streakNoAthletes', shapes.streakForSchema, fixtures.streakNoAthletes],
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
    expect(read({ ...tracked, today: null, shown: 5 })).toBe(true);
    // Yesterday can.
    expect(read({ ...tracked, shown: 5, yesterday: { soFar: 'missed', workLeft: true } })).toBe(
      true,
    );
  });

  it('says the group’s zone with no athlete, and never one an athlete contradicts', () => {
    expect(
      parses(shapes.streakForSchema, { ...fixtures.streakNoAthletes, zoneState: undefined }),
    ).toBe(false);
    for (const zoneState of ['confirmed', 'stopped'])
      expect(parses(shapes.streakForSchema, { ...fixtures.streakNeedsZone, zoneState })).toBe(
        false,
      );
  });

  it('🔴 sends no number for a group that stopped', () => {
    const stopped = { ...fixtures.streakForOwner, zoneState: 'stopped' };
    expect(parses(shapes.streakForSchema, stopped)).toBe(false);
    const athletes = [{ profilePublicId: profile, streak: { state: 'stopped' } }];
    expect(parses(shapes.streakForSchema, { ...stopped, athletes })).toBe(true);
    expect(parses(shapes.streakForSchema, { ...fixtures.streakForOwner, athletes })).toBe(false);
  });

  it('takes the zone names the app’s one rule can, and no bare offset or abbreviation', () => {
    const zone = (name: string) => parses(shapes.setTrainingZoneSchema, { clientId, zone: name });
    for (const name of [
      'America/New_York',
      'America/Argentina/Buenos_Aires',
      'Etc/GMT+5',
      'UTC',
      '+00:00',
    ])
      expect(zone(name), name).toBe(true);
    for (const name of ['-0500', '+05', 'EST', 'GMT', 'America/', '', 'Mars Base/One'])
      expect(zone(name), name).toBe(false);
  });

  it('shows the closed days and each open day already earned, exactly, and never above the longest', () => {
    const numbers = (today: string | null, soFar: string, shown: number) =>
      read({ ...tracked, current: 4, shown, today, yesterday: { soFar, workLeft: false } });
    expect(numbers('earned', 'earned', 6)).toBe(true);
    expect(numbers('earned', 'missed', 5)).toBe(true);
    expect(numbers(null, 'earned', 5)).toBe(true);
    expect(numbers(null, 'missed', 4)).toBe(true);
    // Too few and too many, with bounds that would have held.
    expect(numbers('earned', 'earned', 4)).toBe(false);
    expect(numbers(null, 'missed', 6)).toBe(false);
    expect(read({ ...tracked, yesterday: null, shown: 5 })).toBe(true);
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

  it('🔴 never says today is missed, and says when an ended day is final', () => {
    const withLast = (change: object, at = -1) =>
      parses(shapes.streakCalendarSchema, {
        ...month,
        days: month.days.map((d, i) =>
          i === month.days.length + at ? { ...d, verdict: { ...d.verdict, ...change } } : d,
        ),
      });
    expect(withLast({ soFar: 'earned' })).toBe(true);
    expect(withLast({ soFar: 'missed' })).toBe(false);
    // Yesterday can be, and an ended day has its date.
    expect(withLast({ soFar: 'missed' }, -2)).toBe(true);
    expect(withLast({ settlesOn: null }, -3)).toBe(false);
    // Eight days after it, up to fourteen.
    const ended = month.days.at(-3)!.day;
    for (const [after, ok] of [
      [7, false],
      [8, true],
      [14, true],
      [15, false],
    ] as const)
      expect(withLast({ settlesOn: addDays(ended, after) }, -3), String(after)).toBe(ok);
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
    [
      'a set outside a program, corrected',
      historyWrites.amendUnplannedSetResultSchema,
      historyFixtures.AMEND_UNPLANNED_SET_RESULTS.saved,
    ],
    [
      'an activity, corrected',
      historyWrites.amendActivityResultSchema,
      historyFixtures.AMEND_ACTIVITY_RESULTS.saved,
    ],
    [
      'a delete',
      historyWrites.hideEntriesResultSchema,
      historyFixtures.HIDE_ENTRIES_RESULTS.hidden,
    ],
    [
      'a restore',
      historyWrites.restoreHiddenResultSchema,
      historyFixtures.RESTORE_HIDDEN_RESULTS.each,
    ],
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
describe('a refusal that carries days', () => {
  it('needs them, on every excusal write', () => {
    for (const [schema, results] of [
      [shapes.excuseDaysResultSchema, fixtures.EXCUSE_DAYS_RESULTS],
      [shapes.changeExcusalResultSchema, fixtures.CHANGE_EXCUSAL_RESULTS],
      [shapes.revokeExcusalResultSchema, fixtures.REVOKE_EXCUSAL_RESULTS],
    ] as const) {
      const refusals = Object.values(results).filter((result) => !result.ok);
      expect(refusals.length).toBeGreaterThan(0);
      for (const refusal of refusals) {
        expect(schema.parse(refusal)).toEqual(refusal);
        expect(parses(schema, { ok: false, reason: refusal.reason })).toBe(false);
      }
    }
  });
});

describe('a private value has one place', () => {
  /** Who may name an excusal's reason: the two writes that take it, and the owner's own read. */
  const REASON_HOLDERS = ['changeExcusalSchema', 'excusalsOfSchema', 'excuseDaysSchema'];
  /** Who has a move's reason, or is that list of words: on `main` before this. */
  /** Every place the five reasons are typed. A path, so a second one inside a listed schema is caught. */
  const DAY_PLAN_REASONS = [
    '$.properties.workouts.items.properties.moved.properties.reason',
    '$.properties.movedAway.items.properties.reason',
    '$.properties.occurrences.items.properties.reason',
  ];
  const FIVE_REASONS = {
    changeExcusalSchema: ['$.properties.excusalReason'],
    dayPlanSchema: DAY_PLAN_REASONS,
    excusalsOfSchema: ['$.properties.excusals.items.properties.excusalReason'],
    excuseDaysSchema: ['$.properties.excusalReason'],
    moveReasonSchema: ['$'],
    moveWorkoutSchema: ['$.properties.reason'],
    occurrenceSchema: ['$.properties.reason'],
    occurrencesSchema: ['$.items.properties.reason'],
    programViewSchema: [
      '$.properties.athletes.items.properties.occurrences.items.properties.reason',
    ],
    tolerantDayPlanSchema: DAY_PLAN_REASONS,
  };
  /** A sign-in's id, a person's address, a membership's id, or who did something. A slice that sends one names it here. */
  const PERSON_KEY =
    /user|login|clerk|actor|auth|session(?!ClientId)|e-?mail|address|(deleted|hidden|removed)By|By$|member(ship)?(Public)?Id/i;
  /** Who did something, with a word after it: `deletedById`, `removedByRole`. */
  const BY_KEY = /[a-z]By(?![a-z])/;
  const isPersonKey = (key: string) => PERSON_KEY.test(key) || BY_KEY.test(key);
  const CLIENT_KEYS = ['saveClientId', 'sessionClientId'];
  /** The keys that pattern catches and a schema may have, each with who has it and where. Nothing else may. */
  const HOLDERS: Record<string, Record<string, readonly string[]>> = {
    // A recorded workout's own id: a note's address, a set's, and a list's order. No sign-in's.
    sessionPublicId: {
      dayPlanSchema: [
        '$.properties.workouts.items.properties.sessionPublicId',
        '$.properties.unplanned.items.properties.sessionPublicId',
        '$.properties.deleted.items.oneOf[0].properties.sessionPublicId',
      ],
      tolerantDayPlanSchema: [
        '$.properties.workouts.items.properties.sessionPublicId',
        '$.properties.unplanned.items.properties.sessionPublicId',
        '$.properties.deleted.items.oneOf[0].properties.sessionPublicId',
      ],
      movementHistoryCursorSchema: ['$.properties.sessionPublicId'],
      movementHistorySchema: ['$.properties.next.anyOf[0].properties.sessionPublicId'],
      logUnplannedSetSchema: ['$.properties.sessionPublicId'],
      logUnplannedSetResultSchema: ['$.oneOf[0].properties.sessionPublicId'],
      setItemNoteSchema: ['$.properties.sessionPublicId'],
      removeItemNoteSchema: ['$.properties.sessionPublicId'],
    },
    // An adult's membership: the Admin's rows, and the write that names one. A Member's rows have none.
    membershipPublicId: {
      groupPeopleForOwnerSchema: ['$.properties.adults.items.properties.membershipPublicId'],
      changeRoleSchema: ['$.properties.membershipPublicId'],
      removeMemberSchema: ['$.properties.membershipPublicId'],
      leaveHouseholdSchema: ['$.properties.membershipPublicId'],
    },
    // The reader's own, beside the list.
    yourMembershipPublicId: {
      groupPeopleForMemberSchema: ['$.properties.yourMembershipPublicId'],
      groupPeopleForOwnerSchema: ['$.properties.yourMembershipPublicId'],
    },
    // Someone invited who has not joined: the Admin's form alone.
    invitedAddress: {
      groupPeopleForOwnerSchema: ['$.properties.invites.items.properties.invitedAddress'],
    },
    // The missed day a streak's run follows. A day, not a person.
    endedBy: {
      athleteStreakSchema: ['$.properties.streak.oneOf[4].properties.endedBy'],
      streakForSchema: [
        '$.properties.athletes.items.properties.streak.oneOf[4].properties.endedBy',
      ],
    },
    // Role and day joined, never whose: the Admins' list alone (LG7).
    deletedBy: { deletedRecordsSchema: ['$.properties.records.items.properties.deletedBy'] },
    // A note's words: the two reads that show them, its own shape and the write that takes them.
    noteWords: {
      dayPlanSchema: [
        '$.properties.workouts.items.properties.items.items.properties.itemNotes.items.properties.noteWords',
        '$.properties.unplanned.items.properties.items.items.properties.itemNotes.items.properties.noteWords',
      ],
      tolerantDayPlanSchema: [
        '$.properties.workouts.items.properties.items.items.properties.itemNotes.items.properties.noteWords',
        '$.properties.unplanned.items.properties.items.items.properties.itemNotes.items.properties.noteWords',
      ],
      itemNoteSchema: ['$.properties.noteWords'],
      lastTimeDetailSchema: [
        '$.properties.blocks.items.properties.notes.items.properties.noteWords',
      ],
      setItemNoteSchema: ['$.properties.noteWords'],
    },
  };
  const pathsOf = (schema: unknown, key: string) =>
    schemaNodesWhere(schema, () => true).filter((path) => path.endsWith(`.properties.${key}`));
  const isTheFive = (node: Record<string, unknown>) =>
    Array.isArray(node.enum) && MOVE_REASONS.every((r) => (node.enum as unknown[]).includes(r));

  it('🔴 names an excusal’s reason in its three holders and nowhere else', () => {
    const holders = CONTRACT_SCHEMAS.filter(({ schema }) =>
      schemaPropertyNames(jsonOf(schema)).has('excusalReason'),
    );
    expect(holders.map(({ name }) => name).sort()).toEqual(REASON_HOLDERS);
  });

  const reasonPaths = (schemas: ReadonlyArray<{ name: string; schema: z.ZodType }>) =>
    Object.fromEntries(
      schemas
        .map(({ name, schema }) => [name, schemaNodesWhere(jsonOf(schema), isTheFive)] as const)
        .filter(([, paths]) => paths.length > 0),
    );

  it('🔴 types nothing else as the five reasons, whatever its key', () => {
    expect(reasonPaths(CONTRACT_SCHEMAS)).toEqual(FIVE_REASONS);
    // The control: one more, under another key, inside a schema that already has a move's.
    const leaky = z.object({
      ...dayPlanSchema.shape,
      excusedWhy: z.enum(MOVE_REASONS).nullable(),
    });
    expect(reasonPaths([{ name: 'dayPlanSchema', schema: leaky }]).dayPlanSchema).toHaveLength(
      DAY_PLAN_REASONS.length + 1,
    );
  });

  it('names no sign-in id, address or deleter anywhere, and no save’s id in what is sent back', () => {
    for (const { name, schema, class: schemaClass } of CONTRACT_SCHEMAS) {
      const keys = [...schemaPropertyNames(jsonOf(schema))];
      // `holdersOf` joins keys into a path, so a key with a `.` or a `[` could pass for another place.
      expect(
        keys.filter((key) => !/^\w+$/.test(key)),
        name,
      ).toEqual([]);
      expect(
        keys.filter(
          (key) =>
            (isPersonKey(key) && HOLDERS[key]?.[name] === undefined) ||
            (schemaClass !== 'input' && CLIENT_KEYS.includes(key)),
        ),
        name,
      ).toEqual([]);
    }
    for (const key of [
      'authUserId',
      'clerkId',
      'loginId',
      'sessionId',
      'invitedEmail',
      'deletedBy',
      'untickedBy',
      'loggedBy',
      'membershipPublicId',
      'removedByRole',
      'untickedByRole',
    ])
      expect(isPersonKey(key), key).toBe(true);
  });

  const holdersOf = (key: string, schemas: ReadonlyArray<{ name: string; schema: z.ZodType }>) =>
    Object.fromEntries(
      schemas
        .map(({ name, schema }) => [name, pathsOf(jsonOf(schema), key)] as const)
        .filter(([, paths]) => paths.length > 0),
    );

  it.each(Object.entries(HOLDERS))(
    '🔴 has `%s` in its named places and nowhere else',
    (key, places) => {
      expect(holdersOf(key, CONTRACT_SCHEMAS)).toEqual(places);
    },
  );

  it('🔴 sees one more, inside a schema that already has it', () => {
    const leaky = z.object({
      ...dayPlanSchema.shape,
      from: z.object({ sessionPublicId: z.string() }),
    });
    const { dayPlanSchema: found } = holdersOf('sessionPublicId', [
      { name: 'dayPlanSchema', schema: leaky },
    ]);
    expect(found).toHaveLength((HOLDERS.sessionPublicId?.dayPlanSchema?.length ?? 0) + 1);
  });

  it('🔴 gives each of those keys its own type and no other', () => {
    const typeOf = (one: z.ZodType) => schemaPropertiesNamed(jsonOf(z.object({ one })), 'one')[0];
    const deletedBy = z.discriminatedUnion('who', [
      z.object({
        who: z.literal('adult'),
        role: z.enum(['owner', 'member']),
        joinedOn: isoDaySchema,
      }),
      z.object({ who: z.literal('left') }),
      z.object({ who: z.literal('not_recorded') }),
    ]);
    const endedBy = z
      .object({
        day: isoDaySchema,
        because: z.enum(ENDED_BECAUSES),
        canStillChangeUntil: isoDaySchema.nullable(),
      })
      .nullable();
    const types = {
      sessionPublicId: [typeOf(lowerCaseUuidSchema), typeOf(lowerCaseUuidSchema.nullable())],
      membershipPublicId: [typeOf(lowerCaseUuidSchema)],
      yourMembershipPublicId: [typeOf(lowerCaseUuidSchema)],
      invitedAddress: [typeOf(z.string().max(ADMISSION_EMAIL_MAX_LENGTH))],
      endedBy: [typeOf(endedBy)],
      deletedBy: [typeOf(deletedBy)],
      noteWords: [typeOf(noteWordsSchema)],
    };
    expect(Object.keys(types)).toEqual(Object.keys(HOLDERS));
    for (const [key, allowed] of Object.entries(types)) {
      const nodes = CONTRACT_SCHEMAS.flatMap(({ schema }) =>
        schemaPropertiesNamed(jsonOf(schema), key),
      );
      expect(nodes.length, key).toBeGreaterThan(0);
      for (const node of nodes) expect(allowed, key).toContainEqual(node);
    }
  });

  it('holds no sign-in provider’s id in any fixture’s values', () => {
    // `user_2abc…`: the provider's prefix, then a long run of letters and digits.
    const PROVIDER_ID = /\b(?:user|sess|org|orgmem|orginv|inv|idn|client|sia|sua)_[A-Za-z0-9]{12,}/;
    const sources = [
      fixtures,
      groupFixtures,
      historyFixtures,
      progressFixtures,
      programFixtures,
      pendingFixtures,
      results,
      CONTRACT_SCHEMAS.map(({ example }) => example),
    ].map((source) => JSON.stringify(source));
    for (const source of sources) expect(source.length).toBeGreaterThan(1_000);
    const all = sources.join();
    // An address is at `example.com`.
    expect(all).not.toMatch(/\w@(?!example\.com\b)\w/);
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
