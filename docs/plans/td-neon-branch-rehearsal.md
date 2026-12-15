# Tech debt — rehearse a migration against data before it reaches production

> Debt row: [tech-debt.md](../tech-debt.md) → "The Neon-branch migration apply is the last unwired CI
> gate" (audit 2026-09-23). No `plan.md` row: a tech-debt payoff. Implementation branches, when
> claimed: `chore/td-migrate-upgrade-ci` (PR 1) and `db/td-migration-rehearsal` (PR 2).

> **Status: v4, reviewed (2026-12-12).** Plan only. v2 answered round 1's three P0s and eleven
> P1s; v3 answered round 2's four P1s; round 3 left none, and v4 makes its one-line P2 fixes
> (review-response log at the end). Implementation is a later claim, after this plan merges.
> **PR 1 built (2026-12-13):** branch `chore/td-migrate-upgrade-ci`. PR 2 is not claimed.

_Roadmap alignment (2026-12-12): checked against the private roadmap; nothing to add here. Gates
nothing on Beta 1's chart. Its trigger has fired: chunk 1's migrations
([plan](./beta1-g1-chunk-1-migrations.md)) are the first data-shaped ones (a backfill in (b), a NOT
NULL in (f)), and that plan rehearses them by hand (M8). This plan does not change chunk 1's steps;
it generalizes M8 for the migrations after it. OPS-1's rule (never a branch of production that CI or
a preview can reach) binds every option below._

## Goal

A migration's first execution against **existing rows** is production's `migrate.yml`. Every gate
before merge applies the migrations to an empty database:

- `db:verify` migrates a fresh PGlite from `0000` (`packages/db/scripts/verify.ts:193`,
  `verify/pglite.ts` `migratePglite`), then writes its fixtures.
- CI's `e2e` job migrates an empty `postgres:17` service from `0000`, then seeds
  (`.github/workflows/ci.yml:606-609`).
- `migrate-preview.yml` applies to the preview project on the **same** push to `main` as
  `migrate.yml`, in parallel, so it is not a rehearsal either: both run after merge.

So a migration that is valid SQL, passes Squawk and every proof, and still fails on rows that exist
(a `NOT NULL` added to a populated table, a `UNIQUE` or `CHECK` the existing data violates, a
backfill that hits an unexpected row) is first seen by production. Production is never partly
migrated (drizzle's `migrate()` runs every pending file in one transaction; AGENTS.md → Database
GOTCHA), but `main` then holds a migration that cannot apply. That is an **incident, not a
fix-forward**: a later migration cannot repair an earlier one that never applied, so the queue
freezes until a recovery PR the board and the maintainer approve
([chunk 1 plan](./beta1-g1-chunk-1-migrations.md), "A migration that can't apply is an incident").

The debt row proposed a per-PR Neon branch of production. OPS-1 ruled that shape out
([runbooks.md](../runbooks.md) → "Never a Neon branch of production"), and the row says to re-scope
it before building. This plan is that re-scope. It splits the gap in two, because the two halves have
different costs:

1. **Shape against existing rows** (the failure is a constraint or a statement, not a size). Free,
   automatic, and needs no credential: apply the base's migrations, write data with the base's seed,
   then apply the PR's migrations on top, in CI.
2. **Size and timing against production's real rows** (how long a lock is held, how many rows a
   backfill touches). This needs production's data and cannot leave Neon. It stays a maintainer step,
   as M8 and CAT-3 A2-ii did it, written once in the runbook, run from `main`'s code with the PR's
   migrations as data, behind a guard that names the child branch positively.

## Acceptance

From the debt row: _"a PR job that cuts a Neon branch from `main` and applies the migration against
it"_, re-scoped (OPS-1, 2026-10-07): it _"must branch the `mat-plan-preview` project or use an
anonymized snapshot"_. This plan replaces the per-PR Neon branch with the two halves above; the
"Alternatives" section says why.

Done when:

- **PR 1.** On a pull request whose scopes set `run_upgrade`, a CI job applies the base's migrations,
  seeds the base's reference data and fixtures, then applies the head's migrations and runs the
  head's production seed (no fixtures) against the same database. It goes red when the head's
  migration fails on the base's rows, and when the number of applied journal rows differs from the
  head journal's entry count.
- **PR 1.** A self-test proves the job can fail for the right reason: a probe migration that is
  green from zero (migrate + fixture seed) is red on the upgrade path, with SQLSTATE `23502` on the
  probe column, after the base steps passed.
- **PR 1.** A pull request that sets no `run_upgrade`, and every push to `main`, skips the job's
  work at step level and reports success (as `e2e` does), so the job could later be required without
  stalling.
- **PR 2.** The runbook has one section, "Rehearse a migration on a child branch of production":
  when it is owed (by effect, below), the read-only pre-check that comes first, the steps, what may
  be recorded and where, the branch's record and lifetime, and its exclusion with erasure and restore
  sittings. Chunk 1's M8 and CAT-3 A2-ii are cited as its two earlier instances.
- **PR 2.** `pnpm --filter @mat-plan/db db:rehearse --migrations <dir> --expect <tag>` runs from a
  checkout of `origin/main`, applies exactly the named pending migration to a child branch (production's endpoint refused by
  its label, the pin proven current at the sitting), **rolls back by default**, and prints the tag, the statement count, the time from the
  first migration statement to the rollback or commit, and the longest statement (ordinal and ms).
  It refuses production in every form the reviews named (below), and prints no value read from the
  database or from an error.
