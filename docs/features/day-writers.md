---
feature: Day writers and reads (FAM-1 lane E)
owns:
  - packages/db/src/writers/day/
  - packages/db/src/queries/day/
  - packages/db/scripts/verify/day.ts
  - packages/db/scripts/verify/day-plan.ts
  # Beta 1 G1 chunk 2w 2w8: the extras' writes and read.
  - packages/db/scripts/verify/extras.ts
  - packages/db/scripts/concurrency/extras.ts
  - packages/db/scripts/fill-extras.ts
  # Beta 1 G1 chunk 2w 2w5: a world's moves and weekday periods as rows, for both pages' proofs.
  - packages/db/scripts/verify/move-facts.ts
  # 2w7: a ✓ retried while its set is being changed, on two connections.
  - packages/db/scripts/concurrency/amended-replay.ts
  # Beta 1 chunk 0 PR 11: the day's DAL, its row actions and the reads test, from day-page.md (F16).
  # Chunk 2w's writers change them, and those are the contract owner's PRs, not lane L's.
  - apps/web/lib/dal/day/
  - apps/web/app/p/[profileId]/row-actions.ts
  - apps/web/app/p/[profileId]/row-actions.registry.ts
  - apps/web/app/p/[profileId]/row-actions.test.ts
  - apps/web/app/p/[profileId]/row-actions.statements.test.ts
  - apps/web/app/p/[profileId]/day-page.reads.test.ts
---

# Day writers and reads

**Read this before adding or changing how a program row is logged, changed or read back for a
day.** This is **lane E** of the [FAM-1 plan](../plans/fam-1-family-program.md) (§5, "Lane E").

## What this is

An athlete ticks a row of a workout and it is logged: one writer for every tracking type, a second
that changes a logged row's numbers, and the resolver that turns an athlete and a day into the
`DayPlan` the day page shows. The lane starts when the plan's migration 4a-ii is applied.

