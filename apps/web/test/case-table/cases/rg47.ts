import { newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed } from '../case';
import {
  CONDITIONING,
  FAMILY,
  FRIDAY,
  HEAVY_A,
  HEAVY_B,
  LAST_MONDAY,
  MONDAY,
  MOVE_SOURCE,
  moved,
  moverOf,
  NEXT_FRIDAY,
  NEXT_SATURDAY,
  refused,
  SUNDAY,
  THURSDAY,
  TODAY,
  TUESDAY,
  WEDNESDAY,
} from '../moves';

/**
 * **RG47: two refusals true at once: the earlier in P2's order is the one given** (spec P2). `started`
 * before `out_of_window` and before `limit_reached`; `out_of_window` before `past_day`;
 * `already_on_day` before `limit_reached`; and, for a move home, `not_scheduled` before
 * `already_on_day`.
 *
 * Three pairs need a later today or a program edit, which the day fake has not: the fake answers from
 * the same rule (`decideMove`), whose own vectors hold every pair (`schedule-rules.test.ts`).
 */

export const rg47: Case = {
  ...MOVE_SOURCE,
  id: 'RG47',
  runners: ['real', 'fake'],
  async steps(t) {
    const heavyA = await moverOf(t, HEAVY_A);
    const heavyB = await moverOf(t, HEAVY_B);
    const conditioning = await moverOf(t, CONDITIONING);
    // Friday's Heavy A is started, and Sunday is full with two others.
    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, 'Goblet squat');
    const tick = await t.day.logRow({
      clientId: newId(),
      profilePublicId: plan.profilePublicId,
      day: FRIDAY,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
      set: 1,
      values: { quantities: [] },
    });
    expect(tick).toMatchObject({ ok: true });
    expect(await heavyB(WEDNESDAY, SUNDAY)).toStrictEqual(moved(WEDNESDAY, SUNDAY));
    expect(await heavyA(MONDAY, SUNDAY)).toStrictEqual(moved(MONDAY, SUNDAY));
    expect(await conditioning(TUESDAY, SUNDAY)).toStrictEqual(refused('limit_reached'));

    // started, with limit_reached.
    expect(await heavyA(FRIDAY, SUNDAY)).toStrictEqual(refused('started'));
    // already_on_day (Monday's Heavy A is on Sunday), with limit_reached.
    expect(await heavyA(NEXT_FRIDAY, SUNDAY)).toStrictEqual(refused('already_on_day'));
    if (!t.stored) return;

    // out_of_window (eight days after it was due), with past_day.
    t.setToday!(TUESDAY);
    expect(await heavyA(LAST_MONDAY, TODAY)).toStrictEqual(refused('out_of_window'));
    // started, with out_of_window.
    t.setToday!(NEXT_SATURDAY);
    expect(await heavyA(FRIDAY, NEXT_SATURDAY)).toStrictEqual(refused('started'));
    t.setToday!(TODAY);

    // A move home: not_scheduled (the program dropped Friday), with already_on_day (Monday's is there).
    await heavyA(NEXT_FRIDAY, THURSDAY);
    expect(await heavyA(MONDAY, NEXT_FRIDAY)).toStrictEqual(moved(SUNDAY, NEXT_FRIDAY));
    expect(await heavyA(NEXT_FRIDAY, NEXT_FRIDAY)).toStrictEqual(refused('already_on_day'));
    await t.takeOffWeek!(FAMILY, HEAVY_A, 5);
    expect(await heavyA(NEXT_FRIDAY, NEXT_FRIDAY)).toStrictEqual(refused('not_scheduled'));
  },
};
