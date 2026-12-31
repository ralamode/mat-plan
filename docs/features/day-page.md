---
feature: The day page's workouts (FAM-1 lane C)
owns:
  - apps/web/components/day/
  - apps/web/app/p/[profileId]/live-day-screen.tsx
  - apps/web/e2e/day-page.spec.ts
  # Beta 1 G1 chunk 2w 2w6: the one file that joins the day screen to the builder's Move day sheet.
  - apps/web/app/p/[profileId]/move-day-control.tsx
  - apps/web/app/p/[profileId]/move-day-control.test.tsx
  - apps/web/app/p/[profileId]/move-day-loading.test.tsx
  - apps/web/e2e/extras.spec.ts
  - apps/web/e2e/missed-workout.spec.ts
---

# The day page's workouts

**Read this before changing how a day's workouts are shown or logged.** This is **lane C** of the
[FAM-1 plan](../plans/fam-1-family-program.md) (§5, "Lane C").

## What this is

What an athlete sees and ticks on a day: the workouts of every program they are on, in their own
order, each item with its rows. The lane builds the screen against fixtures and fakes on the
preview route first, then wires the first real ✓.

🚧 **Built up step by step.** Step 13 built the workout cards and the single rows (Check, Duration,
Count) with their ✓; 13d the program line, Program order, the athlete switcher and the notices; 13b
the set rows, Previous, Add set, supersets and the look-ahead cards; 13b-ii Change, a logged number
edited in place. 12b wired the row writes; 12c mounted the screen on the athlete's page, with
look-ahead and the narrowed window. Each step adds its files and invariants here.

## The map

