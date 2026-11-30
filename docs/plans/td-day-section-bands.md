# Tech debt — the day page's workouts get a stronger header and a band

> Debt row: [tech-debt.md](../tech-debt.md) → "The day page's workouts run together on a fast
> scroll — approved fix: a stronger header and a band" (added 2026-11-30, maintainer; recorded by
> draft PR #848, not merged when this plan was written). Branch: `fix/td-day-section-bands`. No
> `plan.md` row: a tech-debt payoff. A `git grep` of `docs/plan.md` and `docs/roadmap.md` for "run together" and "band" finds no row that owns the day page's section separation.

## Where this sits

- **Pillar:** Logging & Measurement (the day page, [day-page.md](../features/day-page.md)).
- **Milestone:** Beta 1 (the GitHub milestone). The maintainer put it first in the tech-debt queue
  (2026-11-30).
- **This PR:** the plan, panelled by an a11y + UX lens and a correctness lens, its four open
  questions decided by the maintainer (§ Decided); the implementation follows **in this same PR**,
  after #845 merges (§ Order).
- **Next:** nothing is gated on it.
- _Roadmap alignment (2026-11-30): checked against the private roadmap; nothing to add here. Gates
  nothing; no `docs/roadmap.md` row moves (tech debt is not listed there)._

## Goal

On a day with "Before practice", "Later, after a meal" and "Evening", the workouts read as one list
on a fast scroll. From the code: the only divider is the workout's `border-t`
(`workout-card.tsx:90`), the same `--border` hairline every item card has (`CARD_CLASS`,
`row-parts.tsx:44`); the slot label is styled exactly like "SUPERSET A" (`text-muted-foreground
text-xs font-medium tracking-wide`, uppercase, `workout-card.tsx:93-94` vs `:177`); the name is
`text-lg` (`:112`), one step above an item name. And the label is a `<p>` outside the `<h3>`, so a
screen reader moving by heading hears "Morning habits" without its time, while the folded line says
it ("Morning habits, Morning, 10 of 10", `collapsed-line.tsx:51`).

The maintainer chose the fix on 2026-11-30 from five prototyped options (the debt entry has the
choice and the rejected options; the prototype's colours are its `band` variant, `LIGHT`/`DARK`).
This plan builds that: **the label (and, on a two-program day, the program) inside the heading,
outranking the superset label, and each workout a full-bleed band built from theme tokens.**

## Decided (maintainer, 2026-11-30)

The panel's four open questions, answered first-hand:

- **Q1 → (a).** The light band is `oklch(0.965 0 0)` (`#f3f3f3`, 1.11:1 against the page), and
  "N not saved" sits on a small `bg-background` chip (`destructive` on it: 4.76:1 light, 6.84:1
  dark), since `destructive` on the light band is 4.31:1. Dark stays the prototype's `#1b1b1b`.
  Every text pair on the band passes 4.5:1.
- **Q2 → inside the heading.** On a two-program day the program name sits in the `h3`, after the
  label and before the workout name, and the heading's `aria-label` carries it. The region's name,
  the folded line and `e2e/steps.ts`' region locator are unchanged (`id` stays on the name span).
- **Q3 → `bg-background`.** Item cards use the page colour: identical to `bg-card` in light; in
  dark they match the prototype, with no darker squares for fields and ✓s.
- **Q4 → yes.** Below 640px the count and Collapse always sit on their own line under the heading.
  This also fixes the pre-existing failed-save wrap on a phone.

## As built (2026-11-30)

Built after #845 merged (`b3f7bb4c`) and `main` was merged into this branch. The plan's line
citations are to `869a3793`; #845 moved a few by a line or two (the heading test is now
`day-screen.test.tsx:65-75`, the fold journey starts at `day-page.spec.ts:540`). #845's count `<p>`
is as the plan assumed (`min-w-[10ch] text-right text-sm tabular-nums`), kept unchanged; its other
changes (`settled()`, `DAY_COPY.notConfirmed`, invariants 22 and 26) touch nothing here. Where the
build differs from a line below, that line carries a `⚠️ As built` signpost.

