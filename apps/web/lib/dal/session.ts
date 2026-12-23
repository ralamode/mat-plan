import 'server-only';

import { cache } from 'react';

import { auth } from '@clerk/nextjs/server';
import { redirect, unstable_rethrow } from 'next/navigation';

import * as Sentry from '@sentry/nextjs';

import { MAX_HOUSEHOLD_ATHLETES } from '@mat-plan/shared';

import { clerkIsConfigured } from '@/lib/clerk';
import { sessionBypassUserId } from '@/lib/env';
import { E2E_HOUSEHOLD_ATHLETES, RECENT_SIGN_IN_MINUTES } from '@/lib/constants';
import { signInPathReturningTo, type SignInReturnPath } from '@/lib/sign-in-return';

/**
 * THE principal for this request, and the two refusals built on it (AUTH-1 1c-1); whether that
 * principal signed in recently, `hasRecentSignIn()` (JOIN-1); plus `householdAthleteCap()`, which
 * the test session bypass also decides (below).
 *
 * Landed dark and alone in `1c-1`, so the fail-closed contract below could be reviewed and tested on
 * its own rather than inside the diff that moved the boundary. **Live since `1c-3b`**, which switched
 * the call sites: `requireSession()` in the four gated pages, `sessionUserOrNull()` in
 * `app/p/mutation-entry.ts` (on behalf of all seven mutating actions) and in
 * `app/p/[profileId]/export/route.ts`. ⚠️ This said `1c-4` was **still owed** — *"until then a session
 * says that you are someone, not whose data you get"*. It has shipped: `getHouseholdScope()` reads
 * this principal's `household_members` row, so a session now decides **whose** data a request gets.
 *
 * **ONE module, not two.** The plan's first draft split `user.ts` (the principal) from `session.ts`
 * (the refusals) and the panel rejected it: the second file's functions would be thin wrappers over
 * the first's one, which is a split personality rather than a seam. `lib/dal/gate.ts` — the module
 * this replaces — holds its predicate and its redirect together in 28 lines.
 *
 * ✅ **`lib/dal/gate.ts` IS deleted, at `AUTH-1` 1d** — this read "is NOT deleted here, and not at
 * `1c-3b` either" while that was true. From `1c-3b` the boundary was the gate **AND** a session;
 * `1d` removed the gate half, so this module is the whole boundary.
 * ✅ The obligation that gated `1d` — *"until the household scope is membership-derived, a session
 * alone would mean 'anyone this Clerk instance admits'"* — is **discharged at `1c-4`**. ✅ **`1d` has deleted
 * the gate half.** The reason the in-process check stays is unchanged and now carries alone: a
 * request that bypasses the proxy meets nothing
 * without it (`SECURITY.md` refuses to call middleware a boundary; CVE-2025-29927).
 */

/**
 * AGENTS.md → DAL: _"(1) `getCurrentUser()` (Clerk `auth()`, React-`cache()`d)"_. The **one** place
 * `auth()` is called, for the same reason `getHouseholdScope()` is the one place a household is
 * derived: a second call site is a second place the fail-closed branch can be written differently.
 *
 * 🔴 **FAILS CLOSED, and that is the whole contract.** `auth()` **throws** when `clerkMiddleware()`
 * did not run on this request — SEC-1's lesson generalised: the matcher is not the boundary, so a
 * route the matcher misses must **refuse** rather than resolve. It returns `null` for "no session"
 * and for "`auth()` could not tell" alike, **because a caller that cannot distinguish them cannot get
 * the distinction wrong.**
 *
 * ⚠️ `clerkIsConfigured()` is checked FIRST, and it is not a convenience. With no keys
 * `<ClerkProvider>` is never rendered and `clerkMiddleware()` is never composed (1a's shape), so
 * `auth()` would throw on every request. Returning `null` there is the same fail-closed answer by a
 * cheaper route — and it is why a keys-absent deployment refuses everything rather than erroring
 * everywhere.
 *
 * `cache()` is per-RENDER, not per-request: the calls a page's render makes share one `auth()`, and
 * nothing else does. ⚠️ **It does not memoise inside a Server Action or a Route Handler**: React's
 * `cache()` keeps its entries on the render that is running, and an action's body runs before any
 * render, so each call there is a fresh `auth()` (`docs/lessons.md` → Next.js 16). This said the
 * seven actions on one request share a single `auth()`; they did not. An action that reaches the
 * principal twice pays twice (PERF-3 2a: a ✓ now pays two, `enterMutation`'s and its one scope
 * resolve; the other actions that resolve twice are a `docs/tech-debt.md` row). It is **not** a
 * cross-request cache either: AGENTS.md forbids caching per-user data across users, and
 * `app/tenancy-is-not-cached.test.ts` is the standing guard on that.
 */
