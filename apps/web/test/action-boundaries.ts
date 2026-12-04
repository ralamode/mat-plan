import { vi } from 'vitest';

/**
 * **The boundary mocks a Server Action test repeats, written once** (Beta 1 chunk 0, PR 6, P15).
 *
 * Each function is a `vi.mock` FACTORY. The `vi.mock` call itself stays in the test file, because
 * `vi.mock` is hoisted per file; the file reads this module through one async `vi.hoisted`:
 *
 * ```ts
 * const boundaries = await vi.hoisted(() => import('@/test/action-boundaries'));
 * vi.mock('next/cache', () => boundaries.nextCache());
 * ```
 *
 * - **The three every action test repeats:** `next/cache`, `next/navigation` with a `redirect` that
 *   THROWS as Next's does, and the PARTIAL `@/lib/rate-limit` (the real policies, the check
 *   replaced). `test/action-matrix.ts`'s header says why each is shaped so.
 * - **The case table's own edges:** who is signed in (Clerk's `auth()` and `clerkIsConfigured`, so
 *   the real `getCurrentUser()` and the real household resolver run) and today's date (the
 *   time-zone read). The matrices mock the layer above these (`@/lib/dal/session`), which the case
 *   table exists not to mock.
 *
 * ⚠️ **No `@/lib/env` factory here.** The session bypass predicate may be named by one non-test file
 * only (`test/bypass-is-contained.test.ts`), so a test that turns it off names it itself.
 *
 * Imports `vitest` only, so a test that reads it loads nothing else.
 */

/** `next/cache`: revalidation and the row writes' `refresh()`, recorded and inert. */
export const nextCache = () => ({ revalidatePath: vi.fn(), refresh: vi.fn() });

/**
 * `next/navigation`: a `redirect` that throws like Next's, so one misplaced inside a `try` cannot
 * pass silently.
 */
export const nextNavigation = () => ({
  redirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
  RedirectType: { replace: 'replace', push: 'push' },
});

/**
 * `@/lib/rate-limit`, partially: the real module (its policies, which `enterMutation` and the
 * matrices read), with only the check replaced. The limiter fails open and is `null` under vitest,
 * so a refusal is only reachable through this mock.
 */
export const rateLimit = async (
  importOriginal: () => Promise<typeof import('@/lib/rate-limit')>,
) => ({
  ...(await importOriginal()),
  checkMutationLimit: vi.fn(async () => ({ allowed: true, reason: 'ok' as const })),
});

/** Who is signed in: a Clerk user id, or `null` for nobody. A test sets it; `reset()` clears it. */
export const signedIn: { userId: string | null } = { userId: null };

/** `@clerk/nextjs/server`: `auth()` answers {@link signedIn}. */
export const clerkServer = () => ({ auth: vi.fn(async () => ({ userId: signedIn.userId })) });

/** `@/lib/clerk`, partially: Clerk configured, so the session reads `auth()`. */
export const clerk = async (importOriginal: () => Promise<typeof import('@/lib/clerk')>) => ({
  ...(await importOriginal()),
  clerkIsConfigured: () => true,
});

/** Today, as the athlete's time zone reads it. A test sets it; `reset()` clears it. */
export const localDay: { today: string | null } = { today: null };

/** `@/lib/active-timezone`: `getActiveLocalDay()` answers {@link localDay}, and fails if unset. */
export const activeTimezone = () => ({
  getActiveLocalDay: vi.fn(async () => {
    if (localDay.today === null) throw new Error('action-boundaries: localDay.today is not set');
    return localDay.today;
  }),
});

/** Nobody signed in, no today: what a test returns to after each case. */
export function reset(): void {
  signedIn.userId = null;
  localDay.today = null;
}
