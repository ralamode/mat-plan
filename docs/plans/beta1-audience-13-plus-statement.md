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
  ([chunk 1 plan](./beta1-g1-chunk-1-migrations.md) § The queue, amended by this PR: the order line,
  an `a13m` row in "What waits for what", and (f) now waits on `a13m` seen applied). (e) goes first:
  its plan is reviewed and its const (`STARTER_SLUGS`) is on `main`, while `a13m` waits on this plan.
  Nothing here argues for moving it ahead. One unapplied migration on `main` at a time still holds.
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
  database's `now()` at the write.** _Pending the maintainer (§ Open questions); the plan is built
  to this recommendation until they answer._
  - `AGE_STATEMENT_VERSIONS` in `packages/shared` (an `as const` list, first member `'v1'`), with
    each version's exact wording and its approval date beside it and the current version named. The
    wording of a version that has shipped is never edited: a new wording is a new version. A test
    pins `'v1'`'s text.
  - **Rejected: the approval date as the id.** Two wordings approved on one day would collide, and a
    date in the row reads as a time the adult acted.
  - `age_statement_version` carries `CHECK (age_statement_version IN ('v1'))`, and `db:verify` pins
    that CHECK to the const with `assertCheckCoversConst`, as (e) does for `STARTER_SLUGS` (AGENTS.md:
    every enum's members are one list). A new wording costs one migration that widens the CHECK; the
    lawyer's amendment is expected once, and a reviewed migration is a fair price for a change to
    what adults are told they agreed to.
  - **A pair CHECK:** both columns NULL, or both set. NULL/NULL is the recorded gap (D5).
  - **The time is the server's**, `now()` inside the writer's transaction, never a client clock. A
    replayed setup does not rewrite it: setup's replay returns the first result (spec § Replay
    contract), so the time is the first tick's.
  - **Why the time is its own column, though it equals the row's `created_at` today:** the statement
    is written only in the membership's own insert, so the two are one instant on every row that has
    one. `created_at` says when the row was made, which for a claimed adult is the operator's bind;
    `age_statement_at` says when the adult agreed, and stays right if a re-tick is ever decided. The
    pair CHECK keeps the time from existing without the version.
  - **No re-tick.** Nothing asks an adult who ticked `'v1'` to tick a later version; if that is ever
    wanted, it is its own decision, and the columns would then keep only the latest tick (the reason a
    table might return).
- **D3 — who writes it: the membership's own insert, at setup and at join; nothing else.**
  - `setupHousehold` (13+ PR 5) writes both columns in the owner's membership insert, in the same
    transaction, and refuses a request whose version is not the current one (zod, a literal).
  - The join writer, when it is built, does the same for the joining adult.
  - **The corrections write NULL:** `household-claim` and `create-household` bind an adult by hand and
    record no statement. The two are not the same gap:
    - `household-claim` binds an adult to an **existing** household. That is the gap spec § Delta 10
      item 4 records, and the notice's second kind of adult ("an adult we add to an existing
      household by hand") already covers it.
    - `create-household` (`packages/db/scripts/corrections/registry.ts`, `CREATE_HOUSEHOLD_NAME`)
      makes a **new** household and binds its owners. Neither kind the notice lists covers them: the
      first is only the maintainer's own household, the second only an existing one.
      **Decided here, pending the maintainer** (§ Open questions): `create-household` is run for no
      household but the maintainer's own, and refuses once the setup tick ships, so a new household
      has exactly one way in: setup, with a tick. The migration PR adds that line to the
      correction's runbook entry; 13+ PR 5 adds the refusal and its test. **Rejected for now:**
      widening the notice's second kind to "an adult we add by hand", which would leave a by-hand
      path to a new household with no statement, for good. If the maintainer picks it, this bullet
      and the notice edit in D5 change; nothing in the migration does.
  - **No database rule forces a statement on a new row.** The database cannot tell setup from a claim,
    and a claimed adult is allowed none. The rule is the writer's, proved by PR 5's tests and a
    mutation patch.
