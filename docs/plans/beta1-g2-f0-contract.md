# Beta 1, gate 2, F0: the contract and the prototype

> **Status: draft, for the panel and the contract owner's read.** Spec:
> [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md), with its
> [Delta 1](../specs/beta-1-g2-three-to-five-groups.md#delta-1-2026-12-23-details-settled-before-the-freeze),
> which this plan adds. One plan for eleven PRs. No code ships with it.

## Goal

Every G2 slice reads the same shapes, rules and pictures. F0 writes them down once, so that the slices
after it can run beside each other: three decision records, the write and read shapes with a named example
of each, the 28 expected streak results, two guards that read both specs, and a prototype the maintainer
says yes to before anything in G2 is built. Nothing a person using the app sees changes in F0.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gf0`.
- **Comes after:** the approved spec. **Next:** S1, a streak number on Today, which needs PRs 1 to 5 and 7 here,
  chunk 2w's move and change-days writers, and the maintainer's yes to the one G2 prototype.
- _Roadmap alignment (2026-12-23): advances `MOT-1`; walks `BLOCK-1`, `TIMER-1`, `SWAP-1`, `ID-1` and
  `HIST-1` below; gates every G2 slice. No roadmap item moves. Checked against the public rows; this session
  did not open the private roadmap._

## Acceptance

1. Each action and read in the spec's § Writes and § Reads, as Delta 1 corrects them, has a zod schema, a
   registered example and at least one named fixture. A read with an owner's and a member's form has two.
2. The 28 vectors are JSON, each with both policies, and were approved by someone who builds none of
   `judgeDay`.
3. ADR 0007 Amendment 7 and ADR 0008 Amendment 3 are signed by the maintainer. ADR 0010 has its Delta.
4. Both lane guards read both specs, and each fails on a planted crossing between them.
5. The maintainer has clicked through the one prototype and said yes to it before PR 4, and its screens pass AX1.
6. The gate below has no row left as a conflict.

## What `main` has today

Read at `a76e8b995`. Only what a PR below would otherwise get wrong.

- **No refusal carries data.** Every refusal arm is `{ ok: false, reason }`. Program results are a type
  with no schema (`ProgramResult`, `packages/shared/src/program/actions.ts`).
- **The registry has a hole.** `read-shapes.test.ts` proves only the modules in its own hand-kept list,
  and checks only that `./program/*` subpaths are on it. `hide.ts`, `practice-shapes.ts` and
  `clear-day-shapes.ts` export contract schemas that no proof sees. A new `streak/` folder would join them
  silently. All three are also in the root barrel, which the same file bars registered inputs and results from.
- **A new word in an existing refusal list is a compile break** in the day page (`use-row.ts`), its test and
  the ✓'s writer (`log-row.ts`): each must say what the word means there.
- **`hideEntriesSchema` and `restoreHiddenSchema` have no consumer.** Widening them breaks nobody. Their word
  list has: `hide.ts` says not to add `expired` before the purge exists.
- **The two dated-schedule docblocks in `schema.ts` are still true:** they say no writer stores those columns
  yet, and none does. They become false when chunk 2w's writers land.
- **`lane-imports.test.ts` fails on a lane that holds no code,** and lanes H and R hold none yet.
- **No golden vector exists** anywhere in the tree.
- **`household_members.public_id` exists,** so a membership can be named without a login.
- **A group's programs have no cap,** and nothing can delete one.
- **`saveWorkout` moves `workouts.updated_at` on every save,** so a version can be read from it.

## The gate before the freeze

Walked against [plan.md](../plan.md) at `a76e8b995`. None of `BLOCK-1`, `TIMER-1` and `SWAP-1` has an approved
spec. **No row is a conflict, and none needs a column now.** PR 1 runs
`git diff a76e8b995 origin/main -- docs/plan.md` and walks again any of these rows that changed.

| Later work | Walked                                                                                                                                                                                                                             | Class                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BLOCK-1`  | A workout moves from week 3 to week 4. The move keeps its first due day, and week 3's set count is in the capture if week 3 has ended. Odd and even weeks follow the calendar, where a rotation counts scheduled days              | **Additive later:** a third `mode` and a week on the program's rows. `mode` is text with a CHECK, never a two-way flag                                                                                                                                                                                                                             |
| `TIMER-1`  | A timer confirms four sets and is abandoned. Four sets are recorded, and the row is not done                                                                                                                                       | **Compatible.** The timer calls the ordinary ✓. Where its format is stored is its own question                                                                                                                                                                                                                                                     |
| `SWAP-1`   | Inside a replaced workout, one exercise is swapped. The original, the replacement and what was done stay apart. The swap needs "which row this stood in for", and a required row must be able to count as done by another movement | **Additive later:** one nullable reference on the entry, and one more branch of "done". A reason such as an injury is health data and its own review                                                                                                                                                                                               |
| `ID-1`     | An athlete moves to another household. Captures, verdicts, excusals and an athlete's zone follow the athlete. Audit rows hold both ids, and neither is part of a key. An athlete with no zone of their own loses the old group's   | **Small change now:** the role check goes in the scope module, built in S1 (Delta 1, item 23). What the new household may read of excusal reasons, captured names, item notes and who deleted a record is `ID-1`'s to decide, and the log below answers its six items. The move writes the old zone as the athlete's own, which `ID-1` can do then |
| `HIST-1`   | A past week's full layout is asked for. Captures hold every row of each day from the day the zone was confirmed; earlier weeks have assignment dates and logged sets only                                                          | **Compatible,** with a limit that no G2 column removes                                                                                                                                                                                                                                                                                             |
| Insight v1 | Two athletes' work is compared. `bests` returns its group (movement, measure, unit, basis, assistance) as data                                                                                                                     | **Compatible.** It has no backlog row, so it was walked against the spec's line only                                                                                                                                                                                                                                                               |

## The PRs

| #   | PR                                              | Holds                                                                                                                                                        | Waits for                                           | Lines |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- | ----- |
| 1   | ADR 0007 Amendment 7, and a pointer in ADR 0005 | Rotation by scheduled days; capture and settle; the two new branches of due; the locks; the header that calls Amendment 6 unsigned; ADR 0005 § 7's dead link | The maintainer's signature                          | ~250  |
| 2   | Prototype: Today, the picker, the zone question | `docs/prototypes/beta-1/g2/`                                                                                                                                 | UX panel, then the maintainer's yes                 | ~900  |
| 3   | Lane guards read both specs                     | `check-feature-guides.mjs`, its self-test, `lane-imports.test.ts`                                                                                            | The maintainer (a verifier path)                    | ~150  |
| 4   | Shapes: the streak and the training day         | The registry's hole closed first; § Shape group 1                                                                                                            | 1, 11; the privacy lens                             | ~450  |
| 5   | The 28 vectors                                  | JSON, and the test that holds its form                                                                                                                       | 4; an approver who is not a builder                 | ~350  |
| 6   | ADR 0008 Amendment 3                            | Corrections and deletes at any age; restore for 30 days, then purge; who deleted it                                                                          | The maintainer's signature; the privacy lens        | ~120  |
| 7   | ADR 0010 Delta, and `RETIRE-1`'s plan amended   | § ADR 0010; Restore brings back the program only                                                                                                             | 1                                                   | ~150  |
| 8   | Shapes: History, Last time and Progress         | § Shape group 2                                                                                                                                              | 4, 6; the privacy lens                              | ~400  |
| 9   | Shapes: programs                                | § Shape group 3                                                                                                                                              | 4, 7; G1b's R19 (a) and R20 (a) on `main`           | ~450  |
| 10  | Shapes: groups, audit and export                | § Shape group 4                                                                                                                                              | 4, 7; the privacy lens                              | ~350  |
| 11  | Prototype: later slices, then all in one        | One section per slice, S2 to S7; then one clickable page that joins them with PR 2's                                                                         | 2; UX panel; a yes per slice, then one to the whole | ~1500 |

**Order, and why.** **The prototype comes before anything is built:** the maintainer's yes to the whole of it (PRs 2 and 11) comes before
PR 4, and so before every shape PR, the vectors and S1 _(maintainer, 2026-12-24)_. The decision records and the lane guards don't wait for it.
Of the rest, 1 to 5 and 7 come first because S1 needs exactly those: 7 settles where the day's zone comes
from, which S1's training day builds on. 1, 2 and 3 share no file and can
run together. 8, 9 and 10 each edit the registry and the fixture index, so they land one at a time, and
the contract owner orders them with G1b's own shape PRs. **6 and 8 to 10 do not hold S1.** 11 may land in parts,
but S1 waits for the yes to the whole.

**The spec's twelfth PR is not needed.** Its stale text is fixed where the file is already open: ADR 0007's
header and ADR 0005's link in PR 1. The two `schema.ts` docblocks are true today, so each is changed by the
chunk 2w PR that makes it false.

### PR 1: what Amendment 7 records

The spec's § What this replaces lists the positions. The amendment says each as a rule, and settles twelve cases, which S6 turns into tests:

| Case                                                                                                                | Answer                                                                   |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| A replacement from a program the athlete is not on                                                                  | Accepted. Due for that athlete on that day only                          |
| Its workout is removed from its program with no set logged, and the day is not captured yet                         | The original is owed again                                               |
| The same, once the day is captured                                                                                  | The captured replacement stands                                          |
| Its program is archived                                                                                             | It stands                                                                |
| A move puts workout W on a day where W already stands in for another                                                | `already_on_day`                                                         |
| A program edit or a change of days makes W due on a day where W already stands in                                   | The day lists W once; its sets count for both                            |
| A rotation holds W twice, and Wednesday's W is moved to Friday, whose own slot is W                                 | `already_on_day`                                                         |
| ✓ on the original's own row while a replacement counts                                                              | `program_changed`; cancel the replacement first                          |
| Its workout is removed from its program with a set already logged                                                   | The set and the replacement stand, and its other rows take no more ✓     |
| A workout is moved past what becomes the last day, by Take off or by archiving, even if put on again on a later day | It is owed nowhere, and the old day stays neutral                        |
| The same, and the athlete is put on again the same day                                                              | The assignment is reopened, and the moved workout is owed on its new day |
| The same, but the start was dated today, so Take off removed it                                                     | A new assignment; the workout is due on its home day                     |

It also states the household zone change's locks (Delta 1, item 17) and that `settled` belongs to
excusals only.

### PR 3: the guards

- **`check-feature-guides.mjs`** compares lanes across the two gate specs as well as inside each. Lanes L, P
  and O stay declared in the G1 spec only. The pair is named in one const: other documents' lanes
  (`cat-3-movement-library.md`) do not run beside these and stay apart.
- **`lane-imports.test.ts`** reads both specs and expects five lanes. An empty lane is allowed only by
  name (H and R), and the list is checked both ways: a named lane that has gained code fails until its name
  is removed, so the exemption cannot outlive its reason. This file is not on the verifier list, so the
  maintainer's wait is for the other two.

### PRs 4, 8, 9 and 10: the shape groups

**First, in PR 4, the registry's hole.** The test walks `packages/shared/src`, and any module that exports a
zod schema must be in `CONTRACT_MODULES` or in a named list with a reason each (about twenty at the start:
catalogs, enums, text). `hide.ts`, `practice-shapes.ts` and `clear-day-shapes.ts` are registered in the same
PR, and their names join the frozen list of what the root barrel already ships, as FAM-1's did. **Every new module gets its
own package subpath and stays out of the barrel.** If that takes PR 4 past about
500 lines, it becomes a PR of its own, before it. _(2026-12-29: it did, so it is its own PR.)_

**No existing word list changes in F0** (Delta 1, item 25). `not_started`, `withdrawn`, `expired`, `replaced` and
`archived` appear only in new actions' own results; each joins an existing list in the slice whose writer
answers it, with the edits to `use-row.ts` and `log-row.ts` that needs.

**One helper for results.** `resultOf(success, words, carries)` builds a result schema from its success, its
refusal words and what each word carries, so the five data-carrying words are written one way. It starts
in PR 4 with `settled` and `overlaps`.

| Group | Module (`packages/shared/src/`)                          | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | `streak/shapes.ts`, `streak/facts.ts`                    | `DayFacts`, outcome, finality and the ten `because` words, one per line of the verdict table; `streakFor`, `streakCalendar`, `streakSettings`; `setTrainingZone`, `setStreakPolicy`, `setHideCounters`; the three excusal writes and `excusalsOf`; `not_owner`, `confirm_again`, the list of owner actions and the list that needs a recent sign-in; `dayFinal` on the row, extra, practice and clear-day results                                                                                                                          |
| 2     | `history-shapes.ts`, `progress-shapes.ts`                | `historyPage`, `lastTime`, `movementHistory`, `bests`, `weightSeries`, `deletedRecords`; `addForgottenSets`, `logUnplannedSet`, `logActivity`, `amendUnplannedSet`, `amendActivity`; the day read's keys for these (Delta 1, item 14); the item note; hide and restore widened                                                                                                                                                                                                                                                             |
| 3     | `program/library-writes.ts`, `program/library-shapes.ts` | `programLibrary`; copy, copy-and-switch, archive and restore; rotation, its slots and the starting slot; switching to turns and back, its preview, the day it starts for each athlete and what it refuses; `editVersion` and `saveClientId`; counting and optional; targets; replacement; movement archive and withdrawal; the day read's replaced, optional and withdrawn marks; `cancelReplacement`. **Put on and an athlete's restore, with `check_weights`, are already on `main` by then** (G1b's R20 (a)), and are not defined again |
| 4     | `group-shapes.ts`                                        | `GROUP_REFUSALS`, with `last_owner`; roles, removal and leaving; `groupPeople`; `confirm_again` on athlete archive and restore, added to R20 (a)'s restore answer, which is the page's `ActionState` and not a result union; audit event names and their typed columns; asking for an export                                                                                                                                                                                                                                               |

- **PRs 4, 8 and 9 each settle what a late repeat answers,** for their own writes, before the shapes freeze: the same
  call arriving again after something else changed what it wrote. PR 8's cases include a note's first save, repeated after
  someone removed that note. PR 4 also corrects the refusals table in
  `program-contract.md` and the docblock on `TRANSPORT_REFUSALS`.
- **F0 ships shapes, not rules.** `judgeDay`, `settlesOn` and `trainingDay` are S1's; the rotation and
  replacement branches of `dueness.ts`, with the facts they read, are S6's. A type field that no function
  reads would look built, so none is added.
- **Private values have one place.** Four of them: an excusal's reason, whose key is `excusalReason` and
  nothing else; a login id, which has no key anywhere; an invited adult's address; and who deleted a record. A
  test walks every registered schema, results and pieces included, and holds which may name each. It also holds that
  no read but the known holders of a move has a property typed as those five reasons under any name. A second
  test reads every fixture's **values** for anything shaped like the sign-in provider's ids. A name walk proves the
  name only: ST14's and LG7's database proofs hold the value. The audit's columns are a list of names, never a
  schema. `revision` and `confirmed` stay banned.
- **Fixtures are invented, all of them,** and the PR says so: people from the existing fixture world, addresses at
  `example.com`, no real weigh-in or load series.
- **What a viewer may do** is one flag per action on each read. Where an owner sees more, the two forms are two
  schemas and two fixtures: the member's has no key for it, not an optional one. The caller's own membership id sits beside the list of adults, so no
  row in the member's form has an id.
- **Fakes come with the screen that needs them,** in its slice.
- **`not_owner` has one home.** On `main` it is a literal in `apps/web/lib/dal/profiles.ts`; PR 4 makes that file import
  the shared word.
- **`dayFinal` is `true` or absent,** as `endsToday` is, so today's fixtures do not change and no digest is
  re-recorded.

### PR 5: the vectors

`packages/shared/src/streak/vectors.json`: per row its number, the situation, the facts, and for each policy
the outcome, the `because` word, and `soFar` when pending. Its test parses every row with `DayFacts`, pins
the count at 28, and checks that every `because` word is reached at least once. It runs no evaluator.

**Who approves:** the session that builds `judgeDay` neither writes nor approves them. The contract owner
reads each row against the spec's two tables and records it on the PR. S1's evaluator then has to match, and
a change to a row after that is a spec change.

### PRs 2 and 11: the prototype

One static page per slice under `docs/prototypes/beta-1/g2/`, with no build step, styled from
`docs/design.md`'s tokens. S1's page is first and holds:

- Today and a picker tile with a streak of several days, of none, while yesterday is still open, before
  the zone is confirmed, and with counters hidden;
- the zone question at setup and on Home, with "Not now" and another zone picked, and what a Member
  sees meanwhile.

**Each slice's page goes through the UX panel** (three lenses: a new flow), then to the maintainer. PR 11
also has to settle, in its own slice's section, what is filed against the spec: words for a streak that
changed because an activity was deleted, or because tracking had not started; a chart line at 3:1 on
light; date fields at 320px with large text; and the two day-page lines that corrections at any age make
untrue. The new pages pass axe and the 360px and 320px checks of AX1 in a local Playwright run, its
output in the PR.

### ADR 0010

PR 7's Delta follows the spec's § Checked against ADR 0010, with four changes from Delta 1: a late set
answers `closed_day`, not `settled`; the item note is online only; a refusal's data travels as extension
members beside `reason` in the error body, and **only `reason` may ever be logged or reported**; and `not_owner` is
the web's word for § 6's `forbidden`, with `confirm_again` beside it.

## Test plan

| Claim                                                                          | Held by                                                                                 | Must go red when                                                                                                       |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Every contract schema is registered                                            | `read-shapes.test.ts`, walking the folder                                               | a module with a schema is added and not listed                                                                         |
| Each named word carries exactly its data                                       | A parse test per action: with, without, and on the wrong word                           | `settled` parses with no `firstAllowedDay`, or a word without data keeps an extra key in the parsed output             |
| The kept-weights list is required on the four                                  | One parse test over the four schemas                                                    | any of them parses without it                                                                                          |
| An old page still saves                                                        | `saveWorkoutSchema` parses today's fixture unchanged                                    | `editVersion` becomes required                                                                                         |
| A new workout can be saved                                                     | The save schema with a `null` id and a `null` version; then a `null` version with an id | the first is refused, or the second is accepted                                                                        |
| No read but `excusalsOf` can hold an excusal's reason                          | The property walk, by name and by the five values                                       | `excusalReason`, or `reason` with those values, is added to the calendar                                               |
| A member's form has no invited address and no deleter                          | The same walk, over both forms                                                          | either key is added to a member's form                                                                                 |
| Every owner action can refuse a member, and every confirmed one an old sign-in | One test over both lists, with leaving a group on the second                            | an action on either list has no such word, or no registered result (`leaveHousehold` joins the second in PR 10)        |
| No fixture holds a login id                                                    | The value scan                                                                          | a string shaped like one is planted                                                                                    |
| No read or result returns a save's id                                          | The same walk, for `saveClientId` and `sessionClientId`                                 | either is added to `stale`'s draft                                                                                     |
| Every fixture parses, and older ones are unchanged                             | `fixtures.test.ts`, `fixtures.snapshot.test.ts`                                         | a digest moves                                                                                                         |
| The vectors are whole                                                          | The form test: 28, both policies, every `because`                                       | a row or a policy is dropped                                                                                           |
| The guards read both specs                                                     | `check-feature-guides.test.sh`; `lane-imports.test.ts`'s controls                       | a path in lane L is planted in lane H; the lane count is not five; an empty lane is not named, or a named one has code |

Two connections, `db:verify` and end-to-end tests are owed by the slices: F0 has no writer, table or
route.

## Risks and rollback

- **A shape turns out wrong once a writer meets it.** Likely: G1's contract needed ten Deltas. An
  optional key is additive, and a wrong one is a Delta to the spec with the contract owner's read. S1 uses
  group 1 within days, so its faults show first.
- **F0 grows past eleven.** G1's grew from 11 to 16. The stop: at the fourteenth PR, the desk decides what
  leaves F0. Groups 2 to 4 can each move into the slice that needs them.
- **Shapes sit unused for weeks.** S6 may start long after PR 9. That is the cost of slices that can run
  side by side. PR 9 comes late in the order for that reason.
- **G1b's weights shapes slip.** Only PR 9 waits for them.
- **Rollback:** revert the PR. Nothing here is deployed behaviour, stored data or a public endpoint.

## Out of scope

Any writer, migration, route or live screen. `judgeDay` itself. Moving `localDayIso` (S1, with
`trainingDay`). The privacy notice and the data inventory: each slice that starts storing something changes
them first. `docs/privacy/` has its own owner.

## Open questions

Answered _(maintainer, 2026-12-23)_ and folded into the spec: a role change or an owner's removal needs a
Google sign-in within 10 minutes and a step showing who and what, with the group told for 14 days (D21); and
a group has at most 100 programs, archived ones included (D30).

1. **How does an Admin tell two adults apart?** Answered _(maintainer, 2026-12-23)_: the step that removes an adult or
   changes their role shows the address they sign in with, to Admins only, never stored. The spec's Delta 1, item 22, has the
   rule and GR13 the test. S7 builds it and adds the address to the walk of private values; no shape in F0 changes.

## Review-response log

**Round 1, 2026-12-23, on `74f2d1509`:** the plan and the spec's Delta 1. Three lenses. Item numbers are Delta 1's
as they now stand.

| Raised by                                        | Finding                                                                                                                                                                                                                                        | Verdict and answer                                                                                                    |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Privacy (**BLOCKING**), correctness              | The test for the excusal's reason could not fail: `reason` is a move's key too, with the same values                                                                                                                                           | **Holds.** `excusalReason` (21); the walk covers every schema and the five values; the database proofs hold the value |
| Security (**BLOCKING**, for the question's text) | The plan understated what the simpler confirmation gives up                                                                                                                                                                                    | **Holds.** Restated in the question the maintainer answered, and in the spec's § Confirm it's you and risks           |
| Security                                         | A typed name had nothing to be compared with                                                                                                                                                                                                   | **Holds.** Dropped: the step is a screen, not a field                                                                 |
| Security                                         | Dropping the confirmation row would drop the export's single use                                                                                                                                                                               | **Holds.** `export_requests` (19)                                                                                     |
| Security                                         | The in-transaction role read had no predicate, type or slice                                                                                                                                                                                   | **Holds.** 23                                                                                                         |
| Security                                         | PR 4's owner actions had no word for an old sign-in                                                                                                                                                                                            | **Holds.** 24, and `confirm_again` replaces `step_up_required`                                                        |
| Security, correctness                            | The cap left the existing ways to make a program out                                                                                                                                                                                           | **Holds.** Every way is counted (D30)                                                                                 |
| Security                                         | The order of checks had no step for a target in another group                                                                                                                                                                                  | **Holds.** Added in the spec's § Writes                                                                               |
| Security, correctness                            | A save without a version or a kept-weights list stayed unchecked for good, and the old deploy never raised the version                                                                                                                         | **Holds.** 5: the version comes from `updated_at`, and both become required in S6                                     |
| Privacy                                          | The invited address and the deleter had no "one place"; `groupPeople` had no audience                                                                                                                                                          | **Holds.** 20, and two schemas where an owner sees more                                                               |
| Privacy                                          | An adult row would need a name the app does not hold                                                                                                                                                                                           | **Holds.** 22, and open question 1                                                                                    |
| Privacy                                          | What the confirmation row keeps was not said                                                                                                                                                                                                   | **Holds, and mostly gone** with the row. 19 covers what is left                                                       |
| Privacy                                          | `ID-1`'s reach was not answered                                                                                                                                                                                                                | **Holds.** The gate table, and the six answers below                                                                  |
| Privacy                                          | Only one of the data-carrying words was barred from logs                                                                                                                                                                                       | **Holds.** 1, and PR 7                                                                                                |
| Privacy                                          | No rule for what a fixture may hold                                                                                                                                                                                                            | **Holds.** § The shape groups                                                                                         |
| Correctness                                      | One `firstAllowedDay` does not describe settled days with an open one between them; two actions' use of `settled` was undefined                                                                                                                | **Holds.** 1 and 2                                                                                                    |
| Correctness                                      | `cancelReplacement` had no day limit, so it could reach a settled day                                                                                                                                                                          | **Holds.** 2, and `replaced` in 4                                                                                     |
| Correctness                                      | A removed replacement on a captured day had two answers                                                                                                                                                                                        | **Holds.** 15                                                                                                         |
| Correctness                                      | A second phone could not continue an unplanned session; forgotten sets shared one id                                                                                                                                                           | **Holds.** 10                                                                                                         |
| Correctness                                      | Blank minutes would delete an untimed walk                                                                                                                                                                                                     | **Holds.** 11                                                                                                         |
| Correctness                                      | The day read and several corrections had no shape group                                                                                                                                                                                        | **Holds.** 13, 14 and the table                                                                                       |
| Correctness                                      | PR 4 would fail the barrel proof, and new words would break the day page                                                                                                                                                                       | **Holds.** 25, and § PRs 4, 8, 9 and 10                                                                               |
| Correctness                                      | Three verdict questions had no vector or case                                                                                                                                                                                                  | **Holds.** Vectors 27 and 28; the original's rows take no ✓ while replaced (15); taking off ends a move (27)          |
| Correctness, outside the diff                    | ST7 and LG2 could not both pass for a workout pulled forward                                                                                                                                                                                   | **Holds.** 2                                                                                                          |
| Security, privacy, correctness                   | Smaller points: leaving names a membership; the program keeps its copied-from id; `stale` on a copy; where last-save ids live; two policy changes in a day; numbers left out while hidden; the privacy lens on PRs 4, 8 and 10; PR 7 before S1 | **Fixed**, each in its item                                                                                           |
| Security                                         | Revoked excusals have no cap                                                                                                                                                                                                                   | **Declined.** Only an owner makes them, and they go with the athlete (§ Limits)                                       |
| Correctness                                      | A permanent fault that answers `retry` invites a loop                                                                                                                                                                                          | **Declined.** It is the spec's rule for every old day, it is reported, and nothing is written                         |

**Re-check, 2026-12-23, on `d8b0c678f`.** The same three lenses read the fixes only. Every round 1 finding is closed.
The fixes had opened these:

| Raised by   | Finding                                                                                                                                                                                                                                                                                            | Verdict and answer                                                                                                                                                |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Security    | The 14-day line never reaches an Admin who was removed                                                                                                                                                                                                                                             | **Holds.** Said in § Confirm it's you, with what they do see                                                                                                      |
| Security    | Leaving a group had no test for its sign-in                                                                                                                                                                                                                                                        | **Holds.** GR5 and 24 follow the Confirm column                                                                                                                   |
| Privacy     | What was typed would be the first group data kept in a browser, with no rule                                                                                                                                                                                                                       | **Holds.** GR11 and a Privacy row: same login, same tab, 15 minutes                                                                                               |
| Privacy     | "Made an Admin" cannot come from rows that hold no new value                                                                                                                                                                                                                                       | **Holds.** Two event names, a stated exception in § Audit                                                                                                         |
| Correctness | A version read from `now()` cannot differ inside one transaction, and a rotation had no source                                                                                                                                                                                                     | **Holds.** 5                                                                                                                                                      |
| Correctness | 27 disagreed with the archive panel                                                                                                                                                                                                                                                                | **Holds.** ADR 0007's signed rule stands, and § Writes says the same. This narrows a line of the approved spec, so the contract owner's read is asked to check it |
| Correctness | A replacement that no longer counts still blocked the original                                                                                                                                                                                                                                     | **Holds.** 15                                                                                                                                                     |
| Correctness | The table sketch still showed the old columns and key                                                                                                                                                                                                                                              | **Holds.** Edited in place                                                                                                                                        |
| All three   | Nits: the return address; a cap criterion (PG15) and its lock; the member's form without others' ids; last-save ids in the walk and the Privacy table; erased membership ids; "open" for "not settled"; repeats of a revoke and of an overwritten save; when `expired` starts; the word for Put on | **Fixed**                                                                                                                                                         |

**Second re-check, 2026-12-23, on `298bfb39f`.** The three lenses read that diff only. Everything above is closed, and
two findings were new:

| Raised by                         | Finding                                                                                                                                                                                                                                                            | Verdict and answer                                                                                                                                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Correctness                       | A Put on the same day reopens the assignment, so the moved workout does come back                                                                                                                                                                                  | **Holds.** 27 and its own case row                                                                                                                                                                              |
| Security, from privacy's question | The 14-day line goes with the account of the Admin who acted, and the text said it stays                                                                                                                                                                           | **Holds.** Said in § Confirm it's you and the Risks; S7 adds the operator's step. Keeping the row without its login was not taken: it is new erasure behavior, and in a small group it still points at a person |
| All three                         | Nits: a first zone needs no sign-in; the list of confirmed actions; sign-out and what the kept form holds; the caller's own id beside the list; one clock reading; which writers move the version; a removed replacement's other rows; the purge against `expired` | **Fixed**                                                                                                                                                                                                       |

**The check of those fixes, on `66f9351b1`.** Security and correctness read that diff only. One finding was new, from
security: GR11 cleared the kept form at sign-out, and the trip to sign in again begins with one. **Holds,** fixed in GR11.
Two one-line notes are fixed too: what the operator's message leaves out, and a start dated today.

**The contract owner's read, 2026-12-23, at `894e8cfc4`.** It confirmed 27 and the archive panel's line against ADR 0007.

| Severity | Finding                                                                                                                                                                                                                    | Verdict and answer                              |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| P1       | A new workout has no version, so requiring one refused every first save                                                                                                                                                    | **Holds.** 5, PG9 and a test row                |
| P1       | Undo after Archive sends no kept list on purpose, so requiring one on a restore broke it                                                                                                                                   | **Holds.** 5 and 7: a restore never requires it |
| P2       | `check_weights` has two shapes; `copyAndSwitch` must name the source's ids; who adds `stale` and `replaced` to lists on `main`; Put on has no `stale` yet; R20 (a) ships two shapes PR 9 listed; `not_owner` has two homes | **Fixed:** 1, 5, 25 and the shape groups        |

**`ID-1`'s six keep-open items, for what F0 freezes:** (1) no shape ties a login to an athlete. (2) A write's role check
lives in the scope module (item 23). (3) Only the resolver relies on one household per person. (4) No key joins an
athlete to a household. (5) No shape reads an age. (6) Permissions are one flag per action.

Models: correctness, privacy and security on Fable. **Dropped lens:** architecture, under the cap of three; the
contract owner's read covers it.
