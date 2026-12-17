# A plan: the checks that compare a pull request with main run from main's copy

- Plan only, so far: [dx-verifier-integrity.md](../plans/dx-verifier-integrity.md). The checks that
  compare a pull request with its base (hold-the-bar, the feature-guide, catalog and status guards)
  run today as the pull request wrote them, so a change can edit a checker and be graded by the
  edited copy.
- The plan adds a workflow that runs `main`'s copy of each against the pull request's tree, read as
  data and never executed, and a job that waits for the maintainer when a pull request touches a
  checker, a workflow, a hook or a manifest, or carries a skip label. A local hook (the next PR) asks
  before an agent session edits those files.
- What it does not close is stated: agents act through the maintainer's account, which can approve
  the wait and holds the branch rules' admin bypass.
