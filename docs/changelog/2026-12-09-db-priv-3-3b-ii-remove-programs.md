- **2026-12-09** — **PRIV-3 3b-ii: a program a household asks to have removed when an athlete is
  erased is removed by a guarded script, so nothing holds up an athlete's erasure**
  ([plan](../plans/priv-3-guarded-deletion.md) → "Refresh · PR 3b").
  - `remove-programs`, a standing `db:correct` entry: the household's id and its "remove" answers
    from the environment, a dry run listing the programs and the copies it keeps for a read-back, and
    an `--apply` that restates the total and a digest over both, checked under the core's locks
    before the commit.
  - One predicate now decides where any erasure prints ids: not the preview, and production's pinned
    host. `erase-household`'s sign-in accounts stop printing against a copy of production on another
    host (Tech-Debt (Beta 1): "idsPrintable").
  - `erase-athlete`'s dry run marks each program `removable: yes|no`; the three entries refuse a
    variable only another entry reads, so one sitting acts on one target.
  - The runbook's "Erase one athlete" gains step 5a; the `waiting` outcome is gone. The notice says a
    program is removed right after the erasure, or asked about again if someone starts on it in
    between (kept after 30 days with no reply); the data inventory records the removal's ledger entry
    and its retention.
  - Four new mutation patches (839, 840, 847, 848), one regenerated (540).
