# Beta 1, gate 2, S3 part 1: anything logged can be fixed or deleted, and a deleted record is erased after 30 days

> **Status: draft, for the panel.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Deltas 1 and 2. The delete rules: [ADR 0008, Amendment 3](../decisions/0008-deletion.md#amendment-3-2026-12-24-corrections-and-deletes-at-any-age).
> Part 2, History and what can be added: [beta1-g2-s3b-history-and-old-days.md](./beta1-g2-s3b-history-and-old-days.md). No code ships with it.

## Goal

A set, a practice or a weigh-in can be put right, deleted or put back whatever its day. A deleted one can be put back for
30 days, and then the app erases it. An owner can see what is waiting to be erased and who deleted it.

**Why two plans.** S3 touches stored data, access and screens, which owe more reviewers than one plan may have. Part 1 is the
stored data and the writers. Part 2 is the reads, what can be added, and the screens.

**The size.** Ten PRs here and ten in part 2, the top of the spec's 15 to 20.

## What waits for S2's stored verdicts

S2 stores each settled day's streak result. Before that, changing an old day would change a result people were told is final. So:

| Part of S3                                                           | Waits for S2? | Why                                                                                                                                                                              |
| -------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The History page (H1, H2)                                            | No            | It only reads                                                                                                                                                                    |
| Training outside a program, activities, a second practice (H5 to H8) | No            | Today and yesterday only, which are never settled                                                                                                                                |
| The rules, session and purge code (R1 to R3, R6, R7)                 | No            | Nothing here reaches an older day, and the purge isn't switched on                                                                                                               |
| Forgotten sets (H3, H4)                                              | No            | They stop at seven days back, and no day settles before the eighth. They need S1's `bringUpToDate`. This departs from the spec's "After S2" row, so the spec's owner confirms it |
| Changing, deleting and restoring older days (R4, R5, H9)             | **Yes**       | They reach settled days. `dayFinal` is S2's fact                                                                                                                                 |
| Switching the purge on (R8)                                          | **Yes**       | It ships with the 30-day restore, which reaches settled days                                                                                                                     |
| Storing who deleted a record, and the owners' list (R9, H10)         | **Yes**       | Neither comes before the purge runs in production                                                                                                                                |

"Waits" means S2's settling writers are **in production**, not merged. S5's note waits for R3 and R8 in turn.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs3`.
- **Waits for:** F0's shapes; S1's `bringUpToDate` (its A8); S2, for the rows above.
- **Next:** S5's note, once R3 and R8 are in production. S4's PR 11 adds its own delete to R7's scheduled run.
- _Roadmap alignment (2026-12-29): finishes [`V1-24`](../plan.md)'s corrections and [`PRIV-3`](./priv-3-guarded-deletion.md)'s PR 4; reuses [`PURGE-1`](../plan.md#purge-1)'s scheduler; `ID-1`'s six items are answered in the log._

## What `main` has today

Read at `c8ad6fad1`.

- **One un-hide, one hide core.** `UNHIDE`, `hideRows` and `restoreOne` are in `packages/db/src/writers/hide.ts`. The restore's swap hides the other weigh-in with **an UPDATE of its own**, so a login added to `hideRows` alone would miss it.
- **No writer checks an age.** The window is checked above them: `rowDayOpen` for program rows and extras, `declared-day.ts` and `clear-day-actions.ts` for the rest.
- **A Change or an un-tick is refused once the program has moved on** (`not_scheduled`, `program_changed`), whatever the day.
- **Nothing hides a session.** `logRow` looks for a live one only, so if one were hidden, the next ✓ would make a second (`writers/day/log-row.ts`).
- **An un-tick or a clear takes the entries' locks and no session lock.** Nothing needs one yet.
- **Clear this day hides everything,** weigh-ins included, today only.
- **`bodyweightSlot` finds only the default weigh-in slot.** Restoring one from another slot finds no holder, and is caught by the index with no choice offered.
- **A ✓ on an un-ticked set hides the old numbers** (`entry_sets`) under a live record, where nothing ever erases them.
- **Links into the log tables are few:** quantities to sets and sets to entries (cascade); entries to sessions and supersets, and supersets to sessions (no action).
- **No job runs on a schedule in the app.** `PURGE-1` PR 1 is planned and not built; there is no `vercel.json`.
- **`db:concurrency` has no case** for a delete, clear, restore or swap.

## The PRs

| #   | PR                                          | Holds                                                                                                                                                                                                                                                        | Waits for                                            |
| --- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| R1  | Migration: late mark, login, purge index    | `entries` and `sessions` gain `added_late` and `deleted_by`; the check that a live row carries no login, `NOT VALID`; a partial index on `deleted_at` where it is set, on each. Its inventory rows and the account deletion's clear. **No writer uses them** | The queue                                            |
| R2  | One rule for "30 days"                      | `packages/shared/src/records-kept.ts` and its SQL twin, held to one table of cases; `expired` in the restore's answers, in the amendment's order, **not reachable from any screen yet**                                                                      | F0's shapes                                          |
| R3  | A session goes and comes back with its sets | Every hide, un-hide and ✓ keeps the session in step; the lock order below; race cases                                                                                                                                                                        | R1 applied                                           |
| R4  | Changes at any age                          | One opening step for an old day; Change on a program row, a weigh-in, a practice and an extra; `dayFinal`                                                                                                                                                    | R3; S2 in production                                 |
| R5  | Deletes and restores at any age             | `hideEntriesSchema` and `restoreHiddenSchema` for every kind; Clear this day on an older day, training only; each weigh-in slot                                                                                                                              | R4                                                   |
| R6  | The purge, and its dry run                  | `packages/db/src/purge/`; the operator's command, a dry run unless told otherwise; the pin on links                                                                                                                                                          | R2, R3                                               |
| R7  | The scheduled run                           | The route, guard and Sentry check-in. **No cron entry, so nothing calls it**                                                                                                                                                                                 | R6; `PURGE-1` PR 1 if it is on `main`                |
| R8  | **The switch**                              | The cron entry; restores open for 30 days; the dated text; the notice                                                                                                                                                                                        | R4 to R7 in production; the notice told; the dry run |
| R9  | Who deleted it                              | Every hide stores the login, every un-hide clears it                                                                                                                                                                                                         | R8's first good run; adults told                     |
| R10 | Migration: the check is validated           | `VALIDATE` for R1's checks                                                                                                                                                                                                                                   | R1 applied; its queue turn                           |

R4 and R5 are merged dark: their actions keep today's window until R8 lifts it, in one constant. **Three migrations in all:** R1, R10 and H8.

## The hard parts

### Opening an old day

Every write to a day before yesterday starts the same way, in one helper, `openOldDay`:

1. the athlete, found in the caller's group, `FOR NO KEY UPDATE`;
2. the caller's membership, read again (S7's in-transaction check, or the same helper made here if S3 is first);
3. `bringUpToDate`, which settles and copies what is owed. Over its limit, it works off batches first and may answer `retry`;
4. then the record, its session and the write.

- **The stronger lock is only for old days.** A ✓ today still takes `FOR SHARE`, so two phones logging today don't wait for each other. They do wait for a correction by a third.
- **If `bringUpToDate` throws, nothing is written.** Today's and yesterday's writes don't call it (ST18), and stay on S1's exempt list, each with its test that it refuses an older day.
- **A correction is checked against the record as it was logged:** its own item, measure and snapshot. It never asks whether the workout is still scheduled. A removed prescription changes nothing.
- **`dayFinal: true` rides on every success on a settled day,** and is absent otherwise. No write is refused for the day's age.
- **A corrected number is still asked about once** when it is far above the athlete's own, as on today's page. A correction never fills in a load.

### A session goes and comes back with its sets

**The rule: at most one session, live or deleted, for one occurrence.** Three things follow.

- **A ✓ looks for a deleted session too, and brings that one back.** The lookup is one function, on the key `logRow` uses now. When S6 lets one workout sit on a day twice, it widens that function and nothing else.
- **The last live record takes its session with it,** by a delete, an un-tick, a clear or a restore's swap.
- **The first one back brings it back,** by a restore, a re-tick, a new ✓, a forgotten set or an unplanned set.

**The race.** One person un-ticks the last set while another ticks the next. Without a lock, the first counts no live sets, the second adds one, and a live set ends up in a deleted session, out of every read. So:

- **Lock order: athlete, sessions in id order, entries in id order.** An entry never changes session, so a delete can read the session ids first, lock them, then lock the entries. A source pin holds that no writer updates `session_id`.
- **Whoever adds to a session holds it `FOR SHARE` and checks it is live after the lock.** Whoever may delete or restore one takes it `FOR NO KEY UPDATE`, and counts live sets in a statement after the lock.
- **`logRow` classifies a repeat by locking the entry first.** A pure repeat ends there. Where it goes on to bring an entry back, R3 moves the session's lock before the entry's and classifies again.
- **Restore sorts by public id today,** and changes to internal id, so every path locks entries in one order.

**`db:concurrency` gains the cases** the suite lacks: un-tick the last set against a new ✓; two un-ticks of the last two sets; clear against a ✓; restore against a clear; two restores of one day; a swap against a new weigh-in. After each, every record exists exactly once and every live set has a live session.

**A generated test does the same without the races:** any order of ✓, un-tick, delete, clear, restore, restore all and purge, checked after each step. The prototype's serious bugs were all in restoring over a changed day.

### What "30 days" means

A pure rule and its SQL twin, from the amendment: whole UTC days, the delete's day is day 0, `ok` on day 30, `expired` on day 31.

- **Purgeable is** `deleted_at` before the start of today (UTC) less 30 days, on the database's clock. **`expired` is** the same comparison on the token's day. One case table runs both, across midnight UTC and for a phone at −11 and at +14.
- **The order of answers for one record:** live again → `ok`; a newer token → `changed`; then `expired`; then `slot_taken`. A cleared day past its end answers `expired`, whatever became of its records.
- **A token whose record is already erased** answers `expired` from the token's day. Inside 30 days, a record that isn't there is `not_found`. A made-up old token learns only that it is old, never whether a record existed.
- **On screen** the date is the last full local day before the end, which can be the 29th. No text says "30 days at most".

### The purge

One function, `purgeDeletedRecords`, called by the scheduled run and by the operator's command. For each athlete with something due, in a transaction of its own:

1. the athlete `FOR NO KEY UPDATE`, then `bringUpToDate`;
2. entries that are **still** deleted and past their end, tested again in the `DELETE` itself. Sets and quantities cascade;
3. old numbers under a live record: deleted `entry_sets` past their own end, and their quantities;
4. supersets left with no entry, in a deleted session;
5. deleted sessions with no entry left at all.

- **A restore that commits first wins:** the `DELETE` waits for the row and finds it live. A race case shows it.
- **Twice, or half-way and again, gives the same result** (LG5). Each athlete commits alone, so a failure keeps the ones before it. The next run starts from what is still due.
- **A run has a time limit.** It takes the oldest deletes first, and **reports success only when nothing due is left.** So a backlog shows as a failed run rather than a quiet one.
- **It takes nothing from the request.** What is due comes from the database and its clock, `PURGE-1`'s rule for a job that deletes.
- **It says counts, never whose.** No id, name or day in the log, the error or the check-in.
- **What it never touches:** a hidden athlete, group, membership, program, workout or exercise. None is a logged record; each goes with an erasure. This answers requirement 3 of `PRIV-3` PR 4, memberships included. A deleted record of an archived or hidden athlete **is** purged: its 30 days were promised too.
- **A pin on links.** A test lists every link into `entries`, `entry_sets`, `supersets` and `sessions`, and fails on a new one until this function says what happens to it. S5's notes and S6's replacements both add one.
- **`OPS-3`:** a group restored from a backup brings purged records back. They are still past their end, so the next run erases them, and the restore procedure runs the command before the app is reopened.

**A deleted note cannot be written again by a late copy of its save,** which the amendment leaves to this plan. S5's save names the version it saw, so a late change to a removed note answers `stale`. A note on a deleted session answers `not_started`, and on a purged one `not_found`. **The limit S5 already records stays:** a first save whose answer was lost, sent again by hand after someone removed the note, stores it again.

### Who runs it, and who hears when it fails

**S3 builds the first scheduled run if `PURGE-1` PR 1 isn't on `main`.** The spec gives that to S2 (Assumption 5), whose nightly job Delta 2 removed. S4's plan asks who does it. R7 builds `PURGE-1` § D1's guard and check-in as written there, and `PURGE-1` PR 1 then adds its own route. If `PURGE-1` lands first, R7 adds only a route. The spec's owner changes Assumption 5.

- **One run a day.** So a record goes one day, at most two, after its 30 days when runs succeed. The notice says "within a couple of days", not a number of hours.
- **"Opens an issue" (LG5) is an issue in Sentry,** which emails the operator. It is not a GitHub issue: this repo is public, and "the erasing of deleted records has failed" is not for it. A missed run, a failed run and a run that times out each open one. _Unverified:_ that the monitor's allowed lateness reaches 12 hours after a daily run, which makes the 36. R7 checks the setting before it merges, and drills one missed run.
- **R7 rewrites `CRON_SECRET`'s entry in SECURITY.md.** With the secret, a stranger could make the purge run early in the day. They could not choose what it erases.

### The switch

In this order, and each is checked before the next:

1. **S2 settles days in production,** and R1 to R7 are deployed longer than an old page or deployment can still write.
2. **The notice changes, and each adult is told,** with the date recorded.
3. **The dry run in production** counts, by table, what the first run will erase, records hidden before this shipped included. The maintainer says yes to the count.
4. **R8 merges:** the cron entry, the 30-day restore and its text. One PR, so there is no day on which the app offers 30 days and nothing ends them.
5. **The first run succeeds,** and a second finds nothing.
6. **R9 merges:** the login is stored from here on.

**To go back:** remove the cron entry, and nothing more is erased. The restore window stays, so nobody loses a promise. What was erased stays erased.

### Who deleted it

- **Written by the statement that hides,** in all of these: delete, un-tick, clear, a blank weigh-in or practice, a deleted extra, the swap, and the session with its last record. One helper returns the columns to set, and `no-bare-unhide.test.ts` gains its twin: no other place may set `deleted_at` on an entry or a session.
- **A repeat keeps the first login and the first 30 days.** Every un-hide clears it, through `UNHIDE`. The check holds it.
- **An operator's correction stores none,** and shows as "Not recorded".
- **The old page.** For one deploy, the older app hides without a login. That record says "Not recorded", which is true.
- **Deleting an account** clears it from both tables, deleted athletes' records included. A planted login must turn GR10's proof red.
- **Nothing else reads it.** One module selects the column, and a test lists who may import it: the owners' list (H10) and the full copy.

## Data, export, erasure and privacy

| Data                        | Who sees it                                       | Kept                                                                           | Leaves in                                                                |
| --------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Late mark                   | The group                                         | As the record                                                                  | The full copy                                                            |
| Which login deleted it      | Owners, as a role and joined day, never the login | Until put back, or erased with the record; cleared when the account is deleted | An owner's full copy; that adult's own, with day and kind and no athlete |
| A deleted record, unchanged | The group on its day; owners in the list          | **30 days, then erased at the next run**, not "until the group is deleted"     | The full copy on request until then. Never the in-app export             |

- **The inventory rows ride with R1** (late mark, login), **and R8** (how long a deleted record is kept). The owner of `docs/privacy/` agrees to each.
- **The full-copy procedure** in the runbook gains the columns in R1's PR and the role rule in R9's.
- **A backup keeps an erased record for up to 7 days,** as the notice says of every deletion.

**Words proposed for the notice, for its owner and the maintainer:**

> When you delete something that was logged, it leaves the app and the download at once. Anyone in your group can put it back for 30 days. After that we erase it, usually within a couple of days, and nobody can bring it back. A database backup can hold it for up to 7 more days.
>
> We keep which adult deleted it until it is put back or erased. Admins can see it, as that person's role and the day they joined. It is never shown as an email address.
>
> **What changed:** until now a deleted record stayed in our database until the athlete or the group was deleted. Records deleted before this change are erased in the first clean-up, on or after [date].

## Tests

| Criterion        | Where it is proved                                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LG3              | `db:verify`, for each kind: changed and deleted at 2, 8 and 400 days back; the day, id and snapshot are the same; the program edited, taken off and its workout removed in between |
| LG4              | The case table; `db:verify` with the delete's time planted 30 and 31 days back; `slot_taken` for a set, a practice while its index stands, and each weigh-in slot                  |
| LG5              | The purge twice; stopped after the first athlete and run again; a run with work left reports failure; the monitor drill                                                            |
| LG7              | Each way of hiding stores the login, listed from one const so a new way fails; a repeat by a second person; every un-hide clears it                                                |
| LT7              | The session half here: by a delete, an un-tick and a clear, back by a restore and by a new ✓, and erased. The note half is S5's                                                    |
| ST8              | A settled day's stored verdict is byte-equal after a change, a delete, a restore and a purge; `dayFinal` on the first three                                                        |
| ST11, ST17, ST18 | The settle race on two connections; every R writer on S1's guard, the purge included; a ✓ today while `bringUpToDate` throws                                                       |
| GR1, GR4, GR10   | Another group's ids on each action; a membership ended between the request and the write; a planted login after each erasure                                                       |
| CD5              | The last deploy's writers against R1 and R10                                                                                                                                       |

**Mutations, each of which must go red:** the re-test in the purge's `DELETE`; `>` for `>=` on day 30; the session lock; the live check after it; `bringUpToDate` in `openOldDay`; the login in the swap; the clear in `UNHIDE`; one planted link the purge doesn't know.

## Out of scope

- History, forgotten sets, activities, and every screen: part 2.
- A history of corrections. The amendment accepts that a correction leaves no trace.
- Erasing on request before 30 days. That stays the runbook's.
- Purging anything that isn't a logged record.

## Open questions

1. **May an owner put back an archived athlete's record from the list?** **Recommended: yes.** Restoring isn't logging, the athlete's day stays closed to everything else, and otherwise the record is erased while its Restore button refuses. Their tracking period is closed, so no streak changes.
2. **Does Clear this day reach older days?** **Recommended: yes, for training only,** with the word `clear` typed, as the approved prototype has it. A weigh-in has a Delete of its own. The change from "everything" to "training" also applies to today's Clear.
3. **Forgotten sets before S2?** See the table. **Recommended: yes.** They can go out weeks sooner and touch no settled day.

## Review-response log

**Lenses:** `db-safety-reviewer`, `privacy-reviewer`, `correctness-reviewer`. Part 2 has `security-reviewer`, `privacy-reviewer`, `correctness-reviewer` and the UX pass. One external read covers both.

### `ID-1`'s six keep-open items

| #   | Item                                | Answer                                                                                                                                                                                 |
| --- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login            | Holds. `deleted_by` names a login on a record, not on an athlete                                                                                                                       |
| 2   | Access goes through the scope       | Holds. Every read and write takes `HouseholdScope`; the membership re-read is inside it                                                                                                |
| 3   | One group per person is not assumed | Holds. "No longer in the group" is asked of this group's memberships                                                                                                                   |
| 4   | Nothing pins an athlete to a group  | Holds. No new column, index or cursor holds a group id beside an athlete. **A login on a record would travel with an athlete who moves**, so that move must clear it: noted for `ID-1` |
| 5   | No rule by age                      | Holds here. The full copy's 18-or-older rule is the spec's, and the operator applies it by hand                                                                                        |
| 6   | Roles stay one shared list          | Holds. Owner-only is the existing role check                                                                                                                                           |
