# The check on how a workout copy locks rows also covers raw SQL and helper calls

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, `db:verify` pinned `copyWorkout`'s locks by reading its query-builder `.for(…)` calls.
    A lock taken another way (raw SQL in `tx.execute`, or a helper such as `lockProgram`) would
    have passed, and a lock on the source's program brings back the deadlock between two copies
    that the source lock was chosen to avoid.
  - Now the same proof also refuses raw SQL in the writer's file, a module loaded at run time, and
    any first-party import beyond the reviewed list (each read for its locks; the list says why
    `insertWorkoutOwnedBy`'s `FOR SHARE` adds no wait).
- **Proofs:** mutations 674–676 each take a lock one of those ways and go red on their own line.
- **Guide:** [program-writers.md](../features/program-writers.md) invariant 18 names the three.
