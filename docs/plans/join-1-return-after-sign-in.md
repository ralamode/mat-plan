# Signing in again returns you to the page you were on (JOIN-1, bug fix)

## Where this sits

- **Milestone:** [Beta 1](../milestones/beta-1.md), "Second adult joins". A fix that plan's J5 probe
  found ([beta1-join.md](./beta1-join.md)), before the invite screen relies on it.
- **Next:** the invite screen, the operator's Admit page, `DEL-1`'s deletion request and G2's role
  change each send someone to sign in again and expect them back. Each adds its own path to the list and
  builds its address with D1's helper, never by writing `redirect_url` itself.
- **Roadmap alignment (2026-12-23):** advances `JOIN-1`; no item changes column.
- **Not stacked.** It and the recent sign-in check (#1180) both edit `lib/dal/session.ts`; whichever
  merges second takes `main` in.

## The defect

On the development instance, someone who opens `/sign-in?redirect_url=/settings` and signs in with
Google lands on `/p` _(maintainer, 2026-12-23)_.

1. After Google, the browser asks for `/settings`, as a page load (_seen on development, 2026-12-29_).
2. On development, Clerk's browser script writes the session cookies, and it has not run yet at that
   point (_inferred_). The server's answer is a fact: the maintainer's run logged
   `session-token-and-uat-missing`. Clerk's own middleware code (`@clerk/backend` 3.37.0), run locally
   with dummy keys, gives that reason for a page load that carries the development browser cookie but
   no `__session`, no `__client_uat` and no `__clerk_db_jwt` in the address. It does not ask Clerk.
3. `requireSession()` redirects to a bare `/sign-in`, which **drops the destination** (from the code).
   Clerk's script finds the session there and uses the default, `/p`.

**Production is inferred, not proven.** Clerk's browser script (6.50.6, read from the public package,
not installed here) writes `__client_uat` only on non-production instances, so on production Clerk's
server should set it before step 1. A page load then recovers the session; an in-app navigation cannot.
The maintainer read that cookie on production _(2026-12-23)_:
Domain `.mat-plan.dev`, SameSite `Lax`, Secure, which fits. Nobody has run a full sign-in there. The fix is right either way: a
session that lapses on Settings loses its place too.

## Design

**D1. One helper builds the address.** A new `lib/sign-in-return.ts` holds the list, its type, the
parameter name and `signInPathReturningTo(path?)`. It returns `/sign-in?redirect_url=<encoded path>`
for a path on the list and a bare `/sign-in` for anything else. `requireSession(returnTo?)` redirects to
its answer. `redirect_url` is the parameter Clerk's card reads ahead of `signInFallbackRedirectUrl`.
The module is pure, so a sign-out button in the browser can use the same helper: the later screens'
people arrive signed in, so they never reach `requireSession()`'s redirect.

**D2. The path comes from a fixed list, never from the request.** The run-time check in the helper is
the boundary. Two things back it up:

- the type refuses any other string, and a test fails if it is ever widened to `string`;
- `app/pages-need-a-session.test.ts` checks **every** `requireSession(` in a page: it is awaited, and
  its argument is nothing or one `<NAME>_PATH` imported from `lib/constants.ts`. No file but a page
  calls it, and only the helper's module names the parameter.

`safeInternalPath` is for a caller-supplied path. There is none here, so only the list's test uses it.

**D3. No path that carries an id.** The test requires each entry to be the route of a real, protected
page with no dynamic segment, so `/p/<id>` can never be one. An athlete's or a program's page keeps the
bare redirect. A later page whose address carries an id, a ticket or a token returns to its static
parent and keeps what it needs on the server. By this redirect the app sends Clerk `/settings` and no id.

**The path is a place, not an identity.** Arriving back is never proof that the same person signed in
again. `DEL-1` and the role change must check that themselves.

**D4. First caller: `/settings`.** Later screens add their own line in their own PR.

**What this does not change.** Who is signed in, what a page checks, or Clerk's settings. A visitor
could already type any `redirect_url` on `/sign-in`, and whether Clerk refuses one that leaves the
site was a check below: on development it does (2026-12-29). The
sign-out button is on `/p` only, which has no return path. If someone signs out in another tab and a
different person signs in from an open Settings page, they reach Settings and see their own group:
that page checks the session and the membership itself.

