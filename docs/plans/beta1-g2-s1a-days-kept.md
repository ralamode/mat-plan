# Beta 1, gate 2, S1 part 1: each day's plan is kept, in the group's own time

> **Status: draft, for the panel.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Deltas 1, 2 and 5 (A2's vector rows). Shapes: [F0's plan](./beta1-g2-f0-contract.md).
> Part 2, what people see: [beta1-g2-s1b-number-on-today.md](./beta1-g2-s1b-number-on-today.md). No code ships with it.

## Goal

When a day ends, the app keeps what that day asked for, so that editing a program later cannot change whether the day
was done. "When a day ends" is read from a time zone the group confirmed, not from whichever phone is open. A person sees one thing change in this part: once a group has a zone, an ended day's page keeps what that day asked for, and so does a workout already started today when its program is edited.

**Why two plans.** S1 touches stored data, access and screens, which owe more reviewers than one plan may have. Part 1 is the
tables, the pure rules and the writers. Part 2 is who may do what, the reads and the screens.

**The size.** The two parts are 20 PRs; the spec's estimate was 13 to 16. The four beyond it are the older forms (A6), removals and renames on
request (A11), the day reading its capture (A12) and the notice (B2). The spec asks for each, and its count left them out. _(20 accepted: maintainer, 2026-12-23.)_

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs1`.
- **Waits for:** the maintainer's yes to the one G2 prototype; F0's PRs 1, 4, 5 and 7; chunk 2w's days writers, with the athlete lock its plan gives every logging write.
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

| #   | PR                                               | Holds                                                                                                                                                                                                                                                           | Waits for                                                           |
| --- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| A1  | `trainingDay`, a pure rule                       | `packages/shared/src/training-day.ts`; `localDayIso` and the time zone check (`isIanaTimeZone`) move beside it; TD1 and TD2                                                                                                                                     | F0 4                                                                |
| A2  | `judgeDay` and `settlesOn`, pure rules           | Held to the shared vectors, rows 1 to 55, approved by someone who builds none of the rule. `settlesOn` is fixed when the day ends (ST21)                                                                                                                        | F0 5; rows 44 to 55 in `vectors.json`                               |
| A3  | Migration: zones, starts and periods             | `household_training_zones`, `household_tracking`, `tracking_periods`, with their erasure edges and inventory rows                                                                                                                                               | F0 1, 4; the queue                                                  |
| A4  | Migration: captures                              | `day_captures`, `captured_occurrences`, `captured_rows`, `captured_quantities`; the set-null links, each in the erasure graph; the exact columns below, the targets as written included (PG5)                                                                   | A3 applied; CD5's earlier PR, below, in production                  |
| A5  | Program row writers read the day inside the lock | One query for an athlete's day, which falls back to the day the action passes while a group has no zone; clear day and its restore. AGENTS.md's Time rule changes here. TD3, TD4                                                                                | A1, A3 applied; chunk 2w                                            |
| A6  | The older forms do too                           | Weigh-in and practice, saved or corrected: the athlete `FOR SHARE`, then the day                                                                                                                                                                                | A5                                                                  |
| A7  | Facts for a range of days                        | Chunk 2w's `schedule-facts.ts`, widened from one decision to a range; no second loader                                                                                                                                                                          | A4 applied; chunk 2w                                                |
| A8  | `bringUpToDate`, captures only, and the guard    | The function, the three lists, and the test that fails on an unlisted writer. Rule 7 of `packages/db/scripts/corrections/README.md` gains a second departure: a correction that catches up more than 300 athlete-days, in batches; the timed batch and catch-up | A5, A6, A7                                                          |
| A9  | Captures in the program writers                  | `saveWeek`, `saveWorkout`, `copyWorkout`: the athlete lock added after the program's; a workout started today is copied before the edit (PG20)                                                                                                                  | A8                                                                  |
| A10 | Captures in the athlete writers                  | Put on, Take off, Move, Change days. Adding, archiving and restoring an athlete open and close periods                                                                                                                                                          | A8                                                                  |
| A11 | Removals and renames on request                  | The three corrections lock and capture first, then blank the name in captures; a rename renames it there. The runbook's procedures and tests                                                                                                                    | A8                                                                  |
| A12 | The day reads its capture                        | The day page, ✓, un-tick and Change use the captured rows of an ended day, and of a workout copied today because it was started (PG20). Before a capture exists nothing changes                                                                                 | A8                                                                  |
| A13 | The start, and the way back                      | `set-tracking-start` and `clear-day-records`, both registered corrections, with their runbook. **On `main` and ready to run before part 2's zone question ships.** `set-tracking-start` first runs last                                                         | A4 applied; A9 to A12 and part 2 **in production** to run the start |

**CD5, on A3 and A4.** CI runs the code in production on each one ([CD5's run](./beta1-g2-cd5-last-deploy-run.md)). A3 needs no exceptions
file. **A4 needs a PR of its own first:** `captured_rows` has a set-null link into `movements`, and the legacy-movements correction
(`corrections/movement-gates.ts`) refuses to run beside one. That PR makes the correction accept the link, and reaches production before A4 merges.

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
- **A save now waits for a ✓ by an athlete on that program, and the other way round.** There is no nightly job (the spec's Delta 2,
  item 3), so every writer that captures (A9's program writers, A10's athlete writers, A11's corrections) also brings its athletes' days
  up to date, and the limit below binds each of them for good, not as a stopgap.
- **The limit counts athlete-days,** as the spec's § Capture and settle does: an ended day with no copy and, once S2 stores verdicts, a
  day whose official date has come with no stored verdict. A day with a stored verdict, or before the zone was confirmed, is never owed.
  At 300 or fewer (`CATCH_UP_LIMIT_ATHLETE_DAYS`), counted before any lock, everything happens in the writer's one transaction.
- **No batch starts before the checks.** The caller's role, the target's group, a repeat of the same save and the confirmation are checked
  before the first batch, and again in the final transaction. A repeat runs no batch.
- **Above 300,** the writer works the backlog off in batches of its own: one athlete per transaction, under that athlete's lock, oldest
  days first and at most 300 days each, until 300 or fewer are owed. It then takes its locks, counts again, captures what is left and
  writes. Still above 300 under its locks, or out of time, it writes nothing more and answers `retry`, and the finished batches stay (ST22).
- **A correction** runs no batch on a dry run, which reports what is owed, and a failed `--apply` says the batches were kept. Rule 7 of
  `packages/db/scripts/corrections/README.md` gains this departure in A8.
- **Every transaction is bounded from inside.** Each batch and the final transaction call `setLocalTimeouts(tx, '30s')` first: a 5 s lock
  wait and a 30 s statement. Today `saveWeek`, `saveWorkout` and `lockAthletes` set neither. A `db:verify` check and a mutation patch for
  each writer hold it. So a ✓ waits for at most one batch, and at worst 5 s behind a final transaction that is itself waiting, then answers
  `retry`.
- **The time.** Assumption 4's fixture, ten athletes each a year behind, owes 3,650 athlete-days: 16 batches (ten of 300, then six of 65)
  and 260 left for the final transaction. A batch of up to 300 athlete-days commits in under 0.5 s on real Postgres, with each table's rows
  in one multi-row insert, and the whole call, edit included, in under 10 s. So ST22's fixture applies in one call with room to spare. A8 times one batch and the catch-up, A9 the save, on CI's Postgres and once on a
  preview database through the pooler. If the call misses 10 s, the inserts get faster or Assumption 4 changes; smaller batches would only
  lengthen it. A batch starts only while the time the call has run plus the slowest batch so far in this call (at least 0.5 s) is under 20 s, and A9 sets the program pages'
  `maxDuration` with a stated margin above that, from the measured times; a source pin holds it.
- **An edit copies a workout started today before it applies** (the spec's Delta 2, item 10; PG20). Today still asks for what it asked,
  and the edit applies from the next occurrence. The edit copies, never the ✓, so logging today or yesterday still captures nothing, and a
  failed copy refuses the edit, never a ✓. With the order above, a first ✓ either waits behind the edit's athlete lock or commits first,
  and the edit, reading `started` in a statement after its locks, sees it.
- **That copy is not the day's copy.** It holds the started occurrence's rows only, with no `day_captures` row, so the day stays owed. When the
  day has ended, its capture inserts the `day_captures` row and the other occurrences with `ON CONFLICT DO NOTHING`, and never updates the
  copied one. `captured_occurrences` is unique on athlete, day and occurrence and has no foreign key to `day_captures`, so the copy can exist before its day's row, and both inserts use that key. Rows are inserted only with
  their occurrence, so a row the edit added never joins the earlier copy. A12's page and ✓ read that copy for the rest of today.
- **One day for the whole transaction.** The zone is read once, after the lock, and that day is passed to `bringUpToDate` and to the write. Read twice,
  a zone confirmed between the two would give one save two todays. A race case commits a zone in between.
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

- **The group's start is a stored day.** With none, no writer opens a period, so archiving and restoring in the weeks before leave nothing
  behind. `set-tracking-start` stores it and opens a period, from that day, for every athlete not archived.
- **Adding or restoring an athlete** opens a period from the later of the group's start and tomorrow.
- **Archiving closes at the day before,** so archiving at 9pm never leaves that evening's workout as missed. The row is never deleted: it also
  keeps the day it was closed. A period that had not begun, or began today, closes at the day before it begins, so it covers no day. The table checks that the last day is never earlier than that.
- **Undo on the day it was closed** clears both, and the period is exactly what it was. A later restore that would start on the same day as a closed row reopens that row.
- **`db:verify` cases:** archive, Undo, archive, Undo on one day; a period that began today; a restore before the group's start.
- **Both scripts and `createProfile` take the same advisory lock** (`householdAthletes`), and the start is read after it. Archive and restore read it
  after the athlete's lock, which the scripts take for archived athletes too. So nobody is added or restored without a period.
- **A start set by the zone question, for groups made later, comes with S2.** Until counters can be hidden, only the maintainer's group has one.

### An ended day is read from its capture

Monday's missed workout is moved to Wednesday, and on Tuesday someone adds a row to it. Monday's capture does not hold that
row, so Wednesday must not ask for it. If someone removes a row instead, the capture still asks for it, so Wednesday must show it and
accept the ✓. Today both follow the live program. A12 makes the page and the writers agree with the verdict.

**A day's official date is fixed when it ends** (the spec's Delta 2, item 2; ST21). `settlesOn` reads the moves as they stood then, so
A10's Move captures the days it reaches before it moves, and a later move never changes the date.

**A workout removed on request** keeps its capture, with the name blanked, so every ended day keeps its outcome. The `db:verify` case is a missed
workout that is then removed. A workout that was ever moved cannot be removed on request: `remove-workout` refuses it today, by its move, and that
stays, because the move is why the day it left asks for nothing. The group renames it instead, and A11's rename changes the name in its captures.
If a day that can still be finished asks for what is being removed, nobody could finish it any more and it would count as missed. For a workout that is
yesterday's; for an item it can also be a later day, through a moved workout whose capture still holds it. So the runbook has the operator look first and wait until that day is over.

### The way back

`clear-day-records` deletes a group's zone, start, periods and captures, and touches no log. It serves three cases:

- **A zone confirmed by mistake.** The group is asked again.
- **A group that asks for this to stop.** The script leaves the stop mark, the question stays away, and `setTrainingZone` refuses. An Admin who wants it back asks the operator, and the same script clears the mark. The
  runbook tells each adult athlete first and offers them a copy, as the other removals do. Restoring a backup must not
  bring the records back, so the stop is noted where the restore procedure reads it. The deletion ledger's entries are read by a
  script that expects an erased group, so A13 settles the form with that script's owner.
- **A rollback to any build older than A12's.** Those builds edit days without capturing all of them. It runs before the newer app returns, and the Instant Rollback
  procedure in the runbook gains that step.

It refuses once any verdict is stored, so **S2 owes its own way back.**

Both scripts are standing corrections: dry run by default, the target and the told-date from the environment, output that is counts
only, and **never a dated entry in the repo,** which is public and would show that a group objected. They take the household `FOR NO KEY UPDATE` first (`createProfile` takes the advisory lock and then the household `FOR KEY SHARE`, so `FOR UPDATE` here could
deadlock; a source pin holds the mode), then the advisory lock, then the
athletes in id order. `set-tracking-start` refuses a group with no zone or with no told-date, and, until S2, a second group.

## Data, export, erasure and privacy

| Table                      | Holds                                                                                                                                                                                      | Erased with | Exported    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ----------- |
| `household_training_zones` | A time zone, which says roughly where a family is, and when it was confirmed. **Not who confirmed it**                                                                                     | The group   | Not yet: S4 |
| `household_tracking`       | One row for a group: the day its streak starts, the day its adults were told, and whether it asked for this to stop                                                                        | The group   | Not yet: S4 |
| `tracking_periods`         | An athlete's from and to days, and the day it was closed                                                                                                                                   | The athlete | Not yet: S4 |
| `day_captures`             | An athlete, a day, and whether it was a planned rest day                                                                                                                                   | The athlete | Not yet: S4 |
| `captured_occurrences`     | The day first due, whether it counts, **the workout's name**; links to the assignment and workout                                                                                          | The athlete | Not yet: S4 |
| `captured_rows`            | Position, number of sets, measure, optional; **the reps, time, distance and weight as written**, each marked as the program's or the athlete's own; links to the prescription and its item | The athlete | Not yet: S4 |
| `captured_quantities`      | A captured row's time and distance as written: slot, dimension, unit, least and most, the program's                                                                                        | The athlete | Not yet: S4 |

- **The typed text copied is the workout's name and the targets as written:** reps such as "8-12" or "AMRAP", and an athlete's own
  load and reps. Instructions, notes and a typed movement's name are not. A removed item leaves its row with no name. A11, removing an item
  on request, blanks the name only: the targets stay with the day's outcome (the spec's § Capture and settle, "and nothing else").
- **The targets are copied** (the spec's Delta 2, item 9; PG5): the reps, time, distance and weight as written, and whether each came from
  the program or from the athlete's own number. An edit overwrites the program's values in place, so they cannot be added to a capture
  later: A4 carries the columns from the start. It is more stored data about each athlete, and the inventory's row for captures names it.
- **A4's columns are no stricter than their sources,** so a copy never fails on a value the program already holds. Reps and an own
  number's load and reps are `text`, with their source's checks and nothing more (`prescriptions.target_reps`; `prescription_targets.load`
  and `reps`, which have no length check). The reps check keeps its condition, only where the source's `workout_id` is set. Time and distance live in `prescription_quantities` rows, so they go to `captured_quantities`
  with the same columns and checks, one row per captured row and slot; no source holds an athlete's own time or distance, so these are
  the program's. The origin of reps, load and own reps is `text` with a CHECK of `program` or `own`. A4's
  pull request sets each column beside its source.
- **A kept own number outlives its deletion** (the spec's Delta 5, item 6, "What stays"; PG28). `removeTarget`, removing the item, and
  the deletion after a last day leave the kept days that already hold it. It goes with the athlete's erasure, with `clear-day-records`
  before S2 stores a verdict; a removal on request keeps it, as it keeps the outcome. Own numbers already exist on `main`, so A9 and A10 can keep
  the first copy before S6's notice for own numbers: B2's notice names the targets among what is kept about each ended day, and A4's
  inventory edit also changes `prescription_targets`' row to say a kept day's copy stays.
- **Every ended day from the day the zone is confirmed is captured the first time a writer that could change it reaches its athlete,**
  archived athletes and days before the start included. A day no writer reached has no capture, and a read works it out from the dated
  facts (the spec's Delta 2, item 3). A workout first due
  before the start can still be done after it (ST5), and S3's History reads what was planned. The inventory gives that purpose.
- **Kept while the athlete exists.** One zone row per group in S1, so nothing needs pruning until S2 allows a change.
- **The inventory row rides in each migration's PR,** agreed with the lane that owns `docs/privacy/`. The notice is part 2's B2.
- **Errors and reports carry a reason word and nothing that names a person or a group:** no name, zone, group id or login. A test checks the thrown error.

## Tests

| Criterion            | Where it is proved                                                                                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ST1, and ST3's count | The vectors, both rules; a property test that a day adds at most one                                                                                                                                                                                                                                         |
| ST4, ST5             | `db:verify` on the named fixtures; a removed row still accepted on a moved workout's new day (A12)                                                                                                                                                                                                           |
| ST6                  | A rest day that gains a workout, and an athlete whose last day was yesterday. The two fixtures with a counting switch and a replacement are S6's, with their writers                                                                                                                                         |
| ST10                 | A generated year of edits, moves and logs: after each write, every ended day's verdict is what it was before, except the days a hand-written table allows for that kind of write                                                                                                                             |
| ST11                 | `db:concurrency`: the save waits, and the instant it reads is later than the other's commit. The settle half is S2's                                                                                                                                                                                         |
| ST17, ST18           | The guard and its two mutations; a ✓ while `bringUpToDate` throws                                                                                                                                                                                                                                            |
| TD1, TD2             | A unit table: both clock changes, −11 to +14 and back, two changes an hour apart                                                                                                                                                                                                                             |
| TD3                  | Each of the six actions, and every program row writer, with a cookie zones to the west and to the east                                                                                                                                                                                                       |
| TD4                  | A zone row committed by the test while a write waits. No control changes a zone until S2                                                                                                                                                                                                                     |
| ST21                 | A2's table for `settlesOn`, on ST21's six cases                                                                                                                                                                                                                                                              |
| ST22                 | `db:concurrency`, on A8 and A9: ten athletes a year behind, applied in one call; a call stopped after a batch keeps it, leaves the program unchanged, and applies when sent again; a ✓ for another athlete does not wait while one athlete's batch is open. Statements are counted per batch beside the time |
| PG5                  | `db:verify`, A12: Monday's 3 sets of 8 missed and moved to Wednesday, changed to 3 sets of 5 on Tuesday; Wednesday still asks for 8                                                                                                                                                                          |
| PG20                 | `db:verify`, A9: two workouts on one day, one started and then edited, and the day captured after it ends; `db:concurrency`: a first ✓ that lands during the edit                                                                                                                                            |
| Assumptions 3 and 4  | A9's timed save; A8's timed batch, and its catch-up of ST22's ten athletes                                                                                                                                                                                                                                   |

## Rollout

Everything ships dark. The order in production: A9 to A12; the wait above; `clear-day-records` ready to run, so a wrong zone can be put
right from the first day; part 2's notice, then the zone question; then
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

**Re-check of `602a67e4a`, 2026-12-23.** Every blocking finding closed.

| Lens                  | Severity | Finding                                                                                                                                               | Verdict and answer                                                             |
| --------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Database, correctness | SHOULD   | Undo could not restore a deleted period; a restore could start before the group; the rollback rule stopped at A9; the spec still named the old script | **Hold.** § Tracking periods, § The way back, the spec                         |
| Database              | SHOULD   | The catch-up limit had no rule in the app; an athlete added during a script; two todays in one save; no way back after S2                             | **Hold.** § Locks, § Tracking periods, § The way back                          |
| Correctness           | SHOULD   | A removed workout still owed on a later day could not be finished, and deleting its capture would have turned the day it left into a missed one       | **Holds.** Answered with a removed mark, then withdrawn: see the next re-check |
| Privacy, security     | SHOULD   | A stop that did not last; an adult athlete not told; a public dated record of who objected                                                            | **Hold.** § The way back                                                       |
| All                   | NIT      | East as well as west; the generated year's own table; what an error may carry; the scripts' locks; where the told-date lives                          | **Fixed**                                                                      |

**Re-check of `16f517018`, 2026-12-23.** Everything raised before is closed.

| Lens        | Severity        | Finding                                                                                                      | Verdict and answer                                                                                                                                                                               |
| ----------- | --------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Database    | SHOULD          | The removed mark and its test could never be reached: `remove-workout` refuses a workout that was ever moved | **Holds.** Both are gone. § An ended day is read from its capture                                                                                                                                |
| Database    | NIT             | The spec still said a capture is never updated                                                               | **Fixed** in the spec                                                                                                                                                                            |
| Privacy     | NIT             | The notice did not name the removed mark                                                                     | **Gone** with the mark                                                                                                                                                                           |
| Correctness | NIT             | A workout removed while yesterday can still be finished; no check on a period's days                         | **Fixed.** The runbook step; the check, with a period that never began closing at the day before it begins, because the check as proposed would have refused an archive before the group's start |
| Correctness | NIT, on the fix | Removing an item has the same gap, through a moved workout                                                   | **Fixed.** The runbook step covers items                                                                                                                                                         |

### Brought into line with the spec's Delta 2, 2026-12-30

_Roadmap alignment (2026-12-30): checked against the private roadmap; nothing to add here._

The spec's Delta 2 ("What else follows") named four places where this plan rested on the old rules, and its items 2, 3, 9 and 10 for the
plan to absorb. Each is now in the text: the save's catch-up limit is permanent, counts days to settle as well as days to copy, and has a
call time (§ Locks); a day is captured the first time a writer reaches it, not every day (§ Data); a captured row keeps its targets as
written (A4, § Data); `settlesOn` is fixed when the day ends (A2, § An ended day); an edit copies a workout started today (A9, § Locks);
and A2 is held to the 55 vector rows, not 28.

**Round 1, on `25e5aa04c`.** Lenses: database safety, privacy, correctness, on Fable. Database P0 0 · P1 5 · P2 1; privacy P0 0 · P1 1 · P2 2;
correctness P0 0 · P1 5 · P2 3 (two of them on S4's plan, logged there).

| Lens                           | Severity             | Finding                                                                                                                                                | Verdict and answer                                                                                                                 |
| ------------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Database, correctness          | P1                   | Ten athletes a year behind are 16 batches, not 13, and the per-batch, total and budget numbers did not agree                                           | **Holds.** § Locks, the time: 16 batches, under 0.5 s each, under 10 s in all, a 20 s cut-off; smaller batches are not the remedy  |
| Database                       | P1                   | Nothing bounded a batch or the final transaction from inside, so a ✓ could wait longer than stated                                                     | **Holds.** Each sets `setLocalTimeouts` first, held by a check and a mutation; the ✓'s worst case is stated; A9 sets `maxDuration` |
| Database                       | P1                   | The copy of a workout started today could merge with the day's capture, or count as it                                                                 | **Holds.** § Locks: that copy is not the day's copy; rows go in only with their occurrence; PG20's two-workout case                |
| Database, correctness, privacy | P1                   | A4's target columns were not exact, and "the only typed text copied" was false                                                                         | **Holds.** § Data: no stricter than the sources, `captured_quantities` for time and distance, the typed text named                 |
| Privacy                        | P1                   | A kept own number outlives its deletion with no deletion or notice answer                                                                              | **Holds.** § Data says what stays and what removes it; B2 names the targets; A4's inventory edit covers `prescription_targets`     |
| Database, correctness          | P1                   | No test row for ST21, ST22, PG5 or PG20; the timing row still said one athlete                                                                         | **Holds.** Four rows added; the timing row corrected                                                                               |
| Correctness                    | P1                   | A12 read captures only of an ended day, so today's started workout followed the edit                                                                   | **Holds.** A12 and the Goal cover today's copy                                                                                     |
| Correctness, database          | P1                   | The checks before any batch, the limit on every capturing writer, and a correction's dry run were left out                                             | **Holds.** § Locks, one bullet each; A8 carries rule 7's change                                                                    |
| Correctness                    | P2                   | The header cited Deltas 1 and 2, though A2 rests on Delta 5's rows                                                                                     | **Folded**, one line                                                                                                               |
| Database                       | P2                   | `settlesOn` also reads whether a pulled-forward workout was started by the day's end, and a ✓ on yesterday changes that later; no stored fact is named | **Filed** as tech debt                                                                                                             |
| Correctness                    | P2, outside the diff | § What `main` has today is stale: the move writer and the facts loader exist, and every ✓ takes the athlete `FOR SHARE`                                | **Filed** as tech debt                                                                                                             |

**Fix-only re-checks, on `4a10ab02d`.** Every round-1 P1 is closed. Database P0 0 · P1 0 · P2 2; privacy P0 0 · P1 0 · P2 1; correctness
P0 0 · P1 1 · P2 1.

| Lens        | Severity | Finding                                                                                                                                                                                                    | Verdict and answer                                                                                                       |
| ----------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Correctness | P1       | The fix had A11 blank a removed item's captured targets and kept own number; the spec says a removal on request blanks the typed names "and nothing else" and keeps the outcome, and PG5 needs the targets | **Holds.** A11 blanks the name only; the targets stay, and § Data says so                                                |
| Privacy     | P2       | A11's row and § Data disagreed on whether A11 blanks targets                                                                                                                                               | **Gone** with the P1's fix: both say the name only                                                                       |
| Correctness | P2       | The early copy's mark named no column, so nothing showed the day's capture only inserts                                                                                                                    | **Folded.** The copy has no `day_captures` row; the day's capture inserts around it with `ON CONFLICT DO NOTHING`        |
| Database    | P2       | A statement bound does not bound a transaction, so `maxDuration` had no real ceiling                                                                                                                       | **Folded.** A batch starts only if the measured ceiling still fits; `maxDuration` from the measured times, with a margin |
| Database    | P2       | No source holds an athlete's own time or distance; the reps check holds only where `workout_id` is set                                                                                                     | **Folded.** `captured_quantities` holds the program's; the reps check keeps its condition                                |

**Correctness re-check 2, on `175419c88`.** P0 0 · P1 0 · P2 2. The P1 is closed. Both P2s are folded: one cut-off rule, timed from the
slowest batch in the call; and the key `captured_occurrences` shares with the day's later capture.
