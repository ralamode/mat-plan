# MEMBER-1 PR 5: erase what is kept about an adult who has left a group

_2026-12-29. The short plan that [member-1-remove-an-adult.md](./member-1-remove-an-adult.md) → Decided 4
asks for. Not built._

## Goal

Removing an adult from a group hides their membership and keeps the row: the identifier of their sign-in
account, their role, when they joined, and their 13+ statement. Today that row stays until the whole group is
deleted, whatever the adult asks. **After this PR, an adult who has left can ask for it to be erased, and it is.**

It also lets History store who deleted a record. That link points at this row, and the maintainer's rule is that no
reference to a person is stored that they can't have erased.

**Acceptance:** after the run the row is gone; no foreign key refers to it; every other row in every group is
unchanged, but for the links it cleared; the adult's place in another group still works; and a restored backup
cannot bring it back unnoticed.

## Where this sits

- **Milestone:** [Beta 1](../milestones/beta-1.md). Backlog row: [`MEMBER-1`](../plan.md#member-1).
- **Waits on:** `MEMBER-1` PRs 2 to 4, as the parent plan says. By then invites and deletion requests exist and a
  removal ends both, so nothing is left to block an erasure.
- **Gates:** History's PR that first stores who deleted a record (S3's R9), and "Widen to 3–5". R9 waits for "the
  account's erasure" to clear that link. E5's rule delivers it, if question 4 is answered yes: we delete no sign-in account while a membership of it is
  left, live or hidden.
- **Roadmap alignment (2026-12-29):** checked against the public backlog and roadmap. It finishes `MEMBER-1`; the
  same adult in a second group is `ID-1`'s, and E2 leaves that place alone. This session did not open the private
  roadmap, so that check is owed at the maintainer's read.

## What `main` has today

- `household_members` is the only table with a Clerk account id (`packages/db/src/schema.ts:228`). Each membership
  holds its own copy, so erasing one leaves the others'.
