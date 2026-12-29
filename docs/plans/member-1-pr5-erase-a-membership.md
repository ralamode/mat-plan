# MEMBER-1 PR 5: erase what is kept about an adult who has left a group

_2026-12-29. The short plan that [member-1-remove-an-adult.md](./member-1-remove-an-adult.md) → Decided 4
asks for. Not built._

## Goal

Removing an adult from a group hides their membership and keeps the row: the identifier of their sign-in
account, their role, when they joined, and their 13+ statement. Today that row stays until the whole group is
deleted, whatever the adult asks. **After this PR, an adult who has left can ask for it to be erased, and it is.**

It also lets History store who deleted a record. That link points at this row, and the maintainer's rule is that no
reference to a person is stored that they can't have erased.

**Acceptance:** after the run, the row is gone; no row anywhere refers to it; every other row in every group is
unchanged; the adult's place in another group still works; and a restored backup cannot bring it back unnoticed.

## Where this sits

- **Milestone:** [Beta 1](../milestones/beta-1.md). Backlog row: [`MEMBER-1`](../plan.md#member-1).
- **Waits on:** `MEMBER-1` PR 2 (`remove-member`, `MEMBER_EDGES`). It does not hold PRs 2 to 4.
- **Gates:** History's PR that first stores who deleted a record (S3's R9), and "Widen to 3–5".
- **Roadmap alignment (2026-12-29):** checked against the public backlog and roadmap. It finishes `MEMBER-1`; the
  same adult in a second group is `ID-1`'s, and E2 leaves that place alone. This session did not open the private
  roadmap, so that check is owed at the maintainer's read.

## What `main` has today

- `household_members` is the only table with a Clerk account id (`packages/db/src/schema.ts:228`), so erasing the row
  erases the app's only copy.
- One foreign key points at it, `workout_moves.moved_by`, `ON DELETE SET NULL`.
- Three more are planned: `admissions.invited_by_member_id` (`JOIN-1`), `requested_by` on the two request tables
  (`DEL-1`), and `deleted_by` on entries and sessions (S3's R1, `ON DELETE SET NULL`).
- An account can have several hidden memberships, one for each time it left a group, and at most one live one.

## Decisions

### E1. Its own correction, `erase-membership`

A standing correction run through `db:correct`, dry run by default. It is not a mode of `remove-member`: one can be
undone and the other cannot, and a leftover flag must not turn the first into the second.

| Variable                   | Holds                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| `ERASE_MEMBERSHIP_ACCOUNT` | The Clerk id of the adult who asked. Hidden prompt, never printed                                 |
| `ERASE_MEMBERSHIP_EXPECT`  | `--apply` only: the membership's `public_id`, when the row last changed, and the dry run's counts |

It reuses `remove-member`'s checks: the checkout and the database hold the same migrations, `--apply` only against
pinned production or a local or test database, the unpooled URL, and a refusal while another erasure's variables are
set. Output is fixed sentences, counts and `public_id`s.

### E2. What one run erases

**The dry run lists every hidden membership of the account:** its `public_id`, its group's, when it was hidden, and
how many rows refer to it, by kind. **`--apply` erases one.** The operator repeats until the dry run says none is
left. One membership per run keeps one ledger entry per target.

- **A live membership is never erased.** It is counted and left. An adult who still belongs to a group leaves first,
  through `remove-member`.
- **Rows that referred to it stay, and stop saying who.** A move keeps its reason and a deleted record stays
  deleted. Both then read "Not recorded".
- **Their own athlete profile is not touched.** It is the group's record, and has its own procedure (Decided 3 of
  the parent plan).

### E3. The transaction

1. Set the lock and statement timeouts.
2. Lock the membership `FOR UPDATE`. It must belong to the account, be hidden, and match
   `ERASE_MEMBERSHIP_EXPECT`.
3. Check every edge in `MEMBER_EDGES` (E4), and refuse on any that is not ready.
4. Find the athletes whose rows refer to the membership, and lock them `FOR NO KEY UPDATE` in id order. The set
   can't grow: a new reference needs a lock on the membership that step 2 already holds.
