-- JOIN-1 PR 1 — an invite to join a group: a public id, its sender, and one live row per address.
-- Plan: docs/plans/beta1-join.md, J1 and PR 1.
--
-- NOT HERE: the CHECK that an unused row holds its group, public id and sender together or none of them
-- (admissions_join_shape_check). The code in production has fixtures it refuses, so it comes in a second
-- migration (that plan's PR 1b), applied before PR 3, the first code that writes an invite.
--
-- WHAT THIS ADDS (expand only; no writer or reader until the plan's PRs 2 and 3)
--   admissions.public_id: the id a screen sends to cancel, join or decline an invite. A create admission
--   has none. It stays after use, so a used row with a public id was a join.
--   admissions.invited_by_member_id: the membership that sent an unused invite. An id, never an address.
--   uq_admissions_public_id; uq_admissions_live_join: one unused invite per household and email (an
--   expired one holds the key too: sending again replaces it); idx_admissions_invited_by_member covers
--   the key.
--   Nullable, no default: two catalog-only ADD COLUMNs, no rewrite. No IF NOT EXISTS: a column already
--   there with another type would pass silently and void the "every value is NULL" argument below.
--   One transaction, all or nothing, under the journal.
--
-- LOCKS: ACCESS EXCLUSIVE on admissions from the first ADD COLUMN to the commit of drizzle's one
-- transaction. The table holds one row per adult ever admitted and not yet purged: a handful. Its
-- readers are the home page of a signed-in adult in no group, setup, and the admit correction; no
-- logging write or day read waits on it. The foreign key takes SHARE ROW EXCLUSIVE on
-- household_members, held to the commit: it blocks that table's writes (setup, the claim corrections)
-- and none of its reads, which every request makes. lock_timeout 5s, as 0034's.
--
-- DEPLOY WINDOW (42703): the app code live while this applies names its own columns
-- (apps/web/test/admissions-name-their-columns.test.ts) and inserts no admission: nothing in the app
-- imports admitAddress (apps/web/test/program-imports.test.ts; the Admit screen will). Drizzle names every
-- column of the schema in an INSERT, so nobody runs a mode of the admit correction that writes a row (plain,
-- --recover, --fresh) from the new checkout between the merge and a green migrate.yml. --remove still works.
-- If the operator's Admit screen is on main by then, the operator admits nobody until migrate.yml is green.
--
-- THE LAST DEPLOY'S ERASURE deletes household_members before admissions, which the new key would refuse
-- if an unused invite named a sender. No row does until PR 3 (scripts/last-deploy/0040_beta1_join_invites.json).
--
-- IF IT FAILS: the whole file rolls back and nothing is half-applied; every later migration waits behind
-- it. For a 23505 on uq_admissions_live_join (two unused rows for one group and address, which no writer
-- makes): `admit --remove` for the address, then run the migration workflow again. --remove takes every
-- unused admission and Clerk invitation for that address, so admit it again afterwards if it was waiting to
-- set up a group. For a 55P03 (the lock) or 57014: run the workflow again.
SET lock_timeout = '5s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
ALTER TABLE "admissions" ADD COLUMN "public_id" uuid;--> statement-breakpoint
ALTER TABLE "admissions" ADD COLUMN "invited_by_member_id" bigint;--> statement-breakpoint
-- The column is NULL on every row (added just above, no default), so the validating scan of a handful of
-- rows cannot fail. A NOT VALID, then VALIDATE split across two PRs would buy nothing.
-- squawk-ignore adding-foreign-key-constraint, constraint-missing-not-valid
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_invited_by_member_id_household_members_id_fk" FOREIGN KEY ("invited_by_member_id") REFERENCES "public"."household_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- A handful of rows, and ACCESS EXCLUSIVE is already held to the commit, so the build's own SHARE lock
-- adds nothing. CONCURRENTLY cannot run inside drizzle's transaction. The same holds for the next two.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX "uq_admissions_public_id" ON "admissions" USING btree ("public_id");--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX "uq_admissions_live_join" ON "admissions" USING btree ("household_id","email") WHERE "admissions"."used_at" IS NULL AND "admissions"."household_id" IS NOT NULL;--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "idx_admissions_invited_by_member" ON "admissions" USING btree ("invited_by_member_id");