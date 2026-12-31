import { newId, type RowValues } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **A Change from an out-of-date screen is not saved** (`rowAmendSchema`'s `seenValues`). One phone
 * changes a set from 25 lb to 35; another, still showing 25, changes it to 30. The 35 stays, and the
 * answer is the row as stored with `applied: false`. What is still saved: the same Change retried
 * after a lost answer, one from the number stored now, and one from a page that sends no `seenValues`.
 */

const ITEM = 'DB bench press';
const SET = 1;
const at = (value: number, reps = 8): RowValues => ({
  reps,
  quantities: [{ slot: 'primary', unit: 'lb', value }],
});

export const changeStale: Case = {
  id: 'change-stale',
  action: 'amendRow',
  layer: 'action',
  as: 'owner',
  from: 'heavy-a-supersets',
  runners: ['real', 'fake'],
  async steps(t) {
    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, ITEM);
    expect(rowOf(item, SET).logged).toBeNull();
    const logged = await t.day.logRow({
      clientId: newId(),
      profilePublicId: plan.profilePublicId,
      day: plan.day,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
      set: SET,
      values: at(25),
    });
    if (!logged.ok) throw new Error(`the ✓ was refused: ${logged.reason}`);
    const { entryPublicId } = logged;
    const change = (values: RowValues, seenValues?: RowValues) =>
      t.day.amendRow!({
        profilePublicId: plan.profilePublicId,
        entryPublicId,
        values,
        ...(seenValues ? { seenValues } : {}),
      });
    const saved = (values: RowValues) => ({ ok: true, entryPublicId, values });
    const stored = async () => rowOf(itemNamed(await t.readDay(), ITEM).item, SET).logged?.values;

    expect(await change(at(35), at(25))).toStrictEqual(saved(at(35)));
    // The same Change again, its first answer lost: accepted, though 25 is no longer stored.
    expect(await change(at(35), at(25))).toStrictEqual(saved(at(35)));

    for (const seen of [at(25), at(35, 7)]) {
      expect(await change(at(30), seen)).toStrictEqual({ ...saved(at(35)), applied: false });
      expect(await stored()).toStrictEqual(at(35));
    }

    expect(await change(at(30), at(35))).toStrictEqual(saved(at(30)));
    expect(await change(at(40))).toStrictEqual(saved(at(40)));
    expect(await stored()).toStrictEqual(at(40));
  },
};
