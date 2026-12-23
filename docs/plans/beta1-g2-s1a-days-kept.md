# Beta 1, gate 2, S1 part 1: each day's plan is kept, in the group's own time

> **Status: draft, for the panel.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Delta 1. Shapes: [F0's plan](./beta1-g2-f0-contract.md).
> Part 2, what people see: [beta1-g2-s1b-number-on-today.md](./beta1-g2-s1b-number-on-today.md). No code ships with it.

## Goal

When a day ends, the app keeps what that day asked for, so that editing a program later cannot change whether the day
was done. "When a day ends" is read from a time zone the group confirmed, not from whichever phone is open. Nothing a
person sees changes in this part.

**Why two plans.** S1 touches stored data, access and screens, which owe more reviewers than one plan may have. Part 1 is the
tables, the pure rules and the writers. Part 2 is who may do what, the reads and the screens.

**The size.** The two parts are 20 PRs; the spec's estimate was 13 to 16. The four beyond it are the older forms (A6), removals and renames on
request (A11), the day reading its capture (A12) and the notice (B2). The spec asks for each, and its count left them out.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs1`.
- **Waits for:** F0's PRs 1, 4, 5 and 7; chunk 2w's days writers, with the athlete lock its plan gives every logging write.
- **Next:** part 2, whose reads need PR A8. S2 stores verdicts on top of these captures.

## What `main` has today

Read at `625fc1316`.

- **The move and change-days writers do not exist.** `moveWorkout` and `changeDays` are shapes with fakes. PRs A7 and A10 below cannot start before they land; the others can.
- **Three program writers lock no athlete.** `saveWeek`, `saveWorkout` and `copyWorkout` take the program and stop.
  The spec's § What `main` has today says every program writer locks its athletes too. That is wrong, and this
  PR corrects the line. `program-writers.md` invariant 12 has it right.
- **`reorderPrograms` takes the athlete and no program.** It changes only the order of the list, which no verdict reads.
- **No logging write but `clearDay` takes the athlete `FOR SHARE`.** Chunk 2w's plan adds it to ✓, un-tick, re-tick and Change.
- **Six actions check the day themselves, before any lock:** clear a day and its restore (`clear-day-actions.ts`), and saving or
  correcting a weigh-in or a practice (`app/p/[profileId]/actions.ts`, through `resolveDeclaredDay`). The day comes from the `tz`
  cookie, which the phone sets. The weigh-in and practice writers take no day and no athlete lock.
- **`today` is read in the action** at eight call sites and handed to the writer. No writer reads a clock.
- **Nothing loads `ScheduleFacts` from the database yet.** Chunk 2w adds `queries/program/schedule-facts.ts`, under its writers'
  lock. No read covers a range of past days.
- **Three operator corrections remove a program, a workout or an item,** through the erasure core's walk of a table graph, so no
  source scan of the writers sees them (`packages/db/scripts/corrections/registry.ts`).
- **No list of database writers exists.** An action has a registry; a writer has only hand-written source pins in
  `db:verify`.

## The PRs

| #   | PR                                               | Holds                                                                                                                                                                            | Waits for                                     |
| --- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| A1  | `trainingDay`, a pure rule                       | `packages/shared/src/training-day.ts`; `localDayIso` and the time zone check (`isIanaTimeZone`) move beside it; TD1 and TD2                                                      | F0 4                                          |
| A2  | `judgeDay` and `settlesOn`, pure rules           | Held to the 28 vectors, which someone else approved                                                                                                                              | F0 5                                          |
| A3  | Migration: zones, starts and periods             | `household_training_zones`, `household_tracking_starts`, `tracking_periods`, with their erasure edges and inventory rows                                                         | F0 1, 4; the queue                            |
| A4  | Migration: captures                              | `day_captures`, `captured_occurrences`, `captured_rows`; the set-null links, each in the erasure graph; the exact columns below                                                  | A3 applied                                    |
| A5  | Program row writers read the day inside the lock | One query for an athlete's day, which falls back to the day the action passes while a group has no zone; clear day and its restore. AGENTS.md's Time rule changes here. TD3, TD4 | A1, A3 applied; chunk 2w                      |
| A6  | The older forms do too                           | Weigh-in and practice, saved or corrected: the athlete `FOR SHARE`, then the day                                                                                                 | A5                                            |
| A7  | Facts for a range of days                        | Chunk 2w's `schedule-facts.ts`, widened from one decision to a range; no second loader                                                                                           | A4 applied; chunk 2w                          |
| A8  | `bringUpToDate`, captures only, and the guard    | The function, the three lists, and the test that fails on an unlisted writer                                                                                                     | A5, A6, A7                                    |
| A9  | Captures in the program writers                  | `saveWeek`, `saveWorkout`, `copyWorkout`: the athlete lock added after the program's                                                                                             | A8                                            |
| A10 | Captures in the athlete writers                  | Put on, Take off, Move, Change days. Adding, archiving and restoring an athlete open and close periods                                                                           | A8                                            |
| A11 | Removals and renames on request                  | The three corrections lock and capture first, then blank the name in captures; a rename renames it there. The runbook's procedures and tests                                     | A8                                            |
| A12 | The day reads its capture                        | The day page, ✓, un-tick and Change use the captured rows of an ended day. Before a capture exists nothing changes                                                               | A8                                            |
| A13 | The start, and the way back                      | `set-tracking-start` and `clear-day-records`, both registered corrections, with their runbook. **Merged any time; first run last**                                               | A9 to A12 and part 2 **in production** to run |

**Order.** A1, A2 and A3 share no file. A9, A10 and A11 are one writer PR at a time, in the contract owner's queue.

**Nothing is captured until every writer captures.** A capture is never corrected, so one taken after an uncaptured edit is wrong
for good. Captures start when a group's zone is confirmed. So part 2's `setTrainingZone` waits until A9 to A12 have been in
production for longer than an old page or deployment can still write (assumption 7).

## The hard parts

### Locks

Every program writer takes, in this order: the program `FOR NO KEY UPDATE`; the athletes in id order, archived ones
included; then what it takes today (workouts, the copy's source, prescriptions). An athlete-only writer starts at the
second step. `lockAthletes` skips archived athletes and refuses when one is missing, so capture has its own helper.

- **The day is read with `clock_timestamp()`, in a statement after the lock.** `now()` is when the transaction began, so a save that
  waited past midnight would think the day had not ended. A source pin holds it, and a mutation to `now()` must go red.
- **A save now waits for a ✓ by an athlete on that program, and the other way round.** Until S2's nightly job, a save also
  catches up every day since the last one. **The limit:** ten athletes, each 90 days behind, in under 2 seconds on real
  Postgres, with rows inserted in batches. Past it, the catch-up commits first in its own short transactions, oldest first, and the save
  then captures only what is left.
- **A lock wait that times out answers `retry`,** never the error page. A race case holds the lock and checks the ✓'s answer.
- **`saveWorkout` inserts through a helper that reads the program `FOR SHARE`.** The stronger lock is already
  held by then, and must stay first.

### The guard

Three lists: the tables and columns a verdict reads; the writers exempt because they only reach today and yesterday; and
the helpers called only from a writer that captures. The test reads `src/writers/**`, `src/erasure/**` and
`scripts/corrections/**`, finds each write to a listed table, and fails on a function that is on no list and does not capture.

- **An exemption owes a proof, run on the writer itself,** that it refuses the day before yesterday. Creating a program, setup and the seeds
  are exempt for another reason, stated beside each: no athlete is on what they write.
- **The place is pinned too:** the lock, then `bringUpToDate`, then the first write. One mutation removes a call and another
  moves it below the write; both must go red.
- **Text alone is not enough,** so each writer in A9 to A11 owes a `db:verify` case: an ended day judged before and after the
  write is the same, for an archived athlete too.
- A8 lands with the unconverted writers on a shrinking list, which A11 empties and deletes.

### Tracking periods

- **The group's start is a stored day.** With none, no writer opens a period, so archiving and restoring in the weeks before the start leave nothing
  behind. `set-tracking-start` stores it and opens a period for every athlete not archived.
- **Adding an athlete** to a group with a start opens a period from the later of that day and tomorrow.
- **Archiving closes at the day before,** so archiving at 9pm never leaves that evening's workout as missed. A period that
  has not begun, or began today, is deleted.
- **Restoring opens a period from tomorrow,** as a new start does. Undo on the same day puts back the period that was closed or
  deleted, exactly. Archive, Undo, archive, Undo on one day is a `db:verify` case.
- **A start set by the zone question, for groups made later, comes with S2.** Until counters can be hidden, only the maintainer's group has one.

### An ended day is read from its capture

Monday's missed workout is moved to Wednesday, and on Tuesday someone adds a row to it. Monday's capture does not hold that
row, so Wednesday must not ask for it. If someone removes a row instead, the capture still asks for it, so Wednesday must show it and
accept the ✓. Today both follow the live program. A12 makes the page and the writers agree with the verdict.

### The way back

`clear-day-records` deletes a group's zone, start, periods and captures, and refuses once any verdict is stored (S2). It serves three
cases: a zone confirmed by mistake, a group that asks for this to stop, and a rollback. **After rolling the app back past A9, it runs
before the newer app returns,** because the older app edits days without capturing them. The group is then asked for its zone again, and a
new start is set. No log is touched. The Instant Rollback procedure in the runbook gains this step.

Both scripts follow the corrections' rules: dry run by default, the target from the environment, the writers' lock order, and
output that is counts only. `set-tracking-start` refuses a group with no zone, a zone confirmed before A9 to A12 were live, and a
missing date for when its adults were told.

## Data, export, erasure and privacy

| Table                       | Holds                                                                                                  | Erased with | Exported    |
| --------------------------- | ------------------------------------------------------------------------------------------------------ | ----------- | ----------- |
| `household_training_zones`  | A time zone, which says roughly where a family is, and when it was confirmed. **Not who confirmed it** | The group   | Not yet: S4 |
| `household_tracking_starts` | The day a group's streak starts                                                                        | The group   | Not yet: S4 |
| `tracking_periods`          | An athlete's from and to days                                                                          | The athlete | Not yet: S4 |
| `day_captures`              | An athlete, a day, and whether it was a planned rest day                                               | The athlete | Not yet: S4 |
| `captured_occurrences`      | The day first due, whether it counts, **the workout's name**; links to the assignment and workout      | The athlete | Not yet: S4 |
| `captured_rows`             | Position, number of sets, measure, optional; links to the prescription and its item                    | The athlete | Not yet: S4 |

- **The workout's name is the only typed text copied.** Instructions, notes, a typed movement's name, loads and an athlete's own numbers are not. A
  removed item leaves its row with no name.
- **Every ended day is captured from the day the zone is confirmed,** archived athletes and days before the start included. A workout first due
  before the start can still be done after it (ST5), and S3's History reads what was planned. The inventory gives that purpose.
- **Kept while the athlete exists.** One zone row per group in S1, so nothing needs pruning until S2 allows a change.
- **The inventory row rides in each migration's PR,** agreed with the lane that owns `docs/privacy/`. The notice is part 2's B2.
- **Errors and reports carry ids and reason words,** never a name or a zone. A test checks the thrown error.

## Tests

| Criterion            | Where it is proved                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ST1, and ST3's count | The vectors, both rules; a property test that a day adds at most one                                                                                                 |
| ST4, ST5             | `db:verify` on the named fixtures; a removed row still accepted on a moved workout's new day (A12)                                                                   |
| ST6                  | A rest day that gains a workout, and an athlete whose last day was yesterday. The two fixtures with a counting switch and a replacement are S6's, with their writers |
| ST10                 | A generated year of edits, moves and logs: after each write, every ended day's verdict is what it was before, except the days that write may change                  |
| ST11                 | `db:concurrency`: the save waits, and the instant it reads is later than the other's commit. The settle half is S2's                                                 |
| ST17, ST18           | The guard and its two mutations; a ✓ while `bringUpToDate` throws                                                                                                    |
| TD1, TD2             | A unit table: both clock changes, −11 to +14 and back, two changes an hour apart                                                                                     |
| TD3                  | Each of the six actions, and every program row writer, with a cookie two zones west                                                                                  |
| TD4                  | A zone row committed by the test while a write waits. No control changes a zone until S2                                                                             |
| Assumptions 3 and 4  | A9's timed save; A8's timed catch-up of one athlete's year                                                                                                           |

## Rollout

Everything ships dark. The order in production: A9 to A12; the wait above; part 2's notice, then the zone question; then
`set-tracking-start`, for the maintainer's group only, for a week. **To go back:** `clear-day-records`.

## Open questions

1. **Does S1 wait for the export?** Zones and captures are personal data from the day they are stored, and the export
   that carries them is S4's. **Recommended:** no. The inventory and the notice list them as not in the export yet, with a copy on
   request, and a tech-debt row holds S4 to it.

## Review-response log

**Round 1, 2026-12-23, on the draft at `df9ac75cd`.** Models: high-stakes migrations, the write path and access · database safety, security, privacy,
correctness: Fable · external: none owed · second pass: each lens on its own blocking and SHOULD findings.

| Lens                  | Severity | Finding                                                                                                                                                                            | Verdict and answer                                                                                |
| --------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Database, correctness | BLOCKING | Captures could start before every writer captured, and a rollback reopened the gap                                                                                                 | **Holds.** The zone waits for A9 to A12 and the skew window; `clear-day-records` after a rollback |
| Database              | BLOCKING | Removing a workout on request turned a missed day into rest                                                                                                                        | **Holds.** A11, and the guard reads the erasure core and the corrections                          |
| Privacy               | BLOCKING | A name removed or renamed on request stayed in captures                                                                                                                            | **Holds.** A4's links and A11                                                                     |
| Correctness           | BLOCKING | No table held the group's start, and nobody owned when a period opens                                                                                                              | **Holds.** A3's `household_tracking_starts` and § Tracking periods                                |
| Correctness           | BLOCKING | Nothing made the day page and the ✓ read the capture                                                                                                                               | **Holds.** A12                                                                                    |
| Correctness           | BLOCKING | Four of six actions that trust the phone's day were missed                                                                                                                         | **Holds,** checked in the code. A6                                                                |
| Database, correctness | SHOULD   | The clock was unnamed; the guard proved a call, not its place; the catch-up had no limit; a timeout reached the error page; archive and Undo on one day; two proofs could not fail | **Hold.** § Locks, § The guard, § Tracking periods, Tests                                         |
| Privacy               | SHOULD   | The columns were not listed; untracked days had no stated purpose; no way back from a zone; conditions on Open question 1                                                          | **Hold.** § Data and § The way back                                                               |
| All                   | NIT      | The number of links; `applied` on A7; `settlesOn`'s owner; chunk 2w's loader; the Time rule's PR; what the scripts print                                                           | **Fixed**                                                                                         |
