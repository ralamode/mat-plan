import { and, eq, sql } from 'drizzle-orm';

import {
  type AudienceStatementVersion,
  HOUSEHOLD_ROLE,
  isCurrentAudienceStatement,
  newId,
  SETUP_PUBLIC_REFUSAL,
} from '@mat-plan/shared';

import { schema } from '../../client';
import { isLiveMembership } from '../../queries/household-membership';
import {
  isUsableJoinAdmission,
  normalizeAdmissionEmail,
  unusedJoinAdmissionFor,
} from '../../queries/setup/admission';
import {
  ADMISSION_USED_CLIENT_ID_UNIQUE_INDEX,
  HOUSEHOLD_MEMBER_CLERK_USER_UNIQUE_INDEX,
} from '../../schema';
import { type Executor, setLocalLockTimeout } from '../executor';
import { insertHouseholdMember } from '../ownership';
import { isUniqueViolationOn } from '../unique-violation';
import { joinScope } from './scope';
import { clientIdSpent } from './setup-household';

/**
 * **Joining a group from an invite, and declining one** (`JOIN-1`; `docs/plans/beta1-join.md` J2). An
 * invite is a JOIN admission: an unused row with its household, its own `public_id` and its sender set.
 *
 * Shaped as `setup-household.ts` is, whose docblock has the reasoning both share: an answer that needs
 * no Clerk read, one transaction, and a race lost answered by re-reading outside it. No Clerk code
 * here: the DAL hands in the verified primary email.
 *
 * **Lock order, for every writer of an invite: the household, then the admission.** The erasure takes
 * the household before it reaches admissions, so the reverse order would deadlock. **A writer that
 * removes or demotes a member takes the household first too:** a join asks whether the sender is still
 * an owner, and only that lock makes it wait for the answer.
 */

/** What a join answers: setup's public words, since nothing about an invite has a word of its own. */
export type JoinHouseholdOutcome =
  | { ok: true; existed: false; joined: true }
  | { ok: true; existed: true }
  | {
      ok: false;
      reason:
        | typeof SETUP_PUBLIC_REFUSAL.not_linked
        | typeof SETUP_PUBLIC_REFUSAL.not_found
        | typeof SETUP_PUBLIC_REFUSAL.in_another_group
        | typeof SETUP_PUBLIC_REFUSAL.statement_outdated;
    };

type Caller = { clerkUserId: string; clientId: string; inviteId: string };

/** The one answer for an invite that cannot be used, whatever the reason. */
const NOT_LINKED = { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_linked } as const;

/**
 * **The answers that need no Clerk read, in J2's order:**
 *
 * 1. **The replay:** the invite, used under this `clientId`, whose household is among the caller's live
 *    memberships → the identical first answer. The same `clientId` with another `inviteId` is not one
 *    (mutation 1246).
 * 2. **An adult who already belongs to a group:** the invite's → `existed: true`, nothing written, so
 *    their role is untouched; anything else → `in_another_group`. A membership whose household is
 *    soft-deleted counts, because `uq_household_members_clerk_user` still holds it. If that household
 *    is the invite's own, the answer is `in_another_group` too: there is no group left to open.
 *
 * Otherwise `null`. One statement, so one snapshot answers both (`setupAnswerWithoutClerk` has why).
 */
export async function joinAnswerWithoutClerk(
  exec: Executor,
  caller: Caller,
): Promise<JoinHouseholdOutcome | null> {
  const mine = and(
    eq(schema.householdMembers.clerkUserId, caller.clerkUserId),
    isLiveMembership(),
    eq(schema.admissions.publicId, caller.inviteId),
  );
  const invitesHousehold = sql`select 1 from ${schema.admissions}
    join ${schema.householdMembers}
      on ${schema.householdMembers.householdId} = ${schema.admissions.householdId}
    join ${schema.households} on ${schema.households.id} = ${schema.admissions.householdId}
    where ${mine}`;
  const [known] = (
    (await exec.execute(sql`
      select exists(${invitesHousehold}
               and ${eq(schema.admissions.usedClientId, caller.clientId)}) as replay,
             exists(${invitesHousehold}) as here,
             exists(select 1 from ${schema.householdMembers}
               where ${eq(schema.householdMembers.clerkUserId, caller.clerkUserId)}
                 and ${schema.householdMembers.deletedAt} is null) as anywhere
    `)) as unknown as { rows: { replay: boolean; here: boolean; anywhere: boolean }[] }
  ).rows;
  if (known!.replay) return { ok: true, existed: false, joined: true };
  if (known!.here) return { ok: true, existed: true };
  if (known!.anywhere) return { ok: false, reason: SETUP_PUBLIC_REFUSAL.in_another_group };
  return null;
}

