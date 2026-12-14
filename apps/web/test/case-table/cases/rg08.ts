import { newId, type RowValues } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **RG08: type the prescribed value** (spec K4, L3). A ✓ whose numbers equal the prescription's,
 * typed, stores them `typed`, never `prescribed`: `prescribed` is for a number the server filled in.
 * Both numbers of a weighted set are typed, so a writer that marked either one `prescribed` because
 * it matched fails here. The day's read hands the origins back beside the values (chunk 2b).
 */

const ITEM = 'Split squat';
/** `3 × 8 @ 15 lb`: exactly the prescription, typed. */
const SENT: RowValues = { reps: 8, quantities: [{ slot: 'primary', unit: 'lb', value: 15 }] };
const ORIGINS = { reps: { origin: 'typed' }, quantities: [{ slot: 'primary', origin: 'typed' }] };

export const rg08: Case = {
  id: 'RG08',
  action: 'logRow',
  layer: 'action',
  as: 'owner',
  from: 'today-two-programs',
  runners: ['real', 'fake'],
  async steps(t) {
    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, ITEM);
    expect(item.prescribedText).toBe('3 × 8 @ 15 lb');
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

    expect(rowOf(itemNamed(await t.readDay(), ITEM).item, 1).logged).toStrictEqual({
      entryPublicId,
      values: SENT,
      prescribedText: item.prescribedText,
      origins: ORIGINS,
    });
    // Real only: the columns themselves, so a read that made `typed` up would not be enough.
    if (t.stored) {
      const sets = await t.stored.sets(entryPublicId);
      expect(sets.map((s) => [s.repsOrigin, s.quantities.map((q) => q.origin)])).toStrictEqual([
        ['typed', ['typed']],
      ]);
    }
  },
};
