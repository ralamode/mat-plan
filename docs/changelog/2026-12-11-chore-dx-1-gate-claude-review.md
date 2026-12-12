# The `@claude review` workflow runs nothing but a notice while its secret is unset

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, with `CLAUDE_CODE_OAUTH_TOKEN` unset (dormant since 2026-09-30), a writer's
    `@claude review` comment still started the `review` job: it checked out `main`, ran the pinned
    `claude-code-action`, and that action's CLI installer ran before the job failed for the missing
    token. The PR then got "failed or ran out of budget".
  - Now a `gate` job (no checkout, no action, no permissions) reads only whether the secret is set.
    When it is not, `review` is skipped and the `post` job comments "claude-review is dormant" with
    the run URL. If the gate itself does not finish, the PR gets "could not check whether it is
    turned on" instead of silence. With the secret set, nothing changes.
- **Proofs:** `review-post.test.sh` gains ten cases: the dormant notice (with and without a review
  file), a gate that succeeded with no output ("could not check"), `ACTIVE=true` keeping the
  failure notice, a failed gate with and without an output, a cancelled, empty or malformed gate
  result, and a gate success posting the review as before.
- **Docs:** SECURITY.md's `curl | bash` residual now names `main`'s cache-scope chain, which comes
  back on activation, and runbook step 6 checks whether the CLI updates itself at run time. The
  workflow's comments now say which action version their line cites and their read-guard probe
  came from.
- **Plan:** [dx-1-gate-dormant-review.md](../plans/dx-1-gate-dormant-review.md).
