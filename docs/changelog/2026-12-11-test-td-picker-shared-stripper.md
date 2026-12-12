# The movement picker's privacy scan reads its code through the shared comment stripper

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, the picker's source scan (the test that its modules import only an allowlist and send
    the search text nowhere) took comments out with its own two regexes. A `/*` inside a string,
    such as a glob, hid every line up to the next `*/`, so an import there would not be checked.
  - Now it reads each module through `code()` from `apps/web/test/source-scan.ts`, the parser-based
    stripper the other test suites use since #1033. That was the last copy in the tests; CI's
    `changed-scopes.mjs` keeps a plain-JS regex pair of its own.
- **Guide:** [movement-picker.md](../features/movement-picker.md), the P6 bullet, says which
  stripper the scan uses.