| Step   | Adds                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 13     | Workout cards and single rows, the optimistic ✓ and its failure state, in `day-screen.tsx` and its parts.                                                                                                                                                                                                                                                                                                                                                                      |
| 13b    | Set rows, PREVIOUS, "+ Add set", linked supersets, the read-only look-ahead (`set-table.tsx`, `row-parts.tsx`).                                                                                                                                                                                                                                                                                                                                                                |
| 13b-ii | Change: a logged number edited in place, for set rows and single rows (the maintainer split 13b, 2026-11-16).                                                                                                                                                                                                                                                                                                                                                                  |
| 13d    | `components/day/{program-line,program-order-dialog,athlete-switcher}.tsx`; the "not on a program" notices. The 15c follow-up splits out `program-order-button.tsx` and `program-order-id.ts`.                                                                                                                                                                                                                                                                                  |
| 12b    | `apps/web/app/p/[profileId]/row-actions.ts` (log, un-tick, re-tick) with its registry file; `lib/dal/day/day.ts`, `report-miss.ts`, `importers.test.ts` (folded into `apps/web/test/program-imports.test.ts` on 2026-11-20).                                                                                                                                                                                                                                                   |
| 12c    | The screen joins `apps/web/app/p/[profileId]/page.tsx` (a seam shared with lane S, in the plan's §6 order), with the three placed parts, one state notice, look-ahead in `day-nav.tsx` and the today-and-yesterday window in `lib/entries/declared-day.ts`.                                                                                                                                                                                                                    |
| 12d    | Change on the day page: `amendRowAction` in `row-actions.ts`, `amendDayRow` in `lib/dal/day/day.ts`, and `amendRow` in `page.tsx`'s `dayActions` (§6's queue: 12c → 12d → B2 → 12f). 12f PR 4 removes the "This week" ramp card and its read from `page.tsx` (D21). 15c: program order (`reorderProgramsAction` in `row-actions.ts`, passed by `page.tsx`'s `dayActions` since 15c PR 3, which also passes `ProgramLine` its `programHrefFor`). 12f: the old forms' code goes. |

## Files

| File                                               | What it is for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/components/day/day-screen.tsx`           | `DayScreen({ plan, actions, moveControl?, missedControl?, picker?, howTo? })`. A section of the day page: the "moved to" notice, the workouts, the island's live region, the failure count, read-only after a `closed_day`; the rest line and "No workouts logged" boxes. `moveControl` is the page's Move day control (crossing 1), handed to each card (invariant 29). `picker` and `howTo` are "Add an extra"'s picker data (crossing 3, chunk 3a's R3): the preview passes its fixture; nothing reads them until L1-4, which offers the button only when both `picker` and `actions.addExtra` are handed in.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/components/day/day-context.tsx`          | What every row of one day shares: athlete, day, actions, `readOnly`, `announce`, `reload`, and the rows' reports (failed, in flight, shown, busy, stored).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/components/day/announcements.ts`         | What the live region holds: this phone's sentences replace each other; another phone's change is said beside them (one node each).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `apps/web/components/day/workout-card.tsx`         | One workout: a full-bleed band (`WORKOUT_BAND_CLASS`), a heading whose top line names the slot's label and, on a two-program day, the program (invariant 27), the name, progress (`done`/`total` from `shownProgress`: "2 of 10", "Done ✓" once no ✓ or un-tick is `saving`, none at total 0), "N not saved" on its chip, items; folded to one line when finished on arrival, with "Collapse" when open, finished and not busy (12c-iii, invariant 24). A moved-in workout reads "Moved here from …" under its name; the page's Move day control sits on its own line above the items, and says why it stays once a write of it has landed (Beta 1 P4, crossing 1; invariant 29).                                                                                                                                                                                                                                                                                                                                                                                                                |
| `apps/web/components/day/superset-boxes.ts`        | Which box each card sits in for the visit: `boxesAfter(before, items)` per answer from the page, `runsOf` for the render. Pure (invariant 24).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/day/item-card.tsx`            | One item: an empty card on a look-ahead day, its single row (field, "Last time", ✓), or its set table.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/components/day/set-table.tsx`            | A set-by-set item's table: Set, Previous, a column per field, ✓; "+ Add set", or "Remove set n" in its place on an added set never stored (Beta 1 L7, chunk 3a L1-5); PREVIOUS reads "no weight × 15" beside a weight column (L15, `previousParts`); every row shown this visit stays for the visit; the card looks done by what its rows show (invariant 26).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/day/row-parts.tsx`            | What both rows share: the card's classes and tint, the heading (superset label, the coach label from `SUPERVISION_LABELS` when the item carries `supervision`, 12c-ii, D40: under the name and outside the `<h4>`, on every day, informing and never gating the ✓; what logged rows were against), the ✓, a row's message, a number field. `ON_TINT_BUTTON_FOCUS_CLASS` is defined in `lib/constants.ts` (since V1-9b B2-prep, so `components/ui/button.tsx`'s solid destructive variant can read it) and re-exported here. Its fields focus 1px out, under forced colours too (`[--forced-focus-offset:1px]` on `globals.css`'s rule), so the outline fits the 4px between two fields.                                                                                                                                                                                                                                                                                                                                                                                                          |
| `apps/web/components/day/use-row.ts`               | One row's writes (✓, un-tick, re-tick, a Change's `amend`), for a single row or one set: optimistic display, `clientId` per attempt, refusals, and the overrides that hold what this visit wrote until the page's data shows it (invariant 11). Its text is a row's fields (`RowText`). A set row reports what it shows to its card (`onShown`, invariant 26). A tap during a ✓ or un-tick is kept and sent when it lands (PERF-3 PR 3, invariant 22; `kept-tap.test.tsx`). A row the read lists as `unticked` opens with those numbers in its fields, seeded once when it mounts (Beta 1 L5 across a reload, chunk 3a L1-1; invariant 11; `unticked-reload.test.tsx`). L6's post-save grace (invariant 22; `late-grace.test.tsx`); `stored` and `removable` (L1-5, invariants 22, 29).                                                                                                                                                                                                                                                                                                          |
| `apps/web/components/day/shown-progress.ts`        | `shownProgress(workout, workoutKey, shown)`: a workout's count as its rows show it, at the tap (PERF-3 1b, invariant 26). Pure: each report against the row's prop now; prescribed items only; an unlisted ✓ in `done` and `total`; an extra (`set > prescribedSets`) leaves `total` with its un-tick.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/components/day/use-reports.ts`           | `useReports<K, V>()`: values rows report to the part that reads them, `undefined` to drop one; a stable setter, and a report that changes nothing re-renders nothing. A set table's messages and shown state (PERF-3 1a), the day's shown state (1b).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `apps/web/components/day/use-change.ts`            | Change (13b-ii): a logged row's edit, when it is sent, Undo's baseline, the line under the row, and what the ✓ means and shows during an edit (`unsaved`, invariant 16).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/components/day/change-parts.tsx`         | Change's field (select-all on focus, Escape, Enter) and the line under a row ("Not saved yet. Was 30 lb." with an icon-only ✕ under the row's ✓; "Changed 30 → 35" with Undo; or the row's error).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `apps/web/components/day/row-values.ts`            | Pure: a row's fields (`fieldsOf`: a load and/or reps), reading what was typed (`readTyped`, D13's empty ✓, except a row un-ticked this visit whose load was logged in another unit, whose load must be typed: `other_unit`, H9, 12d-ii; `readAmend`, a Change, over the fields shown), one number reader for both; what a ✓ stores and whether a Change can be sent are judged by the writer's own rule, the contract's `fillRowValues` (C10), so the screen cannot accept what the writer refuses; `changeableFields` (the unit rule: all, the reps only for a load logged in another unit, or none; 12d-iii), comparing and formatting a row's values in the contract's spelling (`quantityText`).                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/components/day/day-notices.ts`           | `restNotice` and `nothingLoggedNotice`, both read through the contract's `showsOnlyLogged` (C23: neither writable, look-ahead nor open for a forgotten set): the notices as pure functions of the plan, with no directive, so a server component can call them. `dayPageView` and `offersProgramsLink` (step 15: any day, not archived; never `writable`) are the page's choices, tested here because the async page cannot be.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/components/day/moved-line.tsx`           | `MovedAwayNotice`: the old day's "Heavy A moved to Thu, Dec 3" lines, one per `DayPlan.movedAway` entry in one notice box, each with a 44px "Go to Thu, Dec 3" link; the program named on a two-program day (Beta 1 P4, chunk 3a L1-3; invariant 29).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `apps/web/components/day/extras-section.tsx`       | `ExtrasSection`: the day's extras (Beta 1 L11, chunk 3a L1-4) under the workouts, an `h3` with its intro or why-line, each extra an `h4` card with Remove, Undo as the list's last `<li>` (the shared `UndoLine`, unchanged), and "+ Add an extra": its opener (`AddExtra`), with the sheets loaded apart from the page (`import()`, preloaded once Add shows) and the items on the first tap, so the picker stays out of the day route's first load (PERF-1). Every control waits on its member (invariant 30).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/app/p/[profileId]/live-day-screen.tsx`   | `LiveDayScreen`: `DayScreen` as the live page mounts it, with Add's two reads bound (functions, which a Server Component cannot pass), kept mounted once shown (invariant 30).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/day/items-loader.ts`          | `loadListedItems`: `GET /programs/items`, parsed with `listedItemsSchema`; a 404 is `null`, any other failure rejects.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/components/day/add-extra-sheet.tsx`      | `AddExtraSheets`, the half of Add that loads apart: the shared picker with `existingOnly`, then the details sheet (sets and amount, both or neither; a distance has a Unit too, and may leave Sets empty; none for a check), "Change item" and "Add to today" with one `clientId` per attempt. The two sheets open one after the other (`afterSheetEntry`, invariant 30).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apps/web/components/day/use-extras.ts`            | `useExtras`: Remove and Undo, refusals in place, and the focus table's hand-offs, each made once its target is on screen and only while focus is nowhere or in the section (invariant 30).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/components/day/extra-values.ts`          | An extra's fields by type (`extraFields`), what was typed as `sets`, `amount` and a distance's `unit` by the writer's rules (`readExtra`), which errors a unit pick leaves (`errorsAfterChange`), and how a card reads it (`extraText`). Pure; `extra-values.test.ts` checks every type against `addExtraSchema`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `apps/web/components/day/day-href.ts`              | `dayHref(profilePublicId, day, today)`: one athlete's day page, the bare path for today and `?d=` otherwise. The day nav's links and the moved workout's "Go to {day}" link both use it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/components/day/workout-occurrence.tsx`   | `WorkoutOccurrenceContext`, `useWorkoutOccurrence()`: which occurrence (workout, K14's `firstDueDay`, name) a card's Move day control sits in, so the integration's control needs no prop from lane L and lane L imports nothing of lane P's (crossing 1; invariant 29).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/components/day/athlete-switcher.tsx`     | The household's athletes as first-name pills under the `<h1>`; a switch opens that athlete's today; hidden only when no one else is listed. Server-safe (no state), imports nothing heavy (the label is `ATHLETE_SWITCHER_LABEL`, not `PROGRAM_COPY`). `AthleteSwitcherLinks` is the row; `AthleteSwitcher` (a `DayPlan`) and `RememberedSwitcher` (the rail's memory) are its adapters, so the skeleton and the page cannot draw different rows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `apps/web/components/layout/nav-rail-memory.tsx`   | Client. The switcher row in `[profileId]/loading.tsx` below `lg`, drawn from the nav rail's tab memory through its one trust rule (`useRememberedAthletes()`), so a switch does not move the day nav at 390px. Only when the pathname is the athlete's day page (the fallback also serves `/edit` and `/routine`); otherwise, and on a server render, the 44px placeholder bar. Also `DayNavTodayRowSkeleton`: the Today row's bar on a URL with one `d` (invariant 28); here, not a sibling file, for the bundle reason in its header. Also `FrameForRoute`: `app/p/loading.tsx` renders `[profileId]/loading.tsx` on any path under `/p` but `/p` itself, because Next streams that outer file on some navigations into an athlete (at `lg`, Settings → Rename, in most runs; at 820px now and then).                                                                                                                                                                                                                                                                                          |
| `apps/web/components/day/program-line.tsx`         | Renders on the server. With `programHrefFor` (15c, D49): a muted "Programs:" label, then an unlabelled `ul` of links, each "Name ›" with the "›" hidden, no commas, in one wrapping row with the label so a wrapped name comes back under it (`PROGRAM_NAME_LINK_CLASS` in `lib/constants.ts`: no underline until hover because the "›" marks the link; `min-h-11`/`min-w-11` load-bearing). Without it, the sentence "Programs: A, B". Program order's button half is mounted whenever `reorderPrograms` is supplied; its button shows only when the day has two programs, is writable, and two or more programs **stay** past today (`programsByStay`, D47).                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/day/load-on-demand.ts`        | Code the day page fetches only once it can be used: `loadOnce` (one load per document, a failure retried), `whenIdle`, `within` (`SHEET_WAIT_MS`), and `watchForMoveOn`. Program order, Add an extra and Move day use it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apps/web/components/day/program-order-button.tsx` | `ProgramOrderButton` (client): loads the dialog with its own `import()` (15c follow-up), prefetched on idle while `canOrder` and on the button's pointerdown/focus, and **latched**: once opened it stays mounted whatever `canOrder` does, so an open dialog is never unmounted by a re-read. A failed chunk load is caught (never `error.tsx`): the button stays, with `orderOpenFailed` under it. `aria-busy` while a tap waits for the chunk, and a tap whose chunk lands after a re-read hid the button does not open. The dialog's own history entry is read once, on mount: mounting onto it while usable loads the dialog at once, so the sheet's cross-route restore still runs (a failed load there is silent); a later `canOrder` flip never reopens it. `program-order-id.ts` holds the sheet id, so nothing imports the dialog eagerly.                                                                                                                                                                                                                                             |
| `apps/web/components/day/program-order-dialog.tsx` | The dialog (client code, loaded on demand): ↑ ↓ per program that stays; a program ending today is listed below them under a note, with no number and no arrows, and is not counted in "N of M" (D47); each tap saves the whole order, the ending ones last; taps during a save are sent together, and the page's older order cannot undo them; a failure restores the last saved order; focus stays on the arrow tapped, or goes to Done when that arrow is gone; each announcement is a new node (`Sheet`'s `statusKey`). When nothing stays (off every program, or all ending today) one sentence, `orderEmpty` or `orderAllEnding`, replaces the explainer and both lists, describes Done, wins over the error line, and is announced when it changes while open, even if this change moved the focus to Done (which it describes). A save that settles keeps only programs the page still has, so a re-read that emptied the list shows the sentence. It passes `reopenFromHistory={canOrder}`, so Forward never reopens it once its button is hidden (the sheet bounces the entry instead). |
| `apps/web/components/day/not-on-a-program.tsx`     | "Not on a program." / "on this day" / "Starts on a program tomorrow." (today only, `startsTomorrow`; D46). The Programs link for a live athlete, on any day (`programsHref`, step 15; maintainer, 2026-11-19).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/day/use-collapse.ts`          | `useCollapse(finished, held)`: a part's fold, read at mount; the focus counters and the after-commit hand-off when a control leaves by itself (12c-iii).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/components/day/use-name-focus.ts`        | Focus handed to the exercise’s name when a control goes under it: `focusName`, `useGoneWithFocus` and a row’s `useControlGone` (invariant 24).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/day/collapsed-line.tsx`       | `CollapsedLine` (the line, a button in the heading, named by its parts) and `CollapseButton` (held in place while busy) (12c-iii).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `apps/web/components/day/collapsible-section.tsx`  | `CollapsibleSection`, the shell Bodyweight and Life fold in (12c-iii PR 2; lane S's sections render their rows as its children), and `useSectionBusy`, the context their amend editor and live island hold "Collapse" through.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/day/day-copy.ts`              | Every sentence the screen says, and each refusal's copy. It imports nothing of the program builder's (BETA1-G1 chunk 0 PR 13): `PROGRAMS_LABEL` and `SAVE_FAILED` from `lib/constants.ts`, `weekdayName`, `onDayText` and the move line's `daySaid` and `onDaySaid` from `lib/date.ts`; `test/lane-imports.test.ts` holds it. `WEIGHT_COPY` holds a weight column's spoken words (kind, basis, where the number came from) for G1b; no caller yet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `apps/web/components/day/weigh-in-copy.ts`         | The weigh-in's change line, far-weight note and the announcement of a ✓ or a Change, which spells the day out and says the difference once (L12 Simple, L13, A-05), one wording for every profile; its test holds each line to L17's `CHILD_WEIGH_IN_EXCLUDED_WORDS` (`packages/shared/src/bodyweight.ts`) and to no figure but the weight, its reference and their difference. Its days come from `lib/entries/last-time.ts`: a date 300 or more days back carries its year. It also holds the named weigh-ins' words (Before practice, After practice, Before bed, and the Practice and Overnight lines) for G1b; no caller yet.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `apps/web/components/day/*.test.ts(x)`             | The screen's tests over the fixtures and the preview's fake; `row-values.test.ts` for the pure helpers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `apps/web/components/day/day-test-utils.tsx`       | The tests' shared harness (mount, queries). It holds no fake: a test file passes `createFakeDayActions` to `makeMount`, since only `*.test.ts(x)` may import the preview's fakes. `Spies` is built from whatever members the fake has, so a new `DayActions` member needs no edit here; `mount`'s `seed` reaches the fake (a Beta 1 fixture's facts, `pendingDaySeed`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `apps/web/components/day/owed.test.ts`             | The lane's `it.todo` list: the tests its steps still owe the contract. Delete a line in the PR that writes its test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/test/program-imports.test.ts` (shared)   | Its `ALLOWED_IN` rows pin that only `lib/dal/day/` imports the day's reads and row writers from `@mat-plan/db` (`workoutInHousehold` also from `lib/dal/program/`, for copy's miss report), and its `MODULES` row that only the day page imports `row-actions.ts` (a tripwire so a new importer is reviewed; the boundary is each action's own checks). Checked on the resolved import graph; it replaced `lib/dal/day/importers.test.ts` (2026-11-20).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## Invariants

1. 🔴 **`DayScreen`, plus three parts the page places** (plan D34, decided by the
   maintainer for 13d, 2026-11-16). The day page mounts `DayScreen` with a `DayPlan` and a `DayActions`,
   once, since step 12c, after Bodyweight and Life. v12 puts three things above those sections, so
   they are their own components, given the **same `plan`** (and the same `actions` where they
   write): `AthleteSwitcher({ plan, hrefFor, className: 'lg:hidden' })` under the `<h1>` (the
   nav rail lists the athletes from `lg`), then
   `ProgramLine({ plan, actions })` and `NotOnAProgram({ plan, programsHref? })`. Everything else a
   later step adds lives inside the screen. The preview's day case mounts all four in the page's order (the contract owner's, #441), and 12c places them on the page. Their props are a contract with the page and the harness: change them through the contract owner.
2. 🔴 **The screen is a section, not the page.** The page keeps its `<h1>` and composes Bodyweight
   and Life before it; those sections and Clear this day are lane S's. Of the plan's own lanes only
   this one edits `page.tsx`, in the order the plan's §6 seam table gives.
3. 🔴 **A screen writes only through `DayActions`.** A member that is `undefined` is an action not
   wired yet, and the screen hides its control: Change arrived that way at 12d, and Program order
   (in `ProgramLine`, which hides it the same way) at 15c. The day page passes every member since
   15c PR 3.
4. 🔴 **No production file imports a fixture or a fake.** They are preview and test data
   ([program-contract.md](./program-contract.md) invariant 4, held by a source scan). A screen's
   own `*.test.tsx` may. The tests'
   shared harness (`day-test-utils.tsx`) holds none either: each test file hands it the fake's
   factory, and mocks `next/navigation` for the screen's Reload.
5. **A ✓ is optimistic, and one attempt has one `clientId`** (plan D24, §4). If the write fails
   the row un-ticks, keeps what was typed and says so. When the retry reuses the `clientId`, and
   when a ✓ mints a new one, is invariant 11. `/design/program?screen=day&fixture=today-two-programs&fail=next`
   shows the failure.
6. **Each screen step is checked against its prototype states** (plan §8), at 360px on the preview
   route. The a11y scan walks every state a fixture can load there, so a step never edits a spec to
   add one. A state reached only by typing (Change's typed over, changed, kept, failed) is not
   scanned there; it is owed at 12d's e2e (`owed.test.ts`).
   13d's three page-placed parts joined the preview at #441, and their side-by-side was taken in 13b.
7. **The rules every screen step carries** are the plan's (§5, end): keyed components and no full
   redraw, so typed values survive ticking another row; set rows as a list or a table with headers;
   the day label as a heading; one live region per island, never two for one action; 44px targets; the layout at 360px.
   A row's report of what it shows (invariant 26) re-renders its own `SetItem` and that card's
   rows, and `DayBody`, which passes each memoised `WorkoutCard` its count as numbers: only the
   workout whose numbers changed re-renders, and no card does from above. Only stable setters go in
   the day context value (`day-screen.tsx`'s memoised `day`), never the map itself
   (`day-renders.test.tsx` counts each card's and workout's renders across a tap).
8. **The DAL and the row writes are [day-writers.md](./day-writers.md) invariant 31** (moved there
   with their files, Beta 1 chunk 0 PR 11).
   🔴 **The page's reads start as soon as what they need is known** (PERF-3 PR 4; a ✓'s `refresh()`
   re-renders the page, so this is the read half of every ✓). In `page.tsx`'s `resolveDayView`: the
   session first and alone (a read beside it would report a scope miss for a signed-out visitor),
   then the athlete, then the plan **beside** the day's records (`readDayRecords`: entries and
   clears together, then the weigh-in before the day: "Last time" on the ✓ row, or, since R4, the
   one a logged weigh-in is measured from, on any day). Only a day after today can fall back to today
   (`lookAheadFallsBack` needs the resolver's `future`), so a future day's records wait for its
   plan; on a fallback, today's records read beside today's plan (13 round trips; 17 if they
   waited for it), and records read for a day that moved are read again. `getDayPlan` reads the athlete list
   beside the resolver (an athlete the resolver does not find still answers `null`; the list was
   read for nothing). Inside the resolver, [day-writers.md](./day-writers.md) invariant 30. Every
   statement is the one it was, plus chunk 2b's held slots, 2w5's schedule facts and 2w8's extras: 22 in 10 round trips instead of 19 in 18
   (`day-page.reads.test.ts`).
   **Pool ceiling:** `DB_POOL_MAX` in `packages/db/src/client.ts`, **10** connections per
   instance (pinned there, no longer pg-pool's default). A render's peak is **5 statements in
   flight**, on a writable day: the assignments, the logged rows, the held slots, the day's extras
   and the entries' sets; and, when an extra is logged, the round after it (the week's slots, the
   schedule facts, and the values of the logged rows, of the extras and of the entries). Every other
   round has 4 or fewer (before PR 4 the peak was 2; 4 until chunk 2w 2w8 read the extras). Each connection is held for one
   statement, not for the render, so what counts is the statements in flight across the instance at
   one moment, not renders × 5: renders overlapping on their widest round can reach 10 together,
   and a statement past that waits in pg-pool's queue for a free connection (it fails only after
   `connectionTimeoutMillis`, 10 s). Neon's pooled endpoint is PgBouncer in transaction mode, so
   raising the ceiling (≈ 20) is safe if the re-measure shows queueing; `DB_POOL_MAX`'s docblock
   says so. A wider fan-out, or a lower ceiling, needs this re-counted.
9. 🔴 **A row's state is keyed by athlete and day.** `DayScreen` keys its body on
   `profilePublicId/day`: the page moves between days on one mount and a workout has the same ids
   every week, so typed text, a failure or an un-tick token would otherwise carry into another day.
10. 🔴 **A rejected action is a `retry`.** The contract's actions never throw for a refusal, but a
    dropped connection rejects; `use-row.ts` turns that into "Couldn't save. Try again." so no row
    stays ticked over a save that never happened.
11. **Re-tick only when nothing new was typed.** After an un-tick the field keeps the old number; ✓
    with it unchanged calls `retickRow` (the same entry back), a changed or emptied field is a new
    `logRow`, because a re-tick restores the old numbers. A retry with different numbers mints a
    new `clientId`, or the server would answer with the first attempt's. **An entry id does not say
    the data has caught up** (a writer may revive an un-ticked entry, so a ✓ after an un-tick can come back with the same id): an
    un-tick holds until the data has shown the entry and then the set empty (a late refresh from
    before the un-tick shows the entry first), and the set shown logged after that is the truth
    (another phone's ✓, or this phone's whose answer was lost); a ✓ holds while the data still
    shows what it showed when the ✓ was sent; a Change holds while the data shows its numbers from
    before (the data's, or this visit's), and any other numbers are another phone's.
    🔴 **A tap kept during a save follows this rule too** (PERF-3 PR 3, C-P0-1; a wrong load is an
    injury risk): it is sent by `send`, from an effect once the save lands, so it reads the row as
    that render shows it, never the settling closure's; after an un-tick that is the old number in
    the field, so it re-ticks, and a changed field is a `logRow` of the typed numbers. Nothing can
    be typed over an un-tick in flight: the row's cells are text until it is quiet (invariant 22),
    so the un-tick's settle never overwrites typing, and its field comes back once, filled
    (`kept-tap.test.tsx`'s 🔴 test watches every commit for an empty one).
    **Across a reload** (Beta 1 L5, chunk 3a L1-1): a row whose read carries `unticked` opens with
    `textOf(item, unticked.values)` in its fields, once, at mount (a later refresh never overwrites
    the fields, so an un-tick another phone makes after this page opened is not filled in until a
    reload; tech-debt). No re-tick token survives a reload, so its ✓ is a new `logRow` of what the fields
    hold: untouched, exactly the held numbers. The browser walk is `e2e/day-page.spec.ts` "Copied reps and held numbers on
    real data" (L1-e), a copied set's held origin included. 🔴 **A held load in a unit the item no longer has
    is left out** (#962 E2, the frozen `rowWriteSchema` rule): `textOf` leaves that field blank,
    so it shows the prescription's placeholder and the ✓ stores the prescription's load in the
    item's unit (or is refused as `missing` where the prescription has no load); the row's own other-unit line names the load it dropped ("Logged as 25 pounds
    before the workout changed to kilograms. Tap ✓ to log 12.5 kilograms.", `readHeld`; once a load
    is typed, "Tap ✓ to log what you typed.", so the line keeps its length; maintainer
    2026-12-10), never "Tap ✓ to put it
    back". The
    seeded quantity sets `filledUnit`, so a unit change after the page opened clears it, as after
    an un-tick this visit. This is NOT H9 (invariant 14), which refuses an empty load only for an un-tick
    made this visit (`retypeFrom` reads the visit's override, never `row.unticked`).
12. **Read-only is `!writable`, a workout that left the week, or a `closed_day` already seen.** Such
    rows show what was logged as text, with no ✓, field or "Last time" (D33). A read-only row shows no
    message and no longer counts as "not saved": there is nothing left to retry. The count is an
    effect of the row's own failure, so a row that succeeds, reloads or leaves the page stops
    counting.
13. **A new Server Action module brings its own registry and test files**: moved to
    [day-writers.md](./day-writers.md) invariant 32 at Beta 1 chunk 0 PR 11, with the row actions.
14. 🔴 **Change never puts a load in the wrong unit.** The writer judges a Change in the unit the
    row was LOGGED in (`loggedRowUnit`, contract change C28), but this screen's field shows and
    sends the item's current unit, so **a load logged in another unit is never a field**
    (`changeableFields`; D44, Form 1, maintainer, 2026-11-18; 12d-iii): a weight × reps row offers
    its **reps only**, its load stays text in its own unit (`27.5 lb`) and is sent back unchanged,
    and `readAmend` judges that Change in the logged unit, as the writer does. A distance or count
    row logged in another unit has no reps, so it stays text. Every such row is explained, asking for no
    conversion (`DAY_COPY.otherUnit`): **once per exercise**, by a note under its heading that the
    logged rows' ✓ and fields point at (`OtherUnitNote`, kept for the visit once seen, D20's rule;
    #688 follow-up, maintainer, 2026-11-19; kept as is, "stays until reload", maintainer,
    2026-11-20), and by **a row's own line** (`OtherUnitLine`) only where
    its copy differs, an un-tick this visit, or where there is no note (the page's data lags on a
    first render, or the rows are in two other units). One rule, `rowUnitLine`, decides both what
    renders and what is referenced, so no description dangles. Change's reader
    (`readAmend`) fills nothing from the prescription: a blank, a non-number or an out-of-range
    number keeps **its own field's** logged number, and the row's other fields are still sent.
    🔴 **Nor does a ✓ after an un-tick** (H9, maintainer, 2026-11-18; 12d-ii): a row whose load
    was logged in another unit opens with that field blank (`textOf`), and an empty load there is
    refused as `other_unit` (`readTyped`'s `fillQuantity: false`, set in `use-row.ts`'s `press`),
    never filled from the prescription. D13's fill is unchanged everywhere else.
15. 🔴 **The ✓ never un-ticks a row whose press began during an edit.** Safari does not focus a
    tapped button, so a field's blur arrives before the ✓'s click and has already sent or reverted
    the edit; `use-change.ts` notes on pointer-down whether an edit was open, and such a click saves
    a change that is still open or does nothing. A keyboard press reads the row as it is.
    **A Change or Undo is sent once,** whatever reaches it before the row re-renders: the ✕'s press
    watch sends from a timer, outside React, so `commit` and `undo` check a ref (`amendInFlight`), not
    only the last render's `r.pending`. `revert` reads the same ref, so a ✕ in that gap never says
    "cancelled" over a save that then says "changed"; if that save then fails, the typed number
    stays with Try again and the ✕, which cancels on its next press.
    🔴 **The ✕ stays under the finger, and a cancelled number is never saved** _(maintainer, 2026-12-29)_.
    While the ✕ is pressed, the row's status line shows what it showed when the press began
    (`useChange`'s `status`), and its other buttons do nothing; the fields and the announcer do not wait.
    The hold ends with the press watch: at the click, on a scroll, or 400 ms after a lift with no click.
    Something outside the line (a message in a row above) can still move the ✕. Then no click comes, or it
    lands on what took its place, such as the next set's ✓; a finger that lifted within 16px of where the ✕
    was or is still cancels (`missedAt`), and that click is stopped. A scroll is not a move. The next press
    decides a lifted one at once (`onDown`), so nothing it does to the row or the page can change the answer. A ✕ that did not move keeps D43: dragged
    off or held long, the press is called off and the number is sent when focus leaves the row. ⚠️ A move
    just BEFORE the finger lands is not covered. jsdom has no layout, so a change here is checked in a browser.
16. 🔴 **A number that is not saved never looks logged** (invariant 10's rule for Change). Typed
    over, a field drops the green edge (`CHANGED_FIELD_CLASS`), the row says "Not saved yet. Was
    30 lb." with a ✕ (cancel), and **the row's ✓ looks un-ticked** (`useChange`'s `unsaved`: no
    `done` fill, `aria-pressed="false"`), so a filled ✓ never sits beside an unsaved number (the
    maintainer read one as "tap to save", 2026-12-16). Not keyed on `dirty` alone: the draft stays
    until a save's answer, and a save on its way is optimistic, as a first ✓ is, so the ✓ fills at
    the tap or the blur (dashed while sent) and stays filled; a refused save empties it again, a ✕
    or Escape fills it. A refusal that drops the draft (Reload's "Not saved. Reload the page.")
    fills it too: the field then shows the stored number, which the ✓ is honest about. Only the ✓
    changes: the card's tint and edge and the workout's count keep counting the row, which is
    still stored at its old number (invariant 26). A failed save keeps the typed number, says "Couldn't save. Still
    30 lb." with Try again and the ✕, and counts as not saved (a failed Undo does not count: nothing typed
    is lost). A saved Change shows its numbers until the page's data shows them too (the `amended`
    override in `use-row.ts`), and another phone's Change retires the line and its Undo. 🔴 **A Change
    or Undo sends the numbers the row shows (`seenValues`), and `applied: false` means another phone's
    are newer: nothing was saved.** `use-change.ts`'s `outOfDate` drops what was typed (or leaving the
    row would send it over them) and Undo's baseline, and the row says "Not saved. Another device
    changed this to 35 lb × 8." It is a line (`stale`), never `showError`: a row's message blocks
    Collapse and brings Try again. It goes on the next key typed or the next stored change. **A refusal
    by this phone's own number is not another phone's:** a save that landed with its answer lost
    ("Couldn't save"), then corrected, comes back `applied: false` with a number this row sent and never
    heard about (`unanswered` in `use-row.ts`), and is sent once more from there. **A drafted
    field that equals what is stored is not an edit:** when another phone changes that entry, each
    such field is dropped (`useChange`; a field really typed stays), never left to read "Not saved"
    over a number nobody meant, where a blur or ✓ would send it over that phone's (12c-iii
    follow-up). A tap elsewhere ends Collapse's claim on focus, even one that moves none (Safari). A failed
    save's "Couldn't save. Still 27.5 lb" gives way, on such a change, to the draft's own "Not
    saved. Was 35 lb", which names what is stored now; the typed number stays. **Such a change is
    said to a screen reader** by the page's announcer (never by the line, which is not a live
    region), only for a row that showed "Not saved" or "Couldn't save": "… was changed elsewhere to
    35 pounds, 8 reps. Yours isn't saved." while a field still differs, else "… is saved as 35
    pounds, 8 reps." (true too when this phone's own write landed with its answer lost). A row
    nobody here is changing, a number typed back, and this phone's own save (`saving`) stay
    silent. **The region holds one keyed node per sentence** (`announcements.ts`, `Announcer`'s
    `messages`): this phone's own sentences replace each other, so quick ✓s never stack, and
    another phone's change is said beside them for `ANNOUNCE_TOGETHER_MS`, whichever lands first.
    An added node is read alone where the engine honours `aria-atomic="false"` (a device pass is
    owed for VoiceOver and TalkBack); joining sentences in one node re-read the earlier ones (#786).

17. 🔴 **Today is read in the row actions and nowhere below**: moved to
    [day-writers.md](./day-writers.md) invariant 33 at Beta 1 chunk 0 PR 11, with the row actions.
    The page reads today too, from the same zone, to resolve the day it renders and hand it to
    `getDayPlan`, and never below that.
18. **No refusal marks the field.** The screen checks every number by the writer's own rule
    (`fillRowValues`) before sending it, so a refused ✓ or Change is never the typed number's
    fault: `bad_value` from the server means the item changed under the page, and offers Reload.
    A `closed_day` also fetches the page's data again, since a retried ✓ refused at the window may
    have been saved the first time (UX panel, 12b).
19. 🔴 **The day is pinned in the URL before a write, once midnight has passed** (12c;
    `pinDayBeforeWrite` in `day-screen.tsx`). On the bare path a ✓'s own revalidated render
    computes today again; after local midnight that is a new day, and the screen would remount on
    it mid-workout. So every action the screen hands its rows, and its Reload, first sets `?d=` to
    the viewed day when the URL does not already name it and the device's day is after
    `plan.today`. Pinning after
    the first write is too late (that write's response is the jump), and pinning always would open
    a stale tab on yesterday the next morning. The date line says "Yesterday ·" there (v12's label).
    ⚠️ `replaceState`'s first argument stays `null`: Next syncs its router only for a call without
    its own `__NA` state, so passing `window.history.state` would leave the revalidated render on the
    old URL. `e2e/day-page.spec.ts`'s PROBE test pins this, and fails if it breaks.
20. 🔴 **The page shows one state notice, never a stack** (12c; maintainer, 2026-11-17): the
    archived notice ("… Nothing new can be logged. Restore them in Group settings."), else
    "Coming up" on a future day, else the closed-day sentence, above the program line (D36). The screen
    adds none of its own except its `closed_day` callout, which says only what happened ("Not
    saved. This day is locked now."; "locked", like the closed-day notice, maintainer 2026-11-21),
    so it is true for an archived athlete too.
    "Not on a program." says "Bodyweight and practice log here." only on a writable day. On TODAY,
    an athlete on no program today with one from tomorrow reads "Starts on a program tomorrow."
    (`startsTomorrow`, D46): 🔴 only on today, since `canGoForward` is true on every past day and
    yesterday is writable.
21. **A future day is look-ahead, and only while on a program** (D32, plan §9). `dayNavBounds`
    sets both arrows and the week strip from `DayPlan.canGoForward`; `resolveViewedDay` passes a
    future `?d=` through and the page renders today instead unless the athlete is on a program
    that day, and never past today plus `LOOK_AHEAD_DAYS` (6, the rest of the coming week; D37;
    maintainer, 2026-11-17), past which a `?d=` renders today. A future day renders no Bodyweight or
    Life and no ✓.
22. **A write in flight looks pending and warns before the page is left** (maintainer,
    2026-11-17: "Warn + record"). A pending ✓ has a dashed border, `aria-busy` and "Saving…";
    `beforeunload` asks while any row's write is in flight. ⚠️ **Recorded gap:** iOS ignores
    `beforeunload`, and switching athlete is an in-app navigation no prompt covers, so a write
    that fails after the screen has gone is not reported; the row reads un-ticked when the athlete
    is opened again.
    **A tap during a ✓ or un-tick is kept, not dropped** (PERF-3 PR 3;
    [plan](../plans/perf-3b-page-rerender.md) → Amendment, PR 3). One slot per row in `use-row.ts`
    state: the last tap wins, and a tap that undoes the kept one clears it. A tap within
    `TICK_DOUBLE_TAP_MS` (300 ms, `lib/constants.ts`, on the taps' `event.timeStamp`s) of the one
    accepted before it is a double tap and is ignored **whether or not its save has landed**, so a
    fast double tap never un-logs a set (decided 2; "Always, as decided", maintainer, 2026-11-30:
    a deliberate un-tick inside 300 ms being ignored is the accepted cost). **L6's post-save grace**
    (Beta 1 § Delta 1, chunk 3a L1-5): a tap on a logged set less than `LATE_GRACE_MS` (700 ms,
    `soft-notes.ts`) after its Change **landed** confirms it and does nothing else, since typing a
    number into a logged set and then its ✓ is one gesture. One clock: the landing is
    `performance.now()`, compared with the tap's `event.timeStamp`. It is judged after the double
    tap and counts as the last tap; one grace per Change, none after a refused one, none for a tap stamped more than the grace before the landing, and nothing is
    said (UX review of L1-5: a second sentence would cut off "Changed 30 → 35"). RG06's tests are
    `late-grace.test.tsx`; the real browser's, `day-page.spec.ts` ("L6"). The ✓ is
    `touch-action: manipulation`, and a
    repeating Enter is cancelled at the key. A press during a **Change's** save is still dropped,
    keyboard included, and only then is the ✓ `aria-disabled`. **Until the row is quiet** (no write
    in flight, none kept) every tap flips the ✓, `aria-pressed`, the card's tint and the count at
    once; the dashed border, `aria-busy` and "Saving…" hold; the number cells are text (logged, or
    the muted kept style); the kept tap counts as a write in flight for the leave warning, "Done ✓"
    and Collapse; and nothing is said until it is quiet, when one sentence names the final state (a
    tap that only clears the kept one says nothing). **The kept tap is what the person asked the row
    to show** (`want`), never a toggle: a row that already shows it when the save lands (another
    phone's ✓ of the same set) sends nothing and says what it shows, so this phone never hides that
    phone's entry. **A refused save drops the kept tap** (`fail`). The row then shows what the tap
    asked for, so it does not count as "not saved" and never says "try again" (which would log
    what was just undone): a `retry` or `own_hidden` says "Couldn't confirm this saved."
    (`DAY_COPY.notConfirmed`), and every such refusal offers Reload. A tap that lands after a
    refusal's answer but before its render is the same case: `send` recasts the plain failure
    `fail` showed as a dropped tap's (one rule, `refusalShown`); after a `closed_day` nothing more
    is said at all (#845 review, P1-1 and P2-1). **A refusal is said only once the row is quiet**
    (`fail` sets `toSay`, never `day.announce`), so the recast is heard and the plain "try again"
    never is: one sentence, the recast's when its message differs, else the refusal's own. Like any
    sentence waiting for quiet, it is not said when a kept tap sends a new write first (that write's
    answer is the one sentence; `kept-tap.test.tsx`, #875 review P2-1), nor when the row unmounts
    before its effect runs. 🔴 **The page is never
    reloaded for it by itself:** offline, Next turns a failed refresh into a browser navigation,
    the browser's offline page replaces the screen and every row's typing is lost (review P1-1). A
    `closed_day` reloads as it always has. The recorded gap above is narrower for it: a tap no
    longer waits on the phone's own save to be accepted, but a kept tap is still lost if the screen
    goes before the save lands.
23. **The export control at the page's foot is the owner's** (FAM-1 export follow-up,
    [plan](../plans/fam-1-export-owner-only.md) PR B). `components/profiles/export-control.tsx`
    holds its three states for both surfaces (this page and a settings row): the link, the
    no-history reason (decision N3), or nothing for a login that is not the household's owner. The
    page reads `householdState().canExportAthletes`, a boolean, never the role.
24. 🔴 **A finished part folds only when the person arrives to it** (12c-iii, D38; plan
    [`fam-1-12c-iii-collapse.md`](../plans/fam-1-12c-iii-collapse.md)). `useCollapse(finished)`
    reads `finished` once, at mount: a reload, another day or athlete and back, or opening the page.
    What is finished during a visit stays open, so nothing moves under a thumb; it opens by itself
    when it stops being finished, or turns busy (a backstop: **nothing is ever busy behind a
    line**, so a tap on the line always finds Collapse offered). **It is page state, stored nowhere.** Finished is every row logged
    as the rows show it (`shownProgress`, invariant 26) and **no save in flight that can change
    whether it is done** (a prescribed set's ✓ or un-tick; maintainer, 2026-11-30: only a save that
    can change done-ness holds it, so a bonus set, a listed extra or a removed item never does)
    (PERF-3 1b, decided 1: "Done ✓" and Collapse arrive when the last save settles; the count's
    width is reserved, `min-w-[10ch]` since PERF-3 PR 3, so a count between the tap and the settle
    never wraps the heading that "Done ✓" did not: ten characters hold the widest a workout can
    reach, "600 of 600", `MAX_WORKOUT_ITEMS` × `MAX_SETS_PER_MOVEMENT`; `4.5rem` held two digits
    only), none failed, on a day that can be logged, so a closed day, a future day and an archived athlete
    never fold. **The body is hidden, never unmounted** (rows hold typed text and un-tick tokens).
    "Collapse" is **never offered while the part is busy**: a write in flight, a Change typed
    (`useChange`), an added set never ticked, or an un-ticked extra set whose fields differ from
    what the un-tick left, one field of two cleared included, all empty not (`typedOver`, `use-row.ts`;
    both from `set-table.tsx`), each reported through
    `setRowBusy` **under its own key** (`rowKey`, `rowKey/change`, `…/extra`): one source's cleanup
    must never end another's (#773). Focus goes to "Collapse" after a tap on the line and to the line after "Collapse";
    when either control goes by itself while focused, to the part's name. A focused Collapse that
    turns held hands focus to the name too, whether the button keeps it (jsdom) or a browser drops
    it to the page when it is disabled (`useCollapse` records that Collapse was focused last). **An item's card that
    goes while it holds focus** (a refresh removed its prescription, which keys the card) hands it to the workout's name too, **without scrolling**
    (`cardRef`), only if focus is then nowhere. An item going does not remount the others, so their typed numbers stay:
    ungrouped cards are keyed in one list (`flatMap` in `workout-card.tsx`), a superset's box by a name of its own
    (`superset-boxes.ts`), never by its group, whose key a later pair can be given. **The box is the visit's:** a pair
    that loses one, or is unlinked, stays in it, drawn plain, so no card is remounted. ⚠️ The data still decides order
    and grouping: a card linked, moved or split away from most of its box's cards is remounted, and so are two single
    cards newly linked. **A set the program cuts
    while its row holds focus** hands it to the exercise's own name (`rowGone`, `set-table.tsx`): the nearest
    named thing still there. Never to another set or "+ Add set" (typing would land in the wrong set; Enter
    would log one, or put the set back). It says "Set 3 of Push-ups is no longer in this workout.", except
    while that set's ✓ is saving (it may come back logged) or once the day is read-only. **A number field that
    goes under focus while its row stays** (another phone logged the set, or un-ticked it) hands it to the name too
    (`useControlGone`, `use-name-focus.ts`; set rows and single rows), never to the ✓ (Enter would un-tick that
    person's set) or the new field, and says what is stored (nothing when only the exercise's unit changed). So does **"Remove set n" going by itself**
    (`removeGone`). **Undo, the ✕, Try again, Reload, the ✓ and "+ Add set" do the same** when a refresh takes
    one away under focus. Each is its own component (`CardButton`, `CancelSlot`, `WritableTick`), because the
    hand-off runs as the button unmounts. Undo and the ✕ are keyed in `RowStatus`, so a message coming or going
    beside them keeps the same button, and a press on it if the button does not move. On a narrow row the
    message wraps the buttons under it, so its going would move the ✕ 48px: the line holds still while the ✕
    is pressed (invariant 15). ⚠️ Undo is not held and moves at every width, so a tap on it can be lost. A status button's going says what is stored, or that a number still typed
    is not saved, but nothing when `useChange`, this phone's own save or its refusal has just said it; the ✓ and
    "+ Add set" say nothing. A typed number is never sent by the hand-off. ⚠️ Because the name takes focus, a single row's Change container (`changeRowProps`) starts below
    the heading: with the heading inside it, a tap on the name would not send a typed Change. The other hand-offs
    announce nothing: the focused button says it. The region keeps the bare name in both states.
    **A removed item is keyed by the logged entries it has held this visit, never by its movement**
    (`removedSoFar`): one movement can be removed twice in a day, and two items on one key kept the day from
    opening. Un-ticking its first set must not change its key. **Removed items keep the order this visit first saw
    them in**, after the live ones, listed or dropped: an un-tick must not slide another card's ✓ under the thumb.
    **Bodyweight and Life** (PR 2) fold through `CollapsibleSection`, which keys itself on athlete
    and day (the page does not remount on a change of day): Bodyweight with exactly one weight,
    Life with every shown item logged, on a writable day. Their busy is `useSectionBusy`: the amend
    editor open or saving, or the island's alert shown. Life's summary is the line's wrapping
    detail; Bodyweight's weight is its count. **A section's Collapse slot comes and goes during a
    visit**, unlike a workout's: it comes with the first log (the heading row grows to 44px, about
    16px) and goes with a clear. Accepted (lane C, 2026-11-20): at that moment the form becomes the
    receipt, or the receipt the form, which changes the section's height anyway, and a slot reserved
    on every unlogged section would cost each a taller heading on every visit. A workout keeps its
    slot from the first ✓ because nothing else in its card moves. Folded, a workout is one line in
    its band (invariant 27); the band and the heading's top line change none of the above.

25. 🔴 **The page's title is its day, never its athlete** (`dayTitle` in `day-nav.tsx`, from
    `generateMetadata`; D8). Next's route announcer reads a title that CHANGES, so paging days and
    arriving are USUALLY announced ("Tomorrow · Sat, Nov 21"). From 300 days back the title and the
    date line carry the year ("Sun, Nov 9, 2025", `pastDayShort`), as "Last time" does. ⚠️ **Best-effort, not guaranteed:**
    the title streams in after the tree commits, and when it is late the announcer reads the
    `<h1>`, the athlete's name, or (title still stale) says nothing (tech-debt "The route announcer
    sometimes says the athlete"). **So the day nav says the day itself:** `day-nav-live.tsx` writes
    `dayTitle` to a polite region `DAY_ANNOUNCE_DELAY_MS` after a page turn (never on arrival), and
    keeps focus on an arrow pressed into a date bound (an `aria-disabled` button since 2026-11-30),
    and after the Today link (L14) moves focus to today's cell and says nothing more.
    A double announcement when Next is right is accepted; whether the two are heard in order is the
    device check that entry still owes. Two
    athletes on one day share a title, so switching between them is silent (accepted, 2026-11-20).
    The page and `generateMetadata` share one `cache()`d `resolveDayView`, so the title names the
    day shown after the look-ahead fallback. `e2e/day-page.spec.ts` asserts the TITLE, never the
    announcer's text, which is racy.
26. 🔴 **A set card's "all done" look and its workout's count follow what the rows show, at the
    tap** (PERF-3 1a and 1b; [plan](../plans/perf-3b-page-rerender.md) → Amendment, PR 1). Each row
    reports whether it shows logged, one report with two readers: its `SetItem` (`onShown`, a
    sibling of `onMessage`: the tint) and the day (`setRowShown` on the context, kept in `DayBody`
    by `useReports`, keyed by `rowKeyOf`: the count). **What makes it correct is a layout effect in
    `use-row.ts`**: after every commit it reports what the row shows when that differs from the last
    report, before the paint. `start` (a ✓ or un-tick begins) and `fail` (a refused ✓) also report
    in the batch that changes the row; that only saves a render pass (the Profiler tests in
    `set-rows.test.tsx` pin it). A refused un-tick is left to the layout effect on purpose: its
    "logged again" then lands in the same render as the row's message, which `SetRow` also reports
    from a layout effect, so the card is never tinted under a message. `allDone` reads each report,
    or the row's prop where there is none; a row that leaves drops its report, and its write
    settling after that reports nothing. No tint while a row shows a message, as before. A single
    row's card already tinted from its own state (`item-card.tsx`).
    **The count** is `shownProgress(workout, workoutKey, shown)`, passed to the memoised
    `WorkoutCard` as `done` and `total`: the page's `progress`, with each report compared with the
    row's prop at render (never a stored delta, so the page catching up counts nothing twice); only
    items with a prescription count; a row the page does not list counts in `done` and `total`
    while it reports logged; a listed extra set (`set > prescribedSets`, the contract's field) leaves
    `total` with its un-tick, as the page drops it. A row the read lists as `unticked` (held numbers,
    no `logged`) is not done: it is out of `done` until its ✓, and stays in `total` (`unticked-reload.test.tsx`). **"Done ✓" and Collapse wait for the last save**
    (decided 1): `start` reports the ✓ or un-tick in flight in the tap's batch (`setRowPending` with
    its kind), so the heading never reads "Done ✓" for a commit while the save that made it done is
    going; `saving` (computed in `shownProgress`'s loop: a ✓ or un-tick of a prescribed item's row
    within its prescription, never a Change, an extra or added set, or a removed item's row;
    maintainer, 2026-11-30) is separate from `busy`, which still holds Collapse for any write. No new live region and
    no new sentence. The server's answer still corrects everything when it lands.
    **The preview's fake** reads `prescribedSets` too (program-contract.md invariant 13): an
    un-ticked set past the prescription drops its row there as the real read does, so the preview's
    count agrees with the page's.
    **What the shown state and the kept tap are not:** the shown state is booleans, one per row, in
    React state inside `SetItem` and `DayBody`; the kept tap (invariant 22) is one slot per row in
    the row's own state. Neither is module-level or in the day context value (only the stable
    setters are); the shown state is written only by a row's report and read only by `SetItem`'s
    `allDone` and `shownProgress`. The kept tap is written by its row's `press`, `send` and `fail`
    (which drops it), and read by what the row shows, its `busy` (which `amend` and `press` check),
    `press` (a tap clears it or keeps one), the effect that hands it to `send`, and `send(kept)`,
    whose comparison of `want` with what is stored decides **whether** a write is sent. 🔴 **The
    last tap wins: the SLOT is read as it is now, what the tap toggles is what is on screen.** The
    slot is read through `keptNow` (its mirror) in `press`, the effect and `fail`, because a tap can
    land after a write starts or lands and before the next render (#845 review: RACE2 re-ticked an
    old load, P-e dropped a tap). What a tap toggles is the committed render's `logged`, never
    `report`, which `fail` moves before the commit (F1: a tap on a ✓ still shown ticked after a
    refusal re-sent it). `fail` drops the slot with `keep(null)` in the batch that shows the
    refusal: the kept tap asked for what the refusal leaves, so kept any longer the row would look
    busy under its message and the tap would reach the effect (F2). A kept tap that finds the row
    already showing what it asked for says what the row shows, except over a refusal the row is
    showing. `kept-tap.test.tsx`'s interleaving matrix holds it: each first write, answered or
    refused, with taps while it is held, once its answer is in but not yet shown, at its landing
    commit, inside the kept write's call and after, ends as the last tap asked. It never reloads the page.
    Neither decides a write's numbers or is read by Clear or a notice, and `refresh()` stays
    in every row action. It is not option B's store: a new reader needs the plan amended first.

27. 🔴 **A workout is a band, and its heading carries its time and program** (tech debt, the
    maintainer's fix of 2026-11-30 for workouts that ran together on a fast scroll;
    [plan](../plans/td-day-section-bands.md)). **The band** is `WORKOUT_BAND_CLASS`
    (`lib/constants.ts`): the `band` token's surface, a hairline above and below, and `-mx-4 px-4`
    that bleed through the page's side gutter on a phone, so it costs no width at 360px (item cards
    keep 302px inside, the set table's Previous column 98px). Its `-mx-4` and `px-4` must equal
    `PAGE_GUTTER_CLASS`'s `px-4`, and its `narrow:-mx-2 narrow:px-2` the gutter's `narrow:px-2` (R10:
    at or below 20rem); `app/band-tokens.test.ts` compares them, and `expectBand` in `e2e/day-page.spec.ts` measures
    the band at 320, 360 and 820px. From `sm:` it sits
    inside the gutter, rounded and bordered all round; under forced colours its top and bottom
    borders are 2px, since the fill is gone. Item cards are `bg-background` (`CARD_CLASS`), so the
    un-ticked ✓ and the fields stay flush with them; "N not saved" sits on a `bg-background` chip,
    since `destructive` is 4.31:1 on the light band. **The heading** (open only): a top line with
    the slot's label (`text-foreground`, uppercase, above "Superset A") and, when `DayScreen`
    passes a `programName` (more than one program that day), the program; then the `text-xl` name.
    🔴 **The `h3` is named by `aria-label`, the parts it shows joined by ", "** (`headingLabel`:
    "Before practice, Kids S&C, Morning habits"). From its content Chromium reads the uppercase
    transform and pads the block spans ("BEFORE PRACTICE , Morning habits"), the trap
    `CollapsedLine` records. **The region is still named by the name's own span** (`id={headingId}`,
    the focus target of invariant 24), so `programRowCard` in `e2e/steps.ts` and every
    `getByRole('region', { name })` read the bare name. The folded heading holds only its line.
    **Below 640px the count and Collapse sit on their own line under the heading**, at the right,
    for every workout: the heading has the full width, a name's length never decides where Collapse
    is, and "N not saved" arriving fits the line instead of wrapping the row under a thumb (in a
    `compact:` band it sits under the count: invariant 31). It
    costs about 38px a labelled workout on a phone. From 640px they sit beside the name
    (`sm:items-baseline-last`). The ratios are pinned in `band-tokens.test.ts`, with `band` in the
    muted-text and focus-ring grounds; `e2e/day-page.spec.ts` measures the bleed, the slot's line,
    the 820px inset and the forced-colours border.
28. 🔴 **The day nav keeps its shape at a larger root text size, and its skeleton reserves it**
    (td: the arrows' row at 200% text; the skeleton's height off today). Two rules in
    `day-nav.tsx`, one in the skeleton:
    - **Only what is not text is in px:** the arrows' minimum width (`NAV_BOX_CLASS`,
      `MIN_TAP_TARGET_PX` as a literal) and the row's 8px gap. Their height stays rem, so at
      `html { font-size: 200% }` the arrows are 44 × 88 and the date has 192px at 360 and 152px
      at 320, over its longest word; it may break a longer word as a last resort (`break-words`).
      In rem, the arrows were 88px wide and pushed › off a 360px screen.
    - **The arrows sit at the top of their row** (`items-start`, the date `self-center`): today's
      long date wraps to more lines than other days at large text, and paging must not move an
      arrow (L14's rule, now at 200% too). ⚠️ **What is below the arrows still moves at 200%:**
      today's date is about four lines (~160px) against the arrows' 88, so the strip sits ~72px
      lower on today than on other days, and the skeleton's 88px bar under-reserves today by as
      much (arithmetic, not measured). At 100% the long date is two lines inside the 44px row.
    - **The skeleton draws the Today row for a URL with exactly one `d`**, as `viewedDayParam`
      reads it (`DayNavTodayRowSkeleton`, pathname-gated like `RememberedSwitcher`). It cannot
      validate the date (no zod on a client route) or know today (the tz cookie is the route's),
      so a stale `?d=` that resolves to today lands 52px (more at larger text) shorter than its
      skeleton. Whatever navigation shows the skeleton, it reads the URL being opened. Not seen on
      a page turn (‹ with its request held kept the old day); a prefetched strip tap is unprobed.

    `e2e/day-navigation.spec.ts` holds a navigation into `?d=` and measures the skeleton against
    the landed nav, and checks the arrows at 200% text at 360 and 320px, today against yesterday.
    Both that check and L14's measure each arrow's `y` from the nav's top (`fromNavTop`): the
    switcher above the nav lists the household the whole suite shares, so the nav itself can move
    between two loads.
    ⚠️ **`200%` here is a root font size** (a browser's text-size setting), not iOS Safari's page
    zoom, which narrows the viewport instead. The set tables fit at 200% too since L1-6
    (invariant 31).

29. 🔴 **A moved workout says where it went, and Move day keeps its place** (Beta 1 P4, crossing 1;
    chunk 3a L1-3, [plan](../plans/beta1-g1-3a-day-page.md)). Live since chunk 2w
    2w6. Each piece shows only when its read key or slot is there:
    - **`DayWithMoves`** (`app/p/[profileId]/move-day-control.tsx`) wraps `LiveDayScreen` with one Move day
      sheet for the day, so a card that leaves with the re-read takes neither the sheet nor its focus
      with it. The control shows for an athlete who is not archived, on a day whose read lists
      `occurrences`, and only for a workout some day in reach does not already have, on a program that does
      not end today (`offersMove`): the write refuses a day past the program's last one.
    - **The sheet's code never loads with the page** (`moveDaySheet`; PERF-1): on idle once
      a card offers Move day, or at the tap. ⚠️ Import `MoveDaySheet` there by type or `import()` only.
      A tap before it lands says "Opening…" and keeps focus; a tap or focus elsewhere ends the wait (a
      scroll does not), and only the latest tap opens or speaks. A failure, or `SHEET_WAIT_MS`, is a line
      BESIDE the button, inside the card's 44px line, so no row moves under a thumb (at 200% text on a
      360px phone it wraps, and they do).
      ⚠️ A day before yesterday shows no card for a workout nobody started, so a workout missed two
      to seven days ago is moved from **today's** page: one button, "Move a missed workout…", above the
      first card (P3, `missedControl`), over the same sheet. `missedOccurrences` is the one list behind
      the button and the sheet. It leaves out a program the athlete is no longer on, or that ends today, whose moves the
      write refuses, and a workout already on every day in reach. A closed day in the window says
      where to look (`MISSED_ON_TODAY_NOTICE`), without claiming anything was missed. ⚠️ Taken off and
      put back on the same program inside the week, the earlier start's workout is still offered and
      refused. ⚠️ A week has no dates, so a workout added to Monday on a Wednesday reads as missed on
      Monday; the write agrees, and moves it.
      The missed button opens the sheet by the same rules as a card's (`useOpenOnDemand`, one hook
      for both, sharing the tap count), with two differences: while it waits it reads "Opening missed
      workouts…" (its words are its name; no card heading says what opens), and on a phone its
      failure line wraps under it rather than beside it, which moves the cards down one line.
    - **The old day** lists `DayPlan.movedAway` above the rest line and the cards, in ONE notice box
      (`MovedAwayNotice`), and a program with a move away is not resting: no "Rest day", "No
      workouts logged" or "Coming up" beside it (`day-notices.ts`). The line ends with the
      reason when there is one (`MOVE_REASON_LABELS`), as the new day's does; who moved it is never shown.
    - **The new day:** "Moved here from …" names the workout's own day (`firstDueDay`), never a
      chained move's middle day (`fromDay`), whose page lists nothing about it. The page says it
      (`movedHere`), and the old day's "moved to" line and its Go to link, with `dayOnPage`
      (`lib/date.ts`): the year when the heading has one, decided once from the page's day so its
      lines never mix forms; the link's date has no ordinary space, so it breaks before the date,
      never before the year. It is a `<p>` beside the name, outside the `<h3>` (whose
      `aria-label` would silence it), and describes the region. The heading row is marked
      `data-workout-header`; tests find it with `headingRow`, not the `h3`'s parent.
    - **The Move day line** renders the page's one `moveControl` in each card with a live id, in
      `WorkoutOccurrenceContext` (`firstDueDay`: the move's, else the page's day). Once the workout is started (a row logged or un-ticked; RG38) the line says why it stays (`DAY_COPY.stays`) **in the same `min-h-11` box**, and stays so for the visit (`useStarted`); a prescribed set's ✓ in flight shows it too but is not latched, so a ✓ that fails brings the control back. **It latches on a row's landed write**, which each row reports once (`setRowStored`, `use-row.ts`'s `stored`), never on what a row shows: an extra or added set's ✓ never sets `saving`, so latching on the shown ✓ kept Move day hidden after such a ✓ failed (L1-5). Typing is not starting: a typed number never swaps the line (UX panel, invariant 24).
    - **The line after a move, with Move back** (L1-3b, P2): the section provides `DayMoveContext`
      (`use-move-toast.ts`); the integration's wrapper passes its `moveWorkout` (the day's, pinned)
      and `onDone` to lane P's sheet. On `onDone` the section shows its own sentence above the
      moved-away line, not the sheet's, and **focus moves to it** (a named group, `move-back-line.tsx`):
      the card the sheet opened from has left the day. Move back is offered by `moveBackDay`
      (`move-back.ts`, the contract's rule; the program page's toast should import it): a move
      home's only from the re-read's matching `canMoveBack` (in `movedAway`, a card's `moved`, or
      `occurrences`, where a move of another day's occurrence shows), so its button arrives with the
      refresh; a plain one never to a past day, past the horizon, or outside the missed-move window.
      A Move back keeps one `clientId` across a dropped attempt, whose sentence is announced with
      focus left on the button; every other answer takes the button away and focuses the line.
      No timer; it goes when the day changes or the next move replaces it; a day ahead takes no ✓ and still offers it.
      `DAY_COPY.moveLine` takes ISO days and `today` and says them itself, as the program page's
      lines do: "on" before a date only ("is back today"), "set for" a day a workout keeps. A day
      before today has its own words ("was moved back to yesterday", "stays on yesterday"): a missed
      workout's Move back goes to one. An `ok` whose two days are one says it is already back and
      that nothing changed (`backElsewhere`), never who moved it: this phone's own move, landing
      after Cancel, answers the same way. Move back's answers are
      worded again each render, so one left open past midnight never calls yesterday "today"; the
      sheet's own line (a stale answer) comes finished and keeps its words.

30. 🔴 **Extras: each control waits on its member, and focus is handed, never pulled** (Beta 1 L11,
    K9; chunk 3a L1-4, [plan](../plans/beta1-g1-3a-day-page.md) § L1-4). `ExtrasSection` lists
    `DayPlan.extras` as the read gives it (since chunk 2w 2w8, live) and adds
    nothing ahead of a read: each write's action re-reads the day, as the row writes do.
    - **"+ Add an extra"** shows only when `actions.addExtra` AND the `loadItems` prop are handed in,
      the day is today and writable, and `onProgram` is `yes` (K9's `not_scheduled`). Where both
      are handed in and Add is not offered on a day that is open or coming, one why-line says why
      (yesterday, a future day, today off a program); a locked or archived day gets none. **Remove**
      needs `removeExtra` and a writable day; **Undo**'s button needs `restoreExtra` and a writable
      day (a day that closes keeps the "removed" line, with no button). `pinned()` in
      `day-screen.tsx` passes each extras write through only when it is handed in.
    - **The items load on the first tap of Add, never with the page** (board
      `lane/feat-extras/split`): `LiveDayScreen` binds `loadListedItems`, which reads `GET /programs/items`;
      a prop would send several hundred rows again with every ✓. The read and the sheets' code are
      waited for together, at most `ITEMS_WAIT_MS`; either failing is one line under the button, and
      the next tap tries again. The picker opens by itself only while the person has not tapped or
      focused anything else; else "Items are ready" is said. A list is kept for the visit, and read
      again after a `not_found` or a `bad_value`.
    - **`LiveDayScreen` keeps the screen once shown** (keyed by athlete and day): off a program,
      Remove on the only extra re-reads a day `dayPageView` would not show, and its Undo with it.
    - **One Remove or Undo at a time:** while either saves, every Remove waits, and an earlier Undo is
      off the screen until the answer. An Add still sending after its sheet closed holds neither, and
      leaves a later Remove's Undo alone when it lands.
    - **A kept `clientId` whose extra is hidden:** an Add whose answer was lost keeps its id for the
      retry. If that extra was removed since, the writer answers the hidden one (`hiddenAt`), and the
      sheet sends once more with a new id: an Add is never said to have landed when nothing did.
    - **Closing the details sheet never stops a sent Add:** Cancel reads "Close", the opener reads
      "Adding {item}…" until the answer, and a failure shows under it. An Add that lands after a
      close moves no focus.
    - **Midnight** (`pinDay`, the device's day against the day it opened on): checked at the tap on
      Add, when the items load, and on a `closed_day`. Only Add goes, with a line in its place; yesterday's extras
      keep Remove and Undo. A day closed any other way closes whole (`closeDay`).
    - **A write that succeeds asks for no second read:** the action's own `refresh()` brings the day
      back, as after a ✓, and a client refresh that fails becomes a full page load. `reload` is for
      the Reload buttons and an Add that met midnight.
    - **What is typed:** a duration in minutes, stored in seconds; a distance with its unit picked
      beside it (none is preselected, which the privacy notice relies on; an empty Sets is one set); a
      count is stored in `count`, whatever unit its item has (`extraUnit`); a lift says its weight is not logged.
    - **Two sheets, never at once:** the picker closes on a pick and the details sheet opens once
      the picker's history entry is gone (`afterSheetEntry`, at most 400 ms); "Change item" goes back
      the same way. Opening the second before the first's `history.back()` lands would let that pop
      close it (`sheet.tsx`, one open sheet at a time).
    - **Focus** (the plan's table): Add → the new card (`li tabindex=-1`) once it is listed, the
      result said from the sheet's `onReturned`; Cancel → the opener; Remove keeps focus
      (`aria-disabled`) for the round trip, then Undo; Undo → the restored card; Undo withdrawn
      under focus (a refusal for good) → the Extras heading (`tabindex=-1`); a `closed_day`, to
      Remove or Undo → the day's closed notice (`closeDay`). A hand-off is made only while focus is
      "nowhere" (`isNowhere`) or inside the section. A field error in the details sheet moves focus
      to its field once the error is committed (`flushSync`), so the field is described by it;
      where focus is already on that field (Enter in it), the footer's live message says it.
    - **Undo** is for the last extra removed, until the next extras write (another
      Remove, or an Add answered with its sheet open) or the page is left (`DayBody`'s key). A retry resends its `clientId`. An Add
      withdraws it in `added`, from the details sheet's `onReturned`, which Radix runs in a
      `setTimeout(0)` after the close: for that tick the new extra is listed beside the old Undo,
      under the closing sheet. A test waits for focus on the new card, never for the list
      ([lessons](../lessons.md) → Vitest / RTL).
    - **On a full day (`MAX_DAY_EXTRAS` listed) Add stays**, described by the line under it that says so:
      hiding it would close an open sheet when another phone adds the last one. A tap says the line and
      reads the day again. Refused in the sheet or on an Undo (`limit_reached`), the words come with no
      Reload, because the action has already re-read the day, and the Undo keeps its button: there may be room
      later. An Undo's words name adding it again only where Add is offered.
    - **Yesterday's limit is said at the button:** where `whyYesterday` shows, each Remove is
      described by it (Q8; panel U3-S1').

31. 🔴 **The day page fits 320px at 200% text: a card lays out by its own width** (Beta 1 L16's
    layout; chunk 3a L1-6, [plan](../plans/beta1-g1-3a-day-page.md) § L1-6). Every item card
    (`CARD_CLASS`), each workout band and each folded line is a CSS container (`@container`), and
    two container variants in `app/globals.css` lay their parts out by that box, never by the
    screen: `compact:` (below 17.5rem) and `two-line:` (below 8.4rem + 60px). **Why a container,
    not the `narrow:` media query:** the parts mix rem (text, fields) with px (the 44px ✓, the 6px
    card padding, borders), so a viewport rule missed 150% text on a 360px phone, page zoom and a
    superset's inset (UX panel, L1-6). The thresholds are rem, so they still follow the text size.
    `narrow:` keeps the page-level rules: the gutter (R10), the card's 6px side padding, a
    superset's rule with no inset, the folded line's 0.5rem padding.
    - **`compact:` set table** (`set-table.tsx`): Previous's column goes to zero width with its text
      `sr-only`, and Previous shows under the set as "Previous: 25 lb × 8" (`aria-hidden`; none
      when there is no Previous). It sits after the set's status line, so Change's ✕ stays under
      the ✓ (whether it should sit above the row is board#83, open). Fields are sized for their widest value in their own 1rem text
      (`1012.5` 3.2rem, `1000` 2.4rem, plus 0.5rem of padding and a typed-over 4px border). The ✓
      column takes the spare width, with its ✓ 44 CSS px wide (`TICK_CLASS`) at the right edge and
      8px kept before it (D13). The Change ✕ has no inset there and is the ✓'s 44px wide.
    - **`two-line:`** the Set column goes to zero width too (its number `sr-only`), and "Set N"
      shows on its own line above the set's fields (`aria-hidden`). To assistive technology it is
      still one row per set, at every width (board `lane/day-page/narrow-set-row`; native table
      display throughout, so no explicit roles are needed).
    - **The arithmetic**, at 320px with 200% text (root 32px): page 320 − gutter 2 × 16 = 288 = the
      band's inner width → card 288 − 2 × 6 − 2 border = 274 content (272 inside a superset's
      rule). One line in `compact:` is Set 1.75rem + load 3.7rem + 4px + reps 2.9rem + 4px + ✓
      52px = 8.35rem + 60px = 327px: more than 272, so two lines. On a 360px phone at 200% the card
      is 314px, also two lines; at 390px it is 344px, one line. Two lines need 6.6rem + 60px = 271px
      ≤ 272. With normal text nothing changes at 360px and up (a card is 302px = 18.9rem); at 320px
      the card is 290px = 18.1rem, so the table keeps its one-line layout with 6px card padding.
    - **The workout header** (`workout-card.tsx`): in a `compact:` band Collapse always sits on its
      own line under the count, right-aligned, so "N not saved" arriving never wraps Collapse and
      moves the rows (invariant 24). This costs one reserved line per workout at large text.
      "N not saved" is not on the count's line there: it sits, on one line, at the top of
      Collapse's slot, which is empty while it shows (`chipInSlot`: `finished` needs `notSaved ===
0`, so Collapse is held). Beside a two-digit count at 320px with 200% text it wrapped the
      count's line, and the header grew 264 → 304px (#1049's row; measured 2026-12-27).
    - **A single-value card** (`item-card.tsx`): "Last time" takes its own line, and the field, unit
      and ✓ go under it at the right. With nothing to say, the spacer is hidden, so it costs the line no gap.
    - **A folded line** (`collapsed-line.tsx`): in a `compact:` line the parts stack in a grid: the
      tick and the name, then the detail across the full width, then the count with ▸ at the
      right. Bodyweight's folded detail is its change line again (L12; held back by #1010 until
      this layout), proved at 320px and 390px with 200% text in `e2e/bodyweight-receipt.spec.ts`.
    - ⚠️ **Known limit, a trade-off of one row per set:** explore-by-touch (VoiceOver, TalkBack) on
      the seen-only "Set N" and "Previous:" lines says nothing, because the cells that carry the
      same text are `sr-only` in zero-width columns. Swiping through the row reads all of it.
    - **A read-only day's logged values take the same compact widths** (`fieldColumnClass`): left
      to share the spare width with the ✓ column, a logged `1012.5` needed 109px in a 91px cell at
      320px with 200% text (L1-7).
    - **The browser check** (`e2e/day-page.spec.ts`, "the day page at every width…", L1-7): every
      day fixture on the preview route at 390px and 320px, with the browser's text at 100% and at
      200% (Chromium's own setting over CDP: `setDoubleText`, checked by `expectDoubleText`, in `e2e/contexts.ts`); a named wide set at 820px
      and 1280px. Per state: no sideways scroll, each set table inside its card's content box, each
      cell holding its content (a zero-width cell only with screen-reader-only text), each control
      44px wide and tall, at 200% nothing past a card's edge, and each folded line's name at least
      8 characters wide or its longest word whole (a name broken a letter per line overflows
      nothing). It asserts the layout each size
      gets ("Previous:" lines at both 200% sizes, "Set N" lines only at 320px with 200% text, and
      neither at 100%), types the widest values into every field (a typed-over Change field
      included) and into Add an extra's sheet, asserting each still holds its value before it
      measures, and runs a failed ✓ (the heading row as tall as before, and at 200% "1 not saved"
      in Collapse's slot), Remove then Undo, and a closed day with `1012.5` written into
      its logged cells, one with the other weight unit's code (`1012.5 kg` under a lb column) (a CSS probe: no reachable
      closed day holds one; board day-page-11), re-counted after the measurement. Each state is measured only
      once React has hydrated it (its internal `__reactFiber$` key on every control and cell;
      `expectHydrated` in `e2e/contexts.ts`, shared with the setup screens' spec). The
      failed ✓, the copied sets' ✓, Add an extra, Remove and Undo tap again until their effect
      shows, and a step that hangs fails after 17s, so the other states are still reported. ⚠️ Not reached: the line after a move (no
      Move day control on the preview until the move integration).
    - **A copied set's "as set n"** (invariant 32) is its own `text-xs` line under the logged reps,
      breaking only after "as": the reps column's content is 52px (`w-14` less `px-0.5`), or
      2.9rem at `compact:`, and "as set 12" at 12px Geist is about 56px, wider than either. The
      space in "set 12" is a no-break space, so the number never leaves "set". The walk ticks a
      copied set and measures it.

32. 🔴 **An empty reps field copies the set before, by the writer's own rule** (Beta 1 L4; chunk 3a
    L1-2, [plan](../plans/beta1-g1-3a-day-page.md) § L1-2). **Off unless the page passes
    `copiesReps`** (`DayScreenProps`): the live page passes it since chunk 2c, whose commit
    also made its writer copy, so what the screen shows is what the ✓ stores; the preview passes it,
    since its fake copies too. Never set or drop it apart from the writer's copy.
    - **One rule:** `rowCopy` (`@mat-plan/shared`, value-origins.ts) over the rows **as the writer
      will hold them**: each set row reports the reps it has saved or in flight (`useRow`'s
      `saved`) to its `SetItem` (`useReports`, a layout effect, only where the page copies), so a
      fast ✓ on set 3 while set 2 is still saving copies set 2's, a Change in flight included. 🔴 Never what a tap kept behind a
      save shows: Server Actions run one at a time in the order sent, and a kept tap is sent after
      the answer, so set 3's ✓ reaches the writer before set 2's kept un-tick (#1066 F1). A row
      with a write or kept tap and nothing saved reports `busy`. When a ✓'s stored reps differ from
      the predicted ones, the row claims no source.
      `readTyped` fills with `fillRowWithOrigins`, the writer's fill, and predicts `copiedFrom`
      from its origins, an un-ticked set's held origins included (L5).
    - **The copy is a placeholder, never a value, and is never sent:** typing "10" gives "10", and
      an empty ✓ sends no `reps` key (the writer fills and marks it `copied`; a sent number would be
      `typed` for good). Muted with `placeholder:text-muted-foreground` (AA on the card).
    - **Said:** each empty reps field is described by a hidden hint ("12 reps, as set 2"), one
      sentence; the item's copy line ("Sets 3–4 copy set 2 (12). Change any that differ.") is seen,
      not described, one per run of adjacent sets that copy one set, naming only sets whose reps
      field shows empty (not typed, not `busy`). A ✓ that took the copy says "… logged, copied from set 2";
      one with reps typed (even equal to the copy) says "… logged".
    - **The logged cell** reads "as set n" while set n shows logged with the same reps, "copied"
      otherwise (set n un-ticked or changed). `rowResultSchema` carries no origins, so a write's
      set is this visit's prediction (`Override.copiedFrom`) until the page's data shows
      `origins.reps`; an un-tick keeps it for the re-tick that restores the entry. Where the page
      offers Change, a logged set's reps are a Change field, and the note sits under it until a
      number is typed over it (the e2e walk caught its absence there; the unit mount has no Change
      unless asked). There it **sits inside the field's 44px box**, over a 1rem bottom padding
      (`pb-4`), taking no taps and describing the field, so the row keeps its height when the save
      answers and when a keystroke drops the note (#1066 UX P1-1). The field stays 44px: L16's
      target check fails a shorter one. Where the note may need two lines, a compact table (a phone with large text) or "as set 10"
      and up, it flows under the field and the row grows: a known exception, since inside it
      would grow upward over the number.
    - Tests: `set-rows.test.tsx` "L4: an empty reps field copies the set before",
      `row-values.test.ts` "the copy from the set before"; on the live page, with the writer's copy
      and a reload, `e2e/day-page.spec.ts` "Copied reps and held numbers on real data" (chunk 3a
      L1-e, slice 1), which also walks L5's held number across a reload.

33. 🔴 **What a person does before the page's scripts arrive is kept** (`lib/early-tap.ts`,
    `use-early-input.ts`). The served page shows every ✓ and field before React can answer them:
    about 1.7 s on a slow network with the scripts not cached, as after a release.
    - **A ✓:** an inline script in the root layout (nonced; it runs before any chunk) marks an
      un-ticked ✓ with `data-early-tap`, which draws a pending ✓'s dashes, **never the `done`
      fill**. The row takes the mark over in its first layout effect and sends an ordinary
      `pressEarly`, so refusals are the usual ones. More early taps on that ✓ change nothing, and a
      logged row's ✓ is never marked: an early tap cannot un-tick.
    - 🔴 **A tap made before the row took over, but delivered after, is ignored by its stamp**
      (`holdEarly`): hydration can hold the browser up for a second, and a repeat tap would un-tick
      the set just logged. The tap that itself made React hydrate the row is one of these, so it is
      sent in page order with the rest.
    - 🔴 **Typing in the row after its early ✓ calls the ✓ off**, since hydration can land after the
      "3" of "35". The number stays, and the person taps ✓ again.
    - 🔴 **A number:** React leaves typed text in the field when it hydrates, but the row's state
      starts from its defaults, so the next render would wipe it and the next ✓ log the
      prescription's load. Each row copies its fields in at mount, tapped or not, **before** any
      kept ✓ is sent.
    - **Sent one row at a time, each from a new task**, after the row before has rendered: an empty
      reps field copies that row (invariant 32). Not a microtask, which could run between React's two
      click listeners for the tap that hydrated the row; `holdEarly` guards that case too.
    - **Known limit:** a tap on another set made while the page is starting, and delivered before the
      kept ✓s are sent, goes before them, so an empty reps field may take the prescription's reps,
      not an earlier kept set's. Never a load.
    - **After ten seconds with no scripts the mark goes**, so a page that never finishes loading
      does not look as if it is sending. That tap is not sent later.
    - A kept ✓ never moves focus, and a refused number takes it only from the page or its own row.
    - Tests: `early-tap.test.tsx` (the server's HTML, the real script, then `hydrateRoot`); the real
      nonce, chunks held back, and a reload: `e2e/day-page.spec.ts` "a ✓ tapped before the page’s
      scripts arrive waits, then saves".

## Recorded differences from the prototype (v12)

**Decided with the maintainer at step 13 (2026-11-15):**

- A logged row was to stay neutral until a "done" colour existed. #424 added the `done` tokens
  before this step merged, so the row uses them as `docs/design.md` sets out: a `border-done` edge,
  a `done-surface` tint (dropped while the row shows a message, because `destructive` is 4.30:1
  on the light tint), a `done` ✓ with a heavier border under forced colours, and a `foreground`
  focus outline outside the ✓.
- "N not saved" shows beside a workout's progress while a save has failed.
- A Reload button appears on a refusal that means the page is out of date.

**Accepted by the maintainer (2026-12-12, board#93):** L4's copy line sits under the set table,
before "+ Add set", not above the first later set as in the prototype: placed there, it would move
the rows under a thumb each time a ✓ changes which sets copy.

**Calls made inside the step's row:**

- The program name is plain text, because the program page is not wired. As in v12, it shows only
  on a day with two programs.
- A logged number shows as text until Change is wired (12d): the screen offers Change only when
  `amendRow` is supplied, which the preview route does.
- An empty ✓ that fails leaves the field empty rather than filling in the target.
- A set-type card looks done (edge and tint) only when every set shown is logged, as v12's does.

**Decided for 13b (maintainer, 2026-11-16):** "+ Add set" adds one row at a time, kept until it is
ticked and gone on reload (v12 kept it). Beta 1 L7 (chunk 3a L1-5): while that row is the last set and
nothing of it is or may be stored (`useRow`'s `removable`: never a landed write, nothing in flight,
and no ✓ refused for a reason other than one that says nothing was stored, `NOTHING_STORED`:
`retry` and `own_hidden` may have stored it, `slot_taken` says another phone did; UX and
correctness reviews of L1-5, P1-1),
"Remove set n" takes "+ Add set"'s place, a separate element so focus moves to "+ Add set" after
it, and the two announce in one form ("Set 4 of Push-ups added." / "removed."); a set ticked and
then un-ticked was stored, so it gets no Remove (its ✓ re-ticks it) and does not
hold "+ Add set" back, which adds the next number past it: held, the item had no way on until a
reload. The next set still waits for a never-stored one. An un-tick on
another phone counts too: the fresh data lists no such set, so only the row's own memory (`wasStored`,
`use-row.ts`) keeps "Remove set n" away. ⋯ More
stays hidden in G1a (plan Q5); a look-ahead workout says its size ("6 items"), as v12.
For 13b-ii: Change edits a logged number in place, with select-all on focus, Escape to revert and a
visible "Changed 30 → 35 · Undo"; a changeable logged number is a green-edged field (v12's has no
border).

**Decided for 13b-ii (maintainer, 2026-11-16, after the UX panel):** Undo returns the numbers from
before the first Change this visit (a typo between two changes never comes back). While a logged
number is typed over, the row says "Not saved. Was 30 lb." with a cancel, since phones have no
Escape key _(since 2026-12-16, maintainer: "Not saved yet. Was 30 lb.", and the row's ✓ looks
un-ticked until the Change is sent; invariant 16)_. **It is an icon-only ✕** (lane S's `InlineEditActions`, its ✕-alone form),
at the right end of that line, directly under the row's ✓ _(maintainer, 2026-11-17, from three
options captured at 360px)_; why there: `RowStatus` in `change-parts.tsx`. No trace of a Change shows after a reload; an "edited" marker is a contract question for
later. Also different from v12: a Change is sent once per row, when focus leaves the row from any of its controls (v12: per field, from a field) _(maintainer, 2026-11-18, FAM-1 D43: "Save it"; #610): a ✕ press that gets no click (dragged off, a long press) or ends in a scroll is called off and leaves the row as a tap outside would: sent when focus leaves the row, at once if it already has (Safari with a mouse), never kept typed and unsent. Escape reverts from any control in the row, focus going to the ✓ when the revert removes the focused button)_;
the ✓ during an edit saves it (v12 un-ticked); a number is checked as a ✓'s is (v12 took anything
`+v` reads, such as `1e3`); and a row logged in another unit stays text.

**Decided for 13d (maintainer, 2026-11-16):** the switcher shows first names in their own row (not
v12's initials beside the name); a switch opens the athlete's today, as v12 does; Program order
shows as v12 shows it (two programs that day, a writable day); the rest-day line is v12's ("Rest
day. Nothing is scheduled on Sundays." / "Rest day on Family program."), and never on a day that
shows only what was logged (`showsOnlyLogged`: an older day, or an archived athlete's today or yesterday), since
there an empty program means skipped. v12's explainer sentence about where a program added later
goes is left out until the writer is checked against it.

**Decided after C18 (maintainer, 2026-11-17):** a day that shows only what was logged, on a
program, with no workouts, says "No workouts logged on Tue, Nov 10." ("No workouts logged today."
on today), in the notice box (`PROGRAM_COPY.nothingLogged`, beside the rest lines). "Workouts", because Bodyweight and Life above it may hold a weigh-in
or a practice; the day as the page's date line writes it (`formatDayShort`). The switcher hides
only when no one else is listed: `athletes` leaves an archived athlete out, so on their day one
live athlete is the way back, no pill is the current one (as in the nav rail), and the pills show
whole names, since the viewed athlete's own name is not listed to be told apart from.

**Decided for 12c (maintainer, 2026-11-17, after the UX panel):** the page keeps D34's order, the
workouts below Bodyweight and Life ("chosen by person who programmed the workout / day");
collapsing already-completed items is owed as its own follow-up, prototyped and reviewed first. A
future day shows v12's "Coming up. This is what <Name> has on Mondays. You can log it on the day."
with no Bodyweight or Life. **Different from v12:** the one state notice sits above the program
line (v12 puts its read-only notice after it), since it explains why everything below is inert;
the switcher is under the `<h1>`, not beside it (13d's decision; beside, a long name is squeezed
to a few letters a line at 360px); and Export sits at the foot beside rename, a parent's action,
so the header above the day's work is shorter.

A logged value and a prescription are spelled the same way (`30 s`, `40 yd`): both use the
contract's `quantityText` (C1, #436).

- **The collapse (12c-iii, D50, the maintainer's "Accept all six", 2026-11-19):** opening and
  collapsing are not spoken as "Opened"/"Collapsed"; the workout line keeps the app's heading
  level; the label and count use `done-muted-foreground` (the prototype's grey fails AA on the
  tint; the app's `muted-foreground` clears it at 4.57:1 since L 0.54, and `done-muted-foreground`
  stays for its hue and margin, `row-parts.tsx`); Bodyweight stays open with two or more weights; a folded region keeps its plain name; a
  workout with a failed save stays open. Unlike the prototype, a folded body is hidden, not removed.

**Decided with the maintainer, 2026-11-30** ([plan](../plans/td-day-section-bands.md)):

- v12 separates workouts with a hairline and puts the slot's label and the program on a muted line
  above the name, styled like "Superset A". The page now draws each workout as a band and puts the
  label and program in the heading (invariant 27), because the workouts ran together on a fast
  scroll.

## Changing it

**A sentence on this screen is a key, never inline JSX** (BETA1-G1 chunk 0 PR 9): `apps/web/test/copy-is-keyed.test.ts` reads every `.tsx` under its `COPY_KEYED_PATHS` and fails on JSX text, a literal child, or a prose-shaped attribute value written in place. A sentence built in a `.ts` helper is not seen; its module's copy test holds it. A route's skeleton says `LOADING_LABEL` (`lib/constants.ts`). The day nav's words are `DAY_NAV_COPY`, beside `DAY_TODAY_COPY` in `day-arrow.ts`.

On a fixtures database (CI, `e2e:local`, and the preview once it is reset) no old built-in exists
since CAT-3 F1-i: the fixture world's items whose names the test library lacks are the household's own
under the world's names, and four resolve to test-library rows. A spec finds a row by its workout, list
or name as shown, never by an old built-in's name (`day-page.spec.ts`, Change).

Start from the step's row in the plan (§5) and its prototype states (§8). A screen step gets a UX
panel before it is built ([AGENTS.md](../../AGENTS.md) → "UI PR rules"). Re-run `pnpm test`, and
`pnpm e2e:local e2e/program-preview-a11y.spec.ts` for the screen on the preview route.

`day.test.ts` sets the movement library in effect explicitly (`CAT-3` K29): under vitest
`DATABASE_URL` is local, so the real `lib/env.ts` would pick the test library. It mocks
`catalog-library` and has a case for each library, so `getDayPlan` is proved to pass the one in effect.

A program row's ✓ in an e2e spec is `programRowTick(page, workout, item)` and its wait
`settled(button, pressed)`, both in `e2e/steps.ts` (moved out of `e2e/day-page.spec.ts` at FAM-1
15 PR 1, when the builder's spec became the second to tick a row): a change to a row's heading level
or its ✓'s name changes them there, once. The builder's steps a day-page journey needs (`openPrograms`,
`createProgram`, `copyOntoEveryWeekday`, `putOnFromToday`) are there too since FAM-1 15c: the
Program order journey in `e2e/day-page.spec.ts` builds its own two programs and athlete, never the
fixture world's, so a reorder never changes what another spec reads.
Program order's end arrows take the shared `Button`'s inactive look and add none of their own; axe
skips `aria-disabled` elements, so `program-parts.test.tsx` checks their class.
A test that keeps a loading page on screen while it looks at it holds the request with
`holdNavigation(page, path)` in `e2e/contexts.ts`, never its own `page.route`.
A test that acts on a workout finished in its fixture opens it first: `openFolded()` in
`day-test-utils.tsx` for component tests, `openCollapsed(region, name)` in `e2e/steps.ts` for e2e
(12c-iii), since such a workout arrives as one line. A refused write's message also counts as busy
(`use-row.ts`), so Collapse is never offered over it; a busy part's Collapse stays in place, held
(`invisible`, disabled, hidden), so a workout's heading row never changes height while it is
worked on (a section's comes with its first log and goes with a clear: invariant 24).
Bodyweight and Life fold too (PR 2): the e2e logging helpers (`logBodyweight`, `logPractice`,
`clearAnyPractice`) open a folded section first with `openIfCollapsed(region, name)`, the
conditional twin of `openCollapsed`, for state that depends on an earlier spec or a retry. A
component test opens one with the same `openFolded()`.
The device's today (`pinDayBeforeWrite`'s check) is `deviceToday()` from `lib/date.ts`, shared
with the builder's Put-on dialog since FAM-1 15.
An e2e wait for the page's animations to settle (`settleAnimations`, in `e2e/contexts.ts`, and its copies in
`bodyweight-receipt.spec.ts`, `a11y.spec.ts`, `log-bodyweight.spec.ts`) waits only for animations
that can finish: it skips any with infinite iterations, because `finished` never resolves for one,
and the 2026 Christmas snow (a decoration over every shell page) timed every such test out.

A file here that needs only types from `@mat-plan/shared` imports them with `import type`, so its
import never reaches the barrel at run time (`change-parts.tsx`; Beta 1 chunk 0, PR 1). A value
import loads the whole barrel, whose zod schemas are built at module scope and are client
JavaScript on the day page: PERF-1's bundle guard measures it.
