# Beta 1 — the remaining work divided into lanes and slices, and a performance ledger

[Milestone → Lanes for Beta 1](../milestones/beta-1.md#lanes-for-beta-1-vertical-slicing) ·
[performance ledger](../performance-ledger.md). Docs only; nothing in the app changes.

- **Beta 1's screen work keeps three lanes, cut by surface:** the day page (L), the programs pages
  (P), and setup with its documents (O). A cut by feature was argued and not taken: scheduling and
  logging both change the day page's files and its guide, which `docs/parallel-work.md`'s first gate
  refuses.
- **The work is ordered as four vertical slices** through the migrations, the writers and the
  screens: a set that keeps where its numbers came from; each athlete's own days and moving one;
  extras and the weigh-in; invite and setup. One rule closes a slice: its shapes pass Gate B, the
  contract owner's integration PR puts the screen live, and the lane's e2e proves it there.
- **Every builder has a file list and a guide rule,** not only the three lanes: the contract owner's
  writer, migration and integration queues, lane L's two seats, lane O's documents, and Tech Debt.
  Each shared file has one owner, and each place a feature crosses two lanes has a handoff.
- **The rubric was run against all nine builders.** It passes once four named items are done before
  the lanes start. One gap is fixed here: the day nav became three files after the G1 spec was
  written, and the lanes' e2e files were in no list
  ([spec → § Delta 3](../specs/beta-1-g1-first-invited-family.md)).
- **Decided (maintainer, 2026-12-01):** lane A builds the migrations as a serial queue; lane L's
  seats are E, then S, and C folds; the contract owner writes gate 2's spec after the contract
  freezes; chunk 0's last PR adds no second chart.
- **Gate 1b and gate 2 share three surfaces,** so each surface has one queue. Gate 2 is laid out
  provisionally, a streak number first. It owes a spec.
- **The schedule chart** carries chunk 0's dependencies as its plan has them, draws the migration
  queue as five bars, and has one owner, so it is not a file every lane edits.
- **The 2026-11-14 ordering list for Beta 1 is replaced** by a pointer to the spec, the chart and
  the lanes, and the exit criteria are regrouped by gate.
- **A performance ledger starts** (`docs/performance-ledger.md`): budgets for the ✓, opening the day
  page, Move day and Change days, and the Core Web Vitals. The ✓'s "saved" budget starts at 1 s at
  p75 (maintainer, 2026-12-01); the other latency budgets are provisional. Each metric has a stated
  start and stop, and a privacy rule keeps ids, names and raw recordings out of the repo. It is
  seeded with `PERF-3`'s measurements, and records that the re-measure at the gym is still owed.
