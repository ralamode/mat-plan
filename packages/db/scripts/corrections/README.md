# Data corrections

**Reusable, guarded, idempotent one-off fixes for wrong data in a live database.**

`pnpm --filter @mat-plan/db db:correct <name> [--apply]`

Every correction is **dry-run by default**: it prints the rows it would change and exits without
writing. `--apply` is the only thing that writes.

## When you need one

When data is wrong in a way the **app cannot fix**. That is not a hypothetical — the app has no
delete action, and several shapes are deliberately not editable (a bodyweight set, a labelled set, a
non-`done` set), so a mis-tap can be genuinely unrecoverable through the UI. See
[docs/features/strength-logging.md](../../../../docs/features/strength-logging.md) → Traps.

**Prefer fixing the app.** A correction is for data already on the board; the bug that produced it
still needs its own PR. Each correction below names the row that fixes the cause.

## The rules, and they are not optional

1. **Dry run first, always.** The script refuses to write without `--apply`. Read the diff it prints.
2. **Guarded.** Every `WHERE` includes the value being corrected FROM, so re-running is a no-op
   rather than a second, wrong write. This is what makes them idempotent.
3. **Targeted by `public_id`**, never an internal `bigint` id — ids differ between environments, and
   a correction aimed at the wrong row in prod is worse than the bug.
4. **`updated_at = now()`** on every touched row, for LWW hygiene (v1.5's sync compares it).
5. **Soft-delete aware** — `deleted_at IS NULL` everywhere, so a correction never resurrects a
   deleted row.
6. **Keep them after they run.** A correction is a record of what was wrong and when. They are cheap
   to keep and they document the failure; a row in the **Applied** table below marks one as done.
   A **standing** entry (`erase-household`, `erase-athlete`, the `remove-` entries) is an operation, not a record of a defect: it runs on
   request, again and again, and its row says `standing — never dated`.
7. **All writes in one `db.transaction`.** The runner's refusal message tells the operator a failure
   rolled back; that is only true when every write is inside one transaction.
   **The one departure: `admit`** (chunk 2w [plan](../../../../docs/plans/beta1-g1-chunk-2w-writers.md)
   D7). It calls Clerk between its database writes, and no transaction may span a network call, so
   it holds a session-scoped advisory lock instead (`ADVISORY_LOCK.admitCorrection`) and orders each
   step so a failure leaves a state a re-run finishes: the invitation before the admission, the
   invitations before the row on `--remove` and `--purge`. Each database write is still its own
   transaction, and a Clerk failure says what was kept.
8. **A DELETION correction inverts rules 2 and 5, and that is the only sanctioned exception.** A
   household deletion under
   [PRIV-1](../../../../docs/runbooks.md) ("Delete a household and everyone in it") must remove
   **soft-deleted rows too** — they are exactly what has to go — so `deleted_at` appears in no
   `WHERE`, and **existence is the guard**: a second run finds nothing, which is what keeps it
   idempotent. Rule 4 is meaningless for a delete, and rule 6's **Applied** table must **not** record
   which household was deleted — that would publish a permanent register of who asked to be erased,
   in a public repo. The exception is written here, next to the rules it excuses, for the same reason
   a `-- squawk-ignore` sits above its statement.
   **`create-household-2026-11-17` departed from two rules too, and not by rule 8's exception** (it
   is retired: since 13+ PR 5b it refuses every run, before it reads anything):
   rule 2, because there is no value it corrects FROM, so the accounts are the guard (any live
   membership refuses, which is also what a finished run looks like); and rule 3, because it takes
   no `public_id` at all and mints every one. Reasoning: [the plan](../../../../docs/plans/priv-3-rc-create-household.md),
   D4 and D1.
   **`erase-seeded-household-2026-11-19` (CAT-3 R0) departs from rule 8 beside RC:** its target is a
   committed constant (`SEED_HOUSEHOLD_PUBLIC_ID`), it takes no target input (`--apply` takes only the
   dry run's total), and the fresh start that runs
   it (K7) is public, so naming it publishes nothing about anyone. K15's departures are named in [its
   plan](../../../../docs/plans/priv-3-fresh-start-prep.md), D1: no waiting period, accounts kept, no
   restore drill, and no export offered by the system (at step 0 the household takes each athlete's in-app
   export and is offered the full copy, hidden rows included, or the go records that it declined). The go and its date go in the ledger, not the Applied row.
   **`erase-household` (`PRIV-3` 2b) is this rule's standing entry.** Its target comes from the
   environment, `ERASE_HOUSEHOLD_PUBLIC_ID`, read by a hidden prompt and passed inline, as the
   claim's does: no runner change and no flag. ✅ **Amended 2026-12-04 (`PRIV-3` 2b-i):** this
   paragraph used to say it needed a `--household <public_id>` flag; `PRIV-3` Q1 settled the
   environment _(maintainer, 2026-11-17)_. Its row records no household, ever, and no date.
   Its procedure is the runbook's (2b-ii); **`erasure-account-recheck`** is that procedure's second
   standing entry, a `report` that reads its accounts from `ERASE_RECHECK_CLERK_USER_IDS` the same
   way and answers by position only, refusing what it can recognise as not production; the runbook's host comparison is the positive check.
   **`erase-athlete` (`PRIV-3` 3-ii) is this rule's third standing entry**, one athlete of a household
   on request ("Erase one athlete"). Its two targets, `ERASE_HOUSEHOLD_PUBLIC_ID` and
   `ERASE_ATHLETE_PUBLIC_ID`, arrive the same way, with `ERASE_REQUESTER` (`owner` or `adult`) inline;
   its row records no household, no athlete and no date.
   **`remove-programs` (`PRIV-3` 3b-ii) is the fourth**: a list of a household's programs no one's
   data refers to, on request ("Erase one athlete" step 5a). `ERASE_HOUSEHOLD_PUBLIC_ID` and
   `ERASE_REMOVE_PROGRAMS` (the "remove" answers, one line) arrive the same way; its row records no
   household, no program and no date.
   **`remove-workout` and `remove-item` (`PRIV-3` 3c-ii) are the fifth and sixth**: ONE workout of a
   household's programs, or ONE of its own typed items, that no one's data refers to, on request
   ("Remove one program, workout or typed item on request"). `ERASE_HOUSEHOLD_PUBLIC_ID` and
   `ERASE_REMOVE_WORKOUT` or `ERASE_REMOVE_ITEM` (one id; a list refuses) arrive the same way, and
   `--apply` restates `EXPECT_REMOVE_WORKOUT` or `EXPECT_REMOVE_ITEM` beside the total. Every
   erasure and removal entry refuses while a target variable it does not read is set (one target per sitting,
   derived from `ERASURE_TARGET_ENV`). Their rows record no household, no workout, no item and no
   date.
   **`delete-legacy-movements-2026-11-20` (CAT-3 R1) departs from rules 3 and 5:** it targets by a
   predicate (`legacyMovement()`: global rows that are not catalog rows, or carry a legacy seed
   `public_id`) and deletes by the internal ids it locked, never a `public_id` given to it; and, as a
   deletion, it has no `deleted_at` filter, on its selection or on the references that refuse it, since
   a hidden row still holds its foreign key. Reasoning: [its plan](../../../../docs/plans/priv-3-fresh-start-prep.md), D2.
