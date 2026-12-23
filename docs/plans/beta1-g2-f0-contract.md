# Beta 1, gate 2, F0: the contract and the prototype

> **Status: draft, for the panel and the contract owner's read.** Spec:
> [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md), with its
> [Delta 1](../specs/beta-1-g2-three-to-five-groups.md#delta-1-2026-12-23-details-settled-before-the-freeze),
> which this plan adds. One plan for eleven PRs. No code ships with it.

## Goal

Every G2 slice reads the same shapes, rules and pictures. F0 writes them down once, so that the slices
after it can run beside each other: three decision records, the write and read shapes with a named example
of each, the 26 expected streak results, two guards that read both specs, and a prototype the maintainer
says yes to before each slice's first screen. Nothing a person using the app sees changes in F0.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gf0`.
- **Comes after:** the approved spec. **Next:** S1, a streak number on Today, which needs PRs 1 to 5 here,
  chunk 2w's move and change-days writers, and the invited family's two weeks of use.
- _Roadmap alignment (2026-12-23): advances `MOT-1`; walks `BLOCK-1`, `TIMER-1`, `SWAP-1`, `ID-1` and
  `HIST-1` below; gates every G2 slice. No roadmap item moves. Checked against the public rows; this session
  did not open the private roadmap._

## Acceptance

1. Each action and read in the spec's § Writes and § Reads, as Delta 1 corrects them, has a zod schema, a
   registered example and at least one named fixture. A read with an owner's and a member's form has two.
2. The 26 vectors are JSON, each with both policies, and were approved by someone who builds none of
   `judgeDay`.
3. ADR 0007 Amendment 7 and ADR 0008 Amendment 3 are signed by the maintainer. ADR 0010 has its Delta.
4. Both lane guards read both specs, and each fails on a planted crossing between them.
5. The maintainer has said yes to S1's prototype screens before S1's first screen, and those screens pass AX1.
6. The gate below has no row left as a conflict.

## What `main` has today

Read at `a76e8b995`. Only what a PR below would otherwise get wrong.

- **No refusal carries data.** Every refusal arm is `{ ok: false, reason }`. Program results are a type
  with no schema (`ProgramResult`, `packages/shared/src/program/actions.ts`).
- **The registry has a hole.** `read-shapes.test.ts` proves only the modules in its own hand-kept list,
  and checks only that `./program/*` subpaths are on it. `hide.ts`, `practice-shapes.ts` and
  `clear-day-shapes.ts` export contract schemas that no proof sees. A new `streak/` folder would join them
  silently.
- **`hideEntriesSchema` and `restoreHiddenSchema` have no consumer.** Widening them breaks nobody.
- **The two dated-schedule docblocks in `schema.ts` are still true:** they say no writer stores those columns
  yet, and none does. They become false when chunk 2w's writers land.
- **`lane-imports.test.ts` fails on a lane that holds no code,** and lanes H and R hold none yet.
- **No golden vector exists** anywhere in the tree.
- **`household_members.public_id` exists,** so a membership can be named without a login.
- **A group's programs have no cap,** and nothing can delete one.

## The gate before the freeze

Walked against [plan.md](../plan.md) at `a76e8b995`. None of `BLOCK-1`, `TIMER-1` and `SWAP-1` has an approved
spec. **No row is a conflict, and none needs a column now.** PR 1 runs
`git diff a76e8b995 origin/main -- docs/plan.md` and walks again any of these rows that changed.

| Later work | Walked                                                                                                                                                                                                                             | Class                                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BLOCK-1`  | A workout moves from week 3 to week 4. The move keeps its first due day, and week 3's set count is in the capture if week 3 has ended. Odd and even weeks follow the calendar, where a rotation counts scheduled days              | **Additive later:** a third `mode` and a week on the program's rows. `mode` is text with a CHECK, never a two-way flag                                        |
| `TIMER-1`  | A timer confirms four sets and is abandoned. Four sets are recorded, and the row is not done                                                                                                                                       | **Compatible.** The timer calls the ordinary ✓. Where its format is stored is its own question                                                                |
| `SWAP-1`   | Inside a replaced workout, one exercise is swapped. The original, the replacement and what was done stay apart. The swap needs "which row this stood in for", and a required row must be able to count as done by another movement | **Additive later:** one nullable reference on the entry, and one more branch of "done". A reason such as an injury is health data and its own review          |
| `ID-1`     | An athlete moves to another household. Captures, verdicts, excusals and an athlete's zone follow the athlete. Audit rows hold both ids, and neither is part of a key. An athlete with no zone of their own loses the old group's   | **Small change now:** the role check goes in the scope module (Delta 1, item 19). The move writes the old zone as the athlete's own, which `ID-1` can do then |
| `HIST-1`   | A past week's full layout is asked for. Captures hold every row of each day from the day the zone was confirmed; earlier weeks have assignment dates and logged sets only                                                          | **Compatible,** with a limit that no G2 column removes                                                                                                        |
| Insight v1 | Two athletes' work is compared. `bests` returns its group (movement, measure, unit, basis, assistance) as data                                                                                                                     | **Compatible.** It has no backlog row, so it was walked against the spec's line only                                                                          |

## The PRs

| #   | PR                                              | Holds                                                                                                                                                        | Waits for                                    | Lines |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ----- |
| 1   | ADR 0007 Amendment 7, and a pointer in ADR 0005 | Rotation by scheduled days; capture and settle; the two new branches of due; the locks; the header that calls Amendment 6 unsigned; ADR 0005 § 7's dead link | The maintainer's signature                   | ~250  |
| 2   | Prototype: Today, the picker, the zone question | `docs/prototypes/beta-1/g2/`                                                                                                                                 | UX panel, then the maintainer's yes          | ~900  |
| 3   | Lane guards read both specs                     | `check-feature-guides.mjs`, its self-test, `lane-imports.test.ts`                                                                                            | The maintainer (a verifier path)             | ~150  |
| 4   | Shapes: the streak and the training day         | The registry's hole closed first; § Shape group 1                                                                                                            | 1                                            | ~450  |
| 5   | The 26 vectors                                  | JSON, and the test that holds its form                                                                                                                       | 4; an approver who is not a builder          | ~350  |
| 6   | ADR 0008 Amendment 3                            | Corrections and deletes at any age; restore for 30 days, then purge; who deleted it                                                                          | The maintainer's signature; the privacy lens | ~120  |
| 7   | ADR 0010 Delta, and `RETIRE-1`'s plan amended   | § ADR 0010; Restore brings back the program only                                                                                                             | 1                                            | ~150  |
| 8   | Shapes: History, Last time and Progress         | § Shape group 2                                                                                                                                              | 4, 6                                         | ~400  |
| 9   | Shapes: programs                                | § Shape group 3                                                                                                                                              | 4, 7; G1b's R19 (a) and R20 (a) on `main`    | ~450  |
| 10  | Shapes: groups, audit and export                | § Shape group 4                                                                                                                                              | 4, 7; question 1                             | ~350  |
| 11  | Prototype: every later slice's screens          | One section per slice, S2 to S7                                                                                                                              | 2; UX panel and a yes **per slice**          | ~1500 |

**Order, and why.** 1 to 5 come first because S1 needs exactly those. 1, 2 and 3 share no file and can
run together. 8, 9 and 10 each edit the registry and the fixture index, so they land one at a time, and
the contract owner orders them with G1b's own shape PRs. **Nothing after 5 holds S1.** 11 may land in parts: a
slice waits only for its own section.

**The spec's twelfth PR is not needed.** Its stale text is fixed where the file is already open: ADR 0007's
header and ADR 0005's link in PR 1. The two `schema.ts` docblocks are true today, so each is changed by the
chunk 2w PR that makes it false.

### PR 1: what Amendment 7 records

The spec's § What this replaces lists the positions. The amendment says each as a rule, and settles six
cases, which S6 turns into tests:

| Case                                                                                | Answer                                          |
| ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| A replacement from a program the athlete is not on                                  | Accepted. Due for that athlete on that day only |
| Its workout is removed from its program before a set is logged                      | The original is owed again                      |
| Its program is archived                                                             | It stands                                       |
| A move puts workout W on a day where W already stands in for another                | `already_on_day`                                |
| A program edit makes W due on a day where W already stands in                       | The day lists W once; its sets count for both   |
| A rotation holds W twice, and Wednesday's W is moved to Friday, whose own slot is W | `already_on_day`                                |

It also states the household zone change's locks (Delta 1, item 15) and that `settled` belongs to
excusals only.

### PR 3: the guards

- **`check-feature-guides.mjs`** compares lanes across the two gate specs as well as inside each. Lanes L, P
  and O stay declared in the G1 spec only. The pair is named in one const: other documents' lanes
  (`cat-3-movement-library.md`) do not run beside these and stay apart.
- **`lane-imports.test.ts`** reads both specs and expects five lanes. An empty lane is allowed only by
  name (H and R), and the list is checked both ways: a named lane that has gained code fails until its name
  is removed, so the exemption cannot outlive its reason.

### PRs 4, 8, 9 and 10: the shape groups

**First, in PR 4, the registry's hole.** The test walks `packages/shared/src`, and any module that exports a
zod schema must be in `CONTRACT_MODULES` or in a short list of names with a reason. `hide.ts`,
`practice-shapes.ts` and `clear-day-shapes.ts` are registered in the same PR. If that takes PR 4 past about
500 lines, it becomes a PR of its own, before it.

**One helper for results.** `resultOf(success, words, carries)` builds a result schema from its success, its
refusal words and what each word carries, so the five data-carrying words are written one way. It starts
in PR 4 with `settled` and `overlaps`.

| Group | Module (`packages/shared/src/`)                          | Holds                                                                                                                                                                                                                                                                                                           |
| ----- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `streak/shapes.ts`, `streak/facts.ts`                    | `DayFacts`, outcome, finality and the ten `because` words, one per line of the verdict table; `streakFor`, `streakCalendar`, `streakSettings`; `setTrainingZone`, `setStreakPolicy`, `setHideCounters`; the three excusal writes and `excusalsOf`; `dayFinal` on the row, extra, practice and clear-day results |
| 2     | `history-shapes.ts`, `progress-shapes.ts`                | `historyPage`, `lastTime`, `movementHistory`, `bests`, `weightSeries`, `deletedRecords`; `addForgottenSets`, `logUnplannedSet`, `logActivity`; the item note; hide and restore widened, and `expired`                                                                                                           |
| 3     | `program/library-writes.ts`, `program/library-shapes.ts` | `programLibrary`; copy, copy-and-switch, archive and restore; rotation, its slots and the starting slot; `editVersion` and `saveClientId`; counting and optional; targets; replacement; movement archive and withdrawal                                                                                         |
| 4     | `group-shapes.ts`                                        | `GROUP_REFUSALS`, with `not_owner`, `last_owner` and `step_up_required`; roles, removal and leaving; `groupPeople`; audit event names and their typed columns; asking for an export                                                                                                                             |

- **F0 ships shapes, not rules.** `judgeDay`, `settlesOn` and `trainingDay` are S1's; the rotation and
  replacement branches of `dueness.ts`, with the facts they read, are S6's. A type field that no function
  reads would look built, so none is added.
- **Private values have one place.** The excusal's reason has a key only in `excusalsOf` and the excusal
  writes. A login id has no key anywhere. A test walks every registered read and asserts both, by property
  name, as the banned-key test does today. `revision` and `confirmed` stay banned.
- **What a viewer may do** is one flag per action on each read. The owner's and the member's forms are two
  fixtures.
- **Fakes come with the screen that needs them,** in its slice.
- **`dayFinal` is `true` or absent,** as `endsToday` is, so today's fixtures do not change and no digest is
  re-recorded.

### PR 5: the vectors

`packages/shared/src/streak/vectors.json`: per row its number, the situation, the facts, and for each policy
the outcome, the `because` word, and `soFar` when pending. Its test parses every row with `DayFacts`, pins
the count at 26, and checks that every `because` word is reached at least once. It runs no evaluator.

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
members beside `reason` in the error body, as § 6 carries `reason` itself; and `not_owner` is the web's word for § 6's
`forbidden`.

## Test plan

| Claim                                              | Held by                                                           | Must go red when                                        |
| -------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------- |
| Every contract schema is registered                | `read-shapes.test.ts`, walking the folder                         | a module with a schema is added and not listed          |
| Each named word carries exactly its data           | A parse test per action: with, without, and on the wrong word     | `settled` parses with no `firstAllowedDay`              |
| The kept-weights list is required on the four      | One parse test over the four schemas                              | any of them parses without it                           |
| An old page still saves                            | `saveWorkoutSchema` parses today's fixture unchanged              | `editVersion` becomes required                          |
| No read but `excusalsOf` can hold a reason         | The property walk                                                 | the key is added to the calendar                        |
| Every fixture parses, and older ones are unchanged | `fixtures.test.ts`, `fixtures.snapshot.test.ts`                   | a digest moves                                          |
| The vectors are whole                              | The form test: 26, both policies, every `because`                 | a row or a policy is dropped                            |
| The guards read both specs                         | `check-feature-guides.test.sh`; `lane-imports.test.ts`'s controls | a path in lane L is planted in lane H; H imports from L |

Two connections, `db:verify` and end-to-end tests are owed by the slices: F0 has no writer, table or
route.

## Risks and rollback

- **A shape turns out wrong once a writer meets it.** Likely: G1's contract needed ten Deltas. An
  optional key is additive, and a wrong one is a Delta to the spec with the contract owner's read. S1 uses
  group 1 within days, so its faults show first.
- **F0 grows past eleven.** G1's grew from 11 to 16. The stop: at the fourteenth PR, the desk decides what
  leaves F0. Groups 2 to 4 and the later prototype pages can each move into the slice that needs them.
- **Shapes sit unused for weeks.** S6 may start long after PR 9. That is the cost of slices that can run
  side by side. PR 9 comes late in the order for that reason.
- **G1b's weights shapes slip.** Only PR 9 waits for them.
- **Rollback:** revert the PR. Nothing here is deployed behaviour, stored data or a public endpoint.

## Out of scope

Any writer, migration, route or live screen. `judgeDay` itself. Moving `localDayIso` (S1, with
`trainingDay`). The privacy notice and the data inventory: each slice that starts storing something changes
them first. `docs/privacy/` has its own owner.

## Open questions

1. **What does an owner do to change a role or remove another owner?** (Maintainer. Holds PR 10 and S7.) The
   spec asks for an "exact" confirmation: asked for this action, on this person, and verified afterwards. No
   plan builds it. The sign-in provider reports whole minutes, so proving "afterwards" could mean up to a minute's
   wait. For deleting a group, the maintainer has since chosen a sign-in within 10 minutes plus typing the
   name, and nothing extra to cancel.
   **Recommended:** the same for roles and owner removal, 10 minutes everywhere, and D21, GR5 and GR8
   reworded to match. It drops one mechanism and one table. What is lost: one fresh sign-in could then cover two
   such actions in a row.
2. **How many programs may a group have, archived ones included?** (Maintainer; holds PR 9.)
   **Recommended:** 100. The other caps (500 items, 50 workouts, 30 slots) are the maintainer's numbers.

## Review-response log

_Filled by the panel._
