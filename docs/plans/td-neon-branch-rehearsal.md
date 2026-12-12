# Tech debt — rehearse a migration against data before it reaches production

> Debt row: [tech-debt.md](../tech-debt.md) → "The Neon-branch migration apply is the last unwired CI
> gate" (audit 2026-09-23). No `plan.md` row: a tech-debt payoff. Implementation branches, when
> claimed: `chore/td-migrate-upgrade-ci` (PR 1) and `docs/td-migration-rehearsal-runbook` (PR 2).

> **Status: v1, in review (2026-12-12).** Plan only. Implementation is a later claim, after this plan
> merges.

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
GOTCHA), but `main` then holds a migration that cannot apply, `migrate.yml` stays red on every push
until a fix-forward PR, and reference data stops reaching production meanwhile.

The debt row proposed a per-PR Neon branch of production. OPS-1 ruled that shape out
([runbooks.md](../runbooks.md) → "Never a Neon branch of production"), and the row says to re-scope
it before building. This plan is that re-scope. It splits the gap in two, because the two halves have
different costs:

1. **Shape against existing rows** (the failure is a constraint or a statement, not a size). Free,
   automatic, and needs no credential: apply `main`'s migrations, write data with `main`'s seed, then
   apply the PR's migrations on top, in CI.
2. **Size and timing against production's real rows** (how long a lock is held, how many rows a
   backfill touches). This needs production's data and cannot leave Neon. It stays a maintainer step,
   as M8 and CAT-3 A2-ii already did it, written once in the runbook with a guard against the one
   mistake that would make it a production write.

## Acceptance

From the debt row: _"a PR job that cuts a Neon branch from `main` and applies the migration against
it"_, re-scoped (OPS-1, 2026-10-07): it _"must branch the `mat-plan-preview` project or use an
anonymized snapshot"_. This plan replaces the per-PR Neon branch with the two halves above; the
"Alternatives" section says why.

Done when:

- **PR 1.** A PR that adds a migration file, or changes the seed's inputs, runs a CI job that applies
  the base's migrations, seeds the base's reference data and fixtures, then applies the head's
  migrations and runs the head's production seed (no fixtures) against the same database. It goes red
  when the head's migration fails on the base's rows. A mutation-style self-test proves it: a
  migration that adds a `NOT NULL` column with no default to a table the fixtures populate passes
  `db:verify` and `e2e`, and fails this job.
- **PR 1.** A PR that changes neither skips the job's work and reports success (step-level skip, as
  `e2e` does), so the job could later be required without stalling.
- **PR 2.** The runbook has one section, "Rehearse a migration on a child branch of production",
  with its trigger list, steps, what may be recorded and where, and the 7-day cap; chunk 1's M8 and
  CAT-3 A2-ii's rehearsal are cited as its two earlier instances.
- **PR 2.** `pnpm --filter @mat-plan/db db:rehearse` applies the pending migrations to a target and
  prints the elapsed time. It refuses production's pinned host, a local host and a preview database,
  and prints no row data.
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
  A[base checkout<br/>git worktree at BASE_SHA] --> B[base db:migrate<br/>0000…base]
  B --> C[base db:seed<br/>SEED_FIXTURES=1]
  C --> D[head db:migrate<br/>only the new files]
  D --> E[head db:seed<br/>no fixtures, as migrate.yml]
  E --> F{green?}
