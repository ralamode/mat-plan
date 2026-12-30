import 'server-only';

import { cache } from 'react';

import { clerkClient } from '@clerk/nextjs/server';
import * as Sentry from '@sentry/nextjs';

import {
  holdsEligibleCreateAdmission,
  normalizeAdmissionEmail,
  setupAnswerWithoutClerk,
  setupHousehold,
} from '@mat-plan/db';
import {
  isSetupRefusal,
  SETUP_PUBLIC_REFUSAL,
  type SetupHousehold,
  type SetupRefusal,
} from '@mat-plan/shared';

import { db } from '../db';
import { getHouseholdScope } from '../household';
import { quietDbErrors } from '../quiet-db-errors';
import { getCurrentUser } from '../session';

/**
 * **Household setup's DAL** (Beta 1 G1, chunk 2w PR 2w1; spec K13, O1). Lane O's plan hands it its
 * obligations (`docs/plans/beta1-g1-5a-onboarding-and-ops.md` → "What the setup DAL owes", items
 * 1-7), and each is answered here or named where it lives:
 *
 * 1. **The identity is the verified PRIMARY address**, by its own status ({@link projectClerkUser}).
 * 2. **The order:** the action runs the session, the shared limiter and zod (`enterMutation`, then
 *    `setupHouseholdSchema`); here, the replay and the membership are answered by
 *    `setupAnswerWithoutClerk` with **no Clerk call**, then Clerk is read **outside any
 *    transaction**, then `setupHousehold` runs its one transaction.
 * 3. **One predicate:** the screen resolver ({@link getSetupEligibility}) asks
 *    `holdsEligibleCreateAdmission`, the writer's `UPDATE` asks `isEligibleCreateAdmission`, both
 *    from `packages/db/src/queries/setup/admission.ts`.
 * 4. **The cost rule:** Clerk is read only for a signed-in adult with no membership; the resolver
 *    is `cache()`d, so one render makes one call.
 * 5. **Clerk failing** (a throw, a 429, a 5xx, a 404, or no answer in time): `retry` from the
 *    write, ineligible ("not linked yet") from the resolver, and Sentry gets a fixed tag, never
 *    Clerk's message or body.
 * 6. **The `User` never leaves {@link projectClerkUser}**, `Sentry.setUser` is never called, every
 *    read that carries the email or the Clerk user id goes through `quietDbErrors`, and the scrubber
 *    masks both shapes (`lib/sentry-scrub.ts`).
 *
 * Every export answers a DTO: a word or a boolean, never a row and never an address.
 */

/** What the setup write answers before the action maps it to a public word (`publicSetupRefusal`). */
export type SetupAnswer =
  | { ok: true; existed: boolean }
  | {
      ok: false;
      reason:
        | SetupRefusal
        | typeof SETUP_PUBLIC_REFUSAL.not_found
        | typeof SETUP_PUBLIC_REFUSAL.statement_outdated;
    }
  | { ok: false; reason: typeof SETUP_PUBLIC_REFUSAL.retry };

/** What the screen resolver answers: may this signed-in adult be shown setup. */
export type SetupEligibility = { eligible: boolean };

/**
 * The fixed tag every setup report carries, and its values: a writer word (`SETUP_REFUSALS`, the
 * spec's "Sentry's tag is `no_admission`", RG48) or `clerk_unavailable`. A word, never an email,
 * an id or anything Clerk said.
 */
export const SETUP_OUTCOME_TAG = 'setup_outcome';
export const CLERK_UNAVAILABLE = 'clerk_unavailable';
type SetupOutcome = SetupRefusal | typeof CLERK_UNAVAILABLE;

const RETRY = { ok: false, reason: SETUP_PUBLIC_REFUSAL.retry } as const;
const NOT_FOUND = { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_found } as const;

/**
 * One report, carrying the outcome word alone. The fingerprint keeps each word its own issue:
 * Sentry's Dedupe drops an event whose message matches the previous one, whatever its tags
 * (`lib/rate-limit.ts` → `reportLimiterUnavailable` says the same).
 */
function reportSetupOutcome(outcome: SetupOutcome): void {
  Sentry.captureMessage('household setup did not proceed', {
    level: 'info',
    tags: { [SETUP_OUTCOME_TAG]: outcome },
    fingerprint: ['setup-outcome', outcome],
  });
}

/**
 * Module-level, so a Clerk outage is one event per process, not one per page load: the resolver
 * runs on a render, which no limiter bounds (the `auth() unavailable` precedent, `./session.ts`).
 */
let clerkUnavailableReported = false;

function reportClerkUnavailable(): void {
  if (clerkUnavailableReported) return;
  clerkUnavailableReported = true;
  reportSetupOutcome(CLERK_UNAVAILABLE);
}

/**
 * How long setup waits for Clerk. Clerk's SDK sets no limit and takes no abort signal, so a stalled
 * read lasts until Node's own `fetch` gives up, in minutes. Without this limit `/p` would stay on its
 * loading state, Sign out included, until then.
 */
const CLERK_READ_LIMIT_MS = 5_000;

/**
 * `read`'s answer, or a throw once the limit passes. A late answer or error is dropped. `signal` is
 * aborted at the limit, so a read of several steps can stop between them.
 */
