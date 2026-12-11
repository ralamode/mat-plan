# The bundle-size check compares each pull request with main, built in the same CI run

_`PERF-1` (b) follow-up: the per-route client JavaScript budget stops reading a committed baseline.
Status: **reviewed** (correctness lens, 2026-12-10; § Review-response log)._

## Where this sits

- **Owning row:** `PERF-1` (b) in [plan.md](../plan.md), the bundle-size guard
  ([its plan](./perf-1-bundle-size.md)). This changes how the guard gets its "before" numbers. What it
  measures and its 8 KiB tolerance stay the same.
- **Gates nothing.** Every PR that touches client code benefits: it stops owing a baseline paste for
  growth that other PRs put on `main`.
- _Roadmap alignment (2026-12-10): checked against the private roadmap; nothing to add here. No
  `ID-1` keep-open item is touched._ Roadmap: none moved.

## Goal

Today the guard compares a PR's build with `.github/bundle-baseline.json`, a file of numbers
committed by hand. The file lags `main`: every client-code PR that merges moves some rows, and once
the drift on a row passes 8 KiB, the next unrelated PR fails and has to re-measure and paste the
whole file. The paste must equal that run's measurement, so when `main` moves during the run, the
paste is stale and the cycle repeats. On 2026-12-10 that happened five times: three times on #990,
twice on #996, because `main` merged client code every 20 to 30 minutes while CI measured.

