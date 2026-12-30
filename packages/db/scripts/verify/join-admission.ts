import { HOUSEHOLD_ROLE, newId } from '@mat-plan/shared';

import { schema } from '../../src/client';
import type { Executor } from '../../src/writers/executor';

/**
 * What an unused join admission of household `householdId` must hold beside its email and end date
 * (`admissions_join_shape_check`): the household, its own public id, and its sender, a new member of
 * that household. Spread into an `admissions` insert. No writer makes one yet (`docs/plans/beta1-join.md`
 * PR 3), so every fixture and proof that needs an invite starts from this.
 */
export async function joinAdmissionValues(
  exec: Executor,
  householdId: number,
): Promise<{ householdId: number; publicId: string; invitedByMemberId: number }> {
  const publicId = newId();
  const [sender] = await exec
    .insert(schema.householdMembers)
    .values({
      publicId: newId(),
      householdId,
      clerkUserId: `user_invitesender${publicId}`,
      role: HOUSEHOLD_ROLE.owner,
    })
    .returning({ id: schema.householdMembers.id });
  return { householdId, publicId, invitedByMemberId: sender!.id };
}
