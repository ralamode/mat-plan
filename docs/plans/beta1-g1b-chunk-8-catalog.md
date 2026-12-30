# Beta 1 G1b, chunk 8 — the movement library's half of the weight work

> Backlog: [plan.md](../plan.md) row [`BETA1-G1`](../plan.md#beta1-g1). Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md) § Chunks (chunk 8),
> C1–C5, K1, K3, K10, D5, assumption A2, § Delta 1 (C2, C4). Builds on
> [cat-3-after-the-fresh-start](./cat-3-after-the-fresh-start.md) § PR 4 (`CAT-3` A3),
> [mov-1-rename-movement](./mov-1-rename-movement.md) and
> [chunk 7](./beta1-g1b-chunk-7-migrations.md). Branch for this plan: `docs/beta1-g1b-chunk-8-plan`.
> Mutations: `1030`–`1049`, assigned for these six PRs. The first PR that adds a patch appends the block
> to the `migrations` entry in `packages/shared/src/program/fixtures/lanes.ts`, marked
> `// 1030–1049: board, 2026-12-23`. A second block, `1050`–`1054` (board, 2026-12-24), replaces the two
> numbers 8.1's review used: 8.3 has `1038`–`1040`, `1050` and `1051`; 8.4 has `1041`–`1044` and `1052`;
> 8.5 has `1045`–`1049`, `1053` and `1054`. A third block, `1055`–`1064` (board, 2026-12-24), gives 8.5's
> three owed proofs `1055`–`1057`, in a PR of their own.

## Where this sits

- **Pillar:** Logging & Measurement (the movement library), and the write path for the rename.
- **Milestone:** [Beta 1](../milestones/beta-1.md), gate 1, second half (G1b). This fills the
  Gantt's "Chunk 8 - catalog" bar.
- **This plan:** six PRs. Library corrections start reaching production, 17 movements change how they
  are logged, every library movement gets a load class and basis, and a group can rename an item it
  made.
- **Before it:** chunk 7's (a) for the retype, (b) and (c) for the load map. The other PRs wait on
  neither.
- **After it:** chunk 9, the weight screens and their writers. Its first PR that reads a type or class
  for a weight waits for **chunk 9's gate**: 8.3's correction applied in production, a green
  `migrate.yml` run of 8.4 after it, and no library row without a class (§ Maintainer steps).
- _Roadmap alignment (2026-12-23, against the public rows): advances `BETA1-G1` chunk 8; delivers
  `CAT-3` A3 and `MOV-1`'s rename; gates chunk 9. `CAT-4`'s later in-app edits still never change a
  type. `ID-1`'s six items stay open (§ Review-response log)._

## Goal

Chunk 9 lets a person log a weight on a carry or a hold. It needs three things from the library: the
right type on those movements, a reviewed answer to "is this loaded, and is the number a total or per
hand?" for each movement, and a way for a corrected answer to reach a database that already holds the
row. Nothing in this chunk changes what the day page shows, apart from corrected library names and a
group's own renames.

## The PRs, in order

| PR  | What                                                             | Waits for                                                                                     | Lenses on the PR (AGENTS.md → "Review by risk")                                                                                                 |
| --- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 8.1 | `CAT-3` A3: the seed updates library rows that differ (C4)       | The maintainer's rehearsal and go. No part of chunk 7                                         | Seed row: db-safety, privacy, correctness; external read                                                                                        |
| 8.2 | The append-only check: a dated exception, and the load file (C3) | The maintainer's verifier approval                                                            | CI and guards row: correctness                                                                                                                  |
| 8.3 | The retype: source, correction and its inverse (C2)              | 8.1 and 8.2 on `main`; 7(a) seen applied                                                      | Correction row: db-safety, privacy, correctness; external read                                                                                  |
| 8.4 | The reviewed load class and basis for all 626 (C1)               | 8.3's correction applied in production; 7(b) on `main`; 7(c) seen applied; the reviewed sheet | Seed row: db-safety, privacy, correctness; external read                                                                                        |
| 8.5 | `MOV-1`, packages: the rename writer, its schema and reads (C5)  | Nothing                                                                                       | Write path and contract-shape row, correctness and architecture; external read. Privacy too, as it changes what an old typed name shows (three) |
| 8.6 | `MOV-1`, web: the screen and its action (C5)                     | 8.5; the maintainer's verifier approval                                                       | Screen row: `ux-reviewer` three times before building. Action row: correctness, architecture; plus security for the DAL; external read          |

8.6 also matches the DAL row, which names security and privacy. The cap is three engineering
lenses, and privacy and security are never dropped, so 8.6 drops architecture, which 8.5 has already
run on the shape, and runs security, privacy and correctness.

**8.1 and 8.5 can start now**, each if the board places it. 8.2 to 8.4 are one chain.

## Decisions

**D1 — The retype comes before the load map.** The spec's chunk row lists the map first (:2195). The
other order is simpler and nothing depends on the spec's. With the retype done in the source, the
map's rule is one sentence: a movement's class must be one its type allows. With the map first, 17
movements would carry a class their type forbids, and the check would need a temporary exemption for
them. The retype also needs only 7(a), so it need not wait for 7(c). No reader uses a class until
chunk 9, so the order is invisible to people.

**D2 — The retype list is 17 movements** _(maintainer, 2026-12-23)_:

| From → to                      | Movements                                                                                                                                                                                                  | Count |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `distance` → `weight_distance` | `farmer's_carry`, `trap-bar_carry`, `suitcase_carry`, `uneven_carry`, `front-rack_carry`, `overhead_carry`, `sandbag_bear-hug_carry`, `sled_push`, `sled_march`, `sled_drag`, `rope_sled_pull`, `sled_row` | 12    |
| `time_sets` → `weight_time`    | `weighted_plank`, `farmer's_hold`, `suitcase_hold`, `plate_pinch`, `goblet_squat_hold`                                                                                                                     | 5     |

Each needs a weight to be the movement its name says. **Left alone, on purpose:** `partner_carry`
(the load is a person), `band-resisted_sprint` and `pallof_hold` (a band has no weight to type),
`spanish_squat`, `wall_sit` (unloaded as written) and `walk` (a duration, and no type holds a weight
with a duration). `bag_flip` is not on the list either: the bag is the equipment, and its weight is not
chosen set by set. Weight can still be added to these from the ⋯ More menu in chunk 9 (spec D1).
Changes from `reps` to `weight_reps` are out of scope: the spec names only the two new types, and
most of those already have a weighted twin.

**D3 — The exception lives in the check itself**, as a constant list of dated records, each
`{ date, file, slug, field, from, to }`. It passes only that exact change on that exact slug.

- The check is a verifier path, and the maintainer merges a PR that touches one. That rule is what
  holds the list today. `verifiers` is not a required check yet, and `quality` runs the PR's own copy
  of the script, so no required check stops a PR that adds a record and uses it at once. That closes
  when "Protect Main" names `verifiers`.
- `verifiers` runs `main`'s copy of the check, so it passes 8.3 only if the list is already on `main`.
  That is why 8.2 is its own PR.
- Once `main` holds the new type the record can never match again, and the reverse change is not
  listed, so it fails.
- _Rejected: a JSON list beside the data._ The same PR could then add its own exception.

**D4 — Load class and basis live in one new file,** `packages/shared/src/catalog/data/load.json`:
slug → `{ "class": …, "basis": … | null }`.

- It is not a field on each entry. An entry's approval is a hash of the whole entry, so a new field
  would void all 626 approvals to add one reviewed answer.
- It is JSON because the append-only check reads JSON. One file is then both the source and its own
  lock, with no second copy to drift. The check holds it to "set once" (spec :1327) from the PR that
  adds it.
- A wrong answer found later needs a dated record in the check, then the edit; the seed carries it to
  every database. Weights already logged keep the basis stamped on them
  ([chunk 7](./beta1-g1b-chunk-7-migrations.md) D1), so a correction never rewrites history.

**D5 — The seed owns `load_class` and `load_basis` on library rows,** as A3 makes it own the name and
the rest: insert them with a new row, and update a row that differs. The seed never updates the type.
A row whose stored type differs from the source is skipped whole and counted, so between 8.3's merge
and the correction the seed's log shows exactly 17 rows skipped for their type. 8.3's runbook text
says so. 8.4 waits for the correction, so no row is skipped when the classes arrive.

**D6 — The rename follows `MOV-1`'s plan, minus the merge** (C5 asks for the rename only), with
its D5 (no transaction, no lock) replaced. What `main` changed under that plan is in § PRs 8.5 and 8.6.

## PR 8.1 — `CAT-3` A3: library corrections reach a database that already has the row

The design is the ten approved points of
[cat-3-after-the-fresh-start § PR 4](./cat-3-after-the-fresh-start.md#pr-4--a3-the-upsert), built as
written. What this plan adds or changes:

- **The plan's line numbers date from a 587-entry library.** The builder finds each place by symbol
  (`seedCatalog`, `movementIsCatalog`, `assertOnlyLibraryRowsAdded`), and re-lists the false
  documentation lines of its point 9 from `main` before editing them.
- **The rows it compares are read in one query inside the transaction,** by slug and
  `movementIsCatalog()`, so a group's own row on the same slug is never picked up. An update names the
  row by id and repeats `household_id IS NULL AND modality IS NOT NULL` in its `WHERE`. An update that
  matches no row is a counted skip reason, never silent and never a throw.
- **C4's test** (§ Delta 1): seed a database, change a copy of the library in memory (a name, the
  equipment, the primary muscle), seed again, and compare every library row and join row. The changed
  entry has a group's own row on the same slug, which must not move.
- **How "wrote nothing" is proved,** here and in 8.3 and 8.4. The proofs run in one transaction, where
  `now()` never changes, so comparing `updated_at` before and after passes even if every row was
  rewritten ([lessons](../lessons.md)). Instead: after the first seed, set `updated_at` to a fixed past
  date on every library row. After the second, the changed rows differ from that date, every other row
  still equals it and keeps its `ctid`, and the join rows keep their ids.
- **The single-household restore must still work.** `db:restore-household` compares each referenced
  library movement's equipment and muscles on the held branch and on production, and refuses if they
  differ. Until now nothing changed those rows. After 8.1 a correction inside a 7-day hold would block
  the restore. So the remedy for a catalog mismatch becomes: cut a child of the held branch, run
  `db:migrate`, then the reference-only `db:seed` from the same checkout, and restore from the
  child. If the held branch is older than 8.3's correction, the correction runs on the child before its seed, which would otherwise
  skip the 17.
  8.1 writes it in the runbook and in [OPS-3's plan](./ops-3-restore-drill.md), whose "nothing else
  writes the catalog" stops being true. A `verify/restore.ts` case corrects one referenced movement's
  muscle on the target, sees the copy refuse, seeds the source, and sees it succeed.
- **Seen applied:** the run's log shows 0 rows skipped, for any reason.
- **`migrate.yml`'s header comment is false after this PR.** It is a workflow file and a verifier
  path. If the edit would hold the PR up, it goes in 8.2, which waits for the maintainer anyway.
- **Timing:** the maintainer's answer to Q5 there was "after the trial week". The board confirms the
  week has ended, or gets the maintainer's earlier go, before the merge.
- **Files:** `packages/db/src/seed.ts`, `seed.test.ts`, `scripts/seed.ts`,
  `scripts/verify/catalog.ts`, `scripts/verify/seed.ts`, `scripts/verify/restore.ts`, mutations `1030`–`1035` and the re-cut
  `505` and `510`, `docs/features/movement-catalog.md` (invariants 4 and 6), `catalog-data.md`,
  `docs/lessons.md`, `docs/runbooks.md`, `docs/plans/ops-3-restore-drill.md`, `AGENTS.md`'s seed line,
  and two docblocks.

## PR 8.2 — the append-only check learns two things

`.github/scripts/check-catalog-append-only.mjs`:

1. **`FILES` gains `load.json`.** A file absent from both the base and the head is skipped today, so
   this is inert until 8.4 adds the file. `load.json` is compared like the other two: a slug's class
   and basis cannot change once shipped, and new slugs may be added.
2. **`DATED_CHANGES`**, the 17 records of D2, dated 2026-12-23.
   `appendOnlyIssues` stays a pure comparison; `main()` drops an issue only when a record matches its
   file, path, old value and new value exactly. To make that possible the function returns the path
   and both values beside the message. The list is used whole or not at all: a diff that matches some
   of the 17 and not the rest fails, because the correction moves all 17 together.

Tests, in `packages/shared/src/catalog/approvals.test.ts`, which already runs the script against a
scratch repository:

- a listed change passes; the same slug to a third type fails; the reverse change fails; an unlisted
  slug fails; a listed slug removed fails; 16 of the 17 fails;
- a listed change in `approved.json` fails, because a record names its file;
- in `load.json`, a changed class fails, a changed basis fails, a basis going from null to a value
  fails, a removed line fails, and a new slug passes;
- the list is exactly the 17 slugs, 12 and 5, and `shipped.json` holds every `from` or, after 8.3,
  every `to`, never a mix.

`READS_DATA` in `.github/scripts/changed-scopes.mjs` gains `load.json`, with a case in its test, so a
database file that reads it by name runs the mutation proof. The PR amends the approved A3 plan's point 5 with a dated note: a real
type change is a new movement, **except** the dated list (C3).

## PR 8.3 — the retype

**The source.** The 17 entries' `trackingType`, in the batch files that hold them; their 17 lines in
`shipped.json`, edited in place under 8.2's exception; and 17 new approval lines under the next batch
number in `approved.json` (17 today). No other field of an entry changes. `unitDefault` is null on
all 17 and stays null: which weight unit a new carry starts with is chunk 9's.

**One list, two uses.** `packages/db/scripts/corrections/retype-2026.ts` holds
`{ slug, from, to }` for the correction. A test compares it with the check's `DATED_CHANGES` and with
the entries' current types, so the three cannot disagree.

**The correction,** `retype-loaded-carries-and-holds`, has `deleteLegacyMovements`' structure. `CAT-3`'s
PR 3 removes that correction; if it lands first, the builder reads it from history and writes the few
helpers 8.3 needs beside the new one.

- **Dry run** prints how many library rows sit at the old type and at the new one, per type, how many
  stored weights it found (below), and the exact `EXPECT_…` line. It prints counts only.
- **`--apply`** reads `DATABASE_URL_UNPOOLED` only, through `correctionTargetUrl({ kind: 'erasure' })`;
  the bare call falls back to `DATABASE_URL`. In one transaction, with local timeouts, it:
  1. checks that `movements_tracking_type_check` admits both new types, and refuses if not (7(a) has
     not been applied);
  2. selects the rows `FOR UPDATE`, ordered by id: slug in the list, `household_id IS NULL`,
     `modality IS NOT NULL`, `deleted_at IS NULL`. A ✓ in flight reads the movement `FOR KEY SHARE`, so
     it finishes first and step 4 sees what it wrote; a later ✓ waits, then reads the new type;
  3. compares the locked rows with `EXPECT_RETYPE_DISTANCE=12` and `EXPECT_RETYPE_TIME_SETS=5`;
  4. refuses if any set or prescription of these movements, hidden ones included, stores a weight in
     **any** slot. No current writer stores one for these types, so the count should be 0. If one
     exists, the retype would change what it means, which C2 forbids;
  5. updates by locked id, with the old type repeated in the `WHERE`, sets `updated_at = now()`, and
     checks the number written.
- **All or nothing.** All 17 at the old type: apply. All 17 at the new type: refuse with "already
  applied" (C2: "a second run shall be refused"). Anything else, a missing row included: refuse and
  print the counts.
- **Its departures from the corrections rules** are written in their README: it targets by slug within
  the library, not by `public_id`, because each database mints its own ids for library rows (rule 3);
  a second run is a refusal, not a no-op (rule 2); and its guard reads hidden rows too (rule 5).

**The inverse,** `undo-retype-loaded-carries-and-holds`, ships in the same PR, with the same structure
and lock, `from` and `to` exchanged, and the same refusal on a stored weight.

- **It also sets `load_class` and `load_basis` to null** on the 17, in the same update, when the columns
  exist. Otherwise a carry would keep a class its old type forbids, and the seed, which skips the row,
  could never clear it. 8.3 may merge before the columns exist,
  so 8.4 owns the proof: undo, seed (17 skipped), re-apply, seed, and every class is back. Its
  mutation patch, the clearing dropped, needs one number beyond this block; 8.4 asks the board for it.
- **It is only for the time before chunk 9.** The program editor reads a movement's type without a
  lock, so once writers can store a weight on these types no lock here is enough. Chunk 9's first PR
  that stores one deletes the inverse and its runbook text. From then on the way back is a fix forward.
- **A run closes chunk 9's gate again.** The runbook says so: re-apply, seed, and read the count at 0
  before any chunk 9 PR merges or deploys.
- **It changes the database only.** The source keeps the new type, and the seed skips and counts
  all 17. That is harmless because every reader takes the type from the row: `day-plan.ts`,
  `workout.ts`, `row-steps.ts`, `movement-options.ts` and `catalog-arm-option.ts`.

**Proof that nothing logged changes** (C2, § Delta 1), in `scripts/verify/catalog.ts`. On a database
seeded with the old types, log sets against a `distance` item and a `time_sets` item from the list,
with a prescription for each and one hidden entry. Read the day, the last-time values, the workout and
the month's export. Run the correction. Read again. Everything is equal except the type itself: the
slots, units, values, bases (null on both sides), origins, prescribed text and export bytes. This rests on chunk 7's rule that a
new type reads exactly as its old one until chunk 9.

**The other proofs:** a household's own item with a listed slug is untouched; a soft-deleted library
row makes the correction refuse; a second `--apply` refuses; `--apply` with a wrong expected count
refuses; a planted weight makes it refuse; the
inverse restores every row, and refuses after a weight is written. Mutations `1038`–`1040`, `1050` and `1051`: the
whole library predicate dropped (either half alone changes nothing, because a group's row can hold no
modality); the `deleted_at` conjunct dropped; the stored-weight check dropped; the
inverse's check dropped; the count gate dropped. The lock is proved on two connections in
`db:concurrency`: a ✓ in flight holds the correction back, and its set is seen by the check.

**Text that goes stale,** fixed in the same PR: `catalog-data.md`'s line on a timed hold with a plate, the
docblock of `catalog/approvals.ts`, the batch files' headers, and the check's failure message.

**What a person may notice.** A program builder page that was open during the correction is refused on
save, because `save-workout.ts` compares the draft's type with the stored one. A reload fixes it. The
runbook text therefore says to run it when nobody is editing a program. A save of a workout that holds
two of the 17 can also deadlock with the correction. Postgres then cancels one of them whole: the save
fails once, or the correction stops with `40P01` or `55P03` and is started again from its dry run.

**After it is applied, the app must not be rolled back past 7(a).** An older build does not know the
new types. It fails on any day that shows one of the 17, and in every group's movement picker, which
parses each library row. If such a rollback is needed before chunk 9, run the inverse first. The PR
adds this to the runbook, with one more: a database restored from a backup older than the correction
needs, in this order: `db:migrate`, the correction, `db:seed`, and no library row without a class. Only
then is the app re-enabled or a household copied.

## PR 8.4 — load class and basis for every library movement

**Assumption A2 holds.** Counted on the 626 entries at `97548c750`, class follows from fields the
library already has. Basis does not, for dumbbells and kettlebells.

| Type, after 8.3   | Which                    | Class             | Count |
| ----------------- | ------------------------ | ----------------- | ----- |
| `weight_reps`     | not bodyweight           | `loaded_strength` | 183   |
| `weight_reps`     | bodyweight               | `often_loaded`    | 14    |
| `weight_distance` | all                      | `loaded_carry`    | 12    |
| `weight_time`     | all                      | `loaded_time`     | 5     |
| `reps`            | strength                 | `calisthenics`    | 178   |
| `reps`            | skill, mobility          | `mobility_skill`  | 75    |
| `reps`            | conditioning             | `conditioning`    | 6     |
| `time_sets`       | strength                 | `static_hold`     | 30    |
| `time_sets`       | skill, mobility          | `mobility_skill`  | 64    |
| `time_sets`       | conditioning             | `conditioning`    | 29    |
| `distance`        | all but `handstand_walk` | `conditioning`    | 12    |
| `distance`        | `handstand_walk`         | `mobility_skill`  | 1     |
| `duration`        | all but `foam_rolling`   | `conditioning`    | 16    |
| `duration`        | `foam_rolling`           | `mobility_skill`  | 1     |

- **Basis is needed only for the 214 loaded ones.** A barbell, trap bar, machine, cable, landmine,
  sandbag, sled, plate, belt or vest is `total`. No library movement needs `each_side`.
- **80 use dumbbells or kettlebells, and need a person's answer:** one implement or two, and so
  `total` or `each_hand`. Nothing stored says which. A wrong answer doubles or halves how a weight
  reads.
- **Each of the 214 has a stated answer.** The other 134 fall under the `total` list above, except 13 it
  does not name: 6 with any weight, 6 with a medicine ball, and `weighted_hanging_leg_raise` (ankle
  weights, a pair). All 13 are proposed as `total`.
- **The review sheet** is a comment on the PR. It has one row for each of the 80, giving the proposed
  basis and the reason from the movement's own steps; one row for each of the 13; and one row per
  equipment group for the rest, naming its movements. Then a short list of oddities:
  `machine-assisted_pull-up` (its weight is help, not load), `uneven_carry` (two different weights;
  proposed `total`), `front-rack_carry` (one or two bells), `cable_fly` (two stacks) and the ankle
  weights. The derived classes are listed below, by group. The PR merges only when every row reads
  "lgtm", as a library batch does (`CAT-3` K9).

**Code:**

- `packages/shared/src/catalog/data/load.json`, exported raw from the data directory's `index.ts`,
  which keeps it out of the browser under the same rule as the library.
- `packages/shared/src/catalog/load.ts`: the strict zod schema over `LOAD_CLASSES` and `LOAD_BASES`,
  and `loadIssues(entries, load)`. It reports an entry with no line, a line with no entry, a class
  the type does not allow, a loaded class with no basis, and a basis on an unloaded one.
- **Which classes a library type allows** is its own constant in `packages/shared/src/movements.ts`,
  beside `LOAD_CLASSES`: `weight_reps` allows `loaded_strength` and `often_loaded`, `weight_distance`
  only `loaded_carry`, `weight_time` only `loaded_time`, and every other type the four unloaded
  classes. **It is not K10's table.** K10 gives one class per answer in "+ New item" and is frozen; 192
  library movements fall outside it, all 17 `duration` ones included. A test holds
  every K10 row inside this constant; it lands with whichever merges second, 8.4 or the PR that adds K10's map.
- **C1's test:** `loadIssues` is empty for the real library and for the test library, and each of its
  five reports is shown to fire on a planted bad line. A second test holds `load.json`'s classes to the
  table above plus a named list of exceptions (`handstand_walk`, `foam_rolling`), so a strength movement
  filed as mobility fails.
- The seed's library type gains `load`, so both libraries bring theirs. The test library's is a
  constant in `catalog/fixture.ts`, so chunk 9's tests have classes to read.
- `seedCatalog` inserts both columns, and compares and updates them with the rest. A null basis equals a
  stored null. The first run changes all 626 rows, so class and basis go in one `UPDATE … FROM (VALUES
…)`, not a statement per row. The 8.1 rehearsal is not repeated.
- **Seen applied:** the log shows 626 updated and 0 skipped, and the next push shows 0 updated.
- **Proofs** in `verify/catalog.ts`: a fresh seed leaves no library row without a class; a database
  seeded before this PR has every class after one more run, and a third run writes nothing
  (8.1's method); a household's row keeps NULL. Mutation `1052`: the inverse's
  class clearing. Mutations `1041`–`1044`: the class left out of the
  insert; left out of the comparison; the update reaching a household's row; a comparison that always
  finds a difference.
- **`docs/features/catalog-data.md`:** a new batch now adds its lines to `load.json` too.

The classes among unloaded movements are low stakes. All four behave the same in G1b (a weight only
from ⋯ More), and one can be corrected under D4.

## PRs 8.5 and 8.6 — a group renames an item it made

[`MOV-1`'s plan](./mov-1-rename-movement.md) stands, with its decisions D1–D8 and acceptance M1–M11,
except where a row here says otherwise. It was written on 2026-10-23, and `main` has moved:

| That plan says                                                               | On `main` now                                                                                                                                                                                                  | So                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Write `isUniqueViolationOn`                                                  | `packages/db/src/writers/unique-violation.ts` has it                                                                                                                                                           | Import it                                                                                                                                                                                                                                                                                        |
| Wait for `movementNameSchema`, `movementNameKey`, `/settings`, session gates | All shipped                                                                                                                                                                                                    | No gate is left                                                                                                                                                                                                                                                                                  |
| Compare names with the old seed list                                         | The library is 626 reviewed entries with aliases                                                                                                                                                               | One helper: `existingItem` over `movementOptions` without this row, then the slug check `newItem` makes for rows the picker does not list. It covers aliases and short forms ("db row"). A new name with the item's own slug stays allowed. `PRIV-3` 3c-iii's `rename-item` uses the same helper |
| MOV-1a2: the day label reads the current name, in its own PR                 | Live program items already do. Three reads still show the name as typed: a removed item (`day-plan.ts`), the day's hidden list (`hidden-entries.ts`, read only by `db:verify` today), and `lib/dal/entries.ts` | The first two move to 8.5 and the third to 8.6. One rule: the group's own item shows its current name; a library item, or an item another group owns, shows what was logged. MOV-1a2 is dropped                                                                                                  |
| `app/p/movement-actions.ts`, registered in `mutating-actions.ts`             | Actions are pinned in `apps/web/test/server-actions.json` and the action matrix                                                                                                                                | Both change in 8.6. They are verifier paths, so 8.6 needs the maintainer's approval                                                                                                                                                                                                              |
| Screen words "household"                                                     | Screens say "group"                                                                                                                                                                                            | All copy says group                                                                                                                                                                                                                                                                              |
| The export must stay byte-faithful                                           | [ADR 0009](../decisions/0009-retire-the-byte-faithful-csv-contract.md) retired that                                                                                                                            | A renamed item's past export rows show the new name, as the maintainer decided (2026-10-23). The hint on the screen still says so                                                                                                                                                                |
| D5: checks first, then one guarded `UPDATE`, no transaction and no lock      | `newItem` takes the household-items lock, a ✓ reads the movement `FOR KEY SHARE`, and the runbook's rename takes both locks                                                                                    | Replaced: see "The rename's transaction" below                                                                                                                                                                                                                                                   |
| MOV-1c, a merge                                                              | Not built                                                                                                                                                                                                      | Stays out. A name that already exists is refused, with the existing item named                                                                                                                                                                                                                   |

**8.5, packages.** `movementRenameSchema` and a zod response in the `rowResultSchema` form (AGENTS.md →
Server conventions); `renameHouseholdMovement`; the list of a group's own items with their use counts;
the two day reads. It records its check against [ADR 0010](../decisions/0010-api-transports.md). It puts
a dated banner on `MOV-1`'s plan pointing here, links this plan from the `MOV-1` row, and adds the
question in item 4 of the `ID-1` table below to the `ID-1` row.

**The rename's transaction.** Two names can read as the same movement and still have different slugs
("Push ups", "Pushups"), and the unique index sees only slugs. So the checks and the write hold the
lock that `newItem` holds, in its order:

1. `setLocalLockTimeout`, then the household row `FOR KEY SHARE` with the household-items advisory lock;
2. the movement `FOR UPDATE`, by public id, `movementInHousehold(scope)` and `deleted_at IS NULL`. A ✓ in
   flight commits first, so invariant 34 in `day-writers.md` stays true. No `movement_name` is rewritten;
3. the name the person saw against the stored one (`stale`), then the name helper;
4. the `UPDATE`, with `isUniqueViolationOn` kept as the last guard.

**Proofs.** `db:concurrency`: a rename against `newItem`, and a rename against a rename, with names that
read the same; one wins and the other is told the item exists. `db:verify`: a log in group B that names
group A's item still shows B the logged name after A renames it. B's export prints A's current slug, as
the inventory already records for that fault; the test pins it. Mutations `1045`–`1049`: the household
conjunct dropped; the advisory lock dropped (a race patch); the `stale` check dropped; a library item's
as-typed name replaced; another group's item shown by its current name. `1053` and `1054`, from the diff's
review: each of the two household conditions behind the name a refusal shows. `1055` to `1057` followed in
their own PR: the rename no longer waits for a set being logged (a race patch), and each of the two
household conditions in the list of a group's own items.

A rename changes the item's slug. A listed library slug is refused as `catalog_name`, so a group's
rename can never put its own row in the way of a library movement.

**8.6, web.** `/settings/movements`, its action, and the third read. Before any code its PR refreshes
the plan's screen section (D7) against today's settings page and runs `ux-reviewer` three times, since
this is a new screen. Boundary tests: signed out, another group's item, a library item, a bad body, a
stale name, a replay.

### 8.6's screen, refreshed 2026-12-24

This replaces `MOV-1`'s D7 and its fallback copy, and holds the three `ux-reviewer` passes' answers (the
review-response log has them). What stays from D7: one card per item, oldest first, so a rename never
moves a card; the shared `UndoLine`; a blank or unchanged name writes nothing.

**Way in.** `/settings` gains a section between Archived and Help: `<h2>` "Exercises" and one
`NAV_ROW_CLASS` row, "Your custom items ›" with "Rename an exercise your group added" under it. It shows
with no items too. No count.

**The page, `/settings/movements`.** Its own `metadata.title` and `loading.tsx`; `current="settings"` on the
rail. A back link to Group settings, `<h1>` "Your custom items", then one line that is always there and
outside any form: "Renaming changes the name the app shows. Anything already logged still has the old name
in our records. If that name was private, a group admin can ask us to replace it." "ask us to replace it"
links to the notice's section. Then a `<ul>`, keyed by public id. Each card has:

- the name (`dir="auto"`, `NAME_WRAP_CLASS`);
- "In your logs" when a live log names it, otherwise nothing. No number: a program row is one entry per
  set, so "Logged 3 times" would be one workout. No "Not logged" either: a cleared day still holds the name;
- when the name reads as a library movement (`existingItem` over the library's options, so no fuzzy
  match): "The app's list also has “Push-up”. Use that one in new workouts.";
- **Rename** (`outline`, 44px, accessible name "Rename Porch Jumpz").

Empty: "When someone adds an exercise with + New item in a program, it shows here so you can fix its name."

Anyone signed in to the group can rename, as anyone can add. There is no search: a group has a handful today.

**Editing.** Rename swaps the card's button for a form named "Rename Porch Jumpz", with the shared
`NameField` (label "New name", prefilled, counter, `dir="auto"`, Go), focused inside the tap. Its hint is one
string in every state: "Everyone in your group will see the new name, on past days and in new exports too."
Then "Save name" and "Cancel" in a row that wraps. `seenName` is taken when the form opens and never read
from the page again while it is open. One form is open at a time: another card's Rename closes an
unchanged form, and moves focus to a form whose name was changed.

While a save or an undo is in flight, every Rename, Save name, Cancel and Undo on the page is
`aria-disabled` with `PENDING_CLASS` and does nothing, Escape included, and the field is `readOnly`. A
saved name is drawn from the answer until the page carries it, and `stale` waits for the page that holds
the newer name (a full load after 5 seconds), so a button never takes focus under its old name.
Focus moves first; the page's one live region, or the alert, speaks after `ANNOUNCE_AFTER_FOCUS_MS`.

| Moment                                         | What happens                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save, unchanged                                | The form closes with no call; focus on that card's Rename                                                                                                                                                                                                                                                             |
| Save, blank, or a name the shared rule refuses | Under the field, focus on it, no call: "Give it a name.", or the shared rule's own message for that fault. The server's `invalid` shows "That name wasn't accepted. Check it and try again."                                                                                                                          |
| Saved                                          | The form closes. The line above the list says "Changed “Porch Jumpz” to “Porch Jump”." with **Undo** ("Undo renaming Porch Jumpz"), which takes focus. If both names are equal (a retry whose first try never landed), no line                                                                                        |
| Saved, and Undo would be refused               | The same line with no Undo; focus on that card's Rename. That is when the old name fails today's name rule, or read as a library movement and the slug changed                                                                                                                                                        |
| `catalog_name`                                 | Under the field: "The app's list already has this as “Box jump”. To use that one, open the workout, remove “Box Jumpz” and add “Box jump”. Past days keep “Box Jumpz”. Or choose a different name here."                                                                                                              |
| `name_taken`                                   | Under the field: "That reads as “Porch Jump”, a name your group already used. Choose a different name." It stays true if the holder is ever a hidden item                                                                                                                                                             |
| `stale`                                        | The form closes; focus on that card's Rename; an alert in the card, which describes the button: "“Porch Hop” was not saved. This name had already changed since you opened it. The latest is showing now."                                                                                                            |
| `not_found`                                    | The form closes. A focused line above the list: "That exercise isn't in your group's list any more. Nothing was saved."                                                                                                                                                                                               |
| `retry`                                        | An alert between the field and Save name: "Couldn't save the name. Try again in a minute." The typed name and focus stay. After a lost answer it says the next row's sentence instead                                                                                                                                 |
| A lost connection: it may have been written    | In the same place: "We can't tell if the name was saved. Try again, or cancel to see the current name." Until an answer arrives, Save always sends, Cancel and Escape are a full load, and other cards' Rename stays off                                                                                              |
| Undone                                         | "Changed back to “Porch Jumpz”.", no second Undo; focus on that card's Rename                                                                                                                                                                                                                                         |
| Undo, `retry` or a lost connection             | Undo stays, focused: "Couldn't change “Porch Jump” back to “Porch Jumpz”. Try again in a minute.", or, after any lost try, "We can't tell if “Porch Jump” was changed back to “Porch Jumpz”. Try Undo again."                                                                                                         |
| Undo, any other refusal                        | Undo goes; the focused line says why: "Couldn't change “Porch Jump” back to “Porch Jumpz”. The name has changed again since. The latest is showing now.", "Couldn't change it back: “Porch Jumps” already uses that name. It is still called “Porch Jump”.", or "Couldn't change “Porch Jump” back to “Porch Jumpz”." |
| Cancel, Escape                                 | Focus on that card's Rename. Escape is ignored while an input method is composing                                                                                                                                                                                                                                     |
| The open form's item leaves the page's list    | Not during a write. The form closes; the focused line says "That exercise isn't in your group's list any more. Nothing was saved."                                                                                                                                                                                    |

An alert is a new node per attempt, so a second identical failure is read again.

After a lost Undo the card's name may be out of date, so its form opens as one whose answer was lost:
Save always sends, and Cancel is a full load. Undo itself stays live beside that form, as its line says to
try it again. If any form's Save is then lost, the line goes and the alert by Save says what to do. The same
holds after an Undo refused with `retry`, whose line also says to try again. An Undo not yet tried goes too,
since nothing can send it before a full load; its sentence stays. The live region is emptied in every case,
and focus that was on Undo goes to the field.

Where an earlier answer for the item was lost, or a save lands for an item that has left the list, the line
stops at "That exercise isn't in your group's list any more.": something may have been saved.

**Widths.** The card's content is 294px at 360px and 145px at 195px (200% text on a 390px phone). Save name
and Cancel take about 159px: one row at 360px, two at 195px. Every line with a name wraps.

**Sentences elsewhere that stop being true.** `newItemWarning` becomes "Adds “X” for everyone in your group.
Check the spelling and what it tracks. It can’t be deleted, and what it tracks can’t be changed. You can
rename it in Group settings." The picker's `asTypedHint` becomes "Adds “X” to the list for everyone in your
group. Check the spelling. It can't be deleted, but you can rename it in Group settings." `cardCreatedHint`
is on no screen and is deleted with its test. No link in either: they sit over unsaved work.

**Left out of D7:** the `?rename=` link into one card (nothing would link to it); the settings row's
count; the fuzzy near-match line, because with no way to merge it asks a question nobody can act on.

**The third read** (`lib/dal/entries.ts`) joins the movement through `movementInHousehold(scope)` and
returns `shownItemName`, so a day's earlier logs follow the same rule as the other two reads.

**The action** is `renameMovementAction` in `app/settings/movements/actions.ts`: session and limiter, the
shared schema, one DAL call inside `quietDbErrors`, an answer built field by field. On `ok` and
`stale` it revalidates this page, the program pages and the athletes' day pages. `not_found` revalidates
nothing, since it must answer exactly as no session does; the screen refreshes itself. Neither name reaches Sentry. The list's DTO is
`publicId`, `name`, `inLogs` and the library name it reads as, never `createdAt` or the count.
Measured: the workout editor's own library read, plus about 1.6 ms of matching per item (50 items: 82 ms
over 626 movements).

**Tests.** Component tests hold the focus target of every row above (focus moved elsewhere first), the
region speaking after focus, a second identical failure as a new node, and every control off during a
save. The browser spec renames an item to a name the library lacks, undoes it, and meets
`catalog_name`. The scan makes its own items, one with a 100-character name, and scans the list, the open form, a refusal, the saved line and `stale` at 360px (axe, button
and link heights, no overflow), and overflow again at 195px.

### 8.6 and the privacy pages

**Privacy.** A rename overwrites the name and slug on the movement. Each logged entry keeps the name the
item had on the day it was logged. Someone who renames an item to remove something private would expect
otherwise. Every `docs/privacy/` edit, and the notice text generated from it, is in **8.6**, the PR that
makes a rename possible, so the notice is never ahead of the app or behind it:

- **The notice** stops saying a typed item "can't be renamed" (:83), and says beside the workout-rename
  sentence (:92-94) that an item's rename does change the name shown on past days. "Movement names"
  (:532) says: each log keeps the name the item had when it was logged; the app shows the current name;
  the old text is in a full copy and not in the export; ask, and it is replaced on your group's logs, as
  the deletion section already offers (:336). The list of what the export leaves out (:358) gains the
  old name. What anyone signed in can do (:73) gains renaming a movement the group added, and "What
  athletes logged keeps its names" (:455) says the app shows a renamed movement's current name there.
- **The inventory:** §1a (`entries`, `movements`), §5, the §8 row on a group's own movement names, and
  that another group's item can now change after it was logged.
- **The runbook's** name-replacement procedure gains one line: if the item was already renamed in the
  app, its current name may be the new name only if it passes every check a new name does (neutral,
  never a person's name) and differs from each logged spelling by more than case or spacing. Only the
  new name is left out of the words searched for; a current name that is not chosen is searched like
  the rest. The line that says the app cannot rename a typed item (:3581) says it can, but not delete one.
- **The screen** says, in the line under its heading, that what is already logged keeps the old name until you ask.

The maintainer approves the notice's words. The erasure lane owns `docs/privacy/` and reads the edits.

## Privacy, for the rest

- **8.1 to 8.4 store nothing about a person.** They write library rows, which belong to no group. The
  `movements.load_class` and `load_basis` inventory lines are written by 7(c); these PRs write neither
  column on a group's own item.
- **What 8.1 changes in past days.** A corrected library name shows on a past day only where the exercise
  is still in the workout. Logs keep the name they were logged with, and exports print the slug, which
  a library correction never changes. The PR records that the inventory and the notice's words on
  movement names were re-read.
- **Nothing printed can identify a group.** The seed and both corrections print counts. The number of
  stored weights is reported in a PR as "0" or "nonzero" only.
- **Copies of production.** 8.1's rehearsal branch and 8.3's restore branch are each recorded in two
  comments on their PR, never in the deletion ledger, with dates only (a rehearsal's also gives the time
  of the cut). One small docs PR after 8.3's sitting adds both to the inventory's §8 row, under the
  privacy and security lenses, so 8.1 and 8.3 touch no privacy file. 8.1's rehearsal branch is cut and
  deleted in the same sitting. 8.3's restore branch is deleted once its result is checked, at most 7
  days after it was cut: `restore branch cut <date>; to be deleted by <date + 7 days>`, then
  `restore branch deleted <date>`. A child branch cut for the restore remedy in 8.1 follows the rule its
  schema remedy has: the parent's expiry, deleted at the sitting's last step, recorded with the restore.

## Maintainer steps

Each is asked for through the board.

| When                                                    | What                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before 8.1 merges                                       | Run the seed from the PR's head on a child branch of production, twice. The second run changes nothing. Then give the go                                                                                                                                                                                                                                        |
| 8.2, 8.6                                                | Approve the verifier change                                                                                                                                                                                                                                                                                                                                     |
| Before 8.4 merges                                       | Read the review sheet: 80 single answers, the 13, the equipment groups and the oddities                                                                                                                                                                                                                                                                         |
| Before 8.6 merges                                       | Approve the notice's words                                                                                                                                                                                                                                                                                                                                      |
| After 8.3 merges, and 7(a)'s build has served for a day | First: merges frozen, the newest `migrate.yml` run green and nothing queued, and production's current deployment contains 7(a) with no rollback active. Then, at a time nobody is editing a program: dry run; cut a restore branch, for reading only; `--apply` with the printed counts; run it again and see it refused; open a day that has a carry; unfreeze |
| After 8.4 merges                                        | See its run green with 626 updated and 0 skipped, and the count of library rows with no class at 0. This opens chunk 9                                                                                                                                                                                                                                          |

## Test plan

Each PR lists its own proofs above. `db:verify` runs on PGlite with one connection, so the
locks of 8.3 and 8.5 are proved in `db:concurrency`, on two connections. The mutation proof
and the full suite run in CI. 8.6 adds its page to the accessibility scan at the narrow width, and
one rename spec.

## Risks / rollback

| Risk                                                                        | What holds it                                                                                                |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| The first run of the upsert changes many rows at once                       | The rehearsal, counts in the log, and a skip in place of a throw                                             |
| A bad library edit reaches every group on the next push                     | Batch review and its approval hash. The fix is another edit                                                  |
| The retype changes the meaning of something logged                          | K1 keeps every value in its slot; the before-and-after proof; the refusal on a stored weight                 |
| The correction runs before 7(a), or on a build that does not know the types | It reads the constraint and refuses; the maintainer step checks the deployment that is serving               |
| An app rollback after the retype                                            | The runbook: inverse first, until chunk 9 stores a weight; after that, fix forward                           |
| A wrong basis ships                                                         | The person's review of all 214, 80 of them one by one. A later fix never touches logged weights (chunk 7 D1) |
| The exception is used to retype something else                              | Exact from and to per slug, all 17 or none, in a file the maintainer merges (D3)                             |

Rollback is by PR. 8.1, 8.2 and 8.4: revert; the rows keep their last values, and nothing reads the
new columns before chunk 9. 8.3: the inverse correction, until chunk 9 stores a weight. 8.5 and 8.6: revert; a renamed item keeps its
new name.

## Out of scope

- Any screen or writer for weights, and "+ New item"'s questions: chunk 9.
- Merging two items, retiring a library slug, and in-app library editing (`CAT-4`).
- A type for a weight with a duration (a loaded walk). No row asks for one yet.
- Backfilling a class on a group's own items: a missing class reads from the type (chunk 7, (c)).

## Open questions

None. The one question, D2's list, was answered by the maintainer on 2026-12-23: the 17 as proposed.

## Review-response log (adversarial panel)

**Round 1 (2026-12-23):** db-safety, privacy, correctness and one external read, on `79c745ccc`. No P0, 13
P1s (10 distinct), 18 P2s. All held, and all are answered in this text. The full reviews and the
verdicts are comments on the plan's PR.

| Finding                | What changed                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| DB-1                   | 8.1 carries the restore's new remedy and its proof                                                          |
| DB-2, CX-3, CO-8       | 8.4 waits for the correction; chunk 9 has a named gate; the weight check reads every slot                   |
| DB-3                   | One method for "wrote nothing", with a mutation that always differs                                         |
| PR-1, PR-2             | Every notice and inventory edit is in 8.6, with the right sentences named; the words are the maintainer's   |
| PR-3                   | Copies of production: two PR comments, at most 7 days                                                       |
| CO-1, CX-5             | The allowed classes are their own constant, not K10's table; the derivation is tested                       |
| CO-2, CX-4, CO-3       | The rename runs in one transaction under `newItem`'s lock, with one shared name helper and race proofs      |
| CX-1, DB-5             | The inverse clears class and basis                                                                          |
| CX-2, DB-4             | Both corrections lock `FOR UPDATE`; the inverse retires when chunk 9 first stores a weight                  |
| CX-6, CO-4, CO-5       | The exception is all 17 or none; what holds it today is stated plainly; the right scope pattern is named    |
| CX-7, CO-7             | The sheet covers all 214                                                                                    |
| CO-6, DB-6, DB-7, DB-8 | A killable mutation; the sitting's preconditions; a 0-row update is counted; one statement for the load map |
| CX-8, PR-6             | 8.1's line on past days and exports is corrected                                                            |
| PR-4, PR-5, PR-7       | Another group's item shows the logged name; `ID-1` item 4; 8.5 updates `MOV-1`'s plan and row               |

**Re-check of the fixes (2026-12-23, on `e2756995e`):** the same three lenses, each on its own findings and
the external read's. Every P0 and P1 is closed. Eight new P2s, all answered here: the restore order and
the child branch; the undo's proof and its effect on chunk 9's gate; two mutations that could not fail;
the deadlock with a save; when the K10 test lands; which PR records the copies; the restore child's
retention; the runbook's search words.

Rows that owe these lenses: a seed and a correction (db-safety, privacy, correctness, external); the
write path and a contract shape (correctness, architecture, external); a guard (correctness).
Architecture is over the cap of three for this plan and runs on 8.5's diff. 8.6's UX passes run on its
refreshed screen section, before it is built.

**8.6's screen, follow-up fixes (2026-12-25, one `ux-reviewer` pass before the code):** no P0, one P1, three P2s, all
taken. UX-1 (P1): every "Nothing was saved" is held back when an answer was lost, not only the new one. UX-2: a save
that lands for an item that has gone says so. UX-3: a form's doubt records whose answer was lost. UX-4: a lost Save
removes the line that says to try Undo.

**8.6's screen, a dead Undo (2026-12-28, one `ux-reviewer` pass before the code):** no P0, one P1, four P2s. The P1 is
taken: focus on Undo goes to the field when the button is removed. So are three P2s: the region is emptied for every
line, the rule that dimmed Undo is gone, and the tests and this plan follow. The last is not taken: with the same item's
form open, "is now" can be out of date after a lost Save. It is the last answer the server gave; qualifying it needs new
words.

**8.6's screen, UX round 1 (2026-12-24, on `f259feb39`):** three `ux-reviewer` passes before any code:
interaction (I), accessibility and layout (A), trust (T). No P0, 14 P1s (10 distinct). Each P1 was checked against the
code; all hold but I-2, held at P2.

| Finding              | What changed                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| I-1                  | `catalog_name` says how to use the app's own item; examples and specs use a name the library lacks                                                |
| I-2 (P2)             | A second link on `/programs`: filed for that page's owner. The warning shown when an item is made names Group settings, so the way in is findable |
| I-3, A-4, T-1        | The privacy line leaves the form and is always on the page; the hint is one string for every state                                                |
| I-4, T-4             | No count: "In your logs", or nothing                                                                                                              |
| A-1, T-2             | An answer waits for the refreshed page; `stale` blames nobody and names what was not saved                                                        |
| A-2, T-3             | Every moment names its focus target; Undo has its own rows and words, and is not offered where it must fail                                       |
| A-3                  | The whole page is off during a save, not one form                                                                                                 |
| A-5                  | The scan makes its own items; the states are listed                                                                                               |
| T-5                  | The runbook line keeps every check on the new name                                                                                                |
| P2s                  | Taken: messages, `not_found`, loading and title, composing, equal names, the Settings row, three more notice and runbook sentences                |
| Undo after an undo   | A asked to keep the button, I and T to drop it. Dropped: Rename is on the card, and takes focus                                                   |
| Two people, one name | The second person's Undo reverses the first's change. Rare; accepted                                                                              |

_Roadmap alignment (2026-12-24): advances `MOV-1`; gates nothing; a merge into an existing item stays with `MOV-1`'s later step, not here._

### `ID-1`'s six keep-open items

| #   | Item                                                 | Verdict                                                                                                                         |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile            | Holds: no column names either                                                                                                   |
| 2   | Every access decision via `getHouseholdScope()`      | Holds: the rename resolves its scope there                                                                                      |
| 3   | Two memberships is a Beta 0 invariant, not the model | Holds: the rename takes a scope, and assumes nothing about how many a person has                                                |
| 4   | Nothing pins an athlete to a household               | Holds: no new key. After a rename the logged name is the old one, so `ID-1`'s move must decide which name a moved history shows |
| 5   | No age-based permission logic                        | Holds: none                                                                                                                     |
| 6   | Household roles stay a shared const plus a CHECK     | Holds: any adult in the group may rename, as any may create                                                                     |
