import { ACTIVITY_TYPE_KEYS } from '../catalog-seed';
import { MOVE_REASON } from '../program/schedule';
import { deepFreeze } from '../program/fixtures/build';
import { fixtureIds } from '../program/fixtures/ids';
import type { DayFacts } from './facts';
import type {
  ChangeExcusalResult,
  ExcusalsOf,
  ExcuseDaysResult,
  RevokeExcusalResult,
  SetHideCountersResult,
  SetStreakPolicyResult,
  SetTrainingZoneResult,
  StreakCalendar,
  StreakFor,
  StreakSettings,
} from './shapes';

/**
 * **The streak's named fixtures** (`@mat-plan/shared/streak/fixtures`), one home for a screen's
 * preview, a fake and a read's proof. **All invented**, in the fixture world of
 * `../program/fixtures`: Athlete One is `a1`, today is Saturday 2026-11-14. Deep-frozen.
 *
 * Each read is its own story: `streakFor` and the calendar do not describe one athlete's same days.
 * An owner's form and a member's are two fixtures wherever they differ.
 */

const ONE = fixtureIds.athlete('a1');
const TWO = fixtureIds.athlete('a2');
const ADULT = fixtureIds.athlete('a3');
const EXCUSAL = fixtureIds.excusal(1);
const ZONE = 'America/New_York';
const TODAY = '2026-11-14';
const TOMORROW = '2026-11-15';

/** Today done and counted, beside one with yesterday unfinished and one whose numbers are hidden. */
export const streakForOwner: StreakFor = deepFreeze({
  zoneState: 'confirmed',
  canSetTrainingZone: true,
  athletes: [
    {
      profilePublicId: ONE,
      streak: {
        state: 'tracked',
        current: 4,
        shown: 6,
        longest: 9,
        today: 'earned',
        yesterday: { soFar: 'earned', workLeft: false },
        endedBy: { day: '2026-11-07', because: 'work_left', canStillChangeUntil: TODAY },
      },
    },
    {
      profilePublicId: TWO,
      streak: {
        state: 'tracked',
        current: 0,
        shown: 0,
        longest: 3,
        today: null,
        yesterday: { soFar: 'missed', workLeft: true },
        endedBy: { day: '2026-11-02', because: 'nothing_done', canStillChangeUntil: null },
      },
    },
    { profilePublicId: ADULT, streak: { state: 'hidden' } },
  ],
});
/** What a member of the same group gets: the same numbers, and no zone to set. */
export const streakForMember: StreakFor = deepFreeze({
  ...structuredClone(streakForOwner),
  canSetTrainingZone: false,
});
export const streakNeedsZone: StreakFor = deepFreeze({
  zoneState: 'needed',
  canSetTrainingZone: true,
  athletes: [{ profilePublicId: ONE, streak: { state: 'needs_zone' } }],
});
/** Set up and "Not now", with no athlete yet: still asked on the next visit (TD5). */
export const streakNoAthletes: StreakFor = deepFreeze({
  zoneState: 'needed',
  canSetTrainingZone: true,
  athletes: [],
});
export const streakStartsTomorrow: StreakFor = deepFreeze({
  zoneState: 'confirmed',
  canSetTrainingZone: true,
  athletes: [{ profilePublicId: ONE, streak: { state: 'starts', startsOn: TOMORROW } }],
});

/**
 * Six days of November: one missed; a workout moved off Tuesday, on through Wednesday to Thursday
 * (ST20); one excused; today.
 */
export const streakCalendarOwner: StreakCalendar = deepFreeze({
  profilePublicId: ONE,
  month: '2026-11',
  countersHidden: false,
  canExcuse: true,
  days: [
    {
      day: '2026-11-09',
      moves: [],
      verdict: {
        outcome: 'missed',
        finality: 'provisional',
        because: 'work_left',
        settlesOn: '2026-11-17',
        owed: ['Heavy A'],
      },
    },
    {
      day: '2026-11-10',
      moves: [{ kind: 'moved_away', workoutName: 'Run', otherDay: '2026-11-12' }],
      verdict: {
        outcome: 'neutral',
        finality: 'provisional',
        because: 'moved_away',
        settlesOn: '2026-11-18',
        owed: [],
      },
    },
    {
      day: '2026-11-11',
      moves: [
        { kind: 'moved_here', workoutName: 'Run', otherDay: '2026-11-10' },
        { kind: 'moved_away', workoutName: 'Run', otherDay: '2026-11-12' },
      ],
      verdict: {
        outcome: 'neutral',
        finality: 'provisional',
        because: 'moved_away',
        settlesOn: '2026-11-19',
        owed: [],
      },
    },
    {
      day: '2026-11-12',
      moves: [{ kind: 'moved_here', workoutName: 'Run', otherDay: '2026-11-11' }],
      verdict: {
        outcome: 'excused',
        finality: 'provisional',
        because: 'excused',
        settlesOn: '2026-11-20',
        owed: ['Run'],
      },
    },
    {
      day: '2026-11-13',
      moves: [],
      verdict: {
        outcome: 'pending',
        finality: 'open',
        because: 'still_open',
        soFar: 'earned',
        settlesOn: '2026-11-21',
        owed: [],
      },
    },
    {
      day: TODAY,
      moves: [],
      verdict: {
        outcome: 'pending',
        finality: 'open',
        because: 'still_open',
        settlesOn: null,
        owed: ['Heavy B'],
      },
    },
  ],
});
export const streakCalendarMember: StreakCalendar = deepFreeze({
  ...structuredClone(streakCalendarOwner),
  canExcuse: false,
});
/** Counters hidden: the moves stay, and no outcome is sent. */
export const streakCalendarHidden: StreakCalendar = deepFreeze({
  ...structuredClone(streakCalendarOwner),
  countersHidden: true,
  days: streakCalendarOwner.days.map(({ day, moves }) => ({ day, moves: structuredClone(moves) })),
});

