# DX-18 — main runs only the mutation patches a merge can affect, plus one full run nightly

> **Status: reviewed by its panel, no open P0 or P1; implemented in the same PR (2026-12-16).** One PR. A CI change: the correctness and security
> lenses reviewed this plan before implementation (AGENTS.md → Review by risk; a schedule trigger
> counts as a workflow change for the security lens). Round 1's findings and verdicts are in the
> review-response log at the end. Gated: the maintainer double-checks and merges.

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

Every push to `main` runs all 712 patches in four shards. On the last three green main runs
(2026-12-16) each shard took **42–70 minutes**: about **four runner-hours per main run**, and main's
runs queue one behind another. The last 150 commits on `origin/main`, classified by the rule below
with today's patch targets (the correctness lens's count, which replaces this plan's first one):

| What the merge changed                                                 | Commits | Under this plan       |
| ---------------------------------------------------------------------- | ------- | --------------------- |
| Nothing that triggers the proof today on a pull request                | 97      | **no patch runs**     |
| A trigger (`packages/db`, `packages/shared`, deps, configs, `.github`) | 53      | all patches, as today |
| Only files outside the packages that some patches target               | 0       | only those patches    |

The saving is the first row: about two merges in three stop costing four runner-hours. The
per-patch tier (row 3) is what the row asks for, but it narrows almost nothing, for the reason the
savings plan's re-measure found on pull requests (its PR 2 was not built): the maintainer's ruling 2
of 2026-11-19 makes every `packages/db` change a full run. It is built because the base it needs is
built anyway and it costs one function; it is not where the saving is.

## What is true today (origin/main `efaf57bf`)

- `ci.yml:3-6`: CI runs on `pull_request` and on `push` to `main`. No schedule, no dispatch.
- `ci.yml:20-22`: one concurrency group per ref; main's pushes coalesce (one running, one pending).
- `scopes-step.sh:15-23`: on a push there is no `BASE_SHA`, so every flag is `true`.
- `changed-scopes.mjs` `decide()`: any event other than `pull_request` runs everything.
  `scopesFor()` decides `run_mutations` on a pull request: a trigger (`MUTATION_TRIGGERS`, a non-inert
  `.github/` file, reachable catalog data) runs the proof, else a changed file that a patch touches.
- `mutations-plan` "Shard count": `[0,1,2,3]` on every event.
- `mutations-total` runs only when `run_mutations != 'false'`; `--verify-reports` requires every
  committed patch, the race patch (930) included, to have run exactly once.
- `mutations-red-on-main` opens or comments on one issue when a **push** run's proof is red.
- The race patches (a `.runner` file saying `concurrency`; one today) run in `e2e` whenever its own
  `run_mutations` is not `false`, which on a push is always.

## Decisions

**D1. The base `F`: the last run whose mutation proof ran every patch and passed.** On `main`, the
changed files are `git diff --name-only --no-renames F HEAD`. Not `github.event.before`: coalescing
drops pending runs, so the previous push's range is not the previous run's. `F`'s tree passed every
patch, so a patch whose inputs are unchanged between `F` and `HEAD` is still proved at `HEAD`; a
change made and reverted between them leaves `HEAD`'s inputs equal to `F`'s, which is equally proved.

**D2. One definition of "affected": the pull request's.** The main-branch selection reuses
`scopesFor()`'s trigger test, extracted to one helper both call, so there is no second list
(round 1: two definitions). In order:

1. **All patches** when any changed file is a trigger: `MUTATION_TRIGGERS` (all of `packages/db/`,
   which is the maintainer's ruling 2 as B1 of the savings plan records it: the proofs, the harness,
   the schema, the migrations, the seed, the runner and the patches; `packages/shared/` except
   unreachable catalog data; the lockfile, the workspace, any `package.json`, any `tsconfig*.json`,
   `.npmrc`) or a non-inert `.github/` file.
2. **Some patches** otherwise: the patches whose touched paths (`mutations.mjs --list-targets`)
   include a changed file. Today that is only targets outside the packages (`apps/web/lib/dal`, a
   runbook).
3. **No patch** when that set is empty.

