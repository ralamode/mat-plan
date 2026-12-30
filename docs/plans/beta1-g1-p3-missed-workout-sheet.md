# BETA1-G1 P3 — move a missed workout from today's page

> Backlog: [plan.md](../plan.md) → [BETA1-G1](../plan.md#beta1-g1), slice 3. Branch:
> `feat/beta1-g1-p3-missed-workout`, after chunk 2w's 2w6. Spec:
> [P3, D11](../specs/beta-1-g1-first-invited-family.md). Owed by slice 3's Gate B
> ([the P2 sheet's plan](./beta1-g1-p2-move-day-sheet.md) → § Scope).

## Goal

A workout nobody logged can be moved for 7 days from the day it was first due. The write accepts that
since 2w6, but only yesterday's can be reached: its page still draws the card. A workout missed two to
seven days ago is on no screen. Today's page gets one quiet button, "Move a missed workout…", which
opens the Move day sheet over what was missed.

_Roadmap alignment: advances `BETA1-G1` slice 3; gates its Gate B._

## Acceptance

- Spec D11, the part this PR puts on screen: "any workout due in the last 7 days with no set logged
  … moves to today or a later day, as far ahead as the day page opens". "A reason is optional on every
  move".
- The button shows on **today's page only**, for an athlete who is not archived, and only while at least
  one workout can be picked. It carries no count and no nudge.
- The sheet lists what was missed on every program the athlete is on **today**, newest first: the day, the workout,
  the program when the athlete is on more than one, "moved from {day}" when it had been moved, and
  "due again today" when today has the same workout.
  Those due again today come after the rest. On its last day an entry says "last day it can move".
- A workout that no day in reach can take (one due every day) is not listed, and neither is one from a
  program the athlete has left: the write refuses every day outside that start.
- A closed past day, two to seven days back, says where to look, for an athlete who is not archived and was
  on a program that day: "Some missed workouts can still be moved: look for “Move a missed workout…” on today's page."
- After a move the day says the same line as after a card's move, and takes focus. Move back is there whenever the
  day's rule offers it: not for a workout moved once already, whose last day has passed (spec P2).

## Not here

- **A card for a missed workout on its own past day.** The prototype draws one ("Not logged", "It can move
  until …"). This PR gives every missed workout one way to move; the cards are a second way to it, on a
  page that shows only what was logged. Its own PR, if wanted.
- **A required reason for an older workout.** The prototype asks for one; the spec made it optional on
  every move (§ Delta 2).
- No change to the writer, the read, a schema or what is stored. The list already carries these
  workouts (`movableOccurrences`).

## Design

- `move-day-model.ts`: `MoveFrom` becomes a tagged union (program, card, missed), because the sheet reads
  `'programPublicId' in from` as "not a card" in several places. `missedEntries(occurrences, programs, today)`
  is the one list: `onDay < today`, inside the window, not started, on a program of today's
  `plan.programs`, with some day to go to. The button and the sheet both read it, so neither can disagree.
- `move-day-sheet.tsx`, for the missed list:
  - title "Move one of {name}'s missed workouts"; the group "Which workout"; "Pick which workout to move."
  - an intro, "A workout from the last 7 days that wasn't logged can move to today or later.", then the
    sheet's "Just skipping it? Leave it unlogged." line, kept;
  - nothing picked for you, even with one entry (the program page's sheet does pick a single one);
  - picking one that is due again today says "{workout} is due again today. Usually you leave this one
    unlogged and do today's.";
  - a list emptied while open says "{name} has nothing left to move from the last 7 days."
- `move-day-control.tsx`: the button and the same single sheet, opened on demand by the card's rules
  (`useOpenOnDemand`, one hook for both; 2026-12-30 UX read below).
- `day-screen.tsx`: `missedControl?: ReactNode`, today only, at the **top of the workouts section**, after the
  move line, the moved-away lines and the rest line, before the first card. The label wraps
  (`h-auto max-w-full whitespace-normal text-left`, `min-h-11`), so 200% text does not widen the page.
- `ClosedDayNotice`: the sentence above.

| Case                                                          | What shows                                                               |
| ------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Nothing missed, or only workouts due every day                | No button                                                                |
| The list is not known (`occurrences` absent)                  | No button                                                                |
| The last missed one goes while the sheet is open, then Cancel | The button has left, so focus goes to the workouts section's heading     |
| The last missed one is moved from the sheet                   | The button leaves; focus goes to the day's line                          |
| Missed exactly 7 days ago, due again today                    | Listed, "due again today"; today is text under Move to, as "already has" |

## Tests

- Model: the window's edge (7 in, 8 out, by the first due day), a moved-then-missed workout, two
  programs, started left out, the every-day workout left out, order.
- Sheet and control (jsdom): nothing is sent until a workout and a day are picked; the button's absence in
  each row above; focus after a move when the button has left.
- Browser: `missed-workout.spec.ts`, on the real route: the button at 360px, 195px and 200% text, and the
  open sheet with both picks made. The seeded weeks hold a missed workout on every weekday it runs.
- No `db:verify` or mutation work: nothing in `packages/` changes.

## Review by risk

A new entry point on a screen, over an existing write: `ux-reviewer`, all sub-lenses, before
implementation; then `correctness-reviewer` on the diff. No plan panel beyond that: no contract shape
and no writer changes.

## Review-response log

UX, all three sub-lenses, one reviewer, before any code.

| ID  | Finding                                                                                       | Verdict                                                                                                                                                                                           |
| --- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | A workout missed on a program the athlete has since left is offered, and every day is refused | Accepted: only today's programs. Checked: `decideMove` refuses a day outside the occurrence's own assignment. **Limit:** off and on the same program within the week is still offered and refused |
| B2  | "Under the day nav" and "in `day-screen.tsx`" cannot both be true                             | Accepted: the top of the workouts section. This departs from the prototype's place, because the real page has Bodyweight and Life between the nav and the workouts                                |
| S3  | The missed day itself reads as if nothing can be done                                         | Accepted: one sentence in the closed-day notice. It claims nothing was missed                                                                                                                     |
| S4  | A routine missed several times buries the workout worth moving                                | Accepted: due-again entries last, and the prototype's advice on picking one                                                                                                                       |
| S5  | The sheet's fixed lines talk about days and "this program"                                    | Accepted, and the "Just skipping it?" line stays                                                                                                                                                  |
| S6  | The title names nobody                                                                        | Accepted                                                                                                                                                                                          |
| S7  | The button overflows at 200% text, and the planned test opens a page without it               | Accepted, both halves                                                                                                                                                                             |
| S8  | After Cancel with the button gone there is no line to focus                                   | Accepted: the section's heading                                                                                                                                                                   |
| N1  | The last chance is unsaid                                                                     | Accepted                                                                                                                                                                                          |
| N2  | Move back is not always offered                                                               | Accepted: the acceptance line is qualified                                                                                                                                                        |
| N3  | The day-page guide says the program page moves these                                          | Accepted: corrected in 2w6                                                                                                                                                                        |

UX, all three sub-lenses, one reviewer, 2026-12-30, on one change only: Move day's sheet now loads on
demand (#1361), so the button cannot open it at once. Proposal: the card's rules (prefetch on idle,
pointerdown and focus; "Opening…" with focus kept; the moved-on rule; the failure line and
`SHEET_WAIT_MS`), through one hook both buttons use, sharing one tap count.

| ID  | Finding                                                                                            | Verdict                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| S1  | "Missed workouts are ready" sounds like training to do; the ellipsis landed mid-sentence and twice | Accepted: "The missed workouts list is ready. Tap Move a missed workout.", from one name without the ellipsis |
| S2  | A bare "Opening…" loses what opens: the button is its own label, above the cards                   | Accepted: "Opening missed workouts…", seen and spoken, with no label over it. The card's control is unchanged |
| S3  | Nothing tests the missed button's waiting, failure or moved-on states, or the shared tap count     | Accepted: seven cases in `move-day-loading.test.tsx`                                                          |
| N1  | At 360px the failure line wraps under the button, never beside it                                  | Accepted: said in the guide. A browser capture of the failure state is filed, not built here                  |
| N2  | The failure line's comment named a band the missed button is not on                                | Accepted: reworded                                                                                            |

Outside the diff, filed: neither Move day button carries `aria-haspopup="dialog"`, which Add an extra's
opener does; the card's spoken lines repeat "Move day" as a literal.

Correctness, one reviewer, on the diff.

| ID   | Finding                                                                                       | Verdict                                                                                                                                       |
| ---- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-1 | The browser test opened a closed day, which the seeded athlete, created by the run, never has | Held; removed. The rule is `missedMovesFromToday`, unit-tested                                                                                |
| P1-2 | A program taken off today still offered days after its last one, all refused                  | Held; its workouts are not listed. The day card had the same gap, fixed in 2w6. Cost: such a workout cannot be moved to today on that one day |
| P1-3 | Move with nothing picked told a screen reader to pick a day, not a workout                    | Held; fixed                                                                                                                                   |
| P2-4 | Hints, the intro and the lost-pick ending had no test                                         | Fixed                                                                                                                                         |
| P2-5 | The closed-day line could point to a button that is not there                                 | The words now say "some"; the closed day's read has no list                                                                                   |
| P2-6 | A workout added to a past weekday reads as missed                                             | Filed: the undated week is an existing limit, and the write agrees                                                                            |
| P2-7 | "Due again" hid "last day", and ignored that today's was already done                         | Fixed                                                                                                                                         |

Correctness, one reviewer, 2026-12-30, on the port to main and the shared opening hook: P0 0 · P1 0 · P2 5.
The hook leaves the card's Move day as it was, line for line.

| ID  | Finding                                                                               | Verdict                                                          |
| --- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| C1  | Cancel's new focus on the heading also reached a card whose button had left           | Fixed: only for the missed button; a card keeps main's behaviour |
| C2  | The missed button leaving mid-wait drops focus to the page; the card has the same gap | Filed with the card's own case                                   |
| C3  | "the last 7 days" was typed into the sheet's words                                    | Fixed: from `MISSED_MOVE_WINDOW_DAYS`                            |
| C4  | Positional locators in the new tests                                                  | Fixed: the groups and Close by name                              |
| C5  | The memo's comment claimed it prevents a remount                                      | Fixed: reworded                                                  |
