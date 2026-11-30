# Tech debt — the day page's workouts get a stronger header and a band

> Debt row: [tech-debt.md](../tech-debt.md) → "The day page's workouts run together on a fast
> scroll — approved fix: a stronger header and a band" (added 2026-11-30, maintainer; recorded by
> draft PR #848, not merged when this plan was written). Branch: `fix/td-day-section-bands`. No
> `plan.md` row: a tech-debt payoff (`git grep -in "run together\|band" -- docs/plan.md
docs/roadmap.md` finds no row that owns the day page's section separation).

## Where this sits

- **Pillar:** Logging & Measurement (the day page, [day-page.md](../features/day-page.md)).
- **Milestone:** Beta 1 (the GitHub milestone). The maintainer put it first in the tech-debt queue
  (2026-11-30).
- **This PR:** the plan first, panelled by an a11y + UX lens and a correctness lens; the
  implementation follows **in this same PR**, after #845 merges and Q1–Q3 are answered (§ Order).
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
This plan builds that: **the label inside the heading, outranking the superset label, and each
workout a full-bleed band built from theme tokens.**

## Order (🔴 #845 first, then Q1–Q3)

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

Q1–Q3 (§ Open questions) change token values and one class; the code waits for the answers. #848
is docs only; if it is still open when the code lands, the entry's deletion waits for it.

## Acceptance

The debt entry's approved fix, in substance:

- the time label inside the `h3` as a block span before the name, `text-sm font-semibold`,
  uppercase, `foreground`; it outranks "SUPERSET A", which stays muted; `id={headingId}` stays on
  the name span; the name becomes `text-xl`;
- each workout a full-bleed band, `-mx-4 px-4 py-4`, a band surface, 1px top and bottom `--border`,
  item cards on `bg-card` inside it (Q3); `sm:mx-0 sm:rounded-2xl` from 640px;
- theme tokens only, in both themes; in dark the band is a step lighter than the page and the cards
  keep their border;
- the label, the count and the description ≥4.5:1 on the band in both themes, in the design-token
  contrast tests; `forced-colors:` keeps the band's border; the focus ring ≥3:1 against the band;
- unchanged: the fold rule (invariant 24); no sticky headers, no auto-collapse.

**Done when** (each one can fail; the test that fails it is named):

| #   | Criterion                                                                                                                                                                                         | Fails in                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A1  | An open workout's `h3` is named exactly "label, name" ("Before practice, Morning habits"), or the bare name with no label, in jsdom **and in Chromium**; its region is still named the bare name. | T4 (jsdom), T6 (Chromium)                                   |
| A2  | A folded workout's `h3` holds only the line, named "name, label, count" as today; the open heading's label and `aria-label` never reach it.                                                       | T5                                                          |
| A3  | Focus after Collapse is the line; after a tap on the line, Collapse; when either goes by itself, the element whose id is the region's `aria-labelledby`, whose text is the bare name.             | T5                                                          |
| A4  | `--band` is declared opaque in `:root` and `.dark` and mapped to `bg-band`; light is darker than the page and dark lighter, at the pinned step (3 decimals).                                      | T1                                                          |
| A5  | On the band, both themes: `foreground`, `muted-foreground`, `destructive` ≥4.5:1 (or, under Q1 (a), `destructive` on its chip's `background`); `ring` ≥3:1; `foreground` (offset outline) ≥3:1.   | T1, T2, T3                                                  |
| A6  | The band class bleeds by exactly the page gutter (non-null `-mx-N` and `px-N` equal `PAGE_COLUMN_BOX_CLASS`'s non-null `px-N`), stops at `sm:`, and names no hard-coded colour.                   | T1                                                          |
| A7  | At 360px the band spans the viewport (x 0, width 360), no sideways scroll; at 820px its x equals the "Workouts" region's x, it is rounded and bordered on four sides.                             | T6                                                          |
| A8  | With `(forced-colors: active)` confirmed by `matchMedia`, the band's top and bottom borders are 2px and solid; without, 1px.                                                                      | T6                                                          |
| A9  | Item cards paint the card surface chosen in Q3, and a logged card paints `bg-done-surface` instead.                                                                                               | T4                                                          |
| A10 | axe finds no contrast violation on Today (light and dark) and on every preview state at 360px (light). ⚠️ No e2e renders "N not saved"; its pair on the band is guarded by T1 alone.              | existing `a11y.spec.ts`, `program-preview-a11y.spec.ts`     |
| A11 | At 360px a heading row whose count and Collapse wrap keeps them at the right edge.                                                                                                                | screenshot review (no test: a class, `ml-auto`, read in T4) |

## The DOM change and its accessible-name effect

**Open**, after the change (the heading row stays the `h3`'s parent, as `workout-count.test.tsx:31`
reads it):

```tsx
<section aria-labelledby={headingId} className={cn(WORKOUT_BAND_CLASS, 'flex flex-col gap-3')}>
  {/* A two-program day's program (Q2 may move it into the heading): the label moved there. */}
  {!folded && programName ? (
    <p
      className={cn(
        'text-muted-foreground text-right text-xs font-medium tracking-wide',
        NAME_WRAP_CLASS,
      )}
    >
      {programName}
    </p>
  ) : null}
  {folded ? (
    <h3 className="text-lg font-semibold">{/* CollapsedLine, unchanged */}</h3>
  ) : (
    <div className="flex flex-wrap items-baseline-last justify-between gap-x-3">
      <h3
        // Named from the parts it shows, as CollapsedLine is: from content, Chromium reads the
        // uppercase transform and pads the block spans ("BEFORE PRACTICE , Morning habits").
        aria-label={[workout.label, workout.name].filter(Boolean).join(', ')}
        className={cn('flex flex-col items-start font-semibold', NAME_WRAP_CLASS)}
      >
        {workout.label ? (
          <span className="text-foreground text-sm tracking-wide uppercase">{workout.label}</span>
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
      {/* ml-auto: wrapped onto its own line, the slot stays at the right, as it is unwrapped. */}
      <div className={cn('ml-auto flex items-center gap-x-1', slot && 'min-h-11')}>
        {/* the count <p> and Collapse, exactly as #845 leaves them */}
      </div>
    </div>
  )}
  {/* the body, unchanged */}
</section>
```

- **The heading's name is "Before practice, Morning habits"**, by `aria-label` built from the same
  strings it shows, in the order it shows them (the visible text is in the name). Probed in
  Chromium (pinned Playwright 1.65.1, CDP `Accessibility.getFullAXTree`) on 2026-11-30: from
  content, the planned spans with an `sr-only` ", " are named **"BEFORE PRACTICE , Morning
  habits"** (the transform exposed, the block spans padded); with the `aria-label`, "Before
  practice, Morning habits" in Chromium, Playwright and jsdom alike. `collapsed-line.tsx:46-48`
  records the same trap and the same answer. A heading list (VoiceOver rotor, NVDA `H`) now carries
  the time. `workout.label` is guarded on truthiness, as today (`:92`): an empty label
  (`packages/shared/src/program/fixtures/index.ts:122`) gives the bare name.
- **The region's name is unchanged**: `aria-labelledby={headingId}` points at the name span, which
  keeps its `id`, and `aria-labelledby` reads the span, not the `h3`'s `aria-label`. So
  `e2e/steps.ts:271-275` (`programRowCard`), `day-page.spec.ts:92` and `:527`,
  `day-test-utils.tsx:140` (`workout(name)`) and the screenshot script's `closest('section')` are
  untouched.
- **The folded heading is unchanged**: the label span and the `aria-label` live only in the open
  branch; the folded `h3` holds the `CollapsedLine` button alone, named "name, label, count"
  (`collapsed-line.tsx:51`).
- **`items-start`** makes the name span a flex item as wide as its text, so the focus ring
  (`FOCUS_TARGET_CLASS`, `ring-3`) is one rectangle around the name, inside the band's 16px padding.
- **`items-baseline-last`** (was `items-baseline`; Tailwind 4.3.5 has it): the `h3` is two lines,
  and its first baseline is the label's. Aligning last baselines puts the count on the name's line;
  `items-end` would sit it about 10px high (the 44px slot is centred). Checked on the 390px and
  820px screenshots, where the row does not wrap.
- **`ml-auto`** on the slot: at 360px most heading rows wrap (§ width math), and a lone wrapped
  item under `justify-between` sits at the left, so Collapse would be right on one workout and left
  on the next. Its place is fixed per workout for the visit, so invariant 24 holds either way.
- **The program name** (a two-program day, `day-screen.tsx:178-179`): the approved fix does not
  place it. Default: unchanged, a muted line above the heading row. Q2.
- `text-sm` label at `font-semibold` (from the `h3`) in `text-foreground`, vs "SUPERSET A" at
  `text-xs font-medium text-muted-foreground` (`:177`, unchanged): larger, heavier and full
  contrast.

## Focus targets for fold and unfold

`useCollapse` (`use-collapse.ts`) is untouched; its three targets keep their elements:

| Event                                                                 | Target                   | Element after this PR                                                                       |
| --------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------- |
| A tap on the folded line                                              | Collapse (`collapseRef`) | unchanged (`CollapseButton`)                                                                |
| A tap on Collapse                                                     | the line (`lineRef`)     | unchanged (`CollapsedLine`)                                                                 |
| Either control leaves by itself, or Collapse turns held while focused | the name (`nameRef`)     | the name span, still `tabIndex={-1}`, still `id={headingId}`, now `text-xl` inside the band |

The body stays `hidden={folded}`, never unmounted; the 44px slot (`min-h-11`) is unchanged; whether
a heading row wraps depends on its text and the viewport, not on state, so it cannot change during
a visit. All three targets focus on the band: `ring` and the folded line's `outline-foreground`
(offset 2px onto the band) are measured on it (A5). Tap targets do not change (Collapse 44px, the
folded line `min-h-12`).

## Tokens: values and ratios

A **new semantic token**, `--band`. `--sidebar` happens to equal the light default
(`oklch(0.985 0 0)`, `globals.css:112`) and is unused, but it is shadcn's, regenerated with the
sidebar, and means something else; the dark value below differs from it anyway.

| Theme | `--band`                                     | Why                                                                                                                         |
| ----- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| light | **Q1**; default `oklch(0.985 0 0)` `#fafafa` | every text pair passes with no design change; 0.06 of margin on `destructive` (the limit is about 0.982)                    |
| dark  | `oklch(0.22 0 0)` `#1b1b1b`                  | the approved prototype's dark band exactly, on the same page (`#0a0a0a` = `oklch(0.145 0 0)`); a step lighter than the page |

The approved prototype's light band is `#f1f1f1` (`oklch(0.958 0 0)`, 1.13:1 vs the page), with a
darker muted grey (`#6b6b6b`) than the app's. With the app's tokens that value fails the approved
contrast rule, so the light value is Q1. Ratios, **computed with the repo's helper** (`ratioOf`,
`app/design/tokens/contrast.ts`, composited over the theme's `--background`):

| Pair on the band             | Used by                                                        | `0.958` (prototype) | `0.965`    | `0.985` (default) | dark `0.22` | Bar |
| ---------------------------- | -------------------------------------------------------------- | ------------------- | ---------- | ----------------- | ----------- | --- |
| `foreground`                 | the label, the name; the folded line's offset outline          | 17.52               | 17.88      | 18.96             | 16.58       | 4.5 |
| `muted-foreground`           | the count, the description, the program name, SUPERSET A, rest | **4.48** ✗          | 4.57       | 4.85              | 6.68        | 4.5 |
| `destructive`                | "1 not saved" in the heading row                               | **4.22** ✗          | **4.31** ✗ | 4.56              | 5.99        | 4.5 |
| `ring`                       | the name span's and Collapse's focus ring                      | 4.19                | 4.28       | 4.53              | 6.68        | 3   |
| band vs page, decoration     | the band's fill                                                | 1.13                | 1.11       | 1.04              | 1.14        | —   |
| `border` vs band, decoration | the hairlines                                                  | 1.11                | 1.14       | 1.21              | 1.34        | —   |

`destructive` on a `background` chip (Q1 (a)): 4.76 light, 6.84 dark.

- **The fill is decoration**, like `done-surface` (docs/design.md). What separates workouts is the
  full-width hairline above and below, the 16px strip of page between bands (`DayScreen`'s `gap-4`,
  unchanged), the stronger header and, at a visible step, the fill. At the default 1.04:1 the light
  fill is close to invisible on a phone in daylight, and the hairline is the same `--border` every
  card has: the separation then rests on the header and the full-width rule. Hence Q1.
- **Cards in dark (Q3).** `bg-card` in dark is `oklch(0.205 0 0)`, 1.03:1 under the band: the cards
  read by their border only. The un-ticked ✓ (`row-parts.tsx:198`), `INPUT_CLASS` and
  `CHANGED_FIELD_CLASS` paint `bg-background`, flush with today's transparent card, and would become
  darker squares on every row. The prototype's dark cards are the page colour (`card: '#0a0a0a'`).
  `bg-background` reproduces that (1.14:1 under the band), is identical to `bg-card` in light, and
  puts every card's text on the ground it has today. Q3, because the entry says `bg-card`.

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
- **From 640px** (`sm:mx-0`) the band sits inside the gutter; at 820px, 640px of content, a 640px
  band and 606px cards (−34px: `px-4` and the side borders), where Previous has 300px to spare.
- **The heading row wraps at 360px**, measured in Chromium with Geist (UX lens, 2026-11-30): the
  slot is the count's `10ch` (93px) + 4 + Collapse (79px) = 176px, leaving the `h3` 328 − 176 − 12
  (`gap-x-3`) = **140px**. "Morning habits" at `text-xl` is 143px (at today's `text-lg`, 129px:
  it fits), "LATER, AFTER A MEAL" 155px, "BEFORE PRACTICE" 132px, "Nightly splits" 126px. So at
  360px most open workouts show the count and Collapse on their own line, at the right (`ml-auto`).
  At 390px the `h3` has 170px and these fit.
- **Height above the body, per open workout:** today 88px (`pt-4` 16 + label line 16 + `gap-3` 12
  - the 44px slot). After, unwrapped: 1 + 16 + 48 (`h3`: 20 + 28) = 65px, plus 17 below; wrapped
    (the 360px case): 1 + 16 + 48 + 44 = 109px, plus 17 below, **about +38px a workout at 360px**. A
    folded workout grows from 64 to 82px. That is the price of the separation the maintainer chose;
    Q4 offers a variant.

## File-by-file

| Path                                                    | Change | What & why                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/globals.css`                              | EDIT   | `--band` in `:root` (Q1) and `.dark` (`oklch(0.22 0 0)`), each commented with its binding pair; `--color-band: var(--band)` in `@theme inline`.                                                                                                                                             |
| `apps/web/lib/constants.ts`                             | EDIT   | NEW `WORKOUT_BAND_CLASS = 'bg-band -mx-4 border-y px-4 py-4 sm:mx-0 sm:rounded-2xl sm:border forced-colors:border-y-2'`, beside `PAGE_COLUMN_BOX_CLASS`, whose gutter it bleeds through (the coupling is why it lives there, not in `row-parts.tsx`, whose docblock is a row's parts).      |
| `apps/web/components/day/row-parts.tsx`                 | EDIT   | `CARD_CLASS` gains the card surface: `bg-card`, or `bg-background` under Q3.                                                                                                                                                                                                                |
| `apps/web/components/day/workout-card.tsx`              | EDIT   | The DOM above: the band class on the `<section>` (replacing `border-t pt-4`), the label and `aria-label` on the `h3`, the slot line down to the program name, `items-baseline-last`, `ml-auto`, `text-xl`; under Q1 (a), the "N not saved" chip. Docblock: the band and the heading's name. |
| `apps/web/components/day/day-screen.tsx`                | none   | Its `gap-4` is the strip of page between bands. Listed because the debt entry names it.                                                                                                                                                                                                     |
| `apps/web/app/band-tokens.test.ts`                      | NEW    | T1.                                                                                                                                                                                                                                                                                         |
| `apps/web/app/design/tokens/token-sets.test.ts`         | EDIT   | T2: `'band'` in "the live palette's muted text" `GROUNDS` (`:287`).                                                                                                                                                                                                                         |
| `apps/web/app/focus-ring.test.ts`                       | EDIT   | T3: `'band'` in `GROUNDS` (`:27`).                                                                                                                                                                                                                                                          |
| `apps/web/components/day/day-screen.test.tsx`           | EDIT   | T4 (rewrites `:63-73`).                                                                                                                                                                                                                                                                     |
| `apps/web/components/day/collapse.test.tsx`             | EDIT   | T5.                                                                                                                                                                                                                                                                                         |
| `apps/web/e2e/day-page.spec.ts`                         | EDIT   | T6 inside the existing 360px fold journey (`:496-566`), and `workoutHeadings` (`:369-372`, asserted at `:467`) moves to the regions' names (T7).                                                                                                                                            |
| `docs/features/day-page.md`                             | EDIT   | § Docs.                                                                                                                                                                                                                                                                                     |
| `docs/design.md`                                        | EDIT   | § Docs.                                                                                                                                                                                                                                                                                     |
| `docs/tech-debt.md`                                     | EDIT   | Delete the entry, once #848 has put it on `main`.                                                                                                                                                                                                                                           |
| `docs/changelog/2026-11-30-fix-td-day-section-bands.md` | NEW    | Written for the plan now; rewritten for the change when the code lands.                                                                                                                                                                                                                     |

`twMerge` (pinned `tailwind-merge` 3.7.0, probed by both lenses) resolves the card surface against
`bg-done-surface`: `twMerge('rounded-xl border p-3 bg-card bg-done-surface')` keeps
`bg-done-surface` only, and `cn(WORKOUT_BAND_CLASS, 'flex flex-col gap-3')` keeps every class. So
the three card sites (`item-card.tsx:58`, `:117`, `set-table.tsx:127`) need no edit, and no other
module uses `CARD_CLASS`; `LOGGED_ROW_CLASS`'s `has-[form]` cases are not inside a card.

## Test plan

- **T1 `app/band-tokens.test.ts`** (NEW, the `done-tokens.test.ts` pattern: `globals.css` read and
  comment-stripped, `blockOf`, `ratioOf` over the theme's `background`):
  - `@theme inline` maps `color-band` to `var(--band)`;
  - `:root` and `.dark` both declare `band`, parsing with alpha 1;
  - per theme, `foreground`, `muted-foreground` and `destructive` ≥ `AA_NORMAL` on `band` (under
    Q1 (a): `destructive` on `background`, the chip, and the chip class asserted on the not-saved
    span in T4);
  - the step: light `luminance(band) < luminance(background)`, dark `>`, and `ratio(band,
background)` pinned with `toBeCloseTo(x, 3)` at the chosen values (1.044 for the default, 1.143
    dark), so a drift to `--card`'s 1.105 fails;
  - `WORKOUT_BAND_CLASS`: `expect(match).not.toBeNull()` for its `-mx-(\d+)`, its `px-(\d+)` and
    `PAGE_COLUMN_BOX_CLASS`'s `px-(\d+)` before comparing the three; it contains `bg-band`,
    `border-y`, `sm:mx-0`, `sm:border`, `forced-colors:border-y-2`; it matches no
    `/(?:bg|border)-(?:\[|(?:gray|neutral|zinc|slate|stone|white|black)\b)/`.
- **T2** `token-sets.test.ts`: `band` in the muted-text grounds.
- **T3** `focus-ring.test.ts`: `band` in the ring grounds.
- **T4** `day-screen.test.tsx`, every `DAY_PLAN_FIXTURES` entry, after `openFolded()`: the open
  `h3`s' accessible names equal `[w.label, w.name].filter(Boolean).join(', ')`, in order; each
  `getByRole('region', { name: w.name })` exists and its `aria-labelledby` element's text is
  exactly `w.name`; an unlogged item card has the Q3 surface class and a logged one has
  `bg-done-surface` and not it; the heading row's slot has `ml-auto`.
- **T5** `collapse.test.tsx`: a folded workout's `h3` has no `aria-label` and its accessible name is
  `lineName(plan, w)`; where focus lands on the name, `document.activeElement.id` equals the
  region's `aria-labelledby` and its `textContent` is the bare name. Existing line ↔ Collapse
  coverage stays.
- **T6** `day-page.spec.ts`, inside "A finished workout on real data" (360px, `:496-566`, its
  `daily` region located with `exact: true`), not a new `test()` (DoD: extend a flow):
  - open: the region's `h3` `toHaveAccessibleName([daily.label, daily.name].filter(Boolean).join(', '))`
    (A1 in Chromium);
  - the region's `boundingBox()` x is 0 and width 360; `expectNoHorizontalOverflow`;
  - `emulateMedia({ forcedColors: 'active' })` (typed in the pinned `playwright-core` 1.65.1,
    `types.d.ts:2809`), then `matchMedia('(forced-colors: active)').matches` is `true`, and the
    band's top and bottom borders are `2px solid`; `emulateMedia({ forcedColors: 'none' })`, then
    `1px`. (Chromium keeps style and width under forced colours and repaints every border
    CanvasText, so only the width change proves the forced-colours rule is applied.)
  - at `TABLET_VIEWPORT` (820, `setViewportSize`): the region's x equals the `DAY_COPY.heading`
    region's x, `border-top-left-radius` is not `0px`, `border-left-width` is `1px`.
- **T7** `workoutHeadings` → the regions inside the `DAY_COPY.heading` region: `toHaveCount(n)`,
  then `nth(i)` `toHaveAccessibleName(name)` (Playwright 1.65.1 takes no `exact`; a string is a
  full match).
- **Runs:** unit tests locally (`pnpm --filter web test -- band-tokens focus-ring token-sets
day-screen collapse workout-count`); the e2e and a11y specs on CI (DX-18), or `pnpm e2e:local`
  with the heavy-run slot.

## Docs

- **`day-page.md`**, after #845's edits are on `main`: a new invariant 27, "A workout is a band,
  and its heading carries its time": the band class and its gutter coupling (A6), the heading's
  `aria-label` vs the region's `aria-labelledby` (A1) and why (the Chromium probe), the folded
  heading untouched (A2), `ml-auto`, the program line, the ratios' home (T1). Invariant 24 gains
  "folded, it is one line in its band" on #845's text. A "Recorded differences from the prototype
  (v12)" entry: v12 has no band, and its slot line sat outside the heading.
- **`design.md`** → Tokens: a `band` row ("a workout's surface on the day page; text on it is
  `foreground`, `muted-foreground` or `destructive`") and its rule: the fill is decoration, the
  full-width hairlines and the header carry the edge, ratios pinned in `band-tokens.test.ts`. One
  line on hierarchy: a workout's `h3` (`text-xl font-semibold`) now looks larger than Bodyweight's
  and Life's `h2` (`text-lg font-medium`, `collapsible-section.tsx:91`), as approved.
- **`tech-debt.md`**: the entry deleted ("when you pay one down, delete it").

## Screenshots owed

`ui-screenshot`, 3 widths (390, 820, 1280) × light and dark (`--theme dark`), from the
`/design/program` day preview: `today-two-programs` (two workouts, the program line),
`yesterday-half-done` (folded bands), `heavy-a-supersets` (a set table and a superset), and a "1
not saved" state (the preview's `failNext`). Plus a **360px** set (the wrapped heading row, Collapse
at the right) in both themes, and one 360px pair of the seeded day page. Before (today's `main`)
and after. The dark set shows the ✓ and the fields on the Q3 card surface.

## Risks / rollback

- **#845's lines.** Mitigation: § Order.
- **A faint light band at the default.** Mitigation: Q1 before code; the 390px light screenshot.
- **The 360px heading row is taller** (about +38px a workout). Accepted with the design; Q4.
- **The `h3`'s `aria-label` drifting from what it shows.** Mitigation: built from the same two
  strings in one expression; T4 and T6 assert it.
- **Rollback:** revert the PR. `--band` has no other reader.

## Out of scope

- Bands for Bodyweight and Life: the approved fix is the workouts'.
- Sticky headers and auto-collapse (rejected in the debt entry).
- **No focus indicator under forced colours**, app-wide: `FOCUS_TARGET_CLASS` and the Button's ring
  are box-shadows with `outline-none`, which forced colours drop. The band does not change it; a
  tech-debt entry is proposed in the PR.
- **A failed save can wrap the heading row** (found by the UX lens): "· 1 not saved" makes the count
  wider than its reserved `10ch` (#839, #845), so at 390px a failure wraps the row and moves the
  rows about 44px. Pre-existing; Q4's variant removes it.
- Changing `--destructive` or `--muted-foreground` app-wide to fit a darker band.

## Open questions (for the maintainer; the code waits for Q1–Q3)

- **Q1: the light band.** The approved prototype's `#f1f1f1` (1.13:1) fails the approved contrast
  rule with the app's tokens (muted 4.48, destructive 4.22). Options:
  - **(a) recommended by the UX lens:** `oklch(0.965 0 0)` `#f3f3f3` (1.11:1; muted 4.57, ring
    4.28), with "N not saved" on a `bg-background rounded px-1` chip (4.76 light, 6.84 dark): a
    small visual change to the failure text.
  - **(b) the default:** `oklch(0.985 0 0)` `#fafafa` (1.04:1): no design change, and the fill is
    close to invisible in light; the separation is the full-width hairline and the header.
- **Q2: the program name on a two-program day.** Default: unchanged, a muted line above the heading
  row, outside the heading, so heading navigation skips it and the band no longer opens with the
  header on those days. UX lens recommendation: inside the `h3`'s top line after the label, muted
  and `normal-case`, so the heading reads "Before practice, Kids S&C, Morning habits".
- **Q3: the card surface.** The entry says `bg-card`; the approved prototype's dark cards are the
  page colour. Recommended: `bg-background` (same in light; in dark the ✓ and the fields stay flush
  with the card, as today). One line to confirm.
- **Q4 (optional): below 640px, always put the count and Collapse on their own line.** Every
  workout then places them the same way, and a failed save can never wrap the row. Costs the 44px
  line on the few workouts whose heading fits beside it at 360px, and on every workout at 390px.

## Review-response log (adversarial panel)

> Panel cost: a11y + UX (`ux-reviewer`, Lens 2 + Lens 1's interaction checks): 162k · 9m19s;
> correctness (`correctness-reviewer`): 181k · 8m53s.
> Models: high-stakes no · ux-reviewer: opus (frontmatter), correctness-reviewer: opus
> (frontmatter).

### a11y + UX lens (round 1)

| #   | Sev      | Critique (short)                                                                                                | Verdict                    | Resolution                                                                                                                  |
| --- | -------- | --------------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| B1  | BLOCKING | The light band (1.04:1) is a third as visible as the approved prototype's `#f1f1f1` (1.13:1); Q1 did not say so | **accepted → maintainer**  | Q1 restated with the prototype's value and why it fails; options (a) and (b) with ratios; the code waits for the answer     |
| S1  | SHOULD   | At 360px most heading rows wrap; a wrapped slot lands left; the height claim ignored the wrap                   | **accepted**               | `ml-auto` on the slot; measured widths; height re-done (+38px at 360px); A11; Q4 for the own-line variant                   |
| S2  | SHOULD   | Chromium names the heading "BEFORE PRACTICE , Morning habits"; "every browser computes the same" is false       | **accepted, other fix**    | Probed and confirmed; took the correctness lens's fix (`aria-label`, `CollapsedLine`'s precedent) over correcting the claim |
| S3  | SHOULD   | The forced-colours assertion holds without forced colours; the band's edge there is a card's edge               | **accepted**               | `forced-colors:border-y-2`; T6 asserts `matchMedia` true, 2px under emulation and 1px without                               |
| S4  | SHOULD   | The program name is skipped by heading navigation and sits above the new header                                 | **accepted → maintainer**  | Q2 with the lens's recommendation; default unchanged                                                                        |
| S5  | SHOULD   | `bg-card` in dark departs from the prototype and turns the ✓ and fields into darker wells                       | **accepted → maintainer**  | Q3 (`bg-background` recommended); dark band moved to the prototype's `#1b1b1b`; dark screenshots name the ✓ and fields      |
| N1  | NIT      | `items-end` sits the count ~10px above the name                                                                 | **accepted**               | `items-baseline-last`, checked on 390/820 screenshots                                                                       |
| N2  | NIT      | `--sidebar` already has both values                                                                             | **accepted**               | § Tokens says why a new token; the dark value now differs                                                                   |
| N3  | NIT      | `program-preview-a11y.spec.ts` already covers 360px; nothing renders "N not saved"                              | **accepted**               | A10 cites it and says T1 alone guards the not-saved pair                                                                    |
| —   | note     | 820px cost is −34, not −32; the `h3` now outranks the `h2`s visually                                            | **accepted**               | Width math fixed; design.md line                                                                                            |
| —   | outside  | A failed save wraps the heading row; no focus indicator under forced colours                                    | **out of scope, recorded** | § Out of scope; the first is covered by Q4, the second proposed as a tech-debt entry                                        |

### Correctness lens (round 1)

| #   | Sev    | Critique (short)                                                                                      | Verdict      | Resolution                                                                                         |
| --- | ------ | ----------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------- |
| C1  | SHOULD | In Chromium the `h3`'s name is not "label, name", and no browser test looks                           | **accepted** | `aria-label` from the shown parts; T6 asserts the name in Chromium; probe recorded in § DOM        |
| C2  | SHOULD | The height math contradicts itself; a wrapped slot sits left                                          | **accepted** | Same as S1                                                                                         |
| C3  | SHOULD | T6's forced-colours and 820px checks pass on the regressions they name; extend the existing journey   | **accepted** | `matchMedia` + 2px/1px; 820px x equals the Workouts region's x; folded into the 360px fold journey |
| C4  | SHOULD | § Order lists fewer #845 files than #845 changes                                                      | **accepted** | All files listed; hunks shown disjoint; invariant 24 is the one shared sentence                    |
| C5  | NIT    | `toHaveAccessibleName(name, { exact })` does not typecheck in 1.65.1                                  | **accepted** | T7 uses `toHaveAccessibleName(name)` per `nth(i)` and `toHaveCount`                                |
| C6  | NIT    | The gutter regex can compare `undefined === undefined`; precision 2 lets 1.1049 pass for 1.10         | **accepted** | Non-null asserts first; pins at 3 decimals                                                         |
| C7  | NIT    | "No token has both values" is false (`--sidebar`); 0.985 is not "the darkest"                         | **accepted** | § Tokens reworded: 0.06 of margin, limit ~0.982                                                    |
| C8  | NIT    | `WORKOUT_BAND_CLASS` is not a row part                                                                | **accepted** | Moved to `lib/constants.ts` beside `PAGE_COLUMN_BOX_CLASS`                                         |
| —   | note   | Dark ✓ and fields become wells; `items-end` not level; Q1 faintness; program name outside the heading | **accepted** | Q3, N1, Q1, Q2                                                                                     |

No re-review round: no BLOCKING finding reshaped the plan's structure. B1 became a question for the
maintainer rather than a plan change, and the accepted SHOULDs are local (a class, an attribute, a
test assertion).
