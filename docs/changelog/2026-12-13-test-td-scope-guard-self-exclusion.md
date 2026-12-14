# The household-scope guard now reads every test file except its own

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, the guard that stops screens and pages from reaching the family lookup directly
    skipped every file whose name ended in `scope.test.ts`, meaning to skip only itself. It
    also skipped `apps/web/lib/dal/day/row-scope.test.ts`, and would have skipped any later
    `…-scope.test.ts` outside the data layer, where naming the lookup is exactly what it forbids.
  - Now `packages/db/src/scope.test.ts` skips only its own path. A new planted case pins that
    the sweeps' own file patterns drop only that path; on the old rule it fails. (Probed once by
    hand, not committed: a planted `apps/web/app/zz-probe-scope.test.ts` naming `rowScope` turned
    the guard red.)
