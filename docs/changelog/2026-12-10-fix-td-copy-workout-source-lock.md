# Copying a workout whose program is being removed answers "not found"

- **Who it affects:** a parent who copies a workout at the moment its program is being removed (a
  household's removal request, or a whole-household deletion).
  - Before, the copy read its source without a lock. If the removal deleted the source first, the
    copy's insert failed its foreign key and the parent saw the error page.
  - Now the copy locks the source workout's row (`FOR KEY SHARE`, the row only, never its program).
    It waits for the removal, finds the source gone and answers `not_found`, the copy's existing
    answer for a source that is not there. If the copy locks first, the removal waits for it. The
    wait is bounded by `lock_timeout`, which the copy now sets itself.
- **Proofs:** `db:verify` checks the lock mode and the timeout (`verifyCopyWorkoutLocksTheSource`),
  and mutations 670 and 671 remove each in turn and go red. Six older copy mutations were re-cut to the
  moved lines, with no change to what each one breaks.
- **Guide:** [program-writers.md](../features/program-writers.md) invariant 18 now says why locking
  the source row cannot deadlock two copies, where locking its program would.
