-- Beta 1, 13+ PR 3 (a13m) — the adult's 13+ statement on their membership (spec § Delta 10 items 3, 4).
-- Plan: docs/plans/beta1-audience-13-plus-statement.md § The migration, decisions D1–D6.
--
-- WHAT THIS ADDS (expand only; no writer or reader until 13+ PR 5's setup tick)
--   household_members.audience_statement_version: which wording the adult ticked, a short id from
--   AUDIENCE_STATEMENT_VERSIONS (@mat-plan/shared); its CHECK accepts exactly that list, and db:verify pins
--   the two with assertCheckCoversConst. A new wording is a new id and a migration that widens it.
--   household_members.audience_statement_at: when, the database's now() in the writer's transaction.
--   A pair CHECK: both set or both NULL. NULL/NULL is the recorded gap (a household set up before the
--   tick, or an adult bound by hand); no rule forces a statement on a new row (D3).
--   Nullable, no default: a catalog-only ADD COLUMN, no rewrite. No index: nothing reads by it.
--   No IF NOT EXISTS: a column already there with another type would pass silently and void the
--   "every value is NULL" argument below. One transaction, all or nothing, under the journal.
--
-- LOCKS: ACCESS EXCLUSIVE on household_members for both ALTERs, held to the commit of drizzle's one
-- transaction. The table holds one row per adult (M3's production and preview counts are owed on the PR before merge).
-- The membership resolver reads it on every signed-in request, so lock_timeout is 2s, not chunk 1's
-- 5s: a blocked apply fails with 55P03 and stays pending rather than queue every sign-in behind it.
-- Merge outside the household's logging hours (after the evening's logging, as chunk 1's letters).
--
-- DEPLOY WINDOW (42703): Drizzle names every column in an INSERT, so a build that reaches Vercel before
-- this applies makes a membership insert fail. Every deployed membership READ names its columns, so
-- sign-in is untouched. The inserts are setupHousehold and the household-claim and create-household
-- corrections. The merge checklist is chosen at merge time by the import-pins guard's SETUP_ACTIONS
-- rule on origin/main: setup mounted → the promotion gate; not mounted → no binding correction runs
-- between the merge and migrate.yml's green run and M10's read.
--
-- IF IT FAILS (55P03, or any error): the whole file rolls back and nothing is half-applied. Re-dispatch
-- migrate.yml (or migrate-preview.yml) once the cause is known; nothing else merges while it is
-- pending (docs/runbooks.md → "A pending migration wedges prod"). A fault in the shape is fixed forward
-- by a new migration, never by editing this one.
SET lock_timeout = '2s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
ALTER TABLE "household_members" ADD COLUMN "audience_statement_version" text, ADD COLUMN "audience_statement_at" timestamp with time zone;--> statement-breakpoint
-- Both columns are NULL on every existing row (added just above, no default), and the table holds one
-- row per adult, so the validating scan reads a handful of rows that cannot fail. A NOT VALID →
-- VALIDATE split across two PRs would buy nothing (0033's argument).
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_audience_statement_version_check" CHECK ("household_members"."audience_statement_version" in ('v1')), ADD CONSTRAINT "household_members_audience_statement_pair_check" CHECK (("household_members"."audience_statement_version" is null) = ("household_members"."audience_statement_at" is null));
