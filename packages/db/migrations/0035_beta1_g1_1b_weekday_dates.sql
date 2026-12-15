-- Beta 1 G1, chunk 1 (b) — the weekday dates, the change-id stamps and the backfill (spec K7, § Change
-- ids). Plan: docs/plans/beta1-g1-chunk-1-migrations.md § (b).
--
-- WHAT THIS ADDS (expand only; no writer stores the four columns until chunk 2w's changeDays and the
-- dated putOn ship)
--   program_assignment_weekdays: effective_from date, effective_to date (both INCLUSIVE; to NULL = open),
--                                opened_by_change_id uuid, closed_by_change_id uuid (the changeDays
--                                clientId: an idempotency key only, no FK, no index)
--   program_assignment_weekdays_effective_range_check: to >= from, NULL on either side passing.
--   All nullable, no default: a catalog-only ADD COLUMN, no rewrite.
--
-- THE BACKFILL: every row, soft-deleted rows and rows of soft-deleted assignments included, gets its
-- assignment's active_from, so (g)'s VALIDATE of (f)'s NOT NULL CHECK meets no exception. One UPDATE,
-- not batched: drizzle runs every pending file in one transaction, so batches would keep the lock and
-- only shorten each statement. Re-running it changes nothing (it only fills NULLs). db:verify runs the
-- text between the backfill markers verbatim, so keep them and keep the UPDATE between them.
--
-- THE GUARD: the DO block counts the rows the UPDATE will meet, after the first ALTER has taken the lock,
-- so no row can arrive between the count and the UPDATE. Above 1000 rows the whole file rolls back: a
-- permanent failure (plan § The queue), which freezes the queue and returns (b) to the board for a plan
-- with batches that commit on their own. The row counts are in the PR, not here.
--
-- LOCKS: ACCESS EXCLUSIVE on program_assignment_weekdays from the first ALTER until commit, through the
-- guard and the UPDATE (a breakpoint is not a commit). putOn's weekday insert and an erasure that
-- reaches these rows wait for it (takeOff writes only program_assignments); no day read touches it. The UPDATE reads
-- program_assignments under ACCESS SHARE, which no writer's lock conflicts with. lock_timeout 5s bounds
-- the wait to acquire the lock; statement_timeout 60s bounds each statement; nothing bounds the hold in
-- production: the guard bounds the work, and the M8 rehearsal measured it.
--
-- DEPLOY WINDOW: the OLD app works on either schema; the NEW app needs this applied first. Until it
-- applies, Drizzle's insert names every column, so putOn's weekday insert fails 42703. Merge outside
-- logging hours, behind the maintainer's manual Vercel promotion gate (plan § The queue): auto-promotion
-- off, merge, migrate.yml and migrate-preview.yml green plus the catalog read (M10) and M9, promote,
-- auto-promotion on.
--
-- IF IT FAILS: the whole file rolls back and nothing is half-applied. A 55P03 or 57014 is retryable:
-- re-dispatch the workflow that failed on a SHA that contains this file; nothing else merges while it is
-- pending (docs/runbooks.md → "A pending migration wedges prod"). SQLSTATE P0001 is the guard (the only DO
-- block; the log prints no message): not retryable (above). If its build was promoted, roll Vercel back.
SET lock_timeout = '5s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
ALTER TABLE "program_assignment_weekdays" ADD COLUMN "effective_from" date;--> statement-breakpoint
ALTER TABLE "program_assignment_weekdays" ADD COLUMN "effective_to" date;--> statement-breakpoint
ALTER TABLE "program_assignment_weekdays" ADD COLUMN "opened_by_change_id" uuid;--> statement-breakpoint
ALTER TABLE "program_assignment_weekdays" ADD COLUMN "closed_by_change_id" uuid;--> statement-breakpoint
-- Locked by the first ALTER; effective_to is NULL on every row, which the CHECK accepts: one scan.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "program_assignment_weekdays" ADD CONSTRAINT "program_assignment_weekdays_effective_range_check" CHECK ("program_assignment_weekdays"."effective_to" is null or "program_assignment_weekdays"."effective_from" is null or "program_assignment_weekdays"."effective_to" >= "program_assignment_weekdays"."effective_from");--> statement-breakpoint
DO $$ BEGIN
  IF (SELECT count(*) FROM program_assignment_weekdays WHERE effective_from IS NULL) > 1000 THEN
    RAISE EXCEPTION 'weekday backfill exceeds its approved bound of 1000 rows';
  END IF;
END $$;--> statement-breakpoint
-- backfill:weekday-effective-from:begin
UPDATE program_assignment_weekdays w SET effective_from = a.active_from
  FROM program_assignments a
  WHERE a.id = w.assignment_id AND w.effective_from IS NULL;
-- backfill:weekday-effective-from:end