**A detour, and a loop?** The maintainer's run (development, 2026-12-29) shows the defect above, now
ending in the right place. In one of three arrivals on `/settings` from Google, the server still saw
nobody signed in:

1. `/settings` has a `loading.tsx`, so the page starts to show before `requireSession()` answers. The
   redirect then arrives as a second page load, `/sign-in?redirect_url=%2Fsettings`, about a second after
   the first (from the dev server's request trace).
2. There, Clerk's card finds the session in the browser, logs that `<SignIn/>` "cannot render when a
   user is already signed in", and goes to its after-sign-in address: `/settings`. That request was
   signed in, and nothing followed it.

Why the server saw no session that once is still _inferred_ (step 2 of the defect). `main` takes the
same detour through a bare `/sign-in` and ends on `/p`, so this fix changes where it ends, not whether
it happens. Nobody loses anything typed: the detour starts before the page has shown its content.

It did not repeat in that run. It would loop only if the server went on seeing no session while
Clerk's script saw one, for example if the browser refused the cookies the script writes (_inferred,
not tried_). `main` has the same exposure between `/p` and `/sign-in`.

## Privacy

No new data is stored. Clerk's sign-in screen now reads `/settings` as the destination where it received
the default `/p`: one fact about a signed-out person, with no id. The notice stays true. The inventory
gains one sentence in this PR.

## Files

| File                                        | Change | What                                                                                           |
| ------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| `apps/web/lib/sign-in-return.ts` + test     | NEW    | D1 to D3: the list, its type, the helper                                                       |
| `apps/web/lib/dal/session.ts` + test        | EDIT   | `requireSession(returnTo?)`                                                                    |
| `apps/web/app/settings/page.tsx`            | EDIT   | `requireSession(SETTINGS_PATH)`                                                                |
| `apps/web/app/pages-need-a-session.test.ts` | EDIT   | The call-shape scan, with planted bad calls                                                    |
| `apps/web/e2e/landing.spec.ts`              | EDIT   | The signed-out sweep compares only the path today; it also checks the exact query, written out |
| `docs/features/write-path.md`               | EDIT   | One line beside the session notes                                                              |
| `docs/privacy/data-inventory.md`            | EDIT   | One sentence: what Clerk's sign-in receives                                                    |

## Acceptance

- [x] Signed out, `/settings` redirects to `/sign-in?redirect_url=%2Fsettings`, and every other page
      to `/sign-in` with no query.
- [x] A value off the list never reaches the redirect, even through a cast.

**The maintainer's checks, on development, with a real Google account** _(run 2026-12-29 at
`cf8329eea`: all three passed)_**:**

- [x] Sign in from `/sign-in?redirect_url=/settings`: it ends on `/settings`. In the Network panel, note
      whether the first request for `/settings` is a page load, and what the sign-in request sends Clerk as the
      destination. **Result:** it ended on `/settings`; the first request was a page load, and the
      sign-in request sends Clerk `/settings`.
- [x] With Settings open, sign out in another tab and sign in as a second person: only their group
      shows, and Back does not show the first person's list. **Result:** as expected.
- [x] Sign in from `/sign-in?redirect_url=https://example.org/`: it stays on this site. **Result:** it
      was opened while already signed in, and `//example.org` was opened signed out and then signed in.
      Clerk's script refused both, and both ended on `/p`.

## Review-response log

Plan reviewed at `9d0aca832` by the security and privacy lenses (2026-12-23): BLOCKING 0.

| #   | Lens                           | Finding                                                                | Verdict                 | What changed                                                                        |
| --- | ------------------------------ | ---------------------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------- |
| 1   | Security, SHOULD               | Inferred steps stated as fact; the reproduction omits its precondition | **accepted**            | "The defect" marks each step                                                        |
| 2   | Security, SHOULD               | The scan checks presence and shape, not every call                     | **accepted**            | D2: every call, the import, pages only. The run-time check is named as the boundary |
| 3   | Security, SHOULD               | Later callers arrive signed in and would build the address themselves  | **accepted**            | D1: one shared helper                                                               |
| 4   | Security, NIT; Privacy, SHOULD | The list's test refuses a few shapes, so an id could pass              | **accepted**            | D3: each entry is a real protected page with no dynamic segment                     |
| 5   | Security, NIT                  | The browser sweep drops the query                                      | **accepted**            | Exact query, driven by the list                                                     |
| 6   | Security, outside the diff     | Whether Clerk refuses an off-site `redirect_url` is unconfirmed        | **accepted** as a check | The third maintainer check; its result goes in SECURITY.md in this PR               |
| 7   | Privacy, SHOULD                | The inventory owes a sentence                                          | **accepted**            | The sentence is in this PR                                                          |
| 8   | Privacy, NIT                   | The shared-device case rests on Clerk's internals                      | **accepted**            | The second maintainer check, and "a place, not an identity"                         |
| 9   | Privacy, NIT                   | "Nothing about a person" is too wide                                   | **accepted**            | D3's wording                                                                        |
| 10  | Privacy, aside                 | Someone with no group lands on Settings, not `/p`                      | **no change**           | That screen already links back to `/p`                                              |

