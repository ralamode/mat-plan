# MEMBER-1 — a correction that removes an adult from a group

> Backlog: [plan.md](../plan.md#member-1) row MEMBER-1. Branch: `docs/member-1-plan` (this plan only).
> Reads `main` at `9253b1f10`. The invite and deletion-request parts read the merged plans of
> [JOIN-1](./beta1-join.md) and [DEL-1](./del-1-delete-from-the-app.md), since neither is built.

## Goal

An adult in a group sees and can change everything in it, minors' health records included. Today
nothing can take that back: no screen and no correction removes a membership. This plan is for one
operator-run correction, `remove-member`, that does. It has to exist before inviting is turned on.

## Where this sits

- **Pillar and milestone:** identity and groups, [Beta 1](../milestones/beta-1.md).
- **Gates:** `JOIN-1`'s PR 6, which turns inviting on; `DEL-1`'s PR 6, which shows the delete
  button; and "Widen to 3–5". Which PRs each one needs is in [The PRs](#the-prs).
- **Migration: none, so it takes no place in the migration queue.** It reads columns that two queued
  migrations add: `JOIN-1` PR 1 (invites) and `DEL-1` PR 2 (deletion requests).
- _Roadmap alignment (2026-12-28): advances `MEMBER-1`; `ID-1`'s six items are answered in the log.
  This session did not open the private roadmap, so that check is owed at the maintainer's read._

## Acceptance

From the row: "the adult loses access at once; every invite they sent ends, here and at Clerk; a
deletion request they made is cancelled; the group's data stays; there is a written rule for two
admins who each ask to remove the other."

| The row asks                              | Done when                                                                                                                            | Section |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| The adult loses access at once            | From the commit, their next request finds no group. A request already past the check can still finish                                | D1      |
| Every invite they sent ends, here         | In the same transaction, every unused invite of the group, theirs included, is expired and its public id changed                     | D4      |
| … and at Clerk                            | Each invitation is deleted unless another unused admission holds that address. If Clerk fails, the run says so and a re-run finishes | D4      |
| A deletion request they made is cancelled | In the same transaction, every open request with their membership as `requested_by` is deleted                                       | D5      |
| The group's data stays                    | No athlete, log, program, movement or other membership changes, and a proof compares every other table before and after              | D1      |
| A written rule for two admins             | It is in the runbook, and the correction refuses the case the rule does not allow                                                    | D3      |

## What is true on `main` today

- A membership is a `household_members` row with `deleted_at`; one live row per account
  (`packages/db/src/schema.ts:216`).
- `membershipHousehold` requires a live membership in a live household
  (`packages/db/src/queries/household-membership.ts`), and `getHouseholdScope()`
  (`apps/web/lib/dal/household.ts`) asks it once per request. No household data is cached across
  requests (`apps/web/app/tenancy-is-not-cached.test.ts`). **So hiding the row ends access on the next request;
  no Clerk session has to be revoked.**
- **One foreign key points at a membership:** `workout_moves.moved_by`, `ON DELETE SET NULL`. No
  writer stores a move yet, and no read returns the column.
- `admissions` has no sender and no public id, and there is no deletion-request table.
- `household-claim` always binds an `owner`, and `JOIN-1`'s joiners are owners too. So every adult in
  a group is an admin, and two admins is the ordinary case.
- A restore of one household skips its memberships (`packages/db/scripts/restore/copy.ts:121`). **A
  restore of the whole database does not: it would bring a removed adult back** (D6).

## Decisions

### D1. Hide the membership; delete nothing else of theirs

The write is `deleted_at = now(), updated_at = now()` on one live row. The published notice already
says this: removal "hides their membership record rather than erasing it", and it keeps the account
identifier and 13+ statement until the group is deleted.

- Their own athlete profile, if they have one, **stays with the group**. Nothing in the database says
  whose profile it is, so the correction cannot single it out (Q3).
- `workout_moves.moved_by` keeps naming the hidden row. The first writer of moves may decide
  otherwise; this correction does not.
- Their Clerk account is theirs and is not touched.
- A group that is itself hidden is refused: nobody has access to it.
- **No Neon restore branch is cut first.** It would copy every family's data to protect a change that
  undo reverses (D2).

**Rejected:** hard-deleting the row (makes the notice false, makes undo impossible, and an invite
whose Clerk clean-up failed still points at it; Q4); setting the role to `member` (that role still
reads everything).

### D2. How it is run

`remove-member`, a standing correction (never dated), run through `db:correct`. Dry run by default.
Inputs come from hidden prompts, passed inline, and are never printed back:

| Variable                  | Holds                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `REMOVE_MEMBER_HOUSEHOLD` | The group's `public_id`                                                                                            |
| `REMOVE_MEMBER_ACCOUNT`   | The Clerk id of the adult to remove                                                                                |
| `REMOVE_MEMBER_ASKED_BY`  | The Clerk id of the adult who asked (the same id when they are leaving), or `maintainer` for a case D3 sends there |
| `REMOVE_MEMBER_EXPECT`    | `--apply` only: what the dry run printed, the membership's `public_id` and when the row last changed               |
| `REMOVE_MEMBER_REQUESTS`  | `--apply` only, from PR 4: how many open deletion requests the dry run counted (D5)                                |

- **Its own names, not `household-claim`'s.** The two do opposite things to the same pair of ids, and
  a leftover shell variable must not feed one from the other.
- **`REMOVE_MEMBER_EXPECT` is the guard on what is being changed.** An adult removed and added again
  has a new membership; one brought back by `--undo` has the same `public_id` and a later change time.
  An old dry run can remove neither. The time is compared only when the membership is live, so a
  re-run still works. It is printed and compared in SQL as UTC text, to the microsecond: a JavaScript
  date would drop digits and refuse every apply. `--undo` and `--replay` take the `public_id` alone.
- **The erasure's two target checks, reused.** Both modes refuse under `migrationIssue`: the checkout
  and the database must hold the same migrations, or this checkout may not know a table that points
  at a membership. Both print `productionPinLine`, and `--apply` against anything but pinned production
  or a local or test database refuses: on a copy of production every other check passes while the adult
  keeps access.
- It connects through `DATABASE_URL_UNPOOLED` only, and refuses while an erasure's or an admit's
  target variable is set. Ids are checked for shape, and the e2e fixture account for a local target.
- Output is fixed sentences, counts and `public_id`s. Database errors are redacted.

**One transaction, in this order:**

1. Set the lock and statement timeouts. Lock the household `FOR UPDATE`; it must be live.
2. Read its memberships, locking the live ones in id order (`FOR NO KEY UPDATE`: no key changes, and
   a move that names one must not wait).
3. **If `REMOVE_MEMBER_EXPECT` names a hidden membership of this account in this group, it is a
   re-run:** go to step 6. It hides nothing, so the checks in step 4 no longer apply, and the asker may have
   left since.
4. Check, under those locks: the live target matches `REMOVE_MEMBER_EXPECT`; the asker is a live
   `owner`, or is the target, or is `maintainer`; D3's order; D5's open requests; **another live owner
   remains** (Q2).
5. Hide the membership; exactly one row must change.
6. End the invites (D4). Delete the requests (D5). A re-run ends only invites made at or before the
   moment the membership was hidden, so one an admin has sent since is left alone.

Then, after the commit and holding no lock, Clerk (D4). The admit lock is taken only there, never
inside the transaction.

The order inside is household, membership, admission, then request rows. That fits the join plan (J2)
and `DEL-1`'s gate (D6). `DEL-1`'s gate takes a profile before the household; this takes no profile
at all, so the two cannot deadlock.

**Requests in flight.** `JOIN-1`'s send and `DEL-1`'s ask both lock the household and re-read the
caller's membership under that lock. So one **by the removed adult** either commits first, and is
ended here, or finds no membership and refuses. **Both plans already say this; MEMBER-1 depends on
it.** A send **by another admin** is ended if it commits first and stands if it commits second: that
admin has decided, after the removal, to invite someone. A race case pins each.

**The dry run says which of three things is true:** this account was never in this group; it is in it,
and what `--apply` would do; it was removed, with nothing left, or with so many ended
invites still at Clerk, or requests, left. So the dry run after an apply is a real check, and it answers an unknown outcome.

**A failure after the commit never reads as "nothing happened".** The runner prints that a failed
transaction rolled back. From PR 2, a run that has committed says first that the adult is removed,
then what is left, and exits non-zero, as `admit` does.

**Two more modes, both the maintainer's:**

- **`--undo`** takes the household and `REMOVE_MEMBER_EXPECT`, and un-hides that row, setting
  `updated_at`. Its `public_id` stays, so a later ledger entry still names it in an older restore. It refuses if the row is live, if the account has a live membership anywhere, or if the
  group has an open deletion request: `DEL-1` finds admins who were never told by comparing ids, and
  would miss this one. The adult keeps their join date, which D3 depends on, and their 13+ statement.
  Ended invites and cancelled requests are made again by hand.
- **`--replay`** is for a restored database (D6).

### D3. Who may ask, and two admins who each ask

**Who may ask:** any admin of the group, for another adult; or any adult, for themselves. Either is
confirmed on the verified channel (runbooks.md → "Delete a household" → Precondition 1): a message to
the address their account signs in with, and a reply from it. Before anything runs, the asker is told
who else will be written to, when, and that in a group with two admins the other will know who asked.

**The rule (Q1). When two admins each ask, the earlier membership is believed, unless the
maintainer finds otherwise.** "Earlier" is `created_at`. Two memberships with the same `created_at`,
which is how `create-household` binds a couple, have no earlier one.

| Who asks                                             | What happens                                                                                                                                                                                 |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An adult, to leave                                   | Removed once confirmed. The other admins are told the same day                                                                                                                               |
| The earlier admin, about a later one                 | Removed once confirmed. The removed adult is told the same day                                                                                                                               |
| The later admin, about an earlier one                | **First the asker is warned** that the other admin will be told and may ask in turn; they may withdraw. Then the earlier admin is told. No answer in 7 days, or an objection: the maintainer |
| Neither is earlier                                   | The maintainer                                                                                                                                                                               |
| **Both have asked,** in either order                 | The maintainer, who starts from the earlier membership. Nobody is removed on the second request alone. Whoever is removed is told the same day                                               |
| Anyone, about an adult with an open deletion request | The maintainer (D5)                                                                                                                                                                          |

**The correction enforces what it can see.** It refuses unless `REMOVE_MEMBER_ASKED_BY` is
`maintainer` when the asker's membership is not the earlier one, or when the target has an open
request. It cannot see a second request made by email; the runbook carries that line.

⚠️ **What the rule gets wrong.** The earlier admin is usually whoever set the group up, which says
nothing about who is right, and in a separation it favours that person. That is why a dispute goes to
the maintainer and not straight to the correction. An adult bound by hand after a one-household restore dates from that
bind. Two joins seconds apart may order either way.

### D4. Invites

Built when `JOIN-1`'s PR 3 is on `main`, because it calls that PR's code for Cancel.

**In the transaction,** Cancel's step 1 (`expires_at = clock_timestamp()` and a new `public_id`) for
**every** unused, unexpired invite of this group, whoever sent it.

- **Theirs** end because they sent them. An invite already needs a sender who is still a live owner
  (J2), so hiding the membership ends those as well; this makes the row say so.
- ⚠️ **The others end because one of them may be addressed to the removed adult.** An admin may invite
  an address that already belongs to a member (J3 answers `ok`), and nothing uses that invite up.
  After the removal it would open the group again.
- **The cost:** an admin who has another invite open sends it again. The dry run says how many will
  end, and the message to the admins says so.

**Rejected:** ending only the invites to the removed adult's address. The database holds no address
for a member, so the operator would type it, and a typing mistake, a second address on the account or
an account Clerk no longer has would each leave the way back open with nothing to show for it.

**After the commit,** Cancel's step 2 for every unused, ended invite of the group, under the admit
lock, holding no household. The lock is only tried. If a send holds it, wait 5 seconds and try again,
for up to 2 minutes: longer than that lock's own 60-second idle limit.

- **A Clerk failure does not undo the removal.** The run says the adult is removed and how many
  invitations are left; a re-run finishes. A leftover invitation opens nothing here, but it holds
  someone's address, so the runbook does not close until the count is 0. If nobody ever re-runs it, the weekly
  purge of ended invites (J4) removes it.
- **`clerkKeyIssue` must pass on every `--apply` from PR 3,** invites or none: one can be sent between
  the dry run and the lock. It matches the key's kind to the target; it cannot tell one production
  Clerk instance from another.
- **`admit --remove` is not the tool for this.** It works by address and deletes every unused admission
  for it, in any group, the removed adult's own way to set up a group included.
- An invite of another group whose sender is this membership should not exist, but the schema allows
  it (J8). It is reported on a line of its own, outside "left", and not touched. The same goes for a
  deletion request (D5). The maintainer clears it by hand.

Adults who already joined through the removed adult's invites stay; the asking admin is told to look
at the list in Settings. An admin may invite the removed adult again. That is their decision.

### D5. Deletion requests they made

**In the app.** Built when `DEL-1`'s PR 2 is on `main`. In the transaction, delete every
`household_deletion_requests` row for this group, and every `profile_deletion_requests` row for an
athlete in it, whose `requested_by` is this membership. That is how `DEL-1` cancels, and nothing is
kept. One naming an athlete of another group is reported and not touched (D4).

- **While the target has an open request, only the target themselves or `maintainer` can start the
  removal.** `DEL-1` lets another admin object to a deletion, not cancel it, and an objection goes to
  the maintainer. A removal must not be a way round that.
- **The dry run lists each request:** its id, the group or the athlete's `public_id`, and whether that
  athlete is 13–17 or 18 or older. `--apply` restates how many, and refuses if that has changed, so
  none is cancelled unseen. The operator keeps the list in the ledger entry until everyone is told.
- After it, the operator does what `DEL-1` asks after any cancel: write to the asker and everyone
  told, then delete that request's ledger entry and mail.
- ⚠️ **A request to erase their own record is cancelled too,** which is not what that adult wants. For
  a request about an athlete 18 or older, the runbook asks whether it is their own **before** the
  apply. If so it carries on as their emailed request, keeping its original date (Q3).
- Requests other admins made are untouched, including one about the removed adult's profile.

**By email.** Today every request comes this way, and an adult's own will after `DEL-1` too. The
database cannot see them. **So from PR 2 the runbook reads the deletion ledger first** for a `pending`
entry in this group that this adult asked for, and the mail behind it, because an entry does not say
which of two admins asked. One for the group or for an athlete who is not them goes to the maintainer, as above, and if the removal goes ahead it is cancelled by its own procedure:
entry, address and mail. One for their own record carries on.

### D6. A restored database must not bring them back

"Recover prod after a bad migration" replays the deletion ledger after a full restore. A removal is
not in that ledger, so today's procedure would quietly give the removed adult access again.

**A removal gets a ledger entry:** the date, the household's `public_id`, `Requester: owner`, `self`
or `maintainer`, and `target: member <public_id> <state>`. No address, no account id and no name. If
requests were cancelled, it also holds D5's list, deleted from the entry once everyone is told, and written so that no
line reads as a second target.

- **It is written as `pending` before `--apply`,** and becomes `removed` as soon as a dry run shows the
  adult is out, whether or not Clerk is finished. A sitting that breaks off still leaves a record.
- It is deleted 7 days and 6 hours after the apply, like every other grain, and at once on `--undo`:
  otherwise a replay would remove them a second time.
- **Replaying needs only the entry.** `remove-member --replay` takes the household and
  `REMOVE_MEMBER_EXPECT`, and acts as the maintainer. It runs before the app is re-enabled:

| What the restored database holds  | What `--replay` does                                                                                                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The membership, live              | Hides it and runs D4 and D5. **The last-admin check still applies.** If the admin who remained joined after the cut, the maintainer binds them first, with `household-claim`, which stays for restored groups                |
| The membership, hidden            | Nothing to hide; finishes D4 and D5                                                                                                                                                                                          |
| No such membership in any group   | They joined after the cut, so the invite they used is unused again. It ends **every** unused invite of the group and says no membership with this id exists. The operator checks that against the cut's date before going on |
| That membership, in another group | Refuses: the two ids are from different entries                                                                                                                                                                              |

`member` becomes a grain a ledger line may name. **It is not one the restore of one household reads:**
that restore copies no membership, and `LEDGER_GRAINS` drives which ids it extracts and compares. So
`ledger.ts` gets a second list of grains that are recorded only. A `member` line parses, and one naming a membership never blocks a restore; one naming anything the restore brings back refuses.

### D7. Before and after each table lands

| On `main`               | What `remove-member` does in the database                              |
| ----------------------- | ---------------------------------------------------------------------- |
| Neither (today)         | Hides the membership. Emailed deletion requests are the runbook's (D5) |
| `JOIN-1` PR 1, not PR 3 | The same. No code can write a sender yet                               |
| `JOIN-1` PR 3           | Also ends the group's unused invites, here and at Clerk                |
| `DEL-1` PR 2            | Also cancels their requests                                            |

**A test stops either from being forgotten.** `MEMBER_EDGES` lists every foreign key to
`household_members`, read from the Drizzle schema, with what removal does about it: `left`, `ended`,
`cancelled`, or `pending` with the PR that owes it. A new key with no entry fails the test, in the PR
that adds it. While an edge is `pending`, a run still hides the membership, then counts that edge's
rows and reports them as left (D2), so an adult is never kept in because a clean-up is unbuilt.
`DEL-1`'s `told_member_id` is a number with no foreign key, so the test cannot see it; removal needs
nothing there.

## The flow

```mermaid
sequenceDiagram
  participant O as Operator
  participant C as remove-member
  participant D as Database
  participant K as Clerk
  O->>C: dry run
  C->>D: read only
  C-->>O: membership id, open requests, who joined earlier
  O->>O: write the ledger entry, pending
  O->>C: --apply, restating the id and the request count
  C->>D: lock household, then its memberships
  alt last admin, not the earlier admin, or an open request
    C-->>O: refused, nothing written
  else
    C->>D: hide membership, end the group's unused invites, delete their requests
    D-->>C: committed, access is gone
    loop each ended invite, under the admit lock
      C->>K: delete the invitation, unless another admission needs it
      C->>D: delete the ended row
    end
    C-->>O: done, or removed and how many are left
  end
  O->>C: dry run again
  C-->>O: removed, nothing left
```

## The PRs

| PR  | What                                                                          | Waits on                                                         |
| --- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | The ledger's `member` grain, its runbook format, the inventory and the notice | This plan on `main`                                              |
| 2   | The correction: hide, undo, replay, the two-admin rule, the runbook           | PR 1                                                             |
| 3   | Invites, here and at Clerk                                                    | `JOIN-1` PR 3 on `main`                                          |
| 4   | Deletion requests made in the app                                             | `DEL-1` PR 2 on `main`. If that is there first, it may join PR 3 |
| 5   | Erasing a removed adult's hidden membership when they ask (Q4)                | PRs 2 to 4                                                       |

- **`JOIN-1`'s PR 6 needs PRs 1 to 3, and `DEL-1`'s PR 6 needs PR 4.** Both plans and the backlog row
  say so.
- **"Widen to 3–5" needs all five.**
- **PRs 2 to 4 merge only with `db:concurrency` green on their last commit.** It isn't a required
  check, and the lock's proofs run only there.
- **PR 5 gets its own short plan first,** through the same three lenses. This plan settles only what it
  does and what it owes (Q4), so the file list and tests below stop at PR 4.
- After PR 2, whichever of `JOIN-1` PR 1 and `DEL-1` PR 2 comes next merges `main` in before it
  merges, or the edge test goes red on `main`.

## File-by-file

| Path                                                       | PR      | Change | What                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------------- | ------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/restore/ledger.ts`, tests             | 1       | EDIT   | A list of recorded-only grains, holding `member`; `LEDGER_GRAINS` and `LEDGER_GRAIN_TABLES` do not change (D6)                                                                                                                                                                                                                                              |
| `packages/db/scripts/verify/restore.ts`                    | 1       | EDIT   | A `member` line in the ledger does not stop a one-household restore                                                                                                                                                                                                                                                                                         |
| `docs/privacy/data-inventory.md`                           | 1, 4    | EDIT   | 1: §7's mail and §8's ledger row. 4: the entry's list of cancelled requests. The erasure lane's file: agree the edit there first                                                                                                                                                                                                                            |
| `docs/privacy/notice.md`                                   | 1, 2    | EDIT   | 1: the short record (Q5) and how long removal mail is kept. 2: "Ask, and we remove them" says who may ask and who is told; a removed adult's own copy and erasure (Q3). The wording is the maintainer's                                                                                                                                                     |
| `packages/db/scripts/corrections/remove-member.ts`, test   | 2, 3, 4 | NEW    | Inputs, refusals, output, the transaction, the Clerk step. Here and not in `src/`, because no app code calls it; gate 2 can move it. Scoped through `householdRowIs` and `householdMemberInHousehold`                                                                                                                                                       |
| `packages/db/src/member-edges.ts`, test                    | 2, 3, 4 | NEW    | `MEMBER_EDGES` and its check against the schema (D7)                                                                                                                                                                                                                                                                                                        |
| `packages/db/scripts/corrections/registry.ts`, `README.md` | 2       | EDIT   | The entry and its flags; the Applied row, "standing — never dated"; rule 7's second departure                                                                                                                                                                                                                                                               |
| `packages/db/scripts/verify/`, `mutations/`                | 2, 3, 4 | EDIT   | The proofs below                                                                                                                                                                                                                                                                                                                                            |
| `packages/db/scripts/concurrency/`                         | 2, 3, 4 | EDIT   | The race cases below                                                                                                                                                                                                                                                                                                                                        |
| `docs/runbooks.md`                                         | 1 to 4  | EDIT   | 1: the ledger's grains, `Requester: self`, retention, the full restore's replay list. 2: a new section (below), which also says when a membership bound in error and hidden by hand is removed this way instead, since those fixes leave no entry; "A tester can't get in" steps 5 and 6; "Erase one athlete", Precondition 1 and the full copy's rule (Q3) |

**The runbook section, "Remove an adult from a group",** in order:

1. Confirm who asked, and tell them what D3 says they must know first. Read D3's table.
2. Read the ledger for a pending deletion this adult asked for (D5).
3. Dry run. If they have a record of their own, or an open request for one, settle Q3 first.
4. Write the ledger entry, `pending`. `--apply`.
5. Dry run again: "removed, nothing left", with `production pin: yes`. Mark the entry `removed`.
6. Tell people the same day. Close the mail.

- **Every message** names no athlete. **To the removed adult:** that they were removed; that phones
  signed in with their account, an athlete's included, stop working for the group; that they may ask
  for their own record, but a copy of an athlete under 18 goes only to an admin; that their membership
  record is kept, and until when; that their sign-in account is theirs; how to object. **To the admin who asked:** that
  copies the adult already downloaded, and a page left open, stay with them; to check the list of
  adults.
- **The mail** is deleted with the ledger entry, or at once if the request is refused or withdrawn. We
  ask for no documents about a dispute, and delete any that arrive.
- **A lost Google account** (step 6 of "A tester can't get in"): the new account is bound first, then
  the old one is removed at the new one's request, so the group is never without an admin. The Clerk
  user is still deleted, as that step says.

## Test plan

`db:verify`, on PGlite. Fixture memberships set `created_at` by hand, because `now()` does not move
there; in one, the id order is the opposite of the date order, and in one `updated_at` has microseconds.

- After a removal, the account resolves to no household, and the group's other adult still does.
- Every table is compared row by row before and after, and only the named changes appear. The hidden
  row keeps its account id, its statement and its `created_at`. A second group with its own adults,
  invites and requests is identical.
- D3's table: a later admin leaving; a `member` leaving; earlier removes later; later refused; equal
  dates refused; an open request refused; each of the last three allowed for `maintainer`.
- Refusals that write nothing: last admin, `maintainer` included; asker or target in another group;
  asker already removed; a hidden household; a malformed id; a stale or missing `REMOVE_MEMBER_EXPECT`; a changed request
  count; a checkout on other migrations; a target that is not pinned production.
- Re-runs: after a self-leave; after the asker has left; with an ended invite left over, whose dates
  do not move; over a membership hidden while an edge was `pending`; the same `--apply` after an undo, refused.
- The dry run's three answers, each with its own fixture. It writes nothing.
- A retry of the removed adult's setup or join does not add them back.
- Undo restores the row except its `updated_at`, and refuses when the account has joined elsewhere or the
  group has an open deletion request.
- Replay: all four rows of D6's table, from the entry's fields alone; and an entry written after an
  undo still finds the membership in a database restored to before the first removal.
- PR 3: an invite to the removed adult from another admin no longer opens the group; another group's
  invites survive; the adult's own create admission survives; a shared address keeps its Clerk
  invitation; Clerk failing leaves the adult removed and a re-run finishes; a bad key writes nothing;
  a re-run leaves an invite sent after the removal alone.
- PR 4: another admin's request survives; a request or invite that crosses two groups is reported and
  kept.

**Mutations, each of which must turn a proof red:** the household conjunct dropped; the last-owner
check dropped; the order check dropped, or ordering by id; the expected id ignored; the open-request
check dropped; the migration check or the pin dropped; requests matched by household and not by
member; only the removed adult's own invites ended; replay skipping invites or the last-admin
check. **On `db:concurrency`:** in PR 2, both locks dropped, because locking the members in order
already keeps two removals apart; in PR 3, the household lock alone, which the removed
adult's own send must catch: another admin's cannot show it.

**Race cases** (two connections). PR 2: two admins removing each other at once, and two leaving at
once, each leave exactly one. PR 3: a send by the removed adult, and one by another admin, against a removal; and a join against the removal of its
sender, in both orders; the removed adult accepting an invite as the removal commits. PR 4: a deletion
ask against a removal, in both orders.

Unit tests: no input value appears in any output or error; a failure after the commit never says it
rolled back; the ledger reads a `member` line and still refuses a misspelt one.

## Risks and rollback

| Risk                                     | Mitigation                                                                                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The wrong adult is removed               | The restated id, the account looked up from a verified address, the dry run; `--undo`                                                                               |
| A stranger asks, posing as an admin      | The verified channel. Whoever reads that mailbox passes. A deletion has 7 days behind it and a removal has none, because it must be at once; `--undo` is the answer |
| Removal used to stop a deletion request  | D5: it goes to the maintainer                                                                                                                                       |
| A group left with nobody                 | Refused, under the lock, whoever asks, a replay included                                                                                                            |
| The outcome is unknown (connection lost) | The dry run answers it                                                                                                                                              |

**Undo** is `--undo` (D2), on the maintainer's word. It is not `household-claim`, which the 13+ spec
keeps for a restored group's owner, and which would give a new date and no statement.
**Rolling back the code** is a revert: there is no schema change.

## Out of scope

Removing or leaving in the app, the Member role and an audit record (gate 2); moving an athlete or
their history to another group (`ID-1`); the design of PR 5 (Q4); a list of people who may not be invited again.

## Decided

The maintainer took all five recommendations on 2026-12-29. Q1 to Q5 above point here.

1. **Two admins who each ask.** D3's table. Once both have asked, nobody is removed until the
   maintainer has looked, and the earlier membership is believed unless the maintainer finds otherwise.
   _Not chosen:_ the join plan's first proposal, where the earlier admin's request runs the same day
   with nobody reviewing it. It is quicker, and it lets the parent who set the group up remove the
   other the moment they object.
2. **The last admin asks to leave.** Refused. They either have another adult join first, or ask for the
   group to be deleted. Otherwise a minor's records sit where nobody can reach, export or delete them.
3. **A removed adult's own record.** They lose their own log at once, and the runbook today sends
   anyone without a live membership to the maintainer. They are told they may ask for a full copy of
   their own record, or for it to be erased, by the existing adult-athlete procedure, with a hidden
   membership in this group accepted. Which profile is theirs is confirmed by an admin **who did not
   ask for the removal**, or by the maintainer if there is none.
4. **How long the hidden membership is kept.** It is erased when that adult asks (PR 5, before
   widening); otherwise it stays until the group is deleted. It holds an account identifier and the 13+
   statement. Once PRs 2 to 4 are in, nothing else points at it, bar a row that crosses two groups (D4), which PR 5
   checks for first, and `moved_by` clears itself, so it needs no migration. It does need notice
   wording, an inventory line, a ledger record of its own, and a line in the message to the removed adult
   saying they can ask. It closes the [tech-debt.md](../tech-debt.md) row on keeping an adult's 13+
   statement after they leave. _Not chosen:_ erasing it for everyone
   when the ledger entry goes, which ends undo then too.
5. **The ledger entry.** D6's short record of a removal is kept for 7 days and 6 hours, and the privacy
   notice gets a line that says so. Without the record a restored database gives the adult access again.

## Review-response log

**Lenses** ([Review by risk](../../AGENTS.md#review-by-risk), "Schema, migration, seed or
correction"): `db-safety-reviewer`, `privacy-reviewer`, `correctness-reviewer`. Three is the cap.
One external read runs in the same round.

**`ID-1`'s six keep-open items:**

| #   | Item                                    | Answer                                                                                                                                                             |
| --- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | The principal is a login, not a profile | Held. It removes a membership and never guesses whose profile is whose (Q3)                                                                                        |
| 2   | Access goes through the scope           | Held. Access ends because the resolver finds no live row; nothing else checks                                                                                      |
| 3   | Not "one household per person"          | Held. It names a group and an account, and D4 ends only this group's invites, so the same adult's place in another group, or their way to set one up, is untouched |
| 4   | Nothing pins an athlete to a household  | Held. No key, index or profile write                                                                                                                               |
| 5   | No age-based permission                 | Held. The count of athletes 18 or older (D5) is a warning to the operator, not a permission                                                                        |
| 6   | Roles stay a shared const and a CHECK   | Held. `HOUSEHOLD_ROLE.owner`, no new role                                                                                                                          |

### Round 1: three lenses and one external read, on `6bdb026dc`

> Panel cost: db-safety 198k · 8m24s, privacy 186k · 7m02s, correctness 221k · 9m46s
> Models: high-stakes schema, privacy, production correction · db-safety: fable, privacy: fable, correctness: fable · external: Codex

Every finding was checked against the code or the plan it cites. All three lenses confirmed the
transaction's lock order, that no migration is needed, and that access ends on the next request.

| #   | Lens                                 | Critique (short)                                                                     | Verdict                 | Resolution                                                             |
| --- | ------------------------------------ | ------------------------------------------------------------------------------------ | ----------------------- | ---------------------------------------------------------------------- |
| 1   | External (P0)                        | An unused invite to the removed adult from another admin lets them back in           | **accepted**            | Not closed by the first fix, which matched a typed address; see R1     |
| 2   | External                             | After a restore to before they joined, their own invite is unused again              | **accepted**            | D6, `--replay`'s last row                                              |
| 3   | External                             | A replay can meet a group whose only owner is the removed adult                      | **accepted**            | D6, `--replay`'s second row                                            |
| 4   | All four                             | The ledger entry is written after the apply                                          | **accepted**            | D6: `pending` before it                                                |
| 5   | All three lenses                     | The ledger entry does not hold what a replay needs                                   | **accepted**            | D6: `--replay` needs only the entry                                    |
| 6   | External                             | Matching by sender alone could touch another group's rows                            | **accepted**            | D4, D5: this group only; the rest reported                             |
| 7   | External, db-safety                  | A request made after the dry run is cancelled unseen                                 | **accepted**            | D5: the count is restated, and each request is listed                  |
| 8   | Privacy                              | A later admin's request exposes them to removal with no review                       | **accepted**            | D3: warned first; once both ask, the maintainer. Q1                    |
| 9   | Privacy                              | Removal cancels a deletion only its asker may cancel                                 | **accepted**            | D5: the maintainer's                                                   |
| 10  | Privacy                              | Emailed deletion requests are invisible to the correction                            | **accepted**            | D5, "By email"; D7                                                     |
| 11  | Privacy                              | Nobody owns how long the hidden row is kept                                          | **accepted**            | Q4, and PR 5 before widening                                           |
| 12  | Privacy                              | The adult's own record and the removal's mail are in no file list                    | **accepted**            | The file table, the runbook section, Q3                                |
| 13  | Db-safety, correctness               | The checkout may not match the database                                              | **accepted**            | D2: `migrationIssue`                                                   |
| 14  | Correctness                          | A copy of production passes every check                                              | **accepted**            | D2: the production pin                                                 |
| 15  | Db-safety, correctness               | The last-admin lock ships with no race proof, mutation or merge gate                 | **accepted**            | Test plan, The PRs                                                     |
| 16  | Correctness, db-safety               | Re-runs and the closing dry run are not defined                                      | **accepted**            | D2, step 3 and the three answers                                       |
| 17  | Correctness                          | Equal dates fall back to the order the ids were pasted                               | **accepted**            | D3: a tie goes to the maintainer; proofs set the dates                 |
| 18  | Privacy, db-safety, correctness (P2) | Undo by `household-claim` loses the date and statement, and contradicts the 13+ spec | **accepted**            | D2: `--undo`                                                           |
| 19  | Db-safety, correctness (P2)          | A failure after the commit prints "rolled back"                                      | **accepted**            | D2; the README's departure moves to PR 2                               |
| 20  | Db-safety, correctness (P2)          | Adding `member` to `LEDGER_GRAINS` would make one-household restores refuse          | **accepted**            | D6: a separate list, in its own PR                                     |
| 21  | External, correctness (P2)           | The Clerk key is checked only when invites were seen                                 | **accepted**            | D4: on every apply                                                     |
| 22  | External (P2)                        | The key check cannot tell two production Clerk instances apart                       | **accepted** as a limit | D4 says so; the check is `admit`'s, and changing it is not this row's  |
| 23  | External (P2)                        | Two overlapping joins can order against their commits                                | **rejected**            | A matter of seconds, which says nothing about who is right. D3 says so |
| 24  | Correctness (P2)                     | The sibling plans' gates do not name this one's PRs                                  | **accepted**            | Both plans' gates and the backlog row now name them                    |
| 25  | Correctness (P2)                     | The writer sits in `src/` for a caller that does not exist                           | **accepted**            | It lives with the corrections                                          |

### Re-checks of the fixes, on `380d2ed3f`

> Panel cost: db-safety 21k · 1m48s, privacy 26k · 1m54s, correctness 31k · 2m46s
> Models: fix-only re-checks · db-safety: fable, privacy: fable, correctness: fable · external: Codex, on its own P0 only

Every first-round P0 and P1 is closed, bar R1. The rest were introduced by the fixes.

| #   | Lens                                          | Critique (short)                                                          | Verdict              | Resolution                                                                                          |
| --- | --------------------------------------------- | ------------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------- |
| R1  | External (P0), privacy (P1), correctness (P1) | A wrong or missing address leaves the invite to the removed adult usable  | **accepted**         | D4: every unused invite of the group ends, and the address input is gone                            |
| R2  | Db-safety, correctness (P2)                   | Undo keeps the id, so an old `--apply` line removes them again            | **accepted**         | D2: the change time is restated too                                                                 |
| R3  | Correctness (P2)                              | Undo can bring back an admin whom `DEL-1`'s gate believes was told        | **accepted**         | D2: refused while the group has an open request                                                     |
| R4  | Db-safety (P2)                                | A replay may leave a group with no admin, in production by mistake        | **accepted**         | D6: bind first; no exception to the last-admin check                                                |
| R5  | Db-safety, correctness (P2)                   | A replay with a mistaken id reads as "joined after the cut"               | **accepted in part** | D6: refused when the id is in another group; otherwise it says so, and the operator checks the date |
| R6  | Db-safety (P2)                                | Dropping the household lock alone cannot fail PR 2's race cases           | **accepted**         | Test plan                                                                                           |
| R7  | Correctness (P2)                              | Rows that cross two groups would keep the closing check from ever passing | **accepted**         | D4: outside "left"; Q4                                                                              |
| R8  | Privacy (P2)                                  | The ledger entry holds the request list, which D6 did not say             | **accepted**         | D6                                                                                                  |
| R9  | Privacy (P2)                                  | An emailed request's ledger entry does not say which admin asked          | **accepted**         | D5: read the mail too                                                                               |
| R10 | Privacy (P2)                                  | PR 5 has no file list                                                     | **deferred**         | Q4 is approved; PR 5 gets its own plan before it is built                                           |
| R11 | Privacy (P2)                                  | The dry run's Clerk lookup does not say what it keeps                     | **moot**             | There is no lookup since R1                                                                         |

**R1's fix, read again on `3befa5e9e`** by a fresh correctness lens (fable): closed on every path. It
raised three more, all accepted: undo's new `public_id`, R2's first answer, would have hidden the
membership from a later replay (P1; the id now stays, D2); a re-run ended invites sent after the
removal (P2; D2, step 6); and another admin's send has its own outcome (P2; D2, "Requests in flight"). Its
last read, on `93c495398`, closed all three and added how the change time is compared (P2; D2).

The remaining notes of round 1 (lock mode, malformed inputs, a coarse before-and-after proof, a hidden household,
what to do about `admit --remove`, a lost Google account) are in D1, D2, D4, the runbook section and the test
plan. `writers/ownership.ts`'s comment that `householdMemberInHousehold` has one consumer is already
wrong on `main`; it is filed as tech debt.

### The maintainer's answers, 2026-12-29

All five recommendations were taken, so no decision changed. The open questions became
[Decided](#decided), PR 5 is no longer conditional and owes its own plan, and the join plan's J9 now
points at D3 in place of its first proposal. A privacy lens (opus) read that commit, `1f9049e27`: no P0
or P1, and three wording P2s, all fixed in Q4 and its tech-debt row.