/**
 * **Join the group an invite is for, once** (J2). `verifiedPrimaryEmail` is the caller's own, or `null`.
 *
 * One transaction, after `lock_timeout`:
 *
 * 1. {@link joinAnswerWithoutClerk} again: a submit in another tab may have committed since the DAL
 *    asked.
 * 2. The 13+ statement: not the current version → `statement_outdated`, before the invite is read, so
 *    the answer tells nothing about it.
 * 3. The invite: none usable for this id and address → `not_linked`. Usable, but the `clientId` is
 *    spent on another row → `not_found`, and the screen reloads for a new id.
 * 4. **The household, locked `FOR SHARE`,** which a soft delete and an erasure wait for. ⚠️ Not
 *    `FOR KEY SHARE`: that lets a soft delete through (mutation 1249, a race patch).
 * 5. **The invite, consumed in one conditional statement** that asks {@link isUsableJoinAdmission}
 *    again, under the lock and by the clock. Postgres asks again after a wait only if the row changed,
 *    as every cancel does; an invite that simply runs out while an unchanged row is held can still be
 *    used, late by `LOCK_TIMEOUT` at most. It clears the address and the sender, and keeps
 *    `public_id`, by which a replay knows a join.
 * 6. **The membership,** an owner's, with the ticked statement, in the household step 5 returned. The
 *    request never names a household.
 *
 * No row at step 5, or a `23505` on either index: everything is rolled back, then the answer is read
 * again outside the transaction, so a double submit answers as its winner did.
 *
 * ⚠️ **Owed:** a refusal while the group's deletion is pending. `DEL-1` makes the record of one;
 * whichever lands second adds the check under step 4's lock (J8, `owed.test.ts`).
 */
export async function joinHousehold(
  exec: Executor,
  input: Caller & {
    verifiedPrimaryEmail: string | null;
    audienceStatement: AudienceStatementVersion;
  },
): Promise<JoinHouseholdOutcome> {
  const caller: Caller = {
    clerkUserId: input.clerkUserId,
    clientId: input.clientId.toLowerCase(),
    inviteId: input.inviteId.toLowerCase(),
  };
  const email =
    input.verifiedPrimaryEmail === null
      ? null
      : normalizeAdmissionEmail(input.verifiedPrimaryEmail);

  let lost: unknown;
  try {
    return await exec.transaction(async (tx) => {
      await setLocalLockTimeout(tx);
      const known = await joinAnswerWithoutClerk(tx, caller);
      if (known) return known;
      if (!isCurrentAudienceStatement(input.audienceStatement)) {
        return { ok: false, reason: SETUP_PUBLIC_REFUSAL.statement_outdated };
      }
      const invite = await readInvite(tx, caller, email);
      if ('answer' in invite) return invite.answer;
      // `readInvite` answers a null email, so a usable invite has an address.
      await consumeInvite(tx, caller, email!, invite.householdId, input.audienceStatement);
      return { ok: true, existed: false, joined: true };
    });
  } catch (e) {
    if (!(e instanceof LostInvite) && !isUniqueViolationOn(e, LOST_RACE_INDEXES)) throw e;
    lost = e;
  }

  const known = await joinAnswerWithoutClerk(exec, caller);
  if (known) return known;
  if (lost instanceof LostInvite) return NOT_LINKED;
  const invite = await readInvite(exec, caller, email);
  if ('answer' in invite) return invite.answer;
  // A `23505` whose winner rolled back: no true answer to give, so it is thrown, as setup does.
  throw lost;
}