- **D4 — retention: until the household is deleted,** as published by the notice (#1120). Removing a
  member does not clear their statement: it is the record of a promise about athletes they added,
  which outlives their membership. Erasure needs no change: the household's erasure hard-deletes the
  membership row, columns and all.
  - **Two published sentences say what a removed member's row keeps, and must name the statement.**
    The notice's removal sentence (`docs/privacy/notice.md`, "Removing someone hides their membership
    record rather than erasing it, so it keeps their account identifier until the whole household is
    deleted") becomes "…so it keeps their account identifier and their 13+ statement until the whole
    household is deleted", and the runbook's matching line (`docs/runbooks.md`, an adult athlete's
    account deletion: "their `household_members` row … keeps its `clerk_user_id` until the household
    goes") names the statement too. Both change in the same PR as the migration, because that is
    when the row starts to hold it. `docs/privacy/` is the erasure lane's: the migration PR asks the
    desk for the notice edit, or erasure makes it in a PR that merges with it.
- **D5 — the restore: carries no statement; the notice's wording is widened so the restored owner is
  covered.** A restore copies no membership (`RESTORE_PLAN`), and its owner is bound back by hand with
  `household-claim` (runbooks → "The bind"), so after a restore they have none on record. Copying the
  old statement onto the new account would be a value written by hand, which the maintainer ruled out
  for existing households (decided item 12). The notice's second kind of adult now reads "an adult we
  add to an existing household by hand, before the app can do that itself"; a restore's bind stays by
  hand for good, so the migration PR drops "before the app can do that itself" and the inventory row
  names the restore case. This closes the tech-debt row "A restored household's owner has no 13+
  statement on record". _Pending the maintainer (§ Open questions); the plan is built to this
  recommendation until they answer._
  - **The other by-hand binds.** The runbooks bind three more adults with `household-claim`
    ([runbooks](../runbooks.md) → "A tester can't get in", steps 4–6): a second adult in the same
    family, a removed member who is re-added, and an adult who lost their Google account. Once the
    join screen ships, all three come in through a join admission and tick there, so **the restore's
    bind is the only by-hand bind left**, and the only one the notice's widened wording has to cover
    for good.
  - **Two standing documents say the by-hand gap closes with the join screen**, and the migration PR
    amends both to match: spec § Delta 10 item 4 (`docs/specs/beta-1-g1-first-invited-family.md`,
    "That gap closes when the join screen ships") gains a dated note that it closes for every
    by-hand bind but the restore's; `.github/SECURITY.md`'s 13+ bullet (its "decided 2026-12-16, not
    built yet" line, whose "that gap closes with the join screen" has the same exception) says the
    columns exist, have no writer until 13+ PR 5, and names the restore.
- **D6 — erasure graph, export and inventory.**
  - No graph change (D4). No pre-flight change: the columns point at nothing.
  - **Not in the zip.** The zip is an athlete's training log, and no membership column is in it.
  - **In the full copy, the adult's own only.** The notice promises a full copy on request, made by
    hand ([runbooks](../runbooks.md) → "Delete a household", step 1). The copy sent to an adult
    includes **their own** statement: the version id, that version's wording from the const, and the
    time. An owner's household copy carries no other adult's statement; each adult asks for their
    own. The migration PR adds that line to inventory § 6 ("Getting data out") and one sentence to
    the runbook's step 1, both through the desk (the erasure lane's files, as in D4).
  - **Inventory** (`docs/privacy/data-inventory.md`, the erasure lane's file, so the migration PR asks
    the desk for it, as for the notice in D4). Every line that changes, in the migration PR:
    - **§ 1a**, the `household_members` row's personal-columns cell: `age_statement_version` and
      `age_statement_at`, each backticked and **outside any parenthesis**, because
      `packages/db/src/privacy-inventory.test.ts` drops parenthetical asides before it reads the
      columns, and a column named only inside one counts as unlisted.
    - **§ 1a, the same row's `created_at` parenthetical** ("when the account was bound … by a
      maintainer-run correction today; it is not when the adult agreed to anything"): it now points
      at `age_statement_at` for when the adult agreed, and names `setupHousehold` as a writer of the
      row besides the corrections (that half was already missing before this plan).
    - **§ 2** ("Columns that exist and hold nothing"): a no-writer row for both columns, as
      `entries.amended` has, naming 13+ PR 5 as the first writer. PR 5 removes it.
    - **§ 5** ("Deleted does not mean deleted"): the removed member's hidden row keeps its statement
      as well as its `clerk_user_id`, until that household is erased (D4).
    - **§ 8**, the "An adult's 13+ statement" row: from 🚧 not stored to "two columns on
      `household_members`, migration `00NN`, no writer until 13+ PR 5", retention until the household
      is deleted.
    - **The header lines** that say § 8's row is 🚧 not stored and that "13+ PR 3's shape decides
      whether the restore carries it": replaced by this plan's answer (D5).
    - **The in-app notice:** `pnpm privacy:generate` re-renders `apps/web/lib/privacy/notice-content.ts`
      from `notice.md` after D4's edit, committed in the same PR.

## The migration

`00NN_beta1_a13m_age_statement` (`00NN` is the next free number when it merges: `0038` if (e) is
`0037`).

```sql
SET lock_timeout = '2s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
ALTER TABLE "household_members" ADD COLUMN IF NOT EXISTS "age_statement_version" text,
  ADD COLUMN IF NOT EXISTS "age_statement_at" timestamptz;--> statement-breakpoint
-- household_members holds a handful of rows (one per adult), and both columns
-- are NULL on every row, so the validating scan reads rows that cannot fail. A NOT VALID → VALIDATE
-- split across two PRs would buy nothing (0033's argument).
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "household_members"
  ADD CONSTRAINT "household_members_age_statement_version_check"
    CHECK ("age_statement_version" IN ('v1')),
  ADD CONSTRAINT "household_members_age_statement_pair_check"
    CHECK (("age_statement_version" IS NULL) = ("age_statement_at" IS NULL));
```

- **Nullable, no default:** a catalog-only `ADD COLUMN`, no rewrite. Every existing row stays
  NULL/NULL, which is decided item 12's gap, recorded and not filled.
- **No index:** nothing reads by the statement.
- **Locks:** `ACCESS EXCLUSIVE` on `household_members` for the two `ALTER`s, on a handful of rows.
  The membership resolver reads that table on every signed-in request, so a 2s `lock_timeout` makes a
  blocked migration fail and retry rather than queue every sign-in behind it.
- **The `42703` window, and which merge checklist applies.** Drizzle names every column in an
  `INSERT`, so a deploy that reaches Vercel before `migrate.yml` applies makes a membership insert
  fail. Every membership **read** names its columns (`queries/household-membership.ts`; setup's
  checks select `1`), so sign-in is untouched. The inserts are `setupHousehold` and the operator's
  `household-claim` and `create-household`. Today `setupHouseholdAction` (`app/setup-actions.ts`) is
  imported by no page or route, so no request can reach the insert; chunk 2's integration mounts it,
  and that may merge before this migration does. So the migration PR's merge checklist is chosen at
  merge time, by one check: `git grep -ln "setupHouseholdAction" origin/main -- apps/web/app` outside
  `setup-actions*.ts` and tests.
  - **Mounted (any hit):** the promotion gate, as (a), (b) and (e) carry it ([chunk 1
    plan](./beta1-g1-chunk-1-migrations.md) § The queue, decided 2026-12-01): auto-promotion off
    before the merge, promoted after `migrate.yml` and `migrate-preview.yml` are green and M10's
    catalog read matches, then auto-promotion back on.
  - **Not mounted (no hit):** no promotion gate. The checklist is that no correction that binds an
    account (`household-claim`, `create-household`) runs between the merge and `migrate.yml`'s green
    run and M10's read.
- **The rules for every letter apply.** One unapplied migration on `main` at a time; `migrate.yml`
  and `migrate-preview.yml` green; then M10's read-only catalog read on production, recorded on the
  PR: `information_schema.columns` shows both columns (`text` and `timestamp with time zone`,
  nullable, no default), and `pg_constraint` shows both CHECKs with the definitions above. (f) waits
  until that read matches.
- **A failed apply is an incident, not a retry.** `migrate.yml` is re-dispatched by hand once the
  cause is known ([runbooks](../runbooks.md) → "A pending migration wedges prod and the seed with it"); a fault in the shape itself is fixed
  forward by a new migration, never by editing this one.
- **Schema:** the two columns in `householdMembers` (`schema.ts`), with a docblock naming D1–D5, and
  the CHECKs as `check(...)` entries; the version CHECK's name exported as a const for
  `assertCheckCoversConst`. `drizzle-kit generate`, then hand-harden the SQL as above.
- **The const:** `AGE_STATEMENT_VERSIONS` and the wording, in a new `packages/shared/src/age-statement.ts`
  exported through `@mat-plan/shared/values` (the setup screen imports the wording). Not in
  `packages/shared/src/program/**`, which is the contract owner's.

## The writers and readers

- **This PR and the migration PR: none.** The columns ship dark, as (a)'s and (c)'s did.
- **13+ PR 5 (`a13t`):** `setupHousehold`'s input gains the version (`z.literal(CURRENT_AGE_STATEMENT_VERSION)`,
  in the setup schema), and `insertHouseholdMember` takes it and writes `age_statement_at = now()`.
  The screen shows the current version's wording beside the box and sends the version, never the
  text. A call with no tick, or an old version, is refused before any write.
