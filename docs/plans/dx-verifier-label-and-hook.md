# DX — a pull request that changes a verifier is labelled by CI, and agents cannot merge or approve it

_Ops improvements list, row 2, part (c), widened by the maintainer's verifier-change rule
(2026-12-17). Parts (a) and (b) shipped in #1119 on the plan
[dx-verifier-integrity.md](./dx-verifier-integrity.md); its § (c) is the sketch this plan replaces._

## Goal

Since #1119, `verifiers.yml` runs the pull request's diff checkers from `main`'s copy, and a pull
request that touches a verifier path (the list in `.github/verifier-paths`) waits for the
maintainer's approval before they run. Two things are still left to an agent's memory:

1. **Which pull requests are verifier changes.** The maintainer asked that every such pull request
   carry the `verifier-change` label, so it is visible in the PR list and every report names it.
   Today a lane adds the label by hand, or forgets to.
2. **That an agent never merges or approves one.** A verifier change merges only after the
   maintainer's own approval. Every agent acts through the maintainer's GitHub account, so GitHub
   cannot tell an agent's merge, review approval or environment approval from the maintainer's.

This PR makes both deterministic:

- **(i) CI applies the label.** A new workflow, `verifier-label.yml`, adds `verifier-change` to any
  pull request whose changed files match `main`'s path list, at creation, on every push, and again
  when someone removes it. No judgement, no agent.
- **(ii) A local hook refuses the agent's side.** `.claude/hooks/guard-verifiers.mjs`, a
  `PreToolUse` hook in every agent session of this project whatever account it runs as, denies
  merging a verifier pull request without the maintainer's recorded approval (on the head it reads),
  approving one, approving the `verifier-change` environment, and the calls that would dismantle (b)
  or the label (the ruleset, branch protection, environments, the workflow, the label itself). An
  edit to a verifier path is surfaced before it happens (a notice; decision 1).

**What this does not close.** The hook is a guard on agents that run this repo's hooks, not a
security boundary: a script run by name, `curl` with `gh auth token`, `node -e`, an existing `gh`
alias, or a session started outside this project all get past it; so does any agent that writes
the board's approval record itself, or edits the `board.py` the hook asks (S1 below). Its integrity
check (Acceptance 6) catches a stale copy, not tampering: an agent can edit the main checkout's
hook or move its local `origin/main`, and a branch's own `.claude/settings.json` can drop the hook
for sessions in that worktree (plan re-check R1, R2). The maintainer's account still holds the "Protect
Main" admin bypass. The boundary is part (d), the agents' own GitHub identity (the maintainer's, not
built here). The hook's header and SECURITY.md say so.

Roadmap alignment (2026-12-17): checked against the private roadmap; nothing to add here. It advances
no `docs/plan.md` row: ops work from the maintainer's prioritized list (`tech-debt` label).

## Acceptance

_**Criterion 1 is proved only after the merge.** GitHub blocks `pull_request_target` on public
repositories by default since 2026-12-02. Since 2026-12-18 an Actions policy allows it for exactly
`verifiers.yml` and `verifier-label.yml`, and `verifiers` is enabled (not yet a required check).
`verifier-label.yml` runs from `main`, so it first labels the first pull request after this merges.
Criteria 3–6 (the hook) need neither workflow: the hook reads the pull request's files itself. Until
that first run, whoever opens a verifier pull request adds the label by hand._

1. A pull request into `main` whose changed files (both names of a rename) match a verifier path
   gets `verifier-change` from `verifier-label.yml` on `opened`, `synchronize`, `reopened`, `edited`
   (a retarget to `main`) and `unlabeled`. That workflow has its own concurrency group, so a
   `verifiers` run parked on approval never delays it. A pull request whose file list GitHub cannot
   return in full (more files than the API lists) is labelled. A pull request that matches nothing
   is not labelled, and CI never removes a label.
2. `verifier-label.yml` checks out only `main`'s copy, reads the pull request only through the API
   (file names, as data), runs one fixed POST, and holds exactly `contents: read` and
   `pull-requests: write`. Its self-test lints all of it. `verifiers.yml` is unchanged.
