# Beta 1 gate 1, chunk 0 — the plan for the real-runner spike (PR 6), refreshed before its code

[Plan → § Refresh · PR 6](../plans/beta1-g1-chunk-0-contract.md#refresh--pr-6-0c-i--2026-12-01-before-its-code).
Docs only; nothing in the app changes.

- **2026-12-01** — **BETA1-G1 chunk 0, PR 6: the file table, the exit tests and their controls are
  written down, ahead of any code.** PR 6 is the test runner that drives the real Server Actions
  against an in-process database, so a stand-in and the real action cannot quietly disagree.
- **A scratch probe already ran it.** The real put-on, ✓, day read and un-tick ran under Vitest
  against a migrated, seeded PGlite, in four to twelve seconds for the file. The probe is not in the
  PR; what it does not show (CI, the rest of the suite) is listed as unverified.
- **Two of the plan's three open seams changed once the code was read.** The action tests hold no
  shared mock factories to extract: three small ones repeat across six files and get one home.
  And the seeder the runner needs already exists as the function `db:verify` and every e2e
  database call, so the refresh proposes that nothing is lifted in this PR.
- **The control is sharper than "a database that throws".** The runner's database client can be
  cut whole, or at the transaction alone, so a test shows which writer was reached. A refused
  input stays green with the database cut, which is why a refusal was never the exit.
- **Size:** about 345 source lines as one PR, so chunk 0 stays at eleven PRs, if the proposal on
  the seeder is accepted. Two questions are left for the panel and the contract owner.
