import { z } from 'zod';

import { CONFIRM_AGAIN, NOT_OWNER } from '../caller-words';
import { isoDaySchema } from '../date';
import { isoDayDiff } from '../iso-day-diff';
import { TRANSPORT_REFUSALS } from '../program/actions';
import { MISSED_MOVE_WINDOW_DAYS, MOVE_AHEAD_DAYS } from '../program/schedule';
import { lowerCaseUuidSchema, moveReasonSchema, workoutNameSchema } from '../program/pieces';
import { resultOf } from '../result-of';
import {
  BECAUSE_OUTCOME,
  DAY_BECAUSES,
  DAY_FINALITIES,
  DAY_FINALITY,
  DAY_OUTCOME,
  DAY_OUTCOMES,
  ENDED_BECAUSES,
  EXCUSAL_MAX_DAYS,
  GROUP_ZONE,
  GROUP_ZONES,
  MOVE_MARKS,
  STREAK_POLICIES,
  STREAK_REFUSAL,
  STREAK_STATE,
  type DayBecause,
} from './words';

/**
 * **The streak's reads and writes** (Beta 1 gate 2, F0 group 1; spec § The data contract).
 * `@mat-plan/shared/streak/shapes`, never the root barrel. The words are `./words`, zod-free.
 *
 * Two rules hold every shape here. **While counters are hidden no number and no outcome is sent**:
 * the object that holds them is absent, never sent with a flag beside it. A schema strips what does
 * not belong only when it parses, so **a read or a result returns `schema.parse(value)`**. **An excusal's reason has
 * one key, `excusalReason`, in three places**: the two writes that take it and `excusalsOf`, which
 * only an owner may read. Everyone else sees that a day was excused.
 */

const countSchema = z.number().int().nonnegative();
/**
 * The names the app's one zone rule can accept (`isIanaTimeZone`, `apps/web/lib/date.ts`): `UTC`, an
 * `Area/Location`, or a zero offset. Never `-0500`: Postgres reads a bare offset with its sign reversed.
 */
const zoneNameSchema = z
  .string()
  .max(64)
  .regex(
    /^(?:UTC|[+-]00(?::?00)?|[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)+)$/,
    'a time zone is an IANA name',
  );

/** What an open day would be if it closed now. Never `pending`, and never `untracked`. */
const soFarSchema = z.enum(DAY_OUTCOMES).exclude([DAY_OUTCOME.pending, DAY_OUTCOME.untracked]);

const agree = (verdict: {
  outcome: string;
  because: DayBecause;
  finality: string;
  soFar?: string;
}) =>
  BECAUSE_OUTCOME[verdict.because] === verdict.outcome &&
  (verdict.outcome !== DAY_OUTCOME.pending || verdict.finality === DAY_FINALITY.open) &&
  (verdict.outcome === DAY_OUTCOME.pending ||
    verdict.outcome === DAY_OUTCOME.untracked ||
    verdict.finality !== DAY_FINALITY.open) &&
  (verdict.soFar === undefined || verdict.outcome === DAY_OUTCOME.pending);
const AGREE = 'the outcome is the one its reason gives, and only an open day is pending';

/**
 * What a day came to. `because` is the verdict table's line, so it always gives this `outcome`. A
 * tracked day is `pending` exactly while it is `open`, and only then may carry `soFar`: **today's is
 * left out where it would be `missed`** (spec § Delta 1, item 26), so no screen can say it.
 */
export const dayVerdictSchema = z
  .object({
    outcome: z.enum(DAY_OUTCOMES),
    finality: z.enum(DAY_FINALITIES),
    because: z.enum(DAY_BECAUSES),
    soFar: soFarSchema.optional(),
  })
  .refine(agree, { message: AGREE });
export type DayVerdict = z.infer<typeof dayVerdictSchema>;

/* ── reads ── */

const trackedStreakSchema = z
  .object({
    state: z.literal(STREAK_STATE.tracked),
    /** Earned days since the last missed one, open days left out. */
    current: countSchema,
    /** `current` and each open day already earned: the number on screen. */
    shown: countSchema,
    /** The longest run, never less than `shown`. */
    longest: countSchema,
    /** Today so far. `null`: nothing to say yet, which is also the answer where it would be missed. */
    today: soFarSchema.exclude([DAY_OUTCOME.missed]).nullable(),
    /**
     * Yesterday so far, which can still end the streak. `workLeft`: a workout it asked for is not
     * finished, so the screen can say so and open it. `null`: yesterday is not tracked.
     */
    yesterday: z.object({ soFar: soFarSchema, workLeft: z.boolean() }).nullable(),
    /**
     * The missed day the current run follows, with the last day it can still change, or `null` once
     * it is final. The whole is `null` when no day was missed.
     */
    endedBy: z
      .object({
        day: isoDaySchema,
        because: z.enum(ENDED_BECAUSES),
        canStillChangeUntil: isoDaySchema.nullable(),
      })
      .nullable(),
    /** Set when the read could not go back to the start: the first day it counted. */
    countedFrom: isoDaySchema.optional(),
  })
  .refine(
    ({ current, shown, longest, today, yesterday }) =>
      shown ===
        current + [today, yesterday?.soFar].filter((d) => d === DAY_OUTCOME.earned).length &&
      shown <= longest,
    { message: 'shown is current plus each open day already earned, and never above longest' },
  );