Each paste costs a full CI cycle, and while one was in CI, no other client-code PR could merge
(`main` was held). A PR's own growth was also hard to read: the delta it showed included everything
`main` had gained since the last paste (#876 read about 2 KiB of `main`'s drift as its own).

After this change, CI builds the PR's base, the `main` commit the PR is merged onto, in the same run,
and compares each row of the PR's build with that. A PR is judged only on what it adds. No baseline
file exists, so there is nothing to paste and nothing to go stale.

## Acceptance

Each is a case in `.github/scripts/check-bundle-size.test.sh` (run by `pnpm guards:test` locally and
in CI's `quality` job), except 8, which is read from the PR's own CI run.

1. **The comparison is with the base's build.** On a PR, each row is compared with the same row of the
   base's build. Both equal: pass, and the table shows `| / | 1000 | 1000 | 0 |` (route, main, this
   PR, delta).
2. **Growth past the budget fails; the boundary passes.** A row 8,192 B bigger than the base passes;
   8,193 B fails with `::error::bundle: /p/[profileId] +8.0 KiB (+8,193 B; 10,600 → 18,793); budget
+8.0 KiB`. The lazy-chunks row is budgeted the same way.
3. **A shrink passes.** A row 9,000 B smaller passes and is shown in the table. (Today a shrink past
   the tolerance fails, because headroom in a committed baseline would hide later growth. With no
   committed baseline there is no headroom.)
4. **A new or removed route passes, and is flagged.** A route the base does not have gets
   `::warning::bundle: /extra is new in this PR (600 B); nothing to compare it with`. A route the
   base has and the PR does not gets a `::notice::`. Neither fails.
5. **Fail closed when the base was not measured.** The mode comes from `GITHUB_EVENT_NAME`, which
   the runner sets and no step can drop. On `pull_request` the guard exits 2 ("could not measure",
   never a pass) when any of these holds: `BASE_SHA` is empty; `--base-next-dir` is not given (it
   has no default); the base's `.next` and the PR's resolve to the same real path; the base folder's
   `git rev-parse HEAD` is not `BASE_SHA`; `BASE_BUILD_OUTCOME` is `skipped`, `failure`,
   `cancelled` or empty while the PR's Build succeeded; or the base's `.next` fails any shape check.
   Each message names the build it is about ("the base's build" / "this PR's build"). Any event
   other than `pull_request` or `push` is exit 2 too.
6. **A way out when `main` itself does not build.** With the `ci-skip-bundle-base` label on the PR
   (read from the event, like `ci-skip-e2e`; add it, then push), a base build whose outcome is `failure`
   is a `::warning::` and "not compared", exit 0. When the base did build, the label changes
   nothing: the comparison runs.
7. **A push to `main` reports and does not gate.** On `push` the guard measures `main`'s build,
   writes the table of sizes to the step summary, and exits 0 (2 if it cannot measure). Each PR was
   already compared with its own base.
8. **The cost is the base's build, and two folders build the same bytes.** The PR's CI run shows the
   new "Build the base" step; its time, install plus build, goes in the PR description (estimate:
   about 50 s, from run 48700615114's Install 9 s and Build 38 s). This PR changes no app source, so
   its own run must show every row within a few bytes of the base. That checks that building in
   another folder bakes no path into the output (PERF-1's U1 measured 2–4 B between two builds in
   ONE folder).
9. Unchanged and still tested: a skipped Build is "not measured" (exit 0, a `::notice::`, never
   "pass"); every value from a file is escaped before it reaches an annotation or a table cell; the
   lazy row and the regrouping case; `TOLERANCE_BYTES` is 8192.

## How it works

### CI (`.github/workflows/ci.yml`, `quality` job)

A new step between Build and Bundle size:

```yaml
- name: Build the base (bundle size compares with it)
  id: base_build
  if: github.event_name == 'pull_request' && steps.build.outcome == 'success'
  continue-on-error: true # the guard reads the outcome and fails closed (Acceptance 5, 6)
  env:
    BASE_SHA: ${{ steps.base.outputs.sha }}
    DATABASE_URL: postgres://user:pass@localhost:5432/db
  run: |
    git worktree add --detach "$RUNNER_TEMP/bundle-base" "$BASE_SHA"
    cd "$RUNNER_TEMP/bundle-base"
    pnpm install --frozen-lockfile
    pnpm build
```

- The base is `steps.base.outputs.sha`, the merge ref's first parent, which every other base-diff
  step already reads (`resolve-pr-base.sh`). That is the exact `main` this run's build is merged
  onto, so the comparison has no drift in it.
- The job already has `fetch-depth: 0`, so the base commit is present. The worktree sits under
  `$RUNNER_TEMP`, outside the checkout, so nothing in the PR's tree changes and no parent folder
  holds a second lockfile.
- The install reuses the pnpm store that Setup Node restored, and Node and pnpm are the versions the
  job set up.
- `continue-on-error` keeps a failed base build from stopping the job before the guard runs (a
  step with no `if:` runs only after every earlier step succeeded), so the guard is the one that
  reports it, as exit 2 or, under the label, a warning.
- The Bundle size step gains `BASE_BUILD_OUTCOME: ${{ steps.base_build.outcome }}`,
  `SKIP_BUNDLE_BASE: ${{ contains(github.event.pull_request.labels.*.name, 'ci-skip-bundle-base') }}` and
  `--base-next-dir "$RUNNER_TEMP/bundle-base/apps/web/.next"`. It still has no `if:`: the guard
  decides what a skipped step means.
- No permission, secret or third-party action changes. The base's code is `main`'s, which the job
  already runs on every push.

### The guard (`.github/scripts/check-bundle-size.mjs`)

- `measure(nextDir)` is unchanged, and is called for both builds. Its error messages gain the build's
  name ("this PR's build" / "the base's build").
- On a PR: `before = measure(baseNextDir)`, `after = measure(nextDir)`; each row's delta is
  `after − before`. A delta over `+TOLERANCE_BYTES` fails (exit 1). A new route is a warning, a
  removed one a notice.
- A different Next version between the two builds is printed. It is not gated on; a framework bump's
  growth counts against the budget like any other growth, as today.
- The mode is `GITHUB_EVENT_NAME` (Acceptance 5). On a push: measure, print the table (route,
  bytes), exit 0.
- **Removed:** `.github/bundle-baseline.json`, `parseBaseline`, `readBaseBaseline` (the `git show` of
  the base's baseline), `NOISE_BYTES` and the "a changed baseline must equal this run's measurement"
  check, the `<details>` paste block, and the header's "REFRESHING THE BASELINE" procedure and
  refresh history. The history stays in git and in the changelog fragments.
- Exit codes are unchanged in meaning: 0 pass or not measured, 1 a row over budget, 2 cannot measure.

### What it stops measuring

The committed baseline also caught growth no single PR shows. A base-relative check does not, and
that is a deliberate trade, written into the header's "WHAT IS NOT MEASURED":

- **Slow growth:** many PRs, each under 8 KiB, adding up.
- **Two PRs that land together:** each is green against the same base, and no run ever measures
  their sum. `main`'s push run no longer goes red on it either: it reports and does not gate.
- **A new or renamed route** is not budgeted (a rename is one route removed and one new). Its size
  is in a warning and in the status line, where a reviewer sees it.

What is left to read it by: the step summary of every push to `main` keeps the absolute size of every
route. In practice the baseline did not stop slow growth either: each refresh absorbed it with a
paste, and the tolerance was never lowered. `review-pr`'s keep-up-to-date rule for bundle moves
(two PRs summing past the budget) is reworded to say the sum is not budgeted, rather than cite a
gate that no longer exists.

## Files

| File                                                                  | Change                                                                                                                                                                                                         |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci.yml`                                            | The "Build the base" step; the Bundle size step's env and argument; the comments above both.                                                                                                                   |
| `.github/scripts/check-bundle-size.mjs`                               | As above; the header rewritten for the base comparison.                                                                                                                                                        |
| `.github/scripts/check-bundle-size.test.sh`                           | A base `.next` beside the PR's in every case; the baseline cases replaced by the cases in Acceptance; the base folder is a commit of the scratch repo.                                                         |
| `.github/bundle-baseline.json`                                        | Deleted.                                                                                                                                                                                                       |
| `AGENTS.md`                                                           | Review by risk's CI row: `.github/bundle-baseline.json` leaves the list of gate baselines. The skip labels list gains `ci-skip-bundle-base`.                                                                   |
| `.claude/skills/review-pr/SKILL.md`                                   | Dimension 11: cite the delta against `main`; the paragraph about a PR changing the baseline goes. The keep-up-to-date rule for bundle moves, reworded (above).                                                 |
| `.github/SECURITY.md`                                                 | The "bundle-size guard is PR-controlled" paragraph: two files, not three; the base build is the base's code.                                                                                                   |
| `docs/tech-debt.md`                                                   | The closed PERF-1 (b) entry's description of the comparison, restated in place with the date; the module-id entry's "next baseline refresh" and the zod-free entry's "a failing row to re-baseline", reworded. |
| `docs/plans/perf-1-bundle-guard-vs-main.md`, `docs/plan.md`, fragment | This plan, linked from the `PERF-1` row; the changelog fragment.                                                                                                                                               |

`docs/features/program-contract.md` (≈ line 852) tells readers to read a PR's bundle delta against
`main`, not against the baseline. After this change the delta is against `main`, so the sentence is
moot. That guide belongs to another lane; it is left for its owner (§ Open questions).

## Test plan

- `bash .github/scripts/check-bundle-size.test.sh`: every case in Acceptance 1–7 and 9, each with
  literal expected numbers.
- `pnpm guards:test` and `pnpm actions:check` locally.
- The PR's own CI run is the end-to-end test: the base build runs, the summary shows the comparison
  with `main`, and the step's time and the two builds' bytes are read for Acceptance 8. A deliberate red run (a temporary +9 KiB
  client import) is **not** pushed: the self-test covers the arithmetic, and a red push costs a cycle
  for no new evidence.

## Risks / rollback

- **Time:** about 50 s more on each PR whose Build runs (docs-only PRs skip both builds).
- **`main` does not build, or the base does not install.** Possible when two PRs, each green alone,
  land together and break the build, or when a PR changes pnpm's version with a lockfile the base's
  copy cannot satisfy. Every PR's `quality` then fails on the base, the fix PR included, and
  `quality` is required. The way out is the `ci-skip-bundle-base` label, then a push
  (Acceptance 6): the fix PR merges with its bundle "not compared", which its summary says.
- **Two builds of one source differ by a few bytes** (2–4 B on three rows, PERF-1's U1). Far inside
  8 KiB; a shrink no longer fails, so noise cannot fail a row either way at that size.
- **The guard is still PR-controlled,** as SECURITY.md records: a PR can edit the guard, its step or
  the new step. Unchanged residual; a diff to any of them stays a review flag.
- **Rollback:** revert the PR. The baseline file comes back with it, but the old guard reads it as
  "introduced" (the base has none), so every row must equal that run's measurement: the revert PR
  pastes its own run's `<details>` JSON, as a refresh does.

## Alternatives considered

- **Cache `main`'s measurement per commit (actions/cache, or an artifact of the push run) and read it
  on the PR.** Saves the 50 s, but `main`'s push runs coalesce (ci.yml's concurrency group drops
  pending runs), so many base commits would have no measurement, and the fallback would be this
  build anyway. Two paths to test instead of one. A later optimization if the 50 s matters.
- **Keep the committed baseline and have a bot refresh it after each merge.** Needs a token that
  pushes to `main` (blocked by the ruleset) or a PR per merge. More moving parts for the same result.
- **Compare with the base, and keep a committed ceiling for cumulative drift.** Brings back a file
  that needs refreshing. Not until a measured need.

## Out of scope

- `PERF-1` (a), real-use Web Vitals.
- Total distinct client JS (the header's existing "not measured" list).
- Lowering or changing the tolerance.

## Open questions

- `docs/features/program-contract.md`'s sentence on reading the delta against `main` (Files, above):
  its owner's to reword or drop. Raised with the board, not edited here.

## Review-response log

### Plan round 1 (correctness lens, Opus, 2026-12-10): P0 0 · P1 3 · P2 4

| Finding                                                                                                                  | Verdict                  | Change                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-1: an empty `BASE_SHA` turns a miswired PR run into report-only, exit 0                                               | Holds                    | The mode comes from `GITHUB_EVENT_NAME`; on a PR an empty `BASE_SHA`, a missing `--base-next-dir`, one `.next` for both, or a base HEAD that is not `BASE_SHA` is exit 2 (Acceptance 5).        |
| P1-2: a base that does not build turns every PR red, the fix included, and the guard never runs                          | Holds                    | `continue-on-error` on the base build so the guard reports it; the `ci-skip-bundle-base` label as the named way out (Acceptance 6, Risks).                                                      |
| P1-3: the review rule on bundle moves and `main` going red disappear without being listed; stale wording in tech-debt.md | Holds                    | § What it stops measuring names both; Files adds `review-pr`'s rule and the two tech-debt sentences.                                                                                            |
| P2-1: a new or renamed route is not budgeted                                                                             | Held at P2, one-line fix | Stated in § What it stops measuring; its size goes in the status line.                                                                                                                          |
| P2-2: the noise claim is untested across two folders                                                                     | Held at P2, one-line fix | Acceptance 8 reads it from this PR's own run.                                                                                                                                                   |
| P2-3: `DATABASE_URL` is set on two steps                                                                                 | Held at P2               | Filed in the Tech-Debt (Beta 1) sheet ("CI's build-time DATABASE_URL placeholder is written on two steps…"). A job-level `env` would also reach the test steps, which is not a one-line change. |
| P2-4: the rollback section is wrong                                                                                      | Held at P2, one-line fix | Rollback says the revert PR pastes its own measurement.                                                                                                                                         |
| NIT: pnpm's version for the base                                                                                         | Taken                    | Risks no longer claims which pnpm runs the base install; either way a failed install is the label's case.                                                                                       |
| NIT: test every base outcome and a base-side shape refusal                                                               | Taken                    | Acceptance 5.                                                                                                                                                                                   |

### Diff round 1 (correctness lens, Opus, 2026-12-10): P0 0 · P1 0 · P2 2

- **P2-1** (the DATABASE_URL row is not in `docs/tech-debt.md`): rejected. During Beta 1, rows go to
  the Tech-Debt (Beta 1) sheet, where it was filed; the log above now names it.
- **P2-2** (the `ci-skip-bundle-base` label did not exist): holds at P2; one-line fix, the label is
  created.
- **NITs**, all taken: two paths from argv escaped in refusals; the table and status say "base", not
  "main" (a stacked PR's base is its parent branch), and so does SECURITY.md; this plan's label
  wording and Acceptance numbers match the code; one test renamed to say what it asserts. The dates
  stay: the fragment is named for the day it was written, the docs for the day the change lands.
