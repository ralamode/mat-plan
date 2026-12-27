# Beta 1 — the adult's 13+ statement, recorded (13+ PR 3)

> **Status: approved (#1128, 2026-12-18); the migration is built** as `0037_beta1_a13m_audience_statement`
> (13+ PR 3, bar `a13m`), which implements § The migration and makes the document edits D4–D6 name.
> 13+ PR 5 (the setup tick) is its first writer.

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
  _Amended 2026-12-18 (lane/migrations/a13m):_ (e) is held for the alignment, so `a13m` goes first
  and is `0037`.
- _Roadmap alignment (2026-12-17): advances the 13+ direction (spec § Delta 10); gates `a13t` and,
  through it, the invite week. Checked against `ID-1`: the statement is something an adult says, not
  an age rule, so nothing is allowed or refused by age and keep-open item 5 holds (13+ PR 5 refuses
  a setup with no tick, which is a missing statement, not an age). It sits on the membership, so if
  `ID-1` lets one login hold two memberships (item 3), each membership carries its own statement,
  which is what "everyone I add" means. All six keep-open items are answered in the review-response
  log. Checked against the private roadmap; nothing
  to add here._

## Goal

When an adult sets up a household, or joins one, the database keeps which version of the statement
"I'm 18 or older, and everyone I add will be 13 or older" they ticked, and when. The migration PR
adds the place for it; nothing writes it until 13+ PR 5. Nobody sees a change from this migration.

## Decisions

- **D1 — storage shape: two nullable columns on `household_members`**, `audience_statement_version` and
  `audience_statement_at`, not a table of their own.
  - The statement is per adult per household (spec § Delta 10 item 3), and that is exactly one
    membership row: **one statement per membership row**, not per login. The partial unique index
    allows one live membership per login, but a hidden row keeps its statement, so a login removed
    and later bound again carries a second one beside the first. If `ID-1` relaxes the index, a
    statement per membership is still right, because the promise is about the athletes added to that
    household.
  - **Its lifetime is already the published one.** A removed member's row is soft-deleted and kept
    until the household is erased (inventory § 5); `household_members` is in `HOUSEHOLD_GRAPH`. So
    "until your household is deleted" holds with no new erasure step.
  - _Amended 2026-12-18 (pr/a13m/column-names): the columns were first named `age_statement_version`
    and `age_statement_at`. They are `audience_statement_version` and `audience_statement_at`, with
    every const and CHECK name following, because BETA1-G1 O3's guard
    (`apps/web/test/no-age-fields.test.ts`) refuses any schema name containing the word "age", and
    it keeps no exception for them. The shape decided here is unchanged; only the names are. The
    review-response log below keeps the names the reviewers used._
  - **Rejected: a table of its own** (`audience_statements`, one row per tick). It would be the 24th
    per-household table (`HOUSEHOLD_GRAPH` holds 23): a `HOUSEHOLD_GRAPH` entry, a deletion-runbook step, a pre-flight check and
    a mutation patch, all to keep a history of ticks that nothing asks for. Its one advantage is
    keeping an older tick when an adult ticks a newer wording; see D2 for why that is not needed yet.
- **D2 — the version: a short id from a shared const, pinned by a member CHECK; the time is the
  database's `now()` at the write.** _Decided 2026-12-17 (pr/1128/answers)._
  - `AUDIENCE_STATEMENT_VERSIONS` in `packages/shared` (an `as const` list, first member `'v1'`), with
    each version's exact wording and its approval date beside it and the current version named. The
    wording of a version that has shipped is never edited: a new wording is a new version. A test
    pins `'v1'`'s text.
  - **Rejected: the approval date as the id.** Two wordings approved on one day would collide, and a
    date in the row reads as a time the adult acted.
  - `audience_statement_version` carries `CHECK (audience_statement_version IN ('v1'))`, and `db:verify` pins
    that CHECK to the const with `assertCheckCoversConst`, as (e) does for `STARTER_SLUGS` (AGENTS.md:
    every enum's members are one list). A new wording costs one migration that widens the CHECK (two deploys, below); the
    lawyer's amendment is expected once, and a reviewed migration is a fair price for a change to
    what adults are told they agreed to.
  - **A new wording is two deploys**, because `assertCheckCoversConst` makes the list and the
    CHECK one PR, and a build that sends `'v2'` before production's CHECK allows it fails every
    setup with a thrown `23514`. First: `'v2'` joins `AUDIENCE_STATEMENT_VERSIONS` and the CHECK (drop and
    re-add in one file, the same ignore and reason), the current version unchanged; seen applied.
    Second: the current version moves and the screen shows the new wording. So the const exports two
    values, the list the CHECK is pinned to and `CURRENT_AUDIENCE_STATEMENT_VERSION`.
  - **A pair CHECK:** both columns NULL, or both set. NULL/NULL is the recorded gap (D5).
  - **The time is the server's**, `now()` inside the writer's transaction, never a client clock. A
    replayed setup does not rewrite it: setup's replay returns the first result (spec § Replay
    contract), so the time is the first tick's.
  - **Why the time is its own column, though it equals the row's `created_at` today:** the statement
    is written only in the membership's own insert, so the two are one instant on every row that has
    one. `created_at` says when the row was made, which for a claimed adult is the operator's bind;
    `audience_statement_at` says when the adult agreed, and stays right if a re-tick is ever decided. The
    pair CHECK keeps the time from existing without the version.
  - **No re-tick.** Nothing asks an adult who ticked `'v1'` to tick a later version; if that is ever
    wanted, it is its own decision, and the columns would then keep only the latest tick (the reason a
    table might return).
- **D3 — who writes it: the membership's own insert, at setup and at join; nothing else.**
  - `setupHousehold` (13+ PR 5) writes both columns in the owner's membership insert, in the same
    transaction, and refuses a request whose version is not the current one (zod over the list,
    then the writer: § The writers and readers).
  - The join writer, when it is built, does the same for the joining adult.
  - **The corrections write NULL:** `household-claim` and `create-household` bind an adult by hand and
    record no statement. The two are not the same gap:
    - `household-claim` binds an adult to an **existing** household. That is the gap spec § Delta 10
      item 4 records, and the notice's second kind of adult ("an adult we add to an existing
      household by hand") already covers it.
    - `create-household` (`packages/db/scripts/corrections/registry.ts`, `CREATE_HOUSEHOLD_NAME`)
      makes a **new** household and binds its owners. Neither kind the notice lists covers them: the
      first is only the maintainer's own household, the second only an existing one.
      **Decided 2026-12-17 (pr/1128/answers):** `create-household` is run for no
      household but the maintainer's own, and refuses once the setup tick ships, so a new household
      has exactly one way in: setup, with a tick. The migration PR adds that line to the
      correction's runbook entry; 13+ PR 5 adds the refusal and its test. **Rejected for now:**
      widening the notice's second kind to "an adult we add by hand", which would leave a by-hand
      path to a new household with no statement, for good.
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
  for existing households (spec § Delta 10 item 4). The notice's second kind of adult now reads "an adult we
  add to an existing household by hand, before the app can do that itself"; a restore's bind stays by
  hand for good, so the migration PR drops "before the app can do that itself" and the inventory row
  names the restore case. This closes the tech-debt row "A restored household's owner has no 13+
  statement on record". _Decided 2026-12-17 (pr/1128/answers), with the other by-hand binds below._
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
    - **§ 1a**, the `household_members` row's personal-columns cell: `audience_statement_version` and
      `audience_statement_at`, each backticked and **outside any parenthesis**, because
      `packages/db/src/privacy-inventory.test.ts` drops parenthetical asides before it reads the
      columns, and a column named only inside one counts as unlisted.
    - **§ 1a, the same row's `created_at` parenthetical** ("when the account was bound … by a
      maintainer-run correction today; it is not when the adult agreed to anything"): it now points
      at `audience_statement_at` for when the adult agreed, and names `setupHousehold` as a writer of the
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

`0037_beta1_a13m_audience_statement` (the next free number; (e) is held, so `a13m` goes first).

```sql
SET lock_timeout = '2s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
ALTER TABLE "household_members" ADD COLUMN "audience_statement_version" text,
  ADD COLUMN "audience_statement_at" timestamptz;--> statement-breakpoint
-- household_members holds a handful of rows (one per adult), and both columns
-- are NULL on every row, so the validating scan reads rows that cannot fail. A NOT VALID → VALIDATE
-- split across two PRs would buy nothing (0033's argument).
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "household_members"
  ADD CONSTRAINT "household_members_audience_statement_version_check"
    CHECK ("audience_statement_version" IN ('v1')),
  ADD CONSTRAINT "household_members_audience_statement_pair_check"
    CHECK (("audience_statement_version" IS NULL) = ("audience_statement_at" IS NULL));
```

- **The shape, not `generate`'s text:** the block above is written by hand to show the shape. The
  committed file is what `generate` emits (lower-case, the CHECKs qualified by table, `timestamp with
time zone`), hardened only: the header, the two `SET`s, the two `ADD COLUMN`s merged into one
  `ALTER`, and the two `ADD CONSTRAINT`s merged into one under one ignore with its reason. **No `IF NOT EXISTS`:** a column already
  there with another type or default would pass silently and void the "every value is NULL"
  argument. The file is not re-runnable by design: one transaction, all or nothing, under the
  journal.
- **Nullable, no default:** a catalog-only `ADD COLUMN`, no rewrite. Every existing row stays
  NULL/NULL, which is spec § Delta 10 item 4's gap, recorded and not filled.
- **No index:** nothing reads by the statement.
- **Locks:** `ACCESS EXCLUSIVE` on `household_members` for the two `ALTER`s, on a handful of rows.
  The locks are held to the commit of drizzle's one transaction. The membership resolver reads that
  table on every signed-in request, so a 2s `lock_timeout` makes a blocked migration fail (`55P03`)
  and stay pending rather than queue every sign-in behind it; it is re-dispatched, and nothing else
  merges meanwhile (below). The migration PR records `count(*)` of `household_members` on production
  and on preview.
- **The `42703` window, and which merge checklist applies.** Drizzle names every column in an
  `INSERT`, so a deploy that reaches Vercel before `migrate.yml` applies makes a membership insert
  fail. Every **deployed** membership read names its columns (`queries/household-membership.ts`;
  setup's checks select `1`), so sign-in is untouched. Some `db:verify` fixtures use a bare
  `.select()`, which expands to every schema column; they run only against a database migrated in
  the same run, so they are not in the window. The inserts are `setupHousehold` and the operator's
  `household-claim` and `create-household`. Today `setupHouseholdAction` (`app/setup-actions.ts`) is
  imported by no page or route, so no request can reach the insert; chunk 2's integration mounts it,
  and that may merge before this migration does. So the migration PR's merge checklist is chosen at
  merge time, by one check: the import-pins guard's `SETUP_ACTIONS` rule
  (`apps/web/test/program-imports.test.ts`, CI-enforced) on `origin/main`, which walks every import
  form, where a text search would miss a namespace import or a sibling file.
  - **Mounted (the rule names any importer):** the promotion gate, as (a), (b) and (e) carry it
    ([chunk 1 plan](./beta1-g1-chunk-1-migrations.md) § The queue, decided 2026-12-01): auto-promotion off
    before the merge, promoted after `migrate.yml` and `migrate-preview.yml` are green and M10's
    catalog read matches, then auto-promotion back on.
  - **Not mounted (the rule still reads `may: () => false`):** no promotion gate. The checklist is
    that no correction that binds an account (`household-claim`, `create-household`) runs between the merge and `migrate.yml`'s green
    run and M10's read.
- **Merge outside logging hours**, as chunk 1's letters that lock a table a live read uses do: the
  resolver reads `household_members` on every signed-in request, and a lock wait past 2s fails the
  migration (it stays pending), not the sign-in.
- **The rules for every letter apply.** One unapplied migration on `main` at a time; `migrate.yml`
  and `migrate-preview.yml` green; then M10's read-only catalog read on production, recorded on the
  PR: `information_schema.columns` shows both columns (`text` and `timestamp with time zone`,
  nullable, no default), and `pg_constraint` shows both CHECKs by name, `contype = 'c'` and
  `convalidated` (Postgres reprints a CHECK's text, so the text is not matched). (f) waits until
  that read matches.
- **A failed apply is an incident, not a retry.** `migrate.yml` is re-dispatched by hand once the
  cause is known ([runbooks](../runbooks.md) → "A pending migration wedges prod and the seed with it"); a fault in the shape itself is fixed
  forward by a new migration, never by editing this one.
- **Schema:** the two columns in `householdMembers` (`schema.ts`), with a docblock naming D1–D5, and
  the CHECKs as `check(...)` entries; the version CHECK's name exported as a const for
  `assertCheckCoversConst`. `drizzle-kit generate`, then hand-harden the SQL as above.
- **The const:** `AUDIENCE_STATEMENT_VERSIONS` and the wording, in a new `packages/shared/src/audience-statement.ts`
  zod-free, re-exported by `@mat-plan/shared/values` (the setup screen imports the wording) and by
  the package's `index.ts`, as `values.ts`'s header requires. Not in `packages/shared/src/program/**`,
  which is the contract owner's; but 13+ PR 5's schema change lands in `setupHouseholdSchema`
  (`packages/shared/src/program/writes.ts`), so PR 5 is a question for the desk to sequence.

## The writers and readers

- **This PR and the migration PR: none.** The columns ship dark, as (a)'s and (c)'s did.
- **13+ PR 5 (`a13t`):** `setupHousehold`'s input gains the version, a `z.enum` over
  `AUDIENCE_STATEMENT_VERSIONS` in the setup schema, so a forged string is refused at the edge. A version
  that is listed but not current is refused in the writer, **after** the replay answer and before any
  write, with its own refusal word: a client that sent `'v1'`, lost the response and retries after
  `'v2'` becomes current gets the first answer (spec § Replay contract), not `invalid`.
  `insertHouseholdMember` takes a **required** `statement: { version } | { byHand: true }`, so every
  caller names its case at compile time and a correction's NULL is a visible choice; it writes
  `audience_statement_at = now()`. The screen shows the current version's wording beside the box and
  sends the version, never the text. A call with no tick is refused before any write.
- **Owed proofs as `it.todo`, not prose:** PR 5's cases and the join writer's case are `it.todo`
  lines in an owned `packages/db/src/writers/setup/owed.test.ts`, each deleted by the PR that proves
  it (the `packages/shared/src/program/owed.test.ts` pattern).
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
  `AUDIENCE_STATEMENT_VERSIONS`; `columnCatalogShape` pins `audience_statement_version` as nullable `text`
  and `audience_statement_at` as nullable `timestamp with time zone`, neither with a default, so the
  applied types are tied back to `schema.ts`.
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
- **The columns ship dark, as a test:** `apps/web/lib/audience-statement-is-dark.test.ts`, on the
  `household-synthetic-is-dark.test.ts` pattern (comments stripped, `@/test/source-scan`): nothing
  under `apps/web` or `packages/db/src/queries` names `audience_statement_version`, `audience_statement_at` or
  their schema keys (`audienceStatementVersion`, `audienceStatementAt`). 13+ PR 5 narrows it to the one writer (`insertHouseholdMember` and the setup
  schema) rather than deleting it, because the "no reader" claim outlives the first writer.
- Squawk, the forward-only guard, `snapshots:check`, the drift check and `migrate-upgrade` as usual.

**Owed by 13+ PR 5, recorded here so it is not lost:** the setup action's boundary tests (no tick,
an old version, a forged version → refused, no row); a replay carrying the previous version after a
bump → the first answer, no write; the replay keeps the first time, proved with
the first tick's time written by hand older than `now()` before the replay (inside one transaction
`now()` is one instant, so a rewrite would be invisible: `docs/lessons.md`); a mutation that drops
the statement from the insert goes RED. These are `it.todo` lines in
`packages/db/src/writers/setup/owed.test.ts`. **And its document edits**, listed under the
inventory's re-review trigger 3: § 2's no-writer row goes and § 8's row says written; the notice's
"until it is there, nobody can set up or join a household in the app" and the inventory's matching
header line change; § 1a's `created_at` parenthetical and § 4 are re-read; the dark test is narrowed
to the one writer; and the trigger on which `create-household` refuses is named.

## Risks / rollback

- **Fix-forward.** The columns are nullable and unread: if the shape is wrong, the next migration
  adds the right one and a later contract drops these (expand→contract).
- **The window:** above. A failed membership insert in it is refused and retried by the operator; no
  row is half-written (one transaction).
- **Wording drift:** the screen could show text that is not `'v1'`'s. The screen reads the wording from
  the same const it sends the version from, and the shared test pins the text.

## Out of scope

- The setup tick and the join screen (13+ PR 5 and the join chunk).
- A tick for households set up before it ships (spec § Delta 10 item 4: none).
- A re-tick when the wording changes (D2).
- The statement in the zip (D6); the full copy on request carries an adult's own.
- The notice's other 13+ lines (13+ PR 2, merged as #1120). The migration PR changes only the
  sentences D4–D6 name: the two on what a hidden membership keeps, D5's phrase and the restore
  paragraph's line, the full copy's line, the date, a "What changed" entry and a re-review line.

## Open questions

None. The four asked in the PR's "Needs a decision" comment (D2, D3, D5, and D5 with PRIV-5) were
each answered as recommended _(maintainer, 2026-12-17; pr/1128/answers)_.

## Review-response log (adversarial panel)

### Round 1 at `60403ec3` (2026-12-17)

Lenses: `db-safety-reviewer` and `privacy-reviewer` on Fable, `correctness-reviewer` on Opus, and one
Codex read on the plan text (the plan's migration writes production). P0 0. P1: 10 raised, 6
distinct after merging duplicates, and all 6 hold. One more is held at P2. P2: 19. NIT: 6. Verdicts
are in the PR's "Verdicts — round 1" comment. Each P1 is fixed in its own commit; the P2s and NITs
folded into the plan follow, then a re-check of the fixes only.

| Finding                                            | Verdict              | Response (fix commit)                                                                              |
| -------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------- |
| DB-1 = Codex P1-1 = C1 (setup may be live)         | holds at P1          | `45c364c6`: the merge checklist is chosen at merge time by grepping for a route that mounts setup  |
| DB-2 = Codex P1-2 = C2 (queue omits `a13m`)        | holds at P1          | `ea41caee`: chunk 1's order line, an `a13m` row, (f) waits on `a13m`; the rules for every letter   |
| PRIV-3 = Codex P1-3 = C6 (`create-household`)      | holds at P1          | `d2a541ac`, then `88f852a7`: D3 built to the recommendation, decided 2026-12-17                    |
| Codex P1-5 = C5 = DB-7 (erasure proof)             | holds at P1          | `2053ed9c`: a statement on a live and a hidden membership, by-id proof, another household survives |
| PRIV-1 (removal keeps the statement)               | holds at P1          | `3bb08896`: the notice's removal sentence and its runbook line name the statement                  |
| PRIV-2 = Codex P2-8 = C8 (inventory lines)         | holds at P1          | `aef2a0dd`: D6 lists every inventory line                                                          |
| Codex P1-4 (generated notice)                      | held at P2           | Folded in `aef2a0dd`: `pnpm privacy:generate` and `notice-content.ts` in the migration PR          |
| DB-4 (mutation numbers)                            | P2, folded           | Folded in `ea41caee`: `799` and `1004`, and the numbers that only look free                        |
| PRIV-4 (full copy), PRIV-7 (dark-column test)      | P2, folded           | `88f852a7`: D6's full-copy line; the source-scan test in the migration PR                          |
| PRIV-5 (the other by-hand binds)                   | P2, folded           | `88f852a7`: D5 names them; the spec and `SECURITY.md` are amended; decided 2026-12-17              |
| DB-3, DB-5, DB-6, C3, C4, C7, C8, P2-9, P2-10      | P2 or NIT, folded    | The folded-P2 commit after `88f852a7`, one plan line each                                          |
| PRIV-6 (`ID-1`'s six items)                        | P2, folded           | The folded-P2 commit: "refused by age", and the six answered below                                 |
| DB-8 = PRIV-8 (`age_statement_at` vs `created_at`) | NIT, answered in fix | `88f852a7`: D2 says why the time is its own column                                                 |

The remaining P2s and NITs not folded here go to the Beta 1 tech-debt tracker, named in the shipit.

**`ID-1`'s six keep-open items** (`docs/plan.md`, `ID-1`; an auth-table change answers all six):

1. **The principal is a login, never a profile.** Holds. The statement sits on a membership, which
   is a login's; it is never joined to particular athletes, and no column records who added one.
2. **Every access decision goes through `getHouseholdScope()`.** Holds. No access decision reads the
   columns; they ship dark, as a test.
3. **Two memberships is a Beta 0 invariant, not the model.** Holds. One statement per membership
   row, so a login with two memberships carries two.
4. **Nothing pins an athlete to a household.** Holds, with two later questions recorded, not
   solved: an athlete who leaves with their history leaves the adult's statement behind, and an
   adult login with no membership (an athlete who claims their profile and leaves) has no row to
   hold one. Both are additive later; the second is the one real case for the rejected table.
5. **No age-based permission logic.** Holds. Nothing is allowed or refused by age; 13+ PR 5 refuses
   a setup with no statement, which is not an age.
6. **Roles stay a shared const plus a CHECK.** Holds, and the version follows the same pattern: a
   shared const pinned by a CHECK.

### Round 2 at `21cdcba6` (2026-12-17): the fixes only

`db-safety-reviewer` and `privacy-reviewer` on Fable re-checked their own P1s; `correctness-reviewer`
on Opus, which wrote none of the fixes, re-checked Codex's. P0 0 · P1 0: all six round-1 P1s are
closed. New: P2 10 (one raised by two lenses, so 9 distinct), NIT 3 (one raised by two lenses).

| Finding                                                         | Verdict     | Response                                                                    |
| --------------------------------------------------------------- | ----------- | --------------------------------------------------------------------------- |
| db N-1 = correctness N1 (the mount check is a text search)      | P2, folded  | The check is now the import-pins guard's `SETUP_ACTIONS` rule, CI-enforced  |
| db N-3 (M10 matches a CHECK's text, which Postgres reprints)    | P2, folded  | M10 matches name, `contype` and `convalidated`                              |
| correctness N3 (the Goal sentence kept half of its old text)    | P2, folded  | The stray words are gone                                                    |
| db N-5 = correctness N4 (`a13m`'s row waits on its own M10)     | NIT, folded | Dropped from the row; (f)'s "seen applied" carries it                       |
| correctness N2 (a no-tick setup retried across PR 5)            | P2, filed   | Tech-debt: "A setup sent with no tick and retried across 13+ PR 5's deploy" |
| privacy N1 (two more notice lines) + round-1 also-found         | P2, filed   | Tech-debt: "The 13+ statement plan's notice edits leave out a sentence"     |
| privacy N3 (re-review trigger 3) + round-1 also-found           | P2, filed   | Tech-debt: "13+ PR 5's document debts are not recorded"                     |
| privacy N2 (`DEL-1` and a leaving adult's statement)            | P2, filed   | Tech-debt: "Keeping an adult's 13+ statement after they leave"              |
| privacy N4 (D3's alternative and the refusal's trigger)         | P2, filed   | Tech-debt: "The create-household correction's refusal does not say…"        |
| db N-2 (chunk 1's `2s` and deploy-window lists)                 | P2, filed   | Tech-debt: "Chunk 1's two-second and deploy-window lists"                   |
| db N-4 (SQL label) + round-1 C7 (`:active`) + the `plan.md` row | NIT, filed  | Tech-debt: "Three small leftovers in the 13+ statement plan"                |

The four folded points are one line of plan text each and need no re-check. The full reports are kept
on the board.