- **The join writer**, when built: the same input and the same insert.
- **Readers:** none planned. The statement is evidence for the operator, read by `psql` if ever
  asked; no DTO, page or export carries it. That claim is a test, not a sentence (below): a later
  `select()` from `householdMembers` or a membership DTO that grows a field would otherwise make the
  statement readable by a household member without the notice's "Who can see it" saying so.

## Test plan

**The migration PR:**

- `db:verify`, the CHECKs: a version outside the const **with a time** (`('v2', now())`) is refused
  by the version CHECK, by name (a row with no time would be refused by the pair CHECK first, since
  Postgres tests CHECKs in name order, and the proof would pass for the wrong reason); a version
  without a time, and a time without a version, are refused by the pair CHECK; NULL/NULL is accepted
  (a claimed adult); `('v1', now())` is accepted; `assertCheckCoversConst` pins the version CHECK to
  `AGE_STATEMENT_VERSIONS`.
- `db:verify`, erasure (`packages/db/scripts/verify/erasure.ts`, where the household fixture plants
  its member): the fixture sets `('v1', now())` on a live membership and on a hidden (soft-deleted)
  one, and asserts both are set before the erasure runs, so the columns ride through the real delete.
  The existing by-id proof that every planted row is gone covers their removal; a second household's
  member, with its own statement, is asserted untouched after. The file is the erasure lane's
  proof: the migration PR asks the desk before editing it.