| Plan passage                                                      | As built                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| § DOM: `aria-label={[workout.label, programName, workout.name]…}` | The expression is a small module-private helper, `headingLabel(workout, programName)`, in `workout-card.tsx`.                                                                                                                                                                                                                 |
| T5: the folded `h3`'s "accessible name is `lineName(plan, w)`"    | jsdom's accname (`dom-accessibility-api`) names a heading from its content without the button's `aria-label` ("Morning habitsMorning10 of 10"), so T5 asserts the structure instead: the folded `h3` has no `aria-label` and its only child is the line. The line's own name is asserted as before.                           |
| T7: "`workoutHeadings` becomes the regions"                       | Renamed `workoutRegions`, since it no longer returns headings.                                                                                                                                                                                                                                                                |
| T6: "inside the fold journey"                                     | The band checks are one helper, `expectBand`, called at step 2b (the workout open, every row ticked, Collapse offered); it restores the 360px viewport and forced colours after itself.                                                                                                                                       |
| T6: the open heading's name "`[daily.label, daily.name]…`"        | After review (P2): the journey's copy is given a slot label (`FOLD_SLOT_LABEL`, via `copyOntoEveryWeekday`'s new `label`), so the open heading's name is pinned exactly, "Before practice, <name>", in a real browser; and step 3 asserts the folded heading's browser name, which Playwright computes from the line's label. |
| Debt row and § Docs: "once #848 has put it on `main`"             | #848 merged before the build; the paid entry is deleted in this PR.                                                                                                                                                                                                                                                           |

## Order (🔴 #845 first)

PERF-3 PR 3 (#845, `fix/perf-3-3-kept-tap`, in review) touches `workout-card.tsx` (the count
`<p>`'s reserved width `min-w-[4.5rem]` → `min-w-[10ch]`), `row-parts.tsx` (`Tick`), `item-card.tsx`
(docblock), `lib/constants.ts` (`TICK_DOUBLE_TAP_MS`), `day-screen.test.tsx`, a new
`kept-tap.test.tsx`, `use-row.ts`, `e2e/day-page.spec.ts`, `scripts/screenshot-ephemeral.ts`,
`day-page.md` (invariants 11, 22, 24, 26) and its own plan and fragment. Read from `gh pr diff 845`
(head `398042cf`): **disjoint by hunk** from this plan's edits (its `day-screen.test.tsx` hunks are
`:20-23` and `:122-146`, this plan's `:63-73`; its `row-parts.tsx` hunk is `Tick`, this plan's is
`CARD_CLASS`), except `day-page.md` invariant 24, whose count sentence #845 rewrites and this plan
appends to. So: **no implementation commit lands here until #845 is on `main`**; then `main` is
merged in (this branch is on the remote: merge, never rebase) and the code is written against
#845's lines. The count `<p>` keeps exactly #845's classes; this plan names it by role, never by
its width class.

#848 is docs only and also edits the top of `docs/tech-debt.md` → Open, where this plan adds an
entry: whichever merges second takes an append-style conflict (`keep-mergeable` resolves it). If
#848 is still open when the code lands, deleting the paid entry waits for it.

## Acceptance

The debt entry's approved fix, as amended by § Decided:

- the time label inside the `h3` as a block span before the name, `text-sm font-semibold`,
  uppercase, `foreground`; it outranks "SUPERSET A", which stays muted; `id={headingId}` stays on
  the name span; the name becomes `text-xl`; on a two-program day the program follows the label;
- each workout a full-bleed band, `-mx-4 px-4 py-4`, a band surface, 1px top and bottom `--border`,
  item cards on `bg-background` inside it; `sm:mx-0 sm:rounded-2xl` from 640px;
- theme tokens only, in both themes; in dark the band is a step lighter than the page and the cards
  keep their border;
- the label, the count and the description ≥4.5:1 on the band in both themes, in the design-token
  contrast tests; `forced-colors:` keeps the band's border; the focus ring ≥3:1 against the band;
- below 640px the count and Collapse on their own line under the heading;
- unchanged: the fold rule (invariant 24); no sticky headers, no auto-collapse.

**Done when** (each one can fail; the test that fails it is named):

| #   | Criterion                                                                                                                                                                                                                                                                                                | Fails in                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| A1  | An open workout's `h3` is named exactly its shown parts joined by ", ": "Before practice, Morning habits"; on a two-program day "Before practice, Kids S&C, Morning habits"; in jsdom **and Chromium**. Its region keeps the bare name.                                                                  | T4 (jsdom), T6 and T7 (Chromium)                        |
| A2  | A folded workout's `h3` holds only the line, named "name, label, count" as today; the open heading's top line and `aria-label` never reach it.                                                                                                                                                           | T5                                                      |
| A3  | Focus after Collapse is the line; after a tap on the line, Collapse; when either goes by itself, the element whose id is the region's `aria-labelledby`, whose text is the bare name.                                                                                                                    | T5                                                      |
| A4  | `--band` is declared opaque in `:root` (`oklch(0.965 0 0)`) and `.dark` (`oklch(0.22 0 0)`) and mapped to `bg-band`; light is darker than the page and dark lighter, pinned at 1.107 and 1.143 (3 decimals).                                                                                             | T1                                                      |
| A5  | On the band, both themes: `foreground` and `muted-foreground` ≥4.5:1; `destructive` ≥4.5:1 on `background` (the chip); `ring` ≥3:1; `foreground` (offset outline) ≥3:1.                                                                                                                                  | T1, T2, T3                                              |
| A6  | "N not saved" is on its `bg-background` chip, and light `destructive` on the bare band stays pinned under 4.5 (4.305), so the chip's reason is recorded.                                                                                                                                                 | T1, T4                                                  |
| A7  | The band class bleeds by exactly the page gutter (non-null `-mx-N` and `px-N` equal `PAGE_COLUMN_BOX_CLASS`'s non-null `px-N`), stops at `sm:`, and names no hard-coded colour.                                                                                                                          | T1                                                      |
| A8  | At 360px the band spans the viewport (x 0, width 360), no sideways scroll, and Collapse's top is at or below the `h3`'s bottom; at 820px the band's x equals the "Workouts" region's x, it is rounded and bordered on all sides, and Collapse sits beside the heading (its top above the `h3`'s bottom). | T6                                                      |
| A9  | With `(forced-colors: active)` confirmed by `matchMedia`, the band's top and bottom borders are 2px and solid; without, 1px.                                                                                                                                                                             | T6                                                      |
| A10 | Item cards paint `bg-background`, and a logged card paints `bg-done-surface` instead.                                                                                                                                                                                                                    | T4                                                      |
| A11 | axe finds no contrast violation on Today (light and dark) and on every preview state at 360px (light). ⚠️ No e2e renders "N not saved"; its pairs are guarded by T1 and the chip class by T4.                                                                                                            | existing `a11y.spec.ts`, `program-preview-a11y.spec.ts` |

## The DOM change and its accessible-name effect

**Open**, after the change (the heading row stays the `h3`'s parent, as `workout-count.test.tsx:31`
reads it):

```tsx
<section aria-labelledby={headingId} className={cn(WORKOUT_BAND_CLASS, 'flex flex-col gap-3')}>
  {folded ? (
    <h3 className="text-lg font-semibold">{/* CollapsedLine, unchanged */}</h3>
  ) : (
    // Below 640px a column: the count and Collapse always on their own line (Q4). From 640px a row.
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-baseline-last sm:justify-between sm:gap-x-3">
      <h3
        // Named from the parts it shows, in order, as CollapsedLine is: from content, Chromium
        // reads the uppercase transform and pads the block spans ("BEFORE PRACTICE , Morning habits").
        aria-label={[workout.label, programName, workout.name].filter(Boolean).join(', ')}
        className={cn('flex flex-col items-start font-semibold', NAME_WRAP_CLASS)}
      >
        {workout.label || programName ? (
          <span className="text-sm">
            {workout.label ? (
              <span className="text-foreground tracking-wide uppercase">{workout.label}</span>
            ) : null}
            {workout.label && programName ? (
              <span aria-hidden="true" className="text-muted-foreground font-normal">
                {' · '}
              </span>
            ) : null}
            {programName ? (
              <span className="text-muted-foreground font-normal">{programName}</span>
            ) : null}
          </span>
        ) : null}
        <span
          id={headingId}
          ref={nameRef}
          tabIndex={-1}
          className={cn('text-xl', FOCUS_TARGET_CLASS)}
        >
          {workout.name}
        </span>
      </h3>
      <div
        className={cn(
          'flex items-center gap-x-1 self-end sm:ml-auto sm:self-auto',
          slot && 'min-h-11',
        )}
      >
        {/* the count <p>, exactly as #845 leaves it, with its "N not saved" span now:
            <span className="bg-background text-destructive rounded px-1">…</span> */}
        {/* Collapse, unchanged */}
      </div>
    </div>
  )}
  {/* the body, unchanged */}
</section>
```

The old slot `<p>` (`workout-card.tsx:91-97`) is gone: its label and program both moved into the
heading.

- **The heading's name** is the parts it shows, in the order it shows them, joined by ", ":
  "Before practice, Morning habits"; on a two-program day "Before practice, Kids S&C, Morning
  habits"; with a program and no label "Kids S&C, Morning habits"; with neither, the bare name.
  `programName` is the prop `DayScreen` already passes, non-null only when the athlete is on more
  than one program that day (`day-screen.tsx:178-179`). The `·` between label and program is
  `aria-hidden` and absent from the `aria-label`, as in `CollapsedLine`.
- **Why `aria-label`:** probed in Chromium (pinned Playwright 1.65.1, CDP
  `Accessibility.getFullAXTree`) on 2026-11-30: from content, block spans with an `sr-only` ", " are
  named **"BEFORE PRACTICE , Morning habits"** (the transform exposed, the spans padded); with the
  `aria-label`, "Before practice, Morning habits" in Chromium, Playwright and jsdom alike.
  `collapsed-line.tsx:46-48` records the same trap and the same answer. A heading list (VoiceOver
  rotor, NVDA `H`) now carries the time and, on a two-program day, the program. `workout.label` is
  guarded on truthiness, as today (`:92`): an empty label
  (`packages/shared/src/program/fixtures/index.ts:122`) adds nothing.
- **The region's name is unchanged**: `aria-labelledby={headingId}` points at the name span, which
  keeps its `id`, and `aria-labelledby` reads the span, not the `h3`'s `aria-label`. So
  `e2e/steps.ts:271-275` (`programRowCard`), `day-page.spec.ts:92` and `:527`,
  `day-test-utils.tsx:140` (`workout(name)`) and the screenshot script's `closest('section')` are
  untouched.
- **The folded heading is unchanged**: the top line and the `aria-label` live only in the open
  branch; the folded `h3` holds the `CollapsedLine` button alone, named "name, label, count", its
  detail still `workout.label ?? programName` (`collapsed-line.tsx:51`, `workout-card.tsx:103`).
- **`items-start`** makes the name span a flex item as wide as its text, so the focus ring
  (`FOCUS_TARGET_CLASS`, `ring-3`) is one rectangle around the name, inside the band's 16px padding.
- **Below 640px** the heading row is a column: the `h3` has the full 328px, and the slot
  (`self-end`) is its own line at the right edge, the edge it sits on from 640px and where a
  right thumb reaches. Every workout places it the same way, so nothing depends on how long a
  name is. _Alternative recorded:_ `self-start` (under the name, at the left); the screenshots can
  overturn it in one class.
- **From 640px** the row is as today plus `items-baseline-last` (Tailwind 4.3.5): the `h3` is two
  lines, and aligning last baselines puts the count on the name's line (`items-baseline` would sit
  it beside the label; `items-end` about 10px high). `sm:ml-auto` keeps the slot at the right if a
  very long name still wraps the row there.
- **The top line**: the label in `text-foreground` at `font-semibold` (from the `h3`), uppercase,
  `text-sm`; the program after it in `text-muted-foreground font-normal`, not uppercase. "SUPERSET
  A" stays `text-xs font-medium text-muted-foreground` (`:177`), so the time outranks it.

## Focus targets for fold and unfold

`useCollapse` (`use-collapse.ts`) is untouched; its three targets keep their elements:

| Event                                                                 | Target                   | Element after this PR                                                                       |
| --------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------- |
| A tap on the folded line                                              | Collapse (`collapseRef`) | unchanged (`CollapseButton`)                                                                |
| A tap on Collapse                                                     | the line (`lineRef`)     | unchanged (`CollapsedLine`)                                                                 |
| Either control leaves by itself, or Collapse turns held while focused | the name (`nameRef`)     | the name span, still `tabIndex={-1}`, still `id={headingId}`, now `text-xl` inside the band |

The body stays `hidden={folded}`, never unmounted; the 44px slot (`min-h-11`) is unchanged. Below
640px the slot's line does not depend on the text, and a "1 not saved" arriving widens the count
inside a line that has room for it (§ width math), so nothing moves under a thumb (invariant 24).
All three targets focus on the band: `ring` and the folded line's `outline-foreground` (offset 2px
onto the band) are measured on it (A5). Tap targets do not change (Collapse 44px, the folded line
`min-h-12`).

## Tokens: values and ratios

A **new semantic token**, `--band`. `--sidebar` is unused, but it is shadcn's, regenerated with the
sidebar, and means something else; its values differ from these anyway.

| Theme | `--band`                     | Why                                                                                                                                   |
| ----- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| light | `oklch(0.965 0 0)` `#f3f3f3` | Q1 (a): close to the prototype's `#f1f1f1` (which gives `muted-foreground` 4.48), with 0.07 of margin (4.57); "N not saved" on a chip |
| dark  | `oklch(0.22 0 0)` `#1b1b1b`  | the approved prototype's dark band exactly, on the same page (`#0a0a0a` = `oklch(0.145 0 0)`); a step lighter than the page           |

Ratios, **computed with the repo's helper** (`ratioOf`, `app/design/tokens/contrast.ts`, composited
over the theme's `--background`); the prototype's light value is shown for comparison:

| Pair                                      | Used by                                                   | light `0.958` (prototype) | light `0.965` | dark `0.22` | Bar |
| ----------------------------------------- | --------------------------------------------------------- | ------------------------- | ------------- | ----------- | --- |
| `foreground` on band                      | the label, the name; the folded line's offset outline     | 17.52                     | 17.88         | 16.58       | 4.5 |
| `muted-foreground` on band                | the count, the program, the description, SUPERSET A, rest | **4.48** ✗                | 4.57          | 6.68        | 4.5 |
| `destructive` on band                     | (not used: "N not saved" is on its chip)                  | 4.22                      | **4.31** ✗    | 5.99        | —   |
| `destructive` on `background` (the chip)  | "N not saved"                                             | 4.76                      | 4.76          | 6.84        | 4.5 |
| `ring` on band                            | the name span's and Collapse's focus ring                 | 4.19                      | 4.28          | 6.68        | 3   |
| band vs page, decoration                  | the band's fill                                           | 1.13                      | 1.107         | 1.143       | —   |
| `background` (a card) vs band, decoration | an item card's fill                                       | 1.13                      | 1.107         | 1.143       | —   |
| `border` vs band, decoration              | the hairlines                                             | 1.11                      | 1.14          | 1.34        | —   |

- **The fill is decoration**, like `done-surface` (docs/design.md). What separates workouts is the
  fill (1.11:1 light, 1.14:1 dark, close to the prototype's 1.13:1), the full-width hairline above
  and below, the 16px strip of page between bands (`DayScreen`'s `gap-4`, unchanged) and the
  stronger header.
- **Cards** (Q3) are `bg-background`: the page's colour on the band, in both themes. The un-ticked
  ✓ (`row-parts.tsx:198`), `INPUT_CLASS` and `CHANGED_FIELD_CLASS` already paint `bg-background`,
  so they stay flush with their card, and every card's text keeps the ground it has today (no new
  pair inside a card). A logged card's `bg-done-surface` still wins (`twMerge`, below).

## The 360px width math

From the real classes. `<main>` is `PAGE_COLUMN_BOX_CLASS` = `w-full px-4 py-12`
(`lib/constants.ts:668`, `app-shell.tsx:139`): 360 − 2×16 = **328px** of content.

| Box                                                                                                 | Today | Band (approved) | Padded box (rejected) |
| --------------------------------------------------------------------------------------------------- | ----- | --------------- | --------------------- |
| The workout's box                                                                                   | 328   | 360 (`-mx-4`)   | 328                   |
| Its content (`px-4`; the box: `px-3` + 1px border each side = 26)                                   | 328   | 328             | 302                   |
| An item card's inner width (`CARD_CLASS`: 1px border + `p-3`, each side = 26)                       | 302   | **302**         | 276                   |
| The set table's Previous column: 302 − Set `w-7` 28 − load `w-16` 64 − reps `w-14` 56 − ✓ `w-14` 56 | 98    | **98**          | 72                    |
| …inside a superset (`border-l-2 pl-3`, −14)                                                         | 84    | **84**          | 58                    |

**The band costs 0px of width at 360px**: `-mx-4` takes back exactly the `px-4` it adds. Columns:
`set-table.tsx:131-139`, `:208-215`, `TICK_COLUMN_CLASS` `:203`.

- **No sideways scroll:** nothing between `<main>` and the band adds padding (`PAGE_CONTENT_CLASS`,
  `PAGE_STACK_CLASS`, `page.tsx:336`, `DayScreen`'s `flex flex-col gap-4`); the preview renders in
  `AppShell nav={false}`, so no `lg:px-8` there either. T6 measures it.
- **The heading gets the full 328px** below 640px (Q4): no name or top line competes with the slot.
  Measured in Chromium with Geist (UX lens, 2026-11-30): "Morning habits" at `text-xl` 143px,
  "LATER, AFTER A MEAL" 155px; a top line with a program ("LATER, AFTER A MEAL · Kids S&C") stays
  well under 328px and wraps as text if a program name is long.
- **The slot's own line has room for a failure:** the count's `10ch` (93px) + 4 + Collapse (79px)
  = 176px; "· 1 not saved" on its chip adds about 100px, so about 280px of the 328px. **This
  fixes the pre-existing failed-save wrap on a phone** (#839's reserved width did not cover "N not
  saved", so a failure could wrap the heading row and move the rows about 44px). From 640px the
  `h3` shares the row with the slot; at 640px (576px inside the band) a failure leaves about 280px
  for the heading, so only a very long name can still wrap there (tablet width; accepted).
- **From 640px** (`sm:mx-0`) the band sits inside the gutter; at 820px, 640px of content, a 640px
  band and 606px cards (−34px: `px-4` and the side borders), where Previous has 300px to spare.
- **Height above the body, per open workout, below 640px:**

  | Case                                      | Today                      | After                                      | Change, with the 17px below (`pb-4` + border) |
  | ----------------------------------------- | -------------------------- | ------------------------------------------ | --------------------------------------------- |
  | With a label (and/or a program), loggable | 16 + 16 + 12 + 44 = **88** | 1 + 16 + 48 (`h3`: 20 + 28) + 44 = **109** | **+38px**                                     |
  | No label, one program, loggable           | 16 + 44 = **60**           | 1 + 16 + 28 + 44 = **89**                  | **+46px**                                     |
  | Folded                                    | 16 + 48 = **64**           | 1 + 16 + 48 + 16 + 1 = **82** (whole band) | **+18px**                                     |

  From 640px the slot is beside the heading again: 1 + 16 + 48 = 65px above the body (−23px vs
  today), plus 17 below. A read-only or look-ahead day has no Collapse slot (`slot` false), so its
  own line is the count's 20px. This is the price of the separation and the consistent slot the
  maintainer chose.

## File-by-file

| Path                                                    | Change | What & why                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/globals.css`                              | EDIT   | `--band: oklch(0.965 0 0)` in `:root` and `oklch(0.22 0 0)` in `.dark`, each commented with its binding pair; `--color-band: var(--band)` in `@theme inline`.                                                                                                                               |
| `apps/web/lib/constants.ts`                             | EDIT   | NEW `WORKOUT_BAND_CLASS = 'bg-band -mx-4 border-y px-4 py-4 sm:mx-0 sm:rounded-2xl sm:border forced-colors:border-y-2'`, beside `PAGE_COLUMN_BOX_CLASS`, whose gutter it bleeds through (the coupling is why it lives there, not in `row-parts.tsx`, whose docblock is a row's parts).      |
| `apps/web/components/day/row-parts.tsx`                 | EDIT   | `CARD_CLASS` gains `bg-background` (`'bg-background rounded-xl border p-3'`).                                                                                                                                                                                                               |
| `apps/web/components/day/workout-card.tsx`              | EDIT   | The DOM above: the band class on the `<section>` (replacing `border-t pt-4`); the slot `<p>` removed; the top line, `aria-label` and `text-xl` name in the `h3`; the heading row a column below 640px; the "N not saved" chip. Docblock: the band, the heading's name, the slot's own line. |
| `apps/web/components/day/day-screen.tsx`                | none   | Its `gap-4` is the strip of page between bands; `programName` is already passed. Listed because the debt entry names it.                                                                                                                                                                    |
| `apps/web/app/band-tokens.test.ts`                      | NEW    | T1.                                                                                                                                                                                                                                                                                         |
| `apps/web/app/design/tokens/token-sets.test.ts`         | EDIT   | T2: `'band'` in "the live palette's muted text" `GROUNDS` (`:287`).                                                                                                                                                                                                                         |
| `apps/web/app/focus-ring.test.ts`                       | EDIT   | T3: `'band'` in `GROUNDS` (`:27`).                                                                                                                                                                                                                                                          |
| `apps/web/components/day/day-screen.test.tsx`           | EDIT   | T4 (rewrites `:63-73`).                                                                                                                                                                                                                                                                     |
| `apps/web/components/day/workout-count.test.tsx`        | EDIT   | T4's chip assertion, on its existing "1 not saved" case.                                                                                                                                                                                                                                    |
| `apps/web/components/day/collapse.test.tsx`             | EDIT   | T5.                                                                                                                                                                                                                                                                                         |
| `apps/web/e2e/day-page.spec.ts`                         | EDIT   | T6 inside the existing 360px fold journey (`:496-566`); T7 in "Program order on real data" (`workoutHeadings`, `:369-372`, asserted at `:467`).                                                                                                                                             |
| `docs/features/day-page.md`                             | EDIT   | § Docs.                                                                                                                                                                                                                                                                                     |
| `docs/design.md`                                        | EDIT   | § Docs.                                                                                                                                                                                                                                                                                     |
| `docs/tech-debt.md`                                     | EDIT   | Now (this commit): a new entry for the forced-colours focus indicator (§ Out of scope). With the code: the paid entry deleted, once #848 has put it on `main`.                                                                                                                              |
| `docs/changelog/2026-11-30-fix-td-day-section-bands.md` | NEW    | Written for the plan now; rewritten for the change when the code lands.                                                                                                                                                                                                                     |

`twMerge` (pinned `tailwind-merge` 3.7.0, probed by both lenses) resolves the card surface against
`bg-done-surface`: `twMerge('rounded-xl border p-3 bg-card bg-done-surface')` keeps
`bg-done-surface` only (`bg-background` is the same utility group), and `cn(WORKOUT_BAND_CLASS,
'flex flex-col gap-3')` keeps every class. So the three card sites (`item-card.tsx:58`, `:117`,
`set-table.tsx:127`) need no edit, and no other module uses `CARD_CLASS`; `LOGGED_ROW_CLASS`'s
`has-[form]` cases are not inside a card.

## Test plan

- **T1 `app/band-tokens.test.ts`** (NEW, the `done-tokens.test.ts` pattern: `globals.css` read and
  comment-stripped, `blockOf`, `ratioOf` over the theme's `background`):
  - `@theme inline` maps `color-band` to `var(--band)`;
  - `:root` and `.dark` both declare `band`, parsing with alpha 1;
  - per theme, `foreground` and `muted-foreground` ≥ `AA_NORMAL` on `band`; `destructive` ≥
    `AA_NORMAL` on `background` (the chip); `foreground` ≥ `AA_LARGE` on `band` (the offset outline);
  - pinned so the chip's reason survives (the `done-tokens.test.ts` "pairs that miss AA" pattern):
    light `destructive` on `band` `toBeCloseTo(4.305, 2)` and `< AA_NORMAL`; if a palette change
    makes it pass, the test says the chip may go;
  - the step: light `luminance(band) < luminance(background)`, dark `>`, and the band-to-page ratio `toBeCloseTo(1.107, 3)` light and `(1.143, 3)` dark, so a drift to `--card`'s
    1.105 in dark fails;
  - `WORKOUT_BAND_CLASS`: `expect(match).not.toBeNull()` for its `-mx-(\d+)`, its `px-(\d+)` and
    `PAGE_COLUMN_BOX_CLASS`'s `px-(\d+)` before comparing the three; it contains `bg-band`,
    `border-y`, `sm:mx-0`, `sm:border`, `forced-colors:border-y-2`; it matches no
    `/(?:bg|border)-(?:\[|(?:gray|neutral|zinc|slate|stone|white|black)\b)/`.
- **T2** `token-sets.test.ts`: `band` in the muted-text grounds (4.57 light, 6.68 dark).
- **T3** `focus-ring.test.ts`: `band` in the ring grounds (4.28 light, 6.68 dark).
- **T4** `day-screen.test.tsx`, every `DAY_PLAN_FIXTURES` entry, after `openFolded()`: the open
  `h3`s' accessible names equal `[w.label, program, w.name].filter(Boolean).join(', ')` in order,
  where `program` is the workout's program name when `plan.programs.length > 1` (as
  `day-screen.tsx:178-179` computes it), so `today-two-programs` exercises the three-part name;
  each `getByRole('region', { name: w.name })` exists and its `aria-labelledby` element's text is
  exactly `w.name`; no slot `<p>` remains above the heading; an unlogged item card has
  `bg-background` and a logged one `bg-done-surface` and not `bg-background`.
  `workout-count.test.tsx`: in its "1 not saved" case, the span with `DAY_COPY.notSaved(1)` has
  `bg-background`.
- **T5** (⚠️ As built 2026-11-30: the folded name is asserted by structure, see § As built) `collapse.test.tsx`: a folded workout's `h3` has no `aria-label` and its accessible name is
  `lineName(plan, w)`, for a one-program and a two-program plan; where focus lands on the name,
  `document.activeElement.id` equals the region's `aria-labelledby` and its `textContent` is the
  bare name. Existing line ↔ Collapse coverage stays.
- **T6** `day-page.spec.ts`, inside "A finished workout on real data" (360px, `:496-566`, its
  `daily` region located with `exact: true`; one program, so no program in the name), not a new
  `test()` (DoD: extend a flow):
  - open: the region's `h3` `toHaveAccessibleName([daily.label, daily.name].filter(Boolean).join(', '))`;
  - the region's `boundingBox()` x is 0 and width 360; `expectNoHorizontalOverflow`;
  - Collapse's box top ≥ the `h3`'s box bottom (its own line);
  - `emulateMedia({ forcedColors: 'active' })` (typed in the pinned `playwright-core` 1.65.1,
    `types.d.ts:2809`), then `matchMedia('(forced-colors: active)').matches` is `true` and the
    band's top and bottom borders are `2px solid`; `emulateMedia({ forcedColors: 'none' })`, then
    `1px`. (Chromium keeps style and width under forced colours and repaints every border
    CanvasText, so only the width change proves the forced-colours rule is applied.)
  - at `TABLET_VIEWPORT` (820, `setViewportSize`): the region's x equals the `DAY_COPY.heading`
    region's x, `border-top-left-radius` is not `0px`, `border-left-width` is `1px`, and Collapse's
    box top is above the `h3`'s bottom (beside it).
- **T7** (⚠️ As built 2026-11-30: `workoutRegions`, see § As built) `day-page.spec.ts`, "Program order on real data" (one athlete on two programs, so every
  workout shows its program): `workoutHeadings` becomes the regions inside the `DAY_COPY.heading`
  region, `toHaveCount(moved.length)`, then `nth(i)` `toHaveAccessibleName(moved[i].workout)`; and
  each region's `h3` `toHaveAccessibleName` with a RegExp built by `escapeRegExp` that ends in the program name, ", " and the workout name, after an optional "label, " prefix (Q2 in Chromium; the copied workout's label, if any, is not known
  to the spec, hence the optional prefix). Playwright 1.65.1's `toHaveAccessibleName` takes a
  string or a RegExp and no `exact`.
- **Runs:** unit tests locally (`pnpm --filter web test` with the six file names); the e2e and a11y specs on CI (DX-18), or `pnpm e2e:local`
  with the heavy-run slot.

## Docs

- **`day-page.md`**, after #845's edits are on `main`: a new invariant 27, "A workout is a band,
  and its heading carries its time and program": the band class and its gutter coupling (A7), the
  heading's `aria-label` (label, program, name) vs the region's `aria-labelledby` (A1) and why (the
  Chromium probe), the folded heading untouched (A2), the slot's own line below 640px and why
  (Q4, the failed-save wrap), the "N not saved" chip, the ratios' home (T1). Invariant 24 gains
  "folded, it is one line in its band" on #845's text. A "Recorded differences from the prototype
  (v12)" entry: v12 has no band, and its slot line sat outside the heading.
- **`design.md`** → Tokens: a `band` row ("a workout's surface on the day page; text on it is
  `foreground` or `muted-foreground`; `destructive` sits on a `background` chip") and its rule: the
  fill is decoration, the full-width hairlines and the header carry the edge, cards on it are
  `background`, ratios pinned in `band-tokens.test.ts`. One line on hierarchy: a workout's `h3`
  (`text-xl font-semibold`) now looks larger than Bodyweight's and Life's `h2` (`text-lg
font-medium`, `collapsible-section.tsx:91`), as approved.
- **`tech-debt.md`**: the paid entry deleted ("when you pay one down, delete it"); the
  forced-colours focus entry stays.

## Screenshots owed

`ui-screenshot`, 3 widths (390, 820, 1280) × light and dark (`--theme dark`), from the
`/design/program` day preview: `today-two-programs` (two programs: the program in each heading),
`yesterday-half-done` (folded bands), `heavy-a-supersets` (a set table and a superset), and a "1
not saved" state (the preview's `failNext`: the chip, on its own line). Plus a **360px** set in
both themes, and one 360px pair of the seeded day page. Before (today's `main`) and after. The dark
set shows the ✓ and the fields flush with their `bg-background` cards.

## Risks / rollback

- **#845's lines.** Mitigation: § Order.
- **The phone heading is taller** (+38px a labelled workout, +46px an unlabelled one). Accepted by
  the maintainer with Q4.
- **The `h3`'s `aria-label` drifting from what it shows.** Mitigation: built from the same three
  values the top line and name render, in one expression; T4, T6 and T7 assert it.
- **Rollback:** revert the PR. `--band` has no other reader.

## Out of scope

- Bands for Bodyweight and Life: the approved fix is the workouts'.
- Sticky headers and auto-collapse (rejected in the debt entry).
- **No focus indicator under forced colours**, app-wide: `FOCUS_TARGET_CLASS` and the Button's ring
  are box-shadows with `outline-none`, which forced colours drop. The band does not change it.
  Recorded in [tech-debt.md](../tech-debt.md) by this PR.
- Changing `--destructive` or `--muted-foreground` app-wide to fit a darker band.

## Review-response log (adversarial panel)

> Panel cost: a11y + UX (`ux-reviewer`, Lens 2 + Lens 1's interaction checks): 162k · 9m19s;
> correctness (`correctness-reviewer`): 181k · 8m53s.
> Models: high-stakes no · ux-reviewer: opus (frontmatter), correctness-reviewer: opus
> (frontmatter).

### a11y + UX lens (round 1)

| #   | Sev      | Critique (short)                                                                                                | Verdict                                              | Resolution                                                                                                                  |
| --- | -------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| B1  | BLOCKING | The light band (1.04:1) is a third as visible as the approved prototype's `#f1f1f1` (1.13:1); Q1 did not say so | **decided by the maintainer** (Q1 → (a))             | `oklch(0.965 0 0)` (1.107:1); "N not saved" on a `bg-background` chip; T1 pins the chip's reason                            |
| S1  | SHOULD   | At 360px most heading rows wrap; a wrapped slot lands left; the height claim ignored the wrap                   | **decided by the maintainer** (Q4 → yes)             | Below 640px the slot is always its own line (`self-end`); height re-done per case; T6 measures both widths                  |
| S2  | SHOULD   | Chromium names the heading "BEFORE PRACTICE , Morning habits"; "every browser computes the same" is false       | **accepted, other fix**                              | Probed and confirmed; took the correctness lens's fix (`aria-label`, `CollapsedLine`'s precedent) over correcting the claim |
| S3  | SHOULD   | The forced-colours assertion holds without forced colours; the band's edge there is a card's edge               | **accepted**                                         | `forced-colors:border-y-2`; T6 asserts `matchMedia` true, 2px under emulation and 1px without                               |
| S4  | SHOULD   | The program name is skipped by heading navigation and sits above the new header                                 | **decided by the maintainer** (Q2 → inside)          | The program in the `h3`'s top line after the label and in its `aria-label`; T4 and T7                                       |
| S5  | SHOULD   | `bg-card` in dark departs from the prototype and turns the ✓ and fields into darker wells                       | **decided by the maintainer** (Q3 → `bg-background`) | `CARD_CLASS` gains `bg-background`; dark band is the prototype's `#1b1b1b`                                                  |
| N1  | NIT      | `items-end` sits the count ~10px above the name                                                                 | **accepted**                                         | `sm:items-baseline-last` (below 640px the slot is on its own line)                                                          |
| N2  | NIT      | `--sidebar` already has both values                                                                             | **accepted**                                         | § Tokens says why a new token                                                                                               |
| N3  | NIT      | `program-preview-a11y.spec.ts` already covers 360px; nothing renders "N not saved"                              | **accepted**                                         | A11 cites it and names what guards the not-saved pair                                                                       |
| —   | note     | 820px cost is −34, not −32; the `h3` now outranks the `h2`s visually                                            | **accepted**                                         | Width math fixed; design.md line                                                                                            |
| —   | outside  | A failed save wraps the heading row                                                                             | **closed by Q4**                                     | The slot's own line has room for "N not saved" below 640px (§ width math); no entry                                         |
| —   | outside  | No focus indicator under forced colours, app-wide                                                               | **recorded as tech debt**                            | New `docs/tech-debt.md` entry in this PR                                                                                    |

### Correctness lens (round 1)

| #   | Sev    | Critique (short)                                                                                      | Verdict                            | Resolution                                                                                         |
| --- | ------ | ----------------------------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------- |
| C1  | SHOULD | In Chromium the `h3`'s name is not "label, name", and no browser test looks                           | **accepted**                       | `aria-label` from the shown parts; T6 and T7 assert it in Chromium; probe recorded in § DOM        |
| C2  | SHOULD | The height math contradicts itself; a wrapped slot sits left                                          | **decided by the maintainer** (Q4) | Same as S1                                                                                         |
| C3  | SHOULD | T6's forced-colours and 820px checks pass on the regressions they name; extend the existing journey   | **accepted**                       | `matchMedia` + 2px/1px; 820px x equals the Workouts region's x; folded into the 360px fold journey |
| C4  | SHOULD | § Order lists fewer #845 files than #845 changes                                                      | **accepted**                       | All files listed; hunks shown disjoint; invariant 24 is the one shared sentence                    |
| C5  | NIT    | `toHaveAccessibleName(name, { exact })` does not typecheck in 1.65.1                                  | **accepted**                       | T7 uses `toHaveAccessibleName(name)` per `nth(i)` and `toHaveCount`                                |
| C6  | NIT    | The gutter regex can compare `undefined === undefined`; precision 2 lets 1.1049 pass for 1.10         | **accepted**                       | Non-null asserts first; pins at 3 decimals                                                         |
| C7  | NIT    | "No token has both values" is false (`--sidebar`); 0.985 is not "the darkest"                         | **accepted**                       | § Tokens reworded; the light value is now Q1's 0.965                                               |
| C8  | NIT    | `WORKOUT_BAND_CLASS` is not a row part                                                                | **accepted**                       | Moved to `lib/constants.ts` beside `PAGE_COLUMN_BOX_CLASS`                                         |
| —   | note   | Dark ✓ and fields become wells; `items-end` not level; Q1 faintness; program name outside the heading | **decided by the maintainer**      | Q3, N1, Q1, Q2                                                                                     |

No re-review round: the BLOCKING finding was answered by the maintainer's Q1 decision, not by a
reshaping of the plan, and the accepted SHOULDs are local (a class, an attribute, a test
assertion). The plan is approved; the code waits for #845.