```

- **Why the base's seed, not the head's.** The head's seed writes the head's columns, which the
  base's schema does not have yet. The base's code wrote the rows production holds, so it is the
  right writer.
- **Why fixtures.** Production's seed writes reference data only (OPS-2 PR 1). Without the fixtures,
  every household table is empty and the job proves nothing a fresh migrate does not. The fixtures are
  the legacy program household and `seedProgramFixtures`' programs (`packages/db/src/seed.ts:141-150`),
  with their athletes, assignments and workouts. Which tables they leave empty is PR 1's first
  finding to record (a `count(*)` per table after the base seed, in the job log). The fixture flag is refused for a non-local URL
  (`packages/db/src/seed.ts:152-161`), and this job's URL is `localhost`.
- **Why the head's seed without fixtures.** That is what `migrate.yml` runs after `db:migrate`, so it
  proves the seed also succeeds over existing rows (the class `CAT-3`'s shadow guard was written
  for).
- **Base SHA.** `github.event.pull_request.base.sha`, the same one `changed-scopes.mjs` diffs
  against (`decide()`, `.github/scripts/changed-scopes.mjs`). On a stacked PR it is the parent
  branch, which is the state that PR lands on.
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
- **Where the data stays:** inside the production Neon project, on a branch deleted in the same
  sitting. It never reaches CI, a preview, a laptop file or a log. This is why it is consistent with
  OPS-1: the copy has production's access boundary and a lifetime of minutes, under the runbook's
  existing 7-day cap on any branch of production.
- **The trigger** (the migration's PR says which applies, in the template's Database section): a
  backfill or `UPDATE` over an existing table; a `VALIDATE CONSTRAINT`; a new `UNIQUE`, `CHECK` or
  `FK` on a populated table; any statement the plan says holds `ACCESS EXCLUSIVE` across a scan. A
  migration that only adds a nullable column, a table or an index on a new table needs none.
- **What is recorded, and where:** the elapsed time and the counts the migration's plan names, in the
  PR. Never a row, a name or the branch's connection string.
- **The guard, `db:rehearse`:** a thin script over the existing `migrate.ts`, so the rehearsal applies
  exactly what `migrate.yml` would. It refuses the target when `productionPinned(url)` is true
  (`packages/db/scripts/corrections/erasure-gates.ts:200`, CX2's pinned host). A child branch has its
  own endpoint host, which is why it passes every other gate and fails only the pin
  ([runbooks.md](../runbooks.md) → the restore branch's "Never attach compute" bullet). It also
  refuses a local host (nothing to rehearse) and a database whose name contains `preview` (the wrong
  project). It prints the elapsed time from the first statement to the commit, and nothing read from
  the database.

## File-by-file changes

### PR 1 — `chore/td-migrate-upgrade-ci`

| File                                                   | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/changed-scopes.mjs`                   | **EDIT.** A new flag, `run_upgrade`, from the predicate `run_mutations` already uses minus its patch-paths arm: a file under `MUTATION_TRIGGERS` (`packages/db/`, `packages/shared/`, the lockfile and manifests, `changed-scopes.mjs:71-79`) or a workflow or script change. One predicate, not a second glob list. `ALL_RUN` gains it.                                                                                                                                                                                                                            |
| `.github/scripts/changed-scopes.test.sh`               | **EDIT.** Cases: a migration-only PR sets it; a docs-only PR does not; a workflow change does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `.github/workflows/ci.yml`                             | **EDIT.** A new job, `migrate-upgrade`, beside `e2e`: `postgres:17` service (copy `e2e`'s), `permissions: contents: read`, no secret, the same three pinned setup actions. Steps: scope guard (step-level skip, never a job-level `if:`, as `e2e`); `git worktree add "$RUNNER_TEMP/base" "$BASE_SHA"`; install there (`--frozen-lockfile`; the pnpm store is shared, so most of it is cached); base `db:migrate` and `SEED_FIXTURES=1 db:seed` from the base worktree; head `db:migrate` and `db:seed`. `fetch-depth` must reach `BASE_SHA`. Not a required check. |
| `.github/scripts/upgrade-selftest.sh`                  | **NEW.** The proof that the job can fail: in a scratch copy, adds a migration `ALTER TABLE profiles ADD COLUMN probe text NOT NULL` with its journal entry, runs the base-then-head sequence against the job's database, and asserts it exits non-zero; then asserts the same migration passes a from-zero migrate (the gap this job closes). Run by the job after its own green pass, against a fresh database name; it needs a Postgres, so it is not in `guards:test`.                                                                                           |
| `AGENTS.md`                                            | **EDIT.** "Local hooks vs CI merge-gates": one line in the CI checks list for `migrate-upgrade`, and the "Neon-branch apply … NOT wired" warning narrowed to the timed half.                                                                                                                                                                                                                                                                                                                                                                                        |
| `docs/tech-debt.md`                                    | **EDIT.** The row's table gains a "✅ shape half wired (PR 1)" line; the timed half stays open until PR 2.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `docs/changelog/<date>-chore-td-migrate-upgrade-ci.md` | **NEW.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

About 120 lines of workflow and script, plus tests. CI and hooks row in "Review by risk": a plan is
owed (this one), and the diff gets `correctness-reviewer`; `security-reviewer` too, because a job is
added to a workflow (its permissions and third-party actions are new lines, even though they copy
`e2e`'s).

### PR 2 — `docs/td-migration-rehearsal-runbook`

| File                                                           | Change                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/db/scripts/rehearse.ts`                              | **NEW.** Reads `DATABASE_URL_UNPOOLED`; refuses as above (fixed text, the host never echoed, as `pinnedHostIssue` does); then calls the same `migrate()` with the same `migrationsFolder` as `migrate.ts`, timing it with `performance.now()`, and prints `✓ applied in <ms> ms` or the error's SQLSTATE and message only. `EXPECTED_DB_ENV=production` is passed so `assertMigrationTarget` agrees with the branch's database name. |
| `packages/db/scripts/rehearse.test.ts`                         | **NEW.** The three refusals and the pass, with the pin's digest stubbed: production's pinned host refused, `localhost` refused, a `*preview*` database refused, another Neon host accepted (no connection made: `migrate` mocked).                                                                                                                                                                                                   |
| `packages/db/package.json`                                     | **EDIT.** `"db:rehearse": "tsx scripts/rehearse.ts"`.                                                                                                                                                                                                                                                                                                                                                                                |
| `docs/runbooks.md`                                             | **EDIT.** New section "Rehearse a migration on a child branch of production": trigger, steps (Neon console: branch from production at now; connect as the migrator role; `db:rehearse` from the PR's head; record time and counts in the PR; delete the branch; note the deletion), the 7-day cap cited, M8 and A2-ii linked as its earlier instances.                                                                               |
| `.github/PULL_REQUEST_TEMPLATE.md`                             | **EDIT.** The Database section gains one line: "Rehearsal on a child branch of production: not needed (why) / elapsed time and counts".                                                                                                                                                                                                                                                                                              |
| `AGENTS.md`                                                    | **EDIT.** The narrowed warning now points at the runbook section; Database / migration PR rules gain one line: a data-shaped migration's PR records the rehearsal before merge.                                                                                                                                                                                                                                                      |
| `docs/tech-debt.md`                                            | **EDIT.** The row closes, pointing at both PRs.                                                                                                                                                                                                                                                                                                                                                                                      |
| `docs/roadmap.md`                                              | **EDIT.** The "Neon-branch migration apply is still not wired" bullet is removed or rewritten to the manual half.                                                                                                                                                                                                                                                                                                                    |
| `docs/changelog/<date>-docs-td-migration-rehearsal-runbook.md` | **NEW.**                                                                                                                                                                                                                                                                                                                                                                                                                             |

PR 2 adds a script that runs DDL against a copy of production, so it matches the
"Schema, migration, seed or correction" row by intent: `db-safety-reviewer`, `privacy-reviewer`,
`correctness-reviewer`, and the external read. It is gated for the maintainer's double-check
(merge/maintainer-double-check on the board: it is a migration-path change).

### This PR (the plan)

`docs/plans/td-neon-branch-rehearsal.md` (NEW), `docs/tech-debt.md` (the row points here),
`docs/changelog/2026-12-12-docs-td-neon-branch-rehearsal-plan.md` (NEW). The roadmap does not move:
its bullet stays true until PR 1.

## Alternatives considered and rejected

| Option                                                                               | Why not                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A per-PR Neon branch of **production** (the debt row's original fix)                 | OPS-1: a copy of every family's data in a database CI can reach, for every PR, held by a token in repo secrets. The rehearsal value does not justify a standing copy of minors' health data outside production's access boundary.                                                                                                                                                                                          |
| A per-PR Neon branch of **the preview project**                                      | Its data is the same seed and fixtures this plan's PR 1 writes locally, plus whatever reviewers typed. It adds a Neon API token in repo secrets, a create/delete step that can leak branches on a cancelled run, and per-branch cost, for a rehearsal no more production-shaped than PR 1's. The one thing it adds is Neon's own Postgres (extensions, roles), which chunk 1's M2 already checks by hand where it matters. |
| An anonymized snapshot of production, restored in CI                                 | An anonymization pipeline over minors' health data, its own review, and a re-identification risk in a three-family dataset where shape alone can identify. Out of all proportion at this scale.                                                                                                                                                                                                                            |
| Fold the upgrade apply into the `e2e` job (build e2e's database by the upgrade path) | Saves a job, but the smoke would then run against the upgrade path only, the base worktree's install would be added to every e2e run, and an upgrade failure would read as a smoke failure. A separate job, skipped on most PRs, keeps the signal clean.                                                                                                                                                                   |
| Do it in `db:verify` (PGlite)                                                        | `db:verify` would need the base's seed, i.e. a second checkout with its own dependencies, inside a local gate. CI already has the Postgres and the base SHA.                                                                                                                                                                                                                                                               |
| Automate the timed rehearsal too (a dispatchable workflow on a child branch)         | Needs a production-scoped Neon token in GitHub, which is exactly the standing credential OPS-1 avoided, for an action the maintainer runs a few times a year. Revisit if the trigger fires more than monthly.                                                                                                                                                                                                              |

## Test plan

- **PR 1:** `changed-scopes.test.sh` for the flag; the self-test above (red on a migration that
  breaks only over existing rows, green from zero); the job itself on PR 1's own run (it touches
  workflows, so the flag is set and the job runs end to end against PR 1's base). CI only, per DX-18:
  the job needs a base worktree and a Postgres.
- **PR 2:** `rehearse.test.ts` for the refusals. No run against Neon in CI. The PR's author records
  one real rehearsal only if a data-shaped migration is waiting; otherwise the first use is the next
  such migration's PR, and that PR is the evidence.

## Risks / rollback

- **The base worktree's install fails or drifts** (a lockfile changed by the PR). The base installs
  from its own lockfile, so it is the state `main` built with. If the pnpm store misses, the job is
  slower, not wrong. Rollback: the job is not required; remove it.
- **A fixture write the base's seed does on a table the PR drops or renames.** Expand–contract keeps
  the base's tables alive across the PR, so this is a migration that breaks the rules, which the job
  should flag.
- **False green:** a migration that fails only on a shape the fixtures never write. Stated as the
  limit; the PR template line asks the migration's author which tables it constrains.
- **The rehearsal script pointed at production.** Refused by the pin. If the pin were wrong (a
  rotated host the digest misses), the script would apply the PR's migrations to production before
  merge. Mitigation: the runbook's step 1 is to read the branch name in the Neon console next to the
  connection string, and `db:rehearse` refuses unless the pin's digest is set at all (an empty pin
  fails closed). ⚠️ _Unverified:_ that the pin's current digest matches production's host today; PR 2
  checks it with the runbook's existing pin check before merge.
- **A branch of production left behind.** The runbook's existing 7-day cap and its "record the
  deleted date" rule apply; the step list deletes in the same sitting.

## Out-of-scope / deferred

- Production-sized fixtures (a generator for thousands of rows). The timed rehearsal answers size.
- Making `migrate-upgrade` a required check. It soaks first, as `e2e` did.
- Any change to chunk 1's M-steps. That plan is merged and its migrations are in flight.
- Neon's Postgres version and extension parity in CI. M2 covers the one extension in use.

## Open questions

1. **Who builds PR 1?** It edits `ci.yml`, which the ci-savings lane has worked in. The board decides
   the claim (a desk question when PR 1 is claimed, not now).
2. **Is PR 2's script worth it over a runbook step alone?** The plan says yes: the single mistake that
   turns a rehearsal into an unreviewed production apply is a pasted connection string, and the pin
   already exists to catch exactly that. A lens may argue the runbook step is enough.

## Review-response log (adversarial panel)

Lenses (AGENTS.md → "Review by risk"): the change is CI (PR 1) and a script that applies migrations
to a copy of production (PR 2), so `correctness-reviewer`, `db-safety-reviewer` and
`privacy-reviewer`. `security-reviewer` is not run on the plan (no secret, permission or new
third-party action in either PR's design; it reviews PR 1's diff, where the job's lines are new). No
external read (a plan).

_Round 1 pending._