- **Mutations:** `799` drops the pair CHECK and `1004` drops the version CHECK; `db:verify` goes RED
  on each. Both are this lane's (`760`–`799`, `1000`–`1009`); `772`–`777` and `783`–`788` look free
  on disk but are (e) to (m)'s, and `1000`–`1003` are (c)'s.
- `packages/shared`: a test pins `'v1'`'s wording, so an edit to shipped text fails.
- **The columns ship dark, as a test:** `apps/web/lib/age-statement-is-dark.test.ts`, on the
  `household-synthetic-is-dark.test.ts` pattern (comments stripped, `@/test/source-scan`): nothing
  under `apps/web` or `packages/db/src/queries` names `age_statement_version`, `age_statement_at` or
  their schema keys (`ageStatementVersion`, `ageStatementAt`). 13+ PR 5 narrows it to the one writer (`insertHouseholdMember` and the setup
  schema) rather than deleting it, because the "no reader" claim outlives the first writer.
- Squawk, the forward-only guard, `snapshots:check`, the drift check and `migrate-upgrade` as usual.

**Owed by 13+ PR 5, recorded here so it is not lost:** the setup action's boundary tests (no tick,
an old version, a forged version → refused, no row); the replay keeps the first time, proved with
the first tick's time written by hand older than `now()` before the replay (inside one transaction
`now()` is one instant, so a rewrite would be invisible: `docs/lessons.md`); a mutation that drops
the statement from the insert goes RED.

## Risks / rollback

- **Fix-forward.** The columns are nullable and unread: if the shape is wrong, the next migration
  adds the right one and a later contract drops these (expand→contract).
