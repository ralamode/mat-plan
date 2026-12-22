import { newId, type RowValues } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **RG20: a replayed ✓ refills nothing** (spec § Replay contract; chunk 2c). Set 2 copies set 1's 10
 * reps; set 1 is then changed to 12; set 2's ✓ arrives again under the same `clientId`, as a lost
 * answer's retry does. It answers what it answered first, and the row still holds 10, `copied` from
 * set 1. A writer that worked the copy out again would store or answer 12.
 */

const ITEM = 'Split squat';
const at15 = (reps: number): RowValues => ({
  reps,
  quantities: [{ slot: 'primary', unit: 'lb', value: 15 }],
});

export const rg20: Case = {
  id: 'RG20',
  action: 'logRow',
  layer: 'action',
  as: 'owner',
  from: 'today-two-programs',
  runners: ['real', 'fake'],
  async steps(t) {
    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, ITEM);
    expect(item.prescribedText).toBe('3 × 8 @ 15 lb');
    const tick = {
      profilePublicId: plan.profilePublicId,
      day: plan.day,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
    };

    const first = await t.day.logRow({ ...tick, clientId: newId(), set: 1, values: at15(10) });
    if (!first.ok) throw new Error(`set 1's ✓ was refused: ${first.reason}`);
    const write = { ...tick, clientId: newId(), set: 2, values: { quantities: [] } };
    const second = await t.day.logRow(write);
    if (!second.ok) throw new Error(`set 2's ✓ was refused: ${second.reason}`);
    const { entryPublicId } = second;
    expect(second).toStrictEqual({ ok: true, entryPublicId, values: at15(10) });

    const amended = await t.day.amendRow({
      profilePublicId: plan.profilePublicId,
      entryPublicId: first.entryPublicId,
      values: at15(12),
    });
    expect(amended).toMatchObject({ ok: true, values: at15(12) });
    const before = await t.stored?.counts();

    expect(await t.day.logRow(write)).toStrictEqual(second);

    const { item: after } = itemNamed(await t.readDay(), ITEM);
    expect(rowOf(after, 1).logged?.values).toStrictEqual(at15(12));
    expect(rowOf(after, 2).logged).toStrictEqual({
      entryPublicId,
      values: at15(10),
      prescribedText: item.prescribedText,
      origins: {
        reps: { origin: 'copied', set: 1 },
        quantities: [{ slot: 'primary', origin: 'prescribed' }],
      },
    });
    expect(await t.stored?.counts()).toStrictEqual(before);
    if (t.stored) expect(await t.stored.sets(entryPublicId)).toHaveLength(1);
  },
};