/** One athlete's streak, by what there is to say (`STREAK_STATES`). */
export const athleteStreakSchema = z.object({
  profilePublicId: lowerCaseUuidSchema,
  streak: z.discriminatedUnion('state', [
    z.object({ state: z.literal(STREAK_STATE.needs_zone) }),
    z.object({ state: z.literal(STREAK_STATE.stopped) }),
    /** `null`: the zone is confirmed and the start is not set yet. */
    z.object({ state: z.literal(STREAK_STATE.starts), startsOn: isoDaySchema.nullable() }),
    z.object({ state: z.literal(STREAK_STATE.hidden) }),
    trackedStreakSchema,
  ]),
});
export type AthleteStreak = z.infer<typeof athleteStreakSchema>;

/** `streakFor(profiles[])`: the caller's own athletes only. One read for the picker and for Today. */
export const streakForSchema = z
  .object({
    /** The group's own, so a group with no athlete yet is still asked. */
    zoneState: z.enum(GROUP_ZONES),
    athletes: z.array(athleteStreakSchema),
    /** Whether the viewer is asked for the time zone. Everyone else is told an Admin confirms it. */
    canSetTrainingZone: z.boolean(),
  })
  .refine(
    ({ zoneState, athletes }) =>
      athletes.every(
        ({ streak }) =>
          (streak.state !== STREAK_STATE.needs_zone || zoneState === GROUP_ZONE.needed) &&
          (streak.state === STREAK_STATE.stopped) === (zoneState === GROUP_ZONE.stopped),
      ),
    {
      message:
        'an athlete waits for the zone only when the group does, and all are stopped or none',
    },
  );
export type StreakFor = z.infer<typeof streakForSchema>;

/** A name as the day kept it. `null`: removed on request, so the screen says "a workout". */
const keptNameSchema = workoutNameSchema.nullable();

/**
 * A day is final from 8 to 14 days after it (spec § Capture and settle): the week a missed workout may
 * still be moved, later by as far ahead as a workout pulled forward onto it was first due.
 * The spec takes the longer of this window and forgotten work's; both are 7, and that one has no constant yet.
 */
const settlesInTime = (day: string, settlesOn: string) => {
  const after = isoDayDiff(settlesOn, day);
  return after > MISSED_MOVE_WINDOW_DAYS && after <= MISSED_MOVE_WINDOW_DAYS + 1 + MOVE_AHEAD_DAYS;
};

const calendarDaySchema = z
  .object({
    day: isoDaySchema,
    /** Workouts moved onto the day, or off it (one it passed through is both), and the other day:
     * the day it is on now for `moved_away`, as the day page's "Moved to"; the day it came from for `moved_here`. */
    moves: z.array(
      z.object({
        kind: z.enum(MOVE_MARKS),
        workoutName: keptNameSchema,
        otherDay: isoDaySchema,
      }),
    ),
    /** Absent while counters are hidden: the outcome, and everything that would tell it. */
    verdict: z
      .object({
        ...dayVerdictSchema.shape,
        /** The day it is final from, fixed when it ends. `null` on today and an untracked day. */
        settlesOn: isoDaySchema.nullable(),
        /** Workouts it asked for that are not finished. */
        owed: z.array(keptNameSchema),
        /** An operator repaired this result after it was final. */
        corrected: z.literal(true).optional(),
      })
      .refine(agree, { message: AGREE })
      // Today is the open day with no settling date yet.
      .refine((v) => v.settlesOn !== null || v.soFar !== DAY_OUTCOME.missed, {
        message: 'today is never said to be missed',
      })
      .refine(
        (v) =>
          v.settlesOn !== null ||
          v.finality === DAY_FINALITY.open ||
          v.outcome === DAY_OUTCOME.untracked,
        { message: 'a day that has ended says when it is final' },
      )
      .optional(),
  })
  .refine(({ day, verdict }) => !verdict?.settlesOn || settlesInTime(day, verdict.settlesOn), {
    message: 'a day is final 8 to 14 days after it',
  });

