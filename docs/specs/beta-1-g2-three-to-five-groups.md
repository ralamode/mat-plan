---
# The lanes that run at the same time after F0, read by `pnpm guides:check`
# (.claude/skills/write-spec/SKILL.md → Lanes). Lanes L, P and O keep the file lists in
# beta-1-g1-first-invited-family.md; they are not repeated here, so a change has one home.
# Not a lane, owned by the contract owner: the paths that spec's frontmatter comment lists, plus
# `packages/shared/src/streak/`, `packages/shared/src/insight/` and `packages/engine/src/streak/`.
lane-h-history:
  - apps/web/components/history/
  - apps/web/e2e/history.spec.ts
lane-r-progress:
  - apps/web/components/progress/
  - apps/web/e2e/progress.spec.ts
---

# Beta 1, gate 2: three to five invited groups

> **Status: draft, 2026-12-23. Not signed off.** Nothing here is built, and this spec authorizes no
> migration. It pins `main` at `da7a9377a`. Two readings wait for the maintainer and are marked
> **provisional** (§ Readings to confirm).

_Roadmap alignment (2026-12-23): advances `MOT-1`, `V1-16`, `CLONE-1`, `RETIRE-1`, `TGT-1` and the
roles half of `INVITE-1`; places every row the milestone lists as "placed by nothing yet"
(§ Scope register); keeps `ID-1`'s six keep-open items; `BLOCK-1`, `TIMER-1` and `SWAP-1` are
reconciled at a gate before the contract freezes; `HIST-1` stays deferred. Checked against the
private roadmap through a public-safe brief._

## Goal

Gate 2 takes the app from one invited family to three to five invited groups.

- Every athlete has a streak that a planned rest day never breaks, and that training without a
  program can also earn. An Admin can excuse a day.
- Every athlete has a **History** of past training and a **Progress** page of plain numbers.
- While logging, a person can see what was done last time and leave a note.
- Programs can be copied, archived and restored, and can rotate through workouts on each athlete's
  own days.
- A second adult is a Member or an Admin, and can be removed.
- Removing people's data, exporting it or changing who belongs asks the person to confirm it's them,
  and leaves a record that holds no values.

On screen a household is a **Group** and an owner is an **Admin**. Code, tables and the `'owner'`
value keep their names, and this spec uses the code words.

**The rule for scope: defer features, never known compatibility.** Each capability is built in its
smallest complete form, on foundations later work extends without a rewrite.

**Entry.** Building starts after G1a passes with the invited family, its two weeks of use, and an
explicit decision to widen. Contract work and the prototype may run earlier. G1b and G2 do not gate
each other.

## Decisions already made

Attributed _(maintainer, 2026-12-16)_ unless another date is given.

| #   | Decision                                                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Two roles, owner and member. A group may have several owners; the last one cannot be removed, demoted or leave                                                                                                 |
| D2  | A member does all ordinary training administration. Only an owner invites, removes, changes a role, exports, erases, archives or restores an athlete, excuses a day, or changes the streak policy or time zone |
| D3  | One streak per athlete, across every program. It counts forward from G2's tracking start; no day before it gets a verdict                                                                                      |
| D4  | Two streak policies, set per athlete: **schedule-based** (default) and **daily activity**                                                                                                                      |
| D5  | A move is not an excuse _(maintainer, 2026-12-01)_. The destination owes the workout                                                                                                                           |
| D6  | An excusal has one of five reasons (Rest, Competition, Travel, Family, Other), no free text and no health category. Only owners see the reason                                                                 |
| D7  | A time zone is stored per household, with an optional per-athlete override. A device never changes it                                                                                                          |
| D8  | A closed day is **provisional** until it is **settled**. After that, only an explicit, traced repair changes it                                                                                                |
| D9  | Work that was done but not logged can be added to an existing workout up to seven days back                                                                                                                    |
| D10 | Every logged record can be corrected or deleted in the app at any age. A deleted one can be restored for 30 days, then is purged                                                                               |
| D11 | Rotation counts scheduled days, never completed ones. Each assignment has its own phase, and a weekday change carries on                                                                                       |
| D12 | Archive is reversible and never deletes. There is no program delete                                                                                                                                            |
| D13 | A person may replace one whole workout with another. Finer swaps are `SWAP-1`'s                                                                                                                                |
| D14 | The item note is optional, visible to the group, and never shown on Progress                                                                                                                                   |
| D15 | The current CSV files do not change. A separate, versioned consistency report is added                                                                                                                         |
| D16 | A library movement can be marked withdrawn for safety. A group can archive only its own movements                                                                                                              |
| D17 | Ordinary audit rows are kept 90 days, provisionally. The owner-facing audit screen is later                                                                                                                    |
| D18 | Browser error reporting ships only with proof that no personal data leaves. Without it, widening needs an explicit exception                                                                                   |
| D19 | The 13+ tick replaced signed consent. Consent records and consent withdrawal are not built                                                                                                                     |
| D20 | No model authors a load, a target, a verdict or a completion                                                                                                                                                   |

### Readings to confirm

The first two are product questions. The rest are this spec's readings of a decision that left room;
each says what changes if it is wrong.

| #   | Reading used here                                                                                                                                                                                   | If it is wrong                                                             |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Q1  | **Provisional.** A material change to the privacy notice does not ask existing adults to acknowledge it again in the app. The privacy review and the notice update still come before the processing | One column on the membership, one screen, and a gate on the new processing |
| Q2  | **Provisional.** Invitations sent once roles ship default to Member. Adults who joined earlier stay owners                                                                                          | One default in the invite form                                             |
| Q3  | "An existing workout" in D9 means one with at least one set recorded on that day, un-ticked ones included. A workout nobody logged at all cannot be started on a day older than yesterday           | `addForgottenSets` also accepts a workout that was due that day            |
| Q4  | "Recognized rest" is a day when the athlete is on at least one program that schedules a counting workout on some day, and none of their programs schedules anything on this one                     | The rest rule in the evaluator, and its vectors                            |
| Q5  | Confirming it's you uses an emailed code when Google-only accounts cannot be asked again by the provider (§ Confirm it's you)                                                                       | Signing out and in again replaces it, with no code                         |

## What this replaces

