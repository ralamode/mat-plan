# The `@claude review` workflow does nothing but post a notice while its secret is unset

_`DX-1` follow-up: while the review workflow is dormant (no `CLAUDE_CODE_OAUTH_TOKEN`), a writer's
`@claude review` comment no longer checks out `main`, runs the review action or its CLI installer.
Status: **reviewed** (correctness and security lenses, Opus, 2026-12-11; § Review-response log)._

## Where this sits

- **Owning row:** `DX-1` in [plan.md](../plan.md), the on-request review workflow. Its threat model
  is [dx-1-claude-review.md](./dx-1-claude-review.md); nothing in it changes for an active run.
- **Closes** the Tech-Debt (Beta 1) row _"The dormant @claude review workflow still runs on a
  writer's comment: it checks out main, runs the pinned action and the vendor's curl | bash
  installer, and only then fails for the missing secret"_ (P2, from #970's security lens).
- **Decided by the maintainer (2026-12-11):** gate the job on the secret being set, read through a
  prior job's output (option 2). Option 1, recording the run as an accepted residual in
  SECURITY.md, was declined: the gate removes the run instead of documenting it, and covers any
  later dormant period too.
- _Roadmap alignment (2026-12-11): checked against the private roadmap; nothing to add here. No
  `ID-1` keep-open item is touched._ Roadmap: none moved.

## Goal

Dormant by choice since 2026-09-30 ([runbooks.md](../runbooks.md) → `CLAUDE_CODE_OAUTH_TOKEN`), the
workflow still starts its `review` job on every writer's `@claude review`. That job checks out
`main`, runs the review prefetch, then the pinned `claude-code-action`, whose `curl … | bash` CLI
installer runs before the action fails for the missing token. It runs in `main`'s Actions cache
scope, which `migrate.yml` restores its pnpm cache from in the job that holds the production
database secret. Exposure is low today (a read-only token, no secret, writers only), but none of
that work has any purpose while the secret is unset.

