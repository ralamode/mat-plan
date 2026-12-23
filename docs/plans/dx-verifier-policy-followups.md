# DX — the two `pull_request_target` workflows get a time limit, and a test keeps them the only two

_Follows [dx-verifier-integrity.md](./dx-verifier-integrity.md) and
[dx-verifier-label-and-hook.md](./dx-verifier-label-and-hook.md). Status: built in the same pull request.
Written against `main` at 72e3c3253._

## Goal

A security read of `verifiers.yml` and `verifier-label.yml` (2026-12-18), made before the maintainer
allowed their trigger, found nothing that let a fork run code, reach a secret or write. It left five
small follow-ups. This PR closes them:

1. **Stale wording.** `verifier-label.yml` still says it runs nothing until a policy allows its trigger;
   it has run since the policy was saved. `verifiers.yml` still describes the `verifier-change`
   environment as not yet created; it exists, with a required reviewer.
2. **No time limit.** None of the three jobs sets one, so a stuck or deliberately slow run holds a runner
   for GitHub's default of six hours. One hold-the-bar pattern is quadratic on a crafted line.
3. **Nothing stops a third workflow** from using `pull_request_target`. The Actions policy names two
   files, but whether GitHub's default block still covers the others once a policy exists is not
   documented.
4. **Stale cache notes.** GitHub now gives this event read-only access to `main`'s cache.
5. **A very large PR may miss the label.** The files API returns at most 3000 files. If `changed_files`
   is capped too (not documented), the "listed fewer than the total" test never fires. The same test sits
   in `verifier-label.sh` and in the local hook, `guard-verifiers.mjs`.

Roadmap alignment (2026-12-22): advances no `docs/plan.md` row; ops work (`tech-debt` label).

## Acceptance

1. `detect`, `verifiers` and `label` each set `timeout-minutes: 10` at job level. Each workflow's lint
   fails when a limit is missing, different, or on a step instead.
2. A self-test fails when any file in `.github/workflows/` other than those two mentions
   `pull_request_target` outside a whole-line comment, and when either of the two no longer does.
3. `verifier-label.sh` labels a PR, and `guard-verifiers.mjs` treats it as a verifier change, when the API
   lists 3000 files or more, whatever `changed_files` says. A list of 2999 with a matching total is matched
   as before. The number is defined once, in `verifier-paths.mjs`.
4. No comment in either workflow, and no line in SECURITY.md, says the trigger is waiting for a policy,
   the environment is missing, or that these runs can write `main`'s cache.

## Design

- **The limit is on the job, not the step,** so the checkout is covered too. The jobs finish in well under
  a minute today; 10 minutes leaves room for a slow fetch.
- **A limit never turns into a pass.** GitHub cancels a job that runs past it. A cancelled `verifiers`
  is not a success. A cancelled `detect` is not `success` either, so `environment:` picks
  `verifier-change` and the run waits for the maintainer, as for any failed `detect`. A cancelled `label`
  leaves the PR unlabelled, as a failed one does today; the local hook reads the changed files itself,
  with the same 3000-file rule.
- **The limit does not end a job that is waiting for approval.** GitHub's limits page lists gate approval time (30 days) apart from
  job execution time, and one of our runs shows it: in run 50382057072 the `verifiers` job, under the
  default limit of 360 minutes, waited about 88 hours on `verifier-change`, with no runner and no steps,
  and ended only when the approval was rejected. That job never
  reached a runner, so the first verifier PR approved after 10 minutes confirms that the clock starts
  when a runner picks the job up. If it went red instead, the fix is a PR that removes the line under
  `verifiers`, its lint count and its probe, approved within 10 minutes.
- **The trigger scan is text, not YAML.** Only whole-line comments are dropped; any other mention fails,
  so a flow sequence, a quoted key and a trailing comment are all caught. It reads every entry in the
  folder that is not a directory (`find`), so a `.yaml` file, a dot-named one and a symlink count. It
  catches an omission: it runs in `quality` as the PR wrote it, and a key spelled with YAML escapes gets
  past it. `verifiers` is not a required check yet, so review is what holds a hostile change.
- **It lives in `run-base-verifiers.test.sh`,** which `guards:test` already runs. No new script, no new
  pinned command in `gate-commands.json`.
- **Cache wording.** GitHub's
  [dependency caching](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)
  page: a `pull_request_target` run can restore from the default branch's cache and cannot save to it,
  unless the workflow declares `cache-mode: write` or `write-only`. The rule "no cache" stays: a restore
  is still a way in, and `cache-mode` would reopen the write. Both lints are allowlists, so `cache-mode`
  is already a breach; one probe in each pins that. `cache-mode: none` would also refuse the restore. It is
  declined: nothing in these jobs restores a cache, the default is already
  read-only, and a key new to this repo is not worth a throwaway-repository probe.
- **SECURITY.md's `claude-review.yml` residual has the same stale note.** That workflow runs only on
  `issue_comment`, which the page also names as read-only, so its installer can no longer poison what
  `migrate.yml` restores. Corrected in the same edit. `signin-drift.yml` runs on a schedule, which can
  still write, so its residual stands.

## File-by-file changes