3. In an agent session (no `CI`/`GITHUB_ACTIONS`), for a pull request in this repository, each of
   these is denied, every spelling pinned in `hooks.test.sh` beside an allowed twin:
   - `gh pr merge` without an explicit number or URL, or without `--match-head-commit <sha>` equal
     to the head the hook reads; `--auto` and `--admin` on any pull request;
   - `gh pr merge` on a verifier pull request (it carries the label, or a changed file matches
     `origin/main`'s list), unless the board answers that the maintainer's approval is in force for
     that head;
   - `gh pr review --approve`/`-a` on a verifier pull request;
   - `gh api` with any method but GET on `…/pulls/<n>/merge`, `…/pulls/<n>/reviews` (unless a
     visible `event` field is `COMMENT` or `REQUEST_CHANGES`: an event in a file, `--input` or
     stdin denies) and `…/reviews/<id>/events`, `…/pending_deployments`, `…/environments…`,
     `…/rulesets…`, `…/branches/<b>/protection…`, `…/actions/workflows/<id>/disable`,
     `…/actions/permissions…`, `…/actions/runs/<id>/…` and `…/actions/jobs/<id>/rerun` of a
     `verifiers` or `verifier-label` run, `…/git/refs/heads/main`, `…/issues/<n>/labels` (PUT, or a
     DELETE of all or of `verifier-change`), `…/labels/verifier-change`;
   - `gh api graphql` whose query names `mergePullRequest`, `enablePullRequestAutoMerge`,
     `addPullRequestReview`, `submitPullRequestReview`, `approveDeployments`, `reviewDeployments`,
     a ruleset or branch-protection mutation, or a label removal, deletion or update; and any
     `gh api graphql` that reads its query from a file or stdin, or whose query word is not a
     literal (a `$`, a backtick or a command substitution in it);
   - `gh pr edit` / `gh issue edit` removing `verifier-change` (any spelling, comma lists
     included); `gh label delete|edit verifier-change`;
   - `gh workflow disable` of `verifiers` or `verifier-label`; `gh run cancel|rerun|delete` of one of
     their runs (a `--job <id>` rerun resolves the job's run);
   - `gh alias set|import`;
   - `git push` from this repository whose destination is `main` (every refspec form, `--delete`,
     `--all`, `--mirror`, and a bare push from a checkout on `main`).
4. Once a command is found to need a lookup or a lexical deny, every failure denies: a lookup that
   errors, times out or answers anything unexpected, and an exception inside the hook. The hook
   answers within one overall deadline (12 s), well inside its registered timeout (30 s), because
   Claude Code lets a command through when a hook times out. Malformed input, or an error before
   anything guarded is recognized, allows, as the sibling guards do.
5. Under `CI` or `GITHUB_ACTIONS` the hook exits before importing anything or starting a
   subprocess, and its registration skips it in the shell first.
6. The hook that runs is `main`'s: the registration starts the main checkout's copy, and the hook
   compares its own file and each module it imports with `origin/main`'s blobs; on any difference it
   denies every guarded action, naming the file.

## Design

### (i) `verifier-label.yml`

```yaml
name: verifier-label
on:
  pull_request_target:
    branches: [main]
    types: [opened, synchronize, reopened, edited, unlabeled]
permissions: {}
concurrency:
  group: verifier-label-${{ github.event.pull_request.number }}
  cancel-in-progress: true
jobs:
  label:
    name: label
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
    steps:
      - uses: actions/checkout@<pin>
        with:
          path: verifiers
          persist-credentials: false
      - name: Label a verifier change
        env:
          GH_TOKEN: ${{ github.token }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
        run: bash verifiers/.github/scripts/verifier-label.sh
```

`verifier-label.sh` opens the stop-commands window (`verifier-lib.sh`), checks `PR_NUMBER` is digits,
then reads `pulls/<n>` (`changed_files`) and `gh api --paginate pulls/<n>/files` (each `filename` and
`previous_filename` as one JSON string per line). `verifier-paths.mjs --json` matches them against
`main`'s list. If the API returned fewer files than `changed_files`, or the match answers `true`, it
runs one `gh api --silent -X POST repos/$GITHUB_REPOSITORY/issues/$PR_NUMBER/labels -f
'labels[]=verifier-change'`. Any failure fails the job (red, not required).

- **Why its own workflow** (review C1, C8): `verifiers.yml`'s per-PR group holds every newer run
  while one waits on approval, which is the normal state of a verifier pull request, so a label job
  there would not run again until the maintainer approved. Reading files from the API also labels a
  pull request that conflicts with `main`, where `detect` builds no tree.
- **`cancel-in-progress: true` is safe here**: nothing parks, and the POST is idempotent.
- **A label added with `GITHUB_TOKEN` starts no run**, so there is no loop; `labeled` is not a
  trigger.
- **The lint** (`verifier-label.test.sh`, new, in `guards:test`) is an allowlist in the style of
  `run-base-verifiers.test.sh`'s: one trigger, the five types, `branches: [main]`, one job with exactly
  the two permissions, one pinned checkout into `verifiers/` without `ref:` and without credentials,
  one `run:` of the one script, no `${{` outside the exact lines above, no cache, artifact, setup or
  installer. Each rule is probed by breaking a copy. The script's cases use a stub `gh` and assert its
  exact argv: no match, a match, a rename out of a verifier path, a short file list, `PR_NUMBER`
  non-digits, an API failure.
- **The label name** is `VERIFIER_LABEL` in `verifier-paths.mjs`, which the hook imports. The shell
  script cannot import it, so the self-test pins the script's literal to the constant (and
  `board.json` names it a third time, outside this repo).

### (ii) `.claude/hooks/guard-verifiers.mjs`

**Registration.** On `Bash` beside the three guards, and on `Edit|Write|MultiEdit|NotebookEdit`,
each as `[ -n "$CI$GITHUB_ACTIONS" ] || node "<main checkout>/.claude/hooks/guard-verifiers.mjs"`,
the main checkout found with `git -C "$CLAUDE_PROJECT_DIR" rev-parse --path-format=absolute
--git-common-dir` (review S2: a worktree session would otherwise run its branch's copy). Timeout 30 s.

**Order of work.**

1. Exit under CI. Parse the input; malformed → allow.
2. Classify. Bash: dynamic imports of `lex`/`invocations`/`unsafeRefDestination` from
   `guard-main-checkout.mjs` and `commands` from `shell-commands.mjs`; walk every command. Edit
   tools: resolve the path's repository (its git common dir, walking up to an existing ancestor).
   Nothing guarded → allow. From here on `committed = true`, and the outer `catch` denies.
3. Integrity (Acceptance 6): `git hash-object` of the hook and each module it imports against
   `git rev-parse origin/main:<path>` in the main checkout. A difference denies a guarded Bash
   action (the Edit notice does not need it).
4. Lexical denies need no network.
5. Lookups share one deadline (12 s from start; each call gets what is left, at most 6 s). A test
   seam may only lower it.

**Which repository and which pull request** (review C3, S3). The repository is the command's `-R` /
`--repo` / URL, else a `GH_REPO=` assignment directly on the call (a value that is not a literal counts
as ours), else the directory the command runs in. `GH_REPO=` anywhere else (an earlier `export`, the
hook's own environment, a heredoc or a `--body`) can only make the answer "ours", never "another
repository": it may not reach the call. The directory is
taken from `invocations()` (which follows `cd` and `git -C`), else the hook input's `cwd`. A
directory whose git common dir is not this repository's → not ours, allow. An `unsure` directory
counts as ours. Owner/name pairs are compared case-insensitively, after dropping a host and a
`.git` suffix. `invocations()` today records `gh` only for `gh pr checkout`; it gains a record for
every `gh` call with its arguments, and the main-checkout guard keeps acting only on `checkout`.
The pull request must be named by number or URL (`gh pr merge`/`review`); a branch or no argument is
denied with "name the number". Value-taking flags (`-t`, `-b`, `-F`, `-A`, `--subject`, `--body`,
`--body-file`, `--author-email`, `--match-head-commit`, `-R`) are skipped when finding it (C7).

**The merge.**

- Read `pulls/<n>` (head SHA, labels, `changed_files`) and `gh api --paginate pulls/<n>/files`
  (`filename`, `previous_filename`), always with `-R <owner/name>` (C10). Fewer files than
  `changed_files` counts as a verifier pull request.
- `--match-head-commit` must equal the head just read; otherwise deny, printing the head so the
  agent can retry. GitHub then refuses the merge if the head moves after the check, which closes
  `git push && gh pr merge` in one command (C4, S3).
- Not a verifier pull request → allow. A verifier pull request → the board:
  `python3 -I <board>/tools/board.py pr <n> approved`, `<board>` the sibling
  `<main repo folder>-board/`. Allowed only when it exits 0 (an in-force `pr/<n>/approved` record
  sourced from the maintainer, decision 2). No board, no such command (argparse exits 2), a timeout,
  any other exit → deny. The record names no head: `--match-head-commit` binds the merge to the head
  read here, but an approval given at an older head still counts after a push (residual, filed with
  N2).

**The approve.** `gh pr review --approve|-a` on a verifier pull request → deny (same lookup, no
board).

**Runs.** `gh run cancel|rerun|delete <id>` → `gh run view <id> --json workflowName`; `--job <id>` →
`gh api …/actions/jobs/<id>` (`run_id`) first. `verifiers` or `verifier-label` → deny. Any other
workflow → allow (lanes rerun CI jobs routinely).

**`gh api` methods** (C7). The method is `-X`/`--method` in any spelling and case; without one, a
field flag (`-f`, `-F`, `--field`, `--raw-field`, `--input`) means POST. `-X GET` with fields is a GET.

**`git push`.** Only from a directory of this repository (`invocations()`'s `dir`). Destination
checked with `unsafeRefDestination` (one matcher, not two).

**Edit tools.** A path inside this repository that matches the list gets the notice (Needs a
decision 1): no `permissionDecision` at all (an `allow` would skip the permission prompt and make the
edit more permissive than today, review C12), only a `systemMessage` naming the path and the label,
in every session (decision 1). The board folder and other repositories never
match. No network, no subprocess but `git`.

**No escape hatch.** The siblings take a leading `MAT_PLAN_ALLOW_…=1`; this one does not, because an
agent could type it. A person runs these actions from their own terminal.

### Tests

`hooks.test.sh` gains a four-way helper (`deny`/`ask`/`notice`/`none`, asserting the decision key is
absent for the last two), a stub `gh` that answers per case and records its argv (so `-R` is
checked), and a stub board at the temp repo's sibling `<name>-board/tools/board.py`. Cases: every
deny spelling in Acceptance 3 beside its allowed twin (an ordinary merge with the right head, a GET
on `…/rulesets` with `-X GET -f`, `gh pr review --comment`, `gh run rerun --job` of a CI job,
`git push origin feat/x`, `git -C <other repo> push origin main`, a GraphQL read naming
`RepositoryRuleset`); labelled-only, files-only and rename-out verifier pull requests; a short file
list; `cd <repo> && gh pr merge N` from the board's directory (the stub sees `-R`); stubs that each
answer correctly after about 5 s → deny in under 13 s wall time (the 12 s deadline, not one call's
6 s cap, does the denying); a lookup printing junk → deny; a broken
`verifier-paths.mjs` in the fixture → deny on a merge; the board missing, answering `approved` for
another head, or exiting 0 with other text → deny; an exact answer → allow; a guard file differing
from `origin/main` → deny; wrappers (`env`, `bash -c`, `xargs`) reach the classifier; `CI=1` with
trap `gh`/`git`/`python3` binaries on `PATH` → no output and no marker (S8); an Edit in a worktree,
the main checkout, the board folder and outside every repo. The registered-hooks test gains this
hook.

## File-by-file changes

| File                                         | Change                                                                                                                                                                                                     |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/verifier-label.yml`       | new                                                                                                                                                                                                        |
| `.github/scripts/verifier-label.sh`          | new                                                                                                                                                                                                        |
| `.github/scripts/verifier-label.test.sh`     | new: the lint, its probes, the script's cases                                                                                                                                                              |
| `.github/scripts/verifier-paths.mjs`         | exports `VERIFIER_LABEL`, `parseList`, `matches`; `--json` input; `main()` only as entry point (realpath compare, as `guard-main-checkout.mjs`)                                                            |
| `.github/scripts/run-base-verifiers.test.sh` | nothing, unless the entry-point change needs a line                                                                                                                                                        |
| `.claude/hooks/guard-verifiers.mjs`          | new                                                                                                                                                                                                        |
| `.claude/hooks/guard-main-checkout.mjs`      | `invocations()` records every `gh` call with its args; its own verdict unchanged                                                                                                                           |
| `.claude/hooks/hooks.test.sh`                | the four-way helper, the stubs, the cases above                                                                                                                                                            |
| `.claude/settings.json`                      | the two registrations                                                                                                                                                                                      |
| `.github/scripts/review-prefetch.sh`         | `SETTINGS_SHA256`; `PINNED_HOOKS` gains `guard-verifiers.mjs` only (S8, C5)                                                                                                                                |
| `package.json`                               | `guards:test` gains `verifier-label.test.sh`                                                                                                                                                               |
| `.github/SECURITY.md`                        | Supply chain: `verifier-label.yml`'s write token; the pinned hooks: this one fires in the review model job on Edit and relies on its exits there, runs `gh`, `git` and `python3` outside CI; its residuals |
| `AGENTS.md`                                  | "Hooks always run": the verifier guard, one line                                                                                                                                                           |
| `docs/plans/dx-verifier-integrity.md`        | § (c) points here                                                                                                                                                                                          |
| `docs/changelog/<fragment>.md`               | the fragment                                                                                                                                                                                               |

About 450 changed lines of code and config, tests not counted.

## Risks / rollback

- **A write token in a `pull_request_target` workflow.** The job checks out only `main`'s copy, reads
  the pull request only as API data (file names through main's matcher), runs one fixed POST whose
  inputs are a digit-checked number and a literal, holds no secret and no cache, and the lint pins
  all of it.
- **A false deny blocks a merge.** On a verifier pull request, a missing `--match-head-commit`, or
  an unreadable GitHub; the deny says what to add. Lanes already merge with `--match-head-commit`.
- **The main checkout's hook goes stale** after a hook change merges, until someone pulls `main`
  there: the integrity check then denies guarded actions, naming the pull.
- Rollback: revert. (a) and (b) are untouched.

## Out of scope / deferred

- **Bash write targets** (a redirect, `sed -i`, `mv`, `cp`, `git apply` into a verifier path): the
  sketch had them `ask`. They need a write-target reader the lexer does not have; the label, the wait
  in (b) and the merge deny already gate the change. A tech-debt row.
- **Denying `docs-skip-*` labels**, in the sketch: lanes add them on ordinary PRs, and on a verifier
  pull request (b) honours a skip only in a run the maintainer approved. Dropped.
- **The settings files that switch hooks off** (`.claude/settings.local.json`,
  `~/.claude/settings*.json`, review S6): agents edit the user settings for permissions, so a deny
  there is not free. A tech-debt row.
- **The board's `approved` command** is the lab's (Needs a decision 2). Until it exists, every agent
  merge of a verifier pull request is denied, which is today's practice.
- (d), CODEOWNERS and the ruleset: the GitHub App's ops PR.

## Owed by the maintainer

- **An Actions policy** (Settings → Actions → Policies) that allows `pull_request_target` for
  `verifier-label.yml`, beside `verifiers.yml`'s, after one security read covering both files. This
  corrects the plan's first version, which said nothing was owed in GitHub settings. _Done
  2026-12-18: the policy targets exactly those two files._
- `verifier-label.yml` runs from `main`, so it first runs on the first pull request after this merges
  and the policy is active; that pull request is the
  probe that `pull-requests: write` may add a label, and the first Dependabot pull request the probe
  that Dependabot's token may. This PR is labelled by hand.

## Needs a decision

1. **Edit to a verifier path: a notice or an `ask`.** Answered _(maintainer, 2026-12-18, board
   #124)_: a notice, in every session. The label, the environment's wait and the merge deny gate
   the change before `main` (only the merge deny did while both workflows were blocked, before the 2026-12-18 policy). Built that way; the `ask` switch is gone.
2. **The board command.** Answered _(maintainer, 2026-12-18)_: the lab adds `board.py pr <n>
approved`, exit 0 when an in-force `pr/<n>/approved` record sourced from the maintainer exists,
   otherwise 1. Until it ships, the hook denies every agent merge of a verifier pull request.
3. **The approval record is written by agents** (review S1). The desk records the maintainer's word
   with `decide --source maintainer`, and nothing stops any agent from doing the same, so the one
   allow path is one an agent can open. The rule names that record as the control; part (d) is the
   fix. Stated as a residual here.

## Review-response log

### Plan round 1 (2026-12-17): correctness-reviewer (Opus) P0 0 · P1 6 · P2 4 (+5 P2, 1 NIT group); security-reviewer (Opus) P0 0 · P1 4 · P2 4 · NIT 2

Full reports: the board's `reviews/1115c-plan-{correctness,security}-a304d83b.md`.

| Id  | Sev | Verdict          | Resolution                                                                                                |
| --- | --- | ---------------- | --------------------------------------------------------------------------------------------------------- |
| C1  | P1  | holds            | Label moved to its own workflow and concurrency group, matched from the API                               |
| C2  | P1  | holds            | One 12 s deadline, 30 s registration, a wall-time test                                                    |
| C3  | P1  | holds            | Repository from `-R`/URL/`GH_REPO`/`invocations()`'s dir; always `-R` on lookups; number required         |
| C4  | P1  | holds            | `--match-head-commit` equal to the head read, required; board answer bound to the head; `--auto` denied   |
| C5  | P1  | holds            | `verifier-paths.mjs` not pinned; imported after the CI exit                                               |
| C6  | P1  | holds            | REST merge/review-events and the GraphQL mutations denied; GraphQL from a file denied                     |
| C7  | P2  | folded           | Value flags, `--job`, push only from this repo via `unsafeRefDestination`, explicit `-X GET`              |
| C8  | P2  | folded           | (a) API match labels conflicting PRs; (b) probe reworded; (c) `contents: read`                            |
| C9  | P2  | folded           | Moot for `verifiers.yml` (unchanged); the new workflow gets its own block-form lint and probes            |
| C10 | P2  | folded           | Always the paginated REST list with previous names; short list counts as a match                          |
| C11 | P2  | folded           | `committed` flag; the catch denies after recognition; broken-matcher test                                 |
| C12 | P2  | folded           | The notice carries no decision; the helper asserts it                                                     |
| C13 | P2  | folded           | Label-removal, `gh issue edit`, labels API, `gh label`, workflow disable added                            |
| NIT | —   | folded           | Exact board stdout; realpath entry point; GraphQL mutations only; a lowering-only test seam               |
| S1  | P1  | held as residual | The maintainer's rule names the record; Needs a decision 3; (d) is the fix                                |
| S2  | P1  | holds            | Registration runs the main checkout's copy; blob check against `origin/main`                              |
| S3  | P1  | holds            | As C3 and C4, plus `--auto` denied                                                                        |
| S4  | P1  | holds            | As C6                                                                                                     |
| S5  | P2  | folded           | Run, label, workflow, permissions, refs, alias spellings added; `gh secret`/`variable` named out of scope |
| S6  | P2  | filed            | Tech-debt row: the settings files that switch hooks off                                                   |
| S7  | P2  | folded           | As C2 and C11                                                                                             |
| S8  | P2  | folded           | Pin the hook only; SECURITY.md rewritten for the Edit registration; CI trap-binary test                   |
| N1  | NIT | folded           | As C9; `--silent` on the POST                                                                             |
| N2  | NIT | folded           | As C1 and C8                                                                                              |

Outside the diff (S, "found outside"): `review-prefetch.sh:51` checks that the CI-exit literal appears
in a pinned hook, not that it runs first. A tech-debt row.

### Plan re-check (2026-12-18, f7fce973, fix diff only, effort medium): correctness P0 0 · P1 0 · P2 4; security P0 0 · P1 0 · P2 3 · NIT 2

C1–C5 closed; C6 partly (an approve event read from a file is now N3, P2). S2–S4 closed; S1's residual
stated accurately. Full reports: the board's `reviews/1115c-plan-{correctness,security}-recheck-f7fce973.md`.

| Id  | Sev | Verdict | Resolution                                                                                           |
| --- | --- | ------- | ---------------------------------------------------------------------------------------------------- |
| N1  | P2  | folded  | The wall-time test's stubs answer correctly after ~5 s each, so only the 12 s deadline can deny      |
| N2  | P2  | folded  | `GH_REPO` from an earlier `export` or the hook's environment; owner/name compared case-insensitively |
| N3  | P2  | folded  | A `/reviews` POST denies unless a visible `event` is `COMMENT` or `REQUEST_CHANGES` (also R3)        |
| N4  | P2  | folded  | A GraphQL query word that is not a literal denies, as a query from a file does                       |
| R1  | P2  | folded  | "What this does not close": the integrity check catches a stale copy, not tampering                  |
| R2  | P2  | filed   | Stated in "What this does not close"; the tech-debt row with S6 (settings files that drop hooks)     |
| R3  | P2  | folded  | As N3                                                                                                |
| N1s | NIT | folded  | "What this does not close" names `board.py` itself as editable by an agent                           |
| N2s | NIT | filed   | An approval given before a verifier change is pushed stays; moot while no approval is required       |
