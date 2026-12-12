# The database can record which dates each training day of an athlete's program applies between

No screen changes; nothing writes the new dates yet beyond the backfilled start.

- **2026-12-12** — **Migration `0035`** (Beta 1 G1, chunk 1, letter (b);
  [plan](../plans/beta1-g1-chunk-1-migrations.md) → § (b)) adds four nullable columns to
  `program_assignment_weekdays`: `effective_from` and `effective_to` (both inclusive; `effective_to`
  NULL while open), and `opened_by_change_id` and `closed_by_change_id`, the Change days request ids a
  replay recognises. A range CHECK refuses a period that ends before it starts. The migration
  backfills `effective_from` with each row's assignment `active_from`, soft-deleted rows included,
  behind a guard that rolls the whole file back above 1,000 rows. `db:verify` runs the migration's own
  backfill and guard text against a case per row shape (live or soft-deleted weekday, live or
  soft-deleted assignment, a date already set, a second run), the range at one day and reversed, and
  the guard at 1,000 and 1,001 rows; mutations `765`, `766`, `778` and `779` prove those proofs can fail.
- **Docs:** the privacy inventory names the four columns (§1a, §2, §6, re-review trigger 3), the
  runbook names `0035`'s deploy window and its non-retryable guard, and the architecture diagram shows
  the new columns.
