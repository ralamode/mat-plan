import { newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed } from '../case';
import { HEAVY_B, MOVE_SOURCE, moved, moverOf, SUNDAY, TODAY } from '../moves';

/**
 * **RG26: an occurrence moved over a release's first day and logged there** (spec § Across G2's first
 * day). The move keeps both days and the occurrence's own; the set's date is the day it was done, so
 * the day it left has nothing logged. Here the boundary is midnight between Saturday and Sunday.
 */

export const rg26: Case = {
  ...MOVE_SOURCE,
  id: 'RG26',
  runners: ['real'],
  only: 'the fake holds one day, and this case acts on or reads another',
  async steps(t) {
    const heavyB = await moverOf(t, HEAVY_B);
    expect(await heavyB(TODAY, SUNDAY)).toStrictEqual(moved(TODAY, SUNDAY));
    t.setToday!(SUNDAY);
    const plan = await t.readDay(SUNDAY);
    const { workout, item } = itemNamed(plan, 'Push press');
    expect(workout.moved).toMatchObject({ firstDueDay: TODAY, fromDay: TODAY });
    const tick = await t.day.logRow({
      clientId: newId(),
      profilePublicId: plan.profilePublicId,
      day: SUNDAY,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
      set: 1,
      values: { quantities: [] },
    });
    expect(tick).toMatchObject({ ok: true });

    const logged = (p: typeof plan) =>
      p.workouts.flatMap((w) => w.items.flatMap((i) => i.rows.filter((r) => r.logged))).length;
    expect(logged(await t.readDay(SUNDAY))).toBe(1);
    const left = await t.readDay(TODAY);
    expect(logged(left)).toBe(0);
    expect(left.movedAway).toMatchObject([{ firstDueDay: TODAY, toDay: SUNDAY }]);
    expect(await t.stored!.moves()).toMatchObject([
      { firstDueDay: TODAY, fromDay: TODAY, toDay: SUNDAY, superseded: false, clearedBy: null },
    ]);
  },
};
