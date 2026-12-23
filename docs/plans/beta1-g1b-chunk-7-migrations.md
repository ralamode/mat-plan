# Beta 1 G1b, chunk 7 — the G1b migrations, one at a time

> Backlog: [plan.md](../plan.md) row [`BETA1-G1`](../plan.md#beta1-g1). Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md) § Chunks (chunk 7's
> five letters), K1–K3, K8, K10, C1–C3, L1, L2, L8, L17, assumption A1, and § What blocks the freeze
> (the `basis` row). Branch for this plan: `docs/beta1-g1b-chunk-7-plan`. Each letter is then its own
> PR, on its own branch `db/beta1-g1b-7<letter>-<slug>`. Builder: lane A, the migration queue, under
> the contract owner ([beta-1.md → Every builder](../milestones/beta-1.md#every-builder-its-files-and-its-guides)).
> Mutations: a block the board assigns (asked with this plan; chunk 1's `772`–`777` and `783`–`788`
> stay reserved for its own letters). No fixture ordinals and no test athletes: these letters write
> no rows.

## Where this sits

- **Pillar:** the write path's schema, as for chunk 1: `packages/db/src/schema.ts`,
  `packages/db/migrations/`, `packages/db/scripts/verify/schema.ts`, the seed.
- **Milestone:** [Beta 1](../milestones/beta-1.md), gate 1, second half (G1b). This plan fills the
  Gantt's "Chunk 7 - G1b migrations" bar, and sizes the "G1b shapes and fixtures" bar the milestone
  asks it to (§ The shapes bar, below).
- **This plan:** every G1b migration, one letter per PR, in the queue's order, each with what it
  waits for, its SQL, locks, proofs and rollback, so building it is mechanical.
- **Before it:** the last G1a letter of [chunk 1](./beta1-g1-chunk-1-migrations.md) seen applied. The
  queue never holds two unapplied migrations, so chunk 7 cannot start earlier.
- **After it:** chunk 8 (the catalog's load-class map and the retype) and chunk 9 (the weight screens
  and their writers). Chunk 8 needs (a) and (c); chunk 9 needs all five.
- _Roadmap alignment (2026-12-23): advances `BETA1-G1` chunks 7 and 8, delivers `V1-32`'s schema
  half and the structured added load `GAP-3` PR 4b deferred, and lays the slots `V1-8a` and
  `TIMER-1` later log into; gates chunk 9; keeps `ID-1`'s six items open (no new household-keyed
  athlete data; the weigh-in mode is a household display setting, never part of a row key or gated
  by athlete kind or age); respects `CAT-3`/`CAT-5`'s set-once type outside the dated retype, and
  `CAT-4`'s later field corrections. Checked against the private roadmap: a later catalog correction
  to a movement's load basis must not change logged history or exports, so the per-row basis stamp
  beside `kind` is settled before migration (b) (D1)._

## Goal

Give G1b's weight work the columns, slots and constraints it writes, before any writer or screen
uses them, and without changing what a G1a reader sees. Every letter is expand-only. Nothing in
this chunk writes a value into a new column; chunk 9's writers do.

## Decisions

**D1 — `basis` is stamped on each quantity row, beside `kind`.** _(The spec leaves this open until
(b): § What blocks the freeze, :862; :1327.)_ A nullable `basis` text column (`total`, `each_hand`,
`each_side`) goes on `entry_set_quantities` and `prescription_quantities` in (b), in the same
`ALTER` as `kind`.

- **Who sets it:** the server, never the request (ADR 0010 §5 rule 1: no origin taken from the
  client). On the built-in weight column it is copied from `movements.load_basis` at write time; on
  `added` it is `total` (spec D2, :1806: "ankle + wrist as one total"). `kind` is the person's label,
  from the request.
- **NULL means "not stated"**, on every row written before chunk 9's writers and on any non-mass
  quantity. A reader never guesses a basis for a NULL row from today's movement.
- **Why stamp:** chunk 8's reviewed map will hold errors, and `CAT-4` corrects catalog fields later.
  If basis lives only on the movement, correcting a dumbbell row from `total` to `each_hand` silently
  halves or doubles every weight already logged against it, in the day page, in progress and in the
  export. A stamp keeps what the person meant when they logged it. It costs nothing in (b)'s
  `ALTER`, which already scans both tables for `kind`. Added later, it has no reliable backfill: the
  movement's basis at the time of each old row is not recorded anywhere.
- **Alternative rejected:** basis on the movement only, with "a basis change is a new movement"
  (as C3 has it for a type). That holds only if every correction goes through the dated exception,
  and `CAT-4`'s corrections are exactly the edits that would not.
- **The maintainer decides** before (b) opens: it is a data-model call on logged history. It is in
  this PR's `## Needs a decision`. If the answer is "movement only", (b) drops the `basis` column and
  its two CHECKs, and nothing else in this plan moves.

**D2 — (a) stores the two new types; a named offered list keeps them out of the picker until chunk 9.**
`TRACKING_TYPES` is enumerated by the "+ New item" type select
(`apps/web/components/program-builder/item-picker/item-picker.tsx:410`) and validated by
`newItemSchema` through `trackingTypeSchema` (`packages/shared/src/program/program-shapes.ts:85`).
Widening it in (a) would offer `weight_distance` and `weight_time` at once, before any screen can log
them. So (a) adds `OFFERED_TRACKING_TYPES` (the seven of today) beside `TRACKING_TYPES` in
`packages/shared/src/movements.ts`, and both consumers switch to it. Chunk 9's K10 PR deletes it.
_Alternative rejected:_ keep `TRACKING_TYPES` at seven and widen only the CHECK. The CHECK's parity
proof (`verify/schema.ts:206`) pins it to the const both ways, and a second "stored" list beside it
is the drift that proof exists to prevent.

**D3 — `kind` and `basis` may be non-NULL only on a mass quantity.** `dimension` is a column of both
quantity tables (`schema.ts:791`, `:1747`), so each table gets, per column, a member CHECK and a
dimension CHECK (`kind IS NULL OR dimension = 'mass'`). Two CHECKs, not one combined predicate, so
`assertCheckCoversConst` reads the member list alone.

**D4 — The weigh-in mode is a household column:** `households.weigh_ins_mode text NOT NULL DEFAULT
'simple'` with a member CHECK from `WEIGH_INS_MODES` (K8). A constant default on PG 11+ is
metadata-only, so no rewrite. It is a display setting (Simple shows one weigh-in a day, Detailed the
four contexts), never an access rule, and never read with athlete kind or age (`ID-1` item 5).
Whether it is a §1a personal column is the privacy lens's ruling (§ Privacy, below).

**D5 — The weigh-in context CHECK is scoped to bodyweight rows.** `entries.context` is a general
qualifier (`schema.ts:570`: "warmup/working/amrap"), so the CHECK is `metric_key IS DISTINCT FROM
'bodyweight' OR context IS NULL OR context IN ('morning','pre-practice','post-practice','bedtime')`,
literals in SQL (a const renders as `$1` in DDL; `schema.ts:653`). The unique index on
`coalesce(context, 'morning')` (`schema.ts:657`) is unchanged: a new context is a new slot of it.

**D6 — Each constant lands in the letter whose CHECK pins it**, never earlier, so the parity proof
and the const always change together: `TRACKING_TYPES` and `OFFERED_TRACKING_TYPES` in (a);
`QUANTITY_SLOT_CODES`' `load` and `added`, `WEIGHT_KINDS` and `LOAD_BASES` in (b); `LOAD_CLASSES` in
(c); `BODYWEIGHT_CONTEXTS`' three and `WEIGH_INS_MODES` in (d). K8's thresholds (`FAR_WEIGHT` and the
rest) pin no column, so they belong to the shapes bar.

**D7 — K2's "at most two mass values per set" is chunk 9's writer proof, not a schema letter.** The
unique index is per slot (`schema.ts:825`), so the cap is the app's (K2 says so); its `db:verify`
assertion needs the writer that could break it.

## The shapes bar (sized here, built by the contract owner)

The milestone (:1124–1128) asks this plan to size the step that hands lanes L and P their G1b
fixtures. **About two PRs, the contract owner's, after (b) is seen applied and before chunk 9's
first screen:**

1. `builtInWeightSlot` in `TRACKING_TYPE_FIELDS` (K2: `primary` for `weight_reps`,
   `weight_distance`, `distance`, `reps`; `load` for `weight_time`, `time_sets`, `duration`, `count`;
   none for `check`), `DayItem`'s weight-column fields (`kind`, `basis`), and K8's thresholds.
2. K10's new-item shape and its frozen map (:1199–1210), and the fixtures lanes L and P build on.

Neither is a migration, so neither is in the queue; (c) does not wait for them.

## The queue

**Order:** (a), (b), (c), (d), (e), after chunk 1's last letter. Each rule of chunk 1's
[§ The queue](./beta1-g1-chunk-1-migrations.md#the-queue) applies unchanged and is not restated:
one unapplied migration on `main`; "seen applied" is `migrate.yml` **and** `migrate-preview.yml`
green on a SHA containing the commit, plus M10's catalog read; a failed apply is an incident; the
board and the maintainer's double-check clear every merge; draft first, through `ship-pr`, with a
changelog fragment and the Gantt bar marked `active`; Fable lenses on the schema; `SET lock_timeout`
and `SET statement_timeout = '60s'`, each followed by a breakpoint; Squawk's output in the PR;
`-- squawk-ignore` directly above its statement with the reason above that; each mutation's
`.expect` names the property it breaks, never a definition string.

**Deploy windows and the promotion gate.** (b), (c) and (d) add a column to an existing table, so the
build from the merge fails that table's inserts with `42703` until `migrate.yml` has applied (drizzle
names every column in `schema.ts`, chunk 1 § The queue). Each carries chunk 1's promotion gate
(maintainer, 2026-12-01) in its merge checklist, and merges outside logging hours:

| Letter | Inserts that fail in the window                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------ |
| (b)    | every ✓ that writes a quantity, and every builder save that writes a prescribed quantity               |
| (c)    | every new household item (`findOrCreateTypedMovement`); the seed runs after the migrate, so it doesn't |
| (d)    | every household created (the setup action, once #1161 is live)                                         |

(a) and (e) add no column, and need no gate. (a) merges outside logging hours because it locks
`movements`, which every day page reads.

**What waits for what:**

| Letter | Waits for                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------- |
| (a)    | Chunk 1's last letter seen applied; the board's seam slots for (a)'s outside-the-queue edits (§ (a))          |
| (b)    | (a) seen applied; D1 answered; M11 (A1's count) read and, if nonzero, mapped in (b)'s own PR first; M13 sizes |
| (c)    | (b) seen applied                                                                                              |
| (d)    | (c) seen applied; M12 is zero                                                                                 |
| (e)    | (d) seen applied; M12 is zero again, read just before merge                                                   |

(a) before chunk 8's retype; (b) before any weight column is written; (c) before "+ New item" writes
a class (the spec's order line, :2194). (d) and (e) gate only chunk 9's weigh-in screens.

## The letters

Names are what `drizzle-kit generate --name` gets; numbers are assigned at generation, on top of the
newest migration on `main`.

### (a) `beta1_g1b_7a_tracking_types` — the types CHECK, widened (K1)

```sql
-- One ACCESS EXCLUSIVE lock on movements, held to commit. The new CHECK is strictly weaker than the
-- old (two members added, none removed), so every existing row already satisfies it.
LOCK TABLE movements IN ACCESS EXCLUSIVE MODE;
ALTER TABLE movements DROP CONSTRAINT movements_tracking_type_check;
-- The validating scan runs under the lock above, over a few hundred rows (M13); a NOT VALID +
-- VALIDATE pair would buy nothing for a constraint no row can fail.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE movements ADD CONSTRAINT movements_tracking_type_check CHECK (tracking_type IN
  ('check','count','reps','weight_reps','duration','time_sets','distance','weight_distance','weight_time'));
```

- **Precedent:** `0032_cat3_a1_catalog_tables.sql:59-67`, the same drop-and-re-add under one lock
  with the same ignore and reason. Lock timeout `'2s'`: the day page reads `movements`.
- **No `42703` window, no gate:** no column changes. The build may serve before the apply, because
  D2 keeps the new types unoffered, so nothing writes one.
- **Schema:** the literal list in `schema.ts:1076` gains the two members.
- **Proofs (`verify/schema.ts`):** the existing `assertCheckCoversConst('movements_tracking_type_check',
TRACKING_TYPES)` (:206) now covers nine, both ways; an insert of each new type is accepted; the
  existing per-type loops (`verify/schema.ts:2024`, `verify/day.ts:257`) then cover them too.
- **Mutations:** one drops `weight_time` from the CHECK (parity goes red); one keeps the old seven in
  `schema.ts` (the drift guard and parity go red).
- **Outside the queue's files, each a seam request through the board** (as chunk 1 (a) did for
  `owed.test.ts`). A `Record<TrackingType, …>` or an exhaustive switch fails to compile without its
  two new entries, found by `git grep` at `da7a9377`:

  | File                                                                  | Owner          | Entry (a) adds                                                                                                                                   |
  | --------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `packages/shared/src/movements.ts:45`, `:73`                          | contract owner | the two members; their labels; `OFFERED_TRACKING_TYPES` (D2)                                                                                     |
  | `packages/shared/src/program/pieces.ts:289`                           | contract owner | `weight_distance` = `distance`'s entry; `weight_time` = `time_sets`'s (K2: the measure stays where it is; the weight's slot is the shapes bar's) |
  | `packages/shared/src/program/program-shapes.ts:85`                    | contract owner | `newItemSchema` takes `OFFERED_TRACKING_TYPES`                                                                                                   |
  | `packages/shared/src/program/fixtures/build.ts:81`                    | contract owner | `PROTO_FIELD`: `dist` and `sec`                                                                                                                  |
  | `apps/web/components/program-builder/item-picker/item-picker.tsx:410` | lane P         | the select maps `OFFERED_TRACKING_TYPES`                                                                                                         |
  | `apps/web/components/program-builder/builder-text.ts:494`             | lane P         | two examples, copy the UX lens reads with chunk 9 (unseen until then)                                                                            |
  | `apps/web/components/day/extra-values.ts:33`                          | lane L         | two cases, `distance`'s and `time_sets`'s answers                                                                                                |

  If `pnpm typecheck` names another, (a) lists it in its PR and asks the board before editing it.
  Each owner's guide (`program-contract.md`, `program-builder.md`, `day-page.md`) is touched only if
  `guides:check` asks.

### (b) `beta1_g1b_7b_weight_kind_basis` — `load` and `added` slots, `kind` and `basis` (K2, D1, D3)

```sql
-- Lock order: prescription_quantities, then entry_set_quantities. The ✓ reads the prescription's
-- quantities before it writes the set's (the builder cites the line in the writer at build time),
-- so this order cannot deadlock against a ✓ in flight.
LOCK TABLE prescription_quantities, entry_set_quantities IN ACCESS EXCLUSIVE MODE;
ALTER TABLE prescription_quantities
  ADD COLUMN kind text,
  ADD COLUMN basis text,
  ADD CONSTRAINT prescription_quantities_kind_check
    CHECK (kind IN ('held','pack','vest','ankle','wrist','ankle_wrist')),
  ADD CONSTRAINT prescription_quantities_kind_mass_check CHECK (kind IS NULL OR dimension = 'mass'),
  ADD CONSTRAINT prescription_quantities_basis_check CHECK (basis IN ('total','each_hand','each_side')),
  ADD CONSTRAINT prescription_quantities_basis_mass_check CHECK (basis IS NULL OR dimension = 'mass');
-- …and the same four on entry_set_quantities.
```

- **Nullable, no default.** Every existing row, and every insert from G1a's writers, stores NULL,
  which passes each CHECK. Each CHECK scans a column that is NULL on every row (M13's sizes), under the
  lock, so no NOT VALID step is needed (Squawk may still ask; the ignore and its reason as in (a)).
- **The slots need no DDL.** `load` and `added` are appended to `QUANTITY_SLOT_CODES`
  (`packages/shared/src/quantity-slots.ts:26`), at the end (array order ranks fields, `workout.ts:103`),
  with `mass` only in `QUANTITY_SLOT_DIMENSIONS_BY_CODE` (:55) and labels in `QUANTITY_SLOT_LABELS`
  (:35). The seed inserts the two `quantity_slots` rows `ON CONFLICT DO NOTHING` (`seed.ts:349`), on
  the same push, after the migrate. `MAX_QUANTITIES` (`pieces.ts:202`) follows the array, five to
  seven.
- **Inert until chunk 9:** both writers' pairing checks refuse a slot that is not the type's
  (`writers/program/save-workout.ts:59`, `writers/day/row-steps.ts:98`), so no request can store
  `load`, `added`, `kind` or `basis` yet.
- **A1 (M11) first.** No app writer writes `vest`, `ankle` or `wrist` (only `verify.ts` fixtures do),
  so the count is expected to be 0. If it isn't, (b)'s PR maps those rows (a guarded correction, its
  own PR, before (b) merges) so no set later shows two `added` values.
- **Lock timeout `'2s'`:** both tables are on the ✓ and the builder save. Promotion gate.
- **Schema:** the two columns on both tables, each CHECK's literals mirroring `WEIGHT_KINDS` and
  `LOAD_BASES` (new, `packages/shared/src/quantity-slots.ts`, with zod enums and types).
- **Proofs:** `columnsOf` for the four columns; `assertCheckCoversConst` for the four member CHECKs
  against their consts; `expectRejectedBy` for an unknown kind, an unknown basis, and a `kind` and a
  `basis` on a `length` quantity, on each table; an insert that omits both stores NULL; the two new
  `quantity_slots` rows exist with `mass` only.
- **Mutations:** one drops a member from `entry_set_quantities_kind_check` (parity red); one drops
  `prescription_quantities_basis_mass_check` (a basis on a length is accepted); one gives `added` a
  `length` dimension in the const (the seed's slot rows and the slot proof go red).

### (c) `beta1_g1b_7c_load_class_basis` — `movements.load_class` and `movements.load_basis` (K3)

```sql
LOCK TABLE movements IN ACCESS EXCLUSIVE MODE;
ALTER TABLE movements
  ADD COLUMN load_class text,
  ADD COLUMN load_basis text,
  ADD CONSTRAINT movements_load_class_check CHECK (load_class IN ('loaded_strength','often_loaded',
    'loaded_carry','loaded_time','calisthenics','static_hold','conditioning','mobility_skill')),
  ADD CONSTRAINT movements_load_basis_check CHECK (load_basis IN ('total','each_hand','each_side'));
```

- **Nullable, and stays so in G1b.** Chunk 8's reviewed map fills the catalog (C1's test fails a
  catalog slug with none); a household item made before chunk 9's K10 has none, and its reader treats
  NULL as "no built-in column" (L1), which is chunk 9's to prove. A later NOT NULL is not planned.
- **Bodyweight-allowed stays derived** (K3), so no column for it.
- **Set once, like a type** (spec :1327). The append-only check that enforces it on the catalog is
  chunk 8's (C3), not this letter's.
- **Lock timeout `'2s'`; promotion gate** (`42703` on `findOrCreateTypedMovement` in the window).
- **Schema / consts:** `LOAD_CLASSES` (new, `packages/shared/src/movements.ts`); the basis CHECK reuses
  `LOAD_BASES` from (b).
- **Proofs:** `columnsOf`; both CHECKs' parity; an unknown class and basis refused; an insert that
  omits both stores NULL.
- **Mutations:** one drops a member from `movements_load_class_check`; one adds a `DEFAULT` in
  `schema.ts` (only the insert-omits proof sees it).

### (d) `beta1_g1b_7d_weigh_in_contexts` — the context CHECK, NOT VALID, and the household mode (K8)

```sql
-- Lock order: households, then entries (a weigh-in's writer reads its household scope first).
LOCK TABLE households, entries IN ACCESS EXCLUSIVE MODE;
ALTER TABLE households ADD COLUMN weigh_ins_mode text NOT NULL DEFAULT 'simple'
  CONSTRAINT households_weigh_ins_mode_check CHECK (weigh_ins_mode IN ('simple','detailed'));
ALTER TABLE entries ADD CONSTRAINT entries_bodyweight_context_check CHECK (
  metric_key IS DISTINCT FROM 'bodyweight' OR context IS NULL
  OR context IN ('morning','pre-practice','post-practice','bedtime')) NOT VALID;
```

- **`NOT VALID` on `entries`**, the spec's split (:2194), so the lock is held for no scan of the
  table logging writes most. New rows are checked from the commit. (e) validates.
- **The constant default** on `households` is metadata-only (PG 11+), and the CHECK it carries scans a
  handful of rows.
- **Consts:** `BODYWEIGHT_CONTEXTS` (`packages/shared/src/bodyweight.ts:27`) gains `pre-practice`,
  `post-practice` and `bedtime`, V1-32's spelling, which the CSV's `context` column already writes.
  Only its own test reads it today, so the widening offers nothing. `DEFAULT_BODYWEIGHT_CONTEXT` stays
  `'morning'`. `WEIGH_INS_MODES` (new, same file).
- **The seed never names `weigh_ins_mode`:** the default sets it, as `synthetic`'s rule has it
  (`schema.ts:164`).
- **Lock timeout `'2s'`; promotion gate** (`42703` on a household insert in the window).
- **Proofs:** `columnsOf` for the mode (NOT NULL, default `'simple'`); both CHECKs' member parity;
  a bodyweight row with `context = 'evening'` refused by name; a non-bodyweight row with any context
  accepted; `convalidated = false` on the new CHECK (the catalog state (e) flips).
- **Mutations:** one drops `bedtime` from the CHECK (parity red); one drops the `metric_key` arm (a
  `warmup` on a set row is refused, so the accept proof goes red).

### (e) `beta1_g1b_7e_validate_weigh_in_contexts` — its VALIDATE

```sql
ALTER TABLE entries VALIDATE CONSTRAINT entries_bodyweight_context_check;
```

- `SHARE UPDATE EXCLUSIVE`: writes go on during the scan. Lock timeout `'5s'`.
- **M12 is zero just before merge.** A nonzero count is the retryable case: a guarded correction
  fixes the rows first (chunk 1 § The queue).
- **Proof:** `convalidated = true`. **Mutation:** the VALIDATE omitted (`convalidated` stays false).
- **Rollback:** a forward migration drops the CHECK.

## Privacy

Each new column on a `HOUSEHOLD_GRAPH` table must appear in `docs/privacy/data-inventory.md` §1a,
because O4's test (`packages/db/src/privacy-inventory.test.ts`) admits only surrogate and structural
keys to its non-personal list. `docs/privacy/` is the erasure lane's, so each line is a seam request
through the board, landing in the letter's own PR:

| Letter | Columns                                 | Proposed §1a reading (the privacy lens rules)                                                                                  |
| ------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| (b)    | `kind`, `basis` on both quantity tables | Part of the logged or prescribed weight: how a load was carried. Same row as the quantity's value; erased and exported with it |
| (c)    | `movements.load_class`, `load_basis`    | On a household's own item, part of what the household wrote about it. Catalog rows are not household data                      |
| (d)    | `households.weigh_ins_mode`             | A household setting. Whether "Detailed" says something about an athlete's weight cut is the lens's call                        |

- **Nothing new leaves the app.** No export reads a new column in this chunk. `export-month.ts`
  reads quantities; whether `kind` and `basis` join the export is decided by chunk 9's writer PR,
  which stores the first value. Nothing stored here before then.
- **Erasure:** no new table. Every new column sits on a row the erasure graph already deletes.

## Maintainer steps (routed through the board)

Read-only against production. **Prerequisites:** `psql` 15 or later (`brew install libpq`, then
`export PATH="/opt/homebrew/opt/libpq/bin:$PATH"`), and the direct production string from the
password manager entry the runbooks name. Each statement ends with `;`. Results go in the PR named,
counts only.

| Id  | When                                    | What                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M10 | After every apply                       | Chunk 1's catalog read, for the letter's column or constraint (`information_schema.columns`, `pg_constraint` with `convalidated`)                                                                                                                                                                                                                                                                               |
| M11 | Before (b) opens (assumption A1)        | `SELECT 'entry_set_quantities' AS t, slot, count(*) AS all_rows, count(*) FILTER (WHERE deleted_at IS NULL) AS live FROM entry_set_quantities WHERE slot IN ('vest','ankle','wrist') GROUP BY slot UNION ALL SELECT 'prescription_quantities', slot, count(*), count(*) FILTER (WHERE deleted_at IS NULL) FROM prescription_quantities WHERE slot IN ('vest','ankle','wrist') GROUP BY slot;` Expected: no rows |
| M12 | Before (d) opens, and before (e) merges | `SELECT count(*) FROM entries WHERE metric_key = 'bodyweight' AND context IS NOT NULL AND context NOT IN ('morning','pre-practice','post-practice','bedtime');` Expected: 0                                                                                                                                                                                                                                     |
| M13 | Before (a) opens; re-run before (b)     | `SELECT (SELECT count(*) FROM movements) AS movements, (SELECT count(*) FROM entry_set_quantities) AS quantities, (SELECT count(*) FROM prescription_quantities) AS prescribed, (SELECT count(*) FROM entries) AS entries, (SELECT count(*) FROM households) AS households;` The lock estimates above rest on these                                                                                             |

No restore branch is owed: no letter rewrites or backfills a row.

## Test plan

- **Each letter:** `pnpm --filter @mat-plan/db db:verify` for its proofs and `db:mutations --only
<n>` for each patch it adds, one heavy run at a time, inside the board's lock; `pnpm db:generate`
  leaves a clean tree; Squawk on the new file. CI runs the rest, including the `migrate-upgrade` job.
- **After adding a verify block,** run `db:mutations` on every existing patch whose target file the
  block reads (Beta 1 lessons, #1083).
- **(a):** `pnpm typecheck` across the four projects proves the seam list complete; the picker's own
  test proves the select still offers seven.
- **No writer behaviour is tested here.** Chunk 9's writers test what they store.

## Risks / rollback

| Risk                                                              | Mitigation                                                                                            |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| The new types are offered before a screen can log them            | D2's offered list; the picker test pins seven                                                         |
| The build serves before its migration applies (`42703`)           | The promotion gate on (b), (c), (d); M10 confirms; Vercel rollback and re-dispatch if the apply fails |
| (b) deadlocks against a ✓                                         | Lock order matches the ✓'s read-then-write order, cited from the writer in (b)'s header               |
| A `vest`/`ankle`/`wrist` row reads as a second `added` later      | M11 before (b); any rows mapped first                                                                 |
| A catalog basis correction rewrites the meaning of logged weights | D1's per-row stamp                                                                                    |
| (e) fails on a stray context and blocks the queue                 | M12 before (d) and again before (e); a correction is the retryable case                               |
| Lock waits on hot tables                                          | `2s` lock timeouts, outside logging hours                                                             |

**Rollback:** every letter is expand-only. (a)–(d) are undone by omission (nothing reads the new
columns or members until chunk 9); a forward migration can drop a column or re-narrow a CHECK while no
row uses it. (e) is undone by a forward migration dropping the CHECK.

## Out of scope

- **Every writer, read and screen** that uses these columns, and the two-mass cap's proof (chunk 9).
- **The load-class map, C1's test, the retype and C3's append-only exception** (chunk 8).
- **The shapes bar's PRs** (sized above; the contract owner's).
- **Whether `kind` and `basis` join the export** (chunk 9's writer PR).
- **A dated CHECK that every new mass row carries a basis**, the way chunk 1 (j) does for origins
  (chunk 9 may plan one, once its writers are live).

## Needs a decision (the maintainer)

1. **D1:** stamp `basis` on each quantity row (recommended), or keep it on the movement only?

## Review-response log (adversarial panel)

_Filled in by the panel round: db-safety, privacy and correctness on Fable, and one Codex read on
the plan text (board rule/codex-reviews), each finding with its verdict._

### `ID-1`'s six keep-open items

| #   | Item                                                 | Verdict                                                                                                  |
| --- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile            | Holds: no column names a login or a profile                                                              |
| 2   | Every access decision via `getHouseholdScope()`      | Holds: no DAL here                                                                                       |
| 3   | Two memberships is a Beta 0 invariant, not the model | Holds: nothing relies on one household per person                                                        |
| 4   | Nothing pins an athlete to a household               | Holds: no new household-keyed athlete data; the weigh-in mode is on the household, keyed by nothing else |
| 5   | No age-based permission logic                        | Holds: the mode is never read with athlete kind or age                                                   |
| 6   | Household roles stay a shared const plus a CHECK     | Holds: no role is added                                                                                  |