/** `streakCalendar(profile, month)`: the month's days up to today, oldest first. */
export const streakCalendarSchema = z
  .object({
    profilePublicId: lowerCaseUuidSchema,
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    countersHidden: z.boolean(),
    canExcuse: z.boolean(),
    days: z.array(calendarDaySchema).max(31),
  })
  .refine(({ month, days }) => days.every(({ day }) => day.startsWith(`${month}-`)), {
    message: 'every day is in the month',
  })
  .refine(({ days }) => days.every(({ day }, i) => i === 0 || days[i - 1]!.day < day), {
    message: 'each day once, oldest first',
  })
  .refine(
    ({ countersHidden, days }) =>
      days.every(({ verdict }) => (verdict === undefined) === countersHidden),
    { message: 'a day has its outcome exactly when counters are not hidden' },
  );
export type StreakCalendar = z.infer<typeof streakCalendarSchema>;

/** `streakSettings(profile)`, for any adult. */
export const streakSettingsSchema = z.object({
  profilePublicId: lowerCaseUuidSchema,
  /** The zone this athlete's days follow. `null` until one is confirmed. */
  zone: zoneNameSchema.nullable(),
  policy: z.enum(STREAK_POLICIES),
  /** A policy chosen and not in force yet: a choice starts the next day. */
  nextPolicy: z.object({ policy: z.enum(STREAK_POLICIES), fromDay: isoDaySchema }).nullable(),
  countersHidden: z.boolean(),
  canSetTrainingZone: z.boolean(),
  canSetStreakPolicy: z.boolean(),
});
export type StreakSettings = z.infer<typeof streakSettingsSchema>;

/**
 * `excusalsOf(profile)`: 🔴 **an owner's read, the only one that holds a reason.** A member's screen
 * has the calendar's `excused` and nothing here.
 */
export const excusalsOfSchema = z.object({
  profilePublicId: lowerCaseUuidSchema,
  excusals: z.array(
    z.object({
      excusalPublicId: lowerCaseUuidSchema,
      fromDay: isoDaySchema,
      toDay: isoDaySchema,
      excusalReason: moveReasonSchema,
      /**
       * Every day it covers now. Not always the days from `fromDay` to `toDay`: a change or a revoke
       * leaves the days that were already final (ST13).
       */
      coveredDays: z.array(isoDaySchema),
      /** Revoked, and still listed for the final days it keeps. One that keeps none is not listed. */
      revoked: z.literal(true).optional(),
      canChange: z.boolean(),
      canRevoke: z.boolean(),
    }),
  ),
});
export type ExcusalsOf = z.infer<typeof excusalsOfSchema>;

/* ── writes ── */

/*
 * What a late repeat answers, the same `clientId` arriving again after something else changed what it
 * wrote. A repeat is recognized before the sign-in is checked, so it never answers `confirm_again`,
 * `settled` or `overlaps`. It is a repeat only when the row it made is this group's and this athlete's:
 * an id another group's or athlete's write used answers `not_found` (ADR 0006).
 *
 * - `setTrainingZone`, `setStreakPolicy`, `excuseDays` (its id is on the row it made): nothing is written. The
 *   first answer again, or, when the thing has been changed or revoked since, what is stored now with
 *   `applied: false`, as a row write has it.
 * - `changeExcusal` (its id is kept beside the excusal): a repeat of the LAST change is a repeat, and
 *   answers what is stored with `applied: false` if it was revoked since. One older than
 *   that is not recognized and is a new change, so the last to arrive wins. A new change to a revoked one answers `not_found`.
 * - `revokeExcusal`, `setHideCounters` (known by state): already so answers the same success. A late "hide" that
 *   arrives after someone chose "show" hides again: the setting is one tap to put back.
 */

const APPLIED = { applied: z.literal(false).optional() };
const COMMON = [STREAK_REFUSAL.invalid, STREAK_REFUSAL.not_found, STREAK_REFUSAL.retry] as const;
TRANSPORT_REFUSALS satisfies Record<string, (typeof COMMON)[number]>;
const OWNERS = [...COMMON, NOT_OWNER, CONFIRM_AGAIN] as const;

/** What `settled` and `overlaps` bring, so a form can offer days that work. */
export const EXCUSAL_CARRIES = {
  /** The day after the last final one. */
  settled: { firstAllowedDay: isoDaySchema },
  /** The excusal in the way, never its reason. */
  overlaps: { excusalPublicId: lowerCaseUuidSchema, fromDay: isoDaySchema, toDay: isoDaySchema },
};

/**
 * The household's zone. Strict, and it names no athlete: an athlete's own zone is S2's to add. **The
 * writer applies the app's one zone rule** and answers `invalid`; here its form is bounded. S1 takes a
 * first zone only, and answers `confirm_again` to any other.
 */
