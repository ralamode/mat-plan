# BETA1-G1 L14 — a "Today" control on the day nav

> Backlog: [plan.md](../plan.md#beta1-g1) row `BETA1-G1`; criterion **L14** of the
> [G1 spec](../specs/beta-1-g1-first-invited-family.md). Branch: `feat/beta1-g1-l14-today-control`.
> Lane L, second seat ([milestone](../milestones/beta-1.md#lanes-for-beta-1-vertical-slicing)):
> the day-nav files, which no feature guide owns.

_Roadmap alignment (2026-12-01): advances `BETA1-G1` (G1a, lane L's first PR on its second seat);
reads no contract shape, so it starts before Gate A; gates nothing. Checked against the private
roadmap; nothing to add here. `docs/roadmap.md` moves nothing: lane L's bar is the milestone's._

## Goal

Off today, getting back takes a run of › presses, or a week-strip tap that only works when today is
in the viewed week. L14 adds one "Today" control, shown only while another day is shown, on a row of
its own so the arrows never move. It is the accepted prototype's round-5 control
(`docs/prototypes/beta-1/index.html:7417-7427`, `.todayrow` / `.todaylink` at `:762-786`), built on
the day nav as it is after #855.

## Acceptance

- **L14** **While** a day other than today is shown, a "Today" control **shall** sit on its own row,
  and the day arrows **shall** keep their positions.

Done when:

1. On any day but today (a past day, or a look-ahead future day), the day nav shows a link reading
   **Today**, on its own row below the week strip, right-aligned. On today it is not rendered.
2. Its accessible name is **"Back to today, {long date}"** (`formatDayLong(today)`, the arrows'
   format), which contains the visible word (WCAG 2.5.3).
3. It goes to `href(today)`, the URL the strip and arrows use for today (no `?d=`).
4. The ‹ and › arrows have the same box on today and off today, and the date line the same x and
   width, at 360 and 1280px. (Not its height: today's long date wraps on some dates,
   `day-nav.tsx:14-17`.)
5. It is ≥ `MIN_TAP_TARGET_PX` in both directions, takes the arrows' focus treatment
   (`TICK_FOCUS_CLASS`), and its own row does not overflow at 360px with 200% text.
6. **After a press**, focus moves to **today's cell in the week strip** (the cell with
   `aria-current="true"`, found inside the island's root), under the bound arrow's claim rules
   (`day-nav-live.tsx:31-56`). In that case the island's polite day line is **not** said: the
   focused cell already names the day and "today".

## File-by-file changes

| Path                                                       | Change | What & why                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/p/[profileId]/day-arrow.ts`                  | EDIT   | Add `DAY_TODAY_ATTR = 'data-day-today'` (the island reads it, so it lives here; #855's lesson) and `DAY_TODAY_COPY` (see "The copy"). Header reworded: the marker the island reads, and the copy the e2e imports.                                                       |
| `apps/web/app/p/[profileId]/day-nav.tsx`                   | EDIT   | Hoist `NAV_BOX` / `NAV_LINK` class consts out of `DayArrow` (`:215-216`, `:240`), and use them in the new Today row after the `<ul>`, rendered when `day !== today`.                                                                                                    |
| `apps/web/app/p/[profileId]/day-nav-live.tsx`              | EDIT   | `onClick` also records a press on `a[data-day-today]` (same ignored-click rules, `:93-102`). On the turn, a Today press focuses `root.current.querySelector('ul [aria-current="true"]')` and skips the polite line. `onFocusIn` is unchanged. Docblock point 2 says so. |
| `apps/web/app/p/[profileId]/day-nav-live.test.tsx`         | EDIT   | The unit cases below.                                                                                                                                                                                                                                                   |
| `apps/web/e2e/day-navigation.spec.ts`                      | EDIT   | The e2e cases below, in the existing day-nav spec ("Day navigation (V1-15)"), whose bound-focus test #855 added. Not a new file.                                                                                                                                        |
| `apps/web/lib/date.ts`                                     | EDIT   | Comment only (`:164-165`): "two 44px arrows inside 328px; Today has its own row". It says the Today control shares the arrows' row, which L14 makes false.                                                                                                              |
| `docs/features/day-page.md`                                | EDIT   | Invariant 25: one clause, "and, after Today, moves focus to today's cell and says nothing more". Board-approved (2026-12-01); lane E is told before the push.                                                                                                           |
| `docs/milestones/beta-1.md`                                | EDIT   | The Gantt bar `Lane L - the day page, two seats (3a)` becomes `active`, nothing else (board rule for a lane's first PR on a bar), unless the board says lane E's first PR flips it.                                                                                     |
| `docs/changelog/<date>-feat-beta1-g1-l14-today-control.md` | NEW    | The fragment.                                                                                                                                                                                                                                                           |
| `docs/plan.md`                                             | EDIT   | One link to this plan from the `BETA1-G1` bullet (prose, not a table).                                                                                                                                                                                                  |

### The control

```tsx
const NAV_BOX = 'flex min-h-11 min-w-11 items-center justify-center rounded-md border';
const NAV_LINK = `${TICK_FOCUS_CLASS} hover:bg-accent border-input ${NAV_BOX}`;
// DayArrow: link `${NAV_LINK} text-lg leading-none`; bound button `${TICK_FOCUS_CLASS} ${NAV_BOX} text-lg leading-none text-muted-foreground`

{
  day !== today ? (
    <div className="flex justify-end">
      <Link
        href={href(today)}
        prefetch={false}
        aria-label={DAY_TODAY_COPY.label(today)}
        {...{ [DAY_TODAY_ATTR]: '' }}
        className={`${NAV_LINK} px-3 text-sm font-semibold`}
      >
        {DAY_TODAY_COPY.text}
      </Link>
    </div>
  ) : null;
}
```

- **One class source for the nav's links** (reuse lens): a later change to the arrow box moves
  Today with it. `font-semibold` and `px-3` are the prototype's (`.todaylink`: 600, `0 12px`).
- **A `<div>`, not the prototype's `<p>`**: it holds a control, not a sentence.
- **Inside the `<nav>`, after the strip**: DOM order is visual order (WCAG 1.3.2 / 2.4.3). Tab order
  is ‹, ›, the reachable days, Today: at most ten stops.
- **`prefetch={false}`** for the arrows' reason (`day-nav.tsx:233-234`).

### The copy

`DAY_TODAY_COPY = { text: 'Today', label: (today: string) => \`Back to today, ${formatDayLong(today)}\` }`in`day-arrow.ts`, the prototype's `day.todayLink`/`day.todayLinkLabel`. The label takes the ISO
day, so every caller gets the arrows' format without repeating `formatDayLong`. Why here and not in
a deck: see the review log (A-S2).

### The width math

- **360px:** the inner width is 328px. The row right-aligns one link: 14px semibold "Today" ≈ 40px
  - 24px padding + 2px border ≈ 66px. Nothing shares the row. The arrows' row is untouched.
- **360px at 200% text** (rem spacing doubles too): inner 360 − 2×32 = 296px; the link ≈ 80 + 48 + 2
  ≈ 130px (`min-w-11` = 88), alone on its row, so the row fits. ⚠️ **The arrows' row above it does
  not**, and has not since #166: two 88px arrows and 32px of gaps leave the date line ~120px, under
  its longest word. That is not L14's; it goes to the board for a tech-debt row (outside the diff).
- **Vertical:** off today the nav is 44 + 8 (`gap-2`) = 52px taller. See Risks.

### The island

`day-nav-live.tsx` records `a[data-day-arrow]` presses and, on the turn, focuses the same-direction
arrow when the pressed link is gone (`:85-122`, `:130-160`). L14 adds a second kind:

- `onClick` matches `a[data-day-arrow], a[data-day-today]`. The record stores what to focus, made at
  press time: the arrow's direction, or "today's cell". The turn effect has one path.
- On the turn, the conditions are unchanged (`!link.isConnected`, within `CLAIM_TTL_MS`,
  `isNowhere(document.activeElement, null)`). For Today the target is
  `root.current?.querySelector('ul [aria-current="true"]')`: scoped to the island, because the nav
  rail (`nav-rail.tsx:146`) and the athlete switcher (`athlete-switcher.tsx:111`) also carry
  `aria-current`, and the rail comes first in the DOM.
- **When Today's focus move happens, the polite line is skipped.** Next's route alert, the focused
  cell's name and the line would be three utterances on every Today tap on an iPhone, the count
  #855's review refused for mid-range turns (`day-nav-live.tsx:43-50`). The prototype says nothing
  on a Today press either. A bound arrow keeps today's behaviour (focus and the line; rare, and
  accepted 2026-11-26).
- **The Today link is gone after its own turn** (it is not rendered on today), so a Safari tap on
  Today moves focus too, as the bound case does, for the bound case's reason: otherwise a keyboard or
  switch user's place falls to `<body>`.
- `onFocusIn` is **not** widened: focus always precedes the press's `click`, so no `focusin` can
  expire a Today claim that does not exist yet (correctness lens).

### Alternatives considered

| Option                                                                               | Why not                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Beside the arrows (the prototype's round 4.1)                                        | The arrows move, which L14 forbids; the prototype's round 5 moved it to its own row (`:7427`).                                                                                                                                                                                                                                                                                                                                                                                                                      |
| The date line becomes the link                                                       | The line is the current state; a link to where you are does nothing (`day-nav.tsx:123-124`).                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Rely on the week strip's today cell                                                  | The strip shows the VIEWED day's week; two weeks back, today is not in it.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Between the arrows and the strip                                                     | One Tab sooner, but it splits the arrows from the strip, and the prototype puts it last.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Reserve the row on today too (no 52px shift)                                         | 52px of empty space on the most common screen, arrival on today, on a phone where the first log row is already below the header, switcher and nav.                                                                                                                                                                                                                                                                                                                                                                  |
| **Focus after the press: the `<h1>`** (the prototype's fall-through, `:13228-13233`) | The prototype's `<h1>` holds the name AND the date (`:9318-9325`); the app's holds only the athlete (`page.tsx:276-278`), so focusing it says the athlete, which is the misannouncement the island exists to fix. It is not focusable (`page.tsx` is not lane L's), and from it the next Tabs walk every athlete pill before reaching anything loggable. From today's cell, one Tab reaches the content. ⚠️ A deviation from L16's "where the accepted prototype puts it"; all three UX lenses back it (log below). |
| Focus the date line (`tabIndex={-1}`)                                                | It names the day, but the next Tab goes to › and back through the strip: the wrong way for someone about to log.                                                                                                                                                                                                                                                                                                                                                                                                    |
| Focus the first log control                                                          | Fastest for a keyboard user, but it leaves the nav with no word that the day changed; and it is one Tab past the cell anyway.                                                                                                                                                                                                                                                                                                                                                                                       |

## Test plan

**Unit (`day-nav-live.test.tsx`, its existing harness).** Only where the logic is new; the four
expiry rules share the arrow's code path and keep their existing tests.

- Off today, the link renders with "Today", the `DAY_TODAY_COPY.label` name and an `href` with no
  `?d=`; a look-ahead future day too; on today it is absent. One locator for all three.
- Keyboard press (focus, click), rerender on today: focus is on today's cell, and after
  `DAY_ANNOUNCE_DELAY_MS` the status region is still empty.
- **A decoy `<nav><a aria-current="page">` rendered before the island**: focus still lands on
  today's cell (kills a document-scoped query).
- Safari tap (click with nothing focused), then the turn: today's cell takes focus.
- A modified click on Today is not recorded (the widened `onClick` match).
- An arrow press into the bound still focuses its arrow AND says the line (existing cases, unchanged).

**e2e (`e2e/day-navigation.spec.ts`)**, extending the test that already goes to Yesterday by
keyboard (`:104-117`), so no new `page.goto`:

- On today (before the ‹ press), the Today link is absent; on Yesterday, the same locator finds it
  (`dayNav(page).getByRole('link', { name: DAY_TODAY_COPY.label(isoDaysAgo(0)), exact: true })`).
- The ‹/› boxes and the date line's x and width on Yesterday equal Today's (`scrollY` asserted 0
  before each measure), at `NARROW_VIEWPORT` and `DESKTOP_VIEWPORT`.
- `expectLinkTargets(dayNav(page), 'off today')` (the suite's link-size check, `a11y-checks.ts:173`).
- Press Today by keyboard: no `d` param, `dayLineText(page, /^Today ·/)` shows, and today's cell
  (`${formatDayLong(isoDaysAgo(0))}, today`, exact, the spec's own `:147-150` locator) is focused.
- At `NARROW_VIEWPORT` with `html { font-size: 200% }`: the Today row's `scrollWidth <= clientWidth`.
- **A touch tap** (`hasTouch`): `tap()` on Today, then today's cell is `activeElement` and does
  not match `:focus-visible` (no 3px ring after a thumb press). ⚠️ Chromium only; WebKit is owed as
  a device check alongside the route-announcer one.

**Red on the parent:** the e2e's "on Yesterday the link is found" fails. Pasted into the PR.

**Run:** unit tests and typecheck locally; e2e in CI; `e2e:local` and screenshots only with a board
slot. Screenshots after review: today, Yesterday with the row, a look-ahead day, three widths; check
at 390 whether the lone "Today" reads as a label (UX lens 1, F5).

## Risks / rollback

- **The page below the nav moves 52px when another day opens, and back on today.** A `?d=` turn
  commits when the force-dynamic render arrives, often over 500ms after the tap on gym-floor LTE, so
  CLS may count it (~0.04 at 390×844), and content can move under a finger mid-reach. Accepted:
  the alternative is 52px of empty space on every arrival on today. Measured once across ‹ in the
  e2e run (`layout-shift` entries), the value in the PR.
- **After midnight, a ✓ makes the row appear mid-workout.** `pinDayBeforeWrite`
  (`components/day/day-screen.tsx:41-63`) pins `?d=<old day>` before a write once the device day
  has passed, so the write's re-render has `day !== today` and the row is inserted. Accepted: it is
  rare (logging past midnight), and the row is then true: the person IS on a day that is not today,
  and Today is the way there.
- **The skeleton draws today's shape** (`[profileId]/loading.tsx:38-46`, not lane L's). A hard load
  of a `?d=` URL, V1-15's own case, streams in 52px taller. Sent to the board for a tech-debt row,
  with the cheap fix: draw the extra row when `useSearchParams().has('d')` (`href(today)` never
  carries `d`).
- **Today is another in-app exit while a ✓ is saving.** Like the arrows and the strip, it is a
  `<Link>`, so `beforeunload` (`day-screen.tsx:121-131`) does not fire, `DayBody` remounts, and a
  save that fails is not reported (invariant 22's recorded gap). It is the natural press after
  back-filling Yesterday. Not guarded here (a guard changes "Warn + record", 2026-11-17); the
  invariant's wording, which names only switching athlete, is lane E's, sent via the board.
- **The client-reference trap (#855).** `DAY_TODAY_ATTR` lives in `day-arrow.ts`; the e2e's
  focus assertion fails if the attribute does not render, because the island finds the press by it.
- **A tz change between render and press** can make the bare URL resolve to the viewed day: no turn,
  the link unmounts in a plain re-render, focus falls to `<body>`, and the record lives until
  `CLAIM_TTL_MS`. The arrows have the same edge; the harm is small.
- Rollback: revert the PR; no data, no contract shape.

## Out of scope / deferred

- The strip's legend and done-dots (the prototype has them; not L14).
- `[profileId]/loading.tsx`, and the arrows' row at 200% text (see Risks and The width math).
- L16's focus rules for other actions; L14 sets only where focus goes after Today.
- "Back to today" as the visible text (UX lens 3 N1, lens 1 F5): accepted prototype copy; revisited
  only if the screenshots show the lone "Today" reading as a label.

## Open questions

1. ~~Focus after Today.~~ **Resolved:** today's strip cell, with the polite line skipped after the
   move. All three UX lenses back it over the `<h1>`; the board accepted it as a UX-panel decision,
   not a maintainer one (2026-12-01).
2. ~~The new e2e file.~~ **Superseded by the panel:** the L14 cases go in the existing
   `e2e/day-navigation.spec.ts`, which is in no lane's list. The board's approval was for a new file,
   so the same ask went back, and the board passed it to the contract owner (2026-12-01). The
   `day-page.md` clause stays board-approved; the builder-table note on it rides the contract owner's
   next milestone edit.

## Review-response log (adversarial panel)

> Panel cost: correctness 104k · 4m10s, scope 88k · 2m47s, architecture 121k · 4m25s, reuse 109k ·
> 3m01s, UX 1 83k · 3m08s, UX 2 92k · 3m58s, UX 3 73k · 1m43s.
> Models: high-stakes no · all lenses: opus (usage at 87% weekly; the board kept the panel on Opus).

### Engineering panel (round 1)

| #    | Lens                      | Critique (short)                                                                     | Verdict                       | Resolution                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---- | ------------------------- | ------------------------------------------------------------------------------------ | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S-B1 | Scope                     | A new `e2e/day-nav.spec.ts` duplicates `e2e/day-navigation.spec.ts` (BLOCKING)       | **accepted**                  | The cases extend `day-navigation.spec.ts`'s keyboard test. Also raised by reuse S1, correctness S3, architecture S1. Open question 2 goes back to the board.                                                                                                                                                                                                                                                                                                                                    |
| S-S2 | Scope                     | Most e2e cases belong in jsdom; 1280 adds nothing                                    | **partly**                    | Absence, `href` and name move to the unit tests. 1280 stays for the box check: the date line wraps differently per width, and it costs a `setViewportSize`, no `goto`.                                                                                                                                                                                                                                                                                                                          |
| S-S3 | Scope                     | `day-page.md` crosses the seat split                                                 | **accepted**                  | Cites the board's ruling and date; one clause in invariant 25; lane E told before the push.                                                                                                                                                                                                                                                                                                                                                                                                     |
| C-S1 | Correctness               | `nav [aria-current]` unscoped; no test can fail on it                                | **accepted**                  | `root.current?.querySelector('ul [aria-current="true"]')`; a decoy-nav unit case; the e2e locates the cell by its exact name. Also scope S4, reuse S3, UX 1 F2, UX 2 #1, architecture N1.                                                                                                                                                                                                                                                                                                       |
| C-S2 | Correctness               | Widening `onFocusIn` is unreachable                                                  | **accepted**                  | Dropped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| C-S4 | Correctness               | Done-when 5 has no test                                                              | **accepted**                  | Scoped to the Today row at 360 with 200% text, and tested. The 320 claim is dropped (no repo viewport; the arrows' row fails it, outside the diff).                                                                                                                                                                                                                                                                                                                                             |
| C-N5 | Correctness               | An absence assertion needs a positive control on the same locator                    | **accepted**                  | One locator, absent on today and found on Yesterday, in the same test.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| C-N6 | Correctness               | `boundingBox()` is viewport-relative                                                 | **accepted**                  | `scrollY` asserted 0 before each measure.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| C-N7 | Correctness               | Stale line references                                                                | **accepted**                  | Refreshed against `5143bf90`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| C-N8 | Correctness               | A tz change can leave no turn                                                        | **accepted**                  | One Risks bullet; no code.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| R-S2 | Reuse                     | Today's classes re-type `DayArrow`'s `base`                                          | **accepted**                  | `NAV_BOX` / `NAV_LINK` consts in `day-nav.tsx`. The strip cell's near-copy is left (different states).                                                                                                                                                                                                                                                                                                                                                                                          |
| R-S4 | Reuse                     | Lift `todayCell` into `steps.ts`; use the copy constant and viewport consts          | **partly**                    | The copy constant and `NARROW_VIEWPORT` / `DESKTOP_VIEWPORT` / `dayLineText` / `isoDaysAgo`: yes. `steps.ts` is shared and not lane L's; both uses are in one spec, so the locator stays a local const there.                                                                                                                                                                                                                                                                                   |
| R-S5 | Reuse                     | Use `expectLinkTargets` and the overflow idiom; `MIN_TAP_TARGET_PX` not `44`         | **accepted**                  | Both, in the e2e.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| R-S6 | Reuse                     | Parameterise the expiry tests rather than copy them                                  | **accepted (by not copying)** | The Today press shares the arrow's record and turn path, so only the new branches get tests (also scope N6).                                                                                                                                                                                                                                                                                                                                                                                    |
| R-N8 | Reuse                     | `label` should take the ISO day; header wording                                      | **accepted**                  | `label(today)` formats inside; header reworded.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A-S2 | Architecture              | `DAY_TODAY_COPY` in `day-arrow.ts` starts a second copy deck                         | **rejected**                  | The day nav's strings were never in a deck: "Previous day, …", ", today" and ", not available" are inline in `day-nav.tsx`. `DAY_COPY` (`components/day/`) is the first seat's file, and `lib/constants.ts` is outside lane L. The e2e must import the copy, and `day-nav.tsx` (Next `Link`, `@/` aliases) is not a module the spec should load. So it sits in the plain module the e2e can import, beside the attribute. UX 2's "beside `DAY_NAV_LABEL`" is rejected for the same lane reason. |
| A-S3 | Architecture              | After midnight a ✓ inserts the row mid-workout (`pinDayBeforeWrite`)                 | **accepted**                  | Named in Risks and accepted with its reason: rare, and the row is true then. The behaviour is the existing `day !== today` rule, which the unit cases already pin.                                                                                                                                                                                                                                                                                                                              |
| A-S4 | Architecture              | The skeleton mismatch is recorded nowhere                                            | **accepted**                  | Sent to the board for a tech-debt row with the cheap fix; Risks says so.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| A-S5 | Architecture              | L16's widths and Done-when 5                                                         | **partly**                    | 360 and 1280 for the boxes, plus the 200% row check. 820 is dropped: the arrows' row is the same flex layout at every width. L16's own widths are L16's PR.                                                                                                                                                                                                                                                                                                                                     |
| A-N3 | Architecture              | Both seats would flip the `l3` Gantt bar; the milestone says the seats share no file | **accepted**                  | Asked of the board: which PR flips `l3`, and a builder-table note for the invariant-25 exception (the contract owner's file).                                                                                                                                                                                                                                                                                                                                                                   |
| —    | Scope N8, Architecture N3 | The roadmap line                                                                     | **accepted**                  | Added under the alignment line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### UX panel (round 1)

| #     | Lens           | Critique (short)                                                                 | Verdict      | Resolution                                                                                                                                                                     |
| ----- | -------------- | -------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q1    | UX 1, 2, 3     | Focus after Today: the strip cell or the `<h1>`                                  | **resolved** | All three back today's cell. UX 1 adds the decisive argument, distance to the next task, which the Alternatives row now carries.                                               |
| U1-F1 | UX 1 (UX 2 #3) | Three utterances on every Today tap on an iPhone; L16's live-region half         | **accepted** | The polite line is skipped when the island moved focus to today's cell (Done-when 6, a unit case). Matches the prototype, which says nothing on Today.                         |
| U1-F3 | UX 1           | A focus ring after a thumb tap                                                   | **accepted** | A `hasTouch` e2e case asserting no `:focus-visible`; WebKit owed as a device check.                                                                                            |
| U1-F4 | UX 1           | Argue against reserving the row on today                                         | **accepted** | A row in Alternatives.                                                                                                                                                         |
| U1-F5 | UX 1 (UX 3 N1) | The lone "Today" may read as a label; it is the most prominent word on Yesterday | **deferred** | Accepted prototype copy. The 390px screenshots are checked for it; "Back to today" (~110px) fits the row if the maintainer wants it.                                           |
| U2-2  | UX 2           | 200% maths used the wrong unit; the arrows' row overflows (outside the diff)     | **accepted** | Corrected; the claim scoped to the Today row; the arrows' row sent to the board as a tech-debt candidate with UX 2's probe.                                                    |
| U2-4  | UX 2           | "A response to a press" does not hold for CLS                                    | **accepted** | Reasoning corrected; measured once and reported in the PR.                                                                                                                     |
| U2-5  | UX 2           | `lib/date.ts:164-165`'s comment                                                  | **accepted** | Comment fixed (no owner lists `lib/date.ts`; a comment-only line).                                                                                                             |
| U2-6  | UX 2           | 360 is the design width                                                          | **accepted** | The box check runs at 360 and 1280.                                                                                                                                            |
| U2-7  | UX 2           | Visible word first in the name                                                   | **rejected** | Accepted prototype copy; it passes 2.5.3.                                                                                                                                      |
| U3-S1 | UX 3           | Today is a new exit while a ✓ saves; invariant 22 names only switching athlete   | **partly**   | A Risks bullet here. Invariant 22 and `day-screen.tsx:118` are lane E's; the wording goes to the board. A guard would change "Warn + record" (2026-11-17), so it is not built. |

### Board decisions on the reconcile (2026-12-01)

- **Focus after Today and the skipped line:** accepted as a UX-panel decision.
- **Gantt:** the seat that opens a PR first flips `l3` to `active`; this PR does.
- **Outside the diff:** the skeleton's height and the arrows' row at 200% text go to the Tech Debt
  lane; invariant 22's wording is queued for lane E at Gate A.
- **Re-review:** not run. The one BLOCKING (S-B1) moved the e2e cases into an existing file without
  changing the design, and the board held the panel to its first pass (weekly usage at 87%).
- **Implementation:** held until the usage reset (the board, 2026-12-01). This plan ships first as a
  draft PR; the code follows on the same branch.

### Implementation review (2026-12-03, on `c371415c..da4068d2`)

> Models: high-stakes no · correctness: opus, UX lens 2: opus. Two lenses, the board's small-panel
> rule.

| #   | Lens               | Finding (short)                                                                            | Verdict      | Resolution                                                                                                              |
| --- | ------------------ | ------------------------------------------------------------------------------------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| I1  | UX 2 P1, Corr P2   | The quiet path left a held "Yesterday · …" in the region for up to `DAY_ANNOUNCE_CLEAR_MS` | **accepted** | The quiet branch clears the timer and empties the region (`14ac0851`). A unit case, seen red first.                     |
| I2  | UX 2 P1, Corr P2   | The 200% check used `scrollWidth`, which cannot see overflow in a `justify-end` row        | **accepted** | Compares the link's box with its row's box.                                                                             |
| I3  | UX 2 P2, Corr P2   | The decoy had no `<ul>`, so a document-wide `ul [aria-current="true"]` passed it           | **accepted** | The decoy is `nav > ul > li > a[aria-current="true"]`. Probed: `document.querySelector(press.target)` now turns it red. |
| I4  | Corr P2            | The tap test checked Chromium's `:focus-visible` heuristic, not the painted ring           | **accepted** | It also asserts the cell's computed `outline-style` is `none`.                                                          |
| I5  | UX 2 P2, Corr P2   | The WCAG 2.5.3 assertion was circular                                                      | **accepted** | The unit case pins that the label, lower-cased, contains the visible text.                                              |
| I6  | UX 2 P2, Corr note | Nothing proved Today sits after the strip                                                  | **accepted** | A unit case: the link follows the `<ul>` in document order and is outside it.                                           |
| I7  | UX 2 P2            | No axe scan ever sees the link                                                             | **accepted** | `expectNoAxeViolations` on Yesterday, in the existing test.                                                             |
| I8  | Corr P2            | The new consts split `DayArrow`'s docblock from its function                               | **accepted** | The consts moved above it.                                                                                              |

### External review (ChatGPT via the board, 2026-12-03, on `02612a62`)

| #   | Severity | Finding (short)                                                                            | Verdict      | Resolution                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | -------- | ------------------------------------------------------------------------------------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1  | P1       | The Today handoff is not bound to the navigation it started; a stale turn could consume it | **rejected** | Not reachable. The link renders on every day but today in the same slot (`day-nav.tsx`), so React keeps that element across any turn between two other days; it disconnects only on a turn TO today, and a remount (another athlete) resets the island's refs. So the `aria-current` cell is today's whenever the handoff runs. The invariant is now a comment at the focus line, and the midnight case (X3) pins the one turn where "today" itself moves. |
| X2  | P2       | The quiet path is not checked through a real App Router commit                             | **accepted** | The keyboard e2e holds "Yesterday · …" in the region, presses Today, waits past `DAY_ANNOUNCE_DELAY_MS`, and finds no day line. The delay moved to `day-arrow.ts` so the e2e can import it.                                                                                                                                                                                                                                                                |
| X3  | P2       | No feature-level test across midnight                                                      | **accepted** | A unit case: a press on Yesterday, then the server's NEXT day as both `day` and `today`. Focus lands on the new today's cell, the line stays quiet, and the link had no `?d=`.                                                                                                                                                                                                                                                                             |
| X4  | P2       | Keyboard focus can land off-screen (`preventScroll`)                                       | **accepted** | Two causes, both fixed. Next's `Link` scrolls to the top AFTER the island focuses, which left the cell below the fold (ratio 0), so the Today link takes `scroll={false}`. And `preventScroll` left it partly above the top (ratio 0.27), so Today's focus drops it; the arrows keep it. An e2e on a 360×320 screen at 200% text with the link scrolled to the top requires the cell wholly in view, and each cause, put back alone, turns it red.         |
