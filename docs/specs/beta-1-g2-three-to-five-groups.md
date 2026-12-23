---
# The lanes that run at the same time after F0, read by `pnpm guides:check`
# (.claude/skills/write-spec/SKILL.md → Lanes). Lanes L, P and O keep the file lists in
# beta-1-g1-first-invited-family.md; they are not repeated here, so a change has one home. The guard
# compares the lanes of one document only: F0 extends it to read both.
# Not a lane, owned by the contract owner: the paths that spec's frontmatter comment lists, plus
# `packages/shared/src/streak/`, the nav rail, and the picker tile.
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

> **Status: approved as sized, 103 to 130 PRs _(maintainer, 2026-12-23)_.** Nothing here is built, and this spec authorizes no
> migration. It pins `main` at `da7a9377a`. The product questions are answered (D25 to D29).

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

**Entry.** Building starts after G1a passes with the invited family, its two weeks of use, and an
explicit decision to widen. Contract work and the prototype may run earlier. G1b's features and G2's
do not wait for each other; their migrations share one queue and their writers one rule (§ Chunks).

## Decisions already made

Attributed _(maintainer, 2026-12-16)_ unless another date is given.

| #   | Decision                                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Two roles, owner and member. A group may have several owners; the last one cannot be removed, demoted or leave                                                                                                                                                                                                                       |
| D2  | A member does all ordinary training administration. Only an owner invites, removes, changes a role, exports, erases, archives or restores an athlete, excuses a day, or changes the streak policy or time zone                                                                                                                       |
| D3  | One streak per athlete, across every program. It counts forward from the tracking start; no day before it gets a verdict                                                                                                                                                                                                             |
| D4  | Two streak policies, set per athlete: **schedule-based** (default) and **daily activity**, where a planned rest day with no activity counts as missed                                                                                                                                                                                |
| D5  | A move is not an excuse _(maintainer, 2026-12-01)_. The destination owes the workout                                                                                                                                                                                                                                                 |
| D6  | An excusal has one of five reasons, no free text and no health category. Only owners see the reason                                                                                                                                                                                                                                  |
| D7  | A time zone is stored per household, with an optional per-athlete override. A device never changes it                                                                                                                                                                                                                                |
| D8  | A closed day is **provisional** until it is **settled**. After that, only an explicit, traced repair changes it                                                                                                                                                                                                                      |
| D9  | Work that was done but not logged can be added to an existing workout up to seven days back                                                                                                                                                                                                                                          |
| D10 | Every logged record can be corrected or deleted in the app at any age. A deleted one can be restored for 30 days, then is purged                                                                                                                                                                                                     |
| D11 | Rotation counts scheduled days, never completed ones. Each assignment has its own place in it, and a weekday change carries on                                                                                                                                                                                                       |
| D12 | Archive is reversible and never deletes. There is no program delete                                                                                                                                                                                                                                                                  |
| D13 | A person may replace one whole workout with another. Finer swaps are `SWAP-1`'s                                                                                                                                                                                                                                                      |
| D14 | The item note is optional, visible to the group, and never shown on Progress                                                                                                                                                                                                                                                         |
| D15 | The current CSV files do not change. A separate, versioned consistency report is added                                                                                                                                                                                                                                               |
| D16 | A library movement can be marked withdrawn for safety. A group can archive only its own movements                                                                                                                                                                                                                                    |
| D17 | Ordinary audit rows are kept 90 days, provisionally. The owner-facing audit screen is later                                                                                                                                                                                                                                          |
| D18 | Browser error reporting ships only with proof that no personal data leaves. Without it, widening needs an explicit exception                                                                                                                                                                                                         |
| D19 | The 13+ tick replaced signed consent. Consent records and consent withdrawal are not built                                                                                                                                                                                                                                           |
| D20 | No model authors a load, a target, a verdict or a completion                                                                                                                                                                                                                                                                         |
| D21 | Confirming it's you, and an audit row, cover excusals, the policy, the zone, archiving or restoring an athlete, as well as the actions on people. Cancelling a deletion is confirmed too, and its trace is the deletion record, not an audit row. A group's **first** zone needs neither: it changes no earlier setting              |
| D22 | A changed privacy notice does not ask existing adults to acknowledge it again in the app. The notice, the inventory and the privacy review are done **before** the new processing starts _(maintainer, 2026-12-23)_                                                                                                                  |
| D23 | Invitations sent once roles ship join as Member, always. Making someone an Admin is a separate, deliberate step. Adults who joined earlier stay owners _(maintainer, 2026-12-23)_                                                                                                                                                    |
| D24 | A day on no program with no activity is missed, under both policies. This changes the 2026-11-14 rule that a day with nothing counting due is neutral                                                                                                                                                                                |
| D25 | A workout that was due on a day with nothing logged may be logged up to seven days later, dated its due day _(maintainer, 2026-12-23)_. This widens D9, which needed something recorded that day                                                                                                                                     |
| D26 | A deleted record stores which login deleted it. Owners see what is waiting to be erased, with Restore _(maintainer, 2026-12-23)_                                                                                                                                                                                                     |
| D27 | For G2, an emailed code that arrives on the same unlocked phone is accepted. It is a known limit, written down in § Confirm it's you _(maintainer, 2026-12-23)_                                                                                                                                                                      |
| D28 | A prescribed weight far above what an athlete has logged is confirmed when it is saved. The app never suggests, changes or lowers it _(maintainer, 2026-12-23)_                                                                                                                                                                      |
| D29 | The same check runs when an athlete is put on a program or restored, a workout is replaced, a program is copied and switched to, or a target is removed. There it also names any athlete with no history for the exercise. Copying a workout into a program people are already on stays unchecked for now _(maintainer, 2026-12-23)_ |

### This spec's readings

Each fills room a decision left, and says what changes if it is wrong.

| #   | Reading                                                                                                                                                                                                                                   | If it is wrong                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| R1  | **Recognized rest** is a day when the athlete is on at least one program that schedules a counting workout on some day, and no counting workout is regularly due on this one. Optional or non-counting work on that day does not spoil it | The rest fact in the capture, and its vectors |
| R2  | Confirming it's you may use an emailed code when a Google-only account cannot be asked again by the provider                                                                                                                              | § Confirm it's you                            |
| R3  | A move's reason is seen by the group, as in G1. An excusal's reason is not. Each form says who sees it                                                                                                                                    | One DAL read                                  |

### Open questions

None. The last one, whether D28's check runs beyond a save, is D29.

## What this replaces

