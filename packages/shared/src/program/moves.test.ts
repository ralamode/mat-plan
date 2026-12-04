import { describe, expect, it } from 'vitest';

import { addDays, WEEKDAYS } from '../day';
import { EXAMPLE } from '../test-support/contract-schemas';
import { PROGRAM_REFUSALS, TRANSPORT_REFUSALS, type TransportRefusal } from './actions';
import { dayPlanSchema, type DayPlan } from './day-shapes';
import { familyProgram, todayTwoPrograms } from './fixtures';
import {
  assignDraftSchema,
  copyDraftSchema,
  programViewSchema,
  type ProgramView,
} from './program-shapes';
import { MOVE_REASON } from './schedule';
import {
  changeDaysResultSchema,
  changeDaysSchema,
  moveWorkoutResultSchema,
  moveWorkoutSchema,
  type ChangeDaysResult,
  type MoveWorkoutResult,
} from './writes';

/**
 * The move and Change days shapes (Beta 1 spec K6, K7, K14; chunk 0 plan, PR 5). Whether a move is
 * allowed, and in what order it is refused, is PR 8's `decideMove` (`./owed.test.ts`); this file
 * holds what a schema can.
 */

const {
  profile: A_PROFILE,
  program: A_PROGRAM,
  workout: A_WORKOUT,
  clientId: A_CLIENT_ID,
} = EXAMPLE;
const TODAY = EXAMPLE.day;
const LATER = addDays(TODAY, 2);

const aMove = {
  clientId: A_CLIENT_ID,
  profilePublicId: A_PROFILE,
  workoutPublicId: A_WORKOUT,
  firstDueDay: TODAY,
  toDay: LATER,
};
const aChange = {
  clientId: A_CLIENT_ID,
  profilePublicId: A_PROFILE,
  programPublicId: A_PROGRAM,
};

describe('an athlete’s weekdays: one to seven, each once (P26)', () => {
  const inputs = {
    'Put on': (weekdays: unknown) =>
      assignDraftSchema.safeParse({
        programPublicId: A_PROGRAM,
        profilePublicIds: [A_PROFILE],
        from: TODAY,
        weekdays,
      }).success,
    'Change days': (weekdays: unknown) =>
      changeDaysSchema.safeParse({ ...aChange, weekdays }).success,
  };

  for (const [name, takes] of Object.entries(inputs)) {
    it(`${name} refuses no weekday, a repeat and a day that is not a weekday`, () => {
      expect(takes([])).toBe(false);
      expect(takes([1, 1])).toBe(false);
      expect(takes([7])).toBe(false);
      expect(takes(undefined)).toBe(false);
    });

    it(`${name} takes one weekday, or all seven in any order`, () => {
      expect(takes([3])).toBe(true);
      expect(takes([...WEEKDAYS])).toBe(true);
      expect(takes([...WEEKDAYS].reverse())).toBe(true);
    });
  }

  it('the control: a copy and a Change days receipt may name no weekday', () => {
    // The same set rule without the minimum: so the `[]` refusals above are the athlete's rule.
    expect(
      copyDraftSchema.safeParse({
        clientId: A_CLIENT_ID,
        workoutPublicId: A_WORKOUT,
        toProgramPublicId: A_PROGRAM,
        weekdays: [],
        label: null,
      }).success,
    ).toBe(true);
    const nothing: ChangeDaysResult = { ok: true, added: [], dropped: [], from: TODAY };
    expect(changeDaysResultSchema.parse(nothing)).toStrictEqual(nothing);
    // …and still one of each.
    expect(changeDaysResultSchema.safeParse({ ...nothing, added: [2, 2] }).success).toBe(false);
  });
});

describe('moveWorkout names an occurrence by K14’s key (P23)', () => {
  it('takes exactly its six keys, reason optional', () => {
    expect(Object.keys(moveWorkoutSchema.shape).sort()).toEqual(
      ['clientId', 'firstDueDay', 'profilePublicId', 'reason', 'toDay', 'workoutPublicId'].sort(),
    );
    expect(moveWorkoutSchema.parse(aMove)).toStrictEqual(aMove);
    const withReason = { ...aMove, reason: MOVE_REASON.competition };
    expect(moveWorkoutSchema.parse(withReason)).toStrictEqual(withReason);
  });

  it('refuses a reason that is null or not one of the five', () => {
    expect(moveWorkoutSchema.safeParse({ ...aMove, reason: null }).success).toBe(false);
    expect(moveWorkoutSchema.safeParse({ ...aMove, reason: 'sick' }).success).toBe(false);
    expect(moveWorkoutSchema.safeParse({ ...aMove, reason: 'Rest' }).success).toBe(false);
  });

  it('takes a move home: the day it goes to is its first due day', () => {
    expect(moveWorkoutSchema.safeParse({ ...aMove, toDay: aMove.firstDueDay }).success).toBe(true);
  });

  it('needs the first due day: without it, the occurrence is not named', () => {
    const { firstDueDay: _, ...unnamed } = aMove;
    expect(moveWorkoutSchema.safeParse(unnamed).success).toBe(false);
  });
});

