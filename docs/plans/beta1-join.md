# Beta 1 — a second adult joins a group from the app

> **Status: reviewed, round 1 reconciled (log at the end).** Backlog: [plan.md](../plan.md) →
> `JOIN-1`. Decided in the [G1 spec](../specs/beta-1-g1-first-invited-family.md) § Delta 9 item 4
> and § Delta 10 items 3–4 _(maintainer, 2026-12-16)_. One plan for eight PRs. No code ships with
> it.

## Where this sits

- **Pillar:** Beta 1, after the invite. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar
  `join` ("Second adult joins - plan and 6 PRs"), which starts after `inv` and gates "Widen to 3–5".
- **Waits on:** the Admit screen's PR 1 (the admit core as a runtime module). If this row reaches
  the core first, it does that re-hosting instead (§ Shared work). PR 0, the recent-sign-in check,
  waits for nothing, and the Admit screen's PR 2 waits for it.
- **Beside it:** `DEL-1` and the group rename share the Settings screen, so the three run there one
  after another.
- _Roadmap alignment (2026-12-23): advances `MANUAL-1` row A3 and the invite half of `INVITE-1`;
  gates the widening. `ID-1`'s six keep-open items are answered in the log below. No roadmap item
  moves. Checked against the public rows; this session did not open the private roadmap._

## Goal

An admin types another adult's Google address in Settings. That adult signs in, sees which group
they are invited to, ticks the 13+ statement and joins. Today the operator does this by hand with
the `household-claim` correction, and the adult ticks nothing.

## Acceptance

§ Delta 9 item 4, verbatim: _"**The second adult joins in the app,** in the first free slot after
the invite: G2's last slice moves earlier. It brings joining, revoking a pending invite and step-up
on invite, with their privacy rules: join admissions in the household's erasure graph with a proof,
deleted with their invitations by a deletion request, which also blocks new invites; their own purge
rule; the notice's "never asks you to type an email address" changed; and the invitee told who holds
their address and why. Joiners stay owners (D17), and removing a member stays a correction, one
still to be written (`MANUAL-1` A4)."_

Done when:

1. An admin invites an address from a 360px screen, after a recent sign-in, and sees it listed. Any
   admin can cancel it.
2. The invited adult, signed in with that address, sees who invited them, the group's name, what
   joining gives them and who holds their address. They tick the statement and land on the group's
   athletes. Their membership is an owner's and carries the statement's version and time.
3. Nobody else can use the invite: another address, a second use, a cancelled, declined or expired
   invite all answer the same words, and nothing is written.
4. A retry gives the first answer and makes no second membership. A join racing a cancel ends in one
   of the two, never both, even when the join's transaction began first.
5. The group cannot be erased while it has an open invite, so no invitee's address is left at Clerk
   with nothing here pointing to it.
6. Every other admin can see that a new admin joined, and when.
7. The co-parent use of `household-claim` is retired from the runbook.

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

### J1. The invite is the existing admission row, with a public id and its sender

The migration adds to `admissions`:

- `public_id uuid`, unique, NULL for a create. The id a screen sends to cancel, join or decline.
  UUIDv7, made by the app.
- `invited_by_member_id bigint`, a foreign key to `household_members`, indexed. Set while a join is
  unused, cleared when it is used.
- `admissions_join_shape_check`, **in a second migration (PR 1b)**. Unused: `household_id`, `public_id` and `invited_by_member_id` are
  all set or all NULL. Used: `invited_by_member_id` is NULL.
- `uq_admissions_live_join`, unique on `(household_id, email)` where unused and `household_id` is
  set.

`public_id` stays after use, so **a used row with a public id was a join**. A replay reads that to
answer `joined: true`, and no kind column is needed. Production should hold no unused join row, and
the CHECK's scan fails if it does, so that count is a merge gate (PR 1b).

**Why the sender is kept** (decision 3). The invited adult is asked to join only if they know who
invited them, and most groups are called "Home", setup's default. Without the sender the screen asks
for a check it gives no way to make. The row holds a membership id, never an address: the sender's
address is read from Clerk when the join screen renders: their verified primary address only, never
a name, a picture or a second address, pinned by a test. If that read fails, the screen offers "Try
again" and no Join button.

Rejected: a separate `invites` table (a second home for an invitee's address, with its own purge,
erasure and clean-up); a kind column (a second statement of what `household_id` says).

### J2. Joining is its own action, answering in setup's words

`joinHousehold({ clientId, inviteId, audienceStatement })` returns `setupResultSchema`. Setup's
input keeps its three required keys.

**A usable invite** is one predicate, `isUsableJoinAdmission(email)`: unused, `household_id` set,
this address, `expires_at > clock_timestamp()`, a live household, and a sender who is still a live
owner of it. So removing an admin ends the invites they sent.

In order:

1. **Replay:** a used row with this `clientId` **and** this `inviteId` as its `public_id`, whose
   household is among the caller's live memberships → `{ ok: true, existed: false, joined: true }`.
   Setup's replay gains `public_id IS NULL`, so neither action answers for the other.
2. **A caller who already has a membership:** in the invite's household →
   `{ ok: true, existed: true }`; in any other → `in_another_group`, a new public word. A membership
   in a soft-deleted household counts here, because `uq_household_members_clerk_user` still holds
   it.
