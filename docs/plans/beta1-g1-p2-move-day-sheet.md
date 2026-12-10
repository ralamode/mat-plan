# BETA1-G1 P2 — the Move day sheet: move one of an athlete's coming workouts to another day

> Backlog: [plan.md](../plan.md) → [BETA1-G1](../plan.md#beta1-g1), chunk 4a (lane P's second PR).
> Branch: `feat/beta1-g1-p2-move-day-sheet`. Spec: [P2, P3, P4](../specs/beta-1-g1-first-invited-family.md);
> milestone: [The handoffs](../milestones/beta-1.md), crossing 1 ("The Move sheet").

## Goal

A parent on the program page can move one of an athlete's coming workouts to another day this week
or next. "Move a day" sits on that athlete's row in "Who's on it". The sheet asks which workout and
which day, says what the move will do, and sends one `moveWorkout`. It is built against the preview
route's fake. Live, nothing changes until chunk 2w wires `moveWorkout`.

The sheet is **one component that takes a move's facts and `moveWorkout`** (crossing 1), so the
integration step can mount it from the day page's workout card without a second sheet.

_Roadmap alignment (2026-12-10): advances `BETA1-G1` chunk 4a (lane P), against the pending program
view's `athletes[].occurrences`; gates crossing 1's integration step; checked against the private
roadmap, with nothing to add here._

## Acceptance

- Spec P2, the sentence this PR puts on screen, verbatim: "'Move day' **shall** move one athlete's
  one unstarted workout to today or a later day, up to `MOVE_AHEAD_DAYS` ahead, which is as far as
  the day page opens, across a week's end." Each of its refusals gets a line.
- Spec P3, its last sentence: "A reason **shall** be optional on every move, and a move with none
  **shall** be stored."
- Spec P4's first sentence is the writer's and the day page's. This sheet does not repeat it.
- **Done when:**
  - With `moveWorkout` absent, as live today, the program page is unchanged.
  - With `moveWorkout` present, as on the preview route, each started, current athlete's row shows
    "Move a day".
  - The sheet lists this program's occurrences of that athlete from today on. An entry no move can
    take (started today, first due too long ago) is text with why. A moved one says where it came
    from.
  - "Move to" lists today to today + `MOVE_AHEAD_DAYS`. A day the write would refuse is text with
    the reason. Every other day is a choice, with what is on it.
  - A reason is optional. With none picked, none is sent.
  - A success closes the sheet, refreshes the page and says what moved and how to put it back.
  - A refusal from a stale page reloads it and says nothing was moved. A refusal the sheet can act on
    keeps the sheet open and marks the refused day.
  - The sheet meets the a11y bar at 360px and at 200% zoom (195px).

## Scope, and the split

The prototype's sheet (`moveSheet`, `docs/prototypes/beta-1/index.html`) carries more than one PR
should. Lane P ships it in three:

| PR                            | What                                                                                                                                                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P2a (this)**                | The sheet, for occurrences on today or later, on "Who's on it". The optional reason. The refusal lines. The success line names the way back ("use Move a day again").                                                                     |
| P2b                           | The success line's **Move back** button (P2's toast rule, from the receipt's `fromDay`, or `canMoveBack` on the re-read entry for a move home), and the rows' "Moved: …" lines.                                                           |
| P3 (the missed-workout sheet) | Occurrences before today: "not logged", "It can move until …", the missed-workout entry point lane L hands a slot for. A parent who came to move yesterday's workout finds nothing here until then. P3 is owed by `moveWorkout`'s Gate B. |

Change days is its own PR (P2's other half). The sheet's link to it arrives with it.

## The gate

The trigger shows only when the page's actions carry `moveWorkout`, as #981 gated the day chooser on
`changeDays`. Live, `PROGRAM_ACTIONS` (`app/programs/actions.contract.ts`) has no `moveWorkout` until
chunk 2w. The preview's fake carries it (`app/design/program/fakes.ts:1346`) and answers by
`decideMove`.

- **Nothing outside the sheet's content reads `occurrences`.** The pending-render proof
  (`app/design/program/pending-render.test.tsx`) renders the program screen with and without
  `athletes[].occurrences` and requires the same HTML. Its actions are `Required<ProgramActions>`
  (`fakes.ts:779`), so the trigger shows in both renders. It reads only `since` and `lastDay`, which
  are not in `G1_READ_PATHS`. The sheet's content is portalled and unmounted while closed
  (`components/ui/sheet.tsx:490`). So the proof holds without an edit to that file, which is the
  contract owner's. **The tempting regression:** hiding or disabling the trigger when the list is
  `[]`, or a count in its label. The guide records the rule.
- **Absent `occurrences` is "not known yet"** (the field's docblock, `program-shapes.ts`). The sheet
  then says it can't list the workouts yet and shows Close only. It never reads absent as "nothing
  coming up".

**Rejected:** gating on `occurrences` being present (it changes the pending render, and the read and
the writer land together in 2w); a flag on `ProgramActions` (a contract edit after the freeze,
duplicating `moveWorkout`).

## Where the trigger goes

"Move a day" goes on each row whose athlete has started (`since <= today`) and has no last day
(`lastDay === null`), as the prototype (`programScreen`: `cur`, and no `tail.to`). An athlete whose
start is still to come gets none, though the write would take their move: the prototype offers them
Change days instead, which comes with that PR.

- **Its name:** visible "Move a day" (`MOVE_COPY.moveADay`), with `aria-label` "Move a day for
  {name}" (`moveADayLabel`), so the spoken name starts with the visible words (WCAG 2.5.3) and two
  rows don't read alike. `MOVE_COPY.moveDay` ("Move day") stays the day card's word (lane L, spec
  D12).
- **Its place.** `Button` is `text-sm` with `px-2.5`, `shrink-0`, `whitespace-nowrap`
  (`components/ui/button.tsx:21,42`): "Move a day" is about 92px and "Take off" about 77px, with
  `gap-2` 177px. The row's inside at 360px is 360 − 32 (page) − 32 (row `px-4`) − 2 (border) =
  294px, which leaves a name about 109px. So **when the trigger shows, the row's controls go on
  their own line under the name**: a wrapper `flex flex-wrap items-center justify-between gap-x-6
gap-y-4 basis-full sm:basis-auto`, and the `<li>` gains `flex-wrap` (only when the trigger shows):
  on a row that does not wrap, `basis-full` would squeeze the `flex-1 min-w-0` name block to nothing. At 200% zoom on a 390px phone (195px, inside 129px) the two buttons
  wrap onto two lines rather than overflow.
- **Away from Take off.** Take off has no confirm (`whos-on-it.tsx`' docblock). "Move a day" starts
  the line and Take off ends it (`justify-between`) below `sm`. At `sm` and up the wrapper shrinks to
  its content and `justify-between` does nothing, so `gap-x-6` (24px) keeps them apart there, and
  `gap-y-4` (16px) when they stack at 200% zoom. A slip off one does not land on the other at any
  width.
- Without `moveWorkout` the row is unchanged.

**Rejected:** the prototype's "More" disclosure (it hides Take off, a shipped control, behind a new
tap; it earns its place once Change days and Switch join it); an icon button (a parent on a gym
floor needs the words).

## The sheet

`MoveDaySheet` (`components/program-builder/move-day/move-day-sheet.tsx`) on the shared `Sheet` and
`SheetFormFooter` (`components/ui/`), as Put on and Copy are.

**Props (crossing 1's interface):**

```ts
type MoveDaySheetProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Where focus goes when the sheet closes after a success or a Cancel: the trigger. */
  returnFocusTo: RefObject<HTMLElement | null>;
  /** Where it goes after a stale answer, since the row may leave with the refresh: the heading. */
  staleFocusTo: RefObject<HTMLElement | null>;
  athlete: { profilePublicId: string; name: string };
  today: string; // the view's ISO day
  /** The athlete's whole list, every program: a destination row counts the whole day. */
  occurrences: readonly Occurrence[] | undefined;
  /** One program's entries (program page), or one occurrence, fixed (the day card). */
  from: { programPublicId: string } | { workoutPublicId: string; firstDueDay: string };
  moveWorkout: (input: MoveWorkout) => Promise<MoveWorkoutResult>;
  /** Called from `Sheet`'s `onReturned`, once focus is back: the caller says the line. */
  onDone(done: { line: string; stale: boolean }): void;
};
```

The day card's entry (a fixed `from`) is built and tested with one case now, so the integration step
passes props and adds no code here. Lane L imports nothing of lane P's; the integration step does.

**Title:** from a program's row, "Move one of {name}'s days"; with a fixed `from`, "Move {workout}".
The athlete is in the title, which is what the dialog's name announces (`Sheet` has no subtitle
slot, `sheet.tsx:492`).

**Its parts, top to bottom.** The words go in `move-copy.ts`.

1. **The skip line:** "Just skipping it? Leave it unlogged. Nothing after it moves." (prototype
   `move.skip`, I-01).
2. **Which day** (`<fieldset>`; not rendered with a fixed `from`). It lists `from`'s entries with
   `onDay >= today`, in the list's order (`occurrencesSchema`'s docblock).
   - A radio's name is "{day}, {workout}". On a moved one, its description is "moved from {day}".
   - Days read "Today, {date}", "Tomorrow, {date}", then "{date}" (`formatDayShort`; prototype
     `dayLabel`).
   - **Text, never a radio** (prototype A-01):
     - today's started entry: "{workout} · started today, so it stays";
     - an entry first due before today − `MISSED_MOVE_WINDOW_DAYS`: "{workout} · first due {day},
       too long ago to move". `occurrenceSchema`'s docblock says such an entry is listed and too old,
       and `judge` refuses every move of it (`schedule-rules.ts:190`).
   - **When no entry can move:** "{name} has nothing else coming up on this program this week or
     next." (or "nothing coming up" when nothing is listed at all).
   - **With exactly one entry that can move,** it is picked already. A text entry beside it doesn't
     count.
3. **Whose day** (one line, once a workout is picked): "Only {day} moves. {name}'s other {weekday}s
   stay as they are." On a moved one: "This is the workout from {home}, already moved to {day}." Its
   earlier reason, when it has one: "Its earlier move gave a reason: {reason}."
4. **Move to** (`<fieldset>`): today to today + `MOVE_AHEAD_DAYS`, under "This week" and "Next week"
   (Monday weeks, `localWeekStartIso`). A radio's name is the day; its hint is its description. The
   first matching kind wins; the write's refusals come first, as text (`judge`):
   1. **the day it is on now:** text, "{workout} is here now.";
   2. **another occurrence of the same workout on it** (a move home included): text, "Already has
      {workout}." (`already_on_day`, `schedule-rules.ts:200`);
   3. **its home, when it is not offered:** a first move (`fromDay === firstDueDay`) without
      `canMoveBack`: text, "Its own day, but {workout} isn't due there any more." `canMoveBack` is
      advisory (its docblock), so a chained move's home is offered and the write decides;
   4. **its home:** a radio, "Its own day. Choosing it puts the workout back." It is never capped
      (P3);
   5. **at the cap:** text, "Already takes {MAX_MOVED_ONTO_DAY} moved workouts, the most one day
      takes." Counted as entries on it with `onDay !== firstDueDay`. The known gap is the shape's
      (P43): the write may still answer `limit_reached`, which marks the day (below);
   6. **refused in this sheet** while it was open: text, with that answer's line. A `limit_reached`
      marks the day (the cap is per day); a home's `not_scheduled` marks that workout's home only
      (workout, first due day, day), so another workout can still take the day;
   7. **nothing on it:** a radio, "Rest day";
   8. **a started entry on it** (only today can have one): a radio, "Has {workouts}, with logged work
      that stays as logged.";
   9. **otherwise:** a radio, "Has {workouts}. {n} workouts show that day." No position is named.
      `occurrencesOn` orders by program first (`dueness.ts:254-278`), so "last" would be false.
5. **"{programs} stays on {from}."**, a plain line under Move to, only when the athlete has another
   program's workout on the from-day. The prototype's effect callout and its 7-day preview strip are
   dropped: without the strip the callout repeats the footer's lead.
6. **Why it's moving (optional):** one native `<select>` after Move to, "No reason" first and
   selected, then `MOVE_REASONS`' five labels (as `copy-dialog.tsx:319` picks one of N). "No reason"
   sends no `reason`. It keeps its value when the workout or the day changes. **Rejected:** the
   prototype's radios under the picked day (I-02). The prototype showed them only for a required
   reason on an old missed workout (`needsReason`). On every move, at 360px, they would be ~300px
   that jump to each newly picked day. Also rejected: the prototype's rule that an old workout needs
   a reason (spec § Delta 2 made it optional, and this PR lists no past occurrence).
7. **Footer:** lead "{name}: {workout} on {to}, not {from}. This once." plus "Reason: {reason}." when
   one is picked. Action "Move to {day}" ("Move" before a day is picked). Cancel.
   - **No footer** (`Sheet`'s full-width Close, `sheet.tsx:425-438`) when `occurrences` is absent or
     no entry can move, and when refusals have marked every day in Move to ("No day this week or
     next can take it now.").

**Picks.** Opening clears every pick (and pre-picks the only movable entry). Changing the workout
clears the day and the message and keeps the reason. A pick the current rows no longer offer (the
data changed under the open sheet) is dropped.

**Submitting.**

- No workout: "Pick which day to move." No day: "Pick a day to move it to." Each is said on its
  fieldset (`aria-invalid` + `aria-describedby`, as `DaysFieldset`'s `error`,
  `days-label-fields.tsx:120-125`) and in the footer, and focus goes to the fieldset's first radio.
- Otherwise one `moveWorkout` with `{ clientId, profilePublicId, workoutPublicId, firstDueDay,
toDay, reason? }`, guarded by `if (pending) return` (`aria-disabled` does not stop a click), the
  action `aria-disabled` while pending.
- **`clientId`** is `newId()` (`copy-dialog.tsx:110`). **One rule:** it is renewed on every opening,
  on any change to the workout, the day or the reason, and after any answer but `retry` or a throw.
  A retry resends the identical input, so the writer's replay answers it once (its step 4 runs
  before the horizon, so a retry across midnight still gets its receipt). If a lost answer had in
  fact stored the move, a changed reason is a new request that finds the workout already on that
  day: it stores nothing, and the success line (below) says nothing changed, adding "The reason
  wasn't saved." when one was picked. The success line never repeats a reason.
- `useAttempt` drops an answer that lands after Cancel. A late **success** still refreshes the page,
  since the move was stored.

**Answers** (`MOVE_REFUSAL_COPY: Record<MoveWorkoutRefusal, (ctx) => { line; then }>`, the shape
`move-copy.ts`' docblock and chunk 0 plan P40 name; a new refusal word is a compile break). `stale`
means: close, refresh, focus the section's heading (Take off's stale path, `whos-on-it.tsx:96-101`,
since the row may leave), and say the line from `onReturned`.

| Answer                                                                                | Line                                                                                                | Then                                            |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `ok`, `fromDay !== toDay`                                                             | "Moved {workout} to {to}. To put it back, use Move a day again." (from the receipt's days)          | close; refresh; focus the trigger               |
| `ok`, `fromDay === toDay`                                                             | "{workout} is already on {to}. Nothing changed." (step 7 wrote nothing)                             | close; refresh; focus the trigger               |
| `ok`, a move home (`toDay === firstDueDay`)                                           | "{workout} is back on {to}."                                                                        | close; refresh; focus the trigger               |
| `retry`, a throw                                                                      | "Couldn't save the move. Check the connection and try again."                                       | stay; all kept; focus the action                |
| `limit_reached`                                                                       | "{to} already takes {MAX_MOVED_ONTO_DAY} moved workouts, the most one day takes. Pick another day." | stay; mark the day; focus Move to's first radio |
| `not_scheduled`, a move home                                                          | "{workout} isn't due on its own day any more. Pick another day."                                    | stay; mark the day; focus Move to's first radio |
| `started`                                                                             | "{workout} has been started, so it stays on {day}. Nothing was moved."                              | stale                                           |
| `past_day`                                                                            | "The day has changed since this page opened. It now shows today; nothing was moved."                | stale                                           |
| `not_found`, `invalid`, `already_on_day`, `out_of_window`, `not_scheduled` (not home) | "{name}'s week changed somewhere else. It now shows the latest; nothing was moved."                 | stale                                           |
| `moved_home`                                                                          | "It's already back on its own day. Nothing changed."                                                | stale                                           |

Each of `started`, `past_day`, `already_on_day` and `out_of_window` can reach the sheet only from a
stale page, now that the sheet offers no choice the write is sure to refuse: a reload shows the
truth. `limit_reached` and a home's `not_scheduled` are the two the shape cannot predict (P43,
RG45), so a reload would offer the same day again; the sheet marks it instead (`copy-dialog.tsx`'
`toRefused`, lines 106-107). Marked days are kept until the sheet closes.

**Focus.** On a stale answer the sheet sets its own state to stale before it closes, and passes
`Sheet` `staleFocusTo` (the section's heading) instead of `returnFocusTo` (the row's "Move a day"
button, which survives a move). The caller cannot do it: it learns why the sheet closed only in
`onDone`, after `Sheet` has already focused its target (`sheet.tsx:519-527`). `onDone` runs from `Sheet`'s `onReturned`, never in the closing tick, because the page is
`aria-hidden` while the sheet is open (`sheet.tsx:45-49`; Put on, `put-on-dialog.tsx:321-322`).

## File-by-file changes

| Path                                                          | Change | What and why                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components/program-builder/move-day/move-day-model.ts`       | NEW    | Pure: `whichEntries(occurrences, from, today)` (each a choice or text, with why), `targetRows(occurrences, picked, today, refused)` (one row per day: its kind, week and words' inputs), `stillOn(occurrences, from, picked)`. No React: the rules are tested as data.                                                                                      |
| `components/program-builder/move-day/move-day-model.test.ts`  | NEW    | Each row kind and its precedence (home with the workout on it is "already has"); the cap with `MAX_MOVED_ONTO_DAY`; the too-old and started entries; the home not offered; weeks from a Monday and across a Sunday; a fixed `from`.                                                                                                                         |
| `components/program-builder/move-day/move-day-sheet.tsx`      | NEW    | The sheet above.                                                                                                                                                                                                                                                                                                                                            |
| `components/program-builder/move-day/move-day-sheet.test.tsx` | NEW    | Below.                                                                                                                                                                                                                                                                                                                                                      |
| `components/program-builder/move-copy.ts`                     | EDIT   | `MOVE_COPY.moveADay`, `moveADayLabel`, the sheet's words, `MOVE_REFUSAL_COPY`, and an interim copy of the reason labels with a pointer: `MOVE_REASON_LABELS` lands beside `MOVE_REASONS` in `packages/shared/src/program/schedule.ts` (re-exported from `values.ts`, by the contract owner), and this copy is deleted then (board answer programs-pages-3). |
| `components/program-builder/whos-on-it.tsx`                   | EDIT   | A `moveWorkout` prop; the trigger and the controls' line; one `MoveDaySheet`, keyed by the athlete it was opened for; the trigger refs for `returnFocusTo`; `onDone` to `onStatus`.                                                                                                                                                                         |
| `components/program-builder/program-screen.tsx`               | EDIT   | Passes `actions.moveWorkout`.                                                                                                                                                                                                                                                                                                                               |
| `components/program-builder/program-screen.test.tsx`          | EDIT   | No trigger without `moveWorkout`; one per started, current athlete with it, named for them; none for a start still to come or a last day.                                                                                                                                                                                                                   |
| `e2e/program-builder.a11y.spec.ts`                            | EDIT   | On `/design/program?screen=program&fixture=occurrences-two-programs`: the open sheet with a day picked at 360px (axe, tap targets, in-sheet overflow), and the rows with the trigger at 360px (the name's box above the controls') and at 195px (no overflow).                                                                                              |
| `scripts/screenshot-ephemeral.ts`                             | EDIT   | Append `move-day` after `put-on-days` in `STATES` (null) and `INTERACTIONS` (rule/screenshot-states; outside the lane's list, named in the PR).                                                                                                                                                                                                             |
| `docs/features/program-builder.md`                            | EDIT   | File map rows. Invariants: the gate, and nothing outside the sheet reads `occurrences`; a day the write is sure to refuse is text. Traps: "full" is the shape's count, not the cap's (P43); the sheet's text rows (A-01) differ from the day chooser's `aria-disabled` boxes.                                                                               |

Not touched: `packages/shared/src/program/**`, `app/design/program/**`, `app/programs/actions*`,
`components/ui/**`, `lib/constants.ts` (the contract owner's).

## Decisions

- **Only today and later in this PR** (the split above).
- **The destination rows read the whole list, every program** (`occurrencesSchema`'s docblock, P42).
- **"Logged" on a destination is read from `started` only.** The program page's read holds no rows,
  so this is the P43 gap the shape names ("unless chunk 4a reads today's `DayPlan` as well (owed)").
  It touches only today, and the write's `started` answer reloads. Reading today's `DayPlan` here
  would need a DAL read, which is the contract owner's: held as a Tech-Debt row, not done here.
- **Words:** the prototype's, adapted where it said "two weeks" (`MOVE_AHEAD_DAYS` is 6: "this week
  or next"). Its "Show a later day" is dropped: seven rows fit.

## Test plan

- `move-day-model.test.ts`: as in the table.
- `move-day-sheet.test.tsx`, against `createFakeProgramActions` over `occurrences-two-programs`:
  - pick, move, the input sent (`toEqual`, so a stray `reason` fails); with a reason picked, it is
    sent;
  - **the way back:** move, re-render from the fake's re-derived occurrences, the entry reads "moved
    from", the home row is offered, the move home answers `ok`, the entry is not moved any more;
  - **the cap:** two moves onto one day through the fake, re-render, that day is text;
  - the two "Pick" lines on their fieldsets, and focus;
  - changing the workout clears the day; reopening clears the picks;
  - absent `occurrences`, and nothing to move: Close only;
  - a fixed `from`: no "Which" step, the title names the workout;
  - with a stub `moveWorkout`: each answer's line and whether it stays, marks or goes stale; a
    `fromDay === toDay` success; a double tap is one call; a success after Cancel still refreshes
    and says nothing;
  - `clientId`: renewed on a new pick, a reason change and a reopen; kept on a retry;
  - focus after close: the trigger on success, the heading on a stale answer.
- `program-screen.test.tsx`: the trigger's gate and name.
- `e2e/program-builder.a11y.spec.ts`: as in the table. Run with
  `pnpm --filter web e2e:local program-builder`.
- The pending-render proof is unchanged and must stay green.

## Risks / rollback

- **The trigger goes live when 2w wires `moveWorkout`, perhaps before P2b's Move back.** The success
  line names the way back (Move a day again, onto "Its own day"), and the round-trip test holds it.
  The order (P2b before or with the wiring) goes on the board.
- **A day offered that the write refuses** (the P43 cap gap, a home no longer due): the line says
  why, the sheet stays open and marks the day. Nothing is stored.
- **A double tap, or a retry:** one `clientId`, so the writer's replay answers once.
- **Rollback:** revert. No data or contract change.

## Out of scope

- Move back, and the rows' "Moved: …" lines (P2b).
- Occurrences before today, and the missed-workout sheet (P3).
- Change days, and the sheet's link to it.
- The 7-day preview strip.
- Mounting the sheet on the day page (crossing 1's integration step).
- Reading today's `DayPlan` on the program page (the P43 "logged" gap).

## Review-response log (adversarial panel)

Lenses (AGENTS.md → Review by risk): `ux-reviewer` three times before implementation (a new flow: 1
interaction and first run, 2 a11y and 360px, 3 trust and data entry), and `correctness-reviewer`
(product code), on this plan now and on the diff later. No external read: no row this change
matches owes one.

> Panel cost: ux-1 102k · 3m16s; ux-2 123k · 4m38s; ux-3 107k · 3m39s; correctness 144k · 5m33s.
> Models: high-stakes no · ux ×3: opus · correctness: opus.

The draft's three open questions were answered: a day that already has the workout is text (UX1 B1,
UX3 2, C2); "No reason" stays a default, now in a select (UX1 S1, UX3); the one movable entry is
pre-picked, and never the day (UX1, UX3).

### UX 1 — interaction and first run (round 1)

| #   | Critique (short)                                                   | Verdict      | Resolution                                                                    |
| --- | ------------------------------------------------------------------ | ------------ | ----------------------------------------------------------------------------- |
| B1  | A day that already has the workout is offered, then always refused | **accepted** | Text, "Already has {workout}."; it wins over "its home"                       |
| S1  | Six reason radios under the picked day on every move, jumping      | **accepted** | One `<select>` after Move to, "No reason" first                               |
| S2  | Changing the workout keeps a day that may now be its source        | **accepted** | It clears the day and the message, keeps the reason; tested                   |
| S3  | Move a day 8px from Take off, which has no confirm                 | **accepted** | `justify-between`: Move a day starts the line, Take off ends it               |
| S4  | The effect callout repeats the pinned footer                       | **accepted** | Dropped; "{programs} stays on {from}." is a plain line when it applies        |
| S5  | No footer state for nothing to move or not known yet               | **accepted** | No footer (Close only); "nothing else coming up" when only text rows are left |
| N1  | Title unspecified; a fixed `from` still renders "Which"            | **accepted** | Titles set; no "Which" step with a fixed `from`                               |
| N2  | Name the day-label format                                          | **accepted** | "Today, {date}", "Tomorrow, {date}", then the date                            |
| N3  | Which key carries "Move a day" and "Move day"                      | **accepted** | `moveADay` (the row), `moveDay` (the day card)                                |

Re-check (medium): all nine fixed. New SHOULD: at ≥640px `justify-between` does nothing and the
buttons sit 8px apart; new NIT: stacked at 200% zoom, 8px. **Both accepted:** `gap-x-6 gap-y-4` at
every width.

### UX 2 — a11y and 360px (round 1)

| #   | Critique (short)                                                         | Verdict                     | Resolution                                                                                       |
| --- | ------------------------------------------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------ |
| B1  | No `returnFocusTo`; the line said in the closing tick; stale focus wrong | **accepted**                | The prop; `onDone` from `onReturned`; success → the trigger, stale → the heading; tested         |
| S1  | Every trigger has one name; the sheet's name never says who              | **accepted**                | `aria-label` "Move a day for {name}"; the athlete in the title                                   |
| S2  | Width math at 16px, not 14px; overflows at 200% zoom                     | **accepted**                | Math corrected; the wrapper itself wraps; a 195px check in the e2e                               |
| S3  | Radio names repeat in "Which" and are sentences in "Move to"             | **accepted**                | "Which": "{day}, {workout}"; "Move to": the day, its hint as the description                     |
| S4  | "Pick" lines not on their fieldset; refusal focus on an unchecked radio  | **accepted**, focus amended | On the fieldset with `aria-invalid`. A refused day is now text, so focus goes to the first radio |
| S5  | Nothing-to-move states still offer Move, with no focus target            | **accepted**                | No footer: `Sheet`'s Close                                                                       |
| S6  | The reason group fills the list at 360px and jumps                       | **accepted** (as UX1 S1)    | The select replaces the group                                                                    |
| N1  | Text rows (A-01) vs the day chooser's `aria-disabled` boxes              | **accepted**                | Named in the guide's traps                                                                       |
| —   | A `role="group"` per week                                                | **rejected**                | Seven days never repeat a weekday; revisit if `MOVE_AHEAD_DAYS` grows                            |

Re-check (medium): seven of eight fixed. **New SHOULD 1, accepted:** the caller had no moment to
repoint focus before a stale close; the sheet takes `staleFocusTo` and picks it itself. **New SHOULD
2, accepted:** the `<li>` gains `flex-wrap` when the trigger shows, and the e2e asserts the name is
above the controls. **NIT, accepted:** every day marked → Close only, with the line. Its 640px note
was UX1's re-check SHOULD, fixed there.

### UX 3 — trust and data entry (round 1)

| #   | Critique (short)                                                           | Verdict                  | Resolution                                                                                          |
| --- | -------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------- |
| 1   | Live before Move back with no named way back                               | **accepted**             | The success line names it; a round-trip test; a Risks line; the order goes on the board             |
| 2   | A day that already has the workout should be text                          | **accepted** (as UX1 B1) | —                                                                                                   |
| 3   | A too-old entry and a home no longer due loop through a reload             | **accepted**             | Both are text in the model; tested                                                                  |
| 4   | `started`, `limit_reached`, `past_day` keep a choice that is refused again | **accepted**             | `started`, `past_day` go stale; `limit_reached` marks the day                                       |
| 5   | "Close this and look again" after the app already did                      | **accepted**             | One stale line: "{name}'s week changed somewhere else. It now shows the latest; nothing was moved." |
| N6  | A reopen keeps the last pick                                               | **accepted**             | Opening clears the picks                                                                            |
| N7  | A reason change after a lost answer is silently not stored                 | **accepted**             | The `clientId` rule; the success line never repeats a reason                                        |

Re-check (medium): all seven hold, no new BLOCKING or SHOULD. Two NITs, **both accepted:** a move
home says "{workout} is back on {to}."; a nothing-changed answer after a reason was picked adds "The
reason wasn't saved."

### Correctness (round 1, on the plan)

No P0. Three probes against the fixture (`decideMove`, `applyMove`, `scheduleKeys`) settled findings 1–3.

| #    | Finding (short)                                                                   | Verdict                    | Resolution                                                                                   |
| ---- | --------------------------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------- |
| P1-1 | A too-old entry is offered; `out_of_window` reloads into it                       | **holds (P1)**             | Text in "Which"; `out_of_window` is stale-only                                               |
| P1-2 | A day that already has the workout is offered                                     | **holds (P1)**             | Text; `already_on_day` is stale-only                                                         |
| P1-3 | "{workout} last" is false on the fixture (third of four)                          | **holds (P1)**             | No position named                                                                            |
| P1-4 | `past_day` and `started` should go stale, not stay                                | **holds (P1)**             | Stale; `limit_reached` and a home's `not_scheduled` mark the day                             |
| P1-5 | `clientId` renewal unspecified for a reason change, reopen, a replay              | **holds (P1)**             | One rule, four tests                                                                         |
| P1-6 | Tests that can't fail, and branches no test reaches                               | **holds (P1)**             | `toEqual` on the input; the cap through the fake; the missing cases added                    |
| P2-7 | A `fromDay === toDay` success is reported as a move                               | **held at P2, fixed here** | Its own line; `onDone`'s days come from the receipt                                          |
| P2-8 | "Its home" listed before "already has"                                            | **held at P2, fixed here** | The order follows `judge`                                                                    |
| Also | `{n}` from the sheet's count; the trigger's label; a late success; starts to come | **accepted**               | `MAX_MOVED_ONTO_DAY`; `moveADay`; a late success refreshes; said in "Where the trigger goes" |

Re-check (medium): every finding holds, no new P0 or P1; kind 3's `canMoveBack` rule checked against
`schedule-rules.ts:294-303` and `day-shapes.ts:221-222`. Three new P2s, **all fixed here** (one line
each): a home's `not_scheduled` mark is keyed by its workout, not the day alone; the row order is
worded as "the write's refusals first", since `judge` checks `not_scheduled` before
`already_on_day` and both rows are text; a test for a late success after Cancel.