**What it gives up, stated against today:** a merge that a pull request would not prove (tier 3) is
not proved on `main` either; and a merge that touches only a patch target outside the packages runs
that target's patches instead of all of them. Both rest on the same assumption the pull-request
scoping already makes, that nothing outside the triggers changes a patch's result except its own
target. **What it no longer catches on main that it does today:** a pull request merged before its
own proof was green (the shards are not a required check, AGENTS.md), when that pull request
changed no trigger. Such a pull request is one the scoping already judged unable to affect a patch.
The nightly (D4) runs every patch within a day.

**D3. Where `F` comes from: a marker in the Actions cache, read by a job that can do nothing else.**

- **Write:** `mutations-total`'s verify step, after `--verify-reports` passes **in its strict mode**
  (no selection: every committed patch ran once), on a `push` or `schedule` run of
  `refs/heads/main`, writes `github.sha` to the marker file and sets its own step output; the next
  step, `actions/cache/save` (the `actions/cache` the e2e job already pins), saves it under
  `mutation-proof-full-green-<sha>-<run_id>-<run_attempt>`. The condition is computed in the step
  that ran the check, not from a separate expression.
- **Read: a new job, `mutations-marker`**, with `permissions: {}`, **no checkout** and no secrets
  (round 1, S1: `@actions/cache` extracts its tar with absolute paths, so an entry can write files
  outside its own path; this job has nothing to overwrite, and each job is a fresh VM). **It runs on
  every event and always succeeds** (re-check, S5): its steps, not the job, are gated to `push` and
  `schedule` of `refs/heads/main`, and the restore step is `continue-on-error`. So `mutations-plan`
  keeps its plain `needs:` and the shards' implicit `success()` never meets a skipped or failed
  ancestor, and pull requests are unchanged (D7). It restores with an exact key that never exists
  (`mutation-proof-full-green-none`) and `restore-keys: mutation-proof-full-green-`, which returns
  the newest entry; `path` is one literal, identical in the save and the restore (the cache version
  hashes it). One step reads at most 41 bytes, emits `sha=<v>` only when `v` matches
  `^[0-9a-f]{40}$`, cannot fail (`|| true`), and logs `cache-matched-key`.
- **Who can write an entry the reader sees:** any code that runs in `main`'s cache scope, which is
  more than merged code: `.github/SECURITY.md` names `claude-code-action`'s installer and the
  `signin-drift.yml` chain. A forged entry can only choose `F`, and `F` must still pass the checks
  below; the worst case is a push that runs fewer patches than it should, until the next trigger, the
  36-hour limit or the nightly. SECURITY.md gains this reader in its residuals (one bullet).
- **Checks, in this order, each running all patches when it fails (H2):** the 40-hex shape (before
  git sees the value, so nothing can start with `-`); `git rev-parse --verify --end-of-options
"$F^{commit}"`; `git merge-base --is-ancestor "$F" HEAD`; `F`'s committer time no more than **36
  hours** before `HEAD`'s (round 1, S4: the bound holds even if a nightly is dropped); and on a push,
  a non-empty diff.

**D4. The nightly full run: `schedule` on `ci.yml`, in its own concurrency group.**

- `on.schedule: cron '17 8 * * *'` (08:17 UTC, off the hour). A scheduled run builds `main`'s tip
  with `main`'s workflow file and the top-level `contents: read`.
- **Concurrency:** the group gains `-nightly` on a schedule, so the nightly never displaces a pending
  push run nor is displaced by one (DX-18 panel finding 8).
- **It alerts:** `mutations-red-on-main` fires on `push` or `schedule`; the event name reaches the
  issue body through `env:` (finding 8: "alerted no one").
- **It runs only what it is for:** `quality` and `migrate-upgrade` skip on a schedule at job level;
  nothing `needs` either, and no workflow consumes CI's runs. `e2e` runs, because it holds the race
  patches; its smoke runs too (about six minutes). (Finding 8: "ran every job".)
- **A quiet night costs nothing:** when `F` is `HEAD`, the nightly's shards skip (round 1, C6);
  `mutations-total` still checks the race patches. Otherwise the nightly runs every patch.
- **If schedules lapse** (60 days without activity) or GitHub drops a night, D3's 36-hour limit turns
  the next push into a full run.

**D5. How the selection reaches the shards and the total.**

- `changed-scopes.mjs` prints one more output, `mutation_only`: empty means every patch, so a missing
  output, the pull-request path, an older copy of the script and `scopes-step.sh`'s fallback all mean
  all (H1). Otherwise the selected **verify-runner** patch numbers, comma separated (numbers are
  unique: `mutations-readme.test.ts:125`). If that list would be empty, `run_mutations=false`.