/** The unique indexes a lost join can hit: the adult became a member, or the `clientId` was spent. */
const LOST_RACE_INDEXES = [
  HOUSEHOLD_MEMBER_CLERK_USER_UNIQUE_INDEX,
  ADMISSION_USED_CLIENT_ID_UNIQUE_INDEX,
];

/** Thrown inside the transaction when the conditional update consumed nothing: rolls it back. */
class LostInvite extends Error {}

/**
 * Step 3: the household to lock, or the refusal. A refusal is confirmed by asking
 * {@link joinAnswerWithoutClerk} once more after the reads, since a submit that commits between them
 * shows as a used invite (setup's `refusalBeforeWriting` has the case).
 */
async function readInvite(
  exec: Executor,
  caller: Caller,
  email: string | null,
): Promise<{ householdId: number } | { answer: JoinHouseholdOutcome }> {
  const [usable] =
    email === null
      ? []
      : await exec
          .select({ householdId: schema.admissions.householdId })
          .from(schema.admissions)
          .where(
            and(eq(schema.admissions.publicId, caller.inviteId), isUsableJoinAdmission(email)),
          );
  if (usable && !(await clientIdSpent(exec, caller.clientId))) {
    return { householdId: usable.householdId! };
  }
  const refusal = usable
    ? ({ ok: false, reason: SETUP_PUBLIC_REFUSAL.not_found } as const)
    : NOT_LINKED;
  return { answer: (await joinAnswerWithoutClerk(exec, caller)) ?? refusal };
}

/** Steps 4 to 6. */
async function consumeInvite(
  tx: Executor,
  caller: Caller,
  email: string,
  householdId: number,
  audienceStatement: AudienceStatementVersion,
): Promise<void> {
  // No `deleted_at` here: the predicate below is the one check that the group is live.
  await tx
    .select({ id: schema.households.id })
    .from(schema.households)
    .where(eq(schema.households.id, householdId))
    .for('share');
  const [used] = await tx
    .update(schema.admissions)
    .set({
      usedAt: sql`now()`,
      usedClientId: caller.clientId,
      email: null,
      invitedByMemberId: null,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(schema.admissions.publicId, caller.inviteId),
        eq(schema.admissions.householdId, householdId),
        isUsableJoinAdmission(email),
      ),
    )
    .returning({ householdId: schema.admissions.householdId });
  if (!used) throw new LostInvite();
  await insertHouseholdMember(
    tx,
    joinScope(used.householdId!),
    { publicId: newId(), clerkUserId: caller.clerkUserId, role: HOUSEHOLD_ROLE.owner },
    { kind: 'ticked', version: audienceStatement },
  );
}

/**
 * **Decline an invite: it is dead once this commits** (J2). Ends it now and gives it a new `public_id`,
 * so no open screen can use it, for the adult whose verified address it was sent to. Another address,
 * an unknown id, a used invite and a second decline all change nothing, and the caller is told the same
 * success in each.
 *
 * Answers the ended row's internal id, or `null`: the row still holds the address, and Clerk may hold
 * an invitation for it. ⚠️ **Deleting both is Cancel's second half, which `JOIN-1` PR 3 builds** over the
 * admit lock, and a decline must run it before any screen offers one. Until then the weekly purge would
 * be what removes them.
 *
 * It takes no household lock: it touches one admission row and never waits while holding it.
 */
export async function declineInvite(
  exec: Executor,
  input: { inviteId: string; verifiedPrimaryEmail: string | null },
): Promise<{ endedAdmissionId: number | null }> {
  const email = input.verifiedPrimaryEmail;
  if (email === null) return { endedAdmissionId: null };
  return exec.transaction(async (tx) => {
    await setLocalLockTimeout(tx);
    const [ended] = await tx
      .update(schema.admissions)
      .set({
        // Never later than it was: an invite that already ended keeps its purge date.
        expiresAt: sql`least(${schema.admissions.expiresAt}, clock_timestamp())`,
        publicId: newId(),
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schema.admissions.publicId, input.inviteId.toLowerCase()),
          unusedJoinAdmissionFor(email),
        ),
      )
      .returning({ id: schema.admissions.id });
    return { endedAdmissionId: ended?.id ?? null };
  });
}
