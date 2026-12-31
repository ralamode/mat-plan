# Beta 1, gate 2, S5: what was done last time, and a note on an exercise

> **Status: reviewed; the maintainer answered its five questions on 2026-12-24 (§ Decided).** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Deltas 1 and 2.
> Shapes: [F0's plan](./beta1-g2-f0-contract.md), PR 8. Screens: F0's PR 11, drawn in #1225 and approved _(maintainer, 2026-12-24)_, then gate 2's prototype, `docs/prototypes/beta-1/g2/feel-first.html` (#1235), signed off _(maintainer, 2026-12-29)_, which governs where the two differ. No code ships with this plan.

## Goal

While logging an exercise, a person can open **Last time** and see the last earlier day it was done: every set as it was logged, and a link to that day. They can also
leave a short **note** on an exercise, such as which kettlebell was used, and anyone in the group can read, change or remove it.

**Two halves that ship apart.** Last time shows what the app already stores. The note stores something new that people type about an athlete, often a minor, so it waits
for more: the clean-up that erases deleted records, the notice, and telling each adult.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs5`.
- **Waits for:** F0's PRs 8 and 11, and its turn on the day page, after S1's number and G1b's weight screens. The note also waits for S3's purge.
- **Next:** the exit chunk, whose end-to-end fixture includes both halves, with made-up notes only.
- _Roadmap alignment (2026-12-24): advances `BETA1-G2`; settles `V1-9a`, whose plan to reuse `entries.notes` the spec replaced, and the tech-debt row "A program can ask the athlete to note something". Who
  may read a note once an athlete changes household is `ID-1`'s. Checked against the public rows of `plan.md`, `roadmap.md` and `tech-debt.md` only._

## What `main` has today

Read at `2557a7919`.

- **Previous looks back set by set.** `previousRows` (`packages/db/src/queries/day/previous.ts`) finds, for each movement **and set number**, the latest earlier day with that set. Set 3 can come from an older day than
  set 1, and nothing says so. It reads program rows only, and takes values as logged: it does not look at `no_copy`.
- **It is part of the day page's 20 statements** (`day-page.reads.test.ts`), and runs only on a day that can be written.
- **A hidden session frees its place.** The unique index on athlete, day and workout covers live sessions only, and a ✓ makes a new session when it finds no live one (`writers/day/log-row.ts`). Nothing on `main` hides a session
  yet, so this has not mattered. For notes it does.
- **An archived athlete's day refuses every write,** and still opens and exports.
- **There is no item note.** `entries.notes` sits on one set, so un-ticking that set would take the note with it.
- **`csvRow` already writes a formula-like cell as text,** and throws on a line break.
- **A failed write's error can hold what was typed.** `quiet-db-errors.ts` strips it, for the call it wraps and no other.

## The PRs

| #   | PR                           | Holds                                                                                                                                                                                                                                                                       | Owner                      | Waits for                                                  |
| --- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ---------------------------------------------------------- |
| 1   | Last time, read              | `lastTime` replaces `previousRows`: the summary on the day read, and the detail for one item. LT1, LT2's read, LT3, HP7's first measurement                                                                                                                                 | Contract owner             | F0 8; G1b's R1, R3 and R18; chunk 2w's extras              |
| 2   | Last time's route            | The Route Handler and its DAL function, and `SECURITY.md`'s lines for it. HP7 for the detail                                                                                                                                                                                | Contract owner             | 1                                                          |
| 3   | Last time, on screen         | The button and the sheet, with loading, failed and none; Previous's date; the link and its warning; end-to-end. LT4, AX1, AX2                                                                                                                                               | L                          | 2; the maintainer's yes to the page; the day page's turn   |
| 4   | Migration: item notes        | `item_notes`, `item_note_removals` and everything § Erasing lists for them; their inventory rows                                                                                                                                                                            | A                          | The queue; S3's purge migration                            |
| 5   | The note's writers and reads | `setItemNote` and `removeItemNote` in the database and DAL layers, **with no action yet**; the note on the day read and in the detail; the export file; the purge deletes notes and marks; the runbook's steps; the inventory's reads, export and retention lines. LT6, LT7 | Contract owner             | 4 applied; S3's session delete and purge **in production** |
| 6   | The notice                   | The words in § The notice, and the step for telling people                                                                                                                                                                                                                  | Owner of `docs/privacy/`   | 5                                                          |
| 7   | The note shown, and Remove   | The note under its item, a closed day's card for it, Remove with its question, and asking again on `stale`, and the lines on un-tick and Clear this day                                                                                                                     | L, with the contract owner | 3, 5; the maintainer's yes to the page                     |
| 8   | Writing a note               | The save action, More, the field, asking before it replaces; end-to-end. LT5                                                                                                                                                                                                | L, with the contract owner | 7; **6 live and every adult told**                         |

**Eight, one more than the spec's 5 to 7.** Remove ships a deploy ahead of writing, so that undoing the last PR never leaves notes that nobody can remove. An index, if the measurement asks for one, is a ninth.

**A Server Action is a public address as soon as a page ships it.** So the save comes last. Until PR 8 nobody can store a note, even by calling the app directly.

## Last time

### One day for each exercise

`lastTime` finds, for each movement on the page, **the latest training date before the page's own day with a live, done record of it,** then that day's records. It looks by `movement_id`, so a rename, a new program or work outside a
program changes nothing (LT1).

- **"Before" means `activity_date` before the day being viewed,** in both the summary and the detail: not before today, and never a time stamp. A set for Monday typed on Wednesday is Monday's.
- **Every kind of record counts,** each shown as it was logged: a program set by its number; an extra as "3 × 10" or a plain ✓; an old strength entry with all of its sets, in order. Skipped sets don't count. The detail reads `readLiveSets`, because `readRowValues`
  throws on an entry with several sets.
- **Same-day sessions stay apart,** in the order they were created, then by id, each headed by its frozen workout name. One session with the exercise twice shows two blocks, told apart by `programItemKey`. An entry with no session is a block of its own.
  **Recorded limit:** two purged prescriptions of one movement in one session share a block, as on the day page.
- **The answer never carries the old typed movement name.** The sheet's title is the name on today's page, so a name replaced on request can't come back through it.

### Previous changes, and people will see it

The spec says a row's Previous comes from `lastTime`. So all of an exercise's Previous come from **one day**: the latest earlier day it was done **in a program**. Sets logged in a workout that stood in for another, and was then taken off, still count: Delta 2 (item 5) makes them independent activity for the streak, but they were logged from a program's workout and keep their set numbers.

- **Why only in a program:** an extra has no set numbers, and may have no weight. Three sets of 45 lb on Tuesday and an extra 3 × 10 on Saturday would make every Previous read "no weight × 10". So the summary carries two answers from one query: the day the sheet
  opens on, and the day Previous is from. They are usually the same.
- **What is lost:** after a short day, the later sets have no Previous, where `main` shows an older week's. Until S4's history, that older number is only on that day's own page, found by going back day by day.
- **What makes that readable:** Previous's date is said once for the item, not in each cell. An empty cell beside a filled one says "not done that day" to a screen reader.
- **Two blocks that day:** Previous is the one logged first, whole. `main` can mix them, set by set.

This changes a shipped screen, and the maintainer agreed to it (§ Decided, 1).

### What is shown, and what is offered

They are different values, and S5 adds no second rule for either:

- **Shown:** Previous and the sheet show the day as logged, a far weight someone kept included. A number nobody recorded reads as not recorded, never as 0.
- **Offered:** what an untouched field takes is G1b's: R1 decides the fill and its source, R3 the past weight it may use, R18 whether an extra counts. LT2 is proved on the value the field **really** takes, not only on R3's.
- **When they are from different days, the field says which day,** before ✓: "Empty = 50 lb, from Tue, Dec 1", never "as last time" for a day the sheet doesn't show. So the offered value's day travels with the page. That is a request to R3 and W2.
- **The sheet has no "use this" button,** and opening it is a `GET` that writes nothing. A best never appears here (HP8).

### The queries

- **One query for any number of items,** plus the two that read the sets, as today. The page stays at the count it has when PR 1 starts, which G1b and S1 may have moved from 20.
- **It must not walk an athlete's whole history to learn that an exercise is new.** PR 1 measures twelve exercises, four never logged, against five years on real Postgres in the ledger's protocol. PR 2 measures the detail, and PR 5 measures it again with notes.
- **If the summary is over 300 ms at p95,** lane A adds one index in a PR of its own, before PR 1, and it is measured again: `idx_entries_profile_movement_date` on `entries (profile_id, movement_id, activity_date)` where `movement_id IS NOT NULL AND deleted_at IS NULL`. The query
  states both conditions, so the planner can use it. `entries` already has 15 indexes and every ✓ writes it, so that PR says why a sixteenth is worth it, with the row count and lock time. S4 uses this same one.

### The route

`GET /p/[profileId]/last-time`, with the page's day and one item's public id.

- **All three are parsed before any query.** A malformed one, an unknown one and another group's all get the same `404`, byte for byte. Hit or miss, `Cache-Control: private, no-store`.
- The DAL checks the member's own group. The detail read goes through `quietDbErrors`; the athlete lookup is `main`'s.
- An athlete or a prescription from another group is reported as ADR 0006 asks. A movement is answered and not reported: most are shared catalog ids. **Recorded limit:** a guess at another group's own movement leaves no signal.
- Its address holds two ids and a day, and nothing typed. The inventory's line on the host's request log gains the item's id.
- No rate limit, as the how-to route has none. `SECURITY.md` says so.

## The note

### Which exercise, on which day

One note for each item in a session. The migration's columns:

| Column                     | Holds                                                                                                                                                                                                                  |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                       | Internal key                                                                                                                                                                                                           |
| `session_id`               | The session. NOT NULL, no action on delete                                                                                                                                                                             |
| `movement_id`              | The movement. NOT NULL, no action on delete, indexed. So the item keeps its name once its place in the program is gone                                                                                                 |
| `item_key`                 | uuid, NOT NULL. The prescription's public id or, with no prescription, the movement's. No foreign key                                                                                                                  |
| `body`                     | Text, NOT NULL. A check holds 1 to 500 characters, not blank and no control character, written as explicit code points, since a named class can differ between databases; a proof pins the 500 to `FREE_TEXT_NOTE_MAX` |
| `save_client_id`           | The last save's id. NOT NULL. No read returns it. **Not unique:** see below                                                                                                                                            |
| `first_save_client_id`     | The id of the save that made the note. NOT NULL, written once and never changed. No read returns it: only Remove reads it, for the mark below                                                                          |
| `created_at`, `updated_at` | Written out, **not** the shared `timestamps`, which brings `deleted_at`                                                                                                                                                |

Unique on `(session_id, item_key)`, which also covers `session_id`.

**A removed note leaves a mark** (the spec's Delta 4, item 5), in a second table of the same migration, `item_note_removals`: `id`; `session_id`, NOT NULL, no action on delete; and `save_client_id`, NOT NULL: the removed note's `first_save_client_id`, the save that made it. Only that save sends `null` as its version, so only its late copy can find no note and nothing to compare; a later save's copy finds its note gone and answers `stale` already. Unique on `(session_id, save_client_id)`, which also covers `session_id`. No words, no item, no time and no login: it only lets the writer know that save again.

- **No `profile_id`,** though the sketch's key names the athlete. The session already names them, and a second copy could disagree.
- **`item_key` is a stored id, not a reference.** The same exercise can be in a workout twice, so the movement alone isn't enough, and a set-null reference would leave two such notes with nothing to tell them apart.
- **`item_key` is also the note's address.** The day read returns it with the note, and Change and Remove send it back. Once an exercise leaves the workout, the page no longer has its prescription's id, so without this a note on it could never be removed.
- **Where it shows:** on the item with that prescription, live or removed; once the prescription is purged, on that movement's removed item. Two notes that land on one item both show, oldest first, each with its own Change and Remove.
- **No `deleted_at`.** Remove is a `DELETE` (LT7).
- **`save_client_id` isn't unique,** against the repo's rule for a new `client_id`. It is not the row's identity: it changes at each save, and only tells a repeat of the last save from a new one. Its docblock says so.

### Whose note

`item_key` is not one household's: a catalog movement has the same id in every group, and siblings can share a program. **The session is the whole boundary.**

- **Writers** find the session in one statement, by its public id **and** the athlete already found through `isLiveProfile` and the caller's scope. A miss is `not_found` and locks nothing. The day is the session's own, and the movement comes from the item, never from the caller.
- **Reads,** all three (day page, detail, export), take a note only when its session is **this athlete's and live**.
- **Creating** a note needs the item to belong to that session's workout, live or logged. **Changing or removing** one needs only that the note is there, in that athlete's session.
- A session from another group is `not_found`, and gains a kind in ADR 0006's report, which is never handed the note's text.

### Saving and removing

- **`setItemNote`** makes or replaces the note. **`removeItemNote`** deletes it, and answers `ok` when it is already gone. Any adult in the group may do either. Neither replaces or removes words its sender has not seen. Remove also erases a note hidden with its session, when a page opened earlier still shows it; no page offers it afterwards. The notice's row says nobody can remove a hidden note, which is untrue in that one case. Its words are the maintainer's, so they are asked about it before PR 4. How long a removed note's save id stays is settled (§ Erasing).
- **When someone else got there first, the app asks** (§ Decided, 5). The day read gives each note's `updated_at` as its version, in the form `saveWorkout`'s `editVersion` has: UTC text, six digits, compared as text. A save sends the version it saw, or `null` when it saw no note; Remove always sends one. Both are required from the first deploy.
  - **The version is the one shown when the field, or Remove's question, opened.** Every ✓ refreshes the page, so a newer note can arrive while someone types. It does not move the version: only showing that note and asking does.
  - **The stored version differs, or the note a save saw is gone:** nothing is written and the answer is `stale`. It carries no words, so LT6 holds as written. The action refreshes the page in the same response, as an `ok` does, and the note that is there now arrives through the day read, which never returns a hidden one.
  - **The screen keeps what was typed,** shows the newer note, and offers to replace it or keep it. Replacing is a new save that sends the version just shown, so a third person's change asks again. If the note was removed meanwhile, it says so and offers to save anyway. The item stays listed while its field is open; where a new note can't be made, the words stay there to copy.
  - **Remove asks again in the same way.** Its `stale` always means the note still exists. If the page then has none, its workout's entries were deleted, and the screen says the note is hidden with them, comes back if anything in that workout is logged again, and is erased after 30 days if nothing is.
  - **Each write takes `clock_timestamp()` once** for `updated_at`, so two saves never share a version. No column is added.
- **The order:** a lock timeout; the athlete `FOR SHARE`; the movement `FOR KEY SHARE`; the session `FOR NO KEY UPDATE`; **then a repeat; then, for a save, the live-record check; then the version.** A stronger lock on the session would hold up every ✓ in it.
- **A repeat** is the last save's id with the same words: `ok`, and nothing is written, even if the workout has been un-ticked since. The same id with other words is a new save. Trying again with unchanged words keeps the id, so nobody is shown their own words as someone else's.
- **`not_started`:** the session has no live record. The screen says so inside More before anyone types, and the server decides.
- **Against an un-tick of the last set:** whichever takes the session first wins. If the save is first it answers `ok`, and the note is then hidden with the session. If the un-tick is first, the save answers `not_started`.
- **Which days:** any day whose session has a live record, like a correction (ADR 0008, Amendment 3). A sentence about a teenager that should not be there has to be removable next month too.
- **An archived athlete:** Remove works; saving is refused, as every write is. Otherwise a Member could not take down a note about an archived athlete at all.
- **The words:** one line, by the shared rule every program note uses (`packages/shared/src/program/pieces.ts`), parsed again in the writer. A line break in the database would stop every export of that month. The field turns a line break or a tab into a space **as it is typed
  or pasted**, so what is seen is what is saved. Blank is refused: Remove is its own button.
- **A first save sent again after its note was removed is refused** _(ADR 0010; the spec's Delta 4, item 5)_. The page saw no note, and there is none, so the version can't tell it from a new save. `removeItemNote` stores the removed note's `first_save_client_id` in `item_note_removals`, in the transaction that deletes the note, `ON CONFLICT DO NOTHING`. A save that sends `null` as its version, with an id marked for that session, answers `stale` and writes nothing, whatever its words; this is the repeat step, before the live-record check. The screen then says the note was removed and offers to save anyway, which sends a new id. Remove of a note already gone stores no mark.
- Both writers go through `quietDbErrors`. No audit row is written.

### Where it shows, and nowhere else

| Place                                                                    | The note                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| The day page, any day                                                    | Yes, under its item, with Add and Change in More, as the prototype shows |
| Last time's sheet                                                        | That day's note, for that exercise                                       |
| The export                                                               | A new file                                                               |
| Progress, the report, audit rows, History's cards, the picker, any error | Never                                                                    |

- **An item with a note and no set logged is still listed on a closed day,** or nobody could remove the note. Its card says "Nothing logged", it counts in neither number of the workout's progress, and its one action is the note's. More on a closed day offers "Add a note" only where
  something is logged.
- **One module reads the table,** and the marks' too, and a test lists the files that may import it: the note's writer and reader, the export, erasure and the purge. The export and the reads never return a mark. Its header says a new entry is a new audience, so the privacy lens and the notice come first (LT6).

### The note waits for S3

- **The purge.** LT7 promises that a deleted session's notes are erased by it, and `main` has none. Otherwise the notice would say a hidden note stays until the group is deleted, and then change. The purge deletes a session once none of its records is left, and PR 5 makes it delete the notes and the removed-note marks first, in the same transaction.
- **A hidden session comes back; a second one is never made.** The spec says so. On `main` a fresh ✓ would find no live session and make another. The note would stay on the hidden one and be purged, while the notice promises it returns. **S3 must un-hide the same row on a ✓ or a restore:** the same occurrence's, since one workout can be on a day twice (Delta 2, item 11). PR 5 does not merge until its
  proof of that is green.

**This makes the note half later than the bar,** which starts after S2. PRs 1 to 3 keep the bar. The maintainer agreed to the wait (§ Decided, 2).

### Erasing

- **A removed-note mark lives as long as its day's session** _(maintainer, 2026-12-30)_: erased with the athlete or the group, or by the purge with a deleted session. The notice gets no new line for it.
- **An athlete or a group:** `item_notes` and `item_note_removals` join `HOUSEHOLD_GRAPH` and `ATHLETE_GRAPH` before `sessions`. With no action on delete, leaving it out makes the erasure fail, so the proof has teeth. A cascade would have hidden the omission.
- **A typed movement removed on request:** a note on it refuses the removal, as a log does. That needs more than `ITEM_EDGES`: the item pre-flight's count, the census of who refers to a movement (`queries/movement-ownership.ts`) and the household pre-flight built on it all learn to count notes. Otherwise the removal stops on a raw database error.
- **The restore tool** (`packages/db/scripts/restore/plan.ts`) must name every graph table. It puts notes and their marks back with their sessions: it exists to undo an erasure made in error.
- **Both by-hand procedures** (a typed item removed, a name replaced) count notes in live and in hidden sessions apart, and say whose. The group edits or removes a live one in the app, and the dry run is repeated. A hidden one waits for the purge, or takes the next bullet's way.
- **A note in a deleted workout** can be erased sooner: restore or log anything in that workout, press Remove, then delete again. The clear and delete dialogs say the whole rule: notes come back, or are erased after 30 days (LT7).
- **A program or a workout removed:** the note stays, on the removed item, and keeps the prescription's id.
- **Restoring the whole database** brings back notes removed since the copy, and nothing recorded which. The runbook's restore section gains a step: tell each group.
- **Moving an athlete to another household:** the note follows its session, and is one more row pointing at the old household's typed movements. `ID-1` owns that question.

### The export and the full copy

- **One new file a month,** `item-notes`, with `date`, `workout`, `exercise` and `note`, through `csvRow` and `csvFile`. `exercise` is the movement's current name. Every note is in a session with a live record, so `loggedMonths` already lists its month. A month without notes gets the header only. Existing files stay
  byte-identical (EX1).
- **In a full copy a note belongs to the athlete whose session it is on,** whoever typed it. It is found through `sessions.profile_id`, hidden sessions included. An owner's copy leaves out an adult athlete's notes, as it does the rest of their record. No copy can list notes by who typed them.

## The notice

**The maintainer agreed to these words on 2026-12-24, and to the 30 days for a hidden note on 2026-12-30. Nothing in `docs/privacy/` changes here.** PR 6 puts them in, with the dates filled in. Any other change to them goes back to the maintainer.

**In "What gets logged", a new bullet:**

> - **A note on an exercise** — a short note someone types about one exercise in one workout, such as which kettlebell was used. It is optional, and the app never fills it in. Anyone signed in to your group, and an athlete holding the phone, can read it, change it or remove it (for an archived athlete, only read and remove it), including people who join
>   later. It stays on that day's page, and it is shown again under Last time when that exercise next comes up, in any program. The app does not record who wrote it, so it stays after the person who typed it leaves the group. **Please don't use it for injuries, illness or anything medical, or to write about someone else.**

**In "How long we keep it", a new row:**

> | A note on an exercise | Until someone removes it, or the athlete or the group is deleted. Removing it deletes it from the database at once, and the app cannot bring it back. A database backup can still hold it for up to 7 days. If we ever had to restore the whole database from one, a note removed since would come back, and we would tell you. An export or full copy made earlier still has it. If everything logged in that workout is deleted, its notes are hidden with it, and nobody can read or remove them. They come back if anything in that workout is restored or logged again; to erase one sooner, do that, remove the note, and delete the workout again. If nothing in that workout is, its notes are erased after 30 days. |

**The dated entry, which is what each adult is sent before notes start:**

> **What changed on [date]**
>
> - **From [start date] you can leave a note on an exercise. Nothing is stored before then.** Everyone in your group can read, change or remove it, including people who join later and an athlete holding the phone. It is shown again when that exercise next comes up. The app does not record who wrote it.
> - **Removing a note erases it at once,** though a database backup can hold it for up to 7 days. Deleting the workout does not: its notes are hidden, come back if anything in it is logged again, and are erased after 30 days if nothing is. Notes are in the export.
> - **Please don't write about injuries, illness or anything medical, or about someone else.** Tell your athletes that others in the group can read it, and ask them not to either.

**Sentences already in the notice that the note makes untrue or incomplete:**

| Where                                          | What it must also say                                                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| "The only ways anything comes out…"            | Removing a note on an exercise is one                                                                                                             |
| "No way to permanently remove one single…"     | A note on an exercise is the exception                                                                                                            |
| "Clear this day": workout names and notes stay | Notes on exercises are hidden with the entries, come back if anything in that workout is logged again, and are erased after 30 days if nothing is |
| "The text boxes have no filter"                | A note on an exercise is one of them                                                                                                              |
| The export's list of files                     | Notes on exercises, in a file of their own                                                                                                        |
| Ids a device makes                             | One for each save of a note                                                                                                                       |
| What stays when an athlete is erased           | "Notes on other athletes' exercises stay, even if they mention the erased athlete. Ask, and we look."                                             |
| What a program's removal keeps                 | Notes on its exercises, each with an id from the removed program                                                                                  |

- **The field says the spec's sentence exactly** (LT5), **then "Not for injuries or illness."** (§ Decided, 4). Both are there before typing, and the field is described by both.
- **"Nothing automatically removes a hidden row"** becomes false when S3's purge runs. That edit is S3's, and PR 5 waits for it.
- **Telling people.** The adults are everyone with a live membership on the day it is sent. Before PR 8 merges, the maintainer writes one line on it, by role and date only: every adult was told on [date], and PR 6 was live first. Names and addresses never enter this repo. Someone who joins later reads the
  notice as it then stands.

## Tests

| Criterion               | Where it is proved                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Must go red when                                                                                                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LT1                     | `db:verify`: a rename, a second program, an extra, a plain ✓, an old entry with three sets, an entry with no session, two sessions in a day, one exercise twice. `created_at` is set by hand to disagree with id order                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | the program-row condition returns to the sheet; the date order flips; sessions merge; the order falls back to id                                                                                                          |
| LT1, which day          | `db:verify`: a set on the viewed day itself, a page for a past day, a Monday set typed on Wednesday                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | the cutoff becomes inclusive, or uses today, or a time stamp                                                                                                                                                              |
| LT1, whose              | `db:verify`: a sibling's and another group's later record never answers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | the athlete condition is dropped                                                                                                                                                                                          |
| Previous                | `db:verify`: a short day after a full one; an extra after a program day; two blocks in a day; once S6 can take a replacement off, one taken off after its sets were logged still supplies it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | it looks back per set; an extra supplies it; blocks mix                                                                                                                                                                   |
| LT2, offered            | On R1's fill: the latest set marked, hidden, unknown, or on a changed basis, an older weight in another unit, and a target that wins; each with the day it is from                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | any one condition is dropped; the source's day is wrong                                                                                                                                                                   |
| LT2, writes nothing     | The route's test counts statements and finds only reads; the sheet's test asserts no action is called                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | a write is planted in the route                                                                                                                                                                                           |
| LT3                     | `day-page.reads.test.ts`: one item and twelve make the same count                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | the lookup runs per item                                                                                                                                                                                                  |
| HP7                     | The ledger's protocol, five years, real Postgres: the summary (PR 1), the detail (PR 2), the detail with notes (PR 5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | the recorded plan no longer uses the index it relied on                                                                                                                                                                   |
| The route               | Each of the three inputs malformed, unknown and another group's: one identical `404`; `no-store` on hit and miss; a planted database error leaves no parameters in the log                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | any miss differs; the header is dropped; the wrapper is removed                                                                                                                                                           |
| LT4, AX1, AX2           | End-to-end: the link's address, the line about typed numbers (only if they are still lost on leaving the day), focus back on the button, axe, 360px, 320px with 200% text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | the link is removed, or the line is while typed numbers are still lost; focus isn't returned                                                                                                                              |
| LT5                     | Component test: the spec's exact sentence and "Not for injuries or illness." are visible before typing, and are the field's description; the field starts empty                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | either sentence moves behind a tap; `aria-describedby` is dropped                                                                                                                                                         |
| LT6                     | One unique string, saved as a note. Then every Progress response, the report, audit rows, the real action and route responses, the console and Sentry's event, after a save, a remove, a `stale` save and Remove, a failed read of the route and export, and a save the **database** refuses. That error is planted with the row in its `detail`, because the writer's own parse stops every bad note before the database. The browser report joins once it exists. **The excusal's half is S2's**                                                                                                                                                                                                                                               | `quietDbErrors` is removed; an unlisted file imports the table; a refusal carries the words                                                                                                                               |
| LT7, removed            | `db:verify`, rows counted in raw SQL: Remove on a live item, on one hidden with its session, from a page opened before the delete, on one edited out of the workout, after its prescription is purged, and for an archived athlete                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Remove asks for a live item; the `DELETE` matches nothing and still answers `ok`                                                                                                                                          |
| LT7, hidden and back    | `db:verify`, for a delete, an un-tick and a clear, with **another live session in the same month**: gone from all three reads; back with a restore, **and with a fresh ✓ under a new id**; erased by the purge                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | the live condition is dropped from any one read; the ✓ makes a second session                                                                                                                                             |
| Whose note              | `db:verify`, two households and two siblings on the same day, all with the same `item_key`: each of the three reads, and each writer given its own athlete with a sibling's or a foreign session, or a foreign prescription or movement. One mutation for each condition                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | that one condition is dropped                                                                                                                                                                                             |
| The actions             | Signed out; a bad body; a repeat leaves `updated_at` as it was; the same id with other words saves; a repeat after the un-tick answers `ok`; **a new note and a change are both refused for an archived athlete**; `stale`, from either action, calls `refresh()` and returns only `ok` and `reason`                                                                                                                                                                                                                                                                                                                                                                                                                                             | the repeat check is removed, or moves after the live check; the archived check is dropped; `stale` returns before the refresh, as `main`'s refusals do, or gains a key                                                    |
| `not_started`, the race | `db:concurrency`: a save against the un-tick of the last set, both orders, each with its stated answer; and a ✓ is not held up by an open save. `db:verify` pins the lock modes and order from source                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | the session lock is removed or becomes `FOR UPDATE`                                                                                                                                                                       |
| Someone got there first | `db:concurrency`: two saves from one version, two first saves, and a save against Remove, each in both orders: one writes, the other answers `stale` and changes nothing, except that Remove of a note already gone answers `ok`. `db:verify`: a Remove with an old version keeps the note; a repeat answers `ok`, not `stale`; two saves in one transaction, `pg_sleep(0.01)` apart because PGlite's clock counts in milliseconds, differ in version; a save from a version set by hand with six non-zero digits is accepted. Component tests, for the save and for Remove: a refresh that brings a newer note while the field or the question is open still sends the old version; on `stale` the typed words stay and the newer note is shown | the version check is dropped from either writer, or moves before the repeat; `now()` replaces `clock_timestamp()`; the version goes through a `Date`; the save reads the page's current version; `stale` clears the field |
| LT8, a first save again | `db:verify`: a first save, Remove, then that save again, same words and others; and a first save, a change, Remove, then the first again: `stale`, nothing written; a new id saves                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | the mark is not stored or not read, holds the last save's id, or is read after the live-record check                                                                                                                      |
| The table               | `db:verify`: no `deleted_at`; a blank body, 501 characters, a line break and a second note on one key are refused; the shared rule and the check give the same answer for U+0009, U+001F, U+007F, U+0085 and U+009F (refused) and U+00A0 and U+2028 (allowed); every note's `item_key` and movement agree                                                                                                                                                                                                                                                                                                                                                                                                                                        | a check or the unique is dropped                                                                                                                                                                                          |
| GR10                    | An athlete and a group each erased with a note and a removed-note mark, and the report's own count of notes; a typed movement with only a note is refused by the pre-flight, by name                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `item_notes` or `item_note_removals` leaves either graph; the pre-flight stops counting notes                                                                                                                             |
| EX1, EX5                | The golden of the whole export; notes starting with `=`, `+`, `-` and `@`, and a tab at `csvRow` itself, since a note can't hold one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | an existing file changes; a cell skips `csvRow`                                                                                                                                                                           |
| CD5                     | The previous deploy's writers, and its proofs of the day, hiding, export and erasure, on the new table. Its proofs that list every table run too: they leave out `item_notes` and say so ([CD5's run](./beta1-g2-cd5-last-deploy-run.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | the new table changes what an old write does                                                                                                                                                                              |

Mutations 230 and 243 patch `previousRows`; PR 1 moves them to `lastTime`, and neither is dropped. **Expected results are written by someone other than the builder,** as the spec's § Acceptance asks.

**Guides and docs owed with the code:** `day-page.md`, `day-writers.md`, `write-path.md`, `delete-and-restore.md`, `erasure.md`, `program-contract.md`, `SECURITY.md`, and the exception for `save_client_id` in `AGENTS.md`'s schema rules.

## Rollout and rollback

- **Last time** has no stored data. Rolling back PR 3 removes the button; rolling back PR 1 brings back the old Previous.
- **The migration only adds a table,** with both timeouts set. Its two references briefly lock `sessions` and `movements`, and its header says so. Nothing reads the table until PR 5.
- **The deploy before PR 4** doesn't know the table. Its erasure would stop on a group with notes, with nothing deleted. No note can exist until four PRs later, and erasures run from `main`.
- **One deploy back from PR 8** stops new notes and keeps Remove. **Once a note is stored, going back past PR 7 is not supported:** fix forward.

## What to check again

**When the spec takes in these answers** (its owner's PR): Delta 1, item 12 no longer says the last save wins; the table of actions gives both note actions `stale`; Delta 1's table of answers says a note's `stale` carries nothing, unlike a workout's; LT5 has the second sentence; the note waits for S3. The spec now has all of these (D31, LT8) except LT5's second sentence, "Not for injuries or illness.", where § Decided is still the newer word.

**When F0's PR 8 lands:** the summary carries two days, the sheet's and Previous's, and the offered value's; the detail names each block's workout and its note; the note's input is `item_key` and the version it saw, and the day read returns both with each note; `stale` is in the save's and Remove's results and carries nothing; one item may have two notes; the walk of private values covers `body` and `save_client_id`; `not_started` is in the save's own
result only.

**When F0's PR 11 lands,** from its draft page (`docs/prototypes/beta-1/g2/progress.html` in #1225, approved 2026-12-24) and gate 2's signed-off prototype:

- Settled by the prototype: Previous's date is on the exercise's "Planned" line ("Previous: Mon, Jan 4"), and a set not done that day shows a dash, read out as "Not done" with the date. A small card shows no line at all for an empty Previous today, so it needs one.
- **The link leaves the page.** The signed-off prototype keeps a number that was typed and not ticked after another day is opened; `main` loses it. If that is built before PR 3, the sheet needs no line about it, and PR 3 drops the line and its test. If it is not, the sheet says above the link: "Numbers you typed and haven't ticked will be cleared." While a ✓ is still saving it says that instead, in the page's words. PR 3 makes rows report typed text, which they don't today.
- Settled by the prototype: last time's note is in the sheet only, under "Note that day".
- An exercise that is only ticked gets More, so it can have a note. G1b's W3 gives it none.
- Which types get the button: a duration card already reads "Last time 5 min".
- The words for `not_started`, for a note changed or removed meanwhile (on a save and on Remove), for Remove, and for un-ticking the last set: that line speaks of the **workout's** notes, not one item's, and covers a note still being typed. The clear and delete dialogs say the whole rule (§ Erasing).
- The closed day's card in § Where it shows.

**When G1b's R1, R3 and R18 land:** that the fill skips what LT2 lists and gives its day; whether an extra's weight is ever offered.

**When chunk 2w's extras land:** answered on `main`: an extra has no session (`packages/db/src/queries/day/extras.ts`), so it takes no note, and More on it doesn't offer one.

**When S3's plan is written:** that a ✓ or a restore un-hides the same session row; that deleting takes entries, then the session; that the purge deletes sessions; the delete dialog's line.

**When S1's plans land:** the runbook step that records when adults were told. If it isn't there, PR 6 adds it.

**ADR 0010:** the note is a logging write that is online only until the ADR's sync exists. The detail is a read a native app can call through the same DAL.

## Not in this plan

Notes on a whole session, a weigh-in or a practice. Who wrote a note. A search over notes. Notes copied with a program (PG6). A note kept on the phone until there is a connection. Any use of a past number beyond G1b's own rule.

## Alternatives refused

- **Keep looking back set by set, and date each Previous.** It keeps set 3's number, and needs a date in a cell about 98px wide. The maintainer chose one day (§ Decided, 1).
- **Send the whole of Last time with the page.** No wait on the tap, but every page load reads twelve exercises' history for a sheet that is rarely opened.
- **Reuse `entries.notes`.** No migration, but un-ticking one set takes the note.
- **Ship the note before S3.** Sooner, with a notice that has to say notes hidden with a workout are never erased.

## Decided

_(maintainer, 2026-12-24; all five as recommended.)_

1. **Previous is from one day.** It may be empty beside a set that wasn't done on the last program day, and the page shows which day it is from. An extra never feeds it.
2. **The note ships after S3's delete and purge run in production,** well after Last time.
3. **The notice's words are as drafted** in § The notice.
4. **The note's field also says "Not for injuries or illness.",** after the spec's own sentence.
5. **When two people edit one note, the second sees the newer note and is asked before replacing it.** The same for Remove, and when the note was removed meanwhile. This replaced "the last save wins" (Delta 1, item 12); the spec has it as D31 and LT8.

## Review-response log

**Round 1, 2026-12-24.** Database safety, privacy and security on Fable; UX, one pass over all three of its lenses; and one external read by Codex, for correctness, because PR 4 is a migration. Three engineering lenses is the cap, so `correctness-reviewer` and `architecture-reviewer`
were not run; Codex's angle was correctness. The screens get their own three-lens UX panel on the prototype.

| Finding                                                                                                            | From                | Verdict                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| BLOCKING: a note can't be removed once its exercise leaves the workout, or Remove says `ok` and it stays           | UX, security, Codex | **Holds.** `item_key` is the note's address; only creating checks the item                                                                  |
| BLOCKING: nothing ties the session to the athlete, and a catalog movement's id is the same in every group          | Security            | **Holds.** § Whose note                                                                                                                     |
| BLOCKING: a fresh ✓ makes a second session, so the note never comes back                                           | Database            | **Holds**, seen in `log-row.ts`. A condition on S3, and a proof                                                                             |
| BLOCKING: notice sentences that are false: where a note is read, "nobody can bring it back", "you can now"         | Privacy             | **Holds.** Reworded                                                                                                                         |
| BLOCKING: nobody can remove a note about an archived athlete                                                       | Privacy             | **Holds.** Remove is allowed there                                                                                                          |
| BLOCKING: an extra replaces every real weight in Previous                                                          | UX                  | **Holds.** Previous is from the last program day                                                                                            |
| BLOCKING: today's reader throws on an entry with several sets, and an extra has no set numbers                     | Codex               | **Holds.** The detail reads `readLiveSets` and shows each kind as logged; extras don't feed Previous                                        |
| BLOCKING: LT2 proved on R3's reference, not on what the field takes                                                | Codex               | **Holds.** Proved on R1's fill                                                                                                              |
| SHOULD: the session lock holds up every ✓; the lock order can deadlock; the race's answers aren't stated           | Database            | **Holds.** Weaker lock, movement first, both answers stated                                                                                 |
| SHOULD: a cascade hides a missing graph entry; the rollback sentence was wrong                                     | Database, privacy   | **Holds.** No action on delete, as `supersets` has                                                                                          |
| SHOULD: the reference to `movements` owes the census, both pre-flights and the restore tool                        | Database            | **Holds.** § Erasing                                                                                                                        |
| SHOULD: the index has no owner or definition                                                                       | Database            | **Holds.** Named, lane A's, in its own PR                                                                                                   |
| SHOULD: CD5 can't pass as worded; the table's own checks have no proof                                             | Database            | **Holds.** Both rows rewritten                                                                                                              |
| SHOULD: reads don't name the athlete; the boundary row can't fail                                                  | Security            | **Holds.** One proof and one mutation for each condition                                                                                    |
| SHOULD: the wrapper's reach, parsing before queries, the words' rule in the writer, reporting a scope miss         | Security            | **Holds.** § The route, § Whose note, § Saving and removing                                                                                 |
| SHOULD: a repeat must be known before the live check                                                               | Codex               | **Holds**, and the spec's order says so                                                                                                     |
| SHOULD: the cutoff, blocks with no session, three measurements, tests that couldn't fail                           | Codex               | **Holds.** All four fixed                                                                                                                   |
| SHOULD: a hidden note can't be erased early; by-hand steps; the full copy's rule; six more notice edits; inventory | Privacy             | **Holds.** § Erasing, § The export, § The notice, PR 5                                                                                      |
| SHOULD: one deploy back leaves notes nobody can remove                                                             | Privacy             | **Holds.** Remove ships first                                                                                                               |
| SHOULD: nothing records that people were told                                                                      | Privacy             | **Holds.** One line on PR 8                                                                                                                 |
| SHOULD: question 1 understated the loss; one "Last time" can mean two days; the link clears typed numbers          | UX                  | **Holds.** Dates are said, and the sheet warns                                                                                              |
| SHOULD: the person typing never sees the request not to write about health                                         | UX                  | **Holds.** The maintainer added the sentence (§ Decided, 4)                                                                                 |
| SHOULD: a closed day's note with no sets has no card                                                               | UX                  | **Holds.** § Where it shows                                                                                                                 |
| SHOULD: someone can erase or overwrite a note they never saw                                                       | UX                  | **Holds.** The maintainer chose to ask first (§ Decided, 5). The prototype's own panel found the same                                       |
| SHOULD: the sheet waits for numbers the page mostly has                                                            | UX                  | **Held at P2.** The page has Previous's sets, which can be from another day. A tech-debt row: show the date and link at once, then the rest |
| NITs: LT6's other ways out, `created_at` in fixtures, un-tick's words, invisible direction characters              | All                 | Taken, except the last: harmless in a file and on the page, and the shared rule's to change                                                 |

**Fixes re-checked, 2026-12-24,** each by the lens that raised it, and Codex's by the database lens. Four new findings, all SHOULD, all hold and are fixed: the plan said older numbers were unreachable, when the day page reaches them; nothing proved that saving is refused for an archived athlete; the check on control characters could differ between databases; and LT6's refused save could no longer reach the database.

**The maintainer's answers re-checked, 2026-12-24,** reading only what they changed, by the database and UX lenses, both on Opus. The database lens then read the fixes and found nothing open.

| Finding                                                                                                                                                                                                                  | From         | Verdict                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | ------------------------------------------------------------------------------------------- |
| SHOULD: a ✓'s refresh can move the version while someone types, so nobody is asked                                                                                                                                       | UX, database | **Holds**, seen in `row-actions.ts`. The version is fixed when the field opens, with a test |
| SHOULD: the proof that two versions differ would be flaky on PGlite, and could not see a lost digit                                                                                                                      | Database     | **Holds.** A pause, and a version set by hand                                               |
| SHOULD: nothing goes red if `stale` doesn't refresh, and `main`'s refusals don't                                                                                                                                         | Database     | **Holds.** In the actions' row                                                              |
| NITs: a lost answer shown as someone else's edit; "removed" said of a hidden note; a card that goes while its field is open; the PRs, LT6's row, the words to settle and the spec's other two places didn't name the ask | Both         | Taken                                                                                       |

**`ID-1`'s six keep-open items.** (1) A login is the principal: a note names no login and no author. (2) Every access through the household scope: both writers, the route and the export take it. (3) Nobody is assumed to have one household: no key or cache names one. (4) No athlete is pinned to a household: the
note's key is its session, though its movement can be the old household's, which `ID-1` already has open. (5) No permission by age: none; the full copy's 18+ rule is the runbook's own. (6) Roles stay a shared list: none is added.

### Checked against the signed-off prototype and Delta 2, 2026-12-29

One lens, correctness, read the plan against `feel-first.html` at `2f4cdddba`, the spec with Delta 2, and `main`. No P0, one P1, six P2. All **hold** and are fixed.

| #    | Finding                                                                                  | Fix                                                                           |
| ---- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| P1-1 | The sheet warned that typed numbers will be cleared; the signed-off prototype keeps them | The line stays only if `main` still loses them when PR 3 is built             |
| P2-1 | The screens were called not approved, and the note's place was left open                 | Both approvals named; the note is under its item, with Add and Change in More |
| P2-2 | It said the spec still lets the last save win                                            | It cites D31 and LT8; only LT5's second sentence is owed                      |
| P2-3 | No test removes a note hidden with its session                                           | Added to LT7's test                                                           |
| P2-4 | Whether an extra has a session was open                                                  | It has none                                                                   |
| P2-5 | Taken-off replacements and a workout twice on one day weren't covered                    | Their sets feed Previous; "the same row" is the same occurrence's             |
| P2-6 | The header cited Delta 1 only                                                            | Deltas 1 and 2                                                                |

The re-check of these fixes, by the same lens: the P1 closed, P0 0, P1 0, P2 4. All four are fixed in a line each and checked by the author: three questions the prototype answers are marked settled; Remove on a hidden note is described, with the notice's one untrue case listed for the maintainer; Previous after a replacement is taken off has a test; the typed-numbers test fails only while the line is owed.

### The two answers of 2026-12-30

The notice's 30 days for a hidden note, and how long a removed note's mark stays _(maintainer, 2026-12-30)_. One lens, privacy, read the edit: P0 0, P1 0, P2 4. All hold and are fixed in a line each: the new row's last sentence, "Clear this day" and the dialogs now carry the 30 days, and the wait on how often the purge runs is gone.