/**
 * The household athlete cap for this process: `MAX_HOUSEHOLD_ATHLETES`, or `E2E_HOUSEHOLD_ATHLETES`
 * while the test session bypass is armed, so the e2e household has room for retries (plan
 * `docs/plans/td-e2e-athlete-slots.md`).
 *
 * 🔴 **Here because the bypass predicate may be named in this module alone**
 * (`test/bypass-is-contained.test.ts`). The bypass arms only against a local database (`lib/env.ts`'s
 * boot refusal), so the raised cap cannot reach a real deployment by this path. Its one caller is
 * `createAthlete`, pinned by the same test, which also fails a literal cap at that call.
 */
export function householdAthleteCap(): number {
  return sessionBypassUserId() ? E2E_HOUSEHOLD_ATHLETES : MAX_HOUSEHOLD_ATHLETES;
}

/** Module-level: the capture below fires once per process, not once per probe. */
let authUnavailableReported = false;

/**
 * The ONE `auth()` call, and the one fail-closed branch around it: Clerk's answer, or `null` when
 * there are no keys or `auth()` threw. Both readers below go through it, so neither can write that
 * branch differently.
 */
const readAuth = cache(async (): Promise<Awaited<ReturnType<typeof auth>> | null> => {
  if (!clerkIsConfigured()) return null;

  try {
    return await auth();
  } catch (error) {
    // 🔴 NOT every throw means "no session", and swallowing the two that don't is a correctness bug
    // with a long fuse. The installed `@clerk/nextjs`'s `buildRequestLike` (re-read at 7.10.10)
    // deliberately RETHROWS two kinds:
    //
    //  - Next's prerender-bailout signal (`DynamicServerError`, digest `DYNAMIC_SERVER_USAGE`), which
    //    Next itself catches to mark a route dynamic. Swallowed, "this route must render dynamically"
    //    silently becomes "there is no session" — baked into a cached output.
    //  - `ClerkUseCacheError`, which exists precisely so calling `auth()` inside `'use cache'` is a
    //    loud, actionable error rather than a silently cached `null`.
    //
    // `unstable_rethrow` is Next's own list of control-flow errors, so this does not hand-maintain a
    // set that the framework owns. ⚠️ A Route Handler does NOT inherit a layout's `force-dynamic`
    // (`app/tenancy-is-not-cached.test.ts` says so), and 1c-3 switches the export handler — which is
    // exactly where this would otherwise answer "unauthenticated" instead of bailing out.
    unstable_rethrow(error);
    // ⚠️ `ClerkUseCacheError` is NOT exported from any public entry (re-read at 7.10.10), so this
    // checks the global-registry symbol — which is what Clerk's own `isClerkUseCacheError` checks.
    if (
      typeof error === 'object' &&
      error !== null &&
      Symbol.for('clerk_use_cache_error') in error
    ) {
      throw error;
    }

    // § Design 1's third property, panel-added: a wholly misconfigured Clerk refuses EVERYONE while
    // emitting nothing distinguishable from ordinary anonymous probing. Tagged, carrying no headers,
    // no cookie and no params — the `scope_outcome` precedent.
    //
    // ⚠️ BOUNDED. This path is reachable by an unauthenticated request to any route the matcher
    // misses, so an uncapped capture is a Sentry-quota drain anyone can pull. Once per process is
    // enough to tell "misconfigured" from "anonymous", which is the whole question it answers.
    if (!authUnavailableReported) {
      authUnavailableReported = true;
      Sentry.captureMessage('auth() unavailable', {
        level: 'warning',
        tags: { auth_outcome: 'auth_unavailable' },
      });
    }

    // `clerkMiddleware()` did not run on this request. Refuse; never resolve.
    return null;
  }
});

