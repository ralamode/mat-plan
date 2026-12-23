# Beta 1, gate 2, S1 part 2: a streak number on Today

> **Status: draft, for the panel.** Spec: [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md) with its Delta 1. Shapes: [F0's plan](./beta1-g2-f0-contract.md).
> Part 1, what is stored: [beta1-g2-s1a-days-kept.md](./beta1-g2-s1a-days-kept.md). No code ships with it.

## Goal

An athlete opens Today and sees how many days in a row they have done what was asked. Today's work raises the number
today, and a rest day does not break it. Before that, an Admin is asked once which time zone the group's days follow.
Excusals, the calendar, stored results and the choice of rule come in S2.

## Where this sits

- **Pillar:** Beta 1. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs1`.
- **Waits for:** part 1's A1 to A3 for the zone, and A6 and A2 for the number; the maintainer's yes to the prototype of
  Today, the picker and the zone question; the invited family's two weeks.
- **Next:** part 1's A10, the start; then S2.

## What `main` has today

Read at `625fc1316`.

- **Four places use another day than the athlete's:** the navigation floor (`dal/profiles.ts`, a UTC date), and
  `deviceToday()` in `day-screen.tsx` and `put-on-dialog.tsx`, which is the phone's own zone.
- **No role check runs inside a transaction.**
- **The owner check reads the role once per request** (`dal/household.ts`), so a demotion that commits meanwhile is not seen.
- **The picker makes one query for the group and one per athlete** (`queries/program/athletes.ts`).

## The PRs

| #   | PR                              | Holds                                                                                                                                               | Waits for               |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| B1  | Pages ask for the athlete's day | One reader, from the stored zones, with the cookie while a group has none. The UTC floor and `deviceToday()` go. AGENTS.md's Time rule changes here | A5                      |
| B2  | `setTrainingZone`               | The writer and action, with the role read inside the transaction (Delta 1, item 23). A change captures under the old zone first                     | A7, B1                  |
| B3  | The zone question               | Group setup, Home, and the words for everyone else. TD5. The notice changes first                                                                   | B2; the prototype's yes |
| B4  | `streakFor`                     | The read, from captures and live facts; counters folded in one place                                                                                | A2, A6                  |
| B5  | The number on Today             | `tracked`, `starts`, `needs_zone`; the current and longest; yesterday still open                                                                    | B4; the prototype's yes |
| B6  | The number on the picker        | Beside the programs line, one read for the whole group                                                                                              | B5                      |

## The hard parts

### The role check

`setTrainingZone` is the first owner's write that reads the role inside its own transaction: the household, then the live
membership of this login, then the athletes. It returns its own scope type, which the writer requires, so passing the request's
scope does not compile. The mutation removes the read and must go red. **A group's first zone asks for no recent sign-in; a
change does** (D21), and answers `confirm_again`.

### A zone change

It takes the household `FOR NO KEY UPDATE`, reads the role under that lock, then takes every athlete without their own zone in id order,
archived ones too. Each is captured under the old zone before the new one is stored.

### What S1 does not store

No verdict is stored until S2. `streakFor` judges every tracked day on each read, from its capture. That is safe while
nothing can change an old day, which is true until S3. It is bounded: B4 measures 60 days and 366 days for
one athlete, and the picker for ten, on real Postgres.

### Who sees the number

Every adult in the group sees every athlete's number, as they see their training today. It is a plain count: no comparison, no
ranking, and nothing on a rest day that urges training (ST19). Hiding it is S2's setting, and `streakFor` leaves room for it.

## Tests

| Criterion                       | Where it is proved                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------- |
| ST10                            | A generated year. S1 proves the read equals a judgment from captures alone; S2 adds the stored half |
| GR4's case, on this writer      | `db:verify`: a demoted owner, and an ended owner row beside a live member row                       |
| TD5                             | The e2e for the question: Yes, Pick another, Not now, and what a member sees                        |
| Another group's athlete or zone | The boundary tests every action and read owes                                                       |
| AX1, AX2, AX7                   | axe in both themes at 360px; the picker's description                                               |

## Rollout

Dark until part 1's A10 sets a start: with none, Today and the picker look as they do now. The zone question is the one thing people see
earlier.

## Open questions

None yet.

## Review-response log

_Filled after the panel. Lenses: `security-reviewer`, `privacy-reviewer`, `correctness-reviewer`, and `ux-reviewer` three times
before B3 and B5 are built._