describe('the receipts (P24)', () => {
  it('a move answers the day it left and the day it is on, which may be the same day', () => {
    const moved: MoveWorkoutResult = { ok: true, fromDay: TODAY, toDay: LATER };
    expect(moveWorkoutResultSchema.parse(moved)).toStrictEqual(moved);
    const stayed: MoveWorkoutResult = { ok: true, fromDay: TODAY, toDay: TODAY };
    expect(moveWorkoutResultSchema.parse(stayed)).toStrictEqual(stayed);
    expect(moveWorkoutResultSchema.safeParse({ ok: true, toDay: LATER }).success).toBe(false);
  });

  it('a move’s receipt carries no Move back flag, reason or id', () => {
    const sent = {
      ok: true,
      fromDay: TODAY,
      toDay: LATER,
      canMoveBack: true,
      reason: MOVE_REASON.rest,
      workoutPublicId: A_WORKOUT,
    };
    expect(moveWorkoutResultSchema.parse(sent)).toStrictEqual({
      ok: true,
      fromDay: TODAY,
      toDay: LATER,
    });
  });

  it('a Change days answers what it added and dropped, never one weekday in both, and from when', () => {
    const changed: ChangeDaysResult = { ok: true, added: [5], dropped: [2, 4], from: TODAY };
    expect(changeDaysResultSchema.parse(changed)).toStrictEqual(changed);
    expect(changeDaysResultSchema.safeParse({ ...changed, dropped: [2, 5] }).success).toBe(false);
    const { from: _, ...undated } = changed;
    expect(changeDaysResultSchema.safeParse(undated).success).toBe(false);
  });

  it('both answer every program word, and a transport’s refusal', () => {
    const transport: TransportRefusal = { ok: false, reason: TRANSPORT_REFUSALS.rateLimited };
    for (const result of [moveWorkoutResultSchema, changeDaysResultSchema]) {
      for (const reason of PROGRAM_REFUSALS) {
        expect(result.safeParse({ ok: false, reason }).success, reason).toBe(true);
      }
      expect(result.parse(transport)).toStrictEqual(transport);
      expect(result.safeParse({ ok: false, reason: 'bad_value' }).success).toBe(false);
    }
  });
});

describe('the reads: a move on a day, and an athlete’s weekdays (P28, P30)', () => {
  const [first, ...rest] = todayTwoPrograms.workouts;
  if (!first?.programPublicId || !first.workoutPublicId) {
    throw new Error('today-two-programs needs a live first workout');
  }
  const fromYesterday = {
    fromDay: addDays(TODAY, -1),
    toDay: TODAY,
    firstDueDay: addDays(TODAY, -1),
    reason: MOVE_REASON.travel,
    canMoveBack: true as const,
  };
  const movedAway = {
    programPublicId: first.programPublicId,
    workoutPublicId: first.workoutPublicId,
    name: first.name,
    fromDay: TODAY,
    toDay: LATER,
    firstDueDay: TODAY,
  };
  const day: DayPlan = {
    ...todayTwoPrograms,
    workouts: [{ ...first, moved: fromYesterday }, ...rest],
    movedAway: [movedAway],
  };

  it('a moved-in workout and a moved-away one parse, every key kept', () => {
    expect(dayPlanSchema.parse(day)).toStrictEqual(day);
  });

  it('a day with neither parses as before: both are optional until chunk 2w', () => {
    expect(dayPlanSchema.parse(todayTwoPrograms)).toStrictEqual(todayTwoPrograms);
  });

  it('Move back is true or absent, never false', () => {
    const no = {
      ...day,
      workouts: [{ ...first, moved: { ...fromYesterday, canMoveBack: false } }],
    };
    expect(dayPlanSchema.safeParse(no).success).toBe(false);
    const noAway = { ...day, movedAway: [{ ...movedAway, canMoveBack: false }] };
    expect(dayPlanSchema.safeParse(noAway).success).toBe(false);
  });

  it('lists only a live workout as moved away: a null id is refused', () => {
    for (const key of ['programPublicId', 'workoutPublicId'] as const) {
      const hidden = { ...day, movedAway: [{ ...movedAway, [key]: null }] };
      expect(dayPlanSchema.safeParse(hidden).success, key).toBe(false);
    }
  });

  it('a moved workout’s reason is one of the five', () => {
    const odd = { ...day, workouts: [{ ...first, moved: { ...fromYesterday, reason: 'sick' } }] };
    expect(dayPlanSchema.safeParse(odd).success).toBe(false);
  });

  const [athlete, ...others] = familyProgram.athletes;
  if (!athlete) throw new Error('family-program needs an athlete');
  const withDays = (days: unknown) => ({
    ...familyProgram,
    athletes: [{ ...athlete, days }, ...others],
  });

  it('a program page may say an athlete’s weekdays, and from when', () => {
    const view: ProgramView = withDays({ weekdays: [1, 3, 5], from: TODAY }) as ProgramView;
    expect(programViewSchema.parse(view)).toStrictEqual(view);
    expect(programViewSchema.parse(familyProgram)).toStrictEqual(familyProgram);
  });

  it('an athlete’s weekdays are never none, and need their day', () => {
    expect(programViewSchema.safeParse(withDays({ weekdays: [], from: TODAY })).success).toBe(
      false,
    );
    expect(programViewSchema.safeParse(withDays({ weekdays: [1] })).success).toBe(false);
  });
});
