# Beta 1, gate 2, S3 part 1: anything logged can be fixed or deleted, and a deleted record is erased after 30 days

> **Status: reviewed, not built. Brought up to date with the spec's Delta 3 on 2026-12-29** ([what changed](#brought-up-to-date-2026-12-29)). Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Deltas 1 to 3. The delete rules: [ADR 0008, Amendments 3 and 4](../decisions/0008-deletion.md#amendment-3-2026-12-24-corrections-and-deletes-at-any-age).
> Part 2, History and what can be added: [beta1-g2-s3b-history-and-old-days.md](./beta1-g2-s3b-history-and-old-days.md). No code ships with it.

## Goal

A set, a practice or a weigh-in can be put right, deleted or put back whatever its day. A deleted one can be put back for
30 days, and then the app erases it. An owner can see what is waiting to be erased and who deleted it.

**Why two plans.** S3 touches stored data, access and screens, which owe more reviewers than one plan may have. Part 1 is the
stored data and the writers. Part 2 is the reads, what can be added, and the screens.

**The size.** 27, as the spec counts them (Delta 3, item 7): twelve PRs here, twelve in part 2, and three small ones beside them: H2's link, H4's line on History, and H6's seed. The panel split four of them so that one deploy back stays safe, and gave the notice a PR of its own.

## What waits for S2's stored verdicts

S2 stores each settled day's streak result. Before that, changing an old day would change a result people were told is final. So:

| Part of S3                                                                       | Waits for S2? | Why                                                                                                    |
| -------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------ |
| The History page (H1, H2)                                                        | No            | It only reads                                                                                          |
| Training outside a program, activities, a second practice (H5 to H8b)            | No            | Today and yesterday only, which are never settled. Each kind arrives with its own remove and Undo      |
| The rules, session and purge code (R1 to R3b, R6, R7)                            | No            | Nothing here reaches an older day, and the purge refuses to erase until R8                             |
| Forgotten sets, and fixing a program set two to seven days back (H3a, H3b, H4)   | No            | No day settles before the eighth. They need S1's `bringUpToDate`. The spec's owner agreed (decision 4) |
| Changing, deleting and restoring anything older, or of another kind (R4, R5, H9) | **Yes**       | They reach settled days. `dayFinal` is S2's fact                                                       |
| Switching the purge on (R8)                                                      | **Yes**       | It ships with the 30-day restore, which reaches settled days                                           |
| Storing who deleted a record, and the owners' list (R9, H10)                     | **Yes**       | Neither comes before the purge runs in production                                                      |

