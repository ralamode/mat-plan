# BETA1-G1 chunk 9 — lanes L and P: the weights screens (G1b)

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`, chunk 9 of the
> [G1 spec](../specs/beta-1-g1-first-invited-family.md#chunks-in-order). Branch of this plan:
> `docs/beta1-g1b-chunk-9-plan`. Each later PR cuts its own branch (§ The PRs).
> Written against `main` at `da7a9377`. Chunks 7 and 8 and the contract owner's "G1b shapes and
> fixtures" step are not merged, so a shape the spec does not already fix is marked **proposed**
> (chunk 7's plan, #1166) or **pending g1f** (§ What chunk 9 consumes). The weight writer rules are
> "G1b's Delta", which the contract owner writes before `g1f`'s fixtures freeze (board record
> `lane/contract-shapes/g1b-delta`): this plan lists what it needs as requests and authors no rule.

## Where this sits

- **Pillar:** Beta 1, gate 1, its second half (G1b, the weight work). **Milestone:**
  [beta-1.md](../milestones/beta-1.md), bar `wt` of its Gantt ("Chunk 9 - weights screens", after
  `cat` and `g1f`).
- **This plan:** every chunk 9 screen, on the day page (lane L, two seats) and the programs pages
  (lane P). It owns no writer, read, schema or action.
- **What gates it:** the `g1f` bar, the contract owner's hand-off of G1b's shapes and fixtures,
  which waits on chunk 7's migrations. Chunk 8's map is what gives the library's movements their
  load class.
- **What waits on it:** the invite waits on three PRs and their integration: P8, P9 and P10 (a prescribed
  weight is checked when it is saved, when someone is put on the program and when an archived athlete
  is restored; the maintainer, 2026-12-23). They work before the basis columns exist (R19 says how). Nothing else here gates the
  invite or G2 (spec § Delta 2). The
  milestone's surface rule orders chunk 9 against G2 on the day page and the programs pages: one
  surface is never edited by both at once ([beta-1.md](../milestones/beta-1.md#g1b-and-g2-on-the-same-surfaces)).

_Roadmap alignment (2026-12-23): advances `BETA1-G1` chunk 9 (G1b); gates nothing in G2 (spec §
Delta 2: G1b does not gate G2), and P8 to P10 gate the invite; `ID-1`'s keep-open items untouched (no identity, household or sharing
change). Checked against the private roadmap; nothing to add here._

## Goal

A parent can program and an athlete can log weights the way the accepted prototype shows: each
item's weight columns come from its movement, every untouched weight field shows what ✓ will store
and where it comes from, a second labelled weight can be added (to logged sets too) and removed
again, a far-off number asks before it is kept, a household that wants it can log several weigh-ins
a day, and a parent can start a program weeks ahead, add a weight to a bodyweight item, and make a
new item that knows how it is loaded. **No load reaches a set that nobody typed or saw.** Every rule
that decides a stored value stays the contract owner's (§ Contract requests): the screens show, ask
and send.

## Acceptance

The spec's chunk 9 row, verbatim: _"L1, L2, L8, L9, L10, L12 (Detailed), L17 for G1b's weigh-in
strings; P5, P6, P7"_, plus L7's first sentence (spec § Delta 7, decision 9) and L13's Detailed
reference (spec :859 places L12/L13 in chunks 7 to 9), and L11's optional weight (K9's
`weight?`, the maintainer's answer, item 7), and the check on a prescribed weight (item 4), which
is in no criterion yet. The criteria are the spec's § Acceptance
criteria → Logging and Programs, as § Changed criteria last edited them. Done when:

- each criterion below has the test the spec names, green on `main`;
- each screen is green on the preview route before its Gate B, and in its lane's e2e after it;
- `day-page.md` and `program-builder.md` carry each new file and invariant in the PR that adds it.

**Where each criterion stands on `main` today** (read at `da7a9377`):

| Criterion        | Today                                                                                                                                                                                                                                                                              | Left for chunk 9                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| L1               | A row's fields come from `TRACKING_TYPE_FIELDS` (`pieces.ts:289`) through `fieldsOf` (`row-values.ts:51-58`): one quantity slot plus reps; `RowField` is `'quantity' \| 'reps'` (`:43`). `QUANTITY_SLOT_CODES` is `primary, vest, ankle, wrist, distance` (`quantity-slots.ts:26`) | All of it, on K2, K3 and K5's G1b columns                                                       |
| L2               | The shared fill copies reps only (`rowCopy`, `value-origins.ts:176`; `fillRowWithOrigins`, `:203`). A load that must be typed has no placeholder (`mustTypeLoad`, `row-parts.tsx:378-380`). The docblock defers weights to "G1b's Delta" (`day-shapes.ts:482`)                     | Every untouched source shown and sent (R0, R1)                                                  |
| L7, sentence one | No ⋯ More anywhere in `components/day/` or the builder                                                                                                                                                                                                                             | ⋯ More, with the done hint                                                                      |
| L8               | Nothing                                                                                                                                                                                                                                                                            | All of it, late weights included (R4)                                                           |
| L9               | `SURE_GRACE_MS` exists (`soft-notes.ts:19`); `no_copy` is stored (`schema.ts:800`) and read (`value-origins.ts:69`); no `FAR_WEIGHT`                                                                                                                                               | The note on the screen; the predicate, reference and mark the server's (R2)                     |
| L10              | Nothing; the extras' Undo is the pattern (`extras-section.tsx`, `use-extras.ts`)                                                                                                                                                                                                   | All of it (R5)                                                                                  |
| L12 Detailed     | `BODYWEIGHT_CONTEXTS = ['morning']` (`bodyweight.ts:27`); no household mode. `WEIGH_IN_COPY.logged` hard-wires "Bodyweight" (`weigh-in-copy.ts:41`) and has callers in seat 2's files (`bodyweight-form.tsx:292`)                                                                  | All of it (R6, R7, R8); the Detailed switch is lane O's                                         |
| L13 Detailed     | Simple's reference only                                                                                                                                                                                                                                                            | `nearWeigh`'s reference, passed in (R8)                                                         |
| L17 G1b          | `weigh-in-copy.test.ts:105-124` holds G1a's strings to `CHILD_WEIGH_IN_EXCLUDED_WORDS` (`bodyweight.ts:220`)                                                                                                                                                                       | The named weigh-ins' change lines, Practice and Overnight join it                               |
| P5               | `from` is today or tomorrow: the schema leaves it open (`program-shapes.ts:626-636`), the writer refuses the rest as `invalid` (`assign.ts:148-149`). The day page knows only "Starts on a program tomorrow." (`day-copy.ts:348`)                                                  | The start date, the preview, the day page's later-start line (R9)                               |
| P6               | The type is chosen in "+ New item" and only shown on the card (`item-card.tsx:203-205`); `prescribedText` (`prescribed-text.ts:54`) has no weight on a bodyweight item                                                                                                             | ⋯ More on the card, the weight fields, the frozen text (R10)                                    |
| P7               | `newItemSchema` is `{ name, trackingType }` (`program-shapes.ts:605-610`); a name already taken selects that item (`:229-231`; Create becomes "Select …", `item-picker.tsx:378-389`)                                                                                               | The count and weight questions, K10's table (R11)                                               |
| Item 4           | A prescribed weight is saved unchecked: `saveWorkoutSchema` asks only for a unit and a storable number (`program-shapes.ts:149`), and L9's note takes the target as its reference, so it never questions the target                                                                | The question before Save (P8), Put on (P9) and Restore (P10); the check the server's (R19, R20) |

## The seats

The L criteria go to `day-page` and P5 to P10 to `programs-pages`. Lane L's two seats below share no
file and owe no guide in common, so the desk may run lane L as one seat or two and places the
sessions (board record `lane/g1b-weights-plan/shapes-answer`, item 5; `process/day-page-seats`).

| Seat                    | Criteria                                                   | May change                                                                                                                                                                                                                                                                        | Guide                |
| ----------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| L seat 1 · `day-page`   | L1, L2, L7 (one), L8, L9, L10, L11's weight; P5's day line | `apps/web/components/day/**` (including `weigh-in-copy.ts`); `apps/web/e2e/day-page.spec.ts`                                                                                                                                                                                      | `day-page.md`        |
| L seat 2 · `day-page-2` | L12 Detailed, L13 Detailed, L17                            | In `app/p/[profileId]/`: the `bodyweight-*` files; `e2e/bodyweight-receipt.spec.ts`, `e2e/log-bodyweight.spec.ts` (four of these are not yet in the spec's lane list: R17)                                                                                                        | None                 |
| P · `programs-pages`    | P5 to P10                                                  | `apps/web/components/program-builder/**`; lane P's pages under `app/programs/` (not the `actions*` files); `e2e/program-builder.spec.ts`; for P10 only, `app/settings/athlete-list.tsx`, `app/p/new/add-athlete-form.tsx` and their tests (new to the lane: the desk places them) | `program-builder.md` |

**`components/day/weigh-in-copy.ts` stays seat 1's edit**, as chunk 3a ruled: seat 2's new strings
land there first, in W0, so seat 2 never waits on seat 1's queue.

**Outside every seat**, each a contract request through the desk, never an edit:
`packages/shared/**`, `packages/db/**`, the action modules, `lib/dal/**`, `lib/entries/**`,
`lib/constants.ts`, `components/movements/` (the picker), `components/ui/`, `app/globals.css`,
`app/p/[profileId]/page.tsx`, `app/settings/` (lane O; P10's one file excepted), `e2e/steps.ts`, `e2e/contexts.ts`, the
preview registry.

## What chunk 9 consumes

None of these is on `main`. Where the spec fixes a name and its values, this plan cites the spec.
Chunk 7's plan (#1166, not yet through its panel) proposes the rest; the desk relays them once they
freeze (board record `lane/g1b-weights-plan/shapes-answer`, item 1).

| Shape                                                                                                                                                    | Used by            | Status                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| K8: the slots `pre-practice`, `post-practice`, `bedtime`; `WEIGH_INS_MODES = simple, detailed`; `FAR_WEIGHT = { times: 2, lb: 20, kg: 9, eachTimes: 2 }` | W4, D1, D2, P8     | **fixed by the spec** (K8); placeholders as the prototype has them                                                                     |
| K10: the answers `{ name, counts, weight?, basis? }` and the frozen counts-and-weight table                                                              | P7                 | **fixed by the spec** (K10's row; § Changed shapes' table)                                                                             |
| K1: `weight_time`, `weight_distance`; `OFFERED_TRACKING_TYPES` until K10's PR deletes it                                                                 | W1, P6, P7         | named by the spec; proposed, #1166                                                                                                     |
| K2: the `load` and `added` slots (mass only); `kind` (`held`, `pack`, `vest`, `ankle`, `wrist`, `ankle_wrist`) and `basis` on both quantity tables       | W1–W5, P6          | proposed, #1166 (`basis` is stamped per row, nullable: the maintainer, 2026-12-23, board record `lane/g1b-data-plan/d1-basis-per-row`) |
| K3: `movements.load_class` (`LOAD_CLASSES`) and `movements.load_basis`, both nullable                                                                    | W1, W2, W4, P6, P7 | proposed, #1166                                                                                                                        |
| The household's `weigh_ins_mode` (`simple` default)                                                                                                      | D1, D2             | proposed, #1166                                                                                                                        |
| K5 (G1b) and the day read's weight members (R3)                                                                                                          | W1–W5              | pending g1f                                                                                                                            |
| Fixtures and fakes for each, in lanes L's and P's blocks (`fixtures/lanes.ts:30`), including R14's                                                       | every PR           | pending g1f                                                                                                                            |

## How a pending change stays out of the live app

Every change lands in a file the live page already imports, so, as in chunk 3a, **each control waits
on its data or its member**, and the screen never offers a write its endpoint refuses. **The weight
columns, their fill and their note go live together**: one page member, set by one integration PR
that lands with the ✓ and Change writers' G1b half (R0), so a weight field never shows without the
copy, the refusal and the note.

**Each integration PR merges only after every screen PR it turns on**, the milestone's rule
([beta-1.md](../milestones/beta-1.md), "One rule closes a slice"). A request's shape and fake land
before the screen PRs that build on them; its member is set last. So R0's member is set only after W1,
W2 **and W4** are on `main`, and the add-weight and remove members only after W3, W3b **and W5**.

| What                                                                    | Shown only when                                                                                      | Live from                                                                    |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Weight columns, what each untouched field stores, the note (L1, L2, L9) | the item carries its columns (R3) **and** the page passes the weights member (R0)                    | R0's integration PR (with R1, R2, R3), after W1, W2 and W4                   |
| ⋯ More, its hint, Add weight, a late weight (L7, L8)                    | the page passes the add-weight **and** the remove members (R4, R5), so a mistaken add has a way back | R4's and R5's one integration PR, after R0's and after W3, W3b and W5        |
| Remove the weight; Undo (L10)                                           | the same                                                                                             | the same                                                                     |
| "+ Add another weigh-in", the named lines (L12)                         | the household reads Detailed (R7) and the writer takes the slots (R6)                                | R6's integration PR; a household reaches it once lane O's switch ships (R13) |
| L13's Detailed reference                                                | the page passes it (R8)                                                                              | R8's integration PR                                                          |
| The weight on "Add an extra" (L11)                                      | the page passes the extra's weight member (R18)                                                      | R18's integration PR, after W7                                               |
| The day page's "Starts {program} on {date}" (P5)                        | the day read carries the next start (R9)                                                             | R9's integration PR                                                          |
| Put on's later start and preview (P5)                                   | the page passes the latest allowed start and the preview read (R9)                                   | the same, so the day page tells the truth first                              |
| ⋯ More on a builder item, its weight (P6)                               | the save accepts a prescribed weight (R10) **and** the day shows weight columns (R0 live)            | R10's integration PR, after R0's                                             |
| "+ New item"'s questions (P7)                                           | the picker's `newItem` takes K10's answers (R11)                                                     | R11's integration PR                                                         |
| The question before a far prescribed weight is saved (P8)               | the save answers with the weights to check (R19 a, the shape and fake)                               | R19 b, after P8 and **before the invite**                                    |
| The same question on Put on (P9) and Restore (P10)                      | their answers carry the weights to check (R20 a)                                                     | R20 b, after P9 and P10 and **before the invite**                            |

Each PR's tests render both sides: present with the pending fixture or fake member, absent with a
`main` fixture and the live member shape.

## The PRs

One concern per PR, each its own worktree and draft, through `ship-pr`, with a changelog fragment and
the Beta 1 Gantt (`wt` marked `active`, with `(this PR #NNN)`). **Every PR carries a focus table**
(control → where focus lands → what is said), one test per row (L16), and **extends the fit walk**
(`e2e/day-page.spec.ts:1035-1106` for the day page; the lane's own spec otherwise) with its new
state at 320 px and 200% text. Long button labels use the far note's pattern
(`bodyweight-far-note.tsx:207-225`: `h-auto min-h-11 whitespace-normal`, full width, stacked).
Sizes exclude tests and docs.

| #   | Seat | PR                                                              | Criteria                    | Waits for                     | Size      |
| --- | ---- | --------------------------------------------------------------- | --------------------------- | ----------------------------- | --------- |
| W-0 | —    | This plan                                                       | —                           | —                             | docs      |
| W0  | L1   | The named weigh-ins' and weight columns' strings                | L12, L17, L16 (strings)     | W-0                           | ~100      |
| W1  | L1   | Weight columns from the movement's load class                   | L1, L15 beside them         | g1f; R0's shape, R3, R14, R16 | ~300      |
| W2  | L1   | What an untouched weight field stores, and the refusal          | L2, L4 (weight)             | W1; R0, R1                    | ~280      |
| W3  | L1   | ⋯ More and Add weight                                           | L7 (one), L8                | W2; R4                        | ~350      |
| W3b | L1   | A weight added after sets are logged; changing its label        | L8                          | W3; R4                        | ~200      |
| W4  | L1   | The note before a far weight is kept                            | L9                          | W3b; R2, R12                  | ~250      |
| W5  | L1   | Remove the weight, and Undo                                     | L10                         | W4; R5                        | ~200      |
| W6  | L1   | The day page names a program that starts later                  | P5 (day line)               | W-0; R9                       | ~60       |
| W7  | L1   | An optional weight on "Add an extra"                            | L11 (K9's `weight?`)        | W1; R18                       | ~120      |
| D1  | L2   | Detailed weigh-ins: add another, every line                     | L12 Detailed, L17           | W0; R6, R7, R8, R14           | ~320      |
| D2  | L2   | The far-weigh-in note's Detailed reference                      | L13 Detailed                | D1; R8                        | ~80       |
| P5  | P    | Put on starts up to 56 days ahead, with a 7-day preview         | P5                          | P9; R9, R15                   | ~300      |
| P7  | P    | "+ New item" asks how it counts and how it is loaded            | P7                          | g1f; R11                      | ~280      |
| P6  | P    | A weight on a bodyweight item in the builder                    | P6                          | P7; R4, R10                   | ~280      |
| P8  | P    | A prescribed weight far above an athlete's usual asks first     | item 4 (the maintainer)     | R19 a                         | ~220      |
| P9  | P    | Put on asks about the program's weights before anyone starts    | item 4, W1 (the maintainer) | P8; R20 a                     | ~220      |
| P10 | P    | Restore asks the same about the programs an athlete is still on | item 4, W1 (the maintainer) | P9; R20 a                     | ~230      |
| We  | each | Each lane's e2e over its live screens, one PR per lane          | the lane's criteria         | each integration PR           | ~100 each |

Seventeen build PRs (two of them under ~100 lines) and three e2e PRs, against the spec's 6 to 10 for
chunk 9 (spec :2196). The panel added three (W3b, W6, and W0's wider string set), the maintainer four (W7, item 7; P8, P9 and P10, item 4), and the e2e PRs are
the milestone's slice rule. The overrun is recorded as a G1b's Delta line (§ Questions from round
1, item 8).

**Order.** **Seat 1's PRs run strictly one after another**: W1, W2, W4 and W5 all edit
`row-parts.tsx` and `use-row.ts`. W0 first, so seat 2 never waits; W6 is independent of the rest and
may go any time after this plan. Seat 2: D1, then D2. Lane P: P5 needs no G1b shape; then P7, whose
K10 answers P6 reads; then P6. **P8, P9 and P10 go first of all**, in that order: they need only R19 a and
R20 a, not `g1f`, and the invite waits for them and for R19 b and R20 b. P5 follows P9, which edits the
same dialog. On the day page and the programs pages, chunk 9 runs after G2's
streak and before G2's program work, as the milestone forecasts.

### W0 · The strings for seat 2 and for the weight columns

Seat 1, in `weigh-in-copy.ts` and `day-copy.ts`. **A new key `WEIGH_IN_COPY.loggedAs(name, value)`**;
`logged` stays, because seat 2's files call it (`bodyweight-form.tsx:292`,
`bodyweight-section.test.tsx:80`, `e2e/bodyweight-receipt.spec.ts:602`), and D1 moves those callers
over (the Tech-Debt sheet row "WEIGH_IN_COPY.logged can only say 'Bodyweight', so G1b's named
weigh-ins cannot use it" closes with D1). The named-slot strings: "Which weigh-in?", the slot names
and "Last night, before bed" (`index.html:2883-2886`), the change lines for practice **and
overnight** (`:2901-2915`), the "Practice is…" and "Overnight is…" explanations (`:2910-2912`), the
two-unit line (`bw.cantSr`, `bw.why.units`) and `bw.unadded`. The weight columns' strings: each
field's accessible name with kind and basis ("Squat set 2, vest, in pounds"; "each hand"), the
spoken values per kind (`col.say.*`, `:3584-3600`) and the screen-reader header "Weights, left to
right: {a}, then {b}" (`:3609`). Every weigh-in key joins `weigh-in-copy.test.ts`'s `kid` loop
(`:105-124`). No caller yet: the copy guard (`test/copy-is-keyed.test.ts`) needs only the keys.

### W1 · Weight columns from the movement's load class (L1)

`fieldsOf` (`row-values.ts:51-58`) reads the item's weight columns (R3) instead of one slot from
`TRACKING_TYPE_FIELDS`: a loaded class shows its one built-in column, any other class none until ⋯
More adds one, never more than two (the cap imported from R4, not retyped; the prototype's
`FAMILY_WEIGHT`, `MAX_COLS`, `index.html:6244-6254`). A NULL load class reads as G1b's Delta says (K3;
the maintainer's answer, item 2); W1's fixtures include a NULL-class
`weight_reps` item with logged weights.

- **Header and names.** The header shows the unit and the basis, "lb each" or "lb total" on a held
  weight (`lbHeader`, `:7432-7450`), and the kind on a line of its own that wraps, sized so "backpack",
  one word, fits its column at 200% text; the
  screen-reader header is W0's "Weights, left to right". Each field's name carries kind and basis
  (W0), so two weight fields never share a name (today both would be "Squat set 2, in pounds",
  `day-copy.ts:231`). `spokenValues` (`row-values.ts:464`) names each column's kind.
- **Layout at 320 px with 200% text.** One weight column keeps chunk 3a's rule. Two weight columns
  plus reps take three lines, "Set N"; the two weights; reps and ✓, one `tr` per set with table
  roles kept, behind a two-weights container variant (R16), as ruled (§ Questions
  from round 1, item 6; Prototype: differs). The width math: the card's
  content box is 274 px at 320 px (272 inside a superset); two weights take 7.4rem + 8 px = 245 px;
  reps and ✓ 149 px. `day-page.md` invariant 31 gains the arithmetic.
- L15 already holds Previous beside a weight column ("— × 20 s"); W1 extends its test to the new
  slots. The reader tolerates an unknown slot and an unknown field (K5's fixture).

### W2 · What an untouched weight field stores, and the refusal (L2, L4's weight half)

The writer decides what an untouched field stores (R0, R1); **the screen shows every source before
✓, never a number drawn as if someone typed it** (the prototype's `baseHint`/`lbHint`,
`index.html:6362-6392`). From R1's shared fill and R3's members:

- **The muted placeholder and its source** in each untouched field: "as set n", "as prescribed", "as
  last time", "BW", or a visible "none" on an added column (`col.none`, `:3574`) (`col.asRx`, `col.asLast`, `:3453`, `:3582-3586`), and the same
  in the field's description (`col.hint.*`, `:8110-8128`).
- **What an empty field records**, one line under the row: "Empty = bodyweight. Held or wore a weight?
  Type it.", "Empty = {value}, as last time. Type it if it differs.", "Didn't wear it? Type 0."
  (`emptyLines`, `:7821-7853`; `col.empty.*`, `:3591-3593`), tied to each field by
  `aria-describedby`.
- **The copy line**: "Set {a} copies set {n}'s weight ({w}). Change it if it differs." (one and many,
  `:3415-3416`), the weight with its basis ("20 lb each", `lbText`, `:6325`). The 0 line follows the
  column's mode, not its kind: an optional built-in column says "0 = bodyweight.", an added column
  "0 = no weight.", a required one nothing (`colMode`, `:7795-7800`; `:3724-3725`).
- **L4's weight half**: the logged cell's "as set n" or "copied", and the announcement "the weight
  copied from set {n}" (`:7776`). A set marked never-copy is never shown as the muted copy (RG27;
  `value-origins.ts:62-64`).
- **The refusal**: a ✓ with nothing to fill on a built-in column is refused before it is sent,
  "Enter the weight, then ✓." (`:3455`), in the row's `RowMessage` (`row-parts.tsx:255`), focus on
  the field, the field `aria-describedby` the message. A typed 0 on a required column gets its own
  line from the copy deck (R1), not "Enter the weight". The screen and the writer read one predicate
  (R1), and the screen shows the same copy when the server answers the refusal word R0 names.

### W3 · ⋯ More and Add weight (L7's first sentence, L8)

⋯ More, "More for {item}" (`index.html:7460`), **on every item that has an action, never on a plain
✓ item** (`:3673`, `:3680`), as a disclosure (`aria-expanded`, `aria-controls`, `:7455-7466`), not a
menu. All sets ticked: it offers only the hint "Every set is ticked. To add a weight, untick a set:
its numbers stay in the fields." (`:3682`), tied to the ⋯ button by `aria-describedby`. Otherwise it
offers Add weight, an inline fieldset with a legend, "Which weight is it, on {item}?", one answer
(radios), "No label" first, last time's kind chosen (`:7503-7600`). A second weight asks by
checkboxes, may combine ankle + wrist, never a vest: ticking Vest unticks the others and says why
(`more.vestAlone`, `more.vestOff`, `:3726-3727`, `:14922-14933`). L8's rule (a kind the other column
holds, either half of ankle + wrist included, is not offered) is R4's shared helper, as are the kind
labels: the stored code is `pack`, the label "backpack". "Tick at least one, or Cancel." (`:3614`)
focuses the first checkbox and describes each. Chips are at least 44 px. The add announcement has
its three forms, plain, "labelled {kind} as last time" and "Second weight added" (`:3461-3462`,
`:3596-3599`).

| Control         | Focus lands                                         | Said                 |
| --------------- | --------------------------------------------------- | -------------------- |
| ⋯ More opens    | its first control (`:13459`)                        | nothing              |
| Add this weight | the new column's first empty field (`:13466-13510`) | the add announcement |
| Cancel          | the ⋯ button (`:13531`)                             | nothing              |

### W3b · A weight added after sets are logged; changing its label (L8)

The common gym case, "I forgot the vest on set 1": once a column is added, a logged set gets a field
in it, and typing saves that set's weight, "Saved: set 1, 10 lb.", with its own Undo
(`index.html:3600-3609`, `:13484-13502`, `:14905-14913`). The add
announcement says so while some sets are logged ("… already logged and stays logged: type its weight
there, if it had one.", `col.announce.late`, `lateOne`, `:3600-3603`; strings in W0). The write is R4's. A column's kind can be
changed after it is added ("Kind of weight", "Second weight: … Change", `:7614-7660`), through R4's
helper.

### W4 · The note before a far weight is kept (L9)

The screen asks R2's shared predicate (one copy for screen and server) with R3's reference for that
column. When it fires, ✓ stores nothing and a note row appears under the set, a `tr > td colSpan`:
"Check the number: {value} is far above {ref}." (each-hand and each-side forms, `index.html:3456`,
`:3587-3588`), where **{ref} names its source**, the target or last time, with its basis
(`load.ref.*`, `:13363-13376`), as the weigh-in note does (`bodyweight-far-note.tsx:20-24`), and
**names the kind when the item has two columns**. Buttons "Fix the number" and "Save N lb"
(`:3424-3425`), stacked, wrapping. It takes focus and the live region stays quiet (L16), as the
weigh-in note does (`role="group"`, `tabIndex={-1}`, focus on mount). A ✓ within `SURE_GRACE_MS` is
ignored; Save, or a ✓ after the grace, sends the number. Fix puts the typed number back in its field
with the caret at the end and focuses that column (`:13441-13451`). **The never-copy mark is the
server's** (spec § Changed criteria, L9): the screen sends the value and nothing else, so the
prototype's client-side mark (`:13389`) is not built. A logged set's weight field gets the same note
(`:14841-14915`), including L6's path: a far value still unsaved in a logged set's field, then ✓,
shows the note and stores nothing.

### W5 · Remove the weight, and Undo (L10)

In ⋯ More, on a column added that day only, "Remove {what}" when there are two (`index.html:3625`,
`:7706`). Remove takes the column and the weights today's sets stored in it (R5); the button keeps
focus while in flight (`aria-disabled`, as `day-page.md` invariant 30 does for extras). An inline
Undo row replaces the column; Undo takes focus and its name says what went, "Weight removed from
{item}, and from sets {a}–{b}." (`:3702-3703`); the live region stays quiet, as the prototype's does
(`:13600`). Undo restores both from the server's snapshot, the never-copy marks included ("Weight
put back on {item}.", `:3684`), then hands focus to ⋯ More (`:13617-13618`). **Which writes withdraw
Undo is the server's** (R5): the screen withdraws it when the server says so, and shows R5's refusal
(message, focus on ⋯ More) when a restore is refused because another device wrote to the item. The
Undo row follows chunk 3a's R8: `UndoLine` (`components/undo-line.tsx:42`) in the lane's own
element, `UndoLine` unchanged.

### W6 · The day page names a program that starts later (P5)

Today a day before a later start reads "Not on a program", with its Programs link
(`not-on-a-program.tsx:22-28`; only "Starts on a program tomorrow." is special, `day-copy.ts:348`),
so a parent who has just put an athlete on for next month would put them on again. W6 adds
"Not on a program yet. Starts {program} on {date}." (`index.html:2381`, `:9208`) from R9's next
start on the day read. P5's dialog goes live only once this does.

### W7 · An optional weight on "Add an extra" (L11, K9's `weight?`)

The maintainer put it in chunk 9 (2026-12-23, item 7). In the sheet (`add-extra-sheet.tsx`), an item
whose class has a built-in weight column (W1's rule, a NULL-class weight-typed item included) gains
one more field after sets and the amount, **optional**: "Weight (lb)" (`extra.weight`,
`index.html:3519`, `:12046`), in the unit R18's option gives and with its basis in the label and the
accessible name when it has one ("lb each"), decimal `inputmode`, at least 44 px, its own line at
320 px. **It is never filled in**: an extra has no prescription and no earlier set, so the hint says
nothing is recorded when it is empty.

- **What it refuses:** a number that can't be read or is above `MAX_STORABLE_QUANTITY`, or a weight with sets and the amount both empty,
  "Fill in sets and the amount first; the weight goes with them." (`extra.err.weight`, `:3520`,
  `:13918-13920`), on the field, focus there, as `submit`'s other errors do. One filled alone keeps
  today's "Fill in both…". `readExtra` (`extra-values.ts`) owns the reading; the fields it names grow
  by `weight`.
- **The retry key:** `submit`'s `sent` key is the item, sets and amount today, so the same extra
  re-sent with a corrected weight would reuse the first `clientId` and answer the first weight. W7
  adds the weight, its unit and basis to the key, with a test that a changed weight sends a new id.
- **A typed 0** follows R18; if it reads as none, the hint says "Empty or 0 = no weight recorded."
- **Far weights** follow R18: if a set's `last` or reference reads extras, this field gets W4's note
  first (and W7 then waits for W4); otherwise extras feed neither.
- **Loaded holds and carries**: one test each for an extra of `weight_time` and `weight_distance`,
  which `extraFields` and `amountError` have no case for today.
- **How it reads:** `extraText` appends the weight, "3 × 10 @ 20 lb each" (`rx.at`, `:9022-9034`),
  in the list, the added announcement and Remove's Undo.
- **Until R18's integration PR** the page passes no weight support and the field is absent.

### D1 · Detailed weigh-ins (L12 Detailed, L17)

While the page reads Detailed (R7), the weigh-in row offers "+ Add another weigh-in", which asks
"Which weigh-in?" with Before practice, After practice and Before bed; before noon the last reads
"Last night, before bed" (`index.html:13847`, `:2883-2886`). Picking one focuses its new field; its
"Don't add" ✕ takes it back, says `bw.unadded` and returns focus to "+ Add another weigh-in"
(`:8816`, `:13846-13870`). Each logged weigh-in shows in either mode, with its change since the last
in the same slot, and Practice and Overnight with their explanation lines. **Every line and every
slot's day arrive from the read** (R6, R8): the screen derives none of the noon rule, Overnight's
"logged before noon" or the two-unit case (RG33). The three-line weigh-in layout and the long "+ Add
another weigh-in" button wrap as W4's buttons do. Simple's mode line stays (`:3426`). D1 moves
`WEIGH_IN_COPY.logged`'s callers to `loggedAs`. L17: D1's test renders every line for a `kid` fixture
with a loss in each. The Detailed switch is lane O's PR (`onboarding-screens`, `app/settings/`): D1
builds against R14's Detailed fixture and does not wait for it; seat 2's e2e and the release do.

### D2 · The far-weigh-in note's Detailed reference (L13 Detailed)

Seat 2's note (`bodyweight-far-note.tsx`) takes its reference as a prop from the read (R8), as
chunk 3a's L12 reference did, never from a helper on the client. The golden case is RG32. The
Tech-Debt sheet row "The far-weigh-in note measures from the last weigh-in even when that one was
itself the mistake" names `nearWeigh` as its trigger: D2 reports to the desk whether the passed
reference settles it.

### P5 · Put on starts up to 56 days ahead, with a 7-day preview

Put on gains "A later date"; choosing it focuses a Start date field, `type="date"` with `min` and
`max` from R9's value, its hint "From {today} to {max}." tied by `aria-describedby`
(`index.html:2578-2580`, `#puton-date` `:11325-11345`), refused with "Pick a start date from today to
{max}." (`:2596`), focus on the field. The summary lines gain a later date's wording (today they know
Today and Tomorrow, `builder-text.ts:694-736`). **The preview is a read** (R9), never the due rule on
the client (`dueness.ts:9-17`; `program-imports.test.ts:92-99`): one strip for each athlete picked,
"Next 7 days, from {date}" (`:2553-2556`), each day listing **every program due**, the new one
marked "new" and one ending marked "comes off" as text, not only as a strike, with "The same list
the day page will show." (`:2557-2561`, `previewStrip` `:10958-10975`, `:11476-11497`). An `ol` of
days, each a `ul` of workouts; the date on its own line below about 16rem; not a live region (the
effect line speaks). The way back from a wrong date is Take off on a program that has not started
(`take-off.ts:18`), named in the dialog's effect line.

### P7 · "+ New item" asks how it counts and how it is loaded

"+ New item" (`builder-text.ts:419`) asks the name, "What do you count?" (reps, time, distance, Just
✓) and how often weight is added, plus each hand when R11's table says to (`index.html:3634-3654`,
`:12104-12140`). Each answer carries the prototype's example ("A weight column, filled each time:
goblet squat."; "No weight column; ⋯ More adds one on the day: push-up.", `newItem.countEg.*`,
`newItem.weightEg.*`), and the warning that what it counts and its weight can't be changed, "Check
them." (`newItem.warning`, `:3511`). Missing answers show together, "N things to fix before
creating.", focus on the first bad field, each radio group's message tied to its first radio
(`:14111-14123`). **A name already taken keeps `main`'s path: Create becomes "Select {name}"**
(`item-picker.tsx:378-389`, `:452-456`), which still refuses to create and keeps a retried create
safe (the maintainer, item 5; **Prototype: differs**, it refuses a taken name). Success: "{name} made ({type}) and picked. {n}
picked." (`:3518`). The type and load class come from K10's exported table (R11) and are shown,
never edited after; the refusal of a typed 0 on a required column names the recovery, rename (C5) and a new
item, **only on the household's own movement**: C5 can't rename a library one (item 3).

### P6 · A weight on a bodyweight item in the builder

An item's type already comes from its movement (`item-card.tsx:203-205`); P6 adds a regression test
for it, and lets the type label wrap (it is `whitespace-nowrap`, and "Weight × distance" fills the
card at 200% text). ⋯ More on a calisthenics, static-hold or NULL-class item that is not
weight-typed (item 2) adds a prescribed
weight, target and kind optional: "Weight for {item}", the announcement "Weight added to {item}. A
target is optional…", focus on the new field, the `editor.w.bw` hint, and "Remove the weight"
(`index.html:3494-3509`, `:10338-10372`, `:14057-14072`, the builder's ⋯ `:15163-15168`). The target
uses `numberField` with decimal `inputmode`, the kind a `<select>` like the unit field, the kinds
from R4's helper. The day then shows that column (W1), and the frozen text includes it with kind and
basis, "3 × 8 @ 20 lb each (vest)" (the prototype's `rx()`, `:6156-6162`; `prescribedText`, R10).

### P8 · A prescribed weight far above an athlete's usual asks first (item 4)

A target is a number an adult types, shared by every athlete on the program. Nothing checks it today,
and an empty ✓ logs it. So Save asks when a weight is far above what an athlete on the program last
lifted. **The number stays the adult's:** the app never suggests, changes or lowers it.

**The server decides which weights to ask about** (R19): the screen has no logged weights. Save sends
the workout as today. If the answer names weights to check, **nothing was saved**, and each named card
shows a note. It sits full width below the card's fields, where refusals render
(`item-card.tsx`, `shownErrors`), and describes the weight field. It is a question, never red.

- **What it says:** "Check the number: 200 lb is far above:" once, then a list with a line per
  athlete, "Athlete One's last, 60 lb on Nov 3". The day is always shown, with its
  year from 300 days back (one rule with the day page's "Last time", `lib/entries/last-time.ts`),
  so an old weight reads as old _(maintainer, 2026-12-23, B-20261223-2157)_. When the units differ, the line gives the last weight in both. The basis shows when the server
  gives one ("20 lb each"). Names wrap. When more than one athlete is on the program: "Everyone on
  this program gets this number."
  An athlete with nothing to compare is named in the same note, after the far ones: "Nothing to compare with
  yet: Athlete Two."
- **Two stacked full-width buttons**, the far note's pattern: "Fix the number", then "Keep 200 lb".
  Their accessible names add the item.
- **Focus** goes to the first open note, a `role="group"` named by its first sentence, with its
  **top** scrolled into view and clear of the sticky bar (the editor's `scroll-mb-40` rule doesn't
  reach a `div`, `workout-editor-screen.tsx:508`).
- **The save bar speaks**, politely: "Not saved yet. 2 weights to check." It is the only thing that
  tells a screen-reader user nothing was saved. It recounts after each Keep, Fix, edit or Remove, and
  with none left reads "Not saved yet. Press Save to finish." With none open, a weight Fixed with
  its number untouched still counts, because Save would ask about it again.
- **Fix** leaves the note's text up, still describing the field, and drops its two buttons and, while
  another note is open, its count in the bar; it puts the caret at the end of the weight field. A number left unedited after
  Fix is not a Keep: the next Save asks about it again. The note goes on the first edit of the number
  or unit (B-20261223-2157).
- **Keep** closes that note and moves focus to the next one, or to Save after the last. Keep never
  saves. The `SURE_GRACE_MS` grace restarts each time a note takes focus and covers Save after the
  last Keep; a held Enter (`event.repeat`) is ignored on both. So a double tap never answers a note
  nobody read, and never stores.
- **Save with a note still open** goes back to the first open note and sends nothing.
- **An edit wins over the answer.** Changing a card's number or unit drops its note and its Keep;
  removing the card drops both. An answer that arrives for a card that has gone, or whose number or
  unit changed while Save was in flight, is dropped too. Notes follow their card through a move or a
  link.
- **Cancel** with a note open asks "Discard?" as today. Answering a note closes that question first,
  and "Keep editing" brings the bar's line back.
- **The next Save sends what was kept**, with the athletes each note named (R19). The server checks
  again and asks about any new or changed weight that isn't covered.

**What it does not catch**, so nobody reads silence as a check:

- an athlete with no logged weight for the exercise, or only on a different stated basis, when the
  weight is far above nobody's last: Save doesn't ask, so no note names them;
- a target already stored before R19 ships, for someone already on the program, until it changes;
- a workout copied into a program someone is already on, live the next day (a tech-debt row, W1);
- before R2 ships no weight carries the never-copy mark, so a mistyped log can be the reference.

**What it asks too often, on purpose:** until chunk 9's writers state a basis, one side is always
unstated, so the each-hand rule decides and any weight at least double the last one asks, 5 → 10 lb
included. The 20 lb margin applies only once both sides say "total".

**P8 always sends the list of kept weights, empty on the first Save.** A save without the list is not
checked (R19), which is how a page opened before the deploy keeps saving. A test pins that the editor
sends it.

P8 covers Weight × reps items on `main`'s shapes. P6's added weights use the same note once R10's
save takes them. Focus table, the fit walk with two athletes and two notes at 320 px and 200% text,
and screenshots, as every PR here.

### P9 · Put on asks about the program's weights first (item 4, W1)

Someone put on a program gets every target already in it, and P8 compared those only with the
athletes on it at the time. So Start asks first (R20). Start sends what it sends today plus an empty
kept list. If the answer names weights, **nobody was put on**, and the same sheet shows a check step in
place of the form: one step for everyone ticked, never a second dialog.

- **Which weights:** every prescribed weight in the program, whichever days were picked, so changing
  an athlete's days later needs no check. Someone taken off today and kept on is not asked about:
  they count as already on it, with P8's limits.
- **What it says:** the sheet's title becomes "Check these weights", then "Nobody has started yet."
  Two lists, in this order, for everyone ticked together:
  - **"Far above their last"**, by workout: "Lower A · Bench press, 200 lb", with a line per athlete,
    "Athlete One's last, 60 lb on Nov 3" (P8's wording for the day, the year, the units, the basis);
  - **"Nothing to compare with yet"**, by workout: "Goblet squat, 40 lb", each exercise
    once, with the athletes' names. No history is said, never passed as checked.

  A far weight is never below a no-history one, whoever it belongs to. Then: "To change a weight, open
  its workout first. Everyone on the program gets the new number."

- **The footer** says what is above it: "1 weight is far above Athlete Two's last." or, with none far,
  "Nothing to compare these weights with yet." Then **two stacked full-width buttons**: "Go back", then
  "Start with these weights". The lists scroll in the sheet's body.
- **A tick box, last in the body: "I've checked these weights".** Start does nothing until it is ticked,
  and every new list starts unticked. Measured 2026-12-24: a second tap on the same point, 1.3 to 4
  seconds later, started the program with the list unread. So no one point on the screen, however often
  it is tapped, may start anyone, and a tick or a tap on the inactive Start moves nothing. The footer
  always says "To start, tick the box under the list." The box stops an accidental start; it doesn't
  prove that anyone read the list. P10 has the same box and the same rule.
- **Focus** goes to the title, with the body scrolled to its top. `SURE_GRACE_MS` starts there and
  covers **both** buttons; a held Enter is ignored, so a double tap on Start answers neither.
- **Go back** returns to the form with every pick kept, focus on Start, and so does Escape. Changing
  who is ticked discards what was kept. ✕ and the phone's Back close the sheet and store nothing;
  opening it again on the same page keeps the picks, so changing a weight doesn't cost them.
- **Start with these weights** sends the pairs shown, each with the last weight it showed. Both buttons
  are inert while it is on its way. If a weight or a last weight changed meanwhile, the step comes back
  with the new lists and "The weights changed. Check them again." A failed send speaks in the footer.
- **A group with no history gets this step on every first Put on** of a program with weights. That is
  the ruling's cost: one step and one tick, with nothing to type. A program with no weights never shows it.

### P10 · Restore asks the same about the programs an athlete is still on (item 4, W1)

Archive keeps an athlete's programs, and a check skips an archived athlete, so Restore can bring back
targets nobody compared with their weights. In Settings, Restore sends an empty kept list (R20). If
the answer names weights, **they are still archived**, and P9's lists show inside that athlete's own
row, under its buttons, far weights first across every program, each
line naming its program: "Not restored yet. Check these weights."

- **"Keep archived"**, then **"Restore with these weights"**, with P9's focus, grace, pending and
  failure rules; their accessible names add the athlete. Keep archived closes the lists and returns
  focus to Restore. Opening one row's check closes another's; Restore on an open one refocuses it.
- **How to change a weight** is said here too: "To change a weight, open {program} in Programs first."
- **Undo right after Archive never asks**: it sends no list, and the server doesn't check a request
  without one. The Undo line has no timer, so opening that athlete's check withdraws it.
- **The other Restore button**, on "Add an athlete" when the name matches an archived one
  (`add-athlete-form.tsx`), sends the empty list too, before hydration included. If the answer names
  weights, the callout says "{name} is still archived. Some of their programs' weights need a check
  first." with a link to Settings, where the check is. It has no lists of its own. The
  callout takes focus for that answer as it does for an error; answered before hydration, the block that
  says a restore failed shows this sentence and link instead, with the name from R20's answer.
- Restoring stays open to any member, as today, and an athlete on no program is restored in one tap.
- P9's lists are one component both screens use, in `components/weights-check/`, which no lane owns: a
  lane's file may not import another lane's. **Settings' client code loads no zod**
  (`apps/web/test/client-routes-are-zod-free.test.ts`), so the lists, their words and their grace
  don't reach it. They move there first, in a PR that changes nothing on screen.
- **The check's code loads when Restore is tapped, not with Group settings** _(maintainer, 2026-12-26)_:
  with the page it was 12.9 KiB, over the 8 KiB budget. That guard allows this one `import()` and
  still walks through it.
  - **Load first, then send.** If the code can't load, or takes longer than ten seconds, no request
    goes out, so nobody is restored. The request itself has no limit: it may already have landed.
    Undo never asks, so it never loads.
  - **The wait** (a first Restore only; the open list's own button says "Restoring…"): every Restore,
    Archive and Undo dims and does nothing. After 400 ms the last line of the athlete's row says
    "Checking {name}'s weights…", and after a second the page's live region says it too.
  - **A failed load** replaces that line: "Couldn't load the weight check. {name} is still archived. Tap
    Restore to try again, or reload the page if it keeps failing." The next tap fetches the code
    again, or joins a fetch still on its way.
  - **After every answer to a Restore** the double-tap grace restarts, a one-tap restore included.
  - **Focus** moves to the answer only if it is still where that Restore left it (Safari puts it on the
    row around a tapped button); otherwise the words are said. After Undo it always moves.
  - **A Restore sent before the script loaded:** the server shows the heading, focused, and the wait
    line, not the lists. The page then loads them under it and sends nothing. If they can't load, the
    heading goes, focus returns to Restore, and the next tap is a new Restore.

**What P10 does not catch:** an Undo tapped long after the archive, when someone raised a weight in
between. A weight changed while an athlete is archived is otherwise caught by Restore.

Both PRs: the focus table, a fit walk at 320 px and 200% text with two athletes, a 40-character name,
a 60-character program name and fifteen weights, and screenshots, as every PR here.

### The e2e PRs (We)

One per lane, after its last integration PR: seat 1 in `e2e/day-page.spec.ts`, seat 2 in the two
weigh-in specs, lane P in `e2e/program-builder.spec.ts`, each at the widths AGENTS.md names plus
320 px at 200% text, with its athletes from the lane's block.

## Contract requests

One numbered batch to the contract owner, as chunk 3a's was (board record
`lane/g1b-weights-plan/shapes-answer`, item 3). Each blocks only the PR named. The rules each one
carries are written in G1b's Delta by the contract owner, not here: a row says what the screen needs,
and cites the spec where the spec already says it.

| #   | Request                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Who                                | Blocks                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------------------- |
| R0  | **The G1b row write**: the ✓, Change, un-tick and re-tick writes (`rowWriteSchema`, `day-shapes.ts:528`) take the `load` and `added` slots, each with its own unit (K2); whether `kind` travels or comes from the column; the refusal words for "nothing to fill" and "0 on a required column" (today `bad_value`, `day-shapes.ts:481`); and the one page member that turns weights on, set in the integration PR that lands the writers (`app/p/[profileId]/page.tsx`), which waits for W1, W2 and W4                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | contract owner                     | W1, W2 (shape and fake) |
| R1  | **Weights in the shared fill**: L2's list for a weight slot, its equality rule and the never-copy exception (step 3's `last` skips a marked row, item 1; no fill, copy or target crosses a basis change, board record `lane/g1b-data-plan/d1-basis-per-row`), giving the screen each untouched field's value **and its source** for the placeholder; one exported "nothing to fill" predicate; the 0-on-required copy line, its rename-and-remake recovery only on a household's own movement; the fake. A request: `fillRowWithOrigins` taking an options object (the sheet row "fillRowWithOrigins grows by optional positional arguments that G1b's weight copy and 'last' cannot extend cleanly")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | contract owner                     | W2                      |
| R2  | **The far-weight predicate** over `FAR_WEIGHT` and the basis, shared by screen and server; the ✓ and Change writers evaluate it at the write against the reference as it stands and set `no_copy`, never taking it from the client                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | contract owner                     | W4                      |
| R3  | **The day read's weight members**: each item's columns (K5: slot, kind, unit, basis, target, built-in or added), each column's last logged weight `{ value, unit, kind }` apart from its reference (G2's "Last time" lands on the same rows), the reference computed server-side by R2's code (the latest unmarked weight, item 1), last time's kind for L8; a ruling on a NULL load class (item 2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | contract owner                     | W1–W4                   |
| R4  | **Adding a weight**: how an added column is stored; the add-weight member; the late weight on a logged set and its Undo; changing a column's kind; one shared helper exporting the column cap, the kind codes and labels, and the combination rule (ankle + wrist, never a vest), for W3 and P6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | contract owner                     | W3, W3b, P6             |
| R5  | **Remove the weight and its restore** from a server snapshot (spec § Delta 7, decision 1): the refusals and replays; the restore refused once the item was written since the snapshot, and putting `no_copy` back; which writes withdraw Undo (the prototype lists a tick, an add, an added set's ✓ and a late save, `index.html:13552-13601`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | contract owner                     | W5                      |
| R6  | **The bodyweight writer takes the three named slots** and derives each one's day from the noon rule with the action's tz (one live weigh-in per profile, day and slot, `schema.ts:647-658`); the read returns each weigh-in with its slot's day and whether it was logged before noon, plus a before-noon flag for now, which D1's "Last night, before bed" label reads. Its integration PR edits `page.tsx` and `lib/entries/**`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | contract owner                     | D1                      |
| R7  | The household's weigh-ins mode on the page read                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | contract owner                     | D1                      |
| R8  | **The Detailed lines and reference, computed on the server**: `nearWeigh` and the Practice and Overnight lines (two-unit case included), passed to the page as props, with RG32 and RG33 in the case table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | contract owner                     | D1, D2                  |
| R9  | **Put on's later start**: the latest start as one named value (56, a placeholder), the writer's bound on `from`; **the 7-day preview as a read** for (program, athletes, from, weekdays), every program due each day; the day read's next start for W6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | contract owner                     | P5, W6                  |
| R10 | The workout save takes a prescribed weight (target and kind optional) on a calisthenics, hold or NULL-class item that is not weight-typed (item 2), and `prescribedText` writes it with kind and basis, with a case                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | contract owner                     | P6                      |
| R11 | `newItemSchema` as K10 has it, `findOrCreateTypedMovement`, and K10's exported table, saying when `basis` is asked; select-existing kept, recorded as a prototype difference (item 5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | contract owner                     | P7                      |
| R12 | `e2e/steps.ts` confirms the far-weight note when it shows, as chunk 3a's R6 did for the weigh-in                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | contract owner                     | W4                      |
| R13 | The household-mode writer behind lane O's Detailed switch (its column is chunk 7's migration (d))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | contract owner                     | lane O; D1's e2e        |
| R14 | **Preview fixtures**: items with two weight columns (backpack, ankle + wrist, each hand), a NULL-class weight item, and a Detailed day of weigh-ins                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | contract owner                     | W1, D1                  |
| R15 | The 200%-text helper (`setDoubleText`, today inside the day-page spec) shared from `e2e/contexts.ts`, for lane P                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | contract owner                     | P5                      |
| R16 | A two-weights container variant in `app/globals.css` (with the arithmetic: a two-weight table goes compact below about 21.5rem, 17.5 + the second column's 4, and to three lines below 12.05rem + 64px) and one sentence in `docs/design.md`, as chunk 3a's R11                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | lane (one-off), if the desk agrees | W1                      |
| R17 | The spec's lane L list gains `bodyweight-far-note.tsx`, `bodyweight-change.ts`, its test and `e2e/log-bodyweight.spec.ts` (chunk 3a's Q2, not yet landed)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | contract owner                     | D1                      |
| R18 | **An extra's weight** (K9's `weight?`): the field on `addExtra`, the day's extra and the extras' result, with its unit and basis; `amount` and its `unit` for the two new types, `weight_time` and `weight_distance`; the refusal for a weight without sets and an amount, or on an item with no built-in column; whether 0 reads as none, as the prototype has it; whether L9's note and a set's `last` or reference read extras at all (G1b's Delta); its export; the picker option carrying the load class and basis; the fake                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | contract owner                     | W7                      |
| R19 | **The check on a prescribed weight**, inside the workout save, **last in the refusal order and before any write**, so a save that would be refused anyway never asks. **Two PRs, because P8 and the writer would otherwise wait for each other:** (a) the shape, the predicate with `FAR_WEIGHT` and the fake; then P8; then (b) the writer, the DAL function and the action. **Which weights:** each one new or changed in this save (value or unit against the stored row, compared as numbers). **Which athletes:** those assigned as of today (`assignmentCurrentAsOf`, `queries/program-assignments.ts:38`) or starting later, one whose last day is today included; live, **not archived**, and in the household; never one whose last day has passed; the action passes the day and tz. **Against what:** the heaviest unmarked, comparable set on the athlete's latest day that has one, in that movement and column, with that day. **Basis:** two different stated bases are not compared; **when either side is unstated, ask if either of R2's predicates fires**, because every row before chunk 9's writers has none, and a needless question costs one tap. Either predicate also needs `v > ref`, so a last weight of 0 doesn't ask about another 0 (vectors 0 → 0 and 0 → 5). The rule compares unrounded numbers in the reference's unit, through the one `LB_PER_KG`, which (a) moves out of `csv/bodyweight.ts`. **One outcome per athlete and weight:** `near`, `far` or `no_history` (no comparable logged weight). It is one shape for every road, R20's and G2's included; each road says which outcomes make it ask. **The save asks on `far` only.** **The answer:** for each weight that asks, the card's id, the slot, and its `far` and `no_history` athletes; a `far` one with their weight, its unit, the same weight in the target's unit when they differ, and the day. `near` is never sent. **The answer's shape:** `{ ok: false, reason: 'check_weights', weights }` in the save's own result type. **The confirmation:** an optional `keptWeights` list of card, slot, value, unit and the athletes shown, each with the last weight shown (or none); the save re-checks, and asks again if an athlete whose outcome makes that road ask isn't among them, or their last weight has changed. **A save without the list is not checked** and behaves as today, so a page opened before the deploy still saves; every later client sends it. (b) reads the stored weights, with value and unit, above its first write; takes the day as an argument; and the action passes `weights` through. Tests: another household's athlete is never read or named, a save without the list stores as today, and nothing is written when it asks. The names and weights go to no log and no error report. | contract owner                     | P8; the invite          |
| R20 | **The same check on Put on and on Restore** (W1): R19's predicate and reference with two more callers. **Put on:** every prescribed weight in the program against each athlete it would newly put on; not someone already on it, nor one kept on from today. **Restore:** the weights of every program the athlete is on as of today or starting later. **These two ask on `far` and on `no_history`** (R19's outcomes): a weight nobody can compare is named, never passed silently, and must be kept like a far one. The answer names the athlete, program, **workout**, item, value and unit; the kept list is R19's, and a request without it is not checked (Undo after Archive, and old pages; both Restore buttons send it). Last in each refusal order, before any write, inside the writer's transaction. **Restore's writer changes for it:** it takes the day and tz, locks the programs and then the athlete (Put on's order), so a save committing alongside can't slip between; and an athlete who isn't archived is never checked, so a repeat stays a no-op. Restore's action answers `ActionState` today, so it needs a member for the weights. (a) the shapes and fakes; then P9 and P10; then (b) the writers, DAL and actions. Same privacy rule and household tests as R19. G2's replaced workout, copy-and-switch, restored athlete and removed target call it too                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | contract owner                     | P9, P10; the invite     |

## Test plan

Component tests (Vitest + Testing Library) beside each file, against the `g1f` fixtures and the
preview fakes, pending and `main` fixtures both rendered, write inputs asserted with exact `toEqual`.
**The lane tests drive the real shared predicates at their edges**, not a mock that says "called":

- a total column at exactly 2 × ref (no note) and v − ref at exactly 20 lb (no note); an each-hand
  column at exactly 2 × ref (note);
- L2's "nothing to fill" with and without last time's weight; each untouched source's placeholder;
- P5 on day 56 (taken), day 57 and yesterday (refused);
- W4's unsaved far value in a logged set's field, then ✓;
- P8 with one athlete far and one not (only the first is named), two cards flagged, a kept weight then
  edited (asked again), a save that answers a second time, an athlete with no history alone (no note), and one beside a far
  athlete (named in that note);
- P8's double tap on Keep (the second note stays open) and on the last Keep (nothing stored), and an
  answer for a card edited or removed in flight;
- P9: a far weight and one with no history for the same athlete; Go back keeps every pick; a tick
  changed after the step asks again; a weight changed between the two sends; a double tap on Start; a
  program with no weights never asks; someone kept on from today is not listed;
- P9, again: one far weight for the second of two athletes with fifteen no-history weights (it is first,
  and the footer says it); Escape; reopening after ✕;
- P10: Restore asks and Undo doesn't; an athlete on no program; two rows opened in turn; the "Add an
  athlete" Restore, asked and not asked, hydrated and not;
- R20's writer tests: a weight saved while Restore runs; a repeat Restore; a kept `no_history` whose
  athlete has since logged (asked again); an athlete with no history ticked after the step (asked);
- P8, P9 and P10 each send the kept list on the first request, empty;
- R19's writer tests: 5 → 25 lb with no basis on either side (asked), an unstated history against a
  stated target (asked), an athlete taken off (not compared), and one put on between the two saves
  (asked again).

Fake timers for the grace (W4) only; Undo's withdrawal is driven by the next write. **Layout is
proved in the browser**, because jsdom has no layout and axe does not measure overflow: each PR
extends the fit walk with its state at 320 px and 200% text, and P5 adds one with the preview open.
The `e2e` check is not required, so a red run holds the PR's shipit (the review chain's "CI green").
Every UI PR takes screenshots at three widths and at 320 px (`ui-screenshot`).

## Alternatives considered and rejected

- **One PR per criterion on the day page.** L7's first sentence and L8 share ⋯ More; L1, L2 and L9
  go live together (§ How a pending change stays out).
- **The screen computes the never-copy mark, the noon rule, `nearWeigh` or the preview.** Each
  decides a stored value or is the due rule, which a screen never holds (`program-imports.test.ts`).
- **P8 warns after the save, or as the number is typed.** After, the far target is already live on the
  athlete's day. As typed, every athlete's weights would have to be sent to the editor.
- **P8 asks once for the whole workout.** One "Save anyway" in the bar would pass weights on cards
  nobody looked at.
- **P7 refuses a taken name.** Removes the one-tap path to the existing item and the safe retry.
- **Seat 2 takes `weigh-in-copy.ts`.** It would owe seat 1's guide (chunk 3a's ruling).
- **A sheet for Add weight.** The prototype's inline fieldset keeps the set in view on a phone.
- **Chunk 3a's two-line rule for two weight columns.** 394 px against a 274 px card.

## Risks / rollback

- **The shapes change between this plan and `g1f`.** Each PR cites the frozen shape when it is cut.
- **A weight control appears before its writer.** The gate table, its single integration member, and
  the two-sided tests. Revert the PR; a screen stores nothing.
- **Two weight columns and reps overflow 320 px.** W1's three-line rule and the fit walk.
- **Seat 1's PRs share files.** Strictly one after another.
- **A far target reaches an athlete by a road nobody checks.** Save, Put on and Restore ask (P8 to
  P10). A workout copied into a program someone is on does not: a tech-debt row, by the maintainer's
  ruling. L9's note can't catch it, since the target is its reference.
- **People stop reading a question that always comes.** A new group has no history, so its first Put
  on always asks. It asks once, in one step, far weights first; P8 never asks for lack of history alone.
- **The far-weight note stalls e2e that log heavy weights.** R12 lands with or before W4.

## Out of scope / deferred

The Detailed switch (lane O, settings); every writer, read and action (§ Contract requests); the
export of `kind`, `added` and `basis` (chunk 7 or `g1f`, with K2); "Last time" and the streak (G2); the
catalog's load-class map and retype (chunk 8).

## Answered questions

Asked of the desk as `g1b-weights-plan-1` (2026-12-23), answered the same day, reviewed on Fable
under the maintainer's delegation (board record `lane/g1b-weights-plan/shapes-answer`).

| #   | Question                                                                                          | Answer                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | The names chunk 9 consumes from chunks 7, 8 and `g1f`                                             | **The desk relays them once frozen.** K8's and K10's are cited now; chunk 7's are marked proposed (§ What chunk 9 consumes)                                           |
| Q2  | "G1b's Delta" is cited (spec § Delta 7, decisions 1 and 3; `day-shapes.ts:482`) but not on `main` | **The contract owner writes it, before `g1f`'s fixtures freeze.** This plan authors no rule                                                                           |
| Q3  | Are the writers and reads chunk 9 needs contract requests?                                        | **Yes, one numbered batch** (§ Contract requests), with the household-mode writer (R13)                                                                               |
| Q4  | Is the Detailed switch lane O's?                                                                  | **Yes**, a dependency of L12's e2e and release, not of building D1 against fixtures                                                                                   |
| Q5  | Which sessions build chunk 9?                                                                     | **L to `day-page`, P5 to P7 (and P8 to P10, added later) to `programs-pages`**; one seat or two follows from the disjoint file sets, and the desk places the sessions |

## Questions from round 1

Filed with the desk as `g1b-weights-plan-2` (2026-12-23). Four were ruled the same day, provisional
under the maintainer's delegation, with Fable and Codex agreeing (board record
`lane/g1b-weights-plan/q150-agreed`); the rules land in G1b's Delta, not here:

| #   | Question                                                      | Ruling                                                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Do L2's `last` and L9's reference skip a never-copy row?      | **Yes, both**: the latest unmarked weight in that column, or none. A G1b's Delta line, flagged for the maintainer because it changes the spec and prototype. Known cost: a real jump re-fires the note until a target is set (R1, R2, R3) |
| 3   | A wrong "Usually" leaves a required column where 0 is refused | **Keep the refusal.** P7 builds the examples and the warning, and the refusal's text names the recovery (rename, C5, then a new item). A tech-debt row: a wrong load class has no in-app fix                                              |
| 6   | Two weight columns at 320 px with 200% text                   | **Three lines per set**, one `tr` with table roles kept, as chunk 3a's Q9; the two-weights variant is container-driven only; W1's a11y pass checks it. **Prototype: differs** (it narrows the fields)                                     |
| 8   | Chunk 9's PR count against the spec's 6 to 10                 | **No split.** The overrun is a G1b's Delta line, as chunk 0's was recorded in the spec                                                                                                                                                    |

**Answered by the maintainer** (2026-12-23, board records `lane/g1b-weights-plan/q150-answers`, `q150-rest` and `w1-put-on`), where
Fable and Codex had disagreed:

| #   | Question                                               | Answer                                                                                                                                              |
| --- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2   | A NULL load class on a weight-typed household movement | **A read rule**: it reads as that type's loaded class; no migration (W1, R3, P6, R10)                                                               |
| 7   | K9's weighted extra                                    | **One more screen PR in chunk 9** (W7) and a contract request (R18), so it ships in G1b                                                             |
| 4   | A prescribed weight is never checked                   | **Check it when it is saved, before the invite** (P8, R19): compare it with each assigned athlete's logged weights and confirm the far ones by name |
| 5   | A taken name in "+ New item"                           | **Select the existing item**, as `main` does (P7, R11); recorded as a prototype difference                                                          |
| W1  | Does the check also run on Put on, Restore and copies? | **Put on and Restore, before the invite** (P9, P10, R20), naming an athlete with no history; a copied workout becomes a tech-debt row               |

## Review-response log (adversarial panel)

Lenses, from AGENTS.md → "Review by risk": anything a person sees → `ux-reviewer` three times (new
flows: Add weight, the far-weight note, Detailed weigh-ins, the new-item questions); the write path
and contract shapes → `correctness-reviewer` and `architecture-reviewer`. No external read (a plan
that writes no production, `rule/codex-reviews`). Models: high-stakes no · all five: opus.

> Panel cost: ux 1 121k · 4m03s, ux 2 148k · 7m19s, ux 3 117k · 4m30s, correctness 130k · 6m38s,
> architecture 133k · 4m40s.

### Round 1

`P0 0 · P1 22 · P2 22`. Every BLOCKING finding was checked against `main` and the prototype before its
verdict; all 22 hold. The SHOULDs and NITs are folded into the text where the fix is the plan's own
wording; those that need a ruling went to the desk as `g1b-weights-plan-2`.

| Lens · #         | Finding (short)                                                                                                                                                                              | Verdict                                   | Where                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------ |
| ux1 · 1          | Weight columns could go live before the refusal and the note                                                                                                                                 | holds (P1)                                | gate table: one member, R0                 |
| ux1 · 2          | A prescribed weight could go live before the day shows it                                                                                                                                    | holds (P1)                                | gate table, P6 after R0                    |
| ux1 · 3          | "What an empty field records" lines missing                                                                                                                                                  | holds (P1)                                | W2                                         |
| ux1 · 4          | A weight added after logged sets; changing a label                                                                                                                                           | holds (P1)                                | W3b, R4                                    |
| ux1 · 5          | A later start reads "Not on a program"                                                                                                                                                       | holds (P1)                                | W6, R9                                     |
| ux1 · 6–9, also  | ⋯ More on plain ✓; preview detail; P6/P7 interactions; D1's ✕ and labels; "Fix the number"; Add before Remove; add variants; P6's type already true                                          | folded (P2)                               | W3, P5, P6, P7, D1, W4, gate table         |
| ux2 · 1          | Two weights plus reps cannot fit 320 px on two lines                                                                                                                                         | holds (P1)                                | W1 layout, R16, question 6                 |
| ux2 · 2          | Two fields share one name; kind label overflows                                                                                                                                              | holds (P1)                                | W0, W1                                     |
| ux2 · 3          | Focus targets missing                                                                                                                                                                        | holds (P1)                                | focus table per PR; W3, W4, W5, D1, P5, P6 |
| ux2 · 4          | P5's preview overflows 320 px                                                                                                                                                                | holds (P1)                                | P5                                         |
| ux2 · 5          | Long buttons overflow                                                                                                                                                                        | holds (P1)                                | The PRs (button pattern), W4, D1           |
| ux2 · 6          | No test would catch the layouts                                                                                                                                                              | holds (P1)                                | test plan, R14, R15                        |
| ux2 · 7–8, also  | Kind-choice semantics; which weight is far; radio refusals; builder fields; type label; Remove said twice                                                                                    | folded (P2)                               | W3, W4, P6, P7, W5                         |
| ux3 · 1          | Only a copied weight is visible before ✓                                                                                                                                                     | holds (P1)                                | W2 (with ux1 · 3)                          |
| ux3 · 2          | Per hand or total is never shown                                                                                                                                                             | holds (P1)                                | W1, W2, P6, R10                            |
| ux3 · 3          | P7's permanent answer without examples or warning                                                                                                                                            | holds (P1)                                | P7; question 3                             |
| ux3 · 4          | W5 wrote Undo's withdrawal rule                                                                                                                                                              | folded (P2)                               | W5, R5                                     |
| ux3 · 5          | A kept far weight returns as `last` and as the reference                                                                                                                                     | to the desk (P2)                          | question 1                                 |
| ux3 · 6–7, also  | Preview shows only the new program; the note's {ref} unnamed; typed-0 copy; a prescribed weight unchecked                                                                                    | folded (P2); question 4                   | P5, W4, W2, R1                             |
| arch · 1         | The preview cannot run the due rule on the screen                                                                                                                                            | holds (P1)                                | P5, R9                                     |
| arch · 2         | No request for the G1b row write                                                                                                                                                             | holds (P1)                                | R0                                         |
| arch · 3         | The noon rule decides a stored date                                                                                                                                                          | holds (P1)                                | D1, R6, R8                                 |
| arch · 4–8, also | Values typed twice; `last` apart from the reference; Detailed lines as props; Undo withdrawal server-side; ownership gaps; export; R13                                                       | folded (P2); R13 kept (the desk's ruling) | R3, R4, R5, R8, R11, R17, out of scope     |
| corr · 1         | Columns live before a writer accepts them                                                                                                                                                    | holds (P1)                                | R0, gate table (with arch · 2)             |
| corr · 2         | `WEIGH_IN_COPY.logged` has callers in seat 2's files                                                                                                                                         | holds (P1)                                | W0 (`loggedAs`), D1                        |
| corr · 3         | Refusing a taken name removes the safe retry                                                                                                                                                 | holds (P1)                                | P7 keeps select-existing; question 5       |
| corr · 4         | Undo withdrawn on one device only; `no_copy` not restored                                                                                                                                    | holds (P1)                                | W5, R5                                     |
| corr · 5         | NULL load class drops a household weight item's column                                                                                                                                       | holds (P1)                                | W1 fixture, R3, question 2                 |
| corr · 6–8, also | 0 line by mode; L4's weight half; tests that cannot fail; PR count; P6's "Today"; Waits-for gaps; NULL class in P6; whose preview; serial seat 1; invariant cite; lane P's spec; fake timers | folded (P2)                               | W2, test plan, The PRs, P5, P6, the seats  |

### Round 2 (fix re-check)

Each lens that raised a P1 read only the round 1 fix (`bf81e3a8..44e0b63c`). **21 of the 22 P1s are
closed; one was still open in part**, and each P2 was a one-line change, folded.

| Lens · #     | Finding (short)                                                                      | Verdict     | Where                                  |
| ------------ | ------------------------------------------------------------------------------------ | ----------- | -------------------------------------- |
| ux1 · 1      | Nothing makes R0's integration PR wait for W4, nor the add and remove members for W5 | holds (P1)  | How a pending change stays out, R0, W1 |
| ux1 · P2     | The add announcement doesn't say a logged set can still take the weight              | folded (P2) | W3b                                    |
| ux2 · P2 (a) | The compact threshold assumes one weight column                                      | folded (P2) | R16                                    |
| ux2 · P2 (b) | "backpack" is one word and cannot wrap                                               | folded (P2) | W1                                     |
| ux3 · P2     | An added column shows a visible "none"; rename recovers only a household's movement  | folded (P2) | W2, P7, R1                             |
| corr · P2    | NULL-class wording in P6 and R10; W1 waits for R0's shape                            | folded (P2) | P6, R10, item 2, The PRs               |
| arch · P2    | "Last night, before bed" needs a before-noon flag for now                            | folded (P2) | R6                                     |

**After round 2** the maintainer answered items 2 and 7. W7 and R18 are new, so the lenses that own
them (`ux-reviewer`, `correctness-reviewer`) read that diff only (`035b180f..ae702e16`): P0 0 · P1 0 ·
P2 4, each one line, folded into W7 and R18 (a far weight and a typed 0 on an extra; the size cap;
loaded holds and carries).

### After the maintainer answered items 4 and 5

P8 and R19 are new, so the lens that owns each half read that diff only (`04d0c830..79e66a39`):
`correctness-reviewer` for the rule, `ux-reviewer` for the confirm. `P0 0 · P1 5 · P2 12`. Every one was
checked against the code and holds. Models: both opus.

| Lens · #        | Finding (short)                                                                                  | Verdict     | Where               |
| --------------- | ------------------------------------------------------------------------------------------------ | ----------- | ------------------- |
| corr · 1        | Rows with no basis slip past the total rule, then stop being compared                            | holds (P1)  | R19, test plan      |
| corr · 2        | "Unmarked" filters nothing yet; which set is the reference                                       | folded (P2) | R19, P8's limits    |
| corr · 3        | A Keep covered a number, not the athletes named                                                  | folded (P2) | R19                 |
| corr · 4        | "Live assignment" includes athletes taken off                                                    | folded (P2) | R19                 |
| corr · 5        | P8 and R19 disagreed on which weights are asked about                                            | folded (P2) | P8, R19             |
| corr · 6–7      | The Put on risk's wording; two stale rows                                                        | folded (P2) | Risks, K8's row, Q5 |
| ux · 1          | The reference had no day, so an old or light one misleads                                        | holds (P1)  | P8, R19             |
| ux · 2          | The note can land under the save bar                                                             | holds (P1)  | P8 focus, the list  |
| ux · 3          | A quiet live region hides that nothing was saved                                                 | holds (P1)  | P8, the save bar    |
| ux · 4          | A double tap answers an unread note, or stores                                                   | holds (P1)  | P8 Keep, test plan  |
| ux · 5–10, also | Bar wording and count; Cancel; edits in flight; everyone gets the number; placement; mixed units | folded (P2) | P8                  |

**Kept as is:** a kept weight leaves no trace on its card. The bar already says what is left to do.
**The reference is one day's weight, not a wider window**, narrower than the ruling's "recent
weights": flagged for the maintainer. It uses the latest day, as L9 does, but that day's heaviest set,
and shows the day so the adult can judge an old one.

Fix re-check (`79e66a39..4cee7e8e`), each lens on its own findings: `P0 0 · P1 0 · P2 3`. All five P1s
closed; the three P2s are one line each, folded (which day counts when its sets are all marked; the
converted weight and the year in R19's answer; the narrowing said above).

### After the ruling on Put on and Restore, and the contract owner's read

The contract owner read R19: accepted, `P0 0 · P1 0 · P2 6`, all folded (R19's two halves, `keptWeights`,
`v > ref`, the earlier read, the action passing `weights`, one `LB_PER_KG`), with three notes for P8's text.

P9, P10 and R20 were then read by the same two lenses, that diff only (`7202b833..8fea9023`):
`P0 0 · P1 3 · P2 12`. Each was checked against the code and holds. Models: both opus.

| Lens · #   | Finding (short)                                                                                                                      | Verdict     | Where               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ------------------- |
| corr · 1   | A second Restore button, on "Add an athlete", would skip the check                                                                   | holds (P1)  | P10, the seats      |
| corr · 2–7 | Restore's lock and repeat; archived and last-day athletes; a kept pair without its last weight; a late Undo; P8's limits; stale rows | folded (P2) | R19, R20, P9, P10   |
| ux · 1     | A far weight sits below a long no-history list, under an unchanging button                                                           | holds (P1)  | P9 lists and footer |
| ux · 2     | The step doesn't say which workout to open                                                                                           | holds (P1)  | P9, P10, R20        |
| ux · 3–8   | Escape and reopening; grace on both buttons; pending; the title; Undo beside an open check; button names                             | folded (P2) | P9, P10             |

Fix re-check (`58982ab9`), each lens on its own findings: `P0 0 · P1 0 · P2 2`. All three P1s closed; the
two P2s, both in P10 (far weights first across programs; the callout's focus and its answer before
hydration), are folded.

**One outcome shape** (board record `no-history-field`): R19's answer says `no_history` beside `far`, and
R20 and G2's roads read the same shape. The save names such an athlete only in a note that is already
asking, because a new group has no history and every first save would otherwise ask. Both lenses read that
change: `P0 0 · P1 0 · P2 3`, folded (the re-ask rule covers every asking outcome; "Nothing to compare
with yet", since some logged weights aren't comparable).

### P10's screens, before they were built

One UX lens
(opus) read the proposed screens on all three sub-lenses: `P0 0 · P1 2 · P2 6 · NIT 4`.

| UX · # | Finding (short)                                                                                     | Verdict      | Where                                                          |
| ------ | --------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------- |
| 1      | A check opening or closing puts another row's Restore or Archive under a second tap                 | holds (P1)   | one grace for every row; not after a one-tap Restore, as today |
| 2      | The two buttons' labels don't wrap outside the Sheet                                                | holds (P1)   | `WeightsCheckFooter`                                           |
| 3      | The list has a second limit (weights), and the way out isn't said                                   | folded (P2)  | `tooManyToKeep`, its line                                      |
| 4      | Before the script loads, a tick would be lost and the buttons do nothing                            | folded (P2)  | box and buttons wait for hydration                             |
| 5      | A failure is far from the tap, or said twice                                                        | folded (P2)  | said once, last in the athlete's row                           |
| 6      | The summary can be silent, or repeat an old result                                                  | folded (P2)  | keyed, chosen by event                                         |
| 7      | The heading names nobody once the row scrolls away                                                  | folded (P2)  | the heading                                                    |
| 8      | Two rows at once                                                                                    | folded (P2)  | the open check stays until another answer replaces it          |
| NITs   | Heading levels; long lines; the failure line's place; the callout's colour and which match it's for | folded (NIT) | both screens                                                   |

**Differs from the proposal:** with too many weights, "Restore with these weights" shows inactive, as Put
on's does, not hidden. **Still not caught:** a tap more than a second after the rows move, on another
athlete who has no weights to check, restores them in one tap, as Restore does today.

### P10's diff, round 1

`correctness-reviewer`, `architecture-reviewer` (both opus) and the external read (gpt-6.3-astra), on
`df9ac84f`. None found a restore that skips the check, Undo apart. Findings raised twice are listed once:
`P0 0 · P1 2 · P2 12`.

| Lens · #          | Finding (short)                                                                  | Verdict                                         |
| ----------------- | -------------------------------------------------------------------------------- | ----------------------------------------------- |
| ext · 1           | A check that arrives with the page starts no grace, though its buttons move rows | holds (P1), fixed                               |
| corr · 1          | No test held Undo's grace, the one button that restores unasked                  | holds (P1), test added                          |
| corr · 2          | A check from before a restore elsewhere could come back ticked, beside Undo      | holds (P2), fixed                               |
| corr · 3          | "Add an athlete" could call a live athlete archived                              | holds (P2), fixed                               |
| corr · 4–5        | A focus test that couldn't fail; eight breaks no test caught                     | holds (P2): five of the eight now held          |
| corr · also       | "Keep archived" left "Couldn't restore" in the row                               | holds (P2), fixed                               |
| ext · 2           | The callout dropped why a choice is wrong or missing                             | holds (P2), fixed                               |
| ext · 3           | Editing the name while Restore is on its way loses its answer                    | holds (P2), filed; a failed Restore did already |
| ext · 4, arch · 1 | The changelog claimed too much                                                   | holds (P2), fixed                               |
| arch · 2–3        | The footer takes a failure two ways, and one flag for waiting and sending        | holds (P2), filed                               |
| arch · 4          | No guide owns `athlete-list.tsx`, so nothing asks for this guide when it changes | holds (P2), filed: another lane's file          |
| arch · 5          | This log's tally was old                                                         | holds (P2), fixed                               |

Fix re-check (`df9ac84f..4298568d`), the correctness lens: `P0 0 · P1 0 · P2 2`. Every finding closed; the
two P2s ("Keep archived" hid another athlete's failure; the other kind's sentence had no test) are fixed.

### P10's check loads on the tap (2026-12-26)

The maintainer chose loading on the tap over 12.9 KiB more on Group settings. One UX lens (opus) read
the proposal before it was built: `P0 0 · P1 2 · P2 5 · NIT 2`.

| UX · # | Finding (short)                                                                      | Verdict      | Where                                         |
| ------ | ------------------------------------------------------------------------------------ | ------------ | --------------------------------------------- |
| 1      | Arrived with the page and couldn't load: "Tap Restore" only refocused the heading    | holds (P1)   | the check goes; the next tap is a new Restore |
| 2      | A long wait invites a second tap, and a one-tap restore started no grace             | holds (P1)   | the grace, after every answer                 |
| 3      | A line at once would flash; nothing dimmed on the tap                                | folded (P2)  | 400 ms; `PENDING_CLASS`                       |
| 4      | A line that mounts with its text is silent                                           | folded (P2)  | the page's one live region                    |
| 5      | "Checking…" under "Restoring…"                                                       | folded (P2)  | a first Restore only                          |
| 6      | After the limit, a tap joins the old fetch; the message was long                     | folded (P2)  | the plan's words; shorter copy                |
| 7      | Focus was taken after a long wait, wherever it had gone                              | folded (P2)  | moves only from where Restore left it         |
| NITs   | The heading says "Check these weights" above none; Restore doesn't repeat the reason | folded (NIT) | `aria-describedby`, both                      |

Re-checked once built, by `ux-reviewer` and `correctness-reviewer` (opus): `P0 0 · P1 1 · P2 3 · NIT 2`.
Neither found a restore sent without the check, Undo apart, which never asks.

| Lens · #        | Finding (short)                                                                 | Verdict      | Where                                   |
| --------------- | ------------------------------------------------------------------------------- | ------------ | --------------------------------------- |
| both · 1        | Safari focuses the row around a tapped button, so the list opened without focus | holds (P1)   | the row counts as where Restore left it |
| ux · 2          | A slow Undo said it was checking weights                                        | folded (P2)  | only a Restore waits in the row         |
| correctness · 2 | That fix left focus on the page's `main` after Undo in Safari                   | folded (P2)  | after Undo, focus always moves          |
| correctness · 3 | Three focus and grace branches could go with every test green                   | folded (P2)  | a test for each                         |
| NITs            | A one-tap restore took focus after a long wait; a test's name promised a retry  | folded (NIT) | said instead; the test retries          |

### P10 meets #1306 on "Add an athlete" (2026-12-27)

#1306 locks the form while a Restore is sent, and drops a failed Restore's message at the next tap on
Add. An answer with weights to check unlocks the form; its message stays, for the link. `ux-reviewer`
and `correctness-reviewer` (opus) read the merge: `P0 0 · P1 0 · P2 3 · NIT 3`.

| Lens · # | Finding (short)                                                                 | Verdict      | Where                                         |
| -------- | ------------------------------------------------------------------------------- | ------------ | --------------------------------------------- |
| ux · 1   | Adding the same name again showed the same sentence twice, not who matched      | folded (P2)  | the warning keeps its words under the message |
| ux · 2   | The status line didn't say who is still archived                                | folded (P2)  | it names them                                 |
| ux · 3   | The message went when another Restore was answered, moving the form under a tap | folded (P2)  | it goes at the tap on that Restore            |
| NITs     | Two comments overstated; a test's failure spreads to two others                 | folded (NIT) | the comments; the test kept, as #1306's do    |

Tech-debt: filed 5 (item 3's ruling; a workout copied into a program in use; the three above) · folded 87 · repeated 0.
