# Beta 1 gate 1, chunk 0 — the plan for the lane ranges and the case register (PR 10), refreshed before its code

[Plan → § Refresh · PR 10](../plans/beta1-g1-chunk-0-contract.md#refresh--pr-10-0e-ii--2026-12-04-before-its-code).
Docs only; nothing in the app changes.

- **2026-12-04** — **BETA1-G1 chunk 0, PR 10: how each lane's numbers are reserved, how a screen
  still waiting on data is kept off live pages, and how the contract's test cases are registered,
  written down ahead of any code.**
- **Each lane's block of test ids, test athletes and mutation-test numbers goes into one file,**
  under public lane names, and tests fail on any patch or fixture id outside the blocks.
- **A screen that waits on a field marks itself in its own file,** so no lane edits a contract
  file to add one, and a test keeps live pages from importing it.
- **The contract's test cases are listed in one file, 40 of them** (the spec added three since the
  plan said 37). A case counts as written only when it exists, runs against the real database and calls the action it tests;
  the list is checked against the spec's own table.
- **The coordination board stays outside the repo,** as the repo's working rules already say. The next PR's spec Delta rewords the launch criteria and chunk lines that still name a board file or the old ranges.
- **Size:** about 195 source lines and 430 in the diff. Four lenses panelled it, and an independent
  (Codex) read followed; every finding is in the plan's log.
