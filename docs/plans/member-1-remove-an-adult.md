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
- **Gates:** `JOIN-1`'s PR 6, which turns inviting on, and "Widen to 3–5".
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
| Every invite they sent ends, here         | In the same transaction, each unused invite they sent is expired and its public id changed                                           | D4      |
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

### D1. Hide the membership; delete nothing else

The write is `deleted_at = now(), updated_at = now()` on one live row. The published notice already
says this: removal "hides their membership record rather than erasing it", and it keeps the account
identifier and 13+ statement until the group is deleted.

- Their own athlete profile, if they have one, **stays with the group**. Nothing in the database says
  whose profile it is, so the correction cannot single it out (Q3).
- `workout_moves.moved_by` keeps naming the hidden row. The first writer of moves may decide
  otherwise; this correction does not.
- Their Clerk account is theirs and is not touched.
- **No Neon restore branch is cut first.** It would copy every family's data to protect a change that
  one `household-claim` reverses.

**Rejected:** hard-deleting the row (makes the notice false, and an invite whose Clerk clean-up
failed still points at it; Q4); setting the role to `member` (that role still reads everything).

### D2. How it is run

`remove-member`, a standing correction (never dated), run through `db:correct`. Dry run by default.
Targets come from hidden prompts, passed inline, and are never printed back:

| Variable                  | Holds                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `REMOVE_MEMBER_HOUSEHOLD` | The group's `public_id`                                                                                            |
| `REMOVE_MEMBER_ACCOUNT`   | The Clerk id of the adult to remove                                                                                |
| `REMOVE_MEMBER_ASKED_BY`  | The Clerk id of the adult who asked (the same id when they are leaving), or `maintainer` for a case D3 sends there |
| `REMOVE_MEMBER_EXPECT`    | `--apply` only: the membership `public_id` the dry run printed                                                     |

- **Its own names, not `household-claim`'s.** The two do opposite things to the same pair of ids, and
  a leftover shell variable must not feed one from the other.
- **`REMOVE_MEMBER_EXPECT` is the guard on what is being changed.** An adult removed and added again
  has a new membership, so an old dry run cannot remove it. It also names the hidden row on a re-run.
- It connects through `DATABASE_URL_UNPOOLED` only, and refuses while an erasure's or an admit's
  target variable is set.
- Output is fixed sentences, counts and that one `public_id`. Any database error goes through
  `redactedFailure`.

**One transaction, in this order:**

1. Set the lock and statement timeouts. Lock the household `FOR UPDATE`; it must be live.
2. Lock the live memberships of the household, in id order. Find the target and the asker among them.
3. Check, under those locks: the target matches `REMOVE_MEMBER_EXPECT`; the asker is a live `owner`,
   or is the target, or is `maintainer`; D3's order; **another live owner remains** (Q2).
4. Hide the membership; exactly one row must change.
5. End the invites they sent (D4). Delete the requests they made (D5).

Then, after the commit and holding no lock, Clerk (D4).

The order is household, membership, admission, then request rows. It is the order of the join plan
(J2) and of `DEL-1`'s gate (D6). `DEL-1`'s gate takes a profile before the household; this takes no
profile at all, so the two cannot deadlock.

**Requests in flight.** `JOIN-1`'s send and `DEL-1`'s ask both lock the household and re-read the
caller's membership under that lock. So each either commits first, and is ended here, or finds no
membership and refuses. **Both plans already say this; MEMBER-1 depends on it**, and a race case pins
each.

