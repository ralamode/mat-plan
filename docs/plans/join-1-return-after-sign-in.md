# Signing in again returns you to the page you were on (JOIN-1, bug fix)

## Where this sits

- **Milestone:** [Beta 1](../milestones/beta-1.md), "Second adult joins". A fix that plan's J5 probe
  found ([beta1-join.md](./beta1-join.md)), before the invite screen relies on it.
- **Next:** the invite screen, the operator's Admit page, `DEL-1`'s deletion request and G2's role
  change each send someone to sign in again and expect them back. Each adds its own path here.
- **Roadmap alignment (2026-12-23):** advances `JOIN-1`; no item changes column.
- **Not stacked.** It and the recent sign-in check (#1180) both edit `lib/dal/session.ts`; whichever
  merges second takes `main` in.

## The defect

On the development instance, someone who opens `/sign-in?redirect_url=/settings` and signs in with
Google lands on `/p` _(maintainer, 2026-12-23)_.

1. Clerk does send the browser to `/settings`.
2. On development, Clerk's browser script writes the session cookies, and it has not run yet at that
   point. With no `__session` and no `__client_uat`, Clerk's middleware answers signed out
   (`session-token-and-uat-missing`) without asking Clerk. Reproduced locally on
   `@clerk/backend` 3.37.0's own code with dummy keys.
3. `requireSession()` redirects to a bare `/sign-in`, which **drops the destination**. Clerk's script
   finds the session there and uses the default, `/p`.

**Production is inferred, not proven.** Clerk's script writes `__client_uat` only on non-production
instances, so on production Clerk's server should set it before step 1, and the same middleware then
recovers the session. A read of that cookie's domain and `SameSite` on production settles it
(_unverified_, asked of the maintainer). The fix is right either way: a session that lapses on
Settings loses its place too.

## Design

**D1. `requireSession(returnTo?: SignInReturnPath)`.** With a path it redirects to
`/sign-in?redirect_url=<encoded path>`; with none, to `/sign-in` as today. `redirect_url` is the
parameter Clerk's card already reads, ahead of `signInFallbackRedirectUrl`.

**D2. The path comes from a fixed list, never from the request.** `lib/constants.ts` gains
`SIGN_IN_RETURN_PATHS = [SETTINGS_PATH] as const` and its type. Three things hold it:

- the type refuses any other string at compile time;
- `requireSession()` checks the list at run time, and a value not on it (a cast) gets the bare
  `/sign-in`;
- `app/pages-need-a-session.test.ts` accepts only `requireSession()` or `requireSession(<NAME>_PATH)`,
  so a page cannot hand it `searchParams`, `params` or a built string.

`safeInternalPath` is for a caller-supplied path. There is none here, so it is not used.

**D3. No path that carries an id.** An athlete's or a program's page keeps the bare redirect. The list
holds static routes only, and a test refuses an entry with a `[`, a `?` or a UUID in it. So Clerk
receives `/settings` and nothing about a person.

**D4. First caller: `/settings`.** Later screens add their own line in their own PR.

**What this does not change.** Who is signed in, what a page checks, or Clerk's settings. A visitor
could already type any `redirect_url` on `/sign-in`; Clerk decides what it accepts, as before. The
sign-out button is on `/p` only, which has no return path. If someone signs out in another tab and a
different person signs in from an open Settings page, they reach Settings and see their own group:
that page checks the session and the membership itself.

**A loop?** `/settings` signed out on the server and signed in for Clerk's script would bounce, as
`/p` can today. By the time the script leaves `/sign-in` it has written the cookies, which is how the
default `/p` works now. Checked on development after the fix.

## Files

| File                                        | Change | What                                                                                                                            |
| ------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/constants.ts`                 | EDIT   | The list, its type, the `redirect_url` parameter name                                                                           |
| `apps/web/lib/dal/session.ts`               | EDIT   | `requireSession(returnTo?)`                                                                                                     |
| `apps/web/app/settings/page.tsx`            | EDIT   | `requireSession(SETTINGS_PATH)`                                                                                                 |
| `apps/web/lib/dal/session.test.ts`          | EDIT   | With a path, without, off the list, and with no Clerk keys                                                                      |
| `apps/web/app/pages-need-a-session.test.ts` | EDIT   | The call shape (D2), with a planted `searchParams` call refused; the list's entries (D3)                                        |
| `apps/web/e2e/landing.spec.ts`              | EDIT   | The signed-out sweep compares only the path today. It also checks the query: `/settings` carries its own, every other page none |
| `docs/features/write-path.md`               | EDIT   | One line beside the session notes                                                                                               |

## Acceptance

- [ ] Signed out, `/settings` redirects to `/sign-in?redirect_url=%2Fsettings`; every other page to
      `/sign-in` with no query.
- [ ] A value not on the list cannot reach the redirect: by type, at run time, and by the scan.
- [ ] On development, signing in from `/sign-in?redirect_url=/settings` ends on `/settings`
      (the maintainer's check, a real Google account).

## Review-response log