🚧 **Steps 11a, 11b, 12a-i and 11c-i are in** (the row writer, with its un-tick and re-tick; the
day resolver and PREVIOUS; Change), and 12a-ii's replays; 11c-ii and 14 add their files, diagrams and
invariants here. The row
writer's sequence diagram is [architecture.md §2i](../architecture.md), the day resolver's read path
[§2d](../architecture.md) and [below](#the-read-path); the plans are
[fam-1-11b-row-writer.md](../plans/fam-1-11b-row-writer.md) and
[fam-1-12a-day-resolver.md](../plans/fam-1-12a-day-resolver.md) and
[fam-1-11c-change-and-revive.md](../plans/fam-1-11c-change-and-revive.md).

## The map

| Step | Adds                                                                                                                                                                  |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11a  | `writers/session-rows.ts`, extracted from the strength writer. A seam: it owes [write-path.md](./write-path.md) and [strength-logging.md](./strength-logging.md).     |
| 11b  | `writers/day/log-row.ts`, `queries/day/{scheduled,stored-row-values}.ts`. Seams: `hide.ts` (lane S), `ownership.ts`, `session-rows.ts`, `unique-violation.ts`.        |
| 12a  | `queries/day/{day-plan,previous,prescription-terms,program-rows}.ts`, `scripts/verify/day-plan.ts`: the day resolver and PREVIOUS (12a-i); the edit replays (12a-ii). |
| 11c  | `writers/day/{amend-row,row-steps}.ts`: Change (11c-i), with the steps it shares with the ✓; the D35 revive in `log-row.ts` (11c-ii). Seam: `session-rows.ts`.        |
| 14   | The export. Seams: `apps/web/lib/dal/export.ts`, `queries/export-month.ts`, `packages/shared/src/csv/`.                                                               |

## Files

| File                                                        | What it is for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/day/index.ts`                      | The directory's exports: `logRow`, `untickRow`, `retickRow` and `amendRow`, re-exported from the package index for steps 12b's and 12d's actions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `packages/db/src/writers/day/log-row.ts`                    | **The row writer** (11b): the three writers, `classifyRowHolder`, `rowWorkout`, `RowRefused`. It imports its conjuncts from `queries/day/program-rows.ts` and its prescription's terms from `queries/day/prescription-terms.ts` (12a moved both out, so a read never imports the row writer, `writers/day/`). It refuses `closed_day` on `rowDayOpen` and finds the workout on `athleteTemplateBlockIn` and `workoutIsLive` (`writers/ownership.ts`), the resolver's own rules. **The revive (11c-ii, D35)** is here, module-private: a ✓ under a new `clientId` on a slot whose entries are all this athlete's own and hidden un-hides the most recently hidden one (`UNHIDE`, a savepoint), freezes the current prescription onto it, replaces its live set, and takes this `clientId`.                                                                                                                                                               |
| `packages/db/src/writers/day/row-steps.ts`                  | The steps the row writers share (11c-i, plan S1): `RowRefused`, `refuse`, `rowTransaction`, `openProfile` (step 1, which takes the profile `FOR SHARE` under `lock_timeout` since chunk 2w 2w4, invariant 38), `storedValues` (and since chunk 2a `storedRow`, the same with its origins, which Change reads), `fitsItsType`, and `rowItem` (steps 5 and 6: the prescription, pinned to its workout, and its movement under `movementIsAvailableTo`; `lockMovement` reads it `FOR KEY SHARE`, `logRow`'s call only, invariant 34). Not exported from the directory.                                                                                                                                                                                                                                                                                                                                                                                     |
| `packages/db/src/writers/day/amend-row.ts`                  | **Change** (11c-i): `amendRow(db, { scope, today, input: RowAmend })`. One scoped, locked read of the entry (this athlete's, a program row, in the athlete's own session), the window from the entry's day, then the ✓'s own workout, schedule and `rowItem` checks (steps shared through `row-steps.ts`'s `ById` selectors), the values against the unit the row was LOGGED in (`loggedRowUnit`, C28), and an in-place write through `updateEntrySetRows`. Mutations 348–356 and 358–363 (357 is 11c-ii’s).                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `packages/db/src/queries/day/program-rows.ts`               | The day's row conjuncts: `programRow` (`prescription_set IS NOT NULL`), `programRowOf(profileId, day)`, and the natural keys `workoutSessionSlot`, `workoutSupersetSlot`, `programRowSlot`. Since FAM-1 14a's follow-up also `entrySessionIsItsAthletes()` (`sessions.profile_id = entries.profile_id`: Change's locked read and the export's sessions join share it; mutations 351 and 365 drop it at each site). Since FAM-1 14a also `programItemKey` (R4's item: the prescription, or its movement once purged) and `byFirstLogged` (the lowest set, then `created_at`, then id), shared by the day resolver and the export's fold so the two agree about what one item is.                                                                                                                                                                                                                                                                         |
| `packages/db/src/queries/day/prescription-terms.ts`         | E5: `liveQuantities` (numeric conversion, two-in-one-slot throw) and `prescriptionTerms` (`target`, `itemUnit`, the one renderer's text). The row writer's snapshot and the resolver's heading both call it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `packages/db/src/queries/day/day-window.ts`                 | `rowDayOpen(day, today, archivedAt)`: inside the writable window and not archived. The writer's `closed_day` and the resolver's `writable` (R1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `packages/db/src/queries/day/day-plan.ts`                   | **The day resolver** (12a): `resolveDayPlan(exec, { scope, profilePublicId, day, today })` → `Omit<DayPlan, 'athletes'>`, or `null` for a profile not live in scope. Also `currentPrograms` (R7), for 6c.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `packages/db/src/queries/day/previous.ts`                   | PREVIOUS: `previousRows(exec, profileId, day, keys)`, one query for the day, keyed on movement and set (R5).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `packages/db/src/queries/day/prescription-live-in.ts`       | `prescriptionLiveIn(exec, scope, prescriptionPublicId)`: whether a public id names a live prescription of one of this household's live programs (`liveTemplateBlockIn`); a malformed id is `false`. The prescription half of 12b's scope-miss report, asked after lane P's `workoutInHousehold` (`queries/program/exists.ts`, #545), in the writer's order. Exported from the package by name. Mutations 251–254.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `packages/db/src/queries/day/scheduled.ts`                  | `scheduledOn(blockId, workoutId, day)`: a live week slot on the day's weekday (`localWeekday`), as a conjunct; `isScheduledOn(exec, …)` asks it as a boolean (the ✓ and the un-tick). The writer, 11c and the resolver's week read (`weekSlotsOn`) share its half that names no workout, `weekSlotOn(day)`. `isOnProgramThatDay(exec, profileId, blockId, day)`: step 8, "the athlete is on this program on this day", on `onProgramOn(profileId, day)` (step 5's `assignmentOnDay`; on the program, not due on the weekday; see its docblock), the conjunct the resolver reads too. `isDueThatDay(exec, profileId, blockId, day)`: step 8b, a weekday row in effect that day (`assignmentDueOn`, Beta 1 P1, invariant 38); `dayAssignments`' `dueOnDay` is the same predicate. 12a adds `weekSlotOn`, `dayAssignments` (E1's live anchor) and `weekSlotsOn`; the step-5 tables are named in this one lane E file (`program-tables-stay-dark.test.ts`). |
| `packages/db/src/writers/day/extras.ts`                     | **Extras** (2w8): `addExtra`, `removeExtra`, `restoreExtra` (invariant 39).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `packages/db/src/queries/day/extras.ts`                     | `isExtraEntry` (what an extra is, on any day: Progress asks it too), `extraOf` (one day's), the day's list of them, and `extraSetRows`, the sets an amount becomes (invariant 39).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `packages/db/src/queries/day/stored-row-values.ts`          | `readRowValues`: a logged row's live set and its live quantities, as `RowValues`. Throws on two live sets (D3). Reads via `readLiveSets`, which the DAL's day read shares. Since Beta 1 G1 chunk 2a also `readStoredRows` (the same row with its origins, a `HeldRow`, which `readRowValues` derives from) and `storedOrigins`, the one place a NULL origin column becomes absent (invariant 35).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `packages/db/src/queries/day/held-row.ts`                   | `slotRevivePick` (chunk 2a, plan D5): which hidden entry of a slot a ✓ brings back (none while one is live; else the newest hide, `deleted_at` then `id` DESC; the hide clock: delete-and-restore.md invariant 5), and whether it is the row's **held** set (`hide_reason` NULL: an un-tick, never a Clear day). One rule for the revive and 2b's `unticked` read. Takes the rows as the caller locked them; reads nothing. Since chunk 2b also the day form, `heldEntriesOnDay` (one statement: every held slot of the athlete's day, by `slotRevivePick` per slot, a live session's only), and `heldSlotKey`.                                                                                                                                                                                                                                                                                                                                         |
| `packages/db/src/writers/day/owed.test.ts`                  | The lane's `it.todo` list: the tests step 14 still owes the contract, and those Beta 1's chunk 2 owes value origins and the day shape (chunk 0 PR 1). Delete a line in the PR that writes its test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `packages/db/src/writers/day/revive-order.test.ts`          | Chunk 2a: the revive reads its held row after its `FOR UPDATE` and before its savepoint, pinned by statement order in `log-row.ts` (one PGlite connection cannot interleave two writers, so no mutation can), with a test of the test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `packages/db/src/queries/day/index.ts`                      | The directory's exports. **The package index re-exports only `prescriptionLiveIn` (a public-id read), and `resolveDayPlan` and `ResolvedDayPlan`, by name (E7)**, never `export *`: the other functions take internal ids the caller must already have proved owned.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `packages/db/scripts/verify/day.ts`                         | The lane's `db:verify` proofs: 11b's, then 11c-i's (`verifyAmend`), then Beta 1 G1 chunk 2a's (`verifyStoredOrigins`, invariant 35), then 14a's (`verifyExport`), then `verifyDayPlan`. Its header lists what each step owes. The end-of-proof sweep reads lane A's (f), (g), mismatched-pair, session-type and day-role detectors, and runbook pre-flight (i) (`entriesInAnotherProfilesSession`, shared with `./day-plan.ts`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `packages/db/scripts/verify/day-plan.ts`                    | 12a's proofs (12a-i's fixtures and rules; 12a-ii's replays, `verifyReplays`, and the rules only a replay reaches, `verifyReplayRules`: R2's two halves, the closed-day heading, R4's own-item, key and lowest-set text, one movement twice; mutations 255–259 and 340), and 12b's `prescriptionLiveIn` proof (the end of `verifyRules`): the fixture seeder (direct inserts in reverse order, entries through `logRow` in descending `n`, rising hand-written `created_at`), the exact-id comparison and round trip, and the rules no fixture reaches (ownership (f)/(g)/(h), E2, PREVIOUS, hidden rows, E6, R7, look-ahead, E4).                                                                                                                                                                                                                                                                                                                       |
| `packages/db/scripts/verify/move-facts.ts`                  | `seedWeekdays`, `seedMoves`: a G1 fixture world's weekday periods and moves by direct insert (chosen states no single write makes), for this lane's proofs and `verify/program.ts`'s (invariant 37). It and `day-plan.ts` drop the old weekday key by hand, and accept it gone only when migration (h)'s file says so (`verify/last-deploy.ts`, CD5).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `packages/db/scripts/verify/fixture-groups.ts`              | The fixture lists the proofs share: `FIXED_WORLD_FIXTURES`, `ARCHIVE_ONLY_FIXTURES` and 12a-ii's `REPLAY_FIXTURES`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `apps/web/lib/dal/day/day.ts`                               | `getDayPlan` (lane E's resolver, handed `CATALOG_LIBRARY` (the library in effect) for the coach label (C32), plus `athletes`, the household's live athletes) and the four row writes, each through `rowScope`'s one scope resolve with `today` as an argument, inside the shared `quietDbErrors`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/lib/dal/day/row-scope.ts`                         | `rowScope` (PERF-3 2a): a row write's one household resolve and the athlete it names in it (`isLiveProfile`), else `null` and one `resolve_profile` report; `row-scope.test.ts` over the recording pool.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `apps/web/lib/dal/day/report-miss.ts`                       | `reportRowMiss`: on a ✓'s `not_found` only, which id missed the household, reported once through `reportScopeMiss` (C11). The workout first (`workoutInHousehold`), then the prescription (`prescriptionLiveIn`), first miss only. Never throws.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apps/web/app/p/[profileId]/row-actions.ts`                 | `apps/web/app/p/[profileId]/row-actions.ts` (log, un-tick, re-tick) with its registry file; `lib/dal/day/day.ts`, `report-miss.ts`, `importers.test.ts` (folded into `apps/web/test/program-imports.test.ts` on 2026-11-20).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `apps/web/app/p/[profileId]/row-actions.registry.ts`        | Each action's refusal set and scope, read by the boundary matrices: `household` for all five since PERF-3 2a: the day DAL checks the row writes' athlete, lane P's writer Program order's.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `apps/web/app/p/[profileId]/row-actions.test.ts`            | The inherited matrices under `ROW_WRITE_RATE_LIMIT` (Program order under the default; each action with a `scopeMiss`), then what they cannot say: `bad_value` before any read, today from the action, answers field by field, a success calls `refresh()` and never `revalidatePath` (PERF-3), refusals passed through unrevalidated; for Program order, `invalid` before the DAL (51 ids among them), another household's athlete id answered as no session, for Program order and (since PERF-3 2a) each row write.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/app/p/[profileId]/row-actions.statements.test.ts` | PERF-3 2a: the four row actions run for real over `lib/dal/recording-db.ts` (lane E's writers stubbed): per write 1 membership lookup, 2 `auth()` calls and 2 statements before the writer (3 for a ✓); an athlete outside the household is `not_found` with no writer call and its miss reported.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/app/p/[profileId]/day-page.reads.test.ts`         | PERF-3 PR 4: the real page, DAL and resolver over a gated pool, answered one round trip at a time: the 22 statements of a render (a program, a logged set, a Previous; with chunk 2b's held slots, 2w5's schedule facts and 2w8's extras), in 10 round trips (18 before), at most 5 in flight; a future day that falls back reads its records once, for today; a weigh-in logged on the day reads the one before it in the same rounds (R4), and what that read hands the bodyweight section (`last` only on a writable day with nothing logged; `prior` only with a weigh-in logged, `{ weighIn: null }` only when the read found none), read off the returned tree over the four logged × writable cases. React's `cache()` is modelled per render.                                                                                                                                                                                                   |

Since `DX-21` PR 1 the matrices in `row-actions.test.ts` also run the bad-body and replay rows: each binding names one broken key and its whole refusal (`invalid`), and lists its writers with their replay answers (`writer(fn, answer)`). The rows and the pinned lists: [write-path.md](./write-path.md) invariant 1.

## Invariants

1. 🔴 **New files go in these three paths. Anything else the lane touches is a seam** (since Beta 1
   chunk 0 PR 11 this guide also owns `apps/web/lib/dal/day/`, the four `row-actions*` files and
   `day-page.reads.test.ts`, which chunk 2w's writers change: invariant 31) with a merge
   order in the plan's §6 table: `session-rows.ts`, `hide.ts` and the export files owe
   [write-path.md](./write-path.md) or [delete-and-restore.md](./delete-and-restore.md)
   (`session-rows.ts` also owes [strength-logging.md](./strength-logging.md)), one PR in
   review at a time with lane S. The lane never edits `schema.ts`; a missing column is a **column
   request** to lane A.
2. 🔴 **The resolver deep-equals every `DayPlan` fixture**, with ids mapped exactly: the seeder
   returns fixture id → the `public_id` each insert returned, the fixture is translated through it
   (an unknown UUID throws), and `assert.deepStrictEqual` compares after a JSON round trip. **Never
   through `normalize-fixture.ts`**, which relabels every UUID and would let a returned `client_id`
   pass. 12a-i proves the twelve fixtures with no `before`, and the two whose only change is an archive (`archived-athlete-today`, `archived-athlete-nothing-logged`); 12a-ii the other six, **replayed** after logging, through lane P's writers (`unit-edited-after-logging` is two `saveWorkout` calls) and the reorder through lane P's `reorderPrograms` (Q6's stand-in, a direct `idx` update, is gone) (plan 12a § 12a-ii, and its Built notes). The shapes and fixtures are
   [the contract's](./program-contract.md); a shape that is wrong or short is a contract change,
   not an edit here.
3. 🔴 **The prescribed text a row is frozen against comes from one renderer**,
   `@mat-plan/shared/program/prescribed-text`. The day page, the row's snapshot and the export all
   call it.
4. **Every refusal is a typed `RowResult`, never a throw**, and the reasons are the contract's
   `ROW_REFUSALS`. The preview route's fake answers the same reasons by the same rules
   (`apps/web/app/design/program/fakes.ts`), so a difference between the two is a bug in one.
5. **Every proof goes in `verify/day.ts` or `verify/day-plan.ts`**, never in `verify.ts` or another lane's module. **Another lane** that needs a real program row builds lane E's fixture through the exported `programRowFixture(tx)` (`verify/day.ts`), rather than a copy; its own proofs stay in its own module (lane S's B2-0 is the first).
6. **Start on open, merge on applied** (plan §6).
7. **[write-path.md](./write-path.md)'s invariants still apply to these files**, though the guide
   gate no longer sends a PR there: ownership proven by `public_id` inside the transaction (2), the
   writer shared with `db:verify` (3), and idempotency by a client id, a database UNIQUE and
   `ON CONFLICT` (5).

8. 🔴 **The row writer's check order is the contract**: profile (archived → `closed_day`) → window
   (`inWritableWindow`, D32) → replay → workout → prescription → movement → scheduled → on the
   program that day → set → values → writes (since 11c-ii: the slot's own entries, locked, then a
   revive of the most recently hidden one, else the insert). Every step has a proof in `verify/day.ts`, and every one but two has a
   mutation that turns it red (`scripts/mutations/README.md`, 110–119, 121–129 and 170–186; 120 is unused; the revive's are
   341–347 and 357). The two:
   the quantity's derived `dimension` in
   `insertEntrySetRows` has no patch of its own, because hard-coding it breaks `verify.ts`'s V1-30
   round-trip first (its `m` set's insert fails the composite FK; the GAP-3 hold proof that used to
   go first was deleted by LEGACY-1 C2a); and the replay pin's `prescription_set IS NOT NULL` (3d) is implied by
   `prescription_set = write.set`. Reorder nothing without moving its proof.
9. 🔴 **The replay answers first, and it is pinned.** `classifyRowHolder` finds the entry holding the
   `clientId`, live or hidden (unguarded, so a hidden holder answers `own_hidden`, D18), and it is
   this write only if it is `programRowOf(profile, day)` for this set, prescription and workout.
   Anything else answers `not_found`, never `ok` with another row's values (3c–3h). A replay after a
   purge answers `not_found`: the purge cleared `prescription_id`.
10. **`programRowOf(profileId, day)` is "a program row of this athlete on this day"**
    (`prescription_set IS NOT NULL`): the one conjunct for the pin, un-tick and re-tick, so a weigh-in
    is never reached through a row action (10a, 10b).
11. 🔴 **A refusal reached after the first insert leaves by `RowRefused`**, thrown inside the
    transaction and caught at its edge (`hide.ts`'s `ItemRefused` pattern), so a session or superset
    the call created is rolled back. Every refusal uses it. Proved on one connection by 8a: a ✓
    whose fresh superset insert is followed by the row arbiter's `slot_taken` leaves no superset
    (mutation 178 returns the refusal instead of throwing it). Only a concurrent double-fire, which
    reaches the insert's classification from a race, needs a second connection.
12. **Ownership.** Every public id resolves inside the scope; the workout lookup also ties the block
    to the profile's own household (`programBlockOfProfile`, runbook pre-flight (f), proof 4d,
    mutation 111), so it holds whatever a scope widens to. A foreign id, hidden or not, answers
    `not_found`. ⚠️ **`not_found` is uniform for public ids, not for `clientId`**: a `clientId` held
    by another household's row also answers `not_found`, which tells a caller the id is in use.
    Guessing one needs the 74 random bits of a UUIDv7, so that is accepted, and said here rather than
    claimed away.

13. 🔴 **E1 — two anchors.** The resolver's live branch starts from the athlete's assignments, on
    `liveAthleteTemplateBlockIn(scope, profileId)` (`dayAssignments`; mutation 246 drops it, which
    the planted (h) proof catches). Its logged branch starts from `programRowOf(profileId, day)`, and
    LEFT JOINs a SCOPED workout and a SCOPED prescription, each joined to its OWN block under
    `athleteTemplateBlockIn(scope, profileId)` (`writers/ownership.ts`: `templateBlockIn` ∧
    `programBlockOfProfile`, one spelling for the writer and the resolver). **The drop is a WHERE on the raw FK testing the subquery's projected
    id**: `(sessions.workout_id IS NULL OR scoped_workout.id IS NOT NULL) AND (entries.prescription_id
IS NULL OR scoped_prescription.id IS NOT NULL)`. A foreign pointer (runbook (f), (g)) drops the
    row; a purged (NULL) one keeps it with null ids. Never move the scope into an ON clause, which can
    only null the joined columns. Mutations 234, 235. ⚠️ After a purge, foreign and purged look
    alike; pre-flight (f)/(g) is then the only control. A purged workout's rows show with null ids
    and the session's frozen name (mutation 245). **And the session must be the athlete's own**
    (`entries.session_id IS NULL OR sessions.profile_id = the athlete`, runbook (i), mutation 242),
    so another profile's session never lends its frozen name.
14. **E2 — the movement is read under `movementIsAvailableTo(scope)`** (one read, for live items and
    logged rows), so an item is absent exactly where the writer answers `not_found`. Mutation 236.
15. **E3 — a hidden entry is never a logged row**, and a session counts only through its live
    entries. A live entry with no live set throws, with internal ids only. Mutation 231.
16. 🔴 **E4 — program rows only**: the day read adds `entries.movement_id IS NOT NULL` beside
    `programRowOf` (not inside it: 11b relies on its behaviour). A weigh-in, a practice or a check-in
    never enters a `DayPlan`, even one carrying a `prescription_set` and a live session. Bodyweight
    is privileged. Mutation 238.
17. **E5 — one function for a prescription's terms**, `prescriptionTerms`: the page's live heading
    and the row's frozen snapshot cannot diverge.
18. **E6 — superset placement**: a group sits at its first member's `idx`; members by
    `(superset_order, idx)`; `superset.order` is the place in the group; a rest only for a shown group
    of two or more, off its last member. Mutations 232, 244, 249.

    **A removed item is named by `shownItemName`** (`queries/shown-item-name.ts`, `MOV-1`): the
    group's own item by its current name, so a rename reaches past days; a library movement by the name
    it was logged with (mutation 1048). The day page's own entries read (`lib/dal/entries.ts`) follows
    the same rule since 8.6, so an earlier log shows the current name too. A card still in its workout always showed the current name.
    `ownName` is set only for a row this household owns; another household's movement never gets this
    far (E2).

19. **E7 — exports**: `resolveDayPlan`, its type and `prescriptionLiveIn` (which takes a public id), by name only.
    **C21 — ids only for what is live**: a logged workout under a hidden program or a hidden workout
    shows like one that left the week, but built from its entries alone (no description, every item a
    removed item, progress 0 of 0; mutation 248), with `programPublicId` only while its block is live
    and `workoutPublicId` only while the workout and its block are (mutation 247).
    **C24 — the ids come from the live block, not the day's assignments**: a live workout of a live
    program, logged on a day no live assignment covers any more, shows as left the week with both
    ids, its description, live items and count, and its program is not in `programs` (mutation 250).
    So only a SCHEDULED workout's program is always one of `programs`; `verify/day-plan.ts`'s
    `resolve()` asserts that on every read.
20. **R1 in one place**: `future` first (the preview, no rows, archived or not; mutation 239); else
    `writable = rowDayOpen(day, today, archivedAt)` (`queries/day/day-window.ts`, the writer's rule
    too; mutation 240 drops the archive at the resolver's call); else logged rows only, and a workout
    with none is absent (mutation 241). An archived athlete's day shows only what was logged
    (`archived-athlete-today`). A workout that left the week has `label: null` (R2).
21. **PREVIOUS** (`previous.ts`): the same `profile_id` (mutation 230), movement and set; a live
    program row before the day; the latest day, then `created_at`, then id. `null` on a day that is
    not writable and on a removed item. A hidden row is skipped (mutation 243). Its program-row
    conjunct has no mutation of its own: the `prescription_set = N` key implies it.
22. **Look-ahead** reads `onProgramOn(day + 1)` (mutation 237); `onProgram` reads `onProgramOn(day)`
    (mutation 233), the conjunct `isOnProgramThatDay` uses, so the page and the ✓ agree.
    `programBlockOfProfile` in the logged join has no mutation through the resolver (the profile's
    household always equals the scope's there); it is proven in 11b's 4d (mutation 111).

23. **Change (`amendRow`) runs the ✓'s own steps, in the fake's order** (plan 11c A1), each with
    the mutation that proves it:
    - `not_found`: a hidden row (349); another athlete's row under this athlete's id (350); a row in
      another athlete's session, runbook (i) (351); not a program row (358); a row on another
      household's workout, refused only by `rowWorkout`'s scope (359). Another household's profile,
      or an unknown one, stops at `openProfile` (`isLiveProfile`): a second guard behind
      `rowWorkout`'s scope, proved by assertion only, since no patch can redden it through Change.
    - `closed_day`: the entry's own day outside the window, or an archived athlete (348).
    - `not_scheduled`: off the week (354); a purged workout (352). The workout is read through
      `rowWorkout` BEFORE the schedule, so a foreign block's week is never read.
    - `program_changed`: a hidden workout or block (355); a purged prescription (363). A hidden
      prescription is `rowItem`'s refusal, proved by 11b.
    - It is the ONLY writer of a program row's numbers. The old V1-9 fix-a-set path is deleted
      (LEGACY-1; its proof and mutations 449 and 450 in C2a, the function in C2b).
    - `bad_value`: a number not in the unit the row was LOGGED in, or a blank (353; C28). The
      prescription's own fit (`fitsItsType`) is NOT checked: Change judges the row as logged.
    - The write is `updateEntrySetRows` (`session-rows.ts`): the one LIVE set (356) and its
      quantities by slot and stored unit, each UPDATE asserting one row, `updated_at` advanced to
      server `now()` on the set, its quantities and the entry (360–362). The text the row was logged
      against is kept. The unit conjunct is defence in depth: `amendRow` refuses another unit first,
      so no patch can redden it through Change.
    - 🔴 **A Change from an out-of-date screen writes nothing** (`seenValues`, the numbers the row
      showed; [plan](../plans/td-stale-change.md)). When the stored row is neither those nor the
      numbers sent, the answer is the stored row with `applied: false`: after every refusal above, and
      before any write, the `amended` mark included. The numbers sent being stored already is a retry
      whose answer was lost, and is written as ever. The entry is locked before it is read, so two
      Changes in flight cannot both pass. No `seenValues` (a page loaded before it shipped) is written
      as it always was. The proof: `verifyStaleChange` (mutations 1220 to 1223) and the race in
      `scripts/concurrency/amended-replay.ts` (1224).
24. **The export carries the program (FAM-1 14a)** ([plan](../plans/fam-1-14-export.md); the fold and
    the file are `write-path.md`'s): `verifyExport` ticks every tracking type through `logRow`, then
    asserts the strength log's bytes as `strengthMonthRows` → `foldStrengthMonth` → `buildStrengthLog`
    write them. It runs before `verifyDayPlan` because 366 changes the key R4 shares. The file keeps
    the workout's frozen name after a rename (364); a session of another athlete lends nothing (365);
    two purged prescriptions of different movements stay two rows (366).
25. **R7's program order is `(rank, idx, id)`** (`currentPrograms`; ADR 0007 Amendment 5, the
    maintainer, 2026-11-18): every program that stays comes before every program ending today. A put-on
    compacts the open rows' `idx` and leaves a row closing today at its number, so under `(idx, id)` an
    unrelated put-on could swap two programs (mutation 367). Each current program also carries its
    placing row's `activeFrom` and `activeTo`, which lane P's program view reads instead of re-deriving
    the rank rule.

### The read path

```mermaid
flowchart LR
  IN["scope · profile · day · today"] --> PRO["isLiveProfile → else null"]
  PRO --> ASG["dayAssignments (E1 live)"] --> SLOT["weekSlotsOn, scheduleFacts (moves)"] --> RX["live prescriptions → prescriptionTerms (E5)"]
  PRO --> LOG["programRowOf ∧ movement (E4) ∧ live (E3) ⟕ scoped workout / prescription (E1)"] --> VAL["readStoredRows (values + origins)"]
  PRO -->|"writable only"| HELD["heldEntriesOnDay (un-ticked slots)"] --> VAL
  LOG -->|"live workouts that left the week"| RX
  RX --> MOV["movementIsAvailableTo (E2)"]
  LOG --> MOV
  MOV --> PREV["previousRows (writable only)"]
  PREV --> OUT["Omit&lt;DayPlan, 'athletes'&gt;"]
  VAL --> OUT
```

26. **A ✓ that races an un-tick saves** (lane S's #578 pattern): when the insert skips and the
    re-reads find no holder and no taken set (the holder was hidden between the statements),
    `logRow` re-runs the insert once; a second miss still throws. Proved with a statement-level
    `AFTER INSERT` trigger in `verify/day.ts` (`verifyRowRace`), staged by the harness's
    `stageHideDuringInsert`, which the check-in and bodyweight race shares; mutation 372.
27. **C32 and C37 in the reader** (contract invariants 32 and 33, `program-contract.md`):
    - `resolveDayPlan` takes the movement library as an argument. The DAL passes the library in effect
      (`CATALOG_LIBRARY`, `lib/dal/catalog-library.ts`; K29); the proofs pass the test library, re-slugged to the proof seeder's global rows.
    - A GLOBAL movement whose entry has a label gives its item `supervision`, live or removed (the
      label follows the movement). A household's own item never carries one, whatever its slug.
      Mutations 373 and 374.
    - `currentPrograms[].endsToday` is present only for a program `programEndsToday` ranks last
      (ADR 0007 Amendment 5; mutation 375), the same rule `currentPrograms` sorts by.

28. **The 14b partition proof** sits beside `verifyExport` in `verify/day.ts`: it logs every kind of entry
    and plants a hidden check-in, a bodyweight metric under another activity and a weigh-in naming a
    movement, then asserts each live entry is in exactly one export file (the read is `write-path.md`'s;
    mutations 368–371, 376–379).
29. **`prescribedSets` is `setsOf`'s own count** (PERF-3 1b): `prescribedSetsOf(prescription,
trackingType)` gives the prescribed sets for a set-row type and `null` for a one-row type, and
    `setsOf` builds rows 1..N from the same function, so the rows a writable day shows and the
    number a screen compares a row's `set` to cannot disagree. An item whose prescription was
    removed carries `null`. `db:verify` proves it ("PERF-3 1b: prescribedSets is the prescribed
    count", with an extra set 5 logged past 3; and R4's removed item), beside the fixture
    round-trips, which compare the whole item.
30. **The resolver's reads start as soon as their inputs are read** (PERF-3 PR 4). After the
    athlete, the live anchor (`liveAnchor`: assignments, then the day's week slots) and the logged
    rows start together (and, on a writable day, the held slots, `heldEntriesOnDay`, chunk 2b); the
    prescriptions and movements (`itemsOf`) wait for both anchors, and the logged rows' and held
    entries' values and origins (`readStoredRows`, one statement for both) run beside them; PREVIOUS waits for all of it (it needs the
    movements' tracking types). Every statement is the one it was, with the same arguments: 11
    round trips in a row become 8 on a day with all of them; the held slots add one statement and
    no round trip, and so do the schedule facts and the day's extras (22 statements in 10 rounds on the
    reads test's page, 24 with an extra logged; a
    future day that falls back takes 13, one of them the facts'; a day with a workout moved in takes one
    more, for that workout's row, `movedInSlots`). A held-only day (un-ticked
    sets, nothing logged) adds the held read and the two value reads, which would otherwise not run.
    On the app's pool each read takes its own connection, and the resolver holds at most **4** at
    once: on a writable day the assignments, logged rows, held slots and extras; then, with an extra
    logged, the week's slots, the schedule facts, the stored values and the extras' sets (the page's count
    and the pool ceiling: `day-page.md` invariant 8). 🔴 So in the app `exec` must be a **pool**: on one
    node-postgres client or transaction, pg 8 queues the overlapping queries with a deprecation
    warning and pg 9 drops that (the docblock on `resolveDayPlan`; no type or runtime guard, since
    the `Executor` type admits transactions and `db:verify` passes PGlite's). PGlite serialises its
    own queries, so `db:verify` runs them in turn, with the same results. The logged rows' promise is awaited by both
    of its readers inside one `Promise.all`, so a failure on either side rejects the call and
    nothing rejects unobserved. A new read starts where its inputs are, inside that `Promise.all`;
    `apps/web/app/p/[profileId]/day-page.reads.test.ts` counts the rounds.

31. **The day DAL resolves the household scope itself** (moved from [day-page.md](./day-page.md)
    invariant 8 at Beta 1 chunk 0 PR 11, with `lib/dal/day/` and the row actions); lane E's resolver sets `writable`, `future`
    and `canGoForward` (C17), and the DAL adds `athletes`. The tenancy scan (`lib/dal/scoped.test.ts`) reaches sub-directories, so it
    holds `lib/dal/day/` to that. 🔴 **A row write resolves it ONCE** (PERF-3 2a): the action does
    not pre-read the athlete; its one DAL call runs `rowScope` (`lib/dal/day/row-scope.ts`), which
    resolves the scope and reads the athlete in it, then hands the scope to lane E's writer and
    `reportRowMiss`. An athlete outside the household is `not_found` there, reported as
    `resolve_profile`, with no writer call, the bytes the action answered before. The writer's own
    `openProfile` still checks the athlete inside its transaction. Per write: 2 `auth()` calls and 1
    membership lookup (3 and 2 before; `row-actions.statements.test.ts`). No scope is handed down
    from the action, and the four actions are household-addressed in the matrix
    (`row-actions.registry.ts`). A ✓ reads the activity type **alongside** `rowScope`, not after it
    (PERF-3 2b): a reference read shared by every household, so it reveals nothing for an athlete
    that is then refused; `day.test.ts` pins the overlap. The other three writes never read it.
    Against a working database a refusal keeps its bytes, its miss report and no writer call; on a
    database failure the lookup throws to `error.tsx` as `rowScope`'s own query would.
    [write-path.md](./write-path.md) invariants 1, 2 and 8 still apply to the actions and the DAL,
    though the guide gate no longer sends a PR there.
32. **A new Server Action module brings its own registry and test files** (moved from
    [day-page.md](./day-page.md) invariant 13 at Beta 1 chunk 0 PR 11), so a PR edits no
    shared table ([write-path.md](./write-path.md) invariant 1 names the three files). The
    exceptions are the two pinned lists: the module list in `app/pages-need-a-session.test.ts`, and
    the row-limit list in `mutating-actions.test.ts` (one line each, sorted).
33. 🔴 **Today is read in the row actions and nowhere below** (moved from [day-page.md](./day-page.md)
    invariant 17 at Beta 1 chunk 0 PR 11; AGENTS.md → Server conventions, Time; FAM-1 board, 2026-11-16; plan row 12b's "works out the athlete's `today`" is the action's job, not `day.ts`'s). The
    action calls `getActiveLocalDay()`; `lib/dal/day/day.ts` and lane E's writers take `today` as an
    argument, and the writer holds the row's `day` to the window itself (`rowDayOpen`: today and
    yesterday, never a later day, an archived athlete never). So a crafted older or future day
    answers `closed_day` whatever the page rendered. Since 12c the older forms' `isWritableDay` and
    `resolveDeclaredDay` are the same window (they call the shared `inWritableWindow`, D32), so
    bodyweight, practice and a row agree. The page reads today too, from the same zone, to resolve
    the day it renders and hand it to `getDayPlan`.
34. 🔴 **A writer that copies `movements.name` onto an entry reads the movement row `FOR KEY SHARE`
    first, before any entry lock; today those writers are `logRow` and
    `addExtra`, and Change never locks the movement.** A rename (the runbook's "A typed item's name, replaced on its logs (Q12)" Apply, and PRIV-3 3c-iii's script,
    [plan](../plans/priv-3-guarded-deletion.md) R3c-4) locks the row `FOR UPDATE`, then rewrites
    `entries.movement_name`. `logRow` passes `rowItem` `lockMovement: 'key share'`, so step 6's read
    takes the lock in the same statement: a ✓ already past step 6 commits first and is renamed with
    the rest, and a later one waits and reads the new name (READ COMMITTED re-reads the row after the
    wait). So no ✓ can write the old name after a rename commits. The app's own rename
    (`renameHouseholdMovement`, [write-path.md](./write-path.md)) takes the same `FOR UPDATE` and
    rewrites no log. Only the locked call's type returns
    `movement.name` (`rowItem`'s overloads).
    - **The order:** movement, then the revive's entry lock, the rename's order. `amendRow` locks its
      entry at step 2, before `rowItem`, so it must never pass the option: against a rename it would
      deadlock. It never writes the name. **A replay's `FOR SHARE` (invariant 35) is an entry lock too,
      at step 3 before any movement lock: safe only because every `answerHolder` call is returned at
      once, so nothing is locked after it.** Never carry on past it.
    - **The waits it adds:** an entry insert's foreign-key check already took this lock, later; the
      revive (an `UPDATE` that keeps `movement_id`) took none. Held from step 6, a ✓ on a
      household-owned item now holds the movement before it needs the profile, the reverse of the
      household erasure's `LOCK_ORDER`: one more route to the `40P01` that erasure already accepts
      (one side aborts; an aborted erasure re-runs from its dry run). The row writers
      wait at most `LOCK_TIMEOUT` (5 s, invariant 38), so a ✓ behind a rename that holds the row
      longer throws 55P03. A replay waits the same way behind whatever holds its entry: a Change, an
      un-tick or re-tick, a new ✓, a Clear day or its Restore, a rename, an erasure.
    - **`addExtra`** reads the item, its name included, in the one statement that takes the lock, and
      takes no entry lock (mutation 1076). **A new writer of `movement_name`** takes the same lock
      before its entry lock, and joins the proof: `verifyLogLocksTheMovement` fails when any file
      under `writers/` but `log-row.ts` and `extras.ts` names `movementName`.
    - **The proof:** with `session_replication_role = replica` (every foreign-key check on
      `movements` takes the same table lock and would hide a missing one), `rowItem` unlocked takes no
      lock, a ✓ and `rowItem` locked do; the source pins the one `.for(` in `row-steps.ts`, the
      literal and its place in `logRow`, and Change's lone entry lock. The wait itself needs two
      connections (3c-iii's proofs). Mutations 700 (the read unlocked), 701 (Change takes it), 702
      (every call locks), 703 (`FOR UPDATE`) and 704 (the name read apart from the lock).
35. 🔴 **The ✓ and Change store where each number came from, and only the server works it out**
    (Beta 1 G1 chunk 2a; [plan](../plans/beta1-g1-chunk-2-thin-slice.md) D2, D5, D6; spec L3, K4).
    - **One rule, imported:** `logRow`'s step 10 fills through `fillRowWithOrigins` (its refusal is
      `fillRowValues`', so `bad_value` and the check order are unchanged), and `amendRow` takes
      `rowOrigins` over the row as logged (`storedRow`, read under its step-2 lock). Neither restates
      the rule (`value-origins.ts`). No write schema names an origin; one a client sends is dropped
      by the schema (`row-actions.test.ts`, L3).
    - **The held row:** a revive works the origins out again over the slot's held set
      (`slotRevivePick`, `hide_reason` NULL), read **after its `FOR UPDATE` and before the savepoint**
      soft-deletes that set (`revive-order.test.ts`). A Clear day's row is revived but holds nothing,
      so its numbers are worked out as for a new ✓. A pre-G1 held row holds NULL origins, and a number
      kept from it stays NULL (`unknown`, the truth).
    - **Stored by the set helpers** (`session-rows.ts`), whose `origins` argument is required (`null`
      stores none); `unknown` is a NULL column, and `no_copy` stays NULL (G1b). The fixtures pass `null`.
    - **Empty reps copy the set before** (chunk 2c; spec L2, L4): `copySource` hands the prescription's
      live earlier sets, in the athlete's own session of the workout, to the shared `rowCopy`, which
      picks the nearest and gives way to the prescription's reps when equal. **Read before the fill**,
      so a target with no number (`8-12`) is filled by the copy instead of refused, and before the
      first write, so the session is looked up, never made. The same copy goes to **both** fills, step
      10's and the held row's: without it the second would name a copied number `prescribed`. Reps
      only, **never a load**. It takes no lock: two phones at once may read the earlier set as it was just before the other's write, so at worst the ✓ stores its old reps, or a farther earlier set's (`copied` from it), or the prescription's as `prescribed`, or answers `bad_value` where the prescription gives none. A
      replay answers at step 3, so nothing is refilled (RG20). The live page passes `copiesReps`, so
      the field shows what the ✓ will store (day-page.md invariant 32): change the two together.
    - 🔴 **A set changed since its ✓ says so, and the ✓'s replay is honest** (2w7, P79, RG37). Change
      sets `entries.amended` TRUE, one to the same numbers included; while it is TRUE a replay of the
      ✓ answers the row as stored with `applied: false`. A new ✓ on the un-ticked set clears it with
      NULL **in the revive's own `.set`, never in `UNHIDE`**: a re-tick uses `UNHIDE` too and must
      keep it. The replay takes the entry `FOR SHARE` before it reads the mark and the numbers
      (`answerHolder`), so a Change being saved cannot land between the two reads, and reads the
      `client_id` again under that lock: a new ✓ may have taken the entry over, and then the retry is
      `slot_taken`. `writeRow`
      (`row-actions.ts`) copies its answer key by key, so a new key of the result is added there too.
      The proof: `verifyAmendedReplay` (mutations 1130 to 1133) and the race
      `scripts/concurrency/amended-replay.ts` (1134, 1135).
    - The day's read of origins is invariant 36.
    - **The proof:** `verifyStoredOrigins`, twenty vectors read from the columns. Mutations 714 (the
      ✓ ignores the copy), 719 (a revive forgets it), 705 (the insert drops the origins), 706 (every number `typed`), 707 (Change keeps every stored origin)
      708 (a cleared row counts as held) and 709 (Change drops a quantity's origin).
36. **The day's read hands back each number's origin, and what an un-ticked set held** (Beta 1 G1
    chunk 2b; [plan](../plans/beta1-g1-chunk-2-thin-slice.md) D7, D8; spec K5, L5).
    - **Origins** sit beside a logged row's `values`, from `readStoredRows`; a NULL column is no
      key (invariant 35's `storedOrigins`), so a row logged before 2a has no `origins` block.
    - **`unticked`** is set where the row is assembled (`untickedOf`), never beside `logged`: only on
      a writable day's scheduled workout, only for a prescribed set (1..N, or a one-row type's row),
      and only where the day form of the revive's own pick (`heldEntriesOnDay`) holds the slot. So
      the read and the ✓ never choose different entries, a Clear day's row (`hide_reason` set) is on
      no list, and neither is an added set's or a removed prescription's hidden row (P78; an added
      set's would need R3's `setsOf` to list a set past N). The slot is this athlete's entries in
      this athlete's session, so another athlete's entry planted there is never held (R5).
    - **The proof:** `verifyUntickedRead` (`scripts/verify/day.ts`, seven vectors), and the pending
      fixtures `unticked-set`, `unticked-yesterday` and `origins-and-marked-weight` deep-equal the
      resolver on their planted worlds, less 2w's keys (`verifyPendingOrigins`). Mutations 710 (the
      read drops the origins), 711 (the read's slot loses its athlete conjunct), 712 (a cleared row
      is held) and 713 (the read takes the oldest hide).
      The case table's `untick-reload-retick`, RG08 and RG11 run both runners.

37. **A moved workout is on its new day and off the old one** (Beta 1 G1 chunk 2w 2w5; spec P4). The
    anchor reads the athlete's schedule facts (`scheduleFacts`, `queries/program/schedule-facts.ts`,
    [program-writers.md](./program-writers.md) invariant 28) beside the week's slots, and the
    contract's `scheduleKeys` answers `moved`, `movedAway`, `canMoveBack` and `occurrences` from them.
    - **The week's slots stay the list of what is due at home**, and the page and the ✓ judge a move
      by one rule over one read (`workoutDueOn`, `scheduleFacts`; invariant 40). A workout moved away is taken off that list; a moved-in one follows its program's slots, in
      `occurrencesOn`'s order, under its own slot's label on that weekday or none.
    - `movedAway` is on every day (`[]` for none); `occurrences` only from yesterday to the end of
      the look-ahead, where a card can open Move day.
    - `canMoveBack` and `occurrences` are judged against **today**, never the open day.
    - `db:verify`: `verifyMoves` (every pending day fixture, less extras) and `verifyMoveRules`.
      Mutations 966 to 976 and 978 to 982.

38. **Each athlete's weekdays are dated, and every row write joins the athlete's lock domain**
    (Beta 1 G1 chunk 2w 2w4; spec P1, K12, § Workout occurrences → Locks).
    - **Due means a weekday row in effect that day:** `assignmentDueOn` (`queries/program-assignments.ts`)
      reads `coalesce(effective_from, active_from) <= day` and `effective_to` NULL or `>= day`, both
      ends inclusive. A row with no `effective_from` applies from its assignment's first day until
      migration (f). So a past day keeps the weekdays in effect on it (P1's last line).
    - **The page and the ✓ read it alike.** The anchor lists a program's week slots only where one of
      its rows is `dueOnDay`; the program stays in `programs` (on it, with nothing due from it). The
      ✓'s step 8b (`isDueThatDay`) refuses `not_scheduled` there, after step 8's `program_changed`
      for an athlete not on the program at all (K12: one predicate, one code). Un-tick and Change
      still check the week slot only (`isScheduledOn`); until Change days (2w9) every row is all
      seven, so no day can tell them apart.
    - **The lock domain:** `openProfile`, step 1 of the ✓, un-tick, re-tick, Change and an extra's Remove (invariant 39), sets
      `lock_timeout` and takes the profile row `FOR SHARE`, before any entry lock (profile before
      entries, `clearDay`'s and the erasure's order). A schedule write (`lockAthletes`, `FOR NO KEY
UPDATE`) and a row write for one athlete never interleave; two row writes don't wait on each
      other's profile lock (on the same entry they still can). ⚠️ The bound covers every later wait in the transaction: a ✓ behind another phone's
      un-tick of the same row now throws 55P03 past `LOCK_TIMEOUT` (5 s) instead of waiting.
      **Add an extra and its Undo take it `FOR NO KEY UPDATE`** (`openProfileExclusive`, over `lockProfileExclusive`, which Restore all takes too): they count
      the day's extras before they write, so they wait on every other row write for the athlete, and it on them.
    - `db:verify` proves the read, the ✓'s refusal, Put on's dates and the lock (mode, order and
      timeout, from source). Mutations 1110 to 1118.

## Fake parity

The preview's fake (`apps/web/app/design/program/fakes.ts`) and the writer answer the same input the
same way, except:

- The fake has no household or archive, so `not_found` for a foreign id and `closed_day` for an
  archived athlete are the writer's alone. The fake answers `program_changed` for an unknown
  workout; the writer, `not_found` (it cannot tell unknown from foreign).
- A replay after the window has closed answers `closed_day` in both. A replay after a purge answers
  `not_found` in the writer only (the fake has no purge).
- **A mismatched workout and prescription** answers `program_changed` in the fake (the item is not
  in that workout) and `not_found` in the writer (plan M2).
- The writer answers the values **as stored**: `numeric(8,3)` rounds a quantity to three decimals,
  so 40.12345 answers 40.123, where the fake answers what was typed.
- The writer's "on the program that day" check (step 8) reads `program_assignments` through
  `onProgramOn` (`assignmentOnDay`); the fake reads it from the fixture. The resolver's `onProgram`
  reads the same conjunct. Step 8b (due that day, invariants 38 and 40) reads the dated weekday rows and the moves.
  ⚠️ The fake answers a ✓ on a workout its day does not list `program_changed`, the writer answers a
  weekday not in effect `not_scheduled`. No case reaches that day until Change days (2w9) writes fewer
  than seven rows, so the parity is owed there, with the `dated-weekdays` capability (plan D5).
- **Change** answers alike in both (C28 aligned the fake's unit to the row's stored one), but for
  the fake's missing household and archive, as above.
- ⚠️ **The item's unit is one rule**, `itemUnit` (`@mat-plan/shared`, C13): the type's fixed unit
  first, else the slot's prescribed unit. `DayItem.unit` calls it through `prescriptionTerms` for a
  live prescription (a removed one takes the unit its entry was stored in), so a row's placeholder
  and its ✓ agree.
- ⚠️ **Four rules the fake had before the writer** (chunk 0 PR 13, P78–P80; the chunk 2 thin slice
  brought the first three to the live app, and 2w's 2w7 the last):
  - **Value origins** come from one rule, `rowOrigins` / `fillRowWithOrigins`
    (`packages/shared/src/program/value-origins.ts`): a number the client sent is `typed`, one
    filled from the prescription `prescribed`, except that over an un-ticked set a number sent
    unchanged keeps the origin and never-copy mark it held (L5). An amend makes each changed number
    `typed` and keeps the rest. The fake calls it, and since chunk 2a so do the live ✓ and Change
    (invariant 35). `last` comes only from a fixture in the fake.
  - **The copy forward** (chunk 3a's R1, spec L2 and L4): an empty reps field on the fake's ✓
    takes the nearest logged earlier set's reps, `copied` with that set, unless they equal the
    prescription's (`rowCopy`, then `fillRowWithOrigins`). Since chunk 2c the live ✓ does the same,
    by the same two helpers (invariant 35), so this is no longer a difference.
  - **An un-tick** leaves the day plan's row for a prescribed set with `unticked` set (the row
    DTO's field; the action itself answers `hiddenAt`). The fake drops the row of an added or
    removed-prescription set, and the item with its last row; a re-tick puts the item back at its
    place in the workout's item order as the fake was made.
  - **A ✓ replay after an amend** answers `{ ok: true, applied: false }` with the current values in
    both (since chunk 2w's 2w7, invariant 35), so this is no longer a difference. The fake keeps its
    own per-entry flag. A replay while the entry is hidden answers `own_hidden` first in both.
- **A replay is matched by `clientId` alone in the fake.** The writer first checks that the held
  entry is on the write's own workout, prescription and set, and answers `not_found` when it is not
  (`classifyRowHolder`'s pin); the fake answers the held entry's result whatever the coordinates.
  The day screen never re-sends a `clientId` for another set.

39. **An extra is an entry outside any program, and one conjunct says so** (Beta 1 G1 chunk 2w 2w8;
    spec K9, L11). `extraOf(profileId, day)` (`queries/day/extras.ts`): this athlete's movement entry
    on this day with no session, no prescription and no `kind`. The day's read, the replay, Remove
    and Undo all go through it, so none can reach a program row or a sibling's entry.
    - **The refusal order is the fake's:** athlete, day (today only for Add; today or yesterday for
      Remove and Undo), replay, item, amount, on a program that day, room for one more.
    - 🔴 **An athlete has at most `MAX_DAY_EXTRAS` (70) live extras in a day**, refused as
      `limit_reached`. Three writes can add one, and each counts with `roomForExtras` under the
      athlete's exclusive lock: Add, Undo, and Restore all (`restoreClear`, which brings back what fits:
      [delete-and-restore.md](./delete-and-restore.md)). A new write that puts an extra on a day does
      the same, or two phones pass the limit together. A replay is answered before the count, so a retry
      of the 70th is never refused. All three lock through `lockProfileExclusive` (`ownership.ts`), which
      bounds the wait (mutation 1129). Mutations 1122 to 1125; the locks are pinned from source, and raced
      on two connections (1126 to 1128), each write against its own kind: against an Add, whose lock is
      exclusive, a write that had lost its own would still wait.
    - **What a type takes is `extraAmountFits`** (`packages/shared`), which holds a quantity to its
      unit's ceiling as a ✓ is. **The item's own unit is never read:** a distance
      is stored in the unit sent with it, and refused without one; a count is stored in `count`; and a
      unit sent for any other type is refused (mutations 1210 to 1212).
    - **Two sends of one `clientId` at once** store one extra and both answer it: the second waits on
      the athlete, then is a replay. Sent for two athletes, they meet on the id itself, and the second
      is `not_found` (mutation 1079). Both are proved on two connections in `scripts/concurrency/extras.ts`. The rest is in
      `verify/extras.ts` (mutations 1071–1075, 1077 and 1078; 1070 fails
      first in `verify/day-plan.ts`, 1076 in `verify/day.ts`'s lock proof).
    - **A removed extra stays hidden** and is not reused by a later Add.
    - **An extra cleared with its day is not Undo's to restore** (`not_found`, to a Remove too): only
      that clear's own Restore all brings it back, so an old Undo on another phone cannot undo part
      of a clear. Proved in `verifyExtrasOnAClearedDay` (mutations 1120 and 1121).

40. 🔴 **A set is logged where its workout is due, moves included** (Beta 1 G1 chunk 2w 2w6; spec P2,
    K12). The writer of moves is lane P's `moveWorkout`
    ([program-writers.md](./program-writers.md) invariant 30).
    - **The ✓ asks one question**, `isDueThatDay`: `workoutDueOn` over the athlete's `scheduleFacts`,
      read under the profile lock. The day a workout was moved to is due; the day it left is not.
      This replaces steps 7, 8 and 8b as the test; on a no they still pick the word, in their
      old order (`not_scheduled`, `program_changed`, `not_scheduled`).
    - **Un-tick and Change ask a wider one**, `isScheduledOn`: the workout's week has it on that
      weekday, **or** this athlete's active move lands it there. It reads neither the assignment nor
      their weekdays, so a set already logged stays correctable after Take off or a week edit.
    - A re-tick, or an extra's Undo, of a delete more than 30 days old would answer `not_found`; neither
      reaches past yesterday (delete-and-restore.md invariant 8).
    - A re-tick checks no schedule. An un-ticked set counts as started, so its workout cannot be moved
      away under it; Change days (2w9) owes the check.
    - ⚠️ **An accepted limit:** Restore all asks no schedule either. Clear a day, move its workout away, then
      Restore all: the sets are back on a day the workout has left, and it is due again on its new day.
      If that day held it only by a move since undone, those sets can be cleared again but not corrected.
    - `db:verify`: `scripts/verify/move-workout.ts`. Two connections:
      `scripts/concurrency/moves.ts`, a ✓ and a move home in both orders. Mutations 1162 and 1163.

## Changing it

Start from the step's row in the plan (§5) and the decisions it cites (D3 and D20 for how a row is
stored, D7 for a logged day, D13 for an empty ✓, D18 for a replay after Clear day). Re-run
`pnpm db:verify` and `pnpm db:mutations`.
