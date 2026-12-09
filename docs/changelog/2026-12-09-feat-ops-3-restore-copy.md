- **2026-12-09** — **OPS-3: one deleted household's rows can be copied back from the branch held
  across its deletion, byte for byte** ([plan](../plans/ops-3-restore-drill.md) → PR 3). The copy
  core only: no command to run yet, no environment, no ledger check.
  - `RESTORE_PLAN` classifies every household table as copied or skipped; memberships are skipped,
    so a restored household is unreachable until its signer is bound by hand.
  - The copy keeps every id, never moves a sequence, and refuses a household already present, a
    seed household, a column type nobody reviewed, a jsonb `'null'`, a reference to another
    household's row, a catalog row that names something else on the target, and an id above its
    table's sequence. Every refusal names tables and counts only.
  - `db:verify` proves the round trip (extract, erase through the erasure core, copy back, every
    other row unchanged) and each refusal; mutation 850, a copy that skips a table, turns it red.