/** An Admin's, with a policy chosen today; and a member's. */
export const streakSettingsOwner: StreakSettings = deepFreeze({
  profilePublicId: ONE,
  zone: ZONE,
  policy: 'schedule_based',
  nextPolicy: { policy: 'daily_activity', fromDay: TOMORROW },
  countersHidden: false,
  canSetTrainingZone: true,
  canSetStreakPolicy: true,
});
export const streakSettingsMember: StreakSettings = deepFreeze({
  ...structuredClone(streakSettingsOwner),
  canSetTrainingZone: false,
  canSetStreakPolicy: false,
});

/** One that can change, and one revoked whose first day was already final. */
export const excusalsOfOne: ExcusalsOf = deepFreeze({
  profilePublicId: ONE,
  excusals: [
    {
      excusalPublicId: EXCUSAL,
      fromDay: '2026-11-12',
      toDay: '2026-11-12',
      excusalReason: MOVE_REASON.family,
      coveredDays: ['2026-11-12'],
      canChange: true,
      canRevoke: true,
    },
    {
      excusalPublicId: fixtureIds.excusal(2),
      fromDay: '2026-11-05',
      toDay: '2026-11-08',
      excusalReason: MOVE_REASON.travel,
      coveredDays: ['2026-11-05'],
      revoked: true,
      canChange: false,
      canRevoke: false,
    },
  ],
});

/** Each write's answers: the first one, a repeat after something changed, and each refusal with data. */
export const SET_TRAINING_ZONE_RESULTS = deepFreeze({
  saved: { ok: true, zone: ZONE, startsOn: TOMORROW },
  waiting: { ok: true, zone: ZONE, startsOn: null },
  changedSince: { ok: true, zone: 'America/Chicago', startsOn: TOMORROW, applied: false },
  stopped: { ok: false, reason: 'stopped' },
  confirmAgain: { ok: false, reason: 'confirm_again' },
} satisfies Record<string, SetTrainingZoneResult>);
export const SET_STREAK_POLICY_RESULTS = deepFreeze({
  saved: { ok: true, policy: 'daily_activity', fromDay: TOMORROW },
  notOwner: { ok: false, reason: 'not_owner' },
} satisfies Record<string, SetStreakPolicyResult>);
export const SET_HIDE_COUNTERS_RESULTS = deepFreeze({
  hidden: { ok: true, hidden: true },
  refused: { ok: false, reason: 'retry' },
} satisfies Record<string, SetHideCountersResult>);
export const EXCUSE_DAYS_RESULTS = deepFreeze({
  saved: { ok: true, excusalPublicId: EXCUSAL, fromDay: '2026-11-12', toDay: '2026-11-12' },
  settled: { ok: false, reason: 'settled', firstAllowedDay: '2026-11-07' },
  overlaps: {
    ok: false,
    reason: 'overlaps',
    excusalPublicId: EXCUSAL,
    fromDay: '2026-11-12',
    toDay: '2026-11-12',
  },
} satisfies Record<string, ExcuseDaysResult>);
export const CHANGE_EXCUSAL_RESULTS = deepFreeze({
  saved: { ok: true, excusalPublicId: EXCUSAL, fromDay: '2026-11-12', toDay: '2026-11-13' },
  changedSince: {
    ok: true,
    excusalPublicId: EXCUSAL,
    fromDay: '2026-11-12',
    toDay: '2026-11-12',
    applied: false,
  },
  settled: EXCUSE_DAYS_RESULTS.settled,
  overlaps: { ...EXCUSE_DAYS_RESULTS.overlaps, excusalPublicId: fixtureIds.excusal(3) },
} satisfies Record<string, ChangeExcusalResult>);
export const REVOKE_EXCUSAL_RESULTS = deepFreeze({
  revoked: { ok: true, excusalPublicId: EXCUSAL },
  settled: { ok: false, reason: 'settled', firstAllowedDay: '2026-11-07' },
} satisfies Record<string, RevokeExcusalResult>);

const asked = {
  counts: true,
  place: 'due',
  version: 1,
  picked: false,
  replacement: null,
} as const;
/** One counting workout, one of its two sets done, and nothing else. */
export const dayFactsWorkLeft: DayFacts = deepFreeze({
  day: '2026-11-09',
  tracked: true,
  stage: 'closed',
  policy: 'schedule_based',
  recognizedRest: false,
  excused: false,
  occurrences: [
    {
      ...asked,
      workoutPublicId: fixtureIds.workout('w1'),
      rows: [{ sets: 2, setsConfirmed: [1], optional: false, withdrawn: false }],
    },
  ],
  activity: [{ type: ACTIVITY_TYPE_KEYS.workout_item, workoutCounts: true }],
});
/** A workout replaced by a practice that has its minutes and not its tick, and nothing else. */
export const dayFactsPracticeStandingIn: DayFacts = deepFreeze({
  ...structuredClone(dayFactsWorkLeft),
  occurrences: [
    {
      ...asked,
      workoutPublicId: fixtureIds.workout('w2'),
      rows: [{ sets: 3, setsConfirmed: [], optional: false, withdrawn: false }],
      replacement: { kind: 'practice', state: 'logged' },
    },
  ],
  activity: [{ type: ACTIVITY_TYPE_KEYS.wrestling_practice, workoutCounts: true }],
});
