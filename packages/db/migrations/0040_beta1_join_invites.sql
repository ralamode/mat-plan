-- JOIN-1 PR 1 — an invite to join a group: a public id, its sender, and one live row per address.
-- Plan: docs/plans/beta1-join.md, J1 and PR 1.
--
-- WHAT THIS ADDS (expand only; no writer or reader until the plan's PRs 2 and 3)
--   admissions.public_id: the id a screen sends to cancel, join or decline an invite. A create admission
--   has none. It stays after use, so a used row with a public id was a join.
--   admissions.invited_by_member_id: the membership that sent an unused invite. An id, never an address.
--   admissions_join_shape_check: an unused row has household_id, public_id and invited_by_member_id all
--   set or all NULL; a used row has no sender. Every arm is an IS NULL test, so it is never NULL.
--   uq_admissions_public_id; uq_admissions_live_join: one unused invite per household and email (an
--   expired one holds the key too: sending again replaces it); idx_admissions_invited_by_member covers
--   the key.
--   Nullable, no default: two catalog-only ADD COLUMNs, no rewrite. No IF NOT EXISTS: a column already
--   there with another type would pass silently and void the "every value is NULL" arguments below.
--   One transaction, all or nothing, under the journal.
--
-- LOCKS: ACCESS EXCLUSIVE on admissions from the first ADD COLUMN to the commit of drizzle's one
-- transaction. The table holds one row per adult ever admitted and not yet purged: a handful. Its
-- readers are the home page of a signed-in adult in no group, setup, and the admit correction; no
-- logging write or day read waits on it. The foreign key takes SHARE ROW EXCLUSIVE on
-- household_members, held to the commit: it blocks that table's writes (setup, the claim corrections)
-- and none of its reads, which every request makes. lock_timeout 5s, as 0034's.
--
-- THE CHECK'S SCAN CAN FAIL. Unlike 0037's, it reads a column that already exists: an unused row with a
-- household_id has no public id and no sender. No writer makes one. MERGE GATE: on the day, on production
-- and on preview, the count of unused admissions with a household_id is 0 (recorded on the PR).
-- If the operator's Admit screen is on main by then, the operator admits nobody until migrate.yml is green.
--
-- DEPLOY WINDOW (42703): the app code live while this applies names its own columns
-- (apps/web/test/admissions-name-their-columns.test.ts) and inserts no admission: nothing in the app
-- imports admitAddress (apps/web/test/program-imports.test.ts; the Admit screen will). Drizzle names every
-- column of the schema in an INSERT, so nobody runs a mode of the admit correction that writes a row (plain,
-- --recover, --fresh) from the new checkout between the merge and a green migrate.yml. --remove still works.
--
-- IF IT FAILS: the whole file rolls back and nothing is half-applied; every later migration waits behind
-- it. For a 23514, or a 23505 on uq_admissions_live_join (join rows the gate missed): `admit --remove` for
-- the address, then run the migration workflow again. --remove takes every unused admission and Clerk
-- invitation for that address, so admit it again afterwards if it was waiting to set up a group. For a
-- 55P03 (the lock) or 57014: run the workflow again. Once applied, a shape fault is fixed by a new migration.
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
CREATE INDEX "idx_admissions_invited_by_member" ON "admissions" USING btree ("invited_by_member_id");--> statement-breakpoint
-- Validated in place: the scan reads a handful of rows under a lock already held, and the merge gate
-- above (0 unused rows with a household_id, counted on the day) is what makes it pass.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_join_shape_check" CHECK (("admissions"."used_at" IS NOT NULL AND "admissions"."invited_by_member_id" IS NULL) OR ("admissions"."used_at" IS NULL AND ("admissions"."household_id" IS NULL) = ("admissions"."public_id" IS NULL) AND ("admissions"."household_id" IS NULL) = ("admissions"."invited_by_member_id" IS NULL)));