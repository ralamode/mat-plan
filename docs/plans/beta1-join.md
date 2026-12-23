# Beta 1 — a second adult joins a group from the app

> **Status: draft, before the panel.** Backlog: [plan.md](../plan.md) → `JOIN-1`. Decided in the
> [G1 spec](../specs/beta-1-g1-first-invited-family.md) § Delta 9 item 4 and § Delta 10 items 3–4
> _(maintainer, 2026-12-16)_. One plan for six PRs. No code ships with it.

## Where this sits

- **Pillar:** Beta 1, after the invite. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar
  `join` ("Second adult joins - plan and 6 PRs"), which starts after `inv` and gates "Widen to 3–5".
- **Waits on:** the Admit screen's PR 1 (the admit core as a runtime module) and PR 2 (the
  recent-sign-in check). If this row starts first, it does that re-hosting instead (§ Shared work).
- **Beside it:** `DEL-1` and the group rename share the Settings screen, so the three run there one
  after another.
- _Roadmap alignment (2026-12-23): advances `MANUAL-1` row A3 and the invite half of `INVITE-1`;
  gates the widening. `ID-1`'s six keep-open items are answered in the log below. No roadmap item
  moves. Checked against the public rows; this session did not open the private roadmap._

## Goal

An admin types another adult's Google address in Settings. That adult signs in, sees which group they
are invited to, ticks the 13+ statement and joins. Today the operator does this by hand with the
`household-claim` correction, and the adult ticks nothing.

## Acceptance

§ Delta 9 item 4, verbatim: _"**The second adult joins in the app,** in the first free slot after the
invite: G2's last slice moves earlier. It brings joining, revoking a pending invite and step-up on
invite, with their privacy rules: join admissions in the household's erasure graph with a proof,
deleted with their invitations by a deletion request, which also blocks new invites; their own purge
rule; the notice's "never asks you to type an email address" changed; and the invitee told who holds
their address and why. Joiners stay owners (D17), and removing a member stays a correction, one still
to be written (`MANUAL-1` A4)."_

Done when:

1. An admin with a recent sign-in invites an address from a 360px screen, sees it listed as pending,
   and can send it again or cancel it. An older sign-in is asked to sign in again first.
2. The invited adult, signed in with that address, sees the group's name and what joining means,
   ticks the statement and lands on the group's athletes. Their membership is an owner's and carries
   the statement's version and time.
3. Nobody else can use the invite: another address, a second use, a cancelled, declined or expired
   invite all answer the same words, and nothing is written.
4. A retry gives the first answer and makes no second membership. A join racing a cancel ends in one
   of the two, never both.
5. Erasing the group leaves no admission row, and no invitation at Clerk that is the group's alone.
6. The co-parent use of `household-claim` is retired from the runbook.

## What is true today (`origin/main` at `da7a9377a`)

| Fact                                                                                                                                                 | Where                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| A join admission is an unused `admissions` row with `household_id` set. Nothing writes one                                                           | `packages/db/src/schema.ts`, `admissions`                                           |
| Nothing stops two live join rows for one address and household; the unique index covers creates only                                                 | `uq_admissions_live_create_email`                                                   |
| The row has no public id, so no screen can name one                                                                                                  | same table's docblock                                                               |
| Once used, a create and a join row read alike, so a replay cannot tell which it was                                                                  | G1 spec § Delta 4                                                                   |
| Setup refuses a join-only adult (`no_admission`, shown as `not_linked`)                                                                              | `queries/setup/admission.ts`, `createAdmissionStanding`                             |
| The result `{ ok: true, existed: false, joined: true }` is reserved; no writer sets it, and `setupHouseholdAction` would drop it                     | spec K13; `apps/web/app/setup-actions.ts`                                           |
| The erasure graph already names admissions by household                                                                                              | `packages/db/src/erasure/graph.ts`, `admissionInHousehold`                          |
| The purge treats an unused join like a create: due 30 days after expiry                                                                              | `queries/setup/purge.ts`, `isPurgeDue`                                              |
| The admit correction refuses an address that holds a join admission; `--remove` deletes every unused row for an address, joins included              | `packages/db/scripts/corrections/admit.ts`, `stepOne`, `removeApply`                |
| No correction removes a member                                                                                                                       | [MANUAL-1](../specs/manual-1-what-is-still-done-by-hand.md) A4                      |
| Every signed-in member is an owner: sees every athlete's log and weigh-ins, edits, exports                                                           | `data-inventory.md`, export row                                                     |
| No step-up exists. Clerk's own dialog takes email code, phone code, password or passkey as a first factor, not Google; production allows Google only | `@clerk/shared` 4.53.0 `types/sessionVerification.d.ts`; runbooks.md, "Google only" |

