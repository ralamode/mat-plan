# Beta 1, gate 2, S6: copying, archiving, taking turns and swapping workouts

> **Status: draft, in review.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Deltas 1 and 2, and
> [ADR 0007](../decisions/0007-scheduling-model.md) with Amendments 7 and 8. Shapes: [F0's plan](./beta1-g2-f0-contract.md), PR 9. Screens: F0's programs page (#1226),
> then gate 2's prototype, `docs/prototypes/beta-1/g2/feel-first.html` (#1235), signed off _(maintainer, 2026-12-29)_, which governs where the two differ. Where either differs from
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

- **No program can be copied or archived.** `copyWorkout` copies one workout, with its coach's notes and quantities, and drops every athlete's target. `copyStarter` writes the starter. `program_blocks` has no archive
  column and no link to a source.
- **Nothing limits how many programs a group makes.** Workouts per program and items per workout are limited.
- **Last save wins.** `saveWorkout` sets the workout's `updated_at` on an edit. It does not when it only hides items, so today's value can't yet be used as a version.
- **One resolver.** `regularlyDueOn`, `workoutDueOn` and `occurrencesOn` (`packages/shared/src/program/dueness.ts`) decide what is due. No writer in the database package calls them yet; chunk 2w's do.
- **`occurrenceStarted` asks by workout and day,** and `SESSION_WORKOUT_DAY_UNIQUE_INDEX` allows one live session per athlete, day and workout. So one workout can't be logged twice on a day, once in
  another's place and once in its own right, which PG19 needs. The spec's table sketch does not list the change; § One workout, twice on a day does.
- **The day page does not read `prescription_targets`.** Only the seed writes it, as text. An athlete's own weight has no effect on any screen today.
- **The weight check has no server caller yet.** The rules are in `packages/shared/src/program/weight-check.ts`; G1b wires them in.
- **The unsaved draft lives in the open page only,** in the workout editor. The week editor has no warning on leaving.

## The PRs

**36: eight migrations and 28 others,** the top of the spec's 28 to 36. Five of the 28 are the editor's, one more than sized, because the version may only become required a day after it ships.

"Files" names what a PR owns. Files that several PRs meet in are listed once, in § What can run side by side. Every PR also brings its tests, its guide and its changelog fragment.

### Migrations (lane A), in queue order

| #   | Adds                                                                                                                                                                                | Its first user |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| M1  | `program_blocks`: archived day, copied-from (set null, no name kept)                                                                                                                | C1, A1         |
| M2  | `workouts`: counts toward the streak (default yes), the last save's id and time. `prescriptions`: optional (default no)                                                             | E1, E3         |
| M3  | `program_blocks`: mode (`fixed_week` or `rotation`, text and CHECK), when the order was last saved and by which save. `rotation_slots`, `rotation_anchors`                          | R2             |
| M4  | `prescription_target_quantities`                                                                                                                                                    | W1             |
| M5  | `workout_replacements`. `sessions`: which occurrence it is (first due day, stands in). `entries`: a practice's "completed" tick. The index for a session that stands in for another | I2             |
| M6  | Drops the old one-session index, once I2 is in production                                                                                                                           | I3             |
| M7  | `movements`: archived time, withdrawn day and reason, the last two both set or neither                                                                                              | V1, V2         |
| M8  | Validates M7's check                                                                                                                                                                | —              |

- **A check or reference on an existing table is added `NOT VALID` and validated by the next S6 migration to merge.** The queue holds one unapplied migration, so the two never share a transaction. M8 exists only because nothing follows M7.
- **M4 may move back in the line** if own weights are late. Nothing behind it depends on it.
- **Each brings** its erasure edges, guard letters, pre-flight and mutation (`erasure.md` invariant 8), its line in `scripts/restore/plan.ts`, its inventory rows, and CD5: the deployed app's writers and proofs pass on it.
- A slot's workout belongs to the slot's program by a composite reference to `workouts (id, block_id)`, which is already unique.

### Library: copy and archive

| #   | PR                      | Holds                                                                                                                                                                                                                                         | Files                                                                                 | Waits for  |
| --- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------- |
| C1  | Copy, on the server     | `copyProgram`; the limit of 100 programs on every way to make one that exists, under one advisory lock. A test fails when a column of a program, workout, item or slot is neither copied nor listed as left out. PG6, PG7's "no target", PG15 | `writers/library/copy-program.ts`, `writers/library/program-cap.ts`                   | M1         |
| C2  | Copy, on screen         | The Copy sheet; the limit's words, which advise reusing an unused program                                                                                                                                                                     | `components/program-library/copy-program-sheet.tsx`                                   | C1         |
| A1  | Archive, on the server  | `archiveProgram`, `restoreProgram`; `archived` on Put on; `programIsListed`, the one test of whether a list offers a program. PG10, PG11                                                                                                      | `writers/library/archive-program.ts`                                                  | M1         |
| A2  | The library read        | `programLibrary`: active and archived, with who is on each. Closes `ASSIGN-READ`, `PROGS-1` and `V1-22` A4-4 after checking each on `main`                                                                                                    | `queries/library/`, `app/programs/page.tsx`                                           | A1         |
| A3  | Archive, on screen      | The panel: take people off one at a time, then one Archive button; the new list on `in_use`; Archived programs and Restore                                                                                                                    | `components/program-library/archive-*.tsx`                                            | A2         |
| C3  | Give one athlete a copy | `copyAndSwitch` and its sheet: their own weights ticked, the first workout filled in with their next one. PG7, PG8; PG13 and PG14 for this road                                                                                               | `writers/library/copy-and-switch.ts`, `components/program-library/own-copy-sheet.tsx` | C2, R3, W1 |

### Editor: optional, counting, and saving over someone

| #   | PR                                   | Holds                                                                                                                                                                 | Files                                                   | Waits for                                         |
| --- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------- |
| E1  | Optional and counting, on the server | The save keeps both; the day read marks both; the facts a day is judged by read both. ST6's counting fixture; vectors 16, 35 and 36's first half                      | `save-workout.ts`                                       | M2                                                |
| E2  | Optional and counting, on screen     | "Needed for the streak" and "Optional" in the editor; "Optional" on the day; the line shown when every item is optional. Checks the editor's ranges for sets and reps | `workout-editor-screen.tsx`, `item-card.tsx`            | E1                                                |
| E3  | A save says what it read             | `editVersion` and `saveClientId`, optional; every write that changes a saved row moves the version; `stale`'s words, for Put on too                                   | `save-workout.ts`                                       | E2                                                |
| E4  | Someone saved first                  | Keep mine, Discard mine and see the latest, Save as a new workout, with what differs. PG9                                                                             | `components/program-builder/stale-save.tsx`, the editor | E3                                                |
| E5  | The version is required              | A save without the version or the kept-weights list, or a Put on without that list, answers `stale`. An athlete's restore never needs it. PG14 in full                | `program-shapes.ts`, `save-workout.ts`, `assign.ts`     | E4 live for a day and past the host's skew window |

### Turns

| #   | PR                   | Holds                                                                                                                                         | Files                                                        | Waits for  |
| --- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------- |
| R1  | The rule             | Rotation as a branch of `regularlyDueOn`; where an athlete's place goes after an edit, as one pure function. PG1, PG2 and PG3 on fixtures     | `dueness.ts`, `packages/shared/src/program/rotation.ts`      | F0 9       |
| R2  | Saving an order      | `saveRotation`, `setStartingSlot`; a first place on Put on; new places when days change. PG3, PG4                                             | `writers/turns/save-rotation.ts`, `writers/turns/anchors.ts` | R1, M3     |
| R3  | Switching, both ways | To turns and back, per athlete, from today or tomorrow. PG16                                                                                  | `writers/turns/switch-mode.ts`                               | R2         |
| R4  | The order, on screen | The order as a draft with Save, and who gets what before saving; each athlete's next workout; the starting workout; Save as a copy on `stale` | `components/program-turns/order-*.tsx`                       | R2, C2, E4 |
| R5  | Switching, on screen | Both previews; asking for a week when the kept one has none                                                                                   | `components/program-turns/switch-*.tsx`                      | R3, R4     |

### Own weights

| #   | PR            | Holds                                                                                                                                                                             | Files                                                                                   | Waits for |
| --- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------- |
| W1  | On the server | `setTarget`, `removeTarget`; the day read, the capture and the export use them. A count of old text targets first. PG13; PG14's list of roads. `TGT-1`'s plan gets a pointer here | `writers/targets/`, `packages/shared/src/program/roads.ts`                              | M4, E1    |
| W2  | On screen     | Weights for each athlete, its own page; the note in the editor that someone has their own                                                                                         | `app/programs/[programId]/workouts/[workoutId]/weights/`, `components/program-targets/` | W1        |

### Something else instead

| #   | PR                                | Holds                                                                                                                                                                                               | Files                                                      | Waits for                                                      |
| --- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------- |
| I1  | The rule                          | The replacement branch of `workoutDueOn`; "started" asked per occurrence; what a replacement credits. PG12, PG19 and vector 38 on fixtures; Amendment 7's twelve cases, as Amendment 8 changes them | `dueness.ts`, `packages/shared/src/program/replacement.ts` | R1                                                             |
| I2  | A ✓ names its occurrence          | The row writes and the live-set read find a session by occurrence, not by workout and day. No screen changes                                                                                        | `writers/day/log-row.ts`, `queries/live-sets.ts`           | I1, M5                                                         |
| I3  | Replace, go back, put back        | `replaceWorkout` for a workout, `cancelReplacement`, `putBackReplacement`; the original's rows refused while it counts; `replaced` on a move. PG12, PG17; PG13 and PG14 for this road               | `writers/replacement/`                                     | I2 in production, M6, W1                                       |
| I4  | A practice instead                | A practice named before or after; its tick; the tick in the activity file. PG12's practice half                                                                                                     | `writers/replacement/practice.ts`, `writers/practice.ts`   | I3, the spec's S3, whose PR gives each practice its own record |
| I5  | "Not doing this one?"             | The sheet; the replaced workout folded to one line; the weight question; go back, with its confirm; put back                                                                                        | `components/day/replacement/`                              | I3                                                             |
| I6  | A practice, on screen             | Practice in the sheet; "This was completed" beside its minutes, which it then needs                                                                                                                 | `components/day/replacement/practice-*.tsx`                | I4, I5                                                         |
| I7  | One workout in two versions       | The day offers both when they differ; a change of days that causes it is accepted. PG18                                                                                                             | `components/day/version-choice.tsx`, `dueness.ts`          | I2, I5                                                         |
| I8  | Emptying a workout that stands in | The save names the replacement and asks first. PG21                                                                                                                                                 | `save-workout.ts`, the editor                              | I3, E5                                                         |

### Movements

| #   | PR                           | Holds                                                                                                                                                                                                                                    | Files                                                                              | Waits for |
| --- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------- |
| V1  | The group archives its own   | `archiveMovement`, `restoreMovement`; Settings' list; the picker leaves it out, and typing its name offers it back. CD2                                                                                                                  | `writers/library/movement-archive.ts`, `components/settings/movements`             | M7        |
| V2  | A library movement withdrawn | A guarded, dry-run-first correction sets the day and the reason; gone from every picker; a first set refused as `withdrawn` with the reason; the past stays readable and correctable. CD1. Closes `CAT-6`; the runbook's workaround goes | `scripts/corrections/withdraw-movement.ts`, the picker, `writers/day/row-steps.ts` | V1        |

## What can run side by side

Six lines. Each has its own folder for writers, its own folder of components and its own feature guide, so that two lines share no file outside the list below.

| Line        | Writers (`packages/db/src/`)           | Screens (`apps/web/`)         | Actions                                    | Guide                                      |
| ----------- | -------------------------------------- | ----------------------------- | ------------------------------------------ | ------------------------------------------ |
| Library     | `writers/library/`, `queries/library/` | `components/program-library/` | `app/programs/library-actions.ts`          | `program-library.md`, new                  |
| Editor      | `writers/program/save-workout.ts`      | `components/program-builder/` | `app/programs/actions.ts`                  | `program-writers.md`, `program-builder.md` |
| Turns       | `writers/turns/`                       | `components/program-turns/`   | `app/programs/turns-actions.ts`            | `program-turns.md`, new                    |
| Own weights | `writers/targets/`                     | `components/program-targets/` | `app/programs/target-actions.ts`           | `program-targets.md`, new                  |
| Instead     | `writers/replacement/`, `writers/day/` | `components/day/replacement/` | `app/p/[profileId]/replacement-actions.ts` | `replacements.md`, new; `day-writers.md`   |
| Movements   | `writers/library/movement-archive.ts`  | `app/settings/movements/`     | `app/settings/movements/actions.ts`        | `movement-picker.md`                       |

**Files where lines meet.** One open PR at a time in each, in this order:

| File                                                           | Order                                                                                      |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `schema.ts`, `erasure/`, `scripts/restore/plan.ts`             | The migration queue                                                                        |
| `packages/shared/src/program/dueness.ts`                       | R1, I1, I7                                                                                 |
| `queries/day/day-plan.ts`, `queries/program/schedule-facts.ts` | E1, R2, W1, I3, I7, after S1's A7 and A12                                                  |
| `writers/program/assign.ts` (Put on, Change days)              | A1, R2, E5                                                                                 |
| `save-workout.ts`, `workout-editor-screen.tsx`                 | E1 to E5, W2, I8                                                                           |
| `program-screen.tsx`, `whos-on-it.tsx`                         | C2, A3, R4, R5, C3, with the other groups' changes to that page                            |
| `components/day/workout-card.tsx`                              | E2, I5, I6, I7, V2, taking turns with S1's, S2's and S5's day-page work                    |
| `apps/web/test/server-actions.json`                            | Every PR with a new action. It guards the action checks, so **the maintainer merges each** |

- **From the start, once F0's PR 9, S1's guard and M1 are in:** C1, E1 (after M2) and R1 share no file, and the migrations go on beside them.
- **Then:** Library (C2, A1 to A3) beside Editor (E2 to E4) beside Turns (R2, R3), with own weights after E1 and Movements after M7.
- **The longest chain:** M1 to M5 → I2 in production → M6 → I3 → I5 → I7. Migrations set its pace, so they go first, even where their writer is not ready.
- **The first PR of a line adds its folders to the lane list** in [G1's spec](../specs/beta-1-g1-first-invited-family.md) as a Delta, and its guide's `owns:`, so the guards know them.
- Writers and reads are the contract owner's; the programs screens lane P's, the day's lane L's, Settings' lane O's.

## What every writer here does

1. Signed in, in the group, the target found in the caller's group. A program, workout or athlete of another group answers the same as one that does not exist.
2. A repeat is recognized before any refusal about state.
3. The program `FOR NO KEY UPDATE`, then its athletes in id order, then `bringUpToDate`, then the write (Amendment 7, point 5). An athlete-only write starts at the athletes. A program copied **from** is locked `FOR KEY SHARE`,
   and where two programs are locked, in id order.
4. The new tables and columns are added to the guard's list of what feeds a verdict, in the PR whose writer first changes them.

## Turns

**One dated row holds an athlete's place, and the day a switch takes effect for them.** Proposed to F0's PR 9, which names where that day is kept: `rotation_anchors` holds `(assignment, from day, slot)`, and **a row with no slot means "set days
from this day"**. A day uses the newest row on or before it; with none, set days. So two athletes can differ on one day with no second table, and the row goes with the assignment on erasure. The program's mode then says only what the page edits and what
the next Put on starts with.

- **The kept week is the program's own week,** which switching leaves in place. Saving a week while workouts take turns is refused as `invalid`: the page does not offer it.
- **Going back when no workout has a day** answers `invalid` until a week is sent with the switch.
- **Going to turns again** starts everyone at the first workout _(maintainer, 2026-12-29)_.
- **Who keeps today:** anyone with something logged today, or another workout picked for today. The signed-off prototype adds the second; the spec's next change records it. One function answers it, `keepsToday`, and I3 gives it the replacement.
- **A preview is the rule run on the draft.** The page and the writer call the same function, so what was shown is what happens. If the day turned, or something was logged, between the two, the save answers `retry` with nothing written.

## One workout, twice on a day

The spec asks for three things that one session per workout and day can't hold: a workout standing in on a day it is also due (PG19), two versions of one workout (PG18), and a replacement's sets that stay after it is taken off, while the workout may still be due.

**A session says which occurrence it is:** the first due day, and whether it stands in for another workout. M5 adds both, empty for every session that exists, which then reads as the workout in its own right. The unique index becomes two: one live session in
its own right, and one standing in, per athlete, day and workout.

- **Three steps, because the old index would refuse the second session:** M5 adds the columns and the new index; I2 makes the app find sessions by occurrence; M6 drops the old one after I2 is in production. The app from before I2 finds a session by workout
  and day and expects exactly one, so **once a workout is logged twice on a day, going back past I2 is not possible.**
- **"Started" then asks per occurrence** (`occurrenceStarted`), which is Delta 2, item 11.
- **A workout that already stood in on a day and was taken off can't be picked again there for a different one:** `already_on_day`, since its sets are on the day. Putting it back is the way.

**Two versions, and where the pick is kept.** The spec leaves the second open, and F0's PR 9 needs the answer. **Recommended: the first logged set is the pick.** Until then the choice stays on the day for everyone, and what a person tapped lives in the open page only.
The verdict never needs it: neither done is one missed day either way. It stores nothing new about an athlete, and matches the answer that the pick can change until a set is logged. The cost: a second phone, or a reload, shows the choice again. It is question 1.

## Replacements

- **Its links:** the assignment and first due day it replaces; the day; the workout, or the practice; the one it puts back. Deleting the workout or practice empties the link and keeps the row, whose rows were captured first.
- **One live replacement per occurrence and day,** by a partial unique index. An ended one stays for a put-back and is erased with the athlete.
- **The workout must be in the athlete's own group.** No constraint can say so, so the writer checks it, `db:verify` plants the crossing row and shows it matches neither group's reads or erasure, and a mutation proves the check can fail.
- **A practice needs its tick and its minutes,** 10 to 300 _(maintainer, 2026-12-27)_. Wrestling practice only in G2.
- **Taking off changes no set.** The confirm names the workout owed again, and each day's outcome after it is worked out by the same rule the day uses.
- **Weights ask first:** the replacement's weights against that athlete, naming exercises with no history, before anything is stored.

## Own weights

`TGT-1`'s plan predates typed quantities on items, so its staging is replaced by M4, W1 and W2. What stands: one target per athlete and item, its numbers in a child table with the same unit rules as a logged set, and **no weight kept as text**.

- **Fields follow the item's tracking type.** An item that is only ticked has none.
- **Old text targets are never shown and never turned into numbers.** W1 first counts them, read-only. The expected count is zero in production; any found are listed for the maintainer and typed in again by a person.
- **Starting to read targets on the day changes what a day asks for,** so W1 ships the read, the capture's "from the athlete's own" mark and the weight check together.
- **`roads.ts` lists every way a weight reaches an athlete,** and which ask. A test finds writers of an athlete's prescribed weight that are not on it. Two stay unchecked by decision D29: a copied program, which has nobody on it, and a workout copied into a program in use.
- **The app never proposes a number.** Every one is typed by a person or carried from what a person typed.

## Data, export, erasure, privacy

**New about an athlete:** their place in a rotation; their own numbers in a program; which workout or practice stood in for which, and on what day; that a practice was completed; which occurrence a session was. **About a group:** who saved nothing, since a save's id is kept with no name.

| Thing               | Who reads it                | In the export                            | Goes with                                                        |
| ------------------- | --------------------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| Own weights         | The group                   | Yes, while the athlete is on the item    | The athlete, the item or the group                               |
| Replacements        | The group                   | The consistency report                   | The athlete or the group; the workout's removal empties one link |
| The practice's tick | The group                   | The activity file                        | The practice                                                     |
| Place in the turns  | The group                   | As what each day asked for, not as a row | The athlete, the assignment or the group                         |
| Save ids            | Nobody: no read returns one | No                                       | The workout or program                                           |
| Copied-from         | Nobody                      | No, and no name is kept                  | Emptied when the source is erased                                |

- **Before the first row of each kind is written,** the inventory has its row and the notice says it (D22). The owner of `docs/privacy/` makes those edits: one PR before W2, and one before I5, outside this count.
- **An archived program is still held.** Archiving's words say it can be brought back, never that anything was deleted. Erasing a program stays the operator's.
- **Names and weights in a `check_weights` or `in_use` answer** go to no log and no error report.
- **A withdrawal's reason** is ours, about the movement, and never about a person or an incident.
- **`ID-1`'s six open items hold:** no login on a profile (1); every read and write through `getHouseholdScope()` (2); nothing assumes one group per person (3); no key holds both a group and an athlete (4); no age logic (5); no change to roles (6). A target, place or replacement
  names a program of the group, so an athlete who moves group leaves them behind, as they do an assignment today.

## Tests

| Criterion                  | Where proved                                                              | Must go red when                                                                    |
| -------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| PG1, PG2, PG3              | R1's fixtures; R2 on the database                                         | A skip moves the order; a finished workout changes when the list is reordered       |
| PG4                        | One fixture run through the day page, a ✓, the preview and the capture    | Any of the four stops calling `occurrencesOn`                                       |
| PG6, PG7                   | `db:verify`, with the test over every column                              | A new column is neither copied nor listed as left out; a target comes along unasked |
| PG8                        | `db:verify`, failing after each statement                                 | The copy is outside the switch's transaction                                        |
| PG9                        | Writer tests; `db:concurrency` with two editors                           | `stale` is judged before the repeat; a hide leaves the version unchanged            |
| PG10                       | `db:concurrency`: archive against Put on, both orders                     | Either stops locking the program                                                    |
| PG11                       | Export, bests and outcomes compared before and after                      | A history read filters by archived                                                  |
| PG12, PG17                 | I3 and I4 on the database; end to end                                     | A practice with no tick credits; an official day takes a change                     |
| PG13, PG14                 | Each road, through one table of cases                                     | A writer of a weight is missing from `roads.ts`                                     |
| PG15                       | `db:concurrency` at 99 programs                                           | Any way to make a program skips the lock                                            |
| PG16                       | The preview compared with the next seven days, per athlete                | The switch applies from one day for everyone                                        |
| PG18, PG19, vector 38      | I1's fixtures; I2 and I7 on the database                                  | "Started" is asked by workout and day again                                         |
| PG21                       | Writer test, with the replacement picked between the question and the yes | The second check is dropped                                                         |
| ST6, vectors 16, 35 and 36 | E1 and I3, against `judgeDay`                                             | A workout switched off, or its replacement, earns                                   |
| CD1, CD2                   | `db:verify`; the picker's tests                                           | A withdrawn movement appears under another of its names                             |
| CD5                        | Each migration PR, with the deployed app's proofs                         | A migration needs its new code                                                      |
| Boundaries                 | Every new action: signed out, another group, bad body, sent twice         | An ownership check is dropped                                                       |
| AX1, AX2, AX3, AX7         | Each screen's PR, at 360px and at 320px with 200% text                    | Two turns of one workout have the same button name                                  |

PG5 and PG20 are S1's, with the captures. S6 re-runs both for each new writer. Each screen PR has a UX pass on what is being built, before it is built, and screenshots at three widths.

## Rollout and rollback

- **Every action is a public address once a page ships it.** So each server PR leaves its action unmounted, and its screen's PR mounts it. Undoing a screen then removes the control and leaves the data readable.
- **One deploy back is supported until a feature is first used.** Once a group has a program that takes turns, an archived program, an optional item, a replacement or a workout logged twice on a day, or a movement is withdrawn, an app from before S6 would misread it. Past that, fix forward.
- **So the server PR of each line, which reads the new state, is in production for a deploy before the screen that can create it.** Going back one deploy from the screen lands on an app that understands what was stored.
- **Order within gate 2:** the maintainer's group uses each for a week, then the invited family.
- **If the count must fall,** the spec names what can move out, by the maintainer's decision: own weights (M4, W1, W2), an athlete's own copy (C3) and the group's movement archive (V1). Without W1, C3 and I3 lose only the part that carries or checks a target. Replacement stays in G2 (Delta 2).

## What to check again before building

- That F0's PR 9 carries what this plan needs: a ✓ that can name its occurrence; the pick; the place row with no slot; the switch's own action and words; the empty-save question's word.
- That chunk 2w's writers and S1's captures are on `main`, and the names above still are.
- That G1b's check runs in `saveWorkout` and Put on.
- The time an archive or an order save takes with ten athletes, each a year behind (the spec's assumptions 3 and 4).
- `V1-22` A4-3c, `PICK-1` PR 4 and `SCHED-1` 1b, 1d and 1e, each opened on `main`: what G1 left is added to the line that owns the file, or closed.

## Not in this plan

Training blocks (`BLOCK-1`) and swapping one exercise (`SWAP-1`), both after G2; practices other than wrestling; erasing a program in the app; asking about weights when a workout is copied into a program in use, which has its own tech-debt row; correcting or adding library movements
(`CAT-4`, `CAT-5`); summaries on the program list (`PROGS-2`); a longer workout name or a note on a workout.

## Alternatives refused

| Alternative                                                       | Why not                                                                                                   |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| One action file and one guide for all of S6, as today             | Every PR would wait for every other. Six lines would be one                                               |
| A mode change dated on the program                                | Two athletes can differ on the same day                                                                   |
| Storing each day's workout ahead of time                          | A second answer to "what is due", which Amendment 7 rules out                                             |
| Keeping one session per workout and day, and marking sets instead | Every read that finds a session by workout would have to know the mark. The index would not guard doubles |
| A new version counter on workouts                                 | The spec uses `updated_at` (Delta 1, item 5)                                                              |
| Turning old text targets into numbers                             | A wrong reading is a wrong load                                                                           |
| Screens first, against made-up data                               | The prototype already did that job                                                                        |

## Open questions

1. **Where the pick between two versions is kept.** Recommended: nowhere until a set is logged, and then the set is the pick (§ One workout, twice on a day). For F0's PR 9.

## Review-response log

_Panel to run: database safety, privacy and correctness, one UX pass over the three sub-lenses, and an external read, because the plan leads to migrations._
