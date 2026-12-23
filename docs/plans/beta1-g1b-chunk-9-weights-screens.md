# BETA1-G1 chunk 9 — lanes L and P: the weights screens (G1b)

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`, chunk 9 of the
> [G1 spec](../specs/beta-1-g1-first-invited-family.md#chunks-in-order). Branch of this plan:
> `docs/beta1-g1b-chunk-9-plan`. Each later PR cuts its own branch (§ The PRs).
> Written against `main` at `da7a9377`. Chunks 7 and 8 and the contract owner's "G1b shapes and
> fixtures" step are not planned yet, so a shape the spec does not already fix is marked **pending
> g1f** (§ What chunk 9 consumes). The weight writer rules are "G1b's Delta", which the contract
> owner writes before `g1f`'s fixtures freeze (board record `lane/contract-shapes/g1b-delta`): this
> plan lists what it needs as requests and authors no rule.

## Where this sits

- **Pillar:** Beta 1, gate 1, its second half (G1b, the weight work). **Milestone:**
  [beta-1.md](../milestones/beta-1.md), bar `wt` of its Gantt ("Chunk 9 - weights screens", after
  `cat` and `g1f`).
- **This plan:** every chunk 9 screen, on the day page (lane L, two seats) and the programs pages
  (lane P). It owns no writer, read, schema or action.
- **What gates it:** the `g1f` bar, the contract owner's hand-off of G1b's shapes and fixtures (K1
  to K3, K10, `FAR_WEIGHT`, the new weigh-in slots and the household mode), which waits on chunk 7's
  migrations. Chunk 8's retype is what gives the library's movements their load class.
- **What waits on it:** nothing in G2 (spec § Delta 2: G1b gates neither the invite nor G2). The
  milestone's surface rule orders chunk 9 against G2 on the day page and the programs pages: one
  surface is never edited by both at once ([beta-1.md](../milestones/beta-1.md#g1b-and-g2-on-the-same-surfaces)).

_Roadmap alignment (2026-12-23): advances `BETA1-G1` chunk 9 (G1b); gates nothing in G2 (spec §
Delta 2: G1b does not gate G2); `ID-1`'s keep-open items untouched (no identity, household or sharing
change). Checked against the private roadmap; nothing to add here._

## Goal

A parent can program and an athlete can log weights the way the accepted prototype shows: each
item's weight columns come from its movement, an untouched weight fills the way L2 says and says so,
a second labelled weight can be added and removed again, a far-off number asks before it is kept, a
household that wants it can log several weigh-ins a day, and a parent can start a program weeks
ahead, add a weight to a bodyweight item, and make a new item that knows how it is loaded. **Every
rule that decides a stored value stays the contract owner's** (§ Contract requests): the screens
show, ask and send.

## Acceptance

The spec's chunk 9 row, verbatim: _"L1, L2, L8, L9, L10, L12 (Detailed), L17 for G1b's weigh-in
strings; P5, P6, P7"_, plus L7's first sentence (spec § Delta 7, decision 9: ⋯ More's hint ships
and is tested with chunk 9). The criteria are the spec's § Acceptance criteria → Logging and
Programs, as § Changed criteria last edited them (L2's precedence, L8's kinds, L9's predicates and
never-copy mark, L12/L13's Detailed rules and `nearWeigh`, L17's G1b strings, P7's K10 table).
Done when:

- each criterion below has the test the spec names, green on `main`;
- each screen is green on the preview route before its Gate B, and in its lane's e2e after it;
- `day-page.md` and `program-builder.md` carry each new file and invariant in the PR that adds it.

**Where each criterion stands on `main` today** (read at `da7a9377`):

| Criterion        | Today                                                                                                                                                                                                                                                      | Left for chunk 9                                                     |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| L1               | A row's fields come from `TRACKING_TYPE_FIELDS` (`pieces.ts:289`) through `fieldsOf` (`row-values.ts:51-58`): one quantity slot plus reps. No load class exists; `QUANTITY_SLOT_CODES` is `primary, vest, ankle, wrist, distance` (`quantity-slots.ts:26`) | All of it, on K2, K3 and K5's G1b columns (pending g1f)              |
| L2               | The shared fill copies reps only (`rowCopy`, `value-origins.ts:176`; `fillRowWithOrigins`, `:203`). The docblock defers weights to "G1b's Delta" (`day-shapes.ts:482`), which is not on `main`                                                             | The screen's half: the muted weight, the copy line, the refusal (R1) |
| L7, sentence one | No ⋯ More anywhere in `components/day/` or the builder                                                                                                                                                                                                     | ⋯ More, with the done hint                                           |
| L8               | Nothing                                                                                                                                                                                                                                                    | All of it (R4)                                                       |
| L9               | `SURE_GRACE_MS` exists (`soft-notes.ts:19`); `no_copy` is stored (`schema.ts:800`) and read (`value-origins.ts:69`); no `FAR_WEIGHT`                                                                                                                       | The note and its grace on the screen; the mark is the server's (R2)  |
| L10              | Nothing; the extras' Undo is the pattern (`extras-section.tsx`, `use-extras.ts`)                                                                                                                                                                           | All of it (R5)                                                       |
| L12 Detailed     | `BODYWEIGHT_CONTEXTS = ['morning']` (`bodyweight.ts:27`); no household mode. `WEIGH_IN_COPY.logged` hard-wires "Bodyweight" (`weigh-in-copy.ts:41`)                                                                                                        | All of it (R6, R7); the Detailed switch is lane O's                  |
| L13 Detailed     | Simple's reference only                                                                                                                                                                                                                                    | `nearWeigh` as the reference (R8)                                    |
| L17 G1b          | `weigh-in-copy.test.ts` holds G1a's strings to `CHILD_WEIGH_IN_EXCLUDED_WORDS` (`bodyweight.ts:220`)                                                                                                                                                       | The named weigh-ins' change lines, Practice and Overnight join it    |
| P5               | `from` is today or tomorrow: the schema leaves it open (`program-shapes.ts:626-636`) and the writer refuses the rest as `invalid` (`assign.ts:148-149`). No preview                                                                                        | The start date field and the 7-day preview (R9)                      |
| P6               | An item's type is chosen in the editor; `prescribedText` (`prescribed-text.ts:54`) has no weight on a bodyweight item                                                                                                                                      | ⋯ More on the item card, the weight fields, the frozen text (R10)    |
| P7               | `newItemSchema` is `{ name, trackingType }` (`program-shapes.ts:605-610`)                                                                                                                                                                                  | The count and weight questions, K10's table (R11)                    |

## The seats

Lane L keeps chunk 3a's split by directory (maintainer, 2026-12-01): they share no file and owe no
guide in common. The L criteria go to `day-page` and P5 to P7 to `programs-pages`; because the two
L seats' file sets below are disjoint, the desk may run lane L as one seat or two and places the
sessions (board record `lane/g1b-weights-plan/shapes-answer`, item 5; `process/day-page-seats`).

| Seat                    | Criteria                        | May change                                                                                                        | Guide                                  |
| ----------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| L seat 1 · `day-page`   | L1, L2, L7 (one), L8, L9, L10   | `apps/web/components/day/**` (including `weigh-in-copy.ts`); `apps/web/e2e/day-page.spec.ts`                      | `day-page.md`                          |
| L seat 2 · `day-page-2` | L12 Detailed, L13 Detailed, L17 | In `app/p/[profileId]/`: the `bodyweight-*` files; `e2e/bodyweight-receipt.spec.ts`, `e2e/log-bodyweight.spec.ts` | None (`day-page.md` invariant 25 only) |
| P · `programs-pages`    | P5, P6, P7                      | `apps/web/components/program-builder/**`; lane P's pages under `app/programs/` (not the `actions*` files)         | `program-builder.md`                   |

**`components/day/weigh-in-copy.ts` stays seat 1's edit**, as chunk 3a ruled: seat 2's new strings
land there first, in W0, so seat 2 never waits on seat 1's queue.

**Outside every seat**, each a contract request through the desk, never an edit:
`packages/shared/**`, `packages/db/**`, the action modules, `lib/dal/**`, `lib/constants.ts`,
`components/movements/` (the picker), `components/ui/`, `app/p/[profileId]/page.tsx`,
`app/settings/` (lane O), `e2e/steps.ts`, `e2e/contexts.ts`, the preview registry.

## What chunk 9 consumes

None of these is on `main`. Where the spec already fixes a name and its values, this plan cites the
spec. The rest come from chunk 7's plan and the `g1f` step, and the desk relays them once they
freeze (board record `lane/g1b-weights-plan/shapes-answer`, item 1); until then those are **pending
g1f**.

| Shape (spec)                                                                                                                                             | Used by            | Status                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------- |
| K8: the slots `pre-practice`, `post-practice`, `bedtime`; `WEIGH_INS_MODES = simple, detailed`; `FAR_WEIGHT = { times: 2, lb: 20, kg: 9, eachTimes: 2 }` | W4, D1, D2         | **fixed by the spec** (K8, spec § The data contract); placeholders as the prototype has them |
| K10: the answers `{ name, counts, weight?, basis? }` and the frozen counts-and-weight table                                                              | P7                 | **fixed by the spec** (K10's row and § Changed shapes' table)                                |
| K1: `weight_time`, `weight_distance`                                                                                                                     | W1, P6, P7         | named by the spec; pending chunk 7 (a)                                                       |
| K2: the `load` and `added` slots, `builtInWeightSlot` in `TRACKING_TYPE_FIELDS`, the `kind` label                                                        | W1–W5, P6          | pending g1f                                                                                  |
| K3: `LOAD_CLASSES`, load basis (`total`, `each_hand`, `each_side`), bodyweight-allowed derived                                                           | W1, W2, W4, P6, P7 | named by the spec; pending chunk 7 (c)                                                       |
| K5 (G1b): each item's weight columns (slot, kind, unit, target, basis, built-in or added)                                                                | W1–W5              | pending g1f                                                                                  |
| The day read's reference per column (target, else the last weight logged in that column) and last time's kind                                            | W2, W3, W4         | pending g1f                                                                                  |
| Fixtures and fakes for each, in lanes L's and P's blocks (`fixtures/lanes.ts:30`)                                                                        | every PR           | pending g1f                                                                                  |

## How a pending change stays out of the live app

Every change lands in a file the live page already imports, so, as in chunk 3a, **each control waits
on its data or its member**, and the screen never offers a write its endpoint refuses:

| What                                            | Shown only when                                                           | Live from                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Weight columns (L1)                             | the item carries its weight columns (K5 G1b)                              | the ✓ writer's G1b integration PR                                        |
| The muted weight and the copy line (L2)         | the page passes the weight copy, as `copiesReps` gates reps today         | R1's merge                                                               |
| ⋯ More, its hint, Add weight (L7, L8)           | the page passes the add-weight member (R4)                                | R4's integration PR                                                      |
| The far-weight note (L9)                        | a column has a reference; the note is the screen's, the mark the server's | R2's merge (the mark), W4's merge (the note)                             |
| Remove the weight; Undo (L10)                   | the remove and restore members are passed (R5)                            | R5's integration PR                                                      |
| "+ Add another weigh-in", the named lines (L12) | the household reads Detailed (R7) and the writer takes the slots (R6)     | R6's merge; a real household reaches it once lane O's switch ships (R13) |
| L13's Detailed reference                        | the household reads Detailed                                              | R8's merge                                                               |
| Put on's start date and preview (P5)            | the page passes the latest allowed start (R9)                             | R9's integration PR                                                      |
| ⋯ More on a builder item, its weight (P6)       | the save accepts a prescribed weight (R10)                                | R10's integration PR                                                     |
| "+ New item"'s questions (P7)                   | the picker's `newItem` takes K10's answers (R11)                          | R11's integration PR                                                     |

Each PR's tests render both sides: present with the pending fixture or fake member, absent with a
`main` fixture and the live member shape.

## The PRs

One concern per PR, each its own worktree and draft, through `ship-pr`, with a changelog fragment and
the Beta 1 Gantt (`wt` marked `active`, with `(this PR #NNN)`). **Each PR tests its own controls'
focus and announcements** (L16) and its 320 px layout at 200% text. Sizes exclude tests and docs.

| #   | Seat | PR                                                         | Criteria            | Waits for             | Size      |
| --- | ---- | ---------------------------------------------------------- | ------------------- | --------------------- | --------- |
| W-0 | —    | This plan                                                  | —                   | —                     | docs      |
| W0  | L1   | The named weigh-ins' strings, for seat 2                   | L12, L17 (strings)  | W-0                   | ~60       |
| W1  | L1   | Weight columns from the movement's load class              | L1, L15 beside them | g1f                   | ~250      |
| W2  | L1   | An untouched weight: the muted copy, the line, the refusal | L2, L4 (weight)     | W1; R1                | ~220      |
| W3  | L1   | ⋯ More and Add weight                                      | L7 (one), L8        | W1; R4                | ~350      |
| W4  | L1   | The note before a far weight is kept                       | L9                  | W2 (`use-row.ts`); R2 | ~250      |
| W5  | L1   | Remove the weight, and Undo                                | L10                 | W3; R5                | ~200      |
| D1  | L2   | Detailed weigh-ins: add another, every line                | L12 Detailed, L17   | W0; R6, R7            | ~300      |
| D2  | L2   | The far-weigh-in note's Detailed reference                 | L13 Detailed        | D1; R8                | ~100      |
| P5  | P    | Put on starts up to 56 days ahead, with a 7-day preview    | P5                  | R9                    | ~250      |
| P6  | P    | A weight on a bodyweight item in the builder               | P6                  | g1f; R10              | ~250      |
| P7  | P    | "+ New item" asks how it counts and how it is loaded       | P7                  | g1f; R11              | ~250      |
| We  | each | Each lane's e2e over its live screens, one PR per lane     | the lane's criteria | each integration PR   | ~100 each |

Eleven build PRs (one a ~60-line copy addition) and three e2e PRs. The spec counts 15 to 21 for all
of G1b, chunks 7 and 8 and the contract owner's G1b writers included; chunk 9's share of that was
never stated, so the board's order book records this count.

**Order.** Seat 1: W0 first (seat 2 never waits), then W1, which every other weight PR builds on.
W2 before W4, because both edit `use-row.ts`. W3 before W5, because Remove lives in the ⋯ More W3
adds. Seat 2: D1, then D2. Lane P: P5 needs no G1b shape, so it can start first; then P7, whose
K10 answers P6's type rule reads; then P6. On the day page and the programs pages, chunk 9 runs
after G2's streak and before G2's program work, as the milestone forecasts; the board re-orders when
one is ready and the other is not.

### W0 · The named weigh-ins' strings (L12, L17)

Seat 1, in `weigh-in-copy.ts`, as chunk 3a's L1-w was. **`WEIGH_IN_COPY.logged` takes the weigh-in's
name as an argument** (today it hard-wires "Bodyweight", `weigh-in-copy.ts:41`; its docblock at
`:36-38` already says G1b needs this; the Tech-Debt sheet row "WEIGH_IN_COPY.logged can only say
'Bodyweight', so G1b's named weigh-ins cannot use it" closes here). Adds the prototype's named-slot
strings: "Which weigh-in?" and the three slot names (`index.html:2883-2886`), the change lines
(`bw.diff`, `bw.less.practice`, `bw.more.practice`, `index.html:2901-2915`), the two-unit line and
its explanation (`bw.cantSr`, `bw.why.units`). Every new key joins `weigh-in-copy.test.ts`'s `kid`
fixture loop (`:105-124`), so L17's word list holds them from the first commit. No caller yet: the
copy guard (`test/copy-is-keyed.test.ts`) needs only the keys.

### W1 · Weight columns from the movement's load class (L1)

`fieldsOf` (`row-values.ts:51-58`) reads the item's weight columns (K5 G1b) instead of one slot from
`TRACKING_TYPE_FIELDS`: a loaded class shows its one built-in column, any other class none, and
never more than two (the prototype's `FAMILY_WEIGHT` and `MAX_COLS`, `index.html:6244-6254`,
`colsOf` `:6296`). The header (`fieldHeader`, `row-parts.tsx:402`) names a labelled column's kind
("lb (vest)"). L15 already holds Previous beside a weight column ("— × 20 s"); W1 extends its test to
the new slots. **Layout:** an item with two weight columns and reps is the widest row; W1 does the
320 px at 200% text width math for it, following chunk 3a's two-line rule ("Set N" on line one, the
fields and ✓ on line two). The reader tolerates an unknown slot and an unknown field (K5's fixture).

### W2 · An untouched weight (L2, L4's weight half)

The writer decides what an untouched field stores (R1); the screen shows what it will be. An unlogged
set shows the copied weight muted, as reps already are, only when it differs from what the field
would show anyway (L4's equality rule). The copy line: "Set {a} copies set {n}'s weight ({w}).
Change it if it differs." (one and many, `index.html:3415-3416`), with "0 = bodyweight." or
"0 = no weight." after it by the column's kind (`:3724-3725`; the prototype's `copyLine`, `:7785`).
A ✓ with nothing to fill on a built-in column is refused before it is sent: "Enter the weight,
then ✓." (`:3455`) in the row's `RowMessage` (`row-parts.tsx:255`), focus on the field, the field
`aria-describedby` the message. A typed 0 on a required column is refused the same way. **The
screen's refusal and the writer's must agree:** both read one shared predicate (R1), never a copy.

### W3 · ⋯ More and Add weight (L7's first sentence, L8)

⋯ More, "More for {item}" (`index.html:7460`), on each item. All sets ticked: it offers only the
hint "Every set is ticked. To add a weight, untick a set: its numbers stay in the fields." (`:3682`).
Otherwise it offers Add weight, an inline fieldset, not a sheet: "Which weight is it, on {item}?",
one answer, "No label" first, last time's kind chosen (`:7503-7600`). A second weight asks too, by
checkboxes, may combine ankle + wrist, and never combines a vest (`:14922`; "Tick at least one, or
Cancel.", `:3614`). **L8's changed rule:** a kind the other column holds, either half of ankle +
wrist included, is not offered, and the builder (P6) uses the same rule, so it is one shared helper
(R4), not two. The announcement on add: "Weight column added to {item}. Enter the weight for a set,
or leave it empty for none." (`:3461-3462`); focus lands on the new column's first empty field
(`:13466-13510`). The stored kind codes are K2's (`pack`), the labels the prototype's ("backpack").

### W4 · The note before a far weight is kept (L9)

The screen checks the typed weight with the shared predicate (R2, one copy for screen and server):
a total column `v > FAR_WEIGHT.times × ref` and `v − ref > FAR_WEIGHT[unit]`; an each-hand or
each-side column `v ≥ FAR_WEIGHT.eachTimes × ref`, in the reference's unit. When it fires, ✓ stores
nothing and a note row appears under the set: "Check the number: {value} is far above {ref}." (or
the each-hand and each-side forms, `index.html:3456`, `:3587-3588`), with Fix and "Save N lb"
(`:3424-3425`). It takes focus and the live region stays quiet (L16), as chunk 3a's weigh-in note
does (`bodyweight-far-note.tsx`: `role="group"`, `tabIndex={-1}`, focus on mount). A ✓ within
`SURE_GRACE_MS` is ignored; Save, or a ✓ after the grace, sends the number. **The never-copy mark is
the server's** (spec § Changed criteria, L9): the screen sends the value and nothing else, so the
prototype's client-side mark on the second ✓ only (`:13389`) is not built. A logged set's weight
field gets the same note (`:14841-14915`).

### W5 · Remove the weight, and Undo (L10)

In ⋯ More, on a column added that day only. Remove takes the column and the weights today's sets
stored in it (R5); an inline Undo row replaces the column, "Weight removed from {item}." announced,
Undo focused (`index.html:8307-8324`, `:3463`). Undo restores both from the server's snapshot ("Weight
put back on {item}.", `:3684`). Undo is withdrawn at the next write on that item: a tick, an Add
weight, an added set or a late field save (the prototype's list, `:13552-13601`); removing a set
does not withdraw it. The Undo row follows chunk 3a's R8: `UndoLine` (`components/undo-line.tsx:42`)
in the lane's own element, `UndoLine` unchanged.

### D1 · Detailed weigh-ins (L12 Detailed, L17)

While the household reads Detailed (R7), the weigh-in row offers "+ Add another weigh-in", which asks
"Which weigh-in?" with Before practice, After practice and Before bed (`index.html:13847`,
`:2883-2886`). Each logged weigh-in shows in either mode, with its change since the last in the same
slot, and Practice and Overnight show whenever both ends exist (`weighLines`, `:8623-8650`). The
rules are § Changed criteria's: Before bed belongs to yesterday before noon and to today from noon;
Overnight needs last night's Before bed and a Weight logged before noon; across two units the line
reads "Practice: —" with one explanation naming both units, nothing converted (RG33). The day each
slot belongs to is the shared rule's, not the screen's (R8). Simple's mode line stays as it is
(`:3426`). L17: D1's test renders every line for a `kid` fixture with a loss in each. **The
Detailed switch is lane O's PR** (`onboarding-screens`, in `app/settings/`): D1 builds against a
Detailed fixture and does not wait for it; seat 2's e2e and the release do.

### D2 · The far-weigh-in note's Detailed reference (L13 Detailed)

Seat 2's note (`bodyweight-far-note.tsx`) takes its reference from the shared `nearWeigh` (R8)
while the household is Detailed, and keeps Simple's otherwise. The golden case is RG32: today's
Weight edited with yesterday's Before bed and today's Before practice both logged; the reference is
yesterday's Before bed. The Tech-Debt sheet row "The far-weigh-in note measures from the last
weigh-in even when that one was itself the mistake" names this as its trigger: D2 reports to the
desk whether `nearWeigh` settles it, and changes nothing the spec does not say.

### P5 · Put on starts up to 56 days ahead, with a 7-day preview

Put on gains "A later date" with a Start date field, "From {today} to {max}." (`index.html:2578-2580`,
`#puton-date` `:11325-11345`), refused with "Pick a start date from today to {max}." (`:2596`), focus
on the field. The limit is one named value (the prototype's `START_MAX = 56`, `:6090`), the contract
owner's (R9), read by the dialog and the writer alike. Below it, "Next 7 days, from {date}" lists that
athlete's next seven days on the days picked (`:2553-2556`, `previewStrip` `:10958`). The preview
reads the same due rule the day page does (R9), never a second copy.

### P6 · A weight on a bodyweight item in the builder

An item's type comes from its movement; the editor no longer offers a type to choose. ⋯ More on a
calisthenics or static-hold item adds a prescribed weight, its target and kind optional ("Weight for
{item}", `index.html:3494-3509`, `ed-w-add` `:14057`, the builder's ⋯ `:10346-10372`), with L8's
kind rule from W3's shared helper. The day then shows that column (W1), and the frozen text includes
it: "3 × 8 @ 20 lb (vest)" (the prototype's `rx()`, `:6156`; `prescribedText`, R10).

### P7 · "+ New item" asks how it counts and how it is loaded

"+ New item" (`builder-text.ts:419`) asks the name, how it is counted (reps, time, distance, or Just
✓) and how often weight is added (usually, sometimes, rarely), plus each-hand when it applies
(`index.html:3634-3654`, `:12104-12140`). It refuses a missing name, count or weight answer (unless
Just ✓), and a name already in the household or the library, each focusing its own field
(`:14102-14123`). Success: "{name} made ({type}) and picked. {n} picked." (`:3518`). The type and
load class come from K10's exported table (R11), shown, never edited after.

### The e2e PRs (We)

One per lane, after its last integration PR: seat 1 in `e2e/day-page.spec.ts`, seat 2 in the two
weigh-in specs, lane P in `e2e/program-builder.spec.ts`, each at the widths AGENTS.md names plus
320 px at 200% text, with its athletes from the lane's block.

## Contract requests

One numbered batch to the contract owner, as chunk 3a's was (board record
`lane/g1b-weights-plan/shapes-answer`, item 3). Each blocks only the PR named. The rules each one
carries are written in G1b's Delta by the contract owner, not here: a row below says what the screen
needs, and cites the spec where the spec already says it.

| #   | Request                                                                                                                                                                                                                                                                                                                                                                                                                            | Who            | Blocks                    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------- |
| R1  | Weights in the shared fill: L2's list for a weight slot (copied, prescribed, last, bodyweight, none) with its equality rule and the never-copy exception, one exported predicate for "nothing to fill" the screen refuses on, and the fake. `fillRowWithOrigins` takes an options object first (the sheet row "fillRowWithOrigins grows by optional positional arguments that G1b's weight copy and 'last' cannot extend cleanly") | contract owner | W2                        |
| R2  | One shared far-weight predicate over `FAR_WEIGHT` and the column's basis; the ✓ and Change writers evaluate it at the write and set `no_copy`, never taking it from the client                                                                                                                                                                                                                                                     | contract owner | W4                        |
| R3  | The day read's G1b members: each item's columns (K5), each column's reference for L9, last time's kind for L8                                                                                                                                                                                                                                                                                                                      | contract owner | W1–W4                     |
| R4  | How an added column is stored, and the add-weight member; one shared helper for the kinds a column may take (L8, used by W3 and P6)                                                                                                                                                                                                                                                                                                | contract owner | W3, P6                    |
| R5  | Remove the weight and its restore from a server snapshot, with their refusals and replays (spec § Delta 7, decision 1: "L10 answers its own replays in G1b's Delta")                                                                                                                                                                                                                                                               | contract owner | W5                        |
| R6  | The bodyweight writer takes the three named slots, and the day's read returns every weigh-in the lines need (yesterday's Before bed included)                                                                                                                                                                                                                                                                                      | contract owner | D1                        |
| R7  | The household's weigh-ins mode on the page read. The switch that sets it is lane O's PR                                                                                                                                                                                                                                                                                                                                            | contract owner | D1                        |
| R8  | `nearWeigh` and the slot's day (the noon rule) as shared pure helpers, with RG32 and RG33 in the case table                                                                                                                                                                                                                                                                                                                        | contract owner | D1, D2                    |
| R9  | Put on's latest start as one named value (56, a placeholder), the writer's bound on `from`, and the 7-day preview's due rule as a shared helper                                                                                                                                                                                                                                                                                    | contract owner | P5                        |
| R10 | The workout save takes a prescribed weight (target and kind optional) on a calisthenics or hold item, and `prescribedText` includes it                                                                                                                                                                                                                                                                                             | contract owner | P6                        |
| R11 | `newItemSchema` as K10 has it, `findOrCreateTypedMovement`, and K10's exported table                                                                                                                                                                                                                                                                                                                                               | contract owner | P7                        |
| R12 | `e2e/steps.ts` confirms the far-weight note when it shows, as chunk 3a's R6 did for the weigh-in                                                                                                                                                                                                                                                                                                                                   | contract owner | W4                        |
| R13 | The household-mode writer behind lane O's Detailed switch (its column is chunk 7's migration (d)), so the switch has something to call                                                                                                                                                                                                                                                                                             | contract owner | D1's e2e; lane O's switch |

## Test plan

Component tests (Vitest + Testing Library) beside each file, against the `g1f` fixtures and the
preview fakes, pending and `main` fixtures both rendered, write inputs asserted with exact `toEqual`.
Fake timers for the grace (W4) and for Undo's withdrawal (W5). The shared predicates (R1, R2, R4, R8)
are tested once, in `packages/shared`, by the contract owner; a lane test asserts only that the
screen calls them. The preview route's a11y scan covers every new day fixture. Each lane's e2e runs
once its screens are live. Locally, one file at a time; the suite and `e2e` run on CI. Every UI PR
takes screenshots at three widths and at 320 px (`ui-screenshot`).

## Alternatives considered and rejected

- **One PR per criterion on the day page** (L1, L2, L8, L9, L10 apart). L7's first sentence and L8
  share ⋯ More, so they ship together; the rest is one PR each.
- **The screen computes the never-copy mark** (the prototype sets it on a second ✓). Superseded by §
  Changed criteria, L9: the server sets it.
- **Seat 2 takes `weigh-in-copy.ts`.** It would owe seat 1's guide (chunk 3a's ruling).
- **A sheet for Add weight.** The prototype's inline fieldset keeps the set in view on a phone.
- **Waiting for the `g1f` names before writing this plan.** The plan's shape does not depend on the
  names; the PRs cite them when they exist.

## Risks / rollback

- **The shapes change between this plan and `g1f`.** Each PR cites the frozen shape when it is cut;
  a renamed member is a find-and-replace in the PR, not a plan change.
- **A weight control appears before its writer.** The gate table and its two-sided tests. Revert the
  PR; a screen stores nothing.
- **Two weight columns and reps overflow 320 px.** W1 does the width math first; every later PR
  re-checks at 320 px with 200% text.
- **`use-row.ts` is edited by W2 and W4.** Ordered, never at once.
- **The far-weight note stalls e2e that log heavy weights.** R12 lands with or before W4.

## Out of scope / deferred

The Detailed weigh-ins switch (lane O, settings); every writer, read and action (§ Contract
requests); an extra with a weight (K9's `weight?` is not in chunk 9's row; asked of the desk with
R-batch only if the desk places it); "Last time" and the streak (G2); the catalog's load-class map
and retype (chunk 8).

## Answered questions

Asked of the desk as `g1b-weights-plan-1` (2026-12-23), answered the same day, reviewed on Fable
under the maintainer's delegation (board record `lane/g1b-weights-plan/shapes-answer`). None needs a
Delta from this lane.

| #   | Question                                                                                          | Answer                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | The names chunk 9 consumes from chunks 7, 8 and `g1f`                                             | **The desk relays them once frozen.** Only what the spec does not fix is pending; K8's and K10's are cited now (§ What chunk 9 consumes) |
| Q2  | "G1b's Delta" is cited (spec § Delta 7, decisions 1 and 3; `day-shapes.ts:482`) but not on `main` | **The contract owner writes it, before `g1f`'s fixtures freeze.** This plan authors no rule                                              |
| Q3  | Are the writers and reads chunk 9 needs contract requests?                                        | **Yes, one numbered batch** (§ Contract requests), with the household-mode writer added (R13)                                            |
| Q4  | Is the Detailed switch lane O's?                                                                  | **Yes**, a dependency of L12's e2e and release, not of building D1 against fixtures                                                      |
| Q5  | Which sessions build chunk 9?                                                                     | **L to `day-page`, P5 to P7 to `programs-pages`**; one seat or two follows from the disjoint file sets, and the desk places the sessions |

There are no open questions.

## Review-response log (adversarial panel)

_To be filled by the panel: `ux-reviewer` three times (interaction and first run; a11y and 320/360
px; trust and data entry, since a parent enters loads), `correctness-reviewer` and
`architecture-reviewer` on the consumed shapes and the contract requests. No external read (a
plan)._
