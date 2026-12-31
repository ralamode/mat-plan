---
feature: Program writers and reads (FAM-1 lane P)
owns:
  - packages/db/src/writers/program/
  - packages/db/src/queries/program/
  - packages/db/scripts/verify/program.ts
  # Beta 1 chunk 0 PR 11: the program DAL and the four `actions*` files, from program-builder.md
  # (F16, Delta 2). Chunk 2w adds moveWorkout, changeDays and copyStarter here: the contract owner's PRs.
  - apps/web/lib/dal/program/
  - apps/web/app/programs/actions.ts
  - apps/web/app/programs/actions.contract.ts
  - apps/web/app/programs/actions.registry.ts
  - apps/web/app/programs/actions.test.ts
  # Chunk 2w 2w1: household setup (K13), the contract owner's.
  - packages/db/src/writers/setup/
  - packages/db/src/queries/setup/
  - packages/db/scripts/verify/setup.ts
  - packages/db/scripts/concurrency/setup.ts
  # Chunk 2w 2w10: copying the starter (K11).
  - packages/db/scripts/verify/starter.ts
  - packages/db/scripts/concurrency/starter.ts
  # Beta 1 G1 chunk 2w 2w6: Move day's proofs, its races, and the world every race case starts from.
  - packages/db/scripts/verify/move-workout.ts
  - packages/db/scripts/concurrency/moves.ts
  - packages/db/scripts/concurrency/fixture.ts
  - apps/web/app/setup-actions.ts
  - apps/web/app/setup-actions.registry.ts
  - apps/web/app/setup-actions.test.ts
  - apps/web/lib/dal/setup/
---

# Program writers and reads

**Read this before adding or changing how a program, a workout, a week or an assignment is written
or read.** This is **lane P** of the [FAM-1 plan](../plans/fam-1-family-program.md) (§5, "Lane P").

## What this is

A parent builds a program: named workouts of items, a week of slots, and who is on it. These are
the writers that store it and the reads the builder's screens load. They start when the plan's
migration 4b is applied.

🚧 **Written at step 0b, before the lane's first step.** It names the lane's directories and the
rules it starts under. Each step below adds its files, its diagram and its invariants here.

## The map