| File                                         | Change                                                                                                                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/verifiers.yml`            | `timeout-minutes: 10` on both jobs; header: the cache note, the environment note                                                                                                                                          |
| `.github/workflows/verifier-label.yml`       | `timeout-minutes: 10`; header: the policy note                                                                                                                                                                            |
| `.github/scripts/verifier-paths.mjs`         | export `FILES_API_MAX = 3000`                                                                                                                                                                                             |
| `.github/scripts/verifier-label.sh`          | label at or above the cap, with its own message; the header says so                                                                                                                                                       |
| `.claude/hooks/guard-verifiers.mjs`          | `prState()`: the same rule, from the imported constant                                                                                                                                                                    |
| `.claude/hooks/guard-verifiers.test.sh`      | 3000 listed of 3000 → deny; 2999 of 2999 → allow                                                                                                                                                                          |
| `.github/scripts/run-base-verifiers.test.sh` | lint: the key, its one exact line, twice; probes (missing from `detect` only, from `verifiers` only, longer, on a step, `cache-mode`); the trigger scan with probes (`.yaml`, dot-named, flow sequence, trailing comment) |
| `.github/scripts/verifier-label.test.sh`     | the allowlist line; probes (missing, longer, `cache-mode`); the shell literal pinned to `FILES_API_MAX`; 3000 listed of 3000 → label, 2999 of 2999 → none, no verifier path in either                                     |
| `.github/SECURITY.md`                        | Supply chain: read-only cache, the time limits, the trigger test                                                                                                                                                          |
| `docs/changelog/`, `docs/plan.md` (if a row) | a fragment; no row moves                                                                                                                                                                                                  |

## Test plan

`bash .github/scripts/run-base-verifiers.test.sh` and `bash .github/scripts/verifier-label.test.sh`, each
new rule probed by breaking a copy. The rest runs in CI. What no test here can show is GitHub's own
behaviour: the wait against the limit, above.

## Risks / rollback

- A slow GitHub day cancels a run at 10 minutes: red, and a re-run fixes it. Rollback is a revert.
- `pull_request_target` runs `main`'s copy, so none of this takes effect on this PR's own runs.

## Out of scope

- The quadratic pattern in `hold-the-bar.mjs`: the limit bounds it in `verifiers`. `quality` runs the same
  script with no limit; a tech-debt row.
- Making `verifiers` a required check: it waits on its five probes.
- `workflow_run` and `issue_comment`, which also run `main`'s copy.

## Review-response log

Lenses (AGENTS.md → Review by risk, the CI row; workflow changes): `correctness-reviewer`,
`security-reviewer`. No external read owed.

### Round 1 (this plan): correctness P0 0 · P1 2 · P2 3, security P0 0 · P1 1 · P2 5

> Models: correctness: opus, security: opus

| #      | Lens                       | Critique (short)                                                                     | Verdict      | Resolution                                                                        |
| ------ | -------------------------- | ------------------------------------------------------------------------------------ | ------------ | --------------------------------------------------------------------------------- |
| C1     | Correctness, P1            | The approval wait against the limit is unproved, and the rollback fails its own lint | **accepted** | Settled by run 50382057072 (88 hours, past the 6-hour default); rollback restated |
| C2, S1 | Both, P1                   | The 3000-file hole is also in the local hook, which the plan calls the fallback      | **accepted** | One constant, both callers, cases for each                                        |
| C3     | Correctness, P2            | A 3000-file case with a total of 3001 cannot fail                                    | **accepted** | The totals are named                                                              |
| C4, S+ | Both, P2                   | One "missing" probe that deletes both lines hides a weaker count                     | **accepted** | One probe per job                                                                 |
| C5     | Correctness, P2            | Script header, log line and job times                                                | **accepted** | In the file table; "under a minute"                                               |
| S2     | Security, P2               | Better evidence for the wait                                                         | **accepted** | As C1                                                                             |
| S3     | Security, P2               | The scan is worded as a stronger control than it is                                  | **accepted** | Design says it catches an omission                                                |
| S4     | Security, P2               | A shell glob skips dotfiles and `.yaml`                                              | **accepted** | `find`, with probes                                                               |
| S5     | Security, P2               | Set `cache-mode: none`                                                               | **rejected** | Nothing restores a cache; not worth a throwaway-repository probe                  |
| S6     | Security, P2               | The `claude-review.yml` residual is stale the same way                               | **accepted** | Same edit                                                                         |
| S7     | Security, outside the diff | `quality` runs `hold-the-bar.mjs` with no limit                                      | **filed**    | Tech-debt row                                                                     |

Re-check of the P1 fixes (fb1b447f8): correctness P0 0 · P1 0 · P2 1, security P0 0 · P1 0 · P2 1. Both P2s
were wording (what the 88-hour run proves; why `cache-mode: none` is declined), fixed here.

### Round 2 (the diff at 164b1a440): correctness P0 0 · P1 1 · P2 0, security P0 0 · P1 1 · P2 1

> Models: correctness: opus, security: opus

| #      | Lens         | Critique (short)                                                                                       | Verdict      | Resolution                                                                  |
| ------ | ------------ | ------------------------------------------------------------------------------------------------------ | ------------ | --------------------------------------------------------------------------- |
| C1, S1 | Both, P1     | Under `pipefail`, `grep -v … \| grep -q` loses a match near the top of a large file, `ci.yml` included | **accepted** | One `grep`, no pipe; a probe with a large file, which fails on the old line |
| S2     | Security, P2 | "Cannot reach" the cache says more than GitHub's page: a restore is possible                           | **accepted** | "Cannot write to", and a job's own `cache-mode` is named                    |
| C+     | Correctness  | The integrity plan still gives the old cache behaviour                                                 | **accepted** | A dated note there                                                          |
