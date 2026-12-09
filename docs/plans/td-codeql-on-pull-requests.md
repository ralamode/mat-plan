# CodeQL scans every pull request, as an advisory check

_Tech debt: "CodeQL never runs on a pull request, e2e and the mutation proof are not required checks,
and no test covers two devices, forced colours or 200% text" (the Beta 1 tech-debt list). Part (a)
of three. Status: **draft** (§ Review-response log)._

## Where this sits

- **Owning row:** the tech-debt item above. Part (a): CodeQL on `pull_request`, advisory. Part (b),
  adding `e2e` and `mutations-total` to the ruleset's required checks, is the maintainer's click in
  the repository settings. Part (c), a small e2e set for two devices, forced colours and 200% text,
  waits until the day page's Beta 1 screens are stable.
- **Next:** after two weeks of PR results, the maintainer decides whether CodeQL becomes required.
  That is a ruleset change, not a repo change.
- **Gates nothing.** No lane waits on it.
- _Roadmap alignment (2026-12-09): checked against the private roadmap; nothing to add here. No
  `ID-1` keep-open item is touched._ Roadmap: none moved.

## Goal

Today CodeQL runs only after a change reaches `main` (and weekly), and its findings appear only in
Security → Code scanning, which the agents' token cannot read (`403 Resource not accessible by
personal access token`, probed 2026-12-09). So a pull request that introduces a CodeQL finding
merges green, and nobody who works the PR sees it. This change runs the same scan on every pull
request, so a new finding shows on the PR itself, while it is still cheap to fix.

## Acceptance

1. `codeql.yml` runs on `pull_request` (every base branch, as `ci.yml` does) in addition to its
   current triggers, with the same job, the same pinned actions, the same query suite and the same
   `category`.
2. The scan is **advisory**: nothing in the ruleset changes, so neither the `analyze` job nor
   GitHub's code-scanning results check can block a merge. Making it required is the maintainer's
   later call (Next).
3. This PR's own run is the proof: its `analyze (javascript-typescript)` job runs on the
   `pull_request` event and succeeds, and GitHub posts its code-scanning results check on the PR
   (expected name `CodeQL`). The PR description records both, with the run link.
4. A finding on a PR can be read without the Security tab: the results check's annotations are
   readable with the agents' token (`gh api repos/{owner}/{repo}/check-runs/<id>/annotations`). The
   PR records the probe's output (on this PR, an empty list is the expected result).
5. Every doc that says CodeQL is not a PR check says what is true afterwards, in this PR (§ Files).

## How it works (the facts the change relies on)

- **A run is short.** The last seven runs on `main` took about two minutes
  (`analyze` 14:14:45 → 14:16:43 on 2026-12-09). It runs in parallel with `quality`, so it adds no
  time to the critical path of a PR. The repo is public, so the runner minutes are free.
- **Code scanning is on.** The repo is public, and the `push` runs on `main` upload SARIF
  successfully. The "private repo, may need Advanced Security" caveat in `tech-debt.md` is out of
  date and goes.
- **How a PR result appears.** For a `pull_request` run, the analyze step uploads SARIF for the
  merge ref, GitHub compares it with the latest analysis of the base branch in the same `category`
  and posts a results check listing only the alerts the PR introduces, as annotations on the diff.
  _Unverified on this repo until this PR's own run (Acceptance 3); the probe is this PR._ Its
  failure threshold is a repository setting (default: fails on a new `error`-level or high/critical
  security alert); not changing it.
- **Token.** The job already declares `security-events: write`, `contents: read`, `actions: read`.
  A `pull_request` run from a branch of this repo gets those. Two cases get a read-only token:
  - **A fork's PR:** the upload fails, so `analyze` goes red on that PR. Advisory, so it blocks
    nothing; the repo takes no outside PRs today. Not worked around (see Alternatives:
    `pull_request_target` is the wrong fix).
  - **Dependabot's PRs:** GitHub gives a Dependabot-triggered run a read-only token by default but
    honours the workflow's `permissions:` key. _Unverified; settled by the first Dependabot PR
    after merge._ If it goes red there, it is advisory and gets a tech-debt row.
- **Concurrency.** The existing group `codeql-${{ github.ref }}` with `cancel-in-progress: true`
  becomes `refs/pull/<n>/merge` on a PR: a new push cancels the PR's older run, the same as `ci.yml`.
  Pushes to `main` keep their own group, unchanged.
- **No path filter.** Every PR is scanned, docs-only ones too (about two free minutes). A `paths`
  filter would make a later required check sit "pending" on a skipped PR, the trap
  `ci-e2e-auto-skip.md` records; the header comment's coverage argument already rejects one.

## Files

| File                                                        | Change                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/codeql.yml`                              | Add `pull_request:` to `on:`. Rewrite the header: "deliberately not a PR check" becomes "runs on every PR, advisory; required is the maintainer's call after two weeks". Note the fork and Dependabot token cases and where a finding appears (the results check's annotations). |
| `.github/workflows/metrics.yml`                             | Its header contrasts itself with CodeQL ("unlike CodeQL, not even a skipped row"); reword so it does not describe CodeQL wrongly. Comment only.                                                                                                                                  |
| `AGENTS.md`                                                 | "CodeQL is NOT a PR check" → CodeQL runs on every PR and is advisory (not a required check); a finding shows as the results check's annotations on the PR.                                                                                                                       |
| `README.md`                                                 | "CodeQL scans every push to `main` and runs weekly" → also every pull request, advisory.                                                                                                                                                                                         |
| `.claude/skills/ship-pr/SKILL.md`                           | Drop CodeQL from "not run locally, so don't claim them … (which never runs on PRs)": it is still not run locally, but now runs on the PR.                                                                                                                                        |
| `docs/tech-debt.md`                                         | The CI-gates table row and the "What CodeQL being wired means" note: runs on PRs, advisory; drop the stale private-repo caveat.                                                                                                                                                  |
| `docs/changelog/<date>-chore-td-codeql-on-pull-requests.md` | Fragment.                                                                                                                                                                                                                                                                        |

Not changed: `docs/status.md` and `docs/working-with-agents.md` mention CodeQL as history (#138);
`.github/scripts/changed-scopes.mjs` does not gate this workflow.

## Test plan

There is no unit to test: this is a trigger. The proof is the PR's own run (Acceptance 3 and 4),
recorded in the description. `pnpm actions:check` (pins) is unchanged because no action changes.
`ci.yml`'s `quality` covers the docs (Prettier, `skills:check` for the skill edit).

## Risks / rollback

- **Noise:** the first PR run reports only alerts the PR introduces, not the backlog, so existing
  alerts on `main` do not appear on every PR. If one does, it is triaged as a tech-debt row, not
  suppressed.
- **A red advisory check is ignored.** Lanes already merge with green `quality`/`gitleaks`; a red
  `CodeQL` is not among them. Mitigation: the review-pr "CI green" bar already covers every check
  on the PR, so a red one is a finding there; the AGENTS.md sentence says so.
- **Rollback:** remove the trigger line. Nothing else depends on it.

## Alternatives considered

- **`pull_request_target`** so forks get a write token: rejected. It runs with the base repo's
  token against untrusted code, the classic workflow injection, for a case the repo does not have.
- **Path filter for docs-only PRs:** rejected (Files, "No path filter").
- **Required at once:** rejected by the owning row: two weeks of advisory results first.
- **`security-extended` queries:** out of scope; the header's reason (triage cost) still holds.

## Out of scope

Parts (b) and (c) of the row; changing the results check's failure threshold; the ruleset.

## Open questions

- none.

## Review-response log

_Lenses (AGENTS.md → Review by risk, CI row): `correctness-reviewer`, plus `security-reviewer`
because a workflow's triggers change, and the token a fork or Dependabot run gets is the question._
