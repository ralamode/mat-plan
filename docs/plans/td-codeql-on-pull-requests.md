# CodeQL scans every pull request into main, as an advisory check

_Tech debt: "CodeQL never runs on a pull request, e2e and the mutation proof are not required checks,
and no test covers two devices, forced colours or 200% text" (the Beta 1 tech-debt list; its parts
are recorded in [tech-debt.md](../tech-debt.md) → the CodeQL note). Part (a) of three. Status:
**reviewed** (correctness and security, 2026-12-09; § Review-response log)._

## Where this sits

- **Owning row:** the tech-debt item above. Part (a): CodeQL on `pull_request`, advisory. Part (b),
  adding `e2e` and `mutations-total` to the ruleset's required checks, is the maintainer's click in
  the repository settings. Part (c), a small e2e set for two devices, forced colours and 200% text,
  waits until the day page's Beta 1 screens are stable.
- **Next:** after two weeks of PR results, the maintainer decides whether CodeQL becomes required.
  That is a ruleset change, not a repo change, and it has three traps, recorded here so that
  decision does not rediscover them:
  - **Which check.** A PR shows two: the job `analyze (javascript-typescript)` and the results check
    the code-scanning app posts (expected name `CodeQL`). If the results check is required and the
    job fails before uploading, the results check never posts and the PR waits forever, the trap in
    [ci-e2e-auto-skip.md](./ci-e2e-auto-skip.md).
  - **Spoofing.** A PR can add a job named `CodeQL` that reports success. A required check must pin
    its source app in the ruleset, and an agent reading checks by name must check `app.slug`.
  - **Coverage.** The PR check reports only alerts on changed lines. Whether a loosened guard
    upstream of an unchanged sink ever turns it red is unverified; a probe of it is owed before the
    check is made required.
  - **The Dependabot skip** below is job-level, which is fine for an advisory check; a required one
    needs it at step level (same plan).
- **Gates nothing.** No lane waits on it.
- _Roadmap alignment (2026-12-09): checked against the private roadmap; nothing to add here. No
  `ID-1` keep-open item is touched._ Roadmap: none moved.

## Goal

