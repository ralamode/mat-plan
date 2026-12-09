# Restore one household from backup — reading the deletion ledger

Scripts only; the app does not change, and nothing runs the reader yet.

- **2026-12-09** — **OPS-3: the restore tool can read the deletion ledger and decide whether one
  household may be restored** ([plan](../plans/ops-3-restore-drill.md) → § 4 and PR 4a). It reads
  text and touches no database, environment or file.
  - The ledger is split into entries by a fixed heading. Each entry must hold exactly one
    `target: <grain> <public id> <state>` line. A line whose words start with "target" or "source"
    (other than the ledger's "Target host" field), or that holds a public id followed by a state
    word, however its first word is spelled, must parse exactly from the start of the line, or it
    refuses. So do an entry with no target or two, a line written like the entry heading that is
    not it, an id that is not canonical, a code block, a comment left open, and a line holding an
    invisible or control character. A lone carriage return ends a line. Each refusal names a line
    or entry number and never a value.
  - The household being restored must have its own line in state `reversing`. Any other target
    line naming an id the restore would bring back refuses unless it is `reversed`; the caller
    gives those ids by grain, all five required. The source the restore reads must be an endpoint
    label written on the household's entry. The result is a frozen record of what was checked,
    which only the check can make, for the copy to verify; printed, it shows counts only.
  - The entry heading, the grains and the source-label shape are working forms until the ledger
    format is written into the runbook; this change merges after that one.
