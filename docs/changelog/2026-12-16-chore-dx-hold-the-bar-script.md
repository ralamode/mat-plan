# CI fails a pull request that silences a checker or skips a test without saying why

- **Who it affects:** anyone opening a pull request, and the agents that open most of them.
  - Before, the "hold the bar" check was a script an agent ran by hand before a pull request and
    read for itself. Nothing made it run, and it flagged every new suppression, justified or not, so
    its result could only ever be advice.
  - Now the `quality` job, which every pull request must pass, runs it on the pull request's diff,
    and so does the pre-push hook. It **fails** on a new `@ts-ignore`, `eslint-disable`, coverage
    ignore, `squawk-ignore` or `gitleaks:allow` with no reason on its line or the line directly
    above; on a focused test (`.only`); on a skipped test with no reason; and on an empty `catch`
    with no reason. Each is fixed in the diff by saying why, or by removing the cause; there is no
    label to skip it.
  - It **warns**, without failing, on what only a person can judge: a deleted test file, fewer test
    cases or assertions than before, a new "not implemented", and an edit to the bar itself (the
    agent rules, the definition of done, CI, hooks, lint, TypeScript and test configs). Each warning
    is also an annotation on the pull request's files.
  - Replayed over the last 300 merged pull requests, it would have failed 3, each an empty `.catch`
    with no comment.
- Plan: [dx-hold-the-bar-script.md](../plans/dx-hold-the-bar-script.md).