5. Delete the row; exactly one must go. The database clears the `SET NULL` links.

**The order is membership, then athletes,** the one History's plan sets. So this can't deadlock with a ✓, an
un-tick or the purge. **It takes no lock on the household,** because `DEL-1` takes an athlete before the household.
Against an erasure of the whole group it can still deadlock; the database then ends one of the two, which rolls back
and is run again.

**`--undo` against this:** both lock the membership. If undo commits first, the row is live and this refuses. If this
commits first, undo finds nothing and refuses.

### E4. Every link says what an erasure does to it

`MEMBER_EDGES` gains a second answer for each foreign key:

| Link                                        | On erasure                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------- |
| `workout_moves.moved_by`                    | `cleared`                                                                  |
| `entries.deleted_by`, `sessions.deleted_by` | `cleared`, added by S3's R1                                                |
| `admissions.invited_by_member_id`           | `none left`: `remove-member` ends the invites. Any row refuses the run     |
| `requested_by`, on both request tables      | `none left`: `remove-member` cancels the requests. Any row refuses the run |

- **A test reads the schema:** a `cleared` link must be `ON DELETE SET NULL`, a `none left` link must not be, and a
  new link with no answer fails in the PR that adds it. So S3's R1 adds its two rows, or doesn't merge.
- **A row that joins two groups refuses the run,** for either kind, and goes to the maintainer.
- **A used invite doesn't count.** `JOIN-1` clears its sender when it is used (J1), and a CHECK holds that.
- `DEL-1`'s `told_member_id` is a number with no foreign key. It then names a row that is gone, and ids are never
  used again.

### E5. It cannot be undone

There is no `--undo` and no restore branch. A branch would copy every group's data to protect a row that opens
nothing: the membership is already hidden. What a mistake loses is one adult's 13+ statement, their joined day, and who
moved or deleted some records.

The runbook therefore does these first, in this order:

1. **Confirm it is them:** a reply from the address Clerk holds for the account. Nobody else can ask, an admin
   included. If the account is already gone from Clerk, nothing can confirm it, and it goes to the maintainer.
2. **Say what it ends:** the removal can no longer be undone, and a later invite starts a new membership.
3. **Settle their own record first.** The hidden membership is what shows they were in the group when they ask for a
   copy of their record or for its erasure.
4. **Offer this before deleting their Clerk account.** The runbook's "A removed person asks for their own sign-in
   account" gains this step, since afterwards step 1 is impossible.

### E6. A restored database

The erasure gets a ledger entry like any other: dates, the group's `public_id`, `Requester: self`, and its target
line, kept 7 days and 6 hours. **Its grain is `membership-record`, a second recorded-only grain.** `member` means "take their access away", and the
two replays differ.

`erase-membership --replay` takes the `public_id` alone:

| The restored database holds | What it does                                                             |
| --------------------------- | ------------------------------------------------------------------------ |
| The membership, hidden      | Erases it                                                                |
| The membership, live        | Refuses: the removal's own entry is replayed first, then this runs again |
| No such membership          | Says so; nothing to do                                                   |

The removal's entry is still there in the second case: a copy older than the removal is at most 7 days and
6 hours old, and so is the entry. A membership that was hidden by hand has no entry; `remove-member` is run afresh for
it.

## The flow

```mermaid
flowchart TD
  A["An adult who has left asks"] --> B{"Reply from the address Clerk holds?"}
  B -- no --> M["The maintainer"]
  B -- yes --> C["Settle their own record first"]
  C --> D["Dry run: every hidden membership of the account"]
  D --> E["Ledger entry, pending"]
  E --> F{"--apply: hidden, unchanged, every link ready?"}
  F -- no --> R["Refused, nothing written"]
  F -- yes --> G["Row erased, links to it cleared"]
  G --> H["Dry run again"]
  H -- "another is left" --> E
  H -- "none left" --> I["Entry marked removed; tell them"]
```

## File-by-file

