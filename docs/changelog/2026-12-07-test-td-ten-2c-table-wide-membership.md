# Database proofs — every shared exercise in the table is checked, not only the ones a lookup returned

Test code only (`db:verify` and its mutation gate); the app does not change.

- **2026-12-07** — **`db:verify` checks the whole shared catalog:** beside the check on the rows the
  movement resolver returned, a new assertion reads every global `movements` row in the table at that
  point and requires each to be curated (a seed row or a test-library row), whoever wrote it. It
  reads at one point in the run, so a row written after it is not seen, and its message says so.
  Production is unchanged: `db:verify` never runs there.
- **Mutation `650`** shows it can fail: V1-1b's backfill simulation keeps the global row it mints,
  and the new assertion is the first to go red while the resolver-scoped one stays green.
- **`docs/tech-debt.md`:** the entry is closed.
  [Plan](../plans/td-ten-2c-table-wide-membership.md).
