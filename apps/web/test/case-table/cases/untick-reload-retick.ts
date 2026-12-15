import { newId, type RowValues } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **The L5 contract case** (spec L5, K5; chunk 2b): ✓ a set with a typed number, un-tick it, and
 * read the day afresh, as a reload does. The row is not logged and carries what it held in
 * `unticked`, values and origins. A ✓ that sends those numbers unchanged stores the set it had:
 * the read after it equals the read after the first ✓, the entry id excepted (L5: "ids and
 * `client_id` excepted"), and on the real runner the live stored rows are equal too.
 *
 * RG07 is this with a copied set; it waits on the copy (`copied-fill`, chunk 2c).
 */

const ITEM = 'Wall sit';
/** 40 seconds where 45 are prescribed: typed. */
const SENT: RowValues = { quantities: [{ slot: 'primary', unit: 'sec', value: 40 }] };
const ORIGINS = { quantities: [{ slot: 'primary', origin: 'typed' }] };

export const untickReloadRetick: Case = {
  id: 'untick-reload-retick',
  action: 'logRow',
  layer: 'action',
  as: 'owner',
  from: 'today-two-programs',
  runners: ['real', 'fake'],
  async steps(t) {
    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, ITEM);
    expect(item.prescribedText).toBe('3 × 45 s');
    // Its last time's numbers (`previous`) are the seed's, and stay as they are throughout.
    const { previous } = rowOf(item, 1);
    expect(rowOf(item, 1)).toStrictEqual({ set: 1, previous, logged: null });
    const tick = {
      profilePublicId: plan.profilePublicId,
      day: plan.day,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
      set: 1,
      values: SENT,
    };

    // 1. ✓ 40 s.
    const first = await t.day.logRow({ ...tick, clientId: newId() });
    if (!first.ok) throw new Error(`the ✓ was refused: ${first.reason}`);
    const loggedFirst = rowOf(itemNamed(await t.readDay(), ITEM).item, 1);
    expect(loggedFirst).toStrictEqual({
      set: 1,
      previous,
      logged: {
        entryPublicId: first.entryPublicId,
        values: SENT,
        prescribedText: item.prescribedText,
        origins: ORIGINS,
      },
    });
    const storedFirst = await t.stored?.sets(first.entryPublicId);

    // 2. Un-tick, then read afresh: not logged, holding the numbers and their origin.
    const unticked = await t.day.untickRow({
      profilePublicId: plan.profilePublicId,
      day: plan.day,
      entryPublicId: first.entryPublicId,
    });
    if (!unticked.ok) throw new Error(`the un-tick was refused: ${unticked.reason}`);
    const held = itemNamed(await t.readDay(), ITEM);
    expect(rowOf(held.item, 1)).toStrictEqual({
      set: 1,
      previous,
      logged: null,
      unticked: { values: SENT, origins: ORIGINS },
    });
    // Only the un-ticked set holds anything: its neighbours were never logged.
    expect(held.item.rows.filter((r) => r.unticked).map((r) => r.set)).toStrictEqual([1]);
    expect(held.workout.progress).toStrictEqual(itemNamed(plan, ITEM).workout.progress);

    // 3. ✓ with the held numbers, under a new clientId, as a reloaded screen sends it.
    const again = await t.day.logRow({ ...tick, clientId: newId() });
    if (!again.ok) throw new Error(`the second ✓ was refused: ${again.reason}`);
    expect(again).toStrictEqual({ ok: true, entryPublicId: again.entryPublicId, values: SENT });
    const loggedAgain = rowOf(itemNamed(await t.readDay(), ITEM).item, 1);
    expect(loggedAgain).toStrictEqual({
      ...loggedFirst,
      logged: { ...loggedFirst.logged!, entryPublicId: again.entryPublicId },
    });
    if (t.stored && storedFirst) {
      const live = (sets: typeof storedFirst) =>
        sets
          .filter((s) => s.live)
          .map((s) => ({ ...s, quantities: s.quantities.filter((q) => q.live) }));
      expect(live(await t.stored.sets(again.entryPublicId))).toStrictEqual(live(storedFirst));
    }
  },
};
