import { and, asc, eq, gt, isNull, sql, type SQL } from 'drizzle-orm';

import { HOUSEHOLD_ROLE } from '@mat-plan/shared';

import { schema } from '../../client';
import type { Executor } from '../../writers/executor';
import { isLiveMembership } from '../household-membership';

/**
 * **Who may set up a household: the one eligibility predicate** (Beta 1 G1, chunk 2w plan D8; spec
 * K13, O1; `docs/plans/beta1-g1-5a-onboarding-and-ops.md` items 1 and 3).
 *
 * An adult may set up a household when their **verified primary email** holds an **unused,
 * unexpired CREATE admission**: `used_at IS NULL AND household_id IS NULL AND expires_at > now()`,
 * compared by the database's clock. A JOIN admission (issued with `household_id` already set,
 * § Delta 4) is never eligible here (RG48): the `household_id IS NULL` conjunct is what says so.
 *
 * 🔴 **The condition is written once, in {@link isEligibleCreateAdmission}.** The screen resolver's
 * point read ({@link holdsEligibleCreateAdmission}, 2w3 through the DAL), the writer's conditional
 * `UPDATE` (`writers/setup/setup-household.ts`, 2w1) and the admit correction's standing check (2w2)
 * all reach it through this module, so a screen can never offer setup to someone the writer then
 * refuses, or the reverse.
 *
 * A join admission, an invite, has its own predicate, {@link isUsableJoinAdmission} (`JOIN-1`), written
 * once for the same reason.
 *
 * **Every email is compared through {@link normalizeAdmissionEmail}**, which every exported function
 * here applies itself, so no caller can compare a raw address by mistake.
 *
 * ⚠️ **A query here sees an email, a minor's parent's address.** The DAL reads it through
 * `lib/dal/quiet-db-errors.ts` (5a item 6), so a failed statement never prints its parameters.
 */

/**
 * An address as `admissions.email` stores it (K13: lower-cased; `admissions_email_shape_check`):
 * trimmed, then lower-cased. **The one helper** for the setup writer, the screen resolver and the
 * admit correction (5a item 1: "trimmed and lower-cased by the same helper the admit correction
 * uses"). It does not validate: an address the CHECK would refuse simply matches no row.
 */
export function normalizeAdmissionEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** An admission not yet used and with no household: a CREATE admission, live or expired. */
function unusedCreateAdmissionFor(email: string): SQL {
  return and(
    eq(schema.admissions.email, normalizeAdmissionEmail(email)),
    isNull(schema.admissions.usedAt),
    // RG48: a join admission has its household set at issue, so this conjunct refuses it.
    isNull(schema.admissions.householdId),
  )!;
}

/** Not yet expired, by the database's clock (`now()` is the transaction's start). */
function notExpired(): SQL {
  return gt(schema.admissions.expiresAt, sql`now()`);
}

/**
 * **THE predicate: `email` holds an unused, unexpired create admission.** A `WHERE` fragment over
 * `admissions`, for the point read below and for the writer's conditional `UPDATE … RETURNING`, so
 * the read that decides and the write that consumes ask the same question.
 */
export function isEligibleCreateAdmission(email: string): SQL {
  return and(unusedCreateAdmissionFor(email), notExpired())!;
}

/**
 * **The point read: does this verified primary email hold an eligible create admission?** `null`
 * (no verified primary, 5a item 1) is never eligible and reads nothing.
 */
export async function holdsEligibleCreateAdmission(
  exec: Executor,
  verifiedPrimaryEmail: string | null,
): Promise<boolean> {
  if (verifiedPrimaryEmail === null) return false;
  const rows = await exec
    .select({ id: schema.admissions.id })
    .from(schema.admissions)
    .where(isEligibleCreateAdmission(verifiedPrimaryEmail))
    .limit(1);
  return rows.length > 0;
}

/**
 * Where this email's CREATE admission stands, for the writer's refusal word: `eligible` (the
 * predicate above holds), `expired` (an unused create admission whose expiry has passed), or `none`
 * (no address, no admission, or only a join admission: RG48's `no_admission`). A used admission has
 * its email cleared (K13), so no read by email can find one: the writer names `admission_used` from
 * a race it lost, never from here.
 *
 * `uq_admissions_live_create_email` holds at most one unused create admission per email, so the
 * first row is the only one.
 */
export async function createAdmissionStanding(
  exec: Executor,
  verifiedPrimaryEmail: string | null,
): Promise<'eligible' | 'expired' | 'none'> {
  if (verifiedPrimaryEmail === null) return 'none';
  return (await createAdmissionStandingAndEnd(exec, verifiedPrimaryEmail)).standing;
}

