import { newId, type RowValues } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **RG37: a ✓ retried after its row was changed** (spec § Replay contract, § Delta 7; chunk 2w 2w7).
 * The ✓'s first answer is lost, the set is changed from 10 reps to 7, and the first ✓ arrives again
 * under the same `clientId`. It answers the changed row with `applied: false`, and writes nothing: a
 * writer that answered as if this ✓ were still the row's last write would leave out `applied`, and
 * one that refilled would store 10 again.
 *
 * Set 3, on yesterday, the second athlete's: RG20 has sets 1 and 2 (each case owns its rows).
 */

const ITEM = 'Goblet squat';
const SET = 3;
const at30 = (reps: number): RowValues => ({
  reps,
  quantities: [{ slot: 'primary', unit: 'lb', value: 30 }],
});

export const rg37: Case = {
  id: 'RG37',
  action: 'logRow',
  layer: 'action',
  as: 'owner',
  from: 'heavy-a-supersets',
  runners: ['real', 'fake'],
  async steps(t) {
    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, ITEM);
    expect(rowOf(item, SET).logged).toBeNull();
    const write = {
      clientId: newId(),
      profilePublicId: plan.profilePublicId,
      day: plan.day,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
      set: SET,
      values: at30(10),
    };

    const first = await t.day.logRow(write);
    if (!first.ok) throw new Error(`the ✓ was refused: ${first.reason}`);
    const { entryPublicId } = first;
    // Control: retried before the change, it is the identical first answer, with no `applied`.
    expect(await t.day.logRow(write)).toStrictEqual(first);

    const amended = await t.day.amendRow!({
      profilePublicId: plan.profilePublicId,
      entryPublicId,
      values: at30(7),
    });
    expect(amended).toStrictEqual({ ok: true, entryPublicId, values: at30(7) });
    const before = await t.stored?.counts();

    expect(await t.day.logRow(write)).toStrictEqual({
      ok: true,
      entryPublicId,
      values: at30(7),
      applied: false,
    });

    const { item: after } = itemNamed(await t.readDay(), ITEM);
    expect(rowOf(after, SET).logged).toMatchObject({ entryPublicId, values: at30(7) });
    expect(await t.stored?.counts()).toStrictEqual(before);
    if (t.stored) expect(await t.stored.sets(entryPublicId)).toHaveLength(1);
  },
};