9. **Redact privileged values before pasting output.** This repo is public. A dry run may print a
   privileged value (a child's bodyweight, on its own marked line); never paste that into a PR, issue
   or commit — replace it with `…`. **An erasure is an allowlist, not a denylist:** nothing from a
   production run is pasted anywhere tracked (its counts, account lines, `PERSONAL` block, `target:`
   line and restore point are all facts about one family, for the private deletion ledger only).
   **`erase-athlete`'s `COMPARE WITH THE REQUEST — record nowhere` block goes nowhere, the ledger
   included**: its name and id tail are for the operator to compare by eye; its programs block goes
   to the household and the ledger as `public_id`s only, never a name, and its `removable` marks go
   nowhere. **`remove-programs`' `PROGRAMS TO REMOVE` block** is for the operator's read-back and the
   ledger's removal entry, ids only; so are `remove-workout`'s `WORKOUT TO REMOVE` and
   `remove-item`'s `ITEM TO REMOVE` blocks, which never print beside a non-zero pre-flight, and whose
   other lines are counts (each check's own and foreign halves, the kept copies, the athletes on the
   program by kind), never a name. From a preview walk, only the `would erase … row(s)` lines and the total.

10. **A correction's `name` describes the DEFECT, never the person.** `kb-swings-2026-09-28`, not a
    child's first name — this repo is public and these rows belong to minors (AGENTS.md → "No personal
    names"; `OSS-1`). Same for the identifiers and the prose: the target is "an athlete", resolved by
    `public_id`. A `name` is only the `db:correct` selector — nothing persists it — so it is safe to fix
    a bad one, and the **Applied** table below is the record that survives the change.

## Adding one

Add an entry to `registry.ts`. A correction is a `name`, a one-line `what`, the `issue` row that
fixes the cause, and a `run(db, apply)` that returns what it changed. Nothing else to wire —
`db:correct` lists what it finds.

A returned line that describes **no write** ("nothing to do", "already claimed … no change") is a
`note(…)` from `summary.ts`. The runner prints a note and never counts it, so a run that writes
nothing never ends with "1 change(s) would be made" (`summary.test.ts`).

## Applied

**`Applied`** is the date `--apply` actually ran, `pending`, or `standing — never dated` for an
operation that runs on request (rule 6) — the `Correction` type carries no
applied flag and `--apply` leaves no artifact, so this column is the only record. A correction merges
before it is run, so a row lands here as `pending` and is dated in a follow-up commit.

| Name                                 | What                                                                                                                          | Cause fixed by     | Applied                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------ |
| `kb-swings-2026-09-28`               | 5 KB-swing sets logged `20 × BW`; they were `10 reps × 20 lb`                                                                 | V1-24              | **2026-09-30**                 |
| `bodyweight-duplicates-2026-09-30`   | 3 weigh-ins on one day; the 12:17 morning row is the keeper                                                                   | V1-24              | **2026-10-01**                 |
| `null-routine-to-full-2026-10-07`    | Live profiles on `routine_config = NULL` rode the whole-catalog default ONB-0 narrowed                                        | ONB-0              | `pending`                      |
| `movements-ownership-2026-10-11`     | Census of the `movements` rows `TEN-2c` does not fix — aggregate counts only                                                  | TEN-2c-1           | `pending`                      |
| `household-claim-2026-10-25`         | No Clerk account was bound to the household, so 1c's resolver had nothing to resolve                                          | AUTH-1 1b          | `pending`                      |
| `create-household-2026-11-17`        | The fresh start erased the seeded household, and the app could not create one; **retired by 13+ PR 5b**: it refuses every run | PRIV-3 · 13+ PR 5b | **2026-11-26**, **2026-12-23** |
| `erase-seeded-household-2026-11-19`  | The fresh start deletes the seeded household and everything in it (K7)                                                        | PRIV-3 · CAT-3 R0  | `pending`                      |
| `delete-legacy-movements-2026-11-20` | The fresh start replaces the old global movements with the catalog, and the app cannot delete them                            | PRIV-3 · CAT-3 R1  | `pending`                      |
| `erase-household`                    | A household asked to be deleted, with everyone in it; never names one                                                         | PRIV-3             | standing — never dated         |
| `erasure-account-recheck`            | Before a household erasure deletes a sign-in account: does it still have a live membership?                                   | PRIV-3             | standing — never dated         |
| `erase-athlete`                      | One athlete asked to be erased, or their household asked for them; never names one                                            | PRIV-3             | standing — never dated         |
| `remove-programs`                    | A household asked for programs no one's data refers to to be removed; never names one                                         | PRIV-3             | standing — never dated         |
| `remove-workout`                     | A household asked for one workout no one's data refers to to be removed; never names one                                      | PRIV-3             | standing — never dated         |
| `remove-item`                        | A household asked for one typed item no one's data refers to to be removed; never names one                                   | PRIV-3             | standing — never dated         |

⚠️ **`household-claim-2026-10-25` carries NEITHER target in this table, deliberately.** It takes a
household `public_id` and a Clerk user id from the **environment**, and both are personal data in a
public repo — the household id is an anti-IDOR handle, and the Clerk id is a stable third-party
account id for a named adult (`data-inventory.md` §1a). Rule 6 says what a row records; this is the
same reasoning rule 8 already applies to the deletion correction, one row earlier than `PRIV-3`.
Env was chosen here because this shipped inside a MIGRATION PR, and because a command line is
broadly visible via `ps` while a process's environment is readable only by its owner.
✅ **Amended 2026-11-17 (`PRIV-3` RC).** This paragraph used to promise that `PRIV-3` would convert
this entry to `--household` / `--user` flags. `PRIV-3` Q1 settled the environment as the channel for
every operator-input correction _(maintainer, 2026-11-17)_, so there is nothing to convert: the repo
keeps one channel, and this amendment is made here rather than in `PRIV-3` 2b.

⚠️ **`create-household-2026-11-17` records neither target nor count, and nothing goes to the deletion
ledger.** ✅ **Retired 2026-12-23 (13+ PR 5b):** it refuses every run, dry run and `--apply`, before it
reads the environment or the database, so a new household has one way in, the app's setup, where its
adult ticks the 13+ statement. Its two dates are its two runs: the fresh start's step 7, and one group
set up by hand before the setup screen was mounted (the maintainer chose the exact date for it,
2026-12-23). The rest of this paragraph is the record of how it ran. Its input is a list of sign-in accounts from the environment, the same personal data as the
claim's, and how many accounts a household bound is a fact about a family. It takes no household id
at all: it mints one. Its output is counts and positions only, on every path, errors included
(`redact.ts`). ⚠️ **Counts-only makes it safe in a terminal, not here:** never paste even its count
line into this public repo, for the same "fact about a family" reason the table records none.

<sub>⚠️ **The first two `Name`s changed under `OSS-1` (2026-10-08)** — they used to start with a child's
first name, which this public repo should not carry (AGENTS.md → "No personal names"). Safe to rename:
the `Correction` type has no applied flag and `--apply` leaves no artifact, so a `name` is only the
`db:correct` selector, never a key stored in a database. Both were already applied, and both are guarded,
so a re-run under either name would be a no-op anyway. A correction's name describes the DEFECT from now
on, not the person it happened to.</sub>

<sub>The KB-swings date is read off the rows themselves (`entry_sets.updated_at =
2026-09-30 00:26:52+00`), not recalled — the column was added after that correction ran.</sub>