| Older position                                                                                       | Now                                                                   | Recorded in                                                                     |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ADR 0007 decision 2: one rotation anchor on the program, indexed by calendar days                    | A phase per assignment, counted in scheduled days                     | ADR 0007 Amendment 7 (F0)                                                       |
| ADR 0007 decision 5 and Amendment 6 point 8, which left the snapshot and settle mechanism to `MOT-1` | § The streak contract                                                 | Amendment 7                                                                     |
| Amendment 6 point 6: a program edit is outside the athlete lock                                      | A program edit locks every athlete assigned to it, before the program | Amendment 7                                                                     |
| Amendment 6 point 8: a day a workout was moved off "has nothing due, which is neutral"               | Neutral under the schedule-based policy only                          | Amendment 7                                                                     |
| ADR 0008 Amendment 1: restore only while the day is open; the purge window undecided                 | Restore for 30 days, then purge                                       | ADR 0008 Amendment 2, with `PRIV-3` and the notice, in one PR                   |
| Drafts of `MOT-1`: anyone excuses, only practice counts, nothing due is neutral                      | D2, D4 and the verdict table                                          | This spec                                                                       |
| The byte-faithful CSV contract                                                                       | Already retired by ADR 0009; not recreated                            | —                                                                               |
| `RETIRE-1`'s Undo of an archive together with its assignments                                        | Restore brings back the program only                                  | [`RETIRE-1`'s plan](../plans/retire-1-archive-program.md), amended by its slice |
| The Last time sheet has no link to the day (older prototype)                                         | It has one link, to that day's page                                   | This spec, criterion LT4                                                        |
| A 12-month audit                                                                                     | D17                                                                   | This spec                                                                       |
| The estimate of 45 to 74 PRs, and a later one of 33 to 37                                            | § Sizing                                                              | This spec                                                                       |

**Stale text found on `main`, to fix in F0:** ADR 0007's header still calls Amendment 6 unsigned,
though its signature line records 2026-12-01; two docblocks in `packages/db/src/schema.ts` describe
the move table and the dated weekdays as not yet built; ADR 0005 § 7 cites a file that no longer
exists.

## What `main` has today

Only what a chunk below would otherwise get wrong.

- **The G1 writers this depends on are not all there.** `moveWorkout`, `changeDays`, `addExtra`,
  `removeExtra`, `restoreExtra` and `copyStarter` are shapes with fakes. No code writes
  `workout_moves`, and no writer sets a weekday row's `effective_from`. They are BETA1-G1 chunk 2w's.
- **The day page does not use the dated rules yet.** `workoutDueOn`
  (`packages/shared/src/program/dueness.ts`) is pure and has no database caller.
- **A program's week is undated.** `saveWeek` rewrites it in place, so a past day's due list changes
  with it.
- **No row on `main` is optional, archived or rotating:** `prescriptions`, `workouts`,
  `program_blocks` and `movements` have no such column, and `movements` has no withdrawn state.
- **A target is text** (`prescription_targets.load`, `.reps`) and no writer sets it.
- **Strength needs a program.** Every session `logRow` creates carries a workout. Practice is the
  only activity logged on its own, once per day; conditioning has a type and no writer.
- **The day comes from a cookie,** then falls back to Pacific time
  (`apps/web/lib/active-timezone.ts`).
- **`member` is allowed by the CHECK and written by nothing.** No writer changes or removes a
  membership.
- **There is no** audit table, step-up code, charting library, browser error reporting, purge of
  hidden rows, or note field on a strength row.
- **The export** is owner-only and builds the whole zip in memory.

## The streak contract

The rules are pure functions in `packages/engine/src/streak/`, with language-agnostic golden vectors.
Shapes and constants live in `packages/shared/src/streak/`.

### Words

- **Occurrence:** `(profile, assignment, workout, first_due_day)`, unchanged from Amendment 6.
- **Commitment:** an occurrence of a workout that counts, on the day it is now due.
- **Required row:** a prescribed row that is not optional.
- **Qualifying activity:** recorded strength, conditioning, practice, competition, mobility, walking
  or an equivalent. One shared map from activity type to yes or no holds the list, and a type absent
  from it fails to compile. Weigh-ins, notes, moves, replacements picked and excusals are not in it.

### The verdict

`judgeDay(facts) → { outcome, finality }` is the only place a verdict is computed. It takes the first
line that applies:

| #   | Condition                                                                        | Outcome     |
| --- | -------------------------------------------------------------------------------- | ----------- |
| 1   | The day is before the tracking start, or never occurred because of a zone change | `untracked` |
| 2   | The day is still open                                                            | `pending`   |
| 3   | At least one commitment is left after safety withdrawals, and every one is done  | `earned`    |
| 4   | No commitment is left, and there is qualifying activity                          | `earned`    |
| 5   | An excusal covers the day                                                        | `excused`   |
| 6   | Any commitment is left                                                           | `missed`    |
| 7   | The only commitments were removed by a safety withdrawal                         | `neutral`   |
| 8   | Schedule-based, and every counting commitment was moved away                     | `neutral`   |
| 9   | Schedule-based, and the day is recognized rest (Q4)                              | `neutral`   |
| 10  | Anything else                                                                    | `missed`    |

- **Done** means every required row of the commitment has its confirmed sets. Lighter or fewer than
  asked still counts. A withdrawn row is not required. A commitment met by a replacement is done when
  the replacement's required rows are.
- **A workout with no required rows** is treated as one that does not count.
- **Line 3 before line 4** is what stops extra work covering an open commitment.
- **The streak:** `current` is the number of earned days since the last missed one; `longest` is the
  longest such run. Neutral, excused, untracked and pending days neither add nor break. A day adds at
  most one. No counter is stored: both are folded from the verdicts.

### Capture and settle

Two facts are stored, at two times.

- **Capture** freezes what a closed day asked for: its commitments and their required rows. Every
  writer that could change a closed day's commitments captures first, in the same transaction.
- **Settle** stores the final verdict.

**When a day settles.** Not after a fixed number of days. A workout first due Thursday and moved onto
Monday can still be moved off Monday until a week after Thursday. So:

```
settlesOn(day) = max(day, the latest first_due_day among the occurrences on that day)
                 + max(MISSED_MOVE_WINDOW_DAYS, FORGOTTEN_WORK_DAYS) + 1
```

With both windows at 7 and the look-ahead at 6, that is 8 to 14 days after the day. The formula reads
the constants, so widening either window moves it.

**One function, `bringUpToDate(tx, profile, today)`,** settles every day whose time has come and
captures every closed day not yet captured, oldest first. These call it before their own write:

- every schedule write: put on, take off, change days, move, excuse, policy and zone;
- every program edit, for every athlete assigned to the program;
- every logging write, correction, hide, restore and purge;
- a nightly job, so an idle athlete stays bounded.

**Reads never write.** A page computes the verdict of an unsettled day from the stored facts. Because
no write can land without settling first, a read and the later stored verdict cannot differ.

