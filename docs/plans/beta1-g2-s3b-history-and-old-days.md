# Beta 1, gate 2, S3 part 2: a History page, and logging what was forgotten or done outside a program

> **Status: reviewed, not built. Brought up to date with the spec's Delta 3 on 2026-12-29** ([what changed](./beta1-g2-s3a-delete-and-restore.md#brought-up-to-date-2026-12-29)). Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Deltas 1 to 3. Part 1, the rules for deleting and erasing, and **the table of what waits for S2**: [beta1-g2-s3a-delete-and-restore.md](./beta1-g2-s3a-delete-and-restore.md). No code ships with it.

## Goal

A person can look back at everything an athlete logged, newest first. They can add the sets they forgot, up to a week later,
and log a walk, a second practice or a workout with no program at all. On any old day they can fix, delete and put back
what is there.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs3`.
- **Waits for:** the History, Last time and Progress shapes (F0's PR 8); the clickable prototype, approved 2026-12-29; S1's A7, A8 and A12; part 1's R1 and R3a for anything that writes. H9 shows and H10 ships from part 1's switch, so after S2.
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
- **The writers know a practice by its metric,** not its type: the slot, the repeat check, the amend and the restore. The page's reads already go by type.
- **Most ended days have no saved copy of the plan.** One is made only when something is about to change it, so a group that never edits its program has none.
- **`checkins.csv` takes every live entry with no movement** except weigh-ins. A new activity would change a file whose bytes EX1 freezes. `strength-log` takes every live entry with a movement, so a set outside a program would land there.

## The PRs

| #   | PR                                        | Holds                                                                                                                                                                                                     | Owner                       | Waits for                                                                |
| --- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------ |
| H1  | The History read                          | `historyPage(profile, cursor)`, its DAL function and timing                                                                                                                                               | Contract owner              | F0's PR 8; S1's A7; the five-year fixture (S4's PR 2, or built here)     |
| H2  | The History page                          | The route, the cards, **Show older**, `docs/features/history.md`; then the link beside "All athletes", in a PR of the contract owner's                                                                    | H; the link: contract owner | H1; both spec guards know lane H                                         |
| H3a | A program set can be fixed for seven days | `openOldDay` and its proofs; Change, un-tick and **re-tick** on a program row two to seven days back                                                                                                      | Contract owner              | S1's A8 and A12; R3a                                                     |
| H3b | Forgotten sets, the write                 | `addForgottenSets`; the late mark; `canAddForgotten`; the list of days with something missing                                                                                                             | Contract owner              | H3a; R1                                                                  |
| H4  | Forgotten sets, the screen                | The step on an old day, with Change and un-tick; the old day's notice; then "Forgot to log something?" on History, in lane H's own PR                                                                     | L, then H                   | H2, H3b; the notice's owner agrees (§ Forgotten sets)                    |
| H5  | Training outside a program, the write     | `logUnplannedSet`, `amendUnplannedSet`, **remove and Undo**; the day read's session id; its export file                                                                                                   | Contract owner              | R3a; the export's list of files (S4's PR 9, or today's `buildExportZip`) |
| H6  | Activities, the write                     | `logActivity`, `amendActivity`, **remove and Undo**; practice moved onto them; the export file. The notice's sentence on clearing a practice. The three types and the metric are seeded in a PR before it | Contract owner              | H5                                                                       |
| H7  | Both, on Today                            | "Log something else", with each row's Remove and Undo; the notice says so. **Its own UX pass first**                                                                                                      | L                           | H5, H6; its turn on Today                                                |
| H8a | Nothing depends on the one-practice index | The proofs stop naming it; the writers accept it there or gone, and the page and Change accept two practices and an untimed one                                                                           | Contract owner              | H6 in production longer than an old page can still write                 |
| H8b | Migration: the index is dropped           | The drop; `day_taken` retired; **practice may be untimed**                                                                                                                                                | A                           | H8a in production one deploy; the queue; CD5's run                       |
| H9  | Old days can be changed                   | Change, Delete, Clear and Put back on any day; the same on Weigh-ins, with several a day; `canCorrect`. **Merged dark; R8 shows it**                                                                      | L                           | R5; H8b, for its untimed practice                                        |
| H10 | Deleted records, for owners               | `deletedRecords(cursor)`; its page in the group's settings; Restore                                                                                                                                       | O; the read: contract owner | **R8**; R9 adds who                                                      |

**H1 to H8b can ship before S2.** H1 and H2 come first.

**Nothing can be added that can't be taken back.** H3a comes before H3b, and H5 and H6 each bring their own remove. Before the panel, a mistyped weight or a walk on the wrong athlete would have stayed for weeks.

## The hard parts

### The History read

**One card for each recorded workout, each activity, and one for a day's extras.** None for an empty day, and none for a weigh-in (HP1). Extras have no session, and a card each would bury the workouts.

- **"Recorded" means at least one live set,** never that the session is live. `main` leaves live sessions behind with every set cleared.
- **A card holds** the day with its year, the name as it was logged, the program's name, the movements done, "N of M sets", how many were added late, and an activity's minutes or "Not timed". It holds no weight, no deleted record, and nothing of a note but "With a note" (from S5). F0's PR 8 takes the movements and the late count into the shape.
- **An unplanned workout** reads "Strength, not in a program". **Old records without a workout or a name** read "Workout"; an old set with no session joins its day's extras card.
- **M is the required sets that day asked for,** from the saved copy, or from S1's dated facts, which is the usual case. Where neither knows, before a group's zone was set, the card says "N sets". It never counts against today's program.
- **The cursor** is the day, the record's creation time and its public id. The spec says (day, session id), but activities and extras have no session. The time is written by the hide token's own function (`tokenTextOf`) and checked by its schema, so it keeps its microseconds and never fails a cast. **The extras card has a fixed place, last in its day,** since the extras in it can change. One shared schema for both cursors in this plan; a bad one shows the first page. It is only ever compared inside the group's own query, never looked up.
- **A page is 30 cards.** The address can ask for up to five pages at once, still in the same four queries. Four at most: the cards, their sets, the saved copies, and the dated facts for the days without one, asked only for the days on the page.
- **300 ms at p95 with five years of history** (HP7), on three fixtures: every day saved, none saved, and 30 cards spread over five years. Five pages at once are timed too. If it is over, one index in a PR of its own, measured again.

### Forgotten sets

- **Which days:** from two to seven days back, judged after the lock. Today and yesterday have the ordinary ✓, so there `addForgottenSets` answers `closed_day`, as it does from day 8. That keeps ST18 simple: this write always calls `bringUpToDate`, and today's never does.
- **The page has to show what is missing.** Today an older day's read returns only what was logged, with no Previous. H3b widens it for these days: the unlogged rows too, and last time as of that day.
- **Which workout:** one that was due that day after any move, or one with a live recorded set that day. Otherwise `not_started`. The recorded set is read from the log itself. **A replacement that was taken off doesn't count, even with sets in it** (PG23): it answers `not_started`, unless that workout was due that day in its own right. Whichever of H3b and S6's I3b ships second adds that.
- **A day that offers two versions of one workout** (Delta 3, item 8). With nothing logged, a forgotten set may choose between them for the same seven days, and the first one saves the pick. After that, a set of the other version answers `started`, until the picked one's last set is un-ticked. A re-tick follows the same rule. The set says which version it is for, in the shape F0 gives the ✓. **Whichever of H3b and S6's I2 ships second adds this to the write;** S6's I7 brings the choice to the screen.
- **What was due** comes from the saved copy. **Where there is none,** because the group has no zone or set it since, it comes from the dated facts, as A12's page does.
- **The numbers** come from the person. An empty ✓ logs what the box shows: the set before it, then the plan as it was saved, then last time as of that day. **With no saved copy it fills only from the set before it,** the box shows only that, and otherwise the write asks for the number. The program may have changed since, and today's target must not be stored as done then. Nor is it stored as that day's target: the set's snapshot holds the movement and measure, and no target.
- **One transaction, a savepoint for each set.** The session is found or made outside them. If no set was saved, a new one is not kept, and one brought back is hidden again. So one bad set never loses the others, and each has its own `clientId` and answer. A repeat answers as the first time. A place already held answers `slot_taken`. A `retry` is for the whole call and says no set was saved. The number of sets in a call has a named limit.
- **It is dated that day and marked late,** on the set, and on the session if this write made it. The set's row says "added late".
- **Fixing one (H3a)** is the old-day Change, un-tick and re-tick of a program row, for any set of the program on those days. They need neither S2 nor `dayFinal`: no such day has settled.
- **A re-tick brings back the same set:** its number, unless another was typed, and its late or on-time mark as it was. It works whether or not the workout was due, and it is never `addForgottenSets`.
- **An un-tick says what it did,** with focus still on the row: "Set 3 un-ticked. Tue, Jan 5 now counts as missed. Tick it again by the end of Tue, Jan 12." The date is the server's. After it, the set stays un-ticked until R8, and the first clean-up erases it if it is more than 30 days old by then.
- _Reading: neither is a Delete or a restore, which the amendment holds until the notice changes. The notice's owner confirms it and agrees the words H4 adds: sets can be added up to seven days late and are marked, and an un-ticked set's numbers are kept, hidden, until the clean-up. H4 waits for that._
- **A settled day inside the open window is a defect,** so the write rolls back, answers `retry` and reports a fixed message with no id and no day.
- **What it does to the streak is said** after saving, from S1's read: the day counts now, or what is still owed. For a group with no streak yet, or with streaks hidden, it says only that the sets are saved.

### Training outside a program

- **The first set makes the session.** It has no workout and no name; `session_type` is `workout`. **Unplanned means all three:** that type, no workout id, no frozen name. A workout that was removed on request keeps its frozen name, and older sessions have another type, so none can be confused.
- **Deleted or live is not part of what it is.** If its only set is removed, the next set brings the same session back, by part 1's one lookup.
- **Two ids can name it:** the phone's `sessionClientId` until an answer comes back, then the session's public id. Either works only for an unplanned session of that athlete on that day. Anything else is `not_found`.
- **This is the first session id a caller chooses, on an index that covers every group.** So the search before the insert and the one after a conflict are the same function, with the athlete and the day in it. `db:verify` tries another group's id, another athlete's, another day's and a planned session's, and checks the answer and the entry's session, not only that no row was added. One mutation for each condition.
- **Each set is an entry with a movement, a session, and no prescription or prescription set.** Its number is its place among that movement's sets in the session, deleted ones included. It can drop by one when a deleted set is erased, and nothing refers to a set by it. One predicate, `unplannedSetOf`, sits beside `extraOf` and `programRow`, and a case holds that every set matches exactly one.
- **Last time reads them** (LT1). The weight an empty ✓ fills in on a program row does not, in S3.
- **Today and yesterday only,** with or without a program. **It isn't an extra:** `addExtra` stays as it is.
- **It earns its day by S1's rule,** which already reads activity. H5 adds a fixture for a rest day, and one with a workout still owed (ST2). The page's own read after saving says the workout is still owed, so today's write reads no schedule.

### Activities, and a second practice

- **A fixed list in `packages/shared`:** practice, competition, conditioning, walk, mobility. The write takes the name from this list, never any key. A readiness metric is already called `mobility`; the activity is a type, and H6 tests that neither is read as the other.
- **Stored like this:** with minutes, a metric and `min`; without, unit `bool`, value 1 and no metric. Practice keeps `practice_minutes`, and the rest share one new metric, `activity_minutes`. Conditioning uses it too, so an old conditioning row is never mistaken for a new one. Changing "not timed" to 30 minutes changes the metric, unit and value in one UPDATE, and keeps the row and its id.
- **So the type says what a record is.** H6 moves each place that goes by the metric: the practice slot and repeat check in `checkin.ts`, the lookups in `single-value.ts` and `practice.ts`, the restore in `hide.ts`, and the form in `life-section.tsx`. A repeat is known by its athlete, day and type, so one sent late, after someone added the minutes, still answers as saved. A source pin then keeps the metric in the index's module only.
- **Limits:** practice 10 to 300 minutes, the others 1 to 300.
- **Until H8b, a practice needs its minutes.** The old index covers only timed ones, so an old page could put a timed practice beside an untimed one. With minutes required, the index guards every practice against every writer, old or new, and a second answers `day_taken`. The other activities can be untimed from the start.
- **Blank never deletes from H6 on.** On a practice it asks for the minutes until H8b, and means "not timed" after. Removing is its own button, which ships with it. An old page still sends the old form, and its blank still deletes, as that page says. The old action stays one deploy longer. **The words until H8b:** "Type the minutes. To remove this practice, use Remove.", and for a second, "One practice a day for now. Change the one that's here."
- **The same tap twice makes one** (LG1), by its id. An id already used for another group, athlete or day answers `not_found`, here and for a forgotten set. Two phones logging one practice make two after H8b, and either can be removed.
- **H8b's code goes live only after its migration is seen applied,** or a second practice would meet an index the app no longer answers for. The drop takes a full lock on `entries` for a moment, so it follows R1's header: both timeouts, outside logging hours, the written Squawk reason, and a runbook line. After H8b the older app can't guard a double tap, which the spec accepts.

### Actions and their limits

| Action                                                 | Rate limit             | In one call                 |
| ------------------------------------------------------ | ---------------------- | --------------------------- |
| `addForgottenSets`                                     | `ROW_WRITE_RATE_LIMIT` | A named maximum in `shared` |
| `logUnplannedSet`, `logActivity`                       | `ROW_WRITE_RATE_LIMIT` | One                         |
| `amendUnplannedSet`, `amendActivity`, remove, Put back | `MUTATION_RATE_LIMIT`  | `HIDE_ROW_MAX` for a list   |

Each joins `test/action-matrix.ts`, and SECURITY.md's list of what is limited changes in the same PR.

### The export

**Two new files, each in the PR that first stores something:** `unplanned/<athlete>/<month>.csv` (H5) and `activities/<athlete>/<month>.csv` (H6). They join S4's one list of files, or today's `buildExportZip` if S4 isn't there yet.

- **`strength-log` leaves out unplanned sets, and `checkins` leaves out new activities,** by the same predicates the new files use, practice excepted (next point). A new activity is a type on the list **and** either its own minutes metric or none with unit `bool`. So old conditioning rows, some of which hold a count and not minutes, stay where they are.
- **Practice stays in `checkins.csv`.** A practice with minutes writes the bytes it writes today, a second one adds a row, and an untimed one says `bool` and 1. So the frozen bytes hold (EX1). **The activities file lists each practice too,** chosen by its type, with its "completed" tick once S6 has one, and the zip's README says a practice is in both. That makes practice the one exception to "exactly one file" _(the spec's owner, 2026-12-29)_.
- **Before H5, the golden's fixture gains** an old session with no workout and both kinds of old conditioning row. Then H5 and H6 add an unplanned set and a walk, and today's bytes don't move.
- **Exercise names go through `csvRow`,** with the formula test.

### Old days

From R8, H9's screens are the first time every past day can be changed, so its words matter more than its controls.

- **Each set, activity and weigh-in opens a sheet** with its numbers, **Save** and **Delete** (**Un-tick** for a program set in its first seven days). Before R8 only H4's rows open.
- **The delete sheet** is a step in the sheet already open:
  - "Delete this walk?", or "Delete set 3 of Goblet squat?" once its seven days are over, then whose, which day and the numbers;
  - the streak. While the day is open, for a walk or an extra: "Tue, Jan 5 will count as missed. The streak goes from 12 days to 3. Put it back by the end of Tue, Jan 12 for the day to count again." Once settled: "This day's streak result is final, so this doesn't change it." **That date is the server's, never the day plus seven,** and is not the 30-day one;
  - "Any adult in the group can put it back until Mon, Feb 8. Then it is erased."
  - for a last set, that the workout and its notes leave History and come back with it;
  - from R9 on, "Admins can see whose sign-in deleted it.";
  - **Delete** and **Keep it**.
- **A deleted record keeps its place:** "Set 3 · Deleted", with **Put back** for every adult. No number, and not who. An un-ticked program set stays a plain row to tick for its first seven days. After that it reads "Set 3 · Un-ticked", with Put back, and the owners' list says "Un-ticked" too. Un-tick is offered for those seven days, and Delete after them, never both.
- **Put back never overwrites, for any kind,** and the restore's option to replace the live one is removed (R5). No screen uses it. On `slot_taken` it says another is there and to delete that one first. The panel dropped the choice for weigh-ins: a deleted row shows no number, so nobody could choose.
- **On a day with two versions,** putting back a set that the picked one doesn't hold answers `started`, and says which version the day has and which the set belongs to. H9's UX pass words it.
- **A cleared day is one line,** with the count, the date and **Restore all**, and no row for each record. It asks for the word `clear`, removes training only, and says how many weigh-ins stay. Old check-ins that aren't training stay too, and no screen here shows them. Where some can't come back, it says how many did and which didn't.
- **Weigh-ins have one row for each slot,** always in the order Weight, Before practice, After practice, Before bed. A live one has its value and **Change**; a deleted one says so in its place, with **Put back**. Deleting either practice weigh-in removes the Practice difference line.
- **Empty never deletes in a sheet.** An empty weigh-in is refused: "Type a weight, or use Delete." Minutes are marked optional: "Leave it empty if nobody timed it. To remove this practice, use Delete." **A practice marked completed in place of a workout keeps its minutes,** from 10 to 300: blank or outside that answers `bad_value` at any age (PG24). S6's I4 adds that refusal and its words. Today's inline weigh-in keeps its blank ✓.
- **Archived athletes:** older days stay closed, with a line saying so, and no Put back. Changing a weigh-in's or practice's number today or yesterday stays, as on `main`.

### Deleted records

- **Owners only, checked in the read itself:** it takes `OwnerScope`, and its query carries the owner condition, with a mutation. A Member gets nothing and no link, and the page answers as one that isn't there.
- **Each row:** the athlete, the day, the kind, the movement or activity, who deleted it, when it goes, and **Restore**. No number and no note. A cleared day is one row, "Whole day, 20 records", with **Restore all**. F0's PR 8 takes that into the shape.
- **A record past its end and not yet erased stays on the list,** as "Being erased", with no Restore. If the purge fails, owners can see what is still held.
- **Who** is "Signed in: Admin, joined Dec 3", "Someone no longer in the group", or "Not recorded". Someone who left and joined again is shown as the group lists them now. The read makes those words, and a test searches the page's payload for the login, a value and a note.
- **Soonest to go first, 50 a page,** with **Show more**. The cursor is the delete's token and the public id.
- **Restoring from here** uses the day page's action, with that record's day. The row stays, its button becomes the result, and focus goes to that text, so a repeated Enter never restores the next person's record.
- **An archived athlete's record** can be put back here (part 1, decision 1). The row says "Athlete One (archived)". Afterwards: "Restored to Tue, Mar 3. They are archived, so to change or delete it, restore them in Group settings." If its place is taken, it says that and links to the same setting.
- **What an operator's correction hid** shows as "Not recorded" with Restore, since nothing marks it. A correction that must not be undone has to erase.

## Screens and access

| Screen          | Route                        | At 360px                                                                                                                                      |
| --------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| History         | `/p/[profileId]/history`     | Month headings, then full-width cards, each one link to its day. The athlete switcher stays. **Show older** moves focus to the first new card |
| Forgotten sets  | A step on the old day's page | Entered and left by a button; four columns take 204 of 302px and leave 98 for Previous; the ✓ is about 50px                                   |
| Log something   | A sheet on Today             | One choice, then its form; minutes `inputmode="numeric"`                                                                                      |
| An old day      | `/p/[profileId]?d=`          | Rows are buttons of at least 44px; Save and Delete are apart; "added late" may push Change to a second line                                   |
| Deleted records | In the group's settings      | Each record stacks: what, when it goes, then a full-width **Restore**. The link shows the count                                               |

- **Coming back lands on the same card** (AX6). The address holds how many pages are shown, up to a limit, and the card. If the card is gone, focus goes to the next one and says so. **Show older** adds one page. Coming back reads those pages in one request.
- **"Forgot to log something?"** lists each workout of the last seven days with sets missing, linked to its day. History alone can't: a day with nothing logged has no card. H3b's read supplies it.
- **The old day's notice** changes with H4: "Sets done on this day but not logged can be added until Tue, Jan 12." It adds that the program's sets can be changed or un-ticked, and that extras, practices and weigh-ins can't yet. From day 8 it says the day is closed. H9 replaces it again.
- **The adding step says** "✓ with the boxes empty saves the numbers shown in them, so type over them if it was different. Each set keeps that date and is marked added late." Each ✓ saves by itself; **Done adding** only leaves. The question about a weight far above usual applies, and so does S4's about an unlikely number of reps or seconds (LG8), once that ships. It covers H9's corrections too.
- **"Log something else":**
  - Practice stays its own button on Today, one tap away as it is now.
  - Strength is "Strength, not in a program" everywhere, and is hidden while a workout is due, with a pointer to Extras, as the prototype has it.
  - H7's UX pass draws what isn't drawn: an exercise picked and nothing logged, a second exercise, and coming back tomorrow. Nothing is saved until the first ✓.
- **No date is a link's only name.** A card's link reads "Upper A, Tuesday 3 March 2026, 8 of 9 sets".
- **Empty states:** a new athlete's History says what will appear and links to Today. Deleted records says nothing is waiting.
- **After a save that is interrupted, nothing shows as saved** (LG6). The form keeps what was typed and its id, and sends the same id again.
- **History and Deleted records are dynamic and never cached** across people.
- **What axe doesn't check,** listed in each screen's PR: 44px on the links, the keyboard order, focus after Save, Delete and Put back, and an announcement region that is there before its text changes.

## Data and privacy

| New data                                      | Who sees it | Kept       | Leaves in                       |
| --------------------------------------------- | ----------- | ---------- | ------------------------------- |
| A workout outside a program                   | The group   | As any log | `unplanned`, and the full copy  |
| Walk, mobility, competition, and conditioning | The group   | As any log | `activities`, and the full copy |

- **History stores nothing.** It does put years of an athlete's training one tap away from every adult in the group, and from anyone holding a signed-in phone. Each day can be opened today, one at a time. H2 adds the view to the inventory.
- **No free text is added.** An activity is a type and minutes, with no name and no note.
- **The inventory rows and the notice's list of what can be logged** change in H5's and H6's PRs, before the first row. **H6's also rewrites the notice's sentence on clearing a practice,** which would be false once it has Remove and Undo. H7's says these can be removed, with an Undo, on the same day or the next, and stay in the database until part 1's switch.
- **Erasure:** no new table. Both kinds sit in `sessions` and `entries`, which the graph has.

## Tests

| Criterion                   | Where it is proved                                                                                                                                                                                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| LG1                         | H5 and H6: every program archived, then a set and a practice, today and yesterday; one id twice. **The second practice is H8b's.** `db:concurrency`: two first sets of one session; removing the last unplanned set against a new one; two untimed practices after H8b                                             |
| LG2, ST7                    | Seven and eight days back in the group's zone, for each of ST21's fixtures, **and with no zone, and one set inside the week**; nothing logged, one set logged, nothing due, only the sets of a replacement taken off; the late mark. Three sets with the middle one refused, sent twice; a `retry` that saves none |
| PG25                        | With S6's I2: a forgotten set and a re-tick choose the version at 2 and 7 days back, and answer `closed_day` at 8; the other version answers `started` until the last set is un-ticked                                                                                                                             |
| LG3                         | H3a: changed, un-ticked and re-ticked at 2 and 7 days back, refused at 8; the program edited in between. An on-time set comes back on time with its number; so does the only set of a workout that wasn't due                                                                                                      |
| ST11, ST17, ST18, ST22, GR4 | **`openOldDay`, in H3a:** an athlete 400 days behind; a write held past midnight, both ways, and a zone override; `bringUpToDate` throws, for the old day and for today; a membership ended between the request and the write. Mutations: `bringUpToDate`, the membership check and the day read after the lock    |
| LG6                         | For each kind of id, in `db:verify`: one held by another group, athlete or day; the answer is lost and the same form is sent again; a second unplanned set sent before the first answer. One browser test                                                                                                          |
| HP1, HP7                    | Each kind of day, with an all-un-ticked workout, an old session and an old set; 31 records with one creation time across a page's edge, and an extras card on that edge; the three timing runs                                                                                                                     |
| HP9                         | H9 and H10: two weigh-ins at different times of one day. Deleting one leaves the other; Deleted records lists each on its own; clearing the day, today or older, leaves both, and an old check-in                                                                                                                  |
| ST2                         | An activity with a workout still owed: the day is missed, and the page says so                                                                                                                                                                                                                                     |
| LG7                         | `deletedRecords` as an owner, a Member, a removed owner, an ended owner row beside a live member row, and another group's owner; before its end, after it with the purge held, and once erased; the payload                                                                                                        |
| EX1                         | The golden, with the old and new kinds in the fixture; every live record in exactly one file, practice excepted                                                                                                                                                                                                    |
| GR1                         | Another group's athlete, session and record ids on each route and action, answered as a random id is; a cursor naming another group's record gives the same bytes as a made-up one                                                                                                                                 |
| AX1, AX2, AX3, AX6          | axe in both themes at 360px, and at 320px with 200% text; the keyboard path of each flow; what was typed survives a trip to sign in; coming back to a card on page 3, and to one that is gone                                                                                                                      |
| CD5                         | The last deploy's writers and proofs against H8b. [CD5's run](./beta1-g2-cd5-last-deploy-run.md) does it in CI; H8a already lets the proofs and writers accept the index there or gone                                                                                                                             |

**One browser test for each flow a person would miss:** look back and open a day; add a forgotten set; delete, put back; log a walk. The rest are unit and `db:verify` tests.

## Rollout

- **H1 to H8b** need no switch. The late mark is stored from H3b, so its inventory row (R1) is there first.
- **Once an unplanned set or a new activity is logged, going back past H5 or H6 hides it** from that day's page. Nothing is lost. The spec's answer is to fix forward.
- **H9 is merged before R8, which shows it. H10 comes after R8,** and shows who from R9.

## Out of scope

- A practice standing in for a workout, and its "completed" tick: S6.
- A group's own activities: `ACT-1`.
- Search, filters or "jump to a month" in History; the week strip the first prototype drew.
- Planning a future day.

## Open questions

1. **One History card for a day's extras?** **Recommended: yes,** called "Extras", with its count and movements. The spec has one card for each workout or activity and doesn't name extras.

## Review-response log

**Lenses:** `security-reviewer`, `privacy-reviewer`, `correctness-reviewer`, and `ux-reviewer` once, all three sub-lenses: the screens had their full panel on the prototype. One external read covers both parts.

`ID-1`'s six items, and the re-check of the fixes, are in part 1's log, for both parts.

### Panel, round 1 (2026-12-29, at `8a1ffa36e`)

> Panel cost: correctness 319k · 13m, security 227k · 9m and privacy 186k · 7m (both parts), ux 226k · 4m.
> Models: high-stakes access and stored data · correctness: fable, security: fable, privacy: fable, ux: opus.

| #      | Finding (short)                                                                                         | Verdict             | Resolution                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------- |
| B1, P0 | A forgotten set, a walk or a practice could be added weeks before it could be removed (ux, correctness) | **accepted**        | H3a before H3b; H5 and H6 bring remove and Undo                             |
| B2, P0 | An untimed practice slips past the old index (Codex, correctness)                                       | **accepted**        | A practice needs its minutes until H8b, so no second guard is needed        |
| B3     | H3 used a helper that shipped after S2 (Codex)                                                          | **accepted**        | H3a builds `openOldDay`                                                     |
| B4     | Forgotten sets assumed a saved copy of the plan (Codex, correctness)                                    | **accepted**        | Dated facts; an empty ✓ never fills a target that may have changed          |
| B5     | An unplanned session's rules disagreed once deleted; no row shape (correctness, security)               | **accepted**        | One lookup; `unplannedSetOf`                                                |
| B6     | A caller's session id on an index across groups (security)                                              | **accepted**        | One scoped search, used twice, with proofs                                  |
| B7     | "Metric to type" named no place (correctness)                                                           | **accepted**        | Listed, with a source pin                                                   |
| B8     | History's common path wasn't timed; empty workouts got a card (correctness, privacy)                    | **accepted**        | "At least one live set"; three fixtures                                     |
| B9     | The proofs name the index the migration drops (correctness)                                             | **accepted**        | H8a, then H8b                                                               |
| B10    | One bad set rolls back the rest (correctness)                                                           | **accepted**        | A savepoint for each set                                                    |
| B11    | Expired records missing from the owners' list (Codex, privacy)                                          | **accepted**        | "Being erased", with no Restore                                             |
| B12    | Two dates in the delete sheet; weigh-in rows; a cleared day as one item (ux)                            | **accepted**        | § Old days                                                                  |
| B13    | "Log something else"; the forgotten list's data; the card; coming back; focus (ux)                      | **accepted**        | § Screens and access. H7 has its own UX pass                                |
| B14    | Export predicates, cursors, limits (correctness, db, security)                                          | **accepted**, at P2 | In each section                                                             |
| B15    | Ask "2 minutes, or 2 hours?" for 1 to 5 minutes (ux)                                                    | **rejected**        | A question on every short record to catch a rare slip that one Change fixes |
| B16    | "Jump to a month" (ux)                                                                                  | **filed**           | Tech debt. Month headings come first                                        |
