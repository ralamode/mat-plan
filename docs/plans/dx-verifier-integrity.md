# DX — the diff checkers run from main's copy, and a change to them waits for the maintainer

_Ops improvements list, row 2, parts (a)–(c). Part (d), a separate GitHub identity for agents, is the
maintainer's call and is not built here._

## Goal

Every check that compares a pull request with its base (the hold-the-bar scan, the feature-guide,
catalog and status guards) runs today as the pull request wrote it: `ci.yml`'s `quality` job checks
out the merge ref and runs that tree's copy of each script and of the workflow itself. `ci.yml` says
so: _"integrity checks for honest authors, not a security boundary: a PR runs its own copy of every
script here."_ An agent that edits a checker in the same PR it is checked by can make it pass. The
maintainer asked whether the diff-based checks should become a verifier the agent cannot modify.
This plan does that for the part a workflow controls, and says plainly what it does not close:

- **(a)** A new workflow runs the diff checkers **from `main`'s copy**, against the pull request's
  tree read as data. Its workflow file is `main`'s too (`pull_request_target`), so a pull request
  cannot edit the run that judges it.
- **(b)** When a pull request touches a verifier path, that same check waits on a GitHub
  environment that the maintainer approves before it runs. Skip labels do not apply to it.
- **(c)** A best-effort local tripwire: a hook that makes an agent session ask before editing a
  verifier path, and refuses the API calls that approve or dismantle (b).

**What this does not close** (stated in SECURITY.md by this PR): every agent acts through the
maintainer's own GitHub account, which holds the "Protect Main" ruleset's admin bypass
(`bypass_mode: always`), can approve the environment, and can push or merge with `--admin`. (a) stops
an edit to a checker from grading itself; (b) and (c) make getting past it a deliberate, visible act
rather than a side effect. Only (d), or removing the bypass, makes it a boundary.

Roadmap alignment (2026-12-17): checked against the private roadmap; nothing to add here. It advances
no `docs/plan.md` row: ops work from the maintainer's prioritized list (`tech-debt` label).

**Split.** This PR: the plan, then (a) and (b). (c) is the next PR, on this plan. The implementation
lands after #1111 (hold-the-bar as a script) merges, so `main`'s copy has all four checkers and the
runner needs no "skip when absent" case.

## Acceptance

_**Not yet proved (2026-12-18).** GitHub blocks `pull_request_target` on public repositories by
default since 2026-12-02, so every run from this merge until 2026-12-18 failed before its first job.
Since then an Actions policy allows the trigger for `verifiers.yml` and the workflow is enabled; it is
not yet a required check. Criteria 1–4 are proved only when the five probes below pass; only then
does `verifiers` join "Protect Main". Until then the PR's own-copy checkers in `quality` are the only
required diff gate. Criteria 5–7 are proved by the self-test._

1. A PR that edits `.github/scripts/check-feature-guides.mjs` to always pass, and touches a
   guide-owned file without its guide, gets a red `verifiers`: `main`'s copy ran.
2. Because that PR touches a verifier path, its `verifiers` waits for approval before running. It
   waits again after any new push or edit.
3. A PR that touches no verifier path runs `verifiers` with no wait. A failed or missing `detect`
   makes it wait, never skip; so does cancelling the run mid-`detect`. A skip label
   (`docs-skip-feature-map`, `docs-skip-changelog`) still skips its guard, but only in a run that
   waited for and got the maintainer's approval; a re-run reads the labels as they are then. A
   newer run never cancels an older one, and an older run approved after the head moved fails.
4. A stacked PR gets no `verifiers` run; retargeting it to `main` runs it against `main`.
5. `verifiers.yml` runs no code from the PR, uses no cache or artifact, and puts no `${{ }}`
   expression in any `run:` line: a static lint in the self-test fails each.
