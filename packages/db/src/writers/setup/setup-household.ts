import { and, eq, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';

import {
  type AudienceStatementVersion,
  HOUSEHOLD_ROLE,
  isCurrentAudienceStatement,
  newId,
  SETUP_PUBLIC_REFUSAL,
  SETUP_REFUSAL,
  type SetupRefusal,
} from '@mat-plan/shared';

import { schema } from '../../client';
import { isLiveMembership } from '../../queries/household-membership';
import {
  createAdmissionStanding,
  isEligibleCreateAdmission,
  normalizeAdmissionEmail,
} from '../../queries/setup/admission';
import {
  ADMISSION_USED_CLIENT_ID_UNIQUE_INDEX,
  HOUSEHOLD_MEMBER_CLERK_USER_UNIQUE_INDEX,
} from '../../schema';
import { type Executor, setLocalLockTimeout } from '../executor';
import { insertHouseholdMember } from '../ownership';
import { isUniqueViolationOn } from '../unique-violation';
import { setupScope } from './scope';

/**
 * **Setting up a household** (Beta 1 G1, chunk 2w plan 2w1; spec K13, O1, RG10, RG48; the order is
 * `docs/plans/beta1-g1-5a-onboarding-and-ops.md` item 2). Two functions, so the app answers a
 * replay and a member **with no Clerk call** (5a item 2.2), and reads Clerk only for an adult who
 * might set one up. No Clerk code in this package: the DAL hands in the verified primary email.
 *
 * The answer is the writer's own: an admission word (`SETUP_REFUSALS`, internal, also the Sentry
 * tag), `not_found` or `statement_outdated`; the DAL maps an admission word to the public
 * `not_linked` with `publicSetupRefusal`.
 */

/** What the writer answers (K13's table, before the DAL maps the admission words to `not_linked`). */
export type SetupHouseholdOutcome =
  | { ok: true; existed: boolean }
  | {
      ok: false;
      reason:
        | SetupRefusal
        | typeof SETUP_PUBLIC_REFUSAL.not_found
        | typeof SETUP_PUBLIC_REFUSAL.statement_outdated;
    };

type Caller = { clerkUserId: string; clientId: string };

/**
 * **The two answers that need no Clerk read, in K13's order** (the same-id check runs first, so a
 * retry never turns into `existed: true`):
 *
 * 1. **The replay** (spec § Replay contract, RG10): a CONSUMED admission (`used_at` set) recorded
 *    under this `clientId` whose household is **among** the caller's live memberships (`ID-1` keeps a
 *    second membership open) → `{ ok: true, existed: false }`, the identical first answer. Another
 *    household's use of the id is not a replay (mutation 939), and neither is a join's: a used invite
 *    keeps its `public_id`, and only `join-household.ts` answers for it (mutation 1247).
 * 2. **A member** (any live membership) → `{ ok: true, existed: true }`.
 *
 * Otherwise `null`: the caller may be an adult setup is for, and the DAL reads Clerk next.
 *
 * 🔴 **One statement answers both.** Under `READ COMMITTED` each statement sees its own snapshot, so
 * two reads would let a submit that commits between them turn a double submit's replay into
 * `existed: true` (K13: a replay answers identically). The proof lands a winner before each of the
 * writer's statements in turn (`scripts/verify/setup.ts`, mutation 943).
 */
export async function setupAnswerWithoutClerk(
  exec: Executor,
  caller: Caller,
): Promise<{ ok: true; existed: boolean } | null> {
  const clientId = caller.clientId.toLowerCase();
  const [known] = (
    (await exec.execute(sql`
      select exists(${replayOf(caller.clerkUserId, clientId)}) as replay,
             exists(${membershipOf(caller.clerkUserId)}) as member
    `)) as unknown as { rows: { replay: boolean; member: boolean }[] }
  ).rows;
  if (known!.replay) return { ok: true, existed: false };
  if (known!.member) return { ok: true, existed: true };
  return null;
}

/**
 * **Set up a household for this adult, once** (K13). `name` is the household name as
 * `setupHouseholdSchema` parsed it (trimmed, at most `HOUSEHOLD_NAME_MAX`); `verifiedPrimaryEmail`
 * is the address of the caller's primary email object when that same object is verified, else
 * `null` (5a item 1). `clientId` is this attempt, recorded as the admission's `used_client_id`.
 * `audienceStatement` is the version of the 13+ statement the adult ticked (13+ PR 5).
 *
 * ## The order, and why it is not the 5a list's word for word
 *
 * One transaction, after `lock_timeout` (`setLocalLockTimeout`, as `newItem` and `createProfile`):
 *
 * 1. **The two answers again** ({@link setupAnswerWithoutClerk}): the DAL asked them before Clerk,
 *    and a submit in another tab may have committed since.
 * 2. **The decision, before any write.** First the 13+ statement: a version that is not the current
 *    one is `statement_outdated`. After step 1, so a replay across a wording change keeps its first
 *    answer; before the admission, so the answer is the same whatever the caller's admission is and
 *    tells nothing about it (mutations 751, 752, 753). Then: a `clientId` another household's setup used answers by the
 *    caller's admission: an eligible one → `not_found`, nothing written, the admission still unused
 *    (ADR 0010 §6, § Delta 6); none → its refusal word. Otherwise an eligible admission
 *    (`isEligibleCreateAdmission`, D8's one predicate) goes on; an expired one is
 *    `admission_expired`; none, a join admission only (RG48), or no verified address is
 *    `no_admission`. A refusal writes nothing.
 * 3. **The household** (`INSERT … RETURNING id`, a UUIDv7 `public_id`, the name as given).
 * 4. **The admission, consumed and completed in ONE conditional statement:**
 *    `UPDATE admissions SET used_at = now(), used_client_id = $c, household_id = $h, email = NULL
 *    WHERE <the predicate> RETURNING id`, by the database's clock.
 * 5. **The owner membership**, through `insertHouseholdMember` with {@link setupScope} of step 3's id,
 *    carrying the ticked version and the time (mutation 750).
 *
 * 🔴 **Why the household comes BEFORE the admission's update** (5a item 2.4 lists the update first,
 * then the household, then "the admission completed" as a second write). The table's CHECKs make
 * that two-step form impossible: `admissions_used_cleared_check` requires a used row (`used_at`
 * set) to have `email` NULL and `household_id` set, and a CHECK is checked per statement and cannot
 * be deferred. So `used_at` can only be set by the statement that also clears the email and records
 * the household, and the household must exist first. **The update is still the one consuming
 * statement and still conditional:** when it returns no row, a concurrent setup consumed the
 * admission first, and the transaction is rolled back (the sentinel `LostAdmission`), which removes
 * step 3's household. A rolled-back insert costs an identity value, nothing else.
 *
 * ## A race lost, and a `23505`
 *
 * Two submits serialize on the admission's row: the second `UPDATE` waits for the first to commit,
 * re-reads the row (`READ COMMITTED`) and matches nothing. A `23505` on
 * `uq_household_members_clerk_user` (a membership made for this adult meanwhile) or on
 * `uq_admissions_used_client_id` (another adult's setup recorded this `clientId` meanwhile) is the
 * same kind of loss, recognised by constraint name only (`isUniqueViolationOn`); any other error
 * is thrown. **A `23505` aborts the transaction, so this writer does not try to read on inside it:
 * the whole transaction is rolled back** (a savepoint when the caller passed one) **and the answer
 * is re-read afterwards, outside it**, which sees what the winner committed. That re-read runs the
 * replay and membership checks AGAIN (spec `:1140-1145`), so the loser answers the winner's result
 * (`existed: false` for the same `clientId`) or `existed: true` (mutations 932, 938). Then an
 * empty update answers `admission_used` (the admission it saw eligible went to a setup the caller
 * is not a member of), and a `23505` answers by step 2 (`not_found` with the admission still
 * unused, mutation 937); a `23505` step 2 cannot explain is thrown.
 *
 * Correct on a bare `db` or inside a caller's transaction.
 */
export async function setupHousehold(
  exec: Executor,
  input: {
    clerkUserId: string;
    verifiedPrimaryEmail: string | null;
    clientId: string;
    name: string;
    audienceStatement: AudienceStatementVersion;
  },
): Promise<SetupHouseholdOutcome> {
  const caller: Caller = {
    clerkUserId: input.clerkUserId,
    // Postgres compares a uuid in any case; the parse already lower-cases it (`uuidSchema`).
    clientId: input.clientId.toLowerCase(),
  };
  const email =
    input.verifiedPrimaryEmail === null
      ? null
      : normalizeAdmissionEmail(input.verifiedPrimaryEmail);

  let lost: unknown;
  try {
    return await exec.transaction(async (tx) => {
      await setLocalLockTimeout(tx);
      const known = await setupAnswerWithoutClerk(tx, caller);
      if (known) return known;
      if (!isCurrentAudienceStatement(input.audienceStatement)) {
        return { ok: false, reason: SETUP_PUBLIC_REFUSAL.statement_outdated };
      }
      const refusal = await refusalBeforeWriting(tx, caller, email);
      if (refusal) return refusal;
      // `refusalBeforeWriting` answers a null email, so an eligible admission has an address.
      await makeHousehold(tx, caller, email!, input.name, input.audienceStatement);
      return { ok: true, existed: false };
    });
  } catch (e) {
    if (!(e instanceof LostAdmission) && !isUniqueViolationOn(e, LOST_RACE_INDEXES)) throw e;
    lost = e;
  }

  // The race was lost and its transaction rolled back: re-read what the winner committed.
  const known = await setupAnswerWithoutClerk(exec, caller);
  if (known) return known;
  // The admission this call saw eligible was consumed by another setup, whose household the caller
  // is not a member of. Its email is cleared now, so a read by email would say `no_admission`.
  if (lost instanceof LostAdmission) return { ok: false, reason: SETUP_REFUSAL.admission_used };
  const refusal = await refusalBeforeWriting(exec, caller, email);
  if (refusal) return refusal;
  // A `23505` with the admission eligible again and the id unspent: its winner rolled back. Not an
  // answer this writer can give truthfully, so the error is thrown, as any other.
  throw lost;
}

/** The unique indexes a lost setup race can hit, each answered by the re-read, never thrown. */
const LOST_RACE_INDEXES = [
  HOUSEHOLD_MEMBER_CLERK_USER_UNIQUE_INDEX,
  ADMISSION_USED_CLIENT_ID_UNIQUE_INDEX,
];

/** Thrown inside the transaction when the conditional update consumed nothing: rolls it back. */
class LostAdmission extends Error {}

/**
 * Step 2: the answer when nothing may be written, or `null` when the caller may set up a household.
 * Also the re-read's answer after a `23505` (an empty update answers `admission_used` before it).
 *
 * 🔴 **A refusal is confirmed before it is answered.** The admission and `clientId` reads run after
 * {@link setupAnswerWithoutClerk}'s, each in its own snapshot, so a concurrent setup that commits in
 * between shows here as its effects: the admission's email cleared (`no_admission`) or the
 * `clientId` spent (`not_found`). Its membership committed with those effects, so the replay and
 * membership read, run again AFTER them, sees it: the caller gets the winner's answer, not a
 * refusal (K13; mutation 944). A refusal it does not overturn stands.
 */
async function refusalBeforeWriting(
  exec: Executor,
  caller: Caller,
  email: string | null,
): Promise<SetupHouseholdOutcome | null> {
  const refusal = await refusalByAdmission(exec, caller.clientId, email);
  if (!refusal) return null;
  return (await setupAnswerWithoutClerk(exec, caller)) ?? refusal;
}

/** Step 2's two reads: what the caller's admission and the `clientId` alone would answer. */
async function refusalByAdmission(
  exec: Executor,
  clientId: string,
  email: string | null,
): Promise<SetupHouseholdOutcome | null> {
  const standing = await createAdmissionStanding(exec, email);
  if (await clientIdSpent(exec, clientId)) {
    // K13 (§ Delta 6): the id is another household's. A valid create admission → `not_found`, and
    // the screen never resends it; no usable admission → its own word (`not_linked` to a person).
    if (standing === 'eligible') return { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_found };
  }
  if (standing === 'eligible') return null;
  return {
    ok: false,
    reason: standing === 'expired' ? SETUP_REFUSAL.admission_expired : SETUP_REFUSAL.no_admission,
  };
}

/** Steps 3 to 5 (the docblock above): the household, the admission consumed, the owner. */
async function makeHousehold(
  tx: Executor,
  caller: Caller,
  email: string,
  name: string,
  audienceStatement: AudienceStatementVersion,
): Promise<void> {
  const [household] = await tx
    .insert(schema.households)
    .values({ publicId: newId(), name })
    .returning({ id: schema.households.id });
  const [used] = await tx
    .update(schema.admissions)
    .set({
      usedAt: sql`now()`,
      usedClientId: caller.clientId,
      householdId: household!.id,
      email: null,
      updatedAt: sql`now()`,
    })
    .where(isEligibleCreateAdmission(email))
    .returning({ id: schema.admissions.id });
  if (!used) throw new LostAdmission();
  await insertHouseholdMember(
    tx,
    setupScope(household!.id),
    {
      publicId: newId(),
      clerkUserId: caller.clerkUserId,
      role: HOUSEHOLD_ROLE.owner,
    },
    { kind: 'ticked', version: audienceStatement },
  );
}

/**
 * The rows that make a replay: a consumed admission under `clientId` whose household is one of the
 * caller's live memberships. A subquery for {@link setupAnswerWithoutClerk}'s one statement.
 */
function replayOf(clerkUserId: string, clientId: string): SQL {
  return sql`select 1 from ${schema.admissions}
    join ${schema.householdMembers}
      on ${schema.householdMembers.householdId} = ${schema.admissions.householdId}
    join ${schema.households} on ${schema.households.id} = ${schema.admissions.householdId}
    where ${and(
      eq(schema.admissions.usedClientId, clientId),
      isNotNull(schema.admissions.usedAt),
      isNull(schema.admissions.publicId),
      eq(schema.householdMembers.clerkUserId, clerkUserId),
      isLiveMembership(),
    )}`;
}

/**
 * The adult's live memberships, as a subquery. An existence probe, not `membershipHousehold`: setup
 * needs a yes or no, never a household id (`src/scope.test.ts` keeps that query's ids in the resolver).
 */
function membershipOf(clerkUserId: string): SQL {
  return sql`select 1 from ${schema.householdMembers}
    join ${schema.households} on ${schema.households.id} = ${schema.householdMembers.householdId}
    where ${and(eq(schema.householdMembers.clerkUserId, clerkUserId), isLiveMembership())}`;
}

/**
 * Whether any admission recorded this `clientId` (the replay, checked first, was not the caller's). For
 * this writer and the join's.
 */
export async function clientIdSpent(exec: Executor, clientId: string): Promise<boolean> {
  const rows = await exec
    .select({ id: schema.admissions.id })
    .from(schema.admissions)
    .where(eq(schema.admissions.usedClientId, clientId))
    .limit(1);
  return rows.length > 0;
}