| Older position                                                                                                                  | Now                                                                                                                                                                   | Recorded in                                            |
| ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| ADR 0007 decision 2 and ADR 0005 decision 7: one rotation anchor, indexed by calendar days                                      | A dated place per assignment, counted in scheduled days. Athletes on one program may therefore be on different workouts; each screen names the athlete's own          | ADR 0007 Amendment 7 (F0); a pointer in ADR 0005       |
| ADR 0007 decision 5: settle inside the athlete's next log                                                                       | Logging today or yesterday never captures or settles, so it cannot fail because of it                                                                                 | Amendment 7                                            |
| ADR 0007's 2026-11-14 notes: no counting workout due is neutral; an adult excuses their own day; a reason category "considered" | D24, D2 and D6                                                                                                                                                        | Amendment 7                                            |
| Amendment 6 point 4: `workoutDueOn` has two branches                                                                            | Two more: a rotation, and a live replacement naming that workout for that athlete and day, so a ✓ on a replacement is accepted. It stays the one eligibility function | Amendment 7                                            |
| Amendment 6 point 6: a program edit is outside the athlete lock                                                                 | A program edit locks the program, then the athletes it must capture                                                                                                   | Amendment 7                                            |
| Amendment 6 point 8: a day a workout was moved off is neutral                                                                   | Under the schedule-based policy only                                                                                                                                  | Amendment 7                                            |
| ADR 0008 Amendment 1: days before yesterday are read-only; restore only while the day is open                                   | D9, D10, D25 and D26; restore for 30 days, then purge                                                                                                                 | ADR 0008 **Amendment 3**, with `PRIV-3` and the notice |
| `docs/features/programming.md`, `day-writers.md` invariant 8, `day-page.md` invariant 12, on the same three points              | The rows above                                                                                                                                                        | Each guide, in the PR that changes the code            |
| [`RETIRE-1`'s plan](../plans/retire-1-archive-program.md): Undo of an archive with its assignments                              | Its staged panel stays; Restore brings back the program only                                                                                                          | That plan, amended in F0                               |
| `CRUD-1`'s program editor: the last change wins                                                                                 | A workout or a rotation saved over a newer one is refused as `stale`. The week, names and order keep "last change wins"                                               | `program-builder.md`, in S6                            |
| The notice: anyone in the group can restore an athlete; the app does not record who did what                                    | D2; the audit rows; D26, for a cleared day too                                                                                                                        | The notice, before the first of them ships             |
| The Last time sheet has no link to the day (older prototype)                                                                    | It has one link, to that day's page                                                                                                                                   | LT4                                                    |
| A 12-month audit; estimates of 45 to 74 and of 33 to 37 PRs                                                                     | D17; § Sizing                                                                                                                                                         | This spec                                              |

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
- **Every program writer locks the program first, then its athletes in id order**
  (`writers/program/assign.ts`, `take-off.ts`, `erasure/erase.ts`; `program-writers.md` invariant 12).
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
  walking. `QUALIFIES`, a `Record<ActivityTypeKey, boolean>`, holds the list, so a new type does not
  compile until it is placed. Weigh-ins, notes, moves, picked replacements and excusals are not
  activity.

### The verdict

`judgeDay(facts) → { outcome, finality, because }` is the only place a verdict is computed. The facts
are the day, whether it is tracked, open or settled, the policy in force, the rest fact, each
occurrence first due or now due that day with its rows and what was confirmed, any excusal, and any
qualifying activity. It takes the first line that applies, and `because` names the line:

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
  its own required rows are, or, if it has none, when it has at least one confirmed set.
- **Line 3 before line 4** is what stops extra work covering an open commitment.
- **An excusal covers the day,** whatever is moved onto it.
- **The streak:** `current` is the number of earned days since the last missed one; `longest` is the
  longest such run. Neutral, excused, untracked and pending days neither add nor break. A day adds at
  most one. No counter is stored: both are folded from the verdicts.
- **The number on screen is `shown`:** `current` plus each open day whose `soFar` is `earned`. Finishing on Monday raises it on Monday, not on Wednesday. The longest on screen is never less than `shown`. While yesterday is open and unfinished, the screen says so beside the number, because it can still end the streak.

### Capture and settle

Two facts are stored, at two times.

**Capture** freezes what an ended day asked for, before anything can rewrite it:

- one row per athlete and day, **even when nothing was due**, holding whether it was recognized rest;
- one row per occurrence, taken when the first of its two days ends (the day it was first due, or the
  day it was moved to), holding its name, whether it counts, and **every** prescribed row with its sets, measure and optional flag. When a live replacement stands in for it, the replacement workout's name and rows are captured under the same occurrence, and "done" reads those. One picked or cancelled for a day already captured adds or removes those rows in its own write.

An occurrence moved away is captured with the day it left. Moves themselves are not captured: they
stay live facts, applied over the capture, until the day settles. The policy, the tracking periods
and a withdrawal are dated rows, so a day reads the one in force on it. A capture is never updated (`ON CONFLICT DO NOTHING`), and one case discards it: when a move leaves an occurrence with neither of its days ended, the move's own write deletes that occurrence's capture. It is planned work again, read from the program, and captured afresh when a day ends. "Moved away" means away from the day it was first due, so a day it only passed through is judged without it. Captures begin the day a group's zone is confirmed, tracked or not, so a workout first due just before tracking starts has one.

**From then on every consumer reads the capture,** never the program: the verdict, the day page of
the day a workout was moved to, Move day's list, History and the report. A set is accepted against a
captured row even if a later edit removed it from the program.

**Settle** stores the final verdict. Not after a fixed number of days: a workout first due Thursday
and pulled forward to Monday can be moved off Monday until a week after Thursday. So:

```
settlesOn(day) = max(day, the latest first_due_day among the occurrences now on that day)
                 + max(MISSED_MOVE_WINDOW_DAYS, FORGOTTEN_WORK_DAYS) + 1
```

With both windows at 7 and `MOVE_AHEAD_DAYS` at 6, that is 8 to 14 days after the day. **A day is
settled once its date has come, whether or not the row is stored yet,** and never opens again. Moving
a workout home may bring the date forward, even to today: nothing could have changed that day
afterwards. Every writer that could change a settled day answers `settled`.

**`bringUpToDate(tx, profile, today)`** stores what is due, oldest first: captures for ended days,
then verdicts for settled ones. It runs before the write in:

| Writer                                                                                                    | Why                                      |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Every program, week, rotation, counting, optional or archive write, for the athletes below                | It rewrites what a day asked for         |
| Every schedule write: put on, take off, change days, move, replace, excuse, policy, zone, copy-and-switch | The same, for one athlete                |
| Archiving and restoring an athlete, and removing a program, workout or item on request                    | The same                                 |
| Any log, correction, hide, restore or purge on a day older than yesterday                                 | It could change a verdict not yet stored |
| A nightly job, in bounded batches                                                                         | An idle athlete stays bounded            |

**Logging today or yesterday is not on the list:** no settled day is in its reach, so a fault here
cannot stop an athlete logging. On an older day the write is refused with `retry` and reported.

**Reads never write.** A page judges a day from its capture, or from the live program when it has
none, which is safe because no edit lands without capturing first.

**A guard holds the list.** One const names the tables and columns that feed a verdict, and a test fails when a writer touches one without calling `bringUpToDate`. A second const names the only exemptions, the writers that log today and yesterday, and each owes a test that it refuses an older day; a writer that accepts one is not exempt. Writers from G1b, the join and
`DEL-1` are held to it too.

**Locks,** in the order `main` already keeps:

1. the program, `FOR NO KEY UPDATE`;
2. the athletes, in id order, archived ones included: everyone whose assignment to it covers an ended day with no capture, counted from the day the group's zone was confirmed, and everyone with a live replacement that uses one of its workouts on such a day. Put on needs the program's lock, so nobody can be added meanwhile;
3. capture and settle, then the write.

An athlete-only write starts at 2. A membership write takes the household, then the membership, and no athlete. Each sets the lock timeout and answers `retry`. **The settled check is its own statement after the
lock, every time.** The athlete's today is read inside the lock; if a day at or after it is already
captured, the action takes the day again and runs once more.

**Repair** of a wrong settled verdict is an operator correction. It adds a new revision beside the old
row, with an audit row, and the calendar says the day was corrected. There is no in-app control.

### Tracking periods

A period is `(athlete, from day, to day or none)`. It opens when the group's tracking start arrives,
when an athlete is created after it, and when an athlete is restored; it closes when an athlete is
archived. Days outside are `untracked`, so archived months are never missed ones.

The group's start is set by an operator script for groups that exist when the streak ships, and by
the zone confirmation for groups made later. It is never earlier than the next day.

### Excusals

`excuseDays({ clientId, profilePublicId, fromDay, toDay, reason })`,
`changeExcusal({ clientId, excusalPublicId, fromDay, toDay, reason })` and
`revokeExcusal({ clientId, excusalPublicId })`. An excusal is one row, plus one row per day it covers.

- At most **31 days**, starting at most **31 days** ahead. That covers a long trip and leaves nothing
  open-ended. There is no limit on how many.
- Back to any day that has not settled, the same boundary as every other late change.
- Changing or revoking touches only its days that have not settled, in one write. A trip cut short
  keeps its settled days.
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
- **Changing weekdays or the list writes a new anchor** on the first scheduled day with nothing logged.
  It takes the slot after the latest one already due, started or moved, so a workout moved out of the
  old week is not asked for twice. If that slot was removed, the next surviving one in the old order.
- **A today that has anything logged keeps its slot.** The same write first anchors today on the slot it had before the change, so reordering the list never turns a finished workout into a different one. A removed slot keeps its row while an anchor names it.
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
**intent** (the confirmation it used).

| Action                                                              | Who   | Confirm                    | Repeat           | Refusals beyond the common ones                             |
| ------------------------------------------------------------------- | ----- | -------------------------- | ---------------- | ----------------------------------------------------------- |
| `setTrainingZone`                                                   | owner | recent; none for the first | row              | `invalid`                                                   |
| `setStreakPolicy` (from tomorrow)                                   | owner | recent                     | row              | —                                                           |
| `excuseDays`, `changeExcusal`, `revokeExcusal`                      | owner | recent                     | row; last; state | `settled`, `overlaps`                                       |
| `setHideCounters`                                                   | any   | —                          | state            | —                                                           |
| `addForgottenSets`                                                  | any   | —                          | row              | `closed_day` from day 8, `not_started`                      |
| `startUnplanned`, `logActivity`                                     | any   | —                          | row              | `closed_day`                                                |
| `replaceWorkout`, `cancelReplacement`                               | any   | —                          | row; state       | `started`, `already_on_day`, `check_weights` (replace only) |
| Amend, un-tick, delete, restore: today's actions, with no day limit | any   | —                          | as today         | `slot_taken`, `changed`, `expired`                          |
| `setItemNote`, `removeItemNote`                                     | any   | —                          | last; state      | `not_started`                                               |
| `saveWorkout`, `saveRotation`                                       | any   | —                          | last             | `stale`                                                     |
| `setStartingSlot`                                                   | any   | —                          | state            | `started`                                                   |
| `setTarget`, `removeTarget`                                         | any   | —                          | last; state      | `bad_value`, `check_weights`                                |
| `copyProgram`, `copyAndSwitch`                                      | any   | —                          | row              | `name_taken`, `stale`, `check_weights` (switch only)        |
| `archiveProgram`, `restoreProgram`                                  | any   | —                          | state            | `in_use`                                                    |
| `archiveMovement`, `restoreMovement`                                | any   | —                          | state            | —                                                           |
| `changeRole`                                                        | owner | exact                      | intent           | `last_owner`                                                |
| `removeMember`                                                      | owner | recent; exact for an owner | intent; state    | `last_owner`                                                |
| `leaveHousehold`                                                    | any   | recent                     | state            | `last_owner`                                                |
| `askForExport`                                                      | owner | recent                     | row              | —                                                           |

- **New words:** `settled`, `overlaps`, `not_started`, `in_use`, `last_owner`, `expired`,
  `step_up_required`, `withdrawn` (a first set of a withdrawn movement) and `archived` (put on). Each
  joins the list its action already answers from: `ROW_REFUSALS`, `PROGRAM_REFUSALS`,
  `RESTORE_REASONS`, or one new `GROUP_REFUSALS`.
- **The order inside a write:** signed in, in the household, allowed by role, a repeat, confirmed,
  then the state checks. The one exception is a repeat of leaving, or of lowering your own role, which is recognized first and answers `ok`. So a removed person's repeat is refused, and a repeat never turns into
  `settled` or `last_owner`.
- **Existing names are reused:** the five excusal reasons are `MOVE_REASONS`; hide and restore are
  `hideEntriesSchema` and `restoreHiddenSchema`, widened; `insertWorkoutOwnedBy` and `copyName` make
  copies; `csvRow` and `csvFile` write the report.
- **Stale saves.** A workout, and a rotation list, each carry an `editVersion`. A save sends the one it
  read and gets the new one back. On `stale` nothing is written and the screen keeps the draft and
  shows which items differ, with **Keep mine**, **Discard mine and see the latest** and **Save as a new
  workout** (or, for a rotation, as a copy of the program).
- **Forgotten work** (D9, D25) goes on a workout that was due that day, after any move, or that already
  has a recorded set that day. It keeps that day's date and is checked against the captured rows.
  `not_started` means neither is true. Nothing was due and nothing was recorded, so there is no workout
  to add to.
- **Deleting a record** stores the login in the same statement that hides it, for every way a record is
  hidden: a delete, an un-tick, clearing a day, a blank ✓ on a weigh-in or practice, and the swap a
  restore makes, whose login is the person restoring. A repeat keeps the first login. A restore clears
  it, and a check holds that a live record never carries one, as `hide_reason` has it on `main`. A
  correction stores no login. No writer stores one until the purge runs in production, so none is kept
  without an end.
- **A session is deleted when its last live record is hidden,** however that happens, and comes back
  with the first one restored or logged on it. Its item notes are hidden and come back with it. The purge erases
  the session and its notes once none of its records is left.
- **Who deleted it** is shown as the group's list of adults names a current one, "Someone no longer in
  the group" for an ended membership, and "Not recorded" when there is no login: a record hidden before
  this ships, or a deleted account. Never the login id or an email address.
- **Replacing a workout** is allowed on today and yesterday, with any live workout of the group. The
  original stays on the page, marked. Until a set is confirmed it can be cancelled; after that, un-tick
  first. A replaced workout cannot be moved, and a moved one can be replaced where it now is.
- **Archiving a program** keeps `RETIRE-1`'s staged panel: it lists everyone on it, archived athletes included, and any moved workout due today or later and not done, which stays owed on its day. One write ends the assignments the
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

| Read                                         | Holds                                                                                                                            | Bounds                                                |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `streakFor(profiles[])`                      | `current`, `longest`, today's and yesterday's `soFar`, `shown`, and `endedBy { day, because, canStillChangeUntil }`              | one query set for any number of athletes              |
| `streakCalendar(profile, month)`             | per day: outcome, finality, `because`, `settlesOn`, moved and moved-here marks, owed workout names                               | one month                                             |
| `historyPage(profile, cursor)`               | one card per recorded workout or activity, newest first                                                                          | cursor on (day, session id); 30 a page                |
| `lastTime(profile, items[])`                 | per item, the latest earlier training date as logged. Replaces `previousRows`; the row's `previous` value comes from it          | one query for the page's summary; detail on demand    |
| `movementHistory(profile, movement, cursor)` | every eligible set, newest date first                                                                                            | cursor; 50 a page                                     |
| `bests(profile, movement)`                   | best per comparable group, with its source and date                                                                              | one movement                                          |
| `weightSeries(profile, range)`               | each named series, separately                                                                                                    | at most one year at a time                            |
| `programLibrary(filter)`                     | active and archived, and who is on each                                                                                          | household                                             |
| `deletedRecords(cursor)`                     | what is waiting to be erased: athlete, day, kind, movement or activity name, who deleted it, when it goes. No values and no note | owner only; household; soonest to go first; 50 a page |

- **Each read says what the viewer may do** (`canExcuse`, `canChangeRoles`, `canRemoveMembers`), one flag per action, as `canArchiveAthletes` and `canExportAthletes` do today. The member and owner forms of a read are two fixtures.
- **Paged and on-demand reads** are server-rendered from the URL; Last time's detail is a Route
  Handler, as every client-triggered read is.
- **Order within a day** is the session's creation order, then its id. No time of day is invented.
- **After a ✓** the day page's row writes keep `refresh()`. That is safe while no prefetch holds the streak number, so it is drawn in a page's body, never in a layout under `/p` or `/programs` and never behind a full prefetch (`write-path.md`, PERF-3).

### Checked against ADR 0010

One Delta to it, in F0:

- **The zone.** Its § 1 takes the day's zone from an `X-Time-Zone` header. Once a zone is stored, the
  header only suggests a first one.
- **`step_up_required`** is a word about the caller, so it needs an entry in § 6 (403, beside
  `forbidden`, which `not_owner` maps to).
- **Kinds of call.** Logging writes, which § 5 covers: `addForgottenSets`, `startUnplanned`,
  `logActivity`, the item note, and the row actions. Planning writes, online only: replacements,
  rotation, targets, copies, archives. **Web only,** as household administration: everything an owner
  confirms, excusals, policy and zone included.
- **Repeats** follow the table above, in the form of its 2026-11-30 Delta.
- A set that arrives late from a future offline client meets `settled` like any other. A later edit
  does not drop it, because the captured day still lists it.

### Tables

A sketch for the migration plans, not DDL. Every timestamp is UTC and every reference has an index.

| Table or column                      | One row per (key)                                                           | Links, and what deleting the other side does                              |
| ------------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `household_training_zones`           | household and start instant                                                 | household: erased with it                                                 |
| `athlete_training_zones`             | athlete and start instant; zone may be "the household's"                    | athlete: erased with them. No household id                                |
| `tracking_periods`                   | athlete and from day; one open                                              | athlete                                                                   |
| `day_captures`                       | athlete and day                                                             | athlete                                                                   |
| `captured_occurrences`               | the K14 identity                                                            | athlete; assignment and workout **set null**, identity kept as opaque ids |
| `captured_rows`                      | captured occurrence and position                                            | occurrence; prescription **set null**                                     |
| `day_verdicts`                       | athlete, day and revision                                                   | athlete                                                                   |
| `streak_policies`                    | athlete and start day                                                       | athlete                                                                   |
| `day_excusals`; `excused_days`       | excusal; athlete and day, **where not revoked**                             | athlete; its excusal                                                      |
| `audit_events`                       | operation id and phase                                                      | household; athlete (a real `profile_id`)                                  |
| `rotation_slots`; `rotation_anchors` | program and position, live; assignment and from day                         | workout; assignment                                                       |
| `workout_replacements`               | the replaced occurrence, live                                               | session; workout **set null**                                             |
| `item_notes`                         | athlete, session and item                                                   | session                                                                   |
| `prescription_target_quantities`     | target and slot                                                             | target                                                                    |
| `program_blocks`                     | gains mode, archive day, copied-from id                                     | copied-from **set null**; no name kept                                    |
| `workouts`, `prescriptions`          | gain counting and `editVersion`; optional                                   | —                                                                         |
| `movements`                          | gains archived time, `withdrawn_on` and reason                              | —                                                                         |
| `entries`, `sessions`                | gain late-record mark and the login that deleted it, set only while deleted | not a reference: cleared by the account's deletion                        |

- **One use of a confirmation** is one `UPDATE … WHERE used_at IS NULL … RETURNING` in the effect's own
  transaction. **The last owner** is counted after `FOR NO KEY UPDATE` on the household row.
- **Every set-null link** is a new non-aborting edge in the erasure graph and owes its guard letter,
  pre-flight and mutation (`erasure.md` invariant 8).
- **A second practice in a day** replaces a unique index, so it takes three steps: the practice's own `clientId` as its key, writers and restore moved onto it, then the old index dropped. Two phones that each log the same practice then make two, and either can be deleted. Each activity holds its own minutes, where a practice's number on `main` is the day's total.
- **A target** stays one per athlete and prescribed row, and gains typed quantities. `entries.notes`
  sits on one set, and un-ticking that set would take a note with it, so the item note has its own
  table.

## Confirm it's you

**The check itself is built before G2,** by the first slice of the second adult's join, which also
tests it with an account that signs in only with Google. `DEL-1` and G2 use it and build no second
one. That test has not run yet, and it is a **prerequisite of S2**. This section is what G2 needs from
it.

- **Recent:** the session verified within the last 5 minutes. The provider reports whole minutes on a
  token up to a minute old, so the real limit is about 6.
- **Exact target:** the person confirms this action, on this target, with the values they saw, and
  verifies **after** asking. An account verified a moment earlier looks the same to the server, so the
  rule compares times: the verification must be provably later than the request.
- **One request at a time.** Asking for a second exact confirmation in a session cancels the first, so
  one verification never confirms two things. A request lasts 10 minutes and works once.
- **What it protects against** is a session left open and a script in the page. An emailed code does
  not stop someone holding the unlocked phone. That is a known limit, accepted for G2 (D27), and the screens never claim it does.
- **If the account test fails,** the protected actions of G2 stop and the question goes to the
  maintainer. No protected action ships with a check that can't be met or can be skipped.
- **When a code never arrives,** nothing is written, what was typed is kept, and the screen names where
  the code went and offers resend, another way, and who to write to. How a
  deletion is stopped when no code arrives is `DEL-1`'s to say, and G2 checks that it does.

## Roles and membership

- **Joining** arrives before G2. G2 checks it against this list and closes any gap: bound to one
  verified email; single use; seven days; unusable once revoked, declined, replaced or expired, purged
  or not; no athlete data before joining; accept, membership and audit row in one transaction; an
  existing member's role untouched; joining never creates a household; at most 5 pending invitations a
  group and one send per address in 10 minutes; always as Member once roles ship.
- **The role is read from the database inside the write's transaction,** by the signed-in login, `FOR SHARE`, on the row that removal and demotion update. **A membership write is the exception:** it locks the household first, then the membership rows it will update, its own caller's included, `FOR NO KEY UPDATE` in id order, and only then reads the role. So two owners demoting each other, or one leave sent twice, wait instead of deadlocking. The two owner actions on `main` move to the same check.
- **When an owner is removed, is demoted or leaves, the invitations they sent are cancelled,** those that nobody has accepted.
- **Removal and leaving** end the membership, not the login or any athlete's history. Before
  confirming, the screen says who loses access and when, that every athlete's history stays and who can
  still see it, how an adult asks for a copy or an erasure of their own data **before** they go, and
  that coming back takes a new invitation. Afterwards that person sees that they are no longer in the
  group, not that they may have used the wrong account.
- **What stays about them:** the ended membership with its login id and 13+ statement, until the group
  is deleted or they delete their account; their audit rows for the audit's own 90 days; and their login on a record they deleted, until
  that record is restored, or erased by the purge that follows its 30 days. Deleting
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
- **Never in a row:** a name, an email, a note, an excusal reason, a weight, a token, a request body, or
  an old or new value. The columns are typed, with no free-form one, and a test pins the column list.
- Kept 90 days (provisional, D17), then purged by the scheduler.

## The export

- **Asking** is a Server Action: owner, confirmed, audited. It returns an operation id tied to that
  login and session, good for one download within 10 minutes.
- **Downloading** stays a `GET`. In one transaction, just before the first byte, it uses up the id,
  reads the role again and writes the "released" row. A person removed or demoted before that moment
  gets nothing; that moment is what EX3 means by released.
- **Nothing rests anywhere.** The files are built during the download, one at a time, and a failure
  part-way ends the response as an error rather than a short file.
- **New files:** the consistency report; unplanned work and activities; replacements; item notes; and
  targets as typed.
- **The full copy an adult can ask for** depends on who asks. Any adult gets their own: membership, 13+ statement and audit rows, the day and kind of each deletion of theirs still waiting (none on another athlete who is 18 or older), and, if they are an athlete here, their own training record. Only an owner also gets the group's records, with excusal reasons, zones, policies and who deleted a record (named as on screen, never by login id), and never the record of another athlete who is 18 or older: that goes only to that athlete, as the notice says. The operator checks the role when the copy is made, not when it is asked for.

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
| ST7  | **When** `today` is the day before `settlesOn(day)`, a move, an excusal and forgotten work that reach that day **shall** each be accepted; one day later each **shall** be refused. The fixtures include a workout pulled forward six days, and one then moved home. After that move, an edit that removes a row **shall** change what the home day asks for, on the page and in the verdict alike                          |
| ST8  | **When** a day is settled, a correction, a deletion, a restore or a purge **shall not** change its outcome, History and Progress **shall** show the change, and the save **shall** say the day's streak result is final                                                                                                                                                                                                     |
| ST9  | **When** an operator repairs a verdict, `streakFor` **shall** return the numbers the repaired day gives, the old revision **shall** remain, and the calendar **shall** mark the day corrected                                                                                                                                                                                                                               |
| ST10 | For every day of a generated year of edits, moves and logs, the verdict a read computes just before `bringUpToDate` **shall** equal the one it stores                                                                                                                                                                                                                                                                       |
| ST11 | On two connections: settle first, and a set for that day **shall** be refused; set first, and it **shall** count. A program edit whose day turned over while it waited **shall** capture the day that ended                                                                                                                                                                                                                 |
| ST12 | **If** an excusal carries free text, a sixth reason, more than 31 days, a start more than 31 days ahead, an end before its start, a settled day or, in `excuseDays`, a day already excused, **then** it **shall** be refused and write nothing                                                                                                                                                                              |
| ST13 | **When** an excusal is changed or revoked, its settled days **shall** keep their outcome and its other days **shall** follow the change, in one write                                                                                                                                                                                                                                                                       |
| ST14 | A member **shall** see "Excused by an Admin". One read selects the reason column, through the owner scope, and removing that scope **shall** turn `db:verify` red                                                                                                                                                                                                                                                           |
| ST15 | **While** hide counters is on, no streak number or outcome mark **shall** appear on Today, the picker or Progress, in text or in an accessible name or description; move and activity facts **shall** stay                                                                                                                                                                                                                  |
| ST16 | **When** the current streak ends or shrinks and counters are not hidden, the screen **shall** name the day, the reason in words, and either the last day it can change and how, or that it is final and who to write to. The longest streak **shall** show beside the current one                                                                                                                                           |
| ST17 | Every writer that touches a table or column that feeds a verdict **shall** call `bringUpToDate`, or be a named exemption proved to refuse every day before yesterday; a writer added with neither **shall** fail the guard                                                                                                                                                                                                  |
| ST18 | **When** `bringUpToDate` throws, logging a set today or yesterday **shall** still succeed                                                                                                                                                                                                                                                                                                                                   |
| ST19 | The policy chooser **shall** say that under daily activity a planned rest day with no activity counts as missed. No screen **shall** urge training on a rest day                                                                                                                                                                                                                                                            |

### Training day (TD)

| Id  | Criterion                                                                                                                                                                                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TD1 | Across both clock changes, a move from −11 to +14 and the reverse, two changes an hour apart, and a wrong zone corrected the next morning, `trainingDay` **shall** never go backwards or give two days one date |
| TD2 | A date that never occurred **shall** be untracked                                                                                                                                                               |
| TD3 | **When** a phone's zone changes, no stored zone, day, window or verdict **shall** change                                                                                                                        |
| TD4 | **When** a zone change commits while a write waits, the write **shall** use the new day, and no writer **shall** accept a day it would have refused a moment before                                             |
| TD5 | **While** no zone is confirmed, an owner **shall** be asked again on the next visit after "Not now", and everyone else **shall** see why there is no streak                                                     |

### Programs (PG)

| Id   | Criterion                                                                                                                                                                                                                                                                                                                                                                                 |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PG1  | Two athletes on one four-slot rotation holding the same workout twice, with different days and starting slots, **shall** each follow their own order                                                                                                                                                                                                                                      |
| PG2  | **When** a rotation day is skipped, moved, excused, replaced or given extras, every later slot **shall** be unchanged                                                                                                                                                                                                                                                                     |
| PG3  | **When** weekdays or the list change, the next scheduled day **shall** get the slot after the latest one already due, started or moved. One fixture moves Wednesday's workout to Thursday, then changes the days. Another logs Wednesday's workout, then reorders the list, holding one workout twice: Wednesday **shall** still ask for what was logged, and earn                        |
| PG4  | The day page, the writers' check, the preview and the capture **shall** give the same workouts and rows for every fixture day                                                                                                                                                                                                                                                             |
| PG5  | **When** a workout moved away from an ended day is edited or removed from the program, the day it was moved to **shall** show, and accept sets for, the rows it was captured with                                                                                                                                                                                                         |
| PG6  | A copy **shall** have new ids throughout, keep the optional, counting, grouping and rotation settings and the coach's notes on items, and carry no log, item note, assignment, move, excusal or anchor                                                                                                                                                                                    |
| PG7  | A copy **shall** carry no target unless the person selected it, and then only for the same athlete and a matching measure                                                                                                                                                                                                                                                                 |
| PG8  | **If** any part of copy-and-switch fails, **then** neither the copy nor the switch **shall** exist; a repeat **shall** make no second program                                                                                                                                                                                                                                             |
| PG9  | **If** a workout or rotation save carries an old `editVersion`, **then** it **shall** answer `stale` and the screen **shall** keep the draft; a repeat of a save that succeeded **shall** answer `ok`. Two people editing two workouts of one program **shall** both save                                                                                                                 |
| PG10 | On two connections, archive against put on **shall** never leave an archived program assigned. **If** the people on it changed since the panel opened, **then** archiving **shall** answer `in_use` with the new list                                                                                                                                                                     |
| PG11 | **When** a program is archived and restored, its history, export, bests and streaks **shall** be unchanged, and nobody **shall** be put back on it                                                                                                                                                                                                                                        |
| PG12 | **When** a replacement is picked and not done, the original **shall** still be owed; **when** it is done, the original **shall** be credited once and the movements actually done **shall** get the history                                                                                                                                                                               |
| PG13 | **When** `setTarget` carries a weight far above that athlete's logged weights, it **shall** answer `check_weights` with their last weight and its day, and save nothing; sent again as kept, it **shall** save the number as typed; with the number changed since, it **shall** ask again. On `setTarget`, an athlete with no logged weight for the movement **shall not** be asked about |
| PG14 | Every write that gives an athlete a prescribed weight **shall** be in the list of roads, and each road marked as asking **shall** pass PG13's cases; each D29 road **shall** also name an athlete with no logged weight for an exercise and save nothing until the person goes on; a writer missing from the list **shall** turn the test red                                             |

### Logging (LG)

| Id  | Criterion                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LG1 | With every program archived, a person **shall** be able to log strength, a practice and a second practice, today and yesterday; the same tap sent twice **shall** make one practice                                                                                                                                                                                                                   |
| LG2 | A forgotten set **shall** be accepted seven training days back on a workout that was due that day with nothing logged, and on one with a recorded set, dated that day; at eight it **shall** answer `closed_day`. With nothing due and nothing recorded it **shall** answer `not_started`. It **shall** be marked as added late                                                                       |
| LG3 | Each logged type **shall** be correctable and deletable at any age, keeping its day, identity and prescription snapshot                                                                                                                                                                                                                                                                               |
| LG4 | A deleted record **shall** restore on day 30 and answer `expired` on day 31. A restore **shall** never replace a newer record, and answers `slot_taken`                                                                                                                                                                                                                                               |
| LG5 | **When** the purge or the nightly job runs twice, or fails and runs again, the result **shall** be the same. **If** no run has succeeded for 36 hours, **then** the check that watches it **shall** open an issue                                                                                                                                                                                     |
| LG6 | **When** a save is interrupted, the screen **shall** never show it as saved, and a retry **shall** make one record                                                                                                                                                                                                                                                                                    |
| LG7 | An owner **shall** see every record waiting to be erased, however it was deleted, with who deleted it and when it goes, and be able to restore it. A member calling that read **shall** get nothing. After a restore the record **shall** carry no login; a repeated delete by a second person **shall** keep the first. No other read, file of the in-app export or error payload **shall** carry it |

### Last time and the note (LT)

| Id  | Criterion                                                                                                                                                                                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LT1 | Last time **shall** show the latest earlier date with that movement, through a rename, a program change and unplanned work, with same-day sessions kept apart                                                                                                                                                          |
| LT2 | The value offered for reuse **shall** skip hidden, unknown, no-copy and incomparable values, and opening the sheet **shall** write nothing                                                                                                                                                                             |
| LT3 | The day page **shall** make the same number of queries for one item as for twelve                                                                                                                                                                                                                                      |
| LT4 | The sheet **shall** link to that day's page                                                                                                                                                                                                                                                                            |
| LT5 | The note **shall** be reachable from More, never required and never pre-filled. Beside the field, before typing and without a tap, it **shall** say, and the field **shall** be described by: "Everyone in your group can read, change or remove this, including people who join later."                               |
| LT6 | With a unique string saved as a note and an excusal made, neither the string nor the excusal's reason column **shall** appear in any Progress response, the report, an audit row or an error payload, a failed save included                                                                                           |
| LT7 | A removed note **shall** be erased at once and restorable by nobody. **When** a session's last live record is deleted, un-ticked or cleared, its notes **shall** leave every read and export, come back with the first record restored, and be erased by the same purge; the clear and delete dialogs **shall** say so |

### History and Progress (HP)

| Id  | Criterion                                                                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HP1 | History **shall** show one card per recorded workout or activity, none for a day with no log, and none for a weigh-in                                                                                                                                              |
| HP2 | A best **shall** compare only sets with the same movement, measure, unit, load basis and assistance; an unknown **shall** leave that measure out, never count as zero                                                                                              |
| HP3 | A best **shall** show its source and date. A tie **shall** go to the earliest. A sprint **shall** show no "fastest" without a measure that means it                                                                                                                |
| HP4 | **When** a set is corrected, hidden or restored, its bests **shall** follow                                                                                                                                                                                        |
| HP5 | Each named weigh-in series **shall** stay separate, and a difference **shall** show only when both ends exist in one unit, with no colour or judgement                                                                                                             |
| HP6 | Every chart **shall** have a table with the same values, visible or one labelled tap away                                                                                                                                                                          |
| HP7 | With five years of history, the server's read for History, Progress and Last time **shall** each take at most 300 ms at the 95th percentile in the ledger's protocol, and Today's bundle **shall** contain no chart code. F0 may tighten the number, not remove it |
| HP8 | A best **shall** appear only on Progress: never beside a load field, as a suggestion, or with a goal                                                                                                                                                               |

### Export (EX)

| Id  | Criterion                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| EX1 | Every existing CSV file **shall** be byte-identical to a golden of the whole export, cut from `main` before G2's first change                    |
| EX2 | The consistency report **shall** agree with the calendar on every day                                                                            |
| EX3 | On two connections, a removal or demotion that commits before the release transaction **shall** stop the export with no byte sent                |
| EX4 | With five years of history an export **shall** stay under 256 MB of memory, and a failure part-way **shall** end as an error the browser reports |
| EX5 | No cell of a new file **shall** be read as a formula by a spreadsheet                                                                            |
| EX6 | An export id **shall** work once, only for the login and session that asked                                                                      |

### Groups (GR)

| Id   | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GR1  | For every new route, action and export, another group's ids **shall** give the existing 404 or refusal                                                                                                                                                                                                                                                                                                                                                                                                   |
| GR2  | For every action in one exported list of owner actions, a member calling it directly **shall** get `not_owner`; every other new action **shall** be allowed. An action in neither list **shall** fail the test                                                                                                                                                                                                                                                                                           |
| GR3  | **When** two owners demote, remove or leave at once, on two connections, at least one **shall** remain, and neither request **shall** end in a deadlock                                                                                                                                                                                                                                                                                                                                                  |
| GR4  | A Member who asks for a full copy **shall** get their own record and no excusal reason, group record or other adult's login; an owner's copy **shall** leave out every other athlete 18 or older, their deleted records included. The list of a person's own deletions **shall** name no athlete. On two connections, a removal or demotion that commits after a request read its role and before its write **shall** refuse the write. A removed person's next request **shall** read and write nothing |
| GR5  | **If** the confirmation is missing, too old, made before asking, already used, for another target or value, or from another session, **then** the write **shall** be refused. One verification **shall** never satisfy two requests                                                                                                                                                                                                                                                                      |
| GR6  | **When** an audited write commits, one row for that phase **shall** exist; **if** the insert fails, **then** the effect **shall not** happen; a repeat **shall** add none                                                                                                                                                                                                                                                                                                                                |
| GR7  | The join **shall** pass the list in § Roles and membership, including wrong email, reuse, expiry, revoke, two accepts at once, a sixth pending invitation, and one whose sender was removed                                                                                                                                                                                                                                                                                                              |
| GR8  | A deletion **shall** be asked for and cancelled only with an exact confirmation, and **shall** be reported done only after the erase is verified                                                                                                                                                                                                                                                                                                                                                         |
| GR9  | **When** a backup is restored in the drill, no removed person **shall** get in and no invitation from before it **shall** work. The drill covers both cases in § Launch and rollback: the database as it was just before the restore can be read, and it cannot. Its fixtures include an invitation revoked since, an owner removed since, and one owner who handed over to another; no group **shall** open without an owner. Erasures are re-applied from the deletion ledger, as today                |
| GR10 | After each kind of erasure (athlete, household, account), no audit, verdict, capture, excusal, zone, period, policy, rotation anchor, confirmation row or deleted record **shall** carry the erased id; a planted row **shall** turn the proof red                                                                                                                                                                                                                                                       |
| GR11 | **If** a code is wrong, expired or never arrives, **then** nothing **shall** be written, what was typed **shall** be kept, and the screen **shall** offer resend, another way if there is one, and who to write to                                                                                                                                                                                                                                                                                       |
| GR12 | Before a removal or a leave is confirmed, the screen **shall** say what § Roles and membership lists and, for an owner, that the invitations they sent are cancelled                                                                                                                                                                                                                                                                                                                                     |

### Every screen (AX)

| Id  | Criterion                                                                                                                                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AX1 | Every new or changed screen and sheet **shall** pass axe in both themes, have targets of at least 44px **both ways**, and not scroll sideways at 360px, or at 320px with text at 200%                                                           |
| AX2 | Every flow **shall** be finishable by keyboard. After a save or a close, focus **shall** land on the result or the control that opened it; after a refusal, on the field refused. The outcome **shall** be announced                            |
| AX3 | The confirmation **shall** be a step inside the sheet already open. Its one field **shall** accept a pasted or auto-filled code, and what was typed **shall** survive a trip to the mail app and a reload                                       |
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

| #   | Situation                                                  | Schedule               | Daily                  |
| --- | ---------------------------------------------------------- | ---------------------- | ---------------------- |
| 1   | Every commitment done                                      | earned                 | earned                 |
| 2   | Required work left                                         | missed                 | missed                 |
| 3   | Recognized rest, no activity                               | neutral                | missed                 |
| 4   | Recognized rest, with activity                             | earned                 | earned                 |
| 5   | On no program, with activity                               | earned                 | earned                 |
| 6   | On no program, no activity                                 | missed                 | missed                 |
| 7   | Everything moved away, no activity                         | neutral                | missed                 |
| 8   | Everything moved away, with activity                       | earned                 | earned                 |
| 9   | One of several moved, another left undone                  | missed                 | missed                 |
| 10  | On programs with no counting workout on any day, none done | missed                 | missed                 |
| 11  | Excused, work left undone                                  | excused                | excused                |
| 12  | Excused, work done anyway                                  | earned                 | earned                 |
| 13  | The only commitment withdrawn, no activity                 | neutral                | neutral                |
| 14  | Before tracking started                                    | untracked              | untracked              |
| 15  | Rest, with an optional stretch due and skipped             | neutral                | missed                 |
| 16  | A workout with only optional rows, on a rest day, done     | earned                 | earned                 |
| 17  | One row withdrawn, the others done                         | earned                 | earned                 |
| 18  | One commitment withdrawn, another open                     | missed                 | missed                 |
| 19  | Excused, unrelated activity, a commitment open             | excused                | excused                |
| 20  | Two commitments on one day, one done                       | missed                 | missed                 |
| 21  | A workout moved onto a rest day, not done                  | missed                 | missed                 |
| 22  | A replacement with no required rows, nothing confirmed     | missed                 | missed                 |
| 23  | One set of a required row missing                          | missed                 | missed                 |
| 24  | Between an athlete's archive and restore                   | untracked              | untracked              |
| 25  | Today, everything done                                     | pending, so far earned | pending, so far earned |
| 26  | Yesterday, work left undone                                | pending, so far missed | pending, so far missed |

## Chunks and order

| Chunk                          | Delivers                                                                                                                                                                                                           | Why it sits here                                                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **F0** Contract                | The gate below; ADR 0007 Amendment 7, ADR 0008 Amendment 3 and the ADR 0010 Delta; `RETIRE-1`'s plan amended; the prototype; the shape groups; the vectors; both lane guards reading both specs                    | Everything reads it                                                                                                                                                                                                 |
| **S1** A number on Today       | Zones and tracking periods; the training day in every action; the first zone's question; captures inside every program and schedule writer; `judgeDay`; `streakFor`; the number on Today and the picker; the start | The shortest path to a correct number. Needs chunk 2w's move and change-days writers. **The start is set last,** once every writer in production captures: a day edited by an older writer could never be recovered |
| **S2** Excuse, settle, explain | Audit rows; the policy; excusals; stored verdicts and the nightly job; why a number changed; hide counters; the calendar                                                                                           | Needs the confirmation (§ Confirm it's you). **Stored verdicts come before S3,** which lets old days change                                                                                                         |
| **S3** History and corrections | History; forgotten work; corrections at any age; restore and purge; unplanned training and activities                                                                                                              | After S2                                                                                                                                                                                                            |
| **S4** Progress                | Movement history; bests; weigh-ins; the report; the export                                                                                                                                                         | The report needs S2; the rest can start after F0                                                                                                                                                                    |
| **S5** Last time and note      | The sheet; the note                                                                                                                                                                                                | The note waits for its privacy review and the notice                                                                                                                                                                |
| **S6** Programs                | Copy, archive, counting and optional controls, rotation, targets, copy-and-switch, replacement, movement archive and withdrawal                                                                                    | Each of its writers is held by S1's guard                                                                                                                                                                           |
| **S7** Groups                  | Roles, removal, leaving; the in-transaction role check; confirmation on athlete archive; browser error reporting                                                                                                   | Needs the join and `DEL-1` on `main`                                                                                                                                                                                |
| **X** Exit                     | The end-to-end fixture, the drills, the measurements, the runbook walk                                                                                                                                             | Last                                                                                                                                                                                                                |

**F0's prototype** is `docs/prototypes/beta-1/g2/`: Today and the picker with a streak, a missed day
that can still change and one that is final, the calendar, the excusal form, the zone question, History,
Progress, Last time and the note, "Not doing this one?", the archive panel, a stale save, people and
roles, leaving, and the confirmation step. Each slice's screens have the UX panel and the maintainer's yes before that slice's first screen.
Before that yes, its prototype screens pass AX1, and the calendar's marks pass AX5. S1's (Today, the picker and the zone question) go first, so no other prototype holds S1.

**F0's shape groups,** one PR each: the streak and training day; History, Last time and Progress;
programs (rotation, versions, copy, archive, targets, replacement); groups, audit and export.

**The migration queue is one line, shared with G1b, chunk 2w, the join and `DEL-1`,** one unapplied at a
time, and the contract owner orders it. G2's part, about 13 to 16 steps in the order the slices need
them: zones and tracking periods; captures; audit and excusals; policies; verdicts; late-record mark
and purge index; practice key; the old practice index dropped; item notes; archive and copy source;
counting, optional and `editVersion`; slots and anchors; typed targets; replacements; movement archive
and withdrawal. A new check or reference on an existing table takes a second, validating step.

**In parallel after F0:** S4's movement history, bests and weigh-ins; S3's History page; S6's copy. **On
one surface, one at a time:** Today (S1, S2, S5), programs (S6), settings (S2, then S7), each also shared
with G1b under the milestone's existing rule.

**Critical path:** chunk 2w → F0's streak shapes → zones → captures → captures in every writer →
`streakFor` → Today's number → the start.

### Lanes

**Two guards read one spec's lanes today,** and F0 extends both: `.github/scripts/check-feature-guides.mjs`,
and `apps/web/test/lane-imports.test.ts`, which also pins the number of lanes at three.

| Lane           | Owns                                                                           | Reads                                                        | Done when                                            |
| -------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ | ---------------------------------------------------- |
| Contract owner | Shapes, writers, reads, pure rules, the nav rail, the picker tile, integration | —                                                            | Both sides of every fixture pass                     |
| A              | Migrations                                                                     | The table sketch                                             | Each is applied and observed before a writer uses it |
| L              | Today                                                                          | `streakFor`, `lastTime`, the note                            | S1's, S2's and S5's e2e pass on the live page        |
| P              | Programs                                                                       | The program shapes                                           | S6's e2e passes                                      |
| O              | Settings, setup                                                                | Roles, policy, zone, excusals                                | S2's and S7's e2e pass                               |
| H              | History (new)                                                                  | `historyPage`                                                | HP1, AX1, AX2 and AX6 on the live route              |
| R              | Progress (new)                                                                 | `streakCalendar`, `movementHistory`, `bests`, `weightSeries` | HP2 to HP8, AX1, AX2, AX4 and AX5 on the live route  |

New files in L, P and O's lanes are Deltas to the G1 spec. **Contract tests on both sides:** the screen
renders the named fixture, and the producer seeds the state it describes, runs the real code and must
return exactly that fixture.

### Sizing

Counted from the gaps above. Ranges, because the last two counts of this kind ran over: the family
program was planned at 23 PRs and took 72, and G1's contract chunk went from 11 to 16.

| Chunk     | PRs         | What they are                                                                                                                             |
| --------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| F0        | 11–12       | Three decision records; prototype 1–2; shapes 4; vectors; lane guards; stale text                                                         |
| S1        | 13–16       | Migrations 2; the training day 3–4; zone question; captures and their guard 3–4; evaluator; read; number 1–2; start                       |
| S2        | 12–14       | Migrations 3; audit; policy; excusals 2–3; settle and nightly job 2–3; explanation; calendar; hide counters                               |
| S3        | 15–20       | Migrations 3; History 2–3; forgotten work 2; corrections 3–4; restore and purge 2–3; unplanned and activities 3–5                         |
| S4        | 8–11        | Movement history 2; bests 1–2; weigh-ins 1–2; report 2; export 2–3                                                                        |
| S5        | 5–7         | Migration; Last time 2–3; note 2–3                                                                                                        |
| S6        | 25–31       | Migrations 6–8; copy 2; archive 3; controls and stale saves 3–4; rotation 4–5; targets 2–3; copy-and-switch; replacement 2–3; movements 2 |
| S7        | 9–13        | Role check 1–2; roles, removal, leaving 4–5; archive; wording and lists 1–2; error reporting 2–3                                          |
| X         | 5–6         | End-to-end fixture; drills 2–3; measurements; evidence                                                                                    |
| **Total** | **103–130** | About two thirds go through the contract owner's queue or the migrations'                                                                 |

**This is well above both earlier estimates.** The scope is the approved one, and the count follows from
what `main` lacks. **S1 alone gives every athlete a correct number.** These can move out without breaking
a guarantee, and moving one is the maintainer's decision: typed targets (3–4), copy-and-switch (1),
whole-workout replacement (3–4), the group's movement archive (2).

## The gate before the freeze

`BLOCK-1`, `TIMER-1` and `SWAP-1` have no approved spec; each is a backlog row. F0 walks each scenario
below against those rows in [plan.md](../plan.md) **as they stand on the day F0 starts**, records the
commit, and classifies it as compatible, a small change now, an additive migration later, or a conflict
for the maintainer. A `refine-idea` session on any of them is welcome before that day and does not hold
F0. No column is added for a future need alone.

| Later work | Walked scenario                                   | Kept open here                                                                                               |
| ---------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `BLOCK-1`  | A workout moved from week 3 to week 4 of a block  | First due day kept; one resolver that can take a week as input; archive's rule is a policy, not a constraint |
| `TIMER-1`  | A timer checks off sets, then is abandoned        | Confirmed sets are the only history; no "finished" flag on a workout                                         |
| `SWAP-1`   | One exercise is swapped inside a replaced workout | The original, the replacement and what was done are three separate facts                                     |
| `ID-1`     | An athlete moves to another household             | No table holds both ids as a key; the actor is a login, never a profile                                      |
| `HIST-1`   | A past week's full layout is asked for            | Captures keep every row, optional ones too; nothing is reconstructed                                         |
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
| `V1-16`                         | S4. Wider charts are Insight v1's                                                      |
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

| New data                                                 | Who sees it                                    | Kept                                                                                                   | Erased with                                      | Leaves in                                                   |
| -------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | ----------------------------------------------------------- |
| Captures, verdicts and their revisions, tracking periods | The group                                      | While the athlete exists                                                                               | The athlete                                      | The report                                                  |
| Excusal, revoked ones included                           | The group; the reason, owners only             | While the athlete exists                                                                               | The athlete                                      | The report, without the reason; the full copy               |
| Streak policy, hide counters                             | The group                                      | While the athlete exists                                                                               | The athlete                                      | The full copy                                               |
| Household zone; athlete zone                             | The group                                      | Until no unsettled day needs the row; the newest always                                                | The household; the athlete                       | The full copy                                               |
| Unplanned sessions, new activity types, replacements     | The group                                      | As any log                                                                                             | The athlete                                      | The export                                                  |
| Late-record mark                                         | The group                                      | As the record it is on                                                                                 | The athlete                                      | The full copy                                               |
| Which login deleted a record                             | Owners                                         | Until the record is restored, or erased by the purge that follows its 30 days                          | The athlete; cleared when the account is deleted | An owner's full copy; that adult's own, without the athlete |
| Item note                                                | The group, siblings and later members included | Until removed, then gone at once; with a deleted session, erased by the purge that follows its 30 days | The athlete                                      | The export                                                  |
| Typed targets                                            | The group                                      | While the athlete is on that row                                                                       | The athlete                                      | The export                                                  |
| Copy source of a program                                 | The group                                      | While both programs exist                                                                              | Either program                                   | —                                                           |
| Audit rows                                               | The operator                                   | 90 days                                                                                                | The household, the athlete, or the login named   | That adult's full copy                                      |
| Confirmation requests, export ids                        | Nobody                                         | 24 hours                                                                                               | The household, or the login                      | —                                                           |
| Emailed confirmation codes, if used                      | The person; the sign-in provider sends them    | The provider's own time                                                                                | The account                                      | —                                                           |
| Browser error reports                                    | The operator, at **Sentry**                    | 30 days                                                                                                | Not linked to anyone                             | —                                                           |

- **The note's field never asks about health.**
- **An excusal reason can suggest something about a person's family.** It is shown only when an owner
  opens that excusal: not on Today, the picker, the calendar or the report. The form says so.
- **A capture is a new copy of typed names.** Removing a program, workout or item on request blanks the
  name in captures and keeps the outcome; renaming one on request renames it there too. Both runbook
  procedures change in S1.
- **Browser error reports** go to one exact ingest host in the page's policy, with no tunnel, session
  replay, tracing or user id, and an allowlist of fields. Sentry still sees the phone's address and
  browser, and the notice says so. The page stops saying that no browser data is sent.
- **Existing adults are told.** Before a group's tracking start, and again before the item note, before who deleted a record is stored and before browser reports start, each gets the notice's dated "What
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
| FC-30, FC-47               | One owner per path, checked                                             | The `lane-` lists of both specs, once F0 extends the guard                                                                                                            |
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

| #   | Assumption                                                                                                                       | Checked by                        | If false                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------- |
| 1   | A Google-only account can confirm again, provably after asking                                                                   | The join's first slice, before S2 | § Confirm it's you                           |
| 2   | Chunk 2w lands the move and change-days writers, and makes a logging write lock the athlete `FOR SHARE` as Amendment 6 describes | S1's plan, on `main`              | S1 waits, or adds the lock                   |
| 3   | Locking the athletes of a program for an edit is quick at this size                                                              | A timed test with 10 athletes     | Capture runs per athlete, with the edit last |
| 4   | Catching up a year for one athlete fits one transaction                                                                          | S1's plan, timed on real Postgres | Work in batches, oldest first                |
| 5   | The scheduler from `PURGE-1` PR 1 is there before S2                                                                             | `main`                            | S2 builds the first scheduled run            |
| 6   | A chart library fits the Progress route's bundle budget                                                                          | S4's plan, measured               | Plain SVG                                    |
| 7   | No supported client older than the tracking start is still writing                                                               | The deploy record on the day      | The start moves later                        |
| 8   | The join and `DEL-1` are on `main` before S7                                                                                     | `main`                            | S7 waits                                     |

The scheduler acts across groups with no login, so S2 gives it its own scope, made in one place and
able to call only the pinned list above.

## Out of scope

Milestone badges and a gallery; an audit screen; rest-day planning; a timer; training blocks;
exercise-level swaps; sharing outside a group; import; coach, guardian or youth logins; ages or
birthdays; estimated maxes, goals or advice; new inputs such as effort or duration; retiring any old
field; the automatic day-7 erase; deletion for inactivity.

## Risks

| Risk                                                                             | Met by                                                                                                                                                                   |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A program edit rewrites what a past day asked for                                | ST6, ST17                                                                                                                                                                |
| A day settles while something could still change it                              | ST7, ST11; the formula reads the windows                                                                                                                                 |
| The page and the stored verdict disagree                                         | ST10; one evaluator                                                                                                                                                      |
| The streak stops someone logging                                                 | ST18; the locks in § Capture and settle                                                                                                                                  |
| A number changes and nobody knows why                                            | ST8, ST16                                                                                                                                                                |
| A streak pushes someone to train tired                                           | ST19; excusals without a cap; hide counters                                                                                                                              |
| A zone change duplicates or loses a day                                          | TD1 to TD4                                                                                                                                                               |
| A protected action ships with a check nobody can pass, or anyone can             | The prerequisite of S2; GR5, GR11                                                                                                                                        |
| Someone holding an unlocked phone receives the emailed code and passes the check | Accepted for G2 (D27); the audit row still records the action                                                                                                            |
| A removed person keeps access                                                    | GR4, GR7                                                                                                                                                                 |
| A member deletes or rewrites someone's history                                   | LG7 and the 30 days (D26). A correction is not reviewed and leaves no name: accepted, on this spec's approval, for groups of people who know each other                  |
| Personal data leaves in an error report                                          | CD3, CD4                                                                                                                                                                 |
| The two serial queues hold everyone up                                           | H and R start from fixtures; S1 is the short path; § Sizing names what could move out                                                                                    |
| Loads                                                                            | D20, D28, D29; PG13 and PG14. One road stays unchecked: a workout copied into a program people are already on can bring them a weight nobody compared with their history |

## Launch and rollback

- **First:** the maintainer's group, for a week. **Then** the invited family. **Then** new groups, one at
  a time, after an explicit go.
- **Turned on by** the group's tracking start. Before it, a streak shows nothing.
- **Watched in the first week:** the nightly job, any difference between a read and a stored verdict,
  refused confirmations, and error reports. **One** wrong verdict, one cross-group read or one personal
  value in a report stops the rollout.
- **To widen:** every criterion above has evidence; the recovery, removal, erasure and correction
  runbooks have been walked; the notice, inventory and processors are approved; the invited family's
  feedback has been read.
- **Rolling back the streak:** a guarded correction, `clear-tracking-start`, first captures every ended day, then ends each of the group's tracking periods on its last settled day, or removes one that has none, so no unsettled day is left inside one. It runs **before** any older app is deployed, because an older app edits programs without capturing. Days outside a period read as untracked whatever is stored for them. Tracking restarts
  from a later day.
- **Rolling back the app:** one deploy back is supported (CD5), with three limits. Once a group uses a rotation, an archived program or an optional row, or any movement is withdrawn, an app from before S6 would misread it. Once unplanned training or a new activity type is logged, so would one from before S3. Once the old practice index is dropped, an app from before that loses its double-tap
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
two re-checks left open. **Where this and the text above disagree, this wins.** It changes no decision
(D1 to D29).

### Results and refusals

1. **A refusal may carry data.** Each action whose refusal does has its own result schema, and only the
   named word carries it. A screen reads the data after checking `reason`, so a word without data stays as
   it is today.

   | Word            | Answered by                                                        | Carries                                                                  |
   | --------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------ |
   | `settled`       | `excuseDays`, `changeExcusal`, `revokeExcusal`                     | `firstAllowedDay`                                                        |
   | `overlaps`      | `excuseDays`, `changeExcusal`                                      | the excusal in the way: its public id and its two days, never its reason |
   | `in_use`        | `archiveProgram`                                                   | the people on it now, in the panel's own row shape                       |
   | `stale`         | `saveWorkout`, `saveRotation`, `copyAndSwitch`                     | the saved draft as it is now, with its `editVersion`                     |
   | `check_weights` | the asking roads (§ A weight an athlete was never checked against) | G1b's `weights`, one shape, never a second one                           |

2. **Only the three excusal writes answer `settled`.** Every other write that reaches a past day has a
   window that shuts before the day can settle, and keeps the word it has: `closed_day` for a forgotten
   set, `out_of_window` for a move. That holds for a set that arrives late from an offline client too. A
   settled day found behind an open window is a defect: the write rolls back, answers `retry` and is
   reported. A correction, a delete or a restore is never refused for age.
3. **A save on a settled day says so.** The success of a correction, an un-tick, a delete or a restore
   carries `dayFinal: true` when its day is settled, and nothing otherwise. ST8 needs it, and no shape
   above held it.
4. **`moveWorkout` answers `already_on_day`** when the workout already stands in on the target day as a
   replacement.

### Saves

5. **`saveWorkout`** gains two optional fields. `saveClientId` is one save attempt: the same id as the
   last save answers `ok`, before `stale` is judged. `editVersion` is the one the editor read: **a save
   without it keeps today's rule, the last change wins,** so a page opened before the deploy still saves.
   Every save raises the version. `saveRotation` is new, so both are required on it.
6. **`program_blocks`** also gains the rotation's `editVersion` and last save id. It does **not** gain a
   copied-from id: nothing in G2 reads one, and a copy is recognized by its own `clientId`.
7. **The kept-weights list is required** on `setTarget`, `removeTarget`, `replaceWorkout` and
   `copyAndSwitch`, and may be empty. These actions have no older caller to stay compatible with, so
   leaving it out is a refusal, never a skipped check. It stays optional where G1b shipped it.
8. **"No history" means G1b's `no_history`:** no logged weight that can be compared. D29 and PG14 read
   that way.

### Logging

9. **`addExtra` stays** as it is: one item beside a program, today only.
10. **`startUnplanned` becomes `logUnplannedSet`.** Its first set makes the session, and later sets name
    the same `sessionClientId`, so there is never a session with nothing in it. The entry's `clientId`
    is what a repeat is known by.
11. **`logActivity` replaces `logPracticeSchema`** in the pull request that moves the practice onto its
    own `clientId`. Until then the practice form stays as it is. Minutes are optional: a walk nobody
    timed still counts.
12. **The item note is online only in G2.** The last save wins, and no client time is stored.

### Replacements

13. **A replacement counts only while its own workout and program are live** and the assignment it
    replaces still covers the day, as a move does in Amendment 6. Archiving the program it came from does
    not end it. If its workout is removed before a set is logged, the original is owed again.
14. **`replaceWorkout` answers `already_on_day`** when the workout it picks is on that day in any way. If a
    program edit later puts it there as well, the day lists it once and its sets count for both.

### Groups

15. **A zone change for the household** locks every athlete with no zone of their own, archived ones
    included, in id order, and brings each up to date before it is stored.
16. **`changeRole` and `removeMember` name a membership by its public id,** never a login.
17. **The table sketch misses one row:** `confirmations`, one per request (login, session, action, target,
    values shown, expiry, used time). An export's operation id is a row of it.
18. **Three reads were missing.** `excusalsOf(profile)`, owner only, holds the reason, so no other read
    has a key for it. `groupPeople()` holds the adults, their roles and the pending invitations.
    `streakSettings(profile)` holds the policy, the zone and whether counters are hidden.
19. **The role check inside a write is the scope module's.** One function there reads the role in the
    transaction, so `ID-1`'s rule that every access decision has one home still holds.

### Limits

| Writes                                               | Limit                                                                                              |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `addForgottenSets`, `logUnplannedSet`, `logActivity` | The row writes' (`ROW_WRITE_RATE_LIMIT`)                                                           |
| `askForExport`                                       | The export's (`EXPORT_RATE_LIMIT`), at the ask; the download uses up its id                        |
| Everything else, a request to confirm included       | The ordinary one (`MUTATION_RATE_LIMIT`). One open request per session, so it cannot pile up       |
| `copyProgram`, `copyAndSwitch`                       | The ordinary one, **and a cap on a group's programs**, archived included, answered `limit_reached` |

The limiter lets a write through when its store is down, so a cap, not the limiter, is what bounds rows
nobody can delete. Guessing an emailed code is the sign-in provider's to limit.

### Still open

- **The exact confirmation has no builder.** § Confirm it's you says the join builds it. The join's plan
  builds the recent sign-in alone, and `DEL-1` was decided on that plus a typed name, with no
  confirmation to cancel _(maintainer, 2026-12-23)_, which D21 and GR8 above still contradict.
- **"Recent" is 5 minutes here and 10 in the join and `DEL-1`.**

Both are question 1 of F0's plan. The shapes of `changeRole`, `removeMember` and the `confirmations` row wait
for the answer.

**An accepted risk, tracked:** a workout copied into a program someone is on brings its weights with no
far-weight question (D29). It has its own tech-debt row, "A workout copied into a program someone is on brings
its weights with no far-weight question".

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

**Not taken, and why:**

| Raised by                 | Finding                                                                                                        | Why not                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Scope, trust              | Drop the confirmation and the audit row from excusals, the policy and the zone, and from cancelling a deletion | Decided (D21). The Goal now lists them                                                                                |
| Scope, trust, interaction | A day off every program should be neutral                                                                      | Decided (D24). The rule it changes is now named                                                                       |
| Scope                     | Judge from the program and drop the day's own row                                                              | Rest cannot be recovered after an edit without it                                                                     |
| Correctness               | Judge an open, finished day as earned                                                                          | An open day is pending by decision; `soFar` shows it is done                                                          |
| Database                  | Freeze the latest settle date a day ever had                                                                   | Not needed: once a day's date has come it is settled, and nothing can reach it. ST7 has the case                      |
| Privacy                   | Drop the excusal's reason, or clear it once settled                                                            | It is how an owner later reads why a day was excused. It is narrowed instead                                          |
| Privacy                   | One visibility for move and excusal reasons                                                                    | Anyone may move a workout and sees the reason they picked; hiding it would change G1. Each form says who sees it (R3) |
| Interaction               | Version the week editor too                                                                                    | It has no draft; the last change wins there by its own invariant                                                      |
| Accessibility             | Tappable calendar cells                                                                                        | They cannot reach 44px at 320px. The list below them does                                                             |