/**
 * The same standing, with the end date an eligible admission carries. The admit core reads it to say
 * until when an admission it found, or lost a race to, works (the operator Admit screen plan, D2 and
 * D5). ⚠️ **One statement on purpose:** a setup can consume the admission between two reads, and a
 * date that came back missing from the second would read as "expired", which `--recover` replaces.
 */
export async function createAdmissionStandingAndEnd(
  exec: Executor,
  email: string,
): Promise<{ standing: 'eligible'; expiresAt: Date } | { standing: 'expired' | 'none' }> {
  const [row] = await exec
    .select({
      eligible: sql<boolean>`${isEligibleCreateAdmission(email)}`,
      expiresAt: schema.admissions.expiresAt,
    })
    .from(schema.admissions)
    .where(unusedCreateAdmissionFor(email))
    .limit(1);
  if (!row) return { standing: 'none' };
  return row.eligible
    ? { standing: 'eligible', expiresAt: row.expiresAt }
    : { standing: 'expired' };
}

/** An unused invite (a JOIN admission) for `email`, live or ended. A used row holds no email. */
export function unusedJoinAdmissionFor(email: string): SQL {
  return and(
    eq(schema.admissions.email, normalizeAdmissionEmail(email)),
    isNull(schema.admissions.usedAt),
    sql`${schema.admissions.householdId} IS NOT NULL`,
  )!;
}

/**
 * **THE predicate for an invite: `email` may use it now** (`JOIN-1`, `docs/plans/beta1-join.md` J2).
 * Unused, for this address, not yet ended, and sent by an adult who is still a live owner of a live
 * household, the one the invite is for. So removing an admin, or deleting the group, ends the invites
 * they sent. A `WHERE` fragment over `admissions`, for the list a screen shows
 * ({@link usableInvitesFor}) and for the join's conditional `UPDATE`
 * (`writers/setup/join-household.ts`).
 *
 * 🔴 **`clock_timestamp()`, never `now()`.** `now()` is when the transaction began, so a join that
 * waited for a cancel or a decline to commit would compare against the earlier time and still succeed
 * (mutation 1241).
 */
export function isUsableJoinAdmission(email: string): SQL {
  return and(
    unusedJoinAdmissionFor(email),
    gt(schema.admissions.expiresAt, sql`clock_timestamp()`),
    sql`EXISTS (SELECT 1 FROM ${schema.householdMembers}
      JOIN ${schema.households} ON ${schema.households.id} = ${schema.householdMembers.householdId}
      WHERE ${and(
        eq(schema.householdMembers.id, schema.admissions.invitedByMemberId),
        eq(schema.householdMembers.householdId, schema.admissions.householdId),
        eq(schema.householdMembers.role, HOUSEHOLD_ROLE.owner),
        isLiveMembership(),
      )})`,
  )!;
}

/** An invite its addressee may use now. `senderClerkUserId` is for reading the sender's address. */
export type UsableInvite = {
  readonly publicId: string;
  readonly groupName: string;
  readonly senderClerkUserId: string;
  readonly expiresAt: Date;
};

/**
 * The invites this verified primary email may use now, soonest to end first (J6). `null` (no verified
 * primary) reads nothing.
 *
 * ⚠️ `senderClerkUserId` stays on the server: the DAL reads the sender's verified primary address from
 * Clerk with it, and only that address reaches the invited adult (J1).
 */
export async function usableInvitesFor(
  exec: Executor,
  verifiedPrimaryEmail: string | null,
): Promise<UsableInvite[]> {
  if (verifiedPrimaryEmail === null) return [];
  const rows = await exec
    .select({
      publicId: schema.admissions.publicId,
      groupName: schema.households.name,
      senderClerkUserId: schema.householdMembers.clerkUserId,
      expiresAt: schema.admissions.expiresAt,
    })
    .from(schema.admissions)
    .innerJoin(schema.households, eq(schema.households.id, schema.admissions.householdId))
    .innerJoin(
      schema.householdMembers,
      eq(schema.householdMembers.id, schema.admissions.invitedByMemberId),
    )
    .where(isUsableJoinAdmission(verifiedPrimaryEmail))
    .orderBy(asc(schema.admissions.expiresAt), asc(schema.admissions.id));
  // `admissions_join_shape_check`: an unused row with a household has a public id.
  return rows.map((row) => ({ ...row, publicId: row.publicId! }));
}
