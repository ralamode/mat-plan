# Beta 1, gate 2, S6: copying, archiving, taking turns and swapping workouts

> **Status: draft, in review.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Deltas 1 and 2, and
> [ADR 0007](../decisions/0007-scheduling-model.md) with Amendments 7 and 8. Shapes: [F0's plan](./beta1-g2-f0-contract.md), PR 9. Screens: F0's programs page (#1226),
> then gate 2's prototype, `docs/prototypes/beta-1/g2/feel-first.html` (#1235, signed off _(maintainer, 2026-12-29)_, still an open PR), which governs where the two differ. Where either differs from
> the spec, the spec wins. No code ships with this plan.

## Goal

- **Copy** a program, or give one athlete their own copy. **Archive** one that is no longer used, and bring it back.
- Let a program's workouts **take turns**, in order, on each athlete's own days.
- Mark a workout as not needed for the streak, and an exercise as optional.
- Give one athlete **their own weight** in a shared program.
- On a day, **do another workout or a practice instead** of the one that is due, and change your mind until the day is final.
- Stop offering a movement: the group archives its own, and the operator withdraws one from the shared library.
- When two people edit one workout, the second is told, and nobody's work is lost.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs6`, on the critical path.
- **Base:** the app on `main` with Beta 1's accepted screens. S6 adds only what the spec decides, and changes no existing styling.
- **Waits for:** F0's PR 9; S1's `bringUpToDate` and its guard ([S1a](./beta1-g2-s1a-days-kept.md) A7 to A10, A12), because every writer here rewrites something a past day asked for; chunk 2w's move and
  change-days writers; G1b's weight check in the writers; and places in the migration queue.
- **Next:** the exit chunk, whose end-to-end fixture uses a rotation, a replacement and an archived program.
- _Roadmap alignment (2026-12-29): advances `CLONE-1`, `RETIRE-1`, `TGT-1`, `SCHED-1` and `CAT-6`; keeps `BLOCK-1` and `SWAP-1` additive; adds nothing `ID-1` would have to undo (§ Privacy). Checked against
  `plan.md` and `roadmap.md`._

## What `main` has today

Read at `c8ad6fad1`.

- **No program can be copied or archived.** `copyWorkout` copies one workout, with its coach's notes and quantities, and drops every athlete's target. `copyStarter` writes the starter. `program_blocks` has no archive column and no link to a source.
- **Nothing limits how many programs a group makes.** Workouts per program and items per workout are limited.
- **Last save wins.** `saveWorkout` sets the workout's `updated_at` on every save of an existing workout. Other writers don't: the three operator removals in `scripts/corrections/` delete items and leave it alone, so a stale draft could put a removed item back.
- **The rules and the ✓ are two paths.** `regularlyDueOn`, `workoutDueOn` and `occurrencesOn` (`packages/shared/src/program/dueness.ts`) decide what is due. The day page uses them for moved workouts and SQL for the rest; the ✓, un-tick and Change ask in SQL. Chunk 2w converts the ✓ only.
- **A session is found by athlete, day and workout** in six places: `workoutSessionSlot` (used twice by `log-row.ts`), `day-plan.ts`'s grouping, `held-row.ts`'s key, `schedule-facts.ts`'s `sets`, and `take-off.ts`. `SESSION_WORKOUT_DAY_UNIQUE_INDEX` allows one. PG19 needs two.
- **The day page and the ✓ do not read `prescription_targets`.** Only the seed writes it, as text. That text does reach the export's `prescribed` column, through `programDayRows`.
- **The weight check has no server caller yet.** The rules are in `packages/shared/src/program/weight-check.ts`; G1b wires them in.
- **The editor takes whole reps and one number of sets,** in the shape and in the writer. A range is a server change, not a screen's.
- **The unsaved draft lives in the open page only,** in the workout editor. The week editor has no warning on leaving.

## The PRs

**40: eight migrations and 32 others. That is four over the approved 28 to 36** (question 2). The review found the four: P1, which lets the lines run beside each other at all, and three splits (R2, I3, V1), so that what reads new data is live before what writes it. Not counted, because other groups own them: the spec's Delta (D0) and three privacy notice PRs (N1 to N3).

"Files" names what a PR owns. Files that several PRs meet in are listed once, in § What can run side by side. Every PR also brings its tests, its guide and its changelog fragment. **"Mn" in Waits for means applied in production,** not merged.

### Before the lines start

| #   | PR                        | Holds                                                                                                                                                                                                                                                                                                                                                                            | Waits for      |
| --- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| D0  | The spec's Delta          | What this plan adds to the spec: the session's two columns, the swap of its unique index and the rollback limit that brings; where the pick is kept; who keeps today; `stale` on a switch and on a week saved while turns are on; `archived` on every edit; the word for a ✓ on the other version; when an athlete's own numbers are deleted. F0's PR 9 takes its shapes from it | Questions 1, 2 |
| P1  | Folders and shared lists  | The new writer, query, access-layer and component folders with their exports in `packages/db/src/index.ts`; their rows in `program-imports.test.ts`; the new guides with `owns:`; the lane list in G1's spec; `roads.ts` and its scanner (§ Own weights). No behaviour                                                                                                           | F0 9           |
| N1  | Notice: programs          | A copied program, an archived program or movement still held, an athlete's place in the turns                                                                                                                                                                                                                                                                                    | D0             |
| N2  | Notice: own numbers       | An athlete's own numbers, when they go, and that the export has them                                                                                                                                                                                                                                                                                                             | D0             |
| N3  | Notice: something instead | Which workout a session was, what stood in for what, a practice's "completed"                                                                                                                                                                                                                                                                                                    | D0             |

### Migrations (lane A), in queue order

| #   | Adds                                                                                                                                                                                                                     | Inserts that fail until it applies             | Its first user |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | -------------- |
| M1  | `program_blocks`: archived day, copied-from (set null, no name kept), with the erasure letter for copies                                                                                                                 | A new program, a starter                       | C1, A1         |
| M2  | `workouts`: counts toward the streak (default yes), the last save's id and time, both or neither. `prescriptions`: optional (default no). Validates M1's key                                                             | A new or copied workout, a new item, a starter | E1, E3         |
| M3  | `program_blocks`: mode (`fixed_week` or `rotation`, text and CHECK), when the order was last saved and by which save. `rotation_slots`, `rotation_anchors`                                                               | A new program, a starter                       | R2a            |
| M4  | `prescription_target_quantities`; on `prescription_targets`, the last save's id, and a check that a new row leaves the two old text columns empty                                                                        | None: only the seed inserts                    | W1             |
| M5  | `sessions`: first due day (empty means not recorded, for good) and `stands_in` (not null, default no). **Both** new unique indexes: one live session in its own right, and one standing in, per athlete, day and workout | Every ✓, weigh-in, practice and check-in       | I2             |
| M6  | `workout_replacements`. `entries`: a practice's "completed" tick, true or empty, on practice rows only                                                                                                                   | Every ✓, weigh-in, practice and check-in       | I3a            |
| M7  | `movements`: archived time, on a group's own only; withdrawn day and reason, both or neither, on a library movement only                                                                                                 | A new item with a typed name                   | V1a, V2        |
| M8  | Drops the old one-session index, and nothing else                                                                                                                                                                        | None                                           | I3b            |

- **A check over columns the same file adds needs no second migration:** it carries a reasoned `squawk-ignore`, as 0033, 0035, 0037 and 0038 do. M1's key to its own table is the one thing added `NOT VALID`, and M2 validates it.
- **M1, M2, M3, M5, M6 and M7 merge behind the promotion gate** the maintainer decided for G1's _(2026-12-01)_: the build that names a new column is promoted after the migration has applied. M5, M6 and M8 also merge outside logging hours, with a 2-second lock timeout, `sessions` before `entries`.
- **M4 may move back in the line** if own weights are late, and M7 may move anywhere. M8 is last because it waits for I2.
- **M5's proofs drop the old index first,** inside the transaction each rolls back, so the new one is what refuses. One mutation per index. I2 lets the existing proof accept either name; M8's PR re-points it and the mutations that name the old index.
- **Each brings** its erasure edges, letters and mutation (`erasure.md` invariant 8), its line in `scripts/restore/plan.ts`, its steps in the runbook's three removal procedures and in the full copy, its inventory rows, the list of locks it takes, and its line in the runbook's list of what fails meanwhile.
- **CD5 has no runner today.** S1's migrations owe it first, so the command that runs the last deploy's writer tests and `db:concurrency` on the new schema is asked of S1. **M1 waits for it.** Two kinds of proof are left out by name, because a new table turns them red on purpose: the schema's shape and the erasure graph. M8 is the stated exception: its PR shows that production already runs I2.

### Library: copy and archive

| #   | PR                      | Holds                                                                                                                                                                                                                                                                                                                                                    | Waits for   |
| --- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| C1  | Copy, on the server     | `copyProgram`, with the source locked `FOR SHARE` so a save can't land halfway, and `stale` when a version it was shown has moved; the limit of 100 programs on every way to make one, **with its words**, since New program can already meet it. A test fails when a column is neither copied nor listed as left out. PG6, PG7's "no target", PG15      | M3, N1      |
| C2  | Copy, on screen         | The Copy sheet, and what it says on `stale`                                                                                                                                                                                                                                                                                                              | C1, E3      |
| A1  | Archive, on the server  | `archiveProgram`: one write that ends the ticked assignments and archives, or answers `in_use` with the new list. `restoreProgram`. `archived` from Put on and from every edit of an archived program, with its words. A workout due today stays owed; with someone's last day today, nobody new joins and it is listed as archived tomorrow. PG10, PG11 | M1          |
| A2  | The library read        | `programLibrary`: active and archived, with who is on each. Closes `ASSIGN-READ`, `PROGS-1` and `V1-22` A4-4 after checking each on `main`                                                                                                                                                                                                               | A1          |
| A3  | Archive, on screen      | The panel: everyone on it, archived athletes included, each ticked to take off, with moved workouts named; one Archive button sends the lot. The new list on `in_use`; Archived programs, an archived program's own page, Restore                                                                                                                        | A2, N1      |
| C3  | Give one athlete a copy | `copyAndSwitch` and its sheet: their own weights ticked, the first workout filled in with their next one. PG7, PG8; PG13 and PG14 for this road                                                                                                                                                                                                          | C2, R2b, W2 |

### Editor: optional, counting, and saving over someone

| #   | PR                                   | Holds                                                                                                                                                                                                                                                  | Waits for                                                    |
| --- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| E1  | Optional and counting, on the server | The save keeps both, and **a save without them leaves them as they are**, so an old tab can't turn an optional item required. The day read and the facts a day is judged by read both. ST6's counting fixture; vectors 16, 35 and 36's first half      | M2; F0's order of locks between an edit and a first ✓ (PG20) |
| E2  | Optional and counting, on screen     | "Needed for the streak" and "Optional" in the editor, the mark on the program page, "Optional" on the day; with every item optional, the prototype's line that one ticked set finishes the workout                                                     | E1                                                           |
| E3  | A save says what it read             | `editVersion` and `saveClientId`, optional; `stale`'s words, for Put on too. The list of writers that must move the version, the three operator removals included, under the same kind of guard as ST17's. **The editor doesn't send the version yet** | E2                                                           |
| E4  | Someone saved first                  | The editor sends it, with Keep mine, Discard mine and see the latest, Save as a new workout, and what differs. PG9                                                                                                                                     | E3                                                           |
| E5  | The version is required              | A save without the version or the kept-weights list, or a Put on without that list, answers `stale`. An athlete's restore never needs it. PG14 in full                                                                                                 | E4 live for a day and past the host's skew window            |

### Turns

| #   | PR                        | Holds                                                                                                                                                                                      | Waits for   |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| R1  | The rule                  | Rotation as a branch of `regularlyDueOn`; where an athlete's place goes after an edit; `keepsToday`, called by Change days too. All pure. PG1, PG2 and PG3 on fixtures                     | P1          |
| R2a | The day follows the order | The day page, the un-tick and Change ask `occurrencesOn`, as the ✓ does after chunk 2w; the facts carry the order. PG4                                                                     | R1, M3      |
| R2b | Saving an order           | `saveRotation`, `setStartingSlot`; a first place on Put on; new places when days change. PG3                                                                                               | R2a, N1     |
| R3  | Switching, both ways      | To turns and back, per athlete, from today or tomorrow. PG16                                                                                                                               | R2b         |
| R4  | The order, on screen      | The order as a draft with Save, and who gets what before saving; each athlete's next workout; the starting workout, on the page and as Put on's "First workout"; Save as a copy on `stale` | R2b, C2, E4 |
| R5  | Switching, on screen      | Both previews; workouts with no day in the kept week named; asking for a week when it has none                                                                                             | R3, R4      |

### Own weights

| #   | PR            | Holds                                                                                                                                                                                                                                                                                             | Waits for       |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| W1  | On the server | `setTarget`, `removeTarget`. **One function gives the number that reaches an athlete,** and the day page, the empty ✓ and its snapshot, the far-weight note, the capture, the export and every weight check use it. When own numbers go (§ Own weights). PG13. `TGT-1`'s plan gets a pointer here | M4, E1, R2a, N2 |
| W2  | On screen     | Weights for each athlete, its own page, and the button to it; the note in the editor that someone has their own                                                                                                                                                                                   | W1              |

### Something else instead

| #   | PR                                | Holds                                                                                                                                                                                                                                                                                                                 | Waits for                                                       |
| --- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| I1  | The rule                          | The replacement branch of `workoutDueOn`; "started" asked by workout, day and whether it stood in; what a replacement credits. PG12, PG19 and vector 38 on fixtures; Amendment 7's twelve cases, as Amendment 8 changes them                                                                                          | R1                                                              |
| I2  | A ✓ names its occurrence          | All six places that find a session by workout and day also ask whether it stands in. No screen changes                                                                                                                                                                                                                | I1, M5, N3                                                      |
| I3a | The day reads a replacement       | The day page, the facts, the capture and the export read replacements: live, taken off and put back. Work left after one is taken off is read as its own block. A program edit's lock covers athletes with one of its workouts standing in (Amendment 7, point 5), with S1a's ST6 case for someone not on the program | I2, M6                                                          |
| I3b | Replace, go back, put back        | `replaceWorkout` for a workout, `cancelReplacement`, `putBackReplacement`; the original's rows refused while it counts; `replaced` on a move; **a save that would empty a workout standing in is refused**. PG12, PG17; PG13 and PG14 for this road                                                                   | I3a, W1, M8                                                     |
| I4  | A practice instead                | A practice named before or after; its tick, in the activity file too. PG12's practice half                                                                                                                                                                                                                            | I3b; the spec's S3, whose PR gives each practice its own record |
| I5  | "Not doing this one?"             | The sheet; the replaced workout folded to one line; the weight question; go back, with its confirm; put back; **"Other training", where sets left after going back stay visible and correctable**. S3's section and this are one component: whichever ships first makes it                                            | I3b                                                             |
| I6  | A practice, on screen             | Practice in the sheet; the prototype's ✓ beside its minutes, which it then needs                                                                                                                                                                                                                                      | I4, I5                                                          |
| I7  | One workout in two versions       | The day offers both when they differ; a change of days that causes it is accepted. PG18                                                                                                                                                                                                                               | I2, I5                                                          |
| I8  | Emptying a workout that stands in | I3b's refusal becomes a question that names the replacement, checked again on yes. PG21                                                                                                                                                                                                                               | I3b, E5                                                         |

### Movements

| #   | PR                                    | Holds                                                                                                                                                                                                                                                                                                                                        | Waits for |
| --- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| V1a | Archived and withdrawn, on the server | The picker leaves both out, under every name, and typing an archived one's name offers it back. A withdrawn movement's first set answers `withdrawn` with the reason; the past stays readable, correctable and in the export. The facts know the day, so a day before it is judged as before. `archiveMovement`, `restoreMovement`. CD1, CD2 | M7, R2a   |
| V1b | The group archives its own            | Settings' list. An archived movement stays loggable wherever a workout already has it                                                                                                                                                                                                                                                        | V1a, N1   |
| V2  | A library movement withdrawn          | The guarded, dry-run-first correction; the mark, the reason and Remove in the workout editor. It first runs once V1a has been live for a deploy. Closes `CAT-6`; the runbook's workaround goes, and restoring a database gains a step that applies withdrawals again                                                                         | V1a       |

### Which PR builds each drawn state

| State in the prototypes                                                                                                                                                                   | PR                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Copy; a copy whose source moved; the limit reached                                                                                                                                        | C2; C2; C1                        |
| Archive panel, someone's last day today, archived list, an archived program's page, restored                                                                                              | A3                                |
| Own copy for one athlete                                                                                                                                                                  | C3                                |
| Needed for the streak, its mark on the program page, Optional, all optional                                                                                                               | E2                                |
| Someone saved first                                                                                                                                                                       | E4                                |
| The order, its preview, next workout, Put on's first workout                                                                                                                              | R4                                |
| To turns, back to set days                                                                                                                                                                | R5                                |
| Weights for each athlete, and the way in                                                                                                                                                  | W2                                |
| Not doing this one, folded original, go back, put back, sets left behind                                                                                                                  | I5                                |
| Practice instead                                                                                                                                                                          | I6                                |
| Two versions                                                                                                                                                                              | I7                                |
| Group's archived movements; a withdrawn one in the editor                                                                                                                                 | V1b; V2                           |
| **Not drawn yet:** a week asked for on the way back (R5); the question before emptying (I8). In the prototype Remove is disabled on the last item; the spec allows it, after the question | Each is drawn for its own UX pass |

## What can run side by side

Six lines. Each has its own folders and guide, made by P1. **They still meet in the files below, so "side by side" means different files at any one moment, not no shared files.**

| Line        | Writers (`packages/db/src/`)                | App (`apps/web/`): screens; data access                             | Actions                                    | Guide                                      |
| ----------- | ------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------ |
| Library     | `writers/library/`, `queries/library/`      | `components/program-library/`; `lib/dal/library/`                   | `app/programs/library-actions.ts`          | `program-library.md`, new                  |
| Editor      | `writers/program/save-workout.ts`           | `components/program-builder/`; `lib/dal/program/`                   | `app/programs/actions.ts`                  | `program-writers.md`, `program-builder.md` |
| Turns       | `writers/turns/`                            | `components/program-turns/`; `lib/dal/turns/`                       | `app/programs/turns-actions.ts`            | `program-turns.md`, new                    |
| Own weights | `writers/targets/`                          | `components/program-targets/`, the weights page; `lib/dal/targets/` | `app/programs/target-actions.ts`           | `program-targets.md`, new                  |
| Instead     | `writers/replacement/`                      | `components/day/replacement/`; `lib/dal/replacement/`               | `app/p/[profileId]/replacement-actions.ts` | `replacements.md`, new                     |
| Movements   | `writers/movement/`, `scripts/corrections/` | `app/settings/movements/`; `lib/dal/movements/`                     | `app/settings/movements/actions.ts`        | `movement-picker.md`                       |

**Files where lines meet.** One open PR at a time in each, in this order. The guide named rides with every PR on the row.

| Files                                                                                                                                                   | Order                                                                                       | Guide                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `schema.ts`, `erasure/`, `scripts/restore/plan.ts`, `scripts/verify/`                                                                                   | The migration queue                                                                         | `erasure.md`                               |
| `dueness.ts`, `schedule-rules.ts`                                                                                                                       | R1, I1, V1a, I3b, I7                                                                        | `program-writers.md`                       |
| `queries/day/day-plan.ts`, `program-rows.ts`, `held-row.ts`                                                                                             | E1, R2a, W1, V1a, I2, I3a, I7, after S1's A7 and A12                                        | `day-writers.md`                           |
| `queries/program/schedule-facts.ts`                                                                                                                     | E1, R1, R2a, V1a, I2, I3a, I7                                                               | `program-writers.md`                       |
| `writers/day/log-row.ts`, `amend-row.ts`, `row-steps.ts`, `prescription-terms.ts`                                                                       | R2a, W1, V1a, I2, I3b                                                                       | `day-writers.md`                           |
| `writers/program/assign.ts`, `take-off.ts`                                                                                                              | A1, R2b, W1, I2, E5                                                                         | `program-writers.md`                       |
| `writers/program/change-days.ts`, `move-workout.ts`, from chunk 2w                                                                                      | R2b, I3b, I7                                                                                | `program-writers.md`                       |
| `create-program.ts`, `copy-starter.ts`                                                                                                                  | C1                                                                                          | `program-writers.md`                       |
| `save-workout.ts`; the workout editor                                                                                                                   | E1 to E5, I3a, I3b, I8; and E2, E4, W2, V2, I8                                              | `program-writers.md`, `program-builder.md` |
| The other program writers, for `archived` and the version                                                                                               | A1, E3                                                                                      | `program-writers.md`                       |
| `program-screen.tsx`, `whos-on-it.tsx`, `put-on-dialog.tsx`                                                                                             | C2, A1, A3, E2, E3, R4, R5, W2, C3, with other groups' changes there                        | `program-builder.md`                       |
| `components/day/workout-card.tsx`                                                                                                                       | E2, V1a, I5, I6, I7, with S1's, S2's and S5's day-page work                                 | The day page's                             |
| `packages/shared/src/program/actions.ts` and the words for refusals; `roads.ts`; the guard's list of what feeds a verdict; `apps/web/lib/dal/export.ts` | Add lines only; merge `main` in before merging                                              | —                                          |
| `test/server-actions.json`, `test/action-pins.ts`                                                                                                       | Every PR with a new action. Both guard the action checks, so **the maintainer merges each** | —                                          |

- **Beside each other from the start, once P1, S1's guard and M1 to M3 are in:** R1, E1 and C1, except that **E1 and C1 both carry `program-writers.md`**, so the second to merge takes `main` in first.
- **Then:** Library's A1 to A3 beside Editor's E2 to E4 beside Turns' R2b and R3. Own weights follow R2a, Movements follow W1's turn in `log-row.ts`.
- **The longest chain:** M1 to M5 → I2 live for a day → M8 → I3b → I5 → I7. I4 and I6 also wait for S3. Migrations set the pace, so they go first, even where their writer is not ready.
- **Mutation patches:** each line takes a block of 20 numbers in P1.
- Writers and reads are the contract owner's; the programs screens lane P's, the day's lane L's, Settings' lane O's.

## What every writer here does

1. Signed in, in the group, the target found in the caller's group. A program, workout or athlete of another group answers the same as one that does not exist.
2. A repeat is recognized before any refusal about state.
3. Locks, in one of four orders, always ending in `bringUpToDate`, then the write:

| Writer                                       | Locks                                                                                                                                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Edits a program                              | The program `FOR NO KEY UPDATE`; then its athletes **and everyone with one of its workouts standing in**, in id order                                                                                                                            |
| Picks or puts back a workout for one athlete | The program that workout is **from**, `FOR SHARE`; then the athlete. An edit of that workout then waits, so yesterday can't be kept from the edited version. The replaced workout's program needs no lock: its editors already lock this athlete |
| Copies a program                             | The source `FOR SHARE`, which an edit waits for, where `FOR KEY SHARE` would not. With a switch, both programs in id order, then the athlete. The lock for the 100 limit is taken last, under its own name in `ADVISORY_LOCK`                    |
| One athlete only                             | The athlete                                                                                                                                                                                                                                      |

4. The new tables and columns are added to the guard's list of what feeds a verdict, in the PR whose writer first changes them.

**What a person reads when a write is refused.** Focus goes to the message, and the draft stays.

| Write                                                                           | Answer                                | What the screen does                                                                                           |
| ------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Save the order, or switch                                                       | `stale`, with the new preview         | Redraws the preview, says who changed ("{name} has started today's workout"), and Save works on the next press |
| Save a week while workouts take turns, or the order after someone switched back | `stale`                               | "This program's workouts take turns now. Showing the latest.", or the reverse                                  |
| Any edit of an archived program                                                 | `archived`                            | Says it is archived and offers Restore                                                                         |
| Make a program at the limit                                                     | `limit_reached`                       | Advises reusing or renaming an unused one                                                                      |
| A ✓ on the version not picked                                                   | A word of its own, from D0            | "Sets are logged in Monday's version. A day has one.", and shows that version                                  |
| Put back                                                                        | `settled`; `started`; `not_scheduled` | The day is official; the original has sets now; the original isn't due that day any more                       |
| `retry`                                                                         |                                       | Keeps its one meaning: send the same thing again                                                               |

## Turns

**One dated row holds an athlete's place, and the day a switch takes effect for them.** Proposed to F0's PR 9: `rotation_anchors` holds `(assignment, from day, slot)`, and **a row with no slot means "set days from this day"**. A day uses the newest row on or before it; with none, set days. So two athletes can differ on one day with no second table, and the row goes with the assignment on erasure. The program's mode then says only what the page edits and what the next Put on starts with.

- **What holds it together:** one row per assignment and day, never soft-deleted, rewritten when the same day is written twice. A row's slot can't be deleted under it, and slot, assignment and row must be of one program, by composite references (`program_assignments` gains the unique `(id, block_id)` in M3). A slot's workout is tied the same way. A check in `db:verify` finds any live assignment to a program on turns with no place on its first day, because that would quietly read as set days.
- **A switch or a saved order deletes the assignment's later rows, from its own day on,** in the same write. Example: on Tuesday the order is saved, which places an athlete from Thursday; later on Tuesday the program goes back to set days. Without the delete, Thursday's row would put them back on turns. No ended day is touched.
- **The kept week is the program's own week,** which switching leaves in place. Copying a workout into a program on turns gives it no weekday.
- **Going back when no workout has a day** answers `invalid` until a week is sent with the switch.
- **Going to turns again** starts everyone at the first workout _(maintainer, 2026-12-29)_.
- **Who keeps today: `keepsToday`, one function for the order, the switch and Change days.** Someone with a set of this program logged today, live or un-ticked, or with something else picked for today in its place. A weigh-in doesn't count. The signed-off prototype adds the replacement; the spec says "anything logged today", so D0 records both.
- **A preview is the rule run on the draft, and the save sends what was shown:** for each athlete, the day it starts, the workout, and whether today is kept. The writer works it out again under the lock. Any difference answers `stale` with the new one and writes nothing.

## One workout, twice on a day

The spec asks for three things that one session per workout and day can't hold: a workout standing in on a day it is also due (PG19), two versions of one workout (PG18), and a replacement's sets that stay after it is taken off, while the workout may still be due.

**A session says whether it stands in for another workout, and that is part of its key:** athlete, day, workout, stands in. It also records the first due day, which is never part of the key; empty means not recorded, for good.

- **Three steps, because the old index would refuse the second session:** M5 adds the columns and both new indexes, so an ordinary session is never unguarded; I2 makes the app ask; M8 drops the old one after I2 has been live for a day, past the skew window. The app from before I2 expects exactly one session, so **once a workout is logged twice on a day, going back past I2 is not possible.**
- **A session written by the older app, or before M5, reads as the workout in its own right,** and I2's ✓ adds to it. A database test writes one and ticks again.
- **Deleting a session with its last record, and bringing it back,** is S3's. If it ships before M8, its restore names all three indexes as "already taken".
- **A workout that stood in and was taken off:** with nothing logged it can be picked for anything. With sets logged, picking it for the same workout is Put back; for a different one it is listed but can't be picked, and says why: "2 sets were logged instead of Run. Delete them to use Upper here." This differs from the prototype, which accepts it. The same goes for a practice.

**Two versions, and where the pick is kept.** The spec counts the pick as stored data and leaves open where. **Recommended: it is the first due day on the day's session, so the first logged set stores it,** and nothing is stored before (question 1). The verdict needs no more: with neither done, it is one missed day either way.

- **The page remembers a tapped choice** while the tab is open, across athletes and History, shows its name with "Pick the other version", and says that a ticked set keeps it. Un-ticking the only set leaves the choice in the tab; when S3 deletes the session with its last record, the stored pick goes too, which is the rule that it can change until a set is logged.
- **Once either has a set, both count as started,** because they share one key. So the one let go is never owed, listed or movable again. The same holds for two matching versions, done once.
- **A second phone, or a reload, shows the choice again** until a set is logged. A ✓ on the other version after that is refused in words, never saved into the wrong one. A ✓ from a page older than I2, on a day with two versions, answers `program_changed` and shows the latest.

## Replacements

- **One row:** the athlete; the replaced occurrence (assignment, workout and first due day, as a move names it); the day; its kind, workout or practice; the workout or the practice; the row it puts back; when it ended; the client's id.
- **Three unique rules on live rows:** one per replaced occurrence and day; one per practice, so one practice earns one workout; one per athlete, day and standing-in workout, for the same reason.
- **When what stood in is erased:** a workout's removal empties the link and keeps the row with its kind, after its days were captured. A practice's row is deleted together with the practice by the 30-day purge, whose day has long been final. The assignment and the replaced workout can't be deleted under it: the runbook's removals delete it first, as they do a move.
- **Four links could cross groups or athletes:** the assignment, the workout, the practice and the row it puts back. No constraint can say so for all, so the writer checks each, `db:verify` plants each crossing, and the erasure pre-flight has a letter for the one that empties itself, for one athlete's erasure too.
- **A practice needs its tick and its minutes,** 10 to 300 _(maintainer, 2026-12-27)_. Wrestling practice only in G2.
- **Taking off changes no set.** The confirm names the workout owed again, the sets stay under Other training, and each day's outcome after it is worked out by the same rule the day uses.
- **Weights ask first,** against the number that will reach that athlete, naming exercises with no history, before anything is stored.

## Own weights

`TGT-1`'s plan predates typed quantities on items, so its staging is replaced by M4, W1 and W2. What stands: one target per athlete and item, its numbers in a child table with the same unit rules as a logged set, a hard delete, and **no weight kept as text**.

- **The empty ✓ is the reason for one function.** Today it fills in the program's number. With 100 kg in the program and 60 as the athlete's own, a page that shows 60 and a ✓ that stores 100 would be a wrong load in the record.
- **Fields follow the item's tracking type.** An item that is only ticked has none.
- **When they go:** `removeTarget`, or removing the item, deletes the numbers at once. They apply only while the athlete is on the program. Ending that, by Take off, archive or a switch, deletes them after the last day it covers: in the same write, or by the purge when that day is today or later. Put on first deletes any left, so an old number never comes back by itself.
- **Old text targets are never shown and never turned into numbers.** W1 takes them out of the day's reads and the export, and first counts them, read-only. The expected count is zero in production. Any found are listed in the operator's terminal only, never in CI, a PR or a file, typed in again by a person, then deleted. Dropping the two columns is a tech-debt row.
- **`roads.ts` lists every way a weight reaches an athlete,** and which ask. It ships in P1, so it stays if own weights move out. A test finds writers of an athlete's prescribed weight that are not on it. Two stay unchecked by decision D29: a copied program, which has nobody on it, and a workout copied into a program in use.
- **The app never proposes a number.** Every one is typed by a person or carried from what a person typed.

## Movements

- **Archived and withdrawn are asked in the picker and at a new use only,** never in `movementIsAvailableTo`, which also guards saving a workout, the ✓ and the day's logged rows. Folding them in would break all three for a movement already in a program.
- **The day a withdrawal counts from** is today in the time zone furthest ahead, so it changes no ended day anywhere. The picker and the first-set refusal follow it at once.
- **The reason is one of a short fixed list** in `packages/shared`, with a CHECK. It is about the movement, never about a person or an incident.

## Data, export, erasure, privacy

**New about an athlete:** their place in a rotation and from which day; their own numbers in a program; which workout or practice stood in for which, and on what day; that a practice was completed; which occurrence a session was. **Nothing is stored about who saved:** a save's id is kept with no login or name.

| Thing                                                  | First written by | Notice | Who reads it                          | Kept                                | In the export                                         | Athlete or group erased | A program, workout or item removed on request          |
| ------------------------------------------------------ | ---------------- | ------ | ------------------------------------- | ----------------------------------- | ----------------------------------------------------- | ----------------------- | ------------------------------------------------------ |
| Own numbers                                            | W1               | N2     | The group                             | While the athlete is on the program | Yes, while held                                       | Deleted                 | Deleted first                                          |
| Replacements                                           | I3b              | N3     | The group                             | As any log                          | Their own file: live, taken off, put back             | Deleted                 | Replaced one: deleted first. Standing in: link emptied |
| The practice's tick                                    | I4               | N3     | The group                             | As the practice                     | The activity file                                     | Deleted                 | Not touched                                            |
| A session's first due day and "stood in"               | I2               | N3     | The group                             | As the session                      | With the replacement it belongs to                    | Deleted                 | Not touched                                            |
| Place in the turns, and the switch's day               | R2b              | N1     | The group                             | While the assignment exists         | As what each day asked for; the full copy has the row | Deleted                 | Deleted first, or refused while a place names the slot |
| Save ids                                               | E3               | —      | Nobody: no read returns one           | Until the next save                 | No                                                    | With the thing saved    | With the thing saved                                   |
| Copied-from                                            | C1               | N1     | The group; the erasure report         | While both programs exist           | No, and no name is kept                               | Asked about, below      | Emptied                                                |
| Program or movement archived; withdrawn day and reason | A1, V1b, V2      | N1     | The group; for a withdrawal, everyone | Until brought back                  | Logged work exports unchanged                         | With the group          | With the program                                       |

- **No first row before its notice.** N1 to N3 stand in "Waits for" above, so a lane sees the gate in its own row. They are the `docs/privacy/` owner's. They also correct the sentences that would become false: what the export leaves out, a typed movement that "stays in that list", and the lists of what an erasure removes and what a told adult is sent.
- **A copy of an athlete's program is asked about when they are erased.** Copied workouts carry no link or program name of their own, so the frozen name doesn't multiply. The program's copied-from is what finds it: a program copied from one that only that athlete was on is listed beside the copies the report already asks about, and the group answers keep or remove.
- **An archived program or movement is still held.** Archiving's words say it can be brought back, never that anything was deleted. Erasing a program stays the operator's.
- **Every refusal that carries data stays out of logs and error reports:** `stale` with its draft or preview, `in_use`, both shapes of `check_weights`, the question before emptying. Only the word is reported.
- **`ID-1`'s six open items hold:** no login on a profile (1); every read and write through `getHouseholdScope()` (2); nothing assumes one group per person (3); no key holds both a group and an athlete (4); no age logic (5); no change to roles (6). An athlete who moves group takes their sessions and practice ticks. `prescription_targets`, `rotation_anchors` and `workout_replacements` name a program of the group they left, so a move deletes them, as it must an assignment.

## Tests

| Criterion                  | Where proved                                                                                                                              | Must go red when                                                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| PG1, PG2, PG3              | R1's fixtures; R2b on the database                                                                                                        | A skip moves the order; a finished workout changes when the list is reordered                                                        |
| PG4                        | R2a: one fixture through the day page, ✓, un-tick, Change, preview, capture                                                               | Any of them stops calling `occurrencesOn`                                                                                            |
| PG6, PG7                   | `db:verify`, with the test over every column                                                                                              | A new column is neither copied nor listed as left out; a target comes along unasked                                                  |
| PG6 under a save           | `db:concurrency`: copy against a save of the source, both orders                                                                          | The copy is half old and half new; a moved version isn't `stale`                                                                     |
| PG8                        | `db:verify`, failing after each statement                                                                                                 | The copy is outside the switch's transaction                                                                                         |
| PG9                        | Writer tests; `db:concurrency` with two editors                                                                                           | `stale` is judged before the repeat; a removal on request leaves the version unchanged                                               |
| E1's old tab               | Writer test with neither key sent                                                                                                         | An optional item becomes required                                                                                                    |
| PG10, archive's dates      | `db:concurrency`: archive against Put on, both orders; writer tests                                                                       | Either stops locking the program; today's workout stops being owed                                                                   |
| PG11                       | Export, bests and outcomes compared before and after                                                                                      | A history read filters by archived, a program's or a movement's                                                                      |
| PG12, PG17                 | I3b and I4 on the database; `db:concurrency`: against a first ✓ on the original, two phones at once, put back against a ✓                 | A practice with no tick credits, or credits twice; an official day takes a change                                                    |
| Replace against an edit    | `db:concurrency`: a save of the picked workout, both orders, today and yesterday                                                          | The save doesn't wait, or misses an athlete who isn't on the program                                                                 |
| PG13, PG14                 | Each road, through one table of cases                                                                                                     | A writer of a weight is missing from `roads.ts`; a check compares the program's number, not theirs                                   |
| An athlete's own number    | W1: an empty ✓ and a re-tick                                                                                                              | The stored value or its snapshot is the program's                                                                                    |
| When own numbers go        | W1: Take off, archive, switch, then Put on again                                                                                          | An old number applies again                                                                                                          |
| PG15                       | `db:concurrency` at 99 programs                                                                                                           | Any way to make a program skips the lock                                                                                             |
| PG16                       | A week written out by hand: order saved on a rest day, then back to set days; `db:concurrency` against a first ✓                          | A later place outlives the switch; it applies from one day for everyone                                                              |
| Preview, then a ✓          | End to end: tick between the two                                                                                                          | The second Save fails, or saves something not shown                                                                                  |
| PG18                       | I7: one of a differing pair done; a matching pair done once; reload, un-tick, second phone; `db:concurrency`: two versions ticked at once | The one let go can be moved or is owed; two sessions, or a crash                                                                     |
| PG19, vector 38            | I2: two sessions of one workout on a day                                                                                                  | A card shows the other's rows; a ✓ reads as a repeat of the other's; a re-tick revives the wrong one                                 |
| Sets left after going back | End to end: 2 sets, go back, reload                                                                                                       | They are missing or can't be changed                                                                                                 |
| PG21                       | Writer test, with the replacement picked between the question and the yes, on two connections                                             | The second check is dropped                                                                                                          |
| ST6, vectors 16, 35 and 36 | E1 and I3a, against `judgeDay`; an athlete not on the program                                                                             | A workout switched off, or its replacement, earns                                                                                    |
| CD1, CD2                   | `db:verify`; the picker's tests; vectors 13, 17 and 18                                                                                    | A withdrawn movement appears under another name; a day before is judged anew; an archived one can't be logged where it is prescribed |
| CD5                        | Each migration PR, with S1's command                                                                                                      | The last deploy's writers fail on the new schema                                                                                     |
| Export                     | I3a and W1                                                                                                                                | A replacement that ended is missing; a typed name can run as a formula                                                               |
| Refusals stay private      | Every action, through `resultOf`                                                                                                          | A result object reaches the error report                                                                                             |
| Boundaries                 | Every new action: signed out, another group, bad body, sent twice                                                                         | An ownership check is dropped                                                                                                        |
| AX1                        | Each sheet at 360px, and at 320px with 200% text, both themes                                                                             | A button overflows. S6's text buttons wrap, and are tested with the longest name allowed                                             |
| AX2                        | Up, Down, Remove, Save, each refusal, Go back, Put back                                                                                   | Focus is lost, or the live region stays silent                                                                                       |
| AX3                        | The weight question, go back and archive's confirm                                                                                        | One opens outside the open sheet. Its sign-in and reload half doesn't apply: nothing here needs a recent sign-in                     |
| AX7                        | The order                                                                                                                                 | Two turns of one workout have the same button name                                                                                   |

PG5 and PG20 are S1's, with the captures. S6 re-runs both for each new writer. Each screen PR has a UX pass on what is being built, before it is built, and screenshots at three widths.

## Rollout and rollback

- **What reads new data is in production for a deploy before what can create it.** Going back one deploy then lands on an app that understands what was stored:

| New data                | Read from | Created from   |
| ----------------------- | --------- | -------------- |
| Archived program        | A1, A2    | A3             |
| Optional, not counting  | E1        | E2             |
| Turns                   | R2a       | R4             |
| An athlete's own number | W1        | W2             |
| Replacement             | I3a       | I5             |
| Archived movement       | V1a       | V1b            |
| Withdrawn movement      | V1a       | V2's first run |

- **A new action is a public address once a page ships it,** so its server PR leaves it unmounted and its screen's PR mounts it. Undoing a screen then removes the control and leaves the data readable. E1, E3, E5, A1, R2b, I2 and I8 change actions that are already mounted, so they only add optional input or a refusal the screen already has words for.
- **One deploy back is supported until a feature is first used.** Once any row above exists, or a workout is logged twice on a day, an app from before S6 would misread it. For an athlete's own number that is a wrong load. Past that, fix forward.
- **Order within gate 2:** the maintainer's group uses each for a week, then the invited family.
- **If the count must fall,** the spec names what can move out, by the maintainer's decision: own weights (M4, W1, W2), an athlete's own copy (C3) and the group's movement archive (V1b). Without W1, C3 and I3b lose only the part that carries or checks a target. Replacement stays in G2 (Delta 2).

## What to check again before building

- That F0's PR 9 carries what D0 records: a ✓ that can name its occurrence and version; the place row with no slot; the switch's own action, and what was shown; the two words D0 adds.
- That chunk 2w's writers and S1's captures are on `main`, and the names above still are.
- That G1b's check runs in `saveWorkout` and Put on.
- The time an archive or an order save takes with ten athletes, each a year behind (the spec's assumptions 3 and 4).
- `V1-22` A4-3c, `PICK-1` PR 4 and `SCHED-1` 1b, 1d and 1e, each opened on `main`: what G1 left is added to the line that owns the file, or closed. **One is answered:** the editor's ranges for sets and reps don't exist in the shape or the writer, so they are F0's and E1's to add, or to leave out by the maintainer's decision.

## Not in this plan

Training blocks (`BLOCK-1`) and swapping one exercise (`SWAP-1`), both after G2; practices other than wrestling; erasing a program in the app; asking about weights when a workout is copied into a program in use, which has its own tech-debt row; correcting or adding library movements
(`CAT-4`, `CAT-5`); summaries on the program list (`PROGS-2`); a longer workout name or a note on a workout.

## Alternatives refused

| Alternative                                                       | Why not                                                                                                                 |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| One action file and one guide for all of S6, as today             | Every PR would wait for every other. Six lines would be one                                                             |
| A mode change dated on the program                                | Two athletes can differ on the same day                                                                                 |
| Storing each day's workout ahead of time                          | A second answer to "what is due", which Amendment 7 rules out                                                           |
| Keeping one session per workout and day, and marking sets instead | Every read that finds a session by workout would have to know the mark. The index would not guard doubles               |
| A new version counter on workouts                                 | The spec uses `updated_at` (Delta 1, item 5)                                                                            |
| Turning old text targets into numbers                             | A wrong reading is a wrong load                                                                                         |
| Screens first, against made-up data                               | The prototype did that job for all but two states, which their own UX passes draw                                       |
| Saving the pick as soon as it is tapped                           | A new kind of row about an athlete, its erasure, export and races, for a choice no verdict reads before a set is logged |
| One soft-deleted target per change                                | It keeps a minor's numbers with no reader                                                                               |

## Open questions

1. **Where the pick between two versions is kept.** Recommended: on the day's session, from the first logged set, and nowhere before (§ One workout, twice on a day). For D0, then F0's PR 9.
2. **40 PRs, against the approved 28 to 36.** Recommended: keep all 40, since each of the four added removes a named failure. Otherwise own weights move out, which saves three (M4, W1, W2) and the notice N2, and leaves 37.

## Review-response log

**Round 1, 2026-12-29, at `318d41936`.** Database safety, privacy, correctness; one UX pass over the three sub-lenses; an external read, because the plan leads to migrations.

> Models: high-stakes schema, erasure, loads · db-safety: fable, privacy: fable, correctness: fable, ux: opus · external: gpt-6.3-astra · second pass: pending

Every finding below was checked against the code, the spec or the prototype before the change. "Holds" means at the severity it was raised.

| Finding                                                                                  | Verdict                                                                                      | What changed                                                                              |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| DB 1 · External 1. No guard on an ordinary session once the old index goes               | Holds                                                                                        | M5 creates both indexes; its proofs drop the old one first                                |
| DB 2. Picking a workout doesn't hold off an edit of it                                   | Holds                                                                                        | Four lock orders; I3a widens an edit's athletes; two race cases                           |
| DB 3. Inserts fail between deploy and migration; CD5 has no runner                       | Holds                                                                                        | The column in the migrations table; the promotion gate; M1 waits for S1's command         |
| DB 4 · Correctness 2 · External 13. I2 misses most of the places that find a session     | Holds                                                                                        | All six named; tests with two sessions of one workout; D0 records the index and the limit |
| DB 5 · External 6, 7. A replacement's key lacks its workout; one practice could earn two | Holds                                                                                        | § Replacements                                                                            |
| DB 6. Nothing protects a place row's meaning                                             | Holds                                                                                        | § Turns, "What holds it together"                                                         |
| DB 7 · External 4. A copy can be torn by a save; races unproved                          | Holds                                                                                        | `FOR SHARE`; race cases in § Tests                                                        |
| DB 8 · External 8. M4 lacks the save's id; M7 two checks; M8 not needed; M5 too wide     | Holds                                                                                        | All four; still eight migrations                                                          |
| Privacy 1. Notice gates for two kinds only                                               | Holds                                                                                        | N1 to N3, each in "Waits for"                                                             |
| Privacy 2. A copied program escapes an athlete's erasure                                 | Holds                                                                                        | § Data, and M1's letter                                                                   |
| Privacy S1 · Correctness 5, second road. Own numbers have no end                         | Holds                                                                                        | § Own weights, "When they go"                                                             |
| Privacy S2. Removal on request unanswered                                                | Holds                                                                                        | A column in the table; the runbook's steps in every migration                             |
| Privacy S3. Replacements' export has no owner                                            | Holds                                                                                        | I3a, their own file, a test row                                                           |
| Privacy S4. A replacement outlives a deleted practice                                    | Holds                                                                                        | The purge deletes both                                                                    |
| Privacy S5. Two of the answers that carry data named                                     | Holds                                                                                        | All of them, and a test row                                                               |
| Privacy S6. Withdrawal's export and reason                                               | Holds                                                                                        | § Movements; M7's checks                                                                  |
| Correctness 1 · External 14. Lines share files and guides the plan didn't list           | Holds                                                                                        | P1; the meeting table, with guides; Movements has its own folder                          |
| Correctness 3. A later place outlives a switch back; three rules for "today"             | Holds                                                                                        | Later rows deleted; one `keepsToday`; a week written by hand                              |
| Correctness 4 · UX 4. The version let go is asked for again; cases undefined             | Holds                                                                                        | Both share one key; § Two versions; tests                                                 |
| Correctness 5. An empty ✓ logs the program's weight, not the athlete's own               | Holds                                                                                        | One function in W1; `roads.ts` in P1; on the one-way list                                 |
| Correctness 6. Requirements with no PR or no failing test                                | Holds                                                                                        | A1, C1, E1, R2a, I3a, V1a and their test rows; the ranges answered                        |
| Correctness 7 · External 12. Two wrong statements about `main`                           | Holds                                                                                        | Corrected; E3 lists the writers that must move the version                                |
| Correctness 8 · External 9. Rollout claims the PRs contradicted                          | Holds                                                                                        | A table of who reads and who creates; V1 split; V2's first run                            |
| UX 1. No way on after a preview goes stale                                               | Holds; its new word **rejected**, since `saveRotation` already answers `stale`               | The save sends what was shown; `stale` returns the new preview                            |
| UX 2. Sets left after going back have no place on the page                               | Holds                                                                                        | I3a reads them, I5 shows them                                                             |
| UX 3. Drawn states with no PR                                                            | Holds                                                                                        | The table of states                                                                       |
| UX 5. A refusal that contradicts the picker                                              | Holds                                                                                        | § One workout, twice on a day                                                             |
| UX 6 · External 10. Controls ahead of their other half                                   | Holds                                                                                        | E3 and E4, C2, C3, I3b's refusal                                                          |
| UX 7. Refusals with no words                                                             | Holds                                                                                        | The table of refusals                                                                     |
| UX 8. The accessibility row proves little; labels overflow                               | Holds                                                                                        | Four rows; buttons wrap                                                                   |
| UX, also: two states not drawn, workouts with no day unnamed                             | Holds                                                                                        | The table of states; R5                                                                   |
| External 2. C1's test fails on later columns                                             | Holds                                                                                        | C1 waits for M3                                                                           |
| External 3. Archive as several writes                                                    | Holds                                                                                        | A1's one write                                                                            |
| External 5. The order between an edit and a first ✓                                      | Holds; the order itself is F0's, by the spec                                                 | E1 waits for it                                                                           |
| External 11. Store the pick when it is tapped                                            | **Rejected**, with the reason in § Alternatives refused. Put to the maintainer as question 1 | None                                                                                      |

**Smaller findings,** taken as one-line changes: the switch's `retry`, `copyWorkout`'s weekdays, the limit's lock name, C3's gate, patch numbers, R1 in the facts' order, Movements' folder, the prototype's open PR, the practice's ✓, the all-optional line, the privacy table's columns, `ID-1`'s item 4 and its three tables, withdrawals after a restore, M5's table order, M8's scope, the tick's check.

**`ID-1`:** all six open items checked; § Data has the answers.
