import { newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **E4, the actor is real**: a valid ✓ on the owner's athlete, by a login that belongs to no
 * household, answers `not_found` and writes nothing. If the runner ignored `as`, this case would log
 * a row. Real only: the fakes have no session.
 */

const ITEM = 'Inverted row';

export const noHouseholdTick: Case = {
  id: 'no-household-tick',
  action: 'logRow',
  layer: 'action',
  as: 'no-household',
  from: 'today-two-programs',
  runners: ['real'],
  only: 'the fakes have no session, so a login cannot be anyone but the owner there',
  async steps(t) {
    const { session, stored } = t;
    if (!session || !stored) throw new Error('E4 needs the real transport');

    // Read as the owner: the target row exists and is unlogged.
    const before = await t.readDay();
    const { workout, item } = itemNamed(before, ITEM);
    expect(rowOf(item, 1).logged).toBeNull();
    const countsBefore = await stored.counts();

    // Signed in as somebody, who has no household.
    expect(await session.userId()).not.toBeNull();
    expect(await session.memberships()).toBe(0);

    const answer = await t.day.logRow({
      clientId: newId(),
      profilePublicId: before.profilePublicId,
      day: before.day,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
      set: 1,
      values: { reps: 8, quantities: [] },
    });
    expect(answer).toStrictEqual({ ok: false, reason: 'not_found' });

    // Read again as the owner: the day, and the stored rows, are as they were.
    expect(await t.readDay()).toStrictEqual(before);
    expect(await stored.counts()).toStrictEqual(countsBefore);
  },
};