The diff was read at `257f65e19` by the same two lenses (2026-12-23): P0 0 · P1 0. The findings above
are closed. Their P2s:

| #   | Lens              | Finding                                                                                                       | Verdict   | What changed                                    |
| --- | ----------------- | ------------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------- |
| 11  | Security; Privacy | The scan for hand-written return addresses missed Clerk's other parameters, props and helpers, and `proxy.ts` | **fixed** | One wider pattern, with a planted case for each |
| 12  | Security          | Two sentences stated an inference as fact                                                                     | **fixed** | "A loop?" here, and the PR description          |
| 13  | Security          | The off-site check's result has nowhere to land                                                               | **fixed** | One dated line in SECURITY.md, 2026-12-29       |
| 14  | Privacy           | The inventory sentence lacked a date, its test, an unread mark and a header entry                             | **fixed** | The lens's wording                              |

An external reviewer read the diff once, at `196ad8403`: P0 0 · P1 0 · P2 4.

| #   | Finding                                                    | Verdict   | What changed                    |
| --- | ---------------------------------------------------------- | --------- | ------------------------------- |
| 15  | A local that shadows the imported constant passed the scan | **fixed** | Refused, with a planted case    |
| 16  | The scan read only TypeScript files                        | **fixed** | It reads every script extension |
| 17  | A second return address inside `ClerkRoot` would go unseen | **fixed** | The one allowed there is pinned |
| 18  | "A loop?" still stated the cookie timing as fact           | **fixed** | Marked inferred                 |

An independent read of the changed test lines, at `8d667f603` (2026-12-30): weakens one test, P0 0 · P1 1 ·
P2 0.

| #   | Finding                                                                                      | Verdict          | What changed                                                                  |
| --- | -------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------- |
| 19  | A parameter or destructured value that shadows the imported constant passed the scan         | **holds**, fixed | The scan reads the syntax tree and refuses any rebinding, with four new cases |
| 20  | The browser sweep built its expected address with the app's helper (raised beside that read) | **holds**, fixed | The address is written out                                                    |

The re-check of those two fixes, at `7579358e9`: both closed; P0 0 · P1 0 · P2 2. Both were fixed here, because
the base refused these cases too.

| #   | Finding                                                                                                            | Verdict          | What changed                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------ | ---------------- | ------------------------------------------------------------------------- |
| 21  | An import that exists only inside a string could satisfy the scan, and an aliased import could carry another value | **holds**, fixed | The import itself is read from the syntax tree, module and name           |
| 22  | A wrapped call, `(requireSession)(next)`, beside a good one was not counted                                        | **holds**, fixed | Every use of the helper must be a recognised call, or the file is refused |

The re-check at `75bbfe375`: 21 and 22 closed; P0 0 · P1 0 · P2 2.

| #   | Finding                                                                                                     | Verdict          | What changed                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------ |
| 23  | An optional call, `requireSession?.()`, passed the scan                                                     | **holds**, fixed | Refused, with a case                                                                                         |
| 24  | The sweep follows Settings to sign-in with its query, so a second redirect on the bare page would go unseen | **rejected**     | Every other protected page in the same test still follows the bare `/sign-in` and fails on a second redirect |

The re-check at `dc13f3e53`: 23 closed, and it agrees with the rejection of 24; P0 0 · P1 0 · P2 1.

| #   | Finding                                                                               | Verdict      | What changed                                                                                                  |
| --- | ------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------- |
| 25  | `await requireSession ()`, with a space, passes now and did not match the old pattern | **rejected** | It is the same call and still checks the session. The old pattern refused its formatting, which Prettier owns |
