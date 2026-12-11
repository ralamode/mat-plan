# The `@claude review` workflow does nothing but post a notice while its secret is unset

_`DX-1` follow-up: while the review workflow is dormant (no `CLAUDE_CODE_OAUTH_TOKEN`), a writer's
`@claude review` comment no longer checks out `main`, runs the review action or its CLI installer.
Status: **draft** (correctness and security lenses owed; § Review-response log)._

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

After this change a dormant run is one secret-free check and one notice: the PR gets _"claude-review
is dormant: the `CLAUDE_CODE_OAUTH_TOKEN` secret is not set"_ with the run URL, so the comment is
never met with silence. Setting the secret (the runbook's activation steps) restores today's
behaviour with no other change.

## Acceptance

1. **Dormant (secret unset):** an `@claude review` comment from a writer runs the `gate` job (no
   checkout, no third-party action, `permissions: {}`), which outputs `active=false`. The `review`
   job is **skipped**. The `post` job runs and posts exactly one comment, the dormant notice with
   the run URL. Checked by `review-post.test.sh` (the notice, one post, exit 0) and by reading the
   run's job graph on a real comment after merge (§ Owed by the maintainer).
2. **Active (secret set):** `gate` outputs `active=true`; `review` and `post` run exactly as today.
   The `review` job's own trigger conditions are unchanged, only moved to `gate`.
3. **Not a review request** (another comment, an issue, a non-writer): `gate` is skipped, so
   `review` and `post` are skipped too. No runner starts beyond today's (today `review` is skipped
   by the same expression).
4. **The output is a boolean, never the secret.** The step sets `HAS_TOKEN` to the expression
   `secrets.CLAUDE_CODE_OAUTH_TOKEN != ''`, which GitHub evaluates to `true` or `false`; the step
   writes `active=true` only for the exact string `true`, otherwise `active=false`.
5. **`ACTIVE` unset reads as active** in `review-post.sh`, so the script's existing cases (and a
   run from before this change) keep their behaviour. A test pins it.

## How it works

### The workflow (`.github/workflows/claude-review.yml`)

```yaml
gate:
  name: gate (is the secret set?)
  if: <the review job's three conditions, moved here verbatim>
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
        if [ "$HAS_TOKEN" = true ]; then echo active=true; else echo active=false; fi >> "$GITHUB_OUTPUT"
review:
  needs: gate
  if: needs.gate.outputs.active == 'true'
  # … unchanged …
post:
  needs: [gate, review]
  if: always() && needs.gate.result == 'success' && (needs.gate.outputs.active != 'true' || needs.review.result != 'skipped')
  env (on the step): ACTIVE: ${{ needs.gate.outputs.active }} # added; the rest unchanged
```

- `secrets` cannot appear in a job-level `if:`; a step's `env` can read it, and a job output can
  carry the step's result. That is GitHub's documented route for a job conditional on a secret.
- `review` without `always()` is skipped whenever `gate` is skipped or fails, so a broken gate
  can never start the model job.
- `post`'s condition: `gate` succeeded, and either the workflow is dormant (post the notice) or
  `review` actually ran (today's condition). A `gate` failure posts nothing: the gate is a two-line
  shell step, and its failure shows in the run list.

### The post script (`.github/scripts/review-post.sh`)

Before the existing "no review" branch: when `ACTIVE` is set and is not `true`, post the dormant
notice and exit 0. The notice names the secret and points at the runbook's activation steps; it
holds no PR or model text.

### Docs

- `docs/runbooks.md` → `CLAUDE_CODE_OAUTH_TOKEN`: the dormant paragraph says what a comment now
  gets (the dormant notice, no review job), replacing "the failed or ran out of budget notice".
- `.github/SECURITY.md` → the review workflow's paragraph: one sentence that the `review` job runs
  only when the secret is set.
- The workflow's header comment: one line for the gate.

## Files

| File                                     | Change                                              |
| ---------------------------------------- | --------------------------------------------------- |
| `.github/workflows/claude-review.yml`    | the `gate` job; `review` and `post` read its output |
| `.github/scripts/review-post.sh`         | the dormant notice when `ACTIVE` is not `true`      |
| `.github/scripts/review-post.test.sh`    | three cases: dormant, `ACTIVE=true`, `ACTIVE` unset |
| `docs/runbooks.md`                       | the dormant paragraph                               |
| `.github/SECURITY.md`                    | one sentence                                        |
| `docs/plans/dx-1-gate-dormant-review.md` | this plan                                           |
| `docs/changelog/<date>-<branch>.md`      | the fragment                                        |

## Risks

- **Activation could be silently blocked** if the gate's expression read wrong. Mitigation: the
  runbook's activation check (step 3) already comments `@claude review` and expects a review; a
  dormant notice there instead says plainly that the secret is not seen.
- **The `post` job now runs on a dormant request** (today it runs after a failed `review`). It runs
  the same GitHub-owned, SHA-pinned checkout and download-artifact steps it runs on every active
  request, no model and no PR code, so it adds no new surface. Download-artifact finds nothing and
  is already `continue-on-error`.
- **A secret set but empty** cannot be saved by GitHub, so `!= ''` is the whole test.

## Alternatives considered

- **Record it as an accepted residual** (SECURITY.md): declined by the maintainer, above.
- **Gate each step of `review` on a job-level env:** keeps a runner and the job start for nothing,
  and a later step added without the condition would run unguarded. One job-level gate cannot be
  forgotten.
- **No notice while dormant (skip `post` too):** quieter, but a writer's request would be met with
  silence, which the workflow's header rules out.

## Out of scope

- The CLI installer's `curl | bash` while **active** stays the accepted residual SECURITY.md
  already records.
- The sheet row on `ci.yml`'s Playwright comment: this PR does not touch `ci.yml`.

## Owed by the maintainer

After merge, once (no secret is changed): comment `@claude review` on any open PR you opened. Within
a minute, expected: one comment starting **claude-review is dormant**; in the run (Actions →
claude-review → the newest run), `gate` green, `review` skipped, `post` green.

## Review-response log

_Filled in as the lenses report._
