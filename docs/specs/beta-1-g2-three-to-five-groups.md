---
# The lanes that run at the same time after F0, read by `pnpm guides:check`
# (.claude/skills/write-spec/SKILL.md → Lanes). Lanes L, P and O keep the file lists in
# beta-1-g1-first-invited-family.md; they are not repeated here, so a change has one home. The guard
# compares them with that spec's as well as with each other.
# Not a lane, owned by the contract owner: the paths that spec's frontmatter comment lists, plus
# `packages/shared/src/{streak,history,progress,group}/`, the nav rail, and the picker tile.
lane-h-history:
  - apps/web/app/p/[profileId]/history/
  - apps/web/components/history/
  - apps/web/e2e/history.spec.ts
  - docs/features/history.md
lane-r-progress:
  - apps/web/app/p/[profileId]/progress/
  - apps/web/components/progress/
  - apps/web/e2e/progress.spec.ts
  - docs/features/progress.md
---

# Beta 1, gate 2: three to five invited groups

> **Status: approved. Sized at 103 to 130 PRs, then 110 to 134 once S1 was planned at 20 _(maintainer, 2026-12-23)_, then 112 to 138 with [Delta 2](#delta-2-2026-12-24-the-maintainers-later-decisions) _(maintainer, 2026-12-27)_, then 148 to 158 once S3 to S6 were planned _(maintainer, 2026-12-29)_.** Nothing here is built, and this spec authorizes no
> migration. It pins `main` at `da7a9377a`. The product questions are answered (D25 to D29, and Delta 2).

_Roadmap alignment (2026-12-23): advances `MOT-1`, `V1-16`, `CLONE-1`, `RETIRE-1`, `TGT-1` and the
roles half of `INVITE-1`; places every row the milestone lists as "placed by nothing yet"
(§ Scope register); keeps `ID-1`'s six keep-open items; `BLOCK-1`, `TIMER-1` and `SWAP-1` are
walked at a gate before the contract freezes; `HIST-1` stays deferred. Checked against the
private roadmap through a public-safe brief._

## Goal

Gate 2 takes the app from one invited family to three to five invited groups.

- Every athlete has a streak. Under the default policy a planned rest day never breaks it, and
  training without a program can earn it too. An Admin can excuse a day.
- Every athlete has a **History** of past training and a **Progress** page of plain numbers.
- While logging, a person can see what was done last time and leave a note.
- Programs can be copied, archived and restored, and can rotate through workouts on each athlete's
  own days.
- A second adult is a Member or an Admin, and can be removed.
- Inviting, removing, changing a role, excusing a day, changing the streak policy or time zone,
  exporting, and archiving, restoring or erasing an athlete ask the person to confirm it's them, and
  leave a record that holds no values.

On screen a household is a **Group** and an owner is an **Admin**. Code, tables and the `'owner'`
value keep their names, and this spec uses the code words.

**The rule for scope: defer features, never known compatibility.** Each capability is built in its
smallest complete form, on foundations later work extends without a rewrite.

**Entry.** Building starts once the maintainer has clicked through the one G2 prototype, which joins every
slice's screens, and confirmed it
_(maintainer, 2026-12-24)_; that yes was given on 2026-12-29 (Delta 3). It no longer waits for two weeks of use or the feedback check-in: both still
happen, and what they find becomes a new answer or a new row. Widening to more groups keeps its own
conditions (§ Launch and rollback). The decision records, the lane guards and the prototype may run earlier. G1b's features and G2's
do not wait for each other; their migrations share one queue and their writers one rule (§ Chunks).

## Decisions already made

Attributed _(maintainer, 2026-12-16)_ unless another date is given.

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Two roles, owner and member. A group may have several owners; the last one cannot be removed, demoted or leave                                                                                                                                                                                                                                                                                                                                                                                                        |
| D2  | A member does all ordinary training administration. Only an owner invites, removes, changes a role, exports, erases, archives or restores an athlete, excuses a day, or changes the streak policy or time zone                                                                                                                                                                                                                                                                                                        |
| D3  | One streak per athlete, across every program. It counts forward from the tracking start; no day before it gets a verdict                                                                                                                                                                                                                                                                                                                                                                                              |
| D4  | Two streak policies, set per athlete: **schedule-based** (default) and **daily activity**, where a planned rest day with no activity counts as missed                                                                                                                                                                                                                                                                                                                                                                 |
| D5  | A move is not an excuse _(maintainer, 2026-12-01)_. The destination owes the workout                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D6  | An excusal has one of five reasons, no free text and no health category. Only owners see the reason                                                                                                                                                                                                                                                                                                                                                                                                                   |
| D7  | A time zone is stored per household, with an optional per-athlete override. A device never changes it                                                                                                                                                                                                                                                                                                                                                                                                                 |
| D8  | A closed day is **provisional** until it is **settled**. After that, only an explicit, traced repair changes it                                                                                                                                                                                                                                                                                                                                                                                                       |
| D9  | Work that was done but not logged can be added to an existing workout up to seven days back                                                                                                                                                                                                                                                                                                                                                                                                                           |
| D10 | Every logged record can be corrected or deleted in the app at any age. A deleted one can be restored for 30 days, then is purged                                                                                                                                                                                                                                                                                                                                                                                      |
| D11 | Rotation counts scheduled days, never completed ones. Each assignment has its own place in it, and a weekday change carries on                                                                                                                                                                                                                                                                                                                                                                                        |
| D12 | Archive is reversible and never deletes. There is no program delete                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| D13 | A person may replace one whole workout with another. Finer swaps are `SWAP-1`'s                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| D14 | The item note is optional, visible to the group, and never shown on Progress                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| D15 | The current CSV files do not change. A separate, versioned consistency report is added                                                                                                                                                                                                                                                                                                                                                                                                                                |
| D16 | A library movement can be marked withdrawn for safety. A group can archive only its own movements                                                                                                                                                                                                                                                                                                                                                                                                                     |
| D17 | Ordinary audit rows are kept 90 days, provisionally. The owner-facing audit screen is later                                                                                                                                                                                                                                                                                                                                                                                                                           |
| D18 | Browser error reporting ships only with proof that no personal data leaves. Without it, widening needs an explicit exception                                                                                                                                                                                                                                                                                                                                                                                          |
| D19 | The 13+ tick replaced signed consent. Consent records and consent withdrawal are not built                                                                                                                                                                                                                                                                                                                                                                                                                            |
| D20 | No model authors a load, a target, a verdict or a completion                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| D21 | Confirming it's you, and an audit row, cover excusals, the policy, the zone, archiving or restoring an athlete, as well as the actions on people. Asking for a deletion is confirmed too, and its trace is the deletion record, not an audit row; cancelling one needs no confirmation. For every one of them, confirming is a Google sign-in within the last 10 minutes and a step that shows who and what changes _(maintainer, 2026-12-23)_. A group's **first** zone needs neither: it changes no earlier setting |
| D22 | A changed privacy notice does not ask existing adults to acknowledge it again in the app. The notice, the inventory and the privacy review are done **before** the new processing starts _(maintainer, 2026-12-23)_                                                                                                                                                                                                                                                                                                   |
| D23 | Invitations sent once roles ship join as Member, always. Making someone an Admin is a separate, deliberate step. Adults who joined earlier stay owners _(maintainer, 2026-12-23)_                                                                                                                                                                                                                                                                                                                                     |
| D24 | A day on no program with no activity is missed, under both policies. This changes the 2026-11-14 rule that a day with nothing counting due is neutral                                                                                                                                                                                                                                                                                                                                                                 |
| D25 | A workout that was due on a day with nothing logged may be logged up to seven days later, dated its due day _(maintainer, 2026-12-23)_. This widens D9, which needed something recorded that day                                                                                                                                                                                                                                                                                                                      |
| D26 | A deleted record stores who deleted it, as a link to that person's membership (Delta 3, item 9). Owners see what is waiting to be erased, with Restore _(maintainer, 2026-12-23)_                                                                                                                                                                                                                                                                                                                                     |
| D27 | Someone holding the unlocked phone can pass the check. It is a known limit, accepted for G2 and written down in § Confirm it's you _(maintainer, 2026-12-23)_. It was asked about an emailed code, which G2 no longer uses                                                                                                                                                                                                                                                                                            |
| D28 | A prescribed weight far above what an athlete has logged is confirmed when it is saved. The app never suggests, changes or lowers it _(maintainer, 2026-12-23)_                                                                                                                                                                                                                                                                                                                                                       |
| D29 | The same check runs when an athlete is put on a program or restored, a workout is replaced, a program is copied and switched to, or a target is removed. There it also names any athlete with no history for the exercise. Copying a workout into a program people are already on stays unchecked for now _(maintainer, 2026-12-23)_                                                                                                                                                                                  |
| D30 | A group has at most 100 programs, archived ones included _(maintainer, 2026-12-23)_                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| D31 | Item notes ship only once deleting a record and permanently erasing it both work in production. When two people edit one note, the second sees the newer one and is asked before replacing it _(maintainer, 2026-12-24)_                                                                                                                                                                                                                                                                                              |
| D32 | Weigh-ins on Progress never show a change over the range, for anyone. Every signed-in adult of the group sees the trend _(maintainer, 2026-12-24)_                                                                                                                                                                                                                                                                                                                                                                    |
| D33 | A program can go back from taking turns to set days. Its last saved week comes back, and the page first shows what each athlete would get _(maintainer, 2026-12-24)_                                                                                                                                                                                                                                                                                                                                                  |

### This spec's readings

Each fills room a decision left, and says what changes if it is wrong.

| #   | Reading                                                                                                                                                                                                                                   | If it is wrong                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| R1  | **Recognized rest** is a day when the athlete is on at least one program that schedules a counting workout on some day, and no counting workout is regularly due on this one. Optional or non-counting work on that day does not spoil it | The rest fact in the capture, and its vectors |
| R2  | Withdrawn: there is no emailed code (D21)                                                                                                                                                                                                 | § Confirm it's you                            |
| R3  | A move's reason is seen by the group, as in G1. An excusal's reason is not. Each form says who sees it                                                                                                                                    | One DAL read                                  |
| R4  | Going back to set days asks for a week first when no workout has a day in the kept one. The order is kept, but switching to turns again starts everyone at its first slot                                                                 | The program page's switch, and S6's write     |

**R1 and a pause** _(maintainer, 2026-12-17, applied 2026-12-24)_. A pause or hold never makes a training day
rest: R1 is read as if there were none, so a paused training day with nothing done is missed, also when another
workout on it was moved away. G2 has no pause, so this binds the work that adds one (Delta 2, item 14).

### Open questions

None. The two asked on 2026-12-30, whether Rice bucket and Brush teeth count as activity and how long an athlete's
own number stays after they leave a program, are answered in Delta 6. The value of `shots` and `splits` is this spec's
reading (§ Words).

## What this replaces

| Older position                                                                                                                                                 | Now                                                                                                                                                                                                                                     | Recorded in                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| ADR 0007 decision 2 and ADR 0005 decision 7: one rotation anchor, indexed by calendar days                                                                     | A dated place per assignment, counted in scheduled days. Athletes on one program may therefore be on different workouts; each screen names the athlete's own                                                                            | ADR 0007 Amendment 7 (F0); a pointer in ADR 0005       |
| ADR 0007 decision 5: settle inside the athlete's next log                                                                                                      | Logging today or yesterday never captures or settles, so it cannot fail because of it                                                                                                                                                   | Amendment 7                                            |
| ADR 0007's 2026-11-14 notes: no counting workout due is neutral; an adult excuses their own day; a reason category "considered"                                | D24, D2 and D6                                                                                                                                                                                                                          | Amendment 7                                            |
| Amendment 6 point 4: `workoutDueOn` has two branches                                                                                                           | Two more: a rotation, and a live replacement naming that workout for that athlete and day, so a ✓ on a replacement is accepted. It stays the one eligibility function                                                                   | Amendment 7                                            |
| Amendment 6 point 6: a program edit is outside the athlete lock                                                                                                | A program edit locks the program, then the athletes it must capture                                                                                                                                                                     | Amendment 7                                            |
| Amendment 6 point 8: a day a workout was moved off is neutral                                                                                                  | Under the schedule-based policy only                                                                                                                                                                                                    | Amendment 7                                            |
| ADR 0008: Clear this day is for today only and takes the weigh-ins; an archived athlete's records can't be restored; the login that deleted a record is stored | Clear works on any day and leaves weigh-ins; any adult restores; a link to the membership (Delta 3, item 9)                                                                                                                             | ADR 0008 **Amendment 4**                               |
| ADR 0008 Amendment 1: days before yesterday are read-only; restore only while the day is open                                                                  | D9, D10, D25 and D26; restore for 30 days, then purge                                                                                                                                                                                   | ADR 0008 **Amendment 3**, with `PRIV-3` and the notice |
| `docs/features/programming.md`, `day-writers.md` invariant 8, `day-page.md` invariant 12, on the same three points                                             | The rows above                                                                                                                                                                                                                          | Each guide, in the PR that changes the code            |
| [`RETIRE-1`'s plan](../plans/retire-1-archive-program.md): Undo of an archive with its assignments                                                             | Its staged panel stays; Restore brings back the program only                                                                                                                                                                            | That plan, amended in F0                               |
| `CRUD-1`'s program editor: the last change wins                                                                                                                | A workout or a rotation saved over a newer one is refused as `stale`. The week, the names and the order of the program list keep "last change wins", but a week saved while workouts take turns is refused as `stale` (Delta 5, item 4) | `program-builder.md`, in S6                            |
| The notice: anyone in the group can restore an athlete; the app does not record who did what                                                                   | D2; the audit rows; D26, for a cleared day too                                                                                                                                                                                          | The notice, before the first of them ships             |
| The Last time sheet has no link to the day (older prototype)                                                                                                   | It has one link, to that day's page                                                                                                                                                                                                     | LT4                                                    |
| A 12-month audit; estimates of 45 to 74 and of 33 to 37 PRs                                                                                                    | D17; § Sizing                                                                                                                                                                                                                           | This spec                                              |
| Amendment 6 point 4: Change days refuses W where a move already lands it, and the day lists W once                                                             | Two matching versions are listed once; two different ones are both offered and the athlete picks one. Change days no longer refuses                                                                                                     | ADR 0007 Amendment 8                                   |
| Amendment 7: a row for every day, a nightly job, the settle date, cancelling, a day passed through, one set for two                                            | Delta 2, items 2, 3, 5, 6, 9, 10 and 11                                                                                                                                                                                                 | ADR 0007 Amendment 8                                   |
| ADR 0007's 2026-11-14 notes: practice only when nothing is due; the athlete picks a swap; excused is neutral                                                   | A ticked practice can stand in for a workout; an adult of the group picks; the day is `excused`                                                                                                                                         | Amendment 8                                            |
| Amendments 6 and 7, point 1: a change reaches today until a set is logged                                                                                      | Another workout picked for today holds it too (Delta 3, item 3)                                                                                                                                                                         | ADR 0007 Amendment 9                                   |

**Stale text found on `main`, to fix in F0:** ADR 0007's header still calls Amendment 6 unsigned,
though its signature line records 2026-12-01; two docblocks in `packages/db/src/schema.ts` describe
the move table and the dated weekdays as not yet built; ADR 0005 § 7 cites a file that no longer
exists.

## What `main` has today

Only what a chunk below would otherwise get wrong.

- **The G1 writers this depends on are not all there.** `moveWorkout`, `changeDays`, `addExtra`,
  `removeExtra`, `restoreExtra` and `copyStarter` are shapes with fakes. No code writes
  `workout_moves`, and no writer sets a weekday row's `effective_from`. They are BETA1-G1 chunk 2w's.
- **The day page does not use the dated rules yet.** `workoutDueOn` and `occurrencesOn`
  (`packages/shared/src/program/dueness.ts`) are pure and have no database caller.
- **A program's week is undated.** `saveWeek` rewrites it in place, so a past day's due list changes
  with it.
- **A writer that takes both locks takes the program first, then its athletes in id order**
  (`writers/program/assign.ts`, `take-off.ts`, `erasure/erase.ts`; `program-writers.md` invariant 12).
  `saveWeek`, `saveWorkout` and `copyWorkout` lock the program and no athlete, so capture adds that lock.
  `lockAthletes` skips archived athletes and refuses if any is missing, so capture needs its own.
- **`logRow`, amend and hide take no athlete lock.** Only `clearDay` takes `FOR SHARE`.
- **The owner check trusts the request.** `getHouseholdScope()` reads the role once per request, and
  `isOwnerOf` binds that value. A demotion that commits meanwhile is not seen.
- **`revision` and `confirmed` are banned contract keys** (`program/read-shapes.test.ts`): ADR 0010 § 5
  reserves them.
- **No row on `main` is optional, archived or rotating:** `prescriptions`, `workouts`,
  `program_blocks` and `movements` have no such column, and `movements` has no withdrawn state.
- **A target is text** (`prescription_targets.load`, `.reps`). The seed writes them; no screen does.
- **Strength needs a program.** `sessions.workout_id` is nullable, but every session `logRow` creates
  carries one. One live practice per athlete and day is a **unique index**
  (`uq_entries_profile_day_practice`) that two writers rely on. Conditioning has a type and no writer;
  competition, mobility and walking are not types yet.
- **The day comes from a cookie,** then falls back to Pacific time
  (`apps/web/lib/active-timezone.ts`).
- **`member` is allowed by the CHECK and written by nothing.** No writer changes or removes a
  membership.
- **There is no** audit table, step-up code, charting library, browser error reporting or purge of
  hidden rows. A set has a note column (`entries.notes`, exported); a performed item has none.
- **The export** is an owner-only `GET` that builds the whole zip in memory.

## The streak contract

The rules are pure functions in `packages/shared/src/streak/`, beside `program/dueness.ts` whose
facts they read, with golden vectors in JSON.

### Words

- **Occurrence:** `(profile, assignment, workout, first_due_day)`, unchanged from Amendment 6.
- **Counting workout:** its counting switch is on and it has at least one required row.
- **Commitment:** an occurrence of a counting workout, on the day it is now due.
- **Required row:** a prescribed row that is neither optional nor withdrawn on that day.
- **Ended day:** before the athlete's today. **Open day:** one that ordinary logging still accepts,
  which is today and yesterday. Yesterday has ended and is still open.
- **Qualifying activity:** recorded strength, conditioning, practice, competition, mobility or
  walking, and the older Rice bucket (grip work, one tick) and Brush teeth (stance, footwork and shot drills),
  with no minimum effort (Delta 6, item 1). Wake and Brain rep are not. By key: `sc_lift`, `workout_item`, `conditioning`, `calisthenics`,
  `wrestling_practice`, `shots`, `splits`, `rice_bucket` and `brush_teeth` qualify; `wake`, `brain_rep` and `weigh_in` don't
  (Shots as drills and Splits as mobility are this spec's reading). `QUALIFIES`, a `Record<ActivityTypeKey, boolean>`, holds the list, so a new type does not
  compile until it is placed. Weigh-ins, notes, moves, picked replacements and excusals are not
  activity, and nor are the rows of a workout whose counting switch is off, and of anything that
  replaces it (Delta 2, item 12). A practice or other activity logged on its own still is. A switched-off
  workout done in place of a counting one is still not activity, but it completes that commitment, so
  line 3 earns the day (Delta 4, item 1).

### The verdict

`judgeDay(facts) → { outcome, finality, because }` is the only place a verdict is computed. The facts
are the day, whether it is tracked, open or settled, the policy in force, the rest fact, each
occurrence first due or now due that day with its rows and what was confirmed, any replacement
standing in for one (a practice's "completed" tick included), the version picked when one workout is
on the day twice, any excusal, and any qualifying activity. It takes the first line that applies, and `because` names the line:

| #   | Condition                                                                            | Outcome     |
| --- | ------------------------------------------------------------------------------------ | ----------- |
| 1   | The day is outside every tracking period, or never occurred because of a zone change | `untracked` |
| 2   | The day is still open                                                                | `pending`   |
| 3   | At least one commitment is left after safety withdrawals, and every one is done      | `earned`    |
| 4   | No commitment is left, and there is qualifying activity                              | `earned`    |
| 5   | An excusal covers the day                                                            | `excused`   |
| 6   | Any commitment is left                                                               | `missed`    |
| 7   | At least one commitment was removed by a safety withdrawal                           | `neutral`   |
| 8   | Schedule-based, and at least one counting occurrence was moved away                  | `neutral`   |
| 9   | Schedule-based, and the day is recognized rest (R1)                                  | `neutral`   |
| 10  | Anything else                                                                        | `missed`    |

- **A pending day also carries `soFar`,** the outcome it would have if it closed now. Today can say
  "done", and it never says "missed".
- **Done** means every required row has all of its prescribed sets confirmed. Lighter loads or fewer
  reps still count; a missing set does not. A replacement stands in for the original: it is done when
  its own required rows are, or, if it has none, when it has at least one confirmed set, whether or not
  its own counting switch is on (Delta 4, item 1). A practice
  standing in is done only with its "this was completed" tick, given today or yesterday; minutes
  alone leave the original owed (Delta 2, item 4).
- **One workout on a day twice.** Two matching versions are one commitment, and a set logged in that
  workout on that day counts for both, so the facts give each the same confirmed sets (Delta 4, item 2). Two different versions
  are one commitment too: it is done when the version the athlete picked is done, and the one not
  picked is never missed (Delta 2, item 8; vector 51 is the one exception). A workout that stands in for another, and is also due in
  its own right, is two commitments: done once, it counts for the one it replaced (Delta 2, item 11).
  A finished replacement of either version finishes the one commitment (Delta 5, item 7).
- **A workout withdrawn for safety whose replacement is finished** is a done commitment for line 3. With the replacement unfinished it
  is a withdrawn one and is itself never owed: line 7, or line 4 when there is qualifying activity (Delta 5, item 7).
- **Line 8 asks whether the workout counted before any safety withdrawal,** so a withdrawal never turns that neutral
  day into a missed one (Delta 5, item 7).
- **Line 3 before line 4** is what stops extra work covering an open commitment.
- **An excusal covers the day,** whatever is moved onto it.
- **The streak:** `current` is the number of earned days since the last missed one; `longest` is the
  longest such run. Neutral, excused, untracked and pending days neither add nor break. A day adds at
  most one. No counter is stored: both are folded from the verdicts.
- **The number on screen is `shown`:** `current` plus each open day whose `soFar` is `earned`. Finishing on Monday raises it on Monday, not on Wednesday. The longest on screen is never less than `shown`. While yesterday is open and unfinished, the screen says so beside the number, because it can still end the streak.

### Capture and settle

Two facts are stored, at two times, and only when a writer needs them (Delta 2, item 3).

**There is no row for every athlete and day, and no nightly job.** While nothing destructive has
acted, a closed day's facts are worked out from dated facts: the assignments, the dated weekdays, the
moves, the replacements and the logs. A writer that would destroy one of them first stores what it
would destroy.

**Capture** freezes what an ended day asked for, before anything can rewrite it:

- for each day a writer copies, one row per athlete and day, holding whether it was recognized rest.
  A day no such writer has reached has none;
- one row per occurrence, due when the first of its two days ends (the day it was first due, or the
  day it was moved to), or earlier, when an edit would change an occurrence started today (Delta 2,
  item 10). It holds its name, whether it counts, and **every** prescribed row with its sets, measure,
  optional flag and targets: the reps, time, distance and weight as a person wrote them, and whether
  each came from the program or from the athlete's own target (Delta 2, item 9). When a live
  replacement stands in for it, the replacement's name and rows are kept beside the original's under
  the same occurrence, and "done" reads the replacement's while it stands. One picked for a day
  already captured adds its rows in its own write. Taking one off or putting it back removes no row:
  it changes which rows the day reads (Delta 2, item 5).

An occurrence moved away is captured with each day it left. Moves themselves are not captured: they
stay live facts, applied over the capture, until the day settles, so a move write keeps every day an
occurrence passed through, or copies it first. The policy, the tracking periods
and a withdrawal are dated rows, so a day reads the one in force on it. A capture is never updated (`ON CONFLICT DO NOTHING`), except by the operator: removing or renaming on request blanks or renames the typed names in it, and nothing else. One case discards it: when a move leaves an occurrence with none of its days ended, the move's own write deletes that occurrence's capture. It is planned work again, read from the program and following later edits, and captured afresh when a day ends; a day it passed through keeps its own fact. **"Moved away" means away from any day it sat on:** the day it was first due, or one it passed through, which shows "Moved to …" (Delta 2, item 6). Captures begin the day a group's zone is confirmed, tracked or not, so a workout first due just before tracking starts has one.

**From then on every consumer reads the capture,** never the program: the verdict, the day page of
the day a workout was moved to, Move day's list, History and the report. A set is accepted against a
captured row even if a later edit removed it from the program.

**Settle** stores the final verdict. Not after a fixed number of days: a workout first due Thursday
and pulled forward to Monday can be moved off Monday until a week after Thursday. So the date is
**fixed when the day ends** (Delta 2, item 2):

```
settlesOn(day) = max(day, the latest first_due_day among the workouts pulled forward onto it
                          and not started when it ended)
                 + max(MISSED_MOVE_WINDOW_DAYS, FORGOTTEN_WORK_DAYS) + 1
```

With both windows at 7 and `MOVE_AHEAD_DAYS` at 6, that is 8 to 14 days after the day, and never
later. **A day is settled once its date has come, whether or not the row is stored yet,** and never
opens again. A later move does not change the date, and a pulled-forward workout that was done counts
for nothing in it, so its day settles after the usual eight. A finished replacement is not a start of the workout it stands in for, so that
workout still holds the date back (Delta 5, item 7). The date is worked out from the moves as
they stood when the day ended. Every writer that could change a settled day answers `settled`.

**`bringUpToDate(tx, profile, today)`** is the one shared helper. In the writer's own transaction, after
any batches the limit below calls for, it first settles each of the athlete's days whose date has
come, oldest first, then copies the facts of every other ended day. It runs before the write in:

| Writer                                                                                                    | Why                                      |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Every program, week, rotation, counting, optional or archive write, for the athletes below                | It rewrites what a day asked for         |
| Every schedule write: put on, take off, change days, move, replace, excuse, policy, zone, copy-and-switch | The same, for one athlete                |
| Archiving and restoring an athlete, and removing a program, workout or item on request                    | The same                                 |
| Any log, correction, hide or restore on a day older than yesterday                                        | It could change a verdict not yet stored |

An idle athlete's days are settled by the next writer that reaches them, and a read judges them
meanwhile.

**The catch-up has a limit,** because no nightly job keeps it small and a program edit owes it for every
athlete it locks. It is counted in **athlete-days**: one athlete's one ended day that is still owed. A day
is owed when its date has come and it has no stored verdict, or when its date has not come and it has no
copy. A day with a stored verdict is never owed, copied or not, and nor is one before the group's zone was
confirmed. Until S2 stores verdicts, any ended day with no copy is owed. No transaction catches up more
than `CATCH_UP_LIMIT_ATHLETE_DAYS`, 300.

- The writer counts what it owes before it takes its locks. At 300 or fewer, everything happens in its one
  transaction.
- No batch starts until the caller's role, the target's group, a repeat and the confirmation have been
  checked. The final transaction checks them again.
- Above 300, the same call first works the backlog off in short transactions of its own. Each takes one
  athlete, under that athlete's lock as an athlete-only write does, and at most 300 days, oldest first. The
  writer then takes its locks, catches up what is left and writes, in one transaction.
- It counts again under its locks. If more than 300 are owed even then, it writes nothing more and answers
  `retry`. The finished batches stay, so the next try has less to do. A call that is running
  out of its time starts no more batches and answers `retry` too. S1's plan sets that time.
- An operator's correction runs no batch on a dry run, which reports what is owed. If `--apply` fails after a
  batch, its message says the batches were kept.
- **A batch is safe to commit before the edit,** and stays if the edit is then refused: it stores only what
  those days already asked for. A page reads the same before and after it (ST10).

**Why a limit per transaction.** Refusing an edit over a long backlog would block it for good, since nothing
else is sure to clear one. Copying only the days an edit can change would be less work, but every writer would have
to name those days, and one it missed would be lost for good. With this limit a ✓ waits for one transaction
of at most 300 athlete-days, never for the whole backlog. ST22; Assumption 4 has it timed.

**Logging today or yesterday is not on the list:** no settled day is in its reach, so a fault here
cannot stop an athlete logging. On an older day the write is refused with `retry` and reported.

**Reads never write.** A page judges a day from its capture, or from the dated facts when it has
none, which is safe because no edit lands without capturing first.

**A guard holds the list.** One const names the tables and columns that feed a verdict, and a test fails when a writer touches one without calling `bringUpToDate`. A second const names the only exemptions, the writers that log today and yesterday, and each owes a test that it refuses an older day; a writer that accepts one is not exempt. **The purge of deleted records is the one other exemption:** it erases only what is already deleted, which no verdict reads, and it owes a test that the same days are judged the same before and after it (Delta 3, item 10). Writers from G1b, the join and
`DEL-1` are held to it too.

**Locks,** in the order `main` already keeps:

1. the program, `FOR NO KEY UPDATE`;
2. the athletes, in id order, archived ones included: everyone whose assignment to it covers an ended day with no capture, counted from the day the group's zone was confirmed, and everyone with a live replacement that uses one of its workouts on such a day; for an edit, also everyone who has started one of its workouts today (Delta 2, item 10, whose order against a first ✓ F0 fixes). Put on needs the program's lock, so nobody can be added meanwhile;
3. capture and settle, up to the limit above, then the write.

An athlete-only write starts at 2. A membership write takes the household, then the membership, and no athlete. Each sets the lock timeout and answers `retry`. **The settled check is its own statement after the
lock, every time.** The athlete's today is read inside the lock; if a day at or after it is already
captured, the action takes the day again and runs once more.

**Repair** of a wrong settled verdict is an operator correction. It adds a new revision beside the old
row, with an audit row, and the calendar says the day was corrected. There is no in-app control.

### Tracking periods

A period is `(athlete, from day, to day or none)`. It opens on the group's tracking start. Once a group has a start, adding or restoring an athlete opens one from the later of that start and the next day. It closes when an athlete is
archived, at the day before, so archiving in the evening never leaves that day's workout as missed. Undo on the
same day puts the period back as it was. Days outside are `untracked`, so archived months are never missed ones.

The group's start is a stored day. An operator script sets it for groups that exist when the streak ships. For
groups made later the zone confirmation sets it, from S2 on, when counters can be hidden. It is never earlier than the next day.

### Excusals

`excuseDays({ clientId, profilePublicId, fromDay, toDay, excusalReason })`,
`changeExcusal({ clientId, excusalPublicId, fromDay, toDay, excusalReason })` and
`revokeExcusal({ clientId, excusalPublicId })`. An excusal is one row, plus one row per day it covers.

- At most **31 days**, starting at most **31 days** ahead. That covers a long trip and leaves nothing
  open-ended. There is no limit on how many.
- Back to any day that has not settled, the same boundary as every other late change.
- Changing or revoking touches only its days that have not settled, in one write. A trip cut short
  keeps its settled days.
- **A revoke that leaves no settled day deletes the stored reason** _(maintainer, 2026-12-29)_, in the same
  write. The excusal's row stays, marked revoked, so a repeat is still known. One that keeps a settled day
  keeps its reason, which its owner can read.
- `settled` carries `firstAllowedDay` and `overlaps` carries the excusal in the way, so the form can
  offer dates that work. Nothing is written.

## The training day

`trainingDay(history, instant)` decides an athlete's date. It lives in
`packages/shared/src/training-day.ts`, with `localDayIso` moved beside it.

- **With one zone** it is the local date there.
- **At a change** at instant `t`, let `D` be the date just before it and `M` the moment the **old rule**
  would next leave `D`. The date stays `D` until `M`, then is the later of `D` and the local date in
  the new zone. The old rule includes any change still pending, so two changes in a row compose.

- The date never goes back. Going west, `D` lasts longer. Going east, the next day is shorter, and a
  date that never occurs is `untracked`.
- Days are local dates, never 24 hours, so a clock change needs no special case.
- A stored date is never recomputed. An open commitment keeps its date.
- An athlete's override wins over the household's zone. Removing it is a new row that says "use the
  household's". Rows older than the oldest unsettled day are pruned, all but the newest.
- **A zone set by mistake** is corrected by setting the right one. It costs an odd-length day, or two if it is corrected the next morning.
- **The first zone:** an owner is asked at group setup, or once on Home for a group that exists:
  "Days change at midnight in New York time. Is that right?" with **Yes** and **Pick another**. "Not
  now" brings it back on the next visit. Until it is answered the cookie works as today, no athlete is
  tracked, and everyone else sees "Streaks start once an Admin confirms the group's time zone." No
  migration guesses a zone.
- Once a zone is stored, the `tz` cookie only suggests a first one. AGENTS.md's Time rule changes in
  the same PR: writers read the athlete's day inside the lock.
- **The weigh-in's noon rule** (G1 spec, L12) reads the athlete's zone. The series keep their meaning.

## Rotation

A program is `fixed_week` (today's behaviour, the default) or `rotation`: an ordered list of **slots**.
A slot has its own id and names a workout, so one workout may fill several.

```
slot(assignment, day) = the anchor's slot, moved on by scheduledDays(anchor day, day), wrapping round
```

- **An anchor is a dated row** `(assignment, from day, slot)`. A day uses the newest one on or before
  it. `scheduledDays` counts the days in between that the dated weekday rows cover.
- **A new assignment** starts at the first slot, or at one the person picks. A `fixed_week` program
  switched to `rotation` anchors each assignment at the first slot.
- **Skips, moves, excusals, extras and replacements are not inputs,** so none can shift it.
- **Changing weekdays or the list writes a new anchor** on the first scheduled day with nothing logged and nothing picked in its place.
  It takes the slot after the latest one already due, started or moved, so a workout moved out of the
  old week is not asked for twice. If that slot was removed, the next surviving one in the old order.
- **A today that has anything logged, or another workout picked in its place, keeps its slot** (Delta 3, item 3). The sets of a replacement that was taken off don't count. The same write first anchors today on the slot it had before the change, so reordering the list never turns a finished workout into a different one. A removed slot keeps its row while an anchor names it.
- **Going back to set days** (D33) brings back the last saved week, which switching to turns keeps. Before
  anything changes, the page shows that week and what each athlete would get on their own days. A workout
  with no day in that week is named there. No ended day changes.
- **The switch, either way, takes effect for each athlete from a stored day:** today, or tomorrow for anyone with anything logged today or another workout picked for today (a taken-off replacement's sets don't count), so a finished workout never turns into a different one. The program's mode
  alone can't say that, because two athletes can differ on the same day. F0's shape PR for programs names
  where that day is kept, with the athlete's assignment and erased with the athlete, which write switches a program, and what it refuses. R4 holds the rest.
- **An empty list** schedules nothing, and saving one is refused as `invalid`.
- Two slots with the same workout, or two assignments, are different occurrences. A move onto a day
  that already holds the workout stays `already_on_day`. A pending move whose first due day no longer
  matches keeps its destination, as K14 has it for any program edit; moving it home answers
  `not_scheduled`.
- Rotation is a new branch of `regularlyDueOn`, fed by `ScheduleFacts`. **There is no second
  resolver:** the day page, the writers, previews, capture and the export all call `occurrencesOn`.

## The data contract

New shapes go in `packages/shared`, one PR per group in F0 (§ Chunks), each with named fixtures. Every
result is `{ ok: true, … } | { ok: false, reason }`.

### Writes

**Who:** "any" is any adult in the household. An owner-only write by a member answers `not_owner`, the
word on `main`. **Confirm:** the level in § Confirm it's you. **Repeat:** how a second arrival of the
same call is known: **row** (its `clientId` is UNIQUE on the row it made), **last** (its `clientId` is
kept beside the thing it saved), **state** (already so, answered with the same result as the first time; `applied: false` keeps its meaning on `main`), or
**intent** (the `clientId` its audit row keeps).

| Action                                                                                                                                               | Who   | Confirm                    | Repeat           | Refusals beyond the common ones                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | -------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setTrainingZone`                                                                                                                                    | owner | recent; none for the first | row              | `invalid`, `stopped`                                                                                                                                                                                                                                       |
| `setStreakPolicy` (from tomorrow)                                                                                                                    | owner | recent                     | row              | —                                                                                                                                                                                                                                                          |
| `excuseDays`, `changeExcusal`, `revokeExcusal`                                                                                                       | owner | recent                     | row; last; state | `settled`, `overlaps`                                                                                                                                                                                                                                      |
| `setHideCounters`                                                                                                                                    | any   | —                          | state            | —                                                                                                                                                                                                                                                          |
| `addForgottenSets`                                                                                                                                   | any   | —                          | row              | `closed_day` from day 8, `not_started`; `started` and `program_changed` (Delta 5, item 1)                                                                                                                                                                  |
| `logUnplannedSet`, `logActivity`                                                                                                                     | any   | —                          | row              | `closed_day`, a late "completed" tick included; `bad_value` for its minutes                                                                                                                                                                                |
| `replaceWorkout` (a workout or a practice)                                                                                                           | any   | —                          | row              | `started`, `replaced` (Delta 5, item 8), `closed_day`, `already_on_day`, `check_weights`                                                                                                                                                                   |
| `cancelReplacement`, `putBackReplacement` (Delta 2, item 5)                                                                                          | any   | —                          | state; row       | `settled`; `started`, `not_started`, `not_scheduled` and `replaced` (to put back only)                                                                                                                                                                     |
| Amend, un-tick, delete, restore, Clear this day and Restore all: today's actions, with no day limit but one: a practice's "completed" tick (Delta 3) | any   | —                          | as today         | `slot_taken`, `changed`, `expired`; `started`, to restore a set only the other version holds; `program_changed`, to restore the original's sets while something stands in for it (Delta 5, item 8); for a completed practice, `bad_value` and `closed_day` |
| A set of one of two versions of a workout; the first one saves the pick (Delta 3, item 8)                                                            | any   | —                          | row              | `started`, for the other version                                                                                                                                                                                                                           |
| `setItemNote`, `removeItemNote`                                                                                                                      | any   | —                          | last; state      | `not_started` (set only), `stale`                                                                                                                                                                                                                          |
| `saveWorkout`, `saveRotation`                                                                                                                        | any   | —                          | last             | `stale` (what it carries: Delta 5, item 4); an order also `invalid` (the same item); asks before emptying a replacement (Delta 2)                                                                                                                          |
| The switch between set days and turns, either way (F0's PR 9 names it)                                                                               | any   | —                          | last             | `stale`, `invalid`; with a week, `saveWeek`'s own (Delta 5, item 4)                                                                                                                                                                                        |
| `saveWeek`, as on `main`                                                                                                                             | any   | —                          | as today         | `stale`, while workouts take turns (Delta 5, item 4)                                                                                                                                                                                                       |
| `setStartingSlot`                                                                                                                                    | any   | —                          | state            | `started`, `stale` (Delta 5, item 4)                                                                                                                                                                                                                       |
| `setTarget`, `removeTarget`                                                                                                                          | any   | —                          | last; state      | `bad_value`, `check_weights`                                                                                                                                                                                                                               |
| `copyProgram`, `copyAndSwitch`                                                                                                                       | any   | —                          | row              | `name_taken`, `stale`, `check_weights` (switch only)                                                                                                                                                                                                       |
| `archiveProgram`, `restoreProgram`                                                                                                                   | any   | —                          | state            | `in_use`                                                                                                                                                                                                                                                   |
| `archiveMovement`, `restoreMovement`                                                                                                                 | any   | —                          | state            | —                                                                                                                                                                                                                                                          |
| `changeRole`                                                                                                                                         | owner | recent                     | intent           | `last_owner`                                                                                                                                                                                                                                               |
| `removeMember`                                                                                                                                       | owner | recent                     | intent; state    | `last_owner`                                                                                                                                                                                                                                               |
| `leaveHousehold`                                                                                                                                     | any   | recent                     | state            | `last_owner`                                                                                                                                                                                                                                               |
| `askForExport`                                                                                                                                       | owner | recent                     | row              | —                                                                                                                                                                                                                                                          |

- **New words:** `settled`, `overlaps`, `not_started`, `in_use`, `stopped`, `last_owner`, `expired`,
  `confirm_again`, `withdrawn` (a first set of a withdrawn movement), `archived` (put on, and every edit of an archived program: Delta 5, item 5), and `started` on a restore. Each joins the list its action already answers from: `ROW_REFUSALS`, `PROGRAM_REFUSALS`,
  `RESTORE_REASONS`, or one new `GROUP_REFUSALS`.
- **The order inside a write:** signed in, in the household, allowed by role, the target found in the
  caller's own group (else the same word as one that does not exist), a repeat, confirmed, then the state checks. The one exception is a repeat of leaving, or of lowering your own role, which is recognized first and answers `ok`. So a removed person's repeat is refused, and a repeat never turns into
  `settled` or `last_owner`.
- **Existing names are reused:** the five excusal reasons are `MOVE_REASONS`; hide and restore are
  `hideEntriesSchema` and `restoreHiddenSchema`, widened; `insertWorkoutOwnedBy` and `copyName` make
  copies; `csvRow` and `csvFile` write the report.
- **Stale saves.** An order, a switch and a week follow Delta 5, item 4 where this differs. A workout, and a rotation list, each carry an `editVersion`. A save sends the one it
  read and gets the new one back. On `stale` nothing is written and the screen keeps the draft and
  shows which items differ, with **Keep mine**, **Discard mine and see the latest** and **Save as a new
  workout** (or, for a rotation, as a copy of the program).
- **Two people on one note** (D31). Saving or removing a note sends the version the person saw, or says they
  saw none. If the note there now is a different one, or the one they saw is gone when they save, nothing is
  written and the answer is `stale`. The screen shows the newer note, or says it was removed. It keeps what
  was typed, in the open page only, and asks before replacing or removing anything.
- **Removing a note** that is already gone answers `ok`. A note hidden with its session is not gone: removing
  it erases it, and no restore brings it back.
- **Forgotten work** (D9, D25) goes on a workout that was due that day, after any move, or that already
  has a recorded set that day. A replacement that was taken off has no recorded set in this sense: its sets are activity. It keeps that day's date and is checked against the captured rows.
  `not_started` means neither is true. Nothing was due and nothing was recorded, so there is no workout
  to add to.
- **Deleting a record** stores who did it in the same statement that hides it, for every way a record is
  hidden: a delete, an un-tick, clearing a day, a blank ✓ on a weigh-in or practice, and the swap a
  restore makes, which names the person restoring. It is a link to that person's row in `household_members`,
  never a copy of their login (Delta 3, item 9). A repeat keeps the first. A restore clears
  it, and a check holds that a live record never carries one, as `hide_reason` has it on `main`. A
  correction stores no name. No writer stores one until the purge runs in production and `MEMBER-1`
  PR 5 can erase a membership on request, so none is kept without an end. The migration that adds the link adds it to that plan's `MEMBER_EDGES`.
- **Clear this day** works on a day of any age and deletes its training: every set and every activity. It leaves the weigh-ins, today's included, each with its own delete, and old check-ins that are not training, which no screen here shows. It
  answers `dayFinal` on a settled day, as a delete does, and so does Restore all (Delta 3, item 9).
- **An archived athlete's deleted record** can be put back by any adult of the group, as any other can.
  Nothing of theirs can be deleted, so a restore that would replace a newer weigh-in answers `slot_taken`, with no
  choice to keep the older one (Delta 3, item 9).
- **A session is deleted when its last live record is hidden,** however that happens, and comes back
  with the first one restored or logged on it. Its item notes are hidden and come back with it. The purge erases
  the session and its notes once none of its records is left.
- **Who deleted it** is shown as the group's list of adults names a current one, "Someone no longer in
  the group" for an ended membership, unless that person has joined again, when it shows
  them as they are listed now, and "Not recorded" when there is no link: a record hidden before
  this ships, or a membership erased since. Never the login id or an email address.
- **Replacing a workout** is chosen on today and yesterday, until one of its sets is logged, with any live
  workout of the group or a practice (Delta 2, items 4 and 5). The original stays on the page, marked. A
  replacement can be taken off, even once its sets are confirmed, and put back, until the day is official (Delta 2, item 5). A
  replaced workout cannot be moved, and a moved one can be replaced where it now is.
- **Archiving a program** keeps `RETIRE-1`'s staged panel: it lists everyone on it, archived athletes included, and any moved workout due today or later and not done. For someone whose assignment it ends, one due today stays owed today, and the panel says that one on a later day will not be asked for. One write ends the assignments the
  person ticked and archives. If the open set changed meanwhile it answers `in_use` with the new list.
  If someone's last day is today, nobody new can be put on it from now, and it moves to Archived
  tomorrow.

### A weight an athlete was never checked against

G1b's weights plan (#1165) builds the check as one server rule: which weights to ask about, for which
athletes, against which logged set. G2 calls it and writes no second one. When a weight is far above,
the write answers `check_weights` with the weight, the athlete, and their last weight and its day, and
**saves nothing**. The person fixes the number, or keeps it, and the next call carries what was kept. The
server checks again. This matters at the save because nothing later catches it: the note while logging
takes the target as its reference, and an empty ✓ logs the target.

Every way a prescribed weight can reach an athlete in G2:

| Write                                                  | Whose weights, against whom                                                    | The check                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `saveWorkout`                                          | each new or changed weight, against everyone on the program                    | **Asks**, from G1b                                              |
| `setTarget`                                            | the target, against that athlete                                               | **Asks** (D28)                                                  |
| `replaceWorkout`                                       | the replacement's weights, against that athlete, who may not be on its program | **Asks**, and says who has no history (D29)                     |
| `copyAndSwitch`                                        | the copy's weights and any target taken along, against the athlete switched    | **Asks**, and says who has no history (D29)                     |
| Put on; restoring an athlete who is still on a program | the program's weights, against that athlete                                    | **Asks**, and says who has no history (D29)                     |
| `removeTarget`                                         | the program's own weight, which applies again, against that athlete            | **Asks**, and says who has no history (D29)                     |
| `copyProgram`, and copying a workout into a program    | the copied weights, against that program's athletes; a new copy has none       | **Not checked** (D29): a copy can be live for them the next day |

- **No history is said, not passed over.** On the D29 rows the answer also names each athlete with no logged
  weight for an exercise, so silence is never read as a check. Nothing is saved until the person
  goes on, and they always can.
- `restoreProgram` puts nobody back on, and `saveRotation` and `setStartingSlot` bring no new weight and
  no new athlete, so none of the three is a road.
- **One const lists the roads,** with which of them ask. A test fails when a writer gives an athlete a prescribed
  weight and is not on it.
- These are planning writes, online only, so ADR 0010's rule that a soft note never becomes a late
  refusal, which is about logging, still holds.
- The names and weights in the answer go to no log and no error report.

### Reads

| Read                                         | Holds                                                                                                                                                                                               | Bounds                                                |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `streakFor(profiles[])`                      | `current`, `longest`, today's and yesterday's `soFar`, `shown`, and `endedBy { day, because, canStillChangeUntil }`                                                                                 | one query set for any number of athletes              |
| `streakCalendar(profile, month)`             | per day: outcome, finality, `because`, `settlesOn`, moved and moved-here marks, owed workout names                                                                                                  | one month                                             |
| `historyPage(profile, cursor)`               | one card per recorded workout or activity, newest first, with the movements done and how many sets were added late                                                                                  | cursor on (day, creation time, public id); 30 a page  |
| `lastTime(profile, items[])`                 | per item, the latest earlier training date as logged. Replaces `previousRows`; the row's `previous` value comes from it. Says whether that session has a note on it; the words come with the detail | one query for the page's summary; detail on demand    |
| `movementHistory(profile, movement, cursor)` | every eligible set, newest date first                                                                                                                                                               | cursor; 50 a page                                     |
| `movementsLogged(profile, search, cursor)`   | the movements this athlete has logged, by name, each with its last day; how many in all; whether there are weigh-ins to link to                                                                     | cursor; 50 a page                                     |
| `bests(profile, movement)`                   | best per comparable group, with its source and date                                                                                                                                                 | one movement                                          |
| `weightSeries(profile, range)`               | each named series, separately                                                                                                                                                                       | at most one year at a time                            |
| `programLibrary(filter)`                     | active and archived, and who is on each                                                                                                                                                             | household                                             |
| `deletedRecords(cursor)`                     | what is waiting to be erased: athlete, day, kind, movement or activity name, who deleted it, when it goes. A cleared day is one row, with its count and Restore all. No values and no note          | owner only; household; soonest to go first; 50 a page |

- **Each read says what the viewer may do** (`canExcuse`, `canChangeRoles`, `canRemoveMembers`), one flag per action, as `canArchiveAthletes` and `canExportAthletes` do today. The member and owner forms of a read are two fixtures.
- **Paged and on-demand reads** are server-rendered from the URL; Last time's detail is a Route
  Handler, as every client-triggered read is.
- **Order within a day** is creation time, a workout's being its session's, then the public id. No time of day is invented.
- **After a ✓** the day page's row writes keep `refresh()`. That is safe while no prefetch holds the streak number, so it is drawn in a page's body, never in a layout under `/p` or `/programs` and never behind a full prefetch (`write-path.md`, PERF-3).

### Checked against ADR 0010

One Delta to it, in F0:

- **The zone.** Its § 1 takes the day's zone from an `X-Time-Zone` header. Once a zone is stored, the
  header only suggests a first one.
- **`confirm_again`** is a word about the caller, so it needs an entry in § 6 (403, beside
  `forbidden`, which `not_owner` maps to).
- **Kinds of call.** Logging writes, which § 5 covers: `addForgottenSets`, `logUnplannedSet`,
  `logActivity`, the item note, and the row actions. Planning writes, online only: replacements,
  rotation, targets, copies, archives. **Web only,** as household administration: everything an owner
  confirms, excusals, policy and zone included.
- **Repeats** follow the table above, in the form of its 2026-11-30 Delta.
- A set that arrives late from a future offline client answers `closed_day` (Delta 1, item 2). A later edit
  does not drop it, because the captured day still lists it.

### Tables

A sketch for the migration plans, not DDL. Every timestamp is UTC and every reference has an index.

| Table or column                      | One row per (key)                                                                            | Links, and what deleting the other side does                              |
| ------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `household_training_zones`           | household and start instant                                                                  | household: erased with it                                                 |
| `athlete_training_zones`             | athlete and start instant; zone may be "the household's"                                     | athlete: erased with them. No household id                                |
| `tracking_periods`                   | athlete and from day; one open                                                               | athlete                                                                   |
| `household_tracking`                 | household                                                                                    | household: erased with it                                                 |
| `day_captures`                       | athlete and day, **only for a day a writer copied** (Delta 2, item 3)                        | athlete                                                                   |
| `captured_occurrences`               | the K14 identity                                                                             | athlete; assignment and workout **set null**, identity kept as opaque ids |
| `captured_rows`                      | captured occurrence, original or replacement, and position; targets as written (Delta 2)     | occurrence; prescription and its item **set null**                        |
| `day_verdicts`                       | athlete, day and revision                                                                    | athlete                                                                   |
| `streak_policies`                    | `clientId`; the newest row for an athlete and start day applies                              | athlete                                                                   |
| `day_excusals`; `excused_days`       | excusal; athlete and day, **where not revoked**                                              | athlete; its excusal                                                      |
| `audit_events`                       | operation id and phase                                                                       | household; athlete (a real `profile_id`)                                  |
| `rotation_slots`; `rotation_anchors` | program and position, live; assignment and from day                                          | workout; assignment                                                       |
| `sessions`                           | athlete, day, workout and **whether it stands in for another**, live (Delta 5, item 1)       | —                                                                         |
| `workout_replacements`               | the replaced occurrence, live; an ended one is kept for a put-back                           | session; workout **set null**; its practice; the ended one it puts back   |
| `item_notes`                         | athlete, session and item                                                                    | session                                                                   |
| `prescription_target_quantities`     | target and slot                                                                              | target                                                                    |
| `program_blocks`                     | gains mode, when the rotation was last saved and by which save, archive day, copied-from id  | copied-from **set null**; no name kept                                    |
| `workouts`, `prescriptions`          | gain counting, and the last save's id and time (Delta 1, item 5); optional                   | —                                                                         |
| `movements`                          | gains archived time, `withdrawn_on` and reason                                               | —                                                                         |
| `entries`, `sessions`                | gain late-record mark and a link to the membership of who deleted it, set only while deleted | `household_members`, **set null**                                         |
| `entries`, for a practice            | gains its "this was completed" tick (Delta 2, item 4)                                        | —                                                                         |

- **One use of an export request** is one `UPDATE … WHERE used_at IS NULL … RETURNING` in the effect's own
  transaction. **The last owner** is counted after `FOR NO KEY UPDATE` on the household row.
- **Every set-null link** is a new non-aborting edge in the erasure graph and owes its guard letter,
  pre-flight and mutation (`erasure.md` invariant 8).
- **A second practice in a day** replaces a unique index, so it takes three steps: the practice's own `clientId` as its key, writers and restore moved onto it, then the old index dropped. Two phones that each log the same practice then make two, and either can be deleted. Each activity holds its own minutes, where a practice's number on `main` is the day's total.
- **One workout twice in a day,** once in its own right and once standing in, swaps a unique index in three steps too (Delta 5, item 2).
- **A target** stays one per athlete and prescribed row, and gains typed quantities. `entries.notes`
  sits on one set, and un-ticking that set would take a note with it, so the item note has its own
  table.

## Confirm it's you

**The check itself is built before G2,** by the first slice of the second adult's join, which also
tests it with an account that signs in only with Google. `DEL-1` and G2 use it and build no second
one. That test has not run yet, and it is a **prerequisite of S2**. This section is what G2 needs from
it.

- **Recent, and one level for every protected action:** the person signed in with Google within the last
  10 minutes (`RECENT_SIGN_IN_MINUTES`), read on the server and failing closed. The provider reports whole
  minutes on a token up to a minute old, so the real limit is about 11. Otherwise the write answers `confirm_again`.
- **A step that shows who and what changes** comes before the write: the person, what they can do now, and
  what they can do after. It guards against a wrong tap. It is a screen, not a field the server checks:
  the app stores no name for an adult, so a typed one would have nothing to be compared with. When it is about
  another adult, this step shows an Admin that adult's sign-in address too (Delta 1, item 22; GR13).
- **The group sees it.** For 14 days every adult is told that someone was made an Admin, was made a Member or
  was removed, with the day, beside the line the join shows for a new adult. The person removed is no longer in the group to read it: what they get is their own screen, which says they were removed, the day (from their own ended membership), and who to write to; the operator has the audit row. **The line and the audit row go if the adult who did it, or the adult it is about, has their account erased;** the changed roles and the removed person's screen stay. So S7 adds a step to the operator's account erasure: first read that login's role changes and removals of the last 14 days, and write to the group's other Admins and to anyone removed, saying only what the line said and not that anyone asked for an erasure.
- **What it protects against** is an old session left open. **What it does not:** for about 11 minutes after any
  sign-in, including one made for something else, that session can take any number of protected actions on
  anyone, so a script in the page could take them silently. One sign-in is enough to invite someone, make them an Admin once
  they join, remove the first Admin and export. Someone holding the unlocked phone passes it (D27), and so
  does an Admin who means harm. The screens never claim otherwise. _(Accepted: maintainer, 2026-12-23.)_
- **If the account test fails,** the protected actions of G2 stop and the question goes to the
  maintainer. No protected action ships with a check that can't be met or can be skipped.
- **Coming back from signing in** returns the person to the page and the step they left, through `safeInternalPath`. The address carries the page and a fixed word for the step, never what was typed. Today it lands on
  Home, which is being fixed on its own; S2 needs that fix.

## Roles and membership

- **Joining** arrives before G2. G2 checks it against this list and closes any gap: bound to one
  verified email; single use; seven days; unusable once revoked, declined, replaced or expired, purged
  or not; no athlete data before joining; accept, membership and audit row in one transaction; an
  existing member's role untouched; joining never creates a household; at most 5 pending invitations a
  group and one send per address in 10 minutes; always as Member once roles ship.
- **The role is read from the database inside the write's transaction,** by the signed-in login, `FOR SHARE`, on the row that removal and demotion update. **A membership write is the exception:** it locks the household first, then the membership rows it will update, its own caller's included, `FOR NO KEY UPDATE` in id order, and only then reads the role. So two owners demoting each other, or one leave sent twice, wait instead of deadlocking. The two owner actions on `main` move to the same check.
- **When an adult is removed, every invitation of the group that nobody has accepted is cancelled,** whoever sent it,
  so one that another owner sent to the removed adult's own address can't let them back in. An owner may have to send
  an open invitation again (Delta 4, item 3). **When an owner is demoted or leaves, the invitations they sent are
  cancelled,** those that nobody has accepted.
- **Removal and leaving** end the membership, not the login or any athlete's history. Before
  confirming, the screen says who loses access and when, that every athlete's history stays and who can
  still see it, how an adult asks for a copy or an erasure of their own data **before** they go, and
  that coming back takes a new invitation. Before a removal it also says that every open invitation of
  the group stops working. Afterwards that person sees that they are no longer in the
  group, not that they may have used the wrong account.
- **What stays about them:** the ended membership with its login id and 13+ statement, until the group
  is deleted or they delete their account; their audit rows for the audit's own 90 days, two weeks of them as the line the group sees, with no name; and a link to that membership on a record they deleted, until
  that record is restored, or erased by the purge that follows its 30 days. Erasing the membership clears the link. Deleting
  an account reaches every row that names the login, as actor or as target, and has its own proof.
- **Tiles are not a lock.** Anyone holding a signed-in phone acts as that adult.
- Nothing here relies on one household per person outside the resolver, ties a login to a profile, or
  reads an age (`ID-1`).

## Audit

`audit_events` holds the event name and version, an operation id, the kind of actor (a login, the
scheduler or the operator) with the login if there is one, the household, the athlete if there is one,
any other target's kind and opaque id, the phase, the outcome and a UTC time.

- **Commits with its effect, or neither happens:** invitations, joining, leaving, removal and role
  changes; athlete archive and restore; excusals; policy and zone changes; verdict repair; asking for an
  export.
- **Written before an effect that is not a database write:** an export released. No row, no release.
- **Not here:** a deletion asked for, cancelled or done. The deletion record already holds those, on the
  clock the notice publishes. Logging, moves and program edits are not audited.
- **A refusal is not a row.** It is one fixed Sentry message with the action and the reason word.
- **Never in a row:** a name, an email, a note, an excusal reason, a weight, a token, a request body, or an old or new value. The columns are typed, with no free-form one, and a test pins the column list. **One stated exception, in the event's name:** a role change is one of two events, made an Admin or made a Member. The group's 14-day line reads the kind and day of those two and of a removal, and nothing else.
- Kept 90 days (provisional, D17), then purged by the scheduler.

## The export

- **Asking** is a Server Action: owner, confirmed, audited. It returns a request id tied to that
  login and session, good for one download within 10 minutes.
- **Downloading** stays a `GET`. In one transaction, just before the first byte, it uses up the id,
  reads the role again and writes the "released" row. A person removed or demoted before that moment
  gets nothing; that moment is what EX3 means by released.
- **Nothing rests anywhere.** The files are built during the download, one at a time, and a failure
  part-way ends the response as an error rather than a short file.
- **New files:** the consistency report; unplanned work and activities, with a practice's "completed"
  tick; replacements, practices and those taken off or put back included; item notes; and targets as
  typed. **A practice is in two files:** `checkins.csv` keeps its rows and its bytes, the activities file lists it
  too, and the zip's README says so. Every other new activity is in the activities file only (Delta 3, item 10).
- **The full copy an adult can ask for** depends on who asks. Any adult gets their own: membership, 13+ statement and audit rows, the day and kind of each deletion of theirs still waiting, under any membership they have had in the group (none on another athlete who is 18 or older), and, if they are an athlete here, their own training record. Only an owner also gets the group's records, with excusal reasons, zones, policies and who deleted a record (named as on screen, never by login id), and never the record of another athlete who is 18 or older: that goes only to that athlete, as the notice says. The operator checks the role when the copy is made, not when it is asked for.

## Acceptance

Expected results are written before the build, by someone other than the builder. "On two connections"
means the race harness (`db:concurrency`), with a mutation that must turn it red.

### Streak (ST)

| Id   | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ST1  | For every row of § Vectors, `judgeDay` **shall** return the outcome written there under each policy                                                                                                                                                                                                                                                                                                                         |
| ST2  | **If** a commitment is open and unrelated activity was logged, **then** the day **shall** be missed, unless it is excused, and the screen that saved the activity **shall** say that it is saved and the workout is still owed. **When** Move or Skip is chosen, the sheet **shall** say what it does to the streak before it is confirmed                                                                                  |
| ST3  | **When** every required row is done, the day **shall** earn exactly one once it closes, whatever optional rows or extras were done; until then `soFar` **shall** be `earned` and the number shown **shall** already include it, once, before and after the day closes                                                                                                                                                       |
| ST4  | **When** a workout is moved, the old day **shall** be judged on what is left there and the new day **shall** owe the moved workout                                                                                                                                                                                                                                                                                          |
| ST5  | **When** a workout first due before tracking started is done on a tracked day, that day **shall** be able to earn, and the old day **shall** have no verdict                                                                                                                                                                                                                                                                |
| ST6  | **When** a program, its week, a rotation or a counting switch is edited, or an athlete is taken off, no ended day's outcome **shall** change. The fixtures include a rest day that gains a workout, a day whose workout was moved away and then stopped counting, an athlete whose last day was yesterday, and a replacement from a program the athlete is not on picked the morning after, that later gains a required row |
| ST7  | **When** `today` is the day before `settlesOn(day)`, a move, an excusal and forgotten work that reach that day **shall** each be accepted; one day later each **shall** be refused, for each of ST21's fixtures (in the replaced one, once the replacement is taken off). After a move home, an edit that removes a row **shall** change what the home day asks for, on the page and in the verdict alike                   |
| ST8  | **When** a day is settled, a correction, a deletion, a restore or a purge **shall not** change its outcome, History and Progress **shall** show the change, and the save **shall** say the day's streak result is final                                                                                                                                                                                                     |
| ST9  | **When** an operator repairs a verdict, `streakFor` **shall** return the numbers the repaired day gives, the old revision **shall** remain, and the calendar **shall** mark the day corrected                                                                                                                                                                                                                               |
| ST10 | For every day of a generated year of edits, moves and logs, the verdict a read computes just before `bringUpToDate` **shall** equal the one it stores                                                                                                                                                                                                                                                                       |
| ST11 | On two connections: settle first, and a set for that day **shall** be refused; set first, and it **shall** count. A program edit whose day turned over while it waited **shall** capture the day that ended                                                                                                                                                                                                                 |
| ST12 | **If** an excusal carries free text, a sixth reason, more than 31 days, a start more than 31 days ahead, an end before its start, a settled day or, in `excuseDays`, a day already excused, **then** it **shall** be refused and write nothing                                                                                                                                                                              |
| ST13 | **When** an excusal is changed or revoked, its settled days **shall** keep their outcome and its other days **shall** follow the change, in one write                                                                                                                                                                                                                                                                       |
| ST14 | A member **shall** see "Excused by an Admin". One read selects the reason column, through the owner scope, and removing that scope **shall** turn `db:verify` red                                                                                                                                                                                                                                                           |
| ST15 | **While** hide counters is on, no streak number or outcome mark **shall** appear on Today, the picker or Progress, in text or in an accessible name or description; move and activity facts **shall** stay                                                                                                                                                                                                                  |
| ST16 | **When** the current streak ends or shrinks and counters are not hidden, the screen **shall** name the day, the reason in words, and either the last day it can change and how, or that it is final and who to write to. The longest streak **shall** show beside the current one                                                                                                                                           |
| ST17 | Every writer that touches a table or column that feeds a verdict **shall** call `bringUpToDate`, or be a named exemption: a writer proved to refuse every day before yesterday, or the purge, proved to leave every verdict as it was, with one fixture a settled day whose verdict is not stored yet and whose every record is purged; a writer added with neither **shall** fail the guard                                |
| ST18 | **When** `bringUpToDate` throws, logging a set today or yesterday **shall** still succeed                                                                                                                                                                                                                                                                                                                                   |
| ST19 | The policy chooser **shall** say that under daily activity a planned rest day with no activity counts as missed. No screen **shall** urge training on a rest day                                                                                                                                                                                                                                                            |
| ST20 | **When** a workout moved to a day ends there not done and is moved on later, that day **shall** show "Moved to …" with the new day, **shall** be judged as a day it moved away from, and the calendar **shall** give it both the moved-here and the moved marks, in words too. Fixture: Monday's Run moved to Tuesday, Tuesday ending with it not done, and on Wednesday moved on to Thursday (Delta 2, item 6)             |
| ST21 | `settlesOn` **shall** be fixed when the day ends (Delta 2, item 2). A workout pulled forward six days and not started then **shall** make it 14 days later; moved home before the day ended, 8; moved home after, still 14; done there, 8; replaced there and the replacement done, still 14                                                                                                                                |
| ST22 | **When** a program edit owes a longer catch-up than the limit, no transaction **shall** exceed it and, left alone, the edit **shall** apply in that call. **If** it stops after a batch, **then** that batch **shall** stay, the program **shall** be unchanged, and the edit sent again **shall** apply. While one athlete's batch is held open, a ✓ for another **shall not** wait. Fixture: ten athletes, a year behind  |

### Training day (TD)

| Id  | Criterion                                                                                                                                                                                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TD1 | Across both clock changes, a move from −11 to +14 and the reverse, two changes an hour apart, and a wrong zone corrected the next morning, `trainingDay` **shall** never go backwards or give two days one date |
| TD2 | A date that never occurred **shall** be untracked                                                                                                                                                               |
| TD3 | **When** a phone's zone changes, no stored zone, day, window or verdict **shall** change                                                                                                                        |
| TD4 | **When** a zone change commits while a write waits, the write **shall** use the new day, and no writer **shall** accept a day it would have refused a moment before                                             |
| TD5 | **While** no zone is confirmed, an owner **shall** be asked again on the next visit after "Not now", and everyone else **shall** see why there is no streak                                                     |

### Programs (PG)

| Id   | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PG1  | Two athletes on one four-slot rotation holding the same workout twice, with different days and starting slots, **shall** each follow their own order                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| PG2  | **When** a rotation day is skipped, moved, excused, replaced or given extras, every later slot **shall** be unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| PG3  | **When** weekdays or the list change, the next scheduled day **shall** get the slot after the latest one already due, started or moved. One fixture moves Wednesday's workout to Thursday, then changes the days. Another logs Wednesday's workout, then reorders the list, holding one workout twice: Wednesday **shall** still ask for what was logged, and earn. A third picks another workout or a practice for today, logs nothing, then reorders the list; a fourth does the same, then changes the days: today **shall** keep both the workout it had and its replacement. The same after the replacement is taken off, with sets in it or not: today **shall** change. With one picked, `setStartingSlot` **shall** leave today unchanged and start the new slot tomorrow                                                                                                                                                                                                                                |
| PG4  | The day page, the writers' check, the preview and the capture **shall** give the same workouts and rows for every fixture day                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| PG5  | **When** a workout moved away from an ended day is edited or removed from the program, the day it was moved to **shall** show, and accept sets for, the rows it was captured with, their targets as written included. Fixture: Monday's 3 sets of 8 missed and moved to Wednesday, and changed to 3 sets of 5 on Tuesday; Wednesday **shall** still ask for 8 (Delta 2, item 9)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| PG6  | A copy **shall** have new ids throughout, keep the optional, counting, grouping and rotation settings and the coach's notes on items, and carry no log, item note, assignment, move, excusal or anchor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| PG7  | A copy **shall** carry no target unless the person selected it, and then only for the same athlete and a matching measure                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| PG8  | **If** any part of copy-and-switch fails, **then** neither the copy nor the switch **shall** exist; a repeat **shall** make no second program                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| PG9  | **If** a workout or rotation save carries an old `editVersion`, **then** it **shall** answer `stale` and the screen **shall** keep the draft; a repeat of a save that succeeded **shall** answer `ok`. A new workout's first save, which has no version, **shall** save, and its repeat **shall** answer `ok` and make no second workout. Two people editing two workouts of one program **shall** both save                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| PG10 | On two connections, archive against put on **shall** never leave an archived program assigned. **If** the people on it changed since the panel opened, **then** archiving **shall** answer `in_use` with the new list                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| PG11 | **When** a program is archived and restored, its history, export, bests and streaks **shall** be unchanged, and nobody **shall** be put back on it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| PG12 | **When** a replacement is picked and not done, the original **shall** still be owed; **when** it is done, the original **shall** be credited once and the movements actually done **shall** get the history. A practice standing in **shall** credit it only with its "completed" tick, given today or yesterday (a later one answers `closed_day`), and one practice **shall** credit one workout                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| PG13 | **When** `setTarget` carries a weight far above that athlete's logged weights, it **shall** answer `check_weights` with their last weight and its day, and save nothing; sent again as kept, it **shall** save the number as typed; with the number changed since, it **shall** ask again. On `setTarget`, an athlete with no logged weight for the movement **shall not** be asked about                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| PG14 | Every write that gives an athlete a prescribed weight **shall** be in the list of roads, and each road marked as asking **shall** pass PG13's cases; each D29 road **shall** also name an athlete with no logged weight for an exercise and save nothing until the person goes on; a writer missing from the list **shall** turn the test red                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| PG15 | At 100 programs, archived ones included, every way to make one **shall** answer `limit_reached` and write nothing; at 99, on two connections, exactly one **shall** succeed. S6 builds it, for the ways that exist today too                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| PG16 | **When** a program goes back from taking turns to set days, its last saved week **shall** apply, every ended day's outcome **shall** be unchanged, an athlete with anything logged today, or another workout picked for today, but not one with only a taken-off replacement's sets, **shall** keep today's workout, today and once it has ended, while another with neither gets the week's. With nothing changed in between, what the page showed for each athlete **shall** be what their next seven days ask for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| PG17 | **When** a done replacement is taken off before the day is official, the confirm **shall** name the workout owed again, and its sets **shall** stay as activity. Put back on the original's day, with nothing ticked on it since, it **shall** credit the original again, as a new record naming the ended one. Once the day is official, both **shall** answer `settled` (Delta 2, item 5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| PG18 | **When** one workout is on a day in two versions, matching ones **shall** be listed once; different ones **shall** both be offered, the day **shall** be done when the picked one is, and the other **shall** never count as missed and be noted as not picked. A change of days that causes it **shall** be accepted. Fixtures: a matching pair; a mismatched pair, one picked and done; neither done (Delta 2, item 8). With no set logged, a reload or another phone **shall** show the choice again (Delta 3, item 8)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| PG19 | **When** a workout stands in for another on a day where it is also due in its own right, doing it once **shall** credit the workout it replaced, and the day **shall** still ask for it in its own right. Fixture: log one, then move the other, which **shall** be accepted (Delta 2, item 11)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| PG20 | **When** a program edit changes a workout already started today, today **shall** still ask for what it asked before and the edit **shall** apply from the next occurrence. **If** the copy fails, **then** the edit **shall** be refused, and no ✓ **shall** be. On two connections, a first ✓ that lands during the edit **shall** leave today asking for the version in force when that ✓ committed (Delta 2, item 10)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| PG21 | **When** a workout save would leave no exercises in a workout that stands in for another, today or yesterday and not yet captured, it **shall** name the replacement and save nothing until the person confirms, and **shall** check again then. With only optional rows left it **shall** save without asking (Delta 2, item 13)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| PG22 | **When** a set of a workout is logged, `replaceWorkout` on it **shall** answer `started` and write nothing; **when** its last set is un-ticked, today or yesterday, it **shall** succeed (Delta 3, item 2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| PG23 | **When** a replacement with nothing logged in it is taken off, it **shall** go at once, with no question. **When** a partly logged one is taken off, it **shall** ask as PG17 does and keep its sets as activity; its other sets **shall** then answer `not_scheduled` to a ✓, and `addForgottenSets` on it `not_started`, unless that workout is due that day in its own right. Put back, its unlogged sets **shall** take a ✓ again while the day is today or yesterday. **If** nothing is logged in it any more, **then** putting it back **shall** answer `not_started` (Delta 3, item 2)                                                                                                                                                                                                                                                                                                                                                                                                                    |
| PG24 | **When** a practice standing in is ticked as completed with no minutes, or with minutes outside 10 to 300, the write **shall** answer `bad_value` and the workout **shall** still be owed. Correcting a completed one's minutes to blank, or outside 10 to 300, **shall** answer `bad_value` at any age. From two days after, un-ticking it **shall** answer `closed_day`, and taking the replacement off **shall** still work until the day is official. A walk, or any activity but wrestling practice, **shall** be refused as a replacement with `invalid` (Delta 3, item 2)                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| PG25 | **When** a day offers two versions of a workout, the pick **shall** be changeable until a set of the picked one is logged; then a set of the other **shall** answer `started` until the picked one's last set is un-ticked. A forgotten set, up to seven days back, **shall** save the pick as a set logged on the day does; at eight it **shall** answer `closed_day`. Clearing a finished day and restoring it **shall** leave its outcome as it was, with a set only the other version holds logged and un-ticked in between too; one fixture's finished version is the other with a set fewer. An unfinished day, cleared and restored with nothing logged in between, **shall** get its pick and its outcome back, also when its sets finish the other version. Restoring a deleted set that the picked version doesn't hold **shall** answer `started` while the picked one has a set. On two connections, a first set of each version **shall** leave one pick and one `started` (Delta 3, items 2 and 8) |
| PG26 | **When** an order is saved, or a program switched either way, after someone else saved or switched, it **shall** answer `stale` with the program's mode, its order and its `editVersion`, also when an athlete's day moved on too. **When** only an athlete's day moved on, or who is on the program changed, it **shall** answer `stale` with the new preview, and sent again with that preview it **shall** save. Fixture: the place moves between two slots of one workout. **When** a week that differs from the kept one is saved while workouts take turns, it **shall** answer `stale`. Going back when no workout has a day in the kept week **shall** answer `invalid` without a week. **When** the `editVersion` matches, an order for a program on set days, and a switch to the mode it already has, **shall** answer `invalid`. Each refusal **shall** write nothing (Delta 5, item 4)                                                                                                              |
| PG27 | Every edit of an archived program, and Put on, **shall** answer `archived` and write nothing. A repeat of the last save by its id, or an edit whose result is already so, **shall** answer `ok`. `restoreProgram`, `removeTarget`, a copy of the program, and any write to what was logged under it **shall** still work (Delta 5, item 5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| PG28 | An athlete's own number **shall** apply on the program's last day, and a kept copy of any day it applied to **shall** still show it. After `removeTarget`, the item's removal or the removal of a start (but Delta 6, item 3), or once the last day has ended and the athlete's days are next kept, `prescription_targets` **shall** hold none of it. Put on again on the last day **shall** keep it; on a later day it **shall not** come back. `removeTarget` **shall** work for an archived athlete and on an archived program (Delta 5, item 6; Delta 6, item 3)                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| PG29 | **When** the old session index is gone, a second live session of one workout for an athlete and day **shall** be refused when both stand in, and when neither does, and accepted when one does. A session written without the two columns **shall** read as the workout in its own right, and a ✓ **shall** add to it. On a day with two different versions, a ✓ that names neither **shall** answer `program_changed` (Delta 5, items 1 and 2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| PG30 | **While** something stands in for a workout, a ✓, a forgotten set and a restore of a set of that workout, in either of its versions, **shall** answer `program_changed`, and replacing, putting back on or moving either, **shall** answer `replaced`. Fixture: log it, un-tick it, replace it, then Undo. Once it is taken off, each **shall** work again. Once the day is official, a restore **shall** work and leave the outcome as it was (Delta 5, item 8)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### Logging (LG)

| Id  | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LG1 | With every program archived, a person **shall** be able to log strength, a practice and a second practice, today and yesterday; the same tap sent twice **shall** make one practice                                                                                                                                                                                                                                                                                                                                                                                                 |
| LG2 | A forgotten set **shall** be accepted seven training days back on a workout that was due that day with nothing logged, and on one with a recorded set, dated that day; at eight it **shall** answer `closed_day`. With nothing due and nothing recorded it **shall** answer `not_started`. It **shall** be marked as added late                                                                                                                                                                                                                                                     |
| LG3 | Each logged type **shall** be correctable and deletable at any age, keeping its day, identity and prescription snapshot                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| LG4 | A deleted record **shall** restore on day 30 and answer `expired` on day 31. A restore **shall** never replace a newer record, and answers `slot_taken`. A Member **shall** be able to restore an archived athlete's record, by itself or with a cleared day; deleting it again **shall** be refused until the athlete is restored                                                                                                                                                                                                                                                  |
| LG5 | **When** the purge runs twice, or fails and runs again, the result **shall** be the same. **If** no run has succeeded for 36 hours, **then** the check that watches it **shall** open an issue                                                                                                                                                                                                                                                                                                                                                                                      |
| LG6 | **When** a save is interrupted, the screen **shall** never show it as saved, and a retry **shall** make one record                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| LG7 | An owner **shall** see every record waiting to be erased, however it was deleted, with who deleted it and when it goes, and be able to restore it. A member calling that read **shall** get nothing. After a restore the record **shall** carry no link to who deleted it; erasing that person's membership **shall** clear the link and leave the record; an adult removed and joined again **shall** be shown as they are listed now; a repeated delete by a second person **shall** keep the first. No other read, file of the in-app export or error payload **shall** carry it |
| LG8 | **When** the reps or seconds typed for a set are more than 3 times its target, or more than 3 times last time's if it has no target, the screen **shall** ask once before saving. Kept, the number **shall** save as typed and be able to be a best; changed, the new number **shall** be judged afresh. A correction **shall not** ask about a number the person did not change. Exactly 3 times, and a set with neither to compare with, **shall** save without asking. The server **shall** never refuse a set for this (Delta 3, item 4)                                        |

### Last time and the note (LT)

| Id  | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| LT1 | Last time **shall** show the latest earlier date with that movement, through a rename, a program change and unplanned work, with same-day sessions kept apart                                                                                                                                                                                                                                                                                                                                                                                                |
| LT2 | The value offered for reuse **shall** skip hidden, unknown, no-copy and incomparable values, and opening the sheet **shall** write nothing                                                                                                                                                                                                                                                                                                                                                                                                                   |
| LT3 | The day page **shall** make the same number of queries for one item as for twelve                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| LT4 | The sheet **shall** link to that day's page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| LT5 | The note **shall** be reachable from More, never required and never pre-filled. Beside the field, before typing and without a tap, it **shall** say, and the field **shall** be described by: "Everyone in your group can read, change or remove this, including people who join later. Not for injuries or illness."                                                                                                                                                                                                                                        |
| LT6 | With a unique string saved as a note and an excusal made, neither the string nor the excusal's reason column **shall** appear in any Progress response, the report, an audit row or an error payload, a failed or `stale` save included, for the stored note and for the words typed                                                                                                                                                                                                                                                                         |
| LT7 | A removed note **shall** be erased at once and restorable by nobody, one hidden with its session included. **When** a session's last live record is deleted, un-ticked or cleared, its notes **shall** leave every read and export, come back with the first record restored, and be erased by the same purge; the clear and delete dialogs **shall** say so                                                                                                                                                                                                 |
| LT8 | **If** the note there now is not the one a person's page showed, or that one is gone when they save, **then** the save or removal **shall** answer `stale` and write nothing, and the screen **shall** show the newer note or say it was removed, keep what was typed and ask first. On two connections, two saves from one version **shall** store exactly one. A repeat of a save that succeeded, with nothing changed since, **shall** answer `ok`; a first save sent again after the note it made was removed **shall** answer `stale` and write nothing |
| LT9 | **When** the session Last time shows has a note on that exercise, the sheet **shall** show it under that session's sets, as "Note that day" and its words, and the button that opens the sheet **shall** read "Last time, with a note", through a program change too. The day read **shall** say only that there is one, never its words. With no note, neither **shall** appear. A hidden session's note **shall** give neither (Delta 3, item 1)                                                                                                           |

### History and Progress (HP)

| Id  | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HP1 | History **shall** show one card per recorded workout or activity, none for a day with no log, and none for a weigh-in                                                                                                                                                                                                                                                                                                            |
| HP2 | A best **shall** compare only sets with the same movement, measure, unit, load basis and assistance; an unknown **shall** leave that measure out, never count as zero                                                                                                                                                                                                                                                            |
| HP3 | A best **shall** show its source and date. A tie **shall** go to the earliest. A sprint **shall** show no "fastest" without a measure that means it                                                                                                                                                                                                                                                                              |
| HP4 | **When** a set is corrected, hidden or restored, its bests **shall** follow                                                                                                                                                                                                                                                                                                                                                      |
| HP5 | Each named weigh-in series **shall** stay separate and be readable by every adult of the group. No change over the range **shall** show, to anyone, and no colour or judgement                                                                                                                                                                                                                                                   |
| HP6 | Every chart **shall** have a table with the same values, visible or one labelled tap away                                                                                                                                                                                                                                                                                                                                        |
| HP7 | With five years of history, the server's read for History, Progress and Last time **shall** each take at most 300 ms at the 95th percentile in the ledger's protocol, and Today's bundle **shall** contain no chart code. F0 may tighten the number, not remove it                                                                                                                                                               |
| HP8 | A best **shall** appear only on Progress: never beside a load field, as a suggestion, or with a goal                                                                                                                                                                                                                                                                                                                             |
| HP9 | With two weigh-ins at different times of one day, such as before and after practice, Progress **shall** show each in its own series, and a list that shows both **shall** use the app's order for them (G1 spec, L13); deleting one **shall** leave the other, Deleted records **shall** list each on its own, and clearing the day **shall** leave both, and an old check-in, today or on an older day (Delta 3, items 5 and 9) |

### Export (EX)

| Id  | Criterion                                                                                                                                                                                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EX1 | Every existing CSV file **shall** be byte-identical to a golden of the whole export, cut from `main` before G2's first change. With a walk and a second practice added, `checkins.csv` **shall** gain the practice and not the walk, and the activities file **shall** hold both |
| EX2 | The consistency report **shall** agree with the calendar on every day                                                                                                                                                                                                            |
| EX3 | On two connections, a removal or demotion that commits before the release transaction **shall** stop the export with no byte sent                                                                                                                                                |
| EX4 | With five years of history an export **shall** stay under 256 MB of memory, and a failure part-way **shall** end as an error the browser reports                                                                                                                                 |
| EX5 | No cell of a new file **shall** be read as a formula by a spreadsheet                                                                                                                                                                                                            |
| EX6 | An export id **shall** work once, only for the login and session that asked                                                                                                                                                                                                      |

### Groups (GR)

| Id   | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GR1  | For every new route, action and export, another group's ids **shall** give the existing 404 or refusal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| GR2  | For every action in one exported list of owner actions, a member calling it directly **shall** get `not_owner`; every other new action **shall** be allowed. An action in neither list **shall** fail the test                                                                                                                                                                                                                                                                                                                                                                           |
| GR3  | **When** two owners demote, remove or leave at once, on two connections, at least one **shall** remain, and neither request **shall** end in a deadlock                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| GR4  | A Member who asks for a full copy **shall** get their own record and no excusal reason, group record or other adult's login; an owner's copy **shall** leave out every other athlete 18 or older, their deleted records included. The list of a person's own deletions **shall** name no athlete. On two connections, a removal or demotion that commits after a request read its role and before its write **shall** refuse the write; so **shall** an ended owner row beside a live member row. A removed person's next request **shall** read and write nothing                       |
| GR5  | **If** the sign-in is older than 10 minutes, or its age is missing or cannot be read, **then** every action whose Confirm column in § Writes says "recent", leaving a group included and a group's first zone excepted, **shall** answer `confirm_again` and write nothing. **When** a role changes or an adult is removed, every adult in the group **shall** see it, with its day, for 14 days                                                                                                                                                                                         |
| GR6  | **When** an audited write commits, one row for that phase **shall** exist; **if** the insert fails, **then** the effect **shall not** happen; a repeat **shall** add none                                                                                                                                                                                                                                                                                                                                                                                                                |
| GR7  | The join **shall** pass the list in § Roles and membership, including wrong email, reuse, expiry, revoke, two accepts at once, a sixth pending invitation, one whose sender was removed, and one that another owner sent to an adult removed since                                                                                                                                                                                                                                                                                                                                       |
| GR8  | A deletion **shall** be asked for only with a recent sign-in, **shall** be cancelled without one, and **shall** be reported done only after the erase is verified                                                                                                                                                                                                                                                                                                                                                                                                                        |
| GR9  | **When** a backup is restored in the drill, no removed person **shall** get in and no invitation from before it **shall** work. The drill covers both cases in § Launch and rollback: the database as it was just before the restore can be read, and it cannot. Its fixtures include an invitation revoked since, an owner removed since, and one owner who handed over to another; no group **shall** open without an owner. Erasures are re-applied from the deletion ledger, as today                                                                                                |
| GR10 | After each kind of erasure (athlete, household, account), no audit, verdict, capture, excusal, zone, period, policy, rotation anchor, switch day, export request or deleted record **shall** carry the erased id, or the public id of an erased membership; a planted row **shall** turn the proof red                                                                                                                                                                                                                                                                                   |
| GR11 | **If** the write answers `confirm_again`, or the person gives up signing in, **then** nothing **shall** be written and the screen **shall** offer to sign in again and say who to write to. What was typed **shall** still be there after the trip, in that tab only and for the same login only, except an excusal reason, which is asked for again. It **shall** be gone once the write succeeds or is cancelled, at a sign-out the person chose (the trip's own is not one), at a sign-in by anyone else, and after 15 minutes                                                        |
| GR12 | Before a removal or a leave is confirmed, the screen **shall** say what § Roles and membership lists: before a removal, that every open invitation of the group stops working, and before an owner leaves, that the invitations they sent are cancelled. **When** an adult is removed, every invitation of the group that nobody has accepted **shall** be cancelled in the same transaction, one that another owner sent to the removed adult's address included, and their copies at the sign-in provider **shall** be gone after the commit                                           |
| GR13 | **When** the step that removes an adult or changes their role asks for that adult's sign-in address, the server **shall** return it only to a current owner, for a live membership of the caller's own group, both checked before the sign-in provider is asked. A Member **shall** get `not_owner`; another group's membership, or an ended one, **shall** give the existing 404; in both cases the provider **shall not** be called. The answer **shall not** be cached, and no log, error report, audit row, page address, kept form, export or other read **shall** hold the address |

### Every screen (AX)

| Id  | Criterion                                                                                                                                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AX1 | Every new or changed screen and sheet **shall** pass axe in both themes, have targets of at least 44px **both ways**, and not scroll sideways at 360px, or at 320px with text at 200%                                                           |
| AX2 | Every flow **shall** be finishable by keyboard. After a save or a close, focus **shall** land on the result or the control that opened it; after a refusal, on the field refused. The outcome **shall** be announced                            |
| AX3 | The confirmation **shall** be a step inside the sheet already open. What was typed **shall** survive the trip to sign in and a reload, as GR11 says                                                                                             |
| AX4 | The calendar **shall** be a table whose cells are not controls, above a list of the days with full-width rows that state each day in words and link to it                                                                                       |
| AX5 | Each day state, and provisional, moved and moved-here, **shall** have its own shape at 3:1 in both themes and in forced colours, a visible key, and its own words, such as "Tuesday 3 March, missed, not final, workout moved to Thursday"      |
| AX6 | History **shall** be a list with a **Show older** button. Loading more **shall** move focus to the first new card and keep the earlier ones in the page; coming back from a day **shall** return to the same card                               |
| AX7 | A picker tile's streak **shall** be part of its description, beside the programs line, not of its name, and **shall** say when it is not final. In an ordered list that holds a workout twice, each reorder control **shall** name its position |

### Catalog safety and diagnostics (CD)

| Id  | Criterion                                                                                                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CD1 | A withdrawn movement **shall** be missing from the picker under every name, refused on a first set with its reason shown, and still readable and correctable in the past. A day before the withdrawal **shall** be judged as before                                 |
| CD2 | A group's archived movement **shall** be missing from new selection and still loggable where already prescribed; typing its name **shall** offer to restore it                                                                                                      |
| CD3 | For a render error, a failed fetch to an athlete's URL, a tap on a control labelled with a typed name and a thrown refusal, the captured browser payload's keys **shall** equal the allowlist, and no seeded name, id, note, weight or token **shall** appear in it |
| CD4 | A production build without the reporting flag **shall** make no request to any origin but the app's and the sign-in provider's. Only the job that passed CD3 sets the flag                                                                                          |
| CD5 | The previous production deploy's writers and proofs **shall** pass against each new migration, before that migration merges                                                                                                                                         |

### Vectors

| #   | Situation                                                                                       | Schedule               | Daily                  |
| --- | ----------------------------------------------------------------------------------------------- | ---------------------- | ---------------------- |
| 1   | Every commitment done                                                                           | earned                 | earned                 |
| 2   | Required work left                                                                              | missed                 | missed                 |
| 3   | Recognized rest, no activity                                                                    | neutral                | missed                 |
| 4   | Recognized rest, with activity                                                                  | earned                 | earned                 |
| 5   | On no program, with activity                                                                    | earned                 | earned                 |
| 6   | On no program, no activity                                                                      | missed                 | missed                 |
| 7   | Everything moved away, no activity                                                              | neutral                | missed                 |
| 8   | Everything moved away, with activity                                                            | earned                 | earned                 |
| 9   | One of several moved, another left undone                                                       | missed                 | missed                 |
| 10  | On programs with no counting workout on any day, none done                                      | missed                 | missed                 |
| 11  | Excused, work left undone                                                                       | excused                | excused                |
| 12  | Excused, work done anyway                                                                       | earned                 | earned                 |
| 13  | The only commitment withdrawn, no activity                                                      | neutral                | neutral                |
| 14  | Before tracking started                                                                         | untracked              | untracked              |
| 15  | Rest, with an optional stretch due and skipped                                                  | neutral                | missed                 |
| 16  | A workout with only optional rows, on a rest day, done                                          | earned                 | earned                 |
| 17  | One row withdrawn, the others done                                                              | earned                 | earned                 |
| 18  | One commitment withdrawn, another open                                                          | missed                 | missed                 |
| 19  | Excused, unrelated activity, a commitment open                                                  | excused                | excused                |
| 20  | Two commitments on one day, one done                                                            | missed                 | missed                 |
| 21  | A workout moved onto a rest day, not done                                                       | missed                 | missed                 |
| 22  | A replacement with no required rows, nothing confirmed                                          | missed                 | missed                 |
| 23  | One set of a required row missing                                                               | missed                 | missed                 |
| 24  | Between an athlete's archive and restore                                                        | untracked              | untracked              |
| 25  | Today, everything done                                                                          | pending, so far earned | pending, so far earned |
| 26  | Yesterday, work left undone                                                                     | pending, so far missed | pending, so far missed |
| 27  | Today, work left undone                                                                         | pending, nothing said  | pending, nothing said  |
| 28  | A replacement done, the original not                                                            | earned                 | earned                 |
| 29  | A practice standing in, ticked completed                                                        | earned                 | earned                 |
| 30  | A practice standing in, minutes without the tick                                                | missed                 | missed                 |
| 31  | A done replacement taken off, the original not done                                             | missed                 | missed                 |
| 32  | One workout in two matching versions, done                                                      | earned                 | earned                 |
| 33  | One workout in two different versions, the picked one done                                      | earned                 | earned                 |
| 34  | One workout in two different versions, neither done                                             | missed                 | missed                 |
| 35  | Rest, a workout whose counting switch is off done                                               | neutral                | missed                 |
| 36  | Rest, that workout's replacement done                                                           | neutral                | missed                 |
| 37  | A day a moved workout passed through, nothing else due                                          | neutral                | missed                 |
| 38  | Standing in and due in its own right, done once                                                 | missed                 | missed                 |
| 39  | Two different versions, only the one not picked done                                            | missed                 | missed                 |
| 40  | A replacement with only optional rows, one set confirmed                                        | earned                 | earned                 |
| 41  | Excused, nothing due, with activity                                                             | earned                 | earned                 |
| 42  | One commitment withdrawn, another moved away, no activity                                       | neutral                | neutral                |
| 43  | A switched-off stand-in for a counting workout, done                                            | earned                 | earned                 |
| 44  | A workout moved away, then withdrawn, no activity                                               | neutral                | missed                 |
| 45  | A replacement whose required rows are all withdrawn, nothing confirmed                          | missed                 | missed                 |
| 46  | One workout in two different versions, the replacement of one done                              | earned                 | earned                 |
| 47  | One workout in two matching versions, the replacement of the second done                        | earned                 | earned                 |
| 48  | The only workout withdrawn, its switched-off replacement done                                   | earned                 | earned                 |
| 49  | The only workout withdrawn, its replacement not done, no activity                               | neutral                | neutral                |
| 50  | The only workout withdrawn, its counting replacement half done                                  | earned                 | earned                 |
| 51  | Two different versions, only the replaced one withdrawn, its replacement not done               | missed                 | missed                 |
| 52  | Two different versions, the picked one withdrawn after a set was confirmed, nothing standing in | earned                 | earned                 |
| 53  | One workout in two matching versions, the replacement of the first done                         | earned                 | earned                 |
| 54  | A replacement whose required rows are all withdrawn, one set confirmed before                   | earned                 | earned                 |
| 55  | A counting workout with only optional rows moved away, not rest, no activity                    | missed                 | missed                 |

Rows 44 to 55 are Delta 5's (item 7). They join `vectors.json` in the change after rows 39 to 43, and before `judgeDay` merges. Rows 39 to 43 are Delta 4's (item 6). `vectors.json` gains them in a pull request of its own, approved by
someone who builds none of the rule, before S1's `judgeDay` merges.

## Chunks and order

| Chunk                          | Delivers                                                                                                                                                                                                                                  | Why it sits here                                                                                                                                                                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **F0** Contract                | The gate below; ADR 0007 Amendment 7, ADR 0008 Amendment 3 and the ADR 0010 Delta; `RETIRE-1`'s plan amended; the prototype; the shape groups; the vectors; both lane guards reading both specs                                           | Everything reads it                                                                                                                                                                                                                                            |
| **S1** A number on Today       | Zones and tracking periods; the training day in every action; the first zone's question; captures inside every program and schedule writer; `judgeDay`; `streakFor`; the number on Today and the picker; the start. **A first zone only** | The shortest path to a correct number. Needs chunk 2w's move and change-days writers. **The start is set last,** once every writer in production captures: a day edited by an older writer could never be recovered                                            |
| **S2** Excuse, settle, explain | Audit rows; changing a zone, and an athlete's own zone; the policy; excusals; stored verdicts, settled by the writers (no nightly job: Delta 2, item 3); why a number changed; hide counters; the calendar                                | Needs the confirmation (§ Confirm it's you). **Stored verdicts come before any part of S3 that changes a day older than seven days**                                                                                                                           |
| **S3** History and corrections | History; forgotten work; corrections at any age; restore and purge; unplanned training and activities                                                                                                                                     | What changes a day older than seven days waits for S2. Forgotten work needs S1's `bringUpToDate`, and Change and un-tick for the same seven days first. Storing who deleted a record waits for `MEMBER-1` PR 5. The rest can start after F0 (Delta 3, item 10) |
| **S4** Progress                | Movement history; bests, and the question about an unlikely number (Delta 3, item 4); weigh-ins; the report; the export                                                                                                                   | The report needs S2; the rest can start after F0                                                                                                                                                                                                               |
| **S5** Last time and note      | The sheet; the note                                                                                                                                                                                                                       | The note waits for its privacy review, the notice, and S3's delete and purge working in production (D31). They cover notes, in an earlier deploy, before any note can be saved                                                                                 |
| **S6** Programs                | Copy, archive, counting and optional controls, rotation, targets, copy-and-switch, replacement, movement archive and withdrawal                                                                                                           | Each of its writers is held by S1's guard                                                                                                                                                                                                                      |
| **S7** Groups                  | Roles, removal, leaving; the in-transaction role check; confirmation on athlete archive; browser error reporting                                                                                                                          | Needs the join and `DEL-1` on `main`                                                                                                                                                                                                                           |
| **X** Exit                     | The end-to-end fixture, the drills, the measurements, the runbook walk                                                                                                                                                                    | Last                                                                                                                                                                                                                                                           |

**F0's prototype** is `docs/prototypes/beta-1/g2/`: Today and the picker with a streak, a missed day
that can still change and one that is final, the calendar, the excusal form, the zone question, History,
Progress, Last time and the note, "Not doing this one?", the archive panel, a stale save, people and
roles, leaving, and the confirmation step; and, from Delta 2 (item 7), a
practice named as the replacement with its "completed" tick, taking off and putting back a done
replacement with its confirm, and the choice between two versions of one workout on a day. Each slice's screens have the UX panel and the maintainer's yes before that slice's first screen.
Before that yes, its prototype screens pass AX1, and the calendar's marks pass AX5. One clickable prototype then joins them all, and the maintainer's yes to it comes before anything in G2 is built, S1 and F0's shape PRs included (§ Goal, Entry).

**The order before anything freezes** _(maintainer, 2026-12-24)_: the prototype is built first; the maintainer then
walks it and the scenarios, and gives feedback; then the prototype freezes; then the shapes; then S1. A change asked
for on that walk is a new answer, made before anything freezes.

**F0's shape groups,** one PR each: the streak and training day; History, Last time and Progress;
programs (rotation, versions, copy, archive, targets, replacement); groups, audit and export.

**The migration queue is one line, shared with G1b, chunk 2w, the join and `DEL-1`,** one unapplied at a
time, and the contract owner orders it. G2's part, in the order the slices need them (S6 alone has eight, so the total is above the first estimate of 13 to 16): zones and tracking periods; captures; audit and excusals; policies; verdicts; late-record mark
and purge index; practice key; the old practice index dropped; item notes; archive and copy source;
counting, optional and `editVersion`; slots and anchors; typed targets; a session's two columns and two
indexes; replacements; movement archive and withdrawal; the old session index dropped. A new check or reference on an existing table takes a second, validating step.

**In parallel after F0:** S4's movement history, bests and weigh-ins; S3's History page; S6's copy. **On one surface, one at a time:** Today (S1, S2, S4's one question, S5), programs (S6), settings (S2, then S7), each also shared
with G1b under the milestone's existing rule.

**Critical path:** chunk 2w, and the yes to the one prototype → F0's streak shapes → zones → captures → captures in every writer →
`streakFor` → Today's number → the start.

### Lanes

**Two guards read both gate specs' lanes,** from one list of the two specs in `.github/scripts/read-lanes.mjs`:
`.github/scripts/check-feature-guides.mjs`, and `apps/web/test/lane-imports.test.ts`.

| Lane           | Owns                                                                           | Reads                                                        | Done when                                                                   |
| -------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Contract owner | Shapes, writers, reads, pure rules, the nav rail, the picker tile, integration | —                                                            | Both sides of every fixture pass                                            |
| A              | Migrations                                                                     | The table sketch                                             | Each is applied and observed before a writer uses it                        |
| L              | Today                                                                          | `streakFor`, `lastTime`, the note                            | S1's, S2's and S5's e2e, and S4's for LG8, pass on the live page            |
| P              | Programs                                                                       | The program shapes                                           | S6's e2e passes                                                             |
| O              | Settings, setup                                                                | Roles, policy, zone, excusals                                | S2's and S7's e2e pass                                                      |
| H              | History (new)                                                                  | `historyPage`                                                | HP1, AX1, AX2 and AX6 on the live route                                     |
| R              | Progress (new)                                                                 | `streakCalendar`, `movementHistory`, `bests`, `weightSeries` | HP2 to HP8 and HP9's Progress part, AX1, AX2, AX4 and AX5 on the live route |

New files in L, P and O's lanes are Deltas to the G1 spec. **Contract tests on both sides:** the screen
renders the named fixture, and the producer seeds the state it describes, runs the real code and must
return exactly that fixture.

### Sizing

Counted from the gaps above. Ranges, because the last two counts of this kind ran over: the family
program was planned at 23 PRs and took 72, and G1's contract chunk went from 11 to 16.

| Chunk     | PRs         | What they are                                                                                                                                            |
| --------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F0        | 11–12       | Three decision records; prototype 1–2; shapes 4; vectors; lane guards; stale text                                                                        |
| S1        | 20          | Planned: 13 that keep each day's plan, 7 for the number. The estimate, 13–16, left out four that this spec asks for                                      |
| S2        | 11–13       | Migrations 3; audit; policy; excusals 2–3; settle, in the writers, 1–2; explanation; calendar; hide counters                                             |
| S3        | 27          | Planned: 12 for corrections, deletes, restore and the purge; 12 for History, forgotten work, unplanned training and activities; 3 small ones beside them |
| S4        | 14–15       | Planned: 13, one more if a measurement asks for an index, and one for the question about an unlikely number (Delta 3, item 4)                            |
| S5        | 8–9         | Planned: 3 for Last time, 5 for the note, and one if a measurement asks for an index                                                                     |
| S6        | 43          | Planned: 8 migrations, 32 others and 3 changes to the privacy notice                                                                                     |
| S7        | 9–13        | Role check 1–2; roles, removal, leaving 4–5; archive; wording and lists 1–2; error reporting 2–3                                                         |
| X         | 5–6         | End-to-end fixture; drills 2–3; measurements; evidence                                                                                                   |
| **Total** | **148–158** | About two thirds go through the contract owner's queue or the migrations'                                                                                |

**This is well above the earlier estimates.** The scope is the approved one, and the count follows from
what `main` lacks. S2 and S7 aren't planned yet, so theirs are still estimates. **The maintainer is asked again only if
a feature is added or the count passes 170** _(maintainer, 2026-12-29)_. **S1 alone gives every athlete a correct number.** These can move out without breaking
a guarantee, and moving one is the maintainer's decision: typed targets (3–4), copy-and-switch (1),
whole-workout replacement (5–8, with Delta 2's practice and taking off; Delta 2 keeps it in G2), the group's movement archive (2).

## The gate before the freeze

`BLOCK-1`, `TIMER-1` and `SWAP-1` have no approved spec; each is a backlog row. F0 walks each scenario
below against those rows in [plan.md](../plan.md) **as they stand on the day F0 starts**, records the
commit, and classifies it as compatible, a small change now, an additive migration later, or a conflict
for the maintainer. A `refine-idea` session on any of them is welcome before that day and does not hold
F0. No column is added for a future need alone. **`SWAP-1` and `BLOCK-1` build after G2, not alongside it,**
"unless we can freeze a contract and work out an intelligent way of working on multiple things at once" _(maintainer,
2026-12-24)_.

| Later work | Walked scenario                                   | Kept open here                                                                                               |
| ---------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `BLOCK-1`  | A workout moved from week 3 to week 4 of a block  | First due day kept; one resolver that can take a week as input; archive's rule is a policy, not a constraint |
| `TIMER-1`  | A timer checks off sets, then is abandoned        | Confirmed sets are the only history; no "finished" flag on a workout                                         |
| `SWAP-1`   | One exercise is swapped inside a replaced workout | The original, the replacement and what was done are three separate facts                                     |
| `ID-1`     | An athlete moves to another household             | No table holds both ids as a key; the actor is a login, never a profile                                      |
| `HIST-1`   | A past week's full layout is asked for            | Captures keep every row, optional ones and targets too; before a capture, the dated facts do                 |
| Insight v1 | Two athletes' work is compared                    | Comparable groups are data, not screen logic                                                                 |

## Scope register

Every row the milestone says nothing places, and the by-hand steps gate 2 owns. "Verify" means the
slice's plan opens the code and tests first, since a tracker entry isn't proof.

| Row                             | Disposition                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------- |
| `PICK-1` PR 4                   | S6, verify what the G1 mounts left. No second picker                                   |
| `GAP-3` PR 4b                   | G1b, with its typed weights. Nothing is retired in G2                                  |
| `SCHED-1` 1b, 1d, 1e            | S6. Dated weekdays are G1's; rotation is here                                          |
| `ASSIGN-READ`                   | S6's library read; verify                                                              |
| `V1-22` A4-3c, A4-4             | S6; A4-4 waits for archive                                                             |
| `V1-22` chunk 3's verdict       | S1 and S2. No verdict is backfilled                                                    |
| `PROGS-1`                       | The list is on `main`. S6 adds archived, copy and who is on each                       |
| `PROGS-2`                       | Later: duration, muscle and equipment summaries                                        |
| `TGT-1`                         | S6. Its plan is revised first, and does not hold the migrations behind it              |
| Changing a superset mid-workout | Later, with `TIMER-1`, `BLOCK-1` and `SWAP-1`                                          |
| `ITEM-1`, `ACT-1`               | Tracking types are on `main`. Activities are S3's                                      |
| `V1-16`                         | S4, open to every adult (D32). Wider charts: Insight v1                                |
| `CAT-4`, `CAT-5`                | Not in G2: both rows say "wanted before the pilot". S6 builds only the withdrawn state |
| `PROF-1` rename and archive     | On `main`. S7 adds the confirmation and audit row to archive                           |
| `V1-24` corrections             | S3 finishes every type at any age                                                      |
| Browser error reporting         | S7 (D18)                                                                               |
| `DEL-1`, the join               | Before G2. S7 closes gaps only                                                         |
| `FEED-0`                        | S3, as History                                                                         |
| `HIST-1`                        | Deferred                                                                               |
| `MANUAL-1` A4, A5, A7           | S7. The removal correction and its runbook section retire with it                      |
| `MANUAL-1` D3                   | Archive in S6. Erasing a program on request stays the operator's                       |
| Two more reviewed starters      | Not in G2 unless the maintainer adds them                                              |
| `SET-1` (kg and lb)             | Not in G2: no need shown                                                               |
| Moves in the export             | In the consistency report only                                                         |

**From the by-hand program build on `main`:** rotation is S6's. Ranges for sets and reps exist as
stored quantities; S6 verifies the editor. A 30-character cut of workout names, a workout-level note,
a per-workout tracking type and swapping a movement in place stay unplaced, for the maintainer.

## Privacy

Each line is an obligation of the PR that starts the storage: its inventory row, its place in the
erasure graph and in the export, and the notice, **before** the first row is written (D22).

| New data                                                                                                                 | Who sees it                                                                             | Kept                                                                                                                                                                                                                          | Erased with                                                                      | Leaves in                                                         |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Captures, the targets as written included (Delta 2, item 9); verdicts and their revisions; tracking periods              | The group                                                                               | Captures, as long as the athlete's training history; the rest, while the athlete exists                                                                                                                                       | The athlete, or the household                                                    | The report                                                        |
| Excusal, revoked ones included                                                                                           | The group; the reason, owners only                                                      | While the athlete exists. The reason, until a revoke that leaves no settled day                                                                                                                                               | The athlete                                                                      | The report, without the reason; the full copy                     |
| Streak policy, hide counters                                                                                             | The group                                                                               | While the athlete exists                                                                                                                                                                                                      | The athlete                                                                      | The full copy                                                     |
| Household zone; athlete zone                                                                                             | The group                                                                               | Until no unsettled day needs the row; the newest always                                                                                                                                                                       | The household; the athlete                                                       | The full copy                                                     |
| Unplanned sessions, new activity types, replacements, a practice standing in, one taken off or put back                  | The group                                                                               | As any log                                                                                                                                                                                                                    | The athlete                                                                      | The export                                                        |
| A practice's "this was completed" tick (Delta 2, item 4)                                                                 | The group                                                                               | As the practice                                                                                                                                                                                                               | The athlete                                                                      | The export                                                        |
| Late-record mark                                                                                                         | The group                                                                               | As the record it is on                                                                                                                                                                                                        | The athlete                                                                      | The full copy                                                     |
| Who deleted a record, as a link to their membership                                                                      | Owners                                                                                  | Until the record is restored, or erased by the purge that follows its 30 days                                                                                                                                                 | The athlete; cleared when the membership is erased                               | An owner's full copy; that adult's own, without the athlete       |
| Item note                                                                                                                | The group, siblings and later members included                                          | Until removed, then gone at once; with a deleted session, erased by the purge that follows its 30 days                                                                                                                        | The athlete                                                                      | The export                                                        |
| Typed targets                                                                                                            | The group                                                                               | While the athlete is on the program, its last day included, then until the next `bringUpToDate` for them; an archived athlete's until restored or erased. A kept day's copy stays, as the captures row says (Delta 5, item 6) | The athlete                                                                      | The export                                                        |
| Which occurrence a session was: the day its workout was first due, and whether it stood in for another (Delta 5, item 1) | The group                                                                               | As the session                                                                                                                                                                                                                | The athlete                                                                      | The full copy; with a replacement, the export too                 |
| An athlete's place in the turns, and the day a switch reaches them                                                       | The group                                                                               | As the assignment, one that has ended included                                                                                                                                                                                | The athlete                                                                      | The export, as what each day asked for; the full copy has the row |
| That a program or movement is archived; a library movement's withdrawn day and reason                                    | The group; for a withdrawal, everyone                                                   | Until brought back                                                                                                                                                                                                            | The household, or the program or movement itself; a library movement is nobody's | —                                                                 |
| Copy source of a program                                                                                                 | The group                                                                               | While both programs exist                                                                                                                                                                                                     | Either program                                                                   | —                                                                 |
| Audit rows                                                                                                               | The operator; for 14 days the group sees the kind and day of a role change or a removal | 90 days                                                                                                                                                                                                                       | The household, the athlete, or the login named                                   | That adult's full copy                                            |
| Export ids, with the athlete, and the login and session that asked                                                       | Nobody                                                                                  | 25 hours, when every daily run succeeds                                                                                                                                                                                       | The household, the athlete or the login                                          | —                                                                 |
| A form kept in the browser through a trip to sign in: an athlete and dates, a zone, or a membership and a role           | The same login, in the same tab                                                         | Until saved or cancelled, 15 minutes at most                                                                                                                                                                                  | It never reaches the server                                                      | —                                                                 |
| The id of the last save of a workout, rotation, target, note or excusal                                                  | Nobody: no read returns it. It shows when the save was made                             | Until the next save                                                                                                                                                                                                           | With the thing saved                                                             | —                                                                 |
| The id of the save that made a note, kept as a mark once the note is removed (Delta 4, item 5)                           | Nobody: no read returns it                                                              | With the note, then as long as its session                                                                                                                                                                                    | With the session, and by the purge that erases it                                | —                                                                 |
| An adult's sign-in address, on the step that removes them or changes their role                                          | Owners, on that step only                                                               | Not kept: read from the sign-in provider each time                                                                                                                                                                            | —                                                                                | —                                                                 |
| Browser error reports                                                                                                    | The operator, at **Sentry**                                                             | 30 days                                                                                                                                                                                                                       | Not linked to anyone                                                             | —                                                                 |

- **The weigh-in trend stores nothing new.** Everyone who can open the group's app can read it, later members and an
  athlete holding a signed-in phone included, as they can each weigh-in today. S4's PR adds that view to the inventory and re-reads the notice.
- **No address holds a movement's name.** Progress's cursors carry ids. What a person types into its search does
  reach the address and the host's request log, unless S4 sends it another way; S4's PR says which in the inventory.
- **The note's field never asks about health.**
- **An excusal reason can suggest something about a person's family.** It is shown only when an owner
  opens that excusal: not on Today, the picker, the calendar or the report. The form says so.
- **A capture is a new copy of typed names, and of targets.** Removing a program, workout or item on request blanks the
  name in captures and keeps the outcome; renaming one on request renames it there too. Both runbook
  procedures change in S1. From S1's captures migration, a captured row also holds the reps, time, distance and
  weight a person wrote for the athlete, and whether each was the program's or the athlete's own target: more
  stored data about each athlete, which the data inventory's row for captures names (Delta 2, item 9).
- **The pick between two versions of one workout** (Delta 2, item 8) is saved with the first logged set, on that
  day's session, and nowhere before (Delta 3, item 8). It is that session's first due day, in the table above (Delta 5, item 1).
- **Browser error reports** go to one exact ingest host in the page's policy, with no tunnel, session
  replay, tracing or user id, and an allowlist of fields. Sentry still sees the phone's address and
  browser, and the notice says so. The page stops saying that no browser data is sent.
- **Existing adults are told.** Before a group's tracking start, and again before the item note, before who deleted a record is stored, before an Admin can be shown an adult's sign-in address, before browser reports start, and before the first copied or archived program or place in the turns, the first own number and the first replacement (S6's three notices), each gets the notice's dated "What
  changed" text, and the date is recorded. The zone question links to it.
- Hiding, archiving, erasing, and deleting a household stay four different things with four clocks. An
  erasure never waits for a restore window.

## The 52 guarantees

The compatibility promises this gate was approved with, grouped by what proves them. Every id appears
once.

| Guarantees                 | In short                                                                | Proof                                                                                                                                                                 |
| -------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FC-01, FC-03, FC-11, FC-19 | A program, who is on it, and each athlete's place in it are separate    | PG1 to PG3                                                                                                                                                            |
| FC-02, FC-06               | History survives edits, copies and archives                             | ST6, PG5, PG9, PG11                                                                                                                                                   |
| FC-04, FC-12               | One resolver, the same answer everywhere                                | PG4                                                                                                                                                                   |
| FC-05, FC-13               | A workout and its dated occurrence are different things                 | ST4, ST5, PG5; K14's vectors                                                                                                                                          |
| FC-07                      | Archive, suspension and deletion stay apart                             | PG10, PG11; the `BLOCK-1` walk                                                                                                                                        |
| FC-08                      | Copies are independent and remember their source                        | PG6, PG7                                                                                                                                                              |
| FC-09, FC-27               | Who programs, who trains and who sees can be separated later            | The `ID-1` walk; the scope test on `getHouseholdScope()`                                                                                                              |
| FC-10, FC-15, FC-20        | Timers, blocks and swaps fit without a second model                     | The gate before the freeze                                                                                                                                            |
| FC-14                      | Logging works without a program                                         | LG1                                                                                                                                                                   |
| FC-16, FC-17, FC-18        | Asked for, replaced and done are kept apart                             | PG12, ST2, ST3, EX2                                                                                                                                                   |
| FC-21, FC-22               | Joining never makes a group; a role is not guardianship                 | GR7, GR2                                                                                                                                                              |
| FC-23                      | The 13+ statement is versioned                                          | Its version test, extended to the join: a caller without a current one cannot join or set up a group                                                                  |
| FC-24                      | A restore never brings back access or erased data                       | GR9                                                                                                                                                                   |
| FC-25                      | Every kind of data has its own clock                                    | LG4, LG5; a purge test for each clock in § Privacy                                                                                                                    |
| FC-26, FC-28               | A group doesn't cancel a person's rights; nothing leaves without review | GR1, GR8, GR12, EX3, LT6, CD3                                                                                                                                         |
| FC-29, FC-46               | G1b and G2 depend only on what is real                                  | § Chunks: one queue, one guard, no feature edge                                                                                                                       |
| FC-30, FC-47               | One owner per path, checked                                             | The `lane-` lists of both specs, read by both guards                                                                                                                  |
| FC-31, FC-33               | Unknown stays unknown; old facts stay valid                             | HP2, CD5                                                                                                                                                              |
| FC-32, FC-34               | App and schema pairs are tested; nothing is retired without evidence    | CD5; the practice index is the only thing dropped, last                                                                                                               |
| FC-35                      | Debt is sorted by risk                                                  | § Scope register                                                                                                                                                      |
| FC-36                      | Each migration keeps export, erasure and recovery                       | Its plan; GR10                                                                                                                                                        |
| FC-37, FC-38               | Expected results come first, from someone else                          | F0's vectors, approved by someone other than the builder                                                                                                              |
| FC-39, FC-52               | Every requirement has evidence                                          | X's list: each criterion, its test and its result                                                                                                                     |
| FC-40                      | It works end to end                                                     | X: a trip with a move, a replacement, a log, the outcome, History, Progress and the report                                                                            |
| FC-41                      | Diagnostics are technical only                                          | CD3, CD4                                                                                                                                                              |
| FC-42                      | Critical jobs are watched                                               | LG5, GR9                                                                                                                                                              |
| FC-43                      | Targets are kept apart from measurements                                | HP7, by the ledger's protocol                                                                                                                                         |
| FC-44                      | Widening follows evidence                                               | § Launch                                                                                                                                                              |
| FC-45                      | A slice is a working path, not a screen                                 | It closes only when its e2e passes live                                                                                                                               |
| FC-48                      | Sizing follows evidence                                                 | § Sizing                                                                                                                                                              |
| FC-49                      | Changed positions are written down                                      | § What this replaces                                                                                                                                                  |
| FC-50                      | Operations don't depend on the web                                      | Every read and write is a DAL function; none reads a cookie                                                                                                           |
| FC-51                      | Automation never sets loads                                             | Every action that stores a load, target or completion requires a signed-in person's call, and the scheduler's allowed writes are a pinned list with none of the three |

## Assumptions

| #   | Assumption                                                                                                                       | Checked by                        | If false                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------- |
| 1   | A Google-only account can confirm again, provably after asking                                                                   | The join's first slice, before S2 | § Confirm it's you                                  |
| 2   | Chunk 2w lands the move and change-days writers, and makes a logging write lock the athlete `FOR SHARE` as Amendment 6 describes | S1's plan, on `main`              | S1 waits, or adds the lock                          |
| 3   | Locking the athletes of a program for an edit is quick at this size                                                              | A timed test with 10 athletes     | Capture runs per athlete, with the edit last        |
| 4   | Ten athletes, each a year behind, are caught up inside one edit's time                                                           | S1's plan, timed on real Postgres | Smaller batches; out of time, `retry`               |
| 5   | The scheduler from `PURGE-1` PR 1 is there before S3's purge                                                                     | `main`                            | S3 builds the first scheduled run (Delta 3, item 6) |
| 6   | A chart library fits the Progress route's bundle budget                                                                          | S4's plan, measured               | Plain SVG                                           |
| 7   | No supported client older than the tracking start is still writing                                                               | The deploy record on the day      | The start moves later                               |
| 8   | The join and `DEL-1` are on `main` before S7                                                                                     | `main`                            | S7 waits                                            |

The scheduler acts across groups with no login, so the pull request that builds its first run gives it its own scope, made in one place and
able to call only the pinned list above.

## Out of scope

Milestone badges and a gallery; an audit screen; rest-day planning; a timer; training blocks;
exercise-level swaps; sharing outside a group; import; coach, guardian or youth logins; ages or
birthdays; estimated maxes, goals or advice; new inputs such as effort or duration; retiring any old
field; the automatic day-7 erase; deletion for inactivity.

## Risks

| Risk                                                                                                                                          | Met by                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A program edit rewrites what a past day asked for                                                                                             | ST6, ST17                                                                                                                                                                |
| A day settles while something could still change it                                                                                           | ST7, ST11; the formula reads the windows                                                                                                                                 |
| The page and the stored verdict disagree                                                                                                      | ST10; one evaluator                                                                                                                                                      |
| The streak stops someone logging                                                                                                              | ST18; the locks in § Capture and settle                                                                                                                                  |
| A number changes and nobody knows why                                                                                                         | ST8, ST16                                                                                                                                                                |
| A streak pushes someone to train tired                                                                                                        | ST19; excusals without a cap; hide counters                                                                                                                              |
| A zone change duplicates or loses a day                                                                                                       | TD1 to TD4                                                                                                                                                               |
| A protected action ships with a check nobody can pass, or anyone can                                                                          | The prerequisite of S2; GR5, GR11                                                                                                                                        |
| Someone holding an unlocked phone passes the check, or a script in the page uses the 11 minutes after a sign-in for several actions on anyone | Accepted for G2 (D21, D27); the audit row records each action, and the group sees a role change or a removal for 14 days, unless an account it names is erased first     |
| A removed person keeps access                                                                                                                 | GR4, GR7                                                                                                                                                                 |
| A member deletes or rewrites someone's history                                                                                                | LG7 and the 30 days (D26). A correction is not reviewed and leaves no name: accepted, on this spec's approval, for groups of people who know each other                  |
| Personal data leaves in an error report                                                                                                       | CD3, CD4                                                                                                                                                                 |
| The two serial queues hold everyone up                                                                                                        | H and R start from fixtures; S1 is the short path; § Sizing names what could move out                                                                                    |
| Loads                                                                                                                                         | D20, D28, D29; PG13 and PG14. One road stays unchecked: a workout copied into a program people are already on can bring them a weight nobody compared with their history |

## Launch and rollback

- **First:** the maintainer's group, for a week. **Then** the invited family. **Then** new groups, one at
  a time, after an explicit go.
- **Turned on by** the group's tracking start. Before it, a streak shows nothing.
- **Watched in the first week:** the scheduled purge, any difference between a read and a stored verdict,
  refused confirmations, and error reports. **One** wrong verdict, one cross-group read or one personal
  value in a report stops the rollout.
- **To widen:** every criterion above has evidence; the recovery, removal, erasure and correction
  runbooks have been walked; the notice, inventory and processors are approved; the invited family's
  feedback has been read.
- **Rolling back the streak in S1:** a guarded correction, `clear-day-records`, deletes the group's zone, start, periods and captures. No log is touched. It also puts right a
  zone confirmed by mistake, so it is on `main` and ready to run before the zone question ships. It runs after a
  rollback to any app that does not capture every edit, and **before** the newer app returns. The group is asked for its zone again and gets a new start.
- **From S2,** when verdicts are stored, that correction refuses. S2 ships its own way back with its first stored verdict, and it must leave no unsettled day inside a period
  that an app without capture can edit.
- **Rolling back the app:** one deploy back is supported (CD5), with the limits below. Once a group uses a rotation, an archived program, an optional row, a workout not needed for the streak or a replacement, or any movement is archived or withdrawn, or a day offers two versions of a workout, an app from before S6 would misread it. Once an athlete has their own number, that app would show and log the program's instead, which is a wrong load. Once one workout is logged twice on a day, an app from before S6's session change can't be put back at all (Delta 5, item 3). Once unplanned training or a new activity type is logged, so would one from before S3. Once the old practice index is dropped, an app from before that loses its double-tap
  guard. Once roles are in use, an app from before S7 treats a Member's owner actions by the older check, and lets new people join as owners. Past each of those, the answer is to fix forward.
- **Restoring the database** brings back people who were removed since. The runbook gains a step before the app is re-enabled. First a branch is cut of the database as it is, and after the restore every membership's role and ended state is set to what that branch says. A group that would have no owner stays closed. The branch is deleted once that is checked, and within 7 days at most, like every other copy. If it can't be read, every group stays closed until the operator has gone through its list of people with **every** owner the restored list names, and for as long as they disagree. Either way, all open invitations are cancelled and none is sent again for anyone: a current owner invites by hand. No copy of this list is kept anywhere else.
- **Can't be rolled back:** what people wrote, records already purged, exports already downloaded, and a
  streak people have seen.

## Context read

The G1 spec and its ten deltas; the Beta 1 milestone; ADRs 0001, 0005, 0007, 0008, 0009 and 0010;
`MANUAL-1`; the plans of `RETIRE-1` and `PURGE-1`; the feature guides for the day page, day writers,
write path, delete and restore, erasure, programs, movement catalog and picker; the backlog rows named
above; the schema, writers, reads and actions behind § What `main` has today; and the sign-in provider's
public documentation on reverification, read on 2026-12-23.

## Delta 1 (2026-12-23): details settled before the freeze

From [F0's plan](../plans/beta1-g2-f0-contract.md), which settles what the contract owner's read and the
two re-checks left open, and folds in the maintainer's two answers of the same day: how a protected action
is confirmed (D21, § Confirm it's you, GR5, GR8, GR11) and a cap on programs (D30). Those are edited in
place. **Where the rest and the text above disagree, this wins.**

### Results and refusals

1. **A refusal may carry data.** Each action whose refusal does has its own result schema, and only the
   named word carries it. A screen reads the data after checking `reason`, so a word without data stays as
   it is today.

   | Word            | Answered by                                                        | Carries                                                                                                                                                                                     |
   | --------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `settled`       | `excuseDays`, `changeExcusal`, `revokeExcusal`                     | `firstAllowedDay`: the day after the last settled one. A day that is not settled can sit before a settled one, so this is not "the first day not settled"                                   |
   | `overlaps`      | `excuseDays`, `changeExcusal`                                      | the excusal in the way: its public id and its two days, never its reason                                                                                                                    |
   | `in_use`        | `archiveProgram`                                                   | the people on it now, in the panel's own row shape                                                                                                                                          |
   | `stale`         | `saveWorkout`, `saveRotation`                                      | the saved draft as it is now, with its `editVersion` (an order, a switch and a week: Delta 5, item 4)                                                                                       |
   | `check_weights` | the asking roads (§ A weight an athlete was never checked against) | G1b's own two shapes, never a third: `CheckWeight` from `saveWorkout`, whose editor is open; `CheckProgramWeight`, the same with the program, workout and item named, from every other road |
   | `started`       | `restoreHidden`, one record's answer                               | `workoutName`, `pickedFirstDueDay`, `ownFirstDueDay`: two versions share a name, so the days tell them apart; a day never recorded is `null`                                                |

   **What a refusal carries is as private as a read:** names, a draft, dates and weights go to no log and no
   error report. Only `reason` does. `resultOf` exports each word's keys, so a slice's test can assert it. **`copyAndSwitch` names the source program's ids,** in the answer and in the kept list: a call that asks writes nothing, so the copy has no ids yet. The two
   note writes answer `stale` and carry nothing, so LT6 holds: the page reads the newer note again. The two
   copies answer `stale` too, and carry nothing: the copy sends the `editVersion` of each workout it showed, and
   a difference reloads the page.

2. **Only the three excusal writes answer `settled`,** and, from Delta 2 (item 5), taking off or putting back a replacement. `excuseDays` does when any day it names is settled;
   `changeExcusal` when it would newly cover one; `revokeExcusal` when every day it covers is settled. A repeat of a revoke is known by the excusal's revoked mark and answers `ok`. Otherwise the settled days of an
   excusal are kept and the rest changes (ST13). Every other write that reaches a past day has a
   window that shuts before the day can settle, and keeps the word it has: `closed_day` for a forgotten
   set, `out_of_window` for a move. That holds for a set that arrives late from an offline client too. A
   settled day found behind an open window is a defect: the write rolls back, answers `retry` and is
   reported. **Choosing a replacement** stays today and yesterday, and answers `closed_day` outside them. ⚠️ _Delta 2, item 5:_
   `cancelReplacement` no longer takes that window. Taking off, and putting back, are open until the day is official,
   then answer `settled`. **ST7's forgotten-work clause** holds when `settlesOn` is eight days out; when a pulled-forward workout
   makes it later, forgotten work still stops after seven days, as LG2 says. A correction, a delete or a restore is never refused for age.
3. **A save on a settled day says so.** The success of a correction, an un-tick, a delete or a restore
   carries `dayFinal: true` when its day is settled, and nothing otherwise. ST8 needs it, and no shape
   above held it.
4. **`moveWorkout` answers `already_on_day`** when the workout already stands in on the target day as a
   replacement, and **`replaced`** when the workout it was asked to move has a live replacement.

### Saves

5. **`saveWorkout`** gains two fields, optional at first. `saveClientId` is one save attempt: the same id as the
   last save answers `ok`, before `stale` is judged. `editVersion` is the one the editor read, in the same statement as the rows or before them. It is the
   workout's `updated_at` in the form a hide token has (`hiddenAtSchema`: UTC text, six digits), compared as text and never
   cast. **The writer on `main` already moves that column on every save,** so a save by the previous deploy changes it
   too, and no counter column is added. The new writer reads `clock_timestamp()` once and writes that one value to it and beside the save id, so two saves in one
   transaction differ, and every writer that changes a row the save writes moves it, held beside ST17's guard. A repeat of the last save is recognized only while
   `updated_at` is still what that save wrote. A save without it
   keeps today's rule, the last change wins, so a page opened before the deploy still saves. **That ends:** a
   later pull request of S6, at least a day after the first and past the host's skew window, requires `editVersion` and the kept-weights list on a save, and the list on Put on. A save without either, or a Put on without the list, answers `stale`. PG9 and PG14 hold in full from then. `saveRotation` is new, so its `editVersion` and `saveClientId` are required from the start; its version is a saved time of its own, because a rename moves the program's. A rotation slot names a workout of its own program.
   - **A first save has no version to send.** `editVersion` is `null` when `workoutPublicId` is `null`, and only then; the schema refuses any other `null`. When the server holds no workout under its `workoutClientId`, it
     saves. When it does, the first answer was lost: the `saveClientId` rule above answers `ok`, or `stale` with the saved
     draft if someone has changed the workout since.
   - **An athlete's restore never requires the list.** Undo right after Archive sends none on purpose and is not asked (G1b's P10), so
     there a missing list means Undo, before and after this change.
   - **The first of S6's two pull requests ships the word and its text** for Put on, whose refusals have no `stale` today,
     so a page loaded between the two can show it.
6. **Each thing saved with Repeat "last"** keeps that save's id beside it, which the table sketch leaves out:
   workouts, the rotation, targets, item notes and excusals. No read returns it, `stale`'s draft included. A
   policy change is one row per `clientId`, and the newest one for a start day applies, so a late repeat of an
   older change does nothing.
7. **The kept-weights list is required** on `setTarget`, `removeTarget`, `replaceWorkout` and
   `copyAndSwitch`, and may be empty. These actions have no older caller to stay compatible with, so
   leaving it out is a refusal, never a skipped check. Where G1b shipped it, item 5 says when it becomes required: on a save and on Put on, and never on an athlete's restore.
8. **"No history" means G1b's `no_history`:** no logged weight that can be compared. D29 and PG14 read
   that way.

### Logging

9. **`addExtra` stays** as it is: one item beside a program, today only.
10. **`startUnplanned` becomes `logUnplannedSet`.** Its first set makes the session, so there is never one with
    nothing in it. That set carries a `sessionClientId`, and so may any set sent before the first answer is back; the answer and the day read give the session's **public
    id**, which every later set names, from any phone. Either id is good only for an unplanned session of that
    athlete on that day; anything else is `not_found`. The entry's own `clientId` is what a repeat is known
    by. **`addForgottenSets` has a `clientId` and a result for each set,** not one for the call.
11. **`logActivity` replaces `logPracticeSchema`** in the pull request that moves the practice onto its own
    `clientId`. It takes a named list of loggable activities, never any key. Until the one-per-day index is
    dropped, a second practice answers `day_taken`, the outcome `main` has. Minutes are optional: a walk nobody
    timed still counts. So **on an activity, blank minutes mean "not timed", and never delete it;** deleting is
    its own action. Practice's rule on `main`, where blank deletes, ends in the same pull request, and an old
    page's blank still does what that page said. The 10-minute floor stays practice's alone.
12. **The item note is online only in G2.** No time is taken from the phone. A save never replaces words its
    sender has not seen: it answers `stale` (§ Writes, D31). The version is the note's own saved time, in the form item 5's
    `editVersion` has, and never the save id. The group's pages receive it and do not show it.
13. **Corrections that had no home.** `amendUnplannedSet` corrects a set outside a program, an extra included,
    whose distance is sent with its unit;
    `amendActivity` corrects an activity. Deleting and restoring are `hideEntriesSchema` and
    `restoreHiddenSchema`, widened, for every kind and any age. **`expired`** is judged from the day in the token itself, for one record or all of a day, so it is the same before and after the purge runs, and the purge never erases a record before `expired` would be its answer.
14. **The day read** changes with them, by optional keys, so an old fixture still parses: the session's public
    id, activities, item notes, each deleted record that keeps its place (what it was and what Put back sends; no
    value, and not who), the late mark, `canAddForgotten` for the day and `canCorrect` for each record;
    and later the replaced mark and optional and withdrawn rows. `writable` keeps its meaning, a ✓ today or
    yesterday.

### Replacements

15. **Until its day is captured, a replacement counts only while its workout and program have not been removed**
    and the assignment it replaces still covers the day, as a move does in Amendment 6. Archiving is not
    removing: it does not end one. If its workout is removed before then with no set logged, the original is
    owed again. **Once captured, the captured rows stand,** whatever is removed later: that edit captured the
    day first. While a replacement counts, the original's own rows take no ✓ (`program_changed`) and the day read shows none; cancel first. Once it no longer counts, they take one again. If its workout is removed with a set already logged, the set and the replacement stand and can be read, and its other rows take no more ✓, as Amendment 6 § 5 has it for a removed workout.
16. **`replaceWorkout` answers `already_on_day`** when the workout it picks is on that day in any way. If a
    program edit or a change of days later puts it there as well, the day lists both, and doing it once counts for the
    workout it replaced; the day still asks for it in its own right (Delta 2, item 11).

### Groups

17. **A zone change for the household** locks every athlete with no zone of their own, archived ones
    included, in id order, and brings each up to date before it is stored.
18. **`changeRole`, `removeMember` and `leaveHousehold` name a membership by its public id,** never a login. A
    repeat of leaving is recognized by that id, so leaving one group never answers for another.
19. **The table sketch misses one row:** `export_requests`, one per ask (athlete, login, session, expiry, used time). It
    is used up by one `UPDATE … WHERE used_at IS NULL … RETURNING` in the release's transaction, erased with the household,
    the athlete or the login, and purged by the scheduler: each daily run takes the rows more than an hour old, so a request
    is gone within 25 hours (Delta 4, item 4). A request is dead after 10 minutes, and a login has at most five
    open. No other confirmation is stored.
20. **Three reads were missing.** `excusalsOf(profile)`, owner only. `groupPeople()`, in two forms: every adult gets the adults (role, day joined and "you"), with the public id of their own membership beside the list, never on a row, and the last 14 days' role changes and removals, by kind and day; an owner also gets every adult's membership public id and the pending invitations with their addresses. `streakSettings(profile)`, any adult: the
    policy, the zone and whether counters are hidden. **While counters are hidden, `streakFor` leaves the numbers out,**
    rather than sending them with a flag.
21. **The key is `excusalReason`,** not `reason`, in the excusal writes and in `excusalsOf`. `reason` is already the
    word a refusal carries and a move's reason, which the group sees, with the same five values, so no test could tell a
    leak from either.
22. **No adult has a name here.** The app stores none, and the join chose not to show admins each other's address.
    Who deleted a record, and who a role change is about, are shown the same way: role and day joined. Two
    adults who joined on one day look alike. So the step that removes an adult or changes their role, and only
    that step, also shows the address they sign in with: to Admins only, looked up from the sign-in provider then, and
    never stored or logged. The list stays as it is. The notice and the inventory change before that screen ships.
    _(Maintainer, 2026-12-23.)_
23. **The role check inside a write is the scope module's.** One function there reads the role in the
    transaction, by the scope's household and the login, through the one definition of a live membership, so an
    ended owner row beside a live member row never counts. It returns its own type, which every G2 owner
    writer requires; the request's own owner scope is not enough. GR4 gains that case. S1 builds it, for
    `setTrainingZone`, the first owner's write, and S7 moves the two owner writers on `main` onto it.
24. **The caller words and the list of owner actions are defined once,** with group 1's shapes: `not_owner`, and
    `confirm_again`, the word the join, `DEL-1` and the Admit screen already use. So is a second list, the actions that need a recent sign-in: those, and `leaveHousehold`. A test holds that every action on the first can answer the first word, and every action on the second the second. Each list grows with its group's shapes, and a name on it with no registered result fails.
25. **A word joins an existing list when a writer first answers it,** in its slice. So `stale` on `saveWorkout` and Put on, and `replaced` on `moveWorkout`, are S6's to add, with the text each screen shows; F0 adds only the optional fields. F0 puts a new word only in the
    results of new actions, so no screen or writer on `main` changes for a rule nobody enforces yet.
26. **`soFar` is never `missed` for today.** It is left out instead, so no read can say it (vector 27).
27. **Taking someone off a program ends what was moved past their last day,** as ADR 0007 Amendment 6 has it (§ 4, signed 2026-12-01). The old day stays neutral, and a later Put on, which makes a new assignment, does not bring the moved workout back. A Put on the same day reopens the same assignment (Amendment 4), so the moved workout is due again, unless Take off removed a start dated today: that Put on is a new assignment, and the workout is due on its home day. Archiving a program ends assignments the same way, so § Writes now says the same.

### Limits

| Writes                                                                                      | Limit                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `addForgottenSets`, `logUnplannedSet`, `logActivity`                                        | The row writes' (`ROW_WRITE_RATE_LIMIT`)                                                                                                                                                             |
| `askForExport`                                                                              | The export's (`EXPORT_RATE_LIMIT`), at the ask; the download uses up its id                                                                                                                          |
| Everything else                                                                             | The ordinary one (`MUTATION_RATE_LIMIT`)                                                                                                                                                             |
| Every way to make a program: `createProgram`, `copyStarter`, `copyProgram`, `copyAndSwitch` | The ordinary one, **and at most 100 programs in a group** (`MAX_HOUSEHOLD_PROGRAMS`), archived ones included, counted under an advisory lock, as the items cap is and answered `limit_reached` (D30) |

The limiter lets a write through when its store is down, so the cap, not the limiter, is what bounds programs,
which nobody can delete. Revoked excusals have no cap: only an owner makes them, 31 days at a time, and they
go with the athlete.

**An accepted risk, tracked:** a workout copied into a program someone is on brings its weights with no
far-weight question (D29). It has its own tech-debt row, "A workout copied into a program someone is on brings
its weights with no far-weight question".

## Delta 2 (2026-12-24): the maintainer's later decisions

_Roadmap alignment (2026-12-25): checked against the private roadmap; nothing to add here._

The maintainer's decisions of 2026-12-23, 2026-12-24 and 2026-12-27, made after the spec was approved. Each is attributed
below. The text above is changed wherever it would otherwise mislead, and points here. **Where the rest and this
disagree, this wins,** over Delta 1 too. ADR 0007 changes with it, by Amendment 8 (item 15), so the spec
and the signed scheduling record keep saying the same thing. None of D31 to D33, PG16, LT8 or HP5 changes.

### People

1. **An adult invited once roles ship joins as a Member, and an Admin can make them an Admin afterwards**
   _(maintainer, 2026-12-27)_. D23 stands as written, so this item changes nothing above. `changeRole` makes a Member an Admin,
   after a recent sign-in, and every adult in the group is told for 14 days (D2, § Confirm it's you). An
   invitation sent before roles ship still makes an owner ([the join's plan](../plans/beta1-join.md)).

### When a day is final, and what is kept

2. **A day's official date is fixed when the day ends** _(maintainer, 2026-12-23)_. For a day D it is the latest
   of D + 7 and, for each workout that sits on D unstarted when D ends and was pulled forward from a later day, that
   workout's first due day + 7. D is official from the next date, never later than D + 14. A later move does not
   change it, and a pulled-forward workout that was done gives the usual D + 7. This replaces `settlesOn`'s reading
   of "the occurrences now on that day", and with it "moving a workout home may bring the date forward, even to
   today" (§ Capture and settle). The date is read from the moves as they stood when D ended, so a move write keeps
   them (item 3). ST7's fixtures change with it, and ST21 holds them.
3. **No stored row per athlete and day, and no nightly job** _(maintainer, 2026-12-23)_. While nothing destructive
   has acted, a closed day's facts are worked out from dated facts. Every writer that would destroy a fact first
   settles each of its athletes' days whose official date has come, then copies the facts of every other ended day,
   through one shared helper (`bringUpToDate`), in its own transaction. **At most 300 athlete-days are caught up in
   one transaction** _(this spec, 2026-12-27)_; a longer backlog is worked off first, in batches, inside the same
   call (§ Capture and settle, ST22). The kept facts last as long as the athlete's
   training history, and go with either erasure, the athlete's or the household's. This replaces "one row per
   athlete and day, even when nothing was due" and the nightly job, so LG5, § Launch and rollback, S2's chunk and
   § Sizing lose the job, and § Privacy keeps captures with the training history. **A reading, which the
   maintainer may overturn:** the rest fact (R1) is one of the facts a copy keeps, so a day a writer copied still
   has a row of its own, and a day no writer reached has none.
4. **A practice can stand in for a due workout** _(maintainer, 2026-12-24)_. "Any live workout of the group" is no
   longer the only replacement.
   - A practice may be named as the replacement before or after it happened, but only on the days a practice can be
     logged: today and yesterday.
   - It counts only with a **"this was completed" tick** next to its minutes, given today or yesterday. Minutes
     without the tick leave the workout unfulfilled. A late tick answers `closed_day`.
   - Any length of 10 minutes or more counts once ticked: practice's floor stays (Delta 1, item 11). The tick needs its
     minutes (Delta 3, item 2).
   - One practice earns for one workout.
   - The tick is new stored data: a column on the practice's record (§ Tables), in the export's activity file
     (§ The export), and a row in § Privacy.
   - This is the write that backs the offer the re-check took away ("An unrelated activity was offered as a
     replacement, which no write can do"): "Not doing this one?" may offer a practice, as a replacement. ST2 still
     holds for activity that stands in for nothing.
   - S6's sizing grows to cover it. Whole-workout replacement stays on § Sizing's list of what could move out, and
     that stays the maintainer's call; this decision keeps it in G2.
5. **A replacement can be taken off, and put back, until the day is official** _(maintainer, 2026-12-24)_. Choosing
   one stays today or yesterday.
   - **Taking off** (`cancelReplacement`) is "Go back to …", on the replacement, even after its sets are confirmed.
     Once anything is logged in it, it asks first, naming the workout owed again: "The Run will be owed again for
     Wednesday." The replacement's confirmed work stays as itself, as independent activity. This replaces
     `cancelReplacement`'s today-and-yesterday window (Delta 1, item 2), its `started` refusal and "after that, un-tick first".
   - **Where something with logged sets is undone.** **A workout:** "Not doing this one?" shows only until one of
     its sets is logged _(maintainer, 2026-12-24 and 2026-12-27)_, and `replaceWorkout` answers `started` after
     that. To replace it then, un-tick its sets first; the control comes back while the day is still today or yesterday. **A replacement,
     a practice included:** nothing has to be un-ticked. "Go back to …" takes it off, as above.
   - **Putting back** (`putBackReplacement`) the same replacement, with the same work already completed, is allowed
     until the day is official, on the day the original still sits on, when nothing has been ticked on the original
     since. It is a new record that names the ended one. Once the day is official it answers `settled`, as taking
     off does. A tick on the original since answers `started`, and an original no longer on that day
     `not_scheduled`. F0's programs group may rename the action or the words.
   - A practice that wasn't ticked in time still can't be counted late. Putting a replacement back is the one
     exception to the today-or-yesterday rule.
   - **A capture loses no row for it.** It keeps the original's rows and a replacement's beside them; taking off and
     putting back change which the day reads. This replaces "one picked or cancelled for a day already captured
     adds or removes those rows in its own write": one picked still adds its rows, and none is removed.
6. **A day a moved workout passed through says so** _(maintainer, 2026-12-24)_. Monday's Run is moved to Tuesday.
   Tuesday ends with it not done. On Wednesday it is moved on to Thursday. Tuesday shows "Moved to Thu" and counts as
   a day the workout moved away from, as Monday does (verdict line 8). This replaces "'Moved away' means away from
   the day it was first due, so a day it only passed through is judged without it." Tuesday carries both the
   moved-here and the moved marks, and its words name both, such as "Tuesday 3 March, neutral, not final, workout
   moved here from Monday and on to Thursday" (AX5). A moved workout whose days are all still ahead again is
   planned work again and follows later edits, as before, even if an edit had already copied what an earlier day
   asked for _(maintainer, 2026-12-24)_; the day it passed through keeps its own fact. ST20.
7. **The prototype list (F0) gains** a practice named as the replacement with its "completed" tick, taking off and
   putting back a done replacement with its confirm, and the choice between two versions of one workout on a day
   (item 8).

### What a day asks for

8. **The same workout on one day in two different versions: the athlete picks one** _(maintainer, 2026-12-24)_.
   Example: Upper is missed on Monday and moved to Thursday; a program edit then gives Upper an extra exercise, and
   Thursday has its own Upper too. When the two versions match, the day lists the workout once, as today. When they
   differ, the day offers both and asks for one: the day is done when the picked version is done, and doing neither
   is one missed day. The version not picked is let go: it isn't asked for again, never counts as missed, and the
   day notes that it wasn't picked. A change of days that brings this about is no longer refused (ADR 0007
   Amendment 6, point 4); moving a workout straight onto a day that already has it stays `already_on_day`. **The first logged set saves
   the pick** (Delta 3, item 8); when it can change is Delta 3, item 2. Vectors 32 to 34; PG18.
9. **A kept copy of what a day asked for keeps the targets too** _(maintainer, 2026-12-24)_. Example: Monday asks
   for 3 sets of 8; it is missed and moved to Wednesday; on Tuesday the workout changes to 3 sets of 5. Wednesday
   still asks for 8. A captured row holds, beside its sets, measure and optional flag, the reps, time, distance and
   weight as a person wrote them, and whether each came from the program or from the athlete's own target. An edit
   overwrites the program's values in place, so this cannot be added for days already captured: **S1's captures
   migration carries it from the start.** It is more stored data about each athlete: § Privacy says so, and the data
   inventory's row for captures names it. PG5.
10. **An edit doesn't change a workout someone has already started today** _(maintainer, 2026-12-24)_. Example: two
    of four squat sets are logged this morning; at noon squats become 3 sets. Today still asks for 4; the edit
    applies from the next occurrence. The **edit** copies the started day before it applies, not the set's tick, so
    "logging today or yesterday never captures or settles" stays true. A failed copy refuses the edit, never a tick.
    **F0 fixes the lock order** between that edit and a tick, a first tick that lands during the edit included.
    § Capture and settle's timing covers it. PG20.
11. **No double credit** _(maintainer, 2026-12-24)_. Wednesday's Run is replaced by Upper; a later program edit or
    change of days puts Upper on Wednesday in its own right too. Upper done once counts for the Run it replaced, and
    Wednesday still asks for its own Upper. This replaces the second sentence of Delta 1, item 16. Today "started"
    is asked by workout and day (`occurrenceStarted` in `packages/shared/src/program/dueness.ts`), so logging one
    would mark both started: the day must tell the two apart, and F0's programs shapes say how. Vector 38; PG19,
    whose fixture logs one, then moves the other.
12. **A workout whose "Counts toward the streak" switch is off earns nothing when it is done, and neither does a
    workout that replaces it** _(maintainer, 2026-12-24)_. § Words' "not activity" list gains them. A practice or
    other activity logged on its own, outside the program, still earns, and so does a counting workout that has
    only optional rows (vector 16). On a recognized rest day with nothing else done, a switched-off workout done,
    and its replacement done, are each neutral under the schedule-based policy (vectors 35 and 36). Under the
    daily-activity policy the same day is missed, by verdict line 10: it follows from the decision. ⚠️ _Delta 4,
    item 1: a switched-off workout done **as the replacement** for a counting one earns the day. The switch only stops
    a workout from earning a day on its own._
13. **Saving a workout with no exercises left, while it stands in for another, asks first** _(maintainer,
    2026-12-24)_. Before the save goes through it names the replacement, such as "Bike is standing in for the Run
    today and would have nothing left to do", and the person confirms or stops; the write checks again after the
    confirm. It covers a replacement on yesterday that isn't captured yet. No confirm when only optional rows are
    left: one confirmed set still completes it. Program saves allow an empty workout today (`items` in
    `packages/shared/src/program/program-shapes.ts` has a maximum and no minimum), so this is reachable. It follows
    `check_weights`' pattern: the save answers with the replacement and writes nothing, and the next call carries
    the confirm; F0's programs group names the word. The app has no screen that removes a workout and G2 adds none.
    If one is built later, or the operator removes a workout on request, the same rule applies: warn and confirm
    before the replacement ends. PG21.
14. **A pause or hold never turns a training day into rest** _(maintainer, 2026-12-17, applied 2026-12-24)_. One
    sentence on R1, for the work that adds pauses: G2 has none.

### The scheduling record

15. **ADR 0007 changes with the spec.** Amendment 7 "says nothing the spec does not", so every item above that
    changes the spec changes it too. This PR proposes
    [Amendment 8](../decisions/0007-scheduling-model.md#amendment-8-2026-12-24-when-a-day-is-final-what-it-keeps-and-what-can-stand-in),
    signed by the maintainer's merge. It names each point of Amendments 6 and 7, and of the 2026-11-14 notes, that
    items 2 to 6 and 8 to 11 replace. Items 12 and 13 change no outcome that record decides.

### What else follows

- **F0's order and the later work** _(maintainer, 2026-12-24)_ are in § Chunks and order, and in § The gate before
  the freeze: the prototype first, then the maintainer's walk and feedback, then the prototype freezes, then the
  shapes, then S1; `SWAP-1` and `BLOCK-1` after G2.
- **Two merged plans rest on the old rules** and change before the work they plan is built, each in its own PR:
  [S1a's](../plans/beta1-g2-s1a-days-kept.md) (the `day_captures` row for every day, the nightly job, the 28
  vectors, and "loads and an athlete's own numbers are not" copied; its 300 athlete-day limit stops being a stopgap
  "until S2's nightly job", counts days to settle too, and is timed as Assumption 4 says), and
  [F0's](../plans/beta1-g2-f0-contract.md)
  (the "count for both" case and `cancelReplacement`'s window).
- **§ Sizing** moves to 112 to 138, approved _(maintainer, 2026-12-27)_; Delta 3, item 7 changes it again. S6 gains 3 to 5: its replacement line,
  now 5 to 8, covers a practice and its
  tick, taking off and putting back, two versions of a workout on a day, no double credit and the empty-workout
  question. S2 loses one with the nightly job. S1's count stays; its plan absorbs items 2, 3, 9 and 10.

## Delta 3 (2026-12-29): what the prototype's sign-off settled

_Roadmap alignment (2026-12-29): advances `V1-16`; gates nothing; adds one idea to the backlog, `PRACTICE-1`._

The maintainer signed off the prototype, `docs/prototypes/beta-1/g2/feel-first.html`, on 2026-12-29. **Its styling is
not a decision:** no G2 pull request changes a style already on `main` unless the maintainer approves that change by
name. New screens use [the design system](../design.md). The text above is changed wherever it would mislead, and
points here. **Where the rest and this disagree, this wins.** ADR 0007 changes with it, by a
proposed [Amendment 9](../decisions/0007-scheduling-model.md#amendment-9-2026-12-29-what-the-sign-off-settled): items 2 and 3 change that record too.

1. **Last time shows that day's note** _(maintainer, 2026-12-26)_. It sits under the sets, as "Note that day". The
   button says "Last time, with a note". Opening the sheet still writes nothing (LT2), the note still never shows on
   Progress (D14), and LT6 still holds. S5 builds it, with the note. LT9.
2. **The swap cases Delta 2 left open** _(maintainer, 2026-12-27)_. PG22 to PG25.
   - Taking off a replacement with nothing logged asks nothing.
   - A partly logged one comes off with the same question as a done one, and can be put back only while something is
     still logged in it. With nothing logged there is no work to put back: it answers `not_started`, and the person
     picks it again, today or yesterday, as a new choice.
   - After it is taken off, only its logged sets stay. The others can't be ticked, nor added later as forgotten sets,
     unless the workout is due that day in its own right (Delta 2, item 11).
   - A practice's "completed" tick needs its minutes, from 10 to 300, and a later correction can't take them away.
   - After yesterday the tick can't be removed from the practice. "Go back to …" undoes it, until the day is official.
   - The pick between two versions of a workout can change until a set of the picked one is logged, for as long as
     a set can still be added: seven days back, as D25 has it for any workout that was due. Item 8 says where it is kept.
   - Only wrestling practice can stand in for a workout in G2. A practice of any sport, named by the athlete, is a
     later idea: `PRACTICE-1` in [the backlog](../plan.md#practice-1).
3. **Picking another workout, or a practice, for today keeps today as it is,** as logging a set does: a new order, new days or a switch
   between set days and turns starts for that athlete tomorrow _(maintainer, 2026-12-29, with the prototype)_. Otherwise an edit would leave a replacement standing in
   for a workout that is no longer due. The prototype says this on both screens. A replacement that has been taken off no longer counts, even with sets in it: they are activity, not the program's
   workout. With one picked, `setStartingSlot` starts the new slot tomorrow. PG3, PG16.
4. **An unlikely number of reps or seconds is questioned once** _(maintainer, 2026-12-29)_, so that a typing slip
   doesn't become a best. LG8.
   - More than 3 times the target; with no target, more than 3 times last time's.
   - _This spec's readings:_ a target given as a range is read at its top; "last time's" is the most that Last time
     shows for that item, in the same measure; it covers every screen where a person types a set, a forgotten set and a
     correction included.
   - It is a soft note, like the far-weight one (G1 spec, L9): the screen asks, and the server never refuses, as
     ADR 0010 has it for logging. Its numbers go beside `FAR_WEIGHT` in `packages/shared/src/soft-notes.ts`.
   - **S4 builds it, before a best is on any screen.** It stores no mark. A set saved before then, or by a page opened
     before then, isn't asked about, and correcting the set corrects its best (HP4).
5. **Two things on the day stay as the app has them.** Bodyweight stays near the top _(maintainer, 2026-12-29)_; the
   prototype's place for it, at the bottom, is not taken. And Detailed weigh-ins, several a day, stay: the prototype
   leaves them out, so S3 and S4 each make their screens work with them. HP9.
6. **S3 builds the first scheduled run, unless `PURGE-1` has.** Delta 2, item 3 removed the nightly job that
   settled days. It did not remove the purges. The schedule starts with the first job that needs it, and each later
   one joins its pinned list: S2's audit rows before the first is 90 days old (§ Audit), and S4's export requests
   before any request is stored.
7. **The size.** G2 goes from 112–138 pull requests to 148–158, approved _(maintainer, 2026-12-29)_. No feature is added: S3 to S6
   now have plans, which count more than the estimates did. S3 has 27, S4 14 to 15, S5 8 to 9 and S6 43. The maintainer
   is asked again only if a feature is added or the count passes 170.
8. **The pick between two versions of a workout is saved with the first logged set** _(maintainer, 2026-12-29)_, on
   that day's session. Nothing else is stored. Until a set is logged, a reload or another phone shows the choice
   again. A session whose every set is un-ticked or deleted
   holds no pick, so either version can be picked next. If sets are restored
   while none is logged, **the pick from before comes back with them** _(maintainer, 2026-12-29)_, on a finished day or
   an unfinished one, as long as no set of that session was deleted after the ones coming back. If one was, the pick is
   the only version that holds them all; if both do, the one they finish; if they finish neither or both, the one the
   session last had. Three limits. When a set was logged and
   un-ticked in between, one both versions hold isn't part of Restore all, so the last pick stands; and an unfinished
   day can come back in the other version. Within the seven days, un-ticking the sets and picking again changes either.
   And sets deleted one at a time, then put back one at a time, can come back in the other version when the first one
   back finishes it: deleting that one and putting back first a set only the wanted version holds changes it. While the picked version has a set, a deleted set it doesn't hold
   can't be restored: `started`, as logging one answers. PG18, PG25.
9. **Three answers about deleting and restoring** _(maintainer, 2026-12-29)_. ADR 0008, Amendment 4.
   - Any adult in the group may put back an archived athlete's deleted record, as every other restore. It can't be
     deleted again until an Admin restores the athlete.
   - "Clear this day" works on older days too, and removes training only. Today's Clear stops removing weigh-ins. HP9.
   - Who deleted a record is a link to that person's membership in the group, not to their sign-in account. It is
     shown as before: never a login id or an email address. LG7.
10. **What S3's plan asked of this spec.** _This spec's readings:_
    - **Forgotten work may ship before S2,** once Change and un-tick work on the same seven days. No day settles before
      the eighth, and a wrong set can be fixed or un-ticked until then. From the eighth day it can't be, until S2 is in.
    - **The purge doesn't call `bringUpToDate`.** It erases only deleted records, which no verdict reads. ST17 holds
      it to a proof.
    - **Erasing an adult's membership is not `DEL-1`'s,** which erases groups and athletes. It goes with the group, or
      on request by [`MEMBER-1`](../plans/member-1-remove-an-adult.md) PR 5. No writer stores who deleted a record
      until that PR is in production.
    - **A practice is in both `checkins.csv` and the activities file.** The first keeps its bytes. Its read on `main`
      takes every record that has no movement and isn't a weigh-in, so it has to leave the new kinds of activity out. EX1.
    - **F0's shapes for History** carry the movements done, the late count, one row for a cleared day, and a cursor
      that doesn't need a session, since an activity has none.

## Delta 4 (2026-12-30): two answers, and what the plans asked of this spec

_Roadmap alignment (2026-12-30): advances `MOT-1` and the roles half of `INVITE-1`; gates nothing._

The maintainer's two answers of 2026-12-30, and the points S4's, S5's and S6's plans and the vectors' review left to
this spec. The text above is changed wherever it would mislead, and points here. **Where the rest and this disagree,
this wins.** No outcome ADR 0007 decides changes, so it gains no amendment.

1. **A workout with "Needed for the streak" off, done as the replacement for one that is needed, earns the day**
   _(maintainer, 2026-12-30)_. The switch only stops a workout from earning a day on its own. Example: Wednesday's
   Run is needed; the athlete picks Easy mobility, which isn't, in its place, and does all of it. The Run's
   commitment is done, so Wednesday is earned by verdict line 3, under either policy. Easy mobility's rows are still
   not activity (§ Words), so the rest stays as Delta 2, item 12 has it: Easy mobility done on a rest day on its own
   is neutral under the schedule-based policy and missed under daily activity (vector 35), and a workout done in place of Easy mobility earns nothing (vector 36). Vector 43.
   - **The facts already carry it.** The stand-in's activity is `false`, as `facts.ts` says of a workout standing in
     when either switch is off, and the occurrence it stands in for counts. The vectors' own test holds an
     activity's switch to the replaced workout's, so it refuses that row: the vectors' pull request changes it to
     accept `false` for a workout standing in when the original's switch is on, and to require `false` when it is off.
   - **The editor's words.** The signed-off prototype's line under the switch says "Off: it can be left out, and
     doing it when nothing else is due still counts", which vector 35 contradicts. S6 doesn't copy that sentence.
     The maintainer's words replace it _(maintainer, 2026-12-30)_: "On: a day it's due isn't complete without it.
     Off: it can be left out, and doing it earns a day only when it stands in for a needed workout. Days that have
     ended don't change."
2. **Two matching versions of one workout share their sets** _(this spec's reading)_. They are one commitment, and
   the session holds the sets (S6's plan, § One workout, twice on a day), so a set logged in that workout on that day
   counts for both, and the facts give each the same confirmed sets. Vector 32 is that case. `facts.ts` gains the
   sentence with F0's streak shapes. If it is wrong, the facts builder and vector 32 change.
3. **Removing an adult cancels every invitation of the group that nobody has accepted** _(maintainer, 2026-12-30)_,
   whoever sent it, as `MEMBER-1`'s removal by the operator does, in its two steps (its D4): the invitations end in the removal's transaction, and the sign-in provider's copies are deleted after the commit. Otherwise an invitation that another owner sent to
   the removed adult's own address would let them back in. An owner may have to send an open invitation again.
   Demoting or leaving still cancels only the invitations that owner sent. When two owners remove each other, the
   first one wins, as before (GR3); `MEMBER-1`'s hold, for a removal the operator runs, stays its own. § Roles and
   membership, GR7 and GR12 say so.
   - **The confirm screen's words** _(maintainer, 2026-12-30)_: "Every open invite to this group stops working now.
     Anyone still waiting to join will need a new one." S7 shows them.
4. **An export request lasts 25 hours at most.** The scheduled run deletes requests more than an hour old, each
   day, so one is gone within 25 hours when every run succeeds. A request is dead after 10 minutes. This replaces
   the 24 hours of Delta 1, item 19, and of § Privacy, which no daily run could meet. S4's plan says the same; F0's PR 10
   carries it, and the notice says 25 before the first request is stored.
5. **A note's first save that arrives again after someone removed the note is refused** (`stale`) **and never
   written again**, as ADR 0010 has it. The page saw no note and there is none, so the version alone can't tell. S5
   keeps a mark: a note keeps the id of the save that made it, removing the note stores that id, and a first save with it answers `stale`. A later save's late copy finds its note gone and is already `stale`. The mark
   holds no words, no read returns it, and it goes with its session, so the purge that erases a deleted session
   erases it too (§ Privacy; S5's plan). LT8 gains the case. S3a's and S5's plans had the limit that it "stores it
   again"; they are corrected.
6. **Five more vectors,** 39 to 43, for rules no row could catch broken (the vectors' review, 2026-12-29). Each
   follows from the rules above, with its line:
   - 39: of two different versions, only the one not picked is done. The commitment is left: missed, line 6.
   - 40: a replacement with only optional rows and one confirmed set is done: earned, line 3. Vector 22 is the same
     with nothing confirmed.
   - 41: an excused day with nothing due and some activity: earned, line 4, which comes before the excusal's line 5.
   - 42: one commitment withdrawn and another moved away, with no activity: neutral, and the reason is the
     withdrawal (line 7), under both policies, since line 8 is never reached.
   - 43: item 1.
7. **What "anything logged today" counts**, for who keeps today when the order, the days or the switch between set
   days and turns changes (§ Rotation, PG16; S6's `keepsToday`) _(this spec's reading, from `main`)_. A set of that
   program logged today for that athlete, live or un-ticked, as `started` counts it, which is what Change days reads
   on `main` (`changeDaysFrom` in `packages/shared/src/program/schedule-rules.ts`); or another workout, or a practice,
   picked for today in its place and not taken off (Delta 3, item 3). Not a weigh-in, an extra, a walk, a practice
   or anything else logged on its own, nor a set of another program, nor the sets of a replacement that was taken
   off. Take off keeps its own rule, where an un-ticked row doesn't count (ADR 0007). If it is wrong, S6's
   `keepsToday` and PG3's and PG16's fixtures change. The rest of S6's D0 is Delta 5.

## Delta 5 (2026-12-30): what S6's plan adds to this spec, and five cases of the verdict

_Roadmap alignment (2026-12-30): advances `CLONE-1`, `RETIRE-1`, `TGT-1` and `MOT-1`; gates nothing._

What [S6's plan](../plans/beta1-g2-s6-programs.md) settled in its review and this spec did not hold (its D0), five cases of the
day's verdict, and what the review of this Delta added. F0's PR 9 takes its shapes from items 1, 4, 5 and 8. The text above is changed wherever it would mislead, and points
here. **Where the rest and this disagree, this wins.** No feature is added, and no outcome ADR 0007 decides changes: its
Amendment 8 already lets a workout stand in on a day it is also due, and item 1 is how that is stored. [ADR 0010](../decisions/0010-api-transports.md) gains the switch
and what an order's `stale` carries.

1. **A session records which occurrence it was.** `sessions` gains two columns: the day its workout was first due, and whether
   it stands in for another workout (`stands_in`, default no).
   - `stands_in` is part of what makes a live session unique: athlete, day, workout, stands in. **The first due day never is.**
     It is where the pick between two versions is kept (Delta 3, item 8).
   - **An empty first due day means not recorded, for good, or a session that stands in:** its replacement names the occurrence it
     replaced. A session written before the columns, or by an older app, is not standing in, so it reads as the workout in its own right.
   - **A ✓, a re-tick and a forgotten set name their occurrence:** its first due day, or that it stands in, never both. PR 9
     adds that to the forgotten set's shape, which PR 8 made. One that names neither means the workout in its own right; on a day that offers two different
     versions it answers `program_changed`, and the page shows the latest.
   - A named occurrence that isn't on the day answers `not_scheduled`, or `not_started` for a forgotten set. A set of the version not picked answers `started`.
2. **The unique index on sessions is swapped in three steps.** Today one index allows one live session for each athlete, day and workout.
   - The migration that adds the columns also adds two indexes, one for a session in its own right and one for a session standing in, and keeps the old one.
   - The app then asks for both kinds.
   - The old index is dropped once that app has been live for a day, past the host's skew window. Until then nothing can be picked in place of another workout.
3. **What S6 makes impossible to roll back.** § Launch and rollback now names every case in S6's plan. The two that matter most: an app from
   before S6 would show and log the program's number instead of an athlete's own, which is a wrong load; and once one workout is logged twice on a day, an app from
   before item 2's second step can't be put back at all, since it expects one session. Past each, the answer is to fix forward.
4. **An order and the program's mode are one thing to save over.** One `editVersion` and one save id cover both, so a switch moves
   the version as a saved order does. It is `null` until the first of either. This is the one home of the rule:

   | Write                                        | Answers `stale` when                                                                   | Carries                                                    |
   | -------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
   | Saving an order, or switching either way     | **First:** its `editVersion` isn't the one held now, so someone else saved or switched | The mode, the order and the `editVersion`, as they are now |
   | The same two writes                          | **Then:** what the preview showed isn't so any more                                    | The new preview only                                       |
   | Saving a week that differs from the kept one | The program's workouts take turns                                                      | Nothing: the page reads again                              |
   | `setStartingSlot`                            | The program is on set days, or the slot is gone                                        | Nothing: the page reads again                              |
   - **The order of checks:** a repeat, `archived`, then the rows above. Nothing is written, and the draft stays. A page shows Keep mine only for the first row, and only while the mode held now still fits what is being saved: turns for an
     order, the other mode for a switch. Otherwise it shows the latest.
   - **Saving an order** never switches. The program is on turns already; if it isn't, someone switched, and the first row answers.
     With the version matching, an order sent for a program on set days, or a switch to the mode it already has, answers `invalid`: with the line above, no page sends either.
   - **Switching to turns** sends the whole order, which holds at least one slot, or it answers `invalid`. **Switching to set days** sends no
     order. It sends a week only when no workout has a day in the kept week: without one it answers `invalid`, and so does a week sent when the kept one has a day. That week answers as
     `saveWeek` does (`once_per_day`, `limit_reached`, `not_found`).
   - **What a preview showed,** for each athlete on the program: the day it starts, the slot, or none for set days, and whether today is kept.
     It is the slot and not the workout, because one workout may fill several. An athlete put on or taken off since is a difference. The writer works it out again under the lock.
   - **A slot new in the draft carries a `clientId` the page made,** and the preview names it by that. The success gives every slot's public id and the new `editVersion`.
   - **`setStartingSlot`'s success says the day it starts,** today or tomorrow, so the page never says the wrong one.
   - The two answers that carry something are told apart by what they carry, never by a second word. A preview holds names and dates, so it is as
     private as the draft: no log and no error report (Delta 1, item 1).
   - The week editor's text for `stale` ships before the switch can be used, or an old tab says "Try again" for good.

5. **`archived` answers every edit of an archived program,** not only Put on: its names, week, order, switch, workouts, items, and setting an athlete's own number.
   The screen says it is archived and offers Restore. Not an edit: restoring it, copying it, removing an own number, and any write to what was logged under it.
   - A repeat is recognized first, as each edit's Repeat column has it. By id, that is only the last save. By state, an edit whose result is already so answers
     `ok`, a week equal to the kept one included. A workout saved by an old page with no save id can't be recognized, so it answers `archived`.
6. **When an athlete's own numbers are deleted.** At once by `removeTarget`, by removing the item, and by taking an athlete off before their
   first day counts, which removes the start. Otherwise they apply while the athlete is on the program, its last day included.
   - **One exception to "at once"** (Delta 6, item 3): a start dated today is removed (Take off, archiving the program, or a copy given to the athlete)
     while a workout of that program stands in for them today. Their own numbers in that workout stay and still apply to it today, so the
     program's weight never arrives unasked. Their other numbers in the program go at once. What stayed goes as after a last day.
     `bringUpToDate` on the same day leaves it while the workout still stands in. A Put on, for any day, is a new start: it deletes
     what stayed first and asks about the program's weights. `removeTarget` works on what stayed, and asks.
   - Once that day has ended, the next write that calls `bringUpToDate` for that athlete keeps the day first, then deletes them.
     A ✓ never does, because logging today or yesterday keeps no days.
   - **No scheduled job does it.** S6's plan had S3's purge do the same, but the purge erases only what is already deleted and keeps no days (Delta 3, item 10). So a number can
     stay after the last day for an athlete whose schedule nobody changes, and an archived athlete's stays until they are restored or erased. `removeTarget` works in both cases, and on an archived program.
     _(maintainer, 2026-12-30: they stay until then; Delta 6, item 2.)_
   - **What stays:** a kept copy of a day holds the target it was given (Delta 2, item 9), and a logged set its weight. The words beside Remove don't say that these go.
   - Put on again while the last day is still today keeps them, except after a removed start (above). Any later Put on deletes what is left first, so an old number never comes back by itself.
   - The notice for own numbers says all of this before the first is stored, and that a number in a workout standing in on the day its
     start is removed may stay until the athlete's days are next kept.
7. **Five cases the verdict and the settling date left open** _(this spec's reading, asked by S1's `judgeDay`)_. None changes a vector above.
   - **A workout moved off a day, whose required rows are all withdrawn for safety by that day.** Example: Run is due Monday
     and was moved to Tuesday; its only movement is withdrawn on Sunday. Moved away is neutral and withdrawn is neutral (vectors 7
     and 13), so both together are neutral: line 8 asks whether the workout's switch is on and it has a row that isn't optional,
     withdrawn or not. Under daily activity the day is missed, as it is with no withdrawal. Vector 44.
   - **A replacement whose required rows are all withdrawn, with nothing confirmed.** The original is still owed, because it was not
     withdrawn and can still be done: going back to it is open until the day is official. The replacement then has no required
     row, so one confirmed set finishes it, a set confirmed before the withdrawal included. If the original's own required rows are all withdrawn too, the next case applies. Vector 45.
   - **A workout withdrawn for safety, with a replacement standing in**. A finished
     replacement earns the day by line 3, whatever its own switch says, as it would with no withdrawal (Delta 4, item 1): a
     withdrawal never makes a day worse. With an unfinished one nothing is owed: the day is neutral by line 7, or earned by line 4 when
     there is qualifying activity, which a confirmed set of the replacement is when its switch is on. Another commitment left undone still makes the day missed. Vectors 48 to 50.
     Of two different versions, when only the one being replaced is withdrawn and its replacement isn't finished, the other version is
     still owed, so the day is missed (vector 51). A withdrawn version picked by a logged set, with nothing standing in for it, stays the pick, and the other stays let go (Delta 2, item 8).
   - **A workout pulled forward, whose replacement is finished when the day ends.** It still holds the settling date back, a practice standing in
     included. Example: Run, first due on the 15th, is pulled forward to the 9th and Bike is done in its place. The day is final from the 23rd, not
     the 17th: Bike can be taken off until the day is official, and Run could then be moved until the 22nd, which would change a settled day
     (Delta 1, item 2). ST21.
   - **One workout twice on a day, with a replacement on one of the two.** The two are one commitment, so a finished replacement of
     either finishes it, whether they match or differ. The facts mark the version that has a live replacement as picked. Vectors 46 and 47.
   - **Four more expected results,** 52 to 55, for rules above that no row could catch broken (the vectors' review). 52: the pick stays and the
     other version stays let go, so the set earns the day by line 4. 53: vector 47 with the other occurrence replaced, line 3. 54: vector 45 with one set confirmed, line 3.
     55: with no required row it isn't a counting workout, so line 8 doesn't apply: missed, line 10.
8. **While something stands in for a workout, that workout is closed, in both its versions.** Otherwise a day could hold a replacement
   and a finished original at once, and read as missed. Example: a workout is logged, un-ticked and replaced, and then someone presses Undo.
   - A ✓, a forgotten set and a restore of its sets answer `program_changed`, with the words "Go back to it first". Delta 1, item 15 had the ✓ only.
   - One replacement for the two versions: replacing either, or putting one back on either, answers `replaced`. So does moving either version, or a finished day's workout would be owed again.
   - Taking the replacement off opens them again. Once the day is official a restore works again: the outcome is stored, so nothing can change it.

## Delta 6 (2026-12-30): three answers about activity and own numbers

_Roadmap alignment (2026-12-30): advances `MOT-1` and `TGT-1`; gates nothing._

The maintainer's answers to the two open questions, and one case of Delta 5, item 6 found while planning S6. The text
above now says each, and points here. Delta 4, item 1 also gains the words the maintainer approved for the switch's
hint. **Where the rest and this disagree, this wins.** No vector row changes: the
verdict reads activity as a fact, and `QUALIFIES` decides it before the verdict runs.

1. **Rice bucket and Brush teeth count as activity** _(maintainer, 2026-12-30)_. On a day with no workout due, a Rice
   bucket tick (grip work) or a Brush teeth check-in (stance, footwork and shot drills) earns the day, with no minimum
   effort: any saved entry counts, whatever its values. Wake, Brain rep and weigh-ins don't count. § Words gives every
   key its value, and the test of `QUALIFIES` pins each.
2. **An own number stays until the athlete's days are next brought up to date** _(maintainer, 2026-12-30)_. After they
   come off the program, an athlete's own weight for an exercise stays until the next write that calls `bringUpToDate`
   for them: a change to their schedule or their programs, or a log or correction on a day older than yesterday
   (§ Capture and settle). Until then it never applies again, only the group sees it, and it can be removed by hand. No daily job deletes it.
   An archived athlete's numbers stay until they are restored or erased. Delta 5, item 6 already said this as a reading;
   it is now the rule.
3. **A start removed on its first day, while one of its workouts stands in that day** (found while planning S6).
   Delta 5, item 6 deleted the athlete's own numbers at once, so the standing-in workout would have shown the
   program's weight, which nobody had checked against them. Now, when a start dated today is removed (Take off,
   archiving the program, or a copy given to the athlete) while a workout of that program stands in for them today,
   their own numbers in that workout stay and still apply to it today. Their other numbers in the program go at once.
   What stayed goes as after a last day, and `bringUpToDate` on the same day leaves it while the workout still stands
   in. A Put on, for any day, is a new start: it deletes what stayed first and asks about the program's weights.
   `removeTarget` works on what stayed, and asks. PG28's fixture for it:
   a start today, own 60, program 600, that workout standing in, nothing logged, then Take off. An empty ✓ **shall**
   store 60, and a number in another workout of the program **shall** be gone at once. Once the day is kept, none
   **shall** be left and the kept day **shall** show 60. Put on again the same day **shall** ask about 600, and no 60 **shall** be left. S6's writer proves it before it merges, and the notice for own numbers says it before the first own number is stored.

## Review-response log

**Round 1, 2026-12-23, on `147ca10f9`.** Ten lenses (correctness, architecture, database safety,
security, privacy, scope, reuse, and UX three times: interaction, trust, accessibility) and an external
read. One P0; the P1s repeat each other across lenses, so they are grouped here.

| Raised by                                            | Finding                                                                                                                                                                       | Answer                                                                                |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Correctness (**P0**), database, external, scope      | A closed rest day stored nothing, so a later edit could turn it into a miss                                                                                                   | One capture per day, and one per occurrence, moved ones included. ST6 names the cases |
| Correctness, database, architecture, scope, external | Program edits locked athletes before the program and would deadlock with Put on                                                                                               | `main`'s order kept                                                                   |
| Scope, architecture                                  | The streak ran inside every log                                                                                                                                               | Not for today or yesterday. ST18                                                      |
| Correctness, architecture                            | Nothing held "every writer captures"                                                                                                                                          | ST17's guard; ST10's exemption removed                                                |
| Interaction, trust, correctness, scope               | Skipping optional work on a rest day broke the streak                                                                                                                         | R1; vectors 15 and 16                                                                 |
| Interaction, trust                                   | A number could change with no reason, day or deadline shown                                                                                                                   | `because`, `endedBy`, `settlesOn`; ST8, ST16                                          |
| Correctness, external                                | Verdict lines passed on empty sets; an open day could not earn; archived athletes piled up misses                                                                             | "At least one"; `soFar`; tracking periods                                             |
| Correctness, external                                | Two zone changes in a row, and a rotation holding a workout twice, gave wrong days                                                                                            | Composed rule; slot ids and dated anchors                                             |
| Correctness, architecture, database, external        | One replay rule could not hold for every write                                                                                                                                | The Repeat column, and the order of checks                                            |
| Correctness, database                                | A second practice needs an index removed; the rollback claim was false                                                                                                        | Three steps; § Launch and rollback; CD5                                               |
| Architecture, scope                                  | The first slice waited on 19 PRs                                                                                                                                              | S1 is the short path                                                                  |
| Architecture, reuse                                  | Shapes left to guess, and names that exist already                                                                                                                            | § The data contract                                                                   |
| Architecture                                         | Lane lists unchecked across specs; the freeze gate had nothing to read; decisions reversed without a row                                                                      | F0's guard; a dated walk; § What this replaces                                        |
| Architecture, security, scope                        | The confirmation was designed here but needed earlier                                                                                                                         | It is the join's; this spec says what G2 needs                                        |
| Security                                             | Roles were read once per request; one verification could confirm two things; an owner's invitations outlived them; the export had no moment of release                        | GR4, GR5, GR7, § The export                                                           |
| Security                                             | A member can delete or rewrite a history                                                                                                                                      | D26; LG7                                                                              |
| Privacy                                              | Deletion events on a second clock; what stays about a removed adult; typed names in captures; missing rows and exports; browser reports unnamed; how existing adults are told | § Audit, § Roles and membership, § Privacy, GR10                                      |
| Trust, interaction                                   | Leaving and removal said nothing; the note's audience was hidden; a lost code was a dead end; a trip could not be shortened; an unconfirmed zone was silent                   | GR12, LT5, LT7, GR11, `changeExcusal`, TD5                                            |
| Interaction                                          | Archive refused with no way out; a stale save lost work                                                                                                                       | The staged panel; `editVersion` and three choices                                     |
| Accessibility                                        | No criterion covered targets, focus, width, the calendar, History or the confirmation step                                                                                    | § Every screen                                                                        |
| Scope                                                | One point figure for size, probably low                                                                                                                                       | Ranges with their PRs                                                                 |
| Correctness, privacy, scope                          | Criteria that could not fail                                                                                                                                                  | Reworded, with numbers where one was missing                                          |

**The re-check, on `4c61936f0`.** Each lens read the fix to its own findings. Nearly all were closed. What
was left, and what the rewrite itself got wrong, is fixed here:

| Raised by                   | Finding                                                                                                                     | Answer                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Correctness                 | A workout pulled forward, then moved home, was judged on rows it no longer had                                              | The move home discards its capture; ST7                                                   |
| Correctness                 | Reordering a rotation changed a workout already logged today                                                                | Today keeps its slot; PG3                                                                 |
| Interaction                 | The number rose two days after the work was done                                                                            | `shown`; ST3                                                                              |
| Trust, interaction          | An unrelated activity was offered as a replacement, which no write can do                                                   | The offer is gone; ST2                                                                    |
| Scope                       | The guard would have failed on ordinary logging                                                                             | Named exemptions, each proved; ST17                                                       |
| Scope                       | Dropping the lighter refresh after a ✓ was not needed                                                                       | Kept, with the number out of layouts                                                      |
| Scope                       | Every prototype held the first slice                                                                                        | Approved slice by slice, S1's first                                                       |
| Architecture                | A ✓ on a replacement had no way to be accepted                                                                              | A branch in `workoutDueOn`; Amendment 7                                                   |
| Architecture                | The first zone owed an audit row before that table exists                                                                   | Exempt, by name; D21                                                                      |
| Security                    | A Member could be given excusal reasons in a full copy                                                                      | What each role's copy holds; GR4                                                          |
| Privacy, security           | Two sections disagreed on auditing a cancelled deletion                                                                     | The deletion record holds it; D21                                                         |
| Privacy                     | A record of removals outside the database had no place or writer                                                            | No such record. The restore step reads the replaced database, or keeps groups closed; GR9 |
| Database                    | Turning the streak off left unsettled days inside the period                                                                | Capture first, then end on the last settled day                                           |
| Correctness                 | A replacement's rows were not stored, so a later edit could undo an earned day                                              | Captured with the day; ST6                                                                |
| Security, database, privacy | The new restore step could re-invite someone, trust a removed owner, leave a group without one, or keep its branch too long | Roles set from the branch, every owner asked, invitations by hand, 7 days at most; GR9    |
| Database                    | Two owners demoting each other could deadlock                                                                               | Membership writes lock the household first; GR3                                           |
| Privacy                     | The full copy by role did not match the notice                                                                              | An adult athlete's record goes only to them; GR4                                          |

**The answers, 2026-12-23.** The three open questions became D25 to D27, and four small points left from
the re-checks were taken with them: what lanes H and R must pass, the second lane guard, an accessibility
check on the prototype, and chunk totals that were not the sum of their items (96–130 is now 103–130).

A privacy re-check of that change found three points, all fixed: what deletes a session and its notes,
"30 days at most" where the purge runs after day 30, and what an owner sees as the name of who deleted.

**The contract owner's read, 2026-12-23, on `428581f0d`.** One P1: `setTarget` and `replaceWorkout` could
put a far weight in front of an athlete with no check. It holds. Every road is now listed, `setTarget`
asks, and the maintainer's answer the same day (D29) covers the rest except copies. Seven smaller points are filed for F0.

**The answers, 2026-12-24.** The maintainer's answers on the G2 slice plans and prototypes became D31 to D33, with
PG16 and LT8, and HP5 changed. D31 replaces "the last save wins" for notes. The entry condition changed the same day, and R4 holds what
the answers left open. A correctness and a privacy review read the change: a switch between turns and set days is now dated per athlete,
removing a hidden note erases it, and the one prototype holds every shape PR.
Nothing is built on any of them until the maintainer has confirmed the prototype, and a change asked for then is a new answer.

**The answers, later on 2026-12-24.** Fourteen more decisions became Delta 2, with ADR 0007's proposed Amendment 8. A docs
change: the author re-read the diff against its description.

**The prototype's sign-off, 2026-12-29.** It became Delta 3, with PG22 to PG25, LG8, LT9 and HP9.

**Later answers, 2026-12-29.** The maintainer's on the pick between two versions and on History, and this spec's to
S3's plan, became Delta 3, items 8 to 10, with ADR 0008's Amendment 4. Item 8's order for a restore was then corrected to agree
with ADR 0007's Amendment 9: the pick from before comes back (PG25). Item 6 changed: S3, not S2, builds the first
scheduled run.

**Delta 5, 2026-12-30.** Three lenses: correctness, architecture and privacy.

| Raised by                 | Finding                                                                                                              | Answer                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Correctness               | A restore could bring back a workout's sets while something stood in for it, and a finished day would read as missed | Item 8; PG30                                                              |
| Correctness               | Both versions of a workout could be replaced at once                                                                 | One replacement for the two. Item 8                                       |
| Architecture, correctness | The `stale` cases overlapped, a first switch had no version to send, and its request was not defined                 | One version for the order and the mode; one table, in order. Item 4; PG26 |
| Architecture              | The preview compared workouts, so a move between two slots of one workout passed                                     | It compares slots and who is on the program                               |
| Architecture              | ADR 0010 disagreed on what `stale` carries and left the switch out                                                   | ADR 0010 changed with this                                                |
| Architecture, correctness | `ok` was promised to repeats nobody can recognize                                                                    | Item 5 says how each is known; PG27                                       |
| Correctness               | PG29 passed with the old index, and misread a session standing in                                                    | PG29; item 1                                                              |
| Privacy                   | Own numbers leaned on a purge that never keeps a day, and two cases had no last day                                  | Item 6; PG28. How long an unused number stays is the maintainer's         |
| Privacy                   | Removing an own number didn't say what stays, and an archived program blocked it                                     | Items 5 and 6                                                             |
| Privacy                   | A session's first due day had no export; existing adults weren't told of S6's new facts                              | § Privacy                                                                 |

**Not taken, and why:**

| Raised by                 | Finding                                                                                                        | Why not                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Scope, trust              | Drop the confirmation and the audit row from excusals, the policy and the zone, and from cancelling a deletion | Decided (D21). The Goal now lists them                                                                                |
| Scope, trust, interaction | A day off every program should be neutral                                                                      | Decided (D24). The rule it changes is now named                                                                       |
| Scope                     | Judge from the program and drop the day's own row                                                              | Rest cannot be recovered after an edit without it. Delta 2, item 3: a writer copies the day first                     |
| Correctness               | Judge an open, finished day as earned                                                                          | An open day is pending by decision; `soFar` shows it is done                                                          |
| Database                  | Freeze the latest settle date a day ever had                                                                   | Not needed: once a day's date has come it is settled, and nothing can reach it. Delta 2, item 2 fixes the date        |
| Privacy                   | Drop the excusal's reason, or clear it once settled                                                            | It is how an owner later reads why a day was excused. It is narrowed instead                                          |
| Privacy                   | One visibility for move and excusal reasons                                                                    | Anyone may move a workout and sees the reason they picked; hiding it would change G1. Each form says who sees it (R3) |
| Interaction               | Version the week editor too                                                                                    | It has no draft; the last change wins there by its own invariant                                                      |
| Accessibility             | Tappable calendar cells                                                                                        | They cannot reach 44px at 320px. The list below them does                                                             |
