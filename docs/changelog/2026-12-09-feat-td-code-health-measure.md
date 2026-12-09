# A report that ranks the files and tests hardest to work in

Tooling and docs only; the app does not change.

- **2026-12-09** — **`pnpm health:report`** ranks tracked source files and tests by size, comment
  share, backlog ids and markers left in comments, duplicated lines, mocks per test and tests that
  read source files as text, and prints one queue: the files that cross the most thresholds first
  ([plan](../plans/td-code-health-measure.md)). `--json` prints every file's numbers in a stable
  form, for the CI check that follows. It reads tracked files only, adds no dependency, and exits
  with an error rather than print a partial count. Its self-test runs in `pnpm guards:test`.
- **Docs:** a tech-debt entry for the missing measurement, with the three parts of its fix.