| Path                                                        | Change | What                                                                                                                                         |
| ----------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/corrections/erase-membership.ts`, test | NEW    | E1 to E3, E6                                                                                                                                 |
| `packages/db/src/member-edges.ts`, test                     | EDIT   | E4's second answer                                                                                                                           |
| `packages/db/scripts/corrections/registry.ts`, `README.md`  | EDIT   | The entry, "standing — never dated"                                                                                                          |
| `packages/db/scripts/restore/ledger.ts`, test               | EDIT   | The second recorded-only grain                                                                                                               |
| `packages/db/scripts/verify/`, `mutations/`, `concurrency/` | EDIT   | The proofs below                                                                                                                             |
| `docs/runbooks.md`                                          | EDIT   | E5's steps; the ledger's grain; the two passages that say the hidden row is kept until the group goes; the removal message says they can ask |
| `docs/privacy/notice.md`, its generated page                | EDIT   | The words in question 3                                                                                                                      |
| `docs/privacy/data-inventory.md`                            | EDIT   | `household_members` in §1, §5, and §8's 13+ row and ledger row                                                                               |
| `docs/tech-debt.md`                                         | EDIT   | Closes the row on an adult's 13+ statement after they leave                                                                                  |

No migration, no screen, no app code.

## Test plan

**`db:verify`:**

- An account with a hidden membership in two groups and a live one in a third. After one run, the named row is gone and
  every other row of every table is the same, but for the links that named it. The live one still resolves its group.
- A `moved_by` planted on two athletes is cleared on both. S3's R1 adds the same for `deleted_by`, in every group the
  account was in.
- Refused, with nothing written: a live membership; another account's; a stale expected value; an invite or a request that still
  names it; a row that joins two groups; a checkout on other migrations; a target that is not pinned production.
- After it, `remove-member --undo` refuses, and the same account can be added again.
- Replay: all three rows of E6's table.
- No output or error holds the account id.

**Mutations that must go red:** the "hidden" check dropped; the account check dropped; the expected value ignored; the edge
check dropped; the athletes' lock dropped (on `db:concurrency`).

**`db:concurrency`:** against `--undo`, in both orders; against a ✓ and an un-tick on an athlete it clears; the un-tick is added
when S3's R3a ships.

## Risks

| Risk                                    | Mitigation                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| The wrong row is erased                 | It must be hidden, belong to the account that asked, and match the dry run          |
| Someone else asks in their name         | Only the address Clerk holds. Whoever reads that mailbox passes, as for any request |
| A new table links to a membership later | E4's test fails in that PR                                                          |
| It runs while the group is being erased | One of the two rolls back and is run again (E3)                                     |

**Rolling back the code** is a revert. An erased row stays erased.

## Out of scope

Asking or erasing in the app (gate 2, S7); erasing a membership nobody asked about; the adult's athlete profile;
their Clerk account, which keeps its own procedure.

## Open questions, for the maintainer

1. **Does one request cover every group they have left?** **Recommended: yes.** They ask to be forgotten, and the
   operator tells them how many there were. A group they are still in is not touched.
2. **Are the group's admins told?** **Recommended: no.** They were told of the removal. What they would see is that a
   deleted record or a move no longer says who did it.
3. **The notice's words.** Recommended:
   - In "How long we keep it", the 13+ statement's row becomes: "Until your group is deleted, or, once you have left
     it, until you ask us to erase it."
   - In "Who can see it", the two sentences on a removed person become: "Removing someone hides their membership
     record rather than erasing it. It keeps their account identifier and their 13+ statement until the group is
     deleted, or until they ask us to erase it, which only they can." The clause after "Deleting it removes the
     account at Clerk" becomes: "ask us to erase the hidden record first, because afterwards we can't confirm it is
     you."

## Review-response log

**Lenses** ([Review by risk](../../AGENTS.md#review-by-risk), "Schema, migration, seed or correction"):
`db-safety-reviewer`, `privacy-reviewer`, `correctness-reviewer`. One external read runs in the same round, because
the correction writes production.
