# BETA1-G1 P1 — Put on asks which days an athlete trains the program

> Backlog: [plan.md](../plan.md) → [BETA1-G1](../plan.md#beta1-g1), chunk 4a (lane P's first PR).
> Branch: `feat/beta1-g1-p1-put-on-days`. Spec: [P1](../specs/beta-1-g1-first-invited-family.md).

## Goal

The Put-on dialog asks which weekdays the people being put on train the program, so a child put on
the Family program three days a week isn't shown it on the other four. This PR builds the screen
half against the preview route's fake. The live dialog is unchanged until the writer that stores
the days is wired.

_Roadmap alignment (2026-12-09): advances `BETA1-G1` chunk 4a (lane P), against the pending program
view; gates nothing; checked against the private roadmap, with nothing to add here._

## Acceptance

- Spec P1, verbatim: "Put on **shall** require at least one weekday. **When** a day is not among an
  athlete's weekdays on that day, that athlete's day **shall** not list the workout, and a ✓ on it
  **shall** be refused (`not_scheduled`, K12). **After** Change days, every past day's list
  **shall** be unchanged." This PR owns the first sentence on screen. The rest belongs to the
  writer (chunk 2w) and the day page (lane L).
- **Done when:**
  - With `changeDays` absent, as live today, the dialog is unchanged and sends all seven weekdays.
  - With `changeDays` present, as on the preview route, the dialog asks for days:
    - nothing is picked when it opens;
    - a day the program has no workout on can't be picked;
    - Start refuses with no day picked;
    - the picked days are sent Monday first.
  - Someone ticked back on keeps their days.
  - The dialog with days meets the a11y bar at 360px.

## The gate

The day chooser shows only when the page's actions carry `changeDays`. Live, `PROGRAM_ACTIONS` has no
`changeDays` until chunk 2w, and `putOnAction` refuses anything but all seven
(`app/programs/actions.ts:195`). The PR that wires `changeDays` also drops that check (board answer
programs-pages-1, held by the contract owner). The preview's fake carries `changeDays` and accepts any
valid list.

**Rejected alternatives:**

- A flag on `ProgramActions`: a contract edit after the freeze, and it would duplicate `changeDays`.
- Any athlete's `days` being present: a program nobody is on yet has none, and the read could land
  before the writer.
- A pending-screen file: a shipped dialog can't import one.
- A prop set by the preview harness: that's the contract owner's file.

## File-by-file changes

| Path                                                              | Change | What and why                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `components/program-builder/put-on-dialog.tsx`                    | EDIT   | `chooseDays` prop. The days state. `DaysFieldset` between Who and Starting. Under the grid: the picked days with their workouts, the left-out line and the shortcut. Start's gate and refusal. The footer's lead with the days. The start line counted over the picked days. `weekdays` from the pick. |
| `components/program-builder/week-editor/days-label-fields.tsx`    | EDIT   | `DaysFieldset` gains optional `rest` days (unticked and inactive, "rest"), `dayLabel`/`restLabel`, `fieldsetRef` and `children`. The week editor's and Copy's uses are unchanged.                                                                                                                      |
| `components/program-builder/move-copy.ts`                         | EDIT   | `DAYS_COPY` and its functions, for Change days to reuse.                                                                                                                                                                                                                                               |
| `components/program-builder/builder-text.ts`                      | EDIT   | `startEffectText` gains `notTheirDay`: "Today isn't one of their days."                                                                                                                                                                                                                                |
| `components/program-builder/whos-on-it.tsx`, `program-screen.tsx` | EDIT   | `chooseDays={!!actions.changeDays}` passed down.                                                                                                                                                                                                                                                       |
| `components/program-builder/put-on-dialog.test.tsx`               | EDIT   | The P1 block (nine cases), and the real-fake case picks days.                                                                                                                                                                                                                                          |
| `e2e/program-builder.a11y.spec.ts`                                | EDIT   | The dialog with days on the preview route at 360px: axe, tap targets, in-sheet overflow.                                                                                                                                                                                                               |
| `docs/features/program-builder.md`                                | EDIT   | Invariant 18's days rule, the gate and the trap; file-map rows.                                                                                                                                                                                                                                        |

## Decisions

- **One list of days for everyone ticked new.** `AssignDraft.weekdays` is "the same for every athlete
  put on". The prototype asks per person. To give someone other days, put them on one at a time, as
  the hint says, or use Change days after.
- **It starts with no day picked**, as in the accepted prototype.
- **A day the program has no workout on can't be picked**, as in the prototype, unless the program
  has no workout on any day yet. Then any day can be picked, or nobody could be put on.
- **Someone ticked back on** keeps their days. Put on undoes the Take off, and the writer and fake
  ignore `weekdays` for them. With only them ticked, no days are asked and all seven are sent.

## Test plan

`put-on-dialog.test.tsx` covers:

- no days asked without `changeDays`;
- nothing picked at first, and a rest day inactive and named;
- Start with no day picked: the fieldset invalid, the footer message and focus on the first day;
- the shortcut picks exactly the program's days, stays mounted and keeps focus;
- the days sent Monday first, and the lead naming who and which days;
- the left-out line;
- the start line over the picked days;
- someone back on: no days, Keep active, all seven sent;
- two new people share one list, and the hint says so.

`e2e/program-builder.a11y.spec.ts` checks the dialog with days on the preview route. Run with
`pnpm --filter web e2e:local program-builder`.

## Risks / rollback

- **The live dialog asks for days before the writer stores them.** The gate prevents it, the order is
  held by the contract owner, and the guide names the trap. If it happened anyway, `invalid` closes
  the sheet and refreshes, and nothing is stored wrongly.
- **Rollback:** revert. No data or contract changes.

## Out of scope

- Days per person in one Put on.
- An athlete's days on Who's on it.
- The Change days and Move day sheets.
- A later start (P5, G1b).
- "Add alongside / Replace" (prototype only, not a G1a criterion).
- A warning in the week editor when a new day isn't in someone's days (UX S6; for the Change days PR).

## Review-response log (adversarial panel)

Lenses: `ux-reviewer` (once, all three sub-lenses, before implementation, on the proposal this plan
was drawn from) and `correctness-reviewer` (product code, on the diff). No external read: this row
of AGENTS.md → Review by risk owes none.

> Panel cost: ux 75k · 1m21s (a first run was cut off by the usage limit and re-run); correctness 104k · 3m37s.
> Models: high-stakes no · ux: opus · correctness: opus.

⚠️ This plan was committed with the code, not before it. The proposal was reviewed before
implementation; the line count put it over the plan threshold only once built.

### UX (round 1)

| #       | Critique (short)                                                  | Verdict                                         | Resolution                                                                                                                                                       |
| ------- | ----------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1      | The shortcut hid itself once all days were picked, dropping focus | **accepted**                                    | Kept mounted, `aria-disabled` once every program day is picked; a test holds that focus stays on it                                                              |
| S1      | Nothing said which workouts the pick leaves out (prototype T-06)  | **accepted**                                    | `leftOutText`: "Not in {name}'s week: Conditioning (Tue, Thu and Sat)."                                                                                          |
| S2      | Start's gate would deaden "Keep n on" for back-on-only ticks      | **accepted**                                    | The gate counts only new people; a test holds Keep active                                                                                                        |
| S3      | The refusal only in a footer that may be a screen away            | **accepted**                                    | Said in the fieldset too (invalid), and focus goes to the first open day                                                                                         |
| S4      | Shared days easy to miss with two or more ticked                  | **accepted**                                    | The lead says who and which days in one line; the hint shows from the second new person. Kept in the fieldset's description, muted, as `DaysFieldset` says hints |
| S5      | Open days read by name only                                       | **accepted**                                    | `dayLabel`: "Monday: Morning habits and Heavy A"                                                                                                                 |
| S6      | "All N program days" promises more than a fixed list              | **accepted**; the week-editor warning deferred  | The shortcut names its days, "Every program day (Mon, Tue, …)". The warning is out of scope                                                                      |
| N1–N5   | Intro, effect line, "rest", a list, a full stop                   | **accepted** (N5 moot: no new string reuses it) | `DAYS_COPY.putOnIntro`; `notTheirDay`; "rest"; a `<ul>`                                                                                                          |
| Outside | The day grid clips at 200% zoom (already so in the week editor)   | **held for tech debt**                          | A row in the sheet's Tech-Debt tab: `DaysFieldset` needs a container query at 200% zoom                                                                          |

### Correctness (round 1, on the diff)

No P0 or P1. The live path (no `changeDays`) was checked to send and show exactly what it did.

| #    | Finding (short)                                                                           | Verdict                                 | Resolution                                                                                                                            |
| ---- | ----------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| P2-1 | The start-line test passed without the day filter (Monday is the next workout either way) | **held at P2, fixed** (test only)       | It picks Wednesday; a probe with the filter removed goes red                                                                          |
| P2-2 | "Monday first" could not tell from Sunday first (Sunday is a rest day)                    | **held at P2, fixed** (test only)       | The no-workout program's case taps Sunday, then Monday, and expects `[1, 0]`                                                          |
| P2-3 | No test for the no-workout program or for back-on plus new                                | **held at P2, fixed** (tests only)      | Two cases added                                                                                                                       |
| P2-4 | With no workout on a day its checkbox read "Monday: "                                     | **held at P2, fixed** (one line)        | `dayWorkoutsLabel` names the day alone when it has no workout                                                                         |
| P2-5 | Nothing fails CI if `changeDays` is wired before the all-seven check goes                 | **held at P2, outside this PR's files** | Tech-Debt row "No test fails if changeDays is wired live while putOnAction still refuses fewer than seven weekdays" (contract-shapes) |
| P2-6 | A test title claimed a send it does not make; the e2e day locator had no `exact`          | **held at P2, fixed** (one line each)   | Renamed; `exact: true`                                                                                                                |
| Also | A picked day that became a rest day under the open sheet would still be sent              | **fixed** (one line)                    | `pickedDays` leaves rest days out                                                                                                     |