"Waits" means S2's settling writers are **in production**, not merged. S5's note waits for R3a, R3b and R8 in turn.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs3`.
- **Waits for:** F0's shapes; S1's `bringUpToDate` (its A8); S2, for the rows above.
- **Next:** S5's note, once R3b and R8 are in production. S4's PR 11 adds its own delete to R7's scheduled run.
- _Roadmap alignment (2026-12-29): finishes [`V1-24`](../plan.md)'s corrections and [`PRIV-3`](./priv-3-guarded-deletion.md)'s PR 4; reuses [`PURGE-1`](../plan.md#purge-1)'s scheduler; `ID-1`'s six items are answered in the log._

## What `main` has today

Read at `c8ad6fad1`.

- **One un-hide, one hide core.** `UNHIDE`, `hideRows` and `restoreOne` are in `packages/db/src/writers/hide.ts`. The restore's swap hides the other weigh-in with **an UPDATE of its own**, so a login added to `hideRows` alone would miss it.
- **The window is checked in two places.** `rowDayOpen` inside the writers for program rows and extras (`log-row.ts`, `amend-row.ts`, `extras.ts`); `declared-day.ts` and `clear-day-actions.ts`, above the writers, for the rest. So lifting one constant in an action would not open an old day.
- **A Change or an un-tick is refused once the program has moved on** (`not_scheduled`, `program_changed`), whatever the day.
- **Nothing hides a session,** so a cleared day leaves a live workout with no live set. `logRow` looks for a live one only, and the unique index covers live ones only. If one were hidden, the next ✓ would make a second.
- **The held numbers of an un-ticked set are read through a live session** (`heldEntriesOnDay`).
- **Nothing erases one account.** Only a group's or an athlete's erasure exists. `MEMBER-1`'s PR 5 is to erase a former member's row, and isn't built.
- **An un-tick or a clear takes the entries' locks and no session lock.** Nothing needs one yet.
- **Clear this day hides everything,** weigh-ins included, today only. Its dialog's counts (`clear-summary.ts`) and the notice say so. R5 defines "training" once, and the clear, its counts and its words all use it: every set and every activity. Weigh-ins stay, and so do old check-ins that aren't training, which `main` counts as "other" and no G2 screen shows.
- **`bodyweightSlot` finds only the default weigh-in slot.** Restoring one from another slot finds no holder, and is caught by the index with no choice offered.
- **A ✓ on an un-ticked set hides the old numbers** (`entry_sets`) under a live record, where nothing ever erases them.
- **Links into the log tables are few:** quantities to sets and sets to entries (cascade); entries to sessions and supersets, and supersets to sessions (no action).
- **No job runs on a schedule in the app.** `PURGE-1` PR 1 is planned and not built; there is no `vercel.json`.
- **`db:concurrency` has no case** for a delete, clear, restore or swap.

## The PRs

| #   | PR                                   | Holds                                                                                                                                                                                                                                                                    | Waits for                                                                               |
| --- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| R1  | Migration: late mark and who deleted | `entries` and `sessions` gain `added_late` and `deleted_by`; the check that a live row carries no `deleted_by`, `NOT VALID`. Its inventory rows; both links in the erasure graph, and in `MEMBER-1`'s `MEMBER_EDGES` as links an erasure clears. **No writer uses them** | The queue; CD5's run (decision 6)                                                       |
| R2  | One rule for "30 days"               | `packages/shared/src/records-kept.ts` and its SQL twin, held to one table of cases; `expired` in the restore's answers, **not reachable from any screen yet**                                                                                                            | F0's shapes                                                                             |
| R3a | A deleted session can come back      | Every ✓, re-tick and restore finds a deleted session and brings it back; the locks below; the membership check; `UNHIDE` clears `deleted_by`; held numbers read through either. **Nothing hides a session yet**                                                          | R1 applied; S1's A5, A6 and its membership check                                        |
| R3b | The last record takes its session    | Every hide does it; race cases                                                                                                                                                                                                                                           | R3a in production longer than an old page or deployment can still write                 |
| R4  | Changes at any age                   | Change on a program row past seven days, a weigh-in, an activity, an extra and an unplanned set; `dayFinal`                                                                                                                                                              | R3b; H3a's `openOldDay`; H5, H6; S2 in production                                       |
| R5  | Deletes and restores at any age      | `hideEntriesSchema` and `restoreHiddenSchema` for every kind; Clear this day on an older day, training only; each weigh-in slot; the swap (`keepInsteadOf`) removed; `started`, and the pick after a restore, on an older day                                            | R4                                                                                      |
| R6  | The purge, and its dry run           | `packages/db/src/purge/`; the operator's command; the pin on links; S1's scanner reads `src/purge/**`; **the purge's own switch, off**                                                                                                                                   | R2, R3b; [its authority](#the-purges-authority), agreed                                 |
| R7  | The scheduled run                    | The route, guard and Sentry check-in. While the switch is off it can only do a dry run. No cron entry, unless another delete already needs the run                                                                                                                       | R6; `PURGE-1` PR 1 if it is on `main`                                                   |
| R8a | The notice                           | Dated words for the 30 days, the first clean-up and who deleted; adults told                                                                                                                                                                                             | The date is agreed                                                                      |
| R8  | **The switch**                       | The purge's switch on; the cron entry, if not already there; older days open for changes and restores, and H9's screens show; the dated text. The text gets a UX pass                                                                                                    | R4 to R7 and H9 in production; R8a at least 7 days old; the dry run                     |
| R9  | Who deleted it                       | Every hide **stores** it. Clearing it shipped in R3a                                                                                                                                                                                                                     | R8's first good run; `MEMBER-1`'s PR 5, which erases a former member's row (decision 6) |
| R10 | Migration: the check is validated    | `VALIDATE` for R1's checks and its two links                                                                                                                                                                                                                             | R1 applied; its queue turn; CD5's run                                                   |

R4, R5 and H9 are merged dark. **One constant opens them all at R8:** the old-day writers for anything older than seven days or of another kind, the 30-day restore, and H9's screens. H3a's seven days don't read it, and neither does a ✓. The purge has its own. **Three migrations in all:** R1, R10 and H8b.

**R1 is not harmless to deploy.** The app names every column when it inserts, so between R1's deploy and its migration every ✓, weigh-in and practice would fail. R1 follows `0033`'s header: one `LOCK TABLE "sessions", "entries"` first, in the order `logRow` writes them, a 2-second `lock_timeout`, merged outside logging hours behind the manual promotion gate, and a line in the runbook's list. The two `deleted_by` links are `NOT VALID` until R10, and also lock `household_members`, so a membership change in progress can make R1 time out and be run again. Each link has a partial index over the few rows that hold one, with its written Squawk reason. Both links go in the erasure graph's list (`NON_ABORTING_EDGES`) with a preflight count of any that name another group's member, as `moved_by` has. **It adds no index for the purge.** R6 measures the daily search, and R10 adds one only if it needs it.

## The hard parts

### Opening an old day

**Each kind has two writers, and one never turns into the other.** Today's writer serves today and yesterday, is on S1's exempt list, and refuses older days. The old-day writer is guarded and calls `bringUpToDate`. The action reads the athlete's day and picks one. Each reads the day again after its lock, and R3a adds that to today's writers. If today's writer finds that midnight has passed, the action runs the old-day writer in a new transaction. If the old-day writer finds its day is today or yesterday, it stops before `bringUpToDate`, and the action runs today's. A ✓, an extra, an unplanned set and an activity have no old-day writer, so past midnight they answer `closed_day`. A ✓ is never quietly stored as a forgotten set. Nothing strengthens a lock it already holds.

The old-day writer starts in one helper, `openOldDay`, built by H3a with captures only:

1. it checks the caller, the target and a repeat, and counts what is owed. **Above S1's limit it works off batches here, before any lock of its own.** A batch started later would wait for its own caller;
2. then one transaction: the caller's membership, `FOR SHARE`, by S1's function in the scope module;
3. the athlete, `FOR NO KEY UPDATE`, and the athlete's day read after the lock with `clock_timestamp()`. The window is judged on that day;
4. `bringUpToDate` for what is left, or `retry`;
5. the record, its session and the write.

- **If `bringUpToDate` throws, nothing is written.** Today's and yesterday's writes don't call it (ST18).
- **A correction is checked against the record as it was logged:** its own item, measure and snapshot. It never asks whether the workout is still scheduled. A removed prescription changes nothing.
- **`dayFinal: true` rides on every success on a settled day,** and is absent otherwise. No write is refused for the day's age.
- **A corrected number is still asked about once** when it is far above the athlete's own, as on today's page. A correction never fills in a load.

### A session goes and comes back with its sets

**The rule: at most one session, live or deleted, for one occurrence.**

- **One lookup, three keys, live or deleted:** the athlete, day and workout for a program row; the session's own id for unplanned work; the entry's `session_id` for a restore. When S6 lets one workout sit on a day twice, it widens this function and nothing else.
- **The last live record takes its session with it,** by a delete, an un-tick or a clear.
- **The first one back brings it back,** by a restore, a re-tick, a new ✓, a forgotten set or an unplanned set.
- **After the last un-tick, a reload still shows the held numbers.** The read accepts a deleted session, so the box and an empty ✓ agree.

**Two deploys, because the app before R3a would make a twin.** Its ✓ meets a hidden session, sees no conflict and inserts a second. So R3a teaches every writer to find one, and R3b starts hiding them once no older writer is left. The runbook gains two lines: no rollback past R3a once R3b has run, and none past R3a once R9 has.

**A day that offers two versions of one workout** (Delta 3, item 8; PG25). The session also holds which version was picked, from S6's I2 on. A ✓, a re-tick or a forgotten set says which version it is for. A restore doesn't, so it does two more things, by the rule in [S6's plan](./beta1-g2-s6-programs.md#one-workout-twice-on-a-day):

- **While the picked version has a live set, a set it doesn't hold isn't put back:** that item answers `started`. In a Restore all, the others still come back.
- **With no live set, the pick from before comes back with the sets,** in the same transaction. Only if another set of that session was deleted since do the returning sets decide it.

I2 builds both in `hide.ts`, for today's Undo and Restore all, because no pick exists before it, and adds `started` to a re-tick's answers. R5's restores call the same function. **Whichever of I2 and R5 ships second adds the older day's cases.** An item left deleted by `started` loses the clear's reason, as one left by `slot_taken` does on `main` (`dropReasonOfItemsLeftHidden`), or the "Day cleared" line would keep offering a restore that can only refuse.

**The locks: one athlete, one queue.** One person un-ticks the last set while another ticks the next. Without a lock, a live set could end up in a deleted session, out of every read. So:

- **The mode goes by the action, and the step that takes the lock is told which.** It is never taken twice.
  - `FOR NO KEY UPDATE`: un-tick, delete, clear, a blank weigh-in or practice, a removed extra, restore, restore all, the purge, erasing a former member, and every old-day writer.
  - `FOR SHARE`, as now: a ✓, a re-tick, a Change, a new weigh-in, practice, extra, unplanned set or activity, on today or yesterday.
- **So two phones logging still don't wait for each other,** and an un-tick waits for the ✓s in flight.
- **A ✓ may bring back a session or its own un-ticked entry under `FOR SHARE`.** That is safe because no one can be hiding meanwhile. It uses one guarded `UPDATE … WHERE deleted_at IS NOT NULL`, and a second finds it live.
- **Order: membership, athlete, then anything else.** No writer takes a session lock.
- **`40P01`, a deadlock, answers `retry`** in the shared transaction wrapper, as a backstop.
- **Two erasures take them the other way.** A group's erasure, on `main`, locks its athletes and then its memberships. `DEL-1`'s check before it erases one athlete locks the athlete, the household, then the membership of the admin who asked. If someone in that group deletes or restores a record at that moment, each can wait for the other. _Read from the code and the plans, not run._ Nothing is lost: Postgres stops one, and either the tap answers `retry` or the erasure rolls back and is run again. **That backstop is accepted,** because taking the membership first there would clash with a removal, which locks the household first. R3a adds the race case for a group's erasure; whichever of R3a and `DEL-1`'s PR merges second adds the other.

**Every hide and un-hide reads the membership again, on any day,** as the amendment asks. The helper that returns the columns to set takes that check's result as an argument, so a writer that skips it doesn't compile, and so does `UNHIDE`. The purge is the one named caller with no membership.

**`db:concurrency` gains the cases** the suite lacks: un-tick the last set against one ✓, and against two; two un-ticks of the last two sets; clear against a ✓; restore against a clear; two restores of one day; a restore against a new weigh-in; two corrections of one old day; a delete against its own membership ending. After each, every record exists once, every live set has a live session, and every session with records has a live one or is deleted.

**A generated test does the same without the races:** any order of ✓, un-tick, delete, clear, restore, restore all and purge, checked after each step. It moves time by planting the delete's day, and fails if no sequence erased anything. The prototype's serious bugs were all in restoring over a changed day.

### What "30 days" means

A pure rule and its SQL twin, from the amendment: whole UTC days, the delete's day is day 0, `ok` on day 30, `expired` on day 31.

- **Purgeable is** `deleted_at` before the start of today (UTC) less 30 days. **`expired` is** the same comparison on the token's day. **Both use the database's clock, read after the athlete's lock,** and the restore's `UPDATE` tests the end again. One case table drives the SQL that production runs, with the clock as an argument and the session's time zone set to −11 and +14.
- **The order of answers for one record:** live again → `ok`; a newer token still inside its own 30 days → `changed`; then `expired`; then `started` (a day with two versions); then `slot_taken`. A newer token that has run out answers `expired`, or the answer would change when the purge ran. A cleared day past its end answers `expired`, whatever became of its records.
- _Reading, for the ADR's owner:_ the amendment says a record deleted again answers `changed`, with no end to it. This ends it at the newer token's 30 days, so the purge can't change an answer.
- **On a day page,** a record past its end and not yet erased says "Being erased", with no Put back.
- **A token whose record is already erased** answers `expired` from the token's day. Inside 30 days, a record that isn't there is `not_found`. Another group's id and a made-up one get the same answer at every age.
- **Older days restore only through `restoreHiddenSchema`,** which carries the token. `restoreExtra` carries none, so it stays on today's window.
- **On screen** the date is the last full local day before the end, which can be the 29th. No text says "30 days at most".

### The purge

One function, `purgeDeletedRecords`, called by the scheduled run and by the operator's command. For each athlete with something due, archived and hidden ones included, in a transaction of its own:

1. the athlete `FOR NO KEY UPDATE`;
2. **workouts emptied earlier.** A live session that has records and no live one is hidden, dated by its newest record's delete, with nobody recorded. `main` leaves these behind today, and nothing else would ever erase them;
3. entries that are **still** deleted and past their end. Sets and quantities cascade;
4. old numbers under a live record: deleted `entry_sets` past their own end, and their quantities;
5. supersets with no entry left, whatever their session;
6. deleted sessions with no entry left.

- **It is off until R8.** The switch is a constant inside this function, so the route and the command can both only count. A test calls each with the switch off and finds nothing erased.
- **It holds one athlete at a time, for a bounded number of records,** and comes back for the rest. Meanwhile that athlete's ✓ answers `retry`, so the run is set for the early morning in the US.
- **Finding and erasing are two steps.** The `DELETE` takes the ids found and tests again, on the row itself, that each is deleted and past its end. `db:verify` restores one in between, so removing the second test goes red.
- **Twice, or half-way and again, gives the same result** (LG5). Each athlete commits alone. The next run starts from what is still due. Two runs at once are safe: the second waits, or skips the athlete.
- **A run has a time limit.** It takes the oldest deletes first, and **reports success only when nothing due is left,** a skipped athlete included.
- **It takes a time limit and nothing else.** No date, group or athlete can be passed, and a test pins the signature. What is due comes from the database, `PURGE-1`'s rule for a job that deletes.
- **Counts appear only in the operator's terminal.** The scheduled run sends a status and one fixed error category, as `PURGE-1` § D4 decided: with a handful of groups, a count is close to a name.
- **The operator's command** is a registered standing correction: a dry run by default, through the erasure's own check of the production target, and `--apply` takes the dry run's total and refuses if it has changed.
- **A pin on links.** A test lists every link into `entries`, `entry_sets`, `supersets` and `sessions`, and fails on a new one until this function says what happens to it. S5's notes and S6's replacements both add one.
- **A restored backup** brings purged records back, for one group (`OPS-3`) or the whole database. The next run erases them again. The procedure says that a record put back after the backup was taken shows as deleted again, so the operator checks before running it by hand.

**What it never touches.** Only logged records are erased. R6 adds one table of every table with a `deleted_at`, each purged or not and why: athletes, groups, memberships, programs, workouts, exercises, assignments, targets and readiness are not. That finishes `PRIV-3` PR 4 for logged records only, and the rest is a tech-debt row.

#### The purge's authority

It crosses groups with nobody signed in. The spec gave S2 the scheduler's scope, and Delta 2 removed S2's job. So S3 takes both:

- **It is a named job, not a scoped read.** It has an entry with its reason in the list of unscoped functions, and an import pin: only the route and the command may call it.
- **It doesn't call `bringUpToDate`,** a named exemption with its own proof (decision 5). It erases only records already deleted, and the one live thing it hides is a workout with no live record. A verdict reads only live sets, so nothing it does can change one. A `db:verify` case judges the same days before and after, **with an emptied live workout on a day due and not yet settled, a day whose date has come, whose verdict isn't stored and whose every record is purged,** and one on an open day. Then a job with nobody signed in never copies a target or settles a day, which keeps "no nightly job" true. The spec allows it (Delta 3, item 10), and ST17 holds it to that proof.
- **What it may write is a list in the code:** hide an emptied workout; delete entries, sets, quantities, supersets and sessions, and from S5 a deleted session's notes and removed-note marks with it.
- S1's scanner reads `src/purge/**` too, either way.

**A deleted note cannot be written again by a late copy of its save,** which the amendment leaves to this plan. S5's save names the version it saw, so a late change to a removed note answers `stale`. A note on a deleted session answers `not_started`, and on a purged one `not_found`. **A first save is covered too** (the spec's Delta 4, item 5): removing a note keeps the id of the save that made it as a mark, so a first save whose answer was lost, sent again after someone removed the note, answers `stale` and is never written again. The mark goes with its session, so the purge erases it with the session.

### Who runs it, and who hears when it fails

**S3 builds the first scheduled run if `PURGE-1` PR 1 isn't on `main`.** The spec's owner agreed (decision 6), and the schedule starts with the first job that needs it. R7 builds `PURGE-1`'s guard (§ D3), check-in (§ D4) and rules for a job that deletes (§ D5) as written there, and `PURGE-1` PR 1 then adds its own route. If `PURGE-1` lands first, R7 adds only a route. **Two other deletes wait for this run in production:** S2's audit rows, which need theirs before the first is 90 days old, and S4's export requests, which aren't stored until theirs is in it.

- **One run a day,** not at 00:00 UTC, when the day turns. So a record goes one day, at most two, after its 30 days when runs succeed. The notice says "within a couple of days", not a number of hours.
- **"Opens an issue" (LG5) is an issue in Sentry,** which emails the operator. It is not a GitHub issue: this repo is public, and "the erasing of deleted records has failed" is not for it. A missed run, a failed run and a run that times out each open one. The allowed lateness is a named constant sent with the check-in, and a test holds that the schedule plus it is at most 36 hours. _Unverified:_ that Sentry accepts 12 hours. R7 checks first.
- **The route is the first that changes data on a `GET`.** It is safe because it trusts only a bearer header, which another site can't send, reads no cookie, and ignores the query, body and other headers. R7 tests each, adds the exception and `CRON_SECRET` to SECURITY.md, and says why it has no rate limit.
- **R7 owes the inventory** what `PURGE-1` § D6 lists: the route, Sentry's check-in and Vercel's record of each run, worded for a job that deletes.

### The switch

In this order, and each is checked before the next:

1. **S2 settles days in production,** and R1 to R7 are deployed longer than an old page or deployment can still write.
2. **R8a changes the notice, and each adult is told,** by the notice's dated "What changed" and by email from the operator. The date is recorded in the runbook, with no address. **At least seven days pass,** so anyone can ask for a full copy first.
3. **The dry run in production** counts, by table, what the first run will erase: records hidden before this shipped, and emptied workouts and supersets. The maintainer says yes to the count.
4. **R8 merges:** the purge's switch, the cron entry if another delete hasn't added it, the 30-day restore and its text. One PR, so there is no day on which the app offers 30 days and nothing ends them. It also removes the notice's older sentences.
5. **The first run succeeds,** and a second finds nothing. One missed run is drilled now, when the real monitor exists, and its date recorded.
6. **R9 merges,** once `MEMBER-1`'s PR 5 is in production: who deleted a record is stored from here on.

**To go back:** turn the purge's switch off, and it erases nothing more. Remove the cron entry only if no other delete uses the run. Older days and the restore window stay open, so nobody loses a promise. What was erased stays erased.

### Who deleted it

- **`deleted_by` is a link to the person's row in the group** (`household_members`), as `workout_moves.moved_by` is, and not a copy of the sign-in's id. It gives the role and the joined day directly, and "no longer in the group" is that row's ended state. **Someone who left and joined again is shown as the group lists them now:** the owners' read looks for a live membership of the same account in this group, inside its own query, and never returns the account. It may be empty, clears itself if that row is erased (`ON DELETE SET NULL`), and has a small index covering only rows that hold one. ADR 0008's Amendment 4, point 3, records it (decision 3 below).
- **Written by the statement that hides,** in all of these: delete, un-tick, clear, a blank weigh-in or practice, a deleted extra, and the session with its last record. One helper returns the columns to set, and `no-bare-unhide.test.ts` gains its twin: no other place may set `deleted_at` on an entry or a session, except the purge's step 2.
- **A repeat keeps the first name and the first 30 days.** Every un-hide clears it, through `UNHIDE`, **from R3a on.** If storing and clearing shipped together, the app one deploy back would un-hide without clearing, and the check would refuse the ✓.
- **An operator's correction stores none,** and shows as "Not recorded". So does a record the older app hides during R9's deploy.
- **Erasing the person's row in the group clears it,** through the link, and R1 proves that in `db:verify`. The row goes with the group, or by `MEMBER-1`'s PR 5: for an adult who has left and asks, and before a sign-in account is deleted, without a separate request _(maintainer, 2026-12-29)_. **R9 waits for that PR in production,** not for `DEL-1`, so no login is stored that its owner can't have cleared. A record whose link was cleared reads "Not recorded". Its order is this plan's: the membership, then the affected athletes `FOR NO KEY UPDATE` in id order, then the erase, so it can't deadlock with a purge or a ✓. It takes no lock on the household. **Whichever of that PR and R1 merges second adds the two links to `MEMBER_EDGES`,** and whichever of it and R3a merges second adds its race against an un-tick. The membership check is `FOR SHARE`, so a delete in flight finishes first. The erasure then counts one more record than its dry run did, refuses, and is run again from a new dry run. Its proof plants one on the erased row, which clears, and one on the same person's row in another group, which stays, and it runs again after a restored backup.
- **Nothing else reads it.** One module selects the column, and a test lists who may import it: the owners' list (H10) and the full copy. Another test refuses a bare `select()` or `returning()` on either table. Every new write and read runs under `quietDbErrors`, and a forced failure shows no id in the error.

## Data, export, erasure and privacy

| Data                        | Who sees it                                       | Kept                                                                                             | Leaves in                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Late mark                   | The group                                         | As the record                                                                                    | The full copy                                                                                                                                                                |
| Who deleted it              | Owners, as a role and joined day, never the login | Until put back, or erased with the record; cleared when that person's row in the group is erased | An owner's full copy; that adult's own, under any membership they have had in the group, with day and kind and no athlete. Neither covers another athlete who is 18 or older |
| A deleted record, unchanged | The group on its day; owners in the list          | **30 days, then erased at the next run**, not "until the group is deleted"                       | The full copy on request until then. Never the in-app export                                                                                                                 |

- **The inventory rows ride with R1** (late mark, who deleted), **R8** (how long a deleted record is kept) **and R9** (which removes "the app does not record who did" wherever the notice says it). The owner of `docs/privacy/` agrees to each.
- **The full-copy procedure** in the runbook gains the columns in R1's PR and the role rule in R9's.
- **A backup keeps an erased record for up to 7 days,** as the notice says of every deletion.

**Words proposed for the notice,** for its owner and the maintainer. **R8a publishes all three, so adults hear about "who deleted it" before any of it is stored,** as the amendment asks. Each says "on or after", since a date can slip:

> **On or after [date],** when you delete something that was logged, its numbers leave the app and the download at once. The day still shows that something was deleted there. Anyone in your group can put it back for 30 days. After that we erase it, usually within a couple of days. A database backup can hold it for up to 7 more days.
>
> **On or after [R9's date],** we also keep which sign-in deleted it, until it is put back or erased, or until we erase what we keep about your membership after you leave the group. Admins have a list of what is waiting to be erased, with that person's role and the day they joined, never an email address. Someone using a signed-in phone counts as that sign-in.
>
> **What changed:** until now a deleted record stayed in our database until the athlete or the group was deleted. In the first clean-up, on or after [date], we erase the ones deleted more than 30 days before it. Newer ones can be put back until their 30 days end, a cleared weigh-in or practice included.

- **Putting back works from the day the erasing starts,** because H9 is already in production and R8 shows it. **For an archived athlete it needs H10's list,** so until H10 ships the first paragraph adds "An archived athlete has to be restored first." If R9 is still waiting when H10 ships, the list has no "who", and H10 moves the sentence about the list into the first paragraph.
- **An emailed full copy** can hold an erased record for longer than 7 days, in the operator's mailbox as well as the reader's. R8a adds sent copies to the weekly mailbox clean-up, and the notice says a copy someone asked for is theirs to keep or delete.
- **The sentence that workout names and notes stay until the athlete or group is deleted** goes with R8.

## Tests

| Criterion  | Where it is proved                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LG3        | `db:verify`, for each kind: changed and deleted at 2, 8 and 400 days back; the day, id and snapshot are the same; the program edited, taken off and its workout removed in between                                                                                                                                                                                                                              |
| LG4        | The case table; `db:verify` with the delete's time planted 30 and 31 days back, before and after the purge, and with a second delete in between; `slot_taken` for a set, a practice while its index stands, and each weigh-in slot                                                                                                                                                                              |
| PG25       | With S6's I2, on an older day: a finished day cleared and restored has the same outcome, with a set only the other version holds logged and un-ticked in between too, with one version a set shorter than the other, and an unfinished day whose sets finish the other version; `started` for a set the picked version doesn't hold, by itself and inside a Restore all, and the cleared line doesn't come back |
| LG5        | The purge twice; stopped after the first athlete and run again; a run with work left reports failure; two at once; an archived athlete's record and a hidden one's are erased too; the lateness test, and the drill in the switch                                                                                                                                                                               |
| LG7        | Each way of hiding stores who, listed from one const so a new way fails; a repeat by a second person; every un-hide clears it; an ended owner row beside a live member row; someone removed and joined again shows as listed now                                                                                                                                                                                |
| LT7        | The session half: by a delete, an un-tick and a clear, back by a restore and by a new ✓, and erased. A workout emptied before R3b is erased too. The note half is S5's                                                                                                                                                                                                                                          |
| ST8        | In R5: a day **whose date has come and has no stored verdict** is read, then changed, deleted and restored. The result is the same, and removing `bringUpToDate` turns it red. R6 adds the purge, or R8 if S2 is later. **H3a proves the helper first** (part 2); R4 and R5 extend each case to their kinds                                                                                                     |
| ST11, ST17 | The settle race on two connections; every R writer on S1's guard; today's writer refuses an older day; one held past midnight goes to the old-day writer, for a zone override too                                                                                                                                                                                                                               |
| ST18       | Change, un-tick, delete, restore and clear, today and yesterday, while `bringUpToDate` throws                                                                                                                                                                                                                                                                                                                   |
| ST22       | A correction for an athlete 400 days behind finishes, and another athlete's ✓ doesn't wait                                                                                                                                                                                                                                                                                                                      |
| GR1        | On each action and at each token age, another group's id answers exactly as a random one                                                                                                                                                                                                                                                                                                                        |
| Archived   | Part of GR4's matrix, as each role, called directly: a restore of one record or a cleared day is `ok`; a delete, clear, un-tick, forgotten set, unplanned set, activity and any change to an older day are each refused. Changing a weigh-in's or practice's number today or yesterday stays, as on `main`. A restore that meets a live record answers `slot_taken` and hides nothing                           |
| GR4, GR10  | A membership ended between the request and the write, for today's un-tick, delete and restore as well as an old day's; a planted `deleted_by` after each erasure                                                                                                                                                                                                                                                |
| CD5        | The last deploy's writers **and proofs** against R1 and R10. Also the last deploy's ✓, re-tick and restore against what the new one leaves: a hidden session, and a hidden record with `deleted_by`                                                                                                                                                                                                             |

**[CD5's run](./beta1-g2-cd5-last-deploy-run.md)** runs the last deploy's proofs on R1 and R10 in CI. R1's file names its two `deleted_by` links, each with what the old erasure does when it meets one. The proof that pins them `NOT VALID` uses `assertNotYetValidated`, and R10's file names it. The rows only the new deploy writes stay this plan's own tests.

**Mutations, each of which must go red:** the second test in the purge's `DELETE`; the end of day 30, in the purge and in the restore; `AT TIME ZONE 'UTC'`; the purge's switch; the athlete's lock on a hide; the lookup of a deleted session; `bringUpToDate` in `openOldDay`; the membership check in today's hide; `deleted_by` in the session's hide; the clear in `UNHIDE`; the archived check, on a delete and on a change; one planted link the purge doesn't know.

## Out of scope

- History, forgotten sets, activities, and every screen: part 2.
- A history of corrections. The amendment accepts that a correction leaves no trace.
- Erasing on request before 30 days. That stays the runbook's.
- Purging anything that isn't a logged record.

## Decisions and open questions

**Settled** _(maintainer, 2026-12-29)_**:**

1. **Any adult may put back an archived athlete's record,** as the amendment says of every restore. A restore there never replaces a newer weigh-in: it answers `slot_taken`. The owners' list offers it, and only the list shows the button. The writer opens a restore, of one record or a cleared day, and still refuses the rest. **What it means:** a record put back can't be deleted again until an admin restores the athlete, so any adult can undo an admin's delete there and the record is kept.
2. **Clear this day reaches older days, and removes training only,** with the word `clear` typed, as the approved prototype has it. A weigh-in has a Delete of its own. Today's Clear changes from "everything" to "training" with it, at R8.
3. **`deleted_by` is a link to the person's row in the group.** It avoids a second copy of a sign-in's id on every deleted record.

**Settled by the spec** _(Delta 3, items 6 and 10)_**:**

4. **Forgotten sets ship before S2.** A wrong one can be fixed or un-ticked in the same seven days. Only what reaches a day older than that waits for S2.
5. **The purge skips `bringUpToDate`,** with a proof that the same days are judged alike before and after it.
6. **Who builds what.** S3 builds the first scheduled run, unless `PURGE-1` PR 1 lands first. `MEMBER-1`'s PR 5, not `DEL-1`, erases a former member's row, and R9 waits for it, with LG7's "who". CD5's run is a CI PR of its own. **R1 waits for that one, so everything here but H1 and H2 does too, the switch (R8) included.**

**Open, for the ADR's owner:** the _Reading_ in § What "30 days" means.

## Review-response log

**Lenses:** `db-safety-reviewer`, `privacy-reviewer`, `correctness-reviewer`. Part 2 has `security-reviewer`, `privacy-reviewer`, `correctness-reviewer` and the UX pass. Security also read this part's purge and restore. One external read (Codex) covers both.

### Panel, round 1 (2026-12-29, at `8a1ffa36e`)

> Panel cost: db-safety 268k · 12m, privacy 186k · 7m, correctness 277k · 13m, security 227k · 9m.
> Models: high-stakes stored data, access and erasure · db-safety: fable, privacy: fable, correctness: fable, security: fable.

| #      | Finding (short)                                                                               | Verdict             | Resolution                                                                                  |
| ------ | --------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------- |
| A1, P0 | Hiding a session in the deploy that learns to find one makes twins (db, correctness, Codex)   | **accepted**        | R3a, then R3b. Codex's wider unique index is not needed once no older writer is left        |
| A2, P0 | Storing and clearing who deleted in one deploy makes the older app's ✓ fail (db, correctness) | **accepted**        | The clear ships in R3a                                                                      |
| A3, P0 | Workouts emptied before this ships are never erased (all but security)                        | **accepted**        | The purge's step 2; the dry run counts them                                                 |
| A4, P0 | The purge can run before the switch (Codex, security, correctness)                            | **accepted**        | A switch inside the function                                                                |
| A5     | Lock upgrades and the swap's order can deadlock (db, correctness, Codex)                      | **accepted**        | db-safety's simpler scheme: the athlete's lock for every hide and un-hide; no session locks |
| A6     | Batches after the athlete's lock wait for themselves; midnight (correctness, Codex)           | **accepted**        | Two writers for each kind; batches first; the day read after the lock                       |
| A7     | Held numbers vanish after the last un-tick and a reload (Codex)                               | **accepted**        | R3a widens the read                                                                         |
| A8     | Membership is read again only for old days (security, db)                                     | **accepted**        | Every hide and un-hide, `FOR SHARE`, before the athlete                                     |
| A9     | The purge has no stated authority (security)                                                  | **accepted**        | Its own section; the spec's owner agreed                                                    |
| A10    | No procedure erases one account (privacy)                                                     | **accepted**        | R9 waits for it                                                                             |
| A11    | What `deleted_by` holds; the clear's locks (privacy, db)                                      | **accepted**        | A link to the membership; athletes first, in id order                                       |
| A12    | The notice's PR is missing, and its words are untrue in five cases (privacy)                  | **accepted**        | R8a, and dated words                                                                        |
| A13    | Counts would reach Sentry; R7 owes the inventory (privacy)                                    | **accepted**        | Counts in the terminal only                                                                 |
| A14    | R1's and the index drop's deploy window (db)                                                  | **accepted**        | R1 follows `0033`; no purge index                                                           |
| A15    | Three holes in the order of answers (correctness)                                             | **accepted**        | § What "30 days" means                                                                      |
| A16    | Five proofs that could not fail (correctness)                                                 | **accepted**        | § Tests, rewritten                                                                          |
| A17    | The scanner misses `src/purge` (Codex)                                                        | **accepted**        | Added to its folders                                                                        |
| A18    | Who may restore an archived athlete's record (security)                                       | **accepted**        | Any adult; decision 1                                                                       |
| A19    | CD5 has no harness (correctness)                                                              | **accepted**        | R1 waits for it; a CI PR of its own                                                         |
| A20    | Who deleted should be shown as "Admins can see whose sign-in" before R9 (privacy)             | **accepted**, at P2 | Part 2's delete sheet says it from R9 on                                                    |

### Re-check of the fixes (2026-12-29, at `f76f69fe1`)

> Panel cost: db-safety 117k · 5m, correctness 133k · 5m, privacy 106k · 3m, security 98k · 2m, ux 83k · 1m.
> Models: as round 1, at medium effort.

Every P0 is closed, and the outside reader confirmed its own four at `8964d8753`. What was still open or new, for both parts:

| #   | Finding (short)                                                                                                                          | Verdict             | Resolution                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------- |
| C1  | Part 2 kept its old "Deleted records" section under the new one (all five)                                                               | **accepted**        | Removed                                                                 |
| C2  | An un-ticked older set has no way back that keeps its number and its on-time mark (ux, correctness)                                      | **accepted**        | H3a has a re-tick, with its words and tests                             |
| C3  | `openOldDay` ships in H3a, and its proofs came after S2 (correctness)                                                                    | **accepted**        | They move to H3a                                                        |
| C4  | A restore on an archived athlete could still hide a live weigh-in, and nothing proves the rest is shut (security)                        | **accepted**        | The swap goes; a matrix of tests; the question says what it means       |
| C5  | The dated notice words come before the screens they describe (privacy)                                                                   | **accepted**        | H9 ships dark before R8; "on or after"; the list's sentence moves to R9 |
| C6  | H6 adds Remove to practice while the notice says there is no Delete button (privacy)                                                     | **accepted**        | H6 changes that sentence                                                |
| C7  | R1's links, their locks and the erasure graph; H8b's header; the lock list (db)                                                          | **accepted**, at P2 | In each place                                                           |
| C8  | Gaps in "Waits for", the midnight hand-off, and smaller wording (correctness, ux, security)                                              | **accepted**, at P2 | In each place                                                           |
| C9  | From the second re-check: "who deleted" was announced only as it began to be stored (privacy)                                            | **accepted**        | R8a publishes all three paragraphs                                      |
| C10 | From the re-check of the answers: the cron entry came and went with S3's purge, though S2's and S4's deletes share the run (correctness) | **accepted**        | R7, R8 and "To go back"                                                 |
| C11 | From the same: the lock order and proof handed to `MEMBER-1`'s PR 5, and practice against the export's shared rule (correctness)         | **accepted**, at P2 | § Who deleted it; part 2, § The export                                  |

### Brought up to date (2026-12-29)

The spec's Delta 3, ADR 0008's Amendment 4 and the maintainer's answers on `MEMBER-1`'s PR 5 came after the panel. No PR was added or removed. What changed, in both parts:

| From                         | What changed                                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Delta 3, item 2              | A completed practice keeps its minutes: part 2, § Old days                                                                                                                     |
| Delta 3, item 4              | S4's question about an unlikely number covers part 2's forms                                                                                                                   |
| Delta 3, item 8              | The pick after a restore, and `started`: R5, § A session goes and comes back, the order of answers. A forgotten set or a re-tick chooses the version: part 2, § Forgotten sets |
| Delta 3, item 9; Amendment 4 | Clear this day leaves old check-ins that aren't training; someone who joined again is shown as listed now; a restore for an archived athlete never replaces a weigh-in         |
| Delta 3, items 6, 7 and 10   | The size, the first scheduled run and the purge's exemption are settled in the spec                                                                                            |
| `MEMBER-1`'s PR 5            | What R9 waits for, its lock order, `MEMBER_EDGES`, and the notice's words                                                                                                      |
| Read beside `DEL-1`'s plan   | Two erasures lock in the opposite order; `retry` is the backstop, with a race case for each                                                                                    |

### `ID-1`'s six keep-open items

| #   | Item                                | Answer                                                                                                                                                                                   |
| --- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login            | Holds. `deleted_by` names a member on a record, not on an athlete                                                                                                                        |
| 2   | Access goes through the scope       | Holds for every request. **Two jobs cross groups with nobody signed in:** the purge and the erasing of a former member. Each is a named exception with its reason                        |
| 3   | One group per person is not assumed | Holds. "No longer in the group" is asked of this group's memberships                                                                                                                     |
| 4   | Nothing pins an athlete to a group  | Holds, with one thing to hand on: `deleted_by` links to a member of one group, so moving an athlete must clear it, and R1 adds that to `ID-1`'s row. No index or cursor holds a group id |
| 5   | No rule by age                      | Holds here. The full copy's 18-or-older rule is the spec's, and the operator applies it by hand                                                                                          |
| 6   | Roles stay one shared list          | Holds. Owner-only is the existing role check                                                                                                                                             |