- **The target listing is checked before it is trusted** (round 1, C4): it must name every committed
  `.patch` (`git ls-files`), and an error, a timeout, an empty answer or a missing patch runs all
  (H2). On `main` the listing is `HEAD`'s runner; in tier 2 the runner is unchanged since `F`, because
  any `packages/db` change is tier 1.
- **Shard count**, still written once: four when `mutation_only` is empty, else `min(4, ceil(k / 40))`
  for `k` listed patches; no shard is empty because the count never exceeds `k`.
- **`mutations.mjs --only`** accepts a comma-separated list of its existing specs, as their union.
  The shards pass it, through `env:`, only when it is non-empty.
- **The race patches are always expected on `main`** (round 1, C3): `mutations-total` runs on every
  `push` and `schedule` of `main`, even when the shards skip. Its first step accepts shards `skipped`
  only when `run_mutations` is `'false'`. Its verify step passes `--verify-reports <dir> --selected
<list>` (the list, or `-` for none) when the run was narrowed, and nothing more when it was not.
  With `--selected`, the expected set is the listed verify patches plus every concurrency patch; a
  listed patch missing or run twice, a verify report naming an unlisted patch, or shard reports when
  `-` was passed, each fail. Without it, the check is today's, unchanged.

**D6. Which copy of `changed-scopes.mjs` decides on `main`: `F`'s** (round 1, S3; H3 kept).
`scopes-step.sh`, when `GITHUB_EVENT_NAME` is `push` or `schedule`, `GITHUB_REF` is `refs/heads/main`
and `MUTATION_BASE_SHA` passes **every one of D3's checks** (shape, commit, ancestor of `HEAD`, the
36-hour limit; re-check, S6), runs
`git show "$F:.github/scripts/changed-scopes.mjs"`. A copy older than this PR prints no
`mutation_only` and runs everything, which is safe; the first full run after this PR merges writes a
marker at a commit that has the new copy. A change to the selection logic is a `.github/` change, so
it runs all and moves `F` forward. Only `mutations-plan` passes `MUTATION_BASE_SHA` (from
`mutations-marker`'s output, through `env:`); `quality`, `e2e` and `migrate-upgrade` keep every flag
`true` on `main`, unchanged.

**D7. Pull requests are unchanged:** every flag, four shards and the total's strict check.

## File-by-file

| File                                                      | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci.yml`                                | `on.schedule`; the concurrency suffix; `if:` on `quality` and `migrate-upgrade`; new `mutations-marker` (every event, steps gated to main); `mutations-plan` needs it and passes `MUTATION_BASE_SHA`, outputs `mutation_only`, shard count from it; `mutations` passes `--only`; `mutations-total` runs on every main run, `--selected`, writes and saves the marker; `mutations-red-on-main` on `push` or `schedule`; header comments ("since the last full proof"). |
| `.github/scripts/changed-scopes.mjs`                      | The trigger test extracted and shared; `mutationSelection()`; the `push`/`schedule` branch of `decide()` (D3's checks); the `mutation_only` output; header.                                                                                                                                                                                                                                                                                                           |
| `.github/scripts/scopes-step.sh`                          | The main-branch branch (D6).                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `.github/scripts/changed-scopes.test.sh`                  | Cases below.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `packages/db/scripts/mutations.mjs`, `mutations.test.sh`  | `--only` lists, `--list-targets`, `--verify-reports … --selected`. Outside the lane's list: approved (board question ops-ci-split-1).                                                                                                                                                                                                                                                                                                                                 |
| `AGENTS.md`                                               | The one sentence in "Local hooks vs CI merge-gates" that says the proof runs "in full on `main`". Approved, same question.                                                                                                                                                                                                                                                                                                                                            |
| `.github/SECURITY.md`                                     | One residual bullet: the marker reader in `main`'s cache scope. Outside the lane's list: asked.                                                                                                                                                                                                                                                                                                                                                                       |
| `docs/plan.md` (DX-18 row), changelog fragment, this plan | Docs that ride with the change.                                                                                                                                                                                                                                                                                                                                                                                                                                       |

## Test plan (mutation-style: each case fails if its line is removed)

`changed-scopes.test.sh` (a throwaway repo, as today), `GITHUB_REF=refs/heads/main`:

1. push, docs-only diff since `F` → `run_mutations=false`; the other four flags `true`.
2. push, a file outside the packages that one patch targets → `mutation_only=<its number>`.
3. push, two such files of two patches → both numbers, sorted; a race patch's target → not listed.
4. push, each trigger class (a `packages/db` file, `packages/shared`, the lockfile, a `package.json`,
   a tsconfig, `.npmrc`, a workflow) → `mutation_only` empty, `run_mutations=true`.
5. push, `MUTATION_BASE_SHA` unset, a newline in it, a leading `-`, 41 characters, uppercase, trailing
   space, an unknown commit, not an ancestor, more than 36 hours older than `HEAD`, equal to `HEAD`
   → all.
6. push, the target listing fails, is empty, or misses a committed patch → all.
7. schedule, `F == HEAD` → `run_mutations=false`; `F != HEAD` → all.
8. `pull_request` with `MUTATION_BASE_SHA` set → the pull-request answer, unchanged.
9. `scopes-step.sh` runs `F`'s copy (a marker in the copy under test proves which ran), and a copy
   without `mutation_only` yields all.
10. the polarity scan still passes, and `mutation_only` is only ever compared with `''`.
11. the same catalog-data-only diff (unreachable) and the same non-catalog `packages/shared` diff,
    run through the pull-request path and the main path, agree on whether every patch runs (the C1
    re-check's P2: one helper, not two lists).
12. `scopes-step.sh` refuses `F`'s copy for an `F` that is not an ancestor of `HEAD` (S6).

`mutations.test.sh`: `--only 1,2` selects both, and a range plus a number in one list;
`--list-targets` prints one line per patch and path; `--verify-reports --selected` passes on exactly
the listed patches plus the race ones, fails on a listed one missing, on an unlisted verify patch, on
a missing race patch, and on a shard report with `-`.

On the PR itself, CI runs it as a pull request (all patches, unchanged). The `main` path is proved
after merge, and that is the PR's owed check (`## Owed by the maintainer`, with the runs to open):
the merge commit touches `.github/`, so the first main run is full and its `mutations-total` logs a
saved key; the next main run's `mutations-marker` logs the restored key, and a docs-only merge's
`mutations-plan` logs `run_mutations=false`.

## Risks / rollback

- **A wrong selection skips a patch that would have failed:** bounded by the pull request's own full
  run, the 36-hour limit and the nightly. Rollback: delete `mutations-marker`; with no `F` every push
  runs everything (D3), which is today's behaviour.
- **A forged marker:** D3. No permission, no checkout and no secret in the job that reads it.
- **The schedule and the required checks:** `quality` and `gitleaks` are required on pull requests;
  a scheduled run that skips `quality` changes nothing a merge reads.

## Unverified claims, and the probe for each

- **U1:** `actions/cache/restore` at the pinned SHA returns the newest entry for a `restore-keys`
  prefix within `main`'s scope, and extracts with absolute paths. Probe: the action's source at the
  pin before implementation, and the post-merge runs' logs (restored key).
- **U2:** a scheduled run's `github.ref` is `refs/heads/main`. Probe: the first nightly's log.

## Out of scope

- Narrowing pull requests; "main skips what its PR proved" ((a), deferred until a merge queue).
- Narrowing `e2e`, `next build` or `quality` on main.

## Review-response log

Round 1 (2026-12-16): `correctness-reviewer` (P0 0 · P1 1 · P2 5) and `security-reviewer`
(P0 0 · P1 1 · P2 3), both Opus, on the first draft (`0c00b02b`).

| Lens        | Id  | Critique                                                                                                          | Verdict       | Resolution                                                                                  |
| ----------- | --- | ----------------------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------- |
| correctness | C1  | Dropping the blanket `packages/db/` overrides ruling 2 as B1 records it; the proofs import untargeted `src` files | **holds, P1** | D2 reuses the pull request's triggers, `packages/db/**` included; test 4                    |
| security    | S1  | The marker is restored into a job that then runs workspace scripts; "only merged code writes it" is false         | **holds, P1** | D3: `mutations-marker`, no permission, no checkout; the claim corrected; SECURITY.md bullet |
| correctness | C2  | "Never either alone" is false: a PR can merge before its proof is green                                           | accepted (P2) | D2 states it                                                                                |
| correctness | C3  | A red race patch no longer opens the issue on most pushes                                                         | accepted (P2) | D5: the total runs on every main run and always expects race patches                        |
| correctness | C4  | An empty or short target listing reads as "nothing affected"                                                      | accepted (P2) | D5: the listing must name every committed patch; test 6                                     |
| correctness | C5  | `restore` needs `key` and `path`; a path mismatch misses forever                                                  | accepted (P2) | D3: an exact key that never exists, one literal path; the owed check reads the restored key |
| correctness | C6  | The nightly spends four hours on a quiet day and can move the marker back                                         | accepted (P2) | D4: shards skip when `F` is `HEAD`. A late nightly marker only costs a full run, stated     |
| security    | S2  | How the marker and the list reach the shell is unspecified; injection and option risks                            | accepted (P2) | D3's order of checks; `env:` only; test 5                                                   |
| security    | S3  | Running `HEAD`'s copy weakens H3 by assuming its own result                                                       | accepted (P2) | D6: `F`'s copy; test 9                                                                      |
| security    | S4  | The nightly bounds the residual but nothing makes it run                                                          | accepted (P2) | D3: 36-hour limit; test 5                                                                   |
| correctness | —   | D1's "older base only enlarges the diff" is false (reverts)                                                       | accepted      | D1 reworded                                                                                 |
| correctness | —   | Two definitions of "affected"                                                                                     | accepted      | D2: one helper                                                                              |
| correctness | —   | The 49/1/100 table does not reproduce                                                                             | accepted      | the lens's 53/0/97                                                                          |
| correctness | —   | Derive the save condition where the check ran; restrict to main                                                   | accepted      | D3                                                                                          |
| correctness | —   | "Since the last green main run" is no longer "every patch passed"                                                 | accepted      | issue body and `ci.yml` header say "since the last full proof"                              |

Re-checks (2026-12-16, medium effort, on `27626302`): **C1 closed** (correctness, P0 0 · P1 0 · P2 1);
**S1 closed** (security, P0 0 · P1 1 · P2 1). New from the re-checks:

| Lens        | Id  | Critique                                                                                                    | Verdict       | Resolution                                                    |
| ----------- | --- | ----------------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------- |
| security    | S5  | A skipped (every PR) or failed marker job can, through the shards' implicit `success()`, skip the PR shards | **holds, P1** | D3: the job runs on every event, steps gated, always succeeds |
| security    | S6  | D6 runs `F`'s script after only the shape and commit checks; ancestry should come first                     | accepted (P2) | D6: every D3 check first; test 12                             |
| correctness | C7  | No test pins that the PR and main paths agree where the catalog exemption decides                           | accepted (P2) | test 11                                                       |

S5 holds on the documented risk, unconfirmed from the runner source; the fix removes the question
rather than relying on the answer.

The P2s are fixed in the plan rather than filed: each changes a plan not yet built, so fixing it
costs no more than filing it. Re-check: each P1 fix goes back to the lens that raised it, reading
only D2 and D3 (rule/review-chain).

Diff round (2026-12-16, on `aaac96f4`): `correctness-reviewer` (P0 0 · P1 0 · P2 3) and
`security-reviewer` (P0 0 · P1 0 · P2 3), both Opus. Every finding is a one-line or doc fix, taken in
the PR:

| Lens        | Id  | Critique                                                                                                    | Verdict       | Resolution                                                                 |
| ----------- | --- | ----------------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------- |
| security    | S7  | A forged marker naming the tip also stops the nightly; SECURITY.md's bullet overstated the bound            | accepted (P2) | The bullet states the real bound: the triggers, on every push              |
| security    | S8  | The marker job had no job-level timeout; a hung step could hold main's group for six hours                  | accepted (P2) | `timeout-minutes: 3` on the job                                            |
| security    | S9  | The bullet credited the 40-hex check inside a VM a forger controls; the job echoed an attacker-writable key | accepted (P2) | The bullet credits the consumers' re-check; the echo is gone               |
| correctness | D1  | Two of `scopes-step.sh`'s guards (age, event/ref) could be deleted with every test green                    | accepted (P2) | Four `refused` cases; each guard, deleted alone, turns one red (probed)    |
| correctness | D2  | `changed-scopes.mjs`'s header still said main runs every patch on the merge                                 | accepted (P2) | It cites the nightly                                                       |
| correctness | D3  | The gate's README said "every push to `main`", "4, on every event", "every patch exactly once"              | accepted (P2) | Three sentences and a flags note (board question ops-ci-split-3: approved) |