6. Rename, non-ASCII, space and newline paths into or out of a verifier path all set `changed=true`.
7. A PR-tree symlink at a file a checker reads is read as the link text, not followed; a PR-tree
   `.gitattributes` does not hide lines from hold-the-bar.
8. (c, next PR) `Edit`/`Write` to a verifier path asks; the approval and ruleset API calls listed
   below are denied, each spelling pinned in `hooks.test.sh`.

## Design

### (a) `verifiers.yml`: job `verifiers`

```yaml
on:
  pull_request_target:
    branches: [main]
    types: [opened, synchronize, reopened, edited, labeled, unlabeled]
permissions: {}
concurrency:
  group: verifiers-${{ github.event.pull_request.number }}
  cancel-in-progress: false
```

- **`branches: [main]`.** A stacked PR gets no run; once the checks are required it cannot merge
  until it is retargeted, and the retarget (`edited`) runs it against `main`. Every run recomputes
  from scratch; no event-type `if:` skips, since a skipped run would report success over an earlier
  failure.
- **One required check, two jobs.** `detect` (b) decides, then `verifiers` waits where it must and
  runs the checkers. Only `verifiers` is required. One check means no result can be paired with
  another run's (security re-check A). Labels are read **live** by `detect` through the API at run
  time, never from the event payload, so a re-run of an old run sees today's labels, and any skip
  label sends the run to the protected environment (correctness re-check 2).
- **No `cancel-in-progress`** (correctness and security re-check 3, C4/S3). GitHub runs an
  `always()` job even in a cancelled run, so cancelling a superseded run would park its
  `verifiers` on `verifier-change` (its `detect` reads `cancelled`), on every PR, and leave a job
  that could be approved later. With `cancel-in-progress: false` a newer run is never cancelled
  into that state: it queues behind the running one, and GitHub cancels only an older _pending_
  run, before any of its jobs exist. A run waiting on approval holds the group, so a newer run on
  a verifier-path PR waits behind it; the maintainer rejects the stale deployment, or approves it
  and it fails on the moved head (the re-read in (b) step 3). No agent cancel is needed, and (c)
  denies one.
- **Permissions.** Workflow `{}`; `detect` and `verifiers` each take `contents: read` and
  `pull-requests: read` (the live label read, and the re-read after approval). Both read
  `gh api repos/<repo>/pulls/<n>` (`.head.sha`, `.labels[].name`; `pull-requests: read` covers
  it, unlike the issues labels endpoint), with `GH_TOKEN: ${{ github.token }}` in the step's
  `env:`, never on a `run:` line. No secrets. `persist-credentials: false`.
