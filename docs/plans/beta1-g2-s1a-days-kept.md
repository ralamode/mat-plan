# Beta 1, gate 2, S1 part 1: each day's plan is kept, in the group's own time

> **Status: draft, for the panel.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Delta 1. Shapes: [F0's plan](./beta1-g2-f0-contract.md).
> Part 2, what people see: [beta1-g2-s1b-number-on-today.md](./beta1-g2-s1b-number-on-today.md). No code ships with it.

## Goal

When a day ends, the app keeps what that day asked for, so that editing a program later cannot change whether the day
was done. "When a day ends" is read from a time zone the group confirmed, not from whichever phone is open. Nothing a
person sees changes in this part.

**Why two plans.** S1 touches stored data, access and screens, which owe more reviewers than one plan may have. Part 1 is the
tables, the pure rules and the writers. Part 2 is who may do what, the reads and the screens.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs1`.
- **Waits for:** F0's PRs 1, 4, 5 and 7; chunk 2w's days writers, with the athlete lock its plan gives every logging write.
- **Next:** part 2, whose reads need PR A6. S2 stores verdicts on top of these captures.

## What `main` has today

Read at `625fc1316`.

- **The move and change-days writers do not exist.** `moveWorkout` and `changeDays` are shapes with fakes. PRs A6 and
  A9 below cannot start before they land; the others can.
- **Three program writers lock no athlete.** `saveWeek`, `saveWorkout` and `copyWorkout` take the program and stop.
  The spec's § What `main` has today says every program writer locks its athletes too. That is wrong, and this
  PR corrects the line. `program-writers.md` invariant 12 has it right.
- **`reorderPrograms` takes the athlete and no program.** It changes only the order of the list, which no verdict reads.
- **No logging write but `clearDay` takes the athlete `FOR SHARE`.** Chunk 2w's plan adds it to ✓, un-tick, re-tick and Change.
- **Clearing a day, and putting it back, check the day in the action,** before any lock
  (`clear-day-actions.ts`). A day can end between that check and the write.
- **`today` is read in the action** at eight call sites and handed to the writer. No writer reads a clock.
- **Nothing loads `ScheduleFacts` from the database,** and no read covers a range of past days.
- **No list of database writers exists.** An action has a registry; a writer has only hand-written source pins in
  `db:verify`.

## The PRs

| #   | PR                                            | Holds                                                                                                                                                              | Waits for                           |
| --- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| A1  | `trainingDay`, a pure rule                    | `packages/shared/src/training-day.ts`; `localDayIso` moves beside it; TD1 and TD2                                                                                  | F0 4                                |
| A2  | `judgeDay`, a pure rule                       | Held to the 28 vectors, which someone else approved                                                                                                                | F0 5                                |
| A3  | Migration: zones and tracking periods         | Three tables, their erasure edges and inventory rows                                                                                                               | F0 1, 4; the queue                  |
| A4  | Migration: captures                           | `day_captures`, `captured_occurrences`, `captured_rows`; two set-null links with their guards                                                                      | A3 applied                          |
| A5  | Writers read the day inside the lock          | One query for an athlete's day, which falls back to the day the action passes while a group has no zone. Clear day and its restore check their day there. TD3, TD4 | A1, A3 applied; chunk 2w            |
| A6  | Facts for a range of days                     | One loader fills `ScheduleFacts` for an athlete from day to day, moves included                                                                                    | A4; chunk 2w                        |
| A7  | `bringUpToDate`, captures only, and the guard | The function, the two lists, and the test that fails on an unlisted writer                                                                                         | A5, A6                              |
| A8  | Captures in the program writers               | `saveWeek`, `saveWorkout`, `copyWorkout`: the athlete lock added after the program's                                                                               | A7                                  |
| A9  | Captures in the athlete writers               | Put on, Take off, Move, Change days; archive and restore, which close and open a period                                                                            | A7                                  |
| A10 | The start                                     | `set-tracking-start` and `clear-tracking-start`, dry run by default, and their runbook                                                                             | A8, A9 and part 2 **in production** |

**Order.** A1, A2 and A3 share no file. A8 and A9 are one writer PR at a time, in the contract owner's queue. A10 is the last
PR of all of S1, for one reason: a day edited by a writer that does not capture is lost for good.

## The hard parts

### Locks

Every program writer takes, in this order: the program `FOR NO KEY UPDATE`; the athletes in id order, archived ones
included; then what it takes today (workouts, the copy's source, prescriptions). An athlete-only writer starts at the
second step. `lockAthletes` skips archived athletes and refuses when one is missing, so capture has its own helper.

- **A save now waits for a ✓ by an athlete on that program, and the other way round.** Both are short. A8 measures a save with ten
  athletes, one of them logging, on real Postgres, and records it.
- **`saveWorkout` inserts through a helper that reads the program `FOR SHARE`.** The stronger lock is already
  held by then, and must stay first.
- **Proof:** PGlite has one connection and cannot show a wait. Each new pair is a case in `db:concurrency`: a save against
  a ✓, a save against a save on two programs with a shared athlete, and a save whose day turns over while it waits (ST11).

### The guard

Two consts: the tables and columns a verdict reads, and the writers exempt because they only reach today and yesterday. The
test reads the writers' source, finds each write to a listed table, and fails unless the function calls `bringUpToDate`
or is exempt. **An exemption owes a proof that the writer refuses the day before yesterday.** A7 lands with the
unconverted writers on a third, shrinking list; A8 and A9 empty it, and A9 deletes it. The mutation proof
removes one call and must go red.

### Days and zones

- **With no zone stored, nothing changes:** the cookie decides, no athlete is tracked, and no capture is taken.
- **Captures start the day a zone is confirmed,** tracked or not. Part 2 ships the action that confirms one, so part 1 captures
  nothing in production until then. Its proofs store a zone themselves.
- **Archive and restore take the athlete's lock before they capture.** Today they write the profile row and nothing else.

## Data, export, erasure and privacy

| Table                                                | Holds                                                      | Erased with            | Exported                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------- |
| `household_training_zones`, `athlete_training_zones` | A time zone, which says roughly where a family is          | The group; the athlete | S4 decides the export's layout; the inventory says so until then |
| `tracking_periods`                                   | From and to days                                           | The athlete            | As above                                                         |
| The three capture tables                             | What each day asked for: workout names and prescribed rows | The athlete            | As above                                                         |

Each goes in the erasure graph, the household and athlete erasures and `data-inventory.md` in its migration's PR. The notice
changes before the zone is stored, because the cookie's line there will no longer be the whole story.

## Tests

| Criterion           | Where it is proved                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| ST1, ST3            | The vectors, both rules; a property test that a day adds at most one                           |
| ST4, ST5, ST6       | `db:verify` on the named fixtures, ST6's four included                                         |
| ST11                | `db:concurrency`, the edit whose day turned over. The settle half is S2's                      |
| ST17, ST18          | The guard, its mutation, and a ✓ while `bringUpToDate` throws                                  |
| TD1, TD2            | A unit table: both clock changes, −11 to +14 and back, two changes an hour apart               |
| TD3, TD4            | `db:verify`; a race case                                                                       |
| Assumptions 3 and 4 | A8's timed save with ten athletes; A7's timed catch-up of one athlete's year, on real Postgres |

## Rollout

Everything ships dark: with no tracking start, Today and the picker look as they do now. After A8, A9 and part 2 are in production, the
operator runs `set-tracking-start` for the maintainer's group only, for a week. **To go back:** `clear-tracking-start`, before any older app
is deployed.

## Open questions

1. **Does S1 wait for the export?** Zones and captures are personal data from the day they are stored, and the export
   that carries them is S4's. **Recommended:** no; the inventory and the notice say what is held and that it can be asked for.

## Review-response log

_Filled after the panel. Lenses: `db-safety-reviewer`, `privacy-reviewer`, `correctness-reviewer`. Security reads part 2, where the
role check and the reads are._
