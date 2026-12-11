-- Beta 1 G1, chunk 1 (a) — where each logged number came from (spec K4): the value-origin columns and
-- the never-copy mark; and whether a logged row was amended since its ✓ (spec § Delta 7, decision 1). Plan:
-- docs/plans/beta1-g1-chunk-1-migrations.md § (a), decisions D2, and its 2026-12-10 amendment.
--
-- WHAT THIS ADDS (expand only; nothing reads or writes these columns until the G1 writers ship)
--   entries:              amended boolean (TRUE set by the amend, NULL from the revive; never FALSE)
--   entry_sets:           reps_origin text, reps_origin_set integer
--   entry_set_quantities: value_origin text, origin_set integer, no_copy boolean
--   Each origin column carries a member CHECK of VALUE_ORIGINS (db:verify pins it both ways); each set
--   column a CHECK of >= 1 (setNumberSchema); no_copy a CHECK that refuses FALSE (TRUE or NULL, as the
--   read shape's `noCopy: true | absent`). All nullable, no default: a catalog-only ADD COLUMN, no
--   rewrite, and an insert from code deployed before the G1 writers still succeeds. NULL reads `unknown`.
--
-- WHY NOTHING CAN BE REFUSED, AT ANY SIZE: every existing row holds NULL in the new columns, which every
-- CHECK accepts, so the validating scan reads rows that cannot fail. A NOT VALID → VALIDATE split across
-- two PRs would buy nothing (0030's argument). Each table's CHECKs are one ALTER TABLE: one scan.
--
-- LOCKS: an explicit ACCESS EXCLUSIVE on entries, then entry_sets, then entry_set_quantities, the order
-- logRow writes them (the entry in log-row.ts, then insertEntrySetRows), so the migration cannot
-- deadlock against a writer holding one and waiting for the next. Held to commit; every ADD COLUMN is
-- catalog-only (nullable, no default), and the hold is one short CHECK scan of each of the three tables
-- (production's row counts are in the PR, not here: a dated fact does not belong in a forward-only
-- file). lock_timeout 2s (the plan's value for a letter that locks a table every logging
-- write and day read uses): a 55P03 queues those for at most 2s per lock, and behind the promotion gate
-- a failed apply only costs a re-dispatch.
--
-- DEPLOY WINDOW: the OLD app works on either schema; the NEW app needs this applied first. Until it
-- applies, Drizzle's insert names every column, so every entries insert fails 42703 (every logging
-- write: a ✓, a weigh-in, a check-in), as does every set insert.
-- Merge outside logging hours, behind the maintainer's manual Vercel promotion gate (plan § The queue):
-- auto-promotion off, merge, migrate.yml and migrate-preview.yml green plus the catalog read, promote,
-- auto-promotion on.
--
-- IF IT FAILS (55P03 on a lock, or any error): the whole file rolls back and nothing is half-applied.
-- Re-dispatch the workflow that failed (migrate.yml or migrate-preview.yml) at once, on a SHA that
-- contains this file; nothing else merges while it is pending (docs/runbooks.md → "A pending
-- migration wedges prod"). If its build was promoted, roll Vercel back first.
SET lock_timeout = '2s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
LOCK TABLE "entries", "entry_sets", "entry_set_quantities" IN ACCESS EXCLUSIVE MODE;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "amended" boolean;--> statement-breakpoint
-- Locked above; the column is NULL on every row, which the CHECK accepts: one scan.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "entries" ADD CONSTRAINT "entries_amended_check" CHECK ("entries"."amended");--> statement-breakpoint
ALTER TABLE "entry_sets" ADD COLUMN "reps_origin" text, ADD COLUMN "reps_origin_set" integer;--> statement-breakpoint
-- Locked above; both columns are NULL on every row, which both CHECKs accept: one scan.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "entry_sets" ADD CONSTRAINT "entry_sets_reps_origin_check" CHECK ("entry_sets"."reps_origin" in ('typed', 'copied', 'prescribed', 'last')), ADD CONSTRAINT "entry_sets_reps_origin_set_check" CHECK ("entry_sets"."reps_origin_set" >= 1);--> statement-breakpoint
ALTER TABLE "entry_set_quantities" ADD COLUMN "value_origin" text, ADD COLUMN "origin_set" integer, ADD COLUMN "no_copy" boolean;--> statement-breakpoint
-- Locked above; the three columns are NULL on every row, which all three CHECKs accept: one scan.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "entry_set_quantities" ADD CONSTRAINT "entry_set_quantities_value_origin_check" CHECK ("entry_set_quantities"."value_origin" in ('typed', 'copied', 'prescribed', 'last')), ADD CONSTRAINT "entry_set_quantities_origin_set_check" CHECK ("entry_set_quantities"."origin_set" >= 1), ADD CONSTRAINT "entry_set_quantities_no_copy_check" CHECK ("entry_set_quantities"."no_copy");
