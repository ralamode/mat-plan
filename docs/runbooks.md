# Runbooks — manual operational procedures

Step-by-step for the **manual** operations that aren't (or can't be) fully automated. Each entry:
**when** to use it · **why** it's manual · the **steps** · **safety** (idempotency / blast radius).

Prefer automation where it exists (e.g. reference-data now deploy-seeds via `migrate.yml` on every push
to `main`). A runbook here is for the genuinely-manual or break-glass cases. When a manual step recurs,
consider promoting it to a script or CI job and replacing the entry with a pointer.

> Anything touching **prod data** or **secrets**: double-check you're on the **production** Neon
> branch/database (not a dev branch), and prefer an **idempotent, guarded** statement so a re-run is a
> no-op.

---

## Correct wrong data in prod (`db:correct`)

**When:** data is wrong in a way **the app cannot fix**. That is not hypothetical — there is no delete
action anywhere in the app, and several shapes are deliberately not editable (a bodyweight set, a
labelled set, a non-`done` set), so a mis-tap can be genuinely unrecoverable through the UI.

```bash
pnpm --filter @mat-plan/db db:correct                      # list what exists
pnpm --filter @mat-plan/db db:correct <name>               # DRY RUN — prints, writes nothing
pnpm --filter @mat-plan/db db:correct <name> --apply       # writes
```

**Dry run is the default and `--apply` is the only thing that writes.** The script prints the target
host before doing anything, so a prod correction is never run against local by accident.

Set `DATABASE_URL_UNPOOLED` to the target database (the direct string, like migrate — a correction is
ops work, not app traffic).

**Every correction is guarded and idempotent**: the `WHERE` includes the value being corrected _from_,
so a second run matches nothing and reports `0`. Re-running after a partial failure is safe.

**A correction treats the data; the bug still needs a PR.** Each one names the backlog row that fixes
the cause. Adding one is a single entry in
[`packages/db/scripts/corrections/registry.ts`](../packages/db/scripts/corrections/registry.ts) — see
the [README](../packages/db/scripts/corrections/README.md) for the rules.

**A correction merges before it runs, and `--apply` is manual — so mind what is queued behind it.**
`bodyweight-duplicates-2026-09-30` (V1-24 PR 1c) clears the duplicate weigh-ins that **PR 1d's
`CREATE UNIQUE INDEX` cannot tolerate**, and the order is not optional:

0. **dry run** — check the printed `target:` host is prod, and read the diff (the keeper's value
   prints on its own line; never paste it anywhere — this repo is public);
1. `--apply` the correction;
2. **re-run it** — it must print 0 changes (it also refuses unless the day holds exactly one live
   weight, so this is the proof, not a formality);
3. **re-run the duplicate query** (the literal SQL is committed in
   [the plan](./plans/v1-24-form-is-the-day.md) → "File-by-file — PR 1c"), because any render made
   before another device saved can still create a duplicate until 1d's index is applied;
4. date the correction's **Applied** cell in
   [the corrections README](../packages/db/scripts/corrections/README.md) (`pending` → the date);
5. merge 1d. ✅ Steps 0–4 done 2026-10-01 (#206); **re-run step 3 just before merging 1d**.

**Rollback** needs no restore branch — this is a soft delete. Before 1d lands, undo is
`UPDATE entries SET deleted_at = NULL, updated_at = now() WHERE public_id IN (<the two losers>) AND
deleted_at IS NOT NULL;` (the original `updated_at` tokens are gone, so key on `public_id`). After an un-delete the
correction refuses those rows as drifted — expected: their `updated_at` is now `now()`, so re-reading
is the next step. After 1d lands, un-deleting a row would violate its index.

**Before chunk 2 of V1-22 (the snapshot writer) merges, `0013` must be live in prod.** Same shape as
1e below, and the same "check both": `gh run list --workflow migrate.yml --branch main -L 3` shows
**success on chunk 1's merge SHA** — the run being green is not enough on its own, because the migrate
step `exit 0`ed with a warning when its secret was absent (before `OPS-2` PR 1) — **and** in prod

```sql
SELECT pg_get_constraintdef(oid) FROM pg_constraint
 WHERE conname = 'entries_prescribed_snapshot_movement_check';
```

returns the predicate in `packages/db/migrations/0013_prescribed_snapshot.sql`, **and**
`prescribed_snapshot` appears in `information_schema.columns`. Until all three hold, chunk 2's code
names a column that may not exist, on the strength write.

## Before chunk 1c of AUTH-1

🔴 **1c is the one-way door**: the session becomes the boundary, and a maintainer who cannot resolve a
household is locked out of their own data. Two things must be true first, and **neither is proved by a
green CI run**.

### 1. `0019` is live in prod — three checks, not one

Same shape and the same "check all three" as `0013` above. ⚠️ `gh run list` being green is **not**
sufficient on its own: the migrate step `exit 0`ed with a warning (before `OPS-2` PR 1) when its secret was
absent, so a green run can mean **nothing was applied**.

1. `gh run list --workflow migrate.yml --branch main -L 3` shows **success on 1b's merge SHA**.
2. In prod, the table exists:
   ```sql
   SELECT table_name FROM information_schema.tables WHERE table_name = 'household_members';
   ```
3. In prod, **both** constraints match `packages/db/migrations/0019_auth1b_household_members.sql`
   byte for byte — the CHECK and the partial unique, because 1c's resolver leans on the second one and
   a table without it would accept two live memberships for one account:
   ```sql
   SELECT pg_get_constraintdef(oid) FROM pg_constraint
    WHERE conname = 'household_members_role_check';
   SELECT indexdef FROM pg_indexes WHERE indexname = 'uq_household_members_clerk_user';
   ```

### 2. The claim correction has been run with `--apply`

🔴 **Read the Clerk user id from the PRODUCTION instance's dashboard, never the development one.**
Clerk instances are **separate user pools** — a `user_…` minted in development is **not** the id
production issues for the same Google account. Writing a development id into production's
`household_members` binds the household to an id that will never sign in, and 1c then lands the
maintainer in **state C**: signed in, no membership, locked out of their own household by the chunk
whose job was to bind them to it. The correction asserts the id is _Clerk-shaped_; **it cannot tell
development from production.** This check is yours.

So, in order:

1. **Create the production instance** and finish the dashboard half of the AUTH-1 checklist below.
2. **Sign in once against production**, so an account exists there.
3. **Read that instance's `user_…`** from the Clerk dashboard → Users.
4. **Dry run first.** Targets come from the environment, never a flag and never a committed constant —
   a command line is broadly visible via `ps`, and this id is personal data in a public repo:
   ```bash
   HOUSEHOLD_PUBLIC_ID=<the household's public_id> CLERK_USER_ID=user_… \
     DATABASE_URL_UNPOOLED=<prod, unpooled> \
     pnpm --filter @mat-plan/db db:correct household-claim-2026-10-25
   ```
   It writes nothing and prints the **full** id, so check it against the dashboard before continuing.
5. **Re-run with `--apply`.** A second `--apply` is an idempotent no-op; pointing the same Clerk id at a
   _different_ household **refuses** rather than moving it.
6. **Confirm**, in prod:
   ```sql
   SELECT role, created_at FROM household_members WHERE deleted_at IS NULL;
   ```
   Exactly one live row, `role = 'owner'`.

⚠️ **Do not paste the Clerk user id into a PR, an issue, or a commit.** It is a stable third-party
account identifier for a named adult (`docs/privacy/data-inventory.md` § 1a), and this repo is public.
The `Applied` table in `packages/db/scripts/corrections/README.md` records **neither** target, for the
same reason.

### 3. Sign out works against a real instance — the one control no harness can see

🔴 **Nothing automated covers this, by construction, and the code says so in two places.** Both
harnesses blank the Clerk keys on purpose (`e2e-local.ts`, `screenshot-ephemeral.ts`), so
`clerkIsConfigured()` is false, no `<ClerkProvider>` renders, and Playwright and axe only ever see
`SignOutPlaceholder`. What actually clears the session cookies is `@clerk/clerk-js`, fetched from a
CDN at a **floating major** and absent from `pnpm-lock.yaml` — so `sign-out.test.tsx` can only assert
what **our** file does **not** do (it names no cookie). This box is the positive half.

Against the **development** instance, signed in:

1. Press **Sign out** on `/p`.
2. Devtools → Application → Cookies: `__session` and `__client_uat` are **gone**.
3. 🔴 **`mp_gate` is STILL THERE.** This is the invariant, not a detail: sign-out clears the Clerk
   session **only** — and since `AUTH-1` 1d there is nothing else to clear. ⚠️ Historically, clearing
   the gate cookie too would have bounced the user to `/gate` needing the shared
   household code to re-enter **their own household** — and after `1c-4` that reader is an invited
   parent who does not have it. A button labelled "Sign out" that does that is a permanent lockout.
4. Navigate to `/p`: it redirects to `/sign-in`.
5. Sign in again: you land back on the picker. ⚠️ Said "without re-entering the access code" until
   `AUTH-1` 1d; signing in is now the only step there is.

If step 3 fails, **stop** — the control is a lockout and must not reach anyone outside the
maintainer's own browser.

### 4. `pnpm dev` needs its own membership row, and nothing gives it one

🔴 **From `AUTH-1` 1c-4 a local dev session lands in state C**, and the fixture row the test
harnesses write does **not** help: `dev-local.ts` deliberately injects no bypass principal, so you
sign in with a **real** dev-instance Google account, and that Clerk id has no `household_members`
row in your persistent sandbox.

This is not an oversight — see `embedded-pg.ts` → `linkFixtureMember`. Binding the fixture principal
into a long-lived sandbox is wrong on its own, and the correction refuses a second identical bind, so
the **second** `pnpm dev` would die before `next dev` started.

🔴 **The fixture guard does NOT cover this.** `fixtureBindIsAllowed` refuses only the committed e2e
principal; your real dev id passes it, so **the `target:` line the runner prints is the only control**
— which is why the dry run below is step 1 and not a footnote. A stale production
`DATABASE_URL_UNPOOLED` in the shell is the realistic way this goes wrong, and
`corrections/registry.ts` records the consequence from the other side: claiming production with a dev
id is what locks the maintainer out of their own household.

**1. Dry run, and read the `target:` host.** The household id is the value of
`SEED_HOUSEHOLD_PUBLIC_ID` (`packages/shared/src/seed-ids.ts`); the Clerk id comes from the
**development** instance's dashboard, never production's.

```bash
HOUSEHOLD_PUBLIC_ID=<SEED_HOUSEHOLD_PUBLIC_ID> \
  CLERK_USER_ID=user_<your dev instance id> \
  DATABASE_URL_UNPOOLED=postgres://…localhost… \
  pnpm --filter @mat-plan/db db:correct household-claim-2026-10-25
```

**2. If `target:` is your local sandbox, re-run with `--apply`.** A second run is an idempotent
no-op (`already claimed … — no change`), so this is safe to repeat.

### If something is wrong afterwards

A membership is soft-deletable and the partial unique is on `clerk_user_id WHERE deleted_at IS NULL`,
so clearing a mistake **frees the slot** and the correction can be re-run with the right id:

```sql
UPDATE household_members SET deleted_at = now(), updated_at = now()
 WHERE clerk_user_id = 'user_…' AND deleted_at IS NULL;
```

⚠️ On a group other people use, remove the wrong account with
["Remove an adult from a group"](#remove-an-adult-from-a-group-member-1) instead: this statement leaves no ledger
entry, so a restored database would give that account its access again.

`db:verify` proves that freed-slot behaviour, so this is a tested path rather than a hopeful one.
⚠️ The soft-deleted row **keeps the identifier indefinitely** (§ 5 of the data inventory) — the
household deletion is its only purge.

**The wedge below applies to ANY pending migration, `0013` included** — a failed run re-fails on every
later push and takes `db:seed` with it, and the `lock_timeout` carve-out is the same.

**1e (the create path's arbiter) merges only after 1d's index is live in prod.** Check both, don't
assume:

- `gh run list --workflow migrate.yml --branch main -L 3` shows **success** on 1d's merge SHA;
- in prod, `SELECT indexdef FROM pg_indexes WHERE indexname = 'uq_entries_profile_day_bodyweight';`
  returns exactly the `CREATE UNIQUE INDEX` line in `packages/db/migrations/0012_bodyweight_one_per_day.sql`
  (same key, same `WHERE`). `indisvalid` needs no check: the index is built inside a transaction, not
  `CONCURRENTLY`.

1e's target-less `ON CONFLICT DO NOTHING` names no
index, so it cannot fail inference even if the index is missing — the gate is about meaning, not
breakage: without the index nothing refuses a second same-day row, and 1e's "already logged" answer
never fires.

**If 1d's migration refuses** (it merged before the data was clean, or a new duplicate appeared before
1d's index existed — the error names this section: _"V1-24 1d: N (profile, day, slot) group(s) hold
more than one live weigh-in"_), `migrate.yml` — which runs on **every** push to `main`, with no path filter and
no gate — fails the index build, and then **re-fails on every later push**, taking the `db:seed` step
and any other pending migration with it. Recovery is a correction for the new duplicates, `--apply`,
then re-running `migrate.yml` via `workflow_dispatch`. Bodyweight logging keeps working (nothing in the
app depends on the index existing — before 1e the arbiter is `client_id`, after it the arbiter is
target-less), but **any later PR that needs a migration or a seed row is broken in prod until the
wedge clears — freeze merges to `main` until then.**

- **The correction PR is the one exception to the freeze.** A correction must be on `main` before it can
  `--apply`, so it merges while migrate is wedged — and that merge's own `migrate.yml` run **fails too,
  as expected** (the duplicates are still there until you `--apply`). Don't chase that red run: apply,
  then `workflow_dispatch`.
- **A `lock_timeout` failure is not this.** If the run fails with `canceling statement due to lock
timeout` (the migration waits at most 5 s for `entries` — e.g. behind a long transaction) rather than
  the pre-check's message above, nothing is wrong with the data: re-run `migrate.yml` via
  `workflow_dispatch`, and the freeze is the same until it goes green.

**If 3b-0's migration refuses** (V1-24 3b-0, one live practice per athlete and day; the error names
this section: _"V1-24 3b-0: N (profile, day) group(s) hold more than one live practice"_), it is the
same wedge as 1d's above, with the same freeze and the same exceptions. What differs:

- **A group may be two real sessions, not a duplicate.** `practice_minutes` sums, so two rows on one
  day may be a morning and an evening practice. Read the groups (aggregate first, inside
  `BEGIN READ ONLY`, the query in [the plan](./plans/v1-24-3b-logs-in-place.md) → Z3), and the
  maintainer decides each: **merge** (one row holds the day's total) or **hide** the duplicate. No
  practice correction exists yet; write one in `corrections/registry.ts`, guarded and dry-run first
  (the `data-correction` skill), and never commit a profile, a date or a value.
- **The app keeps logging meanwhile.** The new writer's insert is target-less and names no index, so
  it works with or without it; until the index exists, nothing refuses a second same-day practice.
- **Reading the groups.** Z3's query returns only a count. To decide each group, list its sizes and
  minutes without naming anyone: `SELECT count(*), array_agg(value_num) FROM entries WHERE deleted_at
IS NULL AND metric_key = 'practice_minutes' GROUP BY profile_id, activity_date HAVING count(*) > 1;`
  inside `BEGIN READ ONLY`. Read the profile and the date only on the operator's screen, never into a
  file, a PR or a chat.
- **The preview database refuses too** if it holds a duplicate (`migrate-preview.yml` runs the same
  file). Seed-only data needs no correction: "Standing: reset the preview database" below clears it.
  After a clean apply, an open branch that has not merged main still runs the old `client_id`-target
  writer against the shared preview database, so a second same-day practice there is an error page
  until that branch merges main.

**3b-life merges only after 3b-0's index is live in prod.** Check both, as for 1e above:

- `gh run list --workflow migrate.yml --branch main -L 3` shows **success** on 3b-0's merge SHA;
- in prod, `SELECT indexdef FROM pg_indexes WHERE indexname = 'uq_entries_profile_day_practice';`
  returns the `CREATE UNIQUE INDEX` line of the `_v1_24_3b0_practice_one_per_day.sql` migration.

A Vercel rollback past 3b-0 puts the old `client_id`-target writer back against the index, so a
second same-day practice becomes an error page until the rollback is undone.

---

## Enable `pg_stat_statements` on prod (slow-query insight) — do this ONCE

[ADR 0001](./decisions/0001-observability-and-web-vitals.md) § 4 asks for it and its phasing table
says "with real data (V1)". Prod has real data, so it is due.

🔴 **This is an OPERATOR action, NOT a migration, and the reason is measured.** Every migration is
replayed by `db:verify` on **PGlite**, which does not ship the extension:

```
CREATE EXTENSION IF NOT EXISTS pg_stat_statements
  →  ERROR: extension "pg_stat_statements" is not available
SELECT 1 FROM pg_available_extensions WHERE name = 'pg_stat_statements'
  →  0 rows
```

(probed on `@electric-sql/pglite@0.5.13`, 2026-11-06). So a migration carrying `CREATE EXTENSION`
turns `db:verify` red on **every PR afterwards**, not just its own. It is also not schema the app
depends on: nothing in `packages/db` or `apps/web` reads `pg_stat_statements`, so there is nothing for
a migration to keep in sync. ⚠️ **Do not "fix" a red `db:verify` by guarding the statement** — the
guard would make the extension silently absent in prod too, which is the failure this note exists to
prevent.

**The steps.** Run against the **direct/unpooled** string (`DATABASE_URL_UNPOOLED`), not the pooled
one — PgBouncer in transaction mode is the wrong place for a session-scoped `CREATE EXTENSION`.

1. Neon preloads the library on every project, so no console change is needed first. Confirm:

   ```sql
   SELECT name, default_version, installed_version
   FROM pg_available_extensions WHERE name = 'pg_stat_statements';
   ```

   An empty result means it is **not** preloaded on this plan — stop and set it in the Neon console
   (Settings → Postgres parameters → `shared_preload_libraries`), which needs a compute restart.

2. Create it:

   ```sql
   CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
   ```

3. Verify it is installed, not merely available:

   ```sql
   SELECT installed_version FROM pg_available_extensions WHERE name = 'pg_stat_statements';
   SELECT count(*) FROM pg_stat_statements;   -- a number, not an error
   ```

4. **Read it a week later, not immediately** — it accumulates from creation, so a reading taken the
   same minute says nothing. The query worth keeping:

   ```sql
   SELECT calls, round(mean_exec_time::numeric, 1) AS mean_ms,
          round(total_exec_time::numeric) AS total_ms, left(query, 90) AS q
   FROM pg_stat_statements
   WHERE query NOT LIKE '%pg_stat_statements%'
   ORDER BY total_exec_time DESC LIMIT 15;
   ```

   ⚠️ **`query` is normalised but not guaranteed free of personal data** — a literal that was not
   parameterised appears verbatim. This app's writes go through Drizzle with bound parameters, so in
   practice the text is shape-only, but **never paste the output of this query into the repo, a PR or
   an issue** without reading it first (AGENTS.md → Privacy; the repo is public and holds minors'
   data). `left(query, 90)` is in the query above for that reason, not for width.

**Cost and reversibility.** Tracks a bounded number of statement shapes
(`pg_stat_statements.max`, default 5000) in shared memory; the overhead is a few percent on very
high-throughput systems and unmeasurable at this app's few-rows-per-athlete-per-day. Reversible with
`DROP EXTENSION pg_stat_statements;` — and `SELECT pg_stat_statements_reset();` zeroes the counters
without dropping it, which is what you want before measuring a specific change.

**What this does NOT give you.** It is cumulative server-side timing, so it finds a slow query; it
cannot tell you a page got slower for a person on a phone. That is Core Web Vitals, and it is blocked
behind the `connect-src` decision in [OBS-1](./plan.md#obs-1).

## The runtime statement timeout (`SCALE-3`)

**When:** after the `SCALE-3` migration merges; after any restore from a Neon branch cut before it;
or when a manual query fails with `57014 canceling statement due to statement timeout`.

**Why it is manual:** the timeout is a default on the database role, applied only when a backend
starts, so no gate can watch pooled traffic pick it up ([plan](./plans/scale-3-statement-timeout.md)).

1. **The app's role carries it.** On the **pooled** string (the one Vercel's `DATABASE_URL` holds, so
   this reads the app's role, not the migrator's):
   `SELECT current_user, rolconfig FROM pg_roles WHERE rolname = current_user;` must include
   `statement_timeout=15s`. It reads the catalog, so the age of the backend does not matter.
2. **No backend predates it.** On the direct string, with `<t>` the time `migrate.yml`'s "Apply
   migrations" step **finished** (later is safe; the run's start time would miss a backend opened during
   setup), `0` from this means every live backend is bounded (read-only; re-run later if not):
   `SELECT count(*) FROM pg_stat_activity WHERE usename = current_user AND backend_start < '<t>';`
3. **A long manual query of your own:** `BEGIN; SET LOCAL statement_timeout = 0; <query>; COMMIT;`.
   It lasts for that transaction only, on either string, and never reaches a backend the app reuses.
4. **Emergency: the timeout is cancelling legitimate traffic.** On the direct string,
   `ALTER ROLE CURRENT_USER RESET statement_timeout;` (it, too, reaches only new backends), then a
   forward migration that does the same, so `db:verify` and production agree again.

**Safety:** steps 1–3 are read-only or transaction-scoped. Step 4 writes one catalog row.

**Last run on production** (the maintainer, 2026-11-17, after migration `0028` applied at
2026-11-16T22:59:40Z):

- [x] Step 1: `current_user` is `neondb_owner` and `rolconfig` is `{statement_timeout=15s}`. The
      pooled string uses the same role as the migrator, so the default reaches the app.
- [x] Step 2: `0` backends started before 22:59:40Z, so every live backend is bounded.

## Before a migration merges

**When:** every PR that adds a file under `packages/db/migrations/`. Its `migrate-upgrade` check ran the base's code on the new
schema ([plan](./plans/beta1-g2-cd5-last-deploy-run.md)), which says something about production only if production runs that code.

1. The commit CI tested: in the PR's last `migrate-upgrade` run, the line `last-deploy: code of <sha> on <migration>`.
2. The commit production serves: Vercel → the project → **Production Deployment** → its source commit.
3. **The same:** merge. **Production is behind:** promote `main`'s latest deployment first. **Production is ahead:** merge `main` into the
   PR and wait for a new run.

**`main` can't be promoted, because it is the broken build, and this migration is part of the fix:** test the commit production
serves by hand, from the PR's checkout, then put the result on the PR:

```bash
git worktree add --detach .claude/worktrees/served <served-sha> && (cd .claude/worktrees/served && pnpm install --frozen-lockfile)
# starts and deletes its own Postgres; an exported Neon string is not used
pnpm --filter web db:concurrency:local --last-deploy "$PWD/.claude/worktrees/served"
git worktree remove .claude/worktrees/served
```

It needs a served commit that has `packages/db/scripts/verify/last-deploy.ts`.

## A pending migration wedges prod and the seed with it

**When:** a `migrate.yml` run failed and left a migration **pending**. Promoted to its own heading at
`TEN-2a` because the migration headers that send an operator here (`0012`, `0014`, `0015`) were
pointing at prose buried inside the `db:correct` entry above, and the two other headings nearby are
still `_TODO_` stubs. **This applies to ANY pending migration**, whatever made it fail.

**Why it is manual:** `migrate.yml` runs on **every** push to `main`, with no path filter and no gate,
and `db:seed` runs in the **same job** immediately after `db:migrate`. So a failed migration:

1. **re-fails on every later push**, because the pending file is retried first;
2. **takes `db:seed` down with it**, so no new reference-data row reaches prod either;
3. leaves **no partial state** — drizzle wraps the whole pending set in one transaction, so nothing
   half-applied needs undoing.

**Steps.**

1. Read the failing step's log. `db:migrate` prints one line,
   `✗ db:migrate failed: SQLSTATE <code>, constraint <name>, table <name>`, and never Postgres's
   message or detail: they can hold a row's values, and the log is public
   (`packages/db/scripts/migrate-failure.ts`). A name is printed only when the schema or a checked-in
   migration holds it, otherwise `unknown`. The SQLSTATE is a clue, not a diagnosis; confirm the cause
   before a correction or a retry:
   - `23xxx` (a constraint), `P0001` (a migration's own `DO $$` pre-check raising) or `22xxx` (bad
     data, such as a cast over a row) usually means a **data** refusal: the data must be corrected
     first, with the `db:correct` entry above.
   - `55P03` (lock not available) or `57014` (statement cancelled, such as a timeout) usually means
     nothing is wrong with the data: the DDL waited out its timeout (the migration's header gives it)
     behind someone else's transaction.
   - Anything else, `unknown` included (a dropped connection prints
     `a database connection dropped`), means reproducing it before deciding.
     Either way, find the cause with a read-only query on the direct string, or by running the pending
     migration against a restore branch. Never print rows or the full error in a workflow.
2. **Freeze merges to `main` until the wedge clears.** Any later PR that needs a migration or a seed
   row is broken in prod until then. The **one exception** is a correction PR: a correction must be on
   `main` before it can `--apply`, so it merges while migrate is wedged, and that merge's own
   `migrate.yml` run **fails too, as expected**. Don't chase that red run.
3. Fix the cause — `--apply` the correction, or simply wait out the lock.
4. **Re-run `migrate.yml` via `workflow_dispatch`** (see "Manually re-seed / re-apply prod" below) and
   confirm it is green on the current `main` SHA: `gh run list --workflow migrate.yml --branch main -L 3`.
   ⚠️ A green run is not sufficient on its own: before `OPS-2` PR 1 the migrate step `exit 0`ed with a
   warning when its secret was absent (since then it fails). Confirm in prod that the thing the migration adds is actually
   there (`information_schema.columns`, `pg_indexes`, `pg_constraint`).

**Safety.** Nothing here is destructive. The app keeps serving: a pending migration means prod simply
does not yet have the new column/index, which is why most migrations in this repo ship additive and
dark ahead of their reader. ⚠️ **Not all of them, since FAM-1:** its migrations land in the same PR
as the `schema.ts` change, and Drizzle names every column on insert, so between the deploy and the
migration an insert into the changed table fails `42703` (the FAM-1 plan §3 accepts this window;
each step's migration header names the statements). The recovery is this re-run; FAM-1 merges
migrations when nobody is logging. 0022: every movement resolved by name (a strength save with a
typed name, existing or new) and every `insert into movements` (a new item, the seed). 0024: EVERY
insert into `sessions`, `supersets` or `entries`, so all logging; meanwhile roll Vercel back to the
previous deployment (its code works on either schema), then re-run as below. 0025: no request-path
statement (the only insert into `prescriptions` is the fixtures seed, and nothing reads or writes
`prescription_quantities`), so the app keeps serving; re-run as below. 0030 (V1-9b B2-0): as 0024,
EVERY insert into `entries` and every hide and restore, so all logging; roll Vercel back, then re-run. 0031 (lane A's VALIDATE): no request-path statement (it only scans), so the app keeps serving; a `23514` names the constraint and table, never the row (the read in [its plan](./plans/tdebt-validate-name-and-nan-checks.md) finds it), and its correction must repair the value, since a soft delete of that row is refused too; then re-run as below. 0032 (CAT-3 A1): EVERY insert into `movements` (a new item, the seed) fails `42703`; reads are unaffected and nothing reads the new tables. Roll Vercel back (old code runs on either schema) and re-dispatch `migrate.yml` at once: merges are frozen (step 2), so do not wait for a later push to retry it. A failed insert's parameters carry `movements.name`, a household's free text, so keep them out of anything shared. 0033 (Beta 1 G1 chunk 1 (a)): as 0024, EVERY insert into `entries`, `entry_sets` and `entry_set_quantities`, so all logging. It merges behind the promotion gate, so its build is normally not serving yet; if it was promoted, roll Vercel back, then re-dispatch the workflow that failed. Run no `db:correct` or erasure while it is pending: their statements lock these tables in the opposite order. 0035 (Beta 1 G1 chunk 1 (b)): EVERY insert into `program_assignment_weekdays`, so Put on, fails `42703`; reads are unaffected. It merges behind the promotion gate, as 0033. A `55P03` or `57014` is retryable: re-dispatch. **Its row guard is not:** `SQLSTATE P0001` from 0035 is the guard (its only `DO` block; the log prints no message), not a `db:correct` case, and a re-dispatch fails the same way, so freeze the queue and take it to the board ([the chunk 1 plan](./plans/beta1-g1-chunk-1-migrations.md) → § The queue, the permanent case). 0036 (Beta 1 G1 chunk 1 (c)): no request-path statement (a new table, which no writer or read names until chunk 2w's move writer), so the app keeps serving; a `55P03` or `57014` is retryable: re-dispatch. 0039 (Beta 1 G1 chunk 1 (f)): no `42703` window. A `55P03` or `57014` is retryable: re-dispatch. A `23514` on `program_assignment_weekdays_effective_range_check` is a row to correct, then re-dispatch. `P0001` (the same guard as 0035's) and `P0004` (its closing assertion) are not `db:correct` cases: freeze the queue and take it to the board.
⚠️ **Once B2 has shipped, never roll Vercel back past B2-0's deploy:** older code un-hides without
clearing `hide_reason`, which the CHECK refuses (`23514`) on any row Clear this day hid.
⚠️ **Once 0039 (Beta 1 G1 chunk 1 (f)) has applied, never roll Vercel back past the dated Put on deploy (#1294):** older code inserts weekday rows with no `effective_from`, which the CHECK refuses (`23514`), so every Put on that starts a program fails. Fix forward.
⚠️ Once the migration is
observed applied, **promote the latest deployment again**: as Vercel documents it, a rollback stops
production from following new deployments automatically, so later merges would not go live (unverified
here; check the Vercel dashboard after a rollback). 🔴 **The window was a privacy condition until `V1-9b` B1-2:** a
failed insert's `DrizzleQueryError` carries its `params` (a weigh-in, a note, how a session felt),
which Sentry's scrubber strips but Next's `console.error` writes to Vercel's runtime logs, kept 24
hours. Every DAL write and the scope read now rethrow through `lib/dal/quiet-db-errors.ts`, so a
failure in the window logs the operation, the error's type and the SQLSTATE, and at most ids and a
day from a read. If a deploy predates B1-2, or a write failed outside the DAL, record it in the
deletion ledger's incident notes (`docs/privacy/data-inventory.md` §7) rather than assume the logs
are clean.

---

## Roll back Vercel and re-dispatch `migrate.yml`

**When:** a migration failed to apply after the build that names its columns was already serving
(the chunk 1 plan → § The queue, "If an apply fails after its build is live"). A letter behind the
promotion gate ((a), (b), (e)) is normally not serving yet, so this is the case where it was
promoted anyway, or where auto-promotion was still on.

1. **Roll production back** to the previous production deployment (Vercel dashboard → Deployments →
   the last one before the merge → Instant Rollback). Its code ran on the old schema, and an additive
   migration leaves the old schema working, so logging recovers at once.
2. **Fix the cause**, as "A pending migration wedges prod" above says (steps 1–3): read the one-line
   SQLSTATE, then correct the data or wait out the lock. A permanent failure (a migration's own guard)
   is not retried: freeze the queue and take it to the board.
3. **Re-dispatch the workflow that failed** (`migrate.yml`, or `migrate-preview.yml` for preview) on
   the current `main`, and confirm the apply: the run green on that SHA **and** M10's catalog read
   (the PR body has it). A green run alone has passed with nothing applied before.
4. **Promote the latest deployment again.** After a rollback, production stops following new
   deployments automatically (as Vercel documents it; unverified here, so check the dashboard), so
   later merges would not go live until you do.

Nothing here is destructive. Don't run a `db:correct` or an erasure while a `migrate.yml` run is in
progress, and for 0033 not while it is pending (the note above); the correction in step 2 runs before the
re-dispatch.

---

## The seed fails on the movement library (`CAT-3` A2-ii)

**When:** `migrate.yml`'s `db:seed` step is red with a foreign-key or `CHECK` error on `movements`,
`movement_equipment` or `movement_muscles`. Since A2-ii production's seed writes `CATALOG_MOVEMENTS`
([plan](./plans/cat-3-a2-ii-seed-switch.md)), so a library entry the database refuses fails every push.

- **Nothing is left behind.** The library is written in one transaction (`seedCatalog`), so a failed
  run writes no catalog row and no join row.
- **`db:migrate` ran first, in the same job.** A red run may still have applied its migrations; read
  the log's migrate step, not the run's colour, before the next migration is merged (AGENTS.md → Queue).
- **Fix forward:** correct the entry in `packages/shared/src/catalog/data/` in a PR. Never edit the
  database by hand to let the entry in.
- **A timeout is different: re-run, do not fix forward.** A `57014` (statement timeout) or `55P03`
  (lock timeout) on the catalog insert also leaves nothing behind. Re-dispatch `migrate.yml`
  (`workflow_dispatch`, which runs `main`) once traffic is quiet, and compare the wall time the A2-ii
  rehearsal recorded with the 60-second statement timeout (`packages/db/scripts/seed.ts`).

## The seed's shadow guard fired (a WARNING since `TEN-2c` — it no longer refuses)

**When:** a `migrate.yml` run is **green** and its `db:seed` step logs
`seed: N household-owned movement(s) share a legacy seed slug and M share a library slug …` (since
`CAT-3` A2-i, 2026-11-19; before that, `seed: N seeded movement slug(s) are ALSO owned by a household …`). Added at `TEN-2b` as a **throw**;
**demoted to a warning at `TEN-2c`** (2026-10-12), when migration `0017` removed the premise it was
built on. ⚠️ **If a run went RED on that message, it is running a deploy older than `TEN-2c`** — the
refusal and its recovery are at the end of this section.

**What it means.** A household owns a `movements` row whose slug the seed also adds to the **global**
catalog, and **both rows now exist, legally.** With only the partial `uq_movements_slug_global` left
as the arbiter, a household-owned row sits **outside** that index's subset, so the global insert does
not collide with it and the curated row lands. Global-first then serves the **curated** row to
everyone, so that household's own row is **permanently shadowed** — the intended end state, but not an
obvious one, which is why it is still said out loud.

**What it is NOT.** Not an error, not a pending migration, and — the part that changed — **not a
missing catalog row**: the curated row **is** inserted. Nothing is wedged, nothing is lost, and
nothing has to be done today. `TEN-2c-1` (the split backfill) and `TEN-2b-2` (the orphan correction)
are the backlog rows that tidy a shadowed row up.

🔴 **Why the demotion had to be BOTH halves.** Until `TEN-2c` the guard was detect → **omit** → seed
→ **throw**, and the omission (a `seedableMovements` filter) ran **before** the arbiter was ever
consulted. Demoting only the `throw` would have left the curated row never inserted, forever, with
nothing complaining loudly — a loud confidentiality guard turned into a silent, permanent gap in
reference data, which is strictly worse than what it replaced. So the filter is **gone** and the
`throw` is a `console.warn`: `packages/db/src/seed.ts` → the long note above the `movements` insert.

**To see which rows, run this from your own console** (never in a workflow step, whose log is public):

```sql
-- Slugs and counts only. Never select `name` or a household's `public_id`: a row's name is a
-- household's free text, and this output must never be pasted into a PR, issue, plan, changelog
-- fragment or commit. Soft-deleted rows are included, as the seed's count includes them.
SELECT m.slug, count(*) AS household_rows
FROM movements m
WHERE m.household_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM movements g WHERE g.household_id IS NULL AND g.slug = m.slug)
GROUP BY m.slug
ORDER BY m.slug;
```

**If you want the shadowed row gone anyway — adopt or rename, never null.** Pick one, per slug the
query lists:

1. **The household's row is the real one** (someone typed a movement the catalog later added): the
   household row and the curated row must be merged. That is `TEN-2c-1`'s split machinery in reverse —
   repoint that household's `entries.movement_id` / `prescriptions.movement_id` to the curated row,
   then delete the household row. Needs a guarded, dry-run-first correction
   (`packages/db/scripts/corrections/`), not a hand-typed `UPDATE`. 🔴 **The correction takes the slug
   from the environment** (as `household-claim-2026-10-25` takes its targets), never as a committed
   constant: a slug a household holds says what they typed, and `git log -S` keeps it after any removal.
2. **The seed row is the mistake** (the slug should not have been added globally): revert the
   `MOVEMENT_SEED_ROWS` entry in its own PR. The seed then stops adding it and the warning stops.

⛔ **Never `UPDATE movements SET household_id = NULL`** on the household's row to clear the shadowing:
that promotes one household's free text into the global reference namespace, which is the defect
`ON DELETE NO ACTION` exists to prevent (`packages/db/src/schema.ts` → the `movements` docblock).

⚠️ **The message is published, and a warning is published exactly as widely as the refusal was.**
`migrate.yml` logs are world-readable on a public repo, so since `CAT-3` A2-i the message is **counts
only**: no slug (a slug a household also holds says what they typed) and never a row's `name`.
`db:verify` asserts both against everything printed to stdout and stderr; keep that property if you
extend it, because the privacy half is the one a rewrite loses first.

**The refusal this replaced, for anyone reading an older run.** While the non-partial
`movements_slug_unique` lived, Postgres inferred **both** arbiters for
`ON CONFLICT (slug) WHERE household_id IS NULL` — the non-partial one's empty predicate is trivially
implied by the partial one's — so the global row was **absorbed and never inserted** while `db:seed`
reported success (measured; `db:verify` still asserts that baseline, now inverted). The failure was
**silence**, so the guard refused rather than adopting, and it refused **non-wedgingly**: detect before
any movement write, omit only the shadowed rows, let every other table seed, throw at the end. But
`db:seed` runs against **production** on every push to `main`, so that throw turned the job red on
every subsequent push and **could not clear itself by re-running** — the second reason `TEN-2c` demoted
it. On such a run, unrelated reference data **did** reach prod; only the named catalog row(s) were
missing, and option 1 or 2 above was the fix. ✅ `.github/workflows/migrate.yml`'s header comment
**no longer** describes this refusal as current — `TEN-2d` corrected it (2026-10-13).

## Rename / correct a seeded profile in prod

⚠️ **Since `OPS-2` PR 1 production's seed writes no profile at all**, so this is only for a profile an
older seed wrote. The seeded household and its athletes are removed by `CAT-3`'s fresh start.

**When:** the seed changed a profile's name (or similar reference value) but prod already had the row.
The seed is `ON CONFLICT (public_id) DO NOTHING`, so it **won't overwrite** an existing row — a
one-off `UPDATE` is needed. (First occurrence: V1-3 changed the seed profile's name, and prod kept the
name it already had. ⚠️ **`OSS-1` changed those seed names again** — to the role names
`SEED_PROFILE_NAME` / `SEED_PROFILE_2_NAME` — and deliberately did **not** reconcile prod. A live
household's profile names are its own data; the sweep was about the repository, not the database.)

**Why manual:** deliberately not in the seed — an `ON CONFLICT DO UPDATE SET name` would clobber a
name a user later edits. A targeted, guarded correction is safer as a one-off.

**Steps** (Neon dashboard → **mat-plan** project → confirm the **production** database → **SQL Editor**):

```sql
UPDATE profiles
SET name = '<the new name>', updated_at = now()
WHERE public_id = '<the target row''s public_id>'
  AND name = '<the name it has now>'  -- guard → no-op if already renamed
  AND deleted_at IS NULL;
```

Expect `UPDATE 1` (or `UPDATE 0` if already done). Verify:

```sql
SELECT public_id, name, kind FROM profiles WHERE deleted_at IS NULL ORDER BY id;
```

**Safety:** targets one row by `public_id`; the `name =` guard makes it idempotent; bumps `updated_at`
for LWW hygiene; skips soft-deleted rows.

---

## OPS-1 — isolate Vercel previews from production (do this ONCE, before merging the OPS-1 PR)

**When:** once, to execute the dashboard half of
[OPS-1](./plans/ops-1-preview-isolation.md). **Until this has been run, OPS-1 is not done** — the
repo half only makes a mis-wiring fail loudly; it cannot create a Neon project or split a Vercel
scope.

**Why it's manual:** Vercel environment scopes, Neon projects and Upstash databases live in web
dashboards. No credential for any of them exists in this repo, deliberately.

> ⚠️ **Run this BEFORE merging the OPS-1 PR.** Pre-merge code reads none of the new variables, so
> every step below is safe to do first and no other PR's preview breaks. Merge afterwards and the
> guard is already satisfied. Merge **first** and every open PR's preview build — Dependabot's
> included — fails until step 5 is done. That failure is the guard working, not a defect, but there
> is no reason to pay for it.
>
> **The one exception is the OPS-1 PR's own preview.** It runs the guard before anything is merged,
> so its Vercel check stays red until step 5 is done, failing with
> `Refusing to boot: VERCEL_ENV=preview, but DATABASE_URL does not name a preview database`. That red
> is expected. Redeploy the preview after step 5 and it should go green, which doubles as the
> end-to-end proof that the split worked.

> 🔑 **Token hygiene for step 8.** A Vercel API token is account- or team-scoped and has **no
> read-only scope**: it can decrypt every production environment variable and create deployments.
> Create it **team-scoped with the shortest expiry Vercel offers**, pass it with `read -s
VERCEL_TOKEN` so it misses your shell history, and **revoke it at the end**. It never goes in
> GitHub Actions secrets — see the guard's header for why.

### 0. Preflight — three things to confirm before touching anything

**0a. The production database's name must NOT contain `preview`.** Check it in the Neon console (it is
the last path segment of the connection string; Neon's default is `neondb`). This is the one way
merging the OPS-1 PR could break the **production** build: the guard refuses a production deployment
whose database name looks like a preview database's. If production's name does contain `preview`,
stop and say so — the token in `packages/shared/src/db-environment.ts` has to change first.

**0b and 0c — the two Vercel project settings the guard depends on**

1. **Project → Settings → Environment Variables → "Enable access to System Environment
   Variables"** (0b). Must be **on**. `VERCEL_ENV` does not exist without it, and that is the input
   `apps/web/lib/env.ts` reads. (The guard still fails closed without it — it refuses any non-local
   database when `VERCEL_ENV` is absent — so builds break rather than leak. But they break with a
   message that has to guess at the cause.)
2. **Project → Settings → Deployment Protection** (0c). **Record what your plan offers and what is
   currently set**, in the PR or a note. Vercel ships two different things here — _Vercel
   Authentication_ (SSO-gated previews) and _Password Protection_ — and they are not the same
   product or the same price. If SSO-gated previews are available, previews stop being
   world-reachable and the access-gate code stops being the only control. **The trade-off is real:**
   with it on, a reviewer without Vercel access cannot open a preview, which is the box
   [definition-of-done.md](./definition-of-done.md) calls "preview deploy manually verified".

**Confirm:** production's database name has no `preview` in it, and both settings are written down
with their current values.

**Recorded 2026-10-09:** _Vercel Authentication_ is **on** for previews, so only members of the Vercel
team can open one. The DoD's "preview deploy manually verified" box says what that costs an outside
reviewer ([definition-of-done.md](./definition-of-done.md)).

### 1. Confirm fork-PR protection

**Project → Settings → Git → fork protection** (wording may differ; it is the setting that requires
authorization before a deployment from a fork). **Toggle it off, save, on, save.**

The off/on dance is not superstition: `gitForkProtection` appears in no `required` list in Vercel's
API schema, so on a project whose toggle was never written the field can be **absent**, and step 8's
check then reports "could not verify" rather than green. Writing it persists the field.

**Why this control matters, precisely:** it does not stop a fork from _reading_ data. It stops a fork
PR's **build from executing attacker-controlled code with the Preview scope's environment** — a
hostile `postinstall`, `next.config.ts` or build script exfiltrates the preview database string and
the preview gate code in a single request. This repo is public.

**Confirm:** step 8's `fork-PR protection: on`.

### 2. Create the preview Neon project

Neon → **New project**.

| Setting      | Value              | Why                                                   |
| ------------ | ------------------ | ----------------------------------------------------- |
| Project name | `mat-plan-preview` | A **separate project**, never a branch of production. |
| Database     | `mat_plan_preview` | **Load-bearing** — see below.                         |
| Region       | same as production | Latency only.                                         |

**Never a Neon branch of production.** A branch is a copy-on-write clone, so it would put every
family's bodyweight into every preview. That is the one shape OPS-1 exists to rule out.

**The database name is load-bearing, not cosmetic.** `apps/web/lib/env.ts` decides whether a
deployment is correctly wired by checking that the database name contains `preview`, because the name
is the only thing inside a deployment that reflects the _real connection string_ rather than another
declaration. Name it anything else and every preview build fails; name it like production and the
guard cannot help you.

Copy **both** strings: pooled (host contains `-pooler`) and direct/unpooled.

**Confirm:** the Neon dashboard shows a project `mat-plan-preview` with a database
`mat_plan_preview`, separate from (not a branch of) the production project.

### 3. Migrate + seed it from your machine

Paste these **one line at a time**, pressing Enter after each. Pasted as a block, `read -s` reads
nothing and the variable stays empty (both scripts then stop with "Set DATABASE_URL_UNPOOLED"), and
zsh passes a trailing `# comment` to the command as arguments unless `interactive_comments` is set.
At `read -s PREVIEW_DIRECT`, paste the preview **direct** (unpooled) string at the blank prompt.

```bash
read -s PREVIEW_DIRECT
export EXPECTED_DB_ENV=preview
DATABASE_URL_UNPOOLED="$PREVIEW_DIRECT" pnpm --filter @mat-plan/db db:migrate
# SEED_FIXTURES=1: the preview gets the program fixtures, as migrate-preview.yml seeds it (FAM-1 D10).
SEED_FIXTURES=1 DATABASE_URL_UNPOOLED="$PREVIEW_DIRECT" pnpm --filter @mat-plan/db db:seed
unset EXPECTED_DB_ENV PREVIEW_DIRECT
```

`EXPECTED_DB_ENV=preview` makes both scripts **refuse** a string that does not name a preview
database — so if you paste the production string by mistake, nothing is applied.

**Confirm:** both commands print their `✓` line. In the Neon console the `units`, `profiles`,
`entries` tables exist and `units` is seeded.

**A preview seeded before `CAT-3` A2-ii** keeps the household items earlier seeds made (Goblet squat,
Side plank, Jump rope, Easy run) beside the test library's rows, which now shadow them. The app reads
the test library there (K29). The picker then hides those four household items (a live global row on
the same slug shadows them) while the programs already made still prescribe them, until the preview is
reset.
The same holds for a local database once seeded without `SEED_FIXTURES=1`: it then holds the real
library, which the app does not read there. Reset either rather than mix the two.

### 4. A second Upstash database, for Preview

[console.upstash.com](https://console.upstash.com) → **Create Database** → Redis, name
`mat-plan-ratelimit-preview`, same region, Regional. Copy the **REST API** URL + token (not the
`redis://` string — see [service-setup.md](./service-setup.md) §1).

**This is not optional hardening.** Preview URLs are **publicly listed** — `gh api
repos/<owner>/<repo>/deployments` plus `/statuses` returns `environment_url` for every preview ever
made, anonymously, because the repo is public. With no Upstash credentials `lib/rate-limit.ts` sets
`limiter = null` and fails open, so the preview estate would be a publicly-listed URL in front of an
**unlimited** password oracle on the only control it has.

**Confirm:** two Upstash databases exist, and the preview one's REST URL differs from production's.

### 5. Split the Vercel environment scopes

**Project → Settings → Environment Variables.** The rule: **no variable may target more than one
scope.** Create a separate record per scope, even where the value is the same.

| Variable                   | Production            | Preview                  | Development         |
| -------------------------- | --------------------- | ------------------------ | ------------------- |
| `DATABASE_URL`             | production **pooled** | preview **pooled**       | preview **pooled**  |
| ~~`ACCESS_GATE_PASSWORD`~~ | **retired at 1d**     | **retired at 1d**        | **retired at 1d**   |
| `CLERK_SECRET_KEY`         | production instance   | **development instance** | development         |
| `UPSTASH_REDIS_REST_URL`   | production            | the step-4 database      | the step-4 database |
| `UPSTASH_REDIS_REST_TOKEN` | production            | the step-4 database      | the step-4 database |
| `SENTRY_DSN`               | production            | **unset**                | **unset**           |
| `SKIP_ENV_VALIDATION`      | **never**             | **never**                | **never**           |
| `ALLOW_LIVE_DB`            | **never**             | **never**                | **never**           |

- **Development gets the preview string too.** Vercel's Development scope held the same production
  values, and `vercel env pull` hands those to a laptop. `pnpm dev` uses an embedded Postgres and
  does not read it, so there is no reason for it ever to hold production.
- **The preview gate code must be long and random**, not memorable: with Upstash wired the limiter is
  ~10 attempts per 10 minutes per IP, and without it there is no limit at all.
- **`SENTRY_DSN` unset for Preview** — preview errors reproduce locally, and a shared DSN both mixes
  preview noise into the production inbox and puts a production credential in the Preview scope,
  which is the thing OPS-1 forbids. (A separate Sentry _project_ for Preview is fine if you want it.)
- **`SKIP_ENV_VALIDATION` is never the fix for a red build.** It turns off env validation including
  OPS-1's database guard — silently. The fix is always to correct that scope's `DATABASE_URL`. Step
  8 fails if the variable exists in any scope.

**Confirm:** step 8's `no variable shares the production scope` and `DATABASE_URL exists per scope`.

### 6. The GitHub Actions secret

Repo → **Settings → Secrets and variables → Actions → New repository secret**:
`PREVIEW_DATABASE_URL_UNPOOLED` = the preview **direct/unpooled** string.

Eyeball the list: it should hold `PREVIEW_DATABASE_URL_UNPOOLED` and the production string, which is
`PROD_DATABASE_URL_UNPOOLED` since `OPS-2` PR 1 (before it, `DATABASE_URL_UNPOOLED`), and nothing else
database-related. `migrate-preview.yml` runs only on push to `main` and
`workflow_dispatch`, so a fork never sees either secret.

_Optional hardening:_ move both into a GitHub **Environment** with a `main`-only deployment-branch
policy, so a future workflow cannot reference them by accident.

**Confirm:** the next push to `main` shows "Migrate + seed (preview database)" green **without** the
`PREVIEW_DATABASE_URL_UNPOOLED not set — skipping` warning.

### 7. Purge the historical previews, and rotate what they hold ⚠️

**This is the step the backlog row's own wording misses, and it is the most important one.**

Vercel injects environment values **at build time**, so re-scoping the project in step 5 changes
nothing for a deployment that has already shipped. Every preview built before today still holds the
**production** `DATABASE_URL` and the **production** `ACCESS_GATE_PASSWORD` in its runtime
environment — and their URLs are publicly enumerable:

```bash
gh api "repos/<owner>/<repo>/deployments?environment=Preview&per_page=100" --jq 'length'
gh api "repos/<owner>/<repo>/deployments/<id>/statuses" --jq '.[0].environment_url'
```

At the time OPS-1 was written that listed **100** deployments, and the recent ones answered `200`.
When the runbook was executed (2026-10-09), Vercel held **440** preview deployments.

1. **Record two or three of those `environment_url`s** so you can verify the purge. Note what each
   answers now: behind Vercel Authentication a live deployment answers **302** (a login redirect),
   not `200`.
2. **Delete every preview deployment with `pnpm preview:purge`**, using the same token and ids as
   step 8. The dashboard has no bulk delete, so one at a time is hours of clicking. The script lists
   preview deployments only and never production. It is a dry run unless you pass `--yes`, and it
   waits out Vercel's delete rate limit (about 200 per window, then `429 … try again in 10 m`) instead
   of failing. Re-running it picks up whatever is left.
   ```bash
   pnpm preview:purge
   pnpm preview:purge --yes
   ```
3. ~~**Rotate `ACCESS_GATE_PASSWORD` in the Production scope**~~ — ⚠️ **retired at `AUTH-1` 1d**; the
   variable no longer exists. This step is kept struck rather than deleted because the steps are
   numbered and referenced from the text above. Rotate `CLERK_SECRET_KEY` instead, and
   redeploy production.
4. **Rotate the Neon production role password only if the string could have left the server.**
   `DATABASE_URL` is read server-side and never sent to a browser, so a purged preview did not expose
   it to a visitor. Rotate when any of these holds: a **fork PR** ever built with the Preview scope
   (its build runs attacker-controlled code), the string appeared in a **log**, a **client bundle** or
   a commit, or a non-maintainer ever had Vercel access. To rotate, reset the role in Neon and update
   **both** copies (`DATABASE_URL` in Vercel Production, the `PROD_DATABASE_URL_UNPOOLED` Actions secret;
   `DATABASE_URL_UNPOOLED` before `OPS-2` PR 1, and never re-created after it),
   redeploy production, and re-run "Migrate + seed (production)". _2026-10-09: skipped by decision —
   the repo has never had a fork PR, and only the maintainer has used the app or held Vercel access._

**Rotation is not retroactive, and that generalises.** A credential that was ever injected into a
build stays in that build. So whenever the _preview_ credentials are rotated later, the previews
built before the rotation must be **purged**, not merely superseded.

**Confirm:** `curl -so /dev/null -w '%{http_code}\n' <a recorded URL>` returns **`404`** for every
recorded URL (a `302` means it still exists), `pnpm preview:purge` (dry run) lists no deployment
older than step 5, and the production URL accepts the new gate code and rejects the old one. **Do not
use GitHub's deployment count as the check:** GitHub keeps its own deployment records, so that count
never drops when Vercel deletes a deployment.

### 8. Verify it mechanically

```bash
read -s VERCEL_TOKEN
export VERCEL_TOKEN VERCEL_PROJECT_ID=prj_… VERCEL_TEAM_ID=team_…
pnpm preview:check
unset VERCEL_TOKEN VERCEL_PROJECT_ID VERCEL_TEAM_ID
```

The project id is under Project → Settings → General and the team id under Team → Settings →
General; paste the lines one at a time, as in step 3.

Exit **0** = isolated · **1** = isolation is broken · **2** = could not check, so **nothing was
asserted** (an unreachable API, an expired token, or an unexpected response shape all land here
rather than being reported as a pass).

**Then revoke the token** (Vercel → Account Settings → Tokens).

> 🔒 **Do not paste the output into a public PR or issue.** The pass/fail verdict is the shareable
> part; the per-scope **key inventory** it prints and your project id are not.

**What this proves:** fork protection is on, system environment variables are exposed, no variable
carries the production scope into another scope, `SKIP_ENV_VALIDATION` exists nowhere, and
`DATABASE_URL` has its own record per scope. It reads **structure only** — it never decrypts, never
fetches a variable by id, and prints no value.

**What it cannot prove, so check by hand:** that two _distinct_ records do not hold the _same_ value
(that needs decryption, which it deliberately never does); which Neon project a string actually
points at; that the preview database holds no real family's data; and anything at all about
historical deployments — step 7 is the only control there.

### 9. Merge, then land the closeout commit

1. Merge the OPS-1 PR.
2. **Closeout commit** (one small PR):
   - `.github/workflows/migrate-preview.yml` — change the missing-secret branch from `exit 0` to
     `exit 1`. The green skip is deliberately temporary: a `::warning::` on a green job is invisible
     a week later, which is the claimed-but-unwired-gate shape [tech-debt.md](./tech-debt.md) exists
     to log.
   - `docs/plan.md` — tick OPS-1, and remove the "dashboard half outstanding" note.
   - `docs/tech-debt.md` — drop the preview-migrate-skip entry.

**Confirm:** `docs/plan.md`'s OPS-1 row no longer says the dashboard half is outstanding.

### Standing: reset the preview database

**The preview project is disposable, and that is a design property rather than a convenience.** A
preview is where write paths get exercised, so it accumulates whatever any reviewer types; it does
**not** hold "seed data only" after the first preview. And `seed.ts` is `onConflictDoNothing` keyed on
`public_id`, so it **re-creates** a fixture profile that was soft-deleted while rehearsing a deletion
flow, on the next push to `main`.

Reset it — **before a demo, after a deletion rehearsal, and whenever a reviewer has entered values**:

**Cheapest: recreate the database, not the project.** The host, role and password survive, so every
stored connection string (Vercel Preview + Development `DATABASE_URL`, the
`PREVIEW_DATABASE_URL_UNPOOLED` secret) stays valid and nothing needs re-pasting. No terminal either.

1. Neon → **`mat-plan-preview`** project → **Databases**. Note `mat_plan_preview`'s **owner**, then
   delete it.
2. **New Database**: name exactly `mat_plan_preview` (the guard and the stored strings depend on it),
   owner the same role.
3. GitHub → Actions → **"Migrate + seed (preview database)"** → **Run workflow** on `main`. It ends
   with `✓ migrations applied` and `✓ seed complete`.
4. **Confirm:** a preview's picker shows the fixture athletes (`SEED_PROFILE_NAME` /
   `SEED_PROFILE_2_NAME` in `packages/shared/src/seed-ids.ts`) and nothing anyone typed.

**Only when the role password itself must change** (a suspected leak of the preview string): delete
the whole `mat-plan-preview` project, repeat steps 2 and 3 above, then update `DATABASE_URL` in the
Vercel Preview + Development scopes and the `PREVIEW_DATABASE_URL_UNPOOLED` secret with the new
strings. Purge the previews built before the change (step 7's rule: rotation is not retroactive).

This is also how the preview estate picks up a fixture **rename** (OSS-1 follow-up #2): because a
rename is fresh-DB-only under `onConflictDoNothing`, the preview project takes it by being recreated,
not by a second manual `UPDATE`.

### Standing: if a fork preview ever builds

Treat the Preview scope as compromised: rotate the preview Neon role password and the preview
`ACCESS_GATE_PASSWORD`, update the Vercel scopes and the Actions secret, and **purge that
deployment** (rotation is not retroactive).

### What is still true after all of this

- A preview is a **publicly-listed, internet-reachable** deployment. Unless step 0's Deployment
  Protection is on, its only control is a shared code.
- ⚠️ **`/api` IS inside the proxy matcher since `AUTH-1` 1a** — this bullet said "not gated at all"
  and cited a `tech-debt.md` entry that no longer exists. The security headers reach `/api/*`.
  **The operational conclusion is unchanged**, and `1d` narrows the reason rather than removing it:
  the matcher is not the boundary and a handler's own session check is what holds — so once a
  **mutating** Route Handler exists, still assume the preview database is writable by anyone who can
  sign in to the preview's Clerk instance. ⚠️ That is now a **development** Clerk instance with
  shared OAuth credentials, not a shared code — a different exposure, not a smaller one to assume.
- The preview Neon project has **no IP allowlist** on the free tier: the connection string is full
  DDL access, and it now lives in two places (the Vercel Preview scope and an Actions secret).
- **Therefore the preview estate must hold nothing you would mind being public.** That is the whole
  reason a Neon branch of production was never an option.

---

## Manually re-seed / re-apply prod (`workflow_dispatch`)

**When:** you need the prod migrate+seed to run out-of-band (e.g. a catch-up before the change merges,
or after creating the `PROD_DATABASE_URL_UNPOOLED` secret). Since `migrate.yml` now runs on **every** push to
`main`, this is rarely needed — merging is usually enough.

**Steps:** GitHub → **Actions** → **"Migrate + seed (production)"** → **Run workflow** → branch `main`
→ Run. Since OPS-1 the job is guarded with `if: github.ref == 'refs/heads/main'`, so a dispatch from
any other branch is a no-op rather than applying that branch's unmerged migrations to production —
the instruction to pick `main` is now enforced, not just written down. To refresh the **preview**
database from a branch, run `db:migrate` locally against the preview string (OPS-1 step 3), and
**reset it from `main` once you are done** ("Standing: reset the preview database"): drizzle applies
a migration only when its journal `when` is newer than the newest one the database records, so a
migration from `main` with an older `when` that merges later is otherwise skipped on the preview with
no error, and a branch migration regenerated before it merges applies a second time. Dispatch
**"Migrate + seed (preview database)"** only from `main` (it holds no production credential, and a
dispatch from a branch has the same skip problem). Check the "Apply migrations + idempotent seed" step is green (since `OPS-2` PR 1 a missing
`PROD_DATABASE_URL_UNPOOLED` fails it rather than skipping) and printed `✓ seed complete (reference
data only)`. ⚠️ **Never "Re-run jobs" on an old run**, and hand-run a seed only from a freshly fetched
`origin/main`: older seed code wrote households and athletes.

**A seed that timed out** (`canceling statement due to lock timeout`, or `statement timeout`, in the
"Apply migrations + idempotent seed" step, since `OPS-2` PR 1 set both): the migration step before it
had already committed, so the migrations **are** applied; only the seed must run again. Dispatch the
workflow from `main` once nothing is holding the lock. Its statements are idempotent, so a partly
written reference table is completed, not duplicated.

**Safety:** `db:migrate` is a no-op when nothing is pending, and production's `db:seed` writes
reference data only (`OPS-2` PR 1), idempotently, so it never refuses on a household. The fixture
seed (`SEED_FIXTURES=1`, local and preview only) still refuses to seed into a household it does not
own (`AUTH-1` 1c-4).

---

<!-- Placeholder runbooks — fill in when first needed. Keep titles even before the body exists so we
     have a known home for each procedure. -->

## A household or athlete with a seed id (`OPS-2`)

**Since `OPS-2` PR 1 production's `db:seed` writes reference data only:** no household, no athlete, no
program (`packages/db/src/seed.ts` → `seedReference`; the rest is `seedFixtures`, written only with
`SEED_FIXTURES`, which `migrate.yml` never sets). So the current seed can neither re-create a deleted
household nor refuse on one. **Older seed code still can**, through "Re-run jobs" on an old
`migrate.yml` run or a hand-run from a stale checkout, so one rule still holds:

🔴 **A household or athlete whose `public_id` is in `SEED_PUBLIC_IDS`** (`packages/shared/src/seed-ids.ts`)
**is never removed by "Delete a household" or "Erase one athlete".** The seeded household is removed,
with everything in it, by `CAT-3`'s fresh start (`docs/specs/cat-3-movement-library.md` → "The fresh
start, in order", step 3). A seed-id row it does not reach is removed only after `SEC-6`'s re-key gives
it an ordinary id. A household or athlete created in the app is unaffected.

**The check: run it immediately before the fresh start's step 3, before `PRIV-3` RC's production
`--apply`, and before deleting a re-keyed seed row**, with merges frozen until that step commits. It is
also what "`OPS-2` PR 1 is deployed" means:

```bash
git fetch origin
MAIN=$(git rev-parse origin/main)
# 1. Production's seed ran the current main, successfully, and nothing is queued or running —
#    including a re-run of an OLD run, which keeps its old creation time.
gh run list --workflow migrate.yml --branch main -L 5 --json databaseId,headSha,status,conclusion,updatedAt
#    → the newest row: headSha == $MAIN, status completed, conclusion success.
# A finished re-run of an OLD run sorts by its old creation time, so scan the whole re-run window
# (GitHub allows re-runs for 30 days), not the newest rows:
gh run list --workflow migrate.yml --created ">=$(date -u -v-31d +%F 2>/dev/null || date -u -d '31 days ago' +%F)" \
  -L 1000 --json databaseId,attempt,updatedAt -q '[.[] | select(.attempt > 1)]'
#    → no entry whose updatedAt is later than the newest green run's.
# 0. The control itself: the old secret is gone (needs the maintainer's token).
gh secret list --app actions --json name -q '.[].name' | grep -x DATABASE_URL_UNPOOLED   # → no output
for st in in_progress queued waiting pending requested; do
  gh run list --workflow migrate.yml --status "$st" --json databaseId,headSha   # → [] each time
done
gh run view <databaseId> --log | grep -F '✓ seed complete (reference data only)'
# 2. db:verify (which carries OPS-2's proofs) passed on that same commit.
gh run list --workflow ci.yml --commit "$MAIN" --json conclusion,status
```

**The rules that go with it:**

- **Never "Re-run jobs" on an old `migrate.yml` run.** Since `OPS-2` PR 1 the production string is the
  `PROD_DATABASE_URL_UNPOOLED` secret, and once the old `DATABASE_URL_UNPOOLED` is deleted an old run
  finds it empty and exits 0 with a warning, writing nothing ("Rotate or rename the production
  database secret", below). Until it is deleted, the rule is only written down. The cut-off is two
  commits: `OPS-2` PR 1 (no household or athlete) and `CAT-3` A2 (no legacy movements).
  `workflow_dispatch` is safe: it runs `main`.
- **Hand-run a seed only from a freshly fetched `origin/main`** ("Manually re-seed", above). The one
  exception is `CAT-3` A2-ii's pre-merge rehearsal: the PR's head, on a Neon **child branch** of
  production that is deleted afterwards, never on production or its restore branch
  ([plan](./plans/cat-3-a2-ii-seed-switch.md), "Risks, the rehearsal, and rollback").
- Production's `migrate.yml` runs are **never deleted**: they are the record of which DDL reached
  production and when.
- **From the fresh start's step 3 on, `OPS-2` PR 1 is fixed forward only**: a revert would re-create
  the seeded household on the next push.

---

## "Sign-in is broken in dev or preview" — tell the four causes apart

A **reusable diagnostic**, not the story of one evening: each command below distinguishes two causes,
and production can be fine while both of the others are broken, which is exactly what makes this
confusing. Run them in order; stop at the first that explains what you see.

**1. Is the thing on `localhost:3000` even mat-plan?**

```bash
curl -s localhost:3000/ | grep -o '<title>[^<]*</title>'
```

`<title>mat-plan…` → it is ours. Anything else — `Create Next App`, another project — and **every
mat-plan route will 404**, which reads exactly like "auth is broken" because `/sign-in` is one of
them. `apps/web/scripts/dev-local.ts` spawns `next dev` with **no explicit port**, so when 3000 is
taken Next silently moves to **3001** and prints it; a browser tab left on 3000 is then showing a
different app. Check the port `pnpm dev` actually printed, or free 3000:

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN     # who has it
curl -s localhost:3001/ | grep -o '<title>[^<]*</title>'
```

**2. Is Clerk configured at all in the environment you are looking at?**

The page says **"Signing in with Google isn't switched on yet."** ⇒ `clerkIsConfigured()` is false
⇒ one or both of `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` is missing from **that
environment's** scope. Both keys are `.optional()` in `lib/env.ts` **by design** (`lib/clerk.ts`
explains why), so a missing key is a dark page, never a boot failure — which is safe and silent.

```bash
# dev: presence only, never print the value
grep -c '^NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=' apps/web/.env.local
grep -c '^CLERK_SECRET_KEY=' apps/web/.env.local
```

For **Preview**, the keys live in Vercel's Preview scope, which `OPS-1` deliberately separated from
Production — so setting production keys does **not** give previews any. ⚠️ `pnpm preview:check`
audits Preview for _production credentials leaking in_; it says nothing about Clerk keys being
_absent_, so a dark preview passes it.

**3. If Preview has keys, are they the TEST ones?**

A Clerk **production** instance is domain-locked to the domain configured for it (`clerk.mat-plan.dev`).
A preview is served from `*.vercel.app`, so production keys there cannot work no matter how they are
set. Previews need the **development** instance (`pk_test_…` / `sk_test_…`), which is reachable from
any origin. Check which instance a key points at without revealing it — the publishable key is public
by design and encodes its own Frontend API host:

```bash
# prints only the host, not the key
grep '^NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=' apps/web/.env.local | cut -d= -f2- \
  | sed 's/^pk_[a-z]*_//' | tr -d '"' | base64 -d | tr -d '$'
```

`…clerk.accounts.dev` = development instance. `clerk.<your-domain>` = production instance.

**4. Is the instance itself alive and carrying Google?**

```bash
curl -s "https://<that-host>/v1/environment?__clerk_api_version=2025-04-10&_clerk_js_version=5" \
  | head -c 200
```

`"identification_strategies":["oauth_google"]` ⇒ the instance is up and Google is on, so the fault is
in **our** wiring (step 1–3), not Clerk's.

⚠️ **A preview URL that returns `<title>Login – Vercel</title>` is Vercel Deployment Protection**, not
our app and not Clerk — an anonymous fetch cannot get past it, so curl-based checks of a preview test
nothing until you are signed in to Vercel in that browser.

## Check the recent sign-in claim (JOIN-1)

`hasRecentSignIn()` (`apps/web/lib/dal/session.ts`) lets a sensitive act go ahead only when the
session token says a sign-in finished in the last 10 minutes. Clerk writes that age into the token
(`fva`) and calls the option a public beta. Run this again:

- before the first screen that uses the check ships, and after a Clerk package update;
- before offering a new sign-in method **or a second factor** (an authenticator app, backup codes, a
  passkey). Then also try to add one from a session older than 10 minutes: **Clerk must refuse**. If
  it does not, an old session can add its own factor and count as recent, so don't offer it;
- when someone who has just signed in is told to sign in again.

**Where:** `pnpm dev` in a checkout whose `apps/web/.env.local` holds the **development** keys (the
section above says how to tell), signed in with Google, in the browser console. It prints two ages in
minutes, first factor then second, where `-1` means never used. It prints no address and no id.

```js
JSON.parse(
  atob(
    (await Clerk.session.getToken({ skipCache: true }))
      .split('.')[1]
      .replace(/-/g, '+')
      .replace(/_/g, '/'),
  ),
).fva;
```

| When                                      | Expected                                       | If not                                                                                                                                                                                                                                                                               |
| ----------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Just after signing out and in with Google | `[0, -1]`, or `[1, -1]` if a minute has passed | A missing claim, `[-1, -1]`, or a first age of 10 or more: the check refuses people who just signed in. Any other pair: find out why before relying on the check. Fix it first; until then, a deletion request comes by the email route in the [privacy notice](./privacy/notice.md) |
| 11 minutes later, without signing in      | `[11, -1]`, or higher                          | The age is refreshed by something other than a sign-in. Stop using the check                                                                                                                                                                                                         |

**Answers so far (2026-12-23).**

- **The two ages, on development** _(maintainer)_: `[0, -1]` just after a Google sign-in, and `[11, -1]`
  11 minutes later without another.
- **Sign-in methods, both instances:** Google only, with no email code, phone code, password or passkey,
  and no second factor offered (read from each instance's public `/v1/environment`).
- **What an old session can do, on development** _(maintainer)_: Clerk offers it no way to verify again
  in place, and refuses to add an email address or a passkey. The refusals come from the instance's
  settings, not the session's age, so they hold only while both stay off.

Record the ages and the date, never a token or an id. The rest of the plan's questions concern the
screens that will use the check ([plan](./plans/beta1-join.md) J5).

## The fresh start (`CAT-3` R2) — ONE TIME

> 🔴 **One time.** This section runs once, on the maintainer's go (spec R5: _"the fresh start runs
> only on the maintainer's go, recorded with its date"_), and the spec's post-R2 cleanup removes it
> afterwards so it never becomes a permanent list of dated steps. The plan is
> [priv-3-fresh-start-prep.md](./plans/priv-3-fresh-start-prep.md); the order is the spec's
> ([cat-3-movement-library.md](./specs/cat-3-movement-library.md) → "The fresh start, in order").

**Preconditions** (the spec's list, every one checked before step 0): FAM-1 step 15, P11 and B3 in
production; `OPS-2` PR 1 deployed (§ "A household or athlete with a seed id", the check); A2 deployed;
`PRIV-3` 2a, RC and R0 merged; a launch-sized catalog on `main`; the maintainer's go, with its date.

**How every production command here is run:**

- **In the operator's own terminal, never in an agent session**, so no credential or count reaches a
  transcript.
- **The production direct string is read once and never typed into a command line.** History is the
  leak (§ "Rotate a secret"):

  Run the `read` line below, then paste the production DIRECT (unpooled) string and press Enter; it
  does not echo. No
  comment goes on the line: interactive zsh does not treat `#` as one, and an apostrophe in it opens
  a quote that echoes whatever is pasted next.

  ```bash
  read -rs PROD_DB
  ```

  Each command passes it inline as `DATABASE_URL_UNPOOLED="$PROD_DB"`, and step 8 ends with
  `unset PROD_DB`.

- **The output stays on the terminal.** Never paste it into a PR, an issue or the corrections
  **Applied** table: the counts describe one family.

### Step 0 — before anything is frozen

1. **Only the seeded household exists.** Run step 3's dry run (below). It must print
   `households not in SEED_PUBLIC_IDS: live 0, hidden 0`. Anything else stops the fresh start: no tool
   here removes another household.
2. **The household's data, offered first** (K15): each athlete's in-app export is taken, **and** the
   full copy is offered (the in-app export leaves out hidden rows; § "Delete a household", step 1).
   Either is taken, or the go records that it was declined. ⚠️ **A full copy is produced before step
   5, and names its movements**: each `movement_id` on `entries` and `prescriptions` is replaced by
   the movement's name and slug, or the copy carries those `movements` rows. After step 5 the legacy
   ids name nothing, here or anywhere. Once it is delivered, delete your local copy and record the
   date in the ledger.
3. **The dry run's membership line** (`household_members: live L, hidden H`): an account whose only
   membership is hidden is decided at the go and recorded in the ledger (step 3 deletes that row, and
   step 7 binds only the accounts it is given).
4. **The close-out notice PR** is open as a draft (plan D5).

### Step 1 — freeze merges

Tell the lanes. The newest `migrate.yml` run on `main` is green on `main`'s head, with nothing queued
or running (§ "A household or athlete with a seed id", the check's step 1).

_Second run:_ nothing to repeat.

### Step 2 — cut the restore branch

§ "Cut a Neon RESTORE branch". Write the ledger entry for this erasure (§ "The deletion ledger": the
household grain, the seeded household's `public_id`, **no Clerk ids**, the go as the verifying
channel, the export outcome, and the branch's name and expiry).

_Second run:_ keep the same branch; do not cut a second one.

### Step 3 — erase the seeded household (R0)

```bash
DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct erase-seeded-household-2026-11-19
#   → per-table counts, "total: N row(s)", any pre-flight that will refuse, the memberships line,
#     the other-households line, then "T table(s), N row(s) would be erased …".
EXPECT_ERASED_ROWS=N DATABASE_URL_UNPOOLED="$PROD_DB" \
  pnpm --filter @mat-plan/db db:correct erase-seeded-household-2026-11-19 --apply
#   → "✓ erased T table(s), N row(s)." and "Do NOT delete the Clerk users step 7 binds".
```

`N` is the dry run's total, typed back. **Do not delete any Clerk user** that step 7 binds (K15).

**If `--apply` refuses, nothing was erased** (one transaction). **If it fails without a refusal**
(a dropped connection, a timeout, a failure at `COMMIT`), the outcome is unknown until a dry run
shows it: the runner says "nothing committed, unless it failed at COMMIT". Re-run the dry run; "not
here" means it committed. Then:

- **A total mismatch** (`… but EXPECT_ERASED_ROWS is …`): someone logged between the dry run and
  `--apply`. Re-run the dry run, then `--apply` with the new total.
- **`40P01` (deadlock) or `55P03` (lock timeout)** in `failed (nothing committed, unless it failed at COMMIT: …): <code> …`: the app
  was writing to the household at that moment (the core locks the parents in a fixed order, and a log
  write can take them in the other). Wait a minute, re-run the dry run, then `--apply` with its total.
  Repeated, ask the household to stop logging for a few minutes.
- **A pre-flight** (`pre-flight (x) found …`): another household depends on these rows. Stop: no tool
  here resolves it.

_Second run:_ the dry run prints `the seeded household is not here; nothing to erase`, and `--apply`
refuses. That is the success state.

### Step 4 — check that no household exists

Re-run step 3's **dry run**. It must print `the seeded household is not here` **and**
`households not in SEED_PUBLIC_IDS: live 0, hidden 0`. A household found here stops the fresh start.

### Step 5 — delete the old global movements (R1)

```bash
DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct delete-legacy-movements-2026-11-20
EXPECT_LEGACY_MOVEMENTS=M EXPECT_LEGACY_EQUIPMENT=E EXPECT_LEGACY_MUSCLES=U DATABASE_URL_UNPOOLED="$PROD_DB" \
  pnpm --filter @mat-plan/db db:correct delete-legacy-movements-2026-11-20 --apply
```

It removes only global movements that are **not** catalog rows (`movementIsCatalog()`), or that carry
a legacy seed `public_id`, never by slug, with their equipment and muscle rows. Catalog rows A2 has
already seeded stay. The dry run always exits 0 and prints every count: the three to delete, the
references from each table that points at `movements` (read from the catalog, hidden rows included),
and a `would refuse --apply: …` line when `--apply` would refuse. `--apply` refuses while any reference
is non-zero, on a foreign key into `movements` it cannot count or that does not abort a delete (but for the one from a kept copy of a day,
`KEPT_DAY_KEY`, whose rows it counts), and when `M`, `E` or `U` differs from what it finds under its lock: each rolls back and deletes nothing.
**First read the report's "NOT curated" count** (`movements-ownership-2026-10-11`, the `global rows:`
line): those rows go too when nothing references them, and one may hold a name a household typed
before `TEN-2b` (`data-inventory.md` §5). The three numbers are a restatement of the current counts,
not a binding to one dry run: copy them from the dry run just before `--apply`. `--apply` reads
`DATABASE_URL_UNPOOLED` only and refuses when it is unset.

_Second run:_ `No legacy movements here; nothing to do.`

### Step 6 — seed the catalog

Dispatch `migrate.yml` on `main` (`workflow_dispatch`). Its migrate step has nothing to do; its seed
inserts every catalog row. **Its log must show zero entries skipped.** If it shows any, re-run step 5,
then step 6.

### Step 7 — create the household for the adult accounts (RC)

Follow [RC's "What R1 must carry"](./plans/priv-3-rc-create-household.md) (the ids from the
**production** Clerk dashboard, read at this step, through `read -rs`, the account count said aloud
before the dry run), then `create-household-2026-11-17`'s dry run and `--apply`.

### Step 8 — the report, then unfreeze

`movements-ownership-2026-10-11` (R4): every `R4 (1)` to `R4 (4)` line reads 0, and so does the line
"global rows with a modality but no CATALOG_MOVEMENTS slug" (A2-ii's). **A non-zero on any of them is
a stop**: something wrote a row only the seed should (A2-ii's line is printed once #770 has merged;
#710 merges after it), so investigate at the console before going on;
step 5 does not delete those rows (lane P, 2026-11-20). Then `unset PROD_DB`, unfreeze merges, and
merge the close-out notice PR. **If the run stopped after step 3**, the close-out's athlete and
household sentences still merge: they became true at step 3.

### Step 9 — the household rebuilds

The household signs in, adds its athletes and builds its program.

### Never after step 7

**Production is never restored to any point before step 3** once step 7 has run — not from the step-2
branch, not by point-in-time restore. If it ever is, steps 3 to 8 run again. Never attach compute to
the step-2 branch during steps 3 to 8: it has production's name and rows, so only the erasure's pinned
host (CX2) tells them apart.

**Never restore an extract taken before the fresh start**, into any database after it: the global
movements its rows name are gone (step 5), and the erased household's ledger entry, the only record of
what was removed, expires with its branch.

## Rotate a secret (Clerk key / Neon password / GitHub Actions secret)

_Still a TODO as a general procedure._ **Two cases are written up.** ⚠️ The access-gate code was the
original worked example and is gone — `AUTH-1` 1d deleted the variable — so what replaced it is a
rotation that has actually been performed rather than one written from imagination.

**`CLERK_SECRET_KEY` — performed 2026-11-04, and it fixed a live production outage.**

1. Clerk dashboard → API keys → regenerate the **secret** key for the **production** instance.
2. Set it in Vercel's **Production** scope, alongside `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — both, even
   if only one changed, so the pair cannot drift.
3. **Redeploy.** The key is read at runtime, but `lib/env.ts` validates at import, so a deploy is what
   proves the new value is actually present.
4. Sign in. ⚠️ **The symptom this fixed is worth knowing, because its cause was invisible:** sign-in
   looped — `/sign-in` → a flash of the app → back to `/sign-in` — and the browser console carried
   `clerkReason: "unexpected-error"` while a valid-looking `__session` JWT was being issued. The key
   had the right FORMAT (`sk_live_…`) and was still wrong, so "check it starts with `sk_live_`" does
   not distinguish the two. **Regenerating is the diagnostic**: if a correctly-shaped live key
   produces `unexpected-error`, replace it rather than inspecting it further.

**The Neon role password + Actions secret — OPS-1 step 7**, propagating to the Vercel Production scope
and the `PROD_DATABASE_URL_UNPOOLED` Actions secret (never re-create the old `DATABASE_URL_UNPOOLED`: see
"Rotate or rename the production database secret" below): see
[OPS-1 step 7](#7-purge-the-historical-previews-and-rotate-what-they-hold-️) above.

### Rotate or rename the production database secret (`OPS-2` PR 1)

`migrate.yml` reads production's direct string from **`PROD_DATABASE_URL_UNPOOLED`** since `OPS-2` PR 1
(the maintainer's decision, 2026-11-18). The old name, `DATABASE_URL_UNPOOLED`, is deleted once the new
one is proved, so a re-run of an old `migrate.yml` run finds it empty and writes nothing. The steps,
in order:

1. **Before the PR merges:** Neon → the **mat-plan** production project → **Connection details** → the
   **direct** (not `-pooler`) string for the production database, `sslmode=require`. GitHub → repo →
   **Settings → Environments → Production → Add environment secret** (done 2026-11-18): name
   `PROD_DATABASE_URL_UNPOOLED`, value that string. `migrate.yml` declares `environment: Production`.
   🔴 **The environment's deployment-branch policy must be "Selected branches: `main`"** (Settings →
   Environments → Production → Deployment branches) **before the merge**: without it, any branch's
   workflow that declares the environment could read the secret. (GitHub cannot show the old secret's value, so copy
   it from Neon, not from GitHub.) **Check the host before saving:** it must be Vercel Production's
   `DATABASE_URL` host with `-pooler` removed (the same endpoint id), not a restore branch's and not the
   pooled one. Leave `DATABASE_URL_UNPOOLED` in place for now.
2. **Merge the PR.** Watch its `migrate.yml` run (`gh run list --workflow migrate.yml --branch main -L
1`): green, `✓ migrations applied`, and `✓ seed complete (reference data only)` in the log. If it is
   red with `PROD_DATABASE_URL_UNPOOLED is not set`, step 1 was missed: add the secret, then dispatch
   the workflow from `main`.
3. **Then delete `DATABASE_URL_UNPOOLED`** (Settings → Secrets → Actions → the secret → Remove). Nothing
   else reads it (`git grep 'secrets.DATABASE_URL_UNPOOLED'` finds nothing).
4. **Verify:** the secret list holds `PROD_DATABASE_URL_UNPOOLED` and `PREVIEW_DATABASE_URL_UNPOOLED` and
   no other database secret. Dispatch "Migrate + seed (production)" from `main` once: green, the same
   two log lines. ⚠️ Do not test the old-run guard by re-running an old run.

To **rotate** the password later, change it in Neon and update `PROD_DATABASE_URL_UNPOOLED` (and Vercel's
Production scope, OPS-1 step 7); the name stays. 🔴 **Never create a secret named `DATABASE_URL_UNPOOLED`
again**: with it present, every old `migrate.yml` run can be re-run against production with seed code
that wrote households.

Generalise from these when the next rotation comes up, and carry the one durable lesson with you:
**rotation is not retroactive.** A credential that was ever injected into a Vercel build stays in that
build, so the deployments built before a rotation have to be purged, not merely superseded.

### `CLAUDE_CODE_OAUTH_TOKEN` (the `@claude review` workflow, DX-1)

**Dormant by choice since 2026-09-30:** the secret is unset because reviews run locally (the
`review-pr` skill). An `@claude review` comment gets the "claude-review is dormant" notice: the
workflow's `gate` job sees no secret, so the `review` job (checkout, action, CLI installer) never
starts. To activate, follow the steps below, then run the DX-1 plan's tests 3–5 before relying on it. While
dormant, a `claude-code-action` bump doesn't need step 6's re-read; activation does.

1. On a machine logged in to a Claude Pro/Max account: `claude setup-token`, and copy the token.
2. GitHub → Settings → Secrets and variables → Actions → **New repository secret**
   `CLAUDE_CODE_OAUTH_TOKEN` (or update it). Nothing else reads it; no redeploy.
3. Check: comment `@claude review` on a PR **you** opened. Until the DX-1 injection smoke (plan,
   test 4) has passed, don't `@claude review` a PR from someone else. Within ~20 minutes there is one comment, a
   review, or a notice with a run URL. The "dormant" notice here means the secret is not seen: check
   its name in step 2.
4. **Expired or revoked token:** the review job fails at the action step and the PR gets
   "claude-review failed or ran out of budget" with the run URL. Rotate with steps 1–2.
5. **If a review was ever "withheld"** (a secret pattern matched), treat the token as leaked: revoke it
   (claude.ai → settings) and rotate. Don't re-run a claude-review job with debug logging on: its
   tool output lands in a public log.
6. **A `claude-code-action` bump** (Dependabot opens it alone; it is excluded from the actions group):
   the action's SHA also fixes the CLI version (`src/entrypoints/run.ts`), the read-block semantics,
   `restore-config.ts`, the step skipped by `classify_inline_comments`, `git-config.ts`, and whether
   the CLI updates itself at run time (SECURITY.md's `curl | bash` residual depends on it). Re-read
   those at the new SHA against the DX-1 plan's threat model, then re-run the injection smoke (plan,
   test 4) before merging. A green CI says nothing about any of this.
7. **"failed or ran out of budget" right after a `.claude/settings.json` change** is the settings pin,
   not the budget: the prefetch refuses until `SETTINGS_SHA256` in `review-prefetch.sh` is updated.
   Re-read the threat model, then update the hash (the script's comment has the command).

## A cross-household scope miss (the TEN-1 alert)

**What fired.** A Sentry event `profile scope miss: cross_household`, or since FAM-1 the same
message for a `program`, a `workout`, a `prescription` or, since `MOV-1`, a `movement` (the table
below). The server was asked for
a `public_id` that **exists**, but not in the household the request resolved to. The caller got
a 404 (page / export handler) or the shared `No profile found…` envelope (a Server Action) — ADR 0006
→ "What a wrong-household request returns". Nothing leaked; this is the signal that the refusal
happened.

**Five kinds of id**: four since FAM-1 (contract change C11; the maintainer's decision, 2026-11-16),
and a movement's since `MOV-1`. The same event is raised for each under its own message, so each kind
is its own Sentry issue:

| Message                                    | The id that was asked for                          | `scope_kind`   | `scope_action`         |
| ------------------------------------------ | -------------------------------------------------- | -------------- | ---------------------- |
| `profile scope miss: cross_household`      | an athlete's                                       | `profile`      | `resolve_profile`      |
| `program scope miss: cross_household`      | a program's (the program builder)                  | `program`      | `resolve_program`      |
| `workout scope miss: cross_household`      | a workout's (the program builder, or a ✓ on a day) | `workout`      | `resolve_workout`      |
| `prescription scope miss: cross_household` | one item of a workout's (a ✓ or a Change on a day) | `prescription` | `resolve_prescription` |
| `movement scope miss: cross_household`     | an exercise's, on the rename screen                | `movement`     | `resolve_movement`     |

All five carry the tag `scope_outcome: cross_household`. The program builder's pages and actions and
the day page's row actions call it since FAM-1 steps 7a and 12b, and the rename screen's action
since `MOV-1`; on a day, a ✓ reports a workout or
a prescription id, at most one event per refused ✓.

For every kind but a profile, `cross_household` means exactly **"a live row with this id exists in a
household that is not the caller's"**. The caller's own id that the page does not serve (an older
seeded program, an item asked for an athlete who is not on its program, or a library movement) is reported as
`unknown_resource`, at `info`, and is not a probe.

**Why the event exists at all.** The scoped predicate (`public_id ∧ deleted_at IS NULL ∧
household_id = scope`) returns "no row" for both _"unknown id"_ and _"exists elsewhere"_, so the
server cannot tell them apart — which made the threat model's #1 risk the one event that produced no
signal. On a miss only, `apps/web/lib/dal/household.ts` → `reportScopeMiss` re-resolves without the
household conjunct and emits one structured event.

**The alert** (Sentry → Monitors → Alerts, where Sentry now keeps them; created 2026-11-17 UTC):

| Field    | Value                                                                                |
| -------- | ------------------------------------------------------------------------------------ |
| Name     | "Scope miss: cross-household probe (any kind)" (alert `6358619`), project `mat-plan` |
| Triggers | a new issue is created · an issue escalates · a resolved issue regresses             |
| Filter   | the event's `message` contains `scope miss: cross_household` (all five kinds)        |
| Action   | notify the issue's suggested assignees, else the recently active members             |
| Throttle | none: it notifies on every trigger                                                   |

🔴 **There was no such alert before 2026-11-17 (UTC).** This section described one from `TEN-1` on,
with a threshold of "more than 3 events in 1 hour". Sentry held only its default alert for
high-priority issues, and a scope miss is a `warning`, so **nothing ever notified anyone**. The
alert above was created that day by the maintainer's session, not edited from an older one. A
`cross_household` event raised before then was recorded and not alerted on: to know whether one
happened, open the issue and read its events; an empty inbox says nothing. **If such an issue
already exists and is unresolved, resolve it now**: it is not new, so a further event on it would
not notify unless Sentry calls it an escalation; resolved, the next event regresses it and does.

⚠️ **It fires per ISSUE, not per event, and has no hourly threshold.** Sentry groups events by
message and the code sets no fingerprint, so each kind's message should be its own issue; check
under Issues, since the grouping is Sentry's. The first `cross_household` event of a kind creates
the issue and notifies. A later event on that issue notifies only if Sentry marks the issue as
escalating, or if the issue had been resolved and so regresses. Two things follow:

- **Resolve the issue when triage is done.** An issue left unresolved is quiet for the next probe
  of that kind, unless Sentry calls it an escalation.
- **The count is yours to read.** Nothing counts "3 in an hour" for you: open the issue and look at
  its events and their `resource` values (Triage, below). Counting events, or the four kinds
  together, would take a metric alert on the tag `scope_outcome:cross_household`, which is not set
  up.

**What the event carries, and what it deliberately does not.** `actor` — **`clerk_session` since
`AUTH-1` 1c-3b**; it was `gate_session` while the gate was the only door, and it is a **constant
either way, never the user id**, because a requester id in a third-party store is the same
cross-tenant linkage the owning household id is forbidden for. Filter on the current value: an alert
triaged against the old one returns nothing. Plus `action`, `kind` (one of the four fixed words
above), `resource` (the `public_id` the caller already sent: a profile's, a program's, a workout's
or a prescription's) and `outcome`. **No name, no logged value, no `params:` tail** (SEC-3: drizzle's
`DrizzleQueryError` message embeds query parameters and has shipped a kid's bodyweight to Sentry
once) and **not the owning household's id** — a requester→owner mapping in a third-party store would
be a cross-tenant linkage over minors' health data.

**Triage.**

1. **One event, one `resource`** → almost certainly a stale bookmark or a shared link. No action.
2. **Many events, many distinct `resource` values** → id probing. UUIDv7 public ids are not
   enumerable, so this means ids leaked (a screenshot, a log, a shared link). Rotate the access-gate
   credential (§ "Rotate a secret" — the Clerk secret key since `AUTH-1` 1d) and re-check who has it.
3. **`scope_outcome` carries something other than `cross_household` or `unknown_resource`** → not an
   attack: the server could not resolve a household at all. 🔴 **Since `AUTH-1` 1c-4 the resolver
   reads the principal's membership, never a household count, so these mean per-PERSON things and
   the old "re-seed prod" answer is wrong for all of them.** `apps/web/lib/dal/household.ts` →
   `SCOPE_OUTCOME` is the source of the values:

   | `scope_outcome`  | What it means                                                                         | What to do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
   | ---------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
   | `no_membership`  | This signed-in account holds **no live `household_members` row**                      | **The common one.** An invited account that was never linked, the wrong Google account, or the maintainer before the claim correction. ⚠️ **The event cannot tell you WHICH account** — its payload is a fixed message and one tag, deliberately (ADR 0006 obligation 3), so events from different principals are byte-identical and group into one Sentry issue. The count tracks how many accounts are unresolved, not who. To find them, compare the live memberships against the Clerk dashboard: `SELECT household_id, role, created_at FROM household_members WHERE deleted_at IS NULL;` — one row per person who can get in, so an account the dashboard lists with no row here is in this state. Then run the claim correction for that account. Do NOT re-seed. For an invited adult, [A tester can't get in](#a-tester-cant-get-in-beta1-g1-o5) walks the causes in order. |
   | `schema_missing` | `household_members` is not there (`42P01`/`42703`)                                    | A deploy ahead of migration `0019`, or an un-migrated preview. Fix the migration state; the app is dark for **everyone**, not one person.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
   | `no_scope`       | A miss-path event: the request reached a scoped read with no scope at all             | The same two causes as above, seen one layer up. Triage by the resolver's own event, not this one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
   | `no_household`   | ⚠️ **Retired at 1c-4 — nothing can emit it.** An event carrying it is OLDER than 1c-4 | Read it as history. Do not reason about current behaviour from it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

4. **The app is down for ONE account with `household scope is ambiguous`** → 🔴 **this changed
   meaning at `AUTH-1` 1c-4, and the old remedy here destroyed data.** It used to mean "two or more
   live households exist", and said to soft-delete a household. It now means **one principal holds
   two or more live `household_members` rows**, which is per-account: that account gets `error.tsx`
   everywhere, everyone else is fine, and **two live households is the intended end state** once a
   family is invited. **Never soft-delete a household in response to this alert** — you would be
   deleting a real family. Find the duplicate MEMBERSHIP and soft-delete the one created in error:

   ```sql
   SELECT id, household_id, role, created_at
     FROM household_members
    WHERE deleted_at IS NULL
      AND clerk_user_id IN (
          SELECT clerk_user_id FROM household_members
           WHERE deleted_at IS NULL GROUP BY clerk_user_id HAVING count(*) > 1);
   ```

   ⚠️ **The projection deliberately omits `clerk_user_id`.** The remedy soft-deletes by `id`, and
   `household_id` + `created_at` are what you choose between, so triage never needs to print the id —
   and this section's output is the kind an operator pastes into a note. Same rule as § "The claim
   correction has been run with `--apply`": a Clerk user id is a stable third-party account
   identifier for a named adult (`docs/privacy/data-inventory.md` § 1a) and this repo is public.

## An owner-only athlete action was refused (the PROF-1 b alert)

**What fired.** A Sentry event `athlete authority refused`, tagged
`authority_outcome: owner_only`. A signed-in member of a household asked to **archive** an athlete, or
(since 2026-11-19) to **download an athlete's export**, or (since `GROUP-1`) to **rename the group**, in **their own** household, and the server refused because they are not the owner. The message says "athlete" for a rename too: the alert filters on those words, and the `authority_action` tag tells them apart.

🔴 **This is not a cross-household event, and that is why it has its own alert.** The scope-miss
alert above covers an id reached from the wrong household. This one is _inside_ the caller's own
household, so every tenancy predicate matched and `reportScopeMiss` is silent by design.

**The alert** (Sentry → Monitors → Alerts; created 2026-11-17 UTC):

| Field    | Value                                                                              |
| -------- | ---------------------------------------------------------------------------------- |
| Name     | "Owner-only athlete action refused (PROF-1)" (alert `6358648`), project `mat-plan` |
| Triggers | a new issue is created · an issue escalates · a resolved issue regresses           |
| Filter   | the event's `message` contains `athlete authority refused`                         |
| Action   | notify the issue's suggested assignees, else the recently active members           |
| Throttle | none: it notifies on every trigger                                                 |

The event's tags are `authority_outcome: owner_only` and `authority_action: archive_profile`, `export_profile` or `rename_household`; the
alert filters on the message, not on them.

🔴 **There was no such alert before 2026-11-17 (UTC)**, for the reason the scope-miss section above
gives: Sentry held only its default alert for high-priority issues, and this event is a `warning`.
It was created that day by the maintainer's session. A refusal before then was recorded and not
alerted on. **If the issue already exists and is unresolved, resolve it now**, so that the next
refusal regresses it and notifies.

⚠️ **It fires per ISSUE, not per event.** Every refusal carries the same message, so they should
be one issue (Sentry groups by message; check under Issues): the first creates it and notifies, and
a later one notifies only if Sentry calls the issue escalating or the issue had been resolved.
**Resolve the issue when triage is done**, or the next refusal is quiet.

⚠️ **How many events to expect.** The app reports this event at most once per account **per act** (archive, export, rename the group) per
server instance, and not at all once the per-principal bound it shares with the unresolved-scope events
fills (100 keys, held in memory; it emits `report_cap_reached` first). A caller with no user id
shares one key. And the event carries no account id. So several events mean several accounts or
several instances, and Sentry cannot tell which: read the count as "this happened more than once",
never as "one account tried N times".

**What makes it interesting rather than noise:** the UI renders **no Archive control and no export control for a
member**, so this path cannot be reached by using the app. Reaching it takes a crafted POST (archive)
or a typed export URL. One event is
plausible as a stale tab (a member whose role changed mid-session, once `INVITE-1` can change roles);
repeated events are someone probing an owner-only control (from how many accounts, the events cannot say).

⚠️ **The event deliberately carries no athlete name, no athlete id, no household id and no Clerk
id** — the same constraints as `ScopeMissEvent`, for the same reasons (minors' data; a public repo;
cross-tenant linkage in a third party's store). So triage cannot answer "who" or "which athlete"
from Sentry, by design. If you need to, the answer is in Postgres:

```sql
-- Which accounts are MEMBERS rather than owners, and so would get this refusal.
SELECT household_id, role, created_at
  FROM household_members
 WHERE deleted_at IS NULL AND role <> 'owner'
 ORDER BY created_at DESC;
```

**Remedies, in order of likelihood:**

1. **It is the expected refusal** — a member tried, the server said no, the data is untouched. The
   refusal IS the system working. Nothing to do.
2. **The member should be an owner.** There is no in-app role change until `INVITE-1`; today that is
   a data correction, and it is a **privileged** one — promoting an account to owner grants archive
   over every athlete in the household. Treat it as such.
3. **Repeated events with no plausible explanation** → treat as probing. The data is safe
   (the predicate matched 0 rows), so this is an investigation, not an incident.

   ⚠️ It should be unreachable: `uq_household_members_clerk_user` is partial-unique on
   `clerk_user_id` alone, so the second row cannot be inserted. If this alert fires, that constraint
   is missing or was dropped — check it before treating the rows. Do **not** "fix" the resolver by
   reading `rows[0]`: picking one is the silent cross-wire the throw exists to prevent, and a state-C
   fallback to "the one live household" would reinstate exactly the widening 1c-4 removed.

⚠️ **Rate limiting is not wired for this.** `apps/web/lib/rate-limit.ts` deliberately does not limit
the mutating actions; AUTH-1 re-keys the limiter from IP to user id and is where probing gets
throttled. Until then this alert is the consumer.

## Cut a Neon RESTORE branch before a destructive/backfill migration (rollback prep)

Before a destructive step (a backfill, a household deletion, the fresh start): in the Neon console,
**production project → Branches → New branch**, from the default branch at **now**, with **no compute
attached**. Readable by the project's members only. Where it is recorded depends on what it precedes,
and it is **never in git**:

- **An erasure** (a household, an athlete, a program, a workout or an item, or the fresh start): its
  name and the expiry its procedure sets go in that erasure's ledger entry (7 days after the apply for
  a household or an athlete; 3 for a program, workout or item; the one-time fresh start's as its
  procedure set).
- **Anything that is not an erasure** (a migration, such as chunk 1's M1
  ([plan](./plans/beta1-g1-chunk-1-migrations.md) → "Maintainer steps"), or a test branch cut for
  one, such as M2's; a backfill or retype run as a correction; a seed change): two comments on the
  PR that ships it, in these words (`test branch` for a test branch) and with
  **dates only**, never a time, the branch's name, host or id, nor a console screenshot:
  - when it is cut: `restore branch cut <date>; to be deleted by <date + 7 days>`;
  - when it is deleted: `restore branch deleted <date>`.

  This is the shape of a rehearsal branch's record ([plan](./plans/td-neon-branch-rehearsal.md) →
  "Half 2" → "The branch"), without its time. It **never goes in the deletion ledger**: each entry
  there names one deletion target, and its reader refuses an entry without one
  (`packages/db/scripts/restore/ledger.ts`), so such a branch there would make the next household
  restore refuse. Its expiry is **7 days after it was cut**, whether or not the change has applied by
  then (the cap below), and it is deleted before the cut's time of day on the delete-by date (read
  from the console). If the merge slips past that, delete it, post its second comment, and cut a
  new one with its own pair. The deleted comment is owed even after the PR has merged, so before
  cutting any new restore branch, check that no earlier cut comment is past its delete-by date
  without its deleted comment. Set Neon's own branch expiry to the delete-by date if the console
  offers it (⚠️ unverified; OPS-3 open unknown (c)). The cut's time is read from the Neon console while the branch exists, never posted: a restore
  from it treats every ledger entry dated on or after the cut's date as after the cut, which is
  stricter than § "Recover prod after a bad migration" ("after the cut"), because a date alone
  cannot order a same-day entry.

- **Never attach compute to it while the destructive step's sitting is open**: it holds the same
  database name and rows as production, so it passes every gate a correction has, except the erasure
  scripts' pinned host (CX2), which refuses it on `--apply` and on the account re-check. `erase-household`'s dry run, and every other correction, would still read or write it (the one-shot fresh-start erasure is production-only in both modes).
- **Delete it on its expiry date**, and record the deleted date where the branch was recorded: the
  erasure's ledger entry, or the second PR comment.
  A ledger entry is kept 7 days and 6 hours after the apply (§ "The deletion ledger").
- **No branch of production outlives 7 days from the point in time its data was taken from**, not
  from its own creation. A branch cut from a past point (Neon's point-in-time window reaches 6 hours
  back) expires 7 days after that point; a **child of a held branch** (a restore's schema remedy,
  `OPS-3`) carries its parent's snapshot, so it **inherits its parent's expiry** and is deleted with
  it at the latest. This cap is what lets a ledger entry be deleted after 7 days and 6 hours: no
  copy that could bring its target back outlives it.

⚠️ _Unverified against Neon's current docs:_ that a branch with no compute can be restored from, and
the console's exact labels. R1's PR cites the page it relied on before merge.

## Promote `e2e` to a required check (branch protection)

_TODO — the repo-admin branch-protection change to make the `e2e` check required (the PR-28 milestone);
the `ci-skip-e2e` label + auto-skip already keep it green for irrelevant/docs PRs._

## Recover prod after a bad migration / restore from a Neon branch

**Restore** with Neon's operation that resets the default branch onto the restore branch (it keeps the
connection strings). If the restore leaves production on another endpoint host after all, the erasure
scripts refuse every `--apply` (their pinned host, CX2): the pin PR comes first (§ "Delete a household
and everyone in it", step 3), and the old endpoint is deleted, since it still matches the pin. **Everything written after the cut is lost.** While merges are frozen, no
migration journal reconcile is needed: the branch's `drizzle.__drizzle_migrations` is the same as
production's was at the cut, and nothing has migrated since. Check it after the restore:
`SELECT count(*), max(created_at) FROM drizzle.__drizzle_migrations;` equals the number of entries in
`packages/db/migrations/meta/_journal.json` on the frozen `main`.

🔴 **Before re-enabling the app, re-apply every removal made after the cut.** A restore brings back
any household, athlete, program or item removed after the branch was cut, which a family was told
had gone, and gives an adult removed from a group their access again. List the ledger entries whose apply date, or any `cleared:` date, is **on or after the cut's date**, because a date alone cannot
order a same-day entry (compare both in UTC; where an entry's timezone is not clear, take the day before the
cut too), **and every `member` entry still `pending`, dated or not**. Read each one's target line
(§ "The deletion ledger" → "How an entry is written"): a `removed`, `renamed` or `reversing` target
is run again from its dry run (a `reversing` one fails closed: a restore never read back is undone,
and can be restored again); a `reversed` one is skipped; a `pending` one with an apply date (an
`unknown` outcome) is decided with the maintainer. `erase-household` re-applies a household,
`erase-athlete` an athlete and `remove-programs` a program; a workout or a typed item is re-applied
by its hand procedure ("Remove one program, workout or typed item on request"). **A `member` line is
re-applied by `remove-member --replay`** ([Remove an adult from a group](#after-a-restore-of-the-whole-database)).
One still `pending` is an `unknown` outcome whether or not it has an apply date, because it is
written just before the apply. **Always run a `removed` `member` line through
`--replay`**, even when its dry run shows the membership hidden or not there: an invite that adult used may
be open again. Any other entry needs nothing more only when its dry run, with the ids checked against the
ledger, says `NOT FOUND` (for an athlete, with `elsewhere: no`; `elsewhere: yes` goes to the maintainer) and
it has no `cleared:` date on or after the cut's date. A fresh-start erasure's entry predates the target line; its retention has passed, so it is deleted, not backfilled. If any entry after the cut cannot be
re-applied, **stop**: leave the app disabled and decide with the maintainer.

⚠️ **A restore also brings back the reason of a workout move put back after the cut** (Move back erases
it, and no ledger entry records that). Nothing re-applies it: tell the households that moving the workout
back again erases the reason again.

🔴 **After the fresh start's step 7, never restore to a point before its step 3** (§ "The fresh start").

⚠️ _Unverified against Neon's current docs:_ the reset operation's name and what it keeps. R1's PR
cites the page before merge.

## Restore one household from a Neon branch (OPS-3)

Puts **one** deleted household back from the branch held across its deletion, without touching any
other family's data ([plan](./plans/ops-3-restore-drill.md)). The whole-database restore above rolls
back every household; this copies one household's rows, ids kept, into production.
`pnpm --filter @mat-plan/db db:restore-household` is a **dry run by default** (the whole copy and the
comparison, then `ROLLBACK`); `--apply` commits. ⚠️ **Not yet drilled**: until the Drill log below
has a `pass` row, treat this section as untested.

**It restores no sign-in access.** No membership is copied, so nobody can open the household until
the bind below. It refuses, with nothing written: a target that is not production by the pin, in
both modes (a dry run inserts too); a source that is the preview, `-pooler`, or the target's own
endpoint; a household already in production (live or hidden); a source or target whose migration
journal is not this checkout's; a ledger that does not allow it (below); a catalog row that names
something else on the two sides; an id above production's sequence; any difference after the copy.
Output names tables, counts, hosts and states, never a value: it still describes one family, so it
stays on the terminal.

**Who may ask** (a precondition, like the deletion's): **only the owner who asked for the
deletion** (the entry's `Requester: owner` line) _(maintainer, 2026-12-17,
`process/deletion-confirmation`)_. Confirm it **through the address in the household's ledger
entry** (the requester's address, where the deletion was confirmed): write to that address and wait
for a reply to that message from it. Never act on the address the request came from. No other adult
can have the household put back; the owner who asked re-invites them after the bind. **The
maintainer's own household** (`Requester: maintainer`): the maintainer asks, recorded as such in the
entry's Reversal field. **Any other `Requester:` value, or none** (an entry written before
2026-12-17): ask the maintainer before marking `reversing`. The address is removed from the entry
when the held branch is deleted, so a restore, and its bind, are finished inside the branch's window.

**The ledger decides** (§ "The deletion ledger" → "How an entry is written"). The household's own
`target:` line must be `reversing`, its entry must carry a `source:` line naming the branch read,
and no other `target:` line may name anything the household holds (a `removed`, `renamed` or
`pending` athlete, program, workout or item refuses: that request is finished or withdrawn by its
own procedure first, or the household is not restored). A `member` line naming a membership never
stops it, because this restore copies none; one naming anything it does bring back refuses ("How an
entry is written").

### The sitting

1. **Freeze merges to `main`**; the newest `migrate.yml` run is green with nothing queued; no
   deletion sitting is open.
2. **Attach compute to the held branch**, for this sitting only. Reset the branch's password if Neon
   allows it on the branch alone; if it is shared with production and cannot be, rotate production's
   password after the sitting (§ "Rotate a secret").
3. **The ledger, read where it is: make no copy of it** _(maintainer, 2026-12-23)_. It is a plain file
   outside the repository and any synced or backed-up folder, and the runner opens it only to read.
   It holds every household's entries, addresses included, and the runner must check all of them. (If
   it ever moves to an app or a vault, stop: never save it to a file for this. The runner also reads
   standard input, `RESTORE_LEDGER=/dev/stdin`, and this step is rewritten for that first.) Read it
   top to bottom, as "How an entry is written" → Backfill says. On the household's entry add `source: <endpoint label>`, read
   from **the held branch's own** console page (the `ep-…` id alone, never `-pooler`). Once the
   request is verified as "Who may ask" says (the entry's `Requester:` line first), mark the
   household's line `reversing`, and write the date and how it was confirmed in the entry's
   Reversal field, on lines of their own: never on the `target:` line, which the reader refuses
   unless it is exactly `target: household <public_id> reversing`. Save the
   ledger, as plain text, after every change to it and before each run below.
4. **One shell.** Read each value by hidden prompt and pass it inline, never `export`ed: the
   household's `public_id` from the ledger; the held branch's direct string; production's direct
   string; the ledger's own full path (no `~`, no quotes). No comment goes inside these blocks (see "Delete a household",
   step 2). Paste the lines **one line at a time**, pressing Enter after each, then the value at the
   blank prompt: pasted as a block, `read -s` reads nothing and the variable stays empty.

   ```sh
   read -rs RESTORE_HOUSEHOLD_PUBLIC_ID
   read -rs RESTORE_SOURCE_URL
   read -rs PROD_DB
   read -rs RESTORE_LEDGER
   ```

5. **Dry run.** The header must show the held branch as `source:`, production as `target:` and
   `production pin: yes`; then every table `match`, the memberships it skipped, and the ledger entry.

   ```sh
   RESTORE_HOUSEHOLD_PUBLIC_ID="$RESTORE_HOUSEHOLD_PUBLIC_ID" RESTORE_SOURCE_URL="$RESTORE_SOURCE_URL" DATABASE_URL_UNPOOLED="$PROD_DB" RESTORE_LEDGER="$RESTORE_LEDGER" pnpm --filter @mat-plan/db db:restore-household
   ```

   ⚠️ Reading the ledger in place has not been through a full restore yet (Drill log).

6. **`--apply`** (the same line, with `--apply` at the end). It prints `✓ restored: committed at
<time>`. **Then run the dry run again: it must refuse "already holds the household".** Only then
   mark the line `reversed`, with that time. A failure that is not a refusal has an unknown outcome:
   the line stays `reversing` until a dry run settles it ("already holds" means it committed).
7. **Clean up, also when the sitting stops early.** Remove compute from the held branch, delete any
   child branch cut for a remedy (below), and lift the freeze. 🔴 **Never delete the file
   `RESTORE_LEDGER` names: it is the ledger.** Then run
   `unset RESTORE_HOUSEHOLD_PUBLIC_ID RESTORE_SOURCE_URL PROD_DB RESTORE_LEDGER`. Clear the scrollback.
8. **Review the corrections** in the **Applied** table dated after the branch's cut, one by one:
   the table holds dates, not scopes. A data fix whose scope is every household is re-run from its
   dry run. `household-claim`, `create-household` and every erasure are **never** re-run here.

**Remedies for two refusals.** A **`source:`** journal that differs: cut a child of the held branch,
run `db:migrate` with that child's string inline, add the child's own `source:` line, and read from
the child (it keeps its parent's expiry). A jsonb `'null'`: normalise it on such a child. A
`target:` journal that differs, before or after the copy, has no remedy here: production's schema
moved, so the sitting stops and starts again at step 1.

### The bind

After the sitting, bind **only the owner who asked**, with `household-claim`: the account on the
ledger's account block marked `asked: yes` if it still exists, or, as usual once Delete a
household's step 6 has deleted it, a new account whose verified email in the production Clerk
dashboard is the entry's address. Sign-in is by invitation only, so for a new account the maintainer
invites the entry's address; the owner signs in once and stops at the setup screen (setting up a
household first gives them a live membership, which makes `household-claim` refuse); then confirm
once more at that address, and bind. A `here: hidden` id is never bound; other adults are re-invited by that owner. The bind is
done before the held branch is deleted, which removes the address. If verification fails, the
household is erased again by "Delete a household". If the bind does not happen, revoke the
invitation and delete that new account in the Clerk dashboard, and read both back: an account
with no membership is not in a dry run's `PERSONAL` block, so no later step finds it. A household that has signed up again holds a
live membership, which `household-claim` refuses: the maintainer decides with them (move them, or
keep the new household).

**Partial loss is not this tool's.** Chosen with the household: give back what was lost by hand
from the branch, or delete the household and restore it, which loses every write since the
branch's point (say so first).

### Drill log

The drill runs the real direction once, on a throwaway household that holds nobody's data, run by
the maintainer in their own terminal ([plan](./plans/ops-3-restore-drill.md) § 6). No ids, no
counts, no table names.

| Date | Result | Elapsed | Refused without a reversal | Real household unchanged, by eye | Branches deleted |
| ---- | ------ | ------- | -------------------------- | -------------------------------- | ---------------- |

## First-time environment setup (Neon + Vercel + secrets)

_See [deploy.md](./deploy.md) — the one-time Neon/Vercel/secret wiring lives there._ The **procedure**
for splitting the Preview scope off production, with its confirmations, is the OPS-1 entry above; the
per-scope **values** live in `deploy.md`, which is where that pointer already sends you.

## Verifying V1-14a hardening after wiring the credentials

Neither system can be verified without live credentials, so this is the manual pass to run **once**
after setting the Vercel env. Until then both features no-op by design and the app behaves exactly as
it did pre-V1-14a — that absence path is what CI and local dev exercise.

### 1. Sentry is receiving — and is NOT leaking

1. Set `SENTRY_DSN` in Vercel (all three environments) and redeploy.
2. Trigger a real server error on the **preview** URL. Point the Preview scope's `DATABASE_URL` at a
   **valid-shaped but unreachable** host whose database name still contains `preview` — e.g.
   `postgres://u:p@127.0.0.1:1/mat_plan_preview` — load Today, then revert. The page should render
   `error.tsx` as before.
   ⚠️ **Not just "a bad host" any more (OPS-1).** A host whose database name lacks `preview` now
   fails `lib/env.ts`'s guard at **build** time, so there would be no page to load and no
   `error.tsx` to inspect. The string above passes boot validation and fails at connect, which is
   exactly the shape this step wants.
3. In Sentry, open the new issue and confirm **all** of:
   - it arrived at all (the DSN is wired);
   - **no `mp_gate` cookie** anywhere in the event — check Request → Headers and Request → Cookies;
   - **no `server_action_form_data.*`** entries under Additional Data;
   - **no request body** (Request → Data) and **no local variables** on any stack frame (Sentry 11
     collects both by default; `SENTRY_DATA_COLLECTION` turns them off);
   - no bodyweight value anywhere in the payload;
   - **no athlete UUID** in the request URL, the transaction name or `contexts.nextjs` (each shows
     `:id`); only a scope-miss event carries one, under `contexts.scope_miss`.
     If any of those appear, `lib/sentry-scrub.ts` is not running — treat it as a **security incident**,
     revoke the DSN, and rotate `CLERK_SECRET_KEY` (§ "Rotate a secret"). ⚠️ Said "rotate
     `ACCESS_GATE_PASSWORD`" until `AUTH-1` 1d; the credential a leaked payload would expose is now a
     Clerk session cookie, so the key that invalidates sessions is the one to rotate.

### 2. The mutation rate limit is enforcing

🔴 **Rewritten at `AUTH-1` 1d: the subject of this procedure was deleted.** It verified the GATE's
limiter by submitting a wrong access code 11 times and watching for "Too many attempts." There is no
code, no form and no IP-keyed limiter. The surviving limiter is `MUTATION_RATE_LIMIT` — 120 writes
per 5 minutes, keyed on the signed-in Clerk user id.

1. Set `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` in Vercel and redeploy.
2. ⚠️ **This one cannot be checked by hand**, and that is a real difference from the gate's: 120
   writes in 5 minutes is not something a person does on a phone. Exercise it from a script against a
   **preview** deployment, or accept it as unverified in production and say so.
3. The refusal copy is `RATE_LIMITED` (`lib/constants.ts`), returned in the action's envelope — **not**
   an error page. An error page means the limiter is throwing instead of returning.
4. Sanity-check the fail-open path: temporarily set a bogus `UPSTASH_REDIS_REST_TOKEN`. Logging must
   still **work** (fail-open, by design — a Redis outage must not stop a kid logging), and Sentry
   should receive **one** `rate limiter unavailable` event per server instance, tagged
   `rate_limit_outcome: limiter_unavailable` and `limiter: mutation` (no id), plus a `rate-limit`
   breadcrumb on every such request. ⚠️ That event is the ONLY signal of a permanently dead limiter:
   a request it let through succeeds, so a breadcrumb alone would never be sent. One event means at
   least one failure on that instance (a single slow call counts); a limiter that is really dead shows
   as an event from every fresh instance.
5. **The zip export has its own limit** (`checkExportLimit`, `mat-plan:export`); a dead or timing-out
   limiter raises the same event with `limiter: export`, once per server instance. What is limited: `.github/SECURITY.md` → Rate
   limiting.

### 3. Confirm CI is unaffected

CI deliberately has **no** Upstash or Sentry credentials — no external service may gate a build. If a
CI failure ever mentions either, something has been added to GitHub Actions secrets that should not be.

---

## Scan every ref for personal data (`OSS-1`)

**When:** once to prove the Beta 0 exit criterion (no third party's data on any public surface of
the repo), again after GitHub Support answers, and again **before each new family is invited**.
**Why manual:** the scan needs the term list, which is personal data, and Actions logs on this public
repo are public, so it never runs in CI. Plan: [oss-1-scan-every-ref.md](./plans/oss-1-scan-every-ref.md).
What the files hold and how long they're kept: [data inventory](./privacy/data-inventory.md) §9.

🔴 **Nothing the scan finds is pasted anywhere**: not a term, a name, a count or a matching line, in a
PR, an issue, a message or a log. It prints terms only as `[#<line>]`; keep it that way when you write
anything about a run. A run is recorded as a dated **pass or fail per class**, nothing more. Run it
in your own terminal, **not inside an agent session**: a transcript is another copy.

### 1. The term list (the maintainer)

Write `.local-secrets/pii-terms.txt` in the **main checkout** (worktrees find it there), or point
`MAT_PLAN_PII_TERMS` at it, and `chmod 600` it (the scan refuses a list other users can read). It
never leaves that machine.

```text
[third-party]
# each GIVEN name and each FAMILY name on its own line (a full name never matches "Last, First"),
# and every coach, parent, other child, club or tournament that identifies someone
<term>
[household]
# the household's given names
<term>
<the maintainer's name as a commit author> | author-ok
<a name that is also a common word> | allow=<blob id>,<blob id>
```

Matching is case-insensitive, after Unicode NFKC on both sides, and a term's words match with any
run of whitespace between them (a wrapped or double-spaced name); a term under four
characters matches on word boundaries only. `allow=` sets aside the blobs a term may match (read each
blob first); the report counts what it set aside. `author-ok` is Q1's "the maintainer's commit author
and email": no other household term is accepted in an author line. Errors name a term by its line.

`.github/scripts/gh-post.mjs` needs this list too. It checks a pull request's or an issue's title,
description or comment before it is posted, and **with no list it posts nothing**. A listed term counts
there in both classes, `allow=` and `author-ok` included. To keep any other phrase out of public text
(the name of unannounced work, say), put it under `[third-party]`, and take it out when it becomes
public: until then the full scan fails on it too. For text that holds a diagram, the script also needs
the Mermaid checker's packages, installed once in the main checkout and again after their lockfile
changes:

```bash
pnpm --dir <main checkout>/.github/mermaid-check install --frozen-lockfile
```

### 2. Run it

```bash
pnpm scan:refs          # from the main checkout; needs `gh auth login` for the public text
```

It mirrors the remote into a private temporary folder (removed on exit, failure and every catchable
signal; a folder a killed run left is removed by the next scan or push that uses the same temp
directory) and reads every object the branches,
pull-request refs and tags reach, one walk per class: each text file, each **file and directory
name** (per tree, so a renamed or duplicated file is still seen under its old name), each commit
message and author line, each annotated tag. Through the API (~1,000+ calls, no term sent) it reads
every pull request's and issue's title, description, comments and branch names, every review and
review comment with the lines it quotes, every commit comment, the labels, milestones and repository
description, each comment's edit history, and the branch names in the activity log (deleted branches
included). It also finds **the heads a force-push replaced and the
tips of deleted branches**, which are on no ref but still served by id, fetches each by id, and walks
them as their own class.

**Exit 0** both classes hold · **1** a term matched where it may not · **2** could not scan ·
**3** clean but incomplete (`--no-api`, or a text or replaced head it could not read) · **4** no term
list (`--text` only, the mode `gh-post.mjs` runs). **Only 0 is a
pass.** It also lists the third-party terms that matched nowhere: check their spelling and form.

**It cannot see** numbers (ages, bodyweights), images and other binary files (it counts them by
extension), encoded or compressed text, a term split across path parts, a term joined by `-`, `_`, `.` or
nothing (a branch name cannot hold a space: list that form as its own term), or one broken by
a `+` diff marker, a `>` quote mark or a comment marker at the start of the next line (a wrapped or
double-spaced name is found), the edit history of titles, or workflow logs, check output and deployments (step 4.3 deals with those by pull request).
A signature block is not text: base64 matches short names at random. **It proves the list, not the repo:** a name not on the list is not found.

Each run writes `.local-secrets/pii-scan-ids-<time>.json` with the ids of every **failing** match:
blob, tree, commit or tag, the commits that introduced it, the refs that still reach them, and the
public-text addresses. **Keep the one from before any removal**: it is what the Support request and
the proof use. A file from a passing run holds nothing; delete it.

### 3. Check the household class (the maintainer)

- Nothing the household class matches may name a person outside the household. The report counts
  accepted matches by place and ref class and lists the pull requests whose text it accepted; if one
  names someone outside the household, move that term to `[third-party]`.
- **Look at the `screenshots` branch's images** from the weeks of pull requests #152–#167, locally.
  If one shows a third party, the branch is deleted, its last commit id goes into the Support request
  (step 4), and it gets the same proof.
- **The sign-off.** Once the maintainer has signed the household's acceptance (the plan's Q1),
  `pnpm scan:refs --sign-off` records, for this remote, a digest of each of today's ref names with its
  commit id and a digest of each household term with its options to `.local-secrets/pii-signoff.json` (once; it refuses a second). After that a
  household term passes only where it was public before the sign-off: in objects reachable from
  those refs or from a head **replaced or deleted** before it (by GitHub's event time, not the
  commit's date), in pull-request text and activity-log branch names dated before it (a title by
  its item's last update, so later activity on an old pull request can fail one: read it, and fix
  it if it names someone), and, for a
  signed `author-ok` term, in author lines (the hook too). A household term, or an option such as
  `allow=`, added later is not accepted until a new sign-off; re-signing moves the snapshot to that
  day, so everything published since is accepted with it: run the scan first and fix what it lists. The scan lists every accepted match **still present after the
  2026-10-08 rename**: each is **fixed**, except the applied migration's comment.

### 4. Remove the third party's data

1. **Before filing:** in the ids file, each failing match lists the refs that still reach it. A
   commit a surviving ref reaches cannot be cleared, so each of those refs is named too (a ref whose
   name holds a term is recorded as `[#<line>]`: name it by its commit id).
2. **The Support request** (GitHub Support, "remove sensitive data"): the pull-request refs, the
   recorded commit ids, the replaced heads and deleted-branch tips, the cached commit views, and the
   pull requests' own conversations where they quote the data. **Its text carries no personal data**:
   ids, numbers and addresses only.
3. **What the owner removes without Support:** a comment or review that quotes the data is
   **deleted**, with its edit revisions, not edited (the old text stays in the history). The workflow
   runs of the affected pull requests (their logs are public for 90 days):
   `gh run list --branch <head branch> --limit 1000 --json databaseId -q '.[].databaseId'`, then
   `gh run delete <id>` for each. Their preview deployments: `pnpm preview:purge` (OPS-1 step 7).
   A label or milestone that names someone: renamed or deleted (Issues → Labels, Milestones).
4. **What only Support removes:** a branch name in the activity log (the ids file records its entry
   ids): name those entry ids in the Support request too.

### 5. The proof, signed out (after Support answers)

Signed out means no token. Ask for the **status code only**, so a commit that is still served is not
printed to your terminal: `curl -s -o /dev/null -w '%{http_code}\n' <address>`. Anonymous API calls
are limited to 60 an hour, and a **403 is not "not found"**: wait and ask again.

- each recorded commit id: `https://api.github.com/repos/<owner>/<repo>/commits/<id>` and
  `https://github.com/<owner>/<repo>/commit/<id>` (plus `.patch` and `.diff`) answer **404**;
- each recorded blob id: `https://api.github.com/repos/<owner>/<repo>/git/blobs/<id>`, and each tree
  id: `…/git/trees/<id>`, and each tag id: `…/git/tags/<id>`, answer **404**;
- each affected pull request's `.patch` and `.diff` answer **404**, and its "Files changed" shows no
  changed lines;
- `pnpm scan:refs` again exits **0**.

Then record the outcome in the data inventory §9 as a dated pass or fail per class (no counts), and
delete the ids files the inventory says are done with.

### Standing: the pre-push hook

`.husky/pre-push` runs `scan-refs.mjs --push` over the objects the remote does not have yet (it asks
the remote with `ls-remote`, so a stale tracking ref cannot hide one), on the machine that has the
term list, worktrees included; elsewhere it prints `no term list here` and passes. It refuses a push
that carries a term anywhere the full scan looks in git: a file, a file or directory name (a rename
too), a message, a tag, an author line (household terms only with a signed `author-ok`), a ref name. Offline,
it cannot ask the remote, so the push is refused; a push needs the network anyway. It covers `git
push` only. Screenshots published through the API, edits on the site and pull-request text are
covered by step 2, before each invite.

---

## Delete a household and everyone in it (PRIV-1)

**When:** a household asks to be deleted, or the beta ends and you are clearing up.
[privacy/notice.md](./privacy/notice.md) → "Deleting your data" is what was promised; this is how it
is kept.

**Why a script and a procedure:** the app has **no delete path at any level** — not for an entry,
not for a profile, not for a household. The database part is a guarded script, `erase-household`
(`PRIV-3` 2b), which counts, refuses and deletes in one transaction; the parts outside the database
(the export, the mailbox, the Clerk accounts) and the decisions (who asked, which accounts go)
stay with the operator, step by step below. No step types a `DELETE`.

> ⚠️ **This is the most destructive procedure in the repo and it is irreversible by design.** Read
> both preconditions before step 3.

### ⛔ Precondition 1 — verify the requester through the verified channel

**Who may ask: any owner of the household** (the role the app will show as the group's Admin), and
the owner who asks confirms their own request _(maintainer, 2026-12-16, 13+ decided item 6;
2026-12-17, `process/deletion-confirmation`)_. Step 0 checks the role. Once the in-app request
(`DEL-1`) ships, it is confirmed by that owner signed in. Until then, **the verified channel** is
chosen this way:

- **An owner: the address their account signs in with.** Find it in the production Clerk dashboard
  (Users), where Clerk has verified it. Write to it, and wait for a reply to that message from that
  address: that reply is the confirmation. That address is the verified channel for every later step:
  the scheduled date, the re-confirmation, the full copy, the close-out. The full copy is sent as a
  new message to that address, never as a reply on the confirmation thread.
- **Someone with no household yet** (an invited adult who never set up; "Before setup" and "A tester
  can't get in"): **the address they were invited at**, the same way. It is an exception, and a
  bounded one: nothing of an athlete's is at stake before setup, and **it never authorises a bind**
  (`household-claim`), which needs an owner's sign-in address or the maintainer.
- **Anyone else, or an owner who has lost their sign-in** (their Google account gone): take it to the
  maintainer.

A request usually **arrives** at the address in [notice.md](./privacy/notice.md) → "Asking for
anything", but arriving there proves nothing about who sent it. If it came from any other address,
write to the sign-in address anyway, and never treat a reply to whatever message arrived as
confirmation. Not a reply to Clerk's automated invitation either: those are not known to reach anyone.
**Never act on whatever address the request arrived from**: that is how one adult gets another
family's data destroyed, and how a training log disappears from a dispute it was evidence in.

⚠️ **What this does not prove:** anyone who can read that mailbox passes, until `DEL-1`. For the
first owner, the sign-in address is the address they were invited at. The email thread it replaces
had the same weakness; it is stated here because it is now the whole check.

**Settle the scope with them first; never infer it.** The whole household is this section; one athlete is
["Erase one athlete"](#erase-one-athlete-fam-1-step-5); no household set up yet is
["Leaving" → Before setup](#before-setup-no-household-yet). What they are told, and when, is
["Leaving" → What the household is told](#what-the-household-is-told).

**Find everyone who must be told before you write to any of them.** No day-0 message and no date
goes out, the asking owner's included, until the other owners and the adult athletes below are all
found and none of the stops below is open.

**Other owners are told on day 0.** To find them, run step 3's dry run on day 0 (read-only; it
changes nothing), and for each `here: live` account other than the requester's, run step 0's role
query; those whose role is `owner` are the other owners, each looked up in the Clerk dashboard. Each
gets their own message at their own sign-in address, copying no other address and not naming who asked: what was
asked, the date, and that replying objects. An objection pauses the request and goes to the maintainer; while
it is paused nothing is applied, and the request resumes, with a new date sent to everyone told on
day 0, or is cancelled, as the maintainer decides. Nothing new is recorded: their addresses stay in Clerk _(maintainer,
2026-12-17, erasure-40)_.

**Each adult athlete who is not an owner is told on day 0 too** _(maintainer, 2026-12-17,
`process/household-erasure-tells-adults`)_. List the household's adult profiles, archived and hidden
ones included: open the read session the pre-flight letters use (step 3, below), its three opening
lines first, and run:

```sql
SELECT p.public_id, p.archived_at IS NOT NULL AS archived, p.deleted_at IS NOT NULL AS hidden
  FROM households h LEFT JOIN profiles p ON p.household_id = h.id AND p.kind = 'adult'
 WHERE h.public_id = :'household_public_id'
 ORDER BY p.id;
```

No row at all: the id is wrong, so stop. One row with no `public_id`: no athlete is listed as 18 or
older. Once the question below is written, `\q`, run step 2's `unset` line ("On any stop") and close
the shell: day 0 reads and goes no further, and the merge freeze is for the apply day's sitting.

Then ask the owner who asked, on the verified channel:

- **whose each listed profile is**, naming it by its link (`/p/<public_id>`), never by a name;
- **whether any athlete shown as 13–17 has turned 18.** The app cannot change that choice, so the
  query misses them. Each one they name, by link, is an adult athlete here.

For each, they answer with "mine", the address that person signs in with, or "no sign-in", and no
name. Never send them an account, an address or the list of accounts. Look each address up in the
Clerk dashboard and match its account to a `here: live` one in the block that day 0's dry run wrote
to the ledger (step 0b).

**Stop before day 0, and take it to the maintainer**, who decides case by case, as in Erase one
athlete (the entry is kept as Retention says), when:

- an adult athlete has no sign-in account, or theirs is not `here: live` in this household;
- an adult profile is hidden (its link opens for nobody, so nobody can say whose it is);
- two adult profiles are given to one person;
- a `here: live` account is left over: not the owner who asked, not another owner, and not matched
  to an adult athlete.

An owner's own profile needs nothing more: that owner asked, or is told above. Each other adult
athlete gets their own message at the address their sign-in account uses, on the same terms as the
other owners: what was asked, the date, that replying objects, and not who asked. It names the
profile we were told is theirs, by its link; a reply that it is not theirs stops the request for the
maintainer, and no copy goes out. It also says that
they may ask, before that date, for a full copy of their own record (step 1). An objection pauses
the request, as another owner's does. Nothing from the read is recorded in the ledger; the question
and its answers stay in the request's mail thread, and go with it.

⚠️ This rests on the asking owner's word about who each adult is, as Erase one athlete's does, and about who has turned 18:
nothing in the database links a profile to a person (accepted for Beta 1; `ID-1` owns a stronger
binding).

Then:

- **Tell the household on that same channel that the deletion is scheduled, and give them a date and a
  way to cancel.** A cooling-off window only defends against a fraudulent request if the real owner
  hears about it in time to stop it; without the notice it just buys the operator second thoughts.
- **Wait 7 days.** Then, **immediately before the transaction, re-confirm on the verified channel** —
  a request rescinded on day 3 must not still be applied on day 7. The same message asks again whether
  any athlete shown as 13–17 has turned 18.
- **Cut a Neon restore branch immediately before applying**, hold it **7 days after the apply** (its
  own window — the cooling-off one has already elapsed by then), then **delete it and record the date
  in the ledger.** Deleting it is a required close-out, not a ledger field: left alone, the default
  outcome is a branch nobody ever removes.

> ⚠️ **Do not treat that branch as a safety net.** It is a copy-on-write copy of the **whole
> database** — every household, with its own endpoint — and restoring from it would roll back every
> other family's writes and resurrect their previously-deleted rows. Extracting **one** household from
> it is `OPS-3` (§ "Restore one household from a Neon branch (OPS-3)", not yet drilled). **So until `OPS-3` exists and
> has been rehearsed once, a mistaken or fraudulent deletion is not practically recoverable.** That is
> a reason to be slow and careful at step 0 — not a reason to relax there. **`OPS-3`'s rehearsal is a
> precondition of the first real deletion of an outside family's data** (the maintainer's own family's does
> not wait for the drill, _maintainer, 2026-11-18_, Q7; its pause, re-confirmation and restore branch
> still apply).

### ⛔ Precondition 2 — a household with a seed id is not deleted here

The script refuses a household whose `public_id` is in `SEED_PUBLIC_IDS`, or that holds a live profile
whose `public_id` is: the seeded household is removed by `CAT-3`'s fresh start, not by this
procedure. See ["A household or athlete with a seed id
(`OPS-2`)"](#a-household-or-athlete-with-a-seed-id-ops-2) for why (older seed code can re-create it)
and the check that goes with it. A household created through the app is not in the seed and is
unaffected; since `OPS-2` PR 1 production's seed writes no household at all.

### Steps

The procedure runs two entries of `db:correct` (`packages/db/scripts/corrections/registry.ts`):
`erase-household`, which counts, refuses and deletes, and `erasure-account-recheck`, which says
whether each sign-in account still has a live membership. Both read the **direct** string only, refuse
a local target, refuse the preview for anything that writes or decides, and check the migration ledger
against the checkout. The dry run prints the step labels this section must be done to before
`--apply`, and the apply prints the ones that come after: they point here and restate nothing.
**Every value they print about the family stays in the operator's terminal and the private ledger**
(corrections README rule 9).

**0. Record the request.** In the deletion ledger (below), before anything else but the role check
below (a request it refuses is never recorded), with who asked:
`Requester: owner` when an owner asked (the owner who confirmed from their sign-in address), or
`Requester: maintainer` for the maintainer's own household. Never a name. A restore reads it (§
"Restore one household from a Neon branch" → Who may ask). Record **the requester's address** too
(the ledger's "Requester's address" field): the only address a restore is confirmed through, and
written in no other record of ours, not in the ops notes and not in
the corrections table. **Issue no new admission
for this household while the request is open.**

**Check that the requester is an owner.** The dry run's `PERSONAL` block prints no role, and
`member` is a role. Find the requester's account (Clerk dashboard → Users, by the address the
request was confirmed from) and run Erase one athlete's step 0 query for it, the same way (a read-only session, the
account's id by hidden prompt, nothing recorded). One row, its role `owner`, and its `public_id` the
household's (its `public_id` becomes the ledger's, and must match the request's if it names one): go
on. No row, a
`member` role, another household, or anything else: stop, record nothing, and take it to the
maintainer. Run this check first, then record.

**0b. Record the household's sign-in accounts — from the last dry run before `--apply`.** After
`AUTH-1` the Clerk↔household mapping lives in exactly the rows step 4 destroys. If step 6 is
interrupted or forgotten you are left with orphan Clerk accounts — an email address and a Google
identity — and nothing in the database to find them by. The dry run's `PERSONAL` block lists each
account with two marks: `here: live|hidden` (its membership of H, as of the run) and
`elsewhere: yes|no` (a live membership of another household). Write that block to the ledger at
step 3; **a dry run re-run after a remedy replaces it.** It is the recovery path, and step 6's list
only when step 4b reconciled an unknown outcome: after a confirmed apply, **the apply's block is the
one list** for 5b and 6, its order and its marks both.

**1. The household exports its own data, in the app, while it still has access.**
`/p/<profileId>/export` per athlete, **downloaded by the household's owner** (only an owner login gets
an export, since 2026-11-19). An adult who is not an owner may ask for the full copy of **their own**
data, at the address their sign-in account uses; an under-18 athlete's copy goes only to an owner's channel.

⚠️ **That export is a partial copy** — no readiness colours, no "how it felt" notes (check-ins are in
it since FAM-1 14b), no per-athlete prescribed targets, no workout moves (`workout_moves` has no
`deleted_at`: copy every row, superseded ones included)
([data-inventory.md](./privacy/data-inventory.md) §6). The notice promises a full copy on request, so
**ask whether they want one**, and if they do, produce it by hand **before step 4**, **including
hidden rows** (`deleted_at IS NOT NULL`: a cleared weigh-in is one, and it is in no export). An
adult's copy includes **their own** 13+ statement (the version id, that version's wording from
`AUDIENCE_STATEMENT_WORDING`, and `audience_statement_at`), never another adult's: an owner's
household copy leaves out every other adult's statement, and each adult asks for their own. Handing
over a partial copy immediately before irreversible destruction is not keeping that promise. Once
it is delivered, delete your local copy and record the date in the ledger.

**Whose copy goes where, for every full copy, asked for before a deletion or on its own.** The owner's copy goes through the channel that verified the request in
step 0. **An adult athlete's full copy goes only to that adult, at the address their sign-in account
uses**, so the copy sent to the owner who asked leaves out every other adult athlete's record: that
owner has the in-app export above for it, which holds no hidden row. **Say so when you offer the
copy:** tell that owner which athletes it leaves out, by link, and to export those in the app before
the date. Never send any copy to whatever address asked. That is the rule:
the prohibition is on sending a person's training history to a recipient it was not verified for,
not on the operator producing an extract at all. A copy asked for before the date is delivered before step 4.

**2. One sitting, one shell.** Open one terminal for steps 3 to 6, in a checkout of `main` (the
script refuses when its migration journal and the database's ledger differ). Read the two values once,
by hidden prompt; they are passed inline on each command and **never `export`ed**. Run one line at a
time and paste its value after it: first the household's `public_id`, from the ledger; then
production's DIRECT (unpooled) string, from the Neon console. Neither echoes. No comment goes inside
these blocks: interactive zsh does not treat `#` as one, and an apostrophe in it opens a quote that
echoes the value pasted next, or runs it as a command into the history.

```sh
read -rs ERASE_HOUSEHOLD_PUBLIC_ID
read -rs PROD_DB
```

The household id stays set until step 5 ends; the direct string until step 6 ends (both re-checks
need it). **From step 3 to step 5, merges to `main` are frozen**, as the fresh start's step 1 freezes
them: tell the lanes, and check the newest `migrate.yml` run on `main` is green with nothing queued.
A migration that lands
mid-procedure makes the script refuse, and the dry run's read locks would hold `migrate.yml`'s DDL
back until its timeout. **Before step 4:** Precondition 1's re-confirmation, step 1 delivered or
declined, and a restore branch cut with **no compute** — the Neon console shows no branch with
compute other than production's own. A branch with compute is a second copy of production: since CX2
`--apply` and the re-checks refuse its host, but a dry run would read it and print its counts.

**On any stop, and whenever the shell is lost:** for a pre-flight stop, locate its rows first (below);
then `unset ERASE_HOUSEHOLD_PUBLIC_ID PROD_DB PROD_DB_PASSWORD ERASE_RECHECK_CLERK_USER_IDS` and close
the shell. A pre-flight whose remedy is a correction PR lifts the freeze; (d)'s remedy is the hand
write below, done inside it. To resume, `read -rs PROD_DB` again, and the household id too unless
step 5 has ended; the first command's `target:` must equal the recorded host. A re-check refused by
the migration check after the freeze: `git pull --ff-only` in the same shell and run it again.

**3. The dry run.**

```sh
ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" DATABASE_URL_UNPOOLED="$PROD_DB" \
  pnpm --filter @mat-plan/db db:correct erase-household
```

It reads in one read-only snapshot and writes nothing. Then:

- **Check the runner's `target:` host against the production project's endpoint in the Neon console,
  and record it.** Steps 4, 5 and both re-checks must print the same host.
- **`production pin: yes`.** The script compares a SHA-256 of the host with the one in
  `erasure-gates.ts` (`PRODUCTION_DB_HOST_SHA256`) and prints yes or no, never the host. `no` is
  followed by its reason: for the host, the string is not production's direct one (a branch, the
  pooler, another project); otherwise a setting to remove (a `PG*` variable, an extra parameter).
  Stop either way: `--apply` would refuse. **If production itself moved to another endpoint**, the pin is updated by a PR before the
  sitting goes on, double-checked as an erasure PR. The digest is taken from the host the Neon
  console shows for the production project, never from `$PROD_DB`:
  `read -r PROD_HOST && printf %s "$PROD_HOST" | tr 'A-Z' 'a-z' | shasum -a 256 | cut -d' ' -f1; unset PROD_HOST`.
- No `migration check:` line. One means the checkout and the database disagree; it says which way.
- Record the `PERSONAL` block (step 0b) and the `households not in SEED_PUBLIC_IDS` note.
- **The household is the requester's.** Find the requester's sign-in account (Clerk dashboard →
  Users, by the address step 0 recorded): the block must list that account `here: live`. Mark that
  line `asked: yes` in the ledger (the requester mark, § "How an entry is written"). Not listed, or `here: hidden`: stop. The id in the ledger is not the
  requester's household, and every check after this one would accept it. A household with no sign-in
  account (no `PERSONAL` block, its count line `0`) has nothing to check against: whether to go on is
  decided with the maintainer and recorded in the ledger, and 5b's "no accounts" applies.
- `NOT FOUND` means no household has that id: a mistyped id, or one already erased. Stop.
- **On the apply day's run, everyone owed a day-0 message had one.** The household works as usual
  during the pause, so an owner or an adult athlete can be added after day 0. Run Precondition 1's
  two reads again (the owners' roles, and the adult profiles), add anyone the re-confirmation's answer
  says has turned 18, and compare the result with the mailbox's sent
  mail. A message that came back undelivered does not count as sent. Read the received mail too, and
  again just before step 4: an objection, or a copy asked for and not delivered, is a stop.
  - **A profile listed today that the owner who asked was never asked about:** stop ("On any stop",
    above), ask them, and start the sitting again once they answer.
  - **An owner or an adult athlete who should have been told and was not:** stop. Delete a restore
    branch already cut for today, tell them, and set a new date 7 days on, sent also to everyone told
    on day 0 and to the owner who asked.
  - **Anyone who cannot be told, or any of Precondition 1's stops:** stop, and take it to the
    maintainer.
- **Any `pre-flight (x)` line stops the procedure.** Locate its rows with the letters table below,
  remedy them, and dry run again. Keep the `total` for step 4, where it is typed back; it is a count
  of the family's rows, so it is never written to the ledger.

**The pre-flight letters.** The script prints a letter and a count, never a row. Finding the rows is a
hand read, against the same three CTEs:

Open the read session in the same shell. It needs `psql` 15 or later (`\getenv`; on a Mac,
`brew install libpq`), which Precondition 1's reads need too, so check `psql --version` before day 0. The
connection string never goes on a command line, where `ps` shows it: the host, database and role go
there (none is secret; take them from the Neon console, the host equal to the recorded `target:`),
and the password is read by its own hidden prompt and passed inline, as every other value here is.
Run the `read` line, paste the role's password, then the second command:

```sh
read -rs PROD_DB_PASSWORD
PGPASSWORD="$PROD_DB_PASSWORD" ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" \
  PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=60s' \
  psql 'host=HOST dbname=DBNAME user=ROLE sslmode=require'
```

Its first three lines, before any query; the session is read-only by the server, and these prove it:

```sql
\getenv household_public_id ERASE_HOUSEHOLD_PUBLIC_ID
\conninfo
SHOW transaction_read_only;
```

`\conninfo`'s host must equal the recorded `target:`, and `SHOW` must print `on`. Otherwise `\q` and
stop: the read-only option did not reach the server.

```sql
-- Paste this WITH prefix before each statement below.
WITH h AS (SELECT id FROM households WHERE public_id = :'household_public_id'),
     p AS (SELECT id FROM profiles WHERE household_id = (SELECT id FROM h)),
     b AS (SELECT id FROM program_blocks WHERE household_id = (SELECT id FROM h))
```

| Letter | What it found                                                                                 | Remedy                                                                                                                                                      |
| ------ | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a)    | A prescription target whose athlete and prescription are in different households, either in H | A correction hard-deletes the target (a row about the other family's child, which no writer makes)                                                          |
| (b)    | An entry of an athlete outside H in one of H's sessions                                       | A correction repoints or hides the entry                                                                                                                    |
| (c)    | An entry of an athlete outside H in one of H's supersets                                      | A correction repoints or hides the entry                                                                                                                    |
| (d)    | Another household's entry or prescription on one of H's movements                             | The repoint below, in its own transaction                                                                                                                   |
| (e)    | Another household's workout copied from one of H's                                            | A correction clears only H's link and text on that row: both provenance columns                                                                             |
| (f)    | Another household's session naming one of H's workouts                                        | A correction clears only H's link and text on that session: `workout_id` and `workout_name`                                                                 |
| (g)    | Another household's entry naming one of H's prescriptions                                     | A correction clears only H's link and text on that entry and its superset: `prescription_id`, `prescribed_snapshot` and the superset's `prescription_group` |
| (h)    | An assignment whose athlete and program are in different households, either in H              | A correction hard-deletes the assignment and its weekday rows, which cannot outlive H's athlete or program                                                  |
| (i)    | _Retired from the procedure:_ an entry in another profile's session. A diagnostic, not a gate | None here; see below                                                                                                                                        |
| (j)    | Another household's move recorded by one of H's members                                       | A correction clears only H's link on that move: `moved_by` (the move stays, with no actor)                                                                  |

Every remedy except (d)'s repoint is a **guarded correction** (AGENTS.md → "Start here"), never a
hand write, and the defect that made the row gets its own PR: no writer makes any of these rows. **(e)–(h) and (j) are part of H's erasure,
not a removal on request:** each correction changes only what is H's, its link and its typed text on
the other household's row, or (h)'s row, which cannot outlive H's side of it; nothing else of that
household's row is changed. "Never cleared by us" (the one-workout case) is for removals on request
only _(maintainer, 2026-12-16)_. None
of the queries filters `deleted_at`, because a hidden row still holds its foreign key.

```sql
-- (a) preflight.ts targetsAcrossHouseholds, either side in H.
SELECT t.id FROM prescription_targets t
  JOIN prescriptions x ON x.id = t.prescription_id
  JOIN program_blocks pb ON pb.id = x.block_id
  JOIN profiles pr ON pr.id = t.profile_id
 WHERE pb.household_id <> pr.household_id
   AND (t.profile_id IN (SELECT id FROM p) OR pb.id IN (SELECT id FROM b));
-- (b) preflight.ts strayEntriesInSessions.
SELECT e.id FROM entries e
 WHERE e.profile_id NOT IN (SELECT id FROM p)
   AND e.session_id IN (SELECT s.id FROM sessions s WHERE s.profile_id IN (SELECT id FROM p));
-- (c) preflight.ts strayEntriesInSupersets. `supersets` has no profile column, so the inverse
--     ("a superset of an outside profile") cannot exist; this is the direction that does.
SELECT e.id FROM entries e
 WHERE e.profile_id NOT IN (SELECT id FROM p)
   AND e.superset_id IN (SELECT ss.id FROM supersets ss JOIN sessions s ON s.id = ss.session_id
                          WHERE s.profile_id IN (SELECT id FROM p));
-- (d) queries/movement-ownership.ts, the census's two joins narrowed as movementRefsIntoHousehold
--     narrows them: another household's rows on H's movements. (H's own row on another household's
--     movement is deleted with H, and nothing aborts, so it is not counted.)
SELECT 'entry' AS kind, e.id, m.id AS old, pr.household_id AS other_household_id FROM entries e
  JOIN profiles pr ON pr.id = e.profile_id JOIN movements m ON m.id = e.movement_id
 WHERE m.household_id = (SELECT id FROM h) AND m.household_id <> pr.household_id
UNION ALL
SELECT 'prescription', x.id, m.id, pb.household_id FROM prescriptions x
  JOIN program_blocks pb ON pb.id = x.block_id JOIN movements m ON m.id = x.movement_id
 WHERE m.household_id = (SELECT id FROM h) AND m.household_id <> pb.household_id
 ORDER BY old, other_household_id, kind;
-- (e) preflight.ts workoutCopiesAcross.
SELECT w.id FROM workouts w
  JOIN program_blocks pb ON pb.id = w.block_id
  JOIN workouts src ON src.id = w.copied_from_workout_id
  JOIN program_blocks sb ON sb.id = src.block_id
 WHERE pb.household_id <> sb.household_id AND sb.id IN (SELECT id FROM b);
-- (f) preflight.ts sessionsOnForeign.
SELECT s.id FROM sessions s
  JOIN profiles pr ON pr.id = s.profile_id
  JOIN workouts w ON w.id = s.workout_id
  JOIN program_blocks pb ON pb.id = w.block_id
 WHERE pr.household_id <> pb.household_id AND pb.id IN (SELECT id FROM b);
-- (g) preflight.ts entriesOnForeign.
SELECT e.id FROM entries e
  JOIN profiles pr ON pr.id = e.profile_id
  JOIN prescriptions x ON x.id = e.prescription_id
  JOIN program_blocks pb ON pb.id = x.block_id
 WHERE pr.household_id <> pb.household_id AND pb.id IN (SELECT id FROM b);
-- (h) preflight.ts assignmentsAcross, either side in H.
SELECT a.id FROM program_assignments a
  JOIN profiles pr ON pr.id = a.profile_id
  JOIN program_blocks pb ON pb.id = a.block_id
 WHERE pr.household_id <> pb.household_id
   AND (a.profile_id IN (SELECT id FROM p) OR pb.id IN (SELECT id FROM b));
-- (i) Retired; a diagnostic only (see below). Any household.
SELECT e.id FROM entries e JOIN sessions s ON s.id = e.session_id WHERE s.profile_id <> e.profile_id;
-- (j) preflight.ts movesRecordedAcross: a move whose athlete is in another household than the
--     member of H who recorded it. (H's move recorded by another household's member is H's row and
--     goes with H, so it is not counted.)
SELECT m.id FROM workout_moves m
  JOIN profiles pr ON pr.id = m.profile_id
  JOIN household_members hm ON hm.id = m.moved_by
 WHERE pr.household_id <> hm.household_id AND hm.household_id = (SELECT id FROM h);
```

**Why (e), (f), (g) and (j) stop the procedure although nothing aborts.** Their pointers are
`ON DELETE SET NULL`, so the delete would rewrite another household's row **silently**: (e)–(g)
leave H's typed text (a workout's name, a prescription's snapshot) on another family's child's log,
and (j) erases who recorded another family's move. The
decision is to keep none of H's text (ADR 0007 A2 §8); the (d) repoint's name, below, is the one
exception _(maintainer, 2026-12-05)_. `db:verify` proves each join finds a planted
row (`verify/schema.ts` → FAM-1 4a-i and 4a-ii); it runs on PGlite, so the script's count is the
check against real rows.

**(i) left the procedure** (`PRIV-3` 2b-ii). It finds every entry in a session of another profile. Only
one of its cases stops an erasure — an entry of an athlete outside H in a session of H — and (b) finds
that one. Its other cases do not: an entry of H in another household's session is H's own row and
goes with H, and an entry and a session of two athletes of H both go. Those are app invariants, which
the day resolver guards (`verify/day-plan.ts` → "FAM-1 12a (i)", mutation 242). The letter is never
reused: four code comments still cite "runbook pre-flight (i)" in this sense, and migration (c)'s new
check takes `(j)`.

**The (d) repoint**, because "stop" is not an answer for it: the row is legitimate app data, not
corruption. For each other household's row on one of H's movements, repoint it to a clone of that
movement owned by **that** household — a fresh `newId()` `public_id`, the same `slug` and `name`,
`video_url` and `cues` left NULL, `household_id` = that household; if that household already owns a
movement with the slug and the same `tracking_type`, repoint to that row instead (a different
`tracking_type` stops, below; an `INSERT` that raises `23505` on `uq_movements_household_slug` means
one appeared since the lookup: `ROLLBACK` and look again; on the `public_id` constraint, `ROLLBACK`
and set a fresh `clone_public_id`). ⚠️ The clone's `name` is H's free text, and it may stay with that
household so its log still reads: the one
thing of H's the erasure leaves, as the notice's "Movement names" says _(maintainer, 2026-12-05)_
([data-inventory.md](./privacy/data-inventory.md) §5). It rewrites
another family's rows, so **the restore branch is cut before it**, not only before step 4. It is the
procedure's one hand write, in its own transaction before step 4, rehearsed first. **Before it runs,
confirm on the verified channel that the household still wants to be deleted**, and tell it that a
name it typed may stay with another household because of a fault in the app, never which household,
and that it may stay even if the household cancels afterwards. The copy can then show in that
household's app; nothing here removes it _(maintainer, 2026-12-05)_. Tell the household again at
step 4's re-confirm and at the close-out (step 7). The ledger's
"(d) repoint" field says `ran, N movement(s)` or `none`, never a name. **A cancel after the
repoint:** the copy stays (it is that household's row now, and its records need it); record the
ledger's outcome as `cancelled after the (d) repoint`, and delete the restore branch 7 days after
the last pair's `COMMIT`, with its deleted date, as step 7 does. Remove the requester's address
from the entry at the cancel, with its date: a household never erased has nothing to restore.

It runs in a **write session**: the read session's command without `default_transaction_read_only=on`
in `PGOPTIONS` (keep `statement_timeout`), and the same first lines, where `SHOW` now prints `off`
and `\conninfo`'s host must still equal the recorded `target:`. Run the block below once per (`old`,
`other_household_id`) pair the (d) query returned. Set, with `\set`, that pair, the pair's
`located_entry_ids` and `located_prescription_ids` (its `entry` and `prescription` ids, each
`'{1,2}'`), and `clone_public_id` (a fresh `newId()`). First, the
other household's own movement with that slug, if any:

```sql
SELECT id, tracking_type = (SELECT tracking_type FROM movements WHERE id = :old) AS same_tracking
  FROM movements
 WHERE household_id = :other_household_id AND slug = (SELECT slug FROM movements WHERE id = :old);
```

A row with `same_tracking` true: `\set clone <its id>`, and skip the `INSERT` below. A row with it
false: **stop**, and decide with the maintainer (repointing would change how that household's rows
are logged, sets or a check). None: the `INSERT` makes the clone. Then:

```sql
SELECT pg_backend_pid() AS write_pid;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
INSERT INTO movements (public_id, household_id, slug, name, pattern, unit_default, is_bodyweight,
                       tracking_type, modality, video_url, cues, created_at, updated_at, deleted_at)
  SELECT :'clone_public_id', :other_household_id, slug, name, pattern, unit_default, is_bodyweight,
         tracking_type, modality, NULL, NULL, now(), now(), deleted_at
    FROM movements
   WHERE id = :old
     AND household_id = (SELECT id FROM households WHERE public_id = :'household_public_id')
  RETURNING id AS clone \gset
UPDATE entries SET movement_id = :clone, updated_at = now()
 WHERE id = ANY(:'located_entry_ids'::bigint[]) AND movement_id = :old;
UPDATE prescriptions SET movement_id = :clone, updated_at = now()
 WHERE id = ANY(:'located_prescription_ids'::bigint[]) AND movement_id = :old;
ROLLBACK;
```

Each `UPDATE`'s count must equal the rows located; the `INSERT` must return one row. Any error aborts
the transaction: `ROLLBACK` and start the block again. Then the same block **without its last line**:
read each count again, and type `COMMIT;` only if every one matches; otherwise `ROLLBACK;`, run the
(d) query again (the app can change a row in between), and start over. After the last pair, the (d)
query in the read session must read zero. **No reply to `COMMIT;`** (the connection dropped): the
outcome is unknown, and the pair's `\set` values went with the session (the block's first line
printed its `write_pid`: note it each time). In the read session, first wait until the dropped session has
ended, so its `COMMIT` is decided: `SELECT count(*) FROM pg_stat_activity WHERE pid = <write_pid>`
must read `0` (repeat it until it does). Then `\set` the pair's `located_entry_ids` and
`located_prescription_ids` again, and `clone`: for a reused movement, its id; for a clone, `\set` the
pair's `clone_public_id`, then `SELECT id AS clone FROM movements WHERE public_id =
:'clone_public_id' \gset` (no row: not committed, or gone since; see below). Then:

```sql
SELECT (SELECT count(*) FROM entries
         WHERE id = ANY(:'located_entry_ids'::bigint[]) AND movement_id = :clone) AS entries_moved,
       (SELECT count(*) FROM prescriptions
         WHERE id = ANY(:'located_prescription_ids'::bigint[]) AND movement_id = :clone) AS prescriptions_moved;
```

Both equal to the counts located: the pair committed (its transaction is all or nothing); record it
and go on to the next pair. Anything else, or no clone row: run the (d) query again and act only on
what it lists now; a pair it no longer lists is not run again, and the ledger records that pair's
outcome as unknown.

Then dry run again. The script re-reads (d) under its locks (`preflight.ts`), so a row that lands in
between refuses the apply. ⛔ **Never `UPDATE movements SET household_id = NULL`**:
it promotes this household's text into the global catalog, where every household is served it.

**4. Apply.** Re-confirm on the verified channel (Precondition 1) immediately before, and say so if
the (d) repoint ran (a name it typed may stay with another household).

```sh
EXPECT_ERASED_ROWS=NNN ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" \
  DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct erase-household --apply
```

`NNN` is the dry run's total. The runner's `target:` must equal step 3's. Inside one transaction the script checks the connected
database, the migration ledger (again after the deletes), the seed ids and the global catalog, runs
every pre-flight again under its locks, deletes in the order below, and compares the total with the
variable; any difference rolls everything back. **The proof is its `✓ erased … N row(s)` line, with N
equal to the variable.** Its `PERSONAL` block and its `restore point:` line go to the ledger.
**No `✓ erased` line means the outcome is unknown: step 4b, never "it rolled back".** The runner
prints `✗ REFUSED/FAILED` for both kinds of stop. A **refusal** is a reason the script names (a
pre-flight, a total, a migration, a target): it rolled back; fix what it names and dry run again. A
line `erase-household failed (nothing committed, unless it failed at COMMIT …): <code>` is **not** a
refusal: step 4b.

**4b. If it failed without a refusal** (a dropped connection, a timeout, a failure at `COMMIT`, or a
run still silent two minutes after `mode: APPLY`, which you interrupt with Ctrl-C; the first three
print the `failed (…)` line, and an interrupted run prints nothing, which is 4b all the same), the
ledger records the outcome as **unknown**, and nothing outside the database is touched until it is
reconciled. Re-run the dry run in the same shell. It counts as committed only when all of these hold:
the `target:` equals step 3's, it prints `production pin: yes`, the dry run says `NOT FOUND`, it prints no migration note, and its
households note is step 3's with H removed. Then step 6's list is 0b's, its marks as of that dry run
(the ledger says so), the re-checks decide, and the ledger records the reconciliation and no restore
point; the held restore branch stands in for it.
Found: nothing committed; start again at step 3, and if that later dry run says `NOT FOUND`, the
first apply landed late (a `COMMIT` delivered after the interrupt): reconcile it as above. Anything else: stop until it is explained. A failure that repeats is a bug: fix it forward in a PR,
move the date and tell the family. **Never a hand `DELETE`.**

**5. Cross-check, after the commit.** Not the proof (step 4's line is): the dry run again, same shell,
same `target:`, prints `NOT FOUND`, and its households note is step 3's with H removed. Then
`unset ERASE_HOUSEHOLD_PUBLIC_ID`; the direct string stays for 5b and 6. A households note of zero
live households means H was the last one, and the re-check will refuse. When the note reads
`live 0, hidden 0`, step 6 follows its last-household rule. Any other zero-live note stops 5b's accounts' part and step 6 until it is decided with the
maintainer and recorded in the ledger. Nothing is deleted by default.

**5b. The waitlist and any invitation** (BETA1-G1). **It runs the re-check first** and covers only
the accounts step 6 will delete; a kept account keeps its waitlist entry, invitation and admission. **A household
whose `PERSONAL` block lists no account skips the re-check and step 6**, and the ledger records "no
accounts". Otherwise run the re-check, pasting after the `read` line **every id of the apply's block
(after a reconciled 4b, step 0b's), hidden ones included, in that block's order, on one line
separated by spaces**:

```sh
read -rs ERASE_RECHECK_CLERK_USER_IDS
ERASE_RECHECK_CLERK_USER_IDS="$ERASE_RECHECK_CLERK_USER_IDS" DATABASE_URL_UNPOOLED="$PROD_DB" \
  pnpm --filter @mat-plan/db db:correct erasure-account-recheck
```

It prints positions only (`account 2 of 3: a live membership: yes`), in the order pasted: answer k
is the block's k-th line. **`of N` must equal the block's number of lines; a different N stops.** Its `target:` must equal step
3's and its households note step 5's; a difference stops step 6 until it is explained. A refusal
gives no answer, and no answer permits no deletion, except under step 6's last-household rule. Then,
for each account step 6 will delete:

- remove any Clerk waitlist entry (Clerk dashboard → Waitlist);
- delete every Clerk invitation and every unused admission for **each address that adult was
  admitted at**, and only theirs: the Clerk user's addresses and every address the maintainer's own
  invitation messages to them went to, read in the maintainer's mailbox before those messages are deleted. Run § "Remove an unused admission" (`admit
--remove`, its prerequisites first) once per address, and read each back. A parent re-invited at a
  second address is the common case, and a used admission keeps no email to link the two.

**Read each back** (the entry absent, the invitation no longer listed, any status, the admission gone, for
each address) and record each as a date in the ledger, never the address. A step
that fails is recorded as pending and retried without re-running step 4. **Step 6 waits until all of
5b reads back,** because 5b finds its targets through the Clerk users step 6 deletes.

**6. Delete the Clerk users that the rule allows.** Run the re-check again, immediately before the
Clerk dashboard. **Delete an account only if this re-check says `no` and the apply marked it
`here: live`** (after a reconciled 4b, step 0b's dry run did). Then:

- a `yes` is **kept**: the account is another household's sign-in as well. The ledger records "kept:
  live elsewhere";
- **a `here: hidden` account is never deleted by this procedure**, whatever the re-check says. It
  belongs to someone removed from H before the apply (the mark is as of that run), who is not part of
  the request. The ledger records "kept: not part of the request". Only that person can ask for it to
  be deleted, never the household on their behalf _(maintainer, 2026-12-04 and 2026-12-05)_;
- an account whose answer changed from `yes` at 5b to `no` here, or that 5b's run refused and this
  one answers `no`, goes back through 5b's accounts' part first; one that changed from `no` to `yes`,
  or that 5b's run refused and this one answers `yes`, is kept, and the ledger records that 5b already removed its waitlist entry and invitation;
- **the last household** _(maintainer, 2026-12-05)_: step 5's note read `live 0, hidden 0`, and this
  re-check refuses with its last-household words, `households not in SEED_PUBLIC_IDS: live 0, hidden 0; none of the N account(s) read has a live membership row`,
  with N equal to the block's number of lines (a different N stops, as in 5b). Then no account is a
  member anywhere else, seed and hidden households included. Delete the accounts the apply marked
  `here: live` (after a reconciled 4b, step 0b's dry run), and keep the `here: hidden` ones, as above.
  The ledger records "deleted: last household, no re-check possible" for each. Any other refusal, a
  `hidden` count above 0 included, permits no deletion: the accounts wait, decided with the maintainer
  and recorded in the ledger.

**A removed person asks for their own sign-in account** (the notice offers it; the household cannot
ask for them). Confirm it is theirs: a reply from the address Clerk holds for that account, never
the address the request arrived from. Then, in one shell, the re-check on that one id; delete it in
the Clerk dashboard only on `no`, read back that it is gone, and record the date in the ledger. A
`yes` is another household's sign-in: tell them so, and delete nothing. The hidden membership row
keeps the id until its household is erased.

Clerk dashboard → each account to delete → Delete user, then read back that each is gone (record a
failure as pending, as in 5b). The database delete does not touch Clerk. The notice says which
accounts are kept and why ([notice.md](./privacy/notice.md) → "Deleting your data"). Then
`unset PROD_DB PROD_DB_PASSWORD ERASE_RECHECK_CLERK_USER_IDS` and close the shell.

**Then, the same day:** ["Leaving"](#leaving-the-mailbox-the-read-back-and-every-store-beta1-g1-o5)
steps 1 and 2, the mailbox and the read-back of every store outside the database.

**7. Close out, in two parts.** **When every store reads back:** record completion in the ledger and
tell the household it is done, with the date the held copy will be deleted, pointing them at
[notice.md](./privacy/notice.md) → "Deleting your data", which holds the **single** list of what
remains. Do not restate that list here; one list, one place. If the (d) repoint ran, say again that
a name it typed may stay with another household. **Once the held branch's 7-day window has
passed:** delete the held restore branch, then remove the requester's address from the ledger entry
and record the date, then delete the confirmation thread (received, sent and trash). Neither goes
earlier: a restore inside the window is confirmed through them.

### What the script deletes, and in what order (reference)

The order is child-before-parent and is not arbitrary. It is code in
[`packages/db/src/erasure/graph.ts`](../packages/db/src/erasure/graph.ts) (`HOUSEHOLD_GRAPH`, the 23
rows below, in this order), which `db:verify` holds against the catalog (`PRIV-3` P1 and P2: every
per-household table is in it, child before parent, and every foreign key that does not abort is
accounted for). This table is its reading copy; the row numbers are the "step 11" and "step 13" that
code and migrations cite. `entries` carries FKs to **both** `sessions` and `supersets`, so it precedes
both.

| #   | Table                         | Scoped by                                                                                 |
| --- | ----------------------------- | ----------------------------------------------------------------------------------------- |
| 1   | `entry_set_quantities`        | `entry_set_id` ∈ entry_sets of entries of H                                               |
| 2   | `entry_sets`                  | `entry_id` ∈ entries of H                                                                 |
| 3   | **`entries`**                 | `profile_id` ∈ H — **before 4 and 5**                                                     |
| 4   | `supersets`                   | `session_id` ∈ sessions of H                                                              |
| 5   | `sessions`                    | `profile_id` ∈ H                                                                          |
| 6   | `day_readiness`               | `profile_id` ∈ H                                                                          |
| 7   | `ramp_targets`                | `profile_id` ∈ H                                                                          |
| 7a  | `workout_moves`               | `profile_id` ∈ H **AND** `assignment_id` ∈ 9d's set — **BETA1-G1 (c); before 9b and 9d**  |
| 8   | `prescription_targets`        | `profile_id` ∈ H **AND** `prescription_id` ∈ prescriptions of H                           |
| 8a  | `prescription_quantities`     | `prescription_id` ∈ prescriptions of H — **FAM-1 4b; before 9**                           |
| 9   | `prescriptions`               | `block_id` ∈ program_blocks of H                                                          |
| 9a  | `block_day_workouts`          | `block_id` ∈ program_blocks of H — **FAM-1 4a-i; before 9b**                              |
| 9b  | `workouts`                    | `block_id` ∈ program_blocks of H — **FAM-1 4a-i; before 10**                              |
| 9c  | `program_assignment_weekdays` | `assignment_id` ∈ 9d's set — **FAM-1 5; before 9d**                                       |
| 9d  | `program_assignments`         | `profile_id` ∈ H **AND** `block_id` ∈ program_blocks of H — **FAM-1 5; before 10 and 12** |
| 10  | `program_blocks`              | `household_id` = H                                                                        |
| 10a | `movement_equipment`          | `movement_id` ∈ movements of H — **CAT-3 A1; before 11**                                  |
| 10b | `movement_muscles`            | `movement_id` ∈ movements of H — **CAT-3 A1; before 11**                                  |
| 11  | **`movements`**               | `household_id` = H — **TEN-2a; see below**                                                |
| 12  | `profiles`                    | `household_id` = H                                                                        |
| 13  | **`household_members`**       | `household_id` = H — **AUTH-1 1b; see below**                                             |
| 13a | `admissions`                  | `household_id` = H (an unused create admission names none) — **BETA1-G1 (d)**             |
| 14  | `households`                  | `id` = H                                                                                  |

**Rows 1–7, 7a, 8, 9c, 9d and 12 are also ["Erase one athlete"](#erase-one-athlete-fam-1-step-5)'s
tables** (`ATHLETE_GRAPH`), each scoped there to one athlete. Since `PRIV-3` 3-ii this is the only
step table in this file: a new table an athlete's rows reach (as migration (c)'s `workout_moves`, row
7a, did) gets its row here, and its place in both lists in `graph.ts`.

**Steps 7a, 8a, 9a–9d, 10a, 10b and 13a are lettered, not numbered**, so every "step 11" and "step 14" cited across the
repo still names the same table. A week slot references its workout through a composite FK, and a
workout references its block, both `NO ACTION`: out of order, the delete raises `23503` and the
transaction rolls back (`db:verify` proves both refusals and the order that commits). FAM-1 4b adds
two more `NO ACTION` edges, so step 8a precedes 9 and 9 precedes 9b: a prescription's quantity
refuses the prescription's delete (a **hidden** quantity too, which is why no step filters on
`deleted_at`), and a template prescription refuses its workout's, through the composite FK
`(workout_id, block_id)` (`db:verify` → FAM-1 4b proves both, and the order that commits). FAM-1 5
adds 9c and 9d: an assignment refuses both its block's delete (10) and its athlete's (12), and its
weekday rows refuse its own, all `NO ACTION`, hidden rows included (`db:verify` → FAM-1 5). ADR 0007
A2 §8 lists the assignment tables before `block_day_workouts` and `workouts`; no FK runs between them,
so 9c/9d after 9b is the same order and keeps every step number already cited.

Steps 1 and 2 are redundant with the `ON DELETE CASCADE` on `entry_sets.entry_id` and
`entry_set_quantities.entry_set_id` — written out anyway, because **the counts are the proof** and a
cascade reports nothing.

🔴 **Step 13 (`household_members`) is new at `AUTH-1 1b`, and without it this whole procedure aborts
the same way.** The FK `household_members.household_id → households.id` is `ON DELETE NO ACTION`
(drizzle's default), so a live membership makes step 14's `DELETE FROM households` raise `23503` and
**the whole transaction rolls back** — the household cannot be deleted at all, against
[notice.md](./privacy/notice.md)'s promise that the data is permanently removed. `docs/plan.md` →
`PRIV-3` predicted this class in writing: the `db:verify` proof is _"the only thing that catches a
**19th per-household table** escaping the runbook's hand-maintained delete order"_ — and
`household_members` **is** that 19th table.

⚠️ **`NO ACTION` rather than `ON DELETE CASCADE` is deliberate**, for the reason steps 1-2 already
give: a cascade reports nothing, and **the counts are the proof**. `db:verify` asserts that steps 13
then 14 **commit** and leave zero rows for H; it does not run this whole table. What it proves is the
graph in `packages/db/src/erasure/graph.ts` (`PRIV-3` P1 and P2): every per-household table is in it,
child before parent, and every foreign key that does not abort is accounted for. Rows 7a, 8 and 9d are
`AND` so that a row straddling two households is left and its parent's delete aborts `23503`, instead
of another family's row being deleted (pre-flights (a) and (h) refuse a straddling target or
assignment first; a straddling move is left for that abort).

🔴 **Step 11 (`movements`) is new at `TEN-2a`, and without it this whole procedure aborts.** Migration
`0015` added `movements.household_id` with `ON DELETE NO ACTION`, so from the first non-NULL value the
final `DELETE FROM households` raises **`23503`** and strands the operator mid-procedure. Measured;
`NOT VALID` does **not** disarm it — `NOT VALID` skips the validation scan, it does not skip the
referential triggers. Step 11 must run **after 3 and 9** (`entries.movement_id` and
`prescriptions.movement_id` both reference it) and **before 12/13**.

⚠️ **`household_id IS NULL` rows are NOT H's and must survive** — they are the seeded catalog, owned
by no household. The predicate is `household_id = H`, never `IS NULL OR = H`.

⛔ **Never "fix" an abort here with `ON DELETE SET NULL`, and never hand-type
`UPDATE movements SET household_id = NULL WHERE household_id = H`.** Either one promotes this
household's free text into the **global reference namespace**, where `TEN-2b`'s global-first resolver
then serves it to every other household — the opposite of a deletion. The correct response to a
blocked delete is always to **delete the rows**. `packages/db/src/schema.ts` and `0015`'s header both
say so; this is the step they are pointing at.

⚠️ **Residual, stated so nobody promises more than is true — and `TEN-2c` did NOT close it.** Two
shapes survive a deletion the notice describes as complete, and **`TEN-2c-1`** is what closes them:

1. **A row more than one household references** stays at `household_id IS NULL`. It carries H's typed
   `name`, is **not** selected by `household_id = H`, and therefore survives. (`TEN-2b` shipped **no
   backfill** — deliberately: assigning such a row to one household would, while the non-partial
   constraint lived, force every other household onto the fallback and so manufacture more (d) rows.
   `TEN-2c` dropped that constraint, which is what makes the split **legal**; the split itself is
   `TEN-2c-1`'s, done properly.)
2. **A pre-existing app-authored row nothing references** also sits at `household_id IS NULL` and is
   likewise unselected. Its removal is `TEN-2b-2` (the orphan correction).

Both are also the **read** leak's residual while they sit there: global-first serves a global row to
**every** household. `0017` only stops the set growing, via `movements_global_row_has_pattern`
(`VALIDATE`d by `TEN-2d`'s `0018`, 2026-10-13).

🔴 **And a third, which is this step's own failure mode:** if pre-flight (d) found a ¬H row pointing at
one of H's movements and it was **not** repointed, this `DELETE` raises **`23503`** and strands the
operator mid-procedure. ✅ **`db:verify` now asserts the `DELETE` COMPLETES** — the assertion was
`expectRejectedBy(entries_movement_id_movements_id_fk, …)` until `TEN-2c` inverted it — which proves
the **writer** can no longer produce such a row, **not** that a live database holds none. Do the
(d) repoint before step 4 regardless.

One household today, so none of the three can arise yet; they become real at the invite. ✅
**`TEN-2d` landed 2026-10-13**, so the arc's mechanical gate is discharged and `TEN-2c-1` did not have
to precede it — the census of 2026-10-13 found **zero** rows of all three shapes (35 `movements` rows,
all global, all curated, none household-owned; 0 `TEN-2c-1` input, 0 `TEN-2b-2` input, 0 pre-flight
(d)). `TEN-2c-1` stays open as a **pre-invite re-measure**,
because a dated zero is not an invariant.

**`deleted_at` appears in no `WHERE`.** This is the documented inversion of corrections README rules 2
and 5: for a deletion, existence _is_ the guard, and soft-deleted rows are exactly what must go.

Every FK except the two cascades and four `ON DELETE SET NULL` pointers is `NO ACTION`, so a table
this procedure missed would have aborted the transaction rather than silently orphaning rows; that is
a real safety property, not a hope. The four SET NULL pointers (`workouts.copied_from_workout_id`,
FAM-1 4a-i; `sessions.workout_id` and `entries.prescription_id`, 4a-ii; `workout_moves.moved_by`,
BETA1-G1 (c)) never fire inside this procedure, because their child rows are deleted first (steps 3,
5, 7a, 9b); a cross-household one is what pre-flights (e)–(g) and (j) catch, since SET NULL would rewrite it silently — and
`movements.household_id` is exactly that property firing, which is why step 11 exists.

A `40P01` (a deadlock with an app write on the same athlete) has rolled the whole transaction back;
re-run the dry run, then the apply. `PRIV-3` 2a's core (`src/erasure/erase.ts`, which the script runs) locks programs
before athletes, the program writers' order, so it cannot deadlock with them (except on a program
created while it runs); it can still deadlock with a log write (which takes the session before the athlete), or hit its `lock_timeout`. Postgres
aborts one side; if it is the erasure, re-run from the dry run.

### Safety

One transaction, the script's, so a partial failure rolls back whole; the one outcome it cannot
report is a failure at `COMMIT`, which is step 4b. Targeted by `public_id`. Idempotent by nature — a
second run finds nothing and says `NOT FOUND`. Every FK into these tables is `NO ACTION` except six, each
named with its guard in `NON_ABORTING_EDGES` (`packages/db/src/erasure/graph.ts`): two cascades
(`entry_sets`, `entry_set_quantities`) and four `SET NULL` keys guarded by pre-flights (e), (f), (g)
and (j). So a table this procedure missed aborts the transaction rather than silently orphaning rows.

**Blast radius is one household.** Steps 7a, 8 and 9d are the three predicates that name two
parents, and each requires both to be H's (`AND`). A row straddling two households is therefore left, the delete
of its parent aborts `23503`, and the whole transaction rolls back: it fails closed rather than
deleting another family's row. Pre-flights (a) and (h) find a straddling target or assignment before the
transaction does; a straddling move (step 7a) has no letter yet and is found only by that abort.

### The deletion ledger

`OPS-3` needs this too, for per-household restores. **One ledger, not two** — a point-in-time restore
inside the window would otherwise quietly resurrect deleted rows, and replaying the ledger is what
makes a deletion stick.

**Where it lives: outside git, and outside the restorable database** — with the operational
credentials, as a plain text file outside any synced or backed-up folder. It must not go in `docs/`, in the corrections **Applied** table, or anywhere else in this
repository: _"household X asked to be deleted on date Y"_ is personal data about an identifiable
household, and this repo is public and permanent.

| Field                            | Why                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Request date                     | The clock for the 7-day window                                                                             |
| Household `public_id`            | The target, never a name                                                                                   |
| **Requester's address (step 0)** | The owner's sign-in address that confirmed it: the only channel a restore uses; removed as Retention says. |
| Requester (step 0)               | `owner` or `maintainer`; never a name: only that requester may ask for it back. A `member` entry: below    |
| Grain                            | `household`; the athlete and item sections write their own, and `member` is below                          |
| Sign-in accounts (step 0b)       | The last dry run's `PERSONAL` block, ids with both marks: step 6's list                                    |
| Apply date                       | What `OPS-3` replays against                                                                               |
| Outcome (step 4)                 | `committed`; `unknown`, then 4b; or `cancelled after the (d) repoint`                                      |
| Restore point (step 4)           | The apply's `restore point:` line: where `OPS-3` restores to                                               |
| Account re-checks (5b, 6)        | Each date and each account's answer; then each deleted, or kept and why                                    |
| Target host (step 3)             | The production endpoint the runs printed; never the string                                                 |
| Production pin (step 4)          | The apply's `production pin: yes` line, and the checkout's commit                                          |
| Households notes (steps 3, 5)    | The two counts the re-checks are compared with                                                             |
| (d) repoint (step 3)             | `ran, N movement(s)` or `none`; never a name; the household was told                                       |
| Full copy (step 1)               | Delivered on a date, or declined                                                                           |
| Restore-branch-deleted date      | Proof the held copy is gone                                                                                |
| Export outcome (fresh start)     | K15: the in-app export and full copy, each taken or declined at the go                                     |
| Branch name and expiry           | Which held copy exists, and until when                                                                     |
| Waitlist and invitation cleared  | The date, or "none found"; never an address                                                                |
| **Target line**                  | `target: household <public_id> <state>`: what a restore must respect                                       |
| Requester mark (step 3)          | `asked: yes` on the requester's account line, if listed                                                    |
| Reversal (`OPS-3` only)          | `reversing` date and how it was confirmed; `reversed` and the restore's commit time                        |
| Address removed (step 7)         | The date the requester's address left the entry, at branch deletion, or at a cancel                        |
| `source:` lines (`OPS-3` only)   | The held branch's endpoint label, added at a restore sitting                                               |

**No names, no email bodies, no counts of a child's rows.** The invariant `OPS-3` must honour: a
per-household restore **replays this ledger before the data is served.**

#### How an entry is written

`OPS-3`'s restore reads the ledger file as text (`packages/db/scripts/restore/ledger.ts`) and refuses
a file it cannot read exactly, so every entry at every grain (this section, the athlete's and the
item's) is written this way:

- **The file is plain lines.** Each entry opens with the line `### Ledger entry`, optionally
  followed by a space and the request date. No other line in the file is a `###` heading or names a
  ledger entry: group entries under `##` headings if at all. New entries go at the end: the reader
  takes the file oldest first. No code block, no HTML comment, no
  invisible character (paste ids as plain text, not from a rich-text editor).
- **Fields are `Name: value` lines**, one per line, named as the grain's table names them.
- **Exactly one target line per entry, at the start of its line:**
  `target: <grain> <public_id> <state>`, nothing before it and nothing after the state. `<grain>` is
  `household`, `athlete`, `program`, `workout`, `item` (a household-typed movement) or `member` (an
  adult's membership of a group). The `public_id` is the one the entry is about, as the dry run printed it: **canonical**, lower case and
  dashed. The reader refuses any UUID-shaped token that is not, wherever it is in the file. The
  requesting household, kept copies and program answers are ordinary fields, never a second target.
- **No other line starts with the word `target` or `source`**, except the `Target host` field and
  the `source:` lines below: a line that starts like one and does not parse refuses, so a typo never
  hides a target. **An id followed by a state word reads as a target line too**: write answers as
  `keep` or `remove` and an outcome in its own field, never `<id> removed`.

| State       | When                                                                                                                                                                                                                                                           |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pending`   | Nothing is removed yet: the request is recorded and waiting, the outcome is `unknown` until its read-back, or a removal is `refused: asked again` or `held: maintainer`                                                                                        |
| `removed`   | The apply committed (outcome `committed`, or `unknown` read back as committed)                                                                                                                                                                                 |
| `renamed`   | A typed item's name was replaced on its logs (Q12); the item still exists                                                                                                                                                                                      |
| `reversing` | Household only: a restore is authorised by the owner who asked, confirmed through the entry's address (the maintainer, for the maintainer's own household), and not yet read back. Written with the date and how it was confirmed before the restore's dry run |
| `reversed`  | Household only: the restore's `--apply` printed its commit line and a dry run since refused "already holds the household". Written with the commit time                                                                                                        |

A cancelled or withdrawn request's entry is deleted when its grain says so; one that is kept for
its restore branch (`cancelled after the (d) repoint`) stays `pending`, since nothing it names was
removed. A `pending` or `renamed` line naming something in the household (a membership apart) refuses the restore, for
as long as it lasts. No edit to that line may clear it (the reader also refuses `reversed` on a non-household line): the request is finished or withdrawn by its own
procedure first, or the household is not restored. `reversing` and `reversed` are never written on
an athlete, program, workout, item or member line.

- **A `member` entry** records that an adult was removed from a group, so that a restore of the whole
  database can take their access away again ([plan](./plans/member-1-remove-an-adult.md) → D6). It is
  written by ["Remove an adult from a group"](#remove-an-adult-from-a-group-member-1), step 4. It holds the request date, the
  household's `public_id`, `Requester:` (`owner` for another admin of the group, `self` for the adult
  who is leaving, or `maintainer`), the apply date (UTC), and `target: member <public_id> <state>`, the
  membership's own id. From `MEMBER-1` PR 4 it also lists the deletion requests the removal cancelled,
  each deleted from the entry once everyone is told. **Never an address, an account id or a name.** Its state is
  `pending`, written with the apply date just before the apply, then `removed` once a dry run shows the
  adult is out; never `renamed`, which the reader does not refuse here. It does not stop the
  restore of one household, which copies no membership. A `member` line holding the id of something that
  restore does bring back (the household, an athlete, a program) was written at the wrong grain, and
  refuses.
- **`source:` lines** are written only at a restore sitting (`OPS-3`), on the household's own entry:
  `source: <endpoint label>`, the `ep-…` endpoint id alone (the held branch's host name is written nowhere), read from the held branch's own console page once compute is
  attached, never with `-pooler`, one line per branch the restore reads (a child cut for
  the schema remedy gets its own). The restore refuses a source whose label is not on the entry.
- **The requester mark**: in the account block written at step 3, the requester's line ends with
  `asked: yes` (the account whose verified email is the entry's address, the one step 3 identifies).
  Not `requester:`, which `erase-athlete` prints for another meaning. At most one line carries it;
  if the requester's account is not in the block, write the field `Requester account: not in the
block`. A restore binds only that account, or the account with the entry's address (§ "The
  bind").
- **Backfill.** An entry written before this format gets its `### Ledger entry` heading and its target line (and, for a household, its
  requester mark) before the next restore sitting or replay; one whose retention has passed is deleted
  instead. ⚠️ **The reader finds an entry only by its heading**, so it cannot see an entry that has
  neither heading nor target line: its ids are read as mentions of the entry above, and a missed
  backfill lets a restore through. Before a restore sitting or a replay, read the file top to bottom:
  every entry opens with `### Ledger entry`, and nothing but `#` or `##` headings sits above the
  first one.

⚠️ **The ledger is itself personal data, and it is the one new store this procedure creates.** A
household `public_id`, Clerk user ids and an email address are data about an identifiable family,
and the entry is a permanent record that **this household asked to be deleted** — which is precisely
the kind of thing someone asking to be deleted does not expect to be kept. It is held because
`OPS-3` cannot make a deletion survive a restore without it, and that is the only reason.

- **Retention: 7 days and 6 hours after the apply, at every grain** (after the restore's commit for
  a `reversed` entry), then delete the entry. A `reversing` entry is never deleted by date: it is
  kept until its read-back settles it, `reversed`, or the household absent and the line back to
  `removed`. **The requester's address is removed sooner, in every state:** when the held restore
  branch is deleted (step 7), recorded as "Address removed"; for a request that never reaches the
  apply, when it is cancelled: with the entry, or, for one `cancelled after the (d) repoint` (whose
  entry stays for its branch), from the entry at the cancel, since a household never erased has
  nothing to restore. A restore sitting reads the ledger where it is and
  makes no copy of the address (§ "The sitting", step 3). A restore and its bind finish inside the branch's
  window; a restored household not yet bound when it ends is erased again, or the maintainer
  decides. **A request whose re-confirmation goes unanswered lapses** 7 days after it was sent:
  nothing is deleted, the entry and its address go, and the requester is told _(maintainer, 2026-12-17, erasure-40)_. A request paused by another owner's or an adult athlete's
  objection keeps its entry and address, with no date limit, until the maintainer decides: it
  resumes, or is cancelled and both go. So does a request **stopped for the maintainer** because
  someone who must be told cannot be, or it is not clear who must be (the stops in Precondition 1 of
  Delete a household and of Erase one athlete, and step 3's apply-day check).
  **A request that never reaches the apply (cancelled, objected to and then withdrawn, or lapsed)
  has its mail deleted at once**: its email threads (received, sent and trash, day-0 messages and
  objections included), the emailed full copy, which is a separate message, never on a thread, and
  any copy of it on the operator's machine, as Leaving step 1 deletes them on an apply day. That happens at the cancel, the withdrawal or the lapse, whether or
  not the entry goes then: one `cancelled after the (d) repoint` keeps its entry for its branch, as
  above, and loses only its address at the cancel _(maintainer, 2026-12-17)_. No branch of production outlives 7 days from the point
  its data was taken from (§ "Cut a Neon RESTORE branch"), and a branch can be cut from a point at
  most 6 hours back (Neon's point-in-time window), so after that no copy can bring the target back
  and the entry protects against nothing. A `pending` entry is kept as its grain's procedure says,
  then 7 days and 6 hours after any apply. **An entry holding a `<public_id> clear the name` answer
  that has not run is kept** until that name is cleared (`PRIV-3` 3c's `clear-copy-names` writes
  `cleared: <date>` against the answer, as the hand program case does; then 7 days and 6 hours after
  that apply), or that copy is removed, or the household withdraws the answer (then deleted at once,
  or 7 days and 6 hours after the entry's own apply if that is later), or the household is erased
  (its copies go with it; then deleted with the household's own entry, never before it). **If the household is then put back, the answer stands again**: the entry is not deleted with the household's `reversed` one, but kept as if the household had never been erased, until the name is cleared, the copy is removed or the answer is withdrawn _(maintainer, 2026-12-23)_. This holds
  every such entry written since `PRIV-3` 3b-ii (2026-12-10): none is deleted by date while its
  answer waits _(maintainer, 2026-12-10, `lane/erasure/3c-retention`)_. ⚠️ **The hold has no date
  limit** while `clear-copy-names` is not built: it stays open until 3c-iii ships _(maintainer,
  2026-12-11)_. **A household request cancelled before anything was
  written** (in the 7-day pause, before the (d) repoint) has its entry deleted then; a `cancelled
after the (d) repoint` entry is deleted 6 hours after its restore branch's recorded expiry (7 days after the last repoint pair's `COMMIT`).
  **A `member` entry** is deleted 7 days and 6 hours after its apply like the rest, and at once if the
  removal is undone (a replay would otherwise remove that adult again), or if the apply refused or never
  ran and a dry run shows the adult is still in through the same membership ("Remove an adult from a group", step 5; never on a database restored since the entry was written, or
  while the outcome is `unknown`: that goes to the maintainer). **Delete the emails about the removal by hand**, sent,
  received and in the trash: with the entry, or at once if the request is refused or withdrawn. Both are
  kept while an objection waits on the maintainer or an undo is under way, and the mail while the request
  waits too. ⚠️ By hand:
  nothing enforces it.
  Keep only a dateless count if you want to know how many deletions have been run.
- Disclosed in [notice.md](./privacy/notice.md) → "Deleting your data" and listed in
  [data-inventory.md](./privacy/data-inventory.md) §8 (a `member` entry
  has its own row in the notice's "How long we keep it"). It is not a secret kept from the household; it
  is a record held briefly on their behalf.

---

## Erase one athlete (FAM-1 step 5)

**When:** the household asks for one athlete's data to be removed, not the whole household's.
[privacy/notice.md](./privacy/notice.md) → "Deleting your data" promises it.

**Why a script and a procedure:** the app cannot delete an athlete. The database part is a guarded
script, `erase-athlete` (`PRIV-3` 3-ii), which counts, refuses and deletes in one transaction; the
decisions (who asked, which profile is theirs, what happens to the programs only they were on) and
the parts outside the database stay with the operator, step by step below. No step types a `DELETE`.
Read ["Delete a household"](#delete-a-household-and-everyone-in-it-priv-1) first: this section runs
the same script skeleton at athlete grain, reuses that section's sitting, read session, delete order
and ledger, and says only what differs.

**A program's "remove" runs in the same sitting, right after the erasure (step 5a).** The script
erases the athlete's own rows and nothing of the household's. A program the household answers
"remove" for at step 1 is removed by a second guarded script, `remove-programs` (`PRIV-3` 3b), once
the athlete's erasure has committed and been cross-checked, under the same merge freeze. Nothing the
household answers holds the erasure up. **An adult's own request never waits on the household's
answer** _(maintainer, 2026-12-07)_: when it comes after the apply, step 5a runs then, in a sitting of
its own. The owner cannot cancel an adult's request, so cannot hold it up either. A "remove" for a
copied workout or a typed item (report parts 2 and 3) is recorded at step 1 as ["Remove one program,
workout or typed item on request"](#remove-one-program-workout-or-typed-item-on-request)'s own
request, and the copy or item is removed by that section's script (`remove-workout` or
`remove-item`, `PRIV-3` 3c-ii) once the athlete is erased (step 5), or by its hand transaction when
the household, told who, accepts changing its own athletes' data. An entry still recorded as `waiting` (the outcome this
section used before 3b): tell that household the removal is now built, and run step 5a for it.

### ⛔ Preconditions

1. **Who may ask** _(maintainer, 2026-11-16)_:
   - **the household owner**, confirmed on the verified channel, exactly as the household delete's
     precondition 1; the owner who asked may cancel during the pause (outcome `cancelled`, in the
     ledger below). **Every other owner is told on day 0, whatever the athlete's age** _(maintainer,
     2026-12-17: #1120 item 4 for 13–17; `process/adult-profile-erasure-notice` for 18 or older)_.
     Find the other owners as that
     section's "Other owners are told on day 0" says, its dry run being `erase-household`'s for the
     requesting household (Delete a household step 3, read-only): only `here: live` accounts whose
     step-0 role is `owner`, and nothing from either read is written to this entry. Then write to
     each as that paragraph says, with the athlete as their profile link
     (`/p/<public_id>`, which a member opens in the app to see who it is), never a name. Replying
     objects, and an objection pauses the request and goes to the maintainer.
     **When the profile is `kind = 'adult'` (18 or older), the adult is told on day 0 too**, at the
     address their sign-in account uses, in their own message, on the same terms: what was asked, the
     date, that replying objects, and not who asked. **Read the kind from the `kind:` line of the
     first dry run (step 1), never from the request, and before any day-0 message, scheduled date or
     full copy:** the kind decides who is told and where a copy may go. Which account is the adult's
     comes from the asking owner, picked from the same household dry run's `here: live` accounts, and
     is looked up in the Clerk dashboard (Users). **An adult with no sign-in account, or whose
     account is not `here: live` in this household,** has no address we may write to: stop before
     day 0 and take it to the maintainer (the entry is kept as Retention says for a request stopped
     for the maintainer);
   - **an adult athlete, about their own profile.** Nothing in the database links a profile to a
     person, so **an owner confirms, on the verified channel, which profile is theirs**, and the
     profile must be `kind = 'adult'` (step 2). **The adult then confirms twice,** with the request
     and again at the pre-apply re-confirmation, **at the address their sign-in account signs in
     with**, written to and answered as Delete a household → Precondition 1's owner arm (Clerk
     dashboard → Users) _(maintainer, 2026-12-17, #1120 answer 3; it replaces the 2026-12-01 "address
     they first wrote from" rule)_. Which account is theirs, the owner says when confirming the
     profile, from the household dry run's `here: live` accounts. **An adult with no sign-in account,
     or whose account is not `here: live` in this household, is not handled here: stop before day 0
     and take it to the maintainer**, who decides case by case, as for an owner's request about such
     an adult _(maintainer, 2026-12-17, #1123 round 1: one rule for both, no account means the
     maintainer decides; it replaces #1120 answer 3's owner-vouched address)_.

     **One exception: an adult who was removed from this group, or left it,** and asks about their own
     record _(maintainer, 2026-12-29)_. What changes for them, and nothing else does:

     - **Find the group from their own account:** step 0's query with `m.deleted_at IS NOT NULL`, whatever
       the role. More than one row goes to the maintainer. Their `here: hidden` mark is accepted.
     - **Who confirms which profile is theirs:** an admin who did not ask for the removal. The maintainer
       does instead when there is no such admin, or when the removal's ledger entry and mail are already
       deleted, because nothing then says who asked. Step 0 then takes the group from that hidden
       membership, and step 3's first statement runs for the adult's own account, with
       `m.deleted_at IS NOT NULL` and without the role.
     - **They may have the full copy without the erasure.** Run step 1's first dry run for its `kind:`
       line, which must be `adult`. **Tell the adult first** that each admin will be
       told and that the copy may wait 7 days. Then tell each admin as this arm says, with the profile's link, and **send the
       copy only once every admin has replied, or 7 days after they were told**. Before sending it, look up the
       group's admins again: anyone who became one since is told now, and the same wait starts for them. Take both ids from the
       query above and the confirmed link, because this writes no ledger entry. The message that
       carries the copy says that we delete ours 7 days after sending it. Delete the thread, the emailed copy and any copy on your
       machine once the adult confirms they have it, or 7 days after it was sent, whichever is first. If no
       copy is sent, delete them as soon as the request is withdrawn or decided.
     - **A reply from any admin that the profile is someone else's stops the request for the
       maintainer,** and no copy goes out.

     When an admin asks to erase the record of an adult who has left, the maintainer's decision above
     includes writing to that adult first, at the address their account signs in with.

     Never on whatever address asked. **The adult's full copy (step 1) goes only to that sign-in
     address.** **Each owner is told before anything happens, and
     none can cancel**: only the adult can _(maintainer, 2026-11-16; each owner, not one,
     2026-12-17)_. Find the owners and write to each as the first arm's "Other owners are told on day
     0" does, their message saying what was asked, the date, and that only the adult can cancel it.
     Nor can the household's answer about a program hold it up _(maintainer, 2026-12-07)_.

   **An owner asking to erase their own adult profile** is an `adult` request, this second arm: they
   confirm at their own sign-in address, are sent no day-0 "replying objects" message, and no other
   owner can object _(maintainer, 2026-12-17, #1123 round 1)_.

   ⚠️ **Both arms rest on an owner's word about who the adult is** _(maintainer, 2026-12-17: accepted
   for Beta 1; `ID-1` owns a stronger binding)_. Nothing in the database links a profile to a person,
   so an owner picks the adult's sign-in account from the household's `here: live` accounts. A wrong
   pick tells, or confirms with, the wrong person. On an owner's request the other owners' and the
   adult's day-0 messages are a partial check; **on an adult's own request there is none**: nobody can
   object, and an owner who names another account they control receives the full copy there.

   Either way: the notice of a date and a way to cancel, the 7-day wait, the re-confirmation, and a
   Neon restore branch held 7 days, as the household delete. `OPS-3`'s rehearsal is a precondition of
   the first real erasure of an outside family's athlete, as it is of the first such deletion; the
   maintainer's own family's does not wait for the drill (Q7, 2026-11-18); its 7-day pause,
   re-confirmation and restore branch still apply.

2. **A seeded athlete is not erased here.** The script refuses a profile whose `public_id` is in
   `SEED_PUBLIC_IDS`, live or hidden, and names ["A household or athlete with a seed id
   (`OPS-2`)"](#a-household-or-athlete-with-a-seed-id-ops-2): it is removed with the seeded household
   by `CAT-3`'s fresh start. Production's seed no longer writes profiles (`OPS-2` PR 1), but older
   seed code could put one back. A **hidden** seed profile in any other household goes with its
   household: "Delete a household" checks only the live profiles for seed ids, so it erases a hidden
   one with everything else. An athlete added in the app is unaffected.

### Steps

The procedure runs one entry of `db:correct` (`packages/db/scripts/corrections/registry.ts`),
`erase-athlete`, behind the household entry's gates: the **direct** string only, a local target
refused, `--apply` only against production's pinned host, and the migration ledger checked against
the checkout. The dry run prints the steps this section must be done to before `--apply`, and the
apply the one that comes after: they point here and restate nothing. **What it prints about the
athlete stays in the operator's terminal**: the name and the id tail under `COMPARE WITH THE REQUEST
— record nowhere` are written nowhere, the ledger included, and the programs under the programs
heading go to the household and the ledger as ids only, never a name (corrections README rule 9).

**0. Record the request** in the ledger (below): the athlete's profile `public_id`; who asked,
`owner` or `adult` (Precondition 1); and the requesting household's `public_id`, **taken from the
sign-in of the owner who confirmed the request** (for an adult's own request, the owner who confirmed
which profile is theirs), never read off the profile row or the profile link the request names (a
mistyped or forwarded link is another family's athlete, and every check after this one would accept
its household). Find the sign-in account of the owner who confirmed the request (Clerk dashboard →
Users, by the sign-in address they confirmed from), and read its live membership in a read-only session, the account's id by
hidden prompt (`psql` 15 or later; the host, database and role from the Neon console's production
project, as the read session below):

```sh
read -rs REQUESTER_CLERK_USER_ID
read -rs PROD_DB_PASSWORD
PGPASSWORD="$PROD_DB_PASSWORD" REQUESTER_CLERK_USER_ID="$REQUESTER_CLERK_USER_ID" PSQL_HISTORY=/dev/null \
  PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=60s' \
  psql 'host=HOST dbname=DBNAME user=ROLE sslmode=require'
```

```sql
\getenv requester REQUESTER_CLERK_USER_ID
\conninfo
SHOW transaction_read_only;
SELECT h.public_id, m.role FROM household_members m JOIN households h ON h.id = m.household_id
 WHERE m.clerk_user_id = :'requester' AND m.deleted_at IS NULL;
```

`SHOW` must print `on`. One row, its role `owner`: its `public_id` is the requesting household's;
record it. No row, a `member` role, or anything else: stop, and take it to the maintainer. Then `\q`
and `unset REQUESTER_CLERK_USER_ID PROD_DB_PASSWORD`. The account's id is not recorded (the ledger has
no field for it); step 3 reads it again, the same way, and checks it.

Erasing an athlete deletes no sign-in account. If an
adult athlete also asks for **their account** to go, delete their Clerk user by the Clerk-dashboard
half of the household delete's step 6 (the dashboard, then the read-back; it has no apply mark to
check), and record its id at the ledger first; their `household_members` row is hidden by
["Remove an adult from a group"](#remove-an-adult-from-a-group-member-1), asked by themself and **run before the
Clerk user is deleted**, which it needs to find. If it refuses because they are the group's last admin, their account
is not deleted either: another adult joins first, or the group asks to be deleted. The row keeps its `clerk_user_id` and their 13+ statement (`audience_statement_version`,
`audience_statement_at`) until the household goes.

**1. The export, and the household's answer for each program.** **Run the first dry run (below)
before anything goes out:** its `kind:` line decides who is told on day 0 and where a full copy may
go (Precondition 1), so no day-0 message, scheduled date or copy is sent before it is read. Then
offer the athlete's export, in the app (`/p/<profileId>/export`, which only the household's owner can
download), and the full copy on request, **including hidden rows**, delivered on the verified channel: the owner's for a 13–17
athlete; for an adult athlete, **only the address their sign-in account uses**, the one Precondition 1
confirmed, for an adult removed from the group too. **A hidden athlete (`deleted_at` set) has no in-app export** (an archived one still does),
so for one offer the full copy outright, and record it delivered or declined before step 4.
Afterwards there is nothing to export.

**Before day 0, run steps 2 and 3 once to get the list, and go no further.** That first
dry run writes nothing; the merge freeze is for the apply day's sitting, so check only that no
`migrate.yml` run is in progress, and close the shell once the questions below are read (step 2's
"on any stop"). Under
`PROGRAMS ONLY THIS ATHLETE WAS ON — ids for the keep-or-remove answer; the ledger keeps ids and
answers only` it lists the `public_id` of each of the household's programs that only this athlete was
ever on (every assignment, open, closed or hidden, is theirs), or `none`. Program text and targets
belong to the household and stay, but one written for this athlete alone can hold their prescribed
loads and an instruction about them. Put the list to the household on the verified channel, each
program as its link (`/programs/<public_id>`, which a member opens in the app to see which one it
is), and ask, for each: keep, or remove. Ask, with it, report parts 2 and 3 (below step 3): a workout copied out of
such a program into another program, and an item the household typed that nothing would use once the
athlete is gone. Record each program's answer in the ledger by its `public_id`. Before a "remove" is
taken, offer the household the program's full copy, as the hand program case does. A program's
"remove" is step 5a's list; its removal gets a ledger entry of its own (below). Each program in the
list is marked `removable: yes` or `removable: no` (step 3 says what a `no` means and what to tell the
household). A "remove" for a copy or an item is not written to this entry. Record each such removal **at once, when the household answers**, as step 0 of ["Remove one
program, workout or typed item on request"](#remove-one-program-workout-or-typed-item-on-request): its
own ledger entry, marked `follows an athlete erasure` with this request's date (never the profile's
`public_id`), with the answer and the `public_id` of the program, of the item, or of the copy: the
copied workout (part 2's `copy_workout`), or `copy_program` when the household asks for the program
it was copied into to go. Once step 5 is done, run
that section from its step 2. If this erasure is withdrawn, ask whether that removal still stands; if not, its entry is deleted
then.

**2. One sitting, one shell**, as the household's
[step 2](#delete-a-household-and-everyone-in-it-priv-1): a checkout of `main`, each value read once
by hidden prompt and passed inline, never `export`ed, one line at a time, no comment inside the
block. First the household's `public_id`, then the athlete's, both from the ledger (step 0); then
production's DIRECT (unpooled) string, from the Neon console; then the requester's Clerk id, as step 0
found it, for step 3's check.

```sh
read -rs ERASE_HOUSEHOLD_PUBLIC_ID
read -rs ERASE_ATHLETE_PUBLIC_ID
read -rs PROD_DB
read -rs REQUESTER_CLERK_USER_ID
```

`ERASE_REQUESTER` is typed inline on each command as `WHO` below, and is not secret: the ledger's
requester (step 0), `owner` when the household's owner asked, `adult` when an adult athlete asked
about their own profile. Under `adult` the script reads the profile's `kind` and refuses unless it is
`adult`. The two ids stay set until step 5 unsets the athlete's.
**From step 3 to step 5, merges to `main` are frozen**, and **before step 4** come the
re-confirmation (Preconditions), step 1's export delivered or declined and every listed program
answered (on an adult's own request, put to the household: the apply does not wait for the answers,
and a "remove" given later is its own request, as step 1 says), and a restore branch cut with **no compute**, all as the household's step 2 says. **On any
stop, and whenever the shell is lost:** for a pre-flight stop, locate its rows first (below); then
`unset ERASE_HOUSEHOLD_PUBLIC_ID ERASE_ATHLETE_PUBLIC_ID ERASE_REMOVE_PROGRAMS EXPECT_ATHLETE_ID_TAIL PROD_DB PROD_DB_PASSWORD REQUESTER_CLERK_USER_ID`
and close the shell. To resume, `read -rs` the four values again; the first command's `target:` must
equal the recorded host.

**3. The dry run.**

```sh
ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" ERASE_ATHLETE_PUBLIC_ID="$ERASE_ATHLETE_PUBLIC_ID" \
  ERASE_REQUESTER=WHO DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct erase-athlete
```

(`WHO` is `owner` or `adult`, step 0's.) It reads in one read-only snapshot and writes nothing. Then:

- **Check the runner's `target:` host against the production project's endpoint in the Neon console,
  and record it.** Steps 4 and 5 must print the same host.
- **`production pin: yes`**, before any `--apply`, exactly as the household's step 3 says. `no` is
  followed by its reason (not production's direct string, or a setting to remove): stop. Under `no`
  the script prints counts, the kind and the requester, never the name, the tail, the programs or their digest.
- No `migration check:` line. One means the checkout and the database disagree; it says which way.
- **The household is the requester's.** Open the read session (below) and run its first statement:
  the requester's sign-in account must be a live `owner` of the household the script was given. `0`:
  stop. The household id is not the requester's, and every check after this one would accept it.
  The check belongs to the request's own sittings: on a replay from the ledger (`OPS-3`), the
  recorded household id stands, and its `committed` outcome records that this check passed before the
  apply.
- **Compare with the request, and copy nothing.** The script prints `kind:` and `requester:` (`WHO`,
  which must be the ledger's) on their own lines, and under
  `COMPARE WITH THE REQUEST — record nowhere` the athlete's `name:` and `id ends:` (the last 8
  characters of the profile's `public_id`). Each must match the request: the name is the athlete it
  named, the tail ends the profile id it gave, and, for an adult asking about themself, the kind is
  `adult`. Any mismatch: stop. Write the name and the tail nowhere, the ledger included; step 4 asks
  for the tail again at a hidden prompt. **On the apply day's run:** under `requester: owner`,
  whatever the kind, the mailbox's sent mail holds no day-0 message for an owner that the household
  dry run and role query list today (Precondition 1), or, for `kind: adult`, none to the adult at
  their sign-in account's address: stop, and take it to the maintainer. Under `requester: adult`,
  the same for each other owner listed today (their day-0 message, which no reply turns into an
  objection), and the adult's two confirmations come from their sign-in account's address: any
  missing, stop, and take it to the maintainer.
- **A kind refusal goes to the maintainer.** Under `ERASE_REQUESTER=adult`, a profile that is not an
  adult's refuses:
  `ERASE_REQUESTER is adult but this profile is not an adult's: stop and take it to the maintainer; never re-run it as owner; nothing erased`.
  Do as it says. A child's erasure is the owner's own request, confirmed with the owner; it is never
  reached by re-running this one as `owner`.
- **The programs.** The list under the programs heading must be the one put to the household at
  step 1 (the ledger's). A program not on it is asked about before step 4 (on an adult's own request,
  asked, not awaited); one gone from it needs no answer. Keep the `programs digest:` value for step 4.
  Each id is followed by `removable: yes` or `removable: no`: whether step 5a could remove it once
  this athlete is erased. A `no` means someone else's data refers to it: another athlete is (or was)
  on it, has a target on it or logged against it, or another household holds a copy of its workout.
  **Before telling the household anything about a `no`, run the hand program case's STOP 1 for it**
  (["Remove one program"](#remove-one-program-workout-or-typed-item-on-request) → "A program"): a
  row there is another household's, goes to the maintainer only, and is never told to the requester
  or written to the ledger. The household is told nothing for that program; if they answered
  "remove", it leaves step 5a's list, and its removal entry is `held: maintainer`. **That row is never
  cleared by us** (the workout case's rule, in "Remove one program, workout or typed item on request"):
  step 5a runs for the program only once the row is gone by that household's own doing, or the
  removal is done by hand, only with that household's say; until then the hold runs as ["The ledger,
  at item grain"](#the-ledger-at-item-grain) → "A hold has a limit" says. Otherwise tell the household only that it cannot be removed with the
  athlete, and offer to keep it, or the hand program case (told who, accepted). Which check made it
  `no` is read after step 4, in step 5a's dry run for that one program, by the operator only. The
  marks are never the removal's list, and are not recorded: the household's "remove" answers are
  the list.
  Run report parts 2 and 3 again in this sitting: a copy or an item not answered at step 1 is put to
  the household before step 4, its id in the question, and its removal recorded as step 1 says when
  they answer; it does not hold up the apply.
- `NOT FOUND: no household has that id …` or `NOT FOUND: athlete not in this household …`: a mistyped
  id, one already erased, or an athlete of another household (the script never erases outside the
  household it was given). Stop, and check both ids against the ledger. The athlete's is followed by
  `elsewhere: yes` (a profile with that id is in another household: take it to the maintainer) or
  `elsewhere: no` (no household holds it); it never says which household.
- **Any `pre-flight (x)` line stops the procedure.** Locate its rows (below), remedy them, and dry run
  again. Keep the `total` for step 4, where it is typed back; it is a count of the athlete's rows, so
  it is never written to the ledger.

**The pre-flight letters, and report parts 2 and 3.** At athlete grain the script checks four of the
household's letters, each narrowed to this athlete: (a) a target of the athlete's on another
household's prescription; (b) another athlete's entry in one of this athlete's sessions; (c) another
athlete's entry in one of this athlete's supersets; (h) an assignment of the athlete to another
household's program. The script prints a letter and a count, never a row; (b) and (c) are usually a
sibling's entries. The remedies are the household's letter table's, each a guarded correction:
**never delete the other athlete's row to make a check pass.** Finding the rows, and answering report
parts 2 and 3, are read-only hand queries.

Open the household section's read session in the same shell (`psql` 15 or later, the role's password
by its own hidden prompt, the read-only option, the same first lines and the same two checks), with
the athlete's id and the requester's Clerk id passed as well, and no history file (the session types
program ids, which belong in the ledger only):

```sh
read -rs PROD_DB_PASSWORD
PGPASSWORD="$PROD_DB_PASSWORD" ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" \
  ERASE_ATHLETE_PUBLIC_ID="$ERASE_ATHLETE_PUBLIC_ID" REQUESTER_CLERK_USER_ID="$REQUESTER_CLERK_USER_ID" \
  PSQL_HISTORY=/dev/null PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=60s' \
  psql 'host=HOST dbname=DBNAME user=ROLE sslmode=require'
```

```sql
\getenv household_public_id ERASE_HOUSEHOLD_PUBLIC_ID
\getenv athlete_public_id ERASE_ATHLETE_PUBLIC_ID
\getenv requester REQUESTER_CLERK_USER_ID
\conninfo
SHOW transaction_read_only;
```

`\conninfo`'s host must equal the recorded `target:`, and `SHOW` must print `on`; otherwise `\q` and
stop. Then set, with `\set`, `blocks` to the dry run's programs and `removed` to those the household
chose to remove, each as `'{id,id}'` (`'{}'` when there are none), before any query.

```sql
-- Paste this WITH prefix before each statement below.
WITH h AS (SELECT id FROM households WHERE public_id = :'household_public_id'),
     p AS (SELECT id FROM profiles WHERE public_id = :'athlete_public_id'
             AND household_id = (SELECT id FROM h)),
     r AS (SELECT id FROM program_blocks WHERE public_id = ANY(:'blocks'::uuid[])
             AND household_id = (SELECT id FROM h)),
     r2 AS (SELECT id FROM program_blocks WHERE public_id = ANY(:'removed'::uuid[])
             AND household_id = (SELECT id FROM h))
```

```sql
-- Step 3: the household is the requester's. Must print 1; 0 stops the procedure.
SELECT count(*) FROM household_members m
 WHERE m.household_id = (SELECT id FROM h) AND m.clerk_user_id = :'requester'
   AND m.role = 'owner' AND m.deleted_at IS NULL;

-- (b) and (c): another athlete's entry in this athlete's session or superset. The delete would abort
-- 23503 on it. Repoint or clear that pointer with a correction; NEVER delete the other athlete's row.
SELECT e.id FROM entries e
 WHERE e.profile_id <> (SELECT id FROM p)
   AND (e.session_id IN (SELECT id FROM sessions WHERE profile_id = (SELECT id FROM p))
        OR e.superset_id IN (SELECT ss.id FROM supersets ss JOIN sessions s ON s.id = ss.session_id
                              WHERE s.profile_id = (SELECT id FROM p)));

-- (a) and (h): the athlete's rows on ANOTHER household's program: a target on its prescription, an
-- assignment to its block. No writer makes one. Remove the stray row with a correction first (it ties
-- the athlete to another family's data).
SELECT t.id FROM prescription_targets t
  JOIN prescriptions x ON x.id = t.prescription_id JOIN program_blocks b ON b.id = x.block_id
 WHERE t.profile_id = (SELECT id FROM p) AND b.household_id <> (SELECT id FROM h)
UNION ALL
SELECT a.id FROM program_assignments a JOIN program_blocks b ON b.id = a.block_id
 WHERE a.profile_id = (SELECT id FROM p) AND b.household_id <> (SELECT id FROM h);

-- REPORT, part 2 (a question, not a stop): of the programs in :blocks, those with a workout COPIED
-- into another of THIS household's programs (the app's copy-a-workout). The copy belongs to the
-- program it was copied into and survives; removing the source only clears the copy's link back.
-- Ask, for each copy: keep it, or have it removed afterwards (step 1). The source program's own
-- keep-or-remove is its step 1 answer.
SELECT sb.public_id AS source_program, cb.public_id AS copy_program, c.public_id AS copy_workout
  FROM workouts c JOIN workouts src ON src.id = c.copied_from_workout_id
  JOIN program_blocks sb ON sb.id = src.block_id JOIN program_blocks cb ON cb.id = c.block_id
 WHERE src.block_id IN (SELECT id FROM r) AND c.block_id NOT IN (SELECT id FROM r)
   AND cb.household_id = (SELECT id FROM h);

-- Part 2's copies in ANOTHER household's programs: a count only, never their ids. They are that
-- household's and stay; nothing about them goes to the requester or the ledger. Above 0: tell the
-- maintainer.
SELECT count(*) AS copies_in_other_households
  FROM workouts c JOIN workouts src ON src.id = c.copied_from_workout_id
  JOIN program_blocks cb ON cb.id = c.block_id
 WHERE src.block_id IN (SELECT id FROM r) AND cb.household_id <> (SELECT id FROM h);

-- REPORT, part 3 (a question, not a stop): this household's OWN items (movements) that nothing would
-- reference once the athlete is erased and any program in :removed is gone. A name a household typed
-- for one child (a drill or a label about them) otherwise stays listed in that household's picker.
-- Ask, for each: keep, or remove. The app cannot remove an item, so a removal is a correction.
SELECT m.id, m.public_id FROM movements m
 WHERE m.household_id = (SELECT id FROM h)
   AND (EXISTS (SELECT 1 FROM entries e WHERE e.movement_id = m.id AND e.profile_id = (SELECT id FROM p))
        OR EXISTS (SELECT 1 FROM prescriptions x WHERE x.movement_id = m.id
                    AND x.block_id IN (SELECT id FROM r2)))
   AND NOT EXISTS (SELECT 1 FROM entries e WHERE e.movement_id = m.id AND e.profile_id <> (SELECT id FROM p))
   AND NOT EXISTS (SELECT 1 FROM prescriptions x WHERE x.movement_id = m.id
                    AND x.block_id NOT IN (SELECT id FROM r2));
```

Part 3 lists only an item the athlete's own rows (or a removed program) used, never one they never
touched, so it cannot offer up an item the household simply has not used yet. A "remove" answer to
part 2 or part 3 never waits _(maintainer, 2026-12-07)_: it is recorded at step 1 and removed after step 5, as step 1
says. **Part 3 cannot be re-run after step 4**: the profile and its entries are gone, so it no longer
answers the question. The item entries opened at the household's answers (step 1, and step 3's
re-run) are the only list of what to remove.

**4. Apply.** Re-confirm on the verified channel immediately before (Precondition 1: an adult athlete
at the address confirmed there). Then, at the hidden prompt, type the `id ends:` value this
sitting's dry run printed, and run the apply:

```sh
read -rs EXPECT_ATHLETE_ID_TAIL
EXPECT_ERASED_ROWS=NNN EXPECT_ATHLETE_BLOCKS=DIGEST EXPECT_ATHLETE_ID_TAIL="$EXPECT_ATHLETE_ID_TAIL" \
  ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" ERASE_ATHLETE_PUBLIC_ID="$ERASE_ATHLETE_PUBLIC_ID" \
  ERASE_REQUESTER=WHO DATABASE_URL_UNPOOLED="$PROD_DB" \
  pnpm --filter @mat-plan/db db:correct erase-athlete --apply
```

`NNN` is the dry run's total, `DIGEST` its `programs digest:` value (`none` when its programs block
says `none`), and `WHO` is step 3's. Without the tail or the digest it refuses before it connects. The
runner's `target:` must equal step 3's. Inside one
transaction the script checks the connected database and production's pin, the migration ledger
(again after the deletes), the requester, the seed id and the id tail, before anything is deleted.
The erasure core then locks the athlete's rows, resolves the athlete again, runs the four pre-flights
again under its locks, deletes in the order below, and checks that every deleted row is the
athlete's; the script then compares the programs it read with `DIGEST`, the global catalog with
before, and the total with `NNN`. Any difference rolls everything back. **The proof is its `✓ erased
… N row(s)` line, with N equal to `NNN`.** Its `requester:`, `restore point:` and `production pin:
yes` lines go to the ledger; it prints neither the name nor the tail.

**No `✓ erased` line means the outcome is unknown: step 4b, never "it rolled back".** The runner
prints `✗ REFUSED/FAILED` for both kinds of stop. A **refusal** is a reason the script names, and it
rolled back:

- `EXPECT_ATHLETE_ID_TAIL does not match this athlete …`: stop and compare with the request. The
  tail typed is not the profile step 3 showed. The tail is a read-back, not a second key: the script
  resolves the athlete by the id you passed, so typing its end only proves you compared step 3's
  name, `kind:` and tail with the request. That comparison is the check; do it before typing.
- `EXPECT_ATHLETE_BLOCKS does not match the programs only this athlete was on …`: the list changed
  since the dry run. Dry run again, and put the new list to the household (step 1).
- `athlete not in this household …`, before the core or from its second look after the locks: the
  athlete was erased or moved since the dry run. Reconcile as 4b does.
- Anything else it names (a pre-flight, a total, a migration, a target): fix what it names, and dry
  run again.

A line `erase-athlete failed (nothing committed, unless it failed at COMMIT …): <code>` is **not** a
refusal: step 4b.

**4b. If it failed without a refusal** (a dropped connection, a timeout, a failure at `COMMIT`, or a
run still silent two minutes after `mode: APPLY`, which you interrupt with Ctrl-C; the first three
print the `failed (…)` line, and an interrupted run prints nothing, which is 4b all the same), the
ledger records the outcome as **unknown**. Re-run the dry run in the same shell. It counts as
committed only when all of these hold: the `target:` equals step 3's, it prints `production pin:
yes`, it prints no migration note, and it says `NOT FOUND: athlete not in this household …` followed
by `elsewhere: no`. Then the ledger records the reconciliation and no restore point; the held restore
branch stands in for it. **`elsewhere: yes` is never `committed`**: the athlete is in another
household, so the apply may have refused on a move. The outcome stays `unknown`; take it to the
maintainer. Found (the athlete's counts again): nothing committed; start again at step 3, and if that
later dry run says `NOT FOUND` with `elsewhere: no`, the first apply landed late (a `COMMIT`
delivered after the interrupt): reconcile it as above. A `40P01` (a deadlock with an app write) or
a `55P03` (the lock timeout) failed before the commit, so this dry run finds the athlete: start again
at step 3. Anything else: stop until it is explained. A failure that repeats is a bug: fix it forward in a PR, move the date and
tell the household. **Never a hand `DELETE`.**

**5. Cross-check, after the commit.** Not the proof (step 4's line is): the dry run again, same shell,
same `target:`, prints `NOT FOUND: athlete not in this household …` and `elsewhere: no`. Then `unset
ERASE_ATHLETE_PUBLIC_ID EXPECT_ATHLETE_ID_TAIL REQUESTER_CLERK_USER_ID`. If the household answered
"remove" for any program, go on to step 5a in this shell, the freeze still on. Otherwise `unset
ERASE_HOUSEHOLD_PUBLIC_ID PROD_DB PROD_DB_PASSWORD`, close the shell, and lift the merge freeze. Then
run each copy or item removal step 1 recorded, from that section's step 2.

**Then, the same day:** ["Leaving"](#leaving-the-mailbox-the-read-back-and-every-store-beta1-g1-o5)
steps 1 and 2, for this athlete: the mailbox and the read-back.

**5a. Remove the programs the household answered "remove" for.** One run per household, every
"remove" in one list. **In a sitting of its own** (an adult's household answering later, a `held:
maintainer` cleared, a `waiting` entry from before), step 2's rules apply first: merges to `main`
frozen and no `migrate.yml` run in progress, the household id and the direct string by hidden
prompt, and the `target:` compared with the host the ledger recorded. At the hidden prompt, give the ledger's "remove" answers: the programs'
`public_id`s on one line, separated by spaces, never the dry run's `removable` lines. **Join them
on one line before pasting:** `read` takes the first line only, and the shell runs every later line
as a command, so the rest of the ids land in its history. If that happens, delete those history
lines, and give the list again.

```sh
read -rs ERASE_REMOVE_PROGRAMS
ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" ERASE_REMOVE_PROGRAMS="$ERASE_REMOVE_PROGRAMS" \
  DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct remove-programs
```

It refuses while another entry's target variable is set (`ERASE_ATHLETE_PUBLIC_ID`, `ERASE_REMOVE_WORKOUT`, `ERASE_REMOVE_ITEM`: one target per sitting), and resolves every id
inside the household, hidden programs too, or none. Then:

- The same `target:` as step 3, `production pin: yes`, and no `migration check:` line.
- **Read the list back.** Under `PROGRAMS TO REMOVE — read each back against the ledger's remove
answers`, each id must be one the ledger records as "remove", and every "remove" must be there.
  This is the only check on a keep and a remove swapped before the dry run.
- **The copies it keeps.** Under `COPIES KEPT`, each id is a workout in another of the household's
  programs copied from a listed program's: it stays, its link back is cleared, and it keeps the name
  of the program it came from. Ask the household for each, if step 1 did not: keep it as it is,
  clear that name (recorded now, and the entry is kept until it runs; the name is cleared by
  `PRIV-3` 3c-iii's script, which also scripts
  Q12's rename: the hand case's `UPDATE` is keyed by report (3), which finds nothing once this apply
  has cleared the link), or remove the program it is
  in (its own request). Record each answer by the copy's id.
- `NOT FOUND: N of M program(s) are not this household's (position(s) …)`: an id already removed,
  mistyped, or not this household's. Stop and check those positions against the ledger.
- **A `pre-flight (…)` line**: someone's data refers to a listed program (`assignments`, `targets`,
  `sessions`, `entries`), or another household holds a copy of its workout (`copies`). The line
  names the check, not the program: with more than one in the list, dry-run each id alone (read-only)
  to find the one that prints it. Take that program out of the list, and run the hand program case's
  STOP 1 for it, as step 3 says for a `no`:
  - **STOP 1 is not 0:** another household's row. It goes to the maintainer only. Tell the household
    nothing, start no 30-day clock, and record `held: maintainer`. The row is never cleared by us (step 3):
    step 5a runs for the program only once it is gone by that household's own doing, or the removal
    is done by hand, only with that household's say, and the hold runs as "A hold has a limit" says.
  - **STOP 1 is 0:** the program goes back to the owner: keep it, or the hand program case (told
    who, accepted). Record `refused: asked again`.
- Keep the `total` and the `removal digest:` for the apply.

```sh
EXPECT_ERASED_ROWS=NNN EXPECT_REMOVE_PROGRAMS=DIGEST ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" \
  ERASE_REMOVE_PROGRAMS="$ERASE_REMOVE_PROGRAMS" DATABASE_URL_UNPOOLED="$PROD_DB" \
  pnpm --filter @mat-plan/db db:correct remove-programs --apply
```

The digest covers the programs and the copies kept, and is compared with what the script reads under
its locks, before the commit. **The proof is its `✓ erased … N row(s)` line, with N equal to `NNN`.**
Its refusals rolled back:

- `EXPECT_REMOVE_PROGRAMS does not match these programs and the copies they keep …`: a copy was made,
  or the list changed, since the dry run. Dry run again, and read it back again.
- `pre-flight (…)`: a write since the dry run (someone put on it, a log against it, or a copy in
  another household). As above: take it out of the list, and STOP 1 decides between `held:
maintainer` and `refused: asked again`.
- A `40P01` (a deadlock) or a `55P03` (the lock timeout): it rolled back; re-run from the dry run.

No `✓ erased` line and no refusal: the outcome is `unknown`. Dry run again in the same shell: it
counts as committed only when the `target:` is the same, it prints `production pin: yes` and no `migration check:` line, and it says
`NOT FOUND` for every position (`M of M`). Found: nothing committed; start again at the dry run, and
if that later dry run says `NOT FOUND` for every position, the first apply landed late (a `COMMIT`
delivered after the interrupt): it counts as committed.

Then `unset ERASE_HOUSEHOLD_PUBLIC_ID ERASE_REMOVE_PROGRAMS PROD_DB PROD_DB_PASSWORD`, close the
shell, lift the merge freeze, and record the outcome in the removal's ledger entry (below). Then run
each copy or item removal step 1 recorded, from that section's step 2.

**No second restore branch:** the athlete's, cut before step 4, predates both applies. The same
holds for every removal that follows this erasure: step 5a's programs, and each workout or item
removal step 1 recorded (`remove-workout`, `remove-item`, or their hand transaction). When one of
them runs more than 4 days after step 4 (an adult's erasure whose household answered later), it cuts
its own branch first, with no compute, and holds it 3 days after the removal.

**6. Close out.** When every store reads back, record completion in the ledger and tell the
household it is done (for an adult athlete, whoever asked, the adult too, at their sign-in
account's address), pointing them at [notice.md](./privacy/notice.md) → "Deleting your data",
which holds the **single** list of what remains. Do not restate it here. Once its 7-day window has
passed, delete the held restore branch, then the request's email threads (received, sent and
trash): for an adult's own request, the adult's and each owner's; for an owner's request, each other
owner's day-0 message and any reply to it as well, and, for an 18+ profile, the adult's.

### What the script deletes (reference)

The household section's table is this erasure's too: its rows 1–7, 7a, 8, 9c, 9d and 12, in that order,
each scoped to the one athlete (their own `profile_id`, or through their entries, sessions and
assignments) and to the household. That list is `ATHLETE_GRAPH` in
[`packages/db/src/erasure/graph.ts`](../packages/db/src/erasure/graph.ts), and `db:verify` (P2)
requires it to be the graph's athlete-grain tables in graph order. There is no second table here: a
new table an athlete's rows reach (as migration (c)'s `workout_moves`, row 7a, did) gets one row in
the household table and an entry in `ATHLETE_GRAPH`. `prescription_targets` is deleted by its athlete's
arm only: the household's prescriptions stay. No `deleted_at` filter anywhere: a hidden row is a row
the erasure removes, and a hidden athlete of the household is erased like a live one.

`db:verify` → P6 (`verify/erasure.ts`) runs the core at athlete grain on an athlete with a row in
every table, hidden rows included, beside a sibling whose rows must come through unchanged, and runs
`erase-athlete` itself in both modes; FAM-1 5 (`verify/schema.ts`) fails when a table reachable from
`profiles` by a foreign key is not in `ATHLETE_GRAPH`.

### The ledger, at athlete grain

One ledger with the household delete, kept the same way and as long. An athlete entry records:

| Field                              | Why                                                                                                                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request date                       | The clock for the 7-day window                                                                                                                                                   |
| Profile `public_id`                | The target, never a name: `OPS-3`'s replay erases it again after a restore                                                                                                       |
| Requesting household's `public_id` | From the confirming owner's sign-in (step 0), never off the profile row: a replay after the athlete moved household refuses ("athlete not in this household") and erases nothing |
| Requester (step 0)                 | `owner` or `adult` (Precondition 1); the apply's `requester:` line, which must agree                                                                                             |
| How it was confirmed               | `owner's sign-in address` or `the adult's sign-in address`; never the address itself                                                                                             |
| Grain                              | `athlete`                                                                                                                                                                        |
| Programs and answers (step 1)      | The dry run's programs, each with its keep-or-remove answer: `public_id`s and answers only, never a name or an internal id; never a copy's or an item's answer                   |
| Apply date                         | What `OPS-3` replays against                                                                                                                                                     |
| Outcome (step 4)                   | `committed`; `unknown`, then 4b; or `cancelled`, the request withdrawn                                                                                                           |
| Restore point (step 4)             | The apply's `restore point:` line: where `OPS-3` restores to                                                                                                                     |
| Target host (step 3)               | The production endpoint the runs printed; never the string                                                                                                                       |
| Production pin (step 4)            | The apply's `production pin: yes` line, and the checkout's commit                                                                                                                |
| Full copy (step 1)                 | Delivered on a date, or declined                                                                                                                                                 |
| Restore-branch-deleted date        | Proof the held copy is gone                                                                                                                                                      |
| Sign-in account (step 0)           | Only when the adult athlete also asked for their account to go: its Clerk id and the date deleted                                                                                |
| **Target line**                    | `target: athlete <profile public_id> <state>` (§ "How an entry is written"): `pending` until the apply commits, then `removed`. The household's id is a field, never a target    |

Each program's answer is written `<program public_id> keep` or `<program public_id> remove`, never
`removed`: an id followed by a state word reads as a second target line. A program removed at step
5a gets its own entry, with its own target line (item grain).

**No Clerk ids** otherwise, **no names, no counts of a child's rows**, and never the name or the id
tail the dry run prints under `COMPARE WITH THE REQUEST — record nowhere`, and never the
`removable` marks. Retention as for a household entry; an item entry that follows it, a program
removal's included, is kept as the item ledger says, and deleted with it on a withdrawal unless the
household says that removal still stands. A request withdrawn at any point before step 4 is `cancelled`: its entry is deleted then, as
an item entry's is when nothing is removed. **Its mail goes at the same time**, whether it was
cancelled, objected to and then withdrawn, or lapsed: its email threads (received, sent and trash,
day-0 messages and objections included), an emailed full copy and any copy of it on the operator's
machine (Retention above) _(maintainer, 2026-12-17)_; nothing else of it is kept.

---

## Remove an adult from a group (MEMBER-1)

**When:** an admin asks for another adult to be removed, or an adult asks to leave.
[privacy/notice.md](./privacy/notice.md) → "Ask, and we remove them" promises it. Also for a
membership bound in error: remove it here, asked by `maintainer`, and not by hand in SQL, which leaves no
ledger entry, so a restored database would give that account its access again. **If the wrong account is the
group's only admin, the script refuses:** bind the right one first, then remove it. If that can't happen the
same day, the maintainer hides it by hand, writes the `member` entry by hand too, and binds the right one as
soon as the maintainer has confirmed them on the verified channel ("A tester can't get in", step 4, whose owner's
word nobody can give here): until then nobody can open the group.

**Why a script and a procedure:** the app cannot remove an adult. `remove-member` hides one membership
and refuses what the rules below do not allow; who asked, who is told and the mail are the operator's.
Nothing is deleted. The adult's next request finds no group. Reasoning:
[the plan](./plans/member-1-remove-an-adult.md).

### ⛔ Precondition — who may ask, and the two-admin rule

Any admin of the group, about another adult; or any adult, about themselves. Confirm either on the
verified channel (Delete a household →
[Precondition 1](#-precondition-1--verify-the-requester-through-the-verified-channel)): write to the
address their account signs in with, and wait for the reply from it. Which adult they mean is settled
there too, never from a name alone.

| Who asks                                             | What to do                                                                                                                                                                                                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| An adult, to leave                                   | Remove them once confirmed. Tell the other admins the same day                                                                                                                                                                                         |
| The admin who joined first                           | Remove the other adult once confirmed. Tell that adult the same day                                                                                                                                                                                    |
| An admin who joined later                            | **First warn the asker** that the other admin will be told and may ask in turn; they may withdraw. Then tell the other admin. If they agree, or the maintainer decides so, go on as `maintainer`. No answer in 7 days, or an objection: the maintainer |
| Neither joined first                                 | The maintainer                                                                                                                                                                                                                                         |
| **Both have asked,** in either order                 | The maintainer, who starts from the earlier membership. Nobody is removed on the second request alone                                                                                                                                                  |
| Anyone, about an adult with an open deletion request | The maintainer (step 2), unless that adult asked to leave                                                                                                                                                                                              |

- **The script cannot see a second request made by email.** Search the mailbox for one before going on.
- **A group's last admin is never removed,** whoever asks. Another adult joins first, or the group asks
  to be deleted.

### Steps

**1. Confirm the request, and say what follows.** Before anything runs, tell the asker who else will be
written to and when, and that in a group with two admins the other will know who asked.

**2. Read the deletion ledger** for a `pending` entry in this group that this adult asked for, and the
mail behind it, because an entry does not say which of two admins asked.

- One for the group, or for an athlete who is not them: the maintainer decides, unless this adult asked to
  leave. If the removal goes
  ahead, that request is cancelled by its own procedure: entry, address and mail.
- One for their own record carries on, with its original date (["Erase one athlete"](#erase-one-athlete-fam-1-step-5),
  Precondition 1). If it is not clear whose record it is, ask them,
  without mentioning the removal.

**3. Dry run.** From the repo root, on an up-to-date `main`. Find both accounts' Clerk ids in the
production Clerk dashboard (Users, by sign-in address) and the group's `public_id` with "Erase one
athlete" step 0's query, for the adult who asked. Either role is right here: the script checks who may ask. Paste each at its hidden prompt, one line at a time:

```sh
read -rs REMOVE_MEMBER_HOUSEHOLD
read -rs REMOVE_MEMBER_ACCOUNT
read -rs REMOVE_MEMBER_ASKED_BY
read -rs PROD_DB
```

`REMOVE_MEMBER_ACCOUNT` is the adult to remove. `REMOVE_MEMBER_ASKED_BY` is the adult who asked: the same
id when they are leaving, or the word `maintainer` for a case the table sends there. `PROD_DB` is
production's direct (unpooled) string.

```sh
DATABASE_URL_UNPOOLED="$PROD_DB" REMOVE_MEMBER_HOUSEHOLD="$REMOVE_MEMBER_HOUSEHOLD" \
  REMOVE_MEMBER_ACCOUNT="$REMOVE_MEMBER_ACCOUNT" REMOVE_MEMBER_ASKED_BY="$REMOVE_MEMBER_ASKED_BY" \
  pnpm --filter @mat-plan/db db:correct remove-member
```

It must print `production pin: yes`, and who joined earlier when one adult asks about another.

| It says                                                    | What to do                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `This account is in this group. To remove it, …`           | Go on. Copy the `REMOVE_MEMBER_EXPECT=…` value                                                                                                                                                                                                             |
| `… and --apply would refuse (see above)`                   | The line above says why. Follow the table; never answer it by typing `maintainer` yourself                                                                                                                                                                 |
| `This account has never been in this group.`               | The wrong account or the wrong group. Stop, and check both                                                                                                                                                                                                 |
| `This account was removed from this group.`                | Already done. Find its ledger entry, and go on from step 5. No entry: it is past its retention, or it was hidden by hand. If by hand in the last 7 days, the maintainer writes the entry, with the id read from `household_members` in a read-only session |
| `the adult who asked is not an admin …`, `no group with …` | Stop. Check the ids against the request                                                                                                                                                                                                                    |

**If they have a record of their own in the group,** they lose their own log at once, and may ask for a
full copy of it or for it to be erased ("Erase one athlete", Precondition 1's exception). **An adult who is
leaving** is told so before the apply; neither has to be finished first. **An adult another admin asked
about is told nothing before the apply,** unless the table says they are told first: until it runs they can
still open and download every athlete's records. They are told in step 6's message.

**4. Write the ledger entry, then apply.** The entry (["The deletion ledger"](#the-deletion-ledger)) has the request date, the
group's `public_id`, `Requester: owner`, `self` or `maintainer`, today's date (UTC) as the apply date, and
`target: member <public_id> pending`, the membership's id being the part of the value before the `@`. No address, account
id or name. Then:

```sh
read -r REMOVE_MEMBER_EXPECT
DATABASE_URL_UNPOOLED="$PROD_DB" REMOVE_MEMBER_HOUSEHOLD="$REMOVE_MEMBER_HOUSEHOLD" \
  REMOVE_MEMBER_ACCOUNT="$REMOVE_MEMBER_ACCOUNT" REMOVE_MEMBER_ASKED_BY="$REMOVE_MEMBER_ASKED_BY" \
  REMOVE_MEMBER_EXPECT="$REMOVE_MEMBER_EXPECT" \
  pnpm --filter @mat-plan/db db:correct remove-member --apply
```

- `is not this account's membership as it is now`: something changed since the dry run. Run it again.
- **Any other failure, or a lost connection:** do not assume either way. Step 5 answers it.
- `The adult IS removed`, then a failure: the removal is saved, and something is left. The same line,
  run again, says what. (Nothing can be left until `MEMBER-1` PR 3.)

**5. Check.** Run step 3's dry run again. It must say `This account was removed from this group. Nothing is left.`
and `production pin: yes`. Change the entry's `pending` to `removed`. If it says the account is still in
the group, **compare the membership's id it prints with the entry's**. (If it says `--apply` would refuse, it
prints no id: the maintainer reads the live membership's `public_id` from `household_members`, in a read-only
session.)

- **The same id:** the apply did not go through. Go back to step 3, or, if nobody is to be removed after all,
  delete the entry. After a lost connection, wait ten minutes and run the dry run again before deleting it:
  a commit can land late.
- **Another id:** the removal went through, and somebody has added this adult again since. Do not remove them
  on this request: a second removal is a new one, with an entry of its own. Change this entry's `pending` to
  `removed` and keep it until step 7's date.

**On any stop, and at the end of any run here,** close the shell after:
`unset REMOVE_MEMBER_HOUSEHOLD REMOVE_MEMBER_ACCOUNT REMOVE_MEMBER_ASKED_BY REMOVE_MEMBER_EXPECT PROD_DB`.

**6. Tell people the same day,** each in their own message, at the address they sign in with. No message names an athlete or who asked, or copies another address.

- **The adult who was removed:** that they were removed, and when; that a phone signed in with their
  account, an athlete's included, no longer opens the group; that they may ask for a copy of their own
  record or for it to be erased, and that a copy of an athlete under 18 goes only to an admin; that their membership record
  (their account's identifier and their 13+ statement) is kept, hidden, until the group is deleted; that their sign-in
  account is theirs, and only they can ask for it to be deleted, which is best left until they have what they
  want of their own record, because we confirm that at this address; and that they may object by replying within 7
  days, which goes to the maintainer. An adult who asked to leave gets the same, without the objection.
- **The admin who asked:** that it is done; that copies the adult already downloaded, and a page left
  open on their phone, stay with them; and that the adult may object,
  and that they are told first if the maintainer takes the removal back.
- **Every other admin:** that the adult is no longer in the group.

**7. Close out, 7 days and 6 hours after the apply:** delete the ledger entry, and the mail about the removal
with it, by hand: sent, received and in the trash. Delete anything else that adult wrote to us too, except the mail of a
request of theirs that is still open. A request that is refused or withdrawn has its mail deleted at
once. One that waits on the maintainer keeps it until they decide, and an objection still open then, or
an undo not yet applied or dropped, keeps the entry and the mail until it is settled. Ask for no documents about a dispute, and
delete any that arrive.

### Undo a removal

On the maintainer's word only, in this order.

**1. ⛔ Required, and first: tell every admin of the group.** The notice promises it, and nothing in the script
can check it. The adult comes back with the join date and 13+ statement they had, and
can read every athlete's records again. So write to every admin, the one
who asked for the removal first, each in their own message at their sign-in address: that the adult is being
brought back, and that replying objects, which goes to the maintainer. **Wait for every reply, or 7 days.**
This mail goes with the removal's. No `--apply`
below until each admin has been written to and that wait is over.

**2. Dry run.** Paste the group's id and the direct string at the first and last prompts of the removal's step 3, and the membership's
`public_id`, from the ledger entry, at this one. No account and no asker: the script refuses if either is set.

```sh
read -r REMOVE_MEMBER_EXPECT
DATABASE_URL_UNPOOLED="$PROD_DB" REMOVE_MEMBER_HOUSEHOLD="$REMOVE_MEMBER_HOUSEHOLD" \
  REMOVE_MEMBER_EXPECT="$REMOVE_MEMBER_EXPECT" \
  pnpm --filter @mat-plan/db db:correct remove-member --undo
```

**3. Apply.** First look up the group's admins again. Anyone who became one since step 1 is written to now, as
step 1 says, and the same wait starts for them. When step 1 is done for every admin there is today, run the same
line with `--apply` at the end.

⛔ **Before any undo, read the ledger for a later `member` entry for this account in this group.** The script
refuses only a later removal it can see. After a restore of the whole database to a point before the adult was added
back, that later membership and its removal are gone from the database, and only the ledger remembers them. A later
entry, or one that can't be ruled out because the ledger is incomplete: stop and keep the entry. The maintainer
decides.

- **`✓ brought back membership …`: delete the ledger entry,** because a replay would remove them again, and tell
  the adult they are back.
- **It refused: keep the entry.** It refuses an adult who is in a group already, this one or another, and
  one who was added back and left again since this removal (`… so it is out of date`): the later removal
  stands, and a return now is a new membership ("A tester can't get in", step 4).
- **A lost connection:** run it again. `this membership is live, so there is nothing to undo` means it went
  through: delete the entry, as above.

**4. Close the shell** after the removal's step 5 `unset` line. Once the entry is gone there is no id to undo with, so a later return is a new
membership ("A tester can't get in", step 4).

### After a restore of the whole database

For each `member` line that ["Recover prod after a bad migration"](#recover-prod-after-a-bad-migration--restore-from-a-neon-branch) lists, before the app is
re-enabled: the undo's command with `--replay` in place of `--undo`, both ids from the entry, first dry, then with `--apply`.

| It says                                             | What it means                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `✓ removed membership … again`                      | Done. If the group had let this adult back in since, the restore lost that newer membership: read the group's later `member` entries first, and bind them again only if none removed them since, once an admin confirms they still belong in it ("A tester can't get in", step 5)                                                                  |
| `This membership is already hidden.`                | The restore point was after the removal. Nothing to do                                                                                                                                                                                                                                                                                             |
| `No membership with this id is in this database. …` | The adult joined after the restore point. Check that against the cut's date; if it does not fit, the id is wrong: stop                                                                                                                                                                                                                             |
| `this would leave the group with no admin …`        | The admin who stayed joined after the restore point. Before binding anyone, read every `member` entry for this group in the ledger: bind only an admin no later entry removed. The maintainer binds them (`household-claim-2026-10-25`), then replays. If every admin who stayed was removed later, or it is unclear: stop, the maintainer decides |
| `that membership is in another group …`             | The two ids are from different entries. Stop, and read the ledger again                                                                                                                                                                                                                                                                            |
| `no group with this id is here …`                   | The group was set up after the restore point, or an earlier entry erased it. Check its date against the cut: nothing to remove. If the date does not fit, the id is wrong: stop                                                                                                                                                                    |
| `this group is hidden …`                            | Nobody has access to it. Nothing to remove                                                                                                                                                                                                                                                                                                         |

## Remove one program, workout or typed item on request

**When:** the household asks for one program it built, one workout in such a program, or one item it
typed (a movement of its own) to be removed, and nothing else. The app can rename a program, and a
workout (since FAM-1 7b-ii), but delete neither, and it can rename a typed item (`MOV-1`) but not delete one, so FAM-1 7b-i's notice
sentence tells the household to ask. **A program no one's data refers to is removed by a script**,
`remove-programs` (`PRIV-3` 3b; "A program" below), and **so are a workout and a typed item**,
`remove-workout` and `remove-item` (`PRIV-3` 3c-ii; their cases below). What stays a hand
transaction is a removal that changes the household's own athletes' data, told who and accepted, and
a typed item's name replaced on its logs (Q12) until `PRIV-3` 3c-iii scripts it. Read ["Delete a household"](#delete-a-household-and-everyone-in-it-priv-1) first: this
section reuses its pre-flights and its delete order, restricted to one program, workout or item, and
says only what differs. Its apply is one explicit transaction, typed by hand: `BEGIN; SET LOCAL
lock_timeout = '5s'; SET LOCAL statement_timeout = '60s';`, the target locked (step 4 below), this
section's pre-flights again inside it (any non-zero → `ROLLBACK`), its deletes in order, its counts
(every row 0), and `COMMIT`.

### ⛔ Preconditions

The maintainer decided this section's policy on 2026-11-18 (Q7–Q10, relayed by the FAM-1 board), with a
principle that also binds any later in-app removal:

> _"we should not have one members change like this affect the others data in the long run - perhaps we
> could warn the adult/owner deleting that this may affect data and propose archiving or renaming it
> unless they are ok with changing the data and tell them who it affects. In the end, I would not want
> this to hurt eventual reporting"_ _(maintainer, 2026-11-18)_

1. **Who may ask:** the household owner, confirmed on the verified channel, and re-confirmed once
   they have been told who is affected (step 3). **No pause** (Q8): the removal runs right after that
   confirmation, except where an adult athlete's copy is owed first (Q11, step 3). A Neon restore branch is cut immediately before it and **held 3 days**, then deleted.
   An adult athlete asking about a program written for them asks the owner, or asks for their own
   erasure ([Erase one athlete](#erase-one-athlete-fam-1-step-5)). `OPS-3`'s drill does not gate a
   removal from the maintainer's own family; it gates an outside family's (Q7).
2. **Only what the household built.** A program must be `kind = 'template'` with `household_id = H`; a
   `legacy` program belongs to the seeded household, which the fresh start erases whole (CAT-3 R0), so
   it is refused here. An item must have `household_id = H`; a row with `household_id IS NULL` is the
   shared catalog and is never removed this way.
3. **No `deleted_at` filter anywhere**, as in the household delete. A workout item taken out in the app,
   and a week slot taken off a day, are hidden, not gone, and their hidden rows are exactly what this
   removes. (No app path hides a program, a workout or an item.)
4. **Logged history survives.** A removal never deletes a log row and never leaves one
   without the name it shows: every session, entry and superset keeps the text frozen onto it when it
   was logged (`workout_name`, `movement_name`, `prescribed_snapshot`, `prescription_group`) and its set
   numbers; only the link back to the removed program, workout or prescription is cleared, so those logs no
   longer count toward the program in a per-program report (step 3 tells the requester). **A removal
   that would delete or orphan another athlete's log rows is refused**: that is why a typed item a log
   still names cannot be removed (STOP 2, Q10). The one exception: a typed item's name replaced on its logs on request
   (Q12, below).

### Steps

**0. Record the request** in the ledger (below).

**1. The export is offered at step 3**, once its list says who trained on it: the in-app export
(`/p/<profileId>/export`, downloaded by the household's owner) for each of them, and the full copy on
request. The in-app export holds no
program, no targets and no record of who was on which program, which is what a removal deletes.

**2. Resolve on the production database, by `public_id`.** `:H` comes from the **requester's**
household, never from the target row, and the target must carry it:

```sql
SELECT current_database(), inet_server_addr();
SELECT id FROM households WHERE public_id = :household_public_id;                          -- :H
SELECT id FROM program_blocks
 WHERE public_id = :block_public_id AND household_id = :H AND kind = 'template';          -- :B
SELECT w.id, w.block_id FROM workouts w JOIN program_blocks b ON b.id = w.block_id
 WHERE w.public_id = :workout_public_id AND b.household_id = :H AND b.kind = 'template';  -- :W, :B
SELECT id FROM movements WHERE public_id = :movement_public_id AND household_id = :H;     -- :M
```

No row is a refusal: the target is not this household's, or it is the seed's or the shared catalog's.

**3. Dry run: the stops, then say who is affected, and offer the alternative first.** Run the case's
stops first, and **tell the requester nothing until every stop reads 0**: a stray row of another
household would otherwise put another family's athlete in the list. Then run the report (below; its
queries are scoped to `:H`) and tell the requester, on the verified channel, **every athlete with an
assignment to it, a log naming it, or a target on it** (reports (1) and (2); for an item, STOP 2 and the
targets apply step 1 deletes), and what changes for them:

- their logs stay, with the names frozen onto them, but **no longer count toward the program in a
  per-program report**: a session's link to its workout, and an entry's to its prescription, is cleared;
- their record of being on the program, and their targets on it, are deleted.

Offer the export (step 1) to each athlete listed.

Then offer, as the default, the change that touches nobody's data:

| Target    | The alternative, offered first                                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A program | Rename it, or take every athlete off it (the app's take off): it stays, and so does who was on it                                                                                                             |
| A workout | Rename it, or take it off the week: it stays in the program, and its logs keep their link                                                                                                                     |
| An item   | Rename it (any member can, in Group settings → Your custom items), and if a log names it, have the name replaced on those logs too (below, Q12): the logs, sets and numbers stay; only the typed text changes |

**Remove only if the requester, told who, explicitly accepts changing those athletes' data.** If they
pick the alternative or withdraw, nothing is removed, and **the ledger entry is deleted then**. A
stop or a script's check that refuses is kept instead, as the ledger below says: `refused: asked
again` for the household's own rows (30 days at most), `held: maintainer` for another household's (asked
again after 7 days, then bounded as the ledger below says). The one exception is a typed name replaced on its logs (Q12, below), whose entry is kept. An **adult** athlete
among those affected is told first, at their sign-in address as Erase one athlete → Precondition 1
says (with no sign-in account `here: live` in the household, stop and take it to the maintainer), and
cannot cancel it (Q9). **Before the apply
they are sent their own full copy**: their assignment rows, their targets on it and their moves of its workouts, which the in-app
export does not hold. **The apply waits until they confirm they have it, and at most 3 days after it was
sent** (Q11; for a removal: a Q12 rename sends no copy, below); record the date sent and the date confirmed (or "not confirmed, 3 days") in the ledger. There is no in-app archive for a program, a workout or an item yet; when one is
built it is offered first, the same way.

**4. Apply** in one transaction; its **first statement after the `SET LOCAL`s locks the target** (below), so the app's
writers, which take `FOR NO KEY UPDATE` on a program before changing it, wait until `COMMIT`. Then
re-run the stops and the report (anything new since step 3, such as an athlete put on it, is a new answer
to get, never a row to delete silently), then count, delete and re-count to 0, `ROLLBACK` on any surprise. A `40P01` (a deadlock with an app
write) has rolled everything back: re-run the transaction from the top.

#### A program (`:B`)

```sql
-- STOP 1 (must be 0): rows of ANOTHER household on this program, the household delete's (a), (e),
-- (f), (g) and (h): a target or an assignment for a profile outside H, an entry of theirs logged
-- against its prescription, a copy of its workout in their program, or their session naming its
-- workout; and their move of its workout (the script's `moves`). No writer makes one. STOP: the
-- removal is `held: maintainer`, and the row is never cleared by us (the workout case below): the
-- removal runs only once the row is gone by that household's own doing, or is done by hand, only
-- with that household's say.
SELECT 'target' k, t.id FROM prescription_targets t
  JOIN prescriptions x ON x.id = t.prescription_id JOIN profiles p ON p.id = t.profile_id
 WHERE x.block_id = :B AND p.household_id <> :H
UNION ALL SELECT 'assignment', a.id FROM program_assignments a JOIN profiles p ON p.id = a.profile_id
 WHERE a.block_id = :B AND p.household_id <> :H
UNION ALL SELECT 'entry', e.id FROM entries e
  JOIN prescriptions x ON x.id = e.prescription_id JOIN profiles p ON p.id = e.profile_id
 WHERE x.block_id = :B AND p.household_id <> :H
UNION ALL SELECT 'copy', c.id FROM workouts c
  JOIN workouts src ON src.id = c.copied_from_workout_id JOIN program_blocks cb ON cb.id = c.block_id
 WHERE src.block_id = :B AND cb.household_id <> :H
UNION ALL SELECT 'session', s.id FROM sessions s
  JOIN workouts w ON w.id = s.workout_id JOIN profiles p ON p.id = s.profile_id
 WHERE w.block_id = :B AND p.household_id <> :H
UNION ALL SELECT 'move', m.id FROM workout_moves m
  JOIN workouts w ON w.id = m.workout_id JOIN profiles p ON p.id = m.profile_id
 WHERE w.block_id = :B AND p.household_id <> :H;

-- REPORT (not a stop). Told to the requester at step 0, and removed only if the requester accepts
-- changing these athletes' data with it known.
-- (1) Who is on it, or was: every assignment row, open, closed or hidden. Removing the program takes
--     each athlete off it and removes the record of when they were on it, and of any day its workouts
--     were moved to (NO ACTION, so these rows are deleted, never left). An ADULT athlete in this list is told before the
--     removal, at an address confirmed as Erase one athlete's Precondition 1 says, because that record is theirs (notice.md, "What gets logged"); they cannot cancel it.
SELECT a.profile_id, p.kind, a.active_from, a.active_to, a.deleted_at
  FROM program_assignments a JOIN profiles p ON p.id = a.profile_id
 WHERE a.block_id = :B AND p.household_id = :H;
-- (2) Who trained on it. Their logs STAY, and so does what was frozen onto them when they were logged:
--     the session's workout_name, each entry's movement_name and prescribed_snapshot (the targets as
--     prescribed, a child's load included), and the superset's prescription_group label. Only the link
--     back is cleared (SET NULL on sessions.workout_id and entries.prescription_id). Say so plainly:
--     removing that text from the logs is not this procedure; erasing the athlete is.
SELECT 'sessions' k, s.profile_id, count(*) FROM sessions s JOIN workouts w ON w.id = s.workout_id
  JOIN profiles p ON p.id = s.profile_id
 WHERE w.block_id = :B AND p.household_id = :H GROUP BY s.profile_id
UNION ALL
SELECT 'entries', e.profile_id, count(*) FROM entries e JOIN prescriptions x ON x.id = e.prescription_id
  JOIN profiles p ON p.id = e.profile_id
 WHERE x.block_id = :B AND p.household_id = :H GROUP BY e.profile_id;
-- (3) Its workouts copied into the household's OTHER programs. A copy is its program's, and stays
--     whole; its link back is cleared and it keeps the name of the program it came from
--     (copied_from_program_name). Ask, for each: keep it as is, clear that name, or remove the copy's
--     program too (a second removal, with its own stops and report).
SELECT c.id, c.block_id FROM workouts c JOIN workouts src ON src.id = c.copied_from_workout_id
 WHERE src.block_id = :B AND c.block_id <> :B;
-- (4) The household's own items only this program used: no other program and no log names them.
--     Ask, for each: keep, or remove (the typed-item case below, once the program is gone).
SELECT m.id, m.public_id FROM movements m
 WHERE m.household_id = :H
   AND EXISTS (SELECT 1 FROM prescriptions x WHERE x.movement_id = m.id AND x.block_id = :B)
   AND NOT EXISTS (SELECT 1 FROM prescriptions x WHERE x.movement_id = m.id AND x.block_id <> :B)
   AND NOT EXISTS (SELECT 1 FROM entries e WHERE e.movement_id = m.id);
```

**When report (1) and (2) are empty, STOP 1 reads 0, and no athlete of the household has a target on
its prescriptions, run the script, not the transaction below.** (Check the last with STOP 1's
`target` arm, `p.household_id = :H`.)
Nothing then refers to the program but its own rows and copies of its workouts, which is exactly what
`remove-programs` removes, with its checks, its locks and its digest. Run ["Erase one
athlete"](#erase-one-athlete-fam-1-step-5) → step 5a in a sitting of its own: step 2's sitting rules
(one shell, each value by hidden prompt, merges to `main` frozen) with only the household id (taken
as "Erase one athlete" step 0 takes it, from the requester's own sign-in, never from the program row
or a link in the request), the list and the direct string, and this section's restore branch (held 3 days) cut first. Report (3)'s
copies are the ones its dry run lists. A program someone is or was on, has a target on, has moved a workout of,
or has logged against, is refused by the script (a `pre-flight (…)` line): that one is this section's hand
transaction, told who and accepted.

**Apply.** Lock first: `SELECT id FROM program_blocks WHERE id = :B AND household_id = :H AND kind =
'template' FOR UPDATE;` (one row, or `ROLLBACK`), then `SELECT id FROM workouts WHERE block_id = :B FOR UPDATE;` and `SELECT id FROM prescriptions WHERE block_id = :B FOR UPDATE;`. The first stops an assignment or a program edit; the other two stop a session or entry being logged against it (the row writer locks no program row, but each insert's FK check waits on these). A write that waited fails `23503` once this commits. Then, in the household delete's order (rows 7a–10),
restricted to `:B`. Steps 0, a and g keep the household delete's `AND` (rows 7a, 8 and 9d), so a row of
another household that landed after STOP 1 aborts `23503` instead of being deleted:

| Step | Table                         | Scoped by                                                                      |
| ---- | ----------------------------- | ------------------------------------------------------------------------------ |
| 0    | `workout_moves`               | `workout_id` ∈ workouts of `:B` AND `profile_id` ∈ H                           |
| a    | `prescription_targets`        | `prescription_id` ∈ prescriptions of `:B` AND `profile_id` ∈ H                 |
| b    | `prescription_quantities`     | `prescription_id` ∈ prescriptions of `:B`                                      |
| c    | `prescriptions`               | `block_id` = `:B`                                                              |
| d    | `block_day_workouts`          | `block_id` = `:B`                                                              |
| e    | `workouts`                    | `block_id` = `:B`                                                              |
| f    | `program_assignment_weekdays` | `assignment_id` ∈ step g's assignments                                         |
| g    | `program_assignments`         | `block_id` = `:B` AND `profile_id` ∈ H                                         |
| h    | `program_blocks`              | `id` = `:B` AND `household_id` = `:H` AND `kind` = `'template'`: exactly 1 row |

Every FK in that list is `NO ACTION`, so an out-of-order step raises `23503` and the transaction rolls
back; the three `SET NULL` keys (report (2) and (3)) are the only rows outside the list that change. If
the household chose to clear a copy's name, with `:C` the report (3) `c.id` values they named: `UPDATE
workouts SET copied_from_program_name = NULL WHERE id = ANY(:C) AND copied_from_workout_id IS NULL`
after step e (the pairing CHECK allows a name with no link, not the reverse), and write
`cleared: <date>` against each such answer in the ledger.

#### One workout (`:W` in `:B`)

The athletes on `:B` lose this workout from their week; tell the household who they are (report (1)
of the program case, read as "who is on the program it leaves").

```sql
-- STOP 1 (must be 0), narrowed to the workout. The assignment arm is the program's, foreign only:
-- the household's own athletes on it are told, never refused (maintainer, 2026-12-12).
SELECT 'assignment' k, a.id FROM program_assignments a JOIN profiles p ON p.id = a.profile_id
 WHERE a.block_id = :B AND p.household_id <> :H
UNION ALL SELECT 'target', t.id FROM prescription_targets t
  JOIN prescriptions x ON x.id = t.prescription_id JOIN profiles p ON p.id = t.profile_id
 WHERE x.workout_id = :W AND p.household_id <> :H
UNION ALL SELECT 'entry', e.id FROM entries e
  JOIN prescriptions x ON x.id = e.prescription_id JOIN profiles p ON p.id = e.profile_id
 WHERE x.workout_id = :W AND p.household_id <> :H
UNION ALL SELECT 'copy', c.id FROM workouts c JOIN program_blocks cb ON cb.id = c.block_id
 WHERE c.copied_from_workout_id = :W AND cb.household_id <> :H
UNION ALL SELECT 'session', s.id FROM sessions s JOIN profiles p ON p.id = s.profile_id
 WHERE s.workout_id = :W AND p.household_id <> :H
UNION ALL SELECT 'move', m.id FROM workout_moves m JOIN profiles p ON p.id = m.profile_id
 WHERE m.workout_id = :W AND p.household_id <> :H;

-- REPORT (2): who trained on it, and what stays on their logs (as the program case's (2)).
SELECT 'sessions' k, s.profile_id, count(*) FROM sessions s JOIN profiles p ON p.id = s.profile_id
 WHERE s.workout_id = :W AND p.household_id = :H GROUP BY s.profile_id
UNION ALL
SELECT 'entries', e.profile_id, count(*) FROM entries e JOIN prescriptions x ON x.id = e.prescription_id
  JOIN profiles p ON p.id = e.profile_id
 WHERE x.workout_id = :W AND p.household_id = :H GROUP BY e.profile_id;
-- REPORT (3): every copy of it, in this program or another (as the program case's (3), but each
-- answer is keep or remove only: "clear that name" for a workout's copy waits for PRIV-3 3c-iii).
SELECT c.id, c.public_id, c.block_id FROM workouts c WHERE c.copied_from_workout_id = :W;
-- REPORT (4): the household's own items only this workout used. A legacy prescription's workout_id
-- is NULL, hence IS DISTINCT FROM rather than <>.
SELECT m.id, m.public_id FROM movements m
 WHERE m.household_id = :H
   AND EXISTS (SELECT 1 FROM prescriptions x WHERE x.movement_id = m.id AND x.workout_id = :W)
   AND NOT EXISTS (SELECT 1 FROM prescriptions x WHERE x.movement_id = m.id
                    AND x.workout_id IS DISTINCT FROM :W)
   AND NOT EXISTS (SELECT 1 FROM entries e WHERE e.movement_id = m.id);
```

**When every check reads 0, run the script, not the transaction below**: `remove-workout`
(`PRIV-3` 3c-ii). It checks what STOP 1 checks, and the household's own rows too: a target, session,
entry or move (`moves`, a day it was moved to) on the workout, and a copy of it in another household, each counted in two halves, `own`
(the household's) and `foreign` (any other household's); and another household's athlete assigned
to the program (open, closed or hidden), `foreign` only. In a sitting of its own under ["Erase one
athlete"](#erase-one-athlete-fam-1-step-5) → step 2's rules (one shell, each value by hidden prompt,
merges to `main` frozen), with the household id (taken as that section's step 0 takes it, from the
requester's own sign-in, never from the workout row), the workout's `public_id` and the direct
string. Cut this section's restore branch (held 3 days) first, **unless the removal follows an
athlete erasure within 4 days** (that erasure's step 5a, "No second restore branch").

```sh
read -rs ERASE_REMOVE_WORKOUT
ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" ERASE_REMOVE_WORKOUT="$ERASE_REMOVE_WORKOUT" \
  DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct remove-workout
```

One workout per run, one `public_id`; it refuses while any other entry's target variable is set
(`ERASE_ATHLETE_PUBLIC_ID`, `ERASE_REMOVE_PROGRAMS`, `ERASE_REMOVE_ITEM`). **It never prints a
name.** Read:

- The same `target:` as the ledger's host, `production pin: yes`, and no `migration check:` line.
- The halves, each check's `own` (the household's rows) and `foreign` (any other household's):
  `pre-flight checks (own/foreign): assignments 0/n, targets n/n, sessions n/n, entries n/n, copies 0/n, moves n/n`.
  `assignments` and `copies` count only another household's: the household's own athletes on the
  program are the `on the program:` line below, and its own copies are kept.
- **A `pre-flight (…, foreign) …: --apply WILL refuse` line:** another household's row. Tell the
  household nothing, start no 30-day clock, and record `held: maintainer`. **That row is never cleared by
  us:** the maintainer neither deletes nor moves another household's history, an assignment of any
  state (open, closed or hidden) included. While it refers to the workout the removal stays held, and
  the household is told as "A hold has a limit" (below) says; the script runs only once the row is
  gone by that household's own doing, or the removal is done by hand, only with that household's say
  _(maintainer, 2026-12-15)_. With both halves non-zero, only this line prints: **the foreign one
  decides.**
- **A `pre-flight (…, own) …: --apply WILL refuse` line, and no foreign one:** the workout goes back
  to the owner, told who and offered the alternative. Who: report (2), and for `targets` this case's
  STOP 1 `target` arm, run on its own, with `p.household_id = :H` and `t.profile_id, count(*)` selected, grouped by
  `t.profile_id`, in place of `t.id` (a target is deleted by the hand transaction's step a, and
  report (2) does not list it). Record `refused: asked again`. On an explicit yes, the hand
  transaction below runs it. A run with either line prints no id, no digest and no apply values,
  only that `--apply` refuses.
- `copies kept: n; on the program: n (adult a, child c)`, once no pre-flight line printed. The
  copies are report (3)'s: ask the household for each, keep or remove (as the program case does; a
  "clear that name" answer for a workout's copy waits for `PRIV-3` 3c-iii, so it is not asked yet).
  The athletes are the ones who lose this workout from their week: tell the household who they are
  (report (1) of the program case, read as "who is on the program it leaves"), and each adult at an
  address confirmed as Erase one athlete → Precondition 1 says.
- **Every count is 0:** read the id under `WORKOUT TO REMOVE — read it back against the ledger's
remove answer` back against the ledger, and the copies under it against report (3)'s `public_id`s. Keep the
  `total` and the `removal digest:` for the apply.

```sh
EXPECT_ERASED_ROWS=NNN EXPECT_REMOVE_WORKOUT=DIGEST ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" \
  ERASE_REMOVE_WORKOUT="$ERASE_REMOVE_WORKOUT" DATABASE_URL_UNPOOLED="$PROD_DB" \
  pnpm --filter @mat-plan/db db:correct remove-workout --apply
```

The digest covers the workout, the copies it keeps, and **the program's open assignments**, compared
with what the script reads under its locks, before the commit. So an athlete put on the program since
the dry run refuses it (`EXPECT_REMOVE_WORKOUT does not match this workout, the copies it keeps and
the athletes on its program …`): a new answer to get, never a row to delete silently. Tell the household again, and dry run again. A `pre-flight (…)` refusal on the
apply is a write since the dry run: as above, its half decides. A `40P01` (a deadlock) or a `55P03`
(the lock timeout, most likely on the kept copies' link) rolled back: re-run from the dry run. The
proof, the `unknown` read-back (a dry run that says the workout is not in this household), the
`unset`, lifting the freeze and recording the outcome (below, "The ledger, at item grain") are step
5a's, with `ERASE_REMOVE_WORKOUT` in place of `ERASE_REMOVE_PROGRAMS`.

**Apply (the hand transaction, told who and accepted).** Lock the program first, as above: the
app's writers take the program, then its workouts (`saveWorkout` locks the block, then every workout
of it), so this is their order. Then `SELECT id FROM workouts WHERE id = :W FOR UPDATE;` and `SELECT id FROM prescriptions WHERE
workout_id = :W FOR UPDATE;`, which stop a log against it. Re-run STOP 1 (0 rows, or `ROLLBACK`):
its assignment arm guards no key, so a row that landed since would not abort the delete. Then:

| Step | Table                     | Scoped by                                                      |
| ---- | ------------------------- | -------------------------------------------------------------- |
| 0    | `workout_moves`           | `workout_id` = `:W` AND `profile_id` ∈ H                       |
| a    | `prescription_targets`    | `prescription_id` ∈ prescriptions of `:W` AND `profile_id` ∈ H |
| b    | `prescription_quantities` | `prescription_id` ∈ prescriptions of `:W`                      |
| c    | `prescriptions`           | `workout_id` = `:W` AND `block_id` = `:B`                      |
| d    | `block_day_workouts`      | `workout_id` = `:W` AND `block_id` = `:B`                      |
| e    | `workouts`                | `id` = `:W` AND `block_id` = `:B`: exactly 1 row               |

Removing its week slots leaves a gap in that weekday's `idx`, which is harmless: the reader orders by
`(weekday, idx)` (`queries/program/week.ts`) and the next `saveWeek` renumbers every slot from its
position. A program left with no workouts is still a program; removing it is the program case. A
device that later saves the removed workout gets the writer's `not_found` refusal
(`writers/program/save-workout.ts`), not a new row.

#### One typed item (`:M`, `household_id = :H`)

```sql
-- STOP 2 (must be 0): a LOG of this household names it. The item is the name those rows show, so it
-- cannot go while they stay. Live and hidden are counted apart: a row hidden by "Clear this day" is
-- kept hidden, not erased, and still names it. Tell the household which athletes, and that the item
-- stays; if the text itself must go, offer to replace it on those logs (below, Q12). Never delete or
-- repoint the logs to make this pass.
SELECT e.profile_id, (e.deleted_at IS NOT NULL) AS hidden, count(*) FROM entries e
  JOIN profiles p ON p.id = e.profile_id
 WHERE e.movement_id = :M AND p.household_id = :H GROUP BY 1, 2;
-- STOP 3 (must be 0): a LIVE workout item of this household names it. Ask the household to take it
-- out of those workouts in the app (which hides the row), or to have the workout removed; then re-run.
SELECT x.id, x.workout_id FROM prescriptions x JOIN program_blocks b ON b.id = x.block_id
 WHERE x.movement_id = :M AND b.household_id = :H AND x.deleted_at IS NULL;
-- STOP 4 (must be 0): ANOTHER household's rows on it, the household delete's (d) and (a)/(g) shapes:
-- their entry or prescription naming :M, or their target or entry on one of this household's hidden
-- prescriptions of :M. No writer makes one. STOP: the removal is `held: maintainer`, and the row is
-- never cleared by us (the workout case): no (d) repoint, no delete, for a removal on request.
SELECT 'entry' k, e.id FROM entries e JOIN profiles p ON p.id = e.profile_id
 WHERE e.movement_id = :M AND p.household_id <> :H
UNION ALL SELECT 'prescription', x.id FROM prescriptions x JOIN program_blocks b ON b.id = x.block_id
 WHERE x.movement_id = :M AND b.household_id <> :H
UNION ALL SELECT 'target', t.id FROM prescription_targets t
  JOIN prescriptions x ON x.id = t.prescription_id JOIN profiles p ON p.id = t.profile_id
 WHERE x.movement_id = :M AND p.household_id <> :H
UNION ALL SELECT 'logged-against', e.id FROM entries e
  JOIN prescriptions x ON x.id = e.prescription_id JOIN profiles p ON p.id = e.profile_id
 WHERE x.movement_id = :M AND p.household_id <> :H;
```

**When every check reads 0, run the script, not the transaction below**: `remove-item` (`PRIV-3`
3c-ii), the workout case's sitting, branch and two runs with `ERASE_REMOVE_ITEM` and
`EXPECT_REMOVE_ITEM`:

```sh
read -rs ERASE_REMOVE_ITEM
ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" ERASE_REMOVE_ITEM="$ERASE_REMOVE_ITEM" \
  DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct remove-item
```

Read the dry run (below) before the apply:

```sh
EXPECT_ERASED_ROWS=NNN EXPECT_REMOVE_ITEM=DIGEST ERASE_HOUSEHOLD_PUBLIC_ID="$ERASE_HOUSEHOLD_PUBLIC_ID" \
  ERASE_REMOVE_ITEM="$ERASE_REMOVE_ITEM" DATABASE_URL_UNPOOLED="$PROD_DB" \
  pnpm --filter @mat-plan/db db:correct remove-item --apply
```

Its checks are STOPs 2–4, each in two halves: `logs` (an entry naming the item, live or hidden:
STOP 2, and STOP 4's entry arm), `live` (a live workout item naming it: STOP 3, own only),
`foreign-prescriptions` (STOP 4's prescription arm, foreign only), and `targets` and
`logged-against` (a target on one of its hidden prescriptions, or an entry logged against one,
whatever item that entry names). The last two are stricter than the hand case, which deleted the
household's own targets after telling it: the script refuses them, and that case stays the hand
transaction, told who and accepted. **No log changes**: the item is resolved inside the household
only (a shared-catalog row is never the target), and the digest covers the item and its hidden
prescriptions, so a hidden workout item naming it that appeared or went since the dry run refuses
the apply (`EXPECT_REMOVE_ITEM does not match this item and the hidden workout items naming it …`); a
live one added since refuses first, `pre-flight (live, own)`. The dry run
prints `pre-flight checks (own/foreign): …` with the five checks and `hidden workout items naming it:
n`, never a name. The halves decide as in the workout case: a `foreign` line is `held: maintainer`;
an `own` line only is `refused: asked again` (for `live`, the household takes the item out of its
workouts in the app first, then a new dry run). Who to tell for an `own` line: STOP 2 for `logs`, and
for `targets` and `logged-against` STOP 4's `target` and `logged-against` arms, those two only, run with
`p.household_id = :H` in place of `<> :H`, selecting `t.profile_id` or `e.profile_id` with
`count(*)`, grouped by it, in place of the row id (STOP 2 does not list an entry that names another
item).
Every run prints the total; only a dry run with every count at 0 also prints the id, under `ITEM TO
REMOVE — read it back against the ledger's remove answer`, the digest and the apply values. A
`40P01` or `55P03`, the proof, the `unknown` read-back, the `unset`, the freeze and the ledger are
as the workout case's.

**Apply (the hand transaction, told who and accepted).** Lock first: `SELECT id FROM movements
WHERE id = :M AND household_id = :H FOR UPDATE;` (one row, or `ROLLBACK`). Re-run STOPs 2–4. Then count, delete and re-count to 0, each step scoped to
this household's rows:

1. `prescription_targets` for the hidden prescriptions of `:M` on H's programs, AND `profile_id` ∈ H;
2. `prescription_quantities`, then `prescriptions`, for those prescriptions (`movement_id = :M AND
block_id` ∈ H's programs). An entry logged against one keeps its set number and its frozen text,
   with its link cleared by `SET NULL`;
3. `movement_equipment`, then `movement_muscles`, with `movement_id` ∈ (`SELECT id FROM movements
WHERE id = :M AND household_id = :H`), never `:M` alone, so a mistyped id cannot touch the shared
   catalog's rows;
4. `movements` with `id = :M AND household_id = :H`: **exactly 1 row**, or `ROLLBACK`.

Never answer an abort here by setting `household_id` to NULL: that would publish the household's text
into the shared catalog (the household delete's step 11 says why).

#### A typed item's name, replaced on its logs (Q12)

When a log names the item (STOP 2 is not 0) and the household wants the **text** gone, for example a
person's name typed as an exercise, its name can be replaced on the item and on every one of the
household's own logs of it _(maintainer, 2026-11-18)_. The logs, sets and numbers stay; only the typed
name changes. It is the one exception to precondition 4: those logs' `movement_name` is rewritten.

**One item has many spellings.** A typed log keeps the text exactly as it was typed, and the item
matches it by slug, which ignores case and spacing (`writers/movement-catalog.ts`, the typed path,
`movementSlug` in `packages/shared/src/movements.ts`). So the replacement is keyed on the item, never on
one spelling:

- **Consent first:** step 3's list says whose logs change (STOP 2's athletes, live and hidden), and the
  requester accepts. An adult athlete among them is told at an address confirmed as Erase one
  athlete → Precondition 1 says (Q9). No copy is sent and
  nothing waits for one: nothing of theirs is deleted, and a copy would carry the very text being
  removed.
- **The new name** is neutral, chosen by the requester, and never a person's name. Before the apply, run
  these checks from a fresh `origin/main` with the `packages/shared` functions the app uses, never by hand:
  - `typedMovementNameIssues(:new)` returns nothing, and `:new` equals its own trim;
  - `:new_slug` is `movementSlug(:new)`;
  - no near-twin: `existingItem` (`packages/shared/src/program/pieces.ts`, fed by `movementOptions` as
    `writers/program/new-item.ts` does) finds no row other than `:M` among the household's items, the
    catalog's names and its aliases ("Squats" next to "Squat" is refused, not only an exact slug).
    **No command runs this yet: `PRIV-3` PR 3c-iii scripts it.** Until then, type the new name into the app's
    item picker for this household, without saving, and refuse any name it offers as an existing item.
- **Already renamed in the app?** The app's rename (`MOV-1`) changes the item and no log. The item's
  current name may be `:new` only if it passes every check above and differs from each other logged
  spelling by more than case or spacing. In the picker check, the item itself is offered under its
  current name: that one offer is not a refusal, any other is. The stop below leaves only `:new` out
  of the words it searches
  for; a current name that is not chosen is searched like the rest.
- **psql history:** `:old` is the text being removed. Run this session with `PSQL_HISTORY=/dev/null`,
  so it does not land in `~/.psql_history`.
- **Cut the restore branch first**, held 3 days, as for a removal.

**The stops (must be 0):** STOP 4 (another household's rows on it); the new slug already taken in this
household or the shared catalog, which `existingItem` alone cannot see for a catalog row outside the
picker (the second, slug-based step `newItem` takes for the same reason); and the same words in other
free text on this household's logs, which this does not rewrite. They are compared case-insensitively against every
spelling the item's logs hold:

```sql
SELECT count(*) FROM movements                                         -- must be 0
 WHERE slug = :new_slug AND (household_id = :H OR household_id IS NULL) AND id <> :M;

WITH held AS (
  SELECT DISTINCT lower(e.movement_name) AS s FROM entries e JOIN profiles p ON p.id = e.profile_id
   WHERE e.movement_id = :M AND p.household_id = :H
  UNION SELECT lower(name) FROM movements WHERE id = :M
), spelling AS (SELECT s FROM held WHERE s <> lower(:new)
)
SELECT 'superset' k, count(*) FROM supersets ss
  JOIN sessions s ON s.id = ss.session_id JOIN profiles p ON p.id = s.profile_id, spelling
 WHERE p.household_id = :H
   AND (strpos(lower(coalesce(ss.label, '')), spelling.s) > 0
        OR strpos(lower(coalesce(ss.note, '')), spelling.s) > 0
        OR strpos(lower(coalesce(ss.prescription_group, '')), spelling.s) > 0)
UNION ALL SELECT 'session', count(*) FROM sessions s JOIN profiles p ON p.id = s.profile_id, spelling
 WHERE p.household_id = :H
   AND (strpos(lower(coalesce(s.workout_name, '')), spelling.s) > 0
        OR strpos(lower(coalesce(s.feel, '')), spelling.s) > 0)
UNION ALL SELECT 'entry', count(*) FROM entries e JOIN profiles p ON p.id = e.profile_id, spelling
 WHERE p.household_id = :H
   AND (strpos(lower(coalesce(e.notes, '')), spelling.s) > 0
        OR strpos(lower(coalesce(e.context, '')), spelling.s) > 0
        OR strpos(lower(coalesce(e.scheme, '')), spelling.s) > 0
        OR strpos(lower(coalesce(e.value_text, '')), spelling.s) > 0)
UNION ALL SELECT 'readiness', count(*) FROM day_readiness r JOIN profiles p ON p.id = r.profile_id,
  spelling
 WHERE p.household_id = :H AND strpos(lower(coalesce(r.note, '')), spelling.s) > 0;
```

A non-zero count here is a new question for the maintainer, never a hand edit: the household typed those
words into a note or a label on a log itself. **Program text is not searched**: a program, workout or
item's name, notes or labels are the household's own words, which it can edit in the app; tell the
requester to check them.

**Apply**, in one transaction:

```sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SELECT pg_advisory_xact_lock(600001, hashint8(:H));   -- ADVISORY_LOCK.householdItems, as newItem takes it
SELECT id FROM movements WHERE id = :M AND household_id = :H FOR UPDATE;   -- exactly 1 row
-- re-run STOP 2's total and the stops above; then:
UPDATE movements SET name = :new, slug = :new_slug, updated_at = now()
 WHERE id = :M AND household_id = :H;                                     -- exactly 1 row
UPDATE entries e SET movement_name = :new, updated_at = now()
  FROM profiles p
 WHERE p.id = e.profile_id AND p.household_id = :H AND e.movement_id = :M; -- = STOP 2's total
SELECT count(*) FROM entries e JOIN profiles p ON p.id = e.profile_id
 WHERE p.household_id = :H AND e.movement_id = :M
   AND e.movement_name IS DISTINCT FROM :new;                             -- must be 0
COMMIT;
```

`ROLLBACK` on any count that differs. A `23505` means another row took the new name while this ran:
pick another and start again. A `40P01` is re-run from the top. **After `COMMIT`, run the last `SELECT`
again**: a log saved while the lock was held can land with the old spelling; if it is not 0, repeat the
`UPDATE entries` and the check.

**The ledger** keeps this entry (it is not deleted as an "alternative"): "name replaced: yes", **the new
name** (neutral by construction, so `OPS-3`'s replay can write it again after a restore), the count of
athletes whose logs changed, and the dates. **Never the old text.**

**Tell the household** that exports already downloaded, and the restore branch until it is deleted,
still hold the old name, and so does Neon's 6-hour point-in-time window (notice.md, "What remains
afterwards"). The app's next export shows the new one.

**5. Close out.** Ledger, the restore branch (deleted after 3 days), and tell the household it is done.

### The ledger, at item grain

One ledger with the household delete. An entry records the request date, **the `public_id`** of the
program, workout or item (`OPS-3`'s replay re-applies the removal after a restore), how it was
confirmed (`owner's sign-in address`, never the address itself), the household's keep-or-remove answer to report lines (3) and (4) **by the copy's or the
item's `public_id`**, `alternative offered: yes/no`, `accepted: yes/no`, `adult athletes told: a count and the date`, `copy sent` and `copy confirmed` dates (or "not
confirmed, 3 days"), and for a Q12 rename `name replaced: yes`, the new name and a count, the apply date and the restore-branch-deleted date. **A removal run by `remove-programs`**
("Erase one athlete" → step 5a) is **one entry per program removed** (`OPS-3`'s restore reader takes
one target per entry), and each records instead the household's `public_id`, the program's
`public_id`, and the first entry of a run also the run's kept copies' `public_id`s with their answers
(keep, clear the name, or remove; the dry run does not say which program each came from), the
outcome (`committed`; `unknown`, then step 5a's read-back; `refused: asked again`, a `pre-flight`
line, on the dry run or the apply, with STOP 1 at 0; `held: maintainer`, STOP 1 not 0; or
`withdrawn`), the target host, and the dates. Never the
`removable` marks, and never which check refused or whose row it was. **A removal run by
`remove-workout` or `remove-item`** (`PRIV-3` 3c-ii) is one entry, with the same fields: the
household's `public_id` (so a replay never derives it from the target row), the workout's or the
item's `public_id`, for a workout its kept copies' `public_id`s with their answers and `adult
athletes told: a count and the date` (the adults the `on the program:` line counts), the outcome
(`committed`; `unknown`, then its read-back; `refused: asked again`, an `own` count on the dry run
or the apply with every `foreign` count at 0; `held: maintainer`, a `foreign` count not 0, whatever
the `own` one; or `withdrawn`), the target host, and the dates. For a workout, never who is on the
program (the `on the program:` line is told, not recorded); never which check refused or whose row it was.

**Its target line** (§ "How an entry is written"): `target: program <public_id> <state>`, or
`workout` or `item` (a typed movement), for the one thing the entry removes; a Q12 rename's is
`target: item <public_id> renamed`. Outcome `committed` is `removed`; `unknown` is `pending` until
its read-back; `refused: asked again` and `held: maintainer` are `pending`. The run's kept copies are
answers written once on its first entry (`<public_id> keep`, `<public_id> clear the name` or
`<public_id> remove`), never targets. A workout's kept copy takes `keep` or `remove` only: its "clear
the name" waits for `PRIV-3` 3c-iii.

**Kept:** 7 days and 6 hours after its apply, as every entry (§ "The deletion ledger"), whether it
follows an athlete erasure (no second branch is cut, and a replay re-applies it from this entry) or
has its own 3-day branch; a `refused: asked again`
entry until the household answers (asked once more; with no answer 30 days after that question it
counts as keep, and the entry is deleted), then as this section's program case; a `held: maintainer`
one until step 5a (for a workout or an item, its script) has run for it, then as `committed`. **A hold has a limit:** when it has not
been able to run within 7 days of the request's answer, the household is told only
that the program, workout or item could not be removed yet, and asked again (keep it, or wait); with
no answer 30 days after that question it counts as keep, and the entry is deleted. **A `wait` lasts
30 days** from the answer: if the removal still cannot run then, the household is told only that it
still could not be removed and asked once more, and with no answer 30 days after that question it
counts as keep, and the entry is deleted _(maintainer, 2026-12-15)_: the `refused: asked again`
timing, but the entry stays `held: maintainer` throughout, since `refused: asked again` means only the
household's own rows refer to it. A second "wait" at that last question is not settled: take it to
the maintainer. A `withdrawn` entry is deleted then. **An entry holding a
`clear the name` answer that has not run** is kept until the name is cleared, that copy is
removed, the answer is withdrawn or the household is erased (kept on if it is put back: § "The deletion ledger" → Retention).
An entry an athlete erasure's step 1 opened is marked `follows an athlete erasure` with that request's date, and holds nothing of the athlete's (never the profile's `public_id`). **Never who was on the program
or trained on it** (reports (1) and (2) are told, not answered): that is the record the removal deletes.
No names, no `profile_id`, no Clerk ids.

### What is proven, and what is not

The order is the household delete's (rows 8–10, 10a, 10b and 11), which `db:verify` proves at
household grain through `HOUSEHOLD_GRAPH` (`packages/db/src/erasure/graph.ts`). At program grain
`db:verify` proves `remove-programs` (P6b and its entry proofs, `scripts/verify/erasure.ts`), its walk
`PROGRAM_GRAPH`; at one workout and one item it proves `remove-workout` and `remove-item` (P6c, P6d
and their entry proofs), their walks `WORKOUT_GRAPH` and `ITEM_GRAPH`. None of the hand queries above
runs in `db:verify`: the told-and-accepted transactions and Q12's rename (`PRIV-3` 3c-iii scripts the
rename and adds its proof). A replayed create of a removed program would make a new, empty one
when offline sync arrives (v1.5); the client id is not kept, so that is for v1.5's plan.

---

## A tester reports a wrong entry (BETA1-G1 O5)

**When:** someone in an invited household says a logged number, a ✓, a day or the household's name
is wrong.

**First, what they can fix themselves.** Fixing it in the app keeps the household's own record of
what changed, so point them at the control before reaching for the database:

| What is wrong                     | What they do in the app                                                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A ✓ on the wrong row              | Un-tick it                                                                                                           |
| A logged number is wrong          | **Change** on that row, while the day is open                                                                        |
| A whole day was logged by mistake | **Clear day**, then Restore if the clear was the mistake ([delete-and-restore.md](./features/delete-and-restore.md)) |
| A bodyweight is wrong             | Amend it from the bodyweight section on that day                                                                     |

**When the app cannot fix it**, it is a correction, never a hand-typed `UPDATE`:

1. **Verify the request on the verified channel**, as for every change to a household's data
   ([Delete a household](#delete-a-household-and-everyone-in-it-priv-1), Precondition 1), and
   that the requester may ask: an owner of the household, or an adult athlete about their own
   rows.
2. **Ask for only what finds the row:** the athlete, the day and the right value. Never ask for a
   screenshot.
3. **Follow [Correct wrong data in prod](#correct-wrong-data-in-prod-dbcorrect):** an existing
   correction if one fits, else a new guarded one, dry run first. A household name typed wrong needs
   a rename correction, which does not exist yet: write it when first needed, with the
   `data-correction` skill.
4. **File the cause.** If the app should have let them fix it, that is a backlog row: the correction
   treats the data, and the bug gets its own PR. The row describes the defect only: no household,
   name, value or quote from the request.
5. **Tell them on the same channel** that the correction is done, and ask them to check the page in
   the app. No child's name, logged value, screenshot or database output in the message.

**Never** edit through the Neon console, and never match a row by a person's name: names are not
unique across households.

## Admit a family (BETA1-G1 K13)

**When:** an adult's request to join is confirmed on the verified channel (Delete a household →
Precondition 1), and they are to set up a household. One command sends Clerk's invitation and writes
the admission the setup screen asks for (chunk 2w [plan](./plans/beta1-g1-chunk-2w-writers.md) D7).
It is the `admit` correction; every run below takes its prerequisites first.

**Prerequisites, for every run in this section and the two after it:**

- **Your own machine, in an interactive terminal.** Never CI, never a recorded or logged terminal
  session.
- **The direct string for the target,** `$PROD_DB` as elsewhere in this file, as
  `DATABASE_URL_UNPOOLED`. Every run, the dry run included, reads that variable and nothing else:
  unset refuses before any read, so a dry run never lists a leftover `DATABASE_URL`'s database
  while `--apply` acts on this one. On `--apply` with production's key, a pooled (`-pooler`) spelling
  of production's host refuses too, before any call, so a production run and its lock never go
  through PgBouncer.
- **The Clerk secret key paired with that database,** read into the environment, never typed on a
  command line: `read -rs CLERK_SECRET_KEY && export CLERK_SECRET_KEY`. Production's `sk_live_` key
  runs only against production's exact direct host; an `sk_test_` key never against production, in
  any spelling, and only against a local database or a remote one whose URL passes the erasure pin's
  checks (TLS, no host override). A mismatch refuses before any call. A dry run needs no key.
- **The address, the same way:** `read -rs ADMIT_EMAIL && export ADMIT_EMAIL`. It is trimmed and
  lower-cased, and no output prints it. The purge needs no address.
- **No other admit, remove or purge running.** A second run refuses on the correction's lock
  (`another admit, remove or purge run holds the lock`); re-run once the first ends.
- **Afterwards:** `unset ADMIT_EMAIL CLERK_SECRET_KEY PURGE_AS_OF`.

```bash
# dry run: the database only
DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct admit
# asks Clerk, then acts
DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct admit --apply
```

The dry run reads the admission's state and calls nothing at Clerk. The apply's line says what
happened. Each answer, and what to do next:

| The line says                                                                    | It means, and next                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sent 1 invitation and wrote 1 create admission`                                 | Done. Clerk emails the invitation; it and the admission last 14 days.                                                                                                                                                                                               |
| `wrote 1 create admission for a matching pending invitation`                     | Done. An invitation already stood and is still usable for over a day; no second email.                                                                                                                                                                              |
| `a live create admission already stands … unchanged`                             | Nothing to do: its expiry is not extended. If they cannot get in, see "A tester can't get in".                                                                                                                                                                      |
| `an account already exists for this address`                                     | They have a Clerk account. Confirm on the verified channel that it is theirs, then re-run with `--recover`: it writes the admission (replacing an expired one) and sends nothing.                                                                                   |
| `--recover needs exactly one account whose verified primary address is this one` | The account holds the address only as a secondary or unverified one, or two accounts match. Nothing written; ask the maintainer.                                                                                                                                    |
| `this address's create admission has expired`                                    | Re-confirm on the verified channel, then re-run with `--fresh`: with a usable pending invitation it replaces the row and sends nothing; otherwise it deletes the address's invitations, sends a new one and replaces the row. With an account, `--recover` instead. |
| `replaced 1 expired create admission …`                                          | Done, by `--fresh` or `--recover`; the line says whether an invitation was sent.                                                                                                                                                                                    |
| `revoked or expired` / `too old to confirm usable`                               | Run `--remove` (below), then a plain admit.                                                                                                                                                                                                                         |
| `holds a join admission`                                                         | Never touched by this correction. G1 builds no joining: see "A tester can't get in", cause 3.                                                                                                                                                                       |
| `K13: an unrecognised refusal, a timeout or a permission failure at Clerk`       | Clerk failed. No admission was written (a remove keeps the admission); the line says how many invitations were deleted before it, and carries the status and Clerk's code only. Re-run the same command later; if it persists, check the key.                       |
| `admit failed after …`                                                           | A database failure. The counts say what already happened at Clerk (an invitation sent or deleted). Re-run the dry run, then the same command: a `--fresh` that sent is finished by `--fresh` again, with no second email.                                           |

### Remove an unused admission

**When:** the person no longer wants in before they set up, an erasure before setup ("Leaving" →
[Before setup](#before-setup-no-household-yet)), or the table above says so. The prerequisites above, with the address.

```bash
# dry run: counts the unused admissions
DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct admit --remove
DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct admit --remove --apply
#   → "deleted I invitation(s) and A unused admission(s) for the address"
```

It deletes every Clerk invitation for exactly this address, whatever its status, then the address's
unused admissions. A deleted invitation cannot be accepted and keeps no copy of the address; a used
admission (a household was made) is never touched. A Clerk failure stops before the database is
touched, so the admission stays for a re-run. **Read back:** the dry run again says `would delete 0 unused
admission(s)`, and the Clerk dashboard (Users → Invitations) lists none for the address. **Then the
Waitlist** (Clerk dashboard → Waitlist): remove any entry for the address by hand. A Waitlist entry
is taken to be a separate record that deleting the invitation leaves in place (untested: the Waitlist
is off), so it is checked every time.

An adult may have been admitted at more than one address (sign-in is Google-only, and a parent is
often re-invited at another). Wherever this section is used to remove a person rather than one
address, run it for **every** address they were admitted at: the Clerk user's addresses and every
address the maintainer's own invitation messages to them went to, read in the maintainer's mailbox
before those messages are deleted.

## Set up one group by hand, before the setup screen

**When:** an invited adult is to have their own group set up by hand instead of on the setup screen, and the
maintainer has decided to set it up for them by hand _(maintainer, 2026-12-23)_. It stitches three
existing pieces in order: [Admit a family](#admit-a-family-beta1-g1-k13), the
`create-household-2026-11-17` correction, and
[Remove an unused admission](#remove-an-unused-admission). Each step links its section rather than
restating it.

⛔ **Preconditions, all three before step 1:**

- **The request is confirmed on the verified channel**, as [Admit a family](#admit-a-family-beta1-g1-k13)
  requires (Delete a household → Precondition 1). This path is for that adult only.
- **The published words cover it, on `main`.** Do not start step 1 until the notice's
  "Two kinds of adult have no statement on record" line (`docs/privacy/notice.md`, "Who it is for")
  and the data inventory's matching lines name a group set up by hand before the setup screen, and
  cover this one: they name one group, so a second needs its own wording first.
  Until they do, the notice says the maintainer's own group is the only one set up without the
  statement, and step 6 makes that false. Check it again before step 6's `--apply`.
- **Admit a family's prerequisites:** your own machine, an interactive terminal, the production
  direct string read with `read -rs PROD_DB` (never typed on a command line; § "The fresh start"
  says why), and no other admit, remove or purge running. Steps 2, 6 and 8 can be days apart, so
  each reads its own variables and unsets them after: a run that finds one unset refuses
  before acting (`… is not set; nothing done`, or `Set DATABASE_URL_UNPOOLED …`), and the fix is to
  read it again.

**What this path does not do,** said plainly so nobody reads more into it:

- **No 13+ statement is recorded.** The setup screen asks for the tick, but this path skips the
  screen, so the adult's membership keeps `audience_statement_version` and `audience_statement_at` NULL. The rule still holds: the
  account holder is 18 or older, and everyone they add is 13 or older: step 5 asks them by message
  instead, and that reply is not a statement on record. The gap closes when `create-household`
  refuses (13+ PR 5b, below).
- **The group is named "Home"** (`HOUSEHOLD_DEFAULT_NAME`), and there is no rename yet ("A tester
  reports a wrong entry", step 3).
- **One group, one adult.** It makes a new group; it never adds an adult to an existing one (that is
  "A tester can't get in", cause 4).

**This entry ends when `create-household` refuses**, which 13+ PR 5b
([plan](./plans/beta1-a13t-setup-tick.md), Split) makes it do. The PR
that adds that refusal retires or rewrites this section.

### Steps

1. **Pull `main`** in the main checkout (`git pull --ff-only origin main && pnpm install`), so the
   corrections you run are the merged ones. Do it again at the start of steps 6 and 8. At step 6,
   check this section is still on `main`: if `create-household` refuses by then, this path has
   ended. Step 8 runs whenever step 6 printed `created`, since its own section stays.
2. **Admit the address.** Read the database string, the address and the Clerk key. Paste these
   **one line at a time**, pressing Enter after each, then the value at the blank prompt: pasted as
   a block, `read -s` reads nothing and the variable stays empty.

   ```bash
   read -rs PROD_DB
   read -rs ADMIT_EMAIL && export ADMIT_EMAIL
   read -rs CLERK_SECRET_KEY && export CLERK_SECRET_KEY
   ```

   Then run [Admit a family](#admit-a-family-beta1-g1-k13)'s dry run and its `--apply`. The dry run
   of a new address says
   `--apply would ask Clerk for this address's accounts and invitations, then act by K13's table (admit); …`
   and the apply says `sent 1 invitation and wrote 1 create admission (K13)`. Every other line is in
   that section's table, with what to do next. Then `unset ADMIT_EMAIL CLERK_SECRET_KEY PROD_DB`:
   step 3 waits on the adult, and steps 6 and 8 read what they need again.

3. **The adult accepts Clerk's email and signs in** with the address it went to. They see
   **"No group for this account"**: expected, since no group exists yet.
4. **Read their Clerk user id** from the **production** instance's dashboard → Users: the user whose
   address is the one admitted, its `user_…` id. 🔴 Never the development instance: it is a separate
   user pool, and its id never signs in to production (§ "Before chunk 1c of AUTH-1" → 2). The id is
   personal data: never paste it into a PR, an issue, a commit or the corrections Applied table.
   Leave `create-household-2026-11-17`'s Applied row as it is, with no date for this run: a date
   there would publish the day one family's group was made. Its `pending` is already out of date
   (the fresh start ran it), and its wording is a tech-debt row.
5. **Tell them the rule and where the notice is, and wait for their yes.** The setup screen would
   show both, and this path skips it. On the verified channel, send the privacy notice's link
   (`https://www.mat-plan.dev/privacy`) and the rule in the statement's own words: "I'm 18 or older,
   and everyone I add will be 13 or older." Ask them to reply that it is true of them. Go on to step
   6 only once they have. Their reply stays in the mailbox like any household's message; the app
   does not record it as a 13+ statement.
6. **Create the group.** Pull again (step 1). Read the database string and the id, one line each
   with nothing else on it (`read -rs PROD_DB`, then `read -rs ids`), then:

   ```bash
   # dry run
   CREATE_HOUSEHOLD_CLERK_USER_IDS="$ids" DATABASE_URL_UNPOOLED="$PROD_DB" \
     pnpm --filter @mat-plan/db db:correct create-household-2026-11-17
   # writes (after the second precondition above holds)
   CREATE_HOUSEHOLD_CLERK_USER_IDS="$ids" DATABASE_URL_UNPOOLED="$PROD_DB" \
     pnpm --filter @mat-plan/db db:correct create-household-2026-11-17 --apply
   ```

   Check the `target:` line names production's direct host before `--apply`. The output is counts and
   positions only, never the id, so the check that it is the right account is yours, at step 4.
   Then `unset ids PROD_DB`: step 7 waits on the adult.

   | The line says                                                                                                | It means, and next                                                                                                                                                  |
   | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `would create 1 household with 1 account(s), each as owner`                                                  | The dry run. More than 1 account means `$ids` holds more than this adult's id: read it again.                                                                       |
   | `created 1 household with 1 account(s), each as owner`                                                       | Done.                                                                                                                                                               |
   | `set CREATE_HOUSEHOLD_CLERK_USER_IDS for this one command: …`                                                | `$ids` is empty. Read it again with `read -rs ids`.                                                                                                                 |
   | `account 1 of 1 is not shaped like a Clerk user id …`                                                        | Not a `user_…` id: copied wrong. Read it again from the dashboard.                                                                                                  |
   | `1 of 1 accounts already have a live membership; nothing written. If an earlier --apply …`                   | This account already has a group, from an earlier `--apply` or another way in. Nothing to create: go to step 7.                                                     |
   | `the target is the preview database …` / `the target URL names no database …`                                | `$PROD_DB` is the wrong string. Read production's direct string again.                                                                                              |
   | `create-household-2026-11-17 failed (nothing committed, unless it failed at COMMIT: …): <code> <constraint>` | A database failure, redacted to a SQLSTATE and a constraint name. Run the dry run: `already have a live membership` means it committed; otherwise re-run `--apply`. |

7. **The adult reloads.** The athlete list replaces "No group for this account", still empty. They
   add themselves with **Add athlete** (`/p/new`), choosing **18 or older**, then anyone they train,
   each 13 or older. If they still see "No group for this account" after step 6 printed `created`
   (or `already have a live membership`), it is
   [A tester can't get in](#a-tester-cant-get-in-beta1-g1-o5), cause 1 first.
8. **Remove the now-unused admission.** The group was made by hand, so the admission from step 2 was
   never used, and it still holds the address with nothing left to use it for. Pull again (step 1),
   read `PROD_DB`, `ADMIT_EMAIL` and the Clerk key as step 2 does, and run
   [Remove an unused admission](#remove-an-unused-admission): its dry run says
   `--apply would delete 1 unused admission(s) and every invitation for the address; …`, and its apply
   `deleted I invitation(s) and 1 unused admission(s) for the address`. It deletes invitations and
   admissions only, never the account the adult signed in with. Read it back as that section says.
9. **Unset every variable** (`unset ADMIT_EMAIL CLERK_SECRET_KEY ids PROD_DB`) and clear the
   scrollback. Keep no output: the counts describe one family.

## A tester can't get in (BETA1-G1 O5)

**When:** an invited adult says they signed in and see "No group for this account", or never
reached setup.

The screen is cause-free on purpose (`NO_HOUSEHOLD_COPY` in `apps/web/components/onboarding/onboarding-copy.ts` holds the
list of causes), so only the operator can tell them apart. ⛔ **Talk to the person on the verified
channel only** (Delete a household → Precondition 1), never on whatever address the message came from: "let me in" from the wrong person is
how a stranger joins a family's household. Work through the causes in order:

1. **The wrong Google account,** the likeliest on a phone. Ask whether they signed in with the
   address the invitation went to (the screen shows theirs after "Signed in as"); they need not send
   it. If not, the fix is theirs: Sign out, then
   sign in with that address.
2. **An admission that is missing, expired or used.** Run § "Admit a family"'s dry run with their
   address (its prerequisites first). It reads the admission's state and never prints the address:
   `already stands` means the admission is fine and the cause is another one (if Clerk could not be reached
   when they opened the app, Sentry may show `setup_outcome: clerk_unavailable`, sent once per server process, so no event rules nothing out; ask for a reload once Clerk answers); `has expired` is
   re-issued with `--fresh`, and `--apply would ask Clerk` (none stands) with a plain admit, each
   only after re-confirming on the verified channel; a join refusal is cause 3. A **used** one has had its email cleared, so it is found through `household_members` and
   the Clerk dashboard instead: a household was made with it, and this is step 4.
3. **A join admission** (one issued with a household already set). G1 does not build joining, so the
   person sees the same screen by design. Tell them it is expected; nothing to do until `INVITE-1` or
   G2's invites ship.
4. **A second adult in the same family.** Their login has no membership yet. Bind it with the
   `household-claim-2026-10-25` correction after the household's owner confirms on the verified
   channel.
5. **A removed member.** Not re-added from here. The household's owner asks on the verified
   channel, and it is handled as step 4. **Keep the removal's ledger entry until its own date:** without it, a
   restore to before that removal would bring the old membership back, even if the adult has been removed again
   since. If the removal itself was a mistake, the maintainer takes it
   back instead ([Undo a removal](#undo-a-removal)).
6. **Lost access to the Google account itself.** Clerk cannot recover a Google account, and lost
   access does not prove nobody else holds it. So the old login loses access first: the owner
   confirms which membership was theirs (`household_members`, by its Clerk user id, never by
   name), and that Clerk user is deleted in the dashboard, which ends its sessions. If they were the
   group's only admin, the maintainer confirms instead. Then the new address is a new adult: admit it
   (step 2), bind it (step 4). Last, once the adult says the new account opens the group, the maintainer removes the
   old membership ([Remove an adult from a group](#remove-an-adult-from-a-group-member-1), asked by
   `maintainer`, because the new account joined later). The old account's id is no longer in the dashboard:
   read it at that sitting from `household_members`, in a read-only session (the one live account in
   the group that Clerk no longer has; more than one: stop), and write it nowhere. Send no message to the lost address. In that order the group is never without an
   admin.

**A bind here records no 13+ statement.** `household-claim` leaves the adult's
`audience_statement_version` and `audience_statement_at` NULL, as the notice says of an adult added
to an existing household by hand. ⛔ **`create-household` is never the fix for a tester:** it is run
for no household but the maintainer's own _(maintainer, 2026-12-17, 13+ PR 3's D3)_, with one
exception: [Set up one group by hand](#set-up-one-group-by-hand-before-the-setup-screen), for one
invited adult, after the notice names it _(maintainer, 2026-12-23)_; such a group has no used
admission, so for its adult skip cause 2's admit and check `household_members` instead. Otherwise
never, because the
adults it binds have no statement on record, and the notice's "Who it is for" names which groups'
adults have none: the maintainer's own, and any group set up by hand once it says so. A new household comes in through setup,
which asks for the tick; 13+ PR 5b makes the correction refuse.

**Where to look.** The Sentry tag `scope_outcome: no_membership` counts signed-in adults with no
membership, an invited adult opening the app before setup included (expected); [A cross-household scope miss](#a-cross-household-scope-miss-the-ten-1-alert) → Triage
has its table. Neither that tag nor setup's refusal tag carries an email or an id, by design, so the
person's own answer to step 1 is the only link between an event and a person. If you cannot tell the
cause, ask; do not read more data.

**If nobody can sign in,** this is not the runbook: see
["Sign-in is broken in dev or preview"](#sign-in-is-broken-in-dev-or-preview--tell-the-four-causes-apart)
and the incident page (`docs/beta/incident-procedure.md`, lane O's O-5).

## Leaving: the mailbox, the read-back and every store (BETA1-G1 O5)

**When:** every deletion, on its apply day. [Delete a household](#delete-a-household-and-everyone-in-it-priv-1)
runs steps 1 and 2 below after its step 6, and
[Erase one athlete](#erase-one-athlete-fam-1-step-5) after its step 5 (or 5a); each then closes out
once, at its own last step. This section also holds what is done before setup, every store and
which step reaches it, and what the household is told.

There is no separate withdrawal procedure. mat-plan collects no consent paperwork, so a family that no longer
agrees to the app holding their data asks for a deletion, like anyone else: an owner's request,
verified and scoped by Delete a household → Precondition 1 _(maintainer, 2026-12-16, 13+ decided
items 6 and 7; 2026-12-17, `process/erasure-confirmation-pr`)_.

### Steps

1. **The mailbox and the operator's own copies, on the apply day.** Delete every emailed export: in
   the maintainer's mailbox (received, sent and trash) and any copy downloaded to the operator's
   machine. Delete any message that names an erased athlete or carries their logged values. For a
   household, its other mail goes too: the beta rule keeps a household's mail while it is in the
   beta and deletes it when it ends or they leave _(maintainer, 2026-12-01)_; for one athlete, the
   remaining household's mail stays. **The rest of the confirmation thread is kept** until the
   close-out deletes it, once the held branch is deleted: it records how the request was confirmed.
   Any message in it that carries an export, an athlete's name or a logged value goes today, with the other mail above.
2. **Read back** every store outside the database before closing: for each account step 6 deletes,
   the waitlist entry absent, and the invitation no longer listed, any status, and the unused
   admission gone, for each address (step 5b); the mailbox and the operator's
   copies searched again and clear, except the rest of the confirmation thread; for a
   household, the Clerk users gone, except an account kept by step 6's rule. A store that failed is
   recorded as pending in the ledger and retried, without re-running the database erasure. For one
   athlete, a program removal Erase one athlete's step 5a left `refused: asked again` or `held:
maintainer` is recorded as pending too: the household's program, asked about once more or held as
   "A hold has a limit" says, which does not hold up the athlete's close-out. The household is not
   told it is done until every applicable store reads back.

### Before setup (no household yet)

An adult was invited (and perhaps admitted), but no household was made and no athlete exists. An
unused admission and a pending invitation for their address may exist. No pause and no ledger
entry: there is nothing in the database to restore.

1. **Verify** that the request comes from that adult, at the address they were invited at (Delete a
   household → Precondition 1, its second arm). There is no owner yet, so the role check does not
   apply.
2. **Close the way in first,** so setup cannot happen while this runs: delete every Clerk
   invitation, any status, and every unused admission for **each address they were admitted at**
   (the Clerk user's addresses, if an account exists, and every address the maintainer's own
   invitation messages to them went to, read in the maintainer's mailbox before those messages are deleted), with § "Remove an unused admission" (`admit --remove`) once
   per address. Read each back.
3. **Confirm no household was made.** If a Clerk account exists for their address, check that it
   holds no membership (`household_members`, by its Clerk user id). **If it holds one, stop:** setup
   happened, and this is the household path above, with its 7-day pause.
4. **Only then remove** their waitlist entry, the Clerk account if one exists, and the mailbox and
   operator copies, as step 1 above does.
5. **Read back** each, as step 2 does, then tell them it is done, and delete the thread.

### Every store, and which step reaches it

A checklist, not a second "what remains" list: that list is [notice.md](./privacy/notice.md) →
"Deleting your data". Each row cites the inventory, which owns retention.

| Store                                                           | Whole household                                                                                                                                                                                         | One athlete                                                                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| The database, hidden rows included (inventory §1a, §5)          | Delete a household, step 4                                                                                                                                                                              | Erase one athlete; its report and confirmations still apply to household-owned programs and typed movements                |
| A used admission (spec K13)                                     | Step 4 (migration (d) put admissions in the erasure graph)                                                                                                                                              | Stays: it belongs to the household                                                                                         |
| An unused admission and a Clerk invitation, any status          | Delete a household step 5b, for each address the adult was admitted at (`admit --remove`)                                                                                                               | Not touched                                                                                                                |
| Clerk accounts and their sessions                               | Delete a household steps 0b, 5b and 6; an account kept by step 6's rule stays (deleting a user ends its sessions)                                                                                       | Not touched                                                                                                                |
| Clerk's own sign-in logs                                        | Not reached: Clerk's retention after a user is deleted is a console read still owed (inventory §8)                                                                                                      | Not touched                                                                                                                |
| A Clerk waitlist entry                                          | Delete a household step 5b                                                                                                                                                                              | Not touched                                                                                                                |
| The maintainer's mailbox                                        | Leaving step 1; the confirmation thread at the close-out. A request that never reaches the apply: its threads and any emailed copy at the cancel, withdrawal or lapse (The deletion ledger → Retention) | Leaving step 1; its threads at Erase one athlete step 6. A request that never reaches the apply: the same as a household's |
| Neon point-in-time history and the held restore branch          | Their own windows (inventory §8); the branch at close-out                                                                                                                                               | The same                                                                                                                   |
| The deletion ledger entry                                       | Created at step 0; deleted on the ledger's own rule                                                                                                                                                     | The same                                                                                                                   |
| Sentry, Vercel logs                                             | Their own windows (inventory §7, §8). Sentry is not "no id": a scope-miss event carries a refused resource's public id                                                                                  | The same                                                                                                                   |
| Upstash keys                                                    | The app's keys expire in minutes; Upstash's own retention is a console read still owed (inventory §8)                                                                                                   | The same                                                                                                                   |
| A Clerk user id in the scope-capture set (`reportedUnresolved`) | Held in the server process's memory until it restarts (inventory §8)                                                                                                                                    | The same                                                                                                                   |
| Exports the family downloaded, and their browsers               | Theirs (inventory §8)                                                                                                                                                                                   | The same                                                                                                                   |

### What the household is told

On the verified channel, with no athlete's name and no logged value in any message:

1. **On verifying:** the request is received, and the scope question; then, for a household, whose
   each adult profile is and who has turned 18 (Precondition 1).
2. **Once the scope is confirmed and everyone who must be told is found:** what will be erased; the date, 7 days out; that replying cancels
   it (for an adult athlete's own request, only that adult's reply); that nothing changes until
   then; the export offer (Delete a household step 1). For a household, or an owner's request about
   any one athlete, every other live owner gets their own message, where a reply objects rather than
   cancels (each section's Precondition 1). So does each athlete 18 or older it would erase who is
   not an owner, at their sign-in account's address; they may object the same way. For a household,
   that message also names the profile taken to be theirs, by its link, and says they may ask, before the date, for a full copy of their own record. For an adult athlete's own
   request each owner is told, but nobody can object: only that adult can cancel it.
3. **Immediately before the apply:** the re-confirmation Precondition 1 requires. No answer is not a
   yes: wait. Unanswered 7 days after it was sent, the request lapses: nothing is deleted, the
   requester is told, and its mail is deleted at once (The deletion ledger → Retention).
4. **After every store reads back:** it is done; the date the held restore copy will be deleted; and
   notice.md → "Deleting your data" for what remains.

### What is proven, and what is not

- The database erasure is proven only as far as each erasure runbook says of itself.
- The stores outside the database are dashboard acts; step 2's readback is their only evidence, and
  the ledger records it.
- Admissions are the code's: migration (d) added the table, the admit correction writes it, and
  `admit --remove`, the purge and setup itself remove its unused rows. Which addresses a person was
  admitted at is not the code's: step 5b and "Before setup" step 2 read them from Clerk and the
  maintainer's own invitation messages.
- The household erasure's dry run was walked once, by the maintainer, on a throwaway branch of the
  preview project where the seed household was given new ids (2026-12-05, #916: the preview holds no
  other household, and nothing in the app creates one); an agent session never runs an erasure entry
  against a remote database. `--apply` is rehearsed on PGlite by `db:verify` only. Its record
  keeps only the `would erase … row(s)` lines and the total.

## A library movement is withdrawn (BETA1-G1 O5)

**When:** a movement in the shared library turns out to be unsafe or wrong, and households should
stop using it.

**Today it cannot be withdrawn.** Three things hold it in place:

- CI's append-only guards refuse removing a shipped slug (`.github/scripts/check-catalog-append-only.mjs`;
  `packages/shared/src/catalog/approvals.ts:66`);
- the seed only inserts, so a slug removed from the source would stay a live row anyway
  (`packages/db/src/seed.ts:470`, `:509`);
- nothing may set `movements.deleted_at` (`packages/db/src/schema.ts:872`).

**The interim** _(maintainer, 2026-12-01)_: tell each household, on the verified channel, not to
use the movement, and name the replacement if there is one. A household's own programs that use it
keep working; nothing is changed for them.

**The fix is [`CAT-6`](./plan.md#cat-6)**, a guarded correction that withdraws one catalog movement,
the contract owner's, after the invite. A household's own typed movement is a different case:
[Remove one program, workout or typed item on request](#remove-one-program-workout-or-typed-item-on-request).

## Clear the waitlist (BETA1-G1 O5)

**The rule** _(maintainer, 2026-12-01)_: a waitlist entry is removed when its invitation goes out, and
every 30 days otherwise. It is stated in inventory §8 and the notice with migration (d).

1. **When you invite someone from the waitlist,** remove their entry the same day: Clerk dashboard →
   the production instance → Waitlist → the entry → remove.
2. **Every 30 days,** remove **every** remaining entry the same way, and note the date (no
   addresses) in the ops notes. So no entry outlives one 30-day cycle.
3. **On request,** remove an entry at once, as `notice.md` promises, once the request is confirmed
   from the address on the entry. Never say whether some other address is on the waitlist.

The notice and inventory §8 have stated this rule since 2026-12-11 (with migration (d)).

**The waitlist is closed** (access mode `Invite-only` again since December 2026): the sign-in screen
no longer offers it. Steps 1–3 still apply to the entries made before it closed. ⏳ **Confirm once,
before relying on them:** that the dashboard's Waitlist page is still reachable under `Invite-only`
and lists those entries (count only, never an address), and that `accounts.mat-plan.dev/waitlist`
no longer takes an address (load it, never submit). Record both, dated, here.

## Purge expired admissions (BETA1-G1 K13)

The rule: an unused admission is deleted at a weekly clean-up, by hand, once 30 days have passed
since it expired (notice, inventory §8). It is the `admit` correction's `--purge`, with § "Admit a
family"'s prerequisites (no address). A used admission is never due: it goes with its household.

```bash
DATABASE_URL_UNPOOLED="$PROD_DB" pnpm --filter @mat-plan/db db:correct admit --purge --show-due-addresses
#   → "N unused admission(s) are due (expired more than 30 days); …"
#   → "as of 2026-12-21T15:04:05.123Z: set PURGE_AS_OF to this instant for --apply"
#   → the due addresses, between "----- due addresses: begin -----" and "… end -----"
```

`--show-due-addresses` prints only to an interactive terminal outside CI (a pipe or CI refuses), and
only on a dry run; it is for step 1 below and nothing else: never under a recorded terminal session,
never copied anywhere. Each run, by hand:

1. **For each address the dry run lists, before the apply,** find the maintainer's invitation
   messages to it in the mailbox. ⛔ **Ask whether that person set up a household, not whether this
   address did:** an adult invited at one address is often re-invited at another (sign-in is
   Google-only, and an address outside printable ASCII is refused), and a used admission keeps no
   email to link the two. Read the messages: if the person was admitted at any other address,
   **keep them**. Messages that never mention another address are not proof: check the person's
   name against the owners of every live household (Clerk dashboard → Users) first. If it is still
   unclear, keep them and ask the maintainer. Otherwise delete the messages from the mailbox
   (received, sent and trash) _(maintainer, 2026-12-11, #1022 decision 4)_. Note the date in the ops
   notes, never the address. The addresses to look for are the Clerk account's addresses and the
   maintainer's own invitation messages in the mailbox _(maintainer, 2026-12-17, erasure-40)_. Remove any
   Clerk Waitlist entry for the address (dashboard → Waitlist). **Then clear the terminal** (`clear`,
   and the scrollback), so the list does not stay on screen.
2. **Apply, as of the dry run:** `export PURGE_AS_OF=<the instant the dry run printed>`, then
   `admit --purge --apply`. It deletes what was due **at that instant**, the list step 1 worked
   from: an admission that fell due since waits for next week. A missing, malformed or future
   `PURGE_AS_OF` refuses. For each due address it deletes that address's Clerk
   invitations, then its due admissions; an address that also holds another unused admission keeps
   its invitations. It answers `purged A due admission(s) over N address(es); deleted I
invitation(s)`, then two counts: addresses whose invitations were kept, and **stranded** pending
   invitations (an address with no unused admission). A stranded one is acted on only with
   § "Remove an unused admission", for that address, after checking why it exists. If Clerk cannot
   be read for that count, the line says `stranded count unavailable`: the purge itself finished.
3. **A Clerk failure** stops the run at the address it names by position (`stopped at address k of
N`) and how many it deleted before it; those stay deleted, the rest are kept. Re-run later, with
   the same `PURGE_AS_OF`: it starts again from what is still due. A database failure says the same
   counts (`admit failed after …`).

---

## AUTH-1 — the consent and dashboard checklist (PRIV-1 supplies it)

[beta-1.md](./milestones/beta-1.md) §3 says Clerk's dashboard settings "live nowhere in code, so they
go in a runbook checklist". This is that checklist's privacy half, written by `PRIV-1` so `AUTH-1` does
not have to invent it. `AUTH-1` owns the rest (the Google OAuth credentials, the domain, the
invite-only setting).

- [x] **The privacy-policy URL — answered 2026-10-21.** Point it at `/privacy` on the app's own
      domain; **`PRIV-2` landed** (#291), so the URL exists. It is set on the Clerk **Legal** page
      alongside the consent setting in the next box, not on Google's console.
      📌 **The verified-domain worry is a PRODUCTION-only question.** A **development** instance never
      touches Google's OAuth consent screen at all — Clerk's docs: _"For development instances, Clerk
      uses preconfigured shared OAuth credentials and redirect URIs — no other configuration is
      needed."_ So there is no Google console to read until the production instance is configured, and
      the original assumption (safe if wrong) still stands for that day.
      🔴 **That day arrived (2026-10-26), and Google has MOVED this console.** The single "OAuth
      consent screen" page this checklist described no longer exists; it is now **Google Auth
      Platform**, split four ways — and the paths matter because the boxes below point at them:

      | What you need | Where it is now |
      | --- | --- |
      | App name, support email, **authorized domains**, **privacy-policy URL** | **Branding** |
      | User type (External), **publishing status**, test users | **Audience** |
      | The scope list | **Data Access** |
      | The OAuth 2.0 client ids | **Clients** |

      ⚠️ **Publishing status is a real decision, not a formality** (**Audience**): *Testing* caps the
      app at **100 users**, each added by hand, and external users cannot sign in; *In production* is
      what Clerk's own docs require of a production instance. `userinfo.email` / `userinfo.profile`
      are **non-sensitive** scopes, so publishing does not trigger the long verification that
      sensitive scopes do.
      📌 **The Authorized JavaScript origin is the origin the BROWSER loads the app from**, which is
      not the redirect URI: the redirect goes to Clerk's own subdomain (`clerk.<domain>`), copied from
      Clerk so it cannot drift, while the origin is the app's. If both the apex and `www` resolve, add
      both — a mismatch fails silently.

- [ ] **A consent step at sign-up, before the first write. Two thirds answered 2026-10-21; the third
      is the one that matters and is deliberately still open.**
      ✅ **It exists and it is named** _"Require express consent to legal documents"_, on the Clerk
      dashboard's **Legal** page, with Terms-of-Service and Privacy-Policy URL fields beside it.
      ✅ **It needs no code here**: enabling it renders the checkbox inside the prebuilt `<SignUp />`
      and the Account Portal, and Clerk handles the acceptance flow. (A **custom** sign-up UI would
      have to handle it by hand — relevant only if 1c stops using the prebuilt component.)
      🔴 **Whether it BLOCKS sign-up until ticked is NOT stated by the docs.** Clerk's
      [changelog](https://clerk.com/changelog/2024-11-11-legal-consent) says users are _"required to
      accept your legal documents before they are allowed to create an account"_; the current
      [legal-compliance guide](https://clerk.com/docs/guides/secure/legal-compliance) describes only
      that a checkbox appears and never states the mechanism. A changelog entry from 2024 is not a
      behavioural guarantee for the installed `@clerk/nextjs`. **So test it, in the development
      instance, which is the whole reason to have one:** enable the setting, open `/sign-in`,
      attempt a Google sign-up **without** ticking the box, and record here what happened. If it
      does not block, `AUTH-1` adds an in-app consent step. Do not ship sign-in on the assumption
      that a vendor checkbox is doing this.
- [ ] **What records the consent.** Beta 0 has no account table and no consent column, so the
      **invitation is the record** — sign-up is invitation-only, so who was asked and when is known.
      Storing a consent timestamp is a Beta 1 item. Say which of these is true in the notice.
- [ ] **Update the notice before sign-in goes live**, not after: [notice.md](./privacy/notice.md) →
      "What is changing" currently describes Clerk and Google in the future tense, and the processor
      table in [data-inventory.md](./privacy/data-inventory.md) marks both "not wired".
- [ ] **Confirm the production `DATABASE_URL` carries an `sslmode` parameter.** `client.ts` upgrades
      one to `verify-full` but explicitly will not invent one, and nothing validates it — so TLS
      verification in production is an environment fact, not a code guarantee.

### The dashboard half — added by `AUTH-1` chunk 1a

1a merged with `@clerk/nextjs` **wired and dark**: both keys optional, no instance configured, nothing
sent to Clerk. Everything below is what has to be true **before an instance is pointed at production**.
Work it top to bottom with the console open; several boxes are one console read each and are owed as
`data-inventory.md` rows, not as opinions.

📌 **There is no separate "create a development instance" step, which is why this list never had one.**
Creating the application at [dashboard.clerk.com](https://dashboard.clerk.com) **is** creating the
development instance — an app is born with one and it is the default context. A **production** instance
is a later, explicit act from the instance dropdown, and the first box below is what says not to do it
yet. Navigation paths in this list are the dashboard's **current** ones (verified 2026-10-21); Clerk
moves them, so treat a path that does not resolve as a renamed page, not a missing feature.

- [x] ✅ **Production keys stay UNSET until chunk 1c — DISCHARGED 2026-10-29**, when `1c-3` made the
      session the boundary and the keys went into Vercel (Production scope; the publishable half as
      **Config**, not Secret — it is public by design and Vercel refuses the contradiction). Kept for
      the reasoning, which is still the reason not to light an instance early. This was about _not_ doing
      something, and it is the UX panel's finding, not a precaution: between 1a and 1c a completed
      Google sign-in granted nothing, landed on `APP_HOME_PATH`, and was bounced to `/gate` for the
      shared password — so the reward for signing in was a password prompt, with no explanation on
      screen. ✅ That shape is gone at `1d`: sign-in is the only door and lands on the picker. Use
      the **development** instance for everything in this list. The Clerk user id that chunk 1b's claim
      correction needs is read from **Clerk's own dashboard**, which is where the 1b box below already
      sends you; it does not require the app's `/sign-in` to be live in production.
- [x] ✅ **The production instance's custom domain — DONE 2026-10-29.** A production instance serves its Frontend API from
      `clerk.<domain>` and its Account Portal from `accounts.<domain>`; neither resolves until CNAMEs
      exist. The dashboard's **Configure → Domains** lists the full set — the mail/DKIM entries carry
      an instance id, so copy them rather than reconstruct them. The two that gate sign-in:

      | Host | Type | Target |
      | --- | --- | --- |
      | `clerk.<domain>` | CNAME | `frontend-api.clerk.services` |
      | `accounts.<domain>` | CNAME | `accounts.clerk.services` |

      ⚠️ **Set this up in the PRODUCTION instance.** The dashboard opens on **development**, where
      every page in this list renders plausibly — a Domains tab showing a `*.clerk.accounts.dev`
      primary badged _Development domain_ is the tell. The environment selector sits beside the
      application name.

      **Three diagnostics, because the failure modes are indistinguishable from the app side.** Each
      answers a different question and none requires the dashboard:

      | Symptom | Command | Reading |
      | --- | --- | --- |
      | clerk-js 404s, browser reports a CORS error | `dig +short zzz-nope.<domain> A` | A deliberately non-existent subdomain resolving means a **wildcard** is answering for `clerk.*` too, sending it to the app host — which 404s on an unknown hostname. A specific CNAME beats a wildcard, so add the records; the wildcard can stay. |
      | TLS `handshake failure`, no HTTP status | `curl -o /dev/null -w '%{http_code}' https://<frontend-api>/v1/client` on **both** instances | Development answering **200** while `clerk.<domain>` answers **000** is conclusive: Clerk is healthy, the custom hostname has no certificate. Not CSP, not CORS, not the key. |
      | Certificate seems stuck | `curl -s 'https://crt.sh/?q=clerk.<domain>&output=json'` | Empty means issuance has **never started** — the domain is unverified on Clerk's side, so waiting will not help. A result means it is in flight. |

      📌 The publishable key encodes the host Clerk expects: `base64 -d` the part after `pk_live_`.
      **A healthy result is `200` or `401`** — `401` means Clerk answered.

- [x] ✅ **Google only — verified on the PRODUCTION instance, 2026-10-29.** Every other sign-in strategy disabled, or invitation-only has a second door.
      **Path (verified 2026-10-21):** **SSO connections → Add connection → For all users → Google.**
      Disable email/password and every other strategy in the same pass; the point of the box is that
      invite-only governs one door only if there is one door.
      🔴 **The recent-sign-in check rests on this box too** (`hasRecentSignIn()`). Every method added
      here, every second factor turned on under multi-factor, or anything offered by Clerk's own "verify it's you" dialog, is one more way to make an old session
      count as recent. Before adding one, read
      [Check the recent sign-in claim](#check-the-recent-sign-in-claim-join-1) and run it again.
- [x] **Sign-up restricted to invited emails.** 🔴 **The 2026-10-21 verification was on the
      DEVELOPMENT instance, and production stayed `Open` until 2026-10-29** — proven, not suspected:
      two accounts self-created from two Google addresses with no invitation, 20 minutes apart, while
      the checklist read as satisfied. **Access mode is per-instance, like everything else on this
      page.** Set to `Invite-only` on production 2026-10-29.
      🔴 **CHANGED AGAIN 2026-11-05: production is now `Waitlist`** _(maintainer)_, verified on the
      instance. The sign-in card gains "Want early access? Join waitlist", which leaves the app for
      `accounts.mat-plan.dev/waitlist` — Clerk's hosted page, no link to the notice.
      🔴 **BACK TO `Invite-only` in December 2026** _(maintainer)_, on purpose. The weekly sign-in
      drift check saw the "Join waitlist" link go between 2026-12-11 and 2026-12-12 (issue #1084).
      The card offers no way to ask in; an uninvited sign-up is refused inside it. Entries made
      while the waitlist was open stay at Clerk until [Clear the waitlist](#clear-the-waitlist-beta1-g1-o5)
      removes them.
      ⚠️ **This mode is load-bearing for published copy.** `docs/privacy/notice.md`,
      `SIGN_IN_COPY.invitation` and the drift check's expected links (`e2e/signin.drift.ts`) describe
      it, and nothing in the repo can read the mode at runtime — so **changing it here means changing
      all three in the same breath**, or the published notice becomes false. The waitlist's retention
      is stated in `data-inventory.md` §8 (since 2026-12-11); the rule is the maintainer's
      (2026-12-01), and the procedure is [Clear the waitlist](#clear-the-waitlist-beta1-g1-o5). ✅ **It exists, it is called
      `Invite-only`** (API value `restricted`), on the **Access mode** page
      (`dashboard.clerk.com/~/user-authentication/access-mode`), one of three modes with `Open`
      (`public`) and `Waitlist` (`waitlist`). ✅ **It blocks**, per Clerk's
      [access-control docs](https://clerk.com/docs/guides/secure/restricting-access): _"The
      `<SignUp />` is accessible only to users who have been invited and have a valid invitation link.
      Users who don't have access will see a message indicating that they need an invitation to sign
      up."_ So the "no household #2" question does **not** re-open on this setting.
      🔴 **But there is no second layer, which this checklist assumed there might be.** Allowlist and
      blocklist **apply only in `Open` mode** — in `Invite-only` they do not apply at all, because
      sign-ups are already restricted. So this is **one** mechanism, not belt-and-braces, and a
      misconfiguration of it has no backstop. (Allowlist also needs a paid plan in production, so it
      was never the cheap fallback either.) The code-side exit criterion below is therefore load-bearing,
      not redundant. If it does not block, the "no household #2" question is re-opened before
      1c ships. 📌 **Which half is vendor and which is code:** account **creation** can only be held by
      the dashboard — `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is public by design, so Clerk's Frontend API
      is reachable without going through this app and no code here can sit in front of sign-up. The
      exit criterion is narrower and **is** held in code: an uninvited Google account cannot create a
      **household**. Record the residual even if the setting works — an unrestricted instance **would
      mean** Clerk holds uninvited people's email addresses, which is a `data-inventory.md` §7
      re-review trigger, not merely an availability concern.
      ✅ **DISPOSITIONED 2026-11-05 (`AUTH-1` 1d).** The trigger fired and was checked: the production
      Users list holds **two accounts, both the maintainer's own Google accounts** — no third party's
      address is held. The §7 re-read is logged in `data-inventory.md`.
      🔴 **The past tense above is deliberate and was earned the hard way.** This sentence read
      _"an unrestricted instance means Clerk holds uninvited people's email addresses"_ in the
      **present** tense, with the disposition recorded nowhere — and **two independent readers** (the
      1d plan's author and its privacy lens) each reached the same false P0 straight from this text,
      one of them mid-panel. A conditional written as a fact is a finding generator. ⏳ **Still
      genuinely unobserved:** whether a refused sign-up leaves a Clerk user record at all — see the
      1d plan's lit-panel finding 5.
- [ ] **The production instance's own Google OAuth credentials**, development instance kept separate.
      ✅ **The separation is automatic, not a discipline to maintain** (verified 2026-10-21): a
      development instance uses _"preconfigured shared OAuth credentials and redirect URIs"_ of
      Clerk's, so it **cannot** use this app's credentials and no Google Cloud Console work exists for
      dev at all. This box is entirely a production-instance box; the custom-credentials toggle
      (**Use custom credentials**, with **Enable for sign-up and sign-in**) is where it is done.
- [x] 🔴 **The exact OAuth SCOPE list — CLOSED 2026-10-26 on the production instance.** The custom-credentials screen shows `openid` · `userinfo.email` · `userinfo.profile`, and **`userinfo.profile` could not be removed** — confirmed by the maintainer in the console, not inferred from docs. So `name` and `picture` arrive whatever this app wants, and the documents were edited in the chunk that configured the instance, exactly as the conditional below required. [notice.md](./privacy/notice.md) now says plainly what Google sends and that this app **reads and stores none of it**; [data-inventory.md](./privacy/data-inventory.md) §7 records the scope list and that it cannot be narrowed. The standing prohibition is unchanged and is now the load-bearing control: **nothing may ever write `profiles.avatar`.** ⚠️ Do not reintroduce a flat "Google sends us nothing but an email address" — it is false at the token and falsifiable by anyone who looks.

- [x] 🔴 **(superseded, kept for the reasoning) The exact OAuth SCOPE list — answered 2026-10-21, and the answer is NOT the one this box
      was hoping for. It is now a named obligation on the chunk that configures the instance, not an
      open question.**
      **What was read:** Clerk's default Google scopes are exactly the conventional
      **`openid email profile`**, and the dashboard's **Scopes** field _only appears when **Use custom
      credentials** is enabled_. Two consequences:
  1. **On a development instance the scopes cannot be narrowed at all**, because dev runs on Clerk's
     shared credentials and the custom-credentials toggle is what reveals the field.
  2. **Even on production, `profile` cannot be dropped.** Clerk pre-configures and automatically
     includes the essential scopes each provider needs to authenticate; the Scopes field **adds**
     scopes, it does not subtract them. So _"pinned to the minimum that signs a user in"_ **is**
     `openid email profile`, and this box's premise — that a narrower list exists to pin — is false.
     🔴 **Therefore `picture` arrives from Google whatever we do**, and the conditional in the
     original box (_"if `profile`/`picture` is unavoidable"_) has resolved to **unavoidable**. The
     documents are edited **in the chunk that configures the instance**, as that conditional already
     required: [notice.md](./privacy/notice.md)'s **"no photos"** claim and
     [data-inventory.md](./privacy/data-inventory.md) §7's pin to _"an email address and a Google
     account identifier"_ are both too narrow for what is **received**.
     📌 **The honest edit distinguishes RECEIVING a claim from STORING it**, which is a real and
     defensible distinction and the only one that makes the notice true without overstating the
     exposure: Clerk receives a name and a picture URL in the ID token; this app reads neither and
     persists neither. **Nothing may ever write `profiles.avatar` from Clerk** (§2 already flags that
     column: what it would hold is a picture of a child), and that prohibition is now the load-bearing
     control rather than a scope setting. ⚠️ Do **not** write "Google sends us nothing but an email
     address" — it is false at the token, and a privacy notice that is false in a checkable way is
     worse than one that is wordy.
- [x] **Clerk's data region:** US only; Clerk offers no region choice (its docs, read
      2026-11-16 for `SCALE-2`; recorded in [data-inventory.md](./privacy/data-inventory.md) §7).
- [x] **Sentry's data region** (`SCALE-2`): **US**, from the organisation's Data Storage Region
      setting (the maintainer's console read, 2026-11-16; recorded in
      [data-inventory.md](./privacy/data-inventory.md) §7). On a re-check: the host of production's
      `SENTRY_DSN` reads `…ingest.us.sentry.io` (US) or `…ingest.de.sentry.io` (EU); a host with
      neither segment needs the organisation settings.
- [x] **Vercel's function region** (`SCALE-2`): **`iad1` only**, shown as Overridden (the
      only override in the tree is `apps/web/vercel.json`), in the project dashboard's Function Regions (the maintainer's read,
      2026-11-16). The dashboard is the authority. ⚠️ An `x-vercel-id` header is only a cross-check,
      and only on a response a function served: a redirect or cached page shows one region segment,
      which is the EDGE, and from US East the edge is also `iad1`, so it proves nothing.
- [ ] **Each processor's data processing agreement** (`SCALE-2`): whether one is offered, which
      version applies and whether it was accepted. Proposed as owed before the first outside family
      (Beta 1); not yet a Beta 1 exit criterion.
- [ ] 🔴 **Clerk's retention** for user records and sign-in/session logs → a `data-inventory.md` §8 row.
      `beta-1.md`'s exit criterion requires the notice to ship **with no blanks**, so read it while the
      console is open for the free-tier box rather than adding a fourth "not confirmed".
- [x] **Telemetry — answered at 1a, in code.** The installed `@clerk/nextjs` reads
      `NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED` (`dist/esm/server/constants.js`, re-read at 7.10.10)
      and `apps/web/next.config.ts` pins it on, so it holds for every build, `pnpm dev`, CI and preview
      without anyone remembering it. Keeping it off is also what keeps `clerk-telemetry.com` out of the
      CSP. **Re-check on every `@clerk/nextjs` bump.**
- [x] **Keyless auto-provisioning — answered at 1a, in code, and it mattered.** At the pinned version,
      `pnpm dev` with no publishable key would have taken Clerk's keyless path
      (`dist/esm/server/keyless-node.js` → `createAccountlessApplication`) and **provisioned a live
      Clerk application from a developer's machine** — a new processor relationship created by a dev
      server. `next.config.ts` pins `NEXT_PUBLIC_CLERK_KEYLESS_DISABLED`, and `lib/clerk.ts`
      independently refuses to render `<ClerkProvider>` without both keys, so it is two locks.
- [x] **The `'use server'` grep — run at 1a, non-empty, and pinned by a test.**
      `grep -rl "use server" apps/web/node_modules/@clerk/nextjs/dist/esm` returns **two** modules:
      `app-router/server-actions.js` (`invalidateCacheAction`, which deletes a cookie named
      `__clerk_invalidate_cache_cookie_${Date.now()}` that by construction never exists — reads
      nothing, takes no arguments) and `app-router/keyless-actions.js` (`deleteKeylessAction`, inert
      because of the box above). Both are reachable from the module graph of every page that renders
      `ClerkRoot` (`components/layout/clerk-root.tsx`); `/` and `/privacy` load no Clerk code
      (#626). `app/pages-need-a-session.test.ts` asserts the set is **exactly those two**, so a bump
      that adds a third turns CI red. **Give a Clerk bump its own reviewed PR**, the treatment
      [SECURITY.md](../.github/SECURITY.md) already gives
      `claude-code-action` — not routine Dependabot noise.
- [x] **Clerk's CSP requirements — read at 1a and recorded.** Read off the pinned version's own
      `dist/esm/server/content-security-policy.js` (`DEFAULT_DIRECTIVES`), then narrowed to what this
      app uses: the instance's **Frontend API origin** in `connect-src` (derived from the publishable
      key, exact, never a wildcard), `https://img.clerk.com` in `img-src`,
      and `worker-src 'self' blob:`. ⚠️ `https://challenges.cloudflare.com` in `frame-src`
      was REMOVED at `1d` — see the bot-protection box below. **No host is
      added to `script-src`** — `'strict-dynamic'` makes browsers ignore host sources there, and Clerk's
      script loads on this app's existing per-request nonce instead (`<ClerkProvider nonce dynamic>`;
      the vendor's own type says the nonce "requires the `dynamic` prop to also be set"). Clerk's own
      recommended policy is **not** adopted: it carries `'unsafe-inline' https: http:` in `script-src`
      and two `*.protect.clerk.com` wildcards.
- [x] ✅ **`style-src` — CLOSED 2026-10-29: `clerk-js` DOES propagate our nonce, and production needs no change.** Production is
      `style-src 'self' 'nonce-…'`; Clerk's recommended policy is `'self' 'unsafe-inline'`, and under
      CSP3 a nonce makes `'unsafe-inline'` inert — so there is no "add it as well": relaxing
      `style-src` for Clerk means **deleting the nonce for the whole app, on every route**.
      🔴 **The trap, paid for on 2026-10-22:** `proxy.ts:71` is
      `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-…'`}` with
      `isDev = env.NODE_ENV === 'development'`, so **a `pnpm dev` run allows `'unsafe-inline'` and
      every JS-injected style passes trivially.** A clean console there says **nothing** about
      production. The first attempt at this box was made against `pnpm dev`, saw zero `style-src`
      violations, and proved nothing.
      ✅ **What that run DID establish, and it rules out one of the two failure shapes:** at
      `@clerk/ui@1.41.1` **no stylesheet is fetched at all** — every asset from Clerk's CDN is `.js`
      (`ui.browser.js`, `signin_ui_*.js`, …), and styles are injected from JavaScript. So there is no
      **host** to allowlist, and the only question left is the narrow one: **does `clerk-js`
      propagate the nonce we pass (`<ClerkProvider nonce dynamic>`, then `app/layout.tsx`; now `components/layout/clerk-root.tsx`) onto the
      `<style>` elements it creates?** If it does, production needs no change at all. If it does not,
      they are blocked under `'nonce-…'` and the card goes unstyled — losing contrast, focus-visible
      and every tap target at once.
      ✅ **Answered 2026-10-29 on the live production deployment** — a stronger reading than the
      `pnpm e2e:local` procedure this box planned, because it is the real build, the real nonce and
      the real `pk_live_` instance rather than a local approximation. `/sign-in` renders Clerk's card
      **fully styled** — the Google button, its border and type, and the "Secured by Clerk" footer —
      with **no `style-src` violation**. So `clerk-js` stamps the nonce from
      `<ClerkProvider nonce dynamic>` onto the `<style>` elements it injects.
      ⚠️ **"No `style-src` violation" is the precise claim, and it is narrower than "a clean
      console."** The same page load reports **one `script-src` issue — `eval` blocked** — in
      DevTools' **Issues** panel rather than Console, which is why a glance at Console reads as clean.
      It is a different directive and a separate box (below); it does not weaken this one.
      🔴 **The prepared remedy is therefore NOT applied, and must not be.** It would have widened
      `'unsafe-inline'` for the `SIGN_IN_PATH` subtree — and because a nonce makes `'unsafe-inline'`
      inert under CSP3, that meant **deleting the nonce for the whole app on every route**. The
      measurement saved an app-wide CSP weakening that was about to be made on an assumption.
      ⚠️ **What this does NOT cover:** the sign-UP consent step, which the bot-protection box below
      records as rendering unstyled for an unrelated reason. Re-read that box rather than treating
      this one as covering every Clerk surface.
- [ ] **`script-src` — `eval` is blocked in production, and the sign-in card renders anyway.**
      Production is `script-src 'self' 'nonce-…' 'strict-dynamic'`; `'unsafe-eval'` is **dev-only**
      (`proxy.ts`, for React's richer stack traces). On the live instance `/sign-in` reports exactly
      one issue — _"Content Security Policy of your site blocks the use of `eval` in JavaScript"_ —
      while the card renders, Clerk sets `__client`, and a full Google sign-in completes. So it is
      **not fatal to sign-in**; what is unknown is whether some narrower Clerk path depends on it.
      ⚠️ **It surfaces in DevTools' Issues panel, NOT Console**, which is why the first look at this
      page read as clean. Check Issues before recording any CSP box as closed.
      🔴 **Do not reach for `'unsafe-eval'` as the fix.** It is the single most load-bearing thing a
      `script-src` can give away, and `'strict-dynamic'` plus a nonce is the policy the rest of the
      app is built on. The question to answer first is **which** code evals — Clerk's own bundle, or
      a dependency it loads — and whether the affected feature is one this app uses at all. Open.
- [x] ✅ **Clerk's BOT PROTECTION — turned OFF on the PRODUCTION instance, 2026-10-29**, which is
      option 1 below. Measured 2026-10-22, and this is the
      box that actually bit.** `1a` allowed `https://challenges.cloudflare.com` in `frame-src`, read
      off the pinned version's `DEFAULT_DIRECTIVES`. ⚠️ **At `clerk-js` 6.40.0 that is the wrong
      mechanism and the allowance is dead weight:** bot protection now loads
      `cdn.protect.clerk.com/<ins_…>/c/<id>/bootstrap.js`, which then `fetch()`es a probe on
      `*.client.protect.clerk.com` across **five ports — 443, 8443, 18443, 2082 and 992**. Against
      `connect-src 'self' ws: <frontend-api>` **all of them are blocked** (20 violations on one page
      load). Clerk's [CSP guide](https://clerk.com/docs/guides/secure/best-practices/csp-headers)
      documents the symptom: _"the challenge uses ephemeral ports. Without proper CSP configuration,
      the challenge iframe is blocked silently and sign-in/sign-up fails."_
      **The symptom is asymmetric, which is what makes it confusing:** the protection _"applies to
      sign-ups only. It never challenges a sign-in"_, so the **sign-in card renders and works** while
      the **sign-up consent step renders unstyled and its checkbox cannot be ticked**. Do not read
      that as a `style-src` failure; the console shows **zero** style violations.
      **Two ways out, and they are not equivalent:**
  1. ✅ **Preferred — turn the protection OFF**: dashboard **Protect → Protections**
     (`dashboard.clerk.com/~/protect/rules`; the page is titled _Protections_ while the URL still says
     `rules`), row **"Challenge suspicious sign-ups"**, which is **on by default for new
     applications**. Sign-up here is **Invite-only**, a strictly stronger gate than bot detection, so
     this removes a redundant dependency rather than weakening anything — and it needs **no CSP
     change**.
  2. ⚠️ **Widen the CSP** to `connect-src https://*.protect.clerk.com:*` (plus `script-src`, per
     Clerk). 🔴 **This breaks a rule the plan set deliberately** — `proxy.test.ts` pins each added CSP
     source **by exact origin, never a wildcard** — and a wildcard subdomain on _any port_ would be
     the widest source in the policy. Only if (1) proves impossible, scoped to the `SIGN_IN_PATH`
     subtree and pinned in `proxy.test.ts` with the cost written down.
     ✅ **DONE at `AUTH-1` 1d (2026-11-05)**, one chunk later than this box asked: both
     `CLERK_BOT_PROTECTION_ORIGIN` and its `frame-src` entry are **deleted**, with the reasoning kept
     as prose in `lib/clerk.ts` where the const used to be. They were dead code for a mechanism the
     instance has switched off, and the rule this box states — not left to look like working
     protection — is exactly what they failed. **Re-check on every `@clerk/nextjs` bump** — this changed under us
     between the pinned version's own docs and its runtime CDN build.
- [x] ✅ **The sign-up consent step under Clerk's protect script: one manual check, owed before the
      first invite** _(maintainer, 2026-11-21)_. **DONE 2026-12-11, accepted**: the result is recorded
      under the table below. ⚠️ **What changed:** with every protection INACTIVE on
      the production instance ("Challenge suspicious sign-ups" and "Require Device Intelligence
      checks" both off), `cdn.protect.clerk.com/<ins_…>/c/<id>/bootstrap.js` **still loads** on
      `/sign-in`, and its `connect-src` probes to `*.client.protect.clerk.com` are refused. The weekly
      `signin-drift.yml` check (`e2e/signin.drift.ts`, `isKnownProtectProbe`) records that as a
      known, expected finding, so sign-in is covered. **Sign-up cannot be checked automatically:**
      the consent step appears only after a Google sign-in returns a NEW address that may sign up, and
      reaching it creates an account. So the maintainer does it once, by hand.

  **Steps:**

  1. Pick a spare Google address of your own that has never signed in to `mat-plan.dev`.
  2. Clerk dashboard (production) → **Users → Invitations**: invite that address.
  3. In a private window, open `https://mat-plan.dev/sign-in`, choose Google, and sign in with it.
  4. On Clerk's consent step, before ticking anything, screenshot it at phone width.
  5. Check **with the keyboard**: Tab reaches the checkbox, it shows a focus ring, and Space ticks
     it. Then check with a tap.
  6. Open DevTools → **Issues** (not Console, which hides these) and note any CSP refusals.
  7. Finish or abandon the sign-up, then delete the test user (**Users →** that user **→ Delete**)
     and revoke the invitation if it is still pending.

  **Record here,** with the date:
  - is the card styled (its fonts, padding and button look like `/sign-in`'s)?
  - does the checkbox tick by tap and by keyboard, and is focus visible?
  - which CSP refusals appeared, by directive and host?
  - did sign-up complete?

  **Decide:**

  | What you saw                                                        | Decision                                                                                                                                                                                                              |
  | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Styled, and the box ticks and focuses                               | **Accept.** Record it; the probe stays a known finding.                                                                                                                                                               |
  | Unstyled or misaligned, but the box ticks and the sign-up completes | **Cosmetic: accept**, with a note. It may be revisited if the vendor's styling matters.                                                                                                                               |
  | The box cannot be ticked or focused, or sign-up cannot complete     | **Broken: a narrow CSP change** before the first real invite, the bot-protection box's option 2 scoped to the `SIGN_IN_PATH` subtree and pinned in `proxy.test.ts`. It needs the maintainer's approval as its own PR. |

  **Recorded 2026-12-11** _(maintainer)_: an invited spare address signed up with Google. On the consent
  step, Tab reached the checkbox, it showed a focus ring and Space ticked it; a tap ticked it too.
  DevTools → Issues showed no CSP refusals. Sign-up completed and landed on "No household for this
  account". The test user was deleted afterwards. Decision: **Accept**; the probe stays a known finding.

- [ ] 🔴 **The lit sign-in screen owes its own UX panel, and 1a could not give it one.** With no keys,
      Clerk renders nothing: every screenshot and every a11y assertion on the 1a PR measured the dark
      fallback panel. CI has no Clerk keys, `screenshot:ephemeral` injects none, and the card's DOM
      ships from Clerk's CDN at a **floating major** — so no a11y property of it is pinned by anything
      in this repo. Before 1d retires the gate: run a **full three-lens panel on the lit screen**, with
      Playwright captures at 360 / 390 / 820 / 1280 and a keyboard pass, against the development
      instance.
      ✅ **RUN 2026-11-04, and it found a production-visible defect nothing in CI can see** — Clerk's
      card overhung its column by 48px, and its own spacing had been stripped since `1a` by Tailwind's
      preflight (a `@layer` ordering bug). Fixed in #333; the dated measurements are on
      `tech-debt.md`'s floating-major row. ⚠️ **One failure stands and it is the vendor's:** Clerk's
      attribution link is 48×14px, under the 44px bar and WCAG 2.2 SC 2.5.8, with no `elements` key to
      reach it.
- [ ] 🔴 **Bot/abuse protection enabled**, and **the session lifetime actually configured.** Whether the
      ⚠️ **As of `1d` this box has a consequence it did not have before:** the
      `frame-src` source is deleted, so switching bot protection ON without re-adding it means the
      Turnstile iframe is blocked by `default-src 'self'` — presenting as a sign-in button that does
      nothing, on the app's only door. Re-add the origin and the directive in the same change.
- [x] ✅ **The refusal path, observed 2026-11-05** (`AUTH-1` 1d, lit-panel finding 5). An address that
      had never touched the production instance signed in under `Invite-only`: the refusal rendered
      **on this app's origin**, verbatim _"New sign-ups are currently restricted."_, with the mark and
      both disclosure paragraphs still on screen. No Account Portal, no off-origin dead end. An
      invited-and-accepted address signs in and lands on `NO_HOUSEHOLD_COPY`, as intended.
      ⚠️ **Bound to the mode it was taken under** — production moved to `Waitlist` the same day, which
      replaces that refusal with a link that DOES leave the origin. Re-observe if the mode changes.
- [ ] 🔴 **The invitation record's spec** — where it lives, its fields, its retention. It is what makes
      "the invitation is the record" an actual record rather than a phrase.
- [ ] **Free-tier limits:** MAU, custom domain, Organizations.
- [ ] **The Clerk keys into Vercel** — production and preview **separately**, per OPS-1 — and only once
      the first box above says so.
- [ ] **1b:** read the Clerk user id from the dashboard for the claim correction, and **clear it from
      shell history** afterwards; never paste the dry-run output into a PR.
- [ ] **1b:** the pre-1c check — **all three** of `gh run list` on the merge SHA,
      `information_schema.columns` and `pg_get_constraintdef`.
- [ ] 🔴 **1d — THE ONE OPERATOR ACTION THIS CHUNK LEAVES:** `ACCESS_GATE_PASSWORD` **removed** from
      Vercel (all environments), GitHub Actions and `.env.local` — **after** the code that reads it is
      gone, never before. ✅ **That code is gone as of this PR**, so it is now safe to do and is owed.
      ⚠️ `lib/env.ts` no longer declares the variable, so leaving it set breaks nothing — which is
      exactly why it will be forgotten unless it is done now. GitHub Actions never held it as a
      secret (it was an inline non-secret placeholder in `ci.yml`, removed here).
- [x] **1d:** "Rotate a secret" loses the access-gate code. ✅ **Done 2026-11-05** — the section is
      retitled and takes the `CLERK_SECRET_KEY` rotation as its worked example, which is a procedure
      that has actually been performed (it fixed the sign-in loop) rather than one written from
      imagination.