| Step     | Adds                                                                                                                                   |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 6a-i     | `writers/program/{create-program,rename-program,program-name}.ts` ✅                                                                   |
| 6a-ii    | `writers/program/{save-workout,shift-band,index}.ts`; `queries/program/workout.ts` ✅                                                  |
| 6a-iii-a | `queries/program/movement-options.ts`; `writers/program/new-item.ts` (contract change C8) ✅                                           |
| 6a-iii-b | `writers/program/copy-workout.ts` (`copyWorkout`, C15) ✅                                                                              |
| 6b       | `writers/program/save-week.ts`; `queries/program/week.ts` ✅                                                                           |
| 6c-i     | `writers/program/assign.ts` (put on, C15's reopen); fills in `writers/program/seed-fixtures.ts`                                        |
| 6c-ii    | `queries/program/{program-view,program-list,athletes}.ts`; `programWorkoutIds` in `exists.ts`                                          |
| 6d-i     | `writers/program/take-off.ts` (Take off); `lockProgram`, `lockAthletes` shared in `assign.ts`                                          |
| 6d-ii    | `writers/program/reorder-programs.ts` (an athlete's program order); `placeAssignments` in `assign.ts`                                  |
| 6d-iii   | `putOn`'s placement in `assign.ts` (D41): a new program by the Programs list, a reopen at its old place; `PARK_IDX` in `shift-band.ts` |

## Files

| File                                                    | What it is for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/program/create-program.ts`     | `createProgram`: a program is a TEMPLATE block, created by naming it. Replay first, then the name, then a free slug.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `packages/db/src/writers/program/rename-program.ts`     | `renameProgram`: `not_found` (any block that is not this household's live template), then `name_taken`, then the name and a new slug.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/src/writers/program/program-name.ts`       | What both share: `programNameTaken` (folded, live templates only), `freeProgramSlug` (`-2`, `-3`… past every live block) and `lostSlugRace`, which recognises the race by `schema.ts`'s `PROGRAM_BLOCK_SLUG_UNIQUE_INDEX` (FAM-1 step 5).                                                                                                                                                                                                                                                                                                                                                                             |
| `packages/db/src/writers/program/save-workout.ts`       | `saveWorkout`: the editor's full draft. Matches rows by `prescriptionClientId` (D19), hides gone cards, places through the band. It takes `keptWeights` and does not read it yet ([program-contract.md](./program-contract.md) invariant 46).                                                                                                                                                                                                                                                                                                                                                                         |
| `packages/db/src/writers/program/save-week.ts`          | `saveWeek`: the week editor's full week. A slot keeps its row while its workout stays on that day; a gone slot is hidden; places go through the band.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/src/writers/program/refuse.ts`             | `refuse`: the writers' typed refusal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/src/writers/program/shift-band.ts`         | `shiftIntoBand`: move a set of placed rows out of the way (`idx + SHIFT_BAND`) so their final places can be written.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `packages/db/src/writers/program/index.ts`              | The writers behind `ProgramActions`, and the item rename, by name: what `packages/db/src/index.ts` publishes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `packages/db/src/queries/program/exists.ts`             | `programIn`, `workoutIn`, `workoutInHousehold` (a workout of any of the household's live programs, for a caller with no program id: 7a-ii's copy, 12b), `programWorkoutIds` (a program's live workout ids in one read, two queries, for the week's scope-miss report, 6c-ii), `programIdsIn` (which of several ids are live programs, one query; 15c's order report, after an `invalid`): scoped existence (and `liveProgramBlockId`, the program's internal id for a read, not published), for the DAL's scope-miss report after a `not_found` and for 7b's pages.                                                   |
| `packages/db/src/queries/program/program-list.ts`       | `readProgramList`: the household's live programs, in the order they were made, each with the athletes on it as of `today`. Deep-equals `programs-list` and `programs-list-archived-athlete`. `readProgramsByAthlete`: each live, not archived athlete's current programs, by public id, each with its placing row's `activeFrom` and `activeTo` (Home's tiles, 15 PR 3, which say "starts {day}" and "last day today" from them).                                                                                                                                                                                     |
| `packages/db/src/queries/program/program-view.ts`       | `readProgramView`: the program page: who's on it, the candidates, the workouts (item counts, weekdays, a copy's source and day in the household's zone), the week, the other programs. Deep-equals `family-program` and the four other `ProgramView` fixtures (`family-program-archived-athlete` from C36). Each athlete's since and last day come from the placing row `currentPrograms` returns (ADR 0007 Amendment 5, lane E's #601), never a re-derived rank rule.                                                                                                                                                |
| `packages/db/src/queries/program/schedule-facts.ts`     | `scheduleFacts`: where athletes' workouts are due, as the contract's `ScheduleFacts`: one statement for every athlete asked about (invariant 28).                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `packages/db/src/queries/program/athletes.ts`           | `athletesOnPrograms`: the household's live, not archived athletes, each with their current programs in their own order, through the day page's `dayAssignments` and `currentPrograms`. `current` is `CurrentProgram[]`: each with its placing row's `activeFrom` and `activeTo`.                                                                                                                                                                                                                                                                                                                                      |
| `packages/db/src/queries/program/workout.ts`            | `readWorkoutDraft`: a saved workout as the editor loads it. Deep-equals the contract's `heavy-a-draft`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `packages/db/src/queries/program/week.ts`               | `readWeek`: a program's week as `WeekDraft['days']`, every weekday present, live slots of live workouts in order.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `packages/db/src/queries/program/movement-options.ts`   | `movementOptions(exec, scope, library)`: every item the household can pick: the catalog arm first (every live library row, `movementIsCatalog()` alone since CAT-3 PR 2, so a global row which has no modality is never listed), then its own live items no catalog slug shadows, used or not. Each catalog-arm row is built by `catalogArmOption`. `library` is required and chosen only in the DAL (`apps/web/lib/dal/catalog-library.ts`, `CATALOG_LIBRARY`), so `newItem` (which takes the same argument) and the picker match one list (K23); since A2-ii `lib/env.ts` names it (K29).                           |
| `packages/db/src/queries/program/catalog-arm-option.ts` | `catalogArmOption(row, libraryEntry, tables)`: the one mapping from a catalog-arm row to its option (two cases, own test): the row's identity, the library's aliases, supervision and `hasInstructions`, and the tables' taxonomy, never `null` (P11-ii-b: `catalogTaxonomyRows` reads the listed ids only, `catalogTaxonomyOf` parses, orders by the vocabulary, throws on an unlisted id, and answers a row with no join rows with no equipment and no muscles).                                                                                                                                                    |     |
| `packages/db/src/writers/program/new-item.ts`           | `newItem`: selects the item a name already names (`existingItem`, then the slug), with its stored name and own type; else makes a household item typed as asked.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `packages/db/src/writers/program/movement-rename.ts`    | `renameHouseholdMovement` (`MOV-1`): a group renames an item it made. What a change to it must keep: [write-path.md](./write-path.md) → "A group renames an item it made".                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `packages/db/src/writers/program/household-items.ts`    | What `newItem` and the rename share: `lockHouseholdItems`, and `itemAlreadyNamed`, the rename's name check.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `packages/db/src/writers/program/copy-workout.ts`       | `copyWorkout`: an independent copy of a workout into one of the household's programs, named by C15, with frozen provenance, optionally onto weekdays.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/src/writers/program/seed-fixtures.ts`      | `seedProgramFixtures`: the test seed's fixture programs (`SEED_FIXTURES=1` only), built with the real writers, and the seed's athletes on them. A program the household already has, by its fixed `client_id`, is left as it is. The world resolves over the library the seed wrote (`library`, CAT-3 K29; mutation 601). Each program is written by `writeWorldProgram`, below.                                                                                                                                                                                                                                      |
| `packages/db/src/writers/program/write-world.ts`        | `writeWorldProgram`: one program of a fixture `World` into a household through `createProgram`, `saveWorkout` and `saveWeek`, with nobody on it. Every item is resolved first, by the caller’s `itemFor`, so an item that can’t be used writes no program. Two callers: the test seed (by name) and `copyStarter` (by library slug).                                                                                                                                                                                                                                                                                  |
| `packages/db/src/writers/program/copy-starter.ts`       | `copyStarter`: The Daily Five into a household as its own program, once (K11; invariant 29).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `packages/db/src/writers/program/seed-e2e.ts`           | **Not a contract fixture.** The test seed's one program for lane C's Change e2e: Athlete Four on it from `SEED_E2E_START_DAY`, its own fixed past day, Heavy A ("Morning") then Heavy B ("Evening") on every day of the week. A small world, seeded by `seed-fixtures.ts`' same function.                                                                                                                                                                                                                                                                                                                             |
| `packages/db/src/writers/program/assign.ts`             | `putOn`: athletes onto a template program from today or tomorrow, one row in its Programs-list place (a reopen at its old place, D41) and all seven weekday rows, each dated `effective_from` = the start day (Beta 1 chunk 2w 2w4); already on is skipped; a last day of today is reopened on the same row. Also the shared helpers: `lockProgram` and `lockAthletes` (used by `takeOff` and the reorder too), and `openAssignments` and `placeAssignments`, the one band writer of an athlete's order. It takes `keptWeights` and does not read it yet ([program-contract.md](./program-contract.md) invariant 46). |
| `packages/db/src/writers/program/take-off.ts`           | `takeOff`: removes a start not begun, or begun today with nothing logged under it (`lastDay: null`); otherwise ends the stretch today (`lastDay: today`). A replay answers the same (decided 2026-11-18).                                                                                                                                                                                                                                                                                                                                                                                                             |
| `packages/db/src/writers/program/reorder-programs.ts`   | `reorderPrograms`: the athlete's full order, a permutation of their `currentPrograms` (a different set is `invalid`, which also covers a list made stale by a put on, take off or midnight; two reorders of one set: the last one wins), written by `placeAssignments`; a program ending today keeps its row; an unchanged order writes nothing.                                                                                                                                                                                                                                                                      |
| `packages/db/src/queries/program/index.ts`              | The lane's reads, by name: what `packages/db/src/index.ts` publishes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/scripts/verify/program.ts`                 | The lane's `db:verify` proofs. Its header lists what each step owes and how to compare a read with a fixture.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/app/programs/actions.ts`                      | The builder's Server Actions (7a-i: create, rename, save a workout; 7a-ii: week, copy, new item; 15: Put on, Take off); each one's steps are in the module's header. Only a page under `app/programs/` imports it (since 7b-i).                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/app/programs/actions.registry.ts`             | Each action's refusal set and scope, read by the boundary matrices ([write-path.md](./write-path.md) invariant 1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `apps/web/lib/dal/program/writes.ts`                    | One function per write: the caller's scope, then lane P's writer inside `quietDbErrors`. A `not_found` for an id the input carries goes through its `report-miss.ts` report. Put on and Take off take `today` from their action, and so does `reorderHouseholdPrograms` (15c PR 2, called by the day page's `reorderProgramsAction`).                                                                                                                                                                                                                                                                                 |
| `apps/web/lib/dal/program/new-item-lock.test.ts`        | Through the recording pool, the order `newItem` emits: `begin`, then the transaction-local `lock_timeout` (`set_config(…, true)`, bound to `LOCK_TIMEOUT`), then the household-items lock, whose statement reads the household row `FOR KEY SHARE` (an erasure mid-call is `not_found`). `db:verify` proves the setting is set and the lock mode; only the emitted SQL shows the order.                                                                                                                                                                                                                               |
| `apps/web/lib/dal/program/reads.ts`                     | `getProgramList`, `getProgramView` (7b-i, primitive arguments for `cache()`), `getProgramEntry` (7b-ii: one entry of the list, by the id lower-cased), `getProgramsByAthlete` (15 PR 3: Home's tiles, `null` with no household) and `getWorkoutDraft`: the editor's read. A non-uuid id is `null` with no query; a miss is reported; the read goes through `quietDbErrors`, as the writes do.                                                                                                                                                                                                                         |
| `apps/web/lib/dal/program/report-miss.ts`               | `reportProgramMiss`, `reportWeekMiss`, `reportCopyMiss`, `reportAssignMiss` (15), `reportOwnItemMiss` (`MOV-1`, a movement's id), `reportAthleteMiss` (15c, the athlete alone; the same athlete probe as Put on's), `reportOrderProgramMiss` (15c, an `invalid` order's first foreign program; `programIdsIn`, one query for every id): on a miss only, which id missed the household, reported once through `reportScopeMiss`.                                                                                                                                                                                       |
| `apps/web/lib/dal/program/own-items.ts`                 | The rename screen's two calls (`MOV-1`): `listOwnItems`, four fields per item (never the count of uses or the date), and `renameOwnItem`, which reports a `not_found` once. The picker leaves out an item a library movement shadows, so this list is the only place to find one.                                                                                                                                                                                                                                                                                                                                     |
| `apps/web/lib/dal/program/revalidate.ts`                | `refreshPrograms`, `refreshAssignment` and `refreshItemNames` (`MOV-1`: a rename also reaches the rename screen and every athlete's day): what a program write revalidates (15c PR 2 moved them out of `app/programs/actions.ts`, unchanged). The builder's actions and the day page's Program order both call them, after a success only. `PROGRAMS_PATH` comes from `lib/program-routes.ts` (contract-owned since BETA1-G1 chunk 0 PR 13), as it does in `actions.test.ts`.                                                                                                                                         |
| `packages/db/src/writers/setup/owed.test.ts`            | The `it.todo` list of what the `create-household` correction (13+ PR 5b) and the join writer owe the 13+ statement (13+ PR 3, migration 0037; setup's own lines are proved since 13+ PR 5). Delete a line in the PR that writes its test. Added by the migrations lane under a board grant (lane/migrations/a13m-setup-owed).                                                                                                                                                                                                                                                                                         |

Since `DX-21` PR 1 the matrices in `app/programs/actions.test.ts` and `app/setup-actions.test.ts` (setup answers its replay before the writer: `replay: 'before-writer'`) also run the bad-body and replay rows: each binding names one broken key and its whole refusal (`invalid`), and lists its writers with their replay answers (`writer(fn, answer)`). The rows and the pinned lists: [write-path.md](./write-path.md) invariant 1.

## Invariants

1. 🔴 **The lane's files go in these three paths and nowhere else.** (Since Beta 1 chunk 0 PR 11 this
   guide also owns the program DAL and the four `app/programs/actions*` files, and chunk 2w's
   writers and actions are the contract owner's PRs. Since chunk 2w's 2w1 it also owns household
   setup: `writers/setup/`, `queries/setup/`, `lib/dal/setup/`, the action module
   `app/setup-actions.ts` with its registry and test, and setup's `db:verify` and race modules; see
   invariant 27.) It never edits `seed.ts`,
   `writers/ownership.ts` or `schema.ts` (plan §5): those are lane A's. A column the plan missed is
   a **column request** to lane A, added expand-only in its next migration (plan §6). The one
   exception is a **seam turn the board grants**: 6a-ii's line in `packages/db/src/index.ts` and its
   case in `apps/web/test/program-tables-stay-dark.test.ts`, and (board, 2026-11-17) that test's
   allowance for `lib/dal/day/` to import `workoutInHousehold` alone (since 2026-11-20 both are
   rows of `ALLOWED_IN` in `apps/web/test/program-imports.test.ts`, which also asserts the two
   barrels publish only by `export { … } from`); and (board, 2026-11-19) the
   e2e athlete's lines in `packages/shared/src/seed-ids.ts`, `packages/db/src/seed.ts`,
   `packages/db/src/index.ts`, `packages/db/scripts/verify.ts` and `packages/db/scripts/verify/schema.ts`.
2. 🔴 **A read deep-equals the contract's fixture.** Seed the state the fixture describes, run the
   query, and compare through `scripts/verify/normalize-fixture.ts`: `workout` with `heavy-a-draft`
   (6a), `program-view` with `family-program` (6c). The shapes and fixtures are
   [the contract's](./program-contract.md); a shape that is wrong or short is a contract change,
   not an edit here.
3. **Every proof goes in `verify/program.ts`**, never in `verify.ts` or another lane's module.
4. **Start on open, merge on applied** (plan §6). A step may be written on top of an open PR it is
   gated on; it merges only when that gate has merged and, for a migration, been observed applied.
5. **[write-path.md](./write-path.md)'s invariants still apply to these files**, though the guide
   gate no longer sends a PR there: ownership proven by `public_id` inside the query (2), the
   writer shared with `db:verify` (3), idempotency by a client id, a database UNIQUE and
   `ON CONFLICT` (5), and a create that is replay-first with a named conflict target (12).
6. 🔴 **Every writer behind a `ProgramActions` member (or `DayActions.reorderPrograms`) takes `input: unknown` and parses it with the
   contract's schema**, answering `invalid`; it never throws for a refusal (`ProgramActions`: "None
   throws for a refusal"). Its refusals come in the preview fake's order
   (`apps/web/app/design/program/fakes.ts`), so a screen sees the same answer on the preview route
   and in production. **Each is correct on a bare `db`**: the DAL need not wrap it in a transaction.
7. 🔴 **A create answers its replay before any check** (invariant 5): `createProgram` looks up
   `clientId` first, so a retry is never told its own name is taken (mutation
   `create-checks-name-before-replay`). Its name check also leaves out its own `clientId`, for a retry
   that races its first attempt; that interleaving is not yet staged (`program-name.ts`). A replay of
   a program removed since answers `not_found`; the key is spent.
8. **Program names are compared folded, among live TEMPLATE blocks only** (plan D5). The seeded
   block's name is not a program's; its **slug** still is, since `uq_program_blocks_household_slug`
   spans both kinds (D9; mutations `program-name-not-folded`, `program-slug-counts-removed`,
   `program-slug-ignores-household`). **A rename re-slugs**, so a renamed program keeps no trace of
   its old name (mutation `rename-slug-counts-itself`).
9. **Two races are accepted, and written on the functions.** Two names written at the same moment
   (creates or renames of different programs) can both pass the name check. Two writes that pick one
   slug at the same moment: the loser fails the slug index, and `lostSlugRace` answers it (a create's
   replay, or `retry`) instead of throwing. PGlite has one connection, so neither interleaving is
   staged by two connections; `verify/program.ts` stages the slug race on one by writing the
   colliding row as the writer opens its savepoint (mutations `rename-lets-slug-race-escape`,
   `create-lets-slug-race-escape`).
10. 🔴 **A save is the workout's full state, matched by card** (D19). A card's
    `prescriptionClientId` keeps its row, and so the entries logged against it, whatever its place;
    a gone card is hidden with its quantities, never deleted; a swapped item arrives under a new id
    (the editor mints it), so its old row is hidden and a new one written. A known id under another
    item, or a hidden card's id, is `invalid`. Quantities are matched by place `(prescription, slot)`,
    so a replayed save adds no row, hidden ones included (mutation
    `quantities-replaced-every-save`).
11. 🔴 **Places go through the band** (`shift-band.ts`; mutation `save-skips-the-band`):
    `uq_prescriptions_workout_idx` is checked row by row, so two cards swapping places collide
    unless every placed row first moves to `idx + SHIFT_BAND`. 6b's week uses the same helper, and an athlete's program order goes through ONE writer on top of it, `placeAssignments` (`assign.ts`), shared by `putOn` and 6d-ii's `reorderPrograms`: it reads the athlete's open rows with the order index's own predicate (no block join, so a hidden program's open row is placed too) and writes only rows whose place changes. Its `where` is required (an unscoped one would move every household's rows), and ⚠️ a table placed through it must not CHECK an upper bound on `idx`.
12. **Every refusal comes before the first write**, and the whole save is one transaction (a
    savepoint inside the caller's). 🔴 **Its locks, the order every writer touching a program keeps:** the block `FOR NO KEY UPDATE`, then the program's workouts `FOR NO KEY UPDATE` in id order, then prescriptions, then quantities, then the week's slots (`block_day_workouts`). `saveWeek` takes the block lock alone: it writes no workout row. **Every writer of `program_assignments` takes the athlete's `profiles` lock (after the block, if it takes one) before it reads or writes that athlete's rows.** `putOn` takes the block, then the athletes' `profiles` rows `FOR NO KEY UPDATE` in id order, so two put-ons of one athlete number their order one after the other (6d-i's take off takes the same two, through the shared `lockProgram` and `lockAthletes`; 6d-ii's reorder takes the profile alone, since it writes no program's rows; reviewed, not proven: PGlite has one connection). The block lock serialises every save of one program, creates included, so a double tap of a new workout is a replay and two new workouts cannot both take one name; `NO KEY UPDATE` still lets a foreign-key check (`FOR KEY SHARE`, a ✓ naming the workout) through. No gate proves a wait: PGlite has one connection. **`copyWorkout` also takes `KEY SHARE` on one workout of another program, after its target's block (invariant 18)**: a writer that takes `FOR UPDATE` on a workout, deletes one, or changes its `id`, `public_id`, `block_id` or `client_id` re-reads 18 first. Items must be available to the household (mutation
    `save-takes-any-households-item`) and of the type the draft says; a type's fields are
    `TRACKING_TYPE_FIELDS`' (Reps a whole number 1 to 1000; at most one quantity, in the type's slot
    and units); supersets are neighbours, numbered 1..n, at least two, with the rest on the last.

```mermaid
flowchart TD
  P[parse saveWorkoutSchema] -->|fails| I1[invalid]
  P --> S{supersets and item fields well formed?}
  S -->|no| I1
  S --> B[block FOR NO KEY UPDATE, live template of the household]
  B -->|none| N[not_found]
  B --> W[the program's workouts FOR NO KEY UPDATE: self by public id, or by client id for a new one]
  W -->|unknown or hidden| N
  W -->|new, program full| L[limit_reached]
  W --> T{another live workout with the folded name?}
  T -->|yes| NT[name_taken]
  T --> M[items: available to the household, of the draft's type]
  M -->|unknown| N
  M -->|wrong type| I1
  M --> R{a card's id known under another item, or hidden?}
  R -->|yes| I1
  R --> X[write: workout, hide gone cards and their quantities, shift into band, place and update or insert each card, quantities by slot]
  X --> OK["ok, workoutPublicId"]
```

13. **The reads take ids from URLs and answer a malformed one as a miss** (`null` or `false`), never
    a `22P02`. `not_found` from a writer is one answer for a program, workout or item that missed;
    the DAL that wants to say which calls `programIn` / `workoutIn`.

14. ⚠️ **Trap, latent: an item that is hidden later.** `readWorkoutDraft` joins `movements` without
    `deleted_at`, so a card whose item was hidden still loads, while `saveWorkout` requires every item
    to be available (`movementIsAvailableTo`) and answers the whole save `not_found`. Nothing hides a
    movement today. The step that first does (RETIRE-1) decides: check availability only for new cards
    and changed items, or drop such cards from the read.

15. **A writer reads its ids from the parsed draft, and the parse has already lower-cased them**
    (contract change C25, [program-contract.md](./program-contract.md) invariant 26). Postgres
    compares a uuid in any case and answers in lower case, while a writer's maps and `===` do not,
    so one spelling has to hold from the parse on. `saveWorkout` did this itself until C25 and no
    longer does; do not add a second lower-casing or a second "no two the same" check to a writer,
    and do not read an id from the raw `input` after parsing it. The two 6a-ii proofs (an upper-case
    save, and two cards whose ids differ only in case) still run the writer against the database;
    mutation patches `142` and `143` now break the schema to redden them.

16. 🔴 **A week is saved whole, matched by (weekday, workout)** (6b). A slot keeps its row while its
    workout stays on that day; only its place and label change, together when both do
    (`week-moved-slot-keeps-old-label`). A slot taken off a day is hidden **before** anything is
    placed, so one save can take a slot off and fill its place (`week-keeps-a-removed-slot`,
    `week-hides-gone-slots-last`); the workout can go back on that day later as a new row. Only the
    program's own slots are read and written (`week-reads-every-blocks-slots`). A week saved
    unchanged writes nothing, proved by `ctid`, since `updated_at` cannot see a rewrite inside one
    transaction (`week-rewrites-kept-slots`, `week-replaces-every-slot`). Moved slots, and only
    those, go through the band (`week-skips-the-band`, `week-band-moves-unmoved-slots`); added slots are inserted after that, so a slot can go in front of a kept one (`week-inserts-before-the-band`). A moved or relabelled slot is stamped with `updated_at` (`week-move-skips-the-stamp`).
    **Refusals, in the preview fake's order:** `once_per_day` when a day names a workout twice,
    whatever else is wrong with the draft and also when the ids differ only in case (after a refused
    parse, shared `weekRepeatsAWorkout`, the fake's own rule: `week-repeat-loses-to-other-errors`); then `limit_reached` for a day past
    `MAX_DAY_SLOTS` (`weekExceedsDaySlots`, C35, the contract's invariant 30); then `invalid` (the schema); then `not_found` (the program, or a workout that is not one of its live workouts:
    `week-takes-any-programs-workout`, `week-takes-a-hidden-workout`). `readWeek` leaves out a hidden
    workout's slot (`week-read-shows-a-hidden-workout`), and saving the week as read hides it.
    ⚠️ **An accepted race:** a ✓ checks `isScheduledOn` unlocked, so a `saveWeek` that takes the
    workout off that day can commit between the check and the entry. The log keeps a real entry, and
    the day resolver already shows a logged workout that left the week. A lock would make every ✓
    wait on program saves.

17. 🔴 **`newItem` never makes a second item for a name the household already has** (6a-iii-a;
    contract change C8). It asks the picker's own rule first (`existingItem` over `movementOptions`: the same name key, a catalog alias, or an abbreviation that spells the item, `db row` for Dumbbell row, C30), then the resolver's slug (an available
    catalog row the picker does not list), and only then makes a household item. A selected item
    answers with **its stored name and its own type** (D25: nothing retypes an item). So the read
    must list **every** live household item, used or not (maintainer, 2026-11-17), or an item made
    and not yet used could be added again under a re-spelled name (mutations
    `options-list-shadowed-items`, `options-list-hidden-items`, `options-list-any-households-items`,
    `new-item-skips-the-pickers-rule`, `new-item-returns-the-typed-name`, `new-item-skips-the-slug`, `new-item-drops-the-catalog-tie-break`, `new-item-slug-answers-the-typed-name`, `options-household-items-unsorted`, `new-item-answers-the-asked-type`, `new-item-slug-reads-household-first`). Since C30, an item's own name ranks before another item's alias: a household item literally named `RDL` is what `RDL` means in that household, and the catalog's Romanian Deadlift is found by its own name. The list is ordered by folded name in code, not by the database's collation. What the picker shows, and in what order, is the DAL's (`apps/web/lib/dal/program/picker.ts`, lane B's 7a-ii): every catalog row this read returns, plus the household's own. `newItem` checks against this same read, so a catalog row is never duplicated. A catalog option carries its `slug` (CAT-3 P11-i), for the read to look its library entry up by (`catalogArmOption`) and the DAL to find its "How to"; a household option never does, and the slug stops at the DAL (`options-catalog-slug-is-the-name`, `options-household-items-carry-a-slug`).
    Its household lock orders adds against each other; the one creator outside it,
    `findOrCreateMovement`, has no app caller since LEGACY-1 (`db:verify` holds its proofs).
    ⚠️ Latent, and gated by the constraint on `movements.deleted_at` in `schema.ts` (nothing may
    set it until the indexes and the resolver change together): once something hides a movement
    (`MOV-1`'s merge, or C4m), `newItem`'s step 2 misses the hidden row, and the resolver
    (`findOrCreateTypedMovement`, no `deleted_at` filter) returns it with `existed: false`;
    `saveWorkout` then refuses its id as `not_found`, and the household slug index (no `deleted_at`
    predicate) stops the name being made again. The PR that first hides a movement revisits that
    constraint's list and adds `newItem`'s step 2 and `movementOptions`' catalog and shadow
    `deleted_at` filters to it.
    Since CAT-3 PR 2 (Q6) every success also answers the item's `owner` (`'catalog' | 'household'`,
    never an id), `unitDefault` and `isBodyweight`: from the matched option, or from the selected
    row (`owner` is `'catalog'` by the read's own predicate, `movementIsCatalog()`, selected in the
    query: so an old built-in the slug step selects is not answered as a catalog item). Mutations
    634, 635, 637 (the selected row's unit), 638 (the matched option's flag) and 639 (the owner rule).

18. 🔴 **A copy is independent of its source, and never a second workout of one name** (6a-iii-b;
    contract change C15). It writes a new workout, new prescription rows (new client ids) and new
    quantity rows; only `copied_from_workout_id` and the source program's name, frozen, point back
    (mutations `copy-leaves-out-the-items`, `copy-leaves-out-the-quantities`). Its name is
    `CopyDraft.name` when given, else `copyName` in its own program and the workout's own name in
    another (`copy-name-ignores-the-program`); a name a live workout of the target has, folded, is
    `name_taken` (`copy-name-not-folded`). A replay is answered once the target program is found, before the source and the name, so it still answers after the source was removed (`copy-checks-name-before-replay`, `copy-checks-the-source-before-replay`). A live card's hidden quantity stays out (`copy-takes-hidden-quantities`), and a copy into another program carries its items too (`copy-elsewhere-leaves-out-the-items`). The source must be a live workout of a live program of the
    household (`copy-takes-a-removed-programs-workout`; `insertWorkoutOwnedBy` refuses another
    household's source by itself). It goes last on each weekday named (`copy-puts-itself-first`). Removed cards stay out and the stored order is kept (`copy-takes-removed-cards`, `copy-ignores-the-order`); every quantity column travels, a range included (`copy-drops-the-range`); the provenance names the SOURCE program, frozen (`copy-records-the-targets-name`); a name a removed workout had is free (`copy-name-counts-removed-workouts`). The source is read in one statement, and its workout row only is locked `FOR KEY SHARE` (`OF workouts`), with `setLocalLockTimeout` set before the first lock wait: an erasure of the source's program mid-call (a hard delete) then answers `not_found` once it commits (or throws 55P03 if it holds the row past `LOCK_TIMEOUT`), never a raw 23503 on `copied_from_workout_id` (mutations `copy-reads-the-source-unlocked`, `copy-sets-no-lock-timeout`, `copy-locks-the-source-for-update`, `copy-sets-the-timeout-after-the-locks`; the lock is shown taken and its mode, target and order are pinned from the source; a wait cannot be shown on PGlite). That pin reads query-builder `.for(` calls only, so the file also may not run raw SQL, load a module at run time or import a first-party helper beyond the ones read for locks (`copy-locks-by-raw-sql`, `copy-locks-through-a-helper`, `copy-loads-a-lock-helper-at-run-time`): a new helper is judged for its locks before it joins the list. It may not update, delete or upsert a row either (`copy-touches-the-source-block`), nor import the `sql` tag under any name (`copy-locks-through-an-aliased-sql-tag`); the pin reads code, comments out, compares imports as name and module, and pins the locks of `insertWorkoutOwnedBy`, the one listed helper that locks (`insert-workout-locks-the-source-block`). A soft remove is a non-key update, which this lock does not wait for. Never its block: `KEY SHARE` on a workout conflicts only with a delete or a change to `id`, `public_id`, `block_id` or `client_id`, which no program writer makes, so a copy P→Q and a copy Q→P cannot deadlock, where `FOR SHARE` on the source's block would.
19. 🔴 **Put on looks for the athlete's row of this program before it inserts** (6c-i; ADR 0007
    Amendment 4, C15). Already on it (an open row, started or still to start): skipped, so a replay
    is one effect without a client id. Its last day is today (Take off was tapped today): the
    **same row** is reopened (`active_to` cleared, its start kept), whatever `from` says. Otherwise a
    new row from `from`. A blind insert would either hit the start key on the closed row or put the
    program on twice today (`schema.ts` → `programAssignments`). Each put on closes up the gaps a
    take off left in the athlete's order, through the band. **Where it goes (D41, 6d-iii):** a new
    program goes before the first program they keep that comes later in the household's Programs
    list (`programBlocks.id` among live templates; a program outside the list, a hidden one, is never
    later), or last; a reopen goes back to its old place, after the open programs that were ahead of it (a lower
    `idx`; recommended to the maintainer as a refinement of "reopen at old number", 2026-11-19, pending),
    which is where it was unless a program earlier in the list was put on in between or the athlete
    reordered (accepted by the maintainer, 2026-11-18; the preview fake keeps it where it was). A
    second known difference from the fake, accepted by the contract owner (2026-11-19): "later" is
    read among OPEN rows, so a program ending today is not counted, where the fake's list still holds
    it. A new
    or reopened row waits at `PARK_IDX` and is placed by `placeAssignments`; it writes all
    seven weekday rows; `from` is today or tomorrow of the `today` the caller passes, and an
    archived athlete is `not_found` (mutations `put-on-takes-any-start-day`,
    `put-on-takes-an-archived-athlete`, `put-on-athletes-unscoped`, `put-on-takes-a-legacy-block`,
    `put-on-never-reopens`, `put-on-six-weekdays`, `put-on-after-the-last-earlier-one`,
    `put-on-ranks-a-hidden-program-later`, `put-on-reopens-last`, `put-on-adds-last`,
    `put-on-leaves-the-gap`, `put-on-inserts-without-parking`, `put-on-reopens-by-the-list`,
    `put-on-reads-the-list-unordered`,
    `put-on-reopens-an-ended-stretch`, `put-on-reopens-before-closing-the-gap`,
    `put-on-takes-a-removed-athlete`, `put-on-takes-a-removed-program`,
    `put-on-reopens-only-a-start-today`). ⚠️ **A reopen writes no
    weekday rows: it trusts take off to leave them live.** 6d's take off must not hide them, or a
    reopened program is on but never due (`assignmentDueOn`), and 6d proves a reopen after a real
    take off is due today. The seed passes each start day as `today`, so its past
    starts are ones a person made that day; Put on's own rule places the athlete's programs (the
    fixture world lists them in Programs-list order), and it writes a program once
    (`seed-fixtures-rewrites-a-seeded-program`).
    State a person can make in the app is a warning, never a throw: an archived seed athlete is put
    on nothing, and a program whose item the household has under another type, or whose name a
    program of the household already has, is left out, since `migrate-preview.yml` seeds the long-lived preview
    database on every push (`seed-fixtures-puts-on-an-archived-athlete`,
    `seed-fixtures-uses-a-wrongly-typed-item`). So is a household at its item cap
    (`seed-throws-at-the-item-cap`). The e2e test program (`seed-e2e.ts`) goes through the same
    function, and is made only with Athlete Four live and active (`seed-e2e-without-its-athlete`). An item the catalog has is the catalog's in the
    seeded workouts (`newItem`): "DB bench press" is seeded as the catalog's Dumbbell Bench Press.

20. 🔴 **The program page and the day page agree on who is on what** (6c-ii). Both reads take each
    athlete's programs from `athletesOnPrograms`, which calls the day page's own `dayAssignments` and
    `currentPrograms` (lane E exported them for this second consumer), so "current as of today"
    (on it now or starting later), the athlete's order and the one-row-per-program rule cannot
    differ between the two pages. An archived or removed athlete is listed on neither program page and is not a candidate. A program's
    order is the order it was made (`program_blocks.id`: no column orders them); athletes are
    earliest made first. Both reads take `today` (and `readProgramView` the household's `tz`, for a
    copy's day) from the caller and parse their answer with the contract's schema. Each proof seeds
    the fixture world into a household of its own and compares ids exactly; it never reads the seed
    household (mutations `program-list-any-households-blocks`, `program-list-newest-first`,
    `program-reads-list-archived-athletes`, `program-reads-any-households-athletes`,
    `program-view-any-households-programs`, `program-view-counts-removed-cards`,
    `program-view-copy-day-in-utc`, `program-view-drops-the-last-day`,
    `program-view-lists-removed-workouts`, `program-workout-ids-keep-removed`,
    `program-view-also-on-includes-itself`, `program-reads-drop-upcoming-starts`,
    `program-reads-list-removed-athletes`, `programs-by-athlete-drops-the-unassigned`). A copy's day is computed in JS with `Intl.formatToParts`, as the app's
    `localDayIso` is, not with Postgres's `at time zone`, which reads a bare offset with the sign
    reversed.
21. 🔴 **The caps are counted under a lock, before the name** (C35; the contract's invariant 30).
    `newItem` stops the household's own items at `MAX_HOUSEHOLD_ITEMS` (counted as the picker lists
    them, through the shared `householdItemsFull`, so the library and an item a catalog row shadows
    never count),
    under a transaction-scoped advisory lock keyed on the household (`lockHouseholdItems` in `writers/program/household-items.ts`, which a rename of
    an item takes too; reached through `householdRowIs`, so the tenant id is not unwrapped): two adds at once count one after the
    other, and a wait on it ends after `LOCK_TIMEOUT` (`setLocalLockTimeout`, set first in the
    same transaction, so it bounds every later lock wait there too) rather than queueing behind a
    stuck holder. **The lock's read takes the household row `FOR KEY SHARE`**, so an erasure mid-call
    (which holds the row `FOR UPDATE`) makes it wait and then find no row: `not_found`, never a 23503
    from the insert after it. `db:verify` proves the lock mode in a transaction where no foreign-key
    check can take the same lock (mutation 590). `saveWorkout` (a new workout only: an edit and a replay have their row) and `copyWorkout`
    (the program it lands in, never the source's) stop a program at `MAX_PROGRAM_WORKOUTS` live
    workouts, under the block lock both take first; `copyWorkout` also refuses a weekday it would
    go on that already holds `MAX_DAY_SLOTS`, since it writes slots without a week to parse. `saveWeek` answers a weekday past
    `MAX_DAY_SLOTS` as `limit_reached`, after `once_per_day` and before `invalid`. Each answers
    before the name check, so a full program says so even for a taken name, and none writes
    anything. A proof checks the lock is taken under its namespace and key; no gate proves the waiting
    (PGlite has one connection) (mutations `new-item-uncapped`,
    `new-item-counts-every-household`, `save-workout-caps-a-replay`,
    `save-workout-counts-removed-workouts`, `save-workout-cap-off-by-one`, `copy-uncapped`,
    `save-week-long-day-is-invalid`, `save-week-cap-before-repeat`, `copy-onto-a-full-weekday`,
    `copy-cap-after-the-name`, `save-workout-cap-before-not-found`,
    `copy-cap-before-the-source`, `copy-weekday-cap-after-the-name`, `new-item-takes-no-lock`,
    `new-item-counts-shadowed-items`, `new-item-counts-without-its-household`, `copy-counts-removed-workouts-slots`). A household whose row is gone
    takes no lock, so `newItem` answers `not_found` before it counts.

22. 🔴 **Take off decides by where the start stands, and never ends an archived athlete's
    assignment** (6d-i; ADR 0007 Amendment 4, C15, the 2026-11-18 replay decision, contract invariant 31).

    "Logged" is `programRowOf(profileId, today)` on a live session whose workout is one of this
    program's, live or removed; an un-ticked row does not count, and a purged workout's rows stop
    counting. Take off never hides the weekday rows (invariant 19) and never moves the athlete's
    other programs. ⚠️ **An accepted limit:** "nothing logged" is read without a lock against the row
    writers, so a ✓ racing it (no race needed: a re-tick, Restore all or `restoreHidden`, which has no app caller yet, of a row hidden before it), leaves a logged row under a removed start: contract change C24's state, which the day page shows as
    a workout that left the week (mutations 521–537 and 583, `take-off-*`; 537 is the shared program lock's household conjunct; 583, the session's athlete).

```mermaid
flowchart TD
  P[parse takeOffSchema] -->|fails| I[invalid]
  P --> B["lockProgram, then lockAthletes (live, not archived)"]
  B -->|a miss| N[not_found]
  B --> C{"a current row of this program?"}
  C -->|none, but a hidden one starting today or later| RN["ok, lastDay: null (a replay)"]
  C -->|none| N
  C -->|last day already today| RT["ok, lastDay: today (a replay)"]
  C -->|not started| DEL["remove the start, lastDay: null"]
  C -->|started today| L{"a live program row of this athlete today in a workout of this program?"}
  L -->|no| DEL
  L -->|yes| END["active_to = today, lastDay: today"]
  C -->|started before today| END
```

23. **Put on parses a required `weekdays` (one to seven) and still writes all seven weekday
    rows** (Beta 1 chunk 0 plan P27); only all seven are accepted until chunk 2w (`putOnAction`'s
    docblock). Since 2w4 each row is dated: `effective_from` is the start day, `effective_to` open,
    so migration (f) finds no new undated row; a reopen writes none and keeps the rows' first date
    (the assignment's own start). Until (f), a NULL `effective_from` still reads as the assignment's
    `active_from` ([day-writers.md](./day-writers.md) invariant 38). Every draft in `verify/program.ts` goes through one file-scoped `draft()`, so each
    refusal row still tests its own defect; two rows test `weekdays` itself. `actions.test.ts`
    fails if `PROGRAM_ACTIONS` carries `changeDays` (which shows Put on's day chooser) while the
    action still refuses a shorter list, so the wiring cannot land first. The check goes only with
    the dated Put on writer, never alone: the test mocks the DAL and cannot tell the two apart.

24. **The DAL resolves the household scope itself** (moved from [program-builder.md](./program-builder.md)
    invariant 6 at Beta 1 chunk 0 PR 11). Every function under `lib/dal/program/` that
    reaches the database calls `getHouseholdScope()`, or takes the `HouseholdScope` its caller
    resolved (`reportProgramMiss`); the shared `lib/dal/quiet-db-errors.ts` (moved there at FAM-1 12b, for the day page's writes too) touches no data. The tenancy scan (`lib/dal/scoped.test.ts`)
    reaches sub-directories, so it holds this directory to that. [write-path.md](./write-path.md) invariants 1, 2 and 8 still apply to the actions
    and the DAL, though the guide gate no longer sends a PR there.
25. **A new Server Action module brings its own registry and test files** (moved from
    [program-builder.md](./program-builder.md) invariant 7 at Beta 1 chunk 0 PR 11), so a PR edits no
    shared table ([write-path.md](./write-path.md) invariant 1 names the three files).
26. 🔴 **The actions and the program DAL** (step 7a-i; engineering panel, 2026-11-16; moved from
    [program-builder.md](./program-builder.md) invariant 19 at Beta 1 chunk 0 PR 11):
    - Only `lib/dal/program/` imports lane P's writers and reads; everything else reaches them
      through it (`apps/web/test/program-imports.test.ts`, its `ALLOWED_IN`). The one exception is
      `workoutInHousehold`, which the day DAL (`lib/dal/day/`, 12b) may import as well, for its
      scope-miss report.
    - A miss is reported only after a writer or read has said "not here", never on a success, and
      once per request: the program first, then the workout; an item's miss reports nothing. A
      failed check reports nothing and never changes the answer.
    - **Only a page under `app/programs/` imports `actions.ts` or `actions.contract.ts`** (since
      7b-i, when the stay-dark pin lifted with the privacy list it owed). A component gets the
      actions as props; no client component imports lane P's reads or `lib/dal/program/`. The same
      test holds the notice and inventory to the sentences 7b-i rewrote.
    - **The page reads** (`getProgramList`, `getProgramView`, 7b-i) take primitives, because
      `cache()` compares by identity. The view keeps `getWorkoutDraft`'s order: a non-uuid id is
      `null` with no report; no scope or a miss is reported once. The list names no id, so a missing
      scope reports nothing and the page sends the caller Home.
    - **Home's programs lines are ONE read for the page** (`getProgramsByAthlete(today)`, 15 PR 3),
      never one per tile; Home skips it with no household or no athletes. A tile with no entry
      shows no line rather than "No program yet". The line uses the day page's words
      (`PROGRAM_COPY.line`), `startsText` for a program that has not begun (`hasStarted`, the
      program page's rule), `lastDayText` for one taken off today (dates with no-break spaces,
      `unbrokenDay`) and `NO_PROGRAM_YET_LINE` for none. The tile's link is named by
      `aria-labelledby` (name and kind) and described by the line, so a program named after an
      athlete never changes what the link is called.
    - **The real `ProgramActions` is `PROGRAM_ACTIONS`** (`actions.contract.ts`, 7a-ii), the six
      required members, and `putOn` and `takeOff` since step 15. Not in `actions.ts`: a
      `'use server'` module exports only async functions.
    - **Put on and Take off** (15 PR 1) read today in the action (`getActiveLocalDay`) and hand it
      to the DAL and lane P's writer, which is the one check of `from` (today or tomorrow); the
      action does not check it again. ⚠️ **Until chunk 2w, Put on takes only all seven weekdays**
      (`putOnAction`'s docblock says why); the dialog sends all seven and offers no choice of days. A success revalidates the builder, Home and the day page of
      each athlete named. Take off answers the writer's `lastDay`, never its own. A `not_found`
      reports the program, then the first athlete id (input order) not among the household's
      athletes, archived ones included (`reportAssignMiss`, one `listHouseholdAthletes` read): an
      archived athlete of this household names nothing outside it, so it is not reported.
    - **Program order** (15c PR 2) is the one action outside `app/programs/` that reaches
      `lib/dal/program/`: the day page's `reorderProgramsAction` (`app/p/[profileId]/row-actions.ts`,
      lane C's module) calls `reorderHouseholdPrograms` and, on success, `refreshAssignment`
      (`lib/dal/program/revalidate.ts`, shared with Put on and Take off). Today comes from the action,
      as for Put on. A `not_found` reports the athlete alone (`reportAthleteMiss`, the same athlete
      probe); an `invalid` reports the first program id that is not the household's
      (`reportOrderProgramMiss`: one `programIdsIn` query for every id, on a refusal only), and a stale list of its own programs
      reports nothing. The answer is the writer's either way.
    - **A week that names a workout twice on a day is `once_per_day`**, not `invalid`, before the
      DAL (`weekRepeatsAWorkout`), as the preview's fake and lane P's writer answer (C25); the
      editor reads it as a stale page.
    - **The caps stop at their entry points, and `limit_reached` has words per screen** (contract
      C35; 7b plan §Caps). On the program page (7b-i): "+ New workout" at `MAX_PROGRAM_WORKOUTS` is
      an `aria-disabled` button with `programFullText` under it; a day's "+ Add" at
      `MAX_DAY_SLOTS` is `aria-disabled` + `PENDING_CLASS`, a tap says `dayFullText` and opens no
      form, the hint sits under the header row (`aria-describedby` only while full), and focus stays
      on it after the 30th add; a full day's checkbox in the add form and in Copy (this program
      only) is inactive, "Tuesday, full". `weekRefusal(reason, sent)` names the full days and does
      not refresh; `copyRefusal` names both causes (D13), or only the program's into this program
      with no day picked, on To (`aria-invalid`, focused). The words come from the shared consts and
      say "is full … holds at most N". In the editor (7b-ii): `saveRefusal(limit_reached)` says the
      program is full and the workout wasn't saved; `newItemRefusal(limit_reached)` and the
      "+ New item" stop are [program-builder.md](./program-builder.md) invariant 16's. `saveWeekAction`
      answers a day past `MAX_DAY_SLOTS` as `limit_reached`, after `once_per_day` and before
      `invalid`, as the preview's fake does.
    - **Each miss report walks its ids in the writer's order** (`report-miss.ts`, one first-miss
      helper): a week's program, then each workout it names (distinct, every one, looked up in
      one read of the program's live workout ids, lane P's `programWorkoutIds`, 6c-ii); a copy's
      TARGET program, then its source workout by id alone
      (`workoutInHousehold`).
    - **"How to"** (`getHowTo`, `lib/dal/program/picker.ts`, 7b): one option's steps, resolved
      among the caller's own options (one cached `householdMovementRows` read, shared with the
      picker's data), or `null`; served by `app/programs/how-to/[optionId]/route.ts`.
    - **The item picker's data** (`lib/dal/program/picker.ts`, CAT-3 P11-i; also served by
      `app/programs/items/route.ts` for the day page's "Add an extra"): the household's own
      items and every library row (since CAT-3 PR 2 the catalog arm is `movementIsCatalog()` alone;
      production holds no old built-in since the
      fresh start, and the persistent preview none once it is reset). Lane P's read builds each one
      (`catalogArmOption`): the taxonomy from `movement_equipment` and `movement_muscles`, on the
      DATABASE ROW's name, tracking type, unit and bodyweight flag, since the row is what a save and
      a log use (board, 2026-11-17), and the library entry's aliases, so `newItem` matches over
      exactly the aliases the picker shows. `pickerOptionOf` only copies the option field by field
      and returns a `ListedOption`, so the read cannot send an `UnreadLibraryRow`. The slug never
      leaves the DAL (a keys test).

27. 🔴 **Household setup** (chunk 2w 2w1; spec K13, O1; [plan](../plans/beta1-g1-chunk-2w-writers.md)
    § 2w1, which cites [5a's list](../plans/beta1-g1-5a-onboarding-and-ops.md)).
    - **A member or a replay costs no Clerk call.** The DAL asks `setupAnswerWithoutClerk` (the
      replay by `used_client_id` among the caller's memberships, then any membership) before it
      reads the adult's verified primary address from Clerk, outside any transaction; the `User`
      never leaves `projectClerkUser`.
    - **One predicate** (`queries/setup/admission.ts`, D8): the screen resolver and the writer's
      consuming `UPDATE` both ask `isEligibleCreateAdmission`; a join admission fails it (RG48). A proof
      that needs a join builds it with `joinAdmissionValues` (`scripts/verify/test-database.ts`): an invite always has
      a public id and a sender, which the database enforces from `JOIN-1` PR 1b.
      `createAdmissionStandingAndEnd` reads an email's standing and its end date in ONE statement: the
      admit core (`src/admit/core.ts`) says until when an admission works, and a setup can consume it
      between two reads.
    - **`/p` is where setup is served, and the action's one importer** (2w3): no household and
      `getSetupEligibility().eligible` shows `SetupScreen` in place of the no-group state; everyone
      else sees what they saw before. The resolver is `cache()`d, so the title and the page share
      one Clerk read, and a member's page makes none. Clerk failing, no keys, or no answer within
      5 seconds (`CLERK_READ_LIMIT_MS`; Clerk's SDK has no limit of its own) reads as not
      eligible, never as setup; from Create, a failure or a timeout answers `retry`. After the limit no
      further request goes to Clerk. `app/p/home-account-line.test.tsx` holds the branch; two pins
      (`app/setup-actions.test.ts`, `test/program-imports.test.ts`) hold the importer.
    - **The transaction's order: the household is inserted BEFORE the one conditional `UPDATE` that
      consumes the admission.** `admissions_used_cleared_check` forces `used_at`, `household_id`
      and `email = NULL` into one statement, so the household must exist first. An empty update
      (another submit consumed the admission) rolls the transaction back, household and all, and
      the answer is re-read outside it: the replay and membership checks run again, so the loser of
      a race answers the winner's result. A `23505` on `uq_admissions_used_client_id` or
      `uq_household_members_clerk_user` is answered the same way, never thrown.
    - The races run on a real Postgres in `scripts/concurrency/setup.ts` (both orders), staged on
      PGlite in `scripts/verify/setup.ts`.
    - **Joining is a write of its own** (`join-household.ts`, `JOIN-1` PR 2; no screen or action calls it
      yet). `isUsableJoinAdmission` is an invite's one predicate, and it reads `clock_timestamp()`, never
      `now()`: a join that waited for a cancel would otherwise compare with its own start. It locks the
      household `FOR SHARE`, then the invite, in that order for every writer of an invite. The household
      it joins is the one the consuming `UPDATE` returns. A used row with a `public_id` was a join, so
      setup's replay skips it. `declineInvite` only ends the invite; PR 3 deletes the row and Clerk's
      invitation. Proofs: `scripts/verify/join.ts`, `scripts/concurrency/join.ts`.
    - **When an admission is purged is one predicate too** (`queries/setup/purge.ts`, chunk 2w 2w2):
      `isPurgeDue` (unused and expired more than `ADMISSION_PURGE_AFTER_DAYS` ago, or `JOIN_PURGE_AFTER_DAYS` for an invite; a used one goes
      with its household instead), with `countDue` and
      `countOverdue` for PURGE-1's reminder. It imports nothing from Clerk: the admit correction's
      `--purge` deletes the Clerk invitation first, then the row this predicate selects.
      `scripts/verify/admissions.ts` proves it (due, not yet due, used, join).

28. 🔴 **Where a workout is due is read once, as facts, and judged by the contract's rules** (Beta 1 G1
    chunk 2w 2w5; plan D4). `scheduleFacts` answers a `ScheduleFacts` per athlete, and `scheduleKeys`
    (`@mat-plan/shared/program/schedule-rules`) turns it into the page's keys: here each athlete's
    `occurrences`, on the day page the moves too ([day-writers.md](./day-writers.md) invariant 37). So
    the two pages cannot disagree on what may be moved.
    - **One statement however many athletes**, each list a subquery on the athlete's row.
    - **Moves: the active rows only for a page; every row for a move being made** (`moving`), so a
      retry finds its own superseded or cleared row.
    - **Logged days: from the start of the move window**, or from an earlier landing of a move still
      in it. ⚠️ An older move never widens a page's read; the writer reads the named occurrence's own
      day however old, because `started` is answered before `out_of_window`.
    - **A hidden program's assignments and moves are in it** (`live: false`): the rules list none of
      them, and its moves still count toward a day's cap.
    - 🔴 **`moved_by` is never selected**, so no read can return who moved a workout.
    - The caller's profile ids are checked against the scope again, and every block is the scope's and
      the athlete's own household's.
    - `athletes[].days` (since 2w4) is `scheduleKeys().days` for this program: the weekdays in
      effect from `changeDaysFrom`'s day, Monday first, and that day; absent when none is in effect.
      Every row is all seven until Change days (2w9), and no screen reads it yet.
    - `db:verify`: `verifyProgramMoves` (the pending program pages, less `days`) and the day lane's
      `verifyMoveRules`. Mutations 966 to 982, and 1164 to 1166.

29. 🔴 **A household holds one live copy of the starter, made from the confirmed constant** (Beta 1 G1
    chunk 2w 2w10; spec K11, O2). `copyStarter` writes `DAILY_FIVE` (`@mat-plan/shared/program/starters`)
    through `writeWorldProgram` and marks the block with `starter_slug`. **Not wired yet:** no page
    passes `copyStarterAction`, and `PROGRAM_ACTIONS` leaves it out until the starter screen goes live
    (2w11).
    - **The doses are the maintainer's**, confirmed in
      [daily-five-default.md](../programs/daily-five-default.md). `starters.test.ts` reads that record
      and fails on any set, target or note that differs. No weight is written.
    - **One at a time per household** (`lockHouseholdStarter`), then the replay by `clientId`, then the
      live copy: a second tap answers `existed: true`, never a refusal. The unique index is the
      backstop. Deleting the copy lets the household make another; the old `clientId` stays
      `not_found`.
    - **Each movement is the library's row, by slug**, never a household item of the same name, and
      never made. A slug the library doesn't hold as one live row of the right type **throws** with
      nothing written. ⚠️ The test library holds only one of the eight, so a fixtures database (the
      e2e's, a preview's) can't copy the starter yet: 2w11 needs them there.
    - **`limit_reached` is never answered**: no cap applies. A program already named "Daily Five"
      answers `name_taken`; a `clientId` spent on another program answers `invalid`.
    - **A plain `createProgram` takes no starter lock**, so it can commit under the copy's `clientId`
      or name between the copy's checks and its insert. `writeWorldProgram` answers `raced` and writes
      nothing into that program: `invalid` for the id, `retry` for the name.
    - `createProgram`'s fourth argument is how the slug is set. No request can reach it: the DAL
      passes three.
    - `db:verify`: `verifyStarter`. `db:concurrency`: two copies at once, and a create that wins the id
      or the name. Mutations 1080 to 1089.

30. 🔴 **`moveWorkout` decides nothing itself** (Beta 1 G1 chunk 2w 2w6; spec P2, P3, K6, K14). It
    locks the athlete, reads `scheduleFacts`, asks the contract's `decideMove`, and stores what that
    says to write. One action serves both pages (`moveWorkoutAction`).
    - **A move** marks the active row superseded, **then** inserts the new one: the unique index holds
      one active row an occurrence. **A move home** clears the whole chain and drops every row's
      `reason` (a CHECK holds it).
    - 🔴 **Who moved it is never stored**: `moved_by` stays NULL on every path, and no login reaches the
      writer (the maintainer, 2026-12-28: nothing shows or reads it). A writer that fills it owes the
      data inventory and the notice first. Mutation 1161 stores a member and must go red.
    - **Only the athlete's profile row is locked** (`lockAthletes`, `FOR NO KEY UPDATE`), before any
      schedule is read. So two moves take turns and the cap holds, and a ✓ (`FOR SHARE`) never lands
      on a day a move is taking away.
    - **An archived athlete and a hidden workout pass the ownership step**, so a retry still answers its
      receipt; `decideMove` refuses a new move of either.
    - **A `clientId` stored for someone else** meets the unique index: `not_found`, nothing written.
    - **`purgeScheduleHistory` ends every schedule write** (Move day, Put on, Take off; Change days owes
      its call): that athlete's cleared moves and removed weekday rows older than 48 hours are
      hard-deleted. A retry after that is a new write. Put on calls it even when it added nobody.
    - `db:verify`: `scripts/verify/move-workout.ts`; two connections: `scripts/concurrency/moves.ts`.
      Mutations 1160, 1161, 1167 and 1168.

## Changing it

Since CAT-3 F1-i a fixtures database, and `db:verify`'s shared one, holds the test library and no old
built-in: `seedProgramFixtures` resolves the world items whose names the test library holds (Goblet
squat, Side plank, Jump rope, Easy run) to its rows, and makes the rest the household's own. A proof that needs an old built-in plants one in its own rolled-back transaction; since CAT-3 PR 2 the option read lists none (`options-catalog-arm-every-global-row`).
Nothing else leaves a global row with no modality behind any more: `verify.ts`'s V1-1b backfill
simulation deletes the one it mints once its proofs have run (#844), so the option read's count
catches a widened arm only through the planted old built-in.

Start from the step's row in the plan (§5) and the decisions it cites (D19 for matching a saved
workout to its rows). Re-run `pnpm db:verify` and `pnpm db:mutations`.
