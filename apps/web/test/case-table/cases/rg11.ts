import { newId, type RowValues } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **RG11: ✓ a plain Check item** (spec K4). A Check has no number, so nothing has an origin: the
 * stored set holds none and the day's read carries no `origins` block for the row. A writer that
 * stored an origin for a number that is not there fails on the read, and on the real runner on the
 * stored columns too.
 *
 * On yesterday (`heavy-a-supersets`, the second athlete): today's Checks are logged in the seed.
 */

const ITEM = 'Watch one technique clip';
const SENT: RowValues = { quantities: [] };

export const rg11: Case = {
  id: 'RG11',
  action: 'logRow',
  layer: 'action',
  as: 'owner',
  from: 'heavy-a-supersets',
  runners: ['real', 'fake'],
  async steps(t) {
    const plan = await t.readDay();
    expect(plan.writable).toBe(true);
    const { workout, item } = itemNamed(plan, ITEM);
    expect(item.trackingType).toBe('check');
    expect(rowOf(item, 1).logged).toBeNull();

    const ticked = await t.day.logRow({
      clientId: newId(),
      profilePublicId: plan.profilePublicId,
      day: plan.day,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
      set: 1,
      values: SENT,
    });
    if (!ticked.ok) throw new Error(`the ✓ was refused: ${ticked.reason}`);
    const { entryPublicId } = ticked;
    expect(ticked).toStrictEqual({ ok: true, entryPublicId, values: SENT });

    // No `origins` key at all: `toStrictEqual` fails on one that is present, even empty.
    expect(rowOf(itemNamed(await t.readDay(), ITEM).item, 1).logged).toStrictEqual({
      entryPublicId,
      values: SENT,
      prescribedText: item.prescribedText,
    });
    if (t.stored) {
      const sets = await t.stored.sets(entryPublicId);
      expect(sets.map((s) => [s.repsOrigin, s.repsOriginSet, s.quantities])).toStrictEqual([
        [null, null, []],
      ]);
    }
  },
};
