# Beta 1, gate 2, S1 part 2: a streak number on Today

> **Status: draft, for the panel.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Delta 1. Shapes: [F0's plan](./beta1-g2-f0-contract.md).
> Part 1, what is stored: [beta1-g2-s1a-days-kept.md](./beta1-g2-s1a-days-kept.md). No code ships with it.

## Goal

An athlete opens Today and sees how many days in a row they have done what was asked. Today's work raises the number
today, and a rest day does not break it. Before that, an Admin is asked which time zone the group's days follow.
Excusals, the calendar, stored results, the choice of rule and changing the zone come in S2.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs1`.
- **Waits for:** part 1, PR by PR as the table says; the maintainer's yes to the one G2 prototype, which holds Today,
  the picker and the zone question.
- **Next:** part 1's A13 is run, the start; then S2.

## What `main` has today

Read at `625fc1316`.

- **Three places use another day than the athlete's:** the navigation floor (`dal/profiles.ts`, a UTC date), and
  `deviceToday()` in `day-screen.tsx` and `put-on-dialog.tsx`, which is the phone's own zone.
- **No role check runs inside a transaction.**
- **The owner check reads the role once per request** (`dal/household.ts`), so a demotion that commits meanwhile is not seen.
- **The picker makes one query for the group and one per athlete** (`queries/program/athletes.ts`).

## The PRs

| #   | PR                                   | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Waits for                                                                  |
| --- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| B1  | Pages ask for the athlete's day      | One reader, from the stored zone, with the cookie while a group has none. The UTC floor and `deviceToday()` go                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | A5                                                                         |
| B2  | The notice                           | What is kept about each ended day, its targets as written and an athlete's own numbers included, which stay after the numbers are deleted, the zone, the start, who sees the number, that it cannot be hidden yet, the reason a streak ended, how to ask for it to stop, how to ask for a wrong zone to be put right, the mark that keeps it stopped and that it stays until the group asks for it back or is deleted, what a removal or rename on request leaves in a day's record, that a removal may wait until a day that still asks for the thing is over, and what the export leaves out. The owner of `docs/privacy/` writes or agrees it; privacy and security lenses | A4 applied                                                                 |
| B3  | `setTrainingZone`, a first zone only | The writer and action, with the role read inside the transaction (Delta 1, item 23)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | B1, B2; A9 to A12 in production, and the wait; A13 on `main`, ready to run |
| B4  | The zone question                    | Group setup, Home, and the words for everyone else, with a link to the notice's dated change. TD5                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | B3; the prototype's yes                                                    |
| B5  | `streakFor`                          | The read, from captures and live facts; counters folded in one place                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | A2, A8, B1                                                                 |
| B6  | The number on Today                  | `tracked`, `starts`, `needs_zone`; the current beside the longest; yesterday still open; ST2's and ST16's words                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | B5; the prototype's yes                                                    |
| B7  | The number on the picker             | Beside the programs line, one read for the whole group                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | B6                                                                         |

## The hard parts

### Only a first zone

A change needs two things S1 does not have: the check that a person signed in recently, built by the second adult's join, and
the audit row (GR5, GR6). So S1 sets a zone only when there is none.

- **"None" is decided under the lock.** The writer takes the household `FOR NO KEY UPDATE`, then the caller's live membership `FOR SHARE`,
  then looks for a zone. None: it writes. One already there: the same `clientId` answers `ok`, and anything else answers
  `confirm_again` and writes nothing, whoever asks. Two first answers at once are a `db:concurrency` case.
- **The screen treats that answer as "already set".** It reads again and shows the zone, and never offers to sign in, which could not help.
- **The writer is on the guard's exempt list,** with its reason: with no zone, there is nothing to capture.
- **A group that asked for this to stop is refused by the writer,** not only spared the question. It reads the stop mark under the same lock and
  answers a word of its own, `stopped`, which B3 adds to F0's shape, so an old tab cannot start the records again. An Admin who wants it back writes to the operator, whose
  script clears the mark.
- **It takes no athlete.** The schema refuses an athlete's id. An athlete's own zone, a change of zone and their
  capture under the old one come with S2, which also settles their lock order against an erasure.
- **No athlete lock is needed.** With no zone there is nothing to capture, and a write already under way used the cookie's day.
- **A wrong first zone** is fixed by the operator with part 1's `clear-day-records`, until S2 has the control. That correction must be on
  `main` and ready to run before the question ships _(maintainer, 2026-12-24)_. Before S2 an Admin can't change a confirmed zone; once
  the operator has cleared it, the group is asked again. The
  question shows the zone's name and the time there now, so a wrong one is easy to see.

### The role check

The function that reads the role takes a transaction and nothing else, because a row lock outside one ends with its statement. It returns a
type of its own, which the writer requires and a test forbids casting to. Three mutations must go red: the read removed, its
`FOR SHARE` removed, and the live membership condition removed.

A refused member is counted through `reportAuthorityRefusal`, with its cap. `confirm_again` is an ordinary answer and reports nothing. The
write runs inside `quietDbErrors`, because a database error's text holds the login and the zone.

### The read

- **Scoped by group.** `streakFor` requires the request's group and takes public ids; every table joins through the group's athletes. The picker's form
  takes no ids. A list with another group's athlete returns only one's own, and a mutation that drops the condition goes red.
- **Judged on each read, until S2 stores verdicts.** That is safe because a read takes a day from its capture wherever one exists, and no edit reaches a day without capturing it first. A move or a
  log inside its window changes a day, as it should.
- **At most 366 days.** No start reaches that before S2, whose stored verdicts replace the limit. Past it the read shortens the range and says so in its result; it never throws. It is measured at 60 and
  366 days for one athlete, and for ten on the picker, on real Postgres.

### Who sees the number

Everyone who uses the group's app: every adult in it, and any athlete holding the phone, for all its athletes. It is a plain count: no
comparison, no ranking, and nothing on a rest day that urges training. It cannot be hidden until S2, so **no second
group gets a start before then.**

## Tests

| Criterion                  | Where it is proved                                                                                                                                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ST2, ST3's `soFar`, ST16   | The read's fixtures and the e2e: unrelated activity on a missed day; the number before and after the day closes; the current ends, with its reason                                                  |
| ST19                       | The copy, on a rest day                                                                                                                                                                             |
| GR1, GR2                   | The boundary tests: another group's athlete, a member calling the action, the action on the owner list                                                                                              |
| GR4's case, on this writer | `db:verify`: a demoted owner, and an ended owner row beside a live member row. `db:concurrency`: while the write's transaction is open after its role read, a demotion on a second connection waits |
| Not a way round GR5        | A second zone from an old sign-in, and from a recent one, writes nothing                                                                                                                            |
| TD5                        | The e2e for the question: Yes, Pick another, Not now, what a member sees, and two Admins who answer at once. `db:verify`: a stopped group, called directly                                          |
| AX1, AX2, AX7              | axe in both themes at 360px; the picker's description                                                                                                                                               |

## Rollout

Dark until `set-tracking-start` runs: Today and the picker look as they do now. The zone question is the one thing people see
earlier, and the notice changes before it.

## Open questions

None.

## Review-response log

**Round 1, 2026-12-23, on the draft at `df9ac75cd`.** Models: high-stakes migrations, the write path and access · database safety, security, privacy,
correctness: Fable · external: none owed · second pass: each lens on its own blocking and SHOULD findings.

| Lens        | Severity               | Finding                                                                                                                                                       | Verdict and answer                                          |
| ----------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Security    | BLOCKING               | S1 shipped a zone change with no sign-in check and no audit row                                                                                               | **Holds.** § Only a first zone; S2 ships the change         |
| Privacy     | BLOCKING               | No PR owned the notice, and its scope was one line                                                                                                            | **Holds.** B2, before B3                                    |
| Security    | SHOULD                 | An athlete's own zone had no owner; "first" was not decided under the lock; the role read's lock and proof; the read's scope; its cap; what a refusal reports | **Hold.** § Only a first zone, § The role check, § The read |
| Privacy     | SHOULD                 | The number's audience was understated; zone history kept too long                                                                                             | **Hold.** § Who sees the number; one zone row until S2      |
| Database    | SHOULD                 | The zone change took locks in the opposite order to an erasure                                                                                                | **Gone from S1:** no athlete is locked. S2 settles it       |
| Correctness | SHOULD, smaller points | ST2, ST16 and `soFar` had no row; B5's dependencies; three places, not four                                                                                   | **Fixed**                                                   |

**Re-check of `602a67e4a`, 2026-12-23.** Every blocking finding closed.

| Lens                            | Severity | Finding                                                                                                             | Verdict and answer                   |
| ------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Security                        | SHOULD   | The demotion case could not fail when the lock was removed; a second answer asked for a sign-in that could not help | **Hold.** Tests, § Only a first zone |
| Privacy                         | SHOULD   | The notice missed what a removal leaves; a zone could be confirmed before its way back existed                      | **Hold.** B2, B3                     |
| Security, privacy, on the fixes | SHOULD   | The stop only hid the question; the notice did not mention its mark                                                 | **Hold.** § Only a first zone, B2    |
| Security, correctness           | NIT      | What happens past 366 days; which guard list B3 is on; why judging on each read is safe                             | **Fixed**                            |

**Re-check of `16f517018`, 2026-12-23.** Everything raised before is closed.

| Lens              | Severity        | Finding                                                                                                                    | Verdict and answer                                                                                                                                                             |
| ----------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Privacy, security | SHOULD          | The spec's new rule on showing an adult's sign-in address had no criterion, and did not say whose address may be asked for | **Holds.** GR13 in the spec                                                                                                                                                    |
| Privacy           | SHOULD          | Existing adults were not told before that starts                                                                           | **Holds.** The spec's § Privacy                                                                                                                                                |
| Security, privacy | NIT             | `stopped` was in no list; the walk of private values; a Privacy row; "to Admins only" where the step is described          | **Fixed**                                                                                                                                                                      |
| Correctness       | SHOULD          | `stopped` was in no list of the contract                                                                                   | **Holds.** § Writes in the spec                                                                                                                                                |
| Correctness       | SHOULD          | The address decision came in with a merge, outside any lens's diff                                                         | **Holds in part.** It stays here: the maintainer decided it and the desk asked for it in the next spec change. The PR's description names it, and privacy and security read it |
| Privacy           | NIT, on the fix | A removal may wait, and the notice says there is no wait                                                                   | **Fixed.** B2                                                                                                                                                                  |
