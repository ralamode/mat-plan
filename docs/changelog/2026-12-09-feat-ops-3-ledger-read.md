# Restore one household from backup — reading the deletion ledger

Scripts only; the app does not change, and nothing runs the reader yet.

- **2026-12-09** — **OPS-3: the restore tool can read the deletion ledger and decide whether one
  household may be restored** ([plan](../plans/ops-3-restore-drill.md) → § 4 and PR 4a). It reads
  text and touches no database, environment or file.
  - The ledger is split into entries by a fixed heading. Each entry must hold exactly one
    `target: <grain> <public id> <state>` line. A line that claims to be a target or source line and
    does not parse refuses, as do an entry with no target or two, and an id that is not canonical,
    wherever it is. Each refusal names a line or entry number and never a value.
  - The household being restored must have its own line in state `reversing`. Any other target line
    naming an id the restore would bring back refuses unless it is `reversed`, and the source the
    restore reads must be an endpoint label written on the household's entry. Matching is by hex.
  - The entry heading, the grains and the source-label shape are working forms until the ledger
    format is written into the runbook; this change merges after that one.
