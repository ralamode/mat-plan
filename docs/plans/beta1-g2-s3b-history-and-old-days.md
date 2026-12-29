# Beta 1, gate 2, S3 part 2: a History page, and logging what was forgotten or done outside a program

> **Status: draft, for the panel.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Deltas 1 and 2. Part 1, the rules for deleting and erasing, and **the table of what waits for S2**: [beta1-g2-s3a-delete-and-restore.md](./beta1-g2-s3a-delete-and-restore.md). No code ships with it.

## Goal

A person can look back at everything an athlete logged, newest first. They can add the sets they forgot, up to a week later,
and log a walk, a second practice or a workout with no program at all. On any old day they can fix, delete and put back
what is there.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs3`.
- **Waits for:** the History, Last time and Progress shapes (F0's PR 8); the clickable prototype, approved 2026-12-29; S1's A7 and A12 for what an ended day asked for. H9 and H10 also wait for part 1's switch, so for S2.
- **Next:** S6 lets a practice stand in for a workout, on H6's activity write.
- _Roadmap alignment (2026-12-29): builds the spec's `FEED-0`, which has no row of its own in `plan.md`; adds to [`ACT-1`](../plan.md#act-1) only a fixed list of four activities, not a group's own; `HIST-1` (which program was running on a date) is not this page._

## What `main` has today

Read at `c8ad6fad1`.

- **No History.** A past day opens at `?d=`, back to the athlete's first day. It shows what was logged and is read-only. Nothing links to it but the arrows and the date.
- **Every session has a workout.** `RowWrite` requires one. A set needs a prescription, or is an extra: no session, today only, and only for someone on a program that day.
- **The day read takes only program rows and extras.** `loggedRows` requires a set number from a prescription. So a set outside a program would be in **neither**, and would vanish from the page until H5's read names it.
- **An untimed activity cannot be stored as a number-less row.** `entries_shape_check` refuses a row with no value, no movement and no `kind`. A bare habit is stored as unit `bool`, value 1, no metric (`writers/checkin.ts`), which the check allows.
- **Practice** is the only activity anyone can log. `conditioning` has a type and no writer. Walk, mobility and competition have no type.
- **The practice form already sends one id per opened form** (`life-form.tsx`), and `uq_entries_client_id` covers deleted rows too. **So the "practice key" the spec queues as a migration already exists.** Only dropping the old index is left, and one place in the migration queue is handed back.
- **`checkins.csv` takes every live entry with no movement** except weigh-ins. A new activity would change a file whose bytes EX1 freezes. `strength-log` takes every live entry with a movement, so a set outside a program would land there.

## The PRs

| #   | PR                                        | Holds                                                                                                  | Owner                       | Waits for                                  |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------- | ------------------------------------------ |
| H1  | The History read                          | `historyPage(profile, cursor)`, its DAL function and timing                                            | Contract owner              | F0's PR 8; S1's A7                         |
| H2  | The History page                          | The route, the cards, **Show older**; the link beside "All athletes"; `docs/features/history.md`       | H; the link: contract owner | H1; both spec guards know lane H           |
| H3  | Forgotten sets, the write                 | `addForgottenSets`; the late mark; `canAddForgotten` on the day read                                   | Contract owner              | S1's A8 and A12; R1, R3                    |
| H4  | Forgotten sets, the screen                | The step on an old day; "Forgot to log something?" on History                                          | L, then H                   | H2, H3                                     |
| H5  | Training outside a program, the write     | `logUnplannedSet`, `amendUnplannedSet`; the day read's session id; its export file                     | Contract owner              | R3; the export's list of files (S4's PR 9) |
| H6  | Activities, the write                     | Three new types; `logActivity`, `amendActivity`; practice moved onto them; the export file             | Contract owner              | H5                                         |
| H7  | Both, on Today                            | "Log something else": a workout with no program, a practice, an activity                               | L                           | H5, H6; its turn on Today                  |
| H8  | Migration: the one-practice index is gone | The index dropped; `day_taken` retired                                                                 | A                           | H6 in production one deploy; the queue     |
| H9  | Old days can be changed                   | Change, Delete, Clear and Put back on any day; the same on Weigh-ins, with several a day; `canCorrect` | L                           | **R8**                                     |
| H10 | Deleted records, for owners               | `deletedRecords(cursor)`; its page in the group's settings; Restore                                    | O; the read: contract owner | **R9**                                     |

**H1 to H8 can ship before S2.** H1 and H2 come first. H3 and H5 need R3, because each can add to a workout whose sets were deleted.

## The hard parts

### The History read

**One card for each recorded workout, each activity, and one for a day's extras.** None for an empty day, and none for a weigh-in (HP1). Extras have no session, and a card each would bury the workouts.

- **A card holds** the day, the name as it was logged, the program's name, "N of M sets", and an activity's minutes or "Not timed". It holds no weight, no note and nothing deleted.
- **M comes from the captured day.** With no capture, from S1's facts for the range. Where neither knows, before a group's zone was set, the card says "N sets". It never counts against today's program.
- **The cursor.** The spec says (day, session id), but activities and extras have no session. So it is the day, the record's creation time as Postgres prints it, and its public id. The text keeps the microseconds a JavaScript date drops, and without them a card could repeat or go missing. The cursor carries no internal id. A cursor that doesn't parse shows the first page. F0's PR 8 takes this into the shape.
- **A page is 30 cards and two queries:** one finds the cards, one reads their sets and captured counts.
- **300 ms at p95 with five years of history** (HP7), on S4's fixture. If it is over, one index in a PR of its own, measured again.

### Forgotten sets

- **Which days:** from two to seven days back. Today and yesterday have the ordinary ✓, so there `addForgottenSets` answers `closed_day`, as it does from day 8. That keeps ST18 simple: this write always calls `bringUpToDate`, and today's never does.
- **Which workout:** one that was due that day after any move, or one with a live recorded set that day. Otherwise `not_started`. Both are read from the captured rows, after `openOldDay`.
- **Each set has its own `clientId` and its own answer.** One bad set never loses the others. A repeat answers as the first time. A place already held answers `slot_taken`.
- **It is dated that day and marked late.** The mark is on the set, and on the session if this write made it.
- **The numbers** come from the person. An empty ✓ logs what the box shows: the set before it, then the plan as it was captured, then last time. It is the order Today uses. Nothing is worked out for them.
- **A settled day inside the open window is a defect,** so the write rolls back, answers `retry` and reports it without a name.
- **What it does to the streak is said** after saving, from S1's read: the day counts now, or what is still owed.

### Training outside a program

- **The first set makes the session.** It has no workout and no name; `session_type` is `workout`, which the check allows. **Unplanned means all three:** no workout id, no frozen name, not deleted. A workout that was removed on request keeps its frozen name, so the two can't be confused. One predicate says it.
- **Two ids can name it:** the phone's `sessionClientId` until an answer comes back, then the session's public id. Either works only for an unplanned session of that athlete on that day. Anything else is `not_found`.
- **Two first sets at once** meet `uq_sessions_client_id`. The second waits, finds the session and joins it, by R3's lock.
- **Today and yesterday only,** with or without a program. **It isn't an extra:** `addExtra` stays as it is.
- **It earns its day by S1's rule,** which already reads activity. H5 adds a fixture for a rest day, and one with a workout still owed (ST2). The answer after saving says the workout is still owed.

### Activities, and a second practice

- **A fixed list in `packages/shared`:** practice, competition, conditioning, walk, mobility. Three types are new rows in the seed. The write takes the name from this list, never any key.
- **Stored like this:** with minutes, a metric and `min`; without, unit `bool`, value 1 and no metric. Practice keeps `practice_minutes`, conditioning keeps `aerobic_minutes`, and the rest share one new metric, `activity_minutes`. Changing "not timed" to 30 minutes changes the metric, unit and value in one UPDATE, and keeps the row and its id.
- **So the type says what a record is, never the metric.** Every read of "practices on this day" moves from the metric to the type, or an untimed practice would be missed. The metric stays the old index's key only.
- **Limits:** practice 10 to 300 minutes, the others 1 to 300.
- **Blank means "not timed", and never deletes.** An old page still sends the old form, and its blank still deletes, as that page says. The old action stays one deploy longer.
- **A second practice, in the spec's three steps.** The id is there already. H6 moves the write and the restore onto it, and while the index stands a second timed practice answers `day_taken`. **An untimed one isn't in the index,** so until H8 the write looks for any practice by type, with the athlete `FOR NO KEY UPDATE`, and gives the same answer. H8 drops the index and that check together.
- **The same tap twice makes one** (LG1), by its id. Two phones logging one practice make two, and either can be deleted.
- **After H8 the older app can't guard a double tap.** The spec accepts that. Before H8, one deploy back is safe.

### The export

**Two new files, each in the PR that first stores something:** `unplanned/<athlete>/<month>.csv` (H5) and `activities/<athlete>/<month>.csv` (H6). They join S4's one list of files.

- **`strength-log` leaves out unplanned sets, and `checkins` leaves out new activities,** by the same predicates the new files use, so each record is in exactly one file.
- **Practice stays in `checkins.csv`.** A practice with minutes writes the bytes it writes today, a second one adds a row, and an untimed one says `bool` and 1. So the frozen bytes hold (EX1). _S4's plan puts practice in the activities file. The two plans must say one thing: **recommended, both files,** the old one because it is frozen and the new one because it is complete, with the README in the zip saying so. That makes practice the one exception to "exactly one file"._
- **The golden's fixture gains one unplanned set and one walk,** and today's bytes don't move.
- **Exercise names go through `csvRow`,** with the formula test.

### Old days

H9 is the first time a past day can be changed, so its words matter more than its controls.

- **Each set, activity and weigh-in opens a sheet** with its numbers, **Save** and **Delete**. Before R8 the rows don't open.
- **The delete sheet says what will happen first:** the numbers go, until which date they can be put back, and what the day's streak result becomes, or that it is final. If it is the last set, that the workout and its notes leave History.
- **A deleted record keeps its place:** "Set 3 · Deleted", with **Put back** for every adult. No number, and not who.
- **Put back never overwrites.** On `slot_taken` it says another set is there and to delete that one first. For a weigh-in it offers the choice, as the writer does.
- **Clear this day** asks for the word `clear`, removes training only, and leaves a line with the count, the date and **Restore all**. Where some can't come back, it says how many did and which didn't.
- **Several weigh-ins a day** (Detailed) each have their own row, Delete and Put back. The prototype doesn't draw this, so H9's UX pass does.
- **Archived athletes:** their old days stay closed, with a line saying so. Nothing opens a sheet.

### Deleted records

- **Owners only, checked in the read itself.** A Member gets nothing and no link, and the page answers as one that isn't there.
- **Each row:** the athlete, the day, the kind, the movement or activity, who deleted it, when it goes, and **Restore**. No number and no note.
- **Who** is "Admin, joined Dec 3", as the list of adults has it, "Someone no longer in the group", or "Not recorded". The login never leaves the server: the read turns it into those words, and a test searches the page's payload for it.
- **Soonest to go first, 50 a page.** The cursor is the delete's token and the public id. Every record past its end but not yet erased is left out, since Restore would answer `expired`.
- **Restoring from here** uses the day page's action, with that record's day. The row says what happened, and focus goes to the next one.

## Screens and access

| Screen          | Route                        | At 360px                                                                                                                                                                   |
| --------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| History         | `/p/[profileId]/history`     | A list of full-width cards, each one link to its day. **Show older** keeps the page's cards and moves focus to the first new one. Coming back lands on the same card (AX6) |
| Forgotten sets  | A step on the old day's page | Entered and left by a button; the ✓ column stays 44px                                                                                                                      |
| Log something   | A sheet on Today             | One choice, then its form; minutes `inputmode="numeric"` and marked optional                                                                                               |
| An old day      | `/p/[profileId]?d=`          | Rows are buttons of at least 44px; Save and Delete are apart                                                                                                               |
| Deleted records | In the group's settings      | Each record stacks: what, when it goes, then a full-width **Restore**                                                                                                      |

- **No date is a link's only name.** A card's link reads "Upper A, Tuesday 3 March, 8 of 9 sets".
- **Empty states:** a new athlete's History says what will appear and links to Today. Deleted records says nothing is waiting.
- **After a save that is interrupted, nothing shows as saved** (LG6). The form keeps what was typed and its id, and sends the same id again.
- **History and Deleted records are dynamic and never cached** across people.

## Data and privacy

| New data                                      | Who sees it | Kept       | Leaves in                       |
| --------------------------------------------- | ----------- | ---------- | ------------------------------- |
| A workout outside a program                   | The group   | As any log | `unplanned`, and the full copy  |
| Walk, mobility, competition, and conditioning | The group   | As any log | `activities`, and the full copy |

- **History stores nothing.** It does put years of an athlete's training one tap away from every adult in the group, and from anyone holding a signed-in phone. Each day can be opened today, one at a time. H2 adds the view to the inventory.
- **No free text is added.** An activity is a type and minutes, with no name and no note.
- **The inventory rows and the notice's list of what can be logged** change in H5's and H6's PRs, before the first row.
- **Erasure:** no new table. Both kinds sit in `sessions` and `entries`, which the graph has.

## Tests

| Criterion          | Where it is proved                                                                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LG1                | `db:verify`: every program archived, then a set, two practices, today and yesterday; one id twice. `db:concurrency`: two first sets of one session; two practices while the index stands |
| LG2, ST7           | Seven and eight days back in the group's zone, for each of ST21's fixtures; nothing logged, one set logged, nothing due; the late mark                                                   |
| LG6                | The action's test, and one browser test: the answer is lost, the same form is sent again, one record                                                                                     |
| HP1, HP7           | Each kind of day; 31 records with one creation time across a page's edge; the timing run                                                                                                 |
| ST2                | An activity with a workout still owed: the day is missed, and the answer says so                                                                                                         |
| LG7                | `deletedRecords` as an owner, a Member, a removed owner and another group's owner; the payload holds no login                                                                            |
| EX1                | The golden, with the two new kinds in the fixture; every live record in exactly one file, practice excepted                                                                              |
| GR1                | Another group's athlete, session and record ids on each route and action                                                                                                                 |
| AX1, AX2, AX3, AX6 | axe in both themes at 360px, and at 320px with 200% text; the keyboard path of each flow; what was typed survives a trip to sign in                                                      |
| CD5                | The last deploy's writers against H8                                                                                                                                                     |

**One browser test for each flow a person would miss:** look back and open a day; add a forgotten set; delete, put back; log a walk. The rest are unit and `db:verify` tests.

## Rollout

- **H1 to H4** need no switch. The late mark is stored from H3, so its inventory row (R1) is there first.
- **Once an unplanned set or a new activity is logged, going back past H5 or H6 hides it** from that day's page. Nothing is lost. The spec's answer is to fix forward.
- **H9 comes after R8, and H10 after R9.**

## Out of scope

- A practice standing in for a workout, and its "completed" tick: S6.
- A group's own activities: `ACT-1`.
- Search or filters in History; the week strip the first prototype drew.
- Planning a future day.

## Open questions

1. **One History card for a day's extras?** **Recommended: yes.** The spec has one card for each workout or activity and doesn't name extras.
2. **Practice in both files?** See The export. It is S4's question too, so the spec's owner answers once.

## Review-response log

**Lenses:** `security-reviewer`, `privacy-reviewer`, `correctness-reviewer`, and `ux-reviewer` once, all three sub-lenses: the screens had their full panel on the prototype. One external read covers both parts.
