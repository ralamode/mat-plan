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

- **(i) CI applies the label.** A new job in `verifiers.yml`, `label`, adds `verifier-change` to any
  pull request whose diff matches `main`'s path list, at creation and on every push. No judgement,
  no agent.
- **(ii) A local hook refuses the agent's side.** `.claude/hooks/guard-verifiers.mjs`, a
  `PreToolUse` hook in every agent session whatever account it runs as, denies `gh pr merge` on a
  verifier pull request without the maintainer's recorded approval, any approving review of one,
  approving the `verifier-change` environment, and the API calls that would dismantle (b) (the
  ruleset, branch protection, environments). An edit to a verifier path in this repository is
  surfaced before it happens (Needs a decision 1).

**What this does not close.** The hook is a guard on agents that run this repo's hooks, not a
security boundary: a script run by name, `curl` with `gh auth token`, `node -e`, or a session started
outside this project all get past it, and the maintainer's account still holds the "Protect Main"
admin bypass. The boundary is part (d), the agents' own GitHub identity (the maintainer's, not built
here). The header and SECURITY.md say so.

Roadmap alignment (2026-12-17): checked against the private roadmap; nothing to add here. It advances
no `docs/plan.md` row: ops work from the maintainer's prioritized list (`tech-debt` label).

## Acceptance

1. A pull request into `main` whose diff touches a verifier path (either side of a rename) gets the
   `verifier-change` label from the `label` job, on `opened` and again on every later event while it
   still matches; removing the label by hand is undone by the next event's run. A pull request that
   touches none is not labelled, and an existing label is never removed by CI.
2. The `label` job runs no code from the pull request, reads nothing of its tree but detect's
   `touched` output, and is the only job in the repository's `pull_request_target` workflow with a
   write permission (`pull-requests: write`, nothing else); the self-test's lint fails any other.
3. In an agent session (no `CI`/`GITHUB_ACTIONS`), each of these is denied, every spelling pinned in
   `hooks.test.sh`:
   - `gh pr merge` (any flags, by number, URL, branch or none) on a pull request that carries the
     label **or** whose files match the main checkout's path list, unless the board answers that an
     in-force `pr/<n>/approved` record sourced from the maintainer exists;
   - `gh pr merge … --admin` on any pull request;
   - `gh pr review --approve` (and `-a`) on such a pull request; `gh api …/pulls/<n>/reviews` with
     `event=APPROVE` on any;
   - `gh api` on `…/pending_deployments`, `…/environments…`, `…/rulesets…`,
     `…/branches/<b>/protection…` with any method but GET (`-X`/`--method` in every spelling; `-f`,
     `-F`, `--field`, `--raw-field`, `--input` imply POST); `gh api graphql` naming
     `approveDeployments`, `reviewDeployments`, `Ruleset` or `BranchProtection`;
   - `gh pr edit --remove-label verifier-change`, and a DELETE on `…/labels/verifier-change`;
   - `gh run cancel` / `gh run rerun` of a `verifiers.yml` run;
   - `git push` whose refspec's destination is `main`.
4. A lookup the decision needs (the pull request's labels and files, the board's answer, a run's
   workflow) that fails, times out or answers anything unexpected **denies**. Malformed hook input or
   an internal error before any lookup allows, as the sibling guards do.
5. Under `CI` or `GITHUB_ACTIONS` the hook exits before importing anything or running a subprocess.

## Design

### (i) The `label` job

`verifier-detect.sh` already computes `touched` (the path match, before skip labels fold into
`changed`). It gains one output line, `touched=<true|false>`, written beside the others. A new job:

```yaml
label:
  name: label
  needs: detect
  runs-on: ubuntu-latest
  permissions:
    pull-requests: write
  steps:
    - uses: actions/checkout@<pin> # main's copy, for the one script
      with: { path: verifiers, persist-credentials: false, sparse-checkout: .github/scripts }
    - name: Label a verifier change
      env:
        GH_TOKEN: ${{ github.token }}
        PR_NUMBER: ${{ github.event.pull_request.number }}
        TOUCHED: ${{ needs.detect.outputs.touched }}
      run: bash verifiers/.github/scripts/verifier-label.sh
```

