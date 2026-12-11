# Copying a workout whose program is being erased answers "not found"

- **Who it affects:** a parent who copies a workout into another program at the moment the
  workout's own program is being erased on the household's request.
  - Before, the copy read its source without a lock. If the erasure deleted the source first, the
    copy's insert failed its foreign key, and the copy dialog said "Couldn't copy it. Try again."
  - Now the copy locks the source workout's row (`FOR KEY SHARE`, the row only, never its program).
    It waits for the erasure, finds the source gone and answers `not_found`, the copy's existing
    answer for a source that is not there. If the copy locks first, the erasure waits for it. Every
    wait is bounded by `lock_timeout`, which the copy now sets itself (an erasure still holding the
    source past it gives the dialog's retry message, as before, and a retry then answers `not_found`); a whole-household erasure was
    already ordered by the copy's lock on its target program and only gains that bound.
- **Proofs:** `db:verify` shows the lock taken and the timeout set (`verifyCopyWorkoutLocksTheSource`),
  and pins the lock's mode, its target and the timeout's place from the source. Mutations 670–673
  each break one of those and go red. Six older copy mutations were re-cut to the moved lines, with
  no change to what each one breaks.
- **Guide:** [program-writers.md](../features/program-writers.md) invariants 12 and 18 now say what
  the copy locks and why that cannot deadlock two copies, where locking its program would.
