# Beta 1 G1, chunk 1 — the G1a migrations, one at a time

> Backlog: [plan.md](../plan.md) row [`BETA1-G1`](../plan.md#beta1-g1). Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md) § Chunks (chunk 1's
> letters, the proofs owed, erasure), K4, K6, K7, K11, K13, § Workout occurrences (K14), § Delta 4.
> Branch for this plan: `docs/beta1-g1-chunk-1-migrations-plan`. Each letter is then its own PR, on
> its own branch `db/beta1-g1-1<letter>-<slug>`. Builder: lane A, the migration queue
> ([beta-1.md → Every builder](../milestones/beta-1.md#every-builder-its-files-and-its-guides)).
> Mutations `760`–`779`. Fixture ordinals `23000`–`23999`. Test athletes `a50`–`a59`.

## Where this sits

- **Pillar:** the write path's schema. The migration queue owns `packages/db/src/schema.ts`,
  `packages/db/migrations/`, `scripts/verify/schema.ts`, `src/erasure/` and `verify/erasure.ts`,
  `docs/privacy/`, and the erasure sections of `docs/runbooks.md`.
- **Milestone:** [Beta 1](../milestones/beta-1.md), gate 1 (G1a). This plan fills the Gantt's seven
  "Chunk 1" bars.
- **This plan:** every G1a migration, one letter per PR, in the queue's order. Each letter states
  what it waits for, its SQL, locks, proofs and rollback, so that building it is mechanical.
- **Before it:** Gate A (chunk 0's PR 11 merged) and lane O's O4 inventory test on `main`. No
  migration PR opens before both.
- **After it:** chunk 7, the G1b migrations, follows the last G1a letter. Chunk 7 gets its own plan.
- _Roadmap alignment (2026-12-01): advances `BETA1-G1` (chunk 1). Admissions keep `INVITE-1` and
  G2's in-app invites open: a join admission is representable, and nothing forbids it (§ Delta 4).
  Checked against `ID-1`'s six keep-open items (log below). Checked against the private roadmap;
  nothing to add here._

## Goal

Give the G1a writers the columns and tables they write, in the order the slices need them. Each
step is expand-only until the writers are observed live; only then come the contract steps (the
NOT NULL, the key swap and the origin CHECK). The queue never holds two unapplied migrations.

## Decisions

**D1 — The EXCLUDE is adopted, if and only if all four environments pass the `btree_gist` probe.**
Letters (l) and (m) then exist. If any environment fails, or production can't be confirmed before
(l) is due, they don't exist, and G1 keeps the spec's fallback. The fallback is the unique key (h),
non-overlap enforced in the writer under the profile lock, a `db:verify` overlap invariant (the
writer queue's) and a real-Postgres concurrent case. The milestone already records both outcomes.

| Environment                                        | Result                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PGlite `0.5.16` (`db:verify`)                      | **Passes, with the contrib loaded** (`@electric-sql/pglite/contrib/btree_gist`, extension `1.8`). The EXCLUDE below accepted adjacent days, refused an overlapping day (`23P01`) and ignored a soft-deleted row. `pg_get_constraintdef` read it back as written. Without the contrib, `CREATE EXTENSION` fails ("not available"), as [lessons.md](../lessons.md) records for `0.5.13`. Probed 2026-12-01 |
| `embedded-postgres` `18.4.0-beta.17` (`e2e:local`) | **Ships it:** `btree_gist.control` and `btree_gist.dylib` are in the darwin-arm64 package. Probed 2026-12-01                                                                                                                                                                                                                                                                                             |
| CI's `postgres:17` service (`ci.yml`, the e2e job) | **Not yet run.** The official image installs the PGDG server package, which carries the contrib modules. The binding check is (l)'s own CI: the e2e job migrates an empty `postgres:17`, so (l) can't go green without the extension. If it is red for that reason, (l) and (m) are dropped                                                                                                              |
| Production (Neon)                                  | **Owed: maintainer step M2** (below). Two read-only `SELECT`s, then `CREATE EXTENSION` on a Neon branch, never on production                                                                                                                                                                                                                                                                             |

_The cost, stated for the panel:_ (l) and (m) add two migrations at the end of the G1a queue, and
the invite week waits for them (milestone, "(l) and (m) are drawn as adopted"). Every schedule
writer already takes the profile lock, so what the EXCLUDE adds is a guard against a writer that
bypasses that lock, such as a correction, a future sync path or a bug. The harness cost is one
line, because `scripts/verify/harness.ts:27` is the only PGlite constructor in the repo. The
lane's author leaned against adopting it on cost. The sequencing thread set the four-environment
rule above, which matches the spec's "only if the probe passes", and this plan follows it.

**D2 — Origin columns are named by what they describe.** `entry_set_quantities` gains
`value_origin`, `origin_set` and `no_copy`. `entry_sets` gains `reps_origin` and `reps_origin_set`,
because its one number is the reps. Both member CHECKs are pinned to `VALUE_ORIGINS`
(`packages/shared/src/program/value-origins.ts:26`) both ways by `assertCheckCoversConst`.
_Alternative: `value_origin` on both tables._ Rejected because on `entry_sets` it would not say
which value.

**D3 — `workout_moves` carries no `household_id`.** The household is reached through `profile_id`
and through the assignment, exactly as `program_assignments` reaches it (`schema.ts:1697-1708`). So
erasure uses the AND predicate (spec), and nothing pins an athlete to a household (`ID-1` item 4).
_Alternative: a `household_id` column for a cheap scope._ Rejected: it adds a fifth consistency
invariant, and every replay lookup already starts from a profile the DAL has scoped.

**D4 — An admission's state is held by CHECKs on the new table; no CHECK forbids a preset
household** (§ Delta 4). The one-live-create-admission key is
`uq_admissions_live_create_email ON admissions (email) WHERE used_at IS NULL AND household_id IS
NULL`, the spec's proposal. An expired, unused admission still holds the key. That is deliberate:
the admit correction's "fresh admission" flag replaces the expired row in one transaction (K13),
and a partial index can't name `now()` anyway.

**D5 — The NOT NULL on `effective_from` stays a validated CHECK,** as the spec writes it
(`profiles_household_id_not_null` is the precedent, migration `0001`). It is not followed by
`SET NOT NULL`. _Alternative: `SET NOT NULL` after (g)._ Rejected for G1: it is a third PR on the
critical tail, and nothing reads the column's nullability.

**D6 — The starter key is `(household_id, starter_slug)`, not `(household_id)`.** It allows one live
copy of each starter, not one starter in all. That is the same at G1, where one starter exists, and
it doesn't make "one starter per household" the model (K11).

## The queue

**Order** (the board, 2026-12-01): (a), (d), (b), (c), (e), then (f)–(k) behind the writers, then
(l) and (m) if adopted (D1), then chunk 7.

**The rules for every letter:**

- **One unapplied migration on `main`.** The next letter merges only after `migrate.yml`'s run for
  the previous one is green, and that run's SHA contains its commit (AGENTS.md → Queue). The run
  prints only "✓ migrations applied", so the evidence is the run's SHA, not a per-file line.
- **The board clears every merge** before it happens.
- **Each PR is a draft first, and goes through `ship-pr`.** Each carries a changelog fragment and
  embeds the milestone's Gantt with its own bar marked `active`. A PR that starts a bar changes only
  that line of the chart.
- **Fable lenses review the schema.** The PR merges with CI green and the review bar met.
- **Each migration's SQL:** a header with the why, the locks and the row counts; `SET lock_timeout
= '5s'` and `SET statement_timeout = '60s'`, each followed by a breakpoint; Squawk's output pasted
  in the PR; and `-- squawk-ignore` only directly above its statement, with its reason above that
  ([lessons.md](../lessons.md)).
- **Deploy windows:** (a), (b) and (e) add a column to an existing table, so they merge outside
  logging hours (spec). (f), (h), (i) and (m) take a lock on `program_assignment_weekdays`, which no
  logging write touches, so they need no window.
- **What a letter edits** stays in the queue's file list. A proof that belongs in `verify/program.ts`
  or `verify/day.ts` is the writer queue's (milestone), so this queue never owes `day-writers.md` or
  `program-writers.md`. It may owe `erasure.md`.
- **Each letter that adds a personal column** adds its line to `docs/privacy/data-inventory.md` §1a
  and O4's test. Each letter that adds a non-personal column adds it to O4's named list, with its
  reason.

**What waits for what:**

| Letter | Waits for                                                                                                                                                                           |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a)    | Gate A; O4's test on `main`                                                                                                                                                         |
| (d)    | (a) seen applied. ⚠️ It also edits `docs/runbooks.md` (the household-delete step table gains `admissions`), so it waits for lane O's O5 runbook PR, as (c) does (board, 2026-12-01) |
| (b)    | (d) seen applied; a Neon restore branch cut (M1); M3's counts                                                                                                                       |
| (c)    | (b) seen applied; lane O's O5 runbook PR merged; chunk 0's `MOVE_REASONS` on `main` (PR 5)                                                                                          |
| (e)    | (c) seen applied                                                                                                                                                                    |
| (f)    | (e) seen applied; the dated weekday writer live in production, with M4 showing no new NULL                                                                                          |
| (g)    | (f) seen applied; M5 shows zero violators                                                                                                                                           |
| (h)    | (g) seen applied                                                                                                                                                                    |
| (i)    | (h) seen applied; nothing reads or targets the old key (grep, below)                                                                                                                |
| (j)    | (i) seen applied; every writer that stores a value live in production, which fixes the cutoff                                                                                       |
| (k)    | (j) seen applied; M6 shows zero violators                                                                                                                                           |
| (l)    | (k) seen applied; M2 passed                                                                                                                                                         |
| (m)    | (l) seen applied; M7 shows zero overlaps                                                                                                                                            |

## The letters

Names are what `drizzle-kit generate --name` gets. Numbers are assigned at generation, on top of
the newest migration on `main` (db-migration § "Regenerate on top of main").

### (a) `beta1_g1_1a_value_origins` — the origin columns and `no_copy`

```sql
ALTER TABLE entry_set_quantities ADD COLUMN value_origin text
  CONSTRAINT entry_set_quantities_value_origin_check CHECK (value_origin IN ('typed','copied','prescribed','last'));
ALTER TABLE entry_set_quantities ADD COLUMN origin_set smallint
  CONSTRAINT entry_set_quantities_origin_set_check CHECK (origin_set >= 1);
ALTER TABLE entry_set_quantities ADD COLUMN no_copy boolean;
ALTER TABLE entry_sets ADD COLUMN reps_origin text
  CONSTRAINT entry_sets_reps_origin_check CHECK (reps_origin IN ('typed','copied','prescribed','last'));
ALTER TABLE entry_sets ADD COLUMN reps_origin_set smallint
  CONSTRAINT entry_sets_reps_origin_set_check CHECK (reps_origin_set >= 1);
```

- **Nullable, no default.** An insert from code deployed before the G1 writers still succeeds (K4).
  A NULL passes each CHECK.
- **`origin_set >= 1`** matches chunk 0's `setNumberSchema` (`packages/shared/src/program/pieces.ts:154`,
  `min(1)`). Its ceiling, `MAX_SETS_PER_MOVEMENT`, is a write bound the writer applies, not stored data.
- **Locks:** `ACCESS EXCLUSIVE` on each table for a catalog change, plus a scan that validates each
  CHECK against a column that is NULL on every row. M3 gives the row counts. Both tables sit on the
  logging path, so this letter has a deploy window.
- **Schema:** the CHECK lists are written from `VALUE_ORIGINS` in `schema.ts`, never retyped.
- **Proofs (`verify/schema.ts`):** `columnsOf` for each column; `assertCheckCoversConst` for both
  CHECKs against `VALUE_ORIGINS`, both ways; `expectRejectedBy` for `'unknown'` (which reads as an
  origin but is never stored) and for `origin_set = 0`.
- **Inventory:** value origins are a §1a line (O4). `no_copy` and `origin_set` go in O4's
  non-personal list.
- **Mutations:** `760` drops a member from the quantity CHECK (parity goes red); `761` drops the
  `reps_origin` CHECK.
- **Chunk 0's owed test `1a`** (`packages/shared/src/program/owed.test.ts:32`) is taken off `todo` in
  this PR, if it names this migration. Otherwise it belongs to whoever chunk 0's plan names.

### (d) `beta1_g1_1d_admissions` — the admissions table

```sql
CREATE TABLE admissions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  used_client_id uuid,
  household_id bigint REFERENCES households(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admissions_email_normalized_check CHECK (email = lower(btrim(email))),
  CONSTRAINT admissions_used_pair_check CHECK ((used_at IS NULL) = (used_client_id IS NULL)),
  CONSTRAINT admissions_unused_has_email_check CHECK (used_at IS NOT NULL OR email IS NOT NULL),
  CONSTRAINT admissions_used_cleared_check CHECK (used_at IS NULL OR (email IS NULL AND household_id IS NOT NULL))
);
CREATE UNIQUE INDEX uq_admissions_live_create_email ON admissions (email) WHERE used_at IS NULL AND household_id IS NULL;
CREATE UNIQUE INDEX uq_admissions_used_client_id ON admissions (used_client_id);
CREATE INDEX idx_admissions_household ON admissions (household_id);
```

- **No CHECK forbids a `household_id` on an unused row** (§ Delta 4). A join admission is
  representable now and built later.
- **The used state is enforced, not trusted.** Using an admission clears the email and records the
  household in the same write (K13). A used row that kept its email would keep an invitee's address
  past its use, and the CHECK refuses that.
- **`used_client_id` is unique and not partial,** like every new client id (ADR 0008 3.4). It is the
  replay's lookup (§ Replay contract).
- **No `deleted_at` and no `public_id`.** An admission is hard-deleted, either by the correction's
  `--purge` or with its household. It never leaves the server.
- **Locks:** a new table. The FK takes `SHARE ROW EXCLUSIVE` on `households` for the moment it is
  added. Nothing waits on it, because `households` is written only at setup.
- **Erasure:** `admissions` joins `HOUSEHOLD_GRAPH` before `households`, with the predicate
  `household_id = H`. An unused create admission belongs to no household and is erased only by the
  purge. That is the correction's, and its plan owns the proof of the purge query (K13). The
  household-delete runbook's step table gains a row. This letter owes `erasure.md`.
- **Inventory and notice:** the invitee's email, until it is used or 30 days after it expires. Also
  O4's three lines that have no column (milestone): the signed form as a processor, Clerk holding an
  invitee's email before sign-up, and the waitlist's retention. The notice says what it now holds.
- **Proofs (`verify/schema.ts`):** each CHECK rejects its bad row; a second live create admission
  for one email is refused (`uq_admissions_live_create_email`); **a join admission and a create
  admission for one email coexist** (the predicate leaves joins out); a used row may share an email
  slot with a new create row (because a used row's email is NULL); and the erasure proofs P1, P2 and
  P7 stay green with a fixture row.
- **Mutations:** `762` drops `household_id IS NULL` from the key's predicate (the coexist proof goes
  red); `763` drops `admissions_used_cleared_check`; `764` drops the normalization CHECK.

### (b) `beta1_g1_1b_weekday_dates` — the weekday dates, the change-id stamps and the backfill

```sql
ALTER TABLE program_assignment_weekdays ADD COLUMN effective_from date;
ALTER TABLE program_assignment_weekdays ADD COLUMN effective_to date;
ALTER TABLE program_assignment_weekdays ADD COLUMN opened_by_change_id uuid;
ALTER TABLE program_assignment_weekdays ADD COLUMN closed_by_change_id uuid;
ALTER TABLE program_assignment_weekdays ADD CONSTRAINT program_assignment_weekdays_effective_range_check
  CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from);
UPDATE program_assignment_weekdays w SET effective_from = a.active_from
  FROM program_assignments a
  WHERE a.id = w.assignment_id AND w.effective_from IS NULL;
```

- **The backfill is one `UPDATE`, not filtered on `deleted_at`** (spec). Soft-deleted weekday rows,
  and rows of soft-deleted assignments, get their date too, so (g)'s VALIDATE has no exception.
  **Rows touched: 63** (M3, 2026-12-01), none soft-deleted. That is exactly 7 × the 9 assignments,
  because `putOn` writes all seven (`writers/program/assign.ts:242`) and no app write updates or
  deletes a weekday row today. The PR re-runs M3 before merge and states the count it applies to.
  There is no batching: one statement is one batch at this size. If the re-run shows more than
  10,000 rows, the PR splits the backfill into batches of 5,000 by `id` range before it opens. The
  10,000 threshold is the panel's to challenge.
- **Locks:** `ACCESS EXCLUSIVE` on `program_assignment_weekdays` for the four `ADD COLUMN`s and the
  CHECK, which scans a table whose `effective_to` is NULL on every row. The `UPDATE` then holds row
  locks. Nothing contends with it: the only writer is `putOn`'s insert, and no app query reads
  weekday rows today (fact: `assignmentDueOn`'s only callers are `db:verify`).
- **The `ADD CONSTRAINT` without `NOT VALID`** carries `-- squawk-ignore constraint-missing-not-valid`,
  with the reason: the new column is NULL on every row, so validation can't fail, and the scan
  covers M3's row count.
- **Before merge:** cut a Neon restore branch, held 7 days (M1;
  [runbooks.md](../runbooks.md) → "Cut a Neon RESTORE branch").
- **The inverse,** for the record and never run unasked: `UPDATE program_assignment_weekdays SET
effective_from = NULL`. The columns themselves roll back by omission.
- **Between (b) and (f),** the deployed `putOn` still inserts `effective_from` NULL, and NULL means
  "from `active_from`" (K7). Reads treat it that way until (f). That rule is the writer queue's,
  stated here so that neither queue forgets it.
- **No index on the change ids.** A `changeDays` replay knows its assignment, so it is served by
  `idx_program_assignment_weekdays_assignment` and a filter. A change opens several rows, so no
  unique key fits either.
- **The privacy re-read** that `schema.ts` owes for a child's weekly schedule happens here, and the
  inventory line for each athlete's own training days is added (O4).
- **Proofs (`verify/schema.ts`):** the range CHECK rejects a reversed range (`23514`, which the spec
  calls `22000`; the PR states which one Postgres raises), and accepts a single day; the backfill
  fills a soft-deleted row and a row of a soft-deleted assignment (a fixture inserted with NULL
  before the migration's `UPDATE` would not exercise that, so the proof re-runs the same `UPDATE`
  text, held in one exported constant, against rows it inserts with NULL).
- **Mutations:** `765` drops the range CHECK; `766` adds `AND w.deleted_at IS NULL` to the backfill
  (the soft-deleted proof goes red).
- **A second opinion (ChatGPT, through the sequencing thread)** reads this section before (b) opens:
  the statement, the lock, the count, the restore branch and the inverse.

### (c) `beta1_g1_1c_workout_moves` — the moves table (K6, K14)

```sql
CREATE TABLE workout_moves (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  client_id uuid NOT NULL,
  profile_id bigint NOT NULL REFERENCES profiles(id),
  assignment_id bigint NOT NULL REFERENCES program_assignments(id),
  workout_id bigint NOT NULL REFERENCES workouts(id),
  first_due_day date NOT NULL,
  from_day date NOT NULL,
  to_day date NOT NULL,
  reason text,
  moved_by bigint REFERENCES household_members(id) ON DELETE SET NULL,
  superseded_at timestamptz,
  superseded_by_change_id uuid,
  cleared_at timestamptz,
  cleared_by_client_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workout_moves_reason_check CHECK (reason IN (/* MOVE_REASONS */)),
  CONSTRAINT workout_moves_days_differ_check CHECK (from_day <> to_day),
  CONSTRAINT workout_moves_superseded_pair_check CHECK ((superseded_at IS NULL) = (superseded_by_change_id IS NULL)),
  CONSTRAINT workout_moves_cleared_pair_check CHECK ((cleared_at IS NULL) = (cleared_by_client_id IS NULL)),
  CONSTRAINT workout_moves_one_marker_check CHECK (superseded_at IS NULL OR cleared_at IS NULL),
  CONSTRAINT workout_moves_cleared_is_bare_check CHECK (cleared_at IS NULL OR (reason IS NULL AND moved_by IS NULL))
);
CREATE UNIQUE INDEX uq_workout_moves_client_id ON workout_moves (client_id);
CREATE UNIQUE INDEX uq_workout_moves_occurrence ON workout_moves (profile_id, assignment_id, workout_id, first_due_day)
  WHERE superseded_at IS NULL AND cleared_at IS NULL;
CREATE INDEX idx_workout_moves_profile_to_day ON workout_moves (profile_id, to_day);
CREATE INDEX idx_workout_moves_assignment ON workout_moves (assignment_id);
CREATE INDEX idx_workout_moves_workout ON workout_moves (workout_id);
CREATE INDEX idx_workout_moves_moved_by ON workout_moves (moved_by);
```

- **The occurrence key is K14's,** and every `ON CONFLICT` against it repeats the predicate:
  `where:` for `onConflictDoNothing`, `targetWhere:` for `onConflictDoUpdate`
  ([lessons.md](../lessons.md), `42P10`). That is the writer's, flagged here.
- **The markers are CHECKed.** Each comes as a pair, at most one per row, and a cleared row keeps no
  reason and no `moved_by` (K14: "It clears each one's reason and `moved_by`").
- **`reason` is nullable** (§ Delta 2), and its CHECK is written from `MOVE_REASONS` once chunk 0's PR 5
  has put it on `main`.
- **No ordering CHECK between the days.** A move may go to an earlier future day, and the past-day
  rules are the writer's.
- **The day reads** ("moved onto D" and the cap) use `(profile_id, to_day)`. The source day's read
  ("Moved to …") uses the occurrence key's leading `profile_id`. Six indexes, within AGENTS.md's
  5–10.
- **Locks:** a new table. Its FKs take `SHARE ROW EXCLUSIVE` briefly on `profiles`,
  `program_assignments`, `workouts` and `household_members`. Each is small; the PR states M3's
  counts.
- **Erasure:**
  - `workout_moves` comes before `workouts` and `program_assignments` in `HOUSEHOLD_GRAPH` and
    `ATHLETE_GRAPH`, with the predicate "`profile_id` ∈ H AND `assignment_id` ∈ 9d's set";
  - `moved_by`'s `SET NULL` joins `NON_ABORTING_EDGES` with its guard reason (a member removed
    leaves the move standing, with no actor);
  - the runbook's step tables (household and athlete) and its "remove one program, workout or typed
    item" path gain the table.

  This letter owes `erasure.md`.

- **Inventory and notice:** move facts, reasons and `moved_by`, the first record of who did what.
  So the notice's "we don't record who did what" changes, and it says moves are not exported (K6).
- **Proofs (`verify/schema.ts`, `verify/erasure.ts`):**
  - the occurrence key, each conjunct: a second active row is refused; a superseded row and a
    cleared row each let a new active row in;
  - each CHECK rejects its bad row;
  - `assertCheckCoversConst` against `MOVE_REASONS`;
  - deleting a member sets `moved_by` NULL and keeps the move;
  - erasure order (P2), the athlete graph's equality, and the fixture row (P7).
- **Writer-queue proofs, not this letter's** (milestone): the cap counting only active rows, no move
  superseded or cleared while its destination holds a logged set, the profile-consistency invariant
  (`workout_moves.profile_id` equals its assignment's), and each replay lookup scoped to the caller's
  household. Their fixtures need the writers.
- **Mutations:** `767` drops `superseded_at IS NULL` from the key's predicate; `768` drops
  `cleared_at IS NULL`; `769` drops the one-marker CHECK; `770` makes `moved_by` `NO ACTION` (the
  member-delete proof goes red); `771` puts `workout_moves` after `program_assignments` in
  `HOUSEHOLD_GRAPH` (P2 goes red).

### (e) `beta1_g1_1e_starter_slug` — `program_blocks.starter_slug`

```sql
ALTER TABLE program_blocks ADD COLUMN starter_slug text;
-- squawk-ignore require-concurrent-index-creation  (reason: M3's program_blocks count; SHARE lock for the build)
CREATE UNIQUE INDEX uq_program_blocks_household_starter ON program_blocks (household_id, starter_slug)
  WHERE starter_slug IS NOT NULL AND deleted_at IS NULL;
```

- **One live copy of each starter per household** (D6, K11). A soft-deleted copy frees the slot, so
  a family that deletes its copy can make another.
- **No member CHECK.** The starter constant arrives in chunk 2w's `copyStarter` PR, after this
  letter, and is the only writer. A member CHECK would need its own NOT VALID and VALIDATE later,
  and the panel may ask for one.
- **Locks:** `ACCESS EXCLUSIVE` for the column; `SHARE` for the index build, which blocks program
  edits for its length on a table of M3's size. This letter has a deploy window.
- **Inventory:** not personal, so it goes in O4's named list, with its reason.
- **Proofs:** a second live copy is refused; a soft-deleted copy plus a new one is accepted; a
  NULL slug never collides.
- **Mutation:** `772` drops `deleted_at IS NULL` from the predicate.

### (f) `beta1_g1_1f_effective_from_not_null` — the backfill again, then the NOT NULL CHECK, NOT VALID

Generated with `--custom` (no schema change Drizzle can express beyond the CHECK, which `schema.ts`
also gains).

```sql
UPDATE program_assignment_weekdays w SET effective_from = a.active_from
  FROM program_assignments a WHERE a.id = w.assignment_id AND w.effective_from IS NULL;
ALTER TABLE program_assignment_weekdays ADD CONSTRAINT program_assignment_weekdays_effective_from_not_null
  CHECK (effective_from IS NOT NULL) NOT VALID;
```

- **Opens only once the dated writer is live in production** and M4 shows no row with
  `effective_from IS NULL AND created_at > <the dated writer's deploy time>`. An old function instance
  that still inserts NULL after this merges would then fail with `23514`, so the check comes first.
- **The `UPDATE` re-runs (b)'s statement,** from the same exported constant, catching rows the old
  `putOn` wrote between (b) and the writer's deploy. A restore branch is cut first, as for (b) (M1).
- **Proof:** a NULL `effective_from` insert is refused. **Mutation:** `773` drops the CHECK.

### (g) `beta1_g1_1g_validate_effective_from` — its VALIDATE

`ALTER TABLE program_assignment_weekdays VALIDATE CONSTRAINT
program_assignment_weekdays_effective_from_not_null;` It takes `SHARE UPDATE EXCLUSIVE`, which
doesn't block writes. **Before merge:** M5 is zero. The proof becomes "`convalidated` is true",
alongside (f)'s rejection.

### (h) `beta1_g1_1h_weekday_period_key` — the new unique key

```sql
-- squawk-ignore require-concurrent-index-creation  (reason: M3's weekday_rows; SHARE lock blocks only schedule writes)
CREATE UNIQUE INDEX uq_program_assignment_weekdays_period ON program_assignment_weekdays (assignment_id, weekday, effective_from)
  WHERE deleted_at IS NULL;
```

- **It can't fail to build.** The old key still allows at most one live row per (assignment,
  weekday), which implies the new one.
- **Until (i),** the old key still refuses a second live row for a weekday. So adding back a weekday
  that was closed (not soft-deleted) is refused with `23505` until (i) applies. That is why Change
  days' Gate B waits for (i) (milestone, slice 3).
- **Proofs:** a duplicate start is refused; the same weekday with a different start is accepted
  once (i) has dropped the old key, which this proof asserts in (i). **Mutation:** `774` drops
  `deleted_at IS NULL` from the predicate.

### (i) `beta1_g1_1i_drop_old_weekday_key` — dropping `uq_program_assignment_weekdays_assignment_weekday`

```sql
-- squawk-ignore require-concurrent-index-deletion  (reason: drizzle's one transaction; M3's size)
DROP INDEX IF EXISTS uq_program_assignment_weekdays_assignment_weekday;
```

- **Opens only once nothing names the old key:** `git grep -n uq_program_assignment_weekdays_assignment_weekday`
  lists only migrations, snapshots and this PR's edits. Today it also finds `schema.ts`,
  `scripts/verify/schema.ts`, and mutations `102` and `108`. This PR removes or repoints each one. A
  mutation whose subject is gone is retired, with its number kept and the reason recorded.
- **Proof:** a closed row and a new open row for one weekday coexist. This is the add-back case
  (K7, RG09).

### (j) `beta1_g1_1j_origin_check_not_valid` — the origin CHECK with its cutoff, NOT VALID

```sql
ALTER TABLE entry_set_quantities ADD CONSTRAINT entry_set_quantities_value_origin_required
  CHECK (value_origin IS NOT NULL OR created_at < '<cutoff>') NOT VALID;
ALTER TABLE entry_sets ADD CONSTRAINT entry_sets_reps_origin_required
  CHECK (reps IS NULL OR reps_origin IS NOT NULL OR created_at < '<cutoff>') NOT VALID;
```

- **The cutoff** is a UTC timestamp after the last writer that stores a value was observed live in
  production. That covers `logRow`, the re-tick restore, the amend, the revive, the logged-set
  weight field and extras (K4). The PR states which deploy fixed it. Pre-cutoff rows stay NULL, and
  updates to them still pass (K4).
- **The cutoff is a literal, typed once,** in the migration and in `schema.ts` from one exported
  constant. The proof reads the constant.
- **Proofs:** a post-cutoff NULL is refused on each table; a pre-cutoff NULL is accepted; an
  `entry_sets` row with `reps` NULL needs no origin. **Mutation:** `775` drops the `reps IS NULL`
  arm (a plain ✓ with no reps goes red).

### (k) `beta1_g1_1k_validate_origin_checks` — their VALIDATE

Both constraints are validated. **Before merge:** M6 is zero for each.

### (l) `beta1_g1_1l_btree_gist` — `CREATE EXTENSION btree_gist`, if D1 holds

- `CREATE EXTENSION IF NOT EXISTS btree_gist;`. The `IF NOT EXISTS` guards a re-run, never an
  unavailable extension ([lessons.md](../lessons.md)). There is no conditional wrapper.
- **The same PR loads the contrib in `scripts/verify/harness.ts:27`** (`new PGlite({ extensions: {
btree_gist } })`), or every `db:verify` after it is red. It is the repo's only PGlite constructor.
- **Its own e2e job is the CI-image probe** (D1).
- **Proof:** `pg_extension` has `btree_gist`.

### (m) `beta1_g1_1m_weekday_no_overlap` — the EXCLUDE, if D1 holds

```sql
ALTER TABLE program_assignment_weekdays ADD CONSTRAINT program_assignment_weekdays_no_overlap
  EXCLUDE USING gist (assignment_id WITH =, weekday WITH =, daterange(effective_from, effective_to, '[]') WITH &&)
  WHERE (deleted_at IS NULL);
```

- **There is no NOT VALID for an EXCLUDE.** It builds and checks in one step, under `ACCESS
EXCLUSIVE`, on a table of M3's size. **Before merge:** M7 is zero, or `migrate.yml` fails and
  holds the queue.
- **`'[]'`** because `effective_to` is inclusive (K7). Adjacent periods share no day, so they don't
  overlap.
- **Drizzle can't express it,** so it is a custom migration. `schema.ts` carries a comment naming it,
  and generation leaves it alone (the drift guard diffs snapshots).
- **Proof:** `pg_get_constraintdef` equals the expected text; adjacent periods are accepted; an
  overlapping day is refused (`23P01`); a soft-deleted row is exempt. **Writers map `23P01`**, which
  is the writer queue's.
- **Mutations:** `776` makes the bounds `'[)'` (a shared last day is accepted, and the proof goes
  red); `777` drops the `deleted_at` predicate (the soft-deleted proof goes red).

**Spare numbers:** `778`, `779`.

## Maintainer steps (routed through the board)

Each is read-only against production, or runs on a Neon branch. Results go in the PR named, never
in git beyond the number.

**M3 as run (production, about 15:00Z on 2026-12-01):** 63 weekday rows (0 soft-deleted), 9
assignments, 279 entry sets, 173 quantities, 6 program blocks, 25 workouts, 2 household members.
Every lock estimate above is against these sizes. Each migration PR re-runs M3 before merge.

| Id  | When                        | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Before (b) and (f) merge    | Cut a Neon restore branch with no compute, held 7 days, and record it in the ledger ([runbooks.md](../runbooks.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| M2  | In M1's session, before (b) | `SELECT name, default_version, installed_version FROM pg_available_extensions WHERE name = 'btree_gist';` and `SELECT current_user, rolsuper, rolcreatedb FROM pg_roles WHERE rolname = current_user;` run as the role `migrate.yml` uses. Then, **on a Neon branch, never production:** `CREATE EXTENSION IF NOT EXISTS btree_gist;` as that role. All three must pass, or D1 drops (l) and (m)                                                                                                                                                                              |
| M3  | Now, for this plan's counts | `SELECT (SELECT count(*) FROM program_assignment_weekdays) AS weekday_rows, (SELECT count(*) FROM program_assignment_weekdays WHERE deleted_at IS NOT NULL) AS weekday_rows_deleted, (SELECT count(*) FROM program_assignments) AS assignments, (SELECT count(*) FROM entry_sets) AS entry_sets, (SELECT count(*) FROM entry_set_quantities) AS quantities, (SELECT count(*) FROM program_blocks) AS blocks, (SELECT count(*) FROM workouts) AS workouts, (SELECT count(*) FROM household_members) AS members;` Each PR restates the counts it relies on, re-run before merge |
| M4  | Before (f) opens            | `SELECT count(*) FROM program_assignment_weekdays WHERE effective_from IS NULL AND created_at > '<dated writer deploy>';`, which must be 0                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| M5  | Before (g) merges           | `SELECT count(*) FROM program_assignment_weekdays WHERE effective_from IS NULL;`, which must be 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| M6  | Before (k) merges           | The two CHECK predicates negated, counted per table, each 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| M7  | Before (m) merges           | `SELECT count(*) FROM program_assignment_weekdays a JOIN program_assignment_weekdays b ON a.id < b.id AND a.assignment_id = b.assignment_id AND a.weekday = b.weekday AND a.deleted_at IS NULL AND b.deleted_at IS NULL AND daterange(a.effective_from, a.effective_to, '[]') && daterange(b.effective_from, b.effective_to, '[]');`, which must be 0 (this needs no extension)                                                                                                                                                                                               |

## Test plan

- **Each letter:** `pnpm --filter @mat-plan/db db:verify` locally for the proofs it writes, and
  `db:mutations --only <n>` for each patch it adds, one heavy run at a time
  ([AGENTS.md](../../AGENTS.md) → "When to run locally"). Then `pnpm db:generate` must leave a clean
  tree, followed by Squawk on the new file. CI runs the rest.
- **(l) and (m):** the e2e job migrates `postgres:17`. A local `e2e:local` run before (l) opens
  proves embedded Postgres 18.
- **No writer behaviour is tested here.** The writer queue's cases (RG ids) test it on both runners.

## Risks / rollback

| Risk                                                                                       | Mitigation                                                                                                                                  |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Two letters apply together, and a NOT VALID shares a transaction with its VALIDATE         | The queue: one unapplied on `main`, and each merge cleared by the board after the last apply's run SHA is seen                              |
| (b)'s backfill writes a wrong date                                                         | It writes only `active_from`, which is what NULL already meant (K7). The restore branch is for diffing. The inverse is `SET NULL`           |
| (f) merges while an old instance still inserts NULL, so logging fails                      | M4 first. The failure would be a refused `putOn` (`23514`, to Sentry), not lost data, and the fix is a forward migration dropping the CHECK |
| (i) drops a key that something still targets with `ON CONFLICT` (`42P10` at runtime)       | The grep gate, and the writer queue's cases on real Postgres                                                                                |
| (m) fails in `migrate.yml` on an overlap and blocks the queue                              | M7 first. Recovery is a forward migration or a correction to the overlapping rows. An applied migration is never edited                     |
| (l)'s extension can't be created by the migrator's role, and the whole pending batch fails | M2 on a Neon branch with that role. If it fails, (l) and (m) don't exist                                                                    |
| A migration from another queue lands between letters                                       | Only lane A writes migrations for Beta 1 (milestone). Each letter regenerates on top of `main`                                              |
| Lock waits on a logging table, for (a) and (e)                                             | Deploy windows; `lock_timeout = 5s` fails fast rather than queueing logging writes behind it                                                |

**Rollback:** every expand letter, (a)–(e) and (l), is undone by omission, because no deployed code
needs to stop reading it. The contract letters are undone by a forward migration: (f)/(g) and (j)/(k)
drop their CHECK, (i) re-creates the old key (it can't fail while the new key holds), and (m) drops
its constraint.

## Out of scope

- **Every writer, query and DAL change,** and the proofs that need them (the writer queue's,
  chunks 2 and 2w).
- **The admit correction and its purge** (chunk 2w), including the Clerk invitation step and the
  purge query's proof.
- **The 48-hour purge** of cleared moves and soft-deleted weekday rows (chunk 2w's).
- **G1b's migrations** (chunk 7), and the `basis` question, which chunk 7's plan decides.
- **`SET NOT NULL` on `effective_from`** (D5).

## Open questions

1. ~~**For the board:** does (d), which edits `docs/runbooks.md`, also wait for lane O's O5 runbook
   PR?~~ **Answered (board, 2026-12-01): yes, as (c) does.** Lane O's PR is docs only and expected on
   `main` well before (d)'s slot. The chart's (d) bar gains `o5m` at the contract owner's next chart
   edit.
2. **For the panel:** is 10,000 the right batching threshold for (b)? Is a `starter_slug` member
   CHECK worth a later NOT VALID and VALIDATE pair?

## Review-response log (adversarial panel)

> Panel cost: _pending (run by the Beta 1 sequencing thread, on Fable)._ Models: high-stakes schema
> and migrations · correctness, architecture, db-safety, scope: fable.

_Pending._

### `ID-1`'s six keep-open items

| #   | Item                                                 | Verdict                                                                                                                                     |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile            | Holds: `admissions` matches a login's verified email, and ties no profile to a login. `moved_by` is a membership, not a profile             |
| 2   | Every access decision via `getHouseholdScope()`      | Holds: no DAL here. Finding an admission sets no scope (K13); the writer queue's `ALLOWED_UNSCOPED` entry names that                        |
| 3   | Two memberships is a Beta 0 invariant, not the model | Holds: nothing new relies on one household per person. A join admission is left representable (D4)                                          |
| 4   | Nothing pins an athlete to a household               | Holds: `workout_moves` has no `household_id` (D3), and no key is built on `(household_id, profile)`. The starter key is on `program_blocks` |
| 5   | No age-based permission logic                        | Holds: no `kind` or birthdate is read                                                                                                       |
| 6   | Household roles stay a shared const plus a CHECK     | Holds: no role is added                                                                                                                     |
