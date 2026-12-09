# Guard self-tests that build scratch git repositories can no longer write to this one

Tooling and docs only; the app does not change.

- **2026-12-09** — Fifteen guard self-tests in `pnpm guards:test` built scratch git repositories
  while inheriting the caller's `GIT_*` variables and global config. Run from a git hook, which
  exports `GIT_DIR`, they would have initialised, staged and committed into the real repository, as
  #531 did. Each now sources one helper, `.github/scripts/scratch-git.sh`. It removes every inherited
  `GIT_*` variable and ignores global, system and user-level git config. At the end it checks that
  this checkout and any inherited git directory and index are unchanged: `HEAD`, branch, local
  config and the staged entries ([plan](../plans/td-selftest-git-env.md)). The helper's self-test,
  `scratch-git.test.sh`, plants a hook's `GIT_DIR` and a global config. It also fails any
  `guards:test` entry whose own text runs a bare `git` without the helper (a git started by a script the
  test runs is not seen). The hazard was latent: no hook runs these
  self-tests today.
- **Docs:** the #531 lesson names the helper, and says to check against a linked-worktree git
  directory, the case that flips `core.bare`.
