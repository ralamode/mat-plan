# Beta 1 G1b, chunk 8 — the movement library's half of the weight work

> Backlog: [plan.md](../plan.md) row [`BETA1-G1`](../plan.md#beta1-g1). Spec:
> [beta-1-g1-first-invited-family](../specs/beta-1-g1-first-invited-family.md) § Chunks (chunk 8),
> C1–C5, K1, K3, K10, D5, assumption A2, § Delta 1 (C2, C4). Builds on
> [cat-3-after-the-fresh-start](./cat-3-after-the-fresh-start.md) § PR 4 (`CAT-3` A3),
> [mov-1-rename-movement](./mov-1-rename-movement.md) and
> [chunk 7](./beta1-g1b-chunk-7-migrations.md). Branch for this plan: `docs/beta1-g1b-chunk-8-plan`.
> Mutations: `1030`–`1049`, assigned for these six PRs. The first PR that adds a patch appends the block
> to the `migrations` entry in `packages/shared/src/program/fixtures/lanes.ts`, marked
> `// 1030–1049: board, 2026-12-23`.

## Where this sits

- **Pillar:** Logging & Measurement (the movement library), and the write path for the rename.
- **Milestone:** [Beta 1](../milestones/beta-1.md), gate 1, second half (G1b). This fills the
  Gantt's "Chunk 8 - catalog" bar.
- **This plan:** six PRs. Library corrections start reaching production, 17 movements change how they
  are logged, every library movement gets a load class and basis, and a group can rename an item it
  made.
- **Before it:** chunk 7's (a) for the retype, (b) and (c) for the load map. The other PRs wait on
  neither.
- **After it:** chunk 9, the weight screens and their writers.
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

| PR  | What                                                             | Waits for                                                                | Lenses on the PR (AGENTS.md → "Review by risk")                                                                                                 |
| --- | ---------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 8.1 | `CAT-3` A3: the seed updates library rows that differ (C4)       | The maintainer's rehearsal and go. No part of chunk 7                    | Seed row: db-safety, privacy, correctness; external read                                                                                        |
| 8.2 | The append-only check: a dated exception, and the load file (C3) | The maintainer's yes to the retype list; their verifier approval         | CI and guards row: correctness                                                                                                                  |
| 8.3 | The retype: source, correction and its inverse (C2)              | 8.1 and 8.2 on `main`; 7(a) seen applied                                 | Correction row: db-safety, privacy, correctness; external read                                                                                  |
| 8.4 | The reviewed load class and basis for all 626 (C1)               | 8.1–8.3 on `main`; 7(b) on `main`; 7(c) seen applied; the reviewed sheet | Seed row: db-safety, privacy, correctness; external read                                                                                        |
| 8.5 | `MOV-1`, packages: the rename writer, its schema and reads (C5)  | Nothing                                                                  | Write path and contract-shape row, correctness and architecture; external read. Privacy too, as it changes what an old typed name shows (three) |
| 8.6 | `MOV-1`, web: the screen and its action (C5)                     | 8.5; the maintainer's verifier approval                                  | Screen row: `ux-reviewer` three times before building. Action row: correctness, architecture; plus security for the DAL; external read          |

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

**D2 — The retype list is 17 movements** _(proposed; the maintainer approves it before 8.2 opens)_:

| From → to                      | Movements                                                                                                                                                                                                  | Count |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `distance` → `weight_distance` | `farmer's_carry`, `trap-bar_carry`, `suitcase_carry`, `uneven_carry`, `front-rack_carry`, `overhead_carry`, `sandbag_bear-hug_carry`, `sled_push`, `sled_march`, `sled_drag`, `rope_sled_pull`, `sled_row` | 12    |
| `time_sets` → `weight_time`    | `weighted_plank`, `farmer's_hold`, `suitcase_hold`, `plate_pinch`, `goblet_squat_hold`                                                                                                                     | 5     |

Each needs a weight to be the movement its name says. **Left alone, on purpose:** `partner_carry`
(the load is a person), `band-resisted_sprint` and `pallof_hold` (a band has no weight to type),
`spanish_squat`, `wall_sit` (unloaded as written) and `walk` (a duration, and no type holds a weight
with a duration). Weight can still be added to these from the ⋯ More menu in chunk 9 (spec D1).
Changes from `reps` to `weight_reps` are out of scope: the spec names only the two new types, and
those movements already have weighted twins.

**D3 — The exception lives in the check itself**, as a constant list of dated records, each
`{ date, file, slug, field, from, to }`. It passes only that exact change on that exact slug.

- The check is a verifier path, so widening the exception always needs the maintainer.
- `verifiers` runs `main`'s copy of the check, so the list must be on `main` before the PR that uses
  it. That is why 8.2 is its own PR.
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
and the correction the seed's log shows 17 skipped rows. That is expected, and 8.3's runbook text says
so. If 8.4 merges in that window, those 17 get their class on the first push after the correction.

**D6 — The rename follows `MOV-1`'s plan, minus the merge** (C5 asks for the rename only). What `main`
changed under that plan is in § PRs 8.5 and 8.6.

## PR 8.1 — `CAT-3` A3: library corrections reach a database that already has the row

The design is the ten approved points of
[cat-3-after-the-fresh-start § PR 4](./cat-3-after-the-fresh-start.md#pr-4--a3-the-upsert), built as
written. What this plan adds or changes:

- **The plan's line numbers date from a 587-entry library.** The builder finds each place by symbol
  (`seedCatalog`, `movementIsCatalog`, `assertOnlyLibraryRowsAdded`), and re-lists the false
  documentation lines of its point 9 from `main` before editing them.
- **The rows it compares are read in one query, by slug, inside the transaction.** An update names
  the row by id and repeats `household_id IS NULL AND modality IS NOT NULL` in its `WHERE`.
- **C4's test** (§ Delta 1): seed a database, change a copy of the library in memory (a name, the
  equipment, the primary muscle), seed again, and compare every library row and join row. The changed
  entry's row matches, and every other row's `updated_at` has not moved.
- **`migrate.yml`'s header comment is false after this PR.** It is a workflow file and a verifier
  path. If the edit would hold the PR up, it goes in 8.2, which waits for the maintainer anyway.
- **Timing:** the maintainer's answer to Q5 there was "after the trial week". The board confirms the
  week has ended, or gets the maintainer's earlier go, before the merge.
- **Files:** `packages/db/src/seed.ts`, `seed.test.ts`, `scripts/seed.ts`,
  `scripts/verify/catalog.ts`, `scripts/verify/seed.ts`, mutations `1030`–`1035` and the re-cut
  `505` and `510`, `docs/features/movement-catalog.md` (invariants 4 and 6), `catalog-data.md`,
  `docs/lessons.md`, `docs/runbooks.md`, `AGENTS.md`'s seed line, and two docblocks.

## PR 8.2 — the append-only check learns two things

`.github/scripts/check-catalog-append-only.mjs`:

1. **`FILES` gains `load.json`.** A file absent from both the base and the head is skipped today, so
   this is inert until 8.4 adds the file. `load.json` is compared like the other two: a slug's class
   and basis cannot change once shipped, and new slugs may be added.
2. **`DATED_CHANGES`**, the 17 records of D2, dated the day the maintainer approves them.
   `appendOnlyIssues` stays a pure comparison; `main()` drops an issue only when a record matches its
   file, path, old value and new value exactly. To make that possible the function returns the path
   and both values beside the message.

Tests, in `packages/shared/src/catalog/approvals.test.ts`, which already runs the script against a
scratch repository:

- a listed change passes; the same slug to a third type fails; the reverse change fails; an unlisted
  slug fails; a listed slug removed fails;
- a listed change in `approved.json` fails, because a record names its file;
- a class changed in `load.json` fails, a new slug passes;
- the list is exactly the 17 slugs, 12 and 5, and each `from` is the type `shipped.json` holds or,
  after 8.3, its `to`.

`.github/scripts/changed-scopes.test.sh` pins the data directory to this script's file list, and its
expectation gains the new file. The PR amends the approved A3 plan's point 5 with a dated note: a real
type change is a new movement, **except** the dated list (C3).

## PR 8.3 — the retype

**The source.** The 17 entries' `trackingType`, in the batch files that hold them; their 17 lines in
`shipped.json`, edited in place under 8.2's exception; and 17 new approval lines under the next batch
number in `approved.json` (17 today). No other field of an entry changes. `unitDefault` is null on
all 17 and stays null: which weight unit a new carry starts with is chunk 9's.

**One list, two uses.** `packages/db/scripts/corrections/retype-2026.ts` holds
`{ slug, from, to }` for the correction. A test compares it with the check's `DATED_CHANGES` and with
the entries' current types, so the three cannot disagree.

**The correction,** `retype-loaded-carries-and-holds`, copies `deleteLegacyMovements`' structure:

- **Dry run** prints how many library rows sit at the old type and at the new one, per type, how many
  stored weights it found (below), and the exact `EXPECT_…` line. It prints counts only.
- **`--apply`** reads `DATABASE_URL_UNPOOLED` only, through `correctionTargetUrl`. In one transaction,
  with local timeouts, it:
  1. checks that `movements_tracking_type_check` admits both new types, and refuses if not (7(a) has
     not been applied);
  2. selects the rows `FOR NO KEY UPDATE`: slug in the list, `household_id IS NULL`,
     `modality IS NOT NULL`, `deleted_at IS NULL`. This lock does not block a ✓, whose foreign key
     takes only a key-share lock on the movement;
  3. compares the locked rows with `EXPECT_RETYPE_DISTANCE=12` and `EXPECT_RETYPE_TIME_SETS=5`;
  4. refuses if any set or prescription of these movements, hidden ones included, already stores a
     weight in `primary` or `load`. No current writer stores one there for these types, so the count
     should be 0. If one exists, the retype would change what it means, which C2 forbids;
  5. updates by locked id, with the old type repeated in the `WHERE`, sets `updated_at = now()`, and
     checks the number written.
- **All or nothing.** All 17 at the old type: apply. All 17 at the new type: refuse with "already
  applied" (C2: "a second run shall be refused"). Anything else, a missing row included: refuse and
  print the counts.
- **Its departure from the corrections rules** is written in their README, as `deleteLegacyMovements`
  did: it targets by slug within the library, not by `public_id`, because each database mints its own
  ids for library rows.

**The inverse,** `undo-retype-loaded-carries-and-holds`, ships in the same PR. It has the same
structure with `from` and `to` exchanged, and refuses once any set or prescription of the 17 stores a
weight in `primary`, `load` or `added`, since the old types have no field for it. In practice it can
be used until chunk 9's writers ship. It changes the database only. The source keeps the new type, and
the seed skips and counts the 17, which is harmless because every reader takes the type from the row
(`day-plan.ts`, `workout.ts`, `row-steps.ts`, `movement-options.ts`, `catalog-arm-option.ts`).

**Proof that nothing logged changes** (C2, § Delta 1), in `scripts/verify/catalog.ts`. On a database
seeded with the old types, log sets against a `distance` item and a `time_sets` item from the list,
with a prescription for each and one hidden entry. Read the day, the last-time values, the workout and
the month's export. Run the correction. Read again. Everything is equal except the type itself: the
slots, units, values, origins, prescribed text and export bytes. This rests on chunk 7's rule that a
new type reads exactly as its old one until chunk 9.

**The other proofs:** a household's own item with a listed slug is untouched; a soft-deleted library
row makes the correction refuse; a second `--apply` refuses; a planted weight makes it refuse; the
inverse restores every row, and refuses after a weight is written. Mutations `1036`–`1040`: the
household conjunct dropped; the old-type conjunct dropped; the stored-weight check dropped; the
inverse's check dropped; the count gate dropped.

**What a person may notice.** A program builder page that was open during the correction is refused on
save, because `save-workout.ts` compares the draft's type with the stored one. A reload fixes it. The
runbook text therefore says to run it when nobody is editing a program.

**After it is applied, the app must not be rolled back past 7(a).** An older build does not know the
new types, and fails on any day that shows one of the 17. If such a rollback is needed, run the
inverse first. The PR adds both sentences to the runbook, with one more: a database restored from a
backup older than the correction needs it run again.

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
- **The review sheet** is a comment on the PR with one row for each of the 80, giving the proposed
  basis and the reason from the movement's own steps, then a short list of oddities:
  `machine-assisted_pull-up` (its weight is help, not load), `uneven_carry` (two different weights;
  proposed `total`) and `front-rack_carry` (one or two bells). The derived classes are listed below,
  by group. The PR merges only when every row reads "lgtm", as a library batch does (`CAT-3` K9).

**Code:**

- `packages/shared/src/catalog/data/load.json`, exported raw from the data directory's `index.ts`,
  which keeps it out of the browser under the same rule as the library.
- `packages/shared/src/catalog/load.ts`: the strict zod schema over `LOAD_CLASSES` and `LOAD_BASES`,
  and `loadIssues(entries, load)`. It reports an entry with no line, a line with no entry, a class
  the type does not allow, a loaded class with no basis, and a basis on an unloaded one.
- **Which classes a type allows** is one constant in `packages/shared/src/movements.ts`, beside
  `LOAD_CLASSES`, taken from K10's table: chunk 9's "+ New item" reads the same one.
- **C1's test:** `loadIssues` is empty for the real library and for the test library, and each of its
  five reports is shown to fire on a planted bad line.
- The seed's library type gains `load`, so both libraries bring theirs. The test library's is a
  constant in `catalog/fixture.ts`, so chunk 9's tests have classes to read.
- `seedCatalog` inserts both columns, and compares and updates them with the rest.
- **Proofs** in `verify/catalog.ts`: a fresh seed leaves no library row without a class; a database
  seeded before this PR has every class after one more run, and a third run writes nothing; a
  household's row keeps NULL. Mutations `1041`–`1043`: the class left out of the insert; left out of
  the comparison; the update reaching a household's row.
- **`docs/features/catalog-data.md`:** a new batch now adds its lines to `load.json` too.

The classes among unloaded movements are low stakes. All four behave the same in G1b (a weight only
from ⋯ More), and one can be corrected under D4.

## PRs 8.5 and 8.6 — a group renames an item it made

[`MOV-1`'s plan](./mov-1-rename-movement.md) stands, with its decisions D1–D8 and acceptance M1–M11,
except where a row here says otherwise. It was written on 2026-10-23, and `main` has moved:

| That plan says                                                               | On `main` now                                                                                                                                                                  | So                                                                                                                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Write `isUniqueViolationOn`                                                  | `packages/db/src/writers/unique-violation.ts` has it                                                                                                                           | Import it                                                                                                                                                       |
| Wait for `movementNameSchema`, `movementNameKey`, `/settings`, session gates | All shipped                                                                                                                                                                    | No gate is left                                                                                                                                                 |
| Compare names with the old seed list                                         | The library is 626 reviewed entries with aliases                                                                                                                               | `catalog_name` compares against names **and aliases**, as `newItem` does, so the two answers agree                                                              |
| MOV-1a2: the day label reads the current name, in its own PR                 | Live program items already do. Three reads still show the name as typed: a removed item (`day-plan.ts`), the day's hidden list (`hidden-entries.ts`), and `lib/dal/entries.ts` | The first two move to 8.5 and the third to 8.6. One rule: the group's own item shows its current name; a library item shows what was logged. MOV-1a2 is dropped |
| `app/p/movement-actions.ts`, registered in `mutating-actions.ts`             | Actions are pinned in `apps/web/test/server-actions.json` and the action matrix                                                                                                | Both change in 8.6. They are verifier paths, so 8.6 needs the maintainer's approval                                                                             |
| Screen words "household"                                                     | Screens say "group"                                                                                                                                                            | All copy says group                                                                                                                                             |
| The export must stay byte-faithful                                           | [ADR 0009](../decisions/0009-retire-the-byte-faithful-csv-contract.md) retired that                                                                                            | A renamed item's past export rows show the new name, as the maintainer decided (2026-10-23). The hint on the screen still says so                               |
| MOV-1c, a merge                                                              | Not built                                                                                                                                                                      | Stays out. A name that already exists is refused, with the existing item named                                                                                  |

**8.5, packages.** `movementRenameSchema` and a zod response in the `rowResultSchema` form (AGENTS.md →
Server conventions); `renameHouseholdMovement`, one guarded `UPDATE` whose `WHERE` holds the public
id, `movementInHousehold(scope)`, `deleted_at IS NULL` and the name the person saw; the list of a
group's own items with their use counts; the two day reads. It records its check against
[ADR 0010](../decisions/0010-api-transports.md). Mutations `1044`–`1046`: the household conjunct
dropped; the seen-name conjunct dropped; a library item's as-typed name replaced.

A rename changes the item's slug. A listed library slug is refused as `catalog_name`, so a group's
rename can never put its own row in the way of a library movement.

**8.6, web.** `/settings/movements`, its action, and the third read. Before any code its PR refreshes
the plan's screen section (D7) against today's settings page and runs `ux-reviewer` three times, since
this is a new screen. Boundary tests: signed out, another group's item, a library item, a bad body, a
stale name, a replay.

**Privacy.** A rename overwrites the name and slug on the movement. The text first typed stays on each
logged entry until the athlete or the group is deleted, though the app no longer shows it. A person who
renames an item to remove something private would expect otherwise. So 8.5 adds this to the data
inventory and states it in the notice's "Movement names" passage, and 8.6's hint says it on the
screen. The erasure lane owns `docs/privacy/` and reads both lines.

## Privacy, for the rest

- **8.1 to 8.4 store nothing about a person.** They write library rows, which belong to no group. The
  `movements.load_class` and `load_basis` inventory lines are written by 7(c); these PRs write neither
  column on a group's own item.
- **8.1 changes a library name on past logs and in exports** when an entry's name was corrected. The
  PR records that the inventory and the notice's words on movement names were re-read.
- **Nothing printed can identify a group.** The seed and both corrections print counts. The number of
  stored weights is reported in a PR as "0" or "nonzero" only.
- **Copies of production.** 8.1's rehearsal branch is deleted in the same sitting. 8.3's restore
  branch is deleted when its result has been checked, with the date in the ledger.

## Maintainer steps

Each is asked for through the board.

| When                                                    | What                                                                                                                                                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before 8.2 opens                                        | Approve or edit D2's 17 movements                                                                                                                                                       |
| Before 8.1 merges                                       | Run the seed from the PR's head on a child branch of production, twice. The second run changes nothing. Then give the go                                                                |
| 8.2, 8.6                                                | Approve the verifier change                                                                                                                                                             |
| Before 8.4 merges                                       | Read the review sheet: 80 basis answers and the oddities                                                                                                                                |
| After 8.3 merges, and 7(a)'s build has served for a day | At a time nobody is editing a program: dry run; cut a restore branch, for reading only; `--apply` with the printed counts; run it again and see it refused; open a day that has a carry |

## Test plan

Each PR lists its own proofs above. `db:verify` runs on PGlite with one connection, so the
correction's lock is held by a pin on its source, as `deleteLegacyMovements`' is. The mutation proof
and the full suite run in CI. 8.6 adds its page to the accessibility scan at the narrow width, and
one rename spec.

## Risks / rollback

| Risk                                                                        | What holds it                                                                                |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| The first run of the upsert changes many rows at once                       | The rehearsal, counts in the log, and a skip in place of a throw                             |
| A bad library edit reaches every group on the next push                     | Batch review and its approval hash. The fix is another edit                                  |
| The retype changes the meaning of something logged                          | K1 keeps every value in its slot; the before-and-after proof; the refusal on a stored weight |
| The correction runs before 7(a), or on a build that does not know the types | It reads the constraint and refuses; the maintainer step waits a day after that build        |
| An app rollback after the retype                                            | The runbook: inverse first                                                                   |
| A wrong basis ships                                                         | The person's review of all 80. A later fix never touches logged weights (chunk 7 D1)         |
| The exception is used to retype something else                              | Exact from and to per slug, in a file only the maintainer can release                        |

Rollback is by PR. 8.1, 8.2 and 8.4: revert; the rows keep their last values, and nothing reads the
new columns before chunk 9. 8.3: the inverse correction. 8.5 and 8.6: revert; a renamed item keeps its
new name.

## Out of scope

- Any screen or writer for weights, and "+ New item"'s questions: chunk 9.
- Merging two items, retiring a library slug, and in-app library editing (`CAT-4`).
- A type for a weight with a duration (a loaded walk). No row asks for one yet.
- Backfilling a class on a group's own items: a missing class reads from the type (chunk 7, (c)).

## Open questions

1. **D2's list** (the maintainer): the 17 as proposed, or edited?

## Review-response log (adversarial panel)

_Round 1 pending: db-safety, privacy and correctness, and one external read, on this text. The rows
that owe them: a seed and a correction (db-safety, privacy, correctness, external); the write path and
a contract shape (correctness, architecture, external); a guard (correctness). Architecture is over
the cap of three for this plan and runs on 8.5's diff. 8.6's UX passes run on its refreshed screen
section, before it is built._

### `ID-1`'s six keep-open items

| #   | Item                                                 | Verdict                                                                                                        |
| --- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile            | Holds: no column names either                                                                                  |
| 2   | Every access decision via `getHouseholdScope()`      | Holds: the rename resolves its scope there                                                                     |
| 3   | Two memberships is a Beta 0 invariant, not the model | Holds: the rename takes a scope, and assumes nothing about how many a person has                               |
| 4   | Nothing pins an athlete to a household               | Holds: no new key. An athlete's entries keep the name as typed, so a history that moves later still has a name |
| 5   | No age-based permission logic                        | Holds: none                                                                                                    |
| 6   | Household roles stay a shared const plus a CHECK     | Holds: any adult in the group may rename, as any may create                                                    |
