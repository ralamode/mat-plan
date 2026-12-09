- **2026-12-09** — **PRIV-3 3b-i: the erasure core can remove a list of a household's programs,
  and refuses while anyone's data still refers to them**
  ([plan](../plans/priv-3-guarded-deletion.md) → "Refresh · PR 3b"). Nothing runs it yet: the
  `remove-programs` entry, its runbook and the notice change are 3b-ii.
  - A third grain beside the household and the athlete: the listed programs' rows (workouts, day
    slots, prescriptions and their quantities), locked program first, every id resolved inside the
    household or the whole list refused by position.
  - Five named checks refuse before anything is deleted: another athlete's assignment or target, a
    session or entry logged against the program (hidden ones included), and a copy of its workout in
    another household. A copy inside the household is kept, its link cleared, and listed.
  - The athlete erasure's report now says which of the athlete's programs could be removed, for the
    operator's dry run.
  - `db:verify` holds every foreign key into a program's tables to the walk or a named check, so a
    new table pointing at a program fails until it is mapped; the core's grain sites switch on a
    tagged target, so a forgotten grain does not compile. Twenty-three new mutation patches, thirteen
    regenerated.
