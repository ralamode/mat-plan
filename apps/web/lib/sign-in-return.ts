import { SETTINGS_PATH, SIGN_IN_PATH } from './constants';

/**
 * Where a person goes back to after they sign in (JOIN-1, `docs/plans/join-1-return-after-sign-in.md`).
 *
 * 🔴 **Static routes only, never one that carries an id.** The path is sent to Clerk and stays in the
 * browser's history. A page whose address carries an id, a ticket or a token returns to its static
 * parent instead. `sign-in-return.test.ts` requires each entry to be a real, protected page.
 *
 * ⚠️ **A place, not an identity.** Arriving back does not prove the same person signed in again.
 */
export const SIGN_IN_RETURN_PATHS = [SETTINGS_PATH] as const;
export type SignInReturnPath = (typeof SIGN_IN_RETURN_PATHS)[number];

/** Clerk's own parameter name: its sign-in card reads it ahead of `signInFallbackRedirectUrl`. */
export const SIGN_IN_RETURN_PARAM = 'redirect_url';

/**
 * The sign-in address that brings a person back to `path`. The one place that builds it: never write
 * the parameter by hand.
 *
 * The run-time check is the boundary against an open redirect, because a cast gets past the type.
 * Anything not on the list gets the bare sign-in page.
 */
export function signInPathReturningTo(path?: SignInReturnPath): string {
  if (path === undefined || !SIGN_IN_RETURN_PATHS.includes(path)) return SIGN_IN_PATH;
  return `${SIGN_IN_PATH}?${SIGN_IN_RETURN_PARAM}=${encodeURIComponent(path)}`;
}
