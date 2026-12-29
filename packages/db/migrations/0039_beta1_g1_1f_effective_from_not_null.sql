-- Beta 1 G1, chunk 1 (f) — every weekday row has a first day: the NOT NULL CHECK on effective_from,
-- NOT VALID, then (b)'s backfill again under its lock (spec K7). Plan: docs/plans/beta1-g1-chunk-1-migrations.md
-- § (f), decision D5. (g) validates the CHECK in its own PR, once this is seen applied and M5 is zero.
--
-- WHAT THIS ADDS (the first contract step on program_assignment_weekdays)
--   program_assignment_weekdays_effective_from_not_null: CHECK (effective_from IS NOT NULL), NOT VALID.
--   NOT VALID is still enforced on every INSERT and on every UPDATE of an existing row; only the scan of
--   existing rows is skipped, and the backfill below fills those under the same lock. A CHECK, never SET
--   NOT NULL (D5): the catalog keeps the column nullable.
--   No column changes, so Drizzle's inserts are unaffected: there is no 42703 window.
--
-- WHY IT IS SAFE TO REFUSE A NULL NOW (the plan's positive cutover, M4, recorded in the PR): putOn writes
-- effective_from since chunk 2w 2w4, production serves that build, no NULL row was created after it, and
-- Vercel's skew window since that deploy has passed. An old deployment that still writes a NULL after
-- this applies is refused with 23514 (to Sentry, the error page, a reload recovers): never a wrong row.
--
-- THE ORDER: the explicit LOCK first, at full strength, so nothing upgrades it later; then the CHECK, so
-- from here no new NULL can land; then (b)'s guard and (b)'s backfill, byte for byte (db:verify reads
-- both files by slug and asserts it), for the rows put on between 0035 and the dated putOn; then a
-- closing assertion that no NULL is left. A row of a soft-deleted weekday or assignment gets its date
-- too, so (g)'s VALIDATE has no exception. db:verify runs the text between the backfill markers
-- verbatim, so keep the markers and keep the UPDATE alone between them.
--
-- LOCKS: ACCESS EXCLUSIVE on program_assignment_weekdays from the LOCK until commit, through the CHECK,
-- the guard, the UPDATE and the assertion. The UPDATE reads program_assignments under ACCESS SHARE. The
-- dated due read and the day page's tick read this table, and Put on writes it (Change days, once it is
-- built, will too): each waits for the commit. 63 weekday rows on 2026-12-01 (M3; the PR restates the pre-merge count and M8's
-- timing). lock_timeout 2s bounds the wait to acquire the lock; statement_timeout 60s each statement;
-- the guard (1000 NULL rows) bounds the work. Merge outside logging hours.
--
-- IF IT FAILS, the whole file rolls back and nothing is half-applied. Nothing else merges while it is
-- pending (docs/runbooks.md → "A pending migration wedges prod"). By SQLSTATE:
--   55P03 / 57014: retryable, re-dispatch the workflow that failed on a SHA that contains this file.
--   23514 on program_assignment_weekdays_effective_range_check: a NULL-start row whose effective_to is
--     before its assignment's active_from (M4's second read). Retryable: a guarded correction repairs
--     the row, then re-dispatch.
--   P0001: (b)'s guard, more than 1000 NULL rows. Not retryable: freeze the queue and take it to the
--     board (the plan's permanent case).
--   P0004: the closing assertion, a NULL left after the backfill. Not retryable, as P0001.
SET lock_timeout = '2s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
LOCK TABLE program_assignment_weekdays IN ACCESS EXCLUSIVE MODE;--> statement-breakpoint
ALTER TABLE "program_assignment_weekdays" ADD CONSTRAINT "program_assignment_weekdays_effective_from_not_null" CHECK ("program_assignment_weekdays"."effective_from" is not null) NOT VALID;--> statement-breakpoint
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
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM program_assignment_weekdays WHERE effective_from IS NULL) THEN
    RAISE EXCEPTION 'weekday rows without effective_from remain after the catch-up' USING ERRCODE = 'assert_failure';
  END IF;
END $$;