## Decisions

### J1. The invite is the existing admission row, plus a public id

Migration adds to `admissions`:

- `public_id uuid`, unique, NULL for a create. The id a screen sends to resend, cancel, join or
  decline. UUIDv7, made by the app.
- `CHECK admissions_join_public_id_check`: `used_at IS NOT NULL OR (household_id IS NULL) = (public_id IS NULL)`.
  An unused join always has one and an unused create never does.
- `uq_admissions_live_join`, unique on `(household_id, email)` where unused and `household_id` is set.

`public_id` stays on the row after use, so **a used row with a public id was a join**. That is what a
replay reads to answer `joined: true`, and why no kind column is added. The table is a handful of
rows, all creates, so the CHECK validates at once and the plain index takes a brief lock.

Rejected: a separate `invites` table (a second home for an invitee's address, with its own purge,
erasure and Clerk clean-up); a kind column (a second statement of what `household_id` already says).

**Not stored: who sent the invite.** A membership holds no name, so the app could show nothing with
it. The audit record is G2's (§ What G2 still closes).

### J2. Joining is its own action, answering in setup's words

`joinHousehold({ clientId, inviteId, audienceStatement })` returns `setupResultSchema`. The setup
input keeps its three required keys, so nothing already built changes shape.

One transaction, in setup's order:

1. **Replay:** a used **join** row under this `clientId`, whose household is among the caller's live
   memberships → `{ ok: true, existed: false, joined: true }`. Setup's own replay gains the opposite
   conjunct (`public_id IS NULL`), so neither action answers for the other.
2. **A caller already in a group:** the invite's household is one of theirs (looked up by `inviteId`,
   used or not) → `{ ok: true, existed: true }`. Any other → `in_another_group`, a new public word,
   and nothing is written. It says only what the caller knows about themself.
3. **The statement:** not the current version → `statement_outdated`.
4. **Consume, conditionally:** `UPDATE admissions SET used_at, used_client_id, email = NULL WHERE
public_id = $invite AND email = $verified AND used_at IS NULL AND expires_at > now()` and the
   household is live, `RETURNING household_id`. No row → `not_linked`, whatever the reason: unknown,
   another address's, cancelled, expired, or used by someone else.
5. **The membership:** `insertHouseholdMember` with a new `joinScope(id)`, whose one argument is step
   4's returned id, role `owner`, and the ticked version.

A lost race or a unique violation rolls back and re-reads, exactly as `setupHousehold` does. The
refusal is confirmed by a second membership read before it is answered.

**The household comes from the row, never from the request.** `inviteId` alone opens nothing: the
verified primary address must match, read from Clerk by `projectClerkUser` as setup does.

**Declining** (`declineInvite({ inviteId })`) deletes the row under the same address match. It is
idempotent: a missing row answers success. It needs no recent sign-in, since it only gives up access.

### J3. Sending: one answer whether or not the address has an account

`inviteAdult({ email })`, for an owner, runs on the admit core's port and lock (a new entry point;
never `admitAddress`, which writes creates).

| What the core finds                                      | What it does                                                                         | Answer     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------- |
| A live join row for this address and household           | Nothing. No second email                                                             | `ok`       |
| No account at Clerk, no invitation                       | Clerk invitation for 7 days, then the row, expiring 7 days from the database's clock | `ok`       |
| No account, a matching pending invitation                | The row only                                                                         | `ok`       |
| An account exists                                        | The row only. Clerk refuses to invite an existing account                            | `ok`       |
| An expired join row                                      | Replaced, as a resend                                                                | `ok`       |
| Three unused invites already stand for this group        | Nothing                                                                              | `too_many` |
| Clerk fails, times out or answers something unrecognised | Nothing written here                                                                 | `unsure`   |
| Another send holds the lock                              | Nothing                                                                              | `busy`     |

