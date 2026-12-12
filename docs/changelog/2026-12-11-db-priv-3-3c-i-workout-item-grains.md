- **2026-12-11** — **PRIV-3 3c-i: the erasure core can remove one workout or one typed item, and
  refuses while anyone's data still refers to it**
  ([plan](../plans/priv-3-guarded-deletion.md) → "Refresh · PR 3c"). Nothing runs it yet: the
  `remove-workout` and `remove-item` entries, their runbook cases and the notice sentences are 3c-ii.
  Until then the runbook's hand steps for both stay as they are.
  - Two more grains beside the household, the athlete and the programs: one workout of a household's
    template program (its prescriptions, their quantities and its week slots), and one item the
    household typed (its prescriptions, their quantities, its equipment and muscle rows). Each is
    resolved inside the household again after the lock; a library movement, another household's row
    or a mistyped id is not found, and the id is never printed.
  - Every check counts two halves: the household's own rows and any other household's. An own row
    refuses so the household can be asked; a foreign row refuses as the maintainer's, and wins when
    both are present. The refusal names the check and the half, never whose row.
  - The workout's report counts the athletes on its program (adult and child) and lists their open
    assignments, so 3c-ii can bind `--apply` to them. A copy of the workout inside the household is
    kept, its link cleared and its name left, and listed.
  - `db:verify` holds every foreign key into each grain's tables to the walk or a named check, pins
    each grain's lock order, and proves both removals and every refusal, own then foreign. Thirty
    new mutation patches, eight regenerated.