**Locks.** A logging write takes the athlete `FOR SHARE` today. If there is something to capture or
settle, it takes `FOR NO KEY UPDATE` from the start instead, about once a day per athlete, and never
upgrades. A program edit locks its athletes in id order, then the program, then re-reads who is
assigned; if someone was added in between it answers `retry`. After any wait, a writer checks again
that its day has not settled, and answers `settled` if it has.

**A closed day is read from its capture,** never worked out again from the program, by every
consumer: the verdict, Move day's list, History and the report.

**Repair** of a wrong settled verdict is an operator correction. It adds a new revision beside the old
row, with an audit row. There is no in-app control.

### Excusals

`excuseDays({ clientId, profilePublicId, fromDay, toDay, reason })` and
`revokeExcusal({ clientId, excusalPublicId })`. An edit is a revoke and a new one.

- At most **31 days** in one excusal, starting at most **31 days** ahead. That covers a long trip and
  leaves nothing open-ended. There is no limit on how many.
- Back to any day that has not settled. This is the same boundary as every other late change, so
  there is one rule to explain.
- Overlapping a live excusal answers `overlaps`. A range touching a settled day answers `settled`,
  and nothing is written.

## The training day

One pure function decides an athlete's date from an instant and the zone history. With `D` the day in
progress when the zone changed and `M` the moment `D` ends in the old zone:

```
trainingDay(t) = D                                   while t < M
               = max(D, localDate(t, new zone))      from M on
```

- The date never goes back. Going west, `D` lasts longer. Going east, the next day is shorter, and a
  date that never occurs is `untracked`.
- Days are local dates, never 24 hours, so a clock change needs no special case.
- A stored date is never recomputed. An open commitment keeps its date.
- An athlete's override wins over the household's zone. Both are append-only rows with a start
  instant; a change applies from then on.
- **The first zone:** the owner is shown the device's zone and confirms it once. Until then, the
  cookie works as today and the athletes have no tracking start. No zone is guessed by a migration.
- **The weigh-in's noon rule** (G1 spec, L12) reads the athlete's zone instead of the cookie. The
  named series keep their meaning.

## Rotation

