import { newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed } from '../case';
import {
  HEAVY_A,
  MOVE_SOURCE,
  moved,
  moverOf,
  NEXT_FRIDAY,
  refused,
  SUNDAY,
  TODAY,
} from '../moves';

/**
 * **RG38: a moved workout that was started stays** (spec § Workout occurrences). Move back and a move
 * to another day are both `started`, with the set live and again once it is un-ticked: an un-ticked set
 * still counts. No row is superseded or cleared.
 */

export const rg38: Case = {
  ...MOVE_SOURCE,
  id: 'RG38',
  runners: ['real'],
  only: 'the fake holds one day, and this case acts on or reads another',
  async steps(t) {
    const heavyA = await moverOf(t, HEAVY_A);
    expect(await heavyA(NEXT_FRIDAY, TODAY)).toStrictEqual(moved(NEXT_FRIDAY, TODAY));
    const before = await t.stored!.moves();
    const plan = await t.readDay(TODAY);
    const { workout, item } = itemNamed(plan, 'Goblet squat');
    const tick = await t.day.logRow({
      clientId: newId(),
      profilePublicId: plan.profilePublicId,
      day: TODAY,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
      set: 1,
      values: { quantities: [] },
    });
    if (!tick.ok) throw new Error(`the ✓ was refused: ${tick.reason}`);

    const bothStay = async () => {
      expect(await heavyA(NEXT_FRIDAY, NEXT_FRIDAY)).toStrictEqual(refused('started'));
      expect(await heavyA(NEXT_FRIDAY, SUNDAY)).toStrictEqual(refused('started'));
    };
    await bothStay();
    const { profilePublicId, day } = plan;
    expect(
      await t.day.untickRow({ profilePublicId, day, entryPublicId: tick.entryPublicId }),
    ).toMatchObject({ ok: true });
    await bothStay();
    expect(await t.stored!.moves()).toStrictEqual(before);
  },
};