- One foreign key points at it, `workout_moves.moved_by`, `ON DELETE SET NULL`.
- Three more are planned: `admissions.invited_by_member_id` (`JOIN-1`), `requested_by` on the two request tables
  (`DEL-1`), and `deleted_by` on entries and sessions (S3's R1, `ON DELETE SET NULL`).
- An account can have several hidden memberships, one for each time it left a group, and at most one live one.

## Decisions

### E1. Its own correction, `erase-membership`

A standing correction run through `db:correct`, dry run by default. It is not a mode of `remove-member`: one can be
undone and the other cannot, and a leftover flag must not turn the first into the second.

| Variable                   | Holds                                                                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `ERASE_MEMBERSHIP_ACCOUNT` | The Clerk id of the adult who asked. Hidden prompt, never printed                                                                      |
| `ERASE_MEMBERSHIP_EXPECT`  | `--apply`: the membership's `public_id`, when the row last changed, and how many rows of each kind refer to it                         |
| `ERASE_MEMBERSHIP_ID`      | The closing check and `--replay`: the group's `public_id`, then the entry's whole target line, `membership-record <public_id> <state>` |

It reuses `remove-member`'s checks: the checkout and the database hold the same migrations, `--apply` only against
pinned production or a local or test database, the unpooled URL, and a refusal while another erasure's variables are
set. Output is fixed sentences, counts, `public_id`s and the restore point.

### E2. What one run erases

**The dry run lists every hidden membership of the account:** its `public_id`, its group's, when it was hidden, and
how many rows refer to it, by kind. It writes nothing and takes no lock. An account with only a live membership, and
one with none at all, each get their own sentence. **`--apply` erases one membership.**

- **The list is fixed when the adult confirms.** Each membership on it gets its own ledger entry before the first
  apply. One hidden after that is not swept in: they are asked again.
- **What `--apply` restates comes from a dry run in the same sitting,** not the one behind the email. A reply can take
  days, and the counts fall as deleted records are erased. The adult confirmed the memberships, so a changed count
  needs no new confirmation.
- **A live membership is never erased.** An adult who still belongs to a group leaves first, through `remove-member`.
- **Rows that referred to it stay, and stop saying who.** A move keeps its reason and a deleted record stays
  deleted. Both then read "Not recorded".
- **Their athlete profile is not touched.** It has its own procedure (Decided 3 of the parent plan).

**The closing check is by the membership, not the account.** With the account's row gone, a mistyped account and a
finished erasure would read the same. So the check takes `ERASE_MEMBERSHIP_ID`, repeats it, and says gone, still
hidden, or live. It also answers a connection lost at the commit. A second `--apply` after a commit has its own refusal.

### E3. The transaction

1. Set the lock and statement timeouts. Read the restore point, to report.
2. Lock the membership `FOR UPDATE`. It must belong to the account, be hidden, and not have changed since the dry run.
3. Check every link in `MEMBER_EDGES` (E4), and refuse as it says.
4. Find the athletes whose rows refer to the membership, **live, archived and hidden**, and lock them
   `FOR NO KEY UPDATE` in id order. Then count the referring rows again: any difference from the dry run, up or down,
   refuses.
5. Delete the row where the id, the account and "hidden" all still match; exactly one must go. The database clears
   the `SET NULL` links.

**`FOR UPDATE` in step 2 is what keeps the set from growing.** A new reference takes a key-share lock on the
membership, and only `FOR UPDATE` blocks that. `remove-member` uses the weaker `FOR NO KEY UPDATE`, so its helper
is not reused.

**The order is membership, then athletes,** the one History's plan sets, so this can't deadlock with a ✓, an un-tick
or the purge. **It takes no lock on the household,** because `DEL-1` takes an athlete before the household. Two rare
deadlocks remain: against an erasure of the whole group, and in a three-way cycle with `--undo` and a `DEL-1` request.
The database ends one side, which rolls back and is run again.

**`--undo` against this:** both lock the membership. If undo commits first, the row is live and this refuses. If this
commits first, undo finds nothing and refuses.

### E4. Every link says what an erasure does to it

`MEMBER_EDGES` gains a second answer for each foreign key:

| Link                                        | On erasure                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------- |
| `workout_moves.moved_by`                    | `cleared`                                                                  |
| `entries.deleted_by`, `sessions.deleted_by` | `cleared`                                                                  |
| `admissions.invited_by_member_id`           | `none left`: any row refuses the run, and says to finish the removal first |
| `requested_by`, on both request tables      | `none left`: the same                                                      |

- **The transaction reads the list, not a copy of it.** Each entry carries the expression for the row's group, and
  each `cleared` one the expression for its athlete, required by its type as `ATHLETE_OWNER` is in `erase.ts`. Steps 3
  and 4, the dry run's counts and the proofs all loop over it. Each entry also needs a planted row for the proofs, so a
  new link without one doesn't compile.
- **A test reads the schema:** a `cleared` link must be `ON DELETE SET NULL`; a `none left` link must be `NO ACTION`
  or `RESTRICT`, never `CASCADE`; a link with no answer fails.
- **History's two links:** whichever of this PR and S3's R1 merges second adds their entries, and merges `main` in
  first.
- **A row that joins two groups refuses the run,** for either kind, and goes to the maintainer.
- **A used invite doesn't count.** `JOIN-1` clears its sender when it is used (J1), and a CHECK holds that.
- `DEL-1`'s `told_member_id` is a number with no foreign key. It may then name a row that is gone. Ids are never
  used again, and it is only compared, never looked up.

### E5. It cannot be undone, so the runbook goes first

There is no `--undo`, and no restore branch is cut. A branch would copy every group's data to protect a row that opens
nothing. What a mistake loses is one adult's 13+ statement, their joined day, and who moved or deleted some records.
The run prints the restore point and the ledger keeps it, so a wrong row can be read back while the
database's own history reaches it, 6 hours.

1. **Confirm it is them,** by the runbook's Precondition 1: write to the address their production Clerk account signs
   in with, name what will be erased, and wait for a reply to that message. A request that merely arrives proves
   nothing. Nobody else can ask, an admin included.
2. **The removal is closed:** its dry run says removed, nothing left.
3. **Settle their own athlete record first.** The hidden membership is what shows they were in the group. Afterwards
   such a request waits on the maintainer.
4. **Tell them what it means, before they confirm:**
   - the removal can no longer be undone, and a later invite starts a new membership;
   - they can have a copy of what the row holds first;
   - what stays: their athlete record, with the group; their sign-in account; backups, up to 7 days; a short record
     and these emails, 7 days and 6 hours.

**Deleting a sign-in account erases its hidden memberships first,** in the same sitting, at each of the four places the
runbook deletes one: a removed person's own request, a group's deletion (step 6), an adult athlete's, and a lost Google
account. Otherwise the row outlives the only way to confirm whose it is. If an account is already gone, question 4 says what happens.

### E6. The ledger, and a restored database

**Each membership has its own entry:** dates, the restore point, the group's `public_id`, the requester, and its target
line. No counts, no account, no address. The apply date goes in just before `--apply`; the entry becomes `removed` when the closing
check says gone, before the next membership is started. An outcome nobody could read stays `pending` with its date,
which the restore procedure already picks up. Entries are deleted 7 days and 6 hours after the apply, and the emails
with the last one, or at once if the request is refused, withdrawn, or not confirmed within 7 days of our message, when it
lapses. The inventory's ledger row says that one request's entries, read together, link the groups an adult left.

**The grain is `membership-record`, a second recorded-only grain.** `member` means "take their access away", and the
two replays differ.

`erase-membership --replay` takes `ERASE_MEMBERSHIP_ID`, read by `ledger.ts`'s own pattern. The grain comes with the id,
so a removal's entry, which names the same membership, can't be replayed here by a careless paste. It runs E3 whole, but for the account, the change
time and the counts, which a restored copy can't match.

| The restored database holds          | What it does                                                  |
| ------------------------------------ | ------------------------------------------------------------- |
| The membership, hidden, nothing left | Erases it                                                     |
| The same, with invites or requests   | Refuses: run `remove-member --replay` for it, then this again |
| The membership, live                 | Refuses, the same way                                         |
| That membership, in another group    | Refuses: the two ids are from different entries               |
| No such membership                   | Says so. The operator checks that against the cut's date      |

**Every `member` entry is replayed before any `membership-record` one.** In the other order, the removal's replay finds no
membership and takes the adult for someone who joined after the cut. `remove-member`'s two sentences for a membership it
can't find gain "or it has been erased since".

## The flow

```mermaid
flowchart TD
  A["An adult who has left asks"] --> B["Dry run: every hidden membership of the account"]
  B --> C["Write to their sign-in address: what goes, what stays"]
  C -- "no reply in 7 days" --> N["Lapsed: nothing erased, emails deleted"]
  C -- confirmed --> D["One ledger entry for each membership on the list"]
  D --> F{"--apply one: hidden, unchanged, nothing left?"}
  F -- no --> R["Refused, nothing written"]
  F -- yes --> G["Row erased, links to it cleared"]
  G --> H["Closing check by its id: gone. Entry marked removed"]
  H -- "another on the list" --> F
  H -- "that was the last" --> I["Tell them"]
```

## File-by-file

| Path                                                        | Change | What                                                                                                                                                                                                                                         |
| ----------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/corrections/erase-membership.ts`, test | NEW    | E1 to E3, E6                                                                                                                                                                                                                                 |
| `packages/db/src/member-edges.ts`, test                     | EDIT   | E4                                                                                                                                                                                                                                           |
| `packages/db/scripts/corrections/remove-member.ts`, test    | EDIT   | E6's two sentences                                                                                                                                                                                                                           |
| `packages/db/scripts/corrections/registry.ts`, `README.md`  | EDIT   | The entry, "standing — never dated". Rule 8 gains its third shape: this one requires a hidden row                                                                                                                                            |
| `packages/db/scripts/restore/ledger.ts`, test               | EDIT   | The second recorded-only grain                                                                                                                                                                                                               |
| `packages/db/src/schema.ts`                                 | EDIT   | Comments only: the three that say a membership goes only with its group                                                                                                                                                                      |
| `packages/db/scripts/verify/`, `mutations/`, `concurrency/` | EDIT   | The proofs below                                                                                                                                                                                                                             |
| `docs/runbooks.md`                                          | EDIT   | E5's steps; the four places an account is deleted; the three passages that say the row stays until the group goes; the ledger's grain and replay order; a column in "Every store"; an unknown outcome; the removal message says they can ask |
| `docs/privacy/notice.md`, its generated page                | EDIT   | Question 3's words; a paragraph in "Deleting your data"; the mailbox row; the lists of what a copy and the short record hold; the dated review and "What changed"                                                                            |
| `docs/privacy/data-inventory.md`                            | EDIT   | `household_members` in §1 and §5; §6's full copy; §7's mailbox; in §8 the account id, 13+, mailbox and ledger rows; the header's two notes                                                                                                   |
| `docs/tech-debt.md`                                         | EDIT   | Closes the row on an adult's 13+ statement after they leave                                                                                                                                                                                  |

No migration, and no new screen.

## Test plan

Each refusal differs from a passing run in one fact, and its proof asserts that refusal's own sentence. A foreign key
would also stop some of these, so "nothing was written" proves too little.

**`db:verify`:**

- An account with a hidden membership in two groups and a live one in a third. After one run, the named row is gone and
  every other row of every table is the same, but for the links that named it. The live one still resolves its group.
- For every `cleared` link: planted on a live, an archived and a hidden athlete, and cleared on all three. Also a
  membership nothing refers to.
- For every `none left` link: one planted row refuses.
- Refused: a live membership; another account's, with that row's own id and time; a changed row (`updated_at` set by hand, with
  microseconds, since `now()` stands still on PGlite); a count one higher, and
  one lower; a row that joins two groups; a checkout on other migrations; a target that is not pinned production; a
  second `--apply`.
- The dry run writes nothing, and gives each of its answers. The closing check gives each of its three.
- After it, `remove-member --undo` refuses, and the same account can be added again.
- Replay: every row of E6's table, a `member` entry offered to it, and both orders of the two replays.
- No output or error holds the account id.
- **A source pin,** since PGlite can't show a wait: the timeouts, the membership `FOR UPDATE`, the athletes
  `FOR NO KEY UPDATE` in id order, then the `DELETE`: the id, the account and "hidden" on the apply, the id and "hidden" on
  the replay.

**`ledger.test.ts`:** the line parses, a misspelt one refuses, it never stops a one-household restore, and one that names
something the restore brings back refuses.

**Mutations that must go red, one each:** the "hidden" check dropped, on the apply and on the replay; the account check;
the change time; the counts; the `none left` check; the two-group check; the migration check; the production pin; the
replay's group; the lock's mode weakened; the lock order swapped; the athletes' lock dropped (on `db:concurrency`).

**`db:concurrency`:** against `--undo`, in both orders; against a new reference to the membership; against a ✓ and an un-tick on an athlete it clears. Whichever of
this PR and S3's R3a merges second adds the un-tick. The blocking side must hold no row that refers to the
membership, or the wait it proves is the wrong one. **This PR merges only with `db:concurrency` green on its last
commit;** it isn't a required check.

## Risks

| Risk                                    | Mitigation                                                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The wrong row is erased                 | It must be hidden, belong to the account that asked, and match the dry run                                 |
| Someone else asks in their name         | A reply from the sign-in address to our own message. Whoever reads that mailbox passes, as for any request |
| A new table links to a membership later | E4's test fails in that PR, and the entry's type asks for its group, athlete and planted row               |
| The connection drops at the commit      | The closing check, by the membership's id (E2)                                                             |
| It runs while the group is being erased | One of the two rolls back and is run again (E3)                                                            |

**Rolling back the code** is a revert. An erased row stays erased.

## Out of scope

Asking or erasing in the app (gate 2, S7); erasing for an adult who neither asked nor had their account deleted; the
adult's athlete profile; how an account itself is deleted.

## Open questions, for the maintainer

1. **Does one request cover every group they have left?** **Recommended: yes,** every one on the list they confirm. A
   group they are still in is not touched.
2. **Are the group's admins told?** **Recommended: no.** They were told of the removal, and telling them again gives
   away the request. They may see that a deleted record or a move no longer says who did it, and the notice says so.
3. **The notice's words.** Recommended:
   - In "How long we keep it", the 13+ statement's row becomes: "Until your group is deleted, or, once you have left
     it, until you ask us to erase it."
   - In "Who can see it", the sentence that starts "Removing someone hides their membership record", and the last
     clause about the hidden record, are replaced by the words below. "Only they can ask for it to be deleted, not the
     group on their behalf" stays. "Removing someone hides their membership record rather than erasing it.
     It keeps their account identifier and their 13+ statement until the group is deleted, or until they ask us to
     erase it, which only they can. Before we delete their sign-in account at Clerk, we erase the hidden record." The last
     sentence depends on question 4.
   - "Deleting your data" gains: "**If you have left a group, ask, and what we keep about your membership is
     erased.** We confirm it with you at the address you sign in with. It can't be undone. What the group logged stays with it. Where the app has recorded who moved a workout
     or deleted a record, it no longer says who. Your own athlete record is a separate request: make that one first."
4. **Is a hidden membership also erased whenever its sign-in account is deleted, without a separate request?**
   **Recommended: yes.** Undoing the removal would restore nothing, and afterwards nobody can confirm whose row it is.
   For an account that is already gone, recommended: the operator looks up each hidden membership's account at Clerk,
   and erases a row whose account no longer exists, as the maintainer's request. Only a definite
   "not found" from production Clerk counts: a failed call must never read as gone. Asking a group admin would give away
   the request, which question 2 avoids.

## Review-response log

**Lenses** ([Review by risk](../../AGENTS.md#review-by-risk), "Schema, migration, seed or correction"):
`db-safety-reviewer`, `privacy-reviewer`, `correctness-reviewer`. One external read ran in the same round, because the
correction writes production.

### Panel, round 1 (2026-12-29, at `32c48534f`)

> Panel cost: db-safety 190k · 11m, privacy 179k · 7m, correctness 179k · 9m. No P0.
> Models: high-stakes erasure · db-safety: fable, privacy: fable, correctness: fable.

| #      | Finding (short)                                                                                              | Verdict      | Resolution                                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------ | ------------ | -------------------------------------------------------------------------------------------------------------------- |
| 1, P1  | A replay needs only an id, which the removal's entry also carries (correctness, Codex)                       | **accepted** | E6: the group's id and the grain are given too                                                                       |
| 2, P1  | A finished erasure and a mistyped account read the same (correctness)                                        | **accepted** | E2: the closing check is by the membership's id                                                                      |
| 3, P1  | Entries were closed only after the last erasure (Codex, privacy, correctness)                                | **accepted** | E6: one at a time, apply date first                                                                                  |
| 4, P1  | A copy made while a removal was unfinished blocks the replay (Codex)                                         | **accepted** | E6's second row                                                                                                      |
| 5, P1  | The identity check named no verified address and no message of ours (Codex, privacy)                         | **accepted** | E5 step 1: the runbook's Precondition 1                                                                              |
| 6, P1  | A membership hidden after the adult confirmed would be erased too (Codex)                                    | **accepted** | E2: the list is fixed at the confirmation                                                                            |
| 7, P1  | An account deleted first leaves a row nobody can confirm, and History needs the clear (privacy, correctness) | **accepted** | E5's rule for all four places; question 4                                                                            |
| 8, P1  | It said PR 2 was enough; the parent says PRs 2 to 4 (all four)                                               | **accepted** | Where this sits. Both sides of the invite and request links then exist                                               |
| 9, P1  | A new link could pass the test while the locks and counts miss it (db)                                       | **accepted** | E4: the transaction and proofs loop over the list                                                                    |
| 10, P1 | Several mutations could survive, and the membership lock had none (db, correctness)                          | **accepted** | The test plan: one fact, one sentence, one mutation each                                                             |
| 11, P1 | Nothing pinned the lock's mode or order, or asked for `db:concurrency` at the merge (db)                     | **accepted** | E3, the source pin, the merge condition                                                                              |
| 12, P1 | The emails had no end date (privacy)                                                                         | **accepted** | E6                                                                                                                   |
| 13, P1 | What stays, and a copy first, were not said (privacy)                                                        | **accepted** | E5 step 4                                                                                                            |
| 14, P1 | Notice, inventory, runbook and schema passages were missed (privacy, correctness, db)                        | **accepted** | Question 3; the file table                                                                                           |
| 15, P2 | Referring rows can change between the check and the delete (Codex)                                           | **accepted** | E3 step 4 counts again under the locks                                                                               |
| 16, P2 | Archived and hidden athletes were not mentioned (db)                                                         | **accepted** | E3 step 4                                                                                                            |
| 17, P2 | The two replays have an order (db, correctness)                                                              | **accepted** | E6                                                                                                                   |
| 18, P2 | No restore point was printed (db)                                                                            | **accepted** | E3 step 1, E5                                                                                                        |
| 19, P2 | The removal must be closed first (correctness)                                                               | **accepted** | E5 step 2                                                                                                            |
| 20, P2 | "No row refers to it" and "the only copy" said too much (all four)                                           | **accepted** | Goal; What `main` has today                                                                                          |
| 21, P2 | Leave the group's id out of the ledger entry, since it can link two groups through one person (privacy)      | **rejected** | The replay needs it to refuse a wrong id, and a wrong one erases someone else's row for good. It goes with the entry |

### Re-check of the fixes (2026-12-29, at `56f515bc2`)

Each lens read the fixes to its own findings, and the privacy and correctness lenses also read those to Codex's. Every
round 1 P1 is closed. The privacy lens then read the fix to row 22, at `66cd1c537`, and left nothing open.

| #      | Finding (short)                                                                                         | Verdict      | Resolution                               |
| ------ | ------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------- |
| 22, P1 | A proposed notice sentence says entries carried a name; the app records none today (privacy)            | **accepted** | Question 3, "Where the app has recorded" |
| 23, P2 | The grain was typed apart from the id (correctness)                                                     | **accepted** | E1, E6: the entry's whole target line    |
| 24, P2 | Counts change while a reply is awaited (correctness)                                                    | **accepted** | E2: a dry run in the same sitting        |
| 25, P2 | The un-tick race had no owner; the changed row's fixture and the replay's `DELETE` were not stated (db) | **accepted** | The test plan                            |
| 26, P2 | The notice's account sentence, and an already deleted account (privacy)                                 | **accepted** | Questions 3 and 4                        |
| 27, P2 | An unanswered message had no end; 7 days to read a row back was wrong (privacy)                         | **accepted** | E6 lapses it; E5 says 6 hours            |

### `ID-1`'s six keep-open items

The parent plan's answers stand. This adds nothing that names a principal, scopes an athlete or pins one to a group: it
only removes a membership row, and leaves the same adult's others alone.
