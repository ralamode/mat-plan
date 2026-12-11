# The check on how a workout copy locks rows also covers writes, the shared insert step and an aliased SQL tag

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, `db:verify`'s pin on `copyWorkout`'s locks read its `.for(…)` calls, refused raw SQL,
    run-time loads and unreviewed imports. Four gaps were left: an update or delete in the copy
    takes a row lock that list cannot see; a lock added inside `insertWorkoutOwnedBy`, the one
    helper that locks, reached the copy unseen; an import was matched by name, not module, and
    `sql as q` escaped the raw-SQL check; and a comment such as "a CSV import (…)" would have
    turned the check red.
  - Now the proof reads code with comments stripped (`codeOf`, a new verify-harness helper), refuses
    an update, delete or upsert in the copy, pins `insertWorkoutOwnedBy`'s own locks, writes and
    raw SQL, compares imports as `name@module`, and refuses any `sql` import under any name.
- **Proofs:** mutations 677–679 (a write to the source block, a `FOR SHARE` in the helper's source
  read, a subquery locking the block through `sql as q`) each go red on their own line.
- **Guide:** [program-writers.md](../features/program-writers.md) invariant 18 names the three.
