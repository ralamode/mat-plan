import { newId, type RowValues } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **RG07: un-tick a copied set, reload, ✓ it unchanged** (spec L4, L5; chunk 2c). Set 2, left empty
 * after set 1's 12 reps, stores 12 `copied` from set 1. Un-ticked and read afresh, it holds that
 * number and where it came from; the ✓ a reloaded screen sends with it unchanged stores `copied`
 * from set 1 again, never `typed`. The load is the prescription's throughout: G1a copies no load.
 *
 * `untick-reload-retick` is the same trip with a typed number. On yesterday, the first athlete's: RG20
 * has the second's, and RG08 today's sets by reps (each case owns its rows).
 */

const ITEM = 'Goblet squat';
const SET_1: RowValues = { reps: 12, quantities: [{ slot: 'primary', unit: 'lb', value: 35 }] };
/** What an untouched set 2 stores: set 1's reps, and the prescription's 30 lb, not set 1's 35. */
const COPIED: RowValues = { reps: 12, quantities: [{ slot: 'primary', unit: 'lb', value: 30 }] };
const ORIGINS = {
  reps: { origin: 'copied', set: 1 },
  quantities: [{ slot: 'primary', origin: 'prescribed' }],
};

export const rg07: Case = {
  id: 'RG07',
  action: 'logRow',
  layer: 'action',
  as: 'owner',
  from: 'yesterday-half-done',
  runners: ['real', 'fake'],
  async steps(t) {
    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, ITEM);
    expect(item.prescribedText).toBe('3 × 10 @ 30 lb');
    expect([1, 2].map((set) => rowOf(item, set).logged)).toStrictEqual([null, null]);
    const tick = async (set: number, values: RowValues) => {
      const answer = await t.day.logRow({
        clientId: newId(),
        profilePublicId: plan.profilePublicId,
        day: plan.day,
        workoutPublicId: workout.workoutPublicId!,
        prescriptionPublicId: item.prescriptionPublicId!,
        set,
        values,
      });
      if (!answer.ok) throw new Error(`the ✓ on set ${set} was refused: ${answer.reason}`);
      return answer;
    };
    const set2 = async () => rowOf(itemNamed(await t.readDay(), ITEM).item, 2);
    const loggedAs = (entryPublicId: string) => ({
      entryPublicId,
      values: COPIED,
      prescribedText: item.prescribedText,
      origins: ORIGINS,
    });

    // 1. Set 1 typed, set 2 untouched.
    await tick(1, SET_1);
    const copied = await tick(2, { quantities: [] });
    expect(copied.values).toStrictEqual(COPIED);
    expect((await set2()).logged).toStrictEqual(loggedAs(copied.entryPublicId));

    // 2. Un-tick set 2 and read afresh: it holds the copy, and the set it came from.
    const unticked = await t.day.untickRow({
      profilePublicId: plan.profilePublicId,
      day: plan.day,
      entryPublicId: copied.entryPublicId,
    });
    if (!unticked.ok) throw new Error(`the un-tick was refused: ${unticked.reason}`);
    const held = await set2();
    expect(held.logged).toBeNull();
    expect(held.unticked).toStrictEqual({ values: COPIED, origins: ORIGINS });

    // 3. ✓ with the held numbers, as the reloaded screen sends them.
    const again = await tick(2, held.unticked!.values);
    expect(again.values).toStrictEqual(COPIED);
    expect((await set2()).logged).toStrictEqual(loggedAs(again.entryPublicId));
    // Real only: the columns themselves.
    if (t.stored) {
      const live = (await t.stored.sets(again.entryPublicId)).filter((s) => s.live);
      expect(live.map((s) => [s.reps, s.repsOrigin, s.repsOriginSet])).toStrictEqual([
        [12, 'copied', 1],
      ]);
    }
  },
};
