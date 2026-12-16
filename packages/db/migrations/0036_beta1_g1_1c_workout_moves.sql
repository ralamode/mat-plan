-- Beta 1 G1, chunk 1 (c) — a workout moved to another day (spec K6, K14): the workout_moves table.
-- Plan: docs/plans/beta1-g1-chunk-1-migrations.md § (c), decision D3, and its 2026-12-16 amendment.
--
-- WHAT THIS ADDS (expand only; no writer or reader until chunk 2w's move writer and the resolver)
--   workout_moves: one row per move of one workout occurrence, (profile, assignment, workout,
--   first_due_day). Its rows form a chain: a second move supersedes the active row
--   (superseded_at + superseded_by_change_id), and a move home clears every row of the chain that has
--   no cleared_at yet, superseded ones included (cleared_at + cleared_by_client_id), dropping each one's
--   reason and moved_by. So a row may carry both markers: no "one marker" CHECK (RG23; board
--   lane/migrations/c-drops-marker-check). Five CHECKs: reason is one of MOVE_REASONS or NULL; a move
--   changes the day; each marker comes as a pair; a cleared row keeps no reason and no moved_by.
--   uq_workout_moves_change_id: the move's clientId, unique and NOT partial (ADR 0008 3.4).
--   uq_workout_moves_occurrence: at most one active row per occurrence (K14); every ON CONFLICT on it
--   repeats its predicate. idx_workout_moves_profile_to_day serves the day reads and the cap, and
--   covers the profile FK; the other three indexes cover their FKs.
--   moved_by -> household_members ON DELETE SET NULL: a removed member's moves keep standing with no
--   actor. No household_id (D3), no deleted_at (a cleared row is hard-deleted after 48 h).
--
-- LOCKS: a new, empty table, so its CHECKs and indexes scan nothing, and the indexes need no
-- CONCURRENTLY. Each FK takes SHARE ROW EXCLUSIVE on its parent (profiles, program_assignments,
-- workouts, household_members), held to commit. That blocks writes to those four tables for the
-- moment the file takes to apply, not reads; the logging writes (entries, entry_sets, sessions) and
-- the day reads are not blocked. Each parent is small (M3's counts are on the PR). lock_timeout 5s
-- (the plan's value for a letter that locks no table a logging write or a day read waits on).
--
-- DEPLOY WINDOW: none. No existing table gains a column, so Drizzle's inserts are unchanged (no 42703
-- window), and no deployed code names the new table. Old and new app code run on either schema.
--
-- IF IT FAILS (55P03 on a parent's lock, or any error): the whole file rolls back and nothing is
-- half-applied. Re-dispatch the workflow that failed (migrate.yml or migrate-preview.yml) on a SHA that
-- contains this file; nothing else merges while it is pending (docs/runbooks.md → "A pending migration
-- wedges prod"). If the app was already promoted, see "Roll back Vercel and re-dispatch migrate.yml".
SET lock_timeout = '5s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
CREATE TABLE "workout_moves" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "workout_moves_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"change_id" uuid NOT NULL,
	"profile_id" bigint NOT NULL,
	"assignment_id" bigint NOT NULL,
	"workout_id" bigint NOT NULL,
	"first_due_day" date NOT NULL,
	"from_day" date NOT NULL,
	"to_day" date NOT NULL,
	"reason" text,
	"moved_by" bigint,
	"superseded_at" timestamp with time zone,
	"superseded_by_change_id" uuid,
	"cleared_at" timestamp with time zone,
	"cleared_by_client_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workout_moves_reason_check" CHECK ("workout_moves"."reason" in ('rest', 'competition', 'travel', 'family', 'other')),
	CONSTRAINT "workout_moves_days_differ_check" CHECK ("workout_moves"."from_day" <> "workout_moves"."to_day"),
	CONSTRAINT "workout_moves_superseded_pair_check" CHECK (("workout_moves"."superseded_at" IS NULL) = ("workout_moves"."superseded_by_change_id" IS NULL)),
	CONSTRAINT "workout_moves_cleared_pair_check" CHECK (("workout_moves"."cleared_at" IS NULL) = ("workout_moves"."cleared_by_client_id" IS NULL)),
	CONSTRAINT "workout_moves_cleared_is_bare_check" CHECK ("workout_moves"."cleared_at" IS NULL OR ("workout_moves"."reason" IS NULL AND "workout_moves"."moved_by" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "workout_moves" ADD CONSTRAINT "workout_moves_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_moves" ADD CONSTRAINT "workout_moves_assignment_id_program_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."program_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_moves" ADD CONSTRAINT "workout_moves_workout_id_workouts_id_fk" FOREIGN KEY ("workout_id") REFERENCES "public"."workouts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_moves" ADD CONSTRAINT "workout_moves_moved_by_household_members_id_fk" FOREIGN KEY ("moved_by") REFERENCES "public"."household_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_workout_moves_change_id" ON "workout_moves" USING btree ("change_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_workout_moves_occurrence" ON "workout_moves" USING btree ("profile_id","assignment_id","workout_id","first_due_day") WHERE "workout_moves"."superseded_at" IS NULL AND "workout_moves"."cleared_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_workout_moves_profile_to_day" ON "workout_moves" USING btree ("profile_id","to_day");--> statement-breakpoint
CREATE INDEX "idx_workout_moves_assignment" ON "workout_moves" USING btree ("assignment_id");--> statement-breakpoint
CREATE INDEX "idx_workout_moves_workout" ON "workout_moves" USING btree ("workout_id");--> statement-breakpoint
CREATE INDEX "idx_workout_moves_moved_by" ON "workout_moves" USING btree ("moved_by");