export const getCurrentUser = cache(async (): Promise<{ userId: string } | null> => {
  // AUTH-1 1c-3a — the test session seam. Only this module may read it
  // (`apps/web/test/bypass-is-contained.test.ts` fails the build on a second one).
  //
  // Ahead of `clerkIsConfigured()` deliberately: the harness runs with no Clerk keys, which is the
  // property `e2e/theme.spec.ts` asserts one-way, so there is nothing to fall through to.
  // `lib/env.ts` owns the arming decision and REFUSES AT BOOT if the variable is set anywhere that
  // is not a local throwaway database — so by the time this runs, a non-null answer has already been
  // proved safe. Nothing is re-checked here, because a second predicate is a second thing to get
  // wrong.
  const bypassUserId = sessionBypassUserId();
  if (bypassUserId) return { userId: bypassUserId };

  const session = await readAuth();
  return session?.userId ? { userId: session.userId } : null;
});

/**
 * The principal, or `null` — for the **seven Server Actions**, which must return their typed refusal
 * envelope rather than redirect.
 *
 * 🔴 **Returns the principal, not a boolean.** A boolean cannot supply the `userId` the per-user
 * mutation limit needs, so every action would call `getCurrentUser()` a second time to fetch the key
 * it had just proved exists — two shapes asking one question at one call site, and the source guard
 * in `pages-need-a-session.test.ts` would then match the weaker of the two. `lib/rate-limit.ts`'s pre-1c-3b
 * docblock predicted this shape: _"Mutation limits land with Clerk at v1.5, when `getCurrentUser()`
 * provides a real identifier."_
 */
export async function sessionUserOrNull(): Promise<{ userId: string } | null> {
  return getCurrentUser();
}

/**
 * For the **four gated pages**: no session → the sign-in screen, as the proxy would have sent it.
 * It mirrored `requireGatedPage()`'s shape exactly, which is what made `1c-3` a symbol swap at the
 * call sites rather than a reshaping of them, and `1d` a deletion rather than a rewrite. ✅ Both have
 * happened; that helper no longer exists.
 *
 * `returnTo` brings the person back to this page after they sign in. Pass a constant from
 * `SIGN_IN_RETURN_PATHS` (`lib/sign-in-return.ts`), never anything from the request.
 */
export async function requireSession(returnTo?: SignInReturnPath): Promise<{ userId: string }> {
  const user = await getCurrentUser();
  if (!user) redirect(signInPathReturningTo(returnTo));
  return user;
}

/**
 * Did this session complete a sign-in within the last `minutes`? For an act that should not rest on
 * an old session alone: inviting an adult (JOIN-1), admitting a family, asking for a deletion.
 * Callers use this one and build none of their own (`docs/plans/beta1-join.md` J5).
 *
 * 🔴 **Only ever `true` on proof.** No session, no keys, `auth()` throwing, and a missing or
 * malformed age claim are all `false`. It is NOT an authorization: a caller still checks who this is
 * and what they may do.
 *
 * - **`minutes` can only shorten the window.** Anything above `RECENT_SIGN_IN_MINUTES` is cut to it.
 * - **Clerk's `second_factor` level** is what its `'strict'` preset uses: with no second-factor age
 *   in the token (`-1`), the first factor must be fresh; with one, the second must be, and a fresh
 *   first factor alone is not enough. Clerk reads the ages, not whether a factor is enrolled.
 * - **The age is the one in the session token,** in minutes, and a token lives about a minute.
 *   So the real limit can run a minute or so past `minutes`.
 * - **A session opened for the person is never recent:** impersonation (Clerk's `actor`) or an Agent
 *   Task (`agent`). They did not sign in.
 * - **It holds only while an old session cannot add a sign-in method or a second factor of its own**
 *   (`docs/runbooks.md` → "Check the recent sign-in claim").
 *
 * ⚠️ What it proves is that someone completed a sign-in in this browser, not who holds the phone
 * (`.github/SECURITY.md` → Authorization). Clerk labels the option a public beta; it is used because
 * a claim the SDK cannot read fails closed.
 */
export async function hasRecentSignIn(minutes: number = RECENT_SIGN_IN_MINUTES): Promise<boolean> {
  // The local-only test login has no Clerk session to age, and the smoke must reach these forms.
  if (sessionBypassUserId()) return true;

  const session = await readAuth();
  if (!session?.userId || session.actor || session.agent) return false;

  try {
    return session.has({
      reverification: {
        level: 'second_factor',
        afterMinutes: Math.min(minutes, RECENT_SIGN_IN_MINUTES),
      },
    });
  } catch {
    // A claim Clerk cannot read is not proof. The caller asks for a new sign-in.
    return false;
  }
}