- **The owner is never told an address has an account.** That would let any owner test whether
  someone uses the app. The three `ok` rows are byte-identical, and the screen's sentence is true of
  all of them (§ Screens). Timing can differ by one Clerk call; accepted, with ten sends a day.
- **An address already in another group** also answers `ok`. That adult is never shown the invite and
  it expires. The form says so in general terms.
- **A live create admission** for the address does not block an invite. The adult chooses (J6).
- **`ignoreExisting` stays false.** A Clerk error leaves as a status and a code only (`clerkCall`).

**Resend** (`resendInvite({ inviteId })`) deletes the address's pending Clerk invitation, creates a
new one, then updates the row: a new `public_id`, a new expiry, conditional on the old id and the
expiry it read. A repeated tap sends the old id, finds nothing, answers `not_found`, and no second
email goes out. If the row was cancelled or used meanwhile, the update matches nothing and the
invitation just made is deleted.

**Cancel** (`cancelInvite({ inviteId })`): first `expires_at = now()`, committed on its own, so the
invite is dead whatever happens next. Then, under the lock, Clerk's invitation is deleted and then
the row. If Clerk fails, the row stays listed as "Couldn't finish cancelling. It can't be used", with
Cancel to try again, and the purge finishes it otherwise. **An invitation is kept when any other
unused admission holds the address,** the purge's rule today.

### J4. Seven days, and a purge of its own

- The invite and Clerk's invitation both last `JOIN_INVITE_DAYS = 7`.
- `isPurgeDue` gains a join arm: due **7 days** after expiry, against 30 for a create. The 30 days
  exist so the operator can recover an admission; a join needs only long enough for the admin to see
  "expired" and send it again. `countDue` and `countOverdue` follow, so `PURGE-1` needs no change.
- A person still deletes, weekly (option A). The runbook's mailbox check is skipped for a join: the
  operator never wrote to that person.

### J5. A recent sign-in, shared with the Admit screen and `DEL-1`

Send, resend and cancel ask the Admit plan's `hasRecentSignIn()`: a completed sign-in in the last 10
minutes, read from Clerk's `fva` claim on the server, failing closed. One helper and one number for
the three features. Joining and declining don't ask: the adult has just signed in, and neither
changes what anyone else has.

The user refreshes it by signing out and in again with Google, because Clerk's in-place dialog has no
Google option (table above). Clerk's guide: _"Users without any of the above factors cannot
reverify."_

**What it proves:** someone completed a Google sign-in in this browser within 10 minutes. **It does
not stop a person holding an admin's unlocked phone,** where Google may sign back in with one tap.
Here that person could let an outsider read the group's logs, so three things stand beside it: the
confirm step names what the invited adult will be able to do; every admin sees pending invites and
the number of admins in Settings; and an invite takes effect only when its own Google account is used.

Alternatives, for the maintainer (§ Needs a decision): turning on email codes in Clerk (a second way
to sign in, and on the same phone the code arrives on it); a passkey or authenticator app for admins
(real protection, and set-up work for every family).

⚠️ **Unverified:** that a Google sign-in resets `fva`. The Admit plan's PR 2 opens with that probe,
and this row's send PR cannot start before its answer.

### J6. More than one invitation: the adult chooses

The resolver returns `{ create: boolean, invites: { id, groupName, expiresAt }[] }` for a signed-in
adult in no group, by verified primary address. One invite shows its group. Several show a choice
with nothing selected. A create admission beside them adds "Set up my own group instead", which
shows today's setup screen. Nothing is accepted automatically.

**This changes one G1 rule:** § Delta 4 lets nothing about the target household reach a join-only
adult. From this row, its **name** does, to the matching verified address only. No athlete, count or
member does. PR 2 records that as a dated spec delta.

### J7. Limits

- `INVITE_RATE_LIMIT`: 10 sends and resends per adult per day, its own limiter. **It refuses when the
  limiter is unreachable,** unlike the logging limits: these calls send email to a stranger, and
  Clerk's guide gives the whole instance 100 invitations an hour, shared with the operator's.
