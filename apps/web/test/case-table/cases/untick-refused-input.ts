import { newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **E3, the first parity case** (contract change C31): an un-tick whose input the schema refuses
 * answers `bad_value` on both runners, and changes nothing. Beta 0's fake answered `not_found`
 * where the action answered `bad_value`; each runner is held to the values written here, which is
 * how the two are held to each other.
 *
 * On the real runner the two refused calls run with the database cut away (control E2 (c)): a
 * refusal needs none, which is why a refusal is never the real runner's proof that it reaches one.
 */

const ITEM = 'Push-ups';
const SENT = { reps: 15, quantities: [] };

export const untickRefusedInput: Case = {
  id: 'untick-refused-input',
  action: 'untickRow',
  layer: 'action',
  as: 'owner',
  from: 'today-two-programs',
  runners: ['real', 'fake'],
  async steps(t) {
    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, ITEM);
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

    const refused = { ok: false, reason: 'bad_value' };
    const run = t.withNoDatabase ?? ((call) => call());
    const untick = { profilePublicId: plan.profilePublicId, day: plan.day, entryPublicId };
    // A day cut short.
    expect(
      await run(() => t.day.untickRow({ ...untick, day: plan.day.slice(0, -1) })),
    ).toStrictEqual(refused);
    // An entry id that is no UUID.
    expect(
      await run(() => t.day.untickRow({ ...untick, entryPublicId: 'not-a-uuid' })),
    ).toStrictEqual(refused);

    // Nothing changed: the row is still logged, under the same entry.
    const row = rowOf(itemNamed(await t.readDay(), ITEM).item, 1);
    expect(row.logged?.entryPublicId).toBe(entryPublicId);
    expect(row.logged?.values).toStrictEqual(SENT);
  },
};