`verifier-label.sh` exits 0 doing nothing unless `TOUCHED` is the literal `true`; then it checks
`PR_NUMBER` is digits and runs one `gh api -X POST repos/$GITHUB_REPOSITORY/issues/$PR_NUMBER/labels
-f 'labels[]=verifier-change'`. It reads nothing of the pull request. A failed detect skips the job
(no label), which is safe: `verifiers` waits on approval anyway, the board's shipit-check holds a
matching pull request labelled or not, and the hook checks files as well as the label.

- **No new run per label.** A label added with `GITHUB_TOKEN` triggers no workflow run, so the job
  does not re-fire `verifiers` (an `unlabeled` by a person or agent does, which is what re-applies
  it).
- **Not required, not gating.** `label` is not a required check; a red `label` changes no merge
  state. It runs beside `verifiers`, so a run parked on approval has already labelled.
- **The lint** (`run-base-verifiers.test.sh`) moves from "no write permission" to an allowlist: the
  `label` job's permissions are exactly `pull-requests: write`, its steps exactly the pinned checkout
  and the one script, and no other job may name `write`.
- **The label name** lives in two places that cannot import each other (this shell script and the
  hook's JS, which takes it from `verifier-paths.mjs`); a contract test pins both to
  `verifier-change`, and the board's `board.json` names it a third time, outside this repo.

### (ii) `.claude/hooks/guard-verifiers.mjs`

Registered twice in `.claude/settings.json`: on `Bash` beside the three existing guards, and on
`Edit|Write|MultiEdit|NotebookEdit`. Timeout 20 s (two `gh` reads and the board's answer, each with a
6 s cap). It exits first under CI, then dynamically imports `lex()` from `guard-main-checkout.mjs`, the
wrapper walk from `shell-commands.mjs`, and the list reader from `verifier-paths.mjs` (which gains
named exports and runs `main()` only when executed directly).

**Bash.** Each command from `commands()` is classified. Purely lexical denies (no lookup): `--admin`
on `gh pr merge`; the `gh api` endpoint/method rules; the GraphQL names; removing `verifier-change`;
`git push` to `main`. Lookup denies:

- `gh pr merge` and `gh pr review --approve|-a`: resolve the pull request (`gh pr view [<arg>] --json
number,labels,files` with the same `-R`/`--repo` the command used, the command's `cwd`). It is a
  verifier pull request if a label is `verifier-change` or a file matches the list. `gh pr view`
  returns at most 100 files; at 100, it reads `gh api --paginate …/pulls/<n>/files` (filename and
  previous_filename). Not a verifier pull request → allow. A verifier pull request → `review` is
  denied outright; `merge` asks the board.
- **The board's answer**: `python3 -I <board>/tools/board.py pr <n> approved`, where `<board>` is the
  sibling `<main repo folder>-board/` the `/lane` command already uses. Exit 0 means an in-force
  `pr/<n>/approved` record sourced from the maintainer exists (the same `maintainer_approval()`
  shipit-check uses). No board, no such command yet, or any other exit → deny, naming the rule.
  There is no override: the maintainer merges a verifier change from their own terminal.
- `gh run cancel|rerun <id>`: `gh run view <id> --json workflowName`; `verifiers` → deny.

The path list is read from the **main checkout** (`git rev-parse --path-format=absolute
--git-common-dir`'s parent, from the hook's own directory), not the session's worktree, which may be
the pull request being judged. A missing or empty list counts every pull request as a verifier one
(merges then need the board's answer).

**Edit tools.** `file_path` / `notebook_path` is matched only when it resolves inside this
repository (its git common dir, walking up to an existing ancestor for a new file, is the main
checkout's): any worktree of it counts, the board folder never does. A match gets the decision
below.

**No escape hatch.** The siblings take a leading `MAT_PLAN_ALLOW_…=1`; this one does not, because an
agent could type it. A person who needs one of these actions runs it in their own terminal.

### Tests

`hooks.test.sh` gains a three-way helper (`allow`/`ask`/`deny`; today's `guard()` folds `ask` into
allow), a stub `gh` and a stub board under the temp repo's sibling `<name>-board/tools/board.py`,
each answering per case. Cases: every deny spelling beside its allowed twin (`gh pr merge` on an
unlabelled, non-matching PR; `gh api …/rulesets` GET; `gh pr review --comment`; `git push origin
feat/x`); labelled-only and files-only verifier PRs; a 100-file PR that pages; each lookup failing
(stub exits 1, prints junk, sleeps past the cap) → deny; the board missing → deny; an approved
record → merge allowed; wrappers (`env`, `bash -c`, `xargs`) reach the classifier; the CI exit; an
Edit in a worktree, in the main checkout, in the board folder and outside every repo.
`run-base-verifiers.test.sh` gains the `label` job's lint and `verifier-label.sh`'s cases (`TOUCHED`
unset, `false`, `true`; a non-digit number refused), with `gh` stubbed.

## File-by-file changes

| File                                         | Change                                                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/verifiers.yml`            | `detect` outputs `touched`; new job `label`; header: the one write permission and why                                  |
| `.github/scripts/verifier-detect.sh`         | writes `touched=`                                                                                                      |
| `.github/scripts/verifier-label.sh`          | new: the one POST                                                                                                      |
| `.github/scripts/verifier-paths.mjs`         | named exports (`VERIFIER_LABEL`, `parseList`, `matches`); `main()` only when run directly                              |
| `.github/scripts/run-base-verifiers.test.sh` | the write-permission allowlist; `label` lint; `verifier-label.sh` cases; the label contract                            |
| `.claude/hooks/guard-verifiers.mjs`          | new                                                                                                                    |
| `.claude/hooks/hooks.test.sh`                | the three-way helper, the stubs, the cases above                                                                       |
| `.claude/settings.json`                      | the two registrations                                                                                                  |
| `.github/scripts/review-prefetch.sh`         | `SETTINGS_SHA256`; `PINNED_HOOKS` gains `guard-verifiers.mjs` and `verifier-paths.mjs`                                 |
| `.github/SECURITY.md`                        | Supply chain: the label job's write token; the pinned hooks: this one runs `gh` and `python3` outside CI; its bypasses |
| `AGENTS.md`                                  | "Hooks always run" bullet: the verifier guard, one line                                                                |
| `docs/plans/dx-verifier-integrity.md`        | § (c) points here                                                                                                      |
| `docs/changelog/<fragment>.md`               | the fragment                                                                                                           |

About 330 changed lines of code and config, tests not counted.

## Risks / rollback

- **A write token in a `pull_request_target` workflow** is the classic pwn-request ingredient. The
  `label` job checks out only `main`'s scripts, runs one fixed `gh api` call whose only inputs are a
  digit-checked number and a literal, holds no secret and no cache, and the lint pins all of it.
- **A false deny blocks a merge.** Only on a pull request that matches the list or carries the
  label, or when GitHub or the board cannot be read; the maintainer merges those anyway.
- **Network in a hook.** Up to three reads on `gh pr merge`/`review`/`run`; every other command
  costs nothing new.
- Rollback: revert. (a) and (b) are untouched.

## Out of scope / deferred

- **Bash write targets** (a redirect, `sed -i`, `mv`, `cp`, `git apply` into a verifier path): the
  sketch had them `ask`. They need a write-target reader the lexer does not have; the label, the
  wait in (b) and the merge deny already gate the change itself. A tech-debt row.
- **Denying `docs-skip-*` labels**, in the sketch: lanes add them routinely on ordinary PRs
  (AGENTS.md documents them), and on a verifier pull request (b) honours a skip only in a run the
  maintainer approved. Dropped.
- The board's `pr <n> approved` command is the lab's (owed; until it exists, every agent merge of a
  verifier pull request is denied, which is today's practice).
- (d), CODEOWNERS and the ruleset: the GitHub App's ops PR.

## Owed by the maintainer

- Nothing new in GitHub settings. The probe below runs on this PR itself.

**Probe (unverified):** that a `pull_request_target` run on a Dependabot pull request gets a token
that can add the label (GitHub's docs make Dependabot tokens read-only on some events). Checked on the
first Dependabot PR after merge: its label, and the `label` job's log.

## Needs a decision

1. **Edit to a verifier path: `ask` or a notice.** The recorded scope says the hook asks. In a
   background lane nobody answers, so an `ask` parks the session on the first edit until the
   maintainer clicks (the 2026-12-09 EnterWorktree stall), and the ops lanes edit these paths on
   every PR. Recommended: a notice (the hook allows the edit and tells the session and the person
   that it is a verifier change, which the label, the approval wait and the merge deny gate), with
   `ask` kept for interactive sessions if the maintainer wants it. Option 2: `ask` everywhere, as
   recorded.
2. **The board command.** The hook calls `board.py pr <n> approved`, which the lab adds (a wrapper
   over `maintainer_approval()`). Until it exists the deny is unconditional.

## Review-response log
