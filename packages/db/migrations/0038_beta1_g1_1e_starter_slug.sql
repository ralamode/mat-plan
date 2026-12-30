-- Beta 1 G1, chunk 1 (e) — which starter program a block is a copy of (spec K11).
-- Plan: docs/plans/beta1-g1-chunk-1-migrations.md § (e), decision D6.
--
-- WHAT THIS ADDS (expand only; no writer or reader until chunk 2w's copyStarter)
--   program_blocks.starter_slug: a slug from STARTER_SLUGS (@mat-plan/shared) on a household's copy of a
--   starter, NULL on every other block. Its CHECK accepts exactly that list, and db:verify pins the two
--   with assertCheckCoversConst. A new starter is a new slug and a migration that widens the CHECK.
--   uq_program_blocks_household_starter: one live copy of each starter per household. Partial on
--   deleted_at, so deleting a copy frees its slot; a replay is matched on client_id, never on this key.
--   Nullable, no default: a catalog-only ADD COLUMN, no rewrite.
--   No IF NOT EXISTS: a column already there with another type would pass silently and void the
--   "every value is NULL" argument below. One transaction, all or nothing, under the journal.
--
-- LOCKS: ACCESS EXCLUSIVE on program_blocks from the ADD COLUMN, held through the CHECK's scan and the
-- index build to the commit of drizzle's one transaction. The table held 6 rows (M3, 2026-12-01).
-- The day page reads this table. Its reads wait behind the ALTER while it waits for the lock (at most 2s,
-- then 55P03 and still pending) and while it holds it (6 rows, to commit). Merge outside logging hours.
--
-- DEPLOY WINDOW (42703): Drizzle names every column in an INSERT, so a build that serves before this
-- applies makes creating a program fail. Merge checklist: the plan's manual promotion gate (automatic
-- production promotion off, merge, confirm the apply, promote, automatic promotion back on).
--
-- IF IT FAILS (55P03, or any error): the whole file rolls back and nothing is half-applied. Re-dispatch
-- migrate.yml (or migrate-preview.yml) for a 55P03; nothing else merges while it is pending (runbooks.md
-- → "A pending migration wedges prod"). A file that can never apply is an incident: a later migration
-- cannot repair it, as this one runs first. Once applied, a shape fault is fixed by a new migration.
SET lock_timeout = '2s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
ALTER TABLE "program_blocks" ADD COLUMN "starter_slug" text;--> statement-breakpoint
-- The column is NULL on every existing row (added just above, no default) and the table is a handful of
-- rows, so the validating scan cannot fail. A NOT VALID → VALIDATE split across two PRs would buy
-- nothing (0033's argument).
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "program_blocks" ADD CONSTRAINT "program_blocks_starter_slug_check" CHECK ("program_blocks"."starter_slug" in ('daily_five'));--> statement-breakpoint
-- 6 rows, none in the partial index, and ACCESS EXCLUSIVE is already held to the commit, so the build's
-- own SHARE lock adds nothing. CONCURRENTLY cannot run inside drizzle's transaction.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX "uq_program_blocks_household_starter" ON "program_blocks" USING btree ("household_id","starter_slug") WHERE "program_blocks"."starter_slug" is not null and "program_blocks"."deleted_at" is null;
