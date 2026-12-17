# A pull request that edits a CI checker can no longer make that checker pass itself

- **Who it affects:** anyone opening a pull request, and the agents that open most of them.
  - Before, the four checks that compare a pull request with `main` (feature guides, the movement
    library's records, the changelog fragment, hold the bar) ran the pull request's own copy of each
    script. A pull request could edit a checker and be judged by the edited copy.
  - Now a new `verifiers` check runs `main`'s copy of all four against the pull request's files,
    which it only reads. Editing a checker changes nothing until that edit is on `main`.
  - A pull request that touches a workflow, a guard script, a hook or a package manifest, or carries
    `docs-skip-feature-map` or `docs-skip-changelog`, waits for the maintainer to approve the run.
    Each new push, label or description edit waits again.
  - The `quality` job's copies of the four checks stay. `verifiers` is not required until the
    maintainer creates its two environments and adds it to the branch rules.
- Plan: [dx-verifier-integrity.md](../plans/dx-verifier-integrity.md).
