# DX-18 — main runs only the mutation patches a merge can affect, plus one full run nightly

> **Status: draft, under review (2026-12-16).** One PR. A CI change: the correctness and security
> lenses review this plan before implementation (AGENTS.md → Review by risk; a schedule trigger
> counts as a workflow change for the security lens). Gated: the maintainer double-checks and merges.

## Where this sits

- **Pillar:** Platform (CI, hooks, agent tooling). **Track:** DX-18, heavy runs on GitHub CI. A
  follow-up to D6 of [dx-18-heavy-runs-to-ci.md](./dx-18-heavy-runs-to-ci.md) (every push to main
  runs every patch) and to [dx-18-mutation-savings.md](./dx-18-mutation-savings.md), which left main
  running everything "pending the maintainer".
- **This is the maintainer's call:** row 2 of the "Ops improvements" list (2026-12-16): _"Mutation
  proof on main runs only the affected patches, plus one full run nightly."_
- **Gates nothing.** Changes no required check.

_Roadmap alignment (2026-12-16): advances `DX-18`. It does not touch `ID-1`, the household scope or
any data. Checked against the private roadmap; nothing to add here._

## Why

Every push to `main` runs all 712 patches in four shards. Measured on the last three green main runs
(2026-12-16): each shard took **42–70 minutes**, about **four runner-hours per main run**, and main's
runs queue one behind the other (one running, one pending). Classified by what they change, the last
150 commits on `main`:

| What the merge changed                                                         | Commits | Under this plan       |
| ------------------------------------------------------------------------------ | ------- | --------------------- |
| Nothing a patch, a proof or the gate reads (docs, UI, app code, the board)     | 100     | **no patch runs**     |
| A full-proof trigger (below): workflows, deps, shared, schema, proofs, patches | 49      | all patches, as today |
| Only files a patch targets                                                     | 1       | only those patches    |

So the saving is almost entirely the first row: two merges in three stop costing four runner-hours.
The per-patch tier (row 3) is what the row asks for and is cheap once the base exists, but it rarely
fires, because the maintainer's ruling of 2026-11-19 (below) makes most database merges full runs.
That is stated here so nobody expects more from it.

## What is true today (origin/main `efaf57bf`)

- `ci.yml:3-6`: CI runs on `pull_request` and on `push` to `main`. No schedule.
- `ci.yml:20-22`: one concurrency group per ref; main's pushes coalesce (one running, one pending).
- `scopes-step.sh:15-23`: on a push there is no `BASE_SHA`, so every flag is `true`.
- `changed-scopes.mjs` `decide()`: any event other than `pull_request` runs everything.
- `ci.yml` `mutations-plan` "Shard count": `[0,1,2,3]` on every event; each shard runs
  `db:mutations --runner verify --shard i/4`.
- `mutations-total` runs `mutations.mjs --verify-reports`, which requires every committed patch to
  have run exactly once.
- `mutations-red-on-main` opens or comments on one issue when a **push** run's proof is red.
- The race patches (one today, a `.runner` file saying `concurrency`) run in the `e2e` job whenever
  its own `run_mutations` is not `false`, which on a push is always.

## Decisions

**D1. "Affected" since the last fully green run.** On a push to `main`, the changed files are
`git diff --name-only --no-renames <F> HEAD`, where `F` is the commit of the **last run whose
mutation proof ran every patch and passed** (D3). Not `github.event.before`: coalescing drops pending
runs, so the previous push's range is not the previous run's. A base older than the last run only
makes the diff larger, never smaller.

**D2. Three tiers, decided by one pure function** (`mutationSelection(files, targets)` in
`changed-scopes.mjs`):

1. **All patches** when any changed file is a full-proof trigger. The list is the row's (lockfile,
   manifest, tsconfig, test config, workflow, `packages/shared`, the schema) joined with the
   maintainer's ruling of 2026-11-19 on what "affected" means (dx-18-mutation-savings.md, ruling 2:
   _"a change to the proofs, the harness, the schema, the migrations, the seed, the runner or the
   patches runs all"_). Concretely: every existing `MUTATION_TRIGGERS` entry except the blanket
   `packages/db/` (lockfile, workspace, any `package.json`, any `tsconfig*.json`, `.npmrc`), a
   non-inert `.github/` file, `packages/shared/**` (catalog data keeps its existing reachability
   exemption), and in `packages/db/`: `migrations/**`, `src/schema.ts`, `src/seed.ts`,
   `scripts/seed.ts`, `scripts/migrate.ts`, `scripts/verify.ts`, `scripts/verify/**` (the proofs and
   their harness), `scripts/concurrency/**`, `scripts/mutations.mjs`, `scripts/mutation-patches.mjs`,
   `scripts/mutations/**` (the patches), and any root config file of the package
   (`packages/db/*.{json,ts,mjs,js}` at depth one, `drizzle.config.ts` included). Plus the two
   helpers the runner imports, `.github/scripts/heavy-slot.mjs` and `pid-lock.mjs`, which the
   `.github/` rule already covers.
