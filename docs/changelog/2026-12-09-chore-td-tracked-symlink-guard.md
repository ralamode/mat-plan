# CI — a pull request cannot add a symbolic link to the repository

CI and tooling only; the app does not change.

- **2026-12-09** — **`pnpm format:check` (so `pnpm verify` and CI's `Format check`) fails on a tracked
  symbolic link** and names it. CI skips the build, the e2e smoke and the mutation proof for a pull
  request that changes only documentation-type paths; a link from code into one of those paths would
  have let an edit to code look like an edit to documentation. None exists today. New
  `.github/scripts/check-no-symlinks.mjs`, with its self-test in `guards:test`
  ([plan](../plans/td-tracked-symlink-guard.md)).
- **`changed-scopes.mjs`:** the comment on the list of skippable paths now states both things the list
  relies on: no tracked links (enforced) and no code that imports or reads a skippable path (review
  only).