async function withinClerkLimit<T>(read: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const deadline = new AbortController();
  const answer = read(deadline.signal);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      deadline.abort();
      reject(new Error('Clerk read timed out'));
    }, CLERK_READ_LIMIT_MS);
  });
  try {
    return await Promise.race([answer, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 🔴 **The one place this app reads a Clerk user, and the `User` never leaves it** (5a items 1, 5,
 * 6). `getUser` returns every address, the name, the picture, the Google account and sign-in
 * times; this projects it to the one field setup compares, inside this function.
 *
 * - **The primary address, found by `primaryEmailAddressId`**, and only when that same object's
 *   `verification.status` is `verified`. Never `emailAddresses[0]`, and never any verified
 *   secondary: a verified secondary is the adult's too, but it is not the identity the admission
 *   was issued against (K13: one deterministic identity per login).
 * - Normalized by `normalizeAdmissionEmail`, the helper the admit correction stores with.
 * - **Any throw is `unavailable`**: a network error, Clerk's 429, a 5xx, a 404 for a deleted user,
 *   no secret key, or no answer within {@link CLERK_READ_LIMIT_MS}. The error is dropped unread:
 *   its message or body could carry the user id or an address, so only the fixed tag is reported.
 *   The projection is inside the `try` too, so an unexpected shape cannot carry the object out in
 *   an error either.
 *
 * ⚠️ Called OUTSIDE any transaction: the writer's transaction starts after this returns.
 */
async function projectClerkUser(
  clerkUserId: string,
): Promise<{ verifiedPrimaryEmail: string | null } | typeof CLERK_UNAVAILABLE> {
  try {
    const user = await withinClerkLimit(async (signal) => {
      const client = await clerkClient();
      signal.throwIfAborted(); // the page has its answer: don't ask Clerk for one nobody reads
      return client.users.getUser(clerkUserId);
    });
    const primaryId = user.primaryEmailAddressId;
    const primary =
      primaryId === null
        ? undefined
        : (user.emailAddresses ?? []).find((address) => address.id === primaryId);
    if (!primary || primary.verification?.status !== 'verified') {
      return { verifiedPrimaryEmail: null };
    }
    return { verifiedPrimaryEmail: normalizeAdmissionEmail(primary.emailAddress) };
  } catch {
    reportClerkUnavailable();
    return CLERK_UNAVAILABLE;
  }
}

/**
 * **Set up the caller's household** (K13's table), in 5a item 2's order. The caller is the
 * session's principal, read here (AGENTS.md → DAL), never the request's; the action has already
 * refused a caller with no session, so `null` here answers the same `not_found`.
 *
 * 1. The replay by `clientId` among the caller's memberships, then any membership:
 *    `setupAnswerWithoutClerk`, with **zero Clerk calls** for a member or a replay.
 * 2. The Clerk read, outside any transaction ({@link projectClerkUser}); unavailable → `retry`.
 * 3. `setupHousehold`: one transaction that re-checks, consumes the admission and makes the
 *    household. Its words pass through; a `SETUP_REFUSALS` word is reported by its tag.
 *    `statement_outdated` is not one, and is not reported: it is an old page, which reloads itself.
 */
export async function setupHouseholdForCaller(input: SetupHousehold): Promise<SetupAnswer> {
  const user = await getCurrentUser();
  if (!user) return NOT_FOUND;
  const clerkUserId = user.userId;

  const answered = await quietDbErrors('setupAnswerWithoutClerk', () =>
    setupAnswerWithoutClerk(db, { clerkUserId, clientId: input.clientId }),
  );
  if (answered) return { ok: true, existed: answered.existed };

  const identity = await projectClerkUser(clerkUserId);
  if (identity === CLERK_UNAVAILABLE) return RETRY;

  const result = await quietDbErrors('setupHousehold', () =>
    setupHousehold(db, {
      clerkUserId,
      verifiedPrimaryEmail: identity.verifiedPrimaryEmail,
      clientId: input.clientId,
      name: input.name,
      audienceStatement: input.audienceStatement,
    }),
  );
  if (result.ok) return { ok: true, existed: result.existed };
  if (isSetupRefusal(result.reason)) reportSetupOutcome(result.reason);
  return { ok: false, reason: result.reason };
}

/**
 * **The screen resolver: may this signed-in adult be shown setup?** (O1, D8; 2w3 mounts setup or
 * "not linked yet" on it.) `cache()`d, so one render makes at most one Clerk call (5a item 4); a
 * reload is one Backend API call, with no per-user limit at G1 (a `docs/tech-debt.md` row).
 *
 * Ineligible, and nothing read at Clerk, for no session or a caller who already holds a
 * membership (`getHouseholdScope()`, the one resolver, itself `cache()`d, so the page that asked it
 * first pays nothing more): the cost rule is this function's own order, not its caller's care.
 * The scope is only asked whether it exists; no read here is scoped by it, because the admission
 * read is the caller's own email, which no household holds yet. Clerk failing is
 * ineligible too ("not linked yet"), reported by its fixed tag. Otherwise the answer is the one
 * predicate the writer's `UPDATE` asks, read through `quietDbErrors` because its parameter is an
 * email.
 */
export const getSetupEligibility = cache(async (): Promise<SetupEligibility> => {
  const user = await getCurrentUser();
  if (!user) return { eligible: false };

  // A member is never shown setup. `null` also answers no session, already handled above.
  if (await getHouseholdScope()) return { eligible: false };

  const identity = await projectClerkUser(user.userId);
  if (identity === CLERK_UNAVAILABLE) return { eligible: false };

  const eligible = await quietDbErrors('getSetupEligibility: admission', () =>
    holdsEligibleCreateAdmission(db, identity.verifiedPrimaryEmail),
  );
  return { eligible };
});