- **PR 2.** AGENTS.md's "The Neon-branch apply … is NOT wired" line and the debt row are rewritten to
  say what is wired (PR 1's job) and what stays manual (the timed rehearsal), so nothing cites an
  unwired gate.

## The two halves

### Half 1 — the upgrade apply in CI (PR 1)

Production's sequence on every merge is: migrations already applied up to the base, rows written by
earlier code, then `db:migrate` applies the new files, then `db:seed` runs. The job reproduces that
sequence on CI's throwaway Postgres:

```mermaid
flowchart LR
  A[base checkout<br/>git worktree at the resolved base] --> B[base db:migrate<br/>0000…base]
  B --> C[base db:seed<br/>SEED_FIXTURES=1]
  C --> D[head db:migrate<br/>only the new files]
  D --> E[head db:seed<br/>no fixtures, as migrate.yml]
  E --> F[assert journal rows<br/>= head entries]
  F --> G{green?}
```

- **Why the base's seed, not the head's.** The head's seed writes the head's columns, which the
  base's schema does not have yet. The base's code wrote the rows production holds, so it is the
  right writer.
- **Why fixtures.** Production's seed writes reference data only (OPS-2 PR 1). Without the fixtures,
  every household table is empty and the job proves nothing a fresh migrate does not. The fixtures are
  the seed household and its four athletes, `LEGACY_PROGRAM_FIXTURE` and `seedProgramFixtures`'
  programs (`packages/db/src/seed.ts:141-150`). Which tables they leave empty is PR 1's first finding
  to record (a `count(*)` per table after the base seed, in the job log; fixture rows are invented,
  never shaped from a production row). The fixture flag is refused for a URL that is not local or the
  preview (`assertFixturesTargetAllowed`, `seed.ts:179-181`, called from `resolveSeedOptions`,
  `:194-201`), and this job's URL is `localhost`.
- **Why the head's seed without fixtures.** That is what `migrate.yml` runs after `db:migrate`, so it
  proves the seed also succeeds over existing rows (the class `CAT-3`'s shadow guard was written
  for). Optional, if cheap: re-run the base's fixture seed after the head migrate, for the window
  where the deployed base code still writes against the head's schema.
- **Base SHA.** The job's own "Resolve PR base" step (`steps.base.outputs.sha`, from
  `.github/scripts/resolve-pr-base.sh`), as `e2e` and the scopes step do: `HEAD^1` of the merge ref
  CI checked out. Not `github.event.pull_request.base.sha`, which goes stale when `main` moves (#388)
  and would charge `main`'s newer migrations to this PR. On a stacked PR it is the parent branch,
  which is the state that PR lands on.
- **A push to `main`.** There is no base (`resolve-pr-base.sh` prints nothing), so every work step
  skips with a notice, which also keeps a push from saving this job's cache into `main`'s scope.
- **The journal assert.** After the head migrate, `count(*)` of `drizzle.__drizzle_migrations`
  equals the head `_journal.json`'s `entries.length` ([lessons.md](../lessons.md): drizzle skips a
  file whose `when` is not newer than the last applied, silently).
- **A notice, not a gate.** When an added `.sql` matches a class in Half 2's "Owed when" list, the
  job prints a GitHub notice naming the class, so the migration's PR is reminded that a rehearsal or
  its pre-check is owed.
- **What it does not prove.** Row counts (the fixtures are tens of rows), lock duration, and data
  shapes the fixtures never write. Half 2 covers the first two; the third is why fixtures should grow
  with each table a migration constrains, which is stated as a rule for the migration's own PR, not
  built here.

### Half 2 — the timed rehearsal on a child branch of production (PR 2)

When a migration's risk is size or time, only production's rows answer it. The repo has done this
twice by hand: CAT-3 A2-ii's seed on a child branch ([runbooks.md](../runbooks.md) → "Hand-run a seed
only from a freshly fetched `origin/main`") and chunk 1's M8 ([plan](./beta1-g1-chunk-1-migrations.md)
→ M8). Each plan wrote its own steps. PR 2 writes them once.

- **Who:** the maintainer only. No lane holds a production credential, and a child branch carries the
  same rows as production.
