-- Beta 1 G1, chunk 1 (d) — who may set up a household (spec K13, § Delta 4): the admissions table.
-- Plan: docs/plans/beta1-g1-chunk-1-migrations.md § (d), decision D4.
--
-- WHAT THIS ADDS (expand only; no writer or reader until chunk 2w's admit correction and setupHousehold)
--   admissions: an email that may set up a household (a CREATE admission: unused, household_id NULL),
--   or, reserved and not written at G1, join one (a JOIN admission: household_id set while unused).
--   The two kinds are told apart by state; no CHECK forbids a household on an unused row (§ Delta 4).
--   Five CHECKs hold the state: the email is lower-case, printable ASCII ([!-~], so no no-break or
--   zero-width space) and one unbroken token with an '@'; used_at and used_client_id are set together;
--   an unused row has an email; a used row has no email and has a household (using it clears the
--   invitee's address in the same write, K13); a row is used no later than it expires.
--   uq_admissions_live_create_email: at most one unused create admission per email. Joins are left out
--   by the predicate, and an expired unused row still holds the key (D4: the correction replaces it).
--   uq_admissions_used_client_id: unique and NOT partial, like every new client id (ADR 0008 3.4).
--   idx_admissions_household covers the FK. No public_id, no client_id, no deleted_at: an admission
--   never leaves the server and is hard-deleted (the correction's purge, or with its household).
--
-- LOCKS: a new, empty table, so its CHECKs and indexes scan nothing, and the indexes need no
-- CONCURRENTLY. Adding the FK takes SHARE ROW EXCLUSIVE on households, held to commit. households is
-- written only at household setup and by a household erasure (both maintainer-run) and read by every request's
-- scope resolve; SHARE ROW EXCLUSIVE does not block those reads. lock_timeout 5s (the plan's value for
-- a letter that locks no table a logging write or day read waits on).
--
-- DEPLOY WINDOW: none. No existing table gains a column, so Drizzle's inserts are unchanged (no 42703
-- window), and no deployed code names the new table. Old and new app code run on either schema.
--
-- IF IT FAILS (55P03 on the households lock, or any error): the whole file rolls back and nothing is
-- half-applied. Re-dispatch the workflow that failed (migrate.yml or migrate-preview.yml) on a SHA that
-- contains this file; nothing else merges while it is pending (docs/runbooks.md → "A pending migration
-- wedges prod").
SET lock_timeout = '5s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
CREATE TABLE "admissions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "admissions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"email" text,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"used_client_id" uuid,
	"household_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admissions_email_shape_check" CHECK ("admissions"."email" = lower("admissions"."email") AND "admissions"."email" ~ '^[!-~]+@[!-~]+$'),
	CONSTRAINT "admissions_used_pair_check" CHECK (("admissions"."used_at" IS NULL) = ("admissions"."used_client_id" IS NULL)),
	CONSTRAINT "admissions_unused_has_email_check" CHECK ("admissions"."used_at" IS NOT NULL OR "admissions"."email" IS NOT NULL),
	CONSTRAINT "admissions_used_cleared_check" CHECK ("admissions"."used_at" IS NULL OR ("admissions"."email" IS NULL AND "admissions"."household_id" IS NOT NULL)),
	CONSTRAINT "admissions_used_before_expiry_check" CHECK ("admissions"."used_at" IS NULL OR "admissions"."used_at" <= "admissions"."expires_at")
);--> statement-breakpoint
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_admissions_live_create_email" ON "admissions" USING btree ("email") WHERE "admissions"."used_at" IS NULL AND "admissions"."household_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_admissions_used_client_id" ON "admissions" USING btree ("used_client_id");--> statement-breakpoint
CREATE INDEX "idx_admissions_household" ON "admissions" USING btree ("household_id");