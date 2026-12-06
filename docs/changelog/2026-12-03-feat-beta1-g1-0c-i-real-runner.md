- **2026-12-03** — **BETA1-G1 chunk 0, PR 6b: the case table runs the real Server Actions against a
  migrated PGlite, and the day fake, from one list of cases** ([plan](../plans/beta1-g1-chunk-0-refresh-pr-6.md)
  → "Refresh · PR 6" and its 2026-12-03 amendment; [guide](../features/program-contract.md) → "The
  case table"). `apps/web/test/case-table/`: a case is calls and answers over a transport, never a
  Server Action. The write case puts an athlete on a program, ticks a set with 25 s where 30 is
  prescribed, and checks the answer, the day's read and the stored set read directly, then un-ticks
  it and checks the hide stamp. Its controls cut the database away (it must fail for that reason and
  write nothing) and cut only `transaction` (each writer must be reached). The first parity case holds
  the fake and the action to the same `bad_value` for a refused un-tick (C31); a third proves a login
  with no household cannot write. Coverage is read from the action registry, the runner's day object
  is pinned to the page's, and the one test-file edge into `packages/db/scripts` is pinned. Three
  action tests now take their repeated boundary mocks from `test/action-boundaries.ts`.
