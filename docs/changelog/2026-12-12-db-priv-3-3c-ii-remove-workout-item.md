- **2026-12-12** — **PRIV-3 3c-ii: one workout, or one movement a household typed, is removed on
  request by a guarded script when no one's data refers to it**
  ([plan](../plans/priv-3-guarded-deletion.md) → "Refresh · PR 3c", R3c-3 and R3c-6).
  - `remove-workout` and `remove-item`, two standing `db:correct` entries on the same skeleton as
    `remove-programs`: the household's id and one target id from the environment, a dry run that
    prints counts only (each check's own and foreign halves, the copies kept, and for a workout how
    many athletes are on its program, never a name), and an `--apply` that restates the total and a
    digest, checked under the core's locks before the commit. A dry run with any check above zero
    prints no digest and no apply values.
  - For a workout, the digest also covers the program's open assignments, so an athlete put on the
    program between the dry run and the apply refuses it.
  - A workout's removal is refused, held for the maintainer, while an athlete of another household
    is assigned to its program, open, closed or hidden _(maintainer, 2026-12-12; confirmed
    2026-12-15)_; the household's own athletes on it are counted and told, never refused. Another
    household's row is never cleared by us: the removal stays held, or is done by hand only with
    that household's say _(maintainer, 2026-12-15)_.
  - `ERASE_REMOVE_WORKOUT` and `ERASE_REMOVE_ITEM` join the erasure target variables: every entry
    refuses while a variable only another entry reads is set.
  - The runbook's workout and item cases run the scripts; the hand transaction stays for a removal
    the household, told who, accepts. A refused removal's ledger entry is kept as `refused: asked
again` (30 days at most) or `held: maintainer`, where it was deleted at once; the notice and the
    data inventory say so.
