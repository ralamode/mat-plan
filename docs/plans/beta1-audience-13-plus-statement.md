# Beta 1 — the adult's 13+ statement, recorded (13+ PR 3)

> **Status: plan, under review.** No migration code in this PR. The migration PR that follows it
> implements § The migration; 13+ PR 5 (the setup tick) is its first writer.

## Where this sits

- **Pillar:** Beta 1, the 13+ direction ([spec § Delta 10](../specs/beta-1-g1-first-invited-family.md),
  items 3 and 4). **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `a13m` ("13+ - migration,
  the tick's version and time").
- **This PR:** the plan for `a13m`, so that the migration, the setup tick (`a13t`, 13+ PR 5) and the
  join screen agree on one storage shape, one version scheme and one rule for who writes it.
- **Gates:** `a13m` gates `a13c` (screen copy), `a13t` (the setup tick) and `m1b` (chunk 1's (f) to
  (k)); through `a13t` it gates the invite week.
- **Queue:** chunk 1's order is (a), (d), (b), (c), (e), then `a13m`, then (f) to (k)
  ([chunk 1 plan](./beta1-g1-chunk-1-migrations.md) § The queue). (e) goes first: its plan is
  reviewed and its const (`STARTER_SLUGS`) is on `main`, while `a13m` waits on this plan. Nothing here
  argues for moving it ahead. One unapplied migration on `main` at a time still holds.
- _Roadmap alignment (2026-12-17): advances the 13+ direction (spec § Delta 10); gates `a13t` and,
  through it, the invite week. Checked against `ID-1`: the statement is something an adult says, not
  an age rule, so nothing is allowed or refused by it and keep-open item 5 holds. It sits on the
  membership, so if `ID-1` lets one login hold two memberships (item 3), each membership carries its
  own statement, which is what "everyone I add" means. Checked against the private roadmap; nothing
  to add here._

## Goal

When an adult sets up a household, or joins one, the database keeps which version of the statement
"I'm 18 or older, and everyone I add will be 13 or older" they ticked, and when. This PR's migration
adds the place for it; nothing writes it until 13+ PR 5. Nobody sees a change from this migration.

## Decisions

- **D1 — storage shape: two nullable columns on `household_members`**, `age_statement_version` and
  `age_statement_at`, not a table of their own.
  - The statement is per adult per household (decided item 11), and that is exactly one membership
    row. The one-live-membership index means one statement per login today; if `ID-1` relaxes it, a
    statement per membership is still right, because the promise is about the athletes added to that
    household.
  - **Its lifetime is already the published one.** A removed member's row is soft-deleted and kept
    until the household is erased (inventory § 5); `household_members` is in `HOUSEHOLD_GRAPH`. So
    "until your household is deleted" holds with no new erasure step.
  - **Rejected: a table of its own** (`age_statements`, one row per tick). It would be the 20th
    per-household table: a `HOUSEHOLD_GRAPH` entry, a deletion-runbook step, a pre-flight check and
    a mutation patch, all to keep a history of ticks that nothing asks for. Its one advantage is
    keeping an older tick when an adult ticks a newer wording; see D2 for why that is not needed yet.
- **D2 — the version: a short id from a shared const, pinned by a member CHECK; the time is the
  database's `now()` at the write.**
  - `AGE_STATEMENT_VERSIONS` in `packages/shared` (an `as const` list, first member `'v1'`), with
    each version's exact wording beside it and the current version named. The wording of a version
    that has shipped is never edited: a new wording is a new version. A test pins `'v1'`'s text.
  - `age_statement_version` carries `CHECK (age_statement_version IN ('v1'))`, and `db:verify` pins
    that CHECK to the const with `assertCheckCoversConst`, as (e) does for `STARTER_SLUGS` (AGENTS.md:
    every enum's members are one list). A new wording costs one migration that widens the CHECK; the
    lawyer's amendment is expected once, and a reviewed migration is a fair price for a change to
    what adults are told they agreed to.
  - **A pair CHECK:** both columns NULL, or both set. NULL/NULL is the recorded gap (D5).
  - **The time is the server's**, `now()` inside the writer's transaction, never a client clock. A
    replayed setup does not rewrite it: setup's replay returns the first result (spec § Replay
    contract), so the time is the first tick's.
  - **No re-tick.** Nothing asks an adult who ticked `'v1'` to tick a later version; if that is ever
    wanted, it is its own decision, and the columns would then keep only the latest tick (the reason a
    table might return).
- **D3 — who writes it: the membership's own insert, at setup and at join; nothing else.**
  - `setupHousehold` (13+ PR 5) writes both columns in the owner's membership insert, in the same
    transaction, and refuses a request whose version is not the current one (zod, a literal).
  - The join writer, when it is built, does the same for the joining adult.
  - **The corrections write NULL:** `household-claim` and `create-household` bind an adult by hand and
    record no statement. That is the gap spec § Delta 10 item 4 records, and the notice already
    lists.
  - **No database rule forces a statement on a new row.** The database cannot tell setup from a claim,
    and a claimed adult is allowed none. The rule is the writer's, proved by PR 5's tests and a
    mutation patch.
- **D4 — retention: until the household is deleted,** as published by the notice (#1120). Removing a
  member does not clear their statement: it is the record of a promise about athletes they added,
  which outlives their membership. Erasure needs no change: the household's erasure hard-deletes the
  membership row, columns and all.
- **D5 — the restore: carries no statement; the notice's wording is widened so the restored owner is
  covered.** A restore copies no membership (`RESTORE_PLAN`), and its owner is bound back by hand with
  `household-claim` (runbooks → "The bind"), so after a restore they have none on record. Copying the
  old statement onto the new account would be a value written by hand, which the maintainer ruled out
  for existing households (decided item 12). The notice's second kind of adult now reads "an adult we
  add to an existing household by hand, before the app can do that itself"; a restore's bind stays by
  hand for good, so the migration PR drops "before the app can do that itself" and the inventory row
  names the restore case. This closes the tech-debt row "A restored household's owner has no 13+
  statement on record".
- **D6 — erasure graph, export and inventory.**
  - No graph change (D4). No pre-flight change: the columns point at nothing.
  - **Not exported**, as no membership column is (inventory § 6). An adult who asks what is held
    about them is told by the operator; the notice already describes the statement.
  - **Inventory:** the `household_members` row gains the two columns; § 8's "An adult's 13+ statement"
    row changes from 🚧 not stored to "columns on `household_members`, migration `00NN`, no writer until
    13+ PR 5"; § 1a gets a no-writer row, as `entries.amended` has, which PR 5 removes.

## The migration

_To fill._

## The writers and readers

_To fill._

## Test plan

_To fill._

## Risks / rollback

_To fill._

## Out of scope

_To fill._

## Open questions

_To fill._

## Review-response log (adversarial panel)

_To fill._