A program is `fixed_week` (today's behaviour, the default) or `rotation`: an ordered list of workouts,
where one may appear more than once.

```
slot(assignment, day) = floorMod(anchorSlot + scheduledDays(assignment, anchorDay, day), slotCount)
```

- `scheduledDays` counts the days in `[anchorDay, day)` covered by the assignment's dated weekday
  rows. A weekday change therefore carries on by itself: past days count under the old rows, later
  ones under the new.
- **A new assignment** starts at the first workout, or at one the person picks.
- **Skips, moves, excusals, extras and replacements are not inputs,** so none can shift it.
- **Editing the list** re-anchors each assignment on its first day with nothing logged. The next
  workout stays next if it survived the edit; otherwise the next surviving one in the old order does.
- One rotation gives one workout per scheduled day. The same workout from two assignments is two
  occurrences. A move onto a day that already holds that occurrence's workout stays `already_on_day`.
- A future move whose workout no longer falls on its first due day follows K14's existing rule for a
  program edit: the destination stands.
- `resolveSchedule(profile, day)` is the one resolver, for the day page, every writer's check,
  previews, capture and the export.

## The data contract

New shapes go in `packages/shared`, one PR per group in F0, each with named fixtures. Every result is
`{ ok: true, … } | { ok: false, reason }`.

### Writes

| Action                                | Who        | Confirm it's you              | New refusal words                   |
| ------------------------------------- | ---------- | ----------------------------- | ----------------------------------- |
| `setTrainingZone`, `setStreakPolicy`  | owner      | recent (not for a first zone) | —                                   |
| `excuseDays`, `revokeExcusal`         | owner      | recent                        | `settled`, `overlaps`               |
| `setHideCounters`                     | any        | no                            | —                                   |
| `addForgottenSets`                    | any        | no                            | `settled`, `no_session`             |
| `startUnplanned`, `logActivity`       | any        | no                            | `closed_day` (exists)               |
| `replaceWorkout`, `cancelReplacement` | any        | no                            | `started`, `already_on_day` (exist) |
| `hideRecord`, `restoreRecord`         | any        | no                            | `restore_expired`, `conflict`       |
| `setItemNote`, `removeItemNote`       | any        | no                            | `no_session`                        |
| `saveRotation`, `setStartingWorkout`  | any        | no                            | `stale`                             |
| `setTarget`, `removeTarget`           | any        | no                            | `incompatible`                      |
| `copyProgram`, `copyAndSwitch`        | any        | no                            | `name_taken` (exists), `stale`      |
| `archiveProgram`, `restoreProgram`    | any        | no                            | `in_use`                            |
| `archiveMovement`, `restoreMovement`  | any        | no                            | —                                   |
| `changeRole`                          | owner      | exact target                  | `last_owner`                        |
| `removeMember`                        | owner      | recent                        | `last_owner`                        |
| `leaveHousehold`                      | any member | recent                        | `last_owner`                        |

Two words are added across existing writes: `step_up_required` on every protected one, and
`withdrawn` on a write that starts a withdrawn movement. `archived` is added to put on.

- **Replay.** Every write carries a UUIDv7 `clientId` with a UNIQUE column. Repeating it returns the
  first result and writes nothing, its audit row included. A replay is answered before the state
  checks, so it never turns into `settled` or `last_owner`.
- **Stale saves.** `program_blocks` gains a `revision`. Every shared edit sends the one it read, and
  a mismatch answers `stale` with nothing written. The screen keeps the draft and offers Reload or
  Save as a copy.

### Reads

| Read                                         | Holds                                                    | Bounds                                                 |
| -------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| `streakFor(profiles[])`                      | today's status, current, longest, whether provisional    | one query set for any number of athletes               |
| `streakCalendar(profile, month)`             | outcome and finality per day; moved and moved-here marks | one month                                              |
| `historyPage(profile, cursor)`               | one card per recorded workout or activity, newest first  | cursor on (day, session id); 30 a page                 |
| `lastTime(profile, items[])`                 | per item, the latest earlier training date as logged     | one query for the day page's summary; detail on demand |
| `movementHistory(profile, movement, cursor)` | every eligible set, newest date first                    | cursor; 50 a page                                      |
| `bests(profile, movement)`                   | best per comparable group, with its source and date      | one movement                                           |
| `weightSeries(profile, range)`               | each named series, separately                            | at most one year at a time                             |
| `programLibrary(filter)`                     | active and archived, and who is on each                  | household                                              |

**Order within a day** is the session's creation order, then its id. No time of day is invented.

### Checked against ADR 0010

- Every write above except the group ones is a planning or logging write a native client could send,
  over the same DAL. `changeRole`, `removeMember`, `leaveHousehold` and the export stay web-only, as
  its § 1 has household administration.
- New refusal words are additive under its § 2. Pages use its cursor paging.
- **One conflict, amended in F0:** its § 1 takes the day's zone from an `X-Time-Zone` header. Once a
  zone is stored, that header only suggests a first zone and never decides a date.
- A set that arrives late from a future offline client meets `settled` like any other. Its § 5 rule
  that due work is not dropped by a later edit holds, because the captured day still lists it.

### Tables

A sketch for the migration plans, not DDL. All are additive.

| Migration | Adds                                                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1        | `training_zones` (household, optional athlete, zone, start instant); `streak_policies` (athlete, mode, start day); the athlete's tracking start and hide-counters flag   |
| M2        | `prescriptions.optional`, `workouts.counts_toward_streak`; `program_blocks.schedule_mode` and `revision`; `program_rotation_slots`; the assignment's anchor day and slot |
| M3        | `day_commitments` and `day_commitment_rows` (the capture); `day_verdicts` (outcome, policy, rule version, revision); `day_excusals`                                      |
| M4        | `audit_events`; `protected_intents`                                                                                                                                      |
| M5        | sessions without a workout, for strength and activities; `workout_replacements`                                                                                          |
| M6        | `item_notes`; the 30-day purge's index                                                                                                                                   |
| M7        | `prescription_target_quantities`                                                                                                                                         |
| M8        | `program_blocks.archived_at` and copy provenance; `movements.archived_at`, `withdrawn_on` and `withdrawn_reason`                                                         |

- **Grain.** A capture is one row per commitment and one per required row. A target stays one per
  athlete and prescribed row, as today, and gains typed quantities. A note is one per athlete,
  session and item, in its own table: `entries.notes` sits on a single set, and un-ticking that set
  would take the note with it.
- **Every table joins** the erasure graph and the data inventory in the PR that creates it.
- A captured row's link to a prescription is `ON DELETE SET NULL` and keeps its own item key and
  name, so a purge never loses what was asked.

## Confirm it's you

Two levels, checked on the server inside the write.

- **Recent:** the session verified within 5 minutes. Covers inviting, resending and revoking,
  removing and leaving, excusals, policy and zone changes, export, and archiving or restoring an
  athlete.
- **Exact target:** the person confirms this action on this target, and verifies after asking. Covers
  role changes, erasing an athlete or the household, account deletion, and cancelling a deletion.
  Repairing a verdict is the operator's (§ Capture and settle).

The exact level works through a row in `protected_intents`: the login, session, action and target,
valid for 10 minutes and one use. The provider's own binding is not enough. Its documentation says an
id marks a verification that started, not one that finished.

**The provider does not clearly support our accounts.** The installed SDK has the functions, but its
type notes and the reference page call the check a public beta, "not recommended for production use".
The documented first factors are password, email code, phone code, passkey and enterprise sign-on.
Google is not among them, and the guide says users with none of the listed factors "cannot reverify".

So F0 probes a real Google-only test account before any shape freezes, in this order:

1. With **email code** enabled on the instance, can that account verify again by code?
2. If not, does signing out and in with Google reset the verification age the server reads?
3. If neither, the freeze stops and the question goes to the maintainer. No protected action ships
   with a check that can't be met or can be skipped.

Turning on email code changes how people may sign in, so it is the maintainer's to approve (Q5).

## Roles and membership

- **Joining** arrives before G2, in the work after the first invite. G2 checks it against this list
  and closes any gap: bound to one verified email; single use; seven days; unusable once revoked,
  declined, replaced or expired, purged or not; no athlete data before joining; accept, membership and
  audit row in one transaction; an existing member's role untouched; joining never creates a
  household.
- **The role is read inside the write's transaction,** never from the session or the form.
- **The last-owner rule** locks the household row, then counts owners.
- **Removal** ends the membership, not the login or any athlete's history. The next request by that
  person gets the existing "no household" answer. Coming back takes a new invitation.
- **Tiles are not a lock.** Anyone holding a signed-in phone acts as that adult. The owner check and
  the confirmation are the only real gates.
- Nothing here relies on one household per person outside the resolver, ties a login to a profile, or
  reads an age (`ID-1`).

## Audit

`audit_events` holds the event name and version, an operation id, the actor's login, the household,
the target's kind and opaque id, the phase, the outcome and a UTC time.

- **Events:** invitations, joining, leaving, removal and role changes; deletion asked for, cancelled
  and done; an export asked for, generated and released; verdict repair; athlete archive and restore;
  excusals; policy and zone changes; operator recovery.
- **Never in a row:** a name, an email, a note, an excusal reason, a weight, a token, a request body,
  or an old or new value. The columns are typed, and there is no free-form field to put one in.
- **The effect and its row commit together.** If the audit insert fails, so does the action.
- Logging, moves and program edits are not audited.
- Kept 90 days (provisional, D17), then purged by the scheduler. The erasure and recovery ledger keeps
  its own clock.

## Acceptance

The last column names the discovery cases a criterion covers. Expected results are written before the
build, by someone other than the builder.

### Streak (ST)

| Id   | Criterion                                                                                                                                                                                | Cases        |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| ST1  | For each of the 14 situations in § Vectors, under each policy, `judgeDay` **shall** return the outcome written there                                                                     | A07–A12, A20 |
| ST2  | **If** a commitment is open and unrelated activity was logged, **then** the day **shall** be missed, not earned                                                                          | A09          |
| ST3  | **When** every required row is done, the day **shall** earn exactly one, whatever optional rows or extras were done or skipped                                                           | A10          |
| ST4  | **When** a workout is moved, the old day **shall** be judged on what is left there and the new day **shall** owe the moved workout                                                       | A11, A13     |
| ST5  | **When** a workout first due before the tracking start is done on a tracked day, that day **shall** be able to earn, and the old day **shall** have no verdict                           | A15          |
| ST6  | **When** a program, its week or its rotation is edited, no closed day's commitments **shall** change                                                                                     | A16          |
| ST7  | **While** a move, a move home, an excusal or forgotten work could still change a day, that day **shall not** be settled; the fixture includes a workout pulled forward by six days       | A17          |
| ST8  | **When** a day is settled, forgotten work, a correction, a hide, a restore or a purge **shall not** change its verdict, and History and Progress **shall** show the change               | A18          |
| ST9  | **When** an operator repairs a verdict, both streak numbers **shall** be recalculated, and the old revision **shall** remain                                                             | A18          |
| ST10 | For any day that has not been written to since its settle date, the verdict a read computes **shall** equal the one `bringUpToDate` stores                                               | A17, A51     |
| ST11 | **If** a set for the last writable day and that day's settlement race, in either order on two real connections, **then** either the set counts or it is refused as `settled`             | A14          |
| ST12 | **If** an excusal carries free text, a sixth reason, more than 31 days or a settled day, **then** it **shall** be refused and write nothing                                              | A19          |
| ST13 | **When** an excusal is revoked, only days not yet settled **shall** change                                                                                                               | A19          |
| ST14 | A member **shall** see that a day is excused, and no response sent to a member **shall** contain the reason                                                                              | A19          |
| ST15 | **While** hide counters is on, no streak number or outcome mark **shall** appear on Today, the picker or Progress, in text or to a screen reader; move and activity facts **shall** stay | A40          |
| ST16 | Each of the six day states **shall** be distinguishable with colour removed                                                                                                              | A50          |

### Training day (TD)

| Id  | Criterion                                                                                                                               | Cases |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| TD1 | Across both clock changes, a move from −11 to +14 and the reverse, `trainingDay` **shall** never go backwards or give two days one date | A21   |
| TD2 | A date that never occurred **shall** be untracked, neither missed nor earned                                                            | A21   |
| TD3 | **When** a phone's zone changes, no stored zone, day, window or verdict **shall** change                                                | A21   |
| TD4 | **When** the zone changes, no writer **shall** accept a day it would have refused a moment before                                       | A21   |

### Programs (PG)

| Id   | Criterion                                                                                                                                                                                                              | Cases    |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| PG1  | Two athletes on one four-workout rotation, with different days and starting workouts, **shall** each follow their own order                                                                                            | A22      |
| PG2  | **When** a rotation day is skipped, moved, excused, replaced or given extras, every later slot **shall** be unchanged                                                                                                  | A22      |
| PG3  | **When** weekdays change, the next scheduled day **shall** get the next workout in order                                                                                                                               | A22      |
| PG4  | The day page, the writers' check, the preview and the capture **shall** give the same workouts and rows for every fixture day                                                                                          | A23      |
| PG5  | A moved occurrence **shall** keep the prescription of its first due day                                                                                                                                                | A23      |
| PG6  | A copy **shall** have new ids throughout, keep the optional, counting, grouping and rotation settings, and carry no log, note, assignment, move, excusal, phase or target                                              | A27      |
| PG7  | Targets **shall** be copied only when selected, only for the same athlete, and only when the measure matches                                                                                                           | A28      |
| PG8  | **If** any part of copy-and-switch fails, **then** neither the copy nor the switch **shall** exist; a replay **shall** make no second program                                                                          | A29      |
| PG9  | **If** a save carries an old revision, **then** it **shall** answer `stale`, and the screen **shall** keep the draft                                                                                                   | A30      |
| PG10 | **If** a program has a current or future assignment, or an unresolved moved workout, **then** archiving **shall** answer `in_use` and list them; a race with put on **shall** never leave an archived program assigned | A31      |
| PG11 | **When** a program is archived and restored, its history, export, bests and streaks **shall** be unchanged, and nobody **shall** be put back on it                                                                     | A32      |
| PG12 | **When** a replacement is chosen and not done, the original **shall** still be owed; **when** it is done, the original **shall** be credited once and the movements actually done **shall** get the history            | A24, A25 |

### Logging (LG)

| Id  | Criterion                                                                                                                                            | Cases |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| LG1 | With every program archived, a person **shall** be able to log strength, a practice and a second practice, today and yesterday                       | A33   |
| LG2 | A forgotten set **shall** be accepted seven training days back on a workout with a recorded set, and refused at eight, or where nothing was recorded | A34   |
| LG3 | Each logged type **shall** be correctable and deletable at any age, keeping its day, identity and prescription snapshot                              | A35   |
| LG4 | A hidden record **shall** restore on day 30 and not on day 31. A restore **shall** never replace a newer record, and answers `conflict`              | A35   |
| LG5 | **When** the purge runs twice, or fails and runs again, the result **shall** be the same, and a missed run **shall** raise an alert                  | A47   |
| LG6 | **When** a save is interrupted, the screen **shall** never show it as saved, and a retry **shall** make one record                                   | A50   |

### Last time and the note (LT)

| Id  | Criterion                                                                                                                                                     | Cases    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| LT1 | Last time **shall** show the latest earlier date with that movement, through a rename, a program change and unplanned work, with same-day sessions kept apart | A36      |
| LT2 | The value offered for reuse **shall** skip hidden, unknown, no-copy and incomparable values, and opening the sheet **shall** write nothing                    | A36      |
| LT3 | The day page **shall** make the same number of queries for one item as for twelve                                                                             | A36      |
| LT4 | The sheet **shall** link to that day's page                                                                                                                   | A36      |
| LT5 | A note **shall** be reachable from More, never required, never pre-filled from an old one, and gone from any copy of a program                                | A37      |
| LT6 | No Progress response, report, audit row or error payload **shall** contain note text                                                                          | A37, A49 |

### History and Progress (HP)

| Id  | Criterion                                                                                                                                                                  | Cases    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| HP1 | History **shall** show one card per recorded workout or activity, none for a day with no log, and none for a weigh-in                                                      | A33      |
| HP2 | A best **shall** compare only sets with the same movement, measure, unit, load basis and assistance; an unknown **shall** leave that measure out, never count as zero      | A38, A41 |
| HP3 | A best **shall** show its source and date. A tie **shall** go to the earliest. A sprint **shall** show no "fastest" without a measure that means it                        | A38      |
| HP4 | **When** a set is corrected, hidden or restored, its bests **shall** follow                                                                                                | A38      |
| HP5 | Each named weigh-in series **shall** stay separate, and a difference **shall** show only when both ends exist in one unit                                                  | A39      |
| HP6 | Every chart **shall** have a table with the same values                                                                                                                    | A50      |
| HP7 | With five years of history, History, Progress and Last time **shall** stay inside the budgets F0 records in the performance ledger, and Today **shall** load no chart code | A43      |

### Export (EX)

| Id  | Criterion                                                                                                        | Cases    |
| --- | ---------------------------------------------------------------------------------------------------------------- | -------- |
| EX1 | Every existing CSV file **shall** be byte-identical to today's golden for the same data                          | A43      |
| EX2 | The consistency report **shall** agree with the calendar on every day                                            | A43, A51 |
| EX3 | **If** the requester is removed or demoted while an export is being made, **then** nothing **shall** be released | A43      |
| EX4 | An export **shall** be released whole or not at all, within a fixed memory limit on five years of history        | A43      |
| EX5 | No cell of a new file **shall** be read as a formula by a spreadsheet                                            | A43      |

### Groups (GR)

| Id  | Criterion                                                                                                                                                                             | Cases         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| GR1 | For every new route, action and export, another group's ids **shall** give the existing 404 or refusal                                                                                | A01           |
| GR2 | A member **shall** be refused every owner action called directly, and allowed every ordinary one                                                                                      | A04           |
| GR3 | **When** two owners demote, remove or leave at once, on two real connections, at least one **shall** remain                                                                           | A05           |
| GR4 | A removed person's next request, on an open session, **shall** read and write nothing                                                                                                 | A05           |
| GR5 | **If** the confirmation is missing, older than its limit, for another target or from another session, **then** the write **shall** be refused, and writes only a sanitized diagnostic | A06           |
| GR6 | **When** a protected write commits, exactly one audit row **shall** exist; **if** the audit insert fails, **then** the effect **shall not** happen; a replay **shall** add none       | A06, A48      |
| GR7 | The join **shall** pass the list in § Roles and membership, wrong email, reuse, expiry, revoke and concurrent accept included                                                         | A02, A03, A47 |
| GR8 | A deletion **shall** be asked for and cancelled only with an exact-target confirmation, and **shall** be reported done only after the erase is verified                               | A45           |
| GR9 | **When** a backup is restored, later removals, revoked invites and erasures **shall** be applied before anyone gets access; missing evidence **shall** stop it                        | A46           |

### Catalog safety and diagnostics (CD)

| Id  | Criterion                                                                                                                                                                | Cases    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| CD1 | A withdrawn movement **shall** be missing from the picker under every name, refused on a first set with its reason shown, and still readable and correctable in the past | A42, A20 |
| CD2 | A group's archived movement **shall** be missing from new selection and still loggable where already prescribed; typing its name **shall** offer to restore it           | A42      |
| CD3 | Seeded names, ids, notes, weights and tokens **shall** appear nowhere in the real outbound error payload, its URL, breadcrumbs or stack context                          | A49      |
| CD4 | With the proof missing or failing, the browser **shall** send nothing                                                                                                    | A49      |
| CD5 | Every supported pairing of app version and schema, G1b's included, **shall** pass the same fixtures                                                                      | A41, A52 |

A44 becomes a check on the 13+ tick: a caller with no current statement cannot join or set up a group.
A26 is a design fixture only: a timer's automatic check-off must fit the same rows with no new
history. No timer is built.

### Vectors

ST1's situations, for the schedule-based and the daily policy:

| #   | Situation                                  | Schedule  | Daily     |
| --- | ------------------------------------------ | --------- | --------- |
| 1   | Every commitment done                      | earned    | earned    |
| 2   | Required work left                         | missed    | missed    |
| 3   | Recognized rest, no activity               | neutral   | missed    |
| 4   | Recognized rest, with activity             | earned    | earned    |
| 5   | On no program, with activity               | earned    | earned    |
| 6   | On no program, no activity                 | missed    | missed    |
| 7   | Everything moved away, no activity         | neutral   | missed    |
| 8   | Everything moved away, with activity       | earned    | earned    |
| 9   | One of several moved, another left undone  | missed    | missed    |
| 10  | Only non-counting workouts, none done      | missed    | missed    |
| 11  | Excused, work left undone                  | excused   | excused   |
| 12  | Excused, work done anyway                  | earned    | earned    |
| 13  | The only commitment withdrawn, no activity | neutral   | neutral   |
| 14  | Before the tracking start                  | untracked | untracked |

Also required, beyond the table: a workout with only optional rows, done and not done; one withdrawn
row among several; a withdrawn commitment beside an open one; an excused day with unrelated activity
and an open commitment (excused); two commitments moved onto one day; and a moved workout landing on
a rest day.

## Chunks and order

| Chunk                          | Delivers                                                                                                                                                    | Why it sits here                                                                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **F0** Contract                | The step-up probe; the architecture gate; ADR 0007 Amendment 7, ADR 0008 Amendment 2 and ADR 0010's zone delta; the prototype; shapes, fixtures and vectors | Everything reads it. The probe is first because a failure changes the shapes                                                            |
| **F1** Foundations             | M1 to M4; the training day in every action; `bringUpToDate` inside every writer; the audit and confirmation helpers                                         | Needs BETA1-G1 chunk 2w's move and change-days writers on `main`. The capture reads the counting and optional flags, so M2 is before M3 |
| **S1** Streak                  | The evaluator, the reads, the nightly job, excusals, policy, the number on Today and the picker, hide counters                                              | **The tracking start is set last,** once every writer in production captures. A day edited by an older writer could never be recovered  |
| **S2** History and corrections | History; forgotten work; correction of every type at any age; restore and purge; unplanned training and activities                                          | M5 first. Forgotten work needs `settled`                                                                                                |
| **S3** Progress                | Movement history, bests, weigh-ins, the calendar, the report, the export's memory limit                                                                     | The calendar and report need S1; the rest can start after F0                                                                            |
| **S4** Last time and note      | The sheet; the note                                                                                                                                         | The note waits for its privacy review and the notice                                                                                    |
| **S5** Programs                | Rotation, optional and counting controls, targets, copy, archive, copy-and-switch, replacement, movement archive and withdrawal                             | Rotation goes through the one resolver, so it follows F1                                                                                |
| **S6** Groups                  | Roles, removal, leaving, confirmation on export and athlete archive, browser error reporting                                                                | Needs the join and `DEL-1`, which ship before G2                                                                                        |
| **X** Exit                     | The challenge fixtures, the drills, the measurements, the runbook walk                                                                                      | Last                                                                                                                                    |

**The migration queue** is M1 to M8 in order, one unapplied at a time.

**In parallel after F0:** S3's movement history, bests and weigh-ins; S2's History page; S5's copy and
archive. **On one surface, one at a time:** Today (S1, then S4), programs (S5), settings (S1's
controls, then S6), each also shared with G1b under the milestone's existing rule.

**Critical path:** the probe → F0's streak shapes → M1 → M2 → M3 → `bringUpToDate` in every writer →
the evaluator and reads → Today's number → the tracking start.

### Lanes

| Lane           | Owns                                            | Reads                                                        | Done when                                            |
| -------------- | ----------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------- |
| Contract owner | Shapes, writers, reads, the engine, integration | —                                                            | Both sides of every fixture pass                     |
| A              | Migrations M1 to M8                             | The table sketch                                             | Each is applied and observed before a writer uses it |
| L              | Today                                           | `streakFor`, `lastTime`, the note                            | S1's and S4's e2e pass on the live page              |
| P              | Programs                                        | The program shapes                                           | S5's e2e passes                                      |
| O              | Settings, setup                                 | Roles, policy, zone, excusals                                | S6's e2e passes                                      |
| H              | History (new)                                   | `historyPage`                                                | HP1 on the live route                                |
| R              | Progress (new)                                  | `streakCalendar`, `movementHistory`, `bests`, `weightSeries` | HP2 to HP6 on the live route                         |

H and R each add a feature guide with their first PR. Their route files sit under
`apps/web/app/p/[profileId]/` and stay thin; the first PR of each adds them to the frontmatter above.

**Contract tests on both sides:** the screen renders the named fixture, and the producer seeds the
state it describes, runs the real code and must return exactly that fixture.

### Sizing

Counted from the gaps above, not from the earlier estimates. A plan may split or join any of these.

| Chunk     | PRs    | Of them, the contract owner's or lane A's |
| --------- | ------ | ----------------------------------------- |
| F0        | 9      | 9                                         |
| F1        | 10     | 10                                        |
| S1        | 11     | 6                                         |
| S2        | 17     | 10                                        |
| S3        | 8      | 4                                         |
| S4        | 5      | 3                                         |
| S5        | 23     | 13                                        |
| S6        | 10     | 5                                         |
| X         | 5      | 2                                         |
| **Total** | **98** | **62**                                    |

**This is more than either earlier estimate, and 62 of the 98 go through two serial queues, the
contract owner's and the migrations'.** The scope is the
approved one, and the count follows from what `main` lacks. If it is too much, these can move out
without breaking a guarantee, and moving one is the maintainer's decision: typed targets (3 PRs),
copy-and-switch (1), whole-workout replacement (3), the group's movement archive (2).

## The gate before the freeze

F0 does not freeze a shape until each scenario below has been walked against the latest approved
`BLOCK-1`, `TIMER-1` and `SWAP-1`, and classified as compatible, a small change now, an additive
migration later, or a conflict for the maintainer. No column is added for a future need alone.

| Later work | Walked scenario                                   | Kept open here                                                                                               |
| ---------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `BLOCK-1`  | A workout moved from week 3 to week 4 of a block  | First due day kept; one resolver that can take a week as input; archive's rule is a policy, not a constraint |
| `TIMER-1`  | A timer checks off sets, then is abandoned        | Confirmed sets are the only history; no "finished" flag on a workout                                         |
| `SWAP-1`   | One exercise is swapped inside a replaced workout | The original, the replacement and what was done are three separate facts                                     |
| `ID-1`     | An athlete moves to another household             | No key or index on (household, athlete); the actor is a login, never a profile                               |
| `HIST-1`   | A past week's full layout is asked for            | Captured commitments and prescription snapshots only; nothing is reconstructed                               |
| Insight v1 | Two athletes' work is compared                    | Comparable groups are data, not screen logic                                                                 |

## Scope register

Every row the milestone says nothing places, and the by-hand steps gate 2 owns. "Verify" means the
slice's plan opens the code and tests first, since a tracker entry isn't proof.

| Row                             | Disposition                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------- |
| `PICK-1` PR 4                   | S5, verify what the G1 mounts left. No second picker                                   |
| `GAP-3` PR 4b                   | G1b, with its typed weights. Nothing is retired in G2                                  |
| `SCHED-1` 1b, 1d, 1e            | S5. Dated weekdays are G1's; rotation is here                                          |
| `ASSIGN-READ`                   | S5's library read; verify                                                              |
| `V1-22` A4-3c, A4-4             | S5; A4-4 waits for archive                                                             |
| `V1-22` chunk 3's verdict       | S1. No verdict is backfilled                                                           |
| `PROGS-1`                       | The list is on `main`. S5 adds archived, copy and who is on each                       |
| `PROGS-2`                       | Later: duration, muscle and equipment summaries                                        |
| `TGT-1`                         | S5. Its plan is revised first                                                          |
| Changing a superset mid-workout | Later, with `TIMER-1`, `BLOCK-1` and `SWAP-1`                                          |
| `ITEM-1`, `ACT-1`               | Tracking types are on `main`. Activities are S2's                                      |
| `V1-16`                         | S3. Wider charts are Insight v1's                                                      |
| `CAT-4`, `CAT-5`                | Not in G2: both rows say "wanted before the pilot". S5 builds only the withdrawn state |
| `PROF-1` rename and archive     | On `main`. S6 adds the confirmation and audit row to archive                           |
| `V1-24` corrections             | S2 finishes every type at any age                                                      |
| Browser error reporting         | S6 (D18)                                                                               |
| `DEL-1`, the join               | Before G2. S6 closes gaps only                                                         |
| `FEED-0`                        | S2, as History                                                                         |
| `HIST-1`                        | Deferred                                                                               |
| `MANUAL-1` A4, A5, A7           | S6. The removal correction and its runbook section retire with it                      |
| `MANUAL-1` D3                   | Archive in S5. Erasing a program on request stays the operator's                       |
| Two more reviewed starters      | Not in G2 unless the maintainer adds them                                              |
| `SET-1` (kg and lb)             | Not in G2: no need shown                                                               |
| Moves in the export             | In the consistency report only                                                         |

**From the by-hand program build on `main`:** rotation is S5's. Ranges for sets and reps exist as
stored quantities; S5 verifies the editor. A 30-character cut of workout names, a workout-level note,
a per-workout tracking type and swapping a movement in place stay unplaced, for the maintainer.

## Privacy

Each line is an obligation of the PR that starts the storage.

| New data               | Who sees it                        | Kept                                        | Erased with                               |
| ---------------------- | ---------------------------------- | ------------------------------------------- | ----------------------------------------- |
| Commitments, verdicts  | The group                          | While the athlete exists                    | The athlete                               |
| Excusal and its reason | The group; the reason, owners only | While the athlete exists                    | The athlete                               |
| Item note              | The group, siblings included       | As the record it is on; 30 days once hidden | The athlete                               |
| Zone                   | The group                          | While the household exists                  | The household                             |
| Audit rows             | The operator                       | 90 days                                     | The household, or the login's own erasure |
| Confirmation intents   | Nobody                             | 24 hours                                    | The household                             |
| Browser error reports  | The operator, at the processor     | The processor's 30 days                     | —                                         |

- **The note's field never asks about health.** Its help text says who can read it. The notice, the
  inventory and a privacy review come before it is switched on.
- **An excusal reason can suggest something about a person's family.** It is kept out of member
  responses, reports and diagnostics.
- Hiding, archiving, erasing, and deleting a household stay four different things with four clocks.
- An erasure never waits for a restore window, and leaves no verdict or audit id behind.

## The 52 guarantees

Grouped by what proves them. Every id appears once.

| Guarantees                 | Proof                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------- |
| FC-01, FC-03, FC-11, FC-19 | PG1 to PG3                                                                                              |
| FC-02, FC-06               | ST6, PG9, PG11                                                                                          |
| FC-04, FC-12               | PG4: one resolver, tested for parity                                                                    |
| FC-05, FC-13               | ST4, ST5, PG5, and K14's existing vectors                                                               |
| FC-07                      | PG10, PG11; the `BLOCK-1` walk                                                                          |
| FC-08                      | PG6, PG7                                                                                                |
| FC-09, FC-27               | The `ID-1` walk; the scope test on `getHouseholdScope()`                                                |
| FC-10, FC-15, FC-20        | The gate before the freeze; A26's design fixture                                                        |
| FC-14                      | LG1                                                                                                     |
| FC-16, FC-17, FC-18        | PG12, ST2, ST3, EX2                                                                                     |
| FC-21, FC-22               | GR7, GR2                                                                                                |
| FC-23                      | The 13+ statement's version test, extended to the join                                                  |
| FC-24                      | GR9                                                                                                     |
| FC-25                      | § Privacy's clocks; LG4, LG5                                                                            |
| FC-26, FC-28               | GR1, GR8, EX3, CD3; the privacy lens on each slice                                                      |
| FC-29, FC-46               | § Chunks and order: no edge from G1b                                                                    |
| FC-30, FC-47               | The `lane-` lists, checked by `pnpm guides:check`                                                       |
| FC-31, FC-33               | HP2, CD5                                                                                                |
| FC-32, FC-34               | CD5; nothing is retired in G2                                                                           |
| FC-35                      | § Scope register                                                                                        |
| FC-36                      | Each migration's plan: export, erasure, inventory and restore                                           |
| FC-37, FC-38               | F0's vectors, written and approved by someone other than the builder                                    |
| FC-39, FC-52               | X's evidence list: each criterion, its test and its result                                              |
| FC-40                      | A51 end to end: a trip with a move, a replacement, a log, the verdict, History, Progress and the report |
| FC-41                      | CD3, CD4                                                                                                |
| FC-42                      | LG5, GR9; an alert on a missed nightly run                                                              |
| FC-43                      | HP7, measured by the ledger's protocol                                                                  |
| FC-44                      | § Launch                                                                                                |
| FC-45                      | A slice closes only when its e2e passes on the live screen                                              |
| FC-48                      | § Sizing                                                                                                |
| FC-49                      | § What this replaces; § Readings to confirm                                                             |
| FC-50                      | Every read and write above is a DAL function that takes the day                                         |
| FC-51                      | D20; no write accepts a value without a person's confirmation                                           |

## Assumptions

| #   | Assumption                                                                          | Checked by                        | If false                                       |
| --- | ----------------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------- |
| 1   | A Google-only account can confirm again by emailed code                             | The first F0 probe                | § Confirm it's you, steps 2 and 3              |
| 2   | Chunk 2w lands the move and change-days writers with the lock Amendment 6 describes | F1's plan, on `main`              | F1 waits. The streak cannot start without them |
| 3   | Locking every athlete on a program for an edit is quick at this size                | A timed test with 10 athletes     | Capture runs per athlete, with the edit last   |
| 4   | Catching up a year for one athlete fits one transaction                             | S1's plan, timed on real Postgres | Work in batches, oldest first                  |
| 5   | The scheduler from `PURGE-1` PR 1 is there before S1                                | `main`                            | S1 builds the first scheduled run              |
| 6   | A chart library fits the Progress route's bundle budget                             | S3's plan, measured               | Plain SVG                                      |
| 7   | No supported client older than the tracking start is still writing                  | The deploy record on the day      | The start moves later                          |

## Out of scope

Milestone badges and a gallery; an audit screen; rest-day planning; a timer; exercise-level swaps;
sharing outside a group; import; coach, guardian or youth logins; ages or birthdays; estimated
maxes, targets or advice; new inputs such as effort or duration; retiring any old field; the
automatic day-7 erase; deletion for inactivity.

## Risks

| Risk                                                                 | Met by                                                                |
| -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| A program edit rewrites what a past day asked for                    | ST6; capture inside the edit's transaction                            |
| A day settles while something could still change it                  | ST7, ST11; the formula reads the windows                              |
| The page and the stored verdict disagree                             | ST10; one evaluator                                                   |
| A zone change duplicates or loses a day                              | TD1 to TD4                                                            |
| A protected action ships with a check nobody can pass, or anyone can | The F0 probe; GR5                                                     |
| A removed person keeps access                                        | GR4                                                                   |
| Personal data leaves in an error report                              | CD3, CD4                                                              |
| The contract owner's queue holds everyone up                         | Lanes H and R start from fixtures; § Sizing names what could move out |
| Loads                                                                | D20; a copied value is always one a person confirmed                  |

## Launch and rollback

- **First:** the maintainer's group, for a week. **Then** the invited family. **Then** new groups, one
  at a time, after an explicit go.
- **Turned on by** the tracking start, set per household. Before it, a streak shows nothing.
- **Watched in the first week:** the nightly job, any difference between a read and a stored verdict,
  refused confirmations, and error reports. **One** wrong verdict, one cross-group read or one personal
  value in a report stops the rollout.
- **To widen:** every criterion above has evidence; the recovery, removal, erasure and correction
  runbooks have been walked; the notice, inventory and processors are approved; the invited family's
  feedback has been read.
- **Rolling back:** hide the number and clear the tracking start. The migrations only add, so an older
  version keeps working. An older version also does not capture, so tracking must restart from a later
  day.
- **Can't be rolled back:** what people wrote, records already purged, exports already downloaded, and
  a streak people have seen.

## Context read

The G1 spec and its ten deltas; the Beta 1 milestone; ADRs 0001, 0005, 0007, 0008, 0009 and 0010;
`MANUAL-1`; the feature guides for the day page, day writers, write path, delete and restore, erasure,
programs, movement catalog and picker; the backlog rows named above; the schema, writers, reads and
actions behind § What `main` has today; and the sign-in provider's public documentation on
reverification, read on 2026-12-23.

## Review-response log

_Filled by the panel._