2. **Some patches** otherwise: the patches whose touched paths (`mutations.mjs --list-targets`, the
   per-patch form of `--list-paths`) include a changed file.
3. **No patch** when that set is empty: `run_mutations=false`, and the shard and total jobs skip at
   job level as they do on a PR today.

**What it gives up:** a change to a file under `packages/db/` (or `apps/web/`) that no patch targets
and that is not on the full list, a helper a targeted writer imports for instance, is assumed not to
change any patch's result. The pull request's own run (all patches, when triggered) proves it
before merge; the nightly full run (D4) proves it again within a day. The window is two pull requests
whose combination, never either alone, lets a patch survive, where neither touches that patch's
target.

**D3. Where `F` comes from: a marker in the Actions cache.** When `mutations-total` passes on a run
that ran every patch (`mutation_only` empty), on `refs/heads/main` and not on a pull request, it
saves a one-line file holding `github.sha` under the key
`mutation-proof-full-green-<sha>-<run_id>-<run_attempt>` (`actions/cache/save`, the same pinned
`actions/cache` the e2e job already uses). On a push to `main`, `mutations-plan` restores with the
prefix `mutation-proof-full-green-`, which returns the newest entry. No new permission and no new
third-party action.

- **Who can write it:** only a run on `main` (a cache is scoped to the ref that saved it; a pull
  request's caches are not visible to `main`). So only merged code writes it.
- **Fail-safe (H2):** a miss (first run, evicted after 7 days unused or by the 10 GB limit), an
  unreadable file, a value that is not 40 hex characters, a commit that is not in the checkout, a
  commit that is not an ancestor of `HEAD`, or `F == HEAD` (an empty diff), each runs all patches.
- **Why not the API:** listing runs needs `actions: read` in a job, and finding "the proof was full
  and passed" means reading job conclusions per run. The cache needs neither.

**D4. The nightly full run: `schedule` on `ci.yml`, its own concurrency group.**

- `on.schedule: cron '17 8 * * *'` (08:17 UTC, off the hour; GitHub's queue is congested at :00).
  A scheduled run checks out `main`'s tip and is a non-`pull_request` event, so every flag is `true`
  and it runs every patch, race patches included (in `e2e`).
- **Concurrency:** the group gains a suffix on a schedule, `ci-CI-refs/heads/main-nightly`, so the
  nightly never displaces a pending push run and a push never displaces it. This answers DX-18's
  panel finding 8 ("the nightly cron shared CI's concurrency group").
- **It alerts:** `mutations-red-on-main` fires on `push` **or** `schedule` (finding 8: "alerted no
  one"). Its issue body says which.
- **It runs only what it is for:** `quality` and `migrate-upgrade` skip on a schedule at job level
  (`if: github.event_name != 'schedule'`); neither is the proof, and both ran on the push that made
  `main`'s tip. `e2e` runs, because it holds the race patches (its smoke runs too; that is ~6 minutes).
  `gitleaks` is pull-request only already. (Finding 8: "ran every job".)
- **The 60-day lapse** applies to a repository with no activity; this one merges daily. If it did
  lapse, the marker would only age, and an older `F` runs more, not less.

**D5. How the selection reaches the shards.** `changed-scopes.mjs` prints one more output,
`mutation_only`: empty means all (so a missing output, the pull-request path, the base's older copy
and `scopes-step.sh`'s fallback all mean all, H1), otherwise the selected patch numbers, comma
separated (`12,288,301`; numbers are unique, which `mutations-readme.test.ts:125` already enforces). Only verify-runner patches are listed; the race patches still run in
`e2e` on every push, as today (one patch). If the selection holds no verify-runner patch,
`run_mutations=false`.

- **Shard count:** written once, in "Shard count": four when `mutation_only` is empty, else
  `min(4, ceil(k / 40))` for `k` selected patches (a shard runs about 3 patches a minute; 40 is
  ~13 minutes). Every shard is non-empty because the count never exceeds `k`.
- **`mutations.mjs --only`** accepts a comma-separated list of its existing specs (number, range or
  text), as their union. The shards pass `--only "$ONLY"` only when it is non-empty.
- **`--verify-reports <dir> --only <spec>`:** the expected set becomes the selection instead of every
  committed patch. A selected patch that did not run, or ran twice, or a verify report that names an
  unselected patch, fails. A concurrency report may name patches outside the selection (e2e runs its
  whole runner set).

**D6. On a push, `scopes-step.sh` runs `HEAD`'s `changed-scopes.mjs`** when `MUTATION_BASE_SHA` is
set. H3 (the base's copy decides) exists so a pull request cannot reclassify itself; on `main` the
script is merged code, and a merge that changes it touches `.github/scripts/`, which runs all anyway.
Only `mutations-plan` sets `MUTATION_BASE_SHA`, and only on `push` to `refs/heads/main`; `quality`,
`e2e` and `migrate-upgrade` keep every flag `true` on a push, unchanged. `decide()` also checks the
event and ref itself, so a stray variable on a pull request changes nothing.

**D7. Pull requests are unchanged.** Every flag, the shard count (four) and the total's strict check
stay as they are on a pull request. This plan narrows only `main`.

## File-by-file

| File                                                      | Change                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci.yml`                                | `on.schedule`; the concurrency suffix; `if:` on `quality` and `migrate-upgrade`; `mutations-plan`: a restore step (push to main only) and `MUTATION_BASE_SHA` into the scopes step, output `mutation_only`, the shard count from it; `mutations`: `--only` when set; `mutations-total`: `--only` into `--verify-reports`, then write and save the marker on a full green main run; `mutations-red-on-main`: `push` or `schedule`; header comments. |
| `.github/scripts/changed-scopes.mjs`                      | `FULL_PROOF` list, `mutationSelection()`, the push branch of `decide()` (validation per D3), the `mutation_only` output; header.                                                                                                                                                                                                                                                                                                                   |
| `.github/scripts/scopes-step.sh`                          | The push branch (D6).                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `.github/scripts/changed-scopes.test.sh`                  | Cases below.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `packages/db/scripts/mutations.mjs`                       | `--only` lists, `--list-targets`, `--verify-reports … --only`; header.                                                                                                                                                                                                                                                                                                                                                                             |
| `packages/db/scripts/mutations.test.sh`                   | Cases below.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `AGENTS.md`                                               | One sentence in "Local hooks vs CI merge-gates": main runs the affected patches, a nightly runs all (today it says "run in full on `main`"). Outside this lane's files: a question to the desk.                                                                                                                                                                                                                                                    |
| `docs/plan.md` (DX-18 row), changelog fragment, this plan | Docs that ride with the change.                                                                                                                                                                                                                                                                                                                                                                                                                    |

## Test plan (mutation-style: each case fails if its line is removed)

`changed-scopes.test.sh` (a throwaway repo, as today), on `GITHUB_EVENT_NAME=push`,
`GITHUB_REF=refs/heads/main`:

1. docs-only diff since `F` → `run_mutations=false`; the other four flags `true`.
2. a file one patch targets → `run_mutations=true`, `mutation_only=<that patch's number>`.
3. two targeted files of two patches → both numbers, sorted.
4. each full-proof trigger (one case per `FULL_PROOF` entry, the way `IMPORT_PINS_SCOPE` is tested)
   → `mutation_only` empty.
5. a new patch file → all.
6. `MUTATION_BASE_SHA` unset, malformed, unknown commit, not an ancestor, equal to `HEAD` → all.
7. the same variable on `pull_request` → the pull-request answer, unchanged.
8. a `packages/db/src` file no patch targets → none (pins the stated residual, so widening it is a
   visible change).
9. the polarity scan still passes (no `== 'true'`), and a scan that `mutation_only` is only ever
   compared with `''`.

`mutations.test.sh`: `--only 1,2` selects both; `--only` with a range and a number in one list;
`--list-targets` prints one line per patch and path; `--verify-reports --only` passes on exactly the
selection, fails on a missing selected patch, fails on an extra patch in a verify report, passes on an
extra patch in a concurrency report.

On the PR itself: CI runs it as a pull request (all patches, unchanged). The push path is proved
after merge: the merge commit touches `.github/`, so the first main run is a full run and writes the
first marker; the next docs-only merge must show `run_mutations=false` in `mutations-plan`'s log.
That is the PR's owed post-merge check (`## Owed by the maintainer`, with the run to open).

## Risks / rollback

- **A wrong selection skips a patch that would have failed.** Bounded by the nightly (≤ 24 h) and by
  the pull request's own full run. Rollback: delete the restore step; with no marker every push runs
  all (D3's fail-safe), which is today's behaviour.
- **A cache entry poisoned by merged code.** Only `main` can write it, and a forged `F` must still be
  an ancestor of `HEAD`; the worst case is that one push runs fewer patches, and the nightly runs all.
- **The schedule and the required checks.** `quality` and `gitleaks` are required on pull requests
  only; a scheduled run that skips `quality` changes nothing a merge reads.

## Unverified claims, and the probe for each

- **U1:** `actions/cache/restore` with only `restore-keys` returns the newest entry of the prefix in
  the branch's scope. GitHub's docs say so; probe: the first two main runs after merge log the key
  they restored.
- **U2:** a scheduled run's `github.ref` is `refs/heads/main`, so the suffix makes its group distinct.
  Probe: the first nightly's group in its run's log.

## Out of scope

- Narrowing pull requests (`dx-18-mutation-savings.md` (b) stays as decided).
- "Main skips what its PR proved" ((a), deferred until a merge queue).
- Narrowing `e2e`, `next build` or `quality` on main.

## Review-response log

_(filled after the panel)_