3. **The statement:** not the current version → `statement_outdated`.
4. **The invite:** none usable for this `inviteId` and address → `not_linked`, whatever the reason.
   Usable, but the `clientId` is already spent on another row → `not_found`, and the screen reloads
   for a new id (setup's rule, K13).
5. **One transaction:** `SELECT … FOR SHARE` the invite's household; check no deletion is pending;
   then
   `UPDATE admissions SET used_at, used_client_id, email = NULL, invited_by_member_id = NULL WHERE public_id = $invite AND household_id = $locked AND`
   the predicate, `RETURNING household_id` (`used_at` is `now()`, as in setup, so it is never later
   than the expiry it was checked against); then `insertHouseholdMember` with `joinScope(id)`, whose
   one argument is that returned id, role `owner`, and the ticked version.

No row, or a unique violation: roll back, then answer from steps 1, 2 and 4 again, as
`setupHousehold` does. The predicate alone checks that the household is live, under the lock, so one
proof can fail on it. The household never comes from the request, and `inviteId` alone opens
nothing: the verified primary address must match, read by `projectClerkUser` as in setup.

**Lock order, for every writer here:** the admit lock, then the household, then the admission. **The
admit lock is only ever tried, never waited for** (`busy`), and nobody asks for it while holding a
household: Postgres could not see that wait as a deadlock, because the holder's connection is idle.
`DEL-1`'s request and the erase hold the household when they reach admissions, so the reverse order
would deadlock. The erase also locks programs and profiles before the household; nothing here may
lock either. `FOR KEY SHARE` is not enough: it lets a soft delete through.

**`clock_timestamp()`, not `now()`.** `now()` is the transaction's start. A join that began before a
cancel committed would compare against the earlier time and still succeed. Cancel also changes
`public_id`, so that join matches nothing either way.

**Declining** (`declineInvite({ inviteId })`) makes the row dead under the same address match, then
clears it as Cancel does. A missing row answers success.

### J3. Sending: check, write the row, then ask Clerk

`inviteAdult({ email })`, for an owner. A new entry point on the admit core's port and lock, never
`admitAddress`. **The whole sequence holds the admit lock:** the Admit plan's transaction-scoped
lock on a connection of its own, kept open across the Clerk call, since a session lock would not
survive the pooler. That plan writes its admission on the holder itself. Here the row must commit
before Clerk is called, so the holder is **a mutex only** and the writes commit on a second
connection, each after checking, inside its own transaction, that the holder's backend id still
holds the lock in `pg_locks`. A failed try-lock would only prove that somebody holds it. The Clerk
calls together get a time limit under the holder's idle limit. PR 3 adds that variant to `lock.ts`.
**Accepted gap:** if the holder is lost (its 60-second idle limit, or a database restart) between a
check and a Clerk call, a cancel and a new invite for one address can cross, leaving a live invite
whose email link is dead. Cancel's guarded delete keeps the row, nobody gains access, and cancelling
and inviting again repairs it.

1. **One transaction, before Clerk is asked anything about the address:** lock the household
   `FOR UPDATE`; the caller is still a live owner of it; no deletion is pending; the unused row for
   this address and group, if there is one, is **kept** when it is usable (J2) and this admin's own
   (go to step 2), **refused** when it is usable and another admin's (`already_invited`), and
   **replaced** in every other case; the group has room (J7); then insert the row, expiring in 7
   days. Those three cases cover every row `uq_admissions_live_join` can hold, an invite whose
   sender was since removed included, so the insert cannot collide. The caller's own address is
   refused earlier, from the one read of their own Clerk record.
2. **Then Clerk:**

| What Clerk holds for the address                               | What the core does                                                                                              |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| One account, whose verified primary address is this one        | Nothing. Clerk refuses to invite an existing account                                                            |
| A pending invitation that lasts at least 7 more days           | Nothing                                                                                                         |
| A pending invitation that ends sooner                          | Deletes it and creates one, **unless another unused admission holds the address, expired or not: then nothing** |
| Neither, or the address is only a secondary one on one account | Creates one. "Already has an account" counts as done                                                            |

Two or more accounts matching is `unsure`, and nothing is created, as the admit correction does.
When another admission holds the address, its invitation may end before ours: a new person then has
to be invited again. That is better than killing the link the operator sent.

**The row comes first so that our database always knows what Clerk may hold.** The admit correction
writes Clerk first, because an operator reads its output. Here nobody does: a crash after Clerk's
call would leave a stranger's address there with nothing pointing to it. With the row first, a retry
repeats step 2 and sends no second email.

**The answers.** `ok` with the row's own expiry, the same for every row of the table;
`already_invited` with that invite's expiry, which Settings already shows; `is_member` for the
caller's own address; `group_full`; `deletion_pending`; `busy` when the lock is held; `unsure` when
Clerk failed or timed out, with the row kept.

- **The admin is never told an address has an account,** which would let any admin test whether
  someone uses the app. Timing can differ by a Clerk call; accepted at J7's limits.
- **Every Clerk invitation lasts `ADMIT_DAYS` (14), whoever sends it.** The core works out an
  invitation's end from its creation date, and Clerk's type has no expiry field, so a second
  lifetime would make that wrong. The 7 days live on our row, which is what decides.
- **An address in another group** answers `ok`: that adult is not shown the invite and it expires.
  The form says so to everyone (§ Screens).
- **A create admission and an invite can stand together,** in either order. Today the operator's
  admit refuses an address that holds a join, so any admin could block an admission; PR 3 lifts
  that.

**There is no "Send again".** Cancelling and inviting again does the same, and a resend would need
its own rules for a shared Clerk invitation, a repeated tap, an address that has since signed up,
and an invited adult with the old screen open.

**Cancel** (`cancelInvite({ inviteId })`), any admin of the group:

1. In one transaction: `expires_at = clock_timestamp()` and a new `public_id`,
   `WHERE used_at IS NULL`. The invite is dead from this commit. Nothing matched → `not_found`, and
   the list reloads, showing the new admin if they had already joined.
2. Under the admit lock: re-read the row by its internal id; stop if it is gone or live again.
   Delete Clerk's invitation **unless another unused admission holds the address**. Delete the row,
   `WHERE` it is still unused and ended.

If step 2 fails, the row stays listed as ended with "Remove", which runs step 2 again. A row that
expired by itself looks the same and needs the same thing, so no cancelled state is stored.

### J4. Seven days, and a purge of its own

- `isPurgeDue` gains a join arm: due **7 days** after expiry, against 30 for a create. The 30 days
  let the operator recover an admission. A join needs only long enough for the admin to see it
  ended.
- A person still deletes, weekly (option A). So an unused address is held for up to 7 days, then 7
  more, then until that week's run: **about three weeks at most, and the notice says that.**
- `--show-due-addresses` lists creates only. It exists for the check of the operator's own messages,
  and the operator never wrote to a join's address. Joins are counted.

### J5. A recent sign-in to invite, shared with the Admit screen and `DEL-1`

Sending asks `hasRecentSignIn(minutes)`, **built here, in PR 0,** and used by the Admit screen,
`DEL-1` and gate 2, none of which builds its own _(desk, 2026-12-23)_. It asks
`has({ reverification: 'strict' })`: a completed sign-in in the last 10 minutes, checked on the
server, failing closed. Ten minutes is one constant; a caller may ask for a shorter time, through
Clerk's object form (`{ level: 'second_factor', afterMinutes }`), since `'strict'` is fixed at ten.
Clerk labels this option a public beta, "not recommended for production use". It is used because it
fails closed. The operator can fall back to the command line; an admin whose check breaks cannot
invite until it is fixed. An impersonated session (Clerk's `actor` claim) is never recent.

The adult refreshes it by signing out and in again with Google, because Clerk's in-place dialog has
no Google option. Clerk's guide: _"Users without any of the above factors cannot reverify."_

**What it does not stop: someone holding an admin's unlocked phone,** an athlete included. Google
may sign back in with one tap, and that person can invite their own second account. Nothing here
prevents that. What this plan adds is that it is noticed:

- Settings lists each admin with the date they joined, from `household_members.created_at`.
- For 14 days, `/p` tells the group: "A new admin joined on 24 December."
- Each send, cancel and join reports one fixed Sentry event with the group's and the invite's public
  ids, and no address.

Alternatives, not taken for Beta 1 (decision 1): email codes in Clerk (the code arrives on the same
phone); a passkey or authenticator for admins (real protection, and set-up work for every family).

**Cancelling needs no recent sign-in** (decision 4). It only takes access away, and if Clerk changes
its claim, sending should stop and cancelling should not. Joining and declining need none either.

⚠️ **Unverified: PR 0's first task is a probe on the development instance,** with an account that
has Google and no password. If the first answer is no, PR 0 stops and comes back to this plan. The
invite screen waits for all five:

1. A Google sign-in resets the age claim, and 11 minutes later the check fails.
2. A Google-only session older than 10 minutes cannot refresh the claim, or add an address or
   passkey, without Google.
3. After signing out and in, Clerk returns the adult to a path we name.
4. A new person with a pending invitation can go straight to `/sign-in`, or must open the email.
5. What Clerk's account search matches: verified addresses only, or any.

The Admit plan's one extra question joins the same probe: whether Clerk's `oidcPrompt` option makes
Google ask for the password again. If it does, decision 1 has a better answer, and it goes back to
the maintainer.

The runbook's Clerk checklist then marks "Google only" as something the recent-sign-in check rests
on.

### J6. Which screen a signed-in adult in no group sees

The resolver returns `{ create: boolean, invites: { id, groupName, invitedBy, expiresAt }[] }`, by
verified primary address. One invite shows its group. Several show a choice with nothing selected. A
create admission beside them offers both, and says each closes the other. Nothing is accepted
automatically.

**This changes one G1 rule:** § Delta 4 lets nothing about the target group reach a join-only adult.
From this row the group's name and the sender's address do, to the matching verified address only.
No athlete, count or other member does. PR 2 records that as a dated spec delta.

### J7. Limits

- **A group has room for 5 adults** (`MAX_GROUP_ADULTS`): live admins plus unexpired invites,
  counted under the household lock. A joiner is an owner and can invite, so a per-adult limit alone
  would not bound a group.
- `INVITE_RATE_LIMIT`: 5 sends an hour, counted per adult **and** per group. **It refuses when the
  limiter is unreachable,** unlike the logging limits: these calls email strangers, and Clerk allows
  the whole instance 100 invitations an hour, shared with the operator's. The hour's window keeps
  the key about 2 hours, so the notice's "Minutes" changes with it.
- Joining, declining and cancelling use the shared mutation limit.

### J8. Erasure and deletion requests

- **The erase refuses while an unused invite names the group or was sent by one of its members,**
  with a count and no address. No writer makes an invite whose sender is in another group, but the
  schema allows one, and without this the erase would stop at a foreign key with no explanation. It
  holds the household lock, and the row is written before Clerk is called, so no invite can slip
  past it.
- **`admit --remove --household <public id>`** clears both kinds, including one that names another
  group: it finds the addresses itself, prints counts only, and keeps an invitation another unused
  admission needs. The runbook runs it before the restore branch is cut, so the held copy has no
  invitee's address.
- **`DEL-1`'s request** makes every open invite dead in its own transaction (Cancel's step 1),
  blocks new ones while it is pending, and clears Clerk after it commits (step 2). Whichever of
  `DEL-1` and this row lands second wires it, with the test. Cancelling the deletion does not bring
  invites back. ⚠️ Until then an admin can still invite during a deletion's 7 days, and the erase's
  refusal is what catches it.
- **An invitee who asks to be forgotten:** Decline, or `--remove` for their address. An admin can
  invite them again. A list of refused addresses would itself keep the address, so none is made.

### J9. What the removal gap costs

An admin who invites the wrong person has given them everything, and nothing takes it back yet. The
member-removal correction (`MANUAL-1` A4) is its own backlog row, [`MEMBER-1`](../plan.md#member-1),
with [its own plan](./member-1-remove-an-adult.md). **It is a gate on PR 6,** which turns inviting on (decision 2). What this row
needs from it:

- It removes an adult at an admin's request, or a joiner at their own.
- It locks the household first, ends every invite the removed adult sent (Cancel's step 1, new id
  included), and commits. **Then,** holding no household, it runs Cancel's step 2 for each, trying
  the admit lock again if it is busy, so a send in progress leaves no address at Clerk. It cancels a
  deletion request they made.
- It has a written rule for two admins who each ask to remove the other. Settled in that plan's D3
  _(maintainer, 2026-12-29)_: once both have asked, nobody is removed until the maintainer has looked,
  and the earlier membership is believed unless the maintainer finds otherwise.

## The flow

```mermaid
sequenceDiagram
  participant A as Admin
  participant S as App server
  participant D as Database
  participant C as Clerk
  participant J as Invited adult
  A->>S: invite this address
  S->>S: session, owner, recent sign-in, limit, body
  S->>D: lock the group, check it has room, write the invite
  S->>C: account or invitation for the address?
  S->>C: create an invitation, if neither
  S-->>A: invited, in the same words every time
  A-->>J: sends the prepared message
  C-->>J: invitation email, if they have no account
  J->>S: signs in with Google
  S->>C: verified primary address, and the sender's address
  S->>D: usable invites for it
  S-->>J: who invited them, the group's name, the 13+ statement
  J->>S: join, with the tick
  S->>D: use the invite and add the membership, in one transaction
  S-->>J: the group's athletes
```

## Screens

Words on screen are "group" and "admin" (§ Delta 10 item 6). Every screen is one column. Addresses
and group names wrap anywhere (`NAME_WRAP_CLASS`), and full-width buttons use `CTA_CLASS`, which
wraps at 200% text.

### Settings → "Adults in this group" (`<h2>`, after Athletes)

1. **The admins,** a list: "You, joined 3 December", "Admin, joined 24 December". No address:
   showing admins each other's address is a new disclosure this row does not need.
2. **Open invites,** a list: the address, "Works until 30 December" or "Ended", and one button,
   "Cancel invite" or "Remove", with the address in its accessible name. An ended row adds: "Check
   the address, and that they aren't already in another group, before you invite them again."
3. "Cancel invite" asks once: "Cancel this invite? They won't be able to join with it." Buttons:
   "Keep invite" (focused) and "Cancel invite" (`destructive`). A second press from the same tap is
   ignored (`isSameTap`). "Remove" does not ask.
4. **"Invite an adult"**, a link to `/settings/invite`. With no room, a sentence replaces it: "A
   group can have 5 adults, counting open invites."
5. "To take an adult out of the group, write to us from the address you sign in with. Until we do,
   they can still see everything." It links the notice's address.

After a cancel or a remove, focus moves to the section's heading, and "Invite cancelled." or "Invite
removed." is announced. "Keep invite" returns focus to the button that asked. The page keeps one
live region: it is lifted out of `AthleteList` to the page.

### `/settings/invite`, its own page

A route, not a panel: Back works from every step, and signing in again has a place to return to. The
header links "Group settings". One `<h1>` per step, focused when the step changes.

1. **Sign-in older than 10 minutes:** "Sign in again to invite someone. You need to have signed in
   within the last 10 minutes." Button: "Sign out and sign in again". It calls `forgetRail()`, then
   returns here by a constant path (probe 3). If Clerk will not return here, the words say where the
   adult lands.
2. **The form.** "For another adult, 18 or older. Athletes don't need an invite: they use a phone
   you're signed in on." One field, "Their Google email address", hint: "The exact address they sign
   in to Google with. If they're already in another mat-plan group, the invite won't work."
   `<form noValidate>`, `type="email"`, `autocomplete="off"`, `autocapitalize="none"`,
   `spellcheck="false"`, `enterKeyHint="next"`. Error, tied to the field: "Enter a full email
   address, like name@gmail.com." Button: "Continue".
3. **Confirm.** The address alone on its line, then:
   - "Check every letter. If it's someone else's address, that person can join."
   - "They'll be an admin, like you. They can see, change and download every athlete's training and
     weigh-ins, invite others and ask to delete the group."
   - "**You can't remove them yourself.** You'd have to write to us, and they may already have
     downloaded a copy."
   - "They'll see your email address and your group's name, Home."

   Buttons: "Send invite", "Change address" (focuses the field, address kept).

4. **Sent.** "Invite ready for sam@example.com. It works until 30 December. Now send them this
   message, so they know it's from you:" and the message, visible, with "Share message" (the phone's
   share sheet, else copy): _"I've invited you to our group on mat-plan, Home. Go to
   www.mat-plan.dev and sign in with Google as sam@example.com by 30 December. If you get an email
   invitation, open that first. If you're already in another group on mat-plan, tell me: this invite
   won't work."_ Probe 4 settles the sentence about the email. The message holds no secret: only
   that account can use it.

| Refusal                                          | Words (a focused callout; the typed address stays)                                                                                       |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `confirm_again`                                  | "Sign in again to finish this invite. It's been more than 10 minutes since you signed in. Copy the address first." The button of step 1  |
| `unsure`                                         | "We couldn't finish sending. Try again: they won't get two emails. If this keeps happening, write to the address in the privacy notice." |
| `already_invited`                                | "Another admin already invited this address. That invite works until 30 December."                                                       |
| `is_member`                                      | "That's your own address."                                                                                                               |
| `group_full`                                     | "Your group has no room for another adult. It can have 5, counting open invites."                                                        |
| `deletion_pending`                               | "This group is being deleted, so nobody new can be invited."                                                                             |
| the hourly limit                                 | "Too many invites in the last hour. Try again later."                                                                                    |
| `busy`, `retry`, or the limiter can't be reached | "Try again in a minute."                                                                                                                 |

### `/p`, signed in, in no group, with an invite

1. `<h1>` "Join a group", with "Signed in as …" under it.
2. "**parent@example.com** invited you to join their group, “Home”. If you don't know this address,
   or weren't expecting this, decline." With several: a `<fieldset>`, "Which group do you want to
   join?", each option the sender's address first, then the group's name on its own quieter line, in
   quotes. The name is text another adult chose, so it never comes before the address or shares its
   line. Nothing is selected. Join or Decline with no choice shows an error on the group and focuses
   the first option.
3. "You'll be an admin. You'll be able to see, change and download every athlete's training and
   weigh-ins, invite other adults and ask to delete the group. Everyone using a phone signed in to
   this group will see what you add, and the person who runs mat-plan can see everything in the
   database."
4. "That admin gave us your email address so you could join, and the group's admins can see it. We
   delete the copy kept with an invite when you join or decline it, or within about three weeks.
   Clerk, which runs sign-in, keeps your email address, name and profile picture with your account.
   If you join, we keep which version of the statement below you ticked, and when." With the
   notice's link.
5. The 13+ checkbox, unticked, with the shared wording. Its error: "You can join only if this is
   true. If it is, tick the box."
6. "You can be in one group at a time, and you can't leave or switch in the app yet."
7. "Join group", then "Decline", quieter. Decline asks once, naming the group: "Decline this invite?
   You'd need a new one to join." Buttons: "Go back" (focused, and it returns focus to "Decline"),
   "Decline invite".
8. With a create admission: "Set up my own group instead", a link to `/p?setup=1`, whose screen
   links back to the invite and says: "If you set up your own group, you can't join Home
   afterwards."

| Outcome                               | What the adult sees                                                                                                                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Joined                                | `/p`, with a focused line that outlives the join screen: "You've joined Home. Tap an athlete to see or log their training. To log your own, add yourself as an athlete." With no athletes yet, the middle sentence is left out |
| Declined                              | The next invite, setup, or "No group for this account", its heading focused                                                                                                                                                    |
| `not_linked`, `not_found`             | A callout in place of the form: "This invite has changed or ended." Button "Check for invites", a full load                                                                                                                    |
| `in_another_group`                    | "This account is still linked to another group, which may have been deleted, so it can't join this one. To change that, write to the address in the privacy notice."                                                           |
| `statement_outdated`                  | A full load, as setup does                                                                                                                                                                                                     |
| `retry`, or a sender Clerk can't name | "Try again in a minute." The tick is kept                                                                                                                                                                                      |

**For 14 days after a join, `/p` tells everyone in the group but the new admin:** "A new admin
joined this group on 24 December. Not expecting it? See Settings." Two or more: "2 new admins joined
this group, the latest on 24 December." The group's earliest membership never counts as a join, and
a reader's own is left out of the count and the date. It is worked out on read and stores nothing.

**"No group for this account"** changes one sentence to: "If someone invited you, ask which Google
address they used, and when. An invite works for 7 days, and they can send a new one." The setup
form's name hint adds "People you invite will see this name." `/settings` and `/p/new` send an adult
with a live invite to `/p`.

**At 360px** the shell leaves 328px. A radio option's text gets 276px, so a 60-character name wraps
to two or three lines. A bordered invite row leaves 294px, and its one button fits on its own line.
Every target is at least 44px tall.

## The eight PRs

Each is strict. Lens lists follow "Review by risk"; the screens' three-lens UX panel ran on this
plan.

### PR 0 — `feat(auth)`: a check for a recent sign-in, not used by any page yet

No migration and no screen, and it waits for nothing, so it can go first.

| Path                                        | Change | What & why                                                                                                                                                 |
| ------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/dal/session.ts`               | EDIT   | `hasRecentSignIn(minutes)`, J5: the one read of `has`. A throw, or a missing or malformed claim, is `false`. Fresh under the local-only test bypass        |
| `apps/web/lib/dal/session.test.ts`          | EDIT   | Fresh, stale, absent and malformed claims; an `actor` claim; no session; `auth()` throwing; with a second factor, a fresh first factor alone is not enough |
| `apps/web/test/bypass-is-contained.test.ts` | EDIT   | The bypass is still read in `session.ts` alone                                                                                                             |
| `.github/SECURITY.md`, `docs/runbooks.md`   | EDIT   | What the check proves and what it doesn't, and that Clerk calls it a beta; "Google only" in the Clerk checklist; the probe's dated answers                 |

The operator allowlist stays in the Admit screen's PR 2, which then uses this check.

### PR 1 — `db`: invites get a public id, a sender and one live row per address

| Path                                                                                                         | Change | What & why                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/db/src/schema.ts` + generated migration                                                            | EDIT   | J1, with `lock_timeout` and the Squawk reasons below. All three indexes are declared as indexes (`uniqueIndex`, not `.unique()`, which trips one more rule). The docblock's "No `public_id`" goes      |
| `packages/db/src/erasure/graph.ts`                                                                           | EDIT   | Admissions are deleted before members, which they now reference. The runbook's delete list (row 13a) and `verify/restore.ts` say the same                                                              |
| `packages/db/scripts/verify/{setup,schema,admissions,erasure,test-database}.ts`, `corrections/admit.test.ts` | EDIT   | Every fixture that inserts an unused join gains the two values (`admitForCase` serves the web suite's case table, so it also seeds the sender); the pinned column list; new proofs for each constraint |
| `packages/db/scripts/mutations/`                                                                             | EDIT   | One patch per constraint; the patches whose context moved are cut again and still go red                                                                                                               |
| `docs/privacy/data-inventory.md`, `docs/architecture.md`                                                     | EDIT   | The two columns; the ERD                                                                                                                                                                               |

**The CHECK is not here (2026-12-31).** Since #1363, CI runs the proofs of the code in production on each
new migration, and older fixtures insert an unused join with no public id, which the CHECK refuses. So
this PR brings the columns, the keys and the new fixtures, and PR 1b the CHECK. The indexes and the
foreign key cite the table's size in their Squawk reasons; the key's column is new and empty.
`packages/db/scripts/last-deploy/` names the new key: the code before this PR deletes members before
admissions, and no row fills the key until PR 3.

**Deploy window.** The code live during the migration keeps working: setup and the admit correction
write no invite, name their columns, and never select every column. A new scan
test pins that for `admissions`. Nobody runs `admit` between the merge and a green `migrate.yml`,
because the new checkout names columns the database does not have yet (`42703`); `admit --remove`
still works. If the Admit screen's PR 3 is on `main` first, that covers the screen too. **PR 2 merges only
after a green `migrate.yml` run that contains PR 1,** since its replay names `public_id` on every
setup submit.

**As built (2026-12-30, on `main` at `127eba6bc`).** "What is true today" was read again and still
holds for this PR; the admit core it waited for is on `main` (#1295). Beyond the table:
`joinAdmissionValues` (`verify/test-database.ts`) is the one helper that makes a valid invite for every fixture;
`src/admit/core.test.ts` uses it too; the scan test is
`apps/web/test/admissions-name-their-columns.test.ts`; `runbooks.md` and the erasure guide carry the new
delete order; patches `1233`–`1237` prove the keys and the order, and `794` was cut again. The
live-invite key's `WHERE` is not proved by a patch: a create has no household and a used row no
address, so neither can collide under a key without it. It states the rule and keeps the index small.

### PR 1b — `db`: the CHECK on an invite's shape

| Path                                                 | Change | What & why                                                                                                                                        |
| ---------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/schema.ts` + generated migration    | EDIT   | `admissions_join_shape_check` (J1), with its timeouts and Squawk reason                                                                           |
| `packages/db/scripts/verify/schema.ts`               | EDIT   | Each of the six mixes on an unused row, and a used row that names a sender, is refused by the CHECK                                               |
| `packages/db/scripts/mutations/`                     | EDIT   | `1230`–`1232`, one per half of the CHECK; `935` is cut again, since its row would trip the CHECK first                                            |
| `docs/runbooks.md`, the notes that say "until PR 1b" | EDIT   | The migration's failure entry, with the `23514` case; the `admissions` docblock, `test-database.ts` and `program-writers.md` say the CHECK exists |

**Merge gates.** (1) PR 1's migration is applied, and production serves PR 1's code. (2) On the day, on
production and on preview, no row breaks the rule: the count `WHERE NOT (<the CHECK's expression>)` is 0,
used rows included. The CHECK reads columns that already exist, so its scan can fail: the `squawk-ignore`
reason cites that dated count and the table's size. No `NOT VALID` split is needed at this size. **If it
fails** (`23514`), the file rolls back and every later migration waits behind it. `admit --remove
<address>` clears an unused row only, and then the migration workflow runs again; a used row that names a
sender needs a correction.

**It is on `main` and applied before PR 3 merges.** PR 3 is the first code that writes an invite, so until
then no row can break the rule. PR 2 does not wait for it.

### PR 2 — `feat(db)`: joining and declining, with no screen

| Path                                                                     | Change | What & why                                                                                                                                                                     |
| ------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/shared/src/setup-shapes.ts`                                    | EDIT   | The word `in_another_group`                                                                                                                                                    |
| `packages/shared/src/program/writes.ts`                                  | EDIT   | `joinHouseholdSchema`, `declineInviteSchema` (strict objects), beside setup's; the registry and `program-contract.md` with them. Agreed for the contract's files on 2026-12-30 |
| `packages/db/src/queries/setup/admission.ts`                             | EDIT   | `isUsableJoinAdmission`, `usableInvitesFor`                                                                                                                                    |
| `packages/db/src/writers/setup/join-household.ts`                        | NEW    | J2                                                                                                                                                                             |
| `packages/db/src/writers/setup/{setup-household,scope}.ts`               | EDIT   | The replay's `public_id IS NULL`; `joinScope`, pinned to one caller                                                                                                            |
| `packages/db/src/queries/setup/purge.ts`, `scripts/corrections/admit.ts` | EDIT   | J4: the join arm, with `extraDays` guarded against each arm's own number of days; the count's wording; the address list                                                        |
| `packages/db/scripts/{verify,concurrency}/`, `mutations/`                | EDIT   | § Tests; the proof that a join is due at 30 days is rewritten                                                                                                                  |
| G1 spec, K13 and § Delta 4; ADR 0010's replay table                      | EDIT   | Dated deltas: the join row is built, its replay key, the new word, what a join-only adult sees (J6)                                                                            |
| `docs/privacy/data-inventory.md`, `docs/runbooks.md`                     | EDIT   | The join's retention; the purge steps                                                                                                                                          |

**As built (2026-12-30, on PR 1's branch).** What differs from J2 or § Tests:

- **"No deletion is pending" is not checked yet,** because nothing records a pending deletion.
  `writers/setup/owed.test.ts` holds the line for whichever of `DEL-1` and this row lands second (J8).
- **Declining does the first half of what Cancel does:** the invite is dead, under a new id, and
  `declineInvite` answers the row it ended. Deleting that row and Clerk's invitation needs the admit
  lock's new form, which PR 3 builds, and **PR 3 runs it for a decline too**, before PR 4 shows one.
- **`FOR SHARE` is pinned by a race,** not by reading the source: a soft delete that commits while a
  join waits. Under `FOR KEY SHARE` the join never waits, and patch `1249` shows it.
- **Patches `1240` to `1249`.** There is none for "expiry dropped", since `1241` (the transaction's
  clock) fails the same proof sooner, nor for "unused" or "has a household": the table's CHECKs already
  leave a used row no address and a create no public id. The one live-membership helper covers a removed
  sender and a deleted group together (`1244`); each has its own proof.

### PR 3 — `feat(db)`: sending and cancelling, with no screen

**Merges only after a green `migrate.yml` run that contains PR 1b's CHECK.**

| Path                                                                                | Change | What & why                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/src/invite-shapes.ts`                                              | NEW    | Inputs, results, words, `JOIN_INVITE_DAYS`, `MAX_GROUP_ADULTS`                                                                                                                                  |
| `packages/db/src/admit/invite.ts`                                                   | NEW    | J3 over the Admit plan's port and lock                                                                                                                                                          |
| `packages/db/src/admit/lock.ts`                                                     | EDIT   | The mutex-only form of the lock (J3)                                                                                                                                                            |
| `packages/db/src/admit/core.ts`, `scripts/corrections/admit.ts`                     | EDIT   | A join no longer blocks a create; `--remove --household` (J8)                                                                                                                                   |
| `packages/db/src/erasure/preflight.ts`                                              | EDIT   | A new letter in `PREFLIGHT_CHECKS`: J8's refusal, both halves, with a row in the runbook's list                                                                                                 |
| `packages/db/scripts/{verify,concurrency}/`, `mutations/`                           | EDIT   | § Tests                                                                                                                                                                                         |
| `docs/features/write-path.md`, `docs/runbooks.md`, `docs/privacy/data-inventory.md` | EDIT   | The lock's new user; the erase's new step and its row in the store table; Clerk is called by the app with an address an admin typed, and nothing else (no metadata, no redirect naming a group) |

### PR 4 — `feat(web)`: the join screen

Live at once, and shown to nobody until an invite exists.

| Path                                                                            | Change | What & why                                                                                                                         |
| ------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/dal/setup/setup.ts`                                               | EDIT   | The resolver returns J6's shape; the sender's address from Clerk; join and decline                                                 |
| `apps/web/app/setup-actions.ts` + `test/{server-actions.json,action-matrix.ts}` | EDIT   | Two actions; the result builder carries `joined`                                                                                   |
| `apps/web/components/onboarding/join-screen.tsx` + copy, test                   | NEW    | § Screens. Actions come in as props, so the preview harness can render every state                                                 |
| `apps/web/app/p/{page,new/page}.tsx`, `app/settings/page.tsx`                   | EDIT   | The third branch and its title; the joined line; the two redirects                                                                 |
| `app/design/program/preview-harness.tsx`, `e2e/onboarding.a11y.spec.ts`         | EDIT   | One, several and long-named invites, a group name written to look like an address, and each refusal: light, dark, 360px, 200% text |
| `docs/privacy/{notice,data-inventory}.md`, `docs/plan.md` (`INVITE-1`)          | EDIT   | The invited adult's half; `INVITE-1` hands over "join with your invite"                                                            |

**Owed from PR 2's review (2026-12-30):**

- **Decline gets its own result schema:** `ok`, or `not_found`, `invalid` or `retry`. `endedAdmissionId`
  never leaves the DAL, and a failed read at Clerk is `retry`, never a decline with no address.
- **`in_another_group` can be sent for the person's own group:** they were added by hand, and the invite
  was then cancelled, so its id is unknown. The word can't say so without telling whether an id exists,
  so the copy says only that they already belong to a group.
- The sender's Clerk id never reaches the browser, pinned by a test of the DTO. All four calls run
  inside `quietDbErrors`, pinned in `writes-quiet-errors.test.ts`: a failed query's parameters hold the
  address.

### PR 5 — `feat(web)`: Settings shows a group's adults and open invites

| Path                                                                                   | Change   | What & why                                                                                                  |
| -------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/dal/invites.ts`                                                          | NEW      | The list DTOs (join dates; id, address, expiry), owner only; cancel                                         |
| `apps/web/app/settings/{page,adults}.tsx`, `invite-actions.ts` + registry, copy, tests | EDIT/NEW | The section, without its invite link; the lifted live region; preview-harness states at 360px and 200% text |
| `apps/web/app/p/page.tsx`                                                              | EDIT     | The 14-day line                                                                                             |
| `docs/privacy/{notice,data-inventory}.md`                                              | EDIT     | A group's members can see when each admin joined                                                            |

### PR 6 — `feat(web)`: an admin can invite an adult

Turns inviting on. **Gates:** `MEMBER-1`'s PRs 1 to 3 on `main` (J9; [its plan](./member-1-remove-an-adult.md)), the probe's five answers
(J5), the notice's edits in this PR, and the line in Clerk's email, ticked off in the runbook's
Clerk checklist.

| Path                                                        | Change | What & why                                                                                                                                                              |
| ----------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/settings/invite/` + actions, copy, tests      | NEW    | § Screens. Every step and refusal in the preview harness, at 360px and 200% text. Order: Sentry wrapper, `enterMutation`, owner, recent sign-in, invite limit, zod, DAL |
| `apps/web/components/profiles/sign-out.tsx` + test, sign-in | EDIT   | The return path, a constant through `safeInternalPath`; shared with the Admit screen, which promises the same                                                           |
| `apps/web/lib/rate-limit.ts`                                | EDIT   | J7                                                                                                                                                                      |
| `docs/privacy/{notice,data-inventory}.md`, `SECURITY.md`    | EDIT   | The list below                                                                                                                                                          |
| `docs/runbooks.md`, `docs/beta/tester-guide.md`, ADR 0010   | EDIT   | The by-hand step retired; how to invite; `confirm_again`, unless the Admit screen added it                                                                              |

**`household-claim` keeps one use: a restored group's owner.** § Delta 10 item 4 sends a second
adult, a re-added member and an adult with a new Google account through an invite, so each ticks.
The runbook says so, and `MANUAL-1` A3 closes.

**What the notice and inventory say today that this row makes false,** each edited in the PR that
does it: "never asks you to type an email address"; the invited address kept "until you set up your
group"; "When the maintainer invites you" and its 30 days; Clerk holds it "from the invitation"; "no
page shows your data to anyone outside your group" (an invited adult sees the sender's address and
the group's name); the retention table; rate limiting's "Minutes"; "joining one is not built"; the
deletion section. In the inventory: "an adult the maintainer invited", "no screen shows it", "never
leaves the server". The notice's account of the Clerk read changes with PR 4: today it says the app
uses only your own address, and only to compare. The sentence on error reports changes with PRs 2
and 3, for J5's events, and the inventory's rate-limit row with PR 6.

Clerk's invitation email gets one line, set by hand in its dashboard and true for the operator's
invitations too: "Someone who runs or belongs to a mat-plan group gave us your address so you could
join", with the notice's link. An address that already has an account gets no email, and the notice
says so.

## Tests

- **Boundary, each action:** no session; a signed-in non-owner (`member`, made by fixture); a stale
  sign-in (send); a bad body; an extra `householdId` key. No Clerk call and no write in each.
- **Isolation:** another group's `inviteId` to cancel is `not_found`. Another address's `inviteId`
  to join or decline changes nothing.
- **One answer:** an address with an account, without one, with a pending invitation, and as a
  secondary address give byte-identical sends; unknown, cancelled, expired, used and mismatched
  invites give one answer at join.
- **Join, in `db:verify`:** the membership is in the admission's household, an owner, with the
  version and time; the address and sender are cleared; no household is made; a soft-deleted
  household, a removed sender and a pending deletion each refuse; the same `clientId` with another
  `inviteId` is not a replay; a spent `clientId` is `not_found`; setup's action does not answer for
  a join. One mutation patch per conjunct. **The clock has its own proof,** since Cancel's new id
  hides it: in one transaction, an invite set to end 50 ms after `now()`, a wait of 100 ms
  (`pg_sleep`, or in the test itself if PGlite lacks it), then a join that must refuse. `FOR SHARE`
  is pinned from the source, as the erasure pins its lock: weakening it changes no final state a
  race can show.
- **Races, in `db:concurrency`:** **a cancel that commits between the join's `BEGIN` and its
  `UPDATE`** (ordering whole calls cannot fail on this), once as Cancel does it, and once ending the
  invite without changing its id, which is the case only the clock catches; join against join; join
  against setup for an adult with both; join against the household's soft delete; send against send
  at the last free place; send against the sender's removal (a soft delete under the household lock,
  until the correction exists); send against the erase; the lock's holder killed between two writes,
  and the second refuses.
- **Sending, with a fake Clerk:** each row of J3's table; every refusal asks Clerk nothing about the
  address; a crash or timeout at Clerk, then a retry, sends one email and leaves one row; a cancel
  whose second half runs after a new invite for the address leaves that invite alone; another unused
  admission keeps the invitation; an unexpired row whose sender was removed is replaced; admit then
  invite, and invite then admit, both work, and an invite never moves a create admission's expiry or
  its invitation.
- **Purge and erasure:** a join is due at 7 days and a create is not; a due join's address is never
  printed; the erase refuses with an open invite, and with one sent by its member for another group,
  and passes after `--remove --household`; another group's invite to the same address stays.
- **Privacy:** an address in a Clerk error, in the outgoing request's breadcrumb, URL-encoded, or in
  a zod refusal reaches no event or log line.
- **e2e:** the screens' states through the preview harness, and Settings with invites seeded into
  the throwaway database. The full path needs a real Clerk session, and faking a verified address
  would widen the test bypass in production code. So it is proved by the database suites and one
  real invite on the development instance, before PR 6 merges.

## The gate 2 rules for an invite, one by one

_(maintainer, 2026-12-16.)_

| Rule                                                                   | Here                                                                  |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------- |
| A join invite never creates a group, nor stands in for the tick        | Met: J2                                                               |
| Bound to one address; accepted only by its verified holder; single use | Met: J2                                                               |
| Seven days; a new invite replaces the old                              | Met: J3. There is no resend button; cancel, then invite               |
| More than one: the adult chooses; nothing transfers by itself          | Met: J6                                                               |
| An existing member's role is untouched                                 | Met: J2 step 2 writes nothing                                         |
| No athlete data before membership                                      | Met: the group's name and the sender's address only                   |
| Decline, cancel and expiry work at once, even if clean-up fails        | Met: J2's clock and J3's new id                                       |
| Accept, revoke and leave are serialized; no second member on a replay  | Met for accept, revoke and removal. Leave and promote don't exist yet |
| Clerk delivers; our database decides                                   | Met                                                                   |
| Rate-limited, a retention rule, no address in diagnostics              | Met: J4, J7                                                           |
| Recent sign-in on the invite's lifecycle                               | **Met for sending. Cancelling asks for none** (J5, decision 4)        |
| **An audit row written with the membership**                           | **Gate 2 closes it.** No audit table exists; its spec owns the shape  |
| **New adults default to Member**                                       | **Gate 2 closes it.** Joiners are owners until its role slice (D17)   |

## Shared work

- **With the Admit screen** ([plan](./beta1-admit-screen.md)): its PR 1 (port, lock; PR 3 here adds
  a mutex-only form of the lock) comes before this row's PR 1 and PR 3, since all three edit
  `corrections/admit.ts` and its tests. Its PR 2 uses PR 0's check, so PR 0 lands before it; both
  plans' probes are PR 0's one probe. If this row reaches the core first it does that work, with §
  Delta 9 item 1's conditions: no address in a log, an error keeps only its status and code.
- **With `DEL-1`:** PR 0's check, counted once, and J8's rule.
- **With `PURGE-1`:** J4 changes the predicate it counts by, and nothing in its route.
- **With gate 2:** its Member role changes `joinScope`'s one role and the confirm step's words.

## Risks / rollback

- **A wrong address is invited.** The confirm step, the sender's address on the join screen, and
  Cancel. After they join: the removal correction (J9).
- **An outsider joins through an admin's phone.** Noticed, not prevented (J5).
- **One admit lock for the instance.** Two sends at once: the second is told to try again. Fine for
  3–5 families; the widening past that revisits it.
- **The recent-sign-in claim changes in a Clerk update.** Sending stops. Cancelling and joining
  work.
- **Rollback:** remove the invite route and nobody can invite. Open invites still work or expire.
  The migration is additive and stays.

## Out of scope

Roles, and removing or leaving in the app; an audit table; showing admins each other's address; a
"Send again" button; telling other admins by email; an invite link of our own; a stranger asking to
join (`INVITE-1`); a second group for one adult (`ID-1`); an athlete's own login.

## Decided _(maintainer, 2026-12-23)_

1. **A fresh Google sign-in is enough to invite an adult in Beta 1.** It does not stop someone
   holding an admin's unlocked phone; the group sees a join afterwards, through the join dates and
   the 14-day line. Revisited before the Pilot.
2. **The correction that removes a member is its own row, `MEMBER-1`, built before PR 6.**
3. **The invited adult sees the email address of the admin who invited them,** and the admin is told
   so before sending. The cost, accepted: a mistyped address shows it to a stranger. This settles PR
   1's migration.
4. **An admin cancels an invite without a fresh sign-in,** since cancelling only takes access away.

## `ID-1`'s six keep-open items

| #   | Item                                      | Here                                                                                                                                                                                                                                                    |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile | Held. A join makes a membership for a login and no athlete profile                                                                                                                                                                                      |
| 2   | Every access decision through the scope   | Held, on one condition: `joinScope` makes an owner's scope for an existing group. Its one caller passes the id its own `UPDATE` returned, pinned by the scope test and a mutation patch                                                                 |
| 3   | One group per person is only for now      | Partly held. This row writes that rule in five places `ID-1` would lift: J2 step 2, J6's resolver, `/p`'s branch, the form's hint, and the word `in_another_group`. The word stays: `not_linked` would tell that adult to ask for a new invite, forever |
| 4   | Nothing pins an athlete to a household    | Held. No athlete is read or written                                                                                                                                                                                                                     |
| 5   | No age-based permission                   | Held. The tick is a statement; a missing one is incomplete input                                                                                                                                                                                        |
| 6   | Roles stay a shared const and a CHECK     | Held. No role is added                                                                                                                                                                                                                                  |

## Review-response log (adversarial panel)

Lenses: `ux-reviewer` ×3, `security-reviewer`, `privacy-reviewer`, `correctness-reviewer`, one
external read (another vendor's model, read-only, at `306442a04`), and `db-safety-reviewer`, which
read the reconciled plan at `aa870ca55`. A migration owes that lens, and with it the engineering
lenses number four: the three that count are db-safety, privacy and security, and correctness is the
one the cap drops. It had already run, so its findings stay. PR 1 still owes `db-safety-reviewer` on
its diff.

### Round 1

> Panel cost: interaction 143k · 2m05s, accessibility 141k · 1m53s, trust 158k · 2m16s, security
> 175k · 8m32s, privacy 163k · 6m34s, correctness 184k · 8m57s. Models: high-stakes auth, write path
> and privacy · security, privacy, correctness: fable; UX ×3: frontmatter default.

| #   | Lens                                      | Critique (short)                                                                      | Verdict      | Resolution                                                                                                                                          |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Correctness, security (blocking)          | A join that began before a cancel still succeeds: `now()` is the transaction's start  | **accepted** | J2: `clock_timestamp()`; J3: cancel changes the id; the race test pins the order                                                                    |
| 2   | External, privacy (blocking), correctness | The erase can leave an invitee's address at Clerk with nothing pointing to it         | **accepted** | J3 writes the row before calling Clerk; J8: the erase refuses while an invite is open                                                               |
| 3   | External (P0)                             | An admin removed mid-send still grants access                                         | **accepted** | J3 re-checks the sender under the household lock; an invite needs a sender who is still an owner                                                    |
| 4   | Trust, interaction (blocking), security   | The join screen never says who invited you, and "Home" identifies nothing             | **accepted** | J1 keeps the sender; its address is shown. Decision 3. Privacy had backed storing no sender: the row holds an id, no address                        |
| 5   | Trust (blocking), security, privacy       | J5's three controls do not touch the threat it names; a join leaves no trace          | **accepted** | J5 says so and adds join dates, a 14-day line and an event; decision 1 is worded on that                                                            |
| 6   | Trust                                     | List admins by address                                                                | **rejected** | Dates show a join nobody expected. Addresses would be one more disclosure among adults                                                              |
| 7   | Interaction, accessibility (blocking)     | The sign-in step cannot return to Settings, and one that lapses mid-form has no words | **accepted** | Its own route, a named return path, probe 3, `confirm_again`'s words                                                                                |
| 8   | External, security, correctness           | Resend: breaks another group's invitation, reveals accounts, emails twice             | **accepted** | Resend is dropped (J3)                                                                                                                              |
| 9   | Correctness                               | Send emails first and refuses afterwards                                              | **accepted** | J3 step 1 holds every refusal                                                                                                                       |
| 10  | Correctness                               | No lock order; `FOR KEY SHARE` lets a soft delete through                             | **accepted** | J2: household, then admission, `FOR SHARE`                                                                                                          |
| 11  | External, correctness                     | A second invitation lifetime breaks the core's expiry sum                             | **accepted** | Every Clerk invitation lasts 14 days; the 7 live on the row                                                                                         |
| 12  | External                                  | A replay can answer for another invite                                                | **accepted** | J2 step 1 matches `inviteId` too                                                                                                                    |
| 13  | External                                  | Another member who knows a `clientId` satisfies the replay                            | **rejected** | They are a member of that group, so the answer is true and tells them nothing. Closing it means storing who used the invite                         |
| 14  | External, correctness                     | A spent `clientId` loops on the error page                                            | **accepted** | J2 step 4                                                                                                                                           |
| 15  | External, security, correctness           | A cancelled row cannot be told from an expired one                                    | **accepted** | It need not be: both show "Ended" and "Remove" (J3)                                                                                                 |
| 16  | External, correctness                     | PR 1's CHECK breaks existing proofs                                                   | **accepted** | PR 1's table                                                                                                                                        |
| 17  | Correctness                               | PR 3 needs constants PR 5 creates                                                     | **accepted** | `invite-shapes.ts` moves to PR 3                                                                                                                    |
| 18  | External                                  | Keeping `household-claim` for "production binds" contradicts § Delta 10               | **accepted** | PR 6: a restored group's owner only                                                                                                                 |
| 19  | Security                                  | An invite blocks the operator's admit                                                 | **accepted** | J3, PR 3                                                                                                                                            |
| 20  | Security                                  | A per-adult limit does not bound a group whose joiners can invite                     | **accepted** | J7: 5 adults a group, a per-group key                                                                                                               |
| 21  | Security                                  | Add an instance-wide daily send budget                                                | **rejected** | At 3–5 families the group limits hold it well under Clerk's 100 an hour                                                                             |
| 22  | Security                                  | "Account exists" matched any address on any account                                   | **accepted** | J3's table; probe 5                                                                                                                                 |
| 23  | Security                                  | The e2e needs a fake verified address in production code                              | **accepted** | § Tests: none is added                                                                                                                              |
| 24  | Security                                  | "Google only" becomes something the check rests on; cancel should not fail with it    | **accepted** | J5: probe 2, the checklist, cancel needs none (decision 4)                                                                                          |
| 25  | Privacy                                   | The purge would print invitees' addresses                                             | **accepted** | J4                                                                                                                                                  |
| 26  | Privacy                                   | A daily limit keeps an account id for two days; the notice says minutes               | **accepted** | J7: an hour, and the notice changes                                                                                                                 |
| 27  | Privacy                                   | At least nine passages become false                                                   | **accepted** | Listed under PR 6; PRs 2 and 3 edit the inventory                                                                                                   |
| 28  | Privacy                                   | An invitee who never signs in, or is in another group, is never told                  | **partly**   | Clerk's email gets a line. Not taken: telling an adult in another group, which would show them a group they cannot join; the notice says how to ask |
| 29  | Interaction                               | The admin has to write the real invitation from memory                                | **accepted** | "Share message"                                                                                                                                     |
| 30  | Interaction, trust                        | Joining and setting up are each one-way, and nothing says so                          | **accepted** | § Screens, `/p` items 6 and 8                                                                                                                       |
| 31  | Interaction, trust                        | An adult in another group is a silent dead end                                        | **accepted** | The form's hint, the shared message and the ended row                                                                                               |
| 32  | Interaction                               | Joining ends on "tap your name", which is not there                                   | **accepted** | The joined line                                                                                                                                     |
| 33  | Trust                                     | Confirm leaves out that it cannot be undone; join says less than confirm              | **accepted** | Both texts                                                                                                                                          |
| 34  | Trust                                     | Add a short code the admin passes on                                                  | **rejected** | The sender's address answers "who is this", with no extra field, attempt limit or lost code                                                         |
| 35  | Trust                                     | The removal gate has no rule for two admins, or a deletion request                    | **accepted** | J9, for that correction's plan                                                                                                                      |
| 36  | Interaction                               | Gate inviting on showing and renaming the group                                       | **rejected** | The sender's address identifies the group; confirm shows the name                                                                                   |
| 37  | Accessibility                             | Focus, announcements, confirm buttons, field errors, identical options, tested states | **accepted** | § Screens; PRs 4 and 5                                                                                                                              |

### Fix re-check

> Panel cost: correctness 98k · 2m48s, security 78k · 1m50s, privacy 76k · 1m02s, UX 67k · 1m06s.

Each lens read only the fixes to its findings. Everything else was closed or its rejection accepted.

| #   | Lens          | What was still open                                                                         | Verdict      | Resolution                                                                             |
| --- | ------------- | ------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------- |
| 38  | UX (blocking) | The 14-day line could name the group's founder                                              | **accepted** | § Screens: the earliest membership never counts                                        |
| 39  | UX (blocking) | Inviting an address another admin invited showed the wrong sender and date                  | **accepted** | J3: `already_invited`, and `ok` carries the row's expiry                               |
| 40  | UX (blocking) | "You're already in a group" is false for a deleted one                                      | **accepted** | § Screens                                                                              |
| 41  | UX            | Focus after "Keep", "Go back" and "Remove"; words after `unsure`, when full, when limited   | **accepted** | § Screens, J3                                                                          |
| 42  | Correctness   | How the app holds the lock across a Clerk call                                              | **accepted** | J3: the holder is a mutex only, a variant PR 3 adds; the remaining gap is written down |
| 43  | Correctness   | A shared join fixture was missing from PR 1; `used_at`'s clock was unstated                 | **accepted** | PR 1, J2 step 5                                                                        |
| 44  | Security      | Removing an admin mid-send could leave an address at Clerk                                  | **accepted** | J9                                                                                     |
| 45  | Security      | A group's name could imitate the sender's address                                           | **accepted** | § Screens: the address first, the name quieter and apart                               |
| 46  | Security      | An invite could replace the operator's own invitation                                       | **accepted** | J3's table                                                                             |
| 47  | Security      | Cancel and invite in a loop sends a stranger 5 emails an hour                               | **filed**    | Tech debt, for the Pilot                                                               |
| 48  | Privacy       | Events, the Clerk read and Clerk's email line were missing from the notice's list           | **accepted** | PR 6's list and gates; J1 fixes which address is shown                                 |
| 49  | Desk          | The recent-sign-in check needs one owner: this row, the Admit screen and `DEL-1` all use it | **accepted** | PR 0 builds and probes it; the others consume it                                       |

### Database safety

> Panel cost: db-safety 161k · 5m41s. Model: fable (migration).

No blocking finding. The migration applies over production's rows as designed.

| #   | Critique (short)                                                                           | Verdict      | Resolution                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------ | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 50  | The CHECK reads an existing column, so its scan can fail and hold up every later migration | **accepted** | PR 1b: a dated count as a merge gate, and what to do if it fails                                                                             |
| 51  | No deploy window, and nothing makes PR 2 wait for PR 1's migration                         | **accepted** | PR 1                                                                                                                                         |
| 52  | The lock order left out the admit lock, and the member removal took it in reverse          | **accepted** | J2, J3, J9                                                                                                                                   |
| 53  | Three proofs could not fail, because a second guard covers each                            | **accepted** | J2 step 5, § Tests                                                                                                                           |
| 54  | An invite can name a sender from another group, and the erase would stop without a reason  | **accepted** | J8: the refusal covers it. A two-column foreign key was the alternative; it adds a constraint to the members table for a row no writer makes |
| 55  | The unique index holds rows sending did not classify                                       | **accepted** | J3 step 1                                                                                                                                    |
| 56  | NITs: copies of the delete order, index declarations, the purge's day guard                | **accepted** | PRs 1 to 3                                                                                                                                   |

NITs taken: distinct button names, name wrapping, the notice's true maximum, the encoded-address
test, the counted rows, the tester guide's wording. Not taken: a list of refused addresses (J8).