- Three unused invites per group, counted in the transaction that locks the household row. An expired
  row counts until it is cancelled, so the list on the screen is the thing to clear.
- Joining and declining use the shared mutation limit.

### J8. Erasure and deletion requests

- **`DEL-1`'s request** cancels every pending invite in its own transaction and refuses new ones
  while it is pending. Send and join both lock the household row and check. Whichever of `DEL-1` and
  this row lands second wires it, with the test. Cancelling the deletion does not bring invites back.
- **The operator's erase** deletes the rows through `HOUSEHOLD_GRAPH`. Clerk's invitations live
  outside that transaction, so the runbook gains a step before it: cancel the group's invites through
  the admit correction's `--remove` for each address the pre-flight lists. ⚠️ `--remove` deletes every
  unused row for an address, another group's invite included; PR 3 adds `--household` to limit it.
- **An invitee who asks to be forgotten:** `--remove`, as today, or Decline.

### J9. What the removal gap costs

An admin who invites the wrong person has given them everything, and no screen or script takes it
back. The member-removal correction (`MANUAL-1` A4) has no plan yet. **This plan makes it a gate on
PR 5,** the PR that turns inviting on. The correction also cancels the group's pending invites, since
a removed admin may have sent one. The screen says how to ask: the address in the privacy notice.

## The flow

```mermaid
sequenceDiagram
  participant A as Admin
  participant S as App server
  participant C as Clerk
  participant D as Database
  participant J as Invited adult
  A->>S: invite this address
  S->>S: session, owner, recent sign-in, limit, body
  S->>C: account or pending invitation for the address?
  S->>C: create a 7-day invitation, if neither
  S->>D: write the join admission, with a public id
  S-->>A: invited (the same words in every case)
  C-->>J: invitation email, if they have no account
  J->>S: signs in with Google
  S->>C: verified primary address
  S->>D: unused, unexpired invites for it
  S-->>J: the group's name and the 13+ statement
  J->>S: join, with the tick
  S->>D: consume the invite and add the membership, in one transaction
  S-->>J: the group's athletes
```

## Screens

Words on screen are "group" and "admin" (§ Delta 10 item 6). Both screens are one column.

### Settings → "Adults in this group"

An admin sees it after the athletes. It shows a count ("2 admins"), pending invites and one button.

1. **Sign-in older than 10 minutes:** the list shows without its buttons, and "To invite or cancel,
   sign in again. This needs a sign-in from the last 10 minutes." One button signs out and returns
   here. Nobody types an address and then loses it.
2. **"Invite an adult"** opens the form. One field, "Their Google email address", with "Exactly the
   address they sign in to Google with. A different one won't work." `type="email"`,
   `autocomplete="off"`, `autocapitalize="none"`, `spellcheck="false"`. Button: "Continue".
3. **Confirm.** The address on its own line, wrapping anywhere. Then: "They'll be an admin, like you.
   They can see and change every athlete's training and weigh-ins, download it, invite others and ask
   to delete the group. Only invite an adult you trust with that." Buttons: "Send invite", "Change
   address".
4. **Sent.** "Invited. It works for 7 days. Now tell them yourself: sign in to mat-plan with this
   Google address. New people also get an email from our sign-in service." That is true whether or not
   Clerk sent one. Focus moves here.
5. **A pending row:** the address, "Expires 30 December" or "Expired", and two buttons stacked under
   it at 360px: "Send again" and "Cancel invite". Cancel asks once: "Cancel this invite? They won't
   be able to join with it."
6. **Under the list:** "To take an adult out of the group, write to us", linking the notice's address.

Refusals keep the typed address: `too_many` "You have 3 invites open. Cancel one first."; `unsure`
"Couldn't confirm this went through. Try again: it won't send a second email if the first one went
out."; `busy` and `retry` "Try again in a minute."

### `/p`, signed in, in no group, with an invite

1. Heading: "Join a group". "Signed in as …" under it.
2. "You're invited to join **Home**." With several: a radio group, "Which group do you want to join?",
   nothing selected.
3. What it means, before the tick: "You'll be an admin. You'll see and can change every athlete's
   training in this group, and its other admins will see what you add. Join only if you know who
   invited you."
