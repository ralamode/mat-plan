# BETA1-G1 P2b — Move back after a move, and the rows' "Moved" lines, on the program page

> Backlog: [plan.md](../plan.md) → [BETA1-G1](../plan.md#beta1-g1), chunk 4a (lane P's third PR).
> Branch: `feat/beta1-g1-p2b-move-back`. Spec: P2's toast rule and § The way back
> ([spec](../specs/beta-1-g1-first-invited-family.md)); milestone: [The handoffs](../milestones/beta-1.md),
> crossing 1. Follows [P2a's plan](./beta1-g1-p2-move-day-sheet.md) § "Scope, and the split".

## Goal

After a parent moves a workout on the program page, the page's status bar says whose workout moved,
from which day to which, and offers **Move back**, which puts it back with one tap. Each athlete's row
in "Who's on it" lists this program's moved workouts from today on: "Moved: Heavy B, Mon, Nov 16 →
Wed, Nov 18". Built against the preview route's fake. Live, nothing changes until chunk 2w wires
`moveWorkout` (and with it the read's `occurrences`).

_Roadmap alignment (2026-12-10): advances `BETA1-G1` chunk 4a (lane P), the P2 split's second half;
gates the wiring order "P2b before or with 2w's `moveWorkout`" (P2a plan § Risks); checked against
the private roadmap, with nothing to add here._

## Acceptance

- Spec P2, verbatim: "The toast **shall** offer Move back after a move whose `from_day` is today or
  later, and after a missed workout's move whose `from_day` is its first due day and still inside
  `MISSED_MOVE_WINDOW_DAYS`. Move back **shall** send a plain `moveWorkout` to that day. Both toasts
  **shall** decide it the same way: a move home's from the re-read entry's `canMoveBack`, a plain
  move's from the receipt's `fromDay` (§ Delta 6, decision 10). Otherwise the toast **shall** offer
  none, and it **shall** offer none when that day is home and W is no longer regularly due there."
- **Done when:**
  - With `moveWorkout` absent (live today) the page is unchanged, and with `occurrences` absent no
    row shows a "Moved" line.
  - After a move whose receipt's `fromDay` is not the first due day and is today or later, the bar
    says "Moved {name}'s {workout} from {from} to {to}." and shows **Move back**, in one update.
  - After a first move (its `fromDay` is the first due day), the line waits for the re-read: it is
    reported with Move back once the matching entry carries `canMoveBack`, and without it (with
    P2a's "To put it back, use Move a day again.") once the matching entry lacks it or 4 s pass.
  - A receipt whose `fromDay` equals its `toDay` offers none (the sheet's own line, unchanged).
  - Move back sends `{ clientId, profilePublicId, workoutPublicId, firstDueDay, toDay:
receipt.fromDay }`, no reason; the `clientId` is minted once per offered move. A success says
    where it is now; a retry keeps the same button, focused, with the same `clientId`; a refusal says
    why and drops it; a stale answer reloads.
  - Any other message on the bar removes the button.
  - Each row lists this program's moved entries from today on, workout's own day → where it is.
  - The bar with the button, and a row with two "Moved" lines, meet the a11y bar at 360px and 195px;
    at 195px the button sits under the line.

## The decision: one pure function

`moveBackOffer` in `move-day/move-day-model.ts`, the spec's rule as data. Three answers, because a
first move's offer is not known until the re-read:

```ts
export type MoveBackOffer = { kind: 'yes'; toDay: string } | { kind: 'no' } | { kind: 'wait' };
/** Spec P2's toast rule; `dayMoveSchema`'s docblock (`day-shapes.ts:210-229`). */
export function moveBackOffer(
  request: { workoutPublicId: string; firstDueDay: string },
  receipt: { fromDay: string; toDay: string },
  occurrences: readonly Occurrence[] | undefined,
  today: string,
): MoveBackOffer;
```

1. `receipt.fromDay === receipt.toDay` → `no`.
2. `receipt.fromDay === request.firstDueDay` (Move back would be a move home): the entry with the
   request's `workoutPublicId` and `firstDueDay`, `fromDay === receipt.fromDay` and `onDay ===
receipt.toDay`. Found with `canMoveBack` → `yes`; found without → `no`; not found (the list from
   before the move, or absent) → `wait`. The missed workout's window and "still due at home" are
   facts the flag carries (`schedule-rules.ts:289-304`). From the program page a first move's
   receipt never matches the list from before the move: that list has the entry on its first due
   day with no `fromDay` (correctness N4, accepted as reasoned, with a test).
3. Otherwise (a plain Move back): `yes` with `receipt.fromDay` when it is today or later
   ("never a past day", `day-shapes.ts:220`), else `no`.

**Where it lives.** "Both toasts decide it the same way" (spec decision 10). Crossing 1 mounts this
sheet on the day card too, and the sheet hands out what the offer needs through `onDone` (below), so
the integration step gives the day page's toast this function, with no second copy. It reads only
shared shapes, so moving it beside `canMoveBack` in `schedule-rules.ts` later is a cut-and-paste;
that file is the contract owner's (lane/contract-shapes/scope). **Rejected:** a copy per surface (the
"same way" rule would rest on review).

## The sheet hands out the move

`MoveDaySheetProps.onDone` gains an optional `moved`, set on every success with `fromDay !== toDay`:

```ts
onDone(done: {
  line: string;
  stale: boolean;
  moved?: { workoutPublicId: string; firstDueDay: string; workout: string; fromDay: string; toDay: string };
}): void;
```

The sheet's own `line` is unchanged (the day card's integration may use it). The program page, given
`moved`, writes its own line (below) and ignores `line`.

## The bar: a line and an action, set together

`status-line.tsx` (lane P's):

- `Status` becomes `{ message, tone, action? }`, with `StatusAction = { key: string; label: string;
name: string; pendingLabel: string; pendingName: string; run(): Promise<void> }`.
- `report(message, tone?, action?)` sets the line and the action **in the same updates**: the
  cleared frame already carries the new action, so an action passed again with the same `key` keeps
  its button's DOM node (and focus) across a new line. `report` stays `useCallback(..., [])`; no
  effect attaches anything later. Any report without an action removes the button. (Correctness B1,
  S1; UX1 S2; UX2 B2.)
- `ProgramScreen`'s bar always renders the same wrapper, `@container` → `flex items-center gap-3
@max-xs:flex-col @max-xs:items-stretch`, with `StatusLine` always its first child (so the live
  region is never remounted when an action appears; UX2 S1) and the button only when there is an
  action. The line takes `min-w-0 grow basis-0`; the button `shrink-0 min-w-28` (wide enough for
  "Moving back…", so the line does not reflow while pending; UX2 N1).
  - **360px:** the bar's inside is 360 − 2×16 = 328px (`PAGE_COLUMN_BOX_CLASS`'s `px-4`), over 20rem,
    so the button (`min-w-28`, 112px) sits beside the line, which keeps 328 − 12 − 112 = 204px, about
    180px of text after the banner's `px-3`.
  - **195px** (200% zoom on a 390px phone): 163px, under 20rem, so the row stacks: the line full
    width, the button under it (the pattern `sheet-form-footer.tsx:62-65` already uses; UX2 B1).
- `StatusActionButton` (in `status-line.tsx`): `variant="outline"`, `PENDING_CLASS`; visible
  `label`/`pendingLabel`, `aria-label` `name`/`pendingName`; an `inFlight` ref guards a second tap
  (`aria-disabled` does not stop a click; correctness S4); it awaits `run()`.
- **The bar never covers the focused control** (UX2 S3, and its round-2 P1). The page's fixed
  `scroll-mb-28` (`program-screen.tsx:59`) becomes the bar's measured height: a `ResizeObserver` on
  `barRef` sets `--status-bar-h` on the screen's root with `style.setProperty` (as `sheet.tsx:272`
  does; never in server-rendered markup, which the production CSP's `style-src` would block), and focusable children take
  `scroll-mb-[calc(var(--status-bar-h,7rem)+0.5rem)]`, so every scroll the browser does to show a
  focused control clears the bar at its real height (the 7rem fallback is today's value, before the
  first measure). The same observer, **only when the measured height rises above the last one it
  recorded** (so never on its first callback), runs the "never under the bar" step that ends
  `holdUnderThumb` (`ui/use-attempt.ts:59-64`) on the focused element: if its bottom is below the
  bar's top, scroll by the difference plus 8px. **It returns early** unless the focused element is
  an `HTMLElement` other than `document.body`, outside the bar (`barRef.current.contains(el)`) and
  outside any dialog (`el.closest('[role="dialog"]')`, a fixed overlay the page's scroll does not move):
  `<body>`'s bottom is the document's, and Move back sits in the bar, so either would scroll the page
  for nothing (UX2 round-3 P1). `components/ui/**` is the contract owner's, so
  that step is a four-line `keepAboveBar` in `program-screen.tsx`, and a Tech-Debt row asks to share
  it with `holdUnderThumb`. This also closes the older #468 gap, so that row is not filed.
- The workout editor's bar passes no action; its call sites are unchanged.

**Rejected:** the button on the athlete's row (a third 44px control in a row beside Take off, which
has no confirm; at 360px the row's controls already take their own line; and the spec names the
toast; UX1 N1); a separate floating toast (two live regions); the sheet staying open with Move back
inside it (a dismiss step on every move, and almost every move is wanted); an `offer(id, action)`
attached from an effect (it loops, and cannot keep a retry's button; the panel's B1/S1).

## The lines

All in `move-copy.ts`; `{name}'s` uses the typographic apostrophe, as the sheet's title does.

| When                                | Line                                                                                                                                                       | Tone   | Action |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| A move, Move back offered           | "Moved {name}’s {workout} from {from} to {to}." + spoken only: "Move back is at the bottom of the screen."                                                 | status | yes    |
| A move home from the sheet, offered | "{name}’s {workout} is back on {to}, not {from}." + spoken only, as above; the button reads "Move to {from}"                                               | status | yes    |
| A move, none offered (`no`, or 4 s) | "Moved {name}’s {workout} from {from} to {to}. To put it back, use Move a day again."                                                                      | status | no     |
| Move back: `ok`                     | "{name}’s {workout} is back on {to}, not {from}." (it was on that day before, either way; never "To put it back")                                          | status | no     |
| Move back: `retry`, a throw         | "Couldn’t move it back. Check the connection and try again."                                                                                               | alert  | kept   |
| Move back: `limit_reached`          | "{To} already takes {MAX_MOVED_ONTO_DAY} moved workouts, the most one day takes, so {name}’s {workout} stays on {on}. Use Move a day to pick another day." | alert  | no     |
| Move back: `not_scheduled` (a home) | "{workout} isn’t due on {to} any more, so {name}’s {workout} stays on {on}. Use Move a day to pick another day."                                           | alert  | no     |
| Move back: `already_on_day`         | "{workout} is already on {to}, so {name}’s {workout} stays on {on}." (correctness S2; UX3 round-2 P2d)                                                     | alert  | no     |
| Move back: any other refusal        | `MOVE_REFUSAL_COPY`'s line for it (stale)                                                                                                                  | status | no     |

- **Why the line names the athlete and the from-day** (UX1 B1, UX3 S4–S5): two siblings on one
  program can have the same workout, and the button lingers while the parent scrolls. The accessible
  name is "Move back to {from}, {name}’s {workout}" (visible words first, WCAG 2.5.3); pending,
  "Moving back to {from}, {name}’s {workout}…" with visible "Moving back…" (UX2 S4).
- **"Move back is at the bottom of the screen."** is the spoken way to the button: focus returns to
  the row's "Move a day", and the bar is the last block in `<main>`, dozens of Tab stops later (UX2
  S2). It is `sr-only` inside the same live region (`StatusLine` takes an optional `spoken` suffix):
  a sighted parent sees the button beside the line, and the bar stays about two lines shorter
  (UX1 and UX3 round-2 P2a). When nothing is offered, P2a's sentence stays, visible (UX3 S2).
- **After a move home from the sheet** the visible label is "Move to {from}" (weekday short, e.g.
  "Move to Wed", which fits `min-w-28`), and the name "Move to {from}, {name}’s {workout}": right
  after "is back on Mon", "Move back" would read as the step just done (UX3 round-2 P2c).
- `{from}`, `{to}`, `{on}` are `moveDaySaid` (today, tomorrow, or the date); `{To}` sentence-cased.
  `{on}` is where it sits now (UX3 N1: never `to` for that).

## Who's on it: the last move, and Move back

`WhosOnIt` keeps `lastMove: { athlete: { profilePublicId; name }; moved; clientId; phase: 'waiting'
| 'said'; seq } | null`, set from `onDone`'s `moved`, with a `clientId` minted there (`newId()`), once
per offered move (correctness S4). `useStatusLine` exposes `seq()`, a count of reports kept in a
ref and raised synchronously at the top of `report`, before its clear (never in the frame callback,
which would drop every first move's line), so a waiting line can tell whether anything was said
after it.

- **Plain move:** `moveBackOffer` answers at once; `onDone` reports the line and the action in one
  `report`, and `lastMove` is born `said`.
- **First move:** `onDone` first calls `report('')`, which removes any earlier move's button at once
  (UX1 round-2 P1: a button for Ana must not stay live while Ben's move waits), then stores
  `lastMove` as `waiting` with the `seq()` after that report. Each render computes the offer from
  the athlete's current `occurrences`. An effect keyed on the primitive answer (`'yes' | 'no' |
'wait'`) and `lastMove.clientId` acts only on a `waiting` `lastMove`, once the answer leaves
  `wait`; a 4 s timer turns `wait` into `no` (the re-read failed or never matched: UX1 S1, UX3 S2),
  and is cleared when the line is said, when `lastMove` changes and on unmount. It reports the line
  (with or without the action) and sets the phase to `said`, **unless `seq()` has moved** (anything
  else was said meanwhile: a Rename, a week edit's refusal) **or Move a day is open**, in which case
  it sets `said` and reports nothing (correctness round-2 P1-b: never over a newer message, never
  while the page is `aria-hidden` behind the sheet). Opening Move a day sets a waiting `lastMove` to
  `said` the same way. The line is said at most once and never changes after it is said.
- **The tap's target is the move the action was made for**: `run` closes over that `lastMove`'s
  athlete, workout, days and `clientId` when the action is built, never over current state.
- **The tap** (`run`): one `moveWorkout` with `lastMove.clientId`; a throw is `retry`. Then, in one
  frame, **focus first, then the report** (as Take off, `whos-on-it.tsx:130-134`; UX2 S6):
  - `ok`, `limit_reached`, `not_scheduled`, `already_on_day`: focus the athlete's "Move a day"
    (a per-athlete ref map, as `buttons` is for Take off; the heading if the row has gone:
    correctness N2), then report without an action; `ok` and `not_scheduled` refresh.
  - `retry`: report again with the same action `key` and `clientId`: the button and its focus stay.
  - stale refusals: focus the section's heading, report, refresh.
  - Focus moves only if it is still on the button (`focusStayed`, with the element captured at tap).
- **After any answer but a retry**, `lastMove` becomes `null` (a functional update that checks the
  `clientId`), so no waiting effect can speak for that move again (correctness round-2 P1-a: after a
  Move back home the re-read has no `fromDay`, which reads as `wait`, then `no`, and must not
  re-report "Moved … from D to T1").
- **A late answer:** if `lastMove` has changed since the tap (another move was made meanwhile), the
  answer only refreshes on `ok` and reports nothing (UX1 N2, correctness N1).
- **No Move back after a Move back.** The prototype's Undo had no redo, and a button that flips the
  workout between two days invites a double tap that undoes itself. The `ok` line names the day it
  left, so a mis-tap can be redone with Move a day (UX3 S6).

## The rows' "Moved" lines

Under the athlete's hint, a `<ul>` (only when there is one) with one `<li className="text-muted-foreground
text-sm">` (`NAME_WRAP_CLASS`) per entry of `athlete.occurrences` with `programPublicId ===
program.programPublicId`, `onDay !== firstDueDay` and `onDay >= program.today`, in the list's order:
"Moved: {workout}, {firstDueDay} → {onDay}", the arrow `aria-hidden` with an `sr-only` " to " (UX2 S5).
**The workout's own day, not the last move's `fromDay`:** the prototype keeps `from` on a second move
(`index.html:6713-6724`, `:9591-9599`) and the sheet's picked line already says "the workout from
{firstDueDay}" (UX1 S4, UX3 S3). The bar's line names the last move's from-day, because it describes
the action; the row describes the state.

**The pending-render proof changes, as its docblock says a lane's own PR does** (board question
programs-pages-4, #50). `app/design/program/pending-render.test.tsx` gains, as the day screen's proof
has:

- `PROGRAM_SCREEN_READS = ['athletes[].occurrences']`, kept in place;
- `PROGRAM_UNREAD_BELOW = ['athletes[].occurrences[].reason', '…started', '…canMoveBack',
'…programName']`, still stripped and asserted absent (correctness S3);
- a control: removing the read changes `occurrences-two-programs`' render;
- a second control: the fixture with each athlete's list cut to its unmoved entries renders the same
  HTML as with the list removed (only moved entries render; the trigger never reads the list). The
  control builds one athlete whose list is only moved entries, so a trigger hidden on an empty list
  would fail it (correctness round-2 note).

**That file is outside the lane's list** (the contract owner's `app/design/program/**`); the hunk is
the expected outside-the-lane edit the board's #988 lesson asks a plan to name. If the desk answers
no, the "Moved" lines move to their own PR and this one ships Move back alone.

Guide invariant 20's "nothing outside the sheet's content renders from `occurrences`" becomes "only
the sheet and the rows' Moved lines, which read moved entries only; the trigger never reads it".

## File-by-file changes

| Path                                                          | Change | What and why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components/program-builder/move-day/move-day-model.ts`       | EDIT   | `moveBackOffer`; `movedOn(occurrences, programPublicId, today)` for the rows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `components/program-builder/move-day/move-day-model.test.ts`  | EDIT   | Each branch: same day; plain today, future, past; home matched with and without the flag; a chain that moved on; another workout with the same days; the pre-move list (`wait`); absent list. `movedOn`'s filters and a chained entry's own day.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `components/program-builder/move-day/move-day-sheet.tsx`      | EDIT   | `onDone`'s `moved`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `components/program-builder/move-day/move-day-sheet.test.tsx` | EDIT   | `moved` on a success, absent on a same-day success and on every refusal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `components/program-builder/move-copy.ts`                     | EDIT   | `MOVE_BACK_COPY`, the table's lines, `moveBackName`/`movingBackName`, `movedRowText`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `components/program-builder/status-line.tsx`                  | EDIT   | `StatusAction`; `report`'s action; `seq()`; the `spoken` suffix; `StatusActionButton`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `components/program-builder/status-line.test.tsx`             | NEW    | The action rides the cleared frame; same `key` keeps the node; a report without one removes it; a second tap while in flight is one call; `seq()` counts reports; the spoken suffix is in the live region and `sr-only`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `components/program-builder/whos-on-it.tsx`                   | EDIT   | `lastMove`, the offer, `run`, the trigger refs, the Moved lines.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `components/program-builder/program-screen.tsx`               | EDIT   | The bar's wrapper and button; the `ResizeObserver`, `--status-bar-h` and the measured scroll margin; `keepAboveBar` with its guards.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `components/program-builder/program-screen.test.tsx`          | EDIT   | A stateful wrapper over `pendingProgramFacts('occurrences-two-programs')` feeding the fake's changes back as props (as `preview-harness.tsx:207-209`). Plain: move → line with athlete and days + button → tap → back, no button, focus on the trigger. First move with a stub and a manual re-render: no line until the re-read, then line + button; a re-read without the flag, and the 4 s timeout (fake timers), give the P2a sentence and no button. Each answer row: tone, focus (`document.activeElement`), button kept (the same node after `retry`, one `clientId` across both taps) or gone. Two athletes, one workout: the line names whose. The `role="status"` node is the same before and after the action appears. A late answer after a newer move. Another report clears the button. Round 2: a plain move, then a first move held in `wait`: no button meanwhile; a report inside the wait, then the re-read: the newer message stays; Move a day reopened inside the wait: nothing reported while it is open; the bar grows with focus on `<body>`, and on a retry with focus on Move back: no `scrollBy`; a first move past 4 s (fake timers), Move back `ok`, re-render with the home entry: the bar still says "is back on"; a move home from the sheet: the button reads "Move to {from}". The Moved lines, their list, and their absence. |
| `app/design/program/pending-render.test.tsx`                  | EDIT   | The read, the unread-below paths and the two controls (outside the lane's list; named in the PR).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `e2e/program-builder.a11y.spec.ts`                            | EDIT   | After a move on the preview: the bar with Move back at 360px (axe, 44px, beside the line, no overflow); at 195px (under the line, no overflow; the focused trigger's bottom at or above the bar's top). At 360×640 with the longest names: Tab to a control near the bottom, its bottom at or above the bar's top. A row with a Moved line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `scripts/screenshot-ephemeral.ts`                             | EDIT   | Append `move-back` after `move-day` (rule/screenshot-states; outside the lane's list, named in the PR).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `docs/features/program-builder.md`                            | EDIT   | Invariant 20 reworded; invariant 21 for Move back (one function decides; the line and action set together; a first move's line waits for the re-read; no Move back after a Move back).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `docs/plan.md`                                                | EDIT   | Link this plan beside P2's.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

Not touched: `packages/shared/**`, `app/programs/actions*`, `components/ui/**`, `lib/constants.ts`,
`components/day/**`.

## Decisions

- **"Move back" is spelled twice** (here and `day-copy.ts`' `MOVE_BACK`, lane L's). The two lanes
  import nothing of each other's before integration; the integration step makes one import the
  other. A Tech-Debt row before the shipit.
- **Only this page's last move gets a button**, never a move made elsewhere or before a reload.
- **A plain Move back the re-read shows will be refused is still offered** (correctness S2): the
  spec's "shall offer" decides a plain move's offer from the receipt alone. Its refusal has a true
  line (`already_on_day` above). Withholding it would be a spec change, not this PR's.
- **The 4 s wait** is a guess at a slow gym connection's refresh; past it the line is said without
  the button and the P2a sentence. A late re-read then adds nothing.

## Test plan

As the file table. `pnpm --filter web e2e:local program-builder` for the a11y spec. The pending-render
proof, with its new read, its unread-below paths and its two controls, stays green.

## Risks / rollback

- **A first move's line is said up to 4 s late** (UX1, UX2, UX3 round-2 P2: accepted, filed as a
  Tech-Debt row to measure on the gym floor). Focus is already back on the trigger, the bar is
  cleared at once, and the row's "Moved" line arrives with the same re-read. A Cancel looks the same
  for that moment. On a failed refresh the line comes without the button, naming the way back.
  **Rejected:** saying the line at once and attaching the button silently later (the spoken pointer
  to the button could not then be said without re-announcing the line).
- **A replayed, superseded plain move** (another device moved it on since): "Move back to T1" moves it
  from where it now is to T1. The label says where it goes, so it does what it says.
- **A stale Move back:** the write refuses, the line says so, the page reloads.
- **Rollback:** revert. No data or contract change.

## Out of scope

- The day page's toast (lane L, and crossing 1's integration).
- Occurrences before today and the missed-workout sheet (P3).
- Change days and its way back.
- Moving `moveBackOffer` into `packages/shared`.

## Review-response log (adversarial panel)

Lenses (AGENTS.md → Review by risk): `ux-reviewer` three times before implementation (a new flow on
the page: 1 interaction and first run, 2 a11y and 360px, 3 trust and data entry) and
`correctness-reviewer` (product code across several files). No external read (a UI change). Models:
all Opus (rule/review-models: none of these is a reserved lens).

### Round 1

| #      | Lens        | Critique (short)                                                                                 | Verdict              | Resolution                                                                                |
| ------ | ----------- | ------------------------------------------------------------------------------------------------ | -------------------- | ----------------------------------------------------------------------------------------- |
| UX1-B1 | UX 1        | The button names neither the athlete nor the day; siblings share workouts                        | **accepted**         | The line and the accessible name name both; a two-athlete test                            |
| UX1-S1 | UX 1        | A first move's button arrives late, reflows the bar; a failed refresh leaves no way back         | **accepted**         | The line waits for the re-read (or 4 s) and is said once, with or without the button      |
| UX1-S2 | UX 1        | "Any report clears the action" contradicts "a retry keeps the button"                            | **accepted**         | `report(message, tone, action)`, one update; a stable `key`                               |
| UX1-S3 | UX 1        | The line after a Move back is unspecified and would invite the back-and-forth                    | **accepted**         | "{name}’s {workout} is back on {to}, not {from}." always                                  |
| UX1-S4 | UX 1        | A chained Moved line shows the middle day; the prototype shows the own day                       | **accepted**         | `firstDueDay → onDay`; the plan's wrong claim corrected                                   |
| UX1-N1 | UX 1        | The row-button rejection's reason is weak                                                        | **accepted**         | Stronger reasons recorded                                                                 |
| UX1-N2 | UX 1        | A late Move back answer can drop a newer move's offer                                            | **accepted**         | A late answer reports nothing                                                             |
| UX2-B1 | UX 2        | At 195px the button never wraps; the line shrinks to ~37px                                       | **accepted**         | `@container` stack below 20rem, as `sheet-form-footer.tsx`; e2e asserts "under the line"  |
| UX2-B2 | UX 2        | A retry unmounts the focused button                                                              | **accepted**         | Same as UX1-S2; a `document.activeElement` test                                           |
| UX2-S1 | UX 2        | The live region must not remount when the action appears                                         | **accepted**         | The wrapper is always rendered; a same-node test                                          |
| UX2-S2 | UX 2        | Nothing tells a screen-reader user Move back exists                                              | **accepted**         | "Move back is at the bottom of the screen." when offered; P2a's sentence when not         |
| UX2-S3 | UX 2        | At 195px the bar outgrows `scroll-mb-28` after focus lands                                       | **accepted**         | `keepAboveBar` after each change; an e2e check; the pre-existing gap is a Tech-Debt row   |
| UX2-S4 | UX 2        | The pending name breaks 2.5.3; the name lacks the workout; no pending style                      | **accepted**         | Pending name; workout and athlete in the name; `PENDING_CLASS`                            |
| UX2-S5 | UX 2        | Moved lines should be a list; "→" is read "right arrow"                                          | **accepted**         | `<ul>`/`<li>`; the arrow `aria-hidden`, `sr-only` " to "                                  |
| UX2-S6 | UX 2        | No tone per answer; focus-then-report order not stated                                           | **accepted**         | Tone column; focus first, then report, in one frame                                       |
| UX2-N1 | UX 2        | The pending label reflows the line                                                               | **accepted**         | `min-w-28`                                                                                |
| UX3-S1 | UX 3        | The retry path cannot work; tones missing                                                        | **accepted**         | As UX1-S2, UX2-S6                                                                         |
| UX3-S2 | UX 3        | Dropping P2a's way-back sentence undoes an accepted decision                                     | **accepted**         | Kept whenever no button comes                                                             |
| UX3-S3 | UX 3        | The chained Moved line names the wrong day                                                       | **accepted**         | As UX1-S4                                                                                 |
| UX3-S4 | UX 3        | "Move back" doesn't say where to                                                                 | **accepted**         | The line names the from-day; the name says "to {from}"                                    |
| UX3-S5 | UX 3        | Neither line nor button says which athlete                                                       | **accepted**         | As UX1-B1                                                                                 |
| UX3-S6 | UX 3        | After a Move back the parent can't tell what to redo                                             | **accepted**         | "…back on {to}, not {from}."                                                              |
| UX3-N1 | UX 3        | The limit line drops "the most one day takes"; `{to}` reused for "now on"                        | **accepted**         | Kept the words; `{on}`                                                                    |
| UX3-N2 | UX 3        | `not_scheduled` offers no next step; the arrow                                                   | **accepted**         | "Use Move a day to pick another day."; the arrow as UX2-S5                                |
| C-B1   | Correctness | The retry row cannot be built on an id-bound `offer`                                             | **accepted**         | As UX1-S2                                                                                 |
| C-S1   | Correctness | An effect that calls `offer` with a fresh object each render loops                               | **accepted**         | No such effect: plain moves report from `onDone`; the one effect is keyed on a primitive  |
| C-S2   | Correctness | A plain offer the re-read shows refused (`already_on_day`) gets a false "changed elsewhere" line | **accepted in part** | Its own true line and a test; the offer stays, as the spec requires (Decisions)           |
| C-S3   | Correctness | Exempting all of `occurrences` drops too much of the proof                                       | **accepted**         | `PROGRAM_UNREAD_BELOW` and a second control                                               |
| C-S4   | Correctness | `clientId` lifecycle and the double-tap guard under-specified                                    | **accepted**         | Minted once per offered move; an `inFlight` ref                                           |
| C-N1   | Correctness | A late answer can wipe a newer offer                                                             | **accepted**         | As UX1-N2                                                                                 |
| C-N2   | Correctness | No per-athlete ref for the trigger; no fallback                                                  | **accepted**         | A ref map; the heading as fallback                                                        |
| C-N3   | Correctness | Tests through the fake need a stateful wrapper; the first-move case needs a stub                 | **accepted**         | Named in the test row                                                                     |
| C-N4   | Correctness | Rule 2 could match the pre-move list                                                             | **rejected**         | It cannot from the program page (the pre-move entry has no `fromDay`); a test pins `wait` |

### Round 2 (each lens re-checked only the fixes to its own findings, effort medium)

UX1: B1, S1–S4, N1–N2 fixed; `P0 0 · P1 1 · P2 2`. UX2: B1–B2, S1–S6 fixed (S3 in part); `P0 0 · P1
1 · P2 1`. UX3: S1–S6 fixed; `P0 0 · P1 0 · P2 4`. Correctness: B1, S1, S3, S4 fixed, S2 in part as
the spec requires, C-N4's rejection holds; `P0 0 · P1 2 · P2 0`.

| #      | Lens             | Critique (short)                                                                           | Verdict              | Resolution                                                                                          |
| ------ | ---------------- | ------------------------------------------------------------------------------------------ | -------------------- | --------------------------------------------------------------------------------------------------- |
| UX1-R1 | UX 1 (P1)        | While a first move waits, the previous move's button stays live and acts on the wrong move | **holds (P1)**       | `report('')` at once on a first move; `run` closes over its own move; a test                        |
| UX1-R2 | UX 1 (P2)        | The longer line makes the bar tall                                                         | **accepted**         | The pointer sentence is `sr-only`                                                                   |
| UX1-R3 | UX 1 (P2)        | Up to 4 s with no visible line                                                             | **held at P2**       | A Risks line; a Tech-Debt row to measure at the gym                                                 |
| UX2-R1 | UX 2 (P1)        | At 360px the bar outgrows the fixed `scroll-mb-28`; Tab into its band is hidden            | **holds (P1)**       | The margin follows the bar's measured height; `keepAboveBar` from the observer; an e2e check        |
| UX2-R2 | UX 2 (P2)        | A first move is silent up to 4 s                                                           | **held at P2**       | As UX1-R3                                                                                           |
| UX3-R1 | UX 3 (P2)        | The pointer sentence is noise for sighted parents                                          | **accepted**         | As UX1-R2                                                                                           |
| UX3-R2 | UX 3 (P2)        | A first move gets no visible confirmation; a late line can overwrite another report        | **accepted in part** | The overwrite is C-R2's fix; the delay as UX1-R3                                                    |
| UX3-R3 | UX 3 (P2)        | After a move home, "Move back" reads as the step just done                                 | **accepted**         | "Move to {from}" for that row                                                                       |
| UX3-R4 | UX 3 (P2)        | `already_on_day`'s "again" can be false                                                    | **accepted**         | "is already on {to}"                                                                                |
| C-R1   | Correctness (P1) | After a Move back, the waiting effect re-reports a false "Moved …" line                    | **holds (P1)**       | `phase` `waiting`/`said`; `lastMove` nulled after any answer but a retry; the timer cleared; a test |
| C-R2   | Correctness (P1) | A waiting line overwrites a newer message, or speaks while the sheet is open               | **holds (P1)**       | `seq()`; dropped when anything was said since or Move a day is open; two tests                      |

### Round 3 (the round-2 P1 fixes, re-checked by the lens that raised each)

UX1-R1 fixed, `P0 0 · P1 0 · P2 2` (a waiting move dropped by a newer report says nothing; a Move
back answer that lands after a newer move says nothing even on a failure: both Tech-Debt rows).
C-R1 and C-R2 fixed, `P0 0 · P1 0 · P2 1` (where `seq` is raised: written into § Who's on it).
UX2-R1 fixed (the class compiles under tailwindcss 4.3.5), `P0 0 · P1 1 · P2 1`:

| #      | Lens      | Critique (short)                                                                         | Verdict        | Resolution                                                                                     |
| ------ | --------- | ---------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------- |
| UX2-R3 | UX 2 (P1) | `keepAboveBar` on `<body>`, or on Move back inside the bar, scrolls the page for nothing | **holds (P1)** | Early return for `<body>` and the bar's own controls; only on a rise in height; two unit tests |
| UX2-R4 | UX 2 (P2) | Write the variable with `setProperty`, never in server markup (CSP)                      | **accepted**   | Written into § The bar                                                                         |

Round 3's re-check of UX2-R3: fixed, `P0 0 · P1 0 · P2 1` (skip the step while focus is in a dialog:
a one-condition fix, written into § The bar). **No P0 or P1 is open; the panel is closed.**

Found outside the diff, filed as a Tech-Debt row before the shipit: the sheet's "moved from
{fromDay}" radio hint against its "the workout from {firstDueDay}" line for one chained entry (#987).
The bar's fixed margin (#468) is closed by UX2-R1's fix, so it needs no row.