After this change a dormant run is one shell line in a job with no checkout, no action and no
permissions, then one notice: the PR gets _"claude-review is dormant: the
`CLAUDE_CODE_OAUTH_TOKEN` secret is not set"_ with the run URL, so the comment is never met with
silence. Setting the secret (the runbook's activation steps) restores today's behaviour with no
other change.

## Acceptance

1. **Dormant (secret unset):** an `@claude review` comment from a writer runs the `gate` job (no
   checkout, no action, `permissions: {}`), which outputs `active=false`. The `review` job is
   **skipped**. The `post` job runs and posts exactly one comment, the dormant notice with the run
   URL. Checked by `review-post.test.sh` and by the run's job graph on a real comment after merge
   (§ Owed by the maintainer).
2. **Active (secret set):** `gate` outputs `active=true`; `review` and `post` run exactly as today.
   `review` keeps its own three trigger conditions as well as reading the gate (a deliberate copy:
   the job that holds the secret keeps its own guard). Checked at activation, by the runbook's
   step 3; nothing can check it while the secret is unset.
3. **Not a review request** (another comment, an issue, a non-writer): `gate` is skipped, so
   `review` and `post` are skipped too. No runner starts (today `review` is skipped by the same
   expression).
4. **The gate's shell sees a boolean.** The step sets `HAS_TOKEN` to the expression
   `secrets.CLAUDE_CODE_OAUTH_TOKEN != ''`, which GitHub evaluates to `true` or `false`; the step
   writes `active=true` only for the exact string `true`, otherwise `active=false`. The run log's
   env dump for that step shows `HAS_TOKEN: false` on the post-merge check. _Unverified until
   then:_ the runner may be sent the secret's value to evaluate the expression, which is why the
   job runs nothing but the runner and one shell line.
5. **The gate never fails silently.** When `gate` fails, is cancelled or times out, `review` is
   skipped (no `always()`) and `post` posts _"claude-review could not check whether it is turned
   on (gate job: <result>)"_. The result is printed only if it is lower-case letters or `_`,
   otherwise `unknown`.
6. **`review-post.sh` reads two new inputs**, in this order: `GATE_RESULT` (unset reads as
   `success`; anything else, the "could not check" notice) and `ACTIVE` (unset reads as `true`, so
   every existing case keeps its behaviour; **set but empty, after a gate `success`, is the "could
   not check" notice with `no_answer`**, so a gate that succeeded without writing its output can
   never let a review file through, and is not misreported as an unset secret). Tests in
   `review-post.test.sh`: dormant with no file, dormant over a review file, `ACTIVE=true` with no
   file (the failure notice), `ACTIVE=''` (`no_answer`), gate `failure`, gate `failure` with
   `ACTIVE=''` (what a real failed gate sends; pins the order), an empty gate result (`unknown`),
   gate `cancelled` over `ACTIVE=true` and a review file, a malformed gate result (`unknown`), gate
   `success` + `ACTIVE=true` (the review is posted). The harness unsets `ACTIVE` and `GATE_RESULT` when a case
   does not set them, so "unset" is tested even if the caller's shell exports either.

## How it works

### The workflow (`.github/workflows/claude-review.yml`)

```yaml
gate:
  name: gate (is the secret set?)
  if: <the three trigger conditions>
  runs-on: ubuntu-latest
  timeout-minutes: 2
  permissions: {}
  outputs:
    active: ${{ steps.secret.outputs.active }}
  steps:
    - id: secret
      env:
        HAS_TOKEN: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN != '' }}
      run: |
        if [ "$HAS_TOKEN" = true ]; then echo active=true; else echo active=false; fi >>"$GITHUB_OUTPUT"
review:
  needs: gate
  if: needs.gate.outputs.active == 'true' && <the same three trigger conditions>
  # … unchanged …
post:
  needs: [gate, review]
  if: >-
    always() && needs.gate.result != 'skipped' &&
    (needs.gate.result != 'success' || needs.gate.outputs.active != 'true' || needs.review.result != 'skipped')
  env (on the step): GATE_RESULT, ACTIVE # added; the rest unchanged
```

- `secrets` cannot appear in a job-level `if:`, but a step's `env` can read it and a job output can
  carry the step's result. This works by construction; it is not cited from a GitHub page.
- `review` without `always()` is skipped whenever `gate` is skipped or fails, so a broken gate can
  never start the model job.
- `post` runs whenever `gate` ran: it did not succeed (the "could not check" notice), the workflow
  is dormant (the dormant notice), or `review` ran (today's behaviour). When dormant, `SHA` and
  `REVIEW_RESULT` are empty and `skipped`, and the script exits before reading either.

### The post script (`.github/scripts/review-post.sh`)

Before the existing "no review" branch: a gate result other than `success` posts the "could not
check" notice; then an `ACTIVE` other than `true` posts the dormant notice. Both exit 0, and
neither holds PR or model text: a constant, the sanitized gate result and the run URL.

### Docs

- `docs/runbooks.md` → `CLAUDE_CODE_OAUTH_TOKEN`: the dormant paragraph says what a comment now
  gets; activation step 3 says a dormant notice there means the secret is not seen.
- `.github/SECURITY.md` → "CI / Actions secrets": the `review` job starts only when the gate sees
  the secret. The `curl | bash` accepted residual now also names `main`'s cache-scope chain, which
  comes back on activation, and the two changes that would close it.
- `docs/architecture.md`: the claude-review node names the gate.
- The workflow's header comment: one line for the gate.

## Files

| File                                     | Change                                                     |
| ---------------------------------------- | ---------------------------------------------------------- |
| `.github/workflows/claude-review.yml`    | the `gate` job; `review` and `post` read its result        |
| `.github/scripts/review-post.sh`         | the "could not check" and dormant notices                  |
| `.github/scripts/review-post.test.sh`    | ten cases (Acceptance 6); the harness unsets what it skips |
| `docs/runbooks.md`                       | the dormant paragraph; activation step 3                   |
| `.github/SECURITY.md`                    | the gate; the residual's cache-scope chain                 |
| `docs/architecture.md`                   | the claude-review node                                     |
| `docs/plans/dx-1-gate-dormant-review.md` | this plan                                                  |
| `docs/changelog/<date>-<branch>.md`      | the fragment                                               |

## Risks

- **Activation could be silently blocked** if the gate's expression read wrong. Mitigation: the
  runbook's activation check (step 3) already comments `@claude review` and expects a review; a
  dormant notice there instead says plainly that the secret is not seen.
- **The `post` job now runs on a dormant request** (today it runs after a failed `review`). It runs
  the same GitHub-owned, SHA-pinned checkout and download-artifact steps it runs on every active
  request, no model and no PR code, so it adds no new surface. A dormant run uploads no artifact,
  so no model text can reach it; download-artifact is already `continue-on-error`.
- **A secret set but empty** cannot be saved by GitHub, so `!= ''` is the whole test.
- **Re-running an older run** (actions: write) probably uses that run's original workflow file, so
  the pre-gate behaviour stays reachable that way until those runs age out. Negligible: a writer can
  simply comment instead, and that run is gated. _(Unverified.)_

## Alternatives considered

- **Record it as an accepted residual** (SECURITY.md): declined by the maintainer, above.
- **Gate each step of `review` on a job-level env:** keeps a runner and the job start for nothing,
  and a later step added without the condition would run unguarded. One job-level gate cannot be
  forgotten.
- **No notice while dormant (skip `post` too):** quieter, but a writer's request would be met with
  silence, which the DX-1 plan's invariant ("the requester never gets silence") rules out.

## Out of scope

- The CLI installer's `curl | bash` while **active** stays an accepted residual; this PR only
  writes down the cache-scope half of it.
- `post`'s concurrency group can drop an older pending `post` when several `@claude review`
  comments arrive fast (a pre-existing gap from #185, unchanged here): a Tech-Debt (Beta 1) row.
- The sheet row on `ci.yml`'s Playwright comment: this PR does not touch `ci.yml`.

## Owed by the maintainer

After merge, once (no secret is changed): comment `@claude review` on any open PR you opened. Within
a minute, expected: one comment starting **claude-review is dormant**; in the run (Actions →
claude-review → the newest run), `gate` green with `HAS_TOKEN: false` in its step's env, `review`
skipped, `post` green.

## Review-response log

### Plan round 1, correctness lens (Opus, 2026-12-11): P0 0 · P1 0 · P2 4 · NIT 2

The lens walked `post`'s truth table against the in-progress code and found no wrong-data path.

1. **P2, a failed gate meant silence**, against DX-1's "never silence". **Fixed:** `post` runs
   whenever `gate` ran, and a non-success gate posts "could not check" (Acceptance 5).
2. **P2, the active half has no check before activation.** **Fixed:** Acceptance 2 says it is
   checked at activation (runbook step 3); the owed check reads `HAS_TOKEN: false` in the env dump.
3. **P2, the tests and the plan disagreed; "set but empty is dormant" was unstated.** **Fixed:**
   Acceptance 6 and the Files table.
4. **P2, the harness did not pin "unset"** (an exported `ACTIVE` leaked in). **Fixed:** the
   harness unsets `ACTIVE` and `GATE_RESULT` when a case does not set them.
5. **NIT, the architecture diagram had no gate.** **Fixed.**
6. **NIT, "nothing else runs" overstated the dormant path** (post still checks out `main`'s
   scripts). **Fixed:** "no PR checkout, no model, no installer".

Outside the diff: `post`'s concurrency group can drop an older pending notice. Pre-existing (#185);
filed as a Tech-Debt (Beta 1) row.

### Plan round 1, security lens (Opus, 2026-12-11): P0 0 · P1 0 · P2 3

No fail-open, no exposure of the secret, nothing weaker on the active path.

1. **P2, the `curl | bash` residual did not name the cache-scope chain** that comes back on
   activation. **Fixed:** one sentence in SECURITY.md's residual, naming both closes.
2. **P2, `review` lost its own trigger conditions.** **Fixed:** kept beside the gate's output, with
   a comment saying the copy is deliberate.
3. **P2, "secret-free" overstated the gate** (the runner may be sent the value) and "documented
   route" was uncited. **Fixed:** the wording in this plan and the workflow comment; the claim is
   marked unverified (Acceptance 4).

Also noted: a re-run of a pre-merge run keeps the old file. **Added** to Risks.

### Diff round 1 (Opus, 2026-12-11): correctness P0 0 · P1 0 · P2 1 · NIT 2; security P0 0 · P1 0 · P2 1 · NIT 2

No P0 or P1, so no verdicts are owed. Each fix below is a line or two that needs no re-check
(AGENTS.md → "P2s are filed, not fixed, unless…"). The orchestrator also folded in a sheet row
whose trigger this PR meets, and that is re-checked separately.

1. **Correctness P2: nothing tested the gate-before-`ACTIVE` order**, and every gate-failure case
   sent an `ACTIVE` a real run never sends. Swapping the two blocks kept the suite green.
   **Fixed:** `GR=failure ACT=''` (what a failed gate really sends) expects "gate job: failure".
   Probed: the swap now fails it.
2. **Correctness NIT: an empty `GATE_RESULT` was untested.** **Fixed:** `GR=''` expects `unknown`.
3. **Correctness NIT and security P2, SECURITY.md:** "the step below" came before the step it
   named, and the claim that the pinned binary closes the chain was only half supported: it skips
   the installer, but whether the CLI updates itself at run time is unverified. **Fixed:** the
   mitigation sentence comes first. Dropping `cache: pnpm` closes the chain; the pinned binary
   closes the installer half only if the CLI does not self-update (marked unverified). Runbook
   step 6 now names that check.
4. **Security NIT: the gate's comment said "the action then re-checks write access"**, but the
   gate runs no action. **Fixed:** the sentence moved to `review`'s comment.
5. **Security NIT: an empty `ACTIVE` (the gate succeeded, wrote nothing) gave the dormant notice,
   which blames the secret.** **Fixed:** it is now "could not check (gate job: `no_answer`)", still
   fail-closed. Acceptance 6 was updated, and the probe that deletes the line fails the
   `ACTIVE=''` case.

**Folded in:** the Tech-Debt (Beta 1) row "claude-review.yml's comments say the sandbox read guard
was probed on the pinned CLI 2.1.285 … and cite the action's line numbers from v1.0.237". Its
trigger, the next claude-review.yml edit, is this PR. The comments now say: every pin since v1.0.237
merged dormant and unread, so activation re-reads from v1.0.237; the `action.yml` line cites are
v1.0.237's; and the read-guard probe was on CLI 2.1.285, to be re-probed at activation. The row's
third option, rewriting the cites against the pinned SHA, is left to activation, which re-reads
that SHA anyway.