4. Who holds the address: "An admin of this group gave us your email address so you could join. We
   remove it when you join or decline." with the privacy notice link.
5. The 13+ checkbox, unticked, with the shared wording.
6. "Join group" (full width), then "Decline" as a quieter button. Decline asks once: "Decline this
   invite? You'd need a new one to join."
7. With a create admission: "Set up my own group instead".

After joining: `/p` with the group's athletes. After declining: the next invite, setup, or today's "No
group for this account". `not_linked`: "This invite can't be used any more. Ask for a new one."
`in_another_group`: "You're already in a group, so you can't join this one." `statement_outdated`: a
full load, as setup does.

**"No group for this account" changes one sentence.** "Adding an account is done by hand, and nothing
on this screen can do it" stops being true. It becomes: "If someone invited you, ask which address
they used. An invite works for 7 days." No masked address is shown: this design has no link that
knows one, so there is nothing to mask, and `INVITE-1`'s question 2 stays with a link if one is built.

**At 360px:** the shell leaves 328px. Buttons are full width and stacked, the longest label ("Set up
my own group instead", about 230px at 16px) fits on one line, and the address uses
`overflow-wrap: anywhere`. Every target is 44px or taller, the checkbox by its whole label.

## The six PRs

Each is strict. Lens lists follow "Review by risk"; the screens' three-lens UX panel ran on this plan.

### PR 1 — `db`: invites get a public id and one live row per address

| Path                                                     | Change | What & why                                                                                                                                     |
| -------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/schema.ts` + generated migration        | EDIT   | J1's column, CHECK and two unique indexes, with `lock_timeout` and the index's written Squawk reason                                           |
| `packages/db/scripts/verify/setup.ts`                    | EDIT   | An unused join without an id is refused, a create with one is refused, a second live join is refused, one address in two households is allowed |
| `packages/db/scripts/mutations/`                         | NEW    | One patch per constraint                                                                                                                       |
| `docs/privacy/data-inventory.md`, `docs/architecture.md` | EDIT   | The column; the ERD                                                                                                                            |

The migration number and patch numbers come from the queue when it is cut.

### PR 2 — `feat(db)`: joining and declining, with no screen

| Path                                                       | Change | What & why                                                                                                                                 |
| ---------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/shared/src/setup-shapes.ts`, `program/` writes   | EDIT   | `joinHouseholdSchema`, `declineInviteSchema` (strict objects), `in_another_group`. The contract owner's files: agreed with that lane first |
| `packages/db/src/queries/setup/admission.ts`               | EDIT   | `isUsableJoinAdmission(email)`, the one predicate; `usableInvitesFor(email)` → id, group name, expiry                                      |
| `packages/db/src/writers/setup/join-household.ts`          | NEW    | J2                                                                                                                                         |
| `packages/db/src/writers/setup/{setup-household,scope}.ts` | EDIT   | The replay's `public_id IS NULL`; `joinScope`, pinned to one caller                                                                        |
| `packages/db/src/queries/setup/purge.ts`                   | EDIT   | J4's join arm                                                                                                                              |
| `packages/db/src/writers/setup/owed.test.ts`               | EDIT   | The join writer's owed statement proof becomes real                                                                                        |
| `packages/db/scripts/{verify,concurrency}/`                | EDIT   | § Tests                                                                                                                                    |
| G1 spec, K13 and § Delta 4; ADR 0010's replay table        | EDIT   | Dated deltas: the join row is built, the new word, the name shown (J6), the join's replay key                                              |

### PR 3 — `feat(db)`: sending, resending and cancelling, with no screen

| Path                                                      | Change | What & why                                                                                         |
| --------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------- |
| `packages/db/src/admit/invite.ts`                         | NEW    | J3 over the Admit plan's port and lock                                                             |
| `packages/db/scripts/corrections/admit.ts` + test         | EDIT   | `--remove --household` (J8)                                                                        |
| `packages/db/scripts/{verify,concurrency}/`, `mutations/` | EDIT   | § Tests                                                                                            |
| `docs/features/write-path.md`, `docs/runbooks.md`         | EDIT   | The lock's new user; the household erase's invitation step; the purge's mailbox check skips a join |

### PR 4 — `feat(web)`: the join screen

Live at once, and shown to nobody until an invite exists.

| Path                                                                            | Change | What & why                                                                           |
| ------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------ |
| `apps/web/lib/dal/setup/setup.ts`                                               | EDIT   | The resolver returns J6's shape from the one `cache()`d Clerk read; join and decline |
| `apps/web/app/setup-actions.ts` + `test/{server-actions.json,action-matrix.ts}` | EDIT   | Two actions; the result builder carries `joined`                                     |
| `apps/web/components/onboarding/join-screen.tsx` + copy, test                   | NEW    | § Screens                                                                            |
| `apps/web/app/p/page.tsx`                                                       | EDIT   | The third branch, its title                                                          |
| `docs/privacy/{notice,data-inventory}.md`                                       | EDIT   | The join half: what an invited adult's row holds, and who reads the group's name     |

### PR 5 — `feat(web)`: inviting an adult from Settings

Turns inviting on. **Gates:** the member-removal correction on `main` (J9), the `fva` probe's answer
(J5), and the notice's edits in this same PR.

| Path                                                     | Change   | What & why                                                                                                                                                               |
| -------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/lib/dal/invites.ts`                            | NEW      | Owner check, recent sign-in, the port over `clerkClient()`, the list DTO (id, address, expiry), the admin count                                                          |
| `apps/web/app/settings/invite-actions.ts` + registry     | NEW      | Send, resend, cancel. Order: Sentry wrapper, `enterMutation`, owner, recent sign-in, invite limit, zod, DAL                                                              |
| `apps/web/app/settings/{page,adults}.tsx` + copy, test   | EDIT/NEW | § Screens                                                                                                                                                                |
| `apps/web/lib/rate-limit.ts`                             | EDIT     | J7                                                                                                                                                                       |
| `packages/shared/src/invite-shapes.ts`                   | NEW      | Inputs, results, words, `JOIN_INVITE_DAYS`, `MAX_PENDING_INVITES`                                                                                                        |
| `docs/privacy/{notice,data-inventory}.md`, `SECURITY.md` | EDIT     | "Never asks you to type an email address" is false from here: an admin types another adult's. Who holds it, why, for how long, and that every admin of the group sees it |
| ADR 0010                                                 | EDIT     | `confirm_again` as a word about the caller, unless the Admit screen's delta already added it                                                                             |

### PR 6 — `test(e2e)`: the join end to end, and the by-hand step retired

`e2e/join.spec.ts` through the contract owner's principal seam: invite, join, land on the athletes,
at 360px with axe. The runbook's "A tester can't get in" sends a second adult to the admin, not to
`household-claim`, which stays for restore and production binds. `MANUAL-1` A3 closes. The tester
guide says how to invite. One real invite on the development instance first, by hand.

## Tests

- **Boundary, each action:** no session; a signed-in non-owner (`member`, made by fixture); a stale
  sign-in; a bad body; an extra `householdId` key. Zero Clerk and zero database writes in each.
- **Isolation:** another group's `inviteId` to resend or cancel is `not_found`. The list holds the
  caller's group only. Another address's `inviteId` to join or decline changes nothing.
- **One answer:** an address with an account, without one, and with a pending invitation give
  byte-identical results; so do unknown, cancelled, expired, used and mismatched invites at join.
- **Join, in `db:verify`:** the membership is in the admission's household, an owner, with the
  version and time; the email is cleared; no household is made; a soft-deleted household refuses; the
  replay says `joined`; setup's action with that `clientId` does not. One mutation patch per conjunct.
- **Races, in `db:concurrency`:** join against join, join against cancel, join against resend, join
  against the household's soft delete, two groups' invites joined in two tabs.
- **Sending, with a fake Clerk:** each row of J3's table; a crash between Clerk and the row, then a
  retry, sends one email; cancel with Clerk down leaves a dead row; a cancel during a resend leaves
  no invitation; another unused admission keeps the invitation.
- **Purge:** a join is due at 7 days and a create is not. **Erasure:** a pending and a used join both
  go, and another group's invite to the same address stays.
- **Privacy:** a Clerk error carrying the address reaches no event, breadcrumb or log line.

## The G2 brief's rules, one by one

| Rule                                                                     | Here                                                              |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| A join invite never creates a group, nor stands in for the tick          | Met: J2                                                           |
| Bound to one address; accepted only by its verified holder; single use   | Met: J2 step 4                                                    |
| Seven days; resend replaces                                              | Met: J3, J4                                                       |
| More than one: the adult chooses; nothing transfers by itself            | Met: J6                                                           |
| An existing member's role is untouched                                   | Met: J2 step 2 writes nothing                                     |
| No athlete data before membership                                        | Met: the group's name only                                        |
| Decline, cancel and expiry work at once, even if clean-up fails          | Met: J3, cancel                                                   |
| Accept, revoke and leave are serialized; a replay makes no second member | Met for accept and revoke. Leave and promote don't exist yet      |
| Clerk delivers; our database decides                                     | Met                                                               |
| Rate-limited, a retention rule, no address in diagnostics                | Met: J4, J7                                                       |
| Recent sign-in on the invite's lifecycle, no other way round it          | Met for send, resend, cancel. Its limit is J5's                   |
| **An audit row written with the membership**                             | **G2 closes it.** No audit table exists; G2's spec owns its shape |
| **New adults default to Member**                                         | **G2 closes it.** Joiners are owners until its role slice (D17)   |

## Shared work

- **With the Admit screen** ([its plan](./beta1-admit-screen.md), in review): its PR 1 (port, lock)
  and PR 2 (`hasRecentSignIn`). If this row starts first, its PR 3 is preceded by that re-hosting.
- **With `DEL-1`:** the recent-sign-in check, counted once, and J8's rule.
- **With `PURGE-1`:** J4 changes the predicate it counts by, and nothing in its route.
- **With G2:** its Member role changes `joinScope`'s one role and the sentence in the confirm step.

## Risks / rollback

- **A wrong address is invited.** The confirm step, the 7 days and Cancel. After they join: the
  removal correction (J9).
- **An outsider gains a group's logs through an admin's phone.** J5 says what stops it and what does not.
- **The invite email looks like it is from nobody the person knows.** The sent screen asks the admin
  to tell them, and the join screen says to join only if they know who invited them.
- **The recent-sign-in claim changes in a Clerk update.** Inviting stops, and joining still works.
- **Rollback:** remove the Settings section and nobody can invite. Pending invites still work or
  expire. The migration is additive and stays.

## Out of scope

Roles and removing or leaving in the app; an audit table; showing who the admins are (it needs names
or addresses the app does not hold); telling other admins by email; an invite link of our own; a
stranger asking to join (`INVITE-1`); a second group for one adult (`ID-1`); an athlete's own login.

## Needs a decision

1. **Is a fresh Google sign-in enough to invite an adult in Beta 1?** Recommended: yes, with J5's
   three limits beside it, and revisit before the Pilot. Clerk cannot do better on a Google-only
   instance without a new sign-in method or a second factor for each admin.
2. **Who writes the member-removal correction, and does it gate inviting?** Recommended: it gates PR
   5, as its own row before it.

## `ID-1`'s six keep-open items

| #   | Item                                       | Here                                                                                                                        |
| --- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile  | Held. A join makes a membership for a login and no athlete profile                                                          |
| 2   | Every access decision through the scope    | Held for members. A person in no group has no scope: the join reads invites by verified address and returns no household id |
| 3   | One group per person is only a Beta 0 rule | Held. Replays look among memberships. `in_another_group` is an action's rule, in one place, to lift when `ID-1` does        |
| 4   | Nothing pins an athlete to a household     | Held. No athlete is read or written                                                                                         |
| 5   | No age-based permission                    | Held. The tick is a statement; a missing one is incomplete input                                                            |
| 6   | Roles stay a shared const and a CHECK      | Held. No role is added                                                                                                      |

## Review-response log (adversarial panel)

_Pending round 1._ Lenses owed: `ux-reviewer` ×3, `security-reviewer`, `privacy-reviewer`,
`correctness-reviewer`, and one external read. `db-safety-reviewer` is owed on PR 1's diff.
