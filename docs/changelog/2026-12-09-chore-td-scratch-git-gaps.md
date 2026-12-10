# The guard self-tests' git-safety check closes its known gaps

Tooling and docs only; the app does not change.

- **2026-12-09** — The helper that keeps guard self-tests from writing to the real repository
  (`.github/scripts/scratch-git.sh`, #965) closes the seven gaps its review left open
  ([plan](../plans/td-scratch-git-gaps.md)). Its coverage check now also sees git run by path
  (`/usr/bin/git`, or a shim whose path ends in `/git`) or through a `${NAME:-git}` expansion. It accepts only a check whose result
  is counted and that runs before the script exits, and it reads a `source` line split across two
  lines. Every self-test's `source` line ends in `|| exit 1`, so a missing helper stops the test
  before any git runs. The end check reads from `/`, so a test that ends in a folder it deleted no
  longer reports a false change. It records `CI` when the helper is sourced, so a test that unsets
  `CI` later keeps the CI rule. A new case proves that relative inherited paths are watched.