- **Owed when, by effect.** A migration whose statements **read, rewrite, validate or index existing
  rows of a populated table**. The named classes: a backfill, `UPDATE` or `DELETE`; a
  `VALIDATE CONSTRAINT`; a `UNIQUE`, `CHECK`, `FK` or `EXCLUDE` added without `NOT VALID` to a
  populated table; `CREATE [UNIQUE] INDEX` on an existing table; `SET NOT NULL` without a validated
  `CHECK`; `ALTER COLUMN … TYPE`; a volatile or `GENERATED … STORED` default on an existing table; a
  seed-input change that meets household rows (A2-ii's case). **Exempt, a closed list:** a new
  table; a nullable column with no default or a constant one, **with no inline constraint**
  (`REFERENCES`, `CHECK` or `UNIQUE` scans or indexes every row); an index on a table created in the
  same migration; a constraint added `NOT VALID` (its `VALIDATE` is owed instead); a reference-data
  insert `ON CONFLICT DO NOTHING` **into a table that holds no household rows** (`movements` holds
  both, so it is owed). Anything not on either list is owed, and a statement that matches both lists
  is owed.
- **Necessity: the read-only pre-check first.** A copy of every family's data is cut only when the
  answer needs lock time under the real distribution. The migration's plan first answers what it can
  with a read-only count on production (the negated predicate, as chunk 1's M3, M5–M7 do). If that
  count settles it (zero rows violate; the backfill touches a known small number), no branch is cut,
  and the PR says so. **How the pre-check runs:** its query text is written in the migration's
  reviewed plan, as chunk 1 writes M9 and M10's; it returns one ungrouped count; it runs in a
  `READ ONLY` transaction under the same one-shell rule as the rehearsal (below); the PR records the
  number only. With three households a small filtered count can describe one family, so any
  follow-up query that returns rows stays on the operator's terminal and is never pasted.
- **Where the code comes from.** A fresh checkout of `origin/main`, installed from `main`'s lockfile.
  The PR's head is never installed or run while a string is set: its migrations come in **as
  data**, `git archive <sha> -- packages/db/migrations | tar -x -C <dir>`, at the SHA its db-safety
  review read, and the runbook checks that SHA equals the PR's `headRefOid` before the archive. That
  match is the primary control. **The statement scan is defence in depth on top of it:** a small
  tokenizer that knows string literals, quoted identifiers and dollar quotes drops comments (so a
  `'--'` inside a literal is not one), then a pending file is refused outright if a statement starts
  with `DO`, `BEGIN`, `COMMIT`, `END`, `ROLLBACK`, `SAVEPOINT`, `COPY`, `CREATE [OR REPLACE] FUNCTION`
  or `PROCEDURE`, `CREATE SERVER`, `CREATE FOREIGN` or `CREATE EXTENSION`, or if a token anywhere is
  `EXECUTE`, `LANGUAGE`, `dblink…` or `lo_import`/`lo_export`. Matched on token boundaries, so
  `ON CONFLICT DO NOTHING` and an identifier containing `lo_` pass. The transaction-control words are
  there because a migration's own `COMMIT;` would end drizzle's transaction early and turn the
  default rollback into a no-op. A migration that needs one of
  them (chunk 1's extension, M2) is not rehearsed by the script: its own plan says how it is
  rehearsed, or that it is not.
- **The credentials.** One sitting, one shell, as the erasure runbook's step 2: two strings, each
  read once with `read -rs`, passed inline, never `export`ed, `unset` at the end and on any stop.
  The child's direct string is the one `db:rehearse` connects to. Production's direct string is read
  only to prove the pin is current and to name the endpoint to refuse (check 4 below); the script
  parses it, keeps only its host's digest and endpoint label, and deletes the variable from
  `process.env` before it connects to the child; a sentinel test proves production's password
  appears in neither stdout nor stderr. Both strings, and the pre-check's count, live on the
  maintainer's own terminal, never in an agent session (runbooks.md, "operator's own terminal"): a
  credential or a count in a transcript leaves for a processor. That is the cost of check 4: on every
  sitting the process holds a credential valid for production, which the password reset alone would
  have avoided. A child branch opens with production's role passwords, so the
  role's password is reset on the branch before connecting (OPS-3 SEC8, accepted), or production's
  is rotated after; if Neon does not allow the reset, the step says rotate, and the PR records which
  was done.
- **The branch.** Always a new branch, from production at now, never an existing branch and never a
  restore branch. Not while an erasure sitting, a restore sitting or a merge freeze is open: the
  erasure's step 4 requires no compute branch but production's (runbooks.md → "Delete a household",
  step 2), and the restore's precondition requires no deletion sitting open. Before it is cut, the
  previous migration is seen applied on production (chunk 1's M10 check), so the pending set is
  exactly the PR's. **Its record is the migration's PR, not the deletion ledger**: the ledger's
  entries each name one deletion target and its reader refuses an entry without one
  (`restore/ledger.ts`), so a rehearsal entry there would break the next restore. At creation the
  operator posts a PR comment, "rehearsal branch cut <date time>, to be deleted today", with no
  branch name, host or id; after deletion, a second comment with the deleted date. Deleting the
  branch and posting that comment are the sitting's last step **whatever the outcome**: a failed
  rehearsal, a refusal after the cut, or a PR later closed or superseded owes them the same, and the
  PR does not merge without the second. Its lifetime is the sitting, with the 7-day cap of "Cut a Neon RESTORE
  branch" as the outer limit only. Neon's own branch expiry is set to the same day if the console
  offers it (⚠️ unverified; OPS-3 open unknown (c)).
- **What is recorded, and where:** in the PR, the tag, the reviewed SHA, the statement count, the
  time and the longest statement, and the counts the migration's plan names: whole-table totals and
  rows affected only, never grouped, per-household, minimum, maximum or dated. Never a row, a name or
  a connection string.
- **What the time means.** The span from the first migration statement to the rollback or commit,
  measured after a connect and `SELECT 1`, so cold start and drizzle's three pre-`BEGIN` statements
  (`drizzle-orm` `pg-core/dialect.js:54-58`) are outside it. It is **uncontended hold time at the
  rehearsed row count**: a branch has no concurrent writers, so it shows no lock wait and no queued
  writers. The pass criterion is M8's unless the migration's plan sets one: at most 2 s, and the
  longest statement well under `statement_timeout`. Work done at commit (a deferred constraint) is
  neither timed nor rehearsed by default; no migration declares one today. The rehearsal is re-run if the pre-merge count
  exceeds the rehearsed count by more than half, or the SQL changes after it (chunk 1 plan, M8).
- **The guard.** `db:rehearse` accepts a target only when every check passes, each with fixed text
  and no host echoed:
  1. none of `RESTORE_REFUSED_ENV` is set (`pg`'s fallbacks and `PGSSLMODE`;
     `packages/db/scripts/restore/run.ts:64`);
  2. on the child's string, `pinnedHostIssue(url) === PIN_REFUSAL` exactly (the pin's shape rules
     passed: only `sslmode` `require`/`verify-full` and `channel_binding`, each once and unescaped;
     port 5432; no `endpoint=` password; and the host is not the pinned one), and
     `isEndpointHost(url)`. Not `sourceUrlIssue(url) === null`, which is also `null` for production's
     own host (`restore/run.ts:124-125`);
  3. the child's endpoint label (`endpointLabelOf`) has no `-pooler` suffix, and its host, lower-cased
     with a trailing dot and a `-pooler` label suffix stripped, does not digest to
     `PRODUCTION_DB_HOST_SHA256` (`productionHostDigest`);
  4. **the pin is current, and the child is not production's endpoint:** production's string gives
     `productionPinLine(...) === 'production pin: yes'` (`erasure-gates.ts:187`) and its host is not
     `REHEARSAL_DB_HOST` (which the pin also answers yes, `erasure-gates.ts:78`), so a stale or
     rotated pin refuses the sitting; and the child's endpoint label, `-pooler` stripped, differs
     from production's, the restore gate's same-endpoint compare (`restoreGateIssue`,
     `restore/run.ts`). Neon routes by that label, so a second host form for production's endpoint
     (another region suffix) is refused too;
  5. after connecting, `current_database()` equals the URL's database name, and it is not the
     preview's (`isPreviewTarget`).
- **How it applies, rolls back and times.** Through drizzle's own `migrate()` on the `origin/main`
  path `migrate.yml` uses, with a drizzle `Logger` on a drizzle instance `applyMigrations` builds itself
  (`drizzle(pool, { casing: 'snake_case', logger })`; `createDb` in `src/client.ts` takes no options
  and stays unchanged). `migrate()` has no
  hook and always commits its own transaction (`pg-core/dialect.js:60`; `node-postgres/session.js`
  `transaction`, `begin` … `commit`), and wrapping it in an outer transaction does not help (on a pool,
  drizzle checks out another client for its own `begin` … `commit`). But `logQuery` runs before
  every statement it sends, `commit` included (`session.js`, `execute`). So the Logger records each
  statement's start (deltas give statement times, the `commit` or `rollback` start ends the span),
  and, **by default, throws a sentinel when the statement text is exactly `commit`** (drizzle's own
  final one; never a substring match, and the Logger never throws on the `rollback` that follows): that throw lands inside drizzle's
  `try`, which sends `rollback` and rethrows; `db:rehearse` recognises the sentinel and reports a
  rolled-back success. `--commit` disables the sentinel, for a plan that names a post-apply check;
  the branch is deleted after either way.
- **`--expect <tag>`.** The pending set, the journal entries whose `when` is greater than the
  greatest applied `created_at` (drizzle's rule, `dialect.js:56-62`), must be exactly the one named
  tag, or it refuses before `BEGIN`. That catches zero files (the wrong checkout, an older `when`, a
  branch cut after production applied it) and two (`main` holding an unapplied migration, such as a
  NOT VALID and its VALIDATE together).
- **The printer.** On failure it prints SQLSTATE and the catalog identifiers (`schema`, `table`,
  `column`, `constraint`) and the statement ordinal, never the `message`, `detail`, `where`, `hint`
  or query: those quote values (22P02, 22003, 22007/22008, a formatted `RAISE`, and `detail`'s
  `Key (…)=(…)`). It reuses the quiet printer that the migrate-log row's PR adds to `migrate.ts`
  (below), and wraps everything through `pool.end()`.

**One related fix that is not in this plan.** A failed production migration prints Postgres's
`detail` into `migrate.yml`'s public log today: `migrate.ts` has no error handling. That is the
Tech-Debt row "A failed production migration prints the failing row into the public migrate log",
which the board gave its own small gated PR, owned by the migrations lane, to merge before the next
migration and **before this plan's PR 2**. PR 2 reuses its printer and does not start until it has
merged.

## File-by-file changes

### PR 1 — `chore/td-migrate-upgrade-ci`

| File                                                   | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/changed-scopes.mjs`                   | **EDIT.** A new flag, `run_upgrade`, from the predicate `run_mutations` already uses minus its patch-paths arm: a file under `MUTATION_TRIGGERS` (`packages/db/`, `packages/shared/`, the lockfile and manifests, `changed-scopes.mjs:71-79`) or a workflow or script change. One predicate, not a second glob list. `ALL_RUN` gains it, and the header's "four flags" becomes five.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `.github/scripts/scopes-step.sh`                       | **EDIT.** `all()` writes `run_upgrade=true` too. CI runs the **base's** `changed-scopes.mjs` (`scopes-step.sh:5`), so on PR 1's own run the flag is missing, and the job runs because its guard tests `!= 'false'`, not because the flag is set. That polarity is stated in the job's comment.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `.github/scripts/changed-scopes.test.sh`               | **EDIT.** Cases: a migration-only PR sets it; a docs-only PR does not; an `apps/web`-only PR does not; a catalog-data-only PR does; a workflow change does; a push (no base) is fail-safe.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `.github/workflows/ci.yml`                             | **EDIT.** A new job, `migrate-upgrade`, beside `e2e`: `postgres:17` service (copy `e2e`'s), `permissions: contents: read`, no secret, the same three pinned setup actions, checkout with `fetch-depth: 0` and `persist-credentials: false`. Steps: resolve the base (`resolve-pr-base.sh`); scope guard (step-level skip, never a job-level `if:`, as `e2e`), which also skips on an empty base; `git worktree add "$RUNNER_TEMP/base" "$BASE"`; install there with the base's `packageManager` pnpm (`--frozen-lockfile`); base `db:migrate`, then `SEED_FIXTURES=1 db:seed` on its own line; head `db:migrate`, then `db:seed` on its own line; the journal-count assert; the class notice. Not a required check.                                                                                                                                                                               |
| `apps/web/test/seed-fixtures-is-contained.test.ts`     | **EDIT.** The bare `db:seed` in `ci.yml` fails `:99-105` today (only `migrate.yml` may seed without the flag). A named exemption for the `migrate-upgrade` job: its database is a CI service the app never reads. The test still fails a bare seed anywhere else in `ci.yml`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `packages/db/src/seed.ts`                              | **EDIT.** Comment only: `:149-151`'s list of runners that set the flag gains `ci.yml`'s `migrate-upgrade` job.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `docs/features/movement-catalog.md`                    | **EDIT.** The line on which runners seed fixtures (`:31`) names the new job.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `.github/scripts/upgrade-selftest.sh`                  | **NEW.** The proof that the job fails for the right reason. In a scratch copy: add `probe text` to `profiles` in `schema.ts` with `.notNull().$defaultFn(() => 'x')`, so the app writes it and the fresh path stays green; generate its migration with the journal `when` set to the **head** journal's maximum plus one, so drizzle never skips it on a PR that adds its own migration. Its base is the job's resolved PR base, the same as the job's. Then (a) from zero: migrate + `SEED_FIXTURES=1` seed, assert green; (b) upgrade: base migrate + fixture seed, assert green, then head migrate, assert it fails with SQLSTATE `23502` naming `probe`. Run by the job after its own green pass, against a fresh database name. It sets the fixture flag inside a script, so the containment test's glob (workflows only) is extended to name it. Needs a Postgres, so not in `guards:test`. |
| `AGENTS.md`                                            | **EDIT.** "Local hooks vs CI merge-gates": one line in the CI checks list for `migrate-upgrade`, and the "Neon-branch apply … NOT wired" warning narrowed to the timed half.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `docs/tech-debt.md`                                    | **EDIT.** The row's table gains a "✅ shape half wired (PR 1)" line; the timed half stays open until PR 2.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `docs/changelog/<date>-chore-td-migrate-upgrade-ci.md` | **NEW.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

About 150 lines of workflow and script, plus tests. CI and hooks row in "Review by risk": a plan is
owed (this one), and the diff gets `correctness-reviewer` and `security-reviewer` (a job is added to
a workflow: its permissions and actions are new lines, even though they copy `e2e`'s).

### PR 2 — `db/td-migration-rehearsal`

Starts only after the migrate-log row's PR has merged (its printer is reused).

| File                                                 | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/migrate.ts`                     | **EDIT.** Extract `applyMigrations(url, { migrationsFolder, logger? })`: the pool and drizzle's `migrate()` exactly as `migrate.ts` runs them, on a drizzle instance it builds with `createDb`'s options plus the optional `Logger` (`src/client.ts` is not edited). `migrate.ts` calls it with none, so its behaviour is unchanged. If the migrate-log PR has already moved this code, the extraction follows its shape.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `packages/db/scripts/restore/run.ts`                 | **EDIT.** Export `sourceUrlIssue` (today module-private), unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `packages/db/scripts/rehearse.ts`                    | **NEW.** Arguments `--migrations <dir>`, `--expect <tag>`, `--commit`. Reads the child's and production's strings from inline variables only, and connects only to the child. The five guard checks; the statement scan over the pending files; connect + `SELECT 1`; the `--expect` check before `BEGIN`; `applyMigrations` with the timing Logger, which throws the rollback sentinel at `commit` unless `--commit`; print tag, statement count, span and longest statement. Every failure through the quiet printer; exit 1. `EXPECTED_DB_ENV=production` is passed so `assertMigrationTarget` agrees with the branch's database name.                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `packages/db/scripts/rehearse.test.ts`               | **NEW.** The guard, as pure functions: one refusal per fail-open form the reviews found, each refused: production's direct host; its `-pooler` host; a trailing dot; no `sslmode`; `sslmode=prefer`; another port; an extra or repeated parameter; `options=endpoint=…`; an `endpoint=` password; an empty host; each `RESTORE_REFUSED_ENV` variable set; production's string answering `production pin: no` (a stale pin); `REHEARSAL_DB_HOST` in the production slot; the two strings swapped; a child whose label, `-pooler` stripped, equals production's under another host suffix; a preview database; `current_database()` differing. Then `--expect` with zero and with two pending files; each scanned keyword, including `DO $$ … EXECUTE …`, a keyword split by a comment, a `'--'` inside a literal followed by `DO`, and a migration's own `COMMIT;`; `ON CONFLICT DO NOTHING` and an identifier containing `lo_` accepted; a sentinel value in an error's `message` and `detail`, and a sentinel password in production's string, appearing in neither stdout nor stderr. |
| `.github/workflows/ci.yml`                           | **EDIT.** One step in PR 1's `migrate-upgrade` job, after the self-test, proves the apply against a real Postgres (the job's service, never Neon): `applyMigrations` with the rehearsal Logger on a fresh database; after a default run the `__drizzle_migrations` count is unchanged and the probe's object is absent; after `--commit` both are present; the span and per-statement lines print. The guard is not on this path (it refuses `localhost`); its tests are the pure ones above. A mocked `migrate` cannot fail on the commit-versus-rollback question, so it is not the proof.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `packages/db/package.json`                           | **EDIT.** `"db:rehearse": "tsx scripts/rehearse.ts"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `docs/runbooks.md`                                   | **EDIT.** New section "Rehearse a migration on a child branch of production": owed-when (by effect, the exempt list, owed wins); the read-only pre-check first and its rules; preconditions (no erasure or restore sitting or freeze open, previous migration applied); steps (fresh `origin/main` checkout and install; check the reviewed SHA equals the PR's `headRefOid`; `git archive` that SHA's migrations; Neon console: new branch from production at now; the PR comment that records the cut; reset the role's password on the branch or plan the rotation; one shell, `read -rs` for both strings; `db:rehearse`; record in the PR; delete the branch; `unset`; the PR comment with the deleted date; rotate if owed). M8 and A2-ii linked as its earlier instances.                                                                                                                                                                                                                                                                                                        |
| `docs/privacy/data-inventory.md`                     | **EDIT.** §8 gains a row: "A child branch of production for a migration rehearsal": a whole-database copy with compute, for one sitting, recorded by two comments on the migration's PR (cut, deleted; the deletion owed whatever the outcome, a closed PR included), with the 7-day cap as the outer limit, its password reset or production's rotated, deleted in the sitting. A2-ii's and M8's branches are named as its earlier instances.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `docs/privacy/notice.md`                             | **Re-read, recorded in the PR.** The notice describes copies as backups for recovery; PR 2 says whether a minutes-long rehearsal copy inside production's project changes that sentence, and edits it if it does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `.github/PULL_REQUEST_TEMPLATE.md`                   | **EDIT.** The Database section gains one line: "Rehearsal: not owed (exempt class) / settled by the read-only pre-check (count) / rehearsed (tag, SHA, span, longest statement, branch deleted on)".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `AGENTS.md`                                          | **EDIT.** The narrowed warning now points at the runbook section; Database / migration PR rules gain one line: a migration owed a rehearsal records it, or its pre-check, before merge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `docs/tech-debt.md`                                  | **EDIT.** The row closes, pointing at both PRs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `docs/roadmap.md`                                    | **EDIT.** The "Neon-branch migration apply is still not wired" bullet is removed or rewritten to the manual half.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `docs/changelog/<date>-db-td-migration-rehearsal.md` | **NEW.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

PR 2 adds a script that runs DDL against a copy of production and handles its credential, so its
diff gets `db-safety-reviewer`, `privacy-reviewer` and `security-reviewer`, plus the external read.
`correctness-reviewer` is the lens dropped by the cap of three, named here and in its PR. It is gated
for the maintainer's double-check (a migration-path change).

### This PR (the plan)

`docs/plans/td-neon-branch-rehearsal.md` (NEW), `docs/tech-debt.md` (the row points here),
`docs/changelog/2026-12-12-docs-td-neon-branch-rehearsal-plan.md` (NEW). The roadmap does not move:
its bullet stays true until PR 1.

## Alternatives considered and rejected

| Option                                                                               | Why not                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A per-PR Neon branch of **production** (the debt row's original fix)                 | OPS-1: a copy of every family's data in a database CI can reach, for every PR, created by automation holding a Neon API key that can create and delete branches of production. The rehearsal value does not justify a standing copy of minors' health data outside production's access boundary.                                                                                                                                                                                                                     |
| A per-PR Neon branch of **the preview project**                                      | Its data is the same seed and fixtures this plan's PR 1 writes locally, plus whatever reviewers typed. It adds a Neon API key in repo secrets (an account key unless one is deliberately scoped to the project, which is unverified here), a create/delete step that can leak branches on a cancelled run, and per-branch cost, for a rehearsal no more production-shaped than PR 1's. The one thing it adds is Neon's own Postgres (extensions, roles), which chunk 1's M2 already checks by hand where it matters. |
| An anonymized snapshot of production, restored in CI                                 | An anonymization pipeline over minors' health data, its own review, and a re-identification risk in a three-family dataset where shape alone can identify. Out of all proportion at this scale.                                                                                                                                                                                                                                                                                                                      |
| Fold the upgrade apply into the `e2e` job (build e2e's database by the upgrade path) | Saves a job, but the smoke would then run against the upgrade path only, the base worktree's install would be added to every e2e run, and an upgrade failure would read as a smoke failure. A separate job, skipped on most PRs, keeps the signal clean.                                                                                                                                                                                                                                                             |
| Do it in `db:verify` (PGlite)                                                        | `db:verify` would need the base's seed, i.e. a second checkout with its own dependencies, inside a local gate. CI already has the Postgres and the base SHA.                                                                                                                                                                                                                                                                                                                                                         |
| Automate the timed rehearsal too (a dispatchable workflow on a child branch)         | Production's migrator string already sits in an environment secret (`migrate.yml`); what automation would add is a key that creates and deletes branches of production, and a runner that holds a whole copy. For an action the maintainer runs a few times a year, that is the wrong trade. Revisit if the trigger fires more than monthly.                                                                                                                                                                         |
| A runbook step alone, no script                                                      | The one mistake that turns a rehearsal into an unreviewed production apply is a pasted string, and round 1 showed that the obvious check (the pin, negated) lets production through in a dozen forms. A tested guard with a positive identification is the part a checklist cannot give.                                                                                                                                                                                                                             |

## Test plan

- **PR 1:** `changed-scopes.test.sh` for the flag; the self-test above (green from zero, red on the
  upgrade path with `23502` on `probe`, base steps asserted green first); the job itself on PR 1's own
  run (it touches workflows, so the job runs end to end against PR 1's base); the containment test's
  exemption. CI only, per DX-18: the job needs a base worktree and a Postgres.
- **PR 2:** `rehearse.test.ts` as its file row lists. No run against Neon in CI. The PR's author
  records one real rehearsal only if a migration owed one is waiting; otherwise the first use is the
  next such migration's PR, and that PR is the evidence.

## Risks / rollback

- **The base worktree's install fails or drifts** (a lockfile changed by the PR). The base installs
  from its own lockfile, with its own `packageManager` pnpm, so it is the state `main` built with. If
  the pnpm store misses, the job is slower, not wrong. Rollback: the job is not required; remove it.
- **A fixture write the base's seed does on a table the PR drops or renames.** Expand–contract keeps
  the base's tables alive across the PR, so this is a migration that breaks the rules, which the job
  should flag.
- **False green:** a migration that fails only on a shape the fixtures never write. Stated as the
  limit; the class notice and the PR template line point the author at the rehearsal or its
  pre-check.
- **The rehearsal pointed at production.** Five checks, of which check 4 proves at every sitting
  that the pin is current (production's string answers `production pin: yes`) and refuses
  production's endpoint by its label in any host form; the default is a rollback; and the PR's code
  never runs while a string is set. A stale pin refuses the sitting instead of passing it. Residual:
  production's string is in the shell for the sitting (parsed, never connected to), under the same
  rule as the erasure's.
- **A copy of production left behind.** The PR comment at creation, the same-day deletion, the PR
  not merging without the deleted-date comment, and the exclusion with erasure and restore sittings
  (whose own steps check for a compute branch).
- **The branch's credential.** Reset on the branch or production's rotated after; never exported.
  ⚠️ _Unverified:_ whether Neon lets a branch's role password be reset independently (OPS-3 open
  unknown (d)); the runbook falls back to rotation.

## Out-of-scope / deferred

- Production-sized fixtures (a generator for thousands of rows). The timed rehearsal answers size.
- Making `migrate-upgrade` a required check. It soaks first, as `e2e` did.
- Any change to chunk 1's M-steps. That plan is merged and its migrations are in flight.
- Neon's Postgres version and extension parity in CI. M2 covers the one extension in use.
- Rehearsing the seed on the branch (a guarded `--seed`). The rehearsal times the migration; the
  seed over existing rows is PR 1's job.
- The migrate-log redaction: its own PR (above).

## Open questions

1. **Who builds PR 1 and PR 2?** Decided by the board when this plan merges, not now.

## Review-response log (adversarial panel)

Lenses: the change is CI (PR 1) and a script that applies migrations to a copy of production (PR 2).
Round 1 ran four: `correctness-reviewer` (Opus), `security-reviewer` (Opus, added by the board
because the plan names a workflow permission and a token), `db-safety-reviewer` (Fable) and
`privacy-reviewer` (Fable). Four exceeds AGENTS.md's cap of three; the deviation was recorded in the
author's verdicts on the PR. No external read (a plan). Totals: P0 3 · P1 11 (security's counted P0 2
· P1 4; the four P0s from the guard are one defect).

Ids: C = correctness, S = security, D = db-safety, P = privacy.

| Id                            | Sev | Finding                                                                                                                  | Verdict | Where v2 answers it                                                                                                     |
| ----------------------------- | --- | ------------------------------------------------------------------------------------------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| C-P0-1 · S-B1 · D-P0-1 · P-B1 | P0  | The guard negates `productionPinned`, so production's pooled host, missing `sslmode`, a set `NODE_OPTIONS` and more pass | holds   | Half 2 → "The guard", checks 1–5; `rehearse.test.ts` one case per form; roll back by default                            |
| S-B2                          | P0  | The rehearsal runs the PR head's code and install while holding a string to a copy of production                         | holds   | Half 2 → "Where the code comes from": fresh `origin/main`, migrations as data at the reviewed SHA, forbidden statements |
| S-S1 · D-P2-7                 | P1  | "An empty pin fails closed" is false; a stale pin fails open                                                             | holds   | Sentence dropped; v3's check 4 proves the pin current at each sitting (round 2)                                         |
| C-P1-1 · S-S3                 | P1  | Wrong base SHA (`pull_request.base.sha` goes stale)                                                                      | holds   | Half 1 → "Base SHA": `steps.base.outputs.sha`                                                                           |
| C-P1-2 · S-S3                 | P1  | A push to `main` has no base, so the worktree step fails                                                                 | holds   | Half 1 → "A push to `main`": skip at step level with a notice                                                           |
| C-P1-3                        | P1  | A bare `db:seed` in `ci.yml` fails `seed-fixtures-is-contained.test.ts`                                                  | holds   | PR 1 rows: the test's named exemption, `seed.ts:149-151`, `movement-catalog.md:31`                                      |
| C-P1-4                        | P1  | The self-test probe is already caught by existing gates, and can pass for the wrong reason                               | holds   | `upgrade-selftest.sh`: `$defaultFn` in `schema.ts`, `when` = base max + 1, `23502` on `probe`                           |
| S-S2 · P-S2 · C-P2-4          | P1  | "SQLSTATE and message" prints a value into a public PR                                                                   | holds   | Half 2 → "The printer": SQLSTATE + catalog identifiers + ordinal; sentinel test                                         |
| D-P1-2                        | P1  | Success after applying zero files, or two                                                                                | holds   | `--expect <tag>`; M10 precondition; PR 1's journal-count assert (C-P2-2)                                                |
| D-P1-3                        | P1  | The time is not the named span, has no criterion, and its limits are unstated                                            | holds   | Half 2 → "What the time means"                                                                                          |
| D-P1-4 · P-S6                 | P1  | The trigger list misses classes; a whole copy is the default where a read-only count answers                             | holds   | Half 2 → "Owed when, by effect" and "Necessity"; PR 1's class notice                                                    |
| D-P1-5 · P-S5                 | P1  | The 7-day cap is the wrong bound; nothing records the branch; no exclusion with erasure or restore                       | holds   | Half 2 → "The branch"                                                                                                   |
| P-S3                          | P1  | The child opens with production's passwords; no one-shell rule                                                           | holds   | Half 2 → "The credential"                                                                                               |
| S-S4                          | P1  | The lens choice omitted security                                                                                         | holds   | Security ran on this plan; PR 1 and PR 2 lens lists include it                                                          |
| P-S4                          | P1  | PR 2 creates a standing kind of copy; inventory and notice missing                                                       | holds   | PR 2 rows: `data-inventory.md` §8, `notice.md` re-read                                                                  |
| C-P2-1                        | P2  | `scopes-step.sh` `all()` and the "four flags" header missing; flag polarity unstated                                     | fixed   | PR 1 rows                                                                                                               |
| C-P2-2                        | P2  | Assert the journal row count                                                                                             | fixed   | Half 1 → "The journal assert"                                                                                           |
| C-P2-3 · D-P2-7 · P-N8        | P2  | Wrong `seed.ts` cites; "fix-forward" contradicts chunk 1's incident rule                                                 | fixed   | Half 1 "Why fixtures"; Goal                                                                                             |
| D-P2-6                        | P2  | `migrate.ts` exports nothing; say the seed is not rehearsed                                                              | fixed   | PR 2's `migrate.ts` row (`applyMigrations`); Out-of-scope                                                               |
| S-N1                          | P2  | `fetch-depth: 0`, `persist-credentials: false`                                                                           | fixed   | PR 1's `ci.yml` row                                                                                                     |
| S-N2                          | P2  | Neon-token wording                                                                                                       | fixed   | Alternatives, rows 1, 2 and 6                                                                                           |
| P-N7                          | P2  | Counts in a public PR: totals and rows affected only                                                                     | fixed   | Half 2 → "What is recorded"                                                                                             |
| D (also)                      | P2  | Re-run the base fixture seed after the head migrate                                                                      | fixed   | Half 1, optional                                                                                                        |
| S · P (outside the diff)      | —   | A failed production migration prints the failing row into `migrate.yml`'s public log                                     | filed   | Its own gated PR (migrations lane), ahead of PR 2; PR 2 reuses its printer                                              |

### Round 2 — fix-only re-checks of v2 (d6dcad21)

Each lens that raised a P0 or P1 re-read only the v2 diff (effort medium). No P0 open. Four P1
defects (five findings; S-R2-1 and C-R2-N1 are one), all hold; the P2s are one-line fixes, all made.

| Id                | Sev | Finding                                                                                                                                     | Verdict | Where v3 answers it                                                                                                              |
| ----------------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| S-R2-1 · C-R2-N1  | P1  | The typed endpoint id has no source independent of the pasted string, so a stale pin still passes; check 3 compares the host, not the label | holds   | Check 4 rewritten: production's string proves the pin current at each sitting; label compare; typed id dropped                   |
| S-R2-2            | P1  | The forbidden-statement scan is a substring list, bypassed by `DO`/`EXECUTE`, comments, functions, `CREATE SERVER`                          | holds   | "Where the code comes from": SHA = `headRefOid` is the primary control; scan normalised and widened, called defence in depth     |
| D-R2-N1 · C-R2-N3 | P1  | Rollback by default and per-statement timing cannot go through `migrate()` as written; a mocked test cannot tell                            | holds   | "How it applies, rolls back and times": a drizzle `Logger`, sentinel at `commit`; PR 2's `ci.yml` row proves it on real Postgres |
| P-R2-1            | P1  | The deletion ledger cannot hold a rehearsal entry (one `target:` per entry; the reader refuses one without); restore precondition miscited  | holds   | "The branch": the record is two PR comments; cite corrected; §8 row reworded                                                     |
| S-R2-P2 · D-R2-N2 | P2  | Check 2 as `sourceUrlIssue(url) === null` also passes production's own host                                                                 | fixed   | Check 2: `pinnedHostIssue(url) === PIN_REFUSAL` and `isEndpointHost`                                                             |
| P (nit)           | P2  | "No other parameter" omits `channel_binding`                                                                                                | fixed   | Check 2                                                                                                                          |
| C-R2-N2           | P2  | The self-test's `when` = base max + 1 is skipped on a PR that adds its own migration                                                        | fixed   | `upgrade-selftest.sh` row: head max + 1, base named                                                                              |
| D-R2-N3           | P2  | The exempt list overlaps the owed list (inline constraints; `movements`)                                                                    | fixed   | "Owed when": two qualifiers; owed wins                                                                                           |
| P-R2-2            | P2  | The read-only pre-check has no output or handling rule                                                                                      | fixed   | "Necessity": query in the plan, one ungrouped count, `READ ONLY`, number only                                                    |

### Round 3 — fix-only re-checks of v3 (43fd3556)

All four round-2 P1s closed on every lens; **P0 0 · P1 0**. The new P2s are one-sentence fixes,
made in v4 without a further re-check (AGENTS.md → "P2s are filed, not fixed, unless the fix is a
one-line change"):

| Id               | Sev | Finding                                                                                                         | Verdict | Where v4 answers it                                                        |
| ---------------- | --- | --------------------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------- |
| S-R3-A · C-R3-a  | P2  | `REHEARSAL_DB_HOST` in the production slot answers `production pin: yes` and switches the label compare off     | fixed   | Check 4; `rehearse.test.ts`                                                |
| S-R3-B           | P2  | The scan's comment stripper must know literals and dollar quotes; `DO` and `lo_` must match on token boundaries | fixed   | "Where the code comes from"; `rehearse.test.ts`                            |
| C-R3-b · D-R3-1  | P2  | `createDb` takes no Logger, and `src/client.ts` is not in the file table                                        | fixed   | `applyMigrations` builds its own instance; `client.ts` untouched           |
| D-R3-2 · C (nit) | P2  | A migration's own `COMMIT;` defeats the rollback; the sentinel's match rule is unstated                         | fixed   | The scan refuses transaction control; the sentinel fires on exact `commit` |
| D (nits)         | P2  | Commit-time work is outside the span; the outer-transaction reason is wrong for a pool                          | fixed   | "What the time means"; "How it applies"                                    |
| P-R3-1           | P2  | A failed rehearsal or a closed PR has no merge event to force the branch's deletion                             | fixed   | "The branch"; the §8 row                                                   |
| P-R3-2           | P2  | Production's credential now enters the process; keep only the label, drop it from the env, terminal only        | fixed   | "The credentials"; the sentinel test                                       |