- **No cache, no artifact, no dispatch.** `pull_request_target` runs in `main`'s Actions cache scope
  (GitHub's documented behaviour; unverified here; read-only by default since, noted 2026-12-22), and `migrate.yml` restores a pnpm cache in the
  job that holds the production credential. So: no `actions/cache`, no `setup-node` (the runner's
  Node 22 suffices, as the `quality` guards already use it), no `upload-artifact`. The self-test
  greps for each.
- **Two directories.** `verifiers/`: `main` at the event's base SHA (the default checkout),
  `fetch-depth: 1` is enough there. `pr/`: a separate `git init`, then
  `git fetch --no-tags origin +refs/pull/<n>/merge:refs/remotes/pr/merge` plus `main`, with full
  history (asserted: `git rev-parse --is-shallow-repository` is `false`), and a checkout of that
  commit. `<n>` and `head.sha` come through `env:`.
- **Git hardened for a hostile tree**, by the scripts, never on the `actions/checkout` step (the
  lint checks): one shared `verifier-git-env.sh`, sourced by `detect`'s script and the runner before
  `pr/` exists, exports `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL` = a fresh empty file under
  `$RUNNER_TEMP` (not `/dev/null`, which a global write cannot lock), `GIT_LFS_SKIP_SMUDGE=1`, and
  through `GIT_CONFIG_COUNT`: `core.symlinks=false` (a PR symlink becomes a file holding its
  target's path) and `core.quotePath=false`. `attr.tree` is added only **after** the resolver: it
  is set to the resolved `HEAD^1`, validated as 40 hex, and the script asserts
  `git config attr.tree` equals `git rev-parse HEAD^1` before any diff (an empty value silently
  falls back to the PR's `.gitattributes`, correctness re-check 1). git ≥ 2.43 asserted (the version that added `attr.tree`; PR round 2, C7). No
  `--recurse-submodules` anywhere.
- **Its own resolver, not `resolve-pr-base.sh`** (that one exits empty off `pull_request` and checks
  `GITHUB_SHA`, which is `main`'s tip here). `pr/`'s `HEAD^2` must equal `head.sha`; the merge ref is
  built asynchronously, so up to six fetches over ~30 s, then fail. Never fall back to the head ref.
  The base is `HEAD^1`, and the step also asserts `HEAD^1` is an ancestor of `origin/main`.
- **The checkers** run through `verifiers/.github/scripts/run-base-verifiers.sh`, cwd `pr/`:
  `check-feature-guides.mjs`, `check-catalog-append-only.mjs`, `check-status-touched.mjs`,
  `hold-the-bar.mjs --committed`, each as `node "$VERIFIERS/.github/scripts/<x>.mjs" "$BASE" …`.
  Node resolves imports and package scope from the script's path; each checker spawns only `git`
  (`execFileSync('git', …)`), so nothing under `pr/` is loaded. `GITHUB_ACTIONS` is set and the base
  is non-empty, or `defaultBase` exits 2 (fails closed). `STATUS_BRANCH` comes through `env:`, as
  `ci.yml` passes it. A skip reaches a checker only through `detect`'s literal `true`/`false`
  outputs `skip_feature_map` and `skip_changelog`, and `detect` sets `changed=true` whenever either
  is `true`, so a honoured skip is always an approved run. `verifiers` passes a skip on only when
  `needs.detect.outputs.changed == 'true'` (an expression the lint pins) and its own re-read still
  finds the label, so a slip in `detect`'s invariant drops the skip rather than honouring it. A
  checker missing from `main`'s copy is a failure.
- **Output is data.** The runner prints each checker's output, stdout and stderr merged into one
  stream (`2>&1`), inside a random `::stop-commands::<token>` window, so a file name or line from the
  PR cannot issue a workflow command. It runs every checker and exits non-zero if any failed.

The `quality` steps stay: a fast signal on the same run as everything else, and the required check
until the maintainer adds the new ones. Removing the duplicates is a follow-up.

### (b) `detect`, and the wait on `verifiers`

1. `detect` (`contents: read`) lists changed paths with
   `git diff -z --name-only --no-renames "$BASE" HEAD` in `pr/` (both sides of a rename, unquoted,
   NUL-split), and matches them with `verifiers/.github/scripts/verifier-paths.mjs` against
   `verifiers/.github/verifier-paths`. It prints the matched paths inside a stop-commands window
   (one stream). It writes `changed=false` only as its last action, after every assertion passed,
   and only the literal `true`/`false`. It reads the PR's labels with `gh api` (the label names go
   to the skip outputs as literals, never printed outside the window).
2. `verifiers` runs with `if: ${{ always() }}` (never `!cancelled()`: a job skipped by its `if:` in
   a cancelled run reports success on a required check, security re-check 2) and
   `environment: ${{ (needs.detect.result == 'success' && needs.detect.outputs.changed == 'false') && 'verifier-none' || 'verifier-change' }}`:
   anything but a successful `detect` that wrote an explicit `false` waits on the protected
   environment, then runs the checkers. `verifier-none` has no protection rule. The lint pins the
   expression and the `if:`.
3. **The re-read after approval.** `verifiers`' first step, before anything reads `pr/`, reads
   `pulls/<n>` again. It fails if `.head.sha` is not the event's `head.sha` (the run is stale; a
   newer run owns the head), and keeps a skip only if its label is still in `.labels[].name`. So an
   old run approved late answers as today's labels do, and one on a moved head fails on its old
   commit (security re-check 3, S3). The lint pins it as the job's first step.

`.github/verifier-paths`, one glob per line: `.github/workflows/**`, `.github/scripts/**`,
`.github/verifier-paths`, `.github/audit-exceptions.json`, `.github/dependabot.yml`,
`.github/mermaid-check/**`, `.claude/hooks/**`, `.claude/settings.json`, `.husky/**`,
`.squawk.toml`, `.gitleaks.toml`, `**/.gitattributes`, `pnpm-workspace.yaml`, `package.json`,
`apps/*/package.json`, `packages/*/package.json`.

_Narrowed 2026-12-22 ([dx-narrow-verifier-list.md](./dx-narrow-verifier-list.md)): the manifests,
`dependabot.yml` and all of `.github/mermaid-check/` but `check-mermaid.*` left the list. The commands CI runs from the
manifests are pinned by `check-gate-commands.mjs` instead._

The environment's reviewer is the maintainer; "Prevent self-review" stays **off**, because the PR's
author is the maintainer's account. Each new run waits again, so an approval binds to one head.

**Unverified, each with its probe (run on the first PRs after merge, results into SECURITY.md):**

1. A `pull_request_target` check attaches to the PR's head commit and the ruleset's picker offers it.
   Probe: `gh pr checks` on the next PR; the ruleset UI.
2. Whether a same-named job from a PR's own new workflow (`on: pull_request`, a job named `verifiers`
   that passes) satisfies the required check while the real one waits; the ruleset
   pins `context` + `integration_id` (the Actions app), not the workflow. Probe: a throwaway PR adding
   `.github/workflows/fake.yml`, then `gh api repos/{o}/{r}/commits/<sha>/check-runs` and
   `gh pr view --json mergeStateStatus`. That PR's real `verifiers` waits regardless, since it
   adds a workflow; if the fake satisfies the rule, the residual says so. Also a `verifiers` check
   run and a commit status that workflow creates through the API (`checks: write`, `statuses: write`).
3. The conclusion of `verifiers` when its run is cancelled while `detect` runs (`gh run cancel`,
   then `gh api repos/{o}/{r}/commits/<sha>/check-runs` and `mergeStateStatus`): must not be
   `skipped` or `success`; expected: waiting on `verifier-change`. Also cancelled from another
   workflow that joins the `verifiers-<n>` concurrency group with `cancel-in-progress: true`.
4. The runner's system git config (`git config --system --get-regexp '^filter\.'`): moot under
   `GIT_CONFIG_NOSYSTEM`, recorded for the header.
5. Queued and stale runs (C4/S3). (i) A PR on no verifier path, opened with labels and then pushed
   to: `gh run list --workflow verifiers.yml` and the head's check-runs show no run waiting and a
   green `verifiers` (Acceptance 3). (ii) A verifier-path PR: add `docs-skip-changelog`, remove it,
   then approve the older run: it runs without the skip (or fails on a moved head), and
   `mergeStateStatus` follows the newest run's result.

### (c) `.claude/hooks/guard-verifiers.mjs` (next PR)

_Superseded by [dx-verifier-label-and-hook.md](./dx-verifier-label-and-hook.md), which built (c) and
added the CI label; the sketch below is kept as it was reviewed._

A best-effort tripwire, not a boundary (header and SECURITY.md say so, and name its bypasses:
scripts, `curl` with `gh auth token`, `node -e`). Registered for `Edit|Write|MultiEdit|NotebookEdit`
and `Bash`; exits first under CI (`review-prefetch.sh`'s pin covers it: `SETTINGS_SHA256`,
`PINNED_HOOKS`, SECURITY.md's pinned-hooks list).

- The list is read from the main checkout (`git rev-parse --git-common-dir`'s parent), not
  `$CLAUDE_PROJECT_DIR`, which may be an editable worktree. Missing or unreadable list → `ask`.
- An edit tool's `file_path` / `notebook_path` is matched only when its repository (git common dir,
  walking up to an existing ancestor for a new file) is this repo's; the board folder never matches.
  Match → `ask`.
- Bash, through the existing lexer (`shell-commands.mjs`): `ask` only when a **write target** is a
  verifier path (a redirect target, the `sed -i` file, a `mv`/`cp` destination, an `rm` argument,
  `git apply`/`patch`/`git checkout --` paths); reading or logging a verifier is untouched.
- Bash `deny`: `gh api` on `pending_deployments`, `environments/`, `rulesets`,
  `branches/*/protection` unless plainly a GET (`-X`/`--method` in every spelling, and `-f`/`-F`/
  `--input`/`--field` imply POST); `gh api graphql` naming `approveDeployments`,
  `reviewDeployments`, `RepositoryRuleset` or `BranchProtection`; `gh pr merge … --admin`; a
  `git push` whose refspec targets `main`; `gh pr edit --add-label docs-skip-*` and the labels API; `gh run cancel` and `gh run rerun` on
  `verifiers.yml` runs.
- `hooks.test.sh` gains a three-way helper (allow/ask/deny); today's `guard()` folds `ask` into allow.

## File-by-file changes (this PR)

| File                                         | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/verifiers.yml`            | new: `detect`, then `verifiers` (environment-gated); header: threat model, the never-list                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `.github/scripts/run-base-verifiers.sh`      | new: the checker list, the hardened env, stop-commands window, run-all; with `verifier-lib.sh`, `verifier-detect.sh`, `verifier-reread.sh` (Implementation notes)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `.github/scripts/verifier-paths.mjs`         | new: NUL-split path list × glob list → `true`/`false`; no dependency                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `.github/scripts/run-base-verifiers.test.sh` | new, on `scratch-git.sh`: head-edited checker not the one run; missing checker fails; rename out, unicode, space, newline, leading `-` paths; symlinked data file read as text; `-diff` attribute ignored; a skip label sets `changed=true` and reaches a checker only through the literal outputs and the re-read; a stale head fails the re-read; one failure does not stop the others; static lint of `verifiers.yml` (no `${{` in `run:`, no cache/artifact/setup-node/pnpm/npx, `branches: [main]`, `always()`, `cancel-in-progress: false`, the `needs.detect.result` expression, the skip's `changed == 'true'` guard, labels read with `gh api …/pulls/<n>` and never from `github.event`, the re-read as `verifiers`' first step, `GH_TOKEN` only in `env:`, permissions, no hardening on the checkout step) |
| `.github/verifier-paths`                     | new: the list                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `package.json`                               | `guards:test` gains the self-test                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `.github/SECURITY.md`                        | Supply chain: the base-copy verifier, why its one `pull_request_target` is safe and what it must never gain; residuals: same account, admin bypass `always`, same-named check (probe result), `main`'s cache scope as a third entrant to the existing cache residual                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `AGENTS.md`                                  | "Local hooks vs CI merge-gates": `verifiers`, not required until the ruleset names them; "retarget, then push" beside the label rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `ci.yml`                                     | the "not a security boundary" comment points at `verifiers.yml`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `docs/changelog/<fragment>.md`               | the fragment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

About 300 changed lines of code and config, tests not counted.

## Test plan

- `run-base-verifiers.test.sh` in `guards:test`: each failure beside its passing twin; each guard
  probed by breaking it in a copy and counting red cases.
- `actions:check` covers the new workflow's pins.
- After merge, owed and listed under the PR's "Owed by the maintainer": the five probes above.

## Risks / rollback

- **The pwn-request pattern.** No PR code runs, the token reads only, no secret is in reach, no cache
  is written; the static lint fails a later edit that adds an install, a cache or an interpolation,
  and the workflow is itself a verifier path.
- **Every ops and Dependabot workflow PR waits for a click.** Intended; Needs a decision 1.
- Rollback: revert. The `quality` steps are untouched.

## Out of scope / deferred

- (d) a separate agent identity, and CODEOWNERS with it; removing the admin bypass: the maintainer's.
- The forward-only and Squawk guards are inline bash in `ci.yml`; moving them into scripts so
  `verifiers.yml` can run `main`'s copy is a follow-up row.
- Dropping `cache: pnpm` from `migrate.yml` (now three entrants to that residual): a row.
- Removing the duplicated `quality` steps once the new checks are required.
- Action pins stay in `quality` (`--resolve` needs the network and the subject is the PR's own YAML).

## Owed by the maintainer

0. _(Added and done 2026-12-18.)_ Create the Actions policy (Settings → Actions → Policies) that
   allows `pull_request_target` for `verifiers.yml`, after a security read of it, then
   `gh workflow enable verifiers.yml`. The policy names `verifier-label.yml` too.
1. Create two environments: `verifier-change` (required reviewer: the maintainer; "Prevent
   self-review" off; no secrets) and `verifier-none` (no rules).
2. After the probes, add `verifiers` to "Protect Main"'s required checks.

## Decided

1. **The path list is the broad one** above: every workflow, guard, hook and manifest PR, Dependabot's
   included, waits _(maintainer, 2026-12-17)_. _Amended: manifests no longer wait; a small guard pins the
   commands CI runs from them and the install-script list (maintainer, 2026-12-22)._
2. **"Protect Main"'s admin bypass stays** until the agents move to their own GitHub identity; it is
   then removed or limited to pull requests in that move's ops PR _(maintainer, 2026-12-17)_.

## Implementation notes (the (a)+(b) PR)

Where the build differs in form from the design above; the behaviour is the design's.

- The shared shell is `verifier-lib.sh`, not `verifier-git-env.sh`: besides the git hardening it holds
  the resolver (`verifier_checkout_pr`), the live PR read (`verifier_pr_state`) and the window. `detect`
  runs `verifier-detect.sh`; the re-read is `verifier-reread.sh`.
- The re-read is `verifiers`' first step **after the checkout of `main`'s copy** (it needs the script);
  nothing of the PR is read before it. The lint pins it as the first `run:` and the runner as the last.
- A skip reaches the re-read only as `needs.detect.outputs.changed == 'true' && <skip> || 'false'`, and
  the runner only through the re-read's outputs; both expressions are linted.
- Before the maintainer creates `verifier-change` with a reviewer, GitHub creates it on first use with
  no rule, so the wait does nothing yet (the workflow's header says so).
- **Unbuildable runs fail fast** (PR round 1, correctness C2 and security S4). GitHub builds no merge
  ref for a PR that conflicts with `main`, and a push during `detect` moves the ref to a newer head.
  Either way `detect` would fail and park `verifiers` on approval, holding the group, on PRs that
  touch no verifier path. So when the merge ref is not built on the event's head and the API shows a
  moved head or `mergeable: false`, `detect` succeeds with `unbuildable=true` (and `changed=true`, no
  skips). The environment expression sends that run to `verifier-none`, and the re-read fails it
  first, before reading the API, so it is red and never green (a force-push back to the old head
  cannot pass it). `mergeable: null` with the head unchanged still fails `detect`, which waits.
- **Attributes from the base from the checkout on** (C1, S1): `attr.tree` is set and read back before
  `git checkout`, so the PR's `eol`/`text`/`working-tree-encoding` never shape the files a checker
  reads. Each script opens the stop-commands window first, with stderr joined to stdout, so git's own
  messages naming a PR path are inside it.
- **The lint is an allowlist** (S2, C4): every line a plain `key:` line, every key one the workflow
  uses, every `${{` line one of an exact list. A static check covers the four checkers, what they
  import, and the scripts (S3).

## Review-response log

### Plan round 1 (2026-12-17): correctness-reviewer (Opus) P0 2 · P1 6 · P2 6; security-reviewer (Opus) P0 3 · P1 5 · P2 5

Every P0 and P1 was checked against the code before revising. Two lenses found several of the same
holes; each is listed once with both sources.

| #   | Finding (lens)                                                                                                    | Verdict             | Change                                                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------- |
| 1   | `if: changed == 'true'` turns a failed `detect` into a skipped, passing `verifier-change` (C1, P0)                | holds               | `!cancelled()` + environment chosen by an explicit `'false'`; `changed=false` written last               |
| 2   | A stacked PR is judged against its parent branch and keeps its pass after a retarget (C2, S1, P0)                 | holds               | `branches: [main]`, `edited` in types, full recompute, no skip by event; AGENTS.md "retarget, then push" |
| 3   | PR file names reach a `run:` line through job outputs; printed names can issue workflow commands (S2, P0)         | holds               | outputs carry only `true`/`false`; no `${{ }}` in `run:`; stop-commands window; lint                     |
| 4   | `--name-only` quotes non-ASCII and shows only a rename's destination (C3, S3, P0)                                 | holds               | `-z --no-renames`, `quotePath=false`; fail closed; hostile-name cases                                    |
| 5   | A checker renamed away is then skipped green forever (C3, P1)                                                     | holds               | a missing checker fails; implementation lands after #1111, so no optional entry                          |
| 6   | Skip labels give the same pass as editing a checker (C4, S8, P1)                                                  | holds               | superseded at the fix re-check (A): `verifiers` reads no skip label; hook denies adding one (c)          |
| 7   | A PR `.gitattributes` `-diff` hides lines from hold-the-bar (C5, P1)                                              | holds               | `attr.tree=<base>`, git ≥ 2.42 asserted; `**/.gitattributes` is a verifier path                          |
| 8   | Fetch depth and the asynchronous merge ref unspecified; `resolve-pr-base.sh` cannot be reused (C6, P1)            | holds               | full history asserted; own resolver with bounded retry, no fallback                                      |
| 9   | Hook Bash heuristics stall gate runs that log output, and miss GraphQL, implied POST, worktree paths (C7, S5, P1) | holds               | lexer write-targets only; full deny list; common-dir path matching; "tripwire" wording                   |
| 10  | A same-named job may satisfy the required check; the admin bypass skips it (C8, S4, P1)                           | holds as unverified | probe 2; residual in SECURITY.md; Needs a decision 2; deny `--admin` and push to `main` in (c)           |
| 11  | `main`'s cache scope: a code-execution slip could poison the cache `migrate.yml` restores (S6, P1)                | holds               | no cache/artifact/setup-node, linted; SECURITY.md residual; row for `migrate.yml`                        |
| 12  | Checkout follows PR symlinks into runner files; system `filter.lfs` may smudge (S7, P1)                           | holds               | `core.symlinks=false`, `NOSYSTEM`, `GLOBAL=/dev/null`, LFS skip; symlink case                            |
| 13  | `.gitleaks.toml`, `pnpm-workspace.yaml`, mermaid-check, other manifests missing from the list (S8, P1)            | holds               | added                                                                                                    |

P2s, all taken at plan stage: a per-PR concurrency group (C9); the three-way hook test helper (C10);
the settings pin, `PINNED_HOOKS` and CI no-op for (c) (C11, S); a static lint of the workflow (C12);
the extra manifests and Dependabot's wait named in Needs a decision (C13); symlinks (C14, folded
into 12); per-job permissions and `env:` for the branch name (S).

**Outside the diff:** "Protect Main" has an admin bypass in mode `always` (S). AGENTS.md's "enforced
since DX-5(a)" does not mention it. Not this PR's to change: Needs a decision 2.

### Plan fix re-check (2026-12-17): correctness P0 0 · P1 2; security P0 0 · P1 2

Every round-1 P0 and P1 is closed, except security 8's skip-label half (A below). The fixes
introduced four P1s; all **hold** and are fixed:

| #   | Finding (lens)                                                                                                                                                                 | Verdict | Change                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | `attr.tree=<base>` cannot be job env (the base is a step's result), and an empty value silently re-reads the PR's `.gitattributes` (C, P1)                                     | holds   | set after the resolver, validated as 40 hex, asserted equal to `HEAD^1` before any diff; the self-test goes through the runner's own setup              |
| R2  | `GIT_CONFIG_GLOBAL=/dev/null` as job env likely breaks `actions/checkout`'s global config writes (C, P1, unverified for checkout itself)                                       | holds   | hardening sourced by the scripts after checkout, never on the checkout step (linted); `GIT_CONFIG_GLOBAL` is a fresh empty file under `$RUNNER_TEMP`    |
| A   | Labels belong to an event, not a commit: two runs on one head (a re-run replays the old payload) can pair a skipped-green `verifiers` with a passing `verifier-change` (S, P1) | holds   | one required check: `verifier-change` folded into `verifiers` as its environment; skip labels are not read at all, so every run on a head answers alike |
| B   | The environment expression did not require `detect` to have succeeded; outputs survive a later failed step (S, P1)                                                             | holds   | `needs.detect.result == 'success' &&` in the expression (linted); checker and `detect` output merged into one stream inside the window                  |

### Plan fix re-check 2 (2026-12-17): correctness P0 0 · P1 1; security P0 0 · P1 1

R1, R2, A and B are closed. The fold introduced two P1s; both **hold** and are fixed:

| #   | Finding (lens)                                                                                                                                               | Verdict | Change                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| C2  | With skip labels ignored, a PR using the documented `docs-skip-feature-map` (21 merged PRs) can never pass the required `verifiers` (C, P1)                  | holds   | `detect` reads labels live (API, `pull-requests: read`); a skip sets `changed=true`, so it is honoured only in an approved run; labels trigger |
| S2  | `if: !cancelled()` on the single required job: a run cancelled mid-`detect` may leave `verifiers` skipped, which passes a required check (S, P1, unverified) | holds   | `if: always()`, linted; probe 3; (c) denies `gh run cancel` / `rerun` on `verifiers.yml`                                                       |

### Plan fix re-check 3 (2026-12-17): correctness P0 0 · P1 2 · P2 2; security P0 0 · P1 1 · P2 2

Past the cap, by the maintainer's answer (one more fix-only re-check, effort medium). C2 and S2 are
closed. Three P1s hold; per the maintainer's answer they are fixed here with no further lens
round, and the maintainer reads the fix:

| #   | Finding (lens)                                                                                                                                                              | Verdict | Change                                                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| C3  | The file table's self-test row still said "a skip label changes nothing" and linted `!cancelled()` (C, P1)                                                                  | holds   | the row specifies the forced `changed=true`, `always()` and the re-read                                                                          |
| C4  | `always()` + `cancel-in-progress: true`: every superseded run parks a `verifiers` waiting for approval, even with no verifier path; "cancel again" is denied by (c) (C, P1) | holds   | `cancel-in-progress: false`; probe 5 (i)                                                                                                         |
| S3  | Same root: a surviving superseded run that read a since-removed skip label can be approved and finish green, last on the SHA (S, P1)                                        | holds   | `verifiers` re-reads the head SHA and labels after approval, fails on a moved head, keeps a skip only if its label remains; linted; probe 5 (ii) |

P2s, all one-liners taken: the probe count; `GH_TOKEN` in `env:`; the `pulls/<n>` endpoint; a skip
needs `changed == 'true'` on the `verifiers` side. Probe 3 records the expected waiting state.
