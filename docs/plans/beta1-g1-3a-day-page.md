# BETA1-G1 chunk 3a — lane L: the day page's G1a screens, in two seats

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`, chunk 3a of the
> [G1 spec](../specs/beta-1-g1-first-invited-family.md#chunks-in-order). Branch of this plan:
> `docs/beta1-g1-3a-day-page-plan`. Each later PR cuts its own branch (§ The PRs).
> Written against `main` at `d161bd77`, after Gate A (#960) and the shared-files move (#962).

## Where this sits

- **Pillar:** Beta 1, gate 1 (G1a, the invite). **Milestone:** [beta-1.md](../milestones/beta-1.md),
  bar `l3` of its Gantt ("Lane L - the day page, two seats (3a)").
- **This plan:** lane L's whole G1a queue, split between its two seats so they can build at once.
- **What gates it:** Gate A, passed. Each screen goes live only at its Gate B, through the contract
  owner's integration PR (spec § Lanes: two gates).
- **What waits on it:** slices 1, 3 and 4 close only when lane L's e2e over the live screen is green
  on `main` (milestone § The slices). Chunk 6, the invite week, waits on `l3`.

_Roadmap alignment (2026-12-10): advances `BETA1-G1` chunk 3a (slices 1, 3 and 4, lane L's side). It
adds no shape, writer or stored value, so it forecloses nothing in `MOT-1` (the streak), the "Last
time" sheet or G1b's weight columns, which later reuse these screens. `ID-1`'s keep-open items are
untouched: nothing here reads or changes identity, households or sharing. Checked against the
private roadmap; nothing to add here._

## Goal

Lane L finishes the day page for the first invited family: a set shows where its numbers came from,
an un-ticked set keeps them, extras can be added and removed, a moved workout says where it went,
the morning weigh-in shows its change and asks before a far number is saved, and every action leaves
focus where the prototype puts it. **Lane L owns no writer, query, DAL or action.** It builds each
screen against chunk 0's fixtures and fakes, and proves it again once the contract owner's
integration PR makes it live.

## Acceptance

The spec's chunk 3a row, verbatim: _"L4–L7, L11, L12 (Simple), L13, L14, L15, L16, L17 for G1a's two
weigh-in strings, and P4's two lines on the day page."_ The criteria are the spec's § Acceptance
criteria → Logging and P4, as § Delta 6 last edited them. The milestone adds lane L's side of slice 3:
Move back on a day, the card's Move day control and the missed-workout link (`beta-1.md`, § The
slices, row 3; `DayActions.moveWorkout` is "the move toast's Move back (lane L)", `actions.ts:282`).
Done when:

- each criterion below has the test the spec names, green on `main`;
- each screen is green on the preview route before its Gate B, and in lane L's e2e after it;
- lane L's `it.todo` lines in `packages/shared/src/program/owed.test.ts` (`:102`, `:148`) and
  `components/day/owed.test.ts` (`:35-36`) become tests in the PR that builds each control;
- `day-page.md` carries each new file and invariant in the PR that adds it.

**Where each criterion stands on `main` today** (read at `d161bd77`; the panel corrected four rows):

| Criterion        | Today                                                                                                                                                                                                                                               | Left for 3a                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| L4               | `DAY_COPY.asSet`, `copied`, `copiedFrom` exist (`day-copy.ts:90-92`) with no caller. Origins are on the read, optional (`day-shapes.ts:91`). The ✓ fills an empty field from the target only (`fillRowValues`, `pieces.ts:484-510`)                 | All of it, on the writer's shared fill (R1)                                                            |
| L5               | Un-tick and re-tick **within a visit** (`use-row.ts:559-562`, `kept-tap.test.tsx`). **After a reload, nothing:** `DayRow.unticked` (`day-shapes.ts:94-101`) has no reader in `components/day/`; every row starts at `EMPTY_TEXT` (`use-row.ts:183`) | The after-reload half (L1-1)                                                                           |
| L6               | The in-flight half merged with #845                                                                                                                                                                                                                 | § Delta 1's post-save grace: `LATE_GRACE_MS` (`soft-notes.ts:25`) has no importer; register entry RG06 |
| L7               | "+ Add set" exists (`set-table.tsx:193`); an added set is client-only until ticked (`set-table.tsx:45-47`). **No ⋯ More exists on the day page**                                                                                                    | "Remove set n"; the done state. ⋯ More waits for chunk 9 (Q5)                                          |
| L11              | `DayPlan.extras` optional until 2w (`day-shapes.ts:406`); the fakes implement all three writes (`fakes.ts:656,696,716`)                                                                                                                             | All of it                                                                                              |
| L12 (Simple)     | `WEIGH_IN_COPY.since…first` (`weigh-in-copy.ts:22-44`), imported only by its test. **The page reads the reference only when nothing is logged** (`page.tsx:79-80`), so the receipt never has it                                                     | The change line, after R4                                                                              |
| L13              | `checkNumber`, `otherUnit`, `saveValue`, `fixNumber`, `BODYWEIGHT_SOFT_CHANGE`, `SURE_GRACE_MS` have no app importer. The form posts `logBodyweightAction` directly (`bodyweight-form.tsx:44`)                                                      | All of it, on the screen only (Q1)                                                                     |
| L14              | **Done**, #887                                                                                                                                                                                                                                      | Nothing (Q3)                                                                                           |
| L15              | Seconds carry their unit ("20 s"); a reps-only Previous is a bare number (`row-values.ts:223`)                                                                                                                                                      | "no weight × 15" beside a load column (`index.html:3571`)                                              |
| L16              | Focus and announcements exist piecemeal; `owed.test.ts:35-36` holds them as `it.todo`. **The set table, the card header and the weigh-in row overflow at 320 px with 200% text today** (lens 2's width math, § Review-response log)                 | The tests, every new control, and a layout that fits                                                   |
| L17 (G1a)        | `weigh-in-copy.test.ts:117` checks the copy functions                                                                                                                                                                                               | The rendered change line and note, for a `kid` fixture                                                 |
| P4 (day's lines) | `DAY_COPY.movedTo`, `movedHere`, `goTo` (`day-copy.ts:102-106`) unused; `DayPlan.movedAway` (`:416`) and `workouts[].moved` (`:322`) optional                                                                                                       | Both lines; the Move day slot; the toast's Move back                                                   |

## The two seats

The milestone splits lane L by directory (maintainer, 2026-12-01); the board opens them as `day-page`
(seat 1) and `day-page-2` (seat 2) once this plan merges (`process/day-page-seats`). **They share no
file and owe no guide in common** (gate 1; `guides:check` reads the spec's lanes, not seats, and no
guide owns the `bodyweight-*` files):

| Seat             | Criteria                                     | May change                                                                                                                                                                                                                        | Guide                                  |
| ---------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1 · `day-page`   | L4, L5, L6, L7, L11, L15, L16, P4, Move back | `apps/web/components/day/**` except `weigh-in-copy.ts`; `apps/web/e2e/day-page.spec.ts`                                                                                                                                           | `day-page.md`                          |
| 2 · `day-page-2` | L12 (Simple), L13, L17; L16 on the weigh-in  | In `app/p/[profileId]/`: the five `bodyweight-*` files and the day-nav files; `e2e/day-navigation.spec.ts`; `e2e/bodyweight-receipt.spec.ts` and `e2e/log-bodyweight.spec.ts` (Q2: the contract owner adds them to lane L's list) | None (`day-page.md` invariant 25 only) |

**`components/day/weigh-in-copy.ts` is read by seat 2 and edited by seat 1 only.** It sits in seat
1's directory, so an edit owes `day-page.md`. Chunk 0 PR 9 settled G1a's weigh-in strings there; a
string seat 2 needs is seat 1's edit, as the milestone rules for `day-copy.ts`. Rejected: moving the
module, which edits seat 1's guide and the copy guard for one later edit.

**Outside both seats**, each a contract request through the desk, never an edit: `lib/constants.ts`,
`packages/shared/**`, the action modules, `lib/dal/**`, `components/movements/`, `components/ui/`,
`components/undo-line.tsx`, `app/p/[profileId]/page.tsx`, `single-value-*.tsx`, `e2e/steps.ts`,
`e2e/contexts.ts`, the preview registry. § Contract requests lists the ones this plan needs.

## How a pending change stays out of the live app

Every 3a change lands in a file the live page already imports, so the `// pending-screen:` marker
does not fit (the guard refuses a marked file's import from the unmarked `day-screen.tsx`,
`test/program-imports.test.ts:111`). **Each control waits on its data, its member or the shared rule
behind it** (milestone: "a control inside a shipped file shows only once its optional member is
wired"), and the UI never offers a write its endpoint refuses:

| What                                  | Shown only when                                                                                                       | Live from                                  |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| L5's held numbers after a reload      | the row carries `unticked`                                                                                            | 2w's day read (owed line `:145`)           |
| L4's copy                             | the page passes `copiesReps` (2026-12-12, chunk 2 thin slice § D4; replaces "L1-2 merges only after 2w's writer PR.") | 2c: it wires `rowCopy` into the day writer |
| P4's old-day line                     | the day carries `movedAway`                                                                                           | `moveWorkout`'s integration PR             |
| P4's new-day tag                      | a workout carries `moved`                                                                                             | the same                                   |
| The toast's Move back                 | `dayActions.moveWorkout` is passed, and the receipt or re-read allows it (owed line `:102`)                           | the same                                   |
| The card's Move day slot, missed link | the page hands a slot in (crossing 1)                                                                                 | the same                                   |
| "Add an extra"                        | `addExtra` is passed, the day is today, and the athlete is on a program today (`writes.ts:33-35`)                     | the extras' integration PR                 |
| Remove; Undo                          | `removeExtra` is passed; `restoreExtra` is passed                                                                     | the same                                   |
| L6, L7, L15, the 320 px layout        | always: no new shape                                                                                                  | their own merge                            |
| L12's change line                     | the page passes a read reference (R4)                                                                                 | R4's merge                                 |
| L13's note on ✓                       | always: a soft note is the screen's alone (Q1)                                                                        | its own merge, with R6                     |

Each PR's tests render both sides: present with the pending fixture or fake member, absent with a
main fixture and the live `dayActions` shape.

## The PRs

One concern per PR, each its own worktree and draft, through `ship-pr`, with a changelog fragment and
the Beta 1 Gantt (`l3` marked `active`, with `(this PR #NNN)`). **Each PR tests its own controls'
focus and announcements** (L16) and turns its owed lines into tests; L1-7 adds only the browser run
across all of them. Sizes exclude tests and docs.

| #    | Seat | PR                                                        | Criteria                      | Waits for                                        | Size     |
| ---- | ---- | --------------------------------------------------------- | ----------------------------- | ------------------------------------------------ | -------- |
| L-0  | 1    | This plan                                                 | —                             | —                                                | docs     |
| L1-w | 1    | The weigh-in's announcement joiner, for seat 2            | L12 (A-05)                    | L-0                                              | ~20      |
| L1-1 | 1    | An un-ticked set keeps its numbers after a reload         | L5                            | L-0                                              | ~150     |
| L1-2 | 1    | Where a set's numbers came from                           | L4                            | L1-5 (`use-row.ts`); R1; 2c turns it on.         | ~200     |
| L1-3 | 1    | A moved workout on the day page, and Move back            | P4; slice 3's lane L cell     | L-0                                              | ~250     |
| L1-4 | 1    | Extras: add, remove, Undo                                 | L11                           | L-0; R2, R3                                      | ~350     |
| L1-5 | 1    | The set table's last rules                                | L6, L7, L15                   | L1-1 (`use-row.ts`)                              | ~200     |
| L1-6 | 1    | The day page fits 320 px at 200% text                     | L16 (layout)                  | L1-3, L1-4 (their controls sit in the rows); R10 | ~250     |
| L1-7 | 1    | The browser run for L16                                   | L16                           | L1-5, L1-6                                       | ~150     |
| L1-e | 1    | Lane L's e2e over each live screen, one PR per slice      | L4–L5; P4; L11                | each slice's integration PR                      | ~80 each |
| L2-1 | 2    | The weigh-in's change since last time                     | L12 (Simple), L17; live e2e   | R4; L1-w                                         | ~150     |
| L2-2 | 2    | The note before a far weigh-in is saved                   | L13, L17, L16 on the weigh-in | L2-1; R6                                         | ~220     |
| L2-3 | 2    | The same note on a weigh-in's Change                      | L13                           | L2-2; R7                                         | ~80      |
| L2-e | 2    | The weigh-in's e2e, with 320 px at 200% and the note open | L13, L16 (L12 moved to L2-1)  | L2-2                                             | ~100     |

Twelve build PRs (one of them a ~20-line copy addition) plus three slice e2e PRs, against the spec's
5–7. Two causes: the panel found three pieces of lane L's that the spec's row leaves out (L5's
after-reload half, Move back, and a layout that fits L16's 320 px), and the e2e PRs are the
milestone's slice rule, which the spec's count predates. The board's order book records the new
count.

_Amended 2026-12-10 (board `lane/day-page-2/l12-proof-to-l2-1`): L2-e shipped before L2-1, whose
change line waits on R4, so L12's live proof (C-B1) moves to L2-1, which merges only with its
change-line assertions in `e2e/bodyweight-receipt.spec.ts` (a prior weigh-in, none, and 320 px at
200% text) and a green `e2e`. L2-e makes its athlete through the add-athlete form, not from seat 2's
`lanes.ts` block, so a retry starts on a fresh athlete with no weigh-in from the first attempt._

**Order.** In seat 1, L1-w first, so seat 2 never waits on seat 1's queue; then L1-1: slice 1 closes
first, and L1-1, L1-5 and L1-2 edit `use-row.ts` in that order, never at once. L1-2 is last of
the three because it merges only after 2w's P80 writer (§ L1-2), and L1-5 must not queue behind it. L1-3 before L1-4, as slice 3's writers come before slice 4's. L1-6 and L1-7
last, because they lay out and test what the others add. Seat 2 waits on R4 for its first PR, so it
starts with L2-2's client logic in a branch only if R4 is slow; the order is L2-1, L2-2, L2-3.

### L1-w · The weigh-in's announcement joiner (for L12)

`weigh-in-copy.ts` gains the prototype's `bw.announce` joiner, which puts the logged weight and its
change line into one announcement (A-05). Seat 1 owns the file (§ The two seats); seat 2 composes it
in L2-1. A `weigh-in-copy.test.ts` case, and the L17 word check over its output. No caller until L2-1.

### L1-1 · An un-ticked set keeps its numbers after a reload (L5)

- `use-row.ts`, `row-values.ts`: a row's fields start from `row.unticked.values` when present, not
  `EMPTY_TEXT`; ✓ sends those numbers through `logRow` (a new ✓: the read carries no `hiddenAt`,
  `day-shapes.ts:95-97`). **A held quantity whose unit the item no longer has is left out** and its
  field shows the prescription's placeholder, not the held number (owed line `:148`, #962 E2). The
  existing H9 / `retypeFrom` handling stays.
- Tests on `unticked-set` and `unticked-yesterday`: the fields hold the numbers; an untouched ✓ sends
  exactly the held values (`toEqual` on the fake's `logRow` input); the changed-unit case sends no
  quantity. Owed line `:148` moves into this test, in this PR (the owed file's header lets the first
  PR that reads the field move it). Absent `unticked`, the row starts empty as today.

### L1-2 · Where a set's numbers came from (L4)

- **The copy is the writer's rule, imported, never re-written** (owed line `:133`, P80: `copied` is a
  fill source added to the shared fill). R1 asks for it in a form the screen can call. The screen uses
  it for three things only: the muted placeholder, the predicted shown value after ✓, and whether an
  empty field can be ticked (`readTyped`, `row-values.ts:149,169`).
- **L1-2 is gated on the page prop `copiesReps`, merges first and is inert until 2c sets it**
  _(2026-12-12, replacing "L1-2 merges only after 2w's writer PR wires `copied`"; chunk 2 thin
  slice § D4, ruling lane/day-page/l1-2-copies-reps)._ Without the prop the screen behaves as today.
  2c passes it from `page.tsx` in the commit that wires `rowCopy` into the writer, so the ✓'s stored
  reps and the copy shown change in one deploy; reverting 2c makes L1-2 inert again. Reps only, never
  a load. The e2e over the live page (L1-e, slice 1) proves the pair after 2c.
- **A muted field is sent as absent.** The client never sends the copied number, or the server stores
  it `typed` for good (`value-origins.ts:123`). Tested with an exact `toEqual` on the `logRow` input:
  no `reps` key.
- **The copy is the field's placeholder, never its value** (typing "10" must not give "1210"), with
  `placeholder:text-muted-foreground` for contrast, and the prototype's copy line once per item above
  the first later set, only when the copy differs from the target: "Sets 3–4 copy set 2 (12). Change
  any that differ." (`day.copy.all.one/many`, `index.html:3417-3418`). Each muted field is described
  by `col.hint.reps` ("12 reps, as set 2", `:3451`) through `aria-describedby`.
  _(2026-12-12, UX design round P1-2, accepted by the maintainer as board#93: the line is built under
  the set table, before "+ Add set", naming only sets whose reps field is empty, so a ✓ that changes
  which sets copy never moves the rows; the shipit says `Prototype: differs — copy line under the
table`.)_
- **The logged cell** reads "as set n" while set n still holds the number, "copied" otherwise
  (including set n un-ticked); `prescribed`, `last` and `unknown` read nothing. `rowResultSchema`
  carries no origins (`day-shapes.ts:602-611`), so the cell is predicted locally from the same rule
  and confirmed by the read; it does not pop in late.
- **The announcement** says "copied from set n" only when nothing was typed.
- `day-copy.ts`: the copy line's two keys and the hint, from the prototype.

### L1-3 · A moved workout on the day page, and Move back (P4)

- **The old day** (`moved-line.tsx`, NEW): one line per `DayPlan.movedAway` entry, in the day's home
  order: "{workout} moved to {day}" (`DAY_COPY.movedTo`, `formatDayShort`'s day), the reason only
  when given, and "Go to {day}" (`DAY_COPY.goTo`) as a block link at least 44 px tall (the preview
  walk checks every link, `program-preview-a11y.spec.ts:89`). Who moved it is never shown. On a
  two-program day the line names the program, as the prototype does (`index.html:2385`); if
  `movedTo`'s key cannot carry it, that is seat 1's own `day-copy.ts` edit.
- **The new day** (`workout-card.tsx`): "Moved here from {day}" in the card's eyebrow beside the
  program, as a `<p>` outside the `<h3>`, whose `aria-label` would silence it (`workout-card.tsx:121-150`).
- **The slots** (crossing 1): `moveControl?: ReactNode` on its own line after the card header, before
  the items, and hidden by the card once its live state is started (a page-handed slot cannot follow
  the first ✓ before `refresh()`); `missedSlot?: ReactNode` under the day nav, where the prototype
  puts "Move a missed workout…" (`index.html:3376`).
- **The toast's Move back** (`use-move-toast.ts`, NEW): after a move, Move back calls
  `dayActions.moveWorkout`. A move home's Move back comes only from the re-read's `canMoveBack`, a
  plain one from the receipt's `fromDay`, with every case owed line `:102` names (P28, R21, RG45);
  `:102` moves into L1-3's tests, as `:148` does in L1-1.
- Tests: each line on `move-source`, `move-destination`, `after-move-home`; a ✓ on the moved-in
  workout sends the same row write as on a due day; no slot renders when none is handed; owed line
  `:102`'s cases.

### L1-4 · Extras (L11)

- `extras-section.tsx` (NEW): an "Extras" `h3` with its intro, inside `DayScreen`'s section (items are
  `h4`), today's extras in logged order. **Offered** as the gate table says; otherwise one why-line:
  `extra.why.yesterday`, `future` or `noProgram` (`index.html:2957-2960`).
- `add-extra-sheet.tsx` (NEW): the shared picker (crossing 3), then **sets and amount, both optional,
  both or neither** (hint `extra.done.hint`; one filled alone shows `extra.err.both` on the empty
  field, `index.html:2969, 2978`); a `check` item takes no fields (`index.html:12000-12050`). "Add to
  today". One
  `clientId` per attempt. The picker's "Use as typed" cannot be stored (K9 takes a movement id) and
  the day page loads no picker data: R2 and R3.
- `use-extras.ts` (NEW): the three writes; each K9 refusal shown in place. **Undo** sits in the list
  as its last `<li>`, after the cards, as the prototype has it (`index.html:9086-9111`). `UndoLine`'s
  own contract places it above the first section and renders a `div`, so L1-4 wraps `UndoLine` in its
  own `<li>` while an undo is possible (R8, lane-side); `UndoLine` itself is unchanged.
- **Focus and announcements:**

  | Action                       | Focus goes to                                                     | Announced                                         |
  | ---------------------------- | ----------------------------------------------------------------- | ------------------------------------------------- |
  | Add                          | the new extra (`li tabindex=-1`), resolved once the refresh lands | from the sheet's `onReturned` (`sheet.tsx:42-48`) |
  | Cancel                       | the opener                                                        | —                                                 |
  | Remove                       | Undo; Remove is `aria-disabled` during the round trip             | —                                                 |
  | Undo                         | the restored extra                                                | —                                                 |
  | Undo withdrawn while focused | the Extras heading (`tabindex=-1`, `index.html:9105`)             | —                                                 |

- **A stated limit:** Remove is offered on any writable day (spec L11, Q8). Undo lasts until the next
  extras write on that day or the page is left; after that, a removed extra of yesterday's cannot be
  added back (extras are today-only). The screen already says so: yesterday's why-line,
  `extra.why.yesterday`, is the limit, and no new copy is added. **It is tied to each Remove:** on a
  day where `extra.why.yesterday` is the line shown (not `future` or `noProgram`), it renders above the cards (`index.html:9110`) and each
  Remove carries `aria-describedby` to it, so a screen reader hears the limit at the button.

### L1-5 · The set table's last rules (L6, L7, L15)

- **L6's grace** (`use-row.ts:661-680`): after the double-tap check and after `lastTap` is set, a ✓
  within `LATE_GRACE_MS` of a Change that **succeeded** confirms it and returns. The grace tap sets
  `lastTap`, so a tap 100 ms later is a double tap, not an un-tick. **One clock:** the landing time is
  `performance.now()`, compared with `event.timeStamp`; the component test fakes both. Tests titled
  `RG06: …` (the register counts it only so, `register.test.ts:187-195`): inside the grace, beyond it,
  the grace−10 ms / +100 ms pair, and a refused Change opens no grace; in a real browser, Playwright
  checks both sides: a ✓ about 300 ms after a Change stays ticked, and one well past 700 ms un-ticks.
- **L7:** an added set makes the item stop looking done until it is ticked; the progress count
  follows contract invariant 13 (`shown-progress.ts`). **"Remove set n" shows only on a never-ticked
  added row**, in place of "+ Add set" and on the last set only, and focus returns to "+ Add set"
  (`index.html:8232-8251, 13677-13687`). A ticked-then-un-ticked added set is stored, so it gets no
  Remove (re-tick is its way out). `removeSet` becomes visible "Remove set n" with the item in its
  `aria-label` (`index.html:3728-3729`). ⋯ More stays hidden in G1a (Q5): the prototype shows it only
  where it has an action, and its actions are G1b's and G2's. L7's first sentence is tested with
  chunk 9.
- **L15:** a reps-only Previous beside a load column reads "no weight × 15" (`index.html:3571`), a
  bare "15" only with no column beside it; seconds already carry "s". A `row-values.test.ts` case each.

### L1-6 · The day page fits 320 px at 200% text (L16)

The set table is `table-fixed` with rem columns that sum to 280–408 px at 200% text against a card of
about 206 px, and the card header's count and Collapse do not wrap (lens 2's math). L1-6 builds what
the prototype does there (`index.html:1258-1275, 2103-2145`): automatic table layout, Previous on its
own line under each set, a set's fields on their own line only where one line cannot fit (Q9), a header row that wraps. **Enlarged text is
detected with rem-based media queries**, which follow the browser's text-size setting; the decision
goes in `day-page.md`. Files: `set-table.tsx`, `row-parts.tsx`, `workout-card.tsx`. The page's
gutter is not the day screen's: it is `PAGE_COLUMN_BOX_CLASS` (`lib/constants.ts`), applied in
`components/layout/app-shell.tsx`, so narrowing it changes every page, as the prototype does (R10).

_Amended 2026-12-10 (board `lane/day-page-2/folded-detail-held`): L1-6 also lays out the folded
section line (`collapsed-line.tsx`) at 20rem. At 320 px with 200% text its text column is about
35 px beside the count, so "Bodyweight" wraps a letter at a time; L2-1 (#1010) measured the line at
1186 px with its change line as the `detail`, and held the detail back. L1-6 stacks the line's
parts at `narrow:`, then passes L2-1's change line as Bodyweight's `detail` again
(`bodyweight-section.tsx`, a one-line seat-2 hunk) with a folded check at 320 px and 200% text in
`bodyweight-receipt.spec.ts`._

**The arithmetic, written into `day-page.md` with the rules.** L1-6 takes the prototype's whole
enlarged-text rule set at 20rem (`index.html:2125-2145`), not the fields alone: the page's side
padding to 0.5rem and the workout band's `-mx-4 px-4` with it (`PAGE_COLUMN_BOX_CLASS` and
`WORKOUT_BAND_CLASS`, `lib/constants.ts:626`, tied by `band-tokens.test.ts`; outside the seat, R10),
the item's to 6 px, a superset's rule to 0, and the ✓ column down to the 44 px button (today `w-14`,
112 px at 200%, `set-table.tsx:204`). At 320 px with 200% text the card's content box is
then 320 − 2 × 16 − 2 × 6 − 2 = 274 px (272 inside a superset). **The prototype's 2.25em fields do
not hold the values**: 72 px wide, about 66 px inside, against `1012.5` (about 102 px at 32 px text)
and `1000` (about 76 px). Fields sized for their widest value need Set (~40) + load (~108) + reps
(~82) + ✓ (44) + cell padding (~16) = about 290 px, more than 272. **So at that size a two-field set
takes two lines (Q9):** "Set N" on line one; both fields and the ✓ on line two, about 108 + 82 + 44 +
16 = 250 px of 272, so the ✓ sits beside the values it records and the focus order matches the
screen. Still one `tr` per set; fields keep their width (no 72 px field). A `tr` laid out as grid or
flex keeps explicit table roles, or the PR shows an accessibility-tree check. **Its query is sized
from this arithmetic, not the 20rem rule:** two lines below about 10.5rem (336 px at 200% text; 168 px at
normal text, so never on a phone), since at 390 px with 200% text one line fits (344 px against 290). L1-7's field check
stays as written. A third field (two weights) is G1b's and chunk 9's to fit. **Each rule names the width and
text-size pairs it hits:** a `max-width: 20rem` query fires at 320 px with normal text and at every
phone width with 200% text; Previous moves to its own line only under the enlarged-text rule, never
at 390 px with normal text.

### L1-7 · The browser run for L16

In `e2e/day-page.spec.ts`, against the preview route, in the Chromium project. **200% text is
Chromium's `Page.setFontSizes` over CDP** (standard 32), the user's own setting; neither a root
font-size override (it leaves breakpoints at 16 px) nor page zoom. At 390, 820 and 1280 px, and at
320 px with 200% text, each state is reached by its own steps: each day fixture; the extras sheet
open; a refusal through `fail=next`; Remove then Undo; Move back's toast. Per state:
`expectNoHorizontalOverflow`, with the width in its `label` argument (R9, lane-side: no change to
`contexts.ts`); `expectNoOverflowWithin` on each open
sheet; a width check (not only height) on every control; each `td`'s `scrollWidth <= clientWidth`;
**each set table's right edge at or inside its card's content box** (automatic layout grows a cell
rather than overflow it, so a table can spill into the padding unseen by the other checks); and
**`input.scrollWidth <= clientWidth`** after typing the widest value each field takes (`1012.5` in
a load, `1000` in reps), which a cell check cannot see (WCAG 1.4.4).
Superset Previous already spills at 320 px on `main`; L1-6 owns that.

_Amended 2026-12-12 (L1-7's UX lens, before implementation): the sizes are 390 and 320 px at 100%
and at 200% text, every fixture at each, because R11's container variants (after this section was
written) put the one-line `compact:` row at 390 px with 200% text and the narrowed gutter at 320 px
with normal text, which the four sizes above never reach; 820 and 1280 px walk a named wide set,
where no L1-6 rule applies. The run asserts the layout each size gets, and measures Add an extra's
sheet through its fields. It found two defects, fixed here: a closed day's logged values (board
day-page-11, a CSS probe) and the movement picker's search field at 200% text (board day-page-12,
`lane/day-page/picker-min-w`)._

### L2-1 · The weigh-in's change since last time (L12, L17)

- **The reference:** R4 has the page read the weigh-in before the day into a new page prop whenever
  the section renders a logged weight, on any day; `lastBodyweight` is unchanged, and the DAL already
  returns the weigh-in strictly before `day`. The prop's type tells "not read" from "none", so "First
  weigh-in" shows only for a real none.
- **The line:** `WEIGH_IN_COPY.since(day, diff, change)`, `sinceOther` when the units differ (never
  converted), `first` with none; on every logged weigh-in, read-only days included, against the
  weigh-in before **that** day. **One colour whichever way it went** (`index.html:8579`). It is the
  folded line's `detail` (`collapsible-section.tsx:30`) when the section folds, describes Change
  through `aria-describedby`, and joins the ✓'s announcement (A-05) through the prototype's
  `bw.announce` joiner, which seat 1 adds to `weigh-in-copy.ts` in L1-w and seat 2 composes in
  `bodyweight-form.tsx` (R5, lane-side).
- **L17's test**, on the rendered section: a `kid` fixture with a loss and with a gain; it fails on
  any word `excludedWordsIn` finds and any figure but the weight, its reference and their
  difference, and asserts the same class for the loss and the gain.

### L2-2 · The note before a far weigh-in is saved (L13)

- **On the screen only** (Q1; ADR 0010 rule 2): the ✓ that stores calls the existing action
  unchanged. The first ✓ on a weigh-in more than `BODYWEIGHT_SOFT_CHANGE` from its reference stores
  nothing and shows `checkNumber(...)`, with `otherUnit` when the number fits only the other unit.
- **The note is tied to its number:** typing clears it, and a new value is judged again (the
  prototype keys it on value and unit, `index.html:13745-13750`).
- **The grace:** a ✓ inside `SURE_GRACE_MS` is ignored; "Save N lb" stores at once, as the frozen
  wording says (Q6: spec L9 and L13, `soft-notes.ts`; the grace is the ✓'s only). A ✓ on the same
  value after the grace stores too (`bodyweight.ts:49`), and has its own test beside the one inside
  the grace. One clock, as in L1-5. The form has no double-tap window today; none is added.
- **Elements:** the note is a `div role="group" tabindex=-1` labelled by its text, no `role="alert"`,
  and the live region stays quiet. "Fix the number" is `type="button"` (inside `<form action>`, a
  default button would submit the far number) and comes first; "Save N lb" is the primary. Both are
  stacked, full width, `h-auto min-h-11 whitespace-normal` (as `clear-day-banner.tsx:142`), and the
  form row wraps below 20rem.
- **Focus:** the note on show; after Save, Change; after Fix, the field with the caret at the end.
- **The reference's day:** `refDay`'s `when` is the weekday within six days, else the date
  (`index.html:13768-13771`).
- **L17's test** extends to the rendered note, with a loss and with `otherUnit`.
- **The e2e that logs weights** (`steps.ts:147-166` `logBodyweight`, and specs that log far-apart
  weights on one athlete: `a11y.spec.ts:262`, `export-full-day.spec.ts:63`) would stall on the note.
  R6 lands with or before L2-2.

### L2-3 · The same note on a weigh-in's Change (L13)

The prototype runs the check on Change too, on the screen, skipping the row being edited
(`index.html:13727-13785`); it is G1a (Q7). Change goes through `single-value-amend.tsx`, shared with
practice and outside seat 2: R7 gives it an optional pre-submit prop, paired with R4's reference.
`otherUnit` is left out there, because Change's unit is text, not a picker
(`single-value-amend.tsx:43`). The note is L2-2's own element and rules, passed in through R7's prop,
never a second copy: typing clears it, the ✓'s grace, Fix as `type="button"`, the stacked buttons.
After Save on Change, focus returns to Change, as after any amend. L2-3 stays seat 2's last build PR.

### The e2e PRs (L1-e, L2-e)

One per slice going live, after its integration PR: slice 1 (L4, L5 across a reload), slices 3 and 4
(P4, Move back, L11) in `e2e/day-page.spec.ts`; the weigh-in in the existing weigh-in specs (Q2),
including 320 px at 200% text with the note open, which the preview route cannot show. Each seeds
from its seat's block in `lanes.ts` (seat 1: athletes a20–a24, ordinals 20000–20499, mutations
735–739; seat 2: a25–a29, 20500–20999, 730–734).

_2026-12-23, slice 1 as built (board `lane/day-page/l1-e-go`):_ the journey adds its own athlete and
program through the forms, as Program order's and the fold's journeys do, instead of seeding from
`lanes.ts`: a ✓ and an un-tick change every later visit to the day, and `lanes.ts` is a contract
file. It copies the fixture's Heavy A onto every weekday, so it passes on any day, and finds its
item on the page, since the copy takes the household's own movement names.

## Contract requests

Filed with the desk as one batch (`day-page-2`) and answered before this plan's PR opened (board
record `lane/day-page/3a-panel-answers`). The six marked **contract owner** go to it as one batch PR;
the three marked **lane** need no request and are built in the PR named. R10 came from round 2's fix
re-check; the desk put it in the same batch (`lane/day-page/narrow-set-row`). Each blocks only the PR named.

| #   | As answered                                                                                                                                                                                                                      | Who                      | Blocks |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------ |
| R1  | The pure, shared half of the fill with `copied` as a source, its case and the fake (owed line `:133`); the DB writer stays in 2w                                                                                                 | contract owner           | L1-2   |
| R2  | An optional picker prop that hides its new-item entry ("Use as typed", `movement-picker.tsx:183-186`) for extras                                                                                                                 | contract owner           | L1-4   |
| R3  | The preview harness hands the picker's options to the day screen; the live read is crossing 3 step 4, at `addExtra`'s Gate B                                                                                                     | contract owner           | L1-4   |
| R4  | `page.tsx` reads the weigh-in before a logged day into a page prop; `lastBodyweight` unchanged; the read count held, with a logged-weight case added to `day-page.reads.test.ts`                                                 | contract owner           | L2-1   |
| R5  | The prototype's `bw.announce` joiner in `weigh-in-copy.ts` (seat 1, L1-w), composed in `bodyweight-form.tsx` (seat 2, L2-1)                                                                                                      | lane                     | L2-1   |
| R6  | `e2e/steps.ts` confirms the weigh-in note when it shows                                                                                                                                                                          | contract owner           | L2-2   |
| R7  | An optional pre-submit prop on `single-value-amend.tsx`, paired with R4                                                                                                                                                          | contract owner           | L2-3   |
| R7b | _Added 2026-12-10 (board `lane/day-page-2/describedby-prop`):_ an optional `describedBy` on `single-value-amend.tsx`'s closed Change, carried by L2-1                                                                            | lane (one-off)           | L2-1   |
| R7c | _Added 2026-12-11 (board `lane/day-page-2/amend-line-narrow`):_ Change's field line may wrap at `narrow:`, the ✓ ✕ beneath at the right, carried by L2-3                                                                         | lane (one-off)           | L2-3   |
| R8  | `UndoLine` wrapped in the lane's own `<li>` while an undo is possible; `UndoLine` unchanged                                                                                                                                      | lane                     | L1-4   |
| R9  | The width rides `expectNoHorizontalOverflow`'s `label` argument (`e2e/contexts.ts:77`); no change to `contexts.ts`                                                                                                               | lane                     | L1-7   |
| R10 | The page gutter (`PAGE_COLUMN_BOX_CLASS`, applied in `app-shell.tsx`) and `WORKOUT_BAND_CLASS`'s `-mx-4 px-4` narrow together at small widths, with `band-tokens.test.ts`; one UX reviewer at 360 px across the pages it changes | contract owner (R-batch) | L1-6   |
| R11 | _Added 2026-12-11 (board day-page-10, B-20261211-2249):_ two container variants, `compact:` and `two-line:`, after `narrow:` in `app/globals.css`, and one sentence in `docs/design.md`                                          | lane (one-off)           | L1-6   |

## Test plan

Component tests (Vitest + Testing Library) beside each file, against the named fixtures and the
preview fakes, pending and main fixtures both rendered, write inputs asserted with exact `toEqual`.
The preview route's a11y scan (`e2e/program-preview-a11y.spec.ts`) already covers every day fixture.
L1-7 runs the 320 px at 200% check on the preview route; L2-e on the live page for the weigh-in. Lane
L's e2e runs against the live page once a slice is live. Locally, one file at a time; the suite and
`e2e` run on CI. Every UI PR takes screenshots at three widths (`ui-screenshot`).

## Alternatives considered and rejected

- **Each new part as a pending screen on the preview route.** The guard refuses its import from the
  live `day-screen.tsx`; the preview already mounts the whole day screen with every pending fixture.
- **Seat 2 takes `weigh-in-copy.ts`.** It would owe seat 1's guide (§ The two seats).
- **One seat.** Seat 2 shares no file with seat 1 and waits on different requests.
- **The screen copies the earlier set itself** (the draft's `copySourceOf`). A second copy of the
  writer's rule, and the easiest build sends the copy, which the server stores `typed` for good.
- **The muted copy pre-filled as the value.** Typing appends to it, and a filled field reads as done.
- **A server re-check of the weigh-in note** (the draft's Q1 proposal). The contract says a soft note
  never becomes a late refusal; the desk answered screen-only.
- **L16 in one PR at the end.** Each control's focus test is written with the control; only the
  browser run and the layout are shared.

## Risks / rollback

- **A control appears before its writer.** The gate table and its two-sided tests; for L4, which no
  runtime gate can see, the merge order in § L1-2. Revert the PR;
  a screen stores nothing.
- **A fixture disagrees with the writer that arrives later.** The integration PR's producer proof,
  then lane L's e2e.
- **`use-row.ts` is edited by L1-1, L1-5 and L1-2.** Ordered, never at once.
- **The weigh-in note changes a live flow on merge, and stalls e2e that log far weights.** R6 lands
  with or before it; its tests cover far, near, the grace, retyping, and Save storing at once.
- **L1-6 changes the table's layout for every reader.** Screenshots at the three widths and at 320 px
  with 200% text, before and after.

## Out of scope / deferred

L1, L2, L8, L9, L10, L12's Detailed mode and L17's G1b strings (chunk 9); every writer, read and
action; the Move, Change days and missed-workout sheets (lane P); "Try the starter" (crossing 2, slice
5); L11's export.

## Answered questions

Asked of the desk as `day-page-1`, `day-page-2` and `day-page-3` (2026-12-10), answered the same day,
reviewed on Fable, favouring the prototype and the contract (board records
`lane/day-page/3a-plan-answers`, `lane/day-page/3a-panel-answers` and `lane/day-page/narrow-set-row`).
None needs a Delta.

| #   | Question                                                    | Answer                                                                                                                                                      |
| --- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Does the server re-check L13's far weigh-in?                | **No: the note is the screen's alone** (ADR 0010 rule 2; spec § Delta 2). The draft proposed a re-check; it changed. On Change: an integration request (R7) |
| Q2  | Where does seat 2's weigh-in e2e live?                      | **The existing weigh-in specs**; the contract owner adds them to lane L's list                                                                              |
| Q3  | The spec's stale lines (L14 in 3a's row; #845 called open)  | **The contract owner's next spec touch fixes both**                                                                                                         |
| Q4  | Which read carries the old day's "moved to" line?           | **`DayPlan.movedAway`**, with `DAY_COPY.movedTo`. No contract request                                                                                       |
| Q5  | Does L7's ⋯ More ship in G1a?                               | **No: it stays hidden** until it has an action (G1b, G2); L7's first sentence is tested with chunk 9                                                        |
| Q6  | Is "Save N lb" ignored inside the grace, like ✓?            | **No: Save stores**, as the frozen wording says (spec L9, L13; `soft-notes.ts`). The lane's proposal would have needed a Delta                              |
| Q7  | Does L13's note run on a weigh-in's Change in G1a?          | **Yes**, on the screen, skipping the edited row, as the prototype does (L2-3, R7)                                                                           |
| Q8  | May yesterday's extra be removed, when it cannot come back? | **Yes**, on any writable day; `extra.why.yesterday` already states the limit                                                                                |

| Q9 | How does a two-field set break at 320 px with 200% text? | **"Set N" on line one; both fields and the ✓ on line two**, one `tr` per set, fields at full width, table roles kept (the prototype's own weigh-in rule). The lane proposed the ✓ on line one; the desk put it beside its values. No Delta |

There are no open questions.

## Review-response log (adversarial panel)

Lenses, from AGENTS.md → "Review by risk": anything a person sees → `ux-reviewer`, three times (new
flows: the extras sheet and the weigh-in note); other product code → `correctness-reviewer`. No
external read (a plan). Models: high-stakes no · correctness: opus, ux ×3: opus (the milestone sets
lane L's plans and panels on Opus).

> Panel cost: correctness 204k · 9m00s, ux lens 1 156k · 5m32s, ux lens 2 183k · 6m27s, ux lens 3
> 124k · 4m41s.

### Round 1

Every BLOCKING and SHOULD finding was checked against the code before its verdict.

| #       | Lens        | Critique (short)                                                                                    | Verdict                         | Resolution                                                                                               |
| ------- | ----------- | --------------------------------------------------------------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| C-B1    | Correctness | L12's reference is never read once a weight is logged (`page.tsx:79-80`); the test could not fail   | **accepted**                    | R4; L2-1 waits on it; gate row moved; L2-1 is the live proof (amended 2026-12-10)                        |
| C-B2    | Correctness | L5's after-reload half is not built: nothing reads `unticked`                                       | **accepted**                    | Today row corrected; new L1-1; owed line `:148`                                                          |
| C-B3    | Correctness | Move back on a day is lane L's and was dropped                                                      | **accepted**                    | L1-3 builds the toast, gated on `moveWorkout`; owed line `:102`                                          |
| C-B4    | Correctness | The screen could send the copy, stored `typed` for good; `copySourceOf` re-writes the writer's rule | **accepted**                    | L1-2: muted field sent absent, exact `toEqual`; R1; gate on the shared fill                              |
| C-S5    | Correctness | L6's grace: `lastTap`, the clock, a refused Change, RG06's title                                    | **accepted**                    | L1-5's first bullet                                                                                      |
| C-S6    | Correctness | L13 stalls e2e outside both seats; Q1's proposal contradicts the spec                               | **accepted**                    | R6; Q1 answered screen-only                                                                              |
| C-S7    | Correctness | "Add an extra" offered where `addExtra` refuses; Remove and Undo on the wrong member                | **accepted**                    | Gate table and L1-4                                                                                      |
| C-S8    | Correctness | L15 wrong for G1a                                                                                   | **accepted**                    | "no weight × 15"; tests                                                                                  |
| C-also  | Correctness | Q4 answered; ⋯ More absent; weigh-in at 320 px; fold; owed lines; Change; cite `:406`; late pop-in  | **accepted**                    | Each folded in above; the late pop-in predicted locally                                                  |
| U1-B1   | UX 1        | The prototype's copy line and the field hint dropped; copy as placeholder unstated                  | **accepted**                    | L1-2                                                                                                     |
| U1-B2   | UX 1        | = C-B1                                                                                              | **accepted**                    | R4                                                                                                       |
| U1-B3   | UX 1        | ⋯ More does not exist; in G1a it would hold only a hint about G1b                                   | **accepted**                    | Q5: answered, it stays hidden until chunk 9                                                              |
| U1-S1   | UX 1        | Remove set n on a stored set; one-slot swap; focus; visible/aria split                              | **accepted**                    | L1-5                                                                                                     |
| U1-S2   | UX 1        | Extras' offer rule, why-lines, picker's "Use as typed", picker data, sets and amount                | **accepted**                    | L1-4; R2, R3                                                                                             |
| U1-S3   | UX 1        | L13 on Change; typing clears; button order; focus; Q1 client-first                                  | **accepted**                    | L2-2, L2-3, R7, Q7; Q1 answered screen-only, which is client-first                                       |
| U1-S4   | UX 1        | Go to link; missed link under the nav; tag in the eyebrow; slot hidden once started                 | **accepted**                    | L1-3                                                                                                     |
| U1-S5   | UX 1        | Change line hidden by the fold, unannounced, today-only                                             | **accepted**                    | L2-1                                                                                                     |
| U1-also | UX 1        | Per-control focus targets; L15 reps-only; Previous's "as set n" tail; program name on the old line  | **accepted**, tail **rejected** | Focus per PR; L15; program name in L1-3. The Previous tail is the "Last time" sheet's ground, outside 3a |
| U2-B1   | UX 2        | Table and header cannot fit 320 px at 200%; no PR budgets the layout                                | **accepted**                    | New L1-6                                                                                                 |
| U2-B2   | UX 2        | The L16 run cannot fail: method, sheets, width, in-cell overlap                                     | **accepted**                    | L1-7; R9                                                                                                 |
| U2-B3   | UX 2        | The note's buttons overflow at 320 px; the weigh-in is not on the preview route                     | **accepted**                    | L2-2's elements; L2-e                                                                                    |
| U2-S1   | UX 2        | Extras' focus, announcing inside a sheet, `UndoLine` placement, headings                            | **accepted**                    | L1-4's table; R8                                                                                         |
| U2-S2   | UX 2        | "Fix the number" would submit; the note's element; the announcement; the describedby                | **accepted**                    | L2-1, L2-2; R5                                                                                           |
| U2-S3   | UX 2        | The placeholder fails contrast; axe cannot see it                                                   | **accepted**                    | L1-2                                                                                                     |
| U2-S4   | UX 2        | Moved-here silenced inside the `<h3>`; the inline link fails 44 px; the slot's place                | **accepted**                    | L1-3                                                                                                     |
| U2-S5   | UX 2        | ⋯ More's semantics; Remove set's focus; each PR owns its focus tests                                | **accepted**                    | Q5; L1-5; § The PRs                                                                                      |
| U3-B1   | UX 3        | = C-B1                                                                                              | **accepted**                    | R4                                                                                                       |
| U3-B2   | UX 3        | The ✓ does not log the number the screen showed                                                     | **accepted**                    | = C-B4                                                                                                   |
| U3-S1   | UX 3        | The note is not tied to its number                                                                  | **accepted**                    | L2-2 (server half moot: Q1)                                                                              |
| U3-S2   | UX 3        | No note on Change                                                                                   | **accepted**                    | L2-3, R7, Q7                                                                                             |
| U3-S3   | UX 3        | Save skips the grace                                                                                | **pushed back** (Q6)            | The frozen wording has Save store at once; the grace is the ✓'s. "Fix the number" stays nearest the ✓    |
| U3-S4   | UX 3        | L17's rendered test misses the note; colour by direction                                            | **accepted**                    | L2-1, L2-2                                                                                               |
| U3-S5   | UX 3        | Undo's placement; yesterday's removed extra cannot come back                                        | **accepted**                    | L1-4; the limit stated; Q8                                                                               |
| U3-S6   | UX 3        | Remove set n on a stored set                                                                        | **accepted**                    | = U1-S1                                                                                                  |
| U3-also | UX 3        | `refDay`'s day; the announcement; the fold                                                          | **accepted**                    | L2-1, L2-2                                                                                               |

### Round 2

The four lenses that raised a BLOCKING re-read only the revised passages (`effort: medium`, Opus),
after the desk's answers to Q5–Q8 and R1–R9 were folded in. Every P0 and P1 was checked against the
code before its verdict.

> Round 2 cost: correctness 68k · 1m18s, ux lens 1 60k · 0m57s, ux lens 2 68k · 1m42s, ux lens 3 56k
> · 0m40s.

| Lens        | Round-1 findings                                                                       | Count              |
| ----------- | -------------------------------------------------------------------------------------- | ------------------ |
| Correctness | C-B1, C-B2, C-B3, C-S5 closed; C-B4 reopened as C2-B1                                  | P0 1 · P1 0 · P2 2 |
| UX 1        | U1-B1, U1-B2, U1-B3, U1-S2, U1-S3 closed                                               | P0 0 · P1 0 · P2 3 |
| UX 2        | U2-B1, U2-B2, U2-B3, U2-S5, R8 closed                                                  | P0 0 · P1 2 · P2 2 |
| UX 3        | U3-B1, U3-B2, U3-S2 closed; U3-S3 pushed back, implemented coherently; U3-S5 half open | P0 0 · P1 1 · P2 1 |

| #      | Lens        | Critique (short)                                                                                                                                            | Verdict          | Resolution                                                                                      |
| ------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------- |
| C2-B1  | Correctness | R1 ships the shared fill's copy before the writer uses it (`log-row.ts:282` fills from the target only): the screen would show one number and store another | **holds (P0)**   | L1-2 merges after 2w's P80 writer; gate row corrected; L1-5 moved ahead of L1-2 in `use-row.ts` |
| C2-P2a | Correctness | The Playwright grace check passes with no grace                                                                                                             | fixed (one line) | L1-5 checks both sides in a real browser                                                        |
| C2-P2b | Correctness | R4's "read count held" is not tested on a logged day                                                                                                        | fixed (one line) | R4's row adds the case                                                                          |
| U2-S1' | UX 2        | L1-6's parts do not add up at 320 px with 200% text; breakpoints unnamed                                                                                    | **holds (P1)**   | L1-6 takes the prototype's whole rule set and writes the arithmetic and each rule's pairs       |
| U2-S2' | UX 2        | L1-7 misses a table spilling into its card's padding, and a field clipping its value                                                                        | **holds (P1)**   | L1-7 adds both checks                                                                           |
| U2-N1  | UX 2        | `expectNoHorizontalOverflow`'s message still says 360 px (`contexts.ts:72`)                                                                                 | held at P2       | Outside the lane (R9 changes no `contexts.ts`): a tech-debt row                                 |
| U2-N2  | UX 2        | The Extras heading that takes focus needs `tabindex=-1`                                                                                                     | fixed (one line) | L1-4's focus table                                                                              |
| U3-S1' | UX 3        | Yesterday's why-line is about adding and tied to no Remove; a screen reader never hears it at the button                                                    | **holds (P1)**   | L1-4: the why-line above the cards, each Remove `aria-describedby` to it; no new copy (Q8)      |
| U3-P2  | UX 3        | The note on Change cannot offer the other unit                                                                                                              | held at P2       | A tech-debt row, tied to Change's unit becoming a picker                                        |
| U1-P2a | UX 1        | L2-3 does not say which of L2-2's rules carry over                                                                                                          | fixed (one line) | L2-3: L2-2's own element through R7; focus to Change after Save                                 |
| U1-P2b | UX 1        | A ✓ on the same value after the grace stores, untested                                                                                                      | fixed (one line) | L2-2 states it and tests it                                                                     |
| U1-P2c | UX 1        | "Both or neither" names no error                                                                                                                            | fixed (one line) | L1-4 cites `extra.done.hint` and `extra.err.both`                                               |

A further copy line on yesterday's removal ("It can't be added back"), which lens 3 offered as a
later step, is new copy that Q8 ruled out for G1a: a tech-debt row, not this plan.

**Fix re-checks** (each lens read only the fix to its own finding, `effort: medium`, Opus): C2-B1
closed (P2: the Risks line names the merge order for L4, fixed); U3-S1' closed (P2: the
`aria-describedby` applies only where `extra.why.yesterday` shows, fixed); U2-S2' closed. **U2-S1'
not closed:** the revision's 72 px fields cannot hold `1012.5` or `1000` at 200% text, so L1-7's
field check would fail on L1-6's own layout. Verdict: holds (P1). The arithmetic is corrected in §
L1-6, and the layout choice it forces is Q9, which blocks only L1-6; the band's padding is R10 (the
lens's P2, outside the seat). Three P2s went to the `Tech-Debt (Beta 1)` sheet: "expectNoHorizontalOverflow's
failure message always says 360px, whatever width the test ran at", "The far-weigh-in note on a
weigh-in's Change cannot suggest the other unit", "Removing yesterday's extra does not say that it
cannot be added back".

**Q9 answered** (`lane/day-page/narrow-set-row`): "Set N" on line one, both fields and the ✓ on line
two, at about 250 px of 272; R10 joins the contract owner's batch and covers the page gutter, which
`app-shell.tsx` applies, not the day screen (the revision had said otherwise; corrected). U2-S1'
re-checked on that fix alone.

**Q9's fix re-check** (lens 2, the fix alone): U2-S1' **closed** (line two is 108 + 82 + 44 + 16 =
250 px of 272; R10 covers the gutter and the band). Its P2, that the two-line rule fired at every
phone width with 200% text where one line fits at 390 px, is fixed in one line: the rule's query is
sized from the arithmetic (§ L1-6).