Today CodeQL runs only after a change reaches `main` (and weekly), and its findings appear only in
Security → Code scanning, which the agents' token cannot read (`403 Resource not accessible by
personal access token` on `code-scanning/alerts` and `/analyses`, probed 2026-12-09). So a pull
request that introduces a CodeQL finding merges green, and nobody who works the PR sees it. This
change runs the same scan on every pull request into `main`, so a new finding shows on the PR itself,
while it is still cheap to fix.

## Acceptance

1. `codeql.yml` runs on `pull_request` into `main`, in addition to its current triggers, with the same
   job, the same pinned actions, the same query suite and the same `category`. It does not run on a
   Dependabot PR (Token, below).
2. **Advisory, and graded by one rule** (Severity rule, below), written into AGENTS.md and the
   `review-pr` skill: the ruleset does not change, so GitHub blocks nothing on it, and the review
   process grades a red result by what it reports, not as an automatic P0.
3. This PR's own run: its `analyze (javascript-typescript)` job runs on the `pull_request` event and
   succeeds, with `persist-credentials: false` and without `actions: read`, and the code-scanning
   app posts its results check. The PR records the run link and the check's `app.slug`,
   `output.title` and `output.summary`.
4. **A falsifiable probe:** a throwaway draft PR into `main`, cut from this branch, adds one scratch
   file carrying a known default-suite finding that needs no dataflow source:
   `export const q = (s: string) => s.replace('"', '\\"');` (`js/incomplete-sanitization`). The PR
   records that the results check goes red and that its annotations
   (`gh api repos/{owner}/{repo}/check-runs/<id>/annotations`) or its `output.summary` name the
   rule, and whether `output.summary` names the base analysis it compared with (the only signal an
   agent could use for the "base had no analysis" case below). The scratch file is the one line,
   at `apps/web/lib/codeql-probe.ts` (scanned: no `paths-ignore`). The probe PR is closed unmerged
   and its branch deleted. If the finding is visible only in
   the Security tab, Acceptance 2's rule cannot be applied by an agent, and this plan stops for the
   maintainer.
5. Every doc that says CodeQL is not a PR check says what is true afterwards, in this PR (§ Files),
   and keeps the line that CodeQL is not to be cited as a safety gate.

## How it works (the facts the change relies on)

- **A run is short.** The last ten runs on `main` took about 2 to 2.5 minutes. It runs in parallel
  with `quality`, so it adds no time to a PR's critical path. The repo is public, so the minutes are
  free.
- **Code scanning is on.** The repo is public, and `push` runs on `main` upload SARIF successfully.
  The "private repo, may need Advanced Security" caveat in `tech-debt.md` is out of date and goes.
- **How a PR result appears.** For a `pull_request` run the upload goes to `refs/pull/<n>/merge`
  (codeql-action `upload-lib.ts`, `buildPayload`, at the pinned SHA), so a PR run cannot write
  `main`'s analysis. GitHub compares it with the latest analysis of the base in the same `category`
  and posts a results check for the alerts the PR introduces. _Unverified on this repo until
  Acceptance 3 and 4; whether an alert outside the changed lines shows as an annotation or only in
  `output.summary` is settled by the probe._ The failure threshold is a repository setting (default:
  a new `error`-level, or high or critical security, alert); the agents' token cannot read it, and
  this change does not touch it.
- **Base branch: `main` only.** A stacked PR's base is a feature branch that is never analysed, so
  its comparison would have nothing to compare with. It is scanned on its first push after it is retargeted to `main` (retargeting fires `edited`, which
  the trigger does not listen to),
  which AGENTS.md requires before its parent merges. _Unverified:_ what the check shows when `main`'s
  analysis of the base commit is not uploaded yet (the two minutes after a merge, or a dropped main
  run); expected a warning or a comparison with an older analysis, graded as unknown (Severity rule).
- **Concurrency, as `ci.yml`.** `cancel-in-progress` only on `pull_request`: a new push cancels the
  PR's older run, while a run on `main` is never cancelled, and GitHub keeps one pending run per
  group, so a burst of merges is analysed at the first and last commit. The header's "sees 100% of
  merged code" was already untrue (a cancelled main run on 2026-12-09) and is corrected: every
  merged line is in the tree the next main run scans.
- **Token.** On a PR run from a branch of this repo the job gets its declared `security-events:
write` and `contents: read`. Two other cases:
  - **Dependabot's PRs are skipped**, by the PR's author (`github.event.pull_request.user.login`,
    so a human push to one does not change it). GitHub honours a workflow's `permissions:` key for
    Dependabot runs, so a bump of `actions/checkout` or `codeql-action` would run the new, unreviewed
    SHA with `security-events: write`, which can dismiss `main`'s alerts. A bump changes no source
    the scan reads; the push to `main` after the merge still scans it, after a human has read it.
  - **A fork's PR** gets a read-only token. The pinned action has no fork branch: a 403 on upload
    throws. _Unverified_ whether GitHub refuses that upload; if it does, `analyze` goes red, which
    the Severity rule grades as not a finding. The repo takes no outside PRs today.
  - **Never `pull_request_target`.** It would run with the base repo's write token against a fork's
    code. The header says so, as `pr-mermaid.yml`'s does.
- **What green proves, and what it does not.** Green means no new alert of the default suite at or
  above the repository's threshold **located on a line the PR changed** (the check's own title: "No
  new alerts in code changed by this pull request"; the run log shows diff-informed analysis), with
  dataflow inside one package only (no install, so `@mat-plan/*` imports are not resolved). A new
  alert whose sink is on an unchanged line, such as a loosened guard upstream of an old sink, is not
  covered, so the diff is still read for it. A PR that edits any CodeQL workflow, config or pack file
  controls its own scan, so its green proves nothing. CodeQL is not cited as a safety gate.

## Severity rule (AGENTS.md and `review-pr`)

- **The results check is red:** each alert it names is a finding at its own severity (security
  severity high or critical, or `error`, is P1 at least; a P0 when it is reachable by an
  unauthenticated request or touches minors' data), verified against the code like any finding
  (rule: verify before fixing). A false positive is rejected with the reason; the maintainer
  dismisses it in the Security tab.
- **`analyze` is red because the upload was refused on a fork PR,** confirmed from the job log (a
  403 on upload), not assumed from where the PR came from: not a finding, and CodeQL's result for
  that PR is unknown, not clean.
- **`analyze` is red for any other reason:** a red CI job, P0, as today.
- **Missing, pending, cancelled or skipped, or the base had no analysis:** unknown, not green. A
  Dependabot PR is skipped by design; the run on `main` after its merge covers it, so the review
  says so rather than reporting a gap.

## Files

| File                                                        | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/codeql.yml`                              | `on:` adds `pull_request: branches: [main]`. Job `if:` skips a Dependabot-authored PR. `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`. Checkout `persist-credentials: false`. Drop `actions: read` (the starter workflow needs it only for private repos; this PR's run proves it). Header rewritten: runs on PRs, advisory, not a safety gate; what green proves; the fork, Dependabot and `pull_request_target` lines; the corrected coverage line. |
| `.github/workflows/metrics.yml`                             | Its header contrasts itself with CodeQL ("unlike CodeQL, not even a skipped row"); reword so it does not describe CodeQL wrongly. Comment only.                                                                                                                                                                                                                                                                                                                         |
| `AGENTS.md`                                                 | "CodeQL is NOT a PR check" → it runs on PRs into `main`, is not required, and is not a safety gate; a red result is graded by the rule in `review-pr`.                                                                                                                                                                                                                                                                                                                  |
| `.claude/skills/review-pr/SKILL.md`                         | Beside "A red CI job is automatically a P0 finding": the Severity rule's exception for CodeQL.                                                                                                                                                                                                                                                                                                                                                                          |
| `README.md`                                                 | "CodeQL scans every push to `main` and runs weekly" → and every pull request, advisory.                                                                                                                                                                                                                                                                                                                                                                                 |
| `.claude/skills/ship-pr/SKILL.md`                           | "CodeQL (which never runs on PRs)" → not run locally; it runs on the PR.                                                                                                                                                                                                                                                                                                                                                                                                |
| `docs/tech-debt.md`                                         | The CI-gates row and the CodeQL note: runs on PRs, advisory; drop the stale private-repo caveat; record the owning row's parts (b) and (c).                                                                                                                                                                                                                                                                                                                             |
| `docs/changelog/<date>-chore-td-codeql-on-pull-requests.md` | Fragment.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

Not changed: `docs/status.md`, `docs/working-with-agents.md` and ADR 0007 mention CodeQL as history
(#138); `.github/scripts/changed-scopes.mjs` does not gate this workflow.

## Test plan

There is no unit to test: this is a trigger. The proof is this PR's own run (Acceptance 3) and the
probe PR (Acceptance 4), recorded in the description. `pnpm actions:check` is unchanged because no
action changes. `ci.yml`'s `quality` covers the docs (Prettier, `skills:check` for the skill edits).

## Risks / rollback

- **Noise:** a PR is compared with `main`'s latest analysis, so the existing backlog should not show
  on every PR. The agents cannot count that backlog (403). If it does show, it is triaged into
  tech-debt rows, never suppressed.
- **A red advisory check is ignored or over-graded:** the Severity rule answers both.
- **Rollback:** remove the trigger. Nothing else depends on it.

## Alternatives considered

- **`pull_request_target`** so forks get a write token: rejected (Token).
- **Every base branch, as `ci.yml`:** rejected; a stacked PR's base has no analysis (Base branch).
- **A group per commit on `main`, so every commit is analysed:** rejected; `ci.yml`'s maintainer
  revision of DX-18 D6 (2026-11-19) chose one group because queued main runs held PRs behind them.
- **Path filter for docs-only PRs:** rejected; a later required check would sit pending.
- **Required at once:** rejected by the owning row: two weeks of advisory results first.
- **`security-extended` queries:** out of scope; the header's reason (triage cost) still holds.

## Out of scope

Parts (b) and (c) of the row; changing the results check's threshold; the ruleset.
`docs/definition-of-done.md`'s stale "No check is required" (found by the correctness lens, outside
this diff) goes to the tech-debt list.

## Open questions

- none.

## Review-response log

_Lenses (AGENTS.md → Review by risk, CI row): `correctness-reviewer`, plus `security-reviewer`
because a workflow's triggers and the token in reach change. No external read (CI row)._

**Correctness** (BLOCKING 1 · SHOULD 2 · NIT 4)

- B1, "advisory" is false while review-pr makes any red check a P0, and the Files list missed
  review-pr: **accepted.** Severity rule added; review-pr and AGENTS.md carry it; Acceptance 2 names
  the process outcome.
- S1, the base analysis is often missing (stacked PRs, the minutes after a merge, cancelled main
  runs): **accepted.** Trigger limited to `main`; main runs no longer cancelled; the gap is marked
  unverified and graded unknown. Per-commit groups rejected (Alternatives). The backlog count is
  not asked for: the comparison does not show the backlog, and the probe shows what a PR sees.
- S2, Acceptances 3 and 4 cannot fail: **accepted.** Acceptance 4 is now the probe PR with a known
  finding.
- N1, fork claim stated as fact: **accepted**, marked unverified. N2, which check to require:
  **accepted** (Next). N3, the owning row is not in the repo: **accepted**, `tech-debt.md` records
  the parts. N4: covered by B1.

**Security** (BLOCKING 0 · SHOULD 4 · NIT 4)

- S1, Dependabot PRs would run unreviewed action SHAs with `security-events: write`: **accepted.**
  Skipped by PR author; the step-level caveat is in Next.
- S2, advisory contradicts the mitigation, and the "not a safety gate" line is dropped:
  **accepted.** Severity rule; "What green proves"; the line is kept in the header and AGENTS.md.
- S3, the `pull_request_target` refusal belongs in the header: **accepted.**
- S4, Acceptance 4 cannot fail; record `app.slug`, `output.title`, `output.summary`: **accepted**
  (Acceptances 3 and 4).
- N1, fork behaviour unverified: **accepted.** N2, `persist-credentials: false`: **accepted**, proven
  by this PR's run. N3, `actions: read` has a stale reason: **accepted**, dropped and proven by this
  PR's run. N4, a job named `CodeQL` can spoof a required check: **accepted** (Next).
- Also found, stacked PRs compare against nothing: covered by the `main`-only trigger.

**Re-checks of the fixes** (each lens read only the fix diff, effort medium)

- Correctness: B1, S1, S2 closed; P0 0 · P1 0 · P2 2. P2-1, the "no base analysis" branch has no
  signal an agent can see: **accepted**, the probe records whether `output.summary` names the base
  analysis. P2-2, a Dependabot PR always reads "unknown": **accepted**, skipped by design is said so.
  The probe file's path is named.
- Security: S1 to S4 closed; P0 0 · P1 0 · P2 1. A fork-refused or skipped run is unknown, not
  clean, and the cause is read from the job log: **accepted** (Severity rule).
- All three are wording fixes, checked by the author (AGENTS.md → "One pass per finding set").

**Diff review, round 1** (head 9edf6447; comments on #963)

- Correctness P0 0 · P1 1 · P2 4; security P0 0 · P1 1 · P2 2.
- Correctness P1, the shipit bar still needs every check green: **holds.** `review-pr`'s `checks.txt`
  reading and shipit bar carve CodeQL out, pointing at its rule.
- Security P1 (and correctness P2-2), green was described as "no new alert" while GitHub reports
  only alerts on changed lines: **holds.** Every green definition now says "on a line the PR
  changed" and names what it misses. The second probe it proposes (a loosened guard upstream of an
  unchanged sink) is **not run**: the docs no longer claim that case, and it needs a real sink a
  guard protects on `main`. It is a question for the decision to make CodeQL required (Next).
- Correctness P2-3, a retargeted stacked PR is not scanned until its next push: fixed (wording).
- Correctness P2-4, the definition of done's stale "No check is required": filed in the Beta 1
  tech-debt list.
- Correctness P2-5, the README overstated the PRs scanned: fixed.
- Security P2-1, alerts on a check that is not red were never read: fixed in `review-pr` (read them
  whenever the count is above 0; a medium alert is P2 at least).
- Security P2-2, `analyze` read by name, and a fork PR editing CodeQL's files controls the log the
  exemption reads: fixed in `review-pr` (by source app and workflow path; no exemption for such a PR).
- Rejected: ADR 0007's `codeql.yml:23-27` line reference is a dated record of the repo at the time,
  not a live pointer.
- Re-check (each lens read only the fix diff 9edf6447..0ced8dab, effort medium): correctness and
  security closed every round-1 finding; both raised one new P2, the shipit carve-out read alone
  could pass a red `analyze` with no alerts or a filed P1 alert. Fixed (one bullet, author's check).