export const setTrainingZoneSchema = z.strictObject({
  clientId: lowerCaseUuidSchema,
  zone: zoneNameSchema,
});
export type SetTrainingZone = z.infer<typeof setTrainingZoneSchema>;
/** `startsOn`: the day streaks start. `null` while a group from before the streak waits for its day. */
export const setTrainingZoneResultSchema = resultOf(
  { zone: zoneNameSchema, startsOn: isoDaySchema.nullable(), ...APPLIED },
  [...OWNERS, STREAK_REFUSAL.stopped],
  {},
);
export type SetTrainingZoneResult = z.infer<typeof setTrainingZoneResultSchema>;

/** One athlete's policy, from their tomorrow. The input names no day: the writer has the athlete's. */
export const setStreakPolicySchema = z.strictObject({
  clientId: lowerCaseUuidSchema,
  profilePublicId: lowerCaseUuidSchema,
  policy: z.enum(STREAK_POLICIES),
});
export type SetStreakPolicy = z.infer<typeof setStreakPolicySchema>;
export const setStreakPolicyResultSchema = resultOf(
  { policy: z.enum(STREAK_POLICIES), fromDay: isoDaySchema, ...APPLIED },
  OWNERS,
  {},
);
export type SetStreakPolicyResult = z.infer<typeof setStreakPolicyResultSchema>;

/** Hide or show one athlete's streak numbers and marks, for the whole group. Any adult may. */
export const setHideCountersSchema = z.strictObject({
  clientId: lowerCaseUuidSchema,
  profilePublicId: lowerCaseUuidSchema,
  hidden: z.boolean(),
});
export type SetHideCounters = z.infer<typeof setHideCountersSchema>;
export const setHideCountersResultSchema = resultOf({ hidden: z.boolean() }, COMMON, {});
export type SetHideCountersResult = z.infer<typeof setHideCountersResultSchema>;

const inOrder = (days: { fromDay: string; toDay: string }) => {
  const span = isoDayDiff(days.toDay, days.fromDay);
  return span >= 0 && span < EXCUSAL_MAX_DAYS;
};
const IN_ORDER = `an excusal runs forward, at most ${EXCUSAL_MAX_DAYS} days`;
/** The days and why. Strict: free text, or any key beside these, is refused (ST12). */
const excusalFields = {
  clientId: lowerCaseUuidSchema,
  fromDay: isoDaySchema,
  toDay: isoDaySchema,
  excusalReason: moveReasonSchema,
};

/** Excuse days for one athlete. The writer holds how far ahead it starts (`EXCUSAL_START_AHEAD_DAYS`): `invalid`. */
export const excuseDaysSchema = z
  .strictObject({ ...excusalFields, profilePublicId: lowerCaseUuidSchema })
  .refine(inOrder, { message: IN_ORDER });
export type ExcuseDays = z.infer<typeof excuseDaysSchema>;

/** Change one: its days that are not final become these (ST13). */
export const changeExcusalSchema = z
  .strictObject({ ...excusalFields, excusalPublicId: lowerCaseUuidSchema })
  .refine(inOrder, { message: IN_ORDER });
export type ChangeExcusal = z.infer<typeof changeExcusalSchema>;

export const revokeExcusalSchema = z.strictObject({
  clientId: lowerCaseUuidSchema,
  excusalPublicId: lowerCaseUuidSchema,
});
export type RevokeExcusal = z.infer<typeof revokeExcusalSchema>;

const excusalSaved = {
  excusalPublicId: lowerCaseUuidSchema,
  fromDay: isoDaySchema,
  toDay: isoDaySchema,
};
const EXCUSAL_WORDS = [...OWNERS, STREAK_REFUSAL.settled, STREAK_REFUSAL.overlaps] as const;

export const excuseDaysResultSchema = resultOf(
  { ...excusalSaved, ...APPLIED },
  EXCUSAL_WORDS,
  EXCUSAL_CARRIES,
);
export type ExcuseDaysResult = z.infer<typeof excuseDaysResultSchema>;
export const changeExcusalResultSchema = resultOf(
  { ...excusalSaved, ...APPLIED },
  EXCUSAL_WORDS,
  EXCUSAL_CARRIES,
);
export type ChangeExcusalResult = z.infer<typeof changeExcusalResultSchema>;
export const revokeExcusalResultSchema = resultOf(
  { excusalPublicId: lowerCaseUuidSchema },
  [...OWNERS, STREAK_REFUSAL.settled],
  { settled: EXCUSAL_CARRIES.settled },
);
export type RevokeExcusalResult = z.infer<typeof revokeExcusalResultSchema>;
