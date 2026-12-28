import { newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed } from '../case';
import {
  CONDITIONING,
  HEAVY_A,
  HEAVY_B,
  LAST_MONDAY,
  LAST_TUESDAY,
  LAST_WEDNESDAY,
  MOVE_SOURCE,
  moved,
  moverOf,
  refused,
  TODAY,
  TUESDAY,
} from '../moves';

/**
 * **RG44: a missed workout moved to today, then back to the day it was missed** (spec P2, the move-home
 * exception to `past_day`). It lands even where two others were moved, using no place of the cap, and
 * those two stay. Any other past day is `past_day`; past the window the move home is `out_of_window`;
 * and a ✓ on the restored day is `closed_day`.
 */

export const rg44: Case = {
  ...MOVE_SOURCE,
  id: 'RG44',
  runners: ['real', 'fake'],
  async steps(t) {
    const heavyA = await moverOf(t, HEAVY_A);
    expect(await heavyA(LAST_MONDAY, TODAY)).toStrictEqual(moved(LAST_MONDAY, TODAY));
    expect(await heavyA(LAST_MONDAY, LAST_TUESDAY)).toStrictEqual(refused('past_day'));
    expect(await heavyA(LAST_MONDAY, LAST_MONDAY)).toStrictEqual(moved(TODAY, LAST_MONDAY));
    // The fake's today does not change and it holds no Monday: the rest is the real runner's.
    if (!t.stored) return;

    // On Monday itself, two others are moved onto it.
    t.setToday!(LAST_MONDAY);
    const heavyB = await moverOf(t, HEAVY_B);
    const conditioning = await moverOf(t, CONDITIONING);
    await heavyB(LAST_WEDNESDAY, LAST_MONDAY);
    await conditioning(LAST_TUESDAY, LAST_MONDAY);
    const others = (await t.stored.moves()).slice(1);
    expect(others.map((m) => m.toDay)).toStrictEqual([LAST_MONDAY, LAST_MONDAY]);
    t.setToday!(TODAY);
    await heavyA(LAST_MONDAY, TODAY);
    expect(await heavyA(LAST_MONDAY, LAST_MONDAY)).toStrictEqual(moved(TODAY, LAST_MONDAY));
    expect((await t.stored.moves()).slice(1, 3)).toStrictEqual(others);

    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, 'Goblet squat');
    const before = await t.stored.counts();
    expect(
      await t.day.logRow({
        clientId: newId(),
        profilePublicId: plan.profilePublicId,
        day: LAST_MONDAY,
        workoutPublicId: workout.workoutPublicId!,
        prescriptionPublicId: item.prescriptionPublicId!,
        set: 1,
        values: { quantities: [] },
      }),
    ).toStrictEqual({ ok: false, reason: 'closed_day' });
    expect(await t.stored.counts()).toStrictEqual(before);

    // Eight days after it was due, it no longer goes home.
    await heavyA(LAST_MONDAY, TODAY);
    t.setToday!(TUESDAY);
    expect(await heavyA(LAST_MONDAY, LAST_MONDAY)).toStrictEqual(refused('out_of_window'));
  },
};
