# Beta 1 G1, chunk 1 — the G1a migrations, one at a time

> Backlog: [plan.md](../plan.md) row [`BETA1-G1`](../plan.md#beta1-g1). Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md) § Chunks (chunk 1's
> letters, the proofs owed, erasure), K4, K6, K7, K11, K13, § Workout occurrences (K14), § Delta 4.
> Branch for this plan: `docs/beta1-g1-chunk-1-migrations-plan`. Each letter is then its own PR, on
> its own branch `db/beta1-g1-1<letter>-<slug>`. Builder: lane A, the migration queue
> ([beta-1.md → Every builder](../milestones/beta-1.md#every-builder-its-files-and-its-guides)).
> Mutations `760`–`799` (two board blocks). Fixture ordinals `23000`–`23999`. Test athletes `a50`–`a59`.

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

**D1 — The EXCLUDE is adopted, if and only if all five environments pass the `btree_gist` probe.**
Letters (l)–(m), one PR, then exist. If any environment fails, or production can't be confirmed before
(l) is due, they don't exist, and G1 keeps the spec's fallback. The fallback is the unique key (h),
non-overlap enforced in the writer under the profile lock, a `db:verify` overlap invariant (the
writer queue's) and a real-Postgres concurrent case. The milestone already records both outcomes.

| Environment                                        | Result                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PGlite `0.5.16` (`db:verify`)                      | **Passes, with the contrib loaded** (`@electric-sql/pglite/contrib/btree_gist`, extension `1.8`). The EXCLUDE below accepted adjacent days, refused an overlapping day (`23P01`) and ignored a soft-deleted row. `pg_get_constraintdef` read it back as written. Without the contrib, `CREATE EXTENSION` fails ("not available"), as [lessons.md](../lessons.md) records for `0.5.13`. Probed 2026-12-01 |
| `embedded-postgres` `18.4.0-beta.17` (`e2e:local`) | **Ships the files:** `btree_gist.control` and `btree_gist.dylib` are in the darwin-arm64 package. That is not yet an exercised extension. Probed 2026-12-01                                                                                                                                                                                                                                              |
| CI's `postgres:17` service (`ci.yml`, the e2e job) | **Not yet run.** The official image installs the PGDG server package, which carries the contrib modules. The binding check is (l)'s own CI: the e2e job migrates an empty `postgres:17`, so (l)–(m) can't go green without the extension. If it is red for that reason, (l)–(m) is dropped                                                                                                               |
| Production (Neon)                                  | **Owed: maintainer step M2** (below). Two read-only `SELECT`s, then `CREATE EXTENSION` on a Neon branch, never on production                                                                                                                                                                                                                                                                             |
| The preview Neon project (`migrate-preview.yml`)   | **Owed: M2**, the same checks. Every merge to `main` migrates it too, so a missing extension there would turn that workflow red                                                                                                                                                                                                                                                                          |

_The cost, stated for the panel:_ (l)–(m) adds one more migration at the end of the G1a queue (two before the panel merged them), and
the invite week waits for them (milestone, "(l) and (m) are drawn as adopted"). Every schedule
writer already takes the profile lock, so what the EXCLUDE adds is a guard against a writer that
bypasses that lock, such as a correction, a future sync path or a bug. The harness cost is one
line in the PGlite bootstrap (the contract owner's, from chunk 0 PR 6). The
lane's author leaned against adopting it on cost. The sequencing thread set the four-environment
rule above (five, with the preview project the panel added), which matches the spec's "only if the probe passes", and this plan follows it.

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

**Order** (the board, 2026-12-01): (a), (d), (b), (c), then `a13m` (the 13+ statement,
[its plan](./beta1-audience-13-plus-statement.md); added 2026-12-17), then (e), then (f)–(k) behind the writers, then
(l)–(m) if adopted (D1), then chunk 7. **(h)–(i) is one PR, and so is (l)–(m)** (the panel; the
sequencing thread amends the spec's letter list). **Chunk 1 is 10 PRs, or 11 with the EXCLUDE**
(the spec's § Chunks said 11–13). **The merged grouping holds only once the spec agrees:** the
sequencing thread's Delta 5 spec PR must merge before (h)–(i) or (l)–(m) opens. Until then the spec's
one-letter-per-migration list governs, and those two would ship as four PRs.

**The rules for every letter:**

- **One unapplied migration on `main`.** The next letter merges only after the previous one is **seen
  applied**: `migrate.yml`'s run is green on a SHA that contains its commit, **and** a read-only
  catalog read in production shows what it added (`information_schema.columns`, `pg_indexes` or
  `pg_constraint`; [runbooks.md](../runbooks.md) "migrate is wedged", step 4). That read is M10. A
  green run alone has passed with nothing applied before. **And `migrate-preview.yml`'s run is green
  on that SHA too.** It applies the same files to the preview project through the same migrator, on
  every push to `main`, in its own concurrency group. A letter that failed there and was followed by
  the next would make preview apply both in one transaction, which is exactly what the queue exists
  to prevent for (f)/(g) and (j)/(k) (ChatGPT final review, P1-04).
- **A migration that can't apply is an incident, not a fix-forward.** A forward migration can repair
  an applied migration, but not an earlier one that never applied: drizzle runs the pending file
  first, and a second pending file breaks the queue. So there are two cases:
  - **Retryable:** a lock wait, or data a guarded correction can fix (an overlap before (l)–(m), a
    NULL-start row closed early before (f)). Fix the cause, re-dispatch the workflow, and nothing
    else merges meanwhile ([runbooks.md](../runbooks.md) "migrate is wedged").
  - **Permanent:** (b)'s or (f)'s row guard tripped, or the extension is unavailable. Freeze the
    queue. The board and the maintainer approve a recovery PR before anything else merges. It
    reconciles the unapplied file, `_journal.json`, the forward-only guard (which refuses a removal),
    and preview, which may already have applied it.

  The pre-merge steps exist to make the permanent case not happen: M3 re-run just before merge for
  (b), (f) and (l)–(m), M8's rehearsal, M4 and M7.

- **The board clears every merge** before it happens, with the maintainer's double-check. The shepherd
  presses merge only after the fresh independent review is posted and CI is green on the final head.
- **Each PR is a draft first, and goes through `ship-pr`.** Each carries a changelog fragment and
  embeds the milestone's Gantt with its own bar marked `active`. A PR that starts a bar changes only
  that line of the chart.
- **Fable lenses review the schema.** The PR merges with CI green and the review bar met.
- **Each migration's SQL:**
  - a header with the why, the locks and the row counts;
  - `SET lock_timeout` and `SET statement_timeout = '60s'`, each followed by a breakpoint. The lock
    timeout is `'5s'`, except `'2s'` for (a) (since its 2026-12-10 amendment), (e) (2026-12-25), (f), (h)–(i), (j),
    (l)–(m) and `a13m` (13+ PR 3, added 2026-12-18), which lock a table a live read or a logging
    write uses;
  - Squawk's output pasted in the PR;
  - each `-- squawk-ignore` directly above its statement, with its reason on the line above it,
    never inline ([lessons.md](../lessons.md)).
- **Each mutation's `.expect` names the property it breaks.** That is a row refused or accepted
  where the property is behaviour. Where the property is catalog state, it is a structural
  assertion: a `VALIDATE`'s `convalidated`, which no insert can tell apart from `NOT VALID`, and
  CHECK-to-const parity. It is never an expectation on a constraint's definition text, which a
  mutation can pass by editing the expected string.
- **Deploy windows:** merge outside logging hours for (a), (b), (e), (f), (h)–(i), (j), (l)–(m) and
  `a13m`.
  - **(a), (b) and (e)** add a column to an existing table, and Drizzle's insert names every column in
    `schema.ts` (drizzle-orm `pg-core/dialect.js:359`). So the build from the merge fails that table's
    inserts with `42703` from the moment Vercel serves it until `migrate.yml` has applied. The two run
    from the same push, in parallel.
  - ⚠️ **That contradicts AGENTS.md's deploy order** ("expand/additive migrations run BEFORE the new
    app deploys"), which a window only narrows. In practice `migrate.yml` finishes in 30–45 s (its
    last six runs) and the Production environment has no approval wait, so the migration normally
    applies before a Vercel build is served. But nothing guarantees it. **Decided (maintainer,
    2026-12-01): a manual promotion gate.** Each of (a), (b) and (e) carries this in its merge
    checklist, as a board prompt to the maintainer:
    1. Before the merge, the maintainer turns off Vercel's automatic production promotion.
    2. The PR merges, and `migrate.yml` and `migrate-preview.yml` run.
    3. Lane A confirms the apply: both runs green, and M10's catalog read.
    4. The maintainer promotes the build.
    5. The maintainer turns automatic promotion back on.

    The rule holds: the migration applies before the app that names its columns serves.

  - **(f), (h)–(i), (j) and (l)–(m)** take `ACCESS EXCLUSIVE` on a table the dated ✓ and resolver
    read, or that logging writes.
  - **`a13m`** (13+ PR 3, migration `0037`, added 2026-12-18) takes `ACCESS EXCLUSIVE` on
    `household_members`, which the membership resolver reads on every signed-in request. Its
    `42703` window and which merge checklist it carries (the promotion gate only once the setup
    action is mounted) are in [its plan](./beta1-audience-13-plus-statement.md) § The migration.
- **If an apply fails after its build is live:** roll Vercel back to the previous production
  deployment, fix the cause, re-dispatch `migrate.yml`, then redeploy. The runbook entry, "Roll back
  Vercel and re-dispatch `migrate.yml`", lands with (c), the queue's first edit of
  `docs/runbooks.md`. Until then this paragraph is the procedure.
- **What a letter edits** stays in the queue's file list. A proof that belongs in `verify/program.ts`
  or `verify/day.ts` is the writer queue's (milestone), so this queue never owes `day-writers.md` or
  `program-writers.md`. It may owe `erasure.md`. The one exception is (a)'s owed test, below.
- **Each letter that adds a personal column** adds its line to `docs/privacy/data-inventory.md` §1a
  and O4's test. `no_copy` and the set columns are inventoried with the value origins, and
  `used_client_id` with admissions. A non-personal column goes in §1a too; O4's named
  list takes only primary keys and structural foreign keys _(corrected 2026-12-25)_.

_Amended 2026-12-18 (13+ PR 3's review): (e) is held for the alignment, so `a13m` (`0037`) goes
before it; (e) now waits for `a13m` seen applied, and (f) for (e)._

**What waits for what:**

| Letter  | Waits for                                                                                                                                                                                                                                                                                                                                                              |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a)     | Gate A; O4's test on `main`; the contract owner's seam slot for `owed.test.ts` (board)                                                                                                                                                                                                                                                                                 |
| (d)     | (a) seen applied. **Nothing of lane O's:** (d) no longer edits `docs/runbooks.md` (architecture lens, P1-1), so household setup waits for no document                                                                                                                                                                                                                  |
| (b)     | (d) seen applied; M1 cut; M3 re-run; M8's rehearsal under 2 s                                                                                                                                                                                                                                                                                                          |
| (c)     | (b) seen applied; chunk 0's `MOVE_REASONS` on `main` (PR 5); and, on `docs/runbooks.md` and `erasure.md`, lane O's O-3 and `PRIV-3` 2b, 3 and 3b, all before (c), which the board sequences with lane O                                                                                                                                                                |
| (e)     | `a13m` seen applied; `STARTER_SLUGS` on `main` (the contract owner's); held for the alignment until the board releases it                                                                                                                                                                                                                                              |
| `a13m`  | (c) seen applied; the 13+ statement plan merged                                                                                                                                                                                                                                                                                                                        |
| (f)     | (e) seen applied (and through it `a13m`); M4's positive cutover; M1 cut; M3 re-run; M8 repeated for (f)                                                                                                                                                                                                                                                                |
| (g)     | (f) seen applied; M5 is zero                                                                                                                                                                                                                                                                                                                                           |
| (h)–(i) | (g) seen applied; the old key's grep gates                                                                                                                                                                                                                                                                                                                             |
| (j)     | (h)–(i) seen applied; every G1a writer that stores a value live in production, which fixes the cutoff; every set-insert site stamped with an origin (§ (j)); M6 is zero                                                                                                                                                                                                |
| (k)     | (j) seen applied; M6 is zero                                                                                                                                                                                                                                                                                                                                           |
| (l)–(m) | **To open:** (k) seen applied; M2 passed for production and preview; one `e2e:local` run (a board-approved heavy slot) that creates the extension on embedded Postgres; the PGlite bootstrap loads `btree_gist` (contract owner); the spec's letter amendment merged. **To merge:** its own e2e job green on `postgres:17` (the CI-image probe); M3 re-run; M7 is zero |

**`PRIV-3` edits this queue's files.** 2b, 3 and 3b go before (c) (board, 2026-12-01). 2b removes the household runbook's hand SQL, and 3 touches the
athlete table that (c) edits and moves its proof out of `verify/schema.ts`. Both owe `erasure.md`. So
(c) waits for them, as the table says. If 2b lands first and the household table's hand SQL is gone,
(c)'s household-delete row (with `admissions`'s, moved here from (d)) goes with it.

## The letters

Names are what `drizzle-kit generate --name` gets. Numbers are assigned at generation, on top of
the newest migration on `main` (db-migration § "Regenerate on top of main").

### (a) `beta1_g1_1a_value_origins` — the origin columns and `no_copy`

```sql
-- Lock order: entry_sets, then entry_set_quantities, the order logRow writes them, so the migration
-- can't deadlock against a writer holding one and waiting for the other.
LOCK TABLE entry_sets, entry_set_quantities IN ACCESS EXCLUSIVE MODE;
ALTER TABLE entry_sets ADD COLUMN reps_origin text
  CONSTRAINT entry_sets_reps_origin_check CHECK (reps_origin IN ('typed','copied','prescribed','last'));
ALTER TABLE entry_sets ADD COLUMN reps_origin_set integer
  CONSTRAINT entry_sets_reps_origin_set_check CHECK (reps_origin_set >= 1);
ALTER TABLE entry_set_quantities ADD COLUMN value_origin text
  CONSTRAINT entry_set_quantities_value_origin_check CHECK (value_origin IN ('typed','copied','prescribed','last'));
ALTER TABLE entry_set_quantities ADD COLUMN origin_set integer
  CONSTRAINT entry_set_quantities_origin_set_check CHECK (origin_set >= 1);
ALTER TABLE entry_set_quantities ADD COLUMN no_copy boolean;
```

- **Nullable, no default.** An insert from code deployed before the G1 writers still succeeds (K4).
  A NULL passes each CHECK.
- **`integer`, not `smallint`,** which Squawk prefers. **`>= 1`** matches chunk 0's `setNumberSchema`
  (`packages/shared/src/program/pieces.ts:154`, `min(1)`). Its ceiling, `MAX_SETS_PER_MOVEMENT`, is a
  write bound the writer applies, not stored data.
- **Locks:** `ACCESS EXCLUSIVE` on both tables, in the writers' order, held to commit. Each CHECK
  scans a column that is NULL on every row (279 sets and 173 quantities in M3).
- **The `42703` window, which is why this letter needs a deploy window.** Drizzle's insert names every
  column in `schema.ts` (drizzle-orm `pg-core/dialect.js:359`). So the app build from this merge
  fails every set insert with `42703` from the moment Vercel serves it until `migrate.yml` has
  applied. The two run from the same push, in parallel. So the merge is outside logging hours, and
  M10 confirms the apply. If the apply fails, run the Vercel rollback and re-dispatch runbook (§ The
  queue).
- **Merge checklist:** the promotion gate (§ The queue, decided 2026-12-01). The board prompts the
  maintainer to turn off auto-promotion before the merge, and to promote after lane A confirms the
  apply.
- **Schema:** the CHECK lists are written from `VALUE_ORIGINS` in `schema.ts`, never retyped.
- **Proofs (`verify/schema.ts`):** `columnsOf` for each column; `assertCheckCoversConst` for both
  CHECKs against `VALUE_ORIGINS`, both ways; `expectRejectedBy` for `'unknown'` (which reads as an
  origin but is never stored), and for `0` in each set column.
- **Inventory:** value origins are a §1a line (O4). `no_copy` and the two set columns are listed on
  that line too (A9), never in O4's non-personal list.
- **Mutations:** `760` drops a member from the quantity CHECK (parity goes red); `761` drops the
  `reps_origin` CHECK (`'unknown'` is accepted).
- **(a) edits `packages/shared/src/program/owed.test.ts:32`,** taking owed test `1a` off `todo`. That
  file is owed to `program-contract.md`, the contract owner's seam, so (a) takes the seam's slot
  through the board and updates that guide. It is the queue's one edit outside its own list.
- **Amendment (2026-12-09, board question migrations-2, #974's round 1):** `no_copy` gets
  `entry_set_quantities_no_copy_check CHECK (no_copy)`, in the quantities `ALTER` that already scans
  the table: TRUE or NULL, never FALSE, as the read shape's `noCopy: true | absent`. **G1b's writer
  clears the mark with NULL only.** Added now because every row is NULL; once a writer stores the
  column it would cost a NOT VALID PR and a VALIDATE PR. Proof: a refusal of `false`; mutation `789`.
- **Amendment (2026-12-10, board `lane/migrations/a-amended-at`, spec § Delta 7 decision 1):** (a) also
  adds a nullable `entries.amended_at timestamptz` (superseded below: it is `entries.amended`, a
  boolean, and M10 reads that name), no default, no backfill: the amend sets it, the
  revive clears it, and a ✓ replay answers `applied: false` while it is set. Still one file and one PR,
  behind the same promotion gate. The lock becomes `LOCK TABLE entries, entry_sets,
entry_set_quantities`, the writers' order (`log-row.ts` inserts the entry first; `amendRow` takes
  `FOR UPDATE OF entries` before it updates sets). The `42703` window now covers **every `entries`
  insert** (a ✓, a weigh-in, a check-in), not only set inserts. M10's catalog read adds the column. Since (a) now locks `entries`, its lock timeout is `'2s'`, the
  value this plan gives a letter that locks a table a logging write uses.
- **Amendment (2026-12-10, board migrations-3, maintainer):** the column is a boolean
  `entries.amended`, TRUE or NULL, never FALSE (`entries_amended_check`, as `no_copy`), not a
  timestamp: the replay reads only set-or-not, so no time is kept. The revive clears it with NULL. Proof:
  its catalog shape, an `entries` insert that omits it stores NULL, FALSE refused by name; mutations
  `790` (no CHECK, FALSE accepted) and `791` (a Drizzle-side default, which only the insert proof sees).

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
  CONSTRAINT admissions_email_shape_check CHECK (email = lower(email) AND email ~ '^[!-~]+@[!-~]+$'),
  CONSTRAINT admissions_used_pair_check CHECK ((used_at IS NULL) = (used_client_id IS NULL)),
  CONSTRAINT admissions_unused_has_email_check CHECK (used_at IS NOT NULL OR email IS NOT NULL),
  CONSTRAINT admissions_used_cleared_check CHECK (used_at IS NULL OR (email IS NULL AND household_id IS NOT NULL)),
  CONSTRAINT admissions_used_before_expiry_check CHECK (used_at IS NULL OR used_at <= expires_at)
);
CREATE UNIQUE INDEX uq_admissions_live_create_email ON admissions (email) WHERE used_at IS NULL AND household_id IS NULL;
CREATE UNIQUE INDEX uq_admissions_used_client_id ON admissions (used_client_id);
CREATE INDEX idx_admissions_household ON admissions (household_id);
```

- **No CHECK forbids a `household_id` on an unused row** (§ Delta 4). A join admission is
  representable now and built later.
- **The email's shape is enforced, so the unique key compares like with like.** It must be
  lower-case and one unbroken token with an `@`. The old `lower(btrim(…))` form let `''`, a trailing
  tab and an inner space through (the correctness lens probed it). Verifying an address is still
  Clerk's job.
  - _Amended 2026-12-11 (maintainer, decision 5 on #1022's review):_ the pattern's class is printable
    ASCII, `[!-~]`, not `\S`. `\S` accepts a zero-width space under any ctype (and a no-break space
    under a C or libc one), so two live invitations could exist for what reads as one address, and
    `lower()` beyond ASCII depends on the database's ctype. Cost: an address with a non-ASCII local part is refused at invite time.
- **An admission is used no later than it expires** _(amended 2026-12-11, maintainer, decision 6)_:
  `used_at <= expires_at`, inclusive. How far ahead `expires_at` may be set stays the admit
  correction's bound (chunk 2w), not the table's. The 2w writer stamps and guards in one statement
  from one clock (`SET used_at = now() … WHERE expires_at >= now()`) and maps zero rows to its typed
  refusal: an app clock ahead of the database's would otherwise throw `23514` at the last moment.
- **The used state is enforced, not trusted.** Using an admission clears the email and records the
  household in the same write (K13). A used row that kept its email would keep an invitee's address
  past its use, and the CHECK refuses that.
- **`used_client_id` is unique and not partial,** like every new client id (ADR 0008 3.4). It is the
  replay's lookup (§ Replay contract).
- **ADR 0010 §5 does not apply** (see (c)): no client writes an admission.
- **No `deleted_at` and no `public_id`.** An admission is hard-deleted, either by the correction's
  `--purge` or with its household. It never leaves the server.
- **Locks:** a new table. The FK takes `SHARE ROW EXCLUSIVE` on `households` for the moment it is
  added. Nothing waits on it, because `households` is written only at setup. No deploy window.
- **Erasure:** `admissions` joins `HOUSEHOLD_GRAPH` before `households`, with the predicate
  `household_id = H`. An unused create admission belongs to no household and is erased only by the
  purge. That is the correction's, and its plan owns the proof of the purge query (K13). The
  household-delete runbook's step table gains its row in (c), not here. A hand delete that lacks the
  row fails closed (`23503`), and `verify/schema.ts:2454` proves only the athlete table. So (d) edits
  no runbook, and waits for nothing of lane O's. This letter owes `erasure.md`.
- **Inventory and notice:** the invitee's email, until it is used or 30 days after it expires. Also
  O4's three lines that have no column (milestone): the signed form as a processor, Clerk holding an
  invitee's email before sign-up, and the waitlist's retention. The notice says what it now holds.
- **Proofs (`verify/schema.ts`):**
  - **every CHECK, one bad row per arm:**
    - the email shape: an upper-case letter; and, for the pattern arm, `''`, `'a b@c'`,
      `'a@b\t'`, `'nobody'`, a no-break space and a zero-width space;
    - the used pair: `used_at` without the client id, and the reverse;
    - an unused row with no email;
    - a used row that kept its email, and a used row with no household;
    - a row used after it expired (and, stored: a row used at the instant it expires);
  - **the email key:** a second live create admission for one email is refused. **A join admission
    and a create admission for one email coexist** (the predicate leaves joins out);
  - **the client id key:** two rows with one `used_client_id` are refused;
  - **erasure:** P1, P2 and P7 stay green with a fixture row.
- **Mutations:** `762` drops `household_id IS NULL` from the key's predicate (the coexist proof goes
  red); `763` drops `admissions_used_cleared_check`; `764` drops the `lower` arm; `780` drops the
  pattern arm; `781` drops `uq_admissions_used_client_id`. From (d)'s review: `793`–`795`; from
  decisions 5 and 6 (2026-12-11): `796` puts the class back to `\S`, `797` drops
  `admissions_used_before_expiry_check`, `798` makes its bound exclusive.

### (b) `beta1_g1_1b_weekday_dates` — the weekday dates, the change-id stamps and the backfill

```sql
ALTER TABLE program_assignment_weekdays ADD COLUMN effective_from date;
ALTER TABLE program_assignment_weekdays ADD COLUMN effective_to date;
ALTER TABLE program_assignment_weekdays ADD COLUMN opened_by_change_id uuid;
ALTER TABLE program_assignment_weekdays ADD COLUMN closed_by_change_id uuid;
ALTER TABLE program_assignment_weekdays ADD CONSTRAINT program_assignment_weekdays_effective_range_check
  CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from);
DO $$ BEGIN
  IF (SELECT count(*) FROM program_assignment_weekdays WHERE effective_from IS NULL) > 1000 THEN
    RAISE EXCEPTION 'weekday backfill exceeds its approved bound of 1000 rows';
  END IF;
END $$;
-- backfill:weekday-effective-from:begin
UPDATE program_assignment_weekdays w SET effective_from = a.active_from
  FROM program_assignments a
  WHERE a.id = w.assignment_id AND w.effective_from IS NULL;
-- backfill:weekday-effective-from:end
```

- **The backfill is one `UPDATE`, not filtered on `deleted_at`** (spec). Soft-deleted weekday rows,
  and rows of soft-deleted assignments, get their date too, so (g)'s VALIDATE has no exception.
- **Its bound is enforced inside the migration, not observed beforehand.** The guard runs in the
  same transaction, after the `ALTER`s have taken the lock, so the count it reads is the count the
  `UPDATE` meets. Above 1,000 rows the whole migration rolls back, and the queue returns to the board.
  - **Why 1,000:** M3 counted 63 rows (none soft-deleted) on 2026-12-01, so 1,000 leaves room for
    about fifteen times today's use. M8's timed rehearsal is the evidence that 63 is fast. The PR
    re-runs M3 before merge and states both numbers.
  - **"7 × the assignments" is an expectation, not a bound.** It holds today because `putOn` writes
    seven rows (`writers/program/assign.ts:242`) and is the only app writer that inserts them. But
    the live-only unique key doesn't bound soft-deleted rows, so the guard is what bounds the work.
  - **There is no in-migration batching.** Batches inside drizzle's one transaction would keep the
    lock and only shorten each statement. If the guard trips, that is the permanent case in § The
    queue: an incident, then a separate plan with batches that commit on their own.
- **Locks.** `ACCESS EXCLUSIVE` on `program_assignment_weekdays` is taken by the first `ALTER` and
  **held until the migration commits,** through the guard and the `UPDATE`. A breakpoint is not a
  commit.
  - **Who waits:** `putOn`'s insert waits for the commit, and so does anything queued behind it. No
    day-page read touches the table (`scheduled.ts:72-103` uses `assignmentOnDay`). An erasure or a
    program write that reaches weekday rows waits too.
  - **What the timeouts bound:** `lock_timeout = '5s'` bounds the wait to acquire the lock, and
    `statement_timeout = '60s'` bounds each statement. **Nothing enforces how long the lock is held in
    production.** 2 s is M8's acceptance criterion on a rehearsal, not a runtime guarantee. The guard
    bounds the work at 1,000 rows, and M8 measures it at the rehearsed count. M8 is re-run if the
    pre-merge M3 count exceeds the rehearsed count by more than half, or the SQL changes after the
    rehearsal.
  - **The abort criterion:** if M8 measures more than 2 s from the first `ALTER` to the commit, (b)
    doesn't open, and the plan returns to the board.
- **The `ADD CONSTRAINT` without `NOT VALID`** carries `-- squawk-ignore constraint-missing-not-valid`.
  The reason, above it: the new `effective_to` is NULL on every row, so validation can't reject one.
  The scan still runs under the lock, and M8's time includes it.
- **Before merge:** M1, a restore branch cut as close to the apply as practicable, and M8, the
  rehearsal on a separate branch. **After the apply:** M9, which checks that the backfill holds.
- **Rollback, by phase.** The 7-day restore branch is a recovery source, not leave to run an
  inverse:

  | Phase                                                      | What is allowed                                                                                                                                                                                    |
  | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | (b) fails before commit                                    | Nothing to undo: the transaction rolls back. Investigate, then retry                                                                                                                               |
  | (b) applied, only the old `putOn` deployed                 | Leave the columns. `UPDATE … SET effective_from = NULL` is a valid inverse **only in this phase**, because NULL then means the assignment's start. It needs a guarded correction, never a hand-run |
  | The dated writer is deployed                               | Fix forward only, preserving the dated periods it wrote. The `SET NULL` inverse would erase them                                                                                                   |
  | (f) applied                                                | The CHECK holds. Removing it is a forward migration the board approves                                                                                                                             |
  | (i) applied and more than one period written for a weekday | The old key can't be re-created (§ Risks). There is no rollback, only fix forward                                                                                                                  |

  Restoring production from the restore branch would lose every later write. That is an incident
  decision (spec, § Launch and rollback), not a rollback step.

- **Between (b) and (f),** the deployed `putOn` still inserts `effective_from` NULL, and NULL means
  "from `active_from`" (K7). The writer queue's dated reader reads `coalesce(w.effective_from,
a.active_from) <= day AND (w.effective_to IS NULL OR w.effective_to >= day)`, and proves the NULL
  fallback and the inclusive bounds. It is stated here so that neither queue forgets it.
- **No index on the change ids.** A `changeDays` replay knows its assignment, so it is served by
  `idx_program_assignment_weekdays_assignment` and a filter. A change opens several rows, so no
  unique key fits either.
- **The privacy re-read** that `schema.ts` owes for a child's weekly schedule happens here, and the
  inventory line for each athlete's own training days is added (O4). _Amended 2026-12-12 (#1073,
  privacy and correctness lenses):_ (b) registers the four columns in the inventory's §1a, §2 and §6;
  the re-read itself is the first writer's (re-review trigger 3), the dated Put on or Change days,
  whichever merges first, because who reads the rows and what the notice says cannot be judged before
  a writer exists.
- **The `42703` window:** `program_assignment_weekdays` gains four columns, and `putOn`'s insert names
  them, so (b) merges outside logging hours (§ The queue). **Merge checklist:** the promotion gate,
  as for (a).
- **Proofs (`verify/schema.ts`), bound to the committed SQL.** Migrations run before fixtures
  (`verify.ts:193`), so a fixture can't show the backfill ran. Each file is found by its slug, never
  its number (the precedent is `verify/single-values.ts:419-429`).
  - **The source of truth:** the proof reads (b)'s `.sql` file and takes the text between the
    `backfill:weekday-effective-from` markers. It asserts the block occurs exactly once, then runs
    that text against rows it inserts with NULL. No TypeScript copy of the statement exists.
  - **The fixture matrix:** each of these uses a different assignment `active_from`, so the proof
    shows the join is right, not merely that a date was written.

    | Rows                                  | Expected                             |
    | ------------------------------------- | ------------------------------------ |
    | Live weekday, live assignment         | That assignment's `active_from`      |
    | Soft-deleted weekday, live assignment | That assignment's `active_from`      |
    | Live weekday, soft-deleted assignment | That assignment's `active_from`      |
    | Both soft-deleted                     | That assignment's `active_from`      |
    | `effective_from` already set          | Unchanged                            |
    | A second run of the block             | Changes no row                       |
    | A single-day range                    | Accepted                             |
    | A reversed range                      | Refused, `23514`, by constraint name |

  - **The guard:** the proof also extracts the `DO` block. It asserts that the block raises on 1,001
    NULL rows and passes on 1,000.
- **Mutations:**
  - `765` drops the range CHECK;
  - `766` adds `AND w.deleted_at IS NULL` **to the migration file's** backfill block, which turns
    the soft-deleted rows red;
  - `778` drops `AND w.effective_from IS NULL`, which turns the already-set row red;
  - `779` raises the guard's bound to 1,000,000, which turns the guard proof red.
- **A spec erratum, reported to the contract owner:** K7 says a reversed range "raises `22000`". A
  CHECK violation raises `23514`. `22000` is what the `daterange` constructor raises for a reversed
  range, which no G1 writer calls. The proof pins `23514` and the constraint's name.

### (c) `beta1_g1_1c_workout_moves` — the moves table (K6, K14)

```sql
CREATE TABLE workout_moves (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  change_id uuid NOT NULL,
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
CREATE UNIQUE INDEX uq_workout_moves_change_id ON workout_moves (change_id);
CREATE UNIQUE INDEX uq_workout_moves_occurrence ON workout_moves (profile_id, assignment_id, workout_id, first_due_day)
  WHERE superseded_at IS NULL AND cleared_at IS NULL;
CREATE INDEX idx_workout_moves_profile_to_day ON workout_moves (profile_id, to_day);
CREATE INDEX idx_workout_moves_assignment ON workout_moves (assignment_id);
CREATE INDEX idx_workout_moves_workout ON workout_moves (workout_id);
CREATE INDEX idx_workout_moves_moved_by ON workout_moves (moved_by);
```

- **The stamp is `change_id`** (spec, § Change ids): a move's `clientId`, stored under the name every
  schedule write uses. It is unique and not partial, like every new client id (ADR 0008 3.4).
- **ADR 0010 §5 (last-write-wins) does not apply** to this table: a move is a fact that is superseded
  or cleared, never overwritten by a later sync. The same holds for `admissions`, which no client
  writes. The sequencing thread carries the ADR's wording.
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
  - `moved_by`'s `SET NULL` joins `NON_ABORTING_EDGES` with a new pre-flight guard, **`i`**, beside
    `e`, `f` and `g`. (`h` is taken: `preflight.ts:40` already lists it for cross-household
    assignments, an aborting check.) The check reads "another household's move recorded by a member
    of H", and the runbook pre-flight refuses that case first, as it does the other three. So erasing
    a household never nulls another household's rows. Today it can't arise, because a move's profile
    and its recorder share a household, but it can once a profile changes household (`ID-1` item 4).
    Within one household, a removed member's moves keep standing with no actor. **What `i` touches:**
    `PREFLIGHT_CHECKS` (`preflight.ts:40`), its record in `householdPreflights` (`preflight.ts:141`),
    the guard union `'e' | 'f' | 'g'` at `graph.ts:258` and the docblock above it, `preflight.ts`'s
    "only thing that stops a silent loss" docblock (`:27-31`), and the runbook's step 3;
  - `admissions` joins the household-delete step table here, moved from (d);
  - the new runbook entry, "Roll back Vercel and re-dispatch `migrate.yml`" (§ The queue);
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
  - two rows with one `change_id` are refused;
  - pre-flight `i` counts a fixture move recorded by another household's member, and its record in
    `householdPreflights` reads `workout_moves`;
  - erasure order (P2), the athlete graph's equality, and the fixture row (P7).
- **Writer-queue proofs, not this letter's** (milestone): the cap counting only active rows, no move
  superseded or cleared while its destination holds a logged set, the profile-consistency invariant
  (`workout_moves.profile_id` equals its assignment's), the workout belonging to the assignment's
  block, each replay lookup scoped to the caller's household, and the never-copy proofs (spec § Chunks:
  a writer that drops the mark, a fill that copies a marked value, a re-tick that loses it). Their
  fixtures need the writers. This queue's only never-copy proof is that the column exists, in (a).
- **Mutations:** `767` drops `superseded_at IS NULL` from the key's predicate; `768` drops
  `cleared_at IS NULL`; `769` drops the one-marker CHECK; `770` makes `moved_by` `NO ACTION` (the
  member-delete proof goes red); `771` puts `workout_moves` after `program_assignments` in
  `HOUSEHOLD_GRAPH` (P2 goes red); `782` drops `uq_workout_moves_change_id`.

- **Amendment (2026-12-16, board `lane/migrations/c-drops-marker-check`, `c-follow-ons`,
  `c-preflight-letter`, `c-program-edge`, migrations-7):** what (c) ships differs from the text above
  in five places.
  1. **No `workout_moves_one_marker_check`.** A move home clears the occurrence's rows that have no
     `cleared_at` yet, superseded rows included (architecture.md §2j, RG23), so one row may carry both
     markers. Mutation `769` therefore no longer drops the CHECK: it adds it back, and the proof that
     a superseded row also takes `cleared_at` (so a move home can clear the whole chain) goes red. A
     move home's replay rebuilds `fromDay` from the cleared group's one row without `superseded_at`
     (the writer's, chunk 2w).
  2. **The pre-flight for `moved_by` is `j`, not `i`.** Retired runbook letters are never reused.
     Read every `i` in the Erasure and Proofs bullets above as `j`.
  3. **The program and workout grains check `workout_moves` (R3b-8, R3c-7).** `workout_moves.workout_id`
     is a new key into a `PROGRAM_GRAPH` and `WORKOUT_GRAPH` table, so each grain's catalog proof goes
     red until it is mapped: `PROGRAM_EDGES` and `WORKOUT_EDGES` map it to a new check, `moves`. A move
     of a listed workout refuses: at the program grain, anyone's but the excepted athlete's; at the
     workout grain, own or foreign. Each has a planted refusal (P6b, P6c). Erasure's privacy lens reads
     that hunk.
  4. **More mutation numbers** (board migrations-7, 2026-12-16): `1000`–`1009`, appended to this lane's
     block, for the arms this plan did not number (item 3, pre-flight `j` and the household
     predicate's assignment conjunct).
  5. **`admissions`' row in the household-delete step table** lands here only if the runbook still
     types that table by hand. `PRIV-3` 2b replaced the hand SQL with the scripted core, which walks
     `HOUSEHOLD_GRAPH`, and (d) already put `admissions` in the graph.
  6. **The notice is not changed here.** The table holds nothing until chunk 2w's move writer, so the
     notice's two sentences that deny recording who did what stay true; that writer changes them
     (data-inventory.md → re-review trigger 3, which lists what it owes).
  7. **"Within one household, a removed member's moves keep standing with no actor" (Erasure, above)
     is wrong.** Removing a member is a soft delete, so `moved_by`'s `SET NULL` never fires within a
     household: a removed member's moves keep naming them until the household's erasure, which
     deletes H's moves before H's members (data-inventory.md §1a; #1113's privacy review).

### (e) `beta1_g1_1e_starter_slug` — `program_blocks.starter_slug`

```sql
ALTER TABLE program_blocks ADD COLUMN starter_slug text
  CONSTRAINT program_blocks_starter_slug_check CHECK (starter_slug IN (/* STARTER_SLUGS */));
-- program_blocks has 6 rows (M3, 2026-12-01); the ADD COLUMN's ACCESS EXCLUSIVE is held through this build to commit.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX uq_program_blocks_household_starter ON program_blocks (household_id, starter_slug)
  WHERE starter_slug IS NOT NULL AND deleted_at IS NULL;
```

- **One live copy of each starter per household** (D6, K11). A soft-deleted copy frees the slot, so
  a family that deletes its copy can make another.
- **A member CHECK from a shared const** (the panel; AGENTS.md's enum rule). The const is
  `STARTER_SLUGS`, an `as const` list of slugs in `packages/shared/src/program/`, which the contract
  owner adds. (e) waits for it on `main`. The Daily Five's `World` itself still waits for the
  maintainer's confirmation in chunk 2w; a slug is only its name.
- **Locks:** `ACCESS EXCLUSIVE`, taken by the `ADD COLUMN` and held through the CHECK, the index build
  and the commit, on 6 rows. The index build's own `SHARE` adds nothing under it.
  `lock_timeout` is 2 s, not the 5 s § The queue first gave (e), because the day page reads this table
  _(amended 2026-12-25, when (e) was built)_.
- **The `42703` window:** `program_blocks` gains a column, and the program writers' inserts name it.
  So it merges outside logging hours, as (a) does. **Merge checklist:** the promotion gate, as for
  (a).
- **Inventory:** its line in `data-inventory.md` §1a, beside `slug` and `kind`. _(Corrected 2026-12-25:
  this said O4's named list, but that list takes only primary keys and structural foreign keys.)_
- **Proofs:** a second live copy is refused; a soft-deleted copy plus a new one is accepted; a NULL
  slug never collides; a slug outside `STARTER_SLUGS` is refused; `assertCheckCoversConst` pins the
  CHECK to the const.
- **Mutations:** `772` drops `deleted_at IS NULL` from the predicate; `783` drops the member CHECK.

### (f) `beta1_g1_1f_effective_from_not_null` — the NOT NULL CHECK, NOT VALID, then the backfill again under its lock

Generated normally, because `schema.ts` gains the CHECK and a `--custom` file would leave the drift
guard red. Then hand-edited into this order, with `SET lock_timeout = '2s'`:

```sql
LOCK TABLE program_assignment_weekdays IN ACCESS EXCLUSIVE MODE;
ALTER TABLE program_assignment_weekdays ADD CONSTRAINT program_assignment_weekdays_effective_from_not_null
  CHECK (effective_from IS NOT NULL) NOT VALID;
DO $$ BEGIN /* (b)'s guard, the same bound */ END $$;
-- backfill:weekday-effective-from:begin
UPDATE program_assignment_weekdays w SET effective_from = a.active_from
  FROM program_assignments a
  WHERE a.id = w.assignment_id AND w.effective_from IS NULL;
-- backfill:weekday-effective-from:end
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM program_assignment_weekdays WHERE effective_from IS NULL) THEN
    RAISE EXCEPTION 'weekday rows without effective_from remain after the catch-up';
  END IF;
END $$;
```

- **The lock and the constraint come before the `UPDATE`.** The lock is taken once, at full strength,
  so nothing upgrades it. From the `ADD CONSTRAINT` on, no new NULL can land. An old `putOn` that
  arrives after the commit is refused with `23514`, never stored wrong. The closing block asserts no
  NULL remains, or rolls everything back.
- **The lock is held to commit,** and by now the dated resolver and ✓ read this table. So this
  letter has a deploy window, `lock_timeout = '2s'`, and M8's rehearsal with its 2 s criterion.
- **The block between the markers is (b)'s, byte for byte.** The proof reads both files by slug and
  asserts they are equal. **That assertion runs after the behavioural proofs** of (b) and (f):
  mutations `766`, `778` and `784` also break the equality, and `db:verify` stops at its first
  failure, so the behavioural proof has to be the one that goes red.
- **Opens only on a positive cutover, not on the absence of a NULL.** M4 records each of these:
  - **The insert paths.** `git grep -n "insert(schema.programAssignmentWeekdays)"` lists only the
    dated writers. Today the one app path is `putOn` (`writers/program/assign.ts`); the rest are
    `db:verify`, the race cases' fixture and mutation patches. The grep misses an alias and raw SQL, so
    (f)'s PR also classifies every mention of the table in the app.
  - **The deployment.** Production's current deployment is a build that contains the dated `putOn`.
  - **No NULL since then.** No row with `effective_from IS NULL` was created after that deploy.
  - **No NULL-start row that closes before its assignment starts:** `effective_from IS NULL AND
effective_to < active_from`. The backfill would give such a row a reversed range, and the range
    CHECK would fail the migration.
- **This is a cutover, not writer retirement.** M4 can't prove that an old deployment never writes
  again (ChatGPT final review, P1-01).
  - **How an old deployment could still write:** Vercel keeps old deployments reachable at their own
    URLs. If Skew Protection is on, Vercel also routes an old open tab's Server Action to its old
    deployment, for the protection's maximum age.
  - **What M4 adds:** whether Skew Protection is on, and its maximum age. (f) opens only once that
    age has passed since the dated deploy. Whether a production Clerk session works on an old
    deployment's `*.vercel.app` URL is _unverified_; M4 records it.
  - **What is left is a refused write, never a wrong row.** A request that still reaches an old
    `putOn` after (f) is refused with `23514`, reaches Sentry and the error page, and a reload
    recovers it. **Accepted as an operational exception (maintainer, 2026-12-01).**
- **M1 is cut, and M3 re-run, before (f) merges.**
- **Proofs:**
  - a NULL insert is refused;
  - **(f)'s own copy of the backfill, against real NULL rows:** inside a rolled-back transaction, drop
    the CHECK, insert NULL rows with distinct `active_from` (soft-deleted ones among them), and run
    (f)'s block, read from its file by slug. Each row gets its assignment's start;
  - the closing assertion raises when a NULL remains.
- **Mutations:** `773` drops the CHECK; `784` adds `AND w.deleted_at IS NULL` to (f)'s block.
- **As built (`0039`, 2026-12-28):**
  - The file starts with the two `SET`s, as every letter does. The closing block raises with
    `ERRCODE = 'assert_failure'` (`P0004`), so the migrate log tells it from the guard's `P0001`
    without a message; the header lists each SQLSTATE and whether it is retryable.
  - The marked backfill is a breakpoint chunk of its own: a bare `--> statement-breakpoint` line
    follows the end marker, so the chunk holds the `UPDATE` alone, and the proof asserts that.
  - The constraint's name is `WEEKDAY_EFFECTIVE_FROM_NOT_NULL_CHECK` in `schema.ts`. The proof also
    asserts it is NOT VALID (`convalidated` false), which (g) turns true.
  - **Two earlier proofs meet NULL rows on purpose:** (b)'s backfill and guard proofs, and chunk 2w
    2w4's undated-row read in `verify/schema.ts` § (c2). Each now drops (f)'s CHECK inside its own
    rolled-back transaction (`DROP CONSTRAINT IF EXISTS`, so `773` still reaches (f)'s proof), which
    is the state those proofs describe. The read's `coalesce` fallback stays until a later change
    removes it.
  - **A restore from a source older than (f)** is refused on its `source:` journal before any row is
    read (`scripts/restore/run.ts`). The runbook's remedy migrates a child of the held branch, which
    runs (f) there too, so the copied rows carry the backfilled date and no `23514` is expected
    (privacy lens, PV-2).

### (g) `beta1_g1_1g_validate_effective_from` — its VALIDATE

`ALTER TABLE program_assignment_weekdays VALIDATE CONSTRAINT
program_assignment_weekdays_effective_from_not_null;`

- It takes `SHARE UPDATE EXCLUSIVE`, which doesn't block writes, so there is no window.
- **Before merge:** M5 is zero.
- **Proof:** `convalidated` is true, beside (f)'s rejection.
- **Mutations:** `785` removes the `VALIDATE` (the `convalidated` proof goes red). `773` is
  regenerated against (g)'s state, so it still applies.

### (h)–(i) `beta1_g1_1h_weekday_period_key` — the new unique key, and the old one dropped (one PR)

The scope lens's merge, accepted (the board, 2026-12-01). No reader targets the old key, and (g)
already made `effective_from` NOT NULL. The spec's K7 and its letter list are amended in the
sequencing thread's spec PR.

```sql
SET lock_timeout = '2s';
-- 63 weekday rows (M3); the SHARE lock blocks only schedule writes, for the build.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX uq_program_assignment_weekdays_period ON program_assignment_weekdays (assignment_id, weekday, effective_from)
  WHERE deleted_at IS NULL;
-- Drizzle's one transaction can't drop concurrently; 63 rows, the lock is momentary.
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX uq_program_assignment_weekdays_assignment_weekday;
```

- **The new key can't fail to build.** The old key still allows at most one live row per
  (assignment, weekday) when the build runs, and that implies the new one.
- **Opens only once nothing names or targets the old key.**
  - `git grep -n uq_program_assignment_weekdays_assignment_weekday` must list only migrations,
    snapshots and this PR's edits. Today it also finds `schema.ts`, `scripts/verify/schema.ts`, and
    mutations `102` and `108`. This PR removes or repoints each one. A mutation whose subject is gone
    is retired, with its number kept and the reason recorded.
  - **A column-target `onConflict` slips past a name grep.** So the PR also greps
    `onConflict` within 10 lines of `programAssignmentWeekdays`, and it ignores mutation patches'
    context lines.
- **One-way after the first add-back.** Once any weekday holds two periods, the old key can't be
  re-created. Recovery is fix-forward only (§ Risks).
- **The window:** the lock is momentary, but the dated ✓ reads this table, so it merges outside
  logging hours, with `lock_timeout = '2s'`.
- **Proofs:**
  - a second live row with the same start is refused, now by the new key alone;
  - a closed row and a new open row for one weekday coexist: the add-back case (K7, RG09);
  - a soft-deleted row never collides.
- **Mutations:** `774` drops `deleted_at IS NULL` from the new key's predicate; `786` keeps the old
  key (the add-back proof goes red).

### (j) `beta1_g1_1j_origin_check_not_valid` — the origin CHECK with its cutoff, NOT VALID

```sql
SET lock_timeout = '2s';
LOCK TABLE entry_sets, entry_set_quantities IN ACCESS EXCLUSIVE MODE;
ALTER TABLE entry_sets ADD CONSTRAINT entry_sets_reps_origin_required
  CHECK (reps IS NULL OR reps_origin IS NOT NULL OR created_at < '<cutoff>+00') NOT VALID;
ALTER TABLE entry_set_quantities ADD CONSTRAINT entry_set_quantities_value_origin_required
  CHECK (value_origin IS NOT NULL OR created_at < '<cutoff>+00') NOT VALID;
```

- **The lock order is (a)'s,** `entry_sets` first, stated in the header.
- **The cutoff** is a UTC timestamp, written with an explicit `+00`, after the last **G1a** writer that
  stores a value was observed live in production. Those writers are `logRow`, the re-tick restore,
  the amend, the revive and extras (K4). The PR states which deploy fixed it. Pre-cutoff rows stay
  NULL, and updates to them still pass (K4). The cutoff is typed once: in the migration, and in
  `schema.ts` from one exported constant, which the proof reads.
- **The logged-set weight field is G1b** (spec L9). So (j) doesn't wait for it, which would make (j)
  and chunk 7 wait on each other. Instead the CHECK guards it: a G1b writer that stores a quantity
  without an origin fails `db:verify` from its first commit.
- **It waits for every set-insert site to stamp an origin,** because `db:verify`'s fixtures are
  created after the cutoff:
  - `verify/day.ts` (two sites), `verify/day-plan.ts` (four) and `corrections/registry.ts` (one),
    which are the writer queue's;
  - `verify/legacy-strength-fixture.ts` (three), which is sequenced by the board with its owner.
- **The window:** both tables are on the logging path, so it merges outside logging hours.
- **Before merge:** M6 is zero, run against the cutoff the PR states.
- **Proofs:**
  - a post-cutoff NULL is refused on each table;
  - a NULL with `created_at` pinned one microsecond before the cutoff is accepted, and one pinned at
    the cutoff is refused;
  - an `entry_sets` row with `reps` NULL needs no origin.
- **Mutations:** `775` drops the `reps IS NULL` arm (a plain ✓ with no reps goes red); `787` drops
  the quantity CHECK.

### (k) `beta1_g1_1k_validate_origin_checks` — their VALIDATE

Both constraints are validated. **Before merge:** M6 is zero for each. **Proof:** `convalidated` is
true for both. **Mutation:** `788` removes the quantity `VALIDATE`.

### (l)–(m) `beta1_g1_1l_weekday_no_overlap` — `btree_gist` and the EXCLUDE, one PR, if D1 holds

The panel's merge, accepted: an EXCLUDE has no `NOT VALID`, so a separate PR for it buys nothing.

```sql
SET lock_timeout = '2s';
CREATE EXTENSION IF NOT EXISTS btree_gist;
-- No NOT VALID exists for an EXCLUDE. M7 counted 0 overlaps before merge; 63 rows (M3).
-- squawk-ignore adding-exclusion-constraint
ALTER TABLE program_assignment_weekdays ADD CONSTRAINT program_assignment_weekdays_no_overlap
  EXCLUDE USING gist (assignment_id WITH =, weekday WITH =, daterange(effective_from, effective_to, '[]') WITH &&)
  WHERE (deleted_at IS NULL);
```

- **The ignored rule's name, `adding-exclusion-constraint`, is unverified.** Confirm it against CI's
  Squawk output on (l)–(m), and use the name Squawk prints. An ignore with the wrong name ignores
  nothing.
- **`IF NOT EXISTS` guards a re-run, never an unavailable extension** ([lessons.md](../lessons.md)).
  There is no conditional wrapper.
- **The PGlite bootstrap is the contract owner's** (chunk 0 PR 6, `beta1-g1-chunk-0-contract.md:665`).
  So (l)–(m) waits for that bootstrap to load `@electric-sql/pglite/contrib/btree_gist`, a one-line
  change in the contract owner's slot. Loading the contrib with no extension created is harmless,
  so that change can land at any time before.
- **`'[]'`** because `effective_to` is inclusive (K7). Adjacent periods share no day, so they don't
  overlap.
- **Drizzle can't express it,** so `schema.ts` carries a comment naming it, and generation leaves it
  alone (the drift guard diffs snapshots).
- **Before merge:** M3 is re-run, and M7 is zero, or `migrate.yml` fails and holds the queue. It merges
  outside logging hours, because the dated ✓ reads this table.
- **Its own e2e job is the CI-image probe** (D1).
- **Proofs** (behavioural; `pg_get_constraintdef` is read but no mutation's `.expect` points at it):
  adjacent periods are accepted; an overlapping day is refused (`23P01`); a soft-deleted row is
  exempt. **Writers map `23P01`**, which is the writer queue's.
- **Mutations:** `776` makes the bounds `'[)'` (a shared last day is accepted, and the proof goes
  red); `777` drops the `deleted_at` predicate (the soft-deleted proof goes red).

**Numbers:** `760`–`798` used, from the board's blocks `760`–`779` and `780`–`799` (2026-12-01; `789`–`792` taken by (a)'s amendments and review, 2026-12-09 and 2026-12-10; `793`–`795` by (d)'s review and `796`–`798` by its decisions 5 and 6, 2026-12-11); `799` taken by `a13m` (below). `1000`–`1009` appended for (c)'s erasure arms (board migrations-7, 2026-12-16), `1000`–`1003` used by (c). `a13m` takes `799` (its pair CHECK) and `1004` (its version CHECK), from this lane's own blocks (2026-12-17). Retired numbers are kept.

## Maintainer steps (routed through the board)

Each is read-only against production, or runs on a Neon branch. Results go in the PR named, never
in git beyond the number.

**M3 as run (production, about 15:00Z on 2026-12-01):** 63 weekday rows (0 soft-deleted), 9
assignments, 279 entry sets, 173 quantities, 6 program blocks, 25 workouts, 2 household members.
Every lock estimate above is against these sizes. M3 is re-run only before (b), (f) and (l)–(m), the letters whose cost depends on the count.

| Id  | When                                                           | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1  | Before (b) and (f) merge, as close to the apply as practicable | Cut a Neon restore branch with no compute, held 7 days from the cut. Record it in two comments on the migration's PR, dates only, with no name, host or id: one when it is cut, one when it is deleted. Never in the deletion ledger or in git ([runbooks.md](../runbooks.md)). It is a recovery and comparison source. Restoring production from it is an incident decision that loses later writes                                                                                                                                                                                                                                                                                                   |
| M2  | In M1's session, before (b)                                    | In **production and the preview project**, read-only, as the role each migrator uses: `SELECT name, default_version, installed_version FROM pg_available_extensions WHERE name = 'btree_gist';` and `SELECT has_database_privilege(current_user, current_database(), 'CREATE');`. Then the binding test, **on a Neon branch, never production:** `CREATE EXTENSION IF NOT EXISTS btree_gist;` as that role. All must pass, or D1 drops (l)–(m). The test branch is recorded as M1's is: two date-only comments on the PR, `test branch cut`, then `deleted` ([runbooks.md](../runbooks.md))                                                                                                            |
| M3  | Done; re-run before (b), (f), (l)–(m)                          | `SELECT (SELECT count(*) FROM program_assignment_weekdays) AS weekday_rows, (SELECT count(*) FROM program_assignment_weekdays WHERE deleted_at IS NOT NULL) AS weekday_rows_deleted, (SELECT count(*) FROM program_assignments) AS assignments, (SELECT count(*) FROM entry_sets) AS entry_sets, (SELECT count(*) FROM entry_set_quantities) AS quantities, (SELECT count(*) FROM program_blocks) AS blocks, (SELECT count(*) FROM workouts) AS workouts, (SELECT count(*) FROM household_members) AS members;` The PRs for (b), (f) and (l)–(m) re-run it before merge and restate the counts they rely on; the others cite the 2026-12-01 run                                                        |
| M4  | Before (f) opens                                               | A positive cutover (§ (f)), not writer retirement: Vercel Skew Protection on or off, and its maximum age, which must have passed since the dated deploy; the insert-path grep lists only dated writers, production's deployment contains the dated `putOn`, and `SELECT count(*) FROM program_assignment_weekdays WHERE effective_from IS NULL AND created_at > '<that deploy>';` is 0; and `SELECT count(*) FROM program_assignment_weekdays w JOIN program_assignments a ON a.id = w.assignment_id WHERE w.effective_from IS NULL AND w.effective_to < a.active_from;` is 0 (a row the backfill would give a reversed range)                                                                         |
| M5  | Before (g) merges                                              | `SELECT count(*) FROM program_assignment_weekdays WHERE effective_from IS NULL;`, which must be 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| M6  | Before (j) and (k) merge                                       | Each origin CHECK's predicate negated, against the cutoff (j) states, counted per table: each 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| M7  | Before (l)–(m) merges                                          | `SELECT count(*) FROM program_assignment_weekdays a JOIN program_assignment_weekdays b ON a.id < b.id AND a.assignment_id = b.assignment_id AND a.weekday = b.weekday AND a.deleted_at IS NULL AND b.deleted_at IS NULL AND daterange(a.effective_from, a.effective_to, '[]') && daterange(b.effective_from, b.effective_to, '[]');`, which must be 0 (this needs no extension)                                                                                                                                                                                                                                                                                                                        |
| M8  | In M2's Neon session, before (b) opens                         | On a **separate** branch of production, never the M1 restore branch, apply (b)'s SQL as the `migrate.yml` role and time it from the first `ALTER` to the commit. Over 2 s, (b) doesn't open. The same rehearsal is repeated for (f) before it opens                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| M9  | Right after `migrate.yml` applies (b)                          | `SELECT count(*) AS total_rows, count(*) FILTER (WHERE w.effective_from IS NULL) AS missing_dates, count(*) FILTER (WHERE w.effective_from IS NOT NULL AND w.effective_from <> a.active_from) AS incorrect_dates FROM program_assignment_weekdays w JOIN program_assignments a ON a.id = w.assignment_id;`, expecting 0 and 0, counts only. **Any nonzero count is unexplained until it is reconciled,** and (b) isn't complete until then. A NULL row created before the apply means the backfill missed it; a NULL created after it is an old `putOn`, and `created_at` tells the two apart. It holds only until the dated writer deploys, so it is a check at the apply, never a standing invariant |
| M10 | After every apply                                              | The catalog read that makes a letter "seen applied" (§ The queue): the column, index or constraint the letter added, from `information_schema.columns`, `pg_indexes` or `pg_constraint`. Read-only; names and booleans only                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

**Amendment (2026-12-14, board `lane/migrations/restore-branch-record`, maintainer):** M1 no longer
records the restore branch in the deletion ledger. Each ledger entry names one deletion target, and
its reader refuses an entry without one (`packages/db/scripts/restore/ledger.ts`), so a migration's
branch there would make the next household restore refuse until the entry was removed. M1's branch
is recorded on the migration's PR in two comments, dates only, in the words
[runbooks.md](../runbooks.md) → "Cut a Neon RESTORE branch" gives: `restore branch cut <date>; to be
deleted by <date + 7 days>`, then `restore branch deleted <date>`. It is held 7 days from the cut,
not from the apply; if the merge slips past that, it is deleted and re-cut with a new pair. The
deleted comment is owed after the PR has merged, so **the next letter in the queue does not merge
while an earlier M1 cut comment is past its delete-by date with no deleted comment**. P2-02's
"recorded with its run in the ledger" below is superseded by this.

## Test plan

- **Each letter:** `pnpm --filter @mat-plan/db db:verify` locally for the proofs it writes, and
  `db:mutations --only <n>` for each patch it adds, one heavy run at a time, and only once the board allows it
  ([AGENTS.md](../../AGENTS.md) → "When to run locally"). Then `pnpm db:generate` must leave a clean
  tree, followed by Squawk on the new file. CI runs the rest.
- **(l)–(m):** the e2e job migrates `postgres:17`. Local heavy runs (`verify`, `e2e:local`,
  `db:mutations`) are asked of the board first (maintainer, 2026-12-01), and CI gates the rest.
- **No writer behaviour is tested here.** The writer queue's cases (RG ids) test it on both runners.

## Risks / rollback

| Risk                                                                                                | Mitigation                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two letters apply together, and a NOT VALID shares a transaction with its VALIDATE                  | The queue: one unapplied on `main`, each seen applied (green run plus M10's catalog read), and each merge cleared by the board                                                                                          |
| (b)'s backfill writes a wrong date, or runs long under its lock                                     | The date written is `active_from`, which is what NULL already meant (K7). The in-migration guard (1,000 rows), M8's timed rehearsal (2 s criterion) and M9's check after the apply. Rollback is phase-scoped (§ (b))    |
| (f) races an old `putOn`, or an old deployment's URL still writes NULL                              | (f) locks first and asserts no NULL before commit. M4 is a positive cutover. A write to an old URL after (f) is refused (`23514`, to Sentry), never stored wrong                                                        |
| (h)–(i) drops a key that something still targets with `ON CONFLICT` (`42P10` at runtime)            | The name grep and the `onConflict` grep, and the writer queue's cases on real Postgres                                                                                                                                  |
| (l)–(m) fails in `migrate.yml` on an overlap and blocks the queue                                   | M7 first. An overlap is the retryable case: a guarded correction fixes the rows, then the workflow is re-dispatched. An unavailable extension is the permanent case (§ The queue). An applied migration is never edited |
| The extension can't be created by a migrator's role, and the pending batch fails                    | M2 on a Neon branch with that role, in production and preview. If it fails, (l)–(m) doesn't exist                                                                                                                       |
| A migration from another queue lands between letters                                                | Only lane A writes migrations for Beta 1 (milestone). Each letter regenerates on top of `main`                                                                                                                          |
| Lock waits on a table a live read or logging uses                                                   | Deploy windows; `lock_timeout` of 2 s for (a), (e), (f), (h)–(i), (j), (l)–(m) and `a13m`, 5 s elsewhere, so a blocked DDL fails fast rather than queueing writes behind it                                             |
| The build from a merge serves before its migration applies (`42703` on every insert into the table) | Windows for (a), (b) and (e); M10 confirms the apply; if it fails, roll Vercel back and re-dispatch (§ The queue)                                                                                                       |
| (a) or (j) deadlocks against a writer                                                               | Both lock `entry_sets` before `entry_set_quantities` ((a) takes `entries` first), the writers' order, stated in each header                                                                                             |

**Rollback:** every expand letter, (a)–(e), is undone by omission, because no deployed code
needs to stop reading it. The contract letters are undone by a forward migration: (f)/(g) and (j)/(k)
drop their CHECK, and (l)–(m) drops its constraint. **(h)–(i) is one-way after the first add-back:**
once a weekday holds two periods, the old key forbids exactly the rows Change days writes, so
re-creating it would fail. Recovery is fix-forward only.
(b)'s rollback is phase-scoped (§ (b)).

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
   PR?~~ **Answered (board, 2026-12-01): yes. Then superseded the same day:** the architecture lens
   moved (d)'s runbook row into (c), so (d) edits no runbook and waits for nothing of lane O's. The
   chart's (d) bar needs no `o5m`.
2. ~~**For the panel:** (b)'s guard bound and M8's criterion; a `starter_slug` member CHECK?~~
   **Answered (sequencing thread, 2026-12-01):** 1,000 rows and 2 s are right at 63 rows. `starter_slug`
   gets a member CHECK from a shared const, in (e) itself.

## Review-response log (adversarial panel)

> Panel cost: recorded by the Beta 1 sequencing thread, which ran the lenses. Models: high-stakes
> schema and migrations · correctness (with `ID-1`), db-safety, scope, architecture: fable.

### Fable panel (round 1, at `23d761a3`)

> Four lenses, each REVISE, none with a P0. The sequencing thread ruled where they disagreed (marked
> "ruling"), and every row was checked against the code before its verdict. Where ChatGPT's (b)
> review already covered a finding, the row says so.

| #   | Lens                            | Finding (short)                                                                              | Verdict               | Resolution                                                                                                                                                                                                   |
| --- | ------------------------------- | -------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1  | Scope vs correctness, db-safety | Drop the backfill proof, or bind it to the `.sql`                                            | **bind it** (ruling)  | Already bound (ChatGPT P1-04). Now read by slug (`single-values.ts:419-429`), and (f)'s copy has its own proof against real NULL rows, plus mutation `784`                                                   |
| F2  | Scope vs db-safety, correctness | Drop (b)'s deploy window                                                                     | **rejected** (ruling) | Windows kept and widened: the `42703` window for (a), (b), (e) (Drizzle names every column, verified at `dialect.js:359`); windows and `lock_timeout = '2s'` for (f), (h)–(i), (j), (l)–(m)                  |
| F3  | Db-safety                       | No recovery if an apply fails after its build serves                                         | **accepted**          | The Vercel rollback and re-dispatch procedure in § The queue; its runbook entry lands with (c)                                                                                                               |
| F4  | Scope                           | (h) and (i) as one letter                                                                    | **accepted** (ruling) | One PR. It also removes the P2 that (h)'s duplicate-refused proof passed only because of the old key. The spec amendment is the sequencing thread's                                                          |
| F5  | Scope                           | (l) and (m) as one letter                                                                    | **accepted** (ruling) | One PR. An EXCLUDE has no `NOT VALID`, so the split bought nothing                                                                                                                                           |
| F6  | Db-safety                       | (a) and (j) can deadlock against the writers                                                 | **accepted**          | Both `LOCK TABLE entry_sets, entry_set_quantities` first, the writers' order, stated in each header                                                                                                          |
| F7  | Db-safety                       | `smallint`; inline Squawk reasons; (m)'s EXCLUDE has no ignore                               | **accepted**          | `integer`; every reason on the line above its ignore; (l)–(m) carries a justified ignore                                                                                                                     |
| F8  | Db-safety                       | (f) upgrades its lock, and has an insert gap before the CHECK                                | **accepted**          | `LOCK`, then `ADD CONSTRAINT … NOT VALID`, then the guard, the `UPDATE` and the assertion                                                                                                                    |
| F9  | Correctness                     | A NULL-start row closed before its assignment starts would fail (f)'s range CHECK            | **accepted**          | M4 counts them, and must be 0                                                                                                                                                                                |
| F10 | Correctness                     | (i) is one-way after the first add-back                                                      | **accepted**          | Said in (h)–(i), § Risks and § Rollback (with ChatGPT P1-05)                                                                                                                                                 |
| F11 | Correctness                     | (j)'s cutoff, M6's timing, the boundary                                                      | **accepted**          | M6 before (j) and (k); the cutoff carries `+00`; the proof pins `created_at` either side of it; mutation `787` for the quantity CHECK                                                                        |
| F12 | Correctness                     | (d)'s email CHECK lets `''`, a trailing tab and an inner space through; one proof can't fail | **accepted**          | `email = lower(email) AND email ~ '^\S+@\S+$'`, one bad row per arm, mutation `780`; the "used row shares a slot" proof dropped                                                                              |
| F13 | Correctness, db-safety          | Proofs that can't go red                                                                     | **accepted**          | A bad row per arm of each two-armed CHECK; every `.expect` names a behavioural proof; `773` regenerated in (g); mutations for (g) `785`, (h)–(i) `786`, (k) `788`; both client-id keys proved (`781`, `782`) |
| F14 | Correctness                     | The workout may belong to another block                                                      | **accepted**          | Added to the writer queue's proofs in (c)                                                                                                                                                                    |
| F15 | Db-safety                       | The old-key grep misses a column-target `onConflict`                                         | **accepted**          | A second grep, `onConflict` near `programAssignmentWeekdays`, ignoring mutation patches' context lines                                                                                                       |
| F16 | Db-safety                       | "Seen applied" was the run's SHA only                                                        | **accepted**          | Plus M10's catalog read (`runbooks.md`, "migrate is wedged" step 4)                                                                                                                                          |
| F17 | Db-safety                       | M2 misses the preview project, and `rolsuper` is the wrong read                              | **accepted**          | Five environments; `has_database_privilege(…, 'CREATE')`; the branch `CREATE EXTENSION` is the binding test                                                                                                  |
| F18 | Scope                           | M3 re-run on every letter                                                                    | **accepted**          | Only before (b), (f) and (l)–(m)                                                                                                                                                                             |
| F19 | Db-safety                       | (f) as `--custom` leaves the drift guard red                                                 | **accepted**          | Generated normally, then hand-ordered                                                                                                                                                                        |
| F20 | Correctness (`ID-1`)            | `moved_by`'s `SET NULL` has no guard kind                                                    | **accepted**          | Pre-flight `j` beside `e`, `f`, `g` (`graph.ts:236-259`; `h` is taken, `preflight.ts:40`), so erasing a household never nulls another's rows; answered in the `ID-1` table                                   |
| F21 | Scope                           | Open question 2                                                                              | **answered** (ruling) | 1,000 rows and 2 s stand; `starter_slug` gets a member CHECK from `STARTER_SLUGS`, mutation `783`                                                                                                            |
| A1  | Architecture                    | (d) needn't wait on lane O's runbook PR                                                      | **accepted**          | `admissions`'s runbook row moves to (c). A hand delete without it fails closed (`23503`). Household setup no longer waits for a document                                                                     |
| A2  | Architecture                    | `PRIV-3` 2b, 3 and 3b edit this queue's files and its guide                                  | **accepted**          | "Waits for" rows: all three before (c), sequenced by the board with lane O                                                                                                                                   |
| A3  | Architecture                    | A Risks row for the `42703` window                                                           | **accepted**          | Added                                                                                                                                                                                                        |
| A4  | Architecture                    | (j) needs every set-insert site stamped                                                      | **accepted**          | A "waits for" row naming the ten sites and their owners                                                                                                                                                      |
| A5  | Architecture                    | (a) edits `owed.test.ts`, which is the contract owner's seam                                 | **accepted**          | Stated plainly; (a) takes the seam's slot through the board and owes `program-contract.md`                                                                                                                   |
| A6  | Architecture                    | The PGlite bootstrap is the contract owner's (chunk 0 PR 6)                                  | **accepted**          | (l)–(m) waits for the bootstrap to load the contrib, and edits no harness                                                                                                                                    |
| A7  | Architecture                    | ADR 0010 §5 for the two new tables                                                           | **accepted**          | "§5 does not apply" stated in (c) and (d); the ADR text is the sequencing thread's                                                                                                                           |
| A8  | Architecture                    | A move's stamp is `change_id`, not `client_id` (spec § Change ids)                           | **accepted**          | Column and key renamed                                                                                                                                                                                       |
| A9  | Architecture                    | Where `no_copy` and `used_client_id` are inventoried                                         | **accepted**          | With the origins, and with admissions (§ The queue)                                                                                                                                                          |
| A10 | Architecture                    | The never-copy proofs (spec § Chunks) have no owner                                          | **accepted**          | The writer queue's; this queue proves only the column                                                                                                                                                        |
| A11 | Architecture                    | If the logged-set weight field is G1b, (j) and chunk 7 wait on each other                    | **accepted**          | It is G1b (L9). (j) waits for G1a's writers only, and the CHECK then guards the G1b writer from its first commit                                                                                             |
| A12 | Architecture                    | 760–779 wasn't in chunk 0 PR 10's list                                                       | **noted**             | The board confirmed 760–799 for lane A (2026-12-01); PR 10 encodes it                                                                                                                                        |
| —   | ChatGPT P2-04, correctness      | `22000` vs `23514`                                                                           | **accepted**          | `23514` is right; the sequencing thread's spec PR carries the erratum                                                                                                                                        |

### Second opinion on (b) (ChatGPT, via the board, at `23d761a3`)

> Verdict: REVISE, 0 P0, 5 P1, 4 P2. It was read before M3's count was in. It endorsed the single
> `UPDATE`, including soft-deleted rows, and the expand–contract order. Every finding was checked
> against the code before its verdict.

| #     | Finding (short)                                                                                               | Verdict      | Resolution                                                                                                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-01 | `ACCESS EXCLUSIVE` is held until commit, through the `UPDATE`; "nothing contends" was wrong (`putOn` inserts) | **accepted** | (b)'s Locks bullet rewritten: held to commit, who waits, what the timeouts do and don't bound. M8 times it; over 2 s, (b) doesn't open                                          |
| P1-02 | M3 is an observation, not a bound; in-transaction batches don't batch                                         | **accepted** | A `DO` guard inside the migration, after the lock, at 1,000 rows (63 today). Same-transaction batching removed; a trip goes back to the board                                   |
| P1-03 | (f) races an old `putOn` between the `UPDATE` and `NOT VALID`; M4 proves only an absence                      | **accepted** | (f) takes the lock first, re-uses (b)'s guard and asserts no NULL before commit. M4 becomes a positive cutover. A write to an old deployment URL is refused, never stored wrong |
| P1-04 | The proof ran a TS constant, not the committed SQL                                                            | **accepted** | The proof extracts the marked block from (b)'s `.sql`, asserts it occurs once, and runs the eight-row matrix. `766` patches the migration file. `778` and `779` were added      |
| P1-05 | `SET NULL` is not a rollback after the dated writer; "(i) re-creates the old key" is backwards                | **accepted** | Phase-scoped rollback table in (b). (i) is marked as having no rollback once a weekday holds two periods                                                                        |
| P2-01 | The validation scan runs under the exclusive lock                                                             | **accepted** | Stated in the Squawk reason; M8's time includes it. No extra migration                                                                                                          |
| P2-02 | Tie M1 to the apply; rehearse on a separate branch; restoring loses writes                                    | **accepted** | M1 is cut close to the apply and recorded with its run in the ledger. M8 runs on a separate branch                                                                              |
| P2-03 | "7 × assignments" is not a database invariant                                                                 | **accepted** | Reworded as an expectation; the guard is the bound                                                                                                                              |
| P2-04 | `22000` in the spec vs `23514`                                                                                | **accepted** | The proof pins `23514` and the constraint name. The erratum is reported to the contract owner, who owns the spec                                                                |
| §7    | A post-apply check, counts only                                                                               | **accepted** | M9, explicitly a check at the apply, never a standing invariant                                                                                                                 |

### Re-check (Fable, one pass, at `cdb2514f`)

> Nine of twelve checks landed and three were partial. No lock or ordering regression in the
> reworked (a), (b), (f) and (j). Fixed at the next head, with no re-panel (the sequencing thread).

| #   | Finding                                                                                      | Verdict      | Resolution                                                                                              |
| --- | -------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------- |
| R1  | P1: pre-flight letter `h` is taken (`preflight.ts:40`, an aborting check)                    | **accepted** | The moves' guard is `i`, and (c) names every place it touches                                           |
| R2  | The PR count is stated nowhere; the changelog says "each migration as its own PR" and "four" | **accepted** | "10 PRs, or 11 with the EXCLUDE" in § The queue; the fragment says merged letters and five environments |
| R3  | M4's row lacks the NULL-start-closed-early count                                             | **accepted** | Added to the row the maintainer runs                                                                    |
| R4  | M3's row still said every PR re-runs it                                                      | **accepted** | Only (b), (f) and (l)–(m)                                                                               |
| R5  | `766`, `778` and `784` also break the byte-equality check, which could go red first          | **accepted** | The equality assertion runs after the behavioural proofs                                                |
| R6  | `adding-exclusion-constraint` is an unverified Squawk rule name                              | **accepted** | Marked unverified; (l)–(m) confirms it against CI's Squawk output                                       |

### Final pre-merge read (ChatGPT, the board's independent review, at `b43a1afd`)

> DO NOT MERGE: 0 P0, 5 P1, 6 P2. All of them are amendments to the text, with no new panel. It found
> (b)'s earlier P1-02, P1-04 and P1-05 resolved, and P1-01 and P1-03 partial (rows F-1 and F-3
> below). It found no claim that relies on the unwired Neon-branch gate. Checked line by line, one
> Opus pass.

| #    | Finding (short)                                                           | Verdict                                                        | Resolution                                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-1  | M4 shows a cutover, not writer retirement; old deployments stay reachable | **accepted; decided** (maintainer, 2026-12-01; spec § Delta 5) | Renamed a cutover. M4 adds Skew Protection and its maximum age, plus whether an old URL can authenticate (unverified). The remaining refused write is accepted as an operational exception: `23514`, and a reload recovers |
| F-2  | The `42703` window contradicts AGENTS.md's deploy order                   | **accepted; decided** (maintainer, 2026-12-01; spec § Delta 5) | The manual promotion gate: auto-promotion off before the merge, promoted after the confirmed apply, in each of (a), (b) and (e)'s merge checklist as a board prompt                                                        |
| F-3  | The merged letters contradict the still-merged spec                       | **accepted**                                                   | The grouping holds only once the Delta 5 spec PR merges, before (h)–(i) or (l)–(m) opens. Until then they ship as four PRs                                                                                                 |
| F-4  | The serial gate covers production, not preview                            | **accepted**                                                   | "Seen applied" also needs `migrate-preview.yml` green on the SHA                                                                                                                                                           |
| F-5  | A permanently failing migration can't be fixed forward                    | **accepted**                                                   | Retryable and permanent failures told apart. A permanent failure freezes the queue for a board- and maintainer-approved recovery PR                                                                                        |
| F-6  | M8's 2 s is not an enforced bound                                         | **accepted**                                                   | Called a rehearsal criterion. M8 is re-run if M3 grows by more than half or the SQL changes                                                                                                                                |
| F-7  | M9 assumes away the failure it checks for, and double-counts NULLs        | **accepted**                                                   | Nonzero counts are unexplained until reconciled; `incorrect_dates` counts non-NULL rows only                                                                                                                               |
| F-8  | (e) repeats the lock-lifetime error                                       | **accepted**                                                   | `ACCESS EXCLUSIVE` held through the index build to commit, in the SQL comment and the Locks bullet                                                                                                                         |
| F-9  | (a) puts `no_copy` in the non-personal list, against A9                   | **accepted**                                                   | (a) now matches A9                                                                                                                                                                                                         |
| F-10 | D1's prerequisite is circular: the CI probe can't precede the PR          | **accepted**                                                   | (l)–(m)'s row splits what is needed to open from what is needed to merge. Embedded Postgres "ships the files" until an `e2e:local` run exercises them                                                                      |
| F-11 | The `.expect` rule forbids the structural proofs (g) and (k) need         | **accepted**                                                   | A structural assertion is allowed where the property is catalog state or parity; a definition-text expectation still isn't                                                                                                 |

### `ID-1`'s six keep-open items

| #   | Item                                                 | Verdict                                                                                                                                                                                                                                                                                                                       |
| --- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile            | Holds: `admissions` matches a login's verified email, and ties no profile to a login. `moved_by` is a membership, not a profile                                                                                                                                                                                               |
| 2   | Every access decision via `getHouseholdScope()`      | Holds: no DAL here. Finding an admission sets no scope (K13); the writer queue's `ALLOWED_UNSCOPED` entry names that                                                                                                                                                                                                          |
| 3   | Two memberships is a Beta 0 invariant, not the model | Holds: nothing new relies on one household per person. A join admission is left representable (D4)                                                                                                                                                                                                                            |
| 4   | Nothing pins an athlete to a household               | Holds: `workout_moves` has no `household_id` (D3), and no key is built on `(household_id, profile)`. The starter key is on `program_blocks`. Once a profile can change household, a move in household B may name a member of household A; erasing A then hits pre-flight `j` instead of silently nulling B's `moved_by` (F20) |
| 5   | No age-based permission logic                        | Holds: no `kind` or birthdate is read                                                                                                                                                                                                                                                                                         |
| 6   | Household roles stay a shared const plus a CHECK     | Holds: no role is added                                                                                                                                                                                                                                                                                                       |