**Running it again is safe.** If the named membership is already hidden, it changes nothing there and
finishes what is left (Clerk's invitations, an ended invite row). With nothing left it says so.

### D3. Who may ask, and two admins who each ask

**Who may ask:** any admin of the group, for another adult; or any adult, for themselves. Either is
confirmed on the verified channel (runbooks.md → "Delete a household" → Precondition 1): a message to
the address their account signs in with, and a reply from it.

**The rule, proposed (Q1). The earlier membership is believed.** "Earlier" is `created_at`, then id.

| Who asks                              | What happens                                                                                                                                                            |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An adult, to leave                    | Removed once confirmed. The other admins are told the same day                                                                                                          |
| The earlier admin, about a later one  | Removed once confirmed. The removed adult is told the same day                                                                                                          |
| The later admin, about an earlier one | **Nobody is removed yet.** The earlier admin is told what was asked. If they ask in turn, the row above applies. If they object, or 7 days pass, the maintainer decides |

Without the last row the rule would depend on who writes first: a later admin could remove an earlier
one, who would then have no standing to ask. **The correction enforces it:** when the asker's
membership is later than the target's it refuses, unless `REMOVE_MEMBER_ASKED_BY` is `maintainer`.

⚠️ **What the rule gets wrong.** The earlier admin is usually whoever set the group up, which says
nothing about who is right. In a separation it favours that person. So the removed adult is told how
to write to us, and what they can still ask for (Q3). A removal is reversed by hand if the maintainer
finds for them.

### D4. Invites they sent

Built when `JOIN-1`'s PR 3 is on `main`, because it calls that PR's code for Cancel.

- **In the transaction:** Cancel's step 1 for every unused admission whose `invited_by_member_id` is
  this membership: `expires_at = clock_timestamp()` and a new `public_id`. An invite already needs a
  sender who is still a live owner (J2), so hiding the membership ends it as well. This step makes
  the row say so, and lets step 2 clear it.
- **After the commit:** Cancel's step 2 for each, under the admit lock, holding no household. The lock
  is only tried. If a send holds it, wait 5 seconds and try again, for up to 2 minutes: longer than
  that lock's own 60-second idle limit.
- **A Clerk failure does not undo the removal.** The run ends in failure, saying that the adult is
  removed and how many invitations are left; a re-run finishes. A leftover invitation opens nothing
  here, but it holds someone's address, so the runbook does not close until the count is 0.
- **The Clerk key is checked against the target before the transaction** (`clerkKeyIssue`), only when
  there are invites to clear. A wrong key is found before anything is written.

An invite someone else sent **to** the removed adult would let them back in. The database holds no
address for a member, so the correction cannot see one: the runbook has the operator check their
sign-in address with `admit --remove`'s dry run. Adults who already joined through the removed
adult's invites stay; the asking admin is told to look at the list in Settings.

### D5. Deletion requests they made

Built when `DEL-1`'s PR 2 is on `main`. In the transaction, delete every
`household_deletion_requests` and `profile_deletion_requests` row whose `requested_by` is this
membership. That is how `DEL-1` cancels, and nothing is kept.

- The run prints how many, split into the group, athletes 13–17 and athletes 18 or older. The
  operator then does what `DEL-1` asks after any cancel: write to the asker and everyone told, then
  delete the ledger entry and mail.
- ⚠️ **A request to erase their own record is cancelled too,** which is not what that adult wants. The
  dry run's count of athletes 18 or older is the warning. The runbook stops there and asks whether it
  was their own; if so it carries on as their emailed request (Q3).
- Requests other admins made are untouched, including one about the removed adult's profile.

### D6. A restored database must not bring them back

"Recover prod after a bad migration" replays the deletion ledger after a full restore. A removal is
not in that ledger, so today's procedure would quietly give the removed adult access again.

**A removal gets a ledger entry:** the date, the household's `public_id`, `Requester: owner`, `self`
or `maintainer`, and `target: member <public_id> removed`. No address, no account id and no name. It is deleted
7 days and 6 hours after the apply, like every other grain. After a full restore the operator re-runs
`remove-member` for each such entry.

`member` becomes a grain in `packages/db/scripts/restore/ledger.ts`, which today refuses a line it
does not know. A one-household restore skips memberships, so that grain's extract is always empty and
an entry never blocks one.

### D7. Before and after each table lands

| On `main`               | What `remove-member` does                          |
| ----------------------- | -------------------------------------------------- |
| Neither (today)         | Hides the membership. There is nothing else to end |
| `JOIN-1` PR 1, not PR 3 | The same. No code can write a sender yet           |
| `JOIN-1` PR 3           | Also ends their invites, here and at Clerk         |
| `DEL-1` PR 2            | Also cancels their requests                        |

**A test stops either from being forgotten.** `MEMBER_EDGES` lists every foreign key to
`household_members`, read from the Drizzle schema, with what removal does about it: `left`, `ended`,
`cancelled`, or `pending` with the PR that owes it. A new key with no entry fails the test, in the PR
that adds it. While an edge is `pending`, a run still hides the membership, counts that edge's rows,
and ends in failure if there are any, so an adult is never kept in because a clean-up is unbuilt.

## The flow

```mermaid
sequenceDiagram
  participant O as Operator
  participant C as remove-member
  participant D as Database
  participant K as Clerk
  O->>C: dry run
  C->>D: read only
  C-->>O: membership id, counts, which admin is earlier
  O->>C: --apply, restating the membership id
  C->>D: lock household, then its memberships
  alt last admin, or the later admin asked
    C-->>O: refused, nothing written
  else
    C->>D: hide membership, end invites, delete requests
    D-->>C: committed, access is gone
    loop each ended invite, under the admit lock
      C->>K: delete the invitation, unless another admission needs it
      C->>D: delete the ended row
    end
    C-->>O: done, or how many invitations are left
  end
```

## The PRs

| PR  | What                                                              | Waits on                                                                |
| --- | ----------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1   | The correction, the two-admin rule, the ledger grain, the runbook | This plan's approval                                                    |
| 2   | Invites, here and at Clerk                                        | `JOIN-1` PR 3 on `main`. **Before its PR 6**                            |
| 3   | Deletion requests                                                 | `DEL-1` PR 2 on `main`. **Before `DEL-1` PR 6**, which shows the button |

If `DEL-1` PR 2 is on `main` when PR 2 starts, PRs 2 and 3 may be one. The row closes with the last.
`JOIN-1`'s PR 6 needs PRs 1 and 2, and PR 3 only if asking to delete is already on.

## File-by-file

| Path                                                       | PR      | Change | What                                                                                                                                        |
| ---------------------------------------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/remove-member.ts`                 | 1, 2, 3 | NEW    | The transaction (D2). Takes a `HouseholdScope`; uses `householdRowIs` and `householdMemberInHousehold`. Gate 2's in-app removal can call it |
| `packages/db/src/writers/member-edges.ts`, `.test.ts`      | 1, 2, 3 | NEW    | `MEMBER_EDGES` and its check against the schema (D7)                                                                                        |
| `packages/db/src/writers/ownership.ts`                     | 1       | EDIT   | `householdMemberInHousehold`'s docblock: it has a second consumer                                                                           |
| `packages/db/scripts/corrections/remove-member.ts`, test   | 1, 2, 3 | NEW    | Inputs, refusals, output, the Clerk step                                                                                                    |
| `packages/db/scripts/corrections/registry.ts`, `README.md` | 1       | EDIT   | The entry; the Applied row, "standing — never dated". PR 2 adds rule 7's second departure                                                   |
| `packages/db/scripts/restore/ledger.ts`, `copy.ts`, tests  | 1       | EDIT   | The `member` grain, its extract always empty (D6)                                                                                           |
| `packages/db/scripts/verify/`, `mutations/`                | 1, 2, 3 | EDIT   | The proofs below                                                                                                                            |
| `packages/db/scripts/concurrency/`                         | 2, 3    | EDIT   | The race cases below                                                                                                                        |
| `docs/runbooks.md`                                         | 1, 2, 3 | EDIT   | A new section (below); "A tester can't get in" steps 5 and 6; the ledger's grains and retention; the full restore's replay list             |
| `docs/privacy/data-inventory.md`                           | 1       | EDIT   | §8's ledger row gains the member grain. That file is the erasure lane's: agree the edit there first                                         |
| `docs/privacy/notice.md`                                   | 1       | EDIT   | One sentence for that short record (Q5). The wording is the maintainer's                                                                    |

**The runbook section, "Remove an adult from a group",** in order: confirm who asked on the verified
channel; read D3's table; ask about the adult's own record (Q3); dry run; `--apply`; **run the dry run
again: it must find nothing left**; check their address with `admit --remove`'s dry run; write the
ledger entry; tell people. The messages name no athlete, and do not tell the removed adult who asked. They say that phones signed in with the
removed adult's account stop working for the group, an athlete's phone included.

## Test plan

`db:verify`, on PGlite:

- After a removal, the account resolves to no household, and the group's other adult still does.
- Every table outside `household_members`, `admissions` and the two request tables is identical
  before and after. Another group with its own adults, invites and requests is identical in every table.
- Refusals that write nothing: last admin; later admin asking; asker in another group; asker removed;
  target in another group; a stale `REMOVE_MEMBER_EXPECT`, including removed then added again.
- `maintainer` passes the order check and **not** the last-admin check.
- A second `--apply` changes nothing. A retry of the removed adult's setup or join does not add them back.
- A dry run writes nothing.
- PR 2: another admin's invite survives; a shared address keeps its Clerk invitation; Clerk failing
  leaves the adult removed and a re-run finishes. PR 3: another admin's request survives.

**Mutations, each of which must turn a proof red:** the household conjunct dropped; the last-owner
check dropped; the order check dropped; the expected id ignored; invites or requests matched by
household and not by member.

**Race cases** (two connections): two admins removing each other at once leaves exactly one; a send,
and a deletion ask, each against a removal, in both orders.

Unit tests: no input value appears in any output or error; the ledger reads a `member` line and still
refuses `memeber`.

## Risks and rollback

| Risk                                     | Mitigation                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| The wrong adult is removed               | The restated id, the account looked up from a verified address, the dry run. Undo below                |
| A stranger asks, posing as an admin      | The verified channel. Whoever reads that mailbox passes: the same accepted limit as a deletion         |
| Removal used to stop a deletion request  | D3: a later admin cannot remove an earlier one. An earlier one can, and the other is told the same day |
| A group left with nobody                 | Refused, under the lock, whoever asks                                                                  |
| The outcome is unknown (connection lost) | The dry run answers it: hidden or not                                                                  |

**Undo** is `household-claim` for the same account, on the maintainer's word. It makes a new
membership with no 13+ statement on record, as every bind by hand does, and **with a later date**,
which D3's order then uses. Ended invites and cancelled requests are made again by hand.
**Rolling back the code** is a revert: there is no schema change.

## Out of scope

Removing or leaving in the app, the Member role and an audit record (gate 2); moving an athlete or
their history to another group (`ID-1`); changing what the notice promises about a removed adult's
identifier and statement (Q4); a list of people who may not be invited again.

## Open questions

1. **Two admins who each ask.** _Recommended:_ D3's table: the earlier membership is believed, and a
   later admin's request about an earlier one waits for the earlier one's answer, up to 7 days, then
   goes to the maintainer. The alternative is the join plan's proposal alone, where the first to
   write wins.
2. **The last admin asks to leave.** _Recommended:_ refuse. They either have another adult join first,
   or ask for the group to be deleted. Otherwise a minor's records sit where nobody can reach, export or
   delete them.
3. **A removed adult's own record.** They lose their own log at once, and the athlete runbook today
   sends anyone without a live membership to the maintainer. _Recommended:_ the message that tells them
   says they may ask for a full copy of their own record, or for it to be erased, and both use the
   existing adult-athlete procedure with a hidden membership in this group accepted. An admin still
   confirms which profile is theirs; a disagreement goes to the maintainer.
4. **How long the hidden record is kept.** It holds an account identifier and the 13+ statement until
   the group is deleted, which may be never, and [tech-debt.md](../tech-debt.md) asks whether that
   fits "another adult can delete their own data". _Recommended:_ keep what the notice says for now, and
   erase the row when that adult asks, as a small later PR. By then their unused invites and requests are gone,
   and `moved_by` clears itself, so it needs no migration; it does need new notice wording.
5. **The ledger entry.** D6 keeps a short record of a removal for 7 days and 6 hours, and the notice
   has to say so. _Recommended:_ yes. Without it a restored database gives the adult access again.

## Review-response log

**Lenses** ([Review by risk](../../AGENTS.md#review-by-risk), "Schema, migration, seed or
correction"): `db-safety-reviewer`, `privacy-reviewer`, `correctness-reviewer`. Three is the cap.
The implementation also touches `writers/ownership.ts`, whose row names `security-reviewer`; this PR
changes no code, and PR 1 settles its own lenses. One external read runs in the same round.

**`ID-1`'s six keep-open items:**

| #   | Item                                    | Answer                                                                                              |
| --- | --------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, not a profile | Held. It removes a membership and never guesses whose profile is whose (Q3)                         |
| 2   | Access goes through the scope           | Held. Access ends because the resolver finds no live row; nothing else checks                       |
| 3   | Not "one household per person"          | Held. It names a household and an account, so another membership of that account would be untouched |
| 4   | Nothing pins an athlete to a household  | Held. No key, index or profile write                                                                |
| 5   | No age-based permission                 | Held. The count of athletes 18 or older (D5) is a warning to the operator, not a permission         |
| 6   | Roles stay a shared const and a CHECK   | Held. `HOUSEHOLD_ROLE.owner`, no new role                                                           |
