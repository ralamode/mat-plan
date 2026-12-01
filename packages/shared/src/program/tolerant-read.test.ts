import { describe, expect, it } from 'vitest';

import { QUANTITY_SLOT, QUANTITY_SLOT_CODES } from '../quantity-slots';

import { dayPlanSchema, type DayPlan } from './day-shapes';
import {
  fixtureIds,
  LATER_BUILD_DAY_WIRE,
  laterBuildDayAsRead,
  yesterdayHalfDone,
} from './fixtures';
import { tolerantDayPlanSchema } from './tolerant';
import { READ_VALUE_ORIGINS, type ReadValueOrigin, VALUE_ORIGIN } from './value-origins';

/**
 * Reading another build's day (Beta 1 spec K5; chunk 0 plan, PR 1, tests 5 and 6;
 * `@mat-plan/shared/program/tolerant`, off the root barrel). The strict
 * schema refuses a later build's members; the tolerant one reads them as this build can, on a copy.
 */

function isDeepFrozen(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return true;
  return Object.isFrozen(value) && Object.values(value).every(isDeepFrozen);
}

describe('a day from a later build (test 5)', () => {
  it('is refused by the strict schema, for its origin and its slot', () => {
    const result = dayPlanSchema.safeParse(LATER_BUILD_DAY_WIRE);
    expect(result.success).toBe(false);
    expect(new Set(result.error?.issues.map((issue) => issue.path.at(-1)))).toEqual(
      new Set(['origin', 'slot']),
    );
  });

  it('reads as the hand-written value through the tolerant schema, on a copy', () => {
    expect(isDeepFrozen(LATER_BUILD_DAY_WIRE)).toBe(true);
    const before = structuredClone(LATER_BUILD_DAY_WIRE);

    expect(tolerantDayPlanSchema.parse(LATER_BUILD_DAY_WIRE)).toEqual(laterBuildDayAsRead);
    // The repair worked on a copy: the wire is as it was.
    expect(LATER_BUILD_DAY_WIRE).toEqual(before);
  });

  it('is read as a value the strict schema takes as it is', () => {
    expect(dayPlanSchema.parse(laterBuildDayAsRead)).toEqual(laterBuildDayAsRead);
  });

  it('differs from the hand-written value, so the equality above is the repair', () => {
    expect(LATER_BUILD_DAY_WIRE).not.toEqual(laterBuildDayAsRead);
  });
});

describe('the repair keeps what this build knows (test 6)', () => {
  /** `yesterday-half-done` with DB bench press's set 1 logged in `slot`, with an origin. */
  function dayWith(slot: string, origin: ReadValueOrigin): DayPlan {
    const day: DayPlan = structuredClone(yesterdayHalfDone);
    const item = day.workouts
      .flatMap((workout) => workout.items)
      .find((it) => it.itemPublicId === fixtureIds.item('dbbench'));
    const logged = item?.rows[0]?.logged;
    if (!logged) throw new Error('yesterday-half-done: DB bench press set 1 is logged');
    Object.assign(logged, {
      values: { reps: 8, quantities: [{ slot, unit: 'lb', value: 27.5 }] },
      origins: { reps: { origin }, quantities: [{ slot, origin, set: 1 }] },
    });
    return day;
  }

  it.each(QUANTITY_SLOT_CODES)('a quantity in the slot `%s` survives unchanged', (slot) => {
    const day = dayWith(slot, VALUE_ORIGIN.typed);
    expect(tolerantDayPlanSchema.parse(day)).toEqual(day);
  });

  it.each(READ_VALUE_ORIGINS)('the origin `%s` survives unchanged', (origin) => {
    const day = dayWith(QUANTITY_SLOT.primary, origin);
    expect(tolerantDayPlanSchema.parse(day)).toEqual(day);
  });
});