- **The window:** above. A failed membership insert in it is refused and retried by the operator; no
  row is half-written (one transaction).
- **Wording drift:** the screen could show text that is not `'v1'`'s. The screen reads the wording from
  the same const it sends the version from, and the shared test pins the text.

## Out of scope

- The setup tick and the join screen (13+ PR 5 and the join chunk).
- A tick for households set up before it ships (decided item 12: none).
- A re-tick when the wording changes (D2).
- The statement in the zip (D6); the full copy on request carries an adult's own.
- The notice's other 13+ lines (13+ PR 2, merged as #1120); only D5's one phrase changes here.

## Open questions

Each is asked in the PR's "Needs a decision" comment. The plan is built to every recommendation,
marked _pending the maintainer_ where it stands, so it is complete either way.

- **For the maintainer, D3 (`create-household`):** a household made by the `create-household`
  correction has owners with no statement, and the notice does not cover them. Recommended: run it
  for no household but the maintainer's own, and have it refuse once the setup tick ships. The
  alternative widens the notice instead.
- **For the maintainer, D5:** the restored owner gets no statement, and the notice's wording is
  widened to say so, rather than copying the old statement onto the new account. Recommended; it
  changes no recorded decision.
- **For the maintainer, D5 with PRIV-5 (the other by-hand binds):** once the join screen ships, a
  second adult, a re-added member and a recovered account come in through a join admission and
  tick, so the restore's bind is the only by-hand bind left; the migration PR amends spec § Delta 10
  item 4 and `SECURITY.md`'s 13+ bullet to say so. Recommended. If instead those three stay by hand,
  the notice's wording must cover all four.
- **For the maintainer, D2:** a version id (`'v1'`) rather than a date. The wording's approval date sits
  beside it in the const.

## Review-response log (adversarial panel)

### Round 1 at `60403ec3` (2026-12-17)

Lenses: `db-safety-reviewer` and `privacy-reviewer` on Fable, `correctness-reviewer` on Opus, and one
Codex read on the plan text (the plan's migration writes production). P0 0. P1: 10 raised, 6
distinct after merging duplicates, and all 6 hold. One more is held at P2. P2: 19. NIT: 6. Verdicts
are in the PR's "Verdicts — round 1" comment. The fixes land in the next commit, then a re-check of
the fix only.

| Finding                                            | Verdict              | Response (fix lands next commit)                                                                                      |
| -------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| DB-1 = Codex P1-1 = C1 (setup may be live)         | holds at P1          | Merge-time check: if a route mounts `setupHousehold`, the promotion gate applies; otherwise the no-binding checklist  |
| DB-2 = Codex P1-2 = C2 (queue omits `a13m`)        | holds at P1          | Chunk 1's order line, an `a13m` row, (f) waits on `a13m`; `a13m` follows the rules for every letter (M10, preview)    |
| PRIV-3 = Codex P1-3 = C6 (`create-household`)      | holds at P1          | D3 records it; the maintainer decides between refusing the correction after the tick and widening the notice          |
| Codex P1-5 = C5 = DB-7 (erasure proof)             | holds at P1          | Plant `('v1', now())` on a live and a hidden membership, assert before, by-id proof after, another household survives |
| PRIV-1 (removal keeps the statement)               | holds at P1          | The notice's removal sentence and its runbook line name the statement                                                 |
| PRIV-2 = Codex P2-8 = C8 (inventory lines)         | holds at P1          | D6 names § 1a's cell, § 2's no-writer row, § 5, § 8, the header lines and the `created_at` parenthetical              |
| Codex P1-4 (generated notice)                      | held at P2           | Folded: `pnpm privacy:generate` and `notice-content.ts` in the migration PR's file list                               |
| DB-3 to DB-6, C3, C4, C7, PRIV-6, P2-9, P2-10      | P2, folded           | One line of plan text each                                                                                            |
| PRIV-4, PRIV-5, PRIV-7                             | P2, decided in fix   | To the maintainer (PRIV-5 belongs with D5) or to the tech-debt sheet                                                  |
| DB-8 = PRIV-8 (`age_statement_at` vs `created_at`) | NIT, answered in fix | Say why the time is its own column, or drop it                                                                        |
