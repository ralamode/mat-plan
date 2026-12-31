---
feature: The program builder (FAM-1 lane B)
owns:
  - apps/web/components/program-builder/
  # The weight check Put on and Settings’ Restore share: no lane’s, since no lane imports another’s.
  - apps/web/components/weights-check/
  # Lane P's pages, enumerated as the spec's lane list has them (Beta 1 chunk 0 PR 11): the four
  # `actions*` files and `lib/dal/program/` are program-writers.md's.
  - apps/web/app/programs/[programId]/
  - apps/web/app/programs/how-to/
  - apps/web/app/programs/items/
  - apps/web/app/programs/layout.tsx
  - apps/web/app/programs/loading.tsx
  - apps/web/app/programs/not-found.tsx
  - apps/web/app/programs/page.tsx
  - apps/web/e2e/program-builder.spec.ts
  - apps/web/e2e/program-builder.a11y.spec.ts
  - apps/web/e2e/put-on-form.a11y.spec.ts
  - apps/web/e2e/workout-editor-fields.a11y.spec.ts
---

# The program builder

**Read this before changing a builder screen, its route or its data access.** This is **lane B**
of the [FAM-1 plan](../plans/fam-1-family-program.md) (§5, "Lane B").

## What this is

Where a parent builds the household's program: the Programs list, a program's page (who is on it,
its workouts, its week), and the workout editor with its item picker. The lane builds each screen
against fixtures and fakes on the preview route first, then wires it to real data.

🚧 **Built through step 10b and wired through 15 PR 3.** The Programs list, a program's page and the
workout editor are real pages (`/programs`, `/programs/[programId]`, `…/workouts/[workoutId]` and
`…/workouts/new`), opened from Home's Programs row, on the household's own data; every builder
action is registered, Put on and Take off included (15 PR 1). The add-athlete form says a new
athlete starts with no program, and an athlete on none, if live, gets a Programs link (on any day;
maintainer, 2026-11-19) from their day page (15 PR 2). Home's tiles name each athlete's programs
(15 PR 3). Each step below adds its files and its invariants here.

## The map

| Step  | Adds                                                                                                                          |
| ----- | ----------------------------------------------------------------------------------------------------------------------------- |
| 8a    | The Programs list and the program page, in `programs-list-screen.tsx` and `program-screen.tsx`, and their parts.              |
| 8     | The workout editor, in `workout-editor-screen.tsx`, and its parts. 8b: supersets and rest.                                    |
| 9     | `program-builder/item-picker/`. It also edits `components/movements/movement-picker.tsx`, a seam.                             |
| 10    | `program-builder/week-editor/`. 10b: the Copy and Put-on dialogs.                                                             |
| 7a-i  | `apps/web/app/programs/actions.ts`: create, rename and save a workout, with its registry file; `apps/web/lib/dal/program/`.   |
| 7a-ii | The same module: save the week, copy a workout, a new item; and the picker's options read.                                    |
| 7b-i  | `app/programs/page.tsx`, `[programId]/page.tsx`, `not-found.tsx`, `loading.tsx`; the list and view reads; Home and rail rows. |
| 7b-ii | The two workout pages, `getProgramEntry`, the editor's client-minted id and its cap words.                                    |
| 15    | 15 PR 1: Put on and Take off, wired (`putOnAction`, `takeOffAction`, their DAL and miss report); the dialog on real data.     |
| 15    | 15 PR 3: `getProgramsByAthlete`, Home's one read for its tiles' programs lines (`components/profiles/profile-tile.tsx`).      |

### How a screen is put together (8a)

```mermaid
flowchart LR
  route["route (7b) or preview harness"] -->|data + ProgramActions| screen["ProgramScreen"]
  screen --> header["ProgramHeader: h1, Rename"]
  screen --> who["WhosOnIt: Take off"]
  screen --> workouts["WorkoutsList"]
  screen --> week["WeekShell (step 10: week editor)"]
  header -->|useNameForm| actions["ProgramActions"]
  who --> actions
  header -->|onStatus| status["the page's status line: status or alert"]
  who -->|onStatus| status
```

## Files

| File                                                                    | What it is for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/components/program-builder/programs-list-screen.tsx`          | `ProgramsListScreen({ programs, actions })`: the list, "← Home", `CreateProgram`, and, once there is a program, a row to "Your custom items" (`/settings/movements`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `apps/web/components/program-builder/create-program.tsx`                | "+ Create a program": a name, then `createProgram`, then the program's page. One `clientId` per opened form.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/components/program-builder/program-screen.tsx`                | `ProgramScreen({ program, actions })`: composes the parts below and holds the page's one status line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `apps/web/components/program-builder/program-header.tsx`                | The `<h1>` and Rename (a stacked form; Cancel, Escape).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `apps/web/components/program-builder/whos-on-it.tsx`                    | "Who's on it": each name a link to the athlete's day page; Take off when `actions.takeOff` exists; "Put someone on" under it when `actions.putOn` does; "Move a day" (and its sheet) when `actions.moveWorkout` does (invariant 20).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `apps/web/components/program-builder/put-on-dialog.tsx`                 | "Put someone on this program": who, their days (once Change days is wired), from today or tomorrow, and what that day changes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `apps/web/components/program-builder/move-day/move-day-sheet.tsx`       | `MoveDaySheet`: move one of an athlete's coming workouts (spec P2, P3). Which day, Move to, the optional reason; each refusal's line and what follows. Crossing 1's interface: a program's `from`, one occurrence fixed for the day card, or today's missed list (`{ missedOnPrograms }`, P3), whose title, intro, "due again today" and "last day it can move" hints and empty line are its own.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/components/program-builder/move-day/move-day-model.ts`        | The sheet's rules as pure functions: `whichEntries` (a choice, or text with why), `missedOccurrences` (P3: what was missed and can still move, the one list behind today's button and the sheet), `isDueAgain`, `isLastDayToMove`, `targetRows` (each day's kind, the write's refusals first), `stillOn`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `apps/web/components/program-builder/workouts-list.tsx`                 | The workouts, each a link to its editor, with "Copy to…" beside it when `copyWorkout` is wired; "+ New workout".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/program-builder/copy-dialog.tsx`                   | "Copy to…": one Sheet for every row. To, the optional days and label, who will see it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/components/program-builder/week-editor/week-editor.tsx`       | The week, edited in place: per day its slots (↑ ↓ ✕, the label by a tap), "+ Add", Undo; saves the whole week at once.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/components/program-builder/week-editor/add-form.tsx`          | "+ Add" on a day: a workout (no default), a label, the days.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/components/program-builder/week-editor/days-label-fields.tsx` | A slot's label (`SlotLabelField`) and its days (`DaysFieldset`, its legend and hint the caller's; optional rest days, day names and content under the grid; four columns, three below a 12.5rem grid and two below 9.25rem, so a day is never under 44px wide at large text): the week's add form, the Copy dialog and Put on's days. A phone's Enter key says `go` on the label, as Enter submits or saves in every use.                                                                                                                                                                                                                                                                                                                                                                          |
| `apps/web/components/program-builder/week-editor/week-draft.ts`         | The week's changes as pure functions: add to days (skipping those that have it), move, remove, label, and Undo's insert.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/components/program-builder/test-frames.ts`                    | Tests only: `manualFrames()` steps `requestAnimationFrame` by hand. A test about the status line's clear-then-set uses it: on a busy machine the frame can land before React renders the clear, so the cleared line is never on the page and no wait can see it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/program-builder/test-taps.ts`                      | Tests only: taps at stated `event.timeStamp`s (`tapAt`, `tapClock`) for the double-tap guards, so no test sleeps past `DOUBLE_TAP_MS`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/components/ui/name-field.tsx`                                 | A short text field with its counter (outside the label, by `aria-describedby`) and its refusal; `multiline` for a note. `errorKey`, a count of refusals, draws the same refusal as a new alert, so it is read again (the custom items screen passes it). Shared UI since BETA1-G1 chunk 0 PR 13 (the household setup form uses it too), so the contract owner's, not this guide's.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/components/program-builder/status-line.tsx`                   | A screen's one status line: `useStatusLine()` (clear, then set a frame later) and `StatusLine` (an `Announcer` and an alert; each report's text is a new node, so the same words twice are read twice).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `apps/web/components/program-builder/after-dialogs.ts`                  | `afterDialogs(say)`: says a page-level line at once, or holds it while a dialog is open until it has closed and focus is back (invariant 21).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/components/program-builder/builder-text.ts`                   | The builder's words (the prototype's), the refusal messages, and the small rules that pick between them. `home` is `HOME_LINK` (`lib/constants.ts`), shared with Group settings. The screens call the household a "group" (13+); the code and schema keep `household`. `programs` is `PROGRAMS_LABEL` (`lib/constants.ts`), shared with the nav rail, which must not import this file (it is drawn in the browser too). `saveRefusal` reads `check_weights` as a failed save until the editor shows its notes. "since" and "Copied from" carry the year from 300 days back (`pastDayShort`, `lib/date.ts`).                                                                                                                                                                                        |
| `apps/web/components/program-builder/move-copy.ts`                      | `MOVE_COPY`: Move day and Change days; the Move day sheet's words, and `MOVE_REFUSAL_COPY`, each move refusal's line and what follows (a function of context per word, chunk 0 plan P40). Each reason's label comes from the shared `MOVE_REASON_LABELS` (R11). `DAYS_COPY` and its functions: an athlete's days, asked by Put on (P1) and next by Change days.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `apps/web/lib/program-routes.ts`                                        | The builder's paths. The screens link with them; 7b builds its pages at them, `howToPath` is the How to read's and `LISTED_ITEMS_PATH` the listed items'. Contract-owned since BETA1-G1 chunk 0 PR 13 (the nav rail, the day page, the DAL and the e2e steps link here too).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/app/programs/how-to/[optionId]/route.ts`                      | "How to" for one picker option (7b): the session in-process, `getHowTo`, the strict `CatalogHowTo` or one byte-identical 404; `force-dynamic` and `no-store`. Its miss and its `no-store` come from `lib/route-miss.ts`, shared with the export.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/app/programs/items/route.ts`                                  | The item picker's options as a read (BETA1-G1 2w8), for the day page's "Add an extra": built as the How to route is, over `getItemPickerData`, answered through `listedItemsSchema` alone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/components/program-builder/how-to-loader.ts`                  | The client loader for that route: a 404 is `null`, any other failure rejects (movement-picker invariant 14).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/components/program-builder/workout-editor-page.tsx`           | The editor as a real page mounts it, with `howToLoader` (a page cannot pass a function to a client screen), `program` required, and a new workout's `workoutClientId` minted on the device, once per opened editor (7b-ii).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apps/web/lib/arrival.ts`                                               | The editor's one-shot message to the program page after a Save (`noteArrival`, `takeArrival`): focus on the Workouts heading, `workoutSavedText` in the bar, within `ARRIVAL_MS` (15 PR 1). Contract-owned since BETA1-G1 chunk 0 PR 13 (the starter's copy writes it too). Since crossing 2's fixture step it may also carry the starter's athlete, taken on its own by `takeArrivalAthlete` (untrusted; either take may run first).                                                                                                                                                                                                                                                                                                                                                              |
| `apps/web/components/program-builder/group-list.tsx`                    | The prototype's grouped list: `GroupList` and `GroupRowLink` (title, lines, `›`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/app/programs/[programId]/workouts/[workoutId]/page.tsx`       | A workout's editor (7b-ii): the draft first (`getWorkoutDraft`, which reports its miss), then the picker's data and `getProgramEntry`; any `null` is `notFound()`. Title "Edit workout".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/app/programs/[programId]/workouts/new/page.tsx`               | A new workout (7b-ii): `getProgramEntry` and the picker's data; the draft it passes has no client id. Title "New workout".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/components/program-builder/use-name-form.ts`                  | A name form's state and submit (Create, Rename): refuses an empty name, drops an answer that arrives after Cancel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/components/ui/use-attempt.ts`                                 | `useAttempt()` (one write's attempt; a late answer is dropped), `focusField`, `isSameTap` (the double-tap guards) and `holdUnderThumb` (a moved control kept under the thumb, clear of a bottom bar), shared by the name forms, the workout editor and the week editor. Shared UI since BETA1-G1 chunk 0 PR 13.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `apps/web/components/ui/field-label.tsx`                                | A field's label with "(optional)" (`OPTIONAL_LABEL`, `lib/constants.ts`). Shared UI since BETA1-G1 chunk 0 PR 13.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/components/program-builder/workout-editor-screen.tsx`         | `WorkoutEditorScreen({ draft, picker, actions, program? })`: the cards, one Save, and the save bar with its status line and its own "Not saved yet" line after a save that asked about weights (P8): the notes, the kept weights and where focus goes (invariant 22).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `apps/web/components/program-builder/item-card.tsx`                     | One item's card: fields by type, a unit select, instructions (its hint, `instructionsHint`, names only the counts the card has boxes for: counts live in the boxes, never in the text), Up, Down, Remove; the link to the next card; the group's rest; each refusal after its field in the grid (invariant 14); under the fields, the screen's far-weight notes, whose text describes the weight field.                                                                                                                                                                                                                                                                                                                                                                                            |
| `apps/web/components/program-builder/far-weight-note.tsx`               | `FarWeightNote` (chunk 9 plan P8): the note on a card whose weight a save asked about, its grace, and the pure halves: `notesFromAnswer` (drops a stale entry), `keptFrom`, `inCardOrder`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/components/weights-check/sure-grace.ts`                       | `useSureGrace`: one double-tap grace per screen, shared by every button that answers a question about a weight; `holdRepeat` for a held Enter.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `apps/web/components/weights-check/weights-to-check.tsx`                | `WeightsToCheck`, `WeightsConfirm` and `WeightsCheckFooter` (chunk 9 plan P9 and P10): the weights Put on and Restore ask about first, far ones on top, the tick and the two buttons. Each screen passes its own words. Group settings draws them too, so this directory is in no lane and loads no zod (`zod-free.test.ts`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/components/program-builder/starting-text.ts`                  | `startingNamesText`, which `builder-text.ts` re-exports. ⚠️ `move-copy.ts` never imports `builder-text.ts`: the day page loads the Move day sheet, and would fetch every word of the builder with it (PERF-1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `apps/web/components/weights-check/weights-check-text.ts`               | The words that check says, which `builder-text.ts` re-exports for the builder’s own screens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/components/weights-check/restore-check-text.ts`               | Restore’s words for the same check, and the row id “Add an athlete” links to.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/components/weights-check/restore-list-text.ts`                | The words only Restore's lists say, loaded with them on the tap.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/components/weights-check/weights-check-heading.ts`            | The check's two headings, which Settings and “Add an athlete” load with the page; the other words stay out of it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/components/program-builder/put-on-picks.ts`                   | What was picked in Put on, kept in memory from the first weight check until a Start succeeds.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/components/program-builder/editor-draft.ts`                   | The editor's typed draft (`toCards`) and `readDraft`: every refusal the writer would make, per field, before Save calls.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/components/program-builder/item-picker/item-picker.tsx`       | "Add items": the movement picker's multi mode, the selection's summary, "Add n items" and the new-item form. Its test holds that searching runs no action until Create is tapped (CAT-3 P6's caller side).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/components/program-builder/supersets.ts`                      | `normalizeSupersets`, after every move, remove, link and unlink. The letters are the contract's `supersetLabels`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/components/program-builder/*.test.ts(x)`                      | Each screen's and module's tests, beside it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/components/program-builder/owed.test.ts`                      | The lane's `it.todo` list: the tests its steps still owe the contract. Delete a line in the PR that writes its test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `apps/web/app/programs/page.tsx`                                        | The Programs list (7b-i): `requireSession`, `getProgramList(today)`, `ProgramsListScreen` with `PROGRAM_ACTIONS`; no household goes Home.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `apps/web/app/programs/[programId]/page.tsx`                            | A program's page (7b-i): `getProgramView(id, today, tz)`, `ProgramScreen`; a miss is `notFound()`. Title "Program", never its name.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `apps/web/app/programs/not-found.tsx` · `loading.tsx` · `layout.tsx`    | The builder's 404 ("← Programs", its own `AppShell`, since `notFound()` replaces the page) its busy frame (`current="programs"`, so the rail it draws from tab memory marks Programs; `components/layout/nav-rail-memory.tsx`; `LoadingStatus` says "Loading…" to a screen reader once it has shown for a second, `components/layout/loading-announcer.tsx`), and its `ClerkRoot` (#626: Clerk loads per segment, never in the root layout).                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/e2e/program-builder.spec.ts` · `program-builder.a11y.spec.ts` | From `/p`: create, rename, copy a seeded workout, Copy at 360px, a random id's 404; a new workout with two items, Save, then Back (7b-ii); one Back after making an item in the open picker and closing it leaves the editor (the Sheet's history entry survives a Server Action's rewrite); another program's workout is a 404; a new athlete's day page linking to Programs, then put on this run's program, a ✓ logged, Take off and back on (15); the four routes' a11y walk at 360px, the Copy and Put-on dialogs (in-sheet overflow, `expectNoOverflowWithin`), and one desktop axe pass each. Opening Programs, creating a program, copying a workout onto every weekday and Put on from today are `e2e/steps.ts` helpers since 15c PR 3, shared with the day page's Program order journey. |
| `apps/web/e2e/put-on-form.a11y.spec.ts`                                 | Put on's form on the preview: at 200% text the row tapped and the day asked for stay in view; Enter starts only from Start.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apps/web/e2e/workout-editor-fields.a11y.spec.ts`                       | On the preview route: the workout editor's number fields show a whole weight at 320px and at 200% text, and a link moves no field sideways.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## Invariants

1. 🔴 **One mount point per page** (plan §6). A route mounts one screen with the contract's data
   and the contract's actions object, and nothing else ever mounts a screen's parts. What a later
   step adds lives inside the screen, so widening a screen never touches a route or the preview
   harness. A screen's props are its contract with both: change them through the contract owner.
2. 🔴 **A screen writes only through `ProgramActions`.** A member that is `undefined` is an action
   not wired yet, and the screen hides its control: Put on and Take off arrived that way, wired at
   step 15.
3. 🔴 **No production file imports a fixture or a fake.** They are preview and test data
   ([program-contract.md](./program-contract.md) invariant 4, held by a source scan). A screen's
   own `*.test.tsx` may.
4. **Each screen step is checked against its prototype states** (plan §8): the preview route at
   360px beside the prototype's "Jump to…" state, in the PR. `/design/program` lists the states;
   the a11y scan walks all of them, so a step never edits a spec to add one.
5. **The rules every screen step carries** are the plan's (§5, end): keyed components and no full
   redraw; a counter outside its label, linked by `aria-describedby`; week days as headings; 44px
   targets; the layout at 360px.
6. **The DAL is [program-writers.md](./program-writers.md) invariant 24** (moved there with
   `lib/dal/program/`, Beta 1 chunk 0 PR 11).
7. **A new Server Action module: [program-writers.md](./program-writers.md) invariant 25** (moved
   there with the four `actions*` files, Beta 1 chunk 0 PR 11).
8. **A screen links by `lib/program-routes.ts` (`routes.ts` until BETA1-G1 chunk 0 PR 13), and 7b's pages live at those paths** _(maintainer, 2026-11-15)_.
   The props carry only data and actions, so the screens build their own links; on the preview
   route they lead nowhere. Since 7b-ii every path has its page (`lib/program-routes.test.ts` holds a
   `page.tsx` or `route.ts` per path).
9. **"Used by … Changes apply to …" counts everyone in `athletes`**, someone whose last day is
   today included: they are on it through today, so an edit now still changes their day.
10. **Focus has somewhere to go after Take off.** The button unmounts: focus moves to the athlete's
    row, or to the section's heading when they leave the list. Which one, and the message, come from
    Take off's answer (`lastDay`, C15): a day means they come off after it, `null` that they never
    start (a start dated today included). Never from the screen's own reading of the dates. The message is
    set after the move. Focus moves only if it is still where the tap left it: an answer that lands
    after the person moved on (into Rename, say) leaves their focus alone. A Take off that throws is
    a refusal (`retry`), so no button is left pending (15 PR 1); a `not_found` is a stale page: it
    refreshes and says `BUILDER_COPY.takeOffStale`, focus on the heading, never "try again". The
    message is `takenOffText`: a started one says how to undo it before midnight.
11. **A name form, and the editor's Save, drop a late answer, but not the write** (`useAttempt`).
    Cancel, Escape, a fresh open or leaving the screen ends the attempt, so a late answer neither
    navigates nor shows an alert. The create, rename or save it sent may still have landed; 6a and
    7a inherit that.
12. **A saved draft's supersets are always well formed** _(maintainer, 2026-11-16)_.
    `normalizeSupersets` runs after every move and remove: a group is a run of neighbours, a group
    of one dissolves (D14), `order` runs 1..n, and the rest is on the last item. **The rest is the
    group's**: it stays with the run that held it, passes to the group's surviving run, and is
    dropped only when no run of the group survives (a Remove of the rest's holder hands it on
    first). The status line says when a group ends, an item leaves one, or a rest goes.
    **Linking (8b, `linkWithNext` / `unlinkFromNext`)** _(maintainer, 2026-11-16)_: a link joins the
    pair to whichever group either is in, and two groups become one under the earlier key; **the
    later group's rest is kept** and a different earlier one is named as dropped. An unlink splits
    the group between the two cards and **copies the rest to both sides**, so it is lost only when
    neither side stays a superset. **The opposite tap undoes a tap**: straight after a link or unlink, the opposite tap on the same
    card, with nothing else changed in between, puts the cards back exactly (a one-step undo held
    outside the draft). Any other edit ends it, so a rest a join removed never comes back over one
    typed since. "Changed" also compares group keys by order of first appearance, so a key minted
    on the way is not a change. The rest is edited on the group's last card, labelled "Rest"
    (the day page prints "Rest " before it), and cleaned at Save like a note.
13. **The editor refuses on the client what the writer refuses**, field by field (`readDraft`), so
    `invalid` is not the normal path: Sets 1..`MAX_SETS_PER_MOVEMENT` on a set-based type, Reps a
    whole number or blank _(maintainer, 2026-11-16)_, a quantity a plain decimal under its unit's
    ceiling (blank: the unit with no target), notes one line. **A quantity needs its unit** (contract C16): a
    Count, Weight × reps or Distance card with no unit is refused at Save, number or not, because no
    ✓ could ever be stored for it. The refusal is the unit select's ("Weight: choose a unit."), so
    focus goes where the fix is; typing a number does not clear it, choosing a unit does. The bar
    counts the fields to fix (a name alone says its own message). A type with a fixed unit (Duration, Time per set) loaded bare saves
    that unit with no target, never no quantity. A loaded quantity in its type's slot (`slotQuantity`; one outside it is not read) is kept only in
    a unit the type can hold; otherwise the number is not shown and never converted, and the card
    says what it was (`EditorCard.dropped`): a fixed-unit type keeps its own unit, any other starts unset. The machine never picks the unit a kid logs in. **One exception, decided** _(maintainer, 2026-11-16)_: a card added from the item picker takes the item's own declared unit (`newCard`), so left alone it saves "log in that unit, no target"; the unit is the item's, not the machine's choice. What
    `readDraft` returns is parsed by `saveWorkoutSchema` before Save calls. Enter never saves, on a
    card's Unit either (Chromium submits a form from a select). A held
    Enter acts once (`holdRepeat`) on Save, Cancel, Keep editing, the back link, "+ Add items" and the new-item form. The
    editor reads its `draft` once, when it opens, so a page re-rendered (`router.refresh`) never moves the ids a retry
    sends.
14. **The editor differs from the prototype on purpose** (each a decision, 2026-11-16): fields two
    to a row on a phone (four in one row leave 43px of text at 360px), and one to a row when their
    grid is under 16rem, which only enlarged text or page zoom reaches (two to a row cut "22.5" at
    320px with 200% text; `workout-editor-fields.a11y.spec.ts` holds it, and that a link moves no
    field sideways). One to a row, each refusal sits under its own field; two or four to a row,
    the refusals come after every field, as before. The dropped line comes before the refusals
    there, and after Unit's refusal one to a row. They are grid children placed by CSS `order`,
    never focusable, so the Tab order is the same at every width. The far-weight notes stay after
    the grid at every width: under Weight they would split the weight from its unit at 200% text,
    and they take focus, so moving them by `order` would put the Tab order out of step with what
    is seen; "Used by …" under the
    heading (a lb→kg switch changes everyone's load); the back link names the program only when
    the route passes `program` (the preview does not; 7b does); "(optional)" on the fields a blank
    is allowed in; a superset shows its letter and a rule, not the prototype's tinted pill; "type
    locked, it has logs" is not shown (the draft carries no logs). Remove has no undo but Cancel,
    as the prototype; a second Remove or link within `DOUBLE_TAP_MS` is taken as the same tap. The
    link control reads "Superset with next", "Unlink from next" or "Join supersets A and B", never
    the next item's name (up to 100 characters at 360px); its accessible name adds both items, its own first ("Superset with next: DB bench press and Pull-up"). It sits in
    its own row below the tools, and the rest field last in the card, so what a link moves is
    always below the tapped control, which is held where the thumb is and kept clear of the save
    bar. A link or unlink message names supersets by letter ("Linked: superset B now has 3 items."), never
    items by name, and the next edit clears it; the bar keeps two lines for it. Also unlike v12:
    the link control has a link glyph and sits in the card's foot under a rule; the placeholder is
    "e.g. 90 s after each round"; the hint ("A superset is items done back to back…") sits under
    Items, not below the list. At 200% text the link control and the save bar's
    buttons wrap their words (`WRAP_BUTTON_CLASS`), so a 320px page never scrolls sideways. Three 8b answers differ from v12, as plan §8 records: an unlink
    copies the rest to both sides (v12: the first part only); a join keeps the later group's rest
    and names the dropped one (v12: the earlier one, silently); the field is "Rest", e.g. "90 s
    after each round" (v12: "Rest after each round", e.g. "90 s"). **A real page passes `program`**: `WorkoutEditorPage` requires it (7b-ii).
15. **Leaving with changes asks first, from Cancel and the back link only.** A reload asks too
    (`beforeunload`). The phone's back gesture and Android Back do not: the App Router has no hook
    for a history navigation, so a swipe back discards the draft. Recorded, not built (a guard is
    owed before the first invite, 7b plan §Risks).
    🔴 **Every way out REPLACES the editor's history entry** (7b-ii; plan U1-1): Save, Discard,
    Cancel with no changes and the back link (`replace`). So Back after a Save lands on the program
    page, never on `/workouts/new` or on an editor holding the draft from before the save. A new
    workout's `workoutClientId` is minted by `WorkoutEditorPage` when it opens, never by the page,
    so a second "+ New workout" is a second workout (`workout-editor-page.test.tsx`; the e2e's Back
    probe). **The trade-off, accepted** (7b-ii review): the replaced entry is the program page, so
    the first Back after Save, Cancel or Discard shows the program page again, and only the next
    one leaves it. A Back that reopened an editor holding the pre-save draft could overwrite the
    save, which costs more than one extra tap.
    **After a Save, focus lands on the program page's Workouts heading** and the bar says
    `workoutSavedText` (15 PR 1, owed by 7b-ii): Save leaves the editor, its button unmounts, and
    Next's router leaves focus alone, so the editor hands the next program page a one-shot message
    (`lib/arrival.ts`, module state: kept across a client navigation, empty after a reload, taken once,
    only by the program it names and only within `ARRIVAL_MS`). The page moves focus only from
    `<body>`. The note may also name the starter's athlete (crossing 2): `takeArrivalAthlete` takes
    it apart from the message, so neither take clears the other, and a new note replaces both. The
    id is a hint matched against the page's own candidates, taken in an effect, never in a URL. The back link's accessible name is `backToLabel(program)`; it shows "← {program}".

16. **The item picker** (step 9) _(maintainer, 2026-11-16)_:
    - **The selection is the editor's**, in pick order, kept across a Close or a back swipe until
      Add; items made in the picker are kept too, so a reopened picker lists them.
    - **Each row's second line is the movement picker's own** since CAT-3 B2-i (what it tracks,
      then what it needs; movement-picker invariant 14), so the item picker passes no `describe`.
    - **The search box shows "Search" and is named "Search items"**: the longer words were cut at
      320px with 200% text (movement-picker invariant 11, the search field).
    - **With no query the list is the movement picker's browse tree** since CAT-3 B3 (movement-picker
      invariant 11): the preview's list is longer than `BROWSE_OPEN_AT_MOST`, so its kinds and
      families start closed. Most of `item-picker.test.tsx` renders `shortList` instead, real rows
      few enough that every group starts open; a test about the catalog or the folded tree takes
      the whole list (`wholeListEditor`), and `openPicker` opens its groups with `expandBrowse`
      (`test/movement-picker-fixtures.ts`). The create-and-focus test and the Enter test open the
      sheet plainly (`openSheet`), so only the new selection's seed can open the groups above the
      row. `closeForm` sets the picker's `reveal` to the row it focuses, so a row
      the selection does not change (already ticked, or made but not ticked at the cap) is on screen
      too; two tests close its group first.
    - **Add** appends a card per item in pick order (`newCard`): a fresh `prescriptionClientId`, **no
      numbers**, and the unit the type fixes, else the item's own declared unit when the type allows
      it, else none. Focus goes to the first new card's heading; the status line says how many, from
      the sheet's `onReturned` (the bar is hidden from a screen reader while the sheet is open), once
      per Add: a plain Close says nothing. The once-per-Add is unit-tested; the ORDER (after the
      sheet is gone, not before) only a browser can show, since jsdom closes the sheet before the
      next frame either way: `e2e/program-builder.spec.ts` (7b-ii) records whether a dialog was
      still in the page when the line was said.
    - **The new-item form takes over the sheet**, and **what it tracks has no default**: Create is
      inactive until a type is chosen, with a line explaining the chosen type, and the warning that
      the item can't be deleted and its type can't change, and where to rename it.
    - **A name already in the list selects that item**, by the picker's own rule (aliases
      included): "RDL" selects Romanian Deadlift. If the server still answers `existed` for an item
      the list does not have (another parent got there first), the item it names is added under its
      stored name, and the status line says what happened: "… already exists (Reps), so nothing new
      was made. Selected." (`existedUnlistedText`, 7a-ii; "is in the list" would be false, and the
      type chosen was not used). **Except a retry whose first try landed**: when the last Create on
      the form got no answer (a failure that is not the name's) and this one, for the same name and
      type, answers `existed`, the first try made it, so it says "created" (`unanswered`, 7a-ii
      review). The status text is chosen in one place, `said`. The name is the answer's `name`
      (contract C8).
    - **Every link a screen draws is `BuilderLink`** (`route-link.tsx`, 7a-ii), never `next/link`
      itself (a scan): it prefetches as Next does, unless the `BuilderLinkPrefetch` context says
      `false`. The design preview's harness provides `false` around every screen (#593), so its
      fixture ids are never prefetched and never 404; a real page provides nothing.
    - **A workout stops at `MAX_WORKOUT_ITEMS`**; a tap past it says why. At the cap "+ Add items"
      looks stopped (`aria-disabled` + `PENDING_CLASS`) with `workoutFullText` under it (7b-ii; it
      looked live, #460).
    - **A household stops at `MAX_HOUSEHOLD_ITEMS` of its own** (7b-ii, plan §Caps), counted from the
      options (the contract's `householdItemsFull`, never the library's): the footer says `ITEM_PICKER_COPY.householdFull`
      before any typing, and the form's Create is inactive except for a name that selects an
      existing item (never capped, contract invariant 30); a tap says why and sends nothing. A race
      the stop did not see answers `limit_reached`, said in the form's footer (`newItemRefusal`).
    - **It is mounted outside the editor's `<form>`**: a portal's React events bubble to React
      ancestors, so a form in the sheet would also submit the workout.
    - **Focus and messages**: after Create or "Select …", focus is on that item's row, scrolled into
      view; after Cancel, on the create button; an inactive Create moves to what is missing. A
      message (created, selected, the cap) is seen in the footer and heard in the sheet's status, a failure to reach the server is seen above Create in the form with focus left on Create, an empty name says why once Create is pressed, and a made item is listed once per id;
      and the next search clears it. Closing the sheet drops the form; the ticks and items made
      stay. A full workout says so at "+ Add items" and opens nothing. A tap on Add within
      `DOUBLE_TAP_MS` of the tap that closed the form is ignored (Add sits under the left half of the
      form's Cancel; both times are `event.timeStamp`s, one clock); a second tap on Create lands on
      the footer's text lines. A double tap on Cancel's right half lands on Close, which closes the
      sheet: accepted, since Close keeps the ticks _(maintainer, 2026-11-16)_. A name the same-movement rule folds to nothing ("S")
      is refused by the contract's own `newItemSchema` (C8), shown once Create is pressed rather
      than on the first keystroke; an empty name is the lane's plainer "Give the item a name." **A create in flight ends** with Cancel, a closed sheet or a
      fresh form (invariant 11): its answer leaves the screen alone, but a new item it made is still
      listed, since the write may have landed. At the cap, an item made or found is listed but not
      ticked, and the message says so.
    - Differences from v12, each a decision above or recorded here: the selection survives Close;
      the form takes over the sheet; the type has no default; added cards have no numbers (v12
      prefilled 3 × 10 and 20 lb); a ticked row is outlined with a ✓ box, not green (the `done`
      green means "logged"); rows are grouped under the picker's headings, not one A–Z list; the
      search is pinned in the header; a ✕ in the header and Close in the footer; the footer lists
      the picks ("2 picked: …", one line, read in full with Add) and the cap; an item already on a card says
      "already in this workout"; with no match, the household's list empties under "New item: “…”" (the catalog's browse groups, once 6a supplies them, stay).

17. **The week editor** (step 10) _(maintainer, 2026-11-16)_:
    - **Every change saves at once**, sending the whole week (`saveWeek`); there is no Save on the
      program page. The change shows at once and one save is in flight at a time; a change made
      meanwhile is sent when it returns. A refused save, or one that throws (a dropped connection
      is a `retry`), puts the week back as the page has it and drops anything queued on top of it.
    - **The editor's own week shows while its saves are out, and after, until the page's week
      changes**: a week another write brought (10b's Copy, another parent) is what shows next, even
      one that arrived mid-save. A week that is one of the editor's OWN earlier saves (its refresh,
      arriving while a later change is out) does not replace that later change. **The last change
      wins**: no version check; a refusal that can only mean a stale page (`once_per_day`,
      `not_found`) refreshes the page and says the change was not saved.
    - **✕ leaves "… removed · Undo" in place** until the next change. Undo puts that slot back into
      the week **as it is now**, never the week before the removal, so a change that arrived since is
      kept. The double-tap guard runs both ways: a second tap on ✕ is not an Undo, and a second tap
      on Undo is not a removal (focus goes to the restored slot's text, not its ✕). A refused
      removal puts focus on the slot it puts back.
    - **At large text ↑ ↓ ✕ go under the slot's name, together**, and "+ Add" under the day's, when
      they don't fit beside it, so a 320px page never scrolls sideways at 200% text. The three are
      at least 44 CSS px wide, not `min-w-11`'s rem. "… removed · Undo" has the slot's shape: Undo
      goes under the text, where the ✕ was, so no word is broken to make room for it.
    - **A slot's text has no `aria-expanded`**: pressing it opens its label and moves focus into the
      field; pressing it again returns to the field and closes nothing. Save, Cancel and Escape close.
    - **✕, Undo, "+ Add" and a form's own buttons move the rows**, so another control can land where
      one was: a second tap within `DOUBLE_TAP_MS` removes, restores, moves and opens nothing. Two
      times are kept: ✕, Undo and a label check the last of all of these; ↑ ↓ and "+ Add" check all
      but ✕'s, so they still answer a quick tap after it. A refused Save or Add, or a label tap
      refused because the open one can't be saved, counts (its focus can scroll the page); Escape
      doesn't. The add form ignores only the tap that opened it, on everything in it
      (`ignoreSameTap`), until a field changes, so a retry works.
    - **Opening a label saves what was typed in the one that was open** _(maintainer, 2026-12-29)_
      and closes it, in one update, so the tapped text is held under the thumb (`holdUnderThumb`);
      the save is sent and said after the new field has focus. One that can't be saved stays open
      with its message, and the other doesn't open. Only another label does this: "+ Add", ↑ ↓,
      another slot's ✕ and the page's other sections leave the label open and unsaved, its own ✕
      hides it until Undo (added back with "+ Add", it is dropped), and leaving the page drops it. The save is a change like any other, so it
      ends a pending Undo. ⚠️ A suggestion counts as typed, the one that clears the label too, and a
      label has no Undo: the status line is what says it changed. The tap is also recorded, on its
      own time, because a phone's keyboard can move the page later: ✕, Undo, ↑ ↓ and another label
      ignore its second tap. "+ Add" answers it, unless the label was refused, and the same text
      keeps its field focused. Once the field has changed (`touched`), a tap on its own text keeps
      what was typed, its refusal and the cursor; untouched, it selects the label, as on opening.
      Focusing the field can scroll the page, so the label's own suggestions, Save and Cancel ignore
      it too, until the field changes.
    - **The suggested label that is chosen has a 2px edge and a fill** (`CHOSEN_CLASS`), an underline
      under forced colours; never the filled button's look, which is Save's.
    - **A held Enter on Add, a label's Save, ✕ or Undo acts once** (`holdRepeat`); on ↑ ↓ it keeps
      moving the slot.
    - **A slot's label is edited by tapping its text**, focused in the same tap, with the add form's
      suggestions (one `SlotLabelField`). A label the endpoint would refuse is said on the field
      (`slotLabelSchema`, checked first), so it never costs the week. The open box is a group named by
      the workout's name on screen (`slotNameId`), not by the whole button, whose "+ Label" can't be
      done from inside it.
    - **"+ Add"**: the workout has no default unless one alone is not on that day; days that have
      the chosen workout show ticked and inactive ("has it"), and the message names the days that
      took it and the days skipped, Monday first.
      With no new day ticked, Add says so in an alert (a new one each time) and focuses the first
      day that can be ticked, or the first day when none can.
    - **The page's status line is a bar pinned to the bottom of the screen**, for Rename, Take off
      and the week alike, one line tall from the first paint ("Changes save as you make them." until
      a message), so it never appears, or blinks away, over what was just tapped. A moved control is
      held clear of it (`holdUnderThumb`), and focused controls scroll 7rem clear of it.
    - Also different from v12: the label stacked over the workout's name, "+ Label" or ✎ beside it;
      "· today" on today's day; one line, not seven "+ Add", when there are no workouts; ↑ on the
      first slot and ↓ on the last dimmed (`aria-disabled`); the week capped at `max-w-2xl`.

18. **The Copy and Put-on dialogs** (step 10b; UX panel and maintainer, 2026-11-16):
    - **Each is one `Sheet` (`variant="sheet"`) with a constant id**, its action a `type=submit`
      button in the footer (action first, Cancel last). Its own refusals are said in a visible
      footer `Announcer` tied to the action; the success line goes to the page's bar from
      `onReturned`, once focus is back. A stale refusal closes, refreshes and says nothing was done; a
      throw (a dropped connection) is a `retry`. The Sheet stays mounted when its trigger goes (the
      last person put on): it closes as a sheet, and focus returns to the line that replaced it.
    - **Copy's To starts on "Choose a program"** unless only one is offered: a copy cannot be
      deleted. Under it, who is on that program. Days are optional; the label shows once a day is
      ticked, prefilled from this program's week only when the copy stays in it. Someone on both
      programs who already does the workout on a picked day is named, and heard. **A Name field**
      (C15) shows for a copy into this program, and for another program once it answers
      `name_taken` (and takes focus on each such refusal, from an effect); **every field is locked
      while a copy is sent** (To is disabled; Name and Label are read-only; the days and the suggested
      labels ignore a tap and keep focus), so an answer always meets the copy it is about, and a retry
      sends the same one. Cancel stays live, and closing the sheet before the answer does not stop the
      copy: the page's bar then says it might still show up (`copyMayAppearText`, polite). A late
      answer leaves that line and the focus alone; a success still refreshes the page's list. `limit_reached` focuses
      To from the same effect, once it is enabled again. The Name field is prefilled with the shared `copyName` ("Heavy A (copy)", within
      `WORKOUT_NAME_MAX`), and a name already in this program is said on it before anything is
      sent. A label typed by the person stays when To changes; only the prefill follows it.
      **Enter copies only from the label**, the last field (maintainer, 2026-12-23): in Name it moves
      to the first day that can be picked (the first day when all are full), and on To or a day it
      does nothing, because browsers submit a form from those too. One
      `clientId` per opening, reused on a retry. "Put them on it
      instead" shows only when `putOn` is wired and the copy goes elsewhere, and wraps a long
      program name (`NAME_WRAP_CLASS`; `copy-dialog.test.tsx` holds both).
    - **Put on lists every candidate**: someone on it is ticked and inactive ("on it"); someone taken
      off shows their last day and can be ticked, which undoes the Take off (C15); the rest say what
      they keep, stacked under the name. **Starting** is two
      radios, Today or Tomorrow, with a line saying what that day changes from this program's week.
      Start names its count and is inactive until someone new is ticked. The order and "to switch
      instead" lines show only when someone ticked keeps another program. With everyone on it, the
      button is replaced by a line saying so. A start today is undoable the same day: Take off
      removes it when nothing is logged (C15).
      🔴 **Only Start starts it**: Enter on a name, a day or a start day does nothing (a browser would
      submit). **While a start is sent the form is locked**, values and focus kept; Cancel, Escape and ✕
      stay live. **Only who is still offered counts as ticked**: someone an earlier Start put on while
      the sheet was open again is neither counted nor sent. In the weight check, the list and its tick
      stay for whoever is left; with nobody left, Start goes back to the form.
    - **Opened from an athlete's day** (Beta 1 crossing 2, the starter's copy): `ProgramScreen`
      takes `takeArrivalAthlete` once subscribed (`useSyncExternalStore`, `null` on the server and at
      hydration; the setState-in-an-effect form is what `react-hooks/set-state-in-effect` refuses), keeps it
      with its program (a `null` take never clears it), and hands it to Put on as `startedFrom`. **Untrusted:** it counts only while it
      names a candidate who is offered, not on it and keeps no program; anything else (and an
      expired note, a reload) is today's sheet. While it counts, the trigger reads "Put {name} on
      this program…" and every opening starts with them ticked, hinted "no program yet · you came
      here from their day". **Not locked**, unlike the prototype's I-08: its lock rests on returning
      to that day after Start (I-03), not built here.
    - **Put on on real data** (15 PR 1; the 15 plan's UX panel): `startingNamesText` and, when
      someone new shares targets (the program has athletes, or two start together),
      `sameTargetsText`, both in the footer (`SheetFormFooter`'s `lead`, which describes the action; the footer lives in
      `components/ui/sheet-form-footer.tsx` since V1-9b B2-prep, shared with Clear this day, and
      `PENDING_CLASS` in `components/ui/pending-class.ts`, re-exported by `builder-text.ts`, though `Button` now
      dims itself; a submit that leaves the footer's message standing says it again, so a field's `onChange`
      clears a message it makes out of date, as Copy's Name and label do; its two
      buttons stack, action first, below a 20rem column, so 200% zoom on a phone never clips Cancel),
      in view with Start. Start counts only who starts (`startLabel(fresh)`). A last day is
      `lastDayText(day, today)`, one rule with "Who's on it". When only athletes taken off today are
      ticked, the radios give way to `PUT_ON_COPY.stayOnNoGap` and the action is `keepLabel` (their
      day is ignored, C15); mixed ticks add `stayOnEitherWayText`. With no athlete at all the page
      says `PUT_ON_COPY.addAthleteBefore`…`addAthleteAfter`, never `everyoneOn`. **Who was
      just put on is held locally** (`justPutOn`, cleared when the page's data changes), so the
      trigger becomes the line and focus returns to it in the same render as the close, not when the
      refresh lands. The success line names the start's day against the **device's** today
      (`deviceToday`), since the page's `today` is stale past midnight and Put on answers no day.
      `orderHintText` says a new start goes in by the Programs list's order and the others keep theirs (6d-iii, D41); it is not shown for someone ticked back on, who returns to their old place.
    - Differences from v12, each a decision above: To has no default; who will see a copy; the
      double-workout warning; the label only after a day; Starting as radios with what it changes;
      the hints shown only when they apply; Start's count; "last day …", tickable, in place of "on it";
      the Name field.
    - **Put on asks for days** (Beta 1 spec P1; [plan](../plans/beta1-g1-p1-put-on-days.md)) **only
      when the page passes `chooseDays`**, which `program-screen.tsx` sets from
      `!!actions.changeDays`. ⚠️ The live action takes only all seven weekdays until the PR that
      wires `changeDays` drops that check, in the same PR (board answer programs-pages-1; the
      contract owner holds it; `app/programs/actions.test.ts` fails if `PROGRAM_ACTIONS` carries
      `changeDays` while that check stands; a page passing other actions is not covered). Until then
      the live dialog is unchanged and sends all seven; the preview's fake carries `changeDays`,
      so `/design/program` shows the days. With days: one
      `DaysFieldset` between Who and Starting, **starting with no day picked** (the accepted
      prototype), a day with no workout in this program inactive and read as such ("rest"), unless
      the program has no workout on any day. **One list for everyone ticked new** (`AssignDraft` takes
      one), said by `DAYS_COPY.sameForAll` for two or more; someone ticked back on keeps their own
      days, so only they ticked shows no days and sends all seven (the writer ignores them). Under
      the grid: the picked days with their workouts, what the pick leaves out of their week
      (`leftOutText`), and the shortcut naming the days it picks, **kept mounted and `aria-disabled`
      once they are all picked**, so focus is never dropped. Start is inactive while someone new
      is ticked and no day is; a tap says `needDaysText` with the days (the fieldset invalid) and
      in the footer, renders both, then focuses the first open day and scrolls it to the middle
      (`focusField(firstOpenDay(…))`, as the add form). The footer is the one live region, so the
      fieldset's own message is not an alert. The footer's lead becomes
      `startingOnDaysText` (who and which days, one line), and the start line counts only the picked
      days (`startEffectText`'s `notTheirDay`). The days' words are `DAYS_COPY` in `move-copy.ts`,
      for the Change days sheet to reuse.
    - **Put on asks about the program's weights before anyone starts** (chunk 9 plan P9;
      [plan](../plans/beta1-g1b-chunk-9-weights-screens.md)). ⚠️ The live action does not ask until
      R20 b; the preview's fake does. Start from the form always sends `keptWeights: []`: a request
      without the list is not checked. On `check_weights` nobody was put on, and **the same sheet
      shows the weights in place of the form**, never a second dialog. Far above an athlete's last
      comes first, then nothing to compare with; one weight can be in both, each with its own
      athletes. "Start with these weights" sends back exactly what was shown (`keptProgramWeight`);
      a different answer shows the new list with "Changed" beside what differs.
      🔴 **Start does nothing until this list is ticked** (`WeightsConfirm`, last in the body; held by
      the answer's key, so a new list is unticked): a slow second tap, past the grace, lands on Start.
      A tick, or a tap on the inactive Start, must move nothing on the screen, or one point could meet
      the box and then an active Start. The box's words tick it in our own handler: Chromium's label tap
      scrolls the box into view. The e2e walk holds all of it. Go back and Escape
      return to the form, focus on Start, and forget what was shown, so the next Start asks afresh.
      The grace (invariant 22's hook) covers both buttons, and Start after Go back. A repeated
      Escape does nothing (the shared Sheet's rule): a held one would go back and then close the sheet.
    - **Restore asks the same** (P10), in the athlete's row in Group settings (`app/settings/athlete-list.tsx`,
      `RestoreCheck`): they are still archived while it shows. ⚠️ The live action does not ask until R20's
      second PR. Both Restore buttons send the empty list, before hydration too; **Undo sends no list, so it
      never asks**, and opening that athlete's check withdraws it. "Add an athlete" only says they are still
      archived and links to the row. 🔴 There is no sheet to cover the page, so one grace covers every row's
      Restore and Archive, and Undo, after every answer to a Restore and whenever a check opens or closes:
      each moves another athlete's button under the finger. For a Restore sent before the script loaded the
      server shows only the heading; the lists load under it once the page hydrates.
      The lists' code (`restore-check.tsx`) loads on the tap, through `load-restore-check.ts`, **before**
      the request: if it can't load in ten seconds nothing is sent, and nobody is restored.
    - 🔴 **Once a check has shown, the picks outlive every close** (`put-on-picks.ts`), Cancel and a
      visit to the workout included, until a Start succeeds or the day changes. A Start that lands
      after the sheet was closed takes out only who it sent (`dropSent`): others may have been
      picked since. A weight is changed
      on another page, so without this the careful choice cost every pick and starting anyway cost
      one tap. Read back, they are untrusted: only athletes still offered are ticked.
    - **The Sheet's `focusKey` and `footerScrolls`** (off for every other sheet): a new answer to the
      check focuses the title at the top of the list, and on the form and the check a footer taller
      than half the room under the title scrolls after the content instead of covering it, **until the
      sheet closes**: coming back, it would cover the row just tapped. At 200% text the form's footer
      took 547 of 640px (`e2e/put-on-form.a11y.spec.ts`; the fit walk holds the check).

19. **The actions and the program DAL**: moved to [program-writers.md](./program-writers.md)
    invariant 26 at Beta 1 chunk 0 PR 11, with `lib/dal/program/` and the action modules. What a
    page of this guide keeps from it: only a page under `app/programs/` imports `actions.ts` or
    `actions.contract.ts`, and a component gets the actions as props.

20. **Move a day** (BETA1-G1 P2a; [plan](../plans/beta1-g1-p2-move-day-sheet.md)):
    - **The gate is `actions.moveWorkout`**, as Put on's days are gated on `changeDays`: live since
      chunk 2w 2w6. The day page opens the same sheet for one workout (`from`, with `returnFocusTo`;
      [day-page.md](./day-page.md) invariant 29). The trigger shows on an
      athlete who has started (`since <= today`) and has no `lastDay`.
    - **`MoveFrom` is a tagged union** (program, card, missed): test the tag you mean
      (`'missedOnPrograms' in from`), never read `'programPublicId' in from` as "a card". The
      missed list picks nothing for the person, even with one entry; the program's list does.
    - 🔴 **Outside the sheet's content, only the rows' "Moved" lines render from `occurrences`,
      and they read moved entries only** (P2b). The pending-render proof
      (`app/design/program/pending-render.test.tsx`) exempts `athletes[].occurrences` for this
      screen alone (`PROGRAM_SCREEN_READS`), still strips every key below it the rows do not read,
      and requires a list cut to its unmoved entries to render as no list at all; the sheet's
      content is unmounted while closed. So never hide, disable or count on the trigger from the
      list (`[]` or absent).
    - **Absent `occurrences` is "not known yet"**: the sheet says so with Close only, never
      "nothing coming up".
    - **A day or an entry the write is sure to refuse is text saying why, never a choice**
      (prototype A-01), in `judge`'s order (`move-day-model.ts`). The two refusals the list cannot
      predict, `limit_reached` and a move home's `not_scheduled`, keep the sheet open and mark the
      day (the home, for the latter) until it closes; the others reach the sheet only from a stale
      page, which reloads.
    - **A moved entry names its own day, never the last hop**: its radio's "moved from" hint, the
      picked line and the row's Moved line all name `firstDueDay`, the day Move home returns to; a
      chained move's `fromDay` is never said there. One value, gated on `isMoved` alone, drives
      both the hint and the radio's `aria-describedby`.
    - **A pick the list takes away is said, never dropped silently.** A refresh under the open
      sheet (a Move back's answer, another phone) can make the picked workout unmovable or the
      picked day text. The sheet drops it during render (not while a move is in flight, not over an
      absent list, and not on the render that opens it, which still reads the last opening's
      picks) and says the reason the row now shows; a day the workout is now on reads as "set for
      {day} now", with no new pick asked for. A dropped workout's key is kept (`droppedKey`, cleared
      by the next workout or day pick), so the one entry left is never picked in its place. With no choice
      left the footer is gone, so a loss's or a mark's line (`sheetLine`, and only while it is
      still the message) goes to `Sheet`'s own `status`; a leftover "Pick…" line never does.
    - **Focus moves only if it fell** (to `<body>` or the dialog itself), once per loss and after a
      refusal marks a day: `focusGroup` tries the group's first radio, then Which day's, then the
      sheet's Close. A person on another control keeps it.
    - **A loss's or a mark's line is also shown under its group's legend** (`lineIn`, `aria-hidden`,
      only while it is still the message), where focus lands and is centred (Which day when Move to
      has no open day left): under `Sheet`'s compact
      layout (a phone held sideways) the footer scrolls with the list and can sit off screen. Screen
      readers hear the line once, from the live region. When focus did not fall, the footer's line is
      scrolled into view (`nearest`), then the focused control, so it wins; never while the reason
      select has focus, whose native picker may be open. The fixed sheet has no Which day list: a
      lost workout still listed shows by its own row's text (started, or too old); one no longer
      listed is said only by the sheet's status.
    - **One `clientId` per attempt**: renewed on opening and on any change of workout, day or
      reason, and after any answer but a retry or a throw, which resend the identical input.
    - **Focus after close:** the row's trigger on a success or Cancel; the section's heading on a
      stale answer (the row may leave). The line is said from `Sheet`'s `onReturned`, never in the
      closing tick, while the page is still `aria-hidden`.

21. **Move back after a move** (BETA1-G1 P2b; [plan](../plans/beta1-g1-p2b-move-back.md)):
    - **One function decides the offer**, `moveBackOffer` in `move-day/move-day-model.ts` (spec
      P2's toast rule, "both toasts decide it the same way"): a plain move's from the receipt, a
      first move's (its `fromDay` is the first due day) from the re-read entry's `canMoveBack`. The
      day card's toast takes the same function at crossing 1; never a second copy.
    - **The line and its action are set together** (`report(message, tone, action, spoken)` in
      `status-line.tsx`): the cleared frame already carries the action, so a report that passes the
      same action `key` keeps the button's node and focus (Move back's retry), and any report
      without one removes it. The line is always the bar's first child, so the live region never
      remounts when a button appears.
    - **The pointer to the button is spoken, not shown** (`spoken`, "Move back is at the bottom of
      the screen."): the live region is the visible banner itself, the line and the pointer its two
      nodes, the pointer's `sr-only`. No `aria-hidden` twin, so a finger on the line hears it. The
      nodes are keyed by the report, since the pointer's words repeat from move to move. The
      button's pending state (label, `aria-disabled`, the tap guard) clears a frame after `run`, so
      an answer that removes the button in its own frame removes it still pending.
    - **A first move's line waits for the re-read**, or `MOVE_BACK_WAIT_MS`, with the bar cleared
      at once. It is said at most once, and never if anything was said meanwhile (`seq()`) or Move a
      day was opened again. An answered move stays `lastMove` with `phase: 'said'`, so a re-read
      can never re-say its line (`waiting` needs `phase: 'waiting'`); it is not cleared, because a
      held answer reads it to tell whether a newer move came.
    - **Never behind a dialog** (`afterDialogs` in `after-dialogs.ts`): while a sheet is open,
      Radix `aria-hidden`s the page and its overlay covers the bar, so a first move's line or a
      Move back answer that lands then is held. It is released only once no dialog is in the
      document, nothing is `data-aria-hidden` and focus has left `<body>` (Radix returns focus in a
      `setTimeout(0)` after the node leaves, and a frame can come first), or `RETURN_WAIT_MS`
      after the dialog left; then a frame later, unless a dialog opened again. A held line or
      success is dropped if anything was said meanwhile (the dialog's own line); a held refusal or
      retry is still said, since it answers the parent's tap, the retry naming where its button
      is. A newer move silences any held answer. The reload after a Move back runs at once, so an
      open Move a day lists the days as they are now.
      How Radix returns focus was read at `@radix-ui/react-focus-scope` 1.3.4: re-read it on a bump.
    - **The button acts on the move it was made for** (`run` closes over it, with a `clientId`
      minted once per move); an answer that lands after a newer move refreshes and says nothing.
      **No Move back after a Move back**: its line names the day it left instead.
    - **The lines say the same day the same way** (`move-copy.ts`; the rule is
      `lib/date.ts`'s `daySaid`, shared with the day page's move line): `moveDaySaid` gives "today",
      "tomorrow", "yesterday" or the date, and `onDaySaid` puts "on" before a date only, never "on today" (its
      `SaidDay` type refuses a plain string, so a line's `to` is said with `daySaid` first); a
      line that keeps a workout where it is says `keptDaySaid`: "stays set for {day}", or "stays on
      {day}" once the day has passed. Where the day is before today (a missed workout moved back),
      the lines say "was moved back to yesterday" or "… to Thu, Nov 12" and "is no longer planned
      for …", as the day page's: the caller compares the ISO days and passes `past`, since a said
      date cannot tell a past day from a coming one. The sheet offers today and later only, so
      Move back reaches a past day when midnight passes, or when the page was stale about where the
      workout was. A Move
      back refused because the day holds the workout already says "another", since only a different
      occurrence is refused that way. After a move home the
      button reads `moveToLabel`: the line's own "today"/"tomorrow"/"yesterday", else the date's weekday,
      always the start of its accessible name (WCAG 2.5.3). Its day is a receipt's `fromDay`, at
      most `MOVE_AHEAD_DAYS` ahead, so the weekday is never today's (a guard takes the date if that
      window reaches a week). After a move home, the lines that answer its "Move to" drop "back":
      the retry alert names whose workout and the day, and an `ok` whose two days are one says it
      is already there and that nothing changed, never who moved it (this phone's own move,
      landing after Cancel, answers the same way). `move-copy.test.ts` pins the words and sweeps every line for
      "on today".
    - **The bar never covers the focused control, unless it is off screen below the bar or too tall to
      fit above it**: its
      measured height is `--status-bar-h` (set from script; the production CSP blocks it in server
      markup), the scroll margin of every focusable child outside the bar (`data-status-bar`: a
      margin inside the sticky bar scrolls the page by a bar). When it grows, `keepAboveBar` lifts
      the focused control clear when any of it is on screen under the bar, including one the page
      pushed there (a first move's re-read adds the row's "Moved" line above its Move a day before
      the bar grows). One off screen below is left alone: the parent scrolled away from it, and a
      late line must not pull the page back. After a new bar width (zoom, rotation) it is lifted
      wherever it fell. One too tall to fit above the bar with 8px either side (an athlete's row at
      200% text) is lifted only until its top is 8px down the screen; one whose top is already there or higher is
      not moved. Measured on the bar's own box; never `<body>`, the bar's own button or
      anything in a dialog.

22. **A save that asks about a far weight** (chunk 9 plan P8, [plan](../plans/beta1-g1b-chunk-9-weights-screens.md)):
    - **Save always sends `keptWeights`**, `[]` on the first Save: a save without it is not checked
      (R19). `check_weights` saved nothing; it is never said as a refusal (`saveRefusal`).
    - **A note per (card, slot) with a far athlete** (`notesFromAnswer`): none for an entry whose
      athletes are all `no_history`, and none for a card removed, or whose number or unit changed,
      while Save was in flight (compared with what was sent, through `cardsRef`). An answer replaces
      the notes; kept weights still valid stay. Notes and Keeps are keyed by card and slot, so they
      follow their card through a move or a link.
    - **The bar's line is its own polite region** (`WEIGHTS_LINE_ID`), not the status line, which
      `quiet()` and every move, link and remove message overwrite. Derived from the open notes'
      count, or, with none open, from the notes Fixed with their number untouched: Save would ask
      about those again, so the line never says "Press Save to finish" over one. The count's text
      changes only when it does; empty (and no height) before an answer. **"Press Save to finish"
      ends with the first refused save** (`asked.refused`) until a save asks again, and is not
      brought back when the refusal is fixed: a returning polite line is read over the typing. It
      also waits while saving and while "Discard?" is up. Hidden by emptying it, never by a class. Save's
      and each note's `aria-describedby` name it. Not an `Announcer`: a second `role="status"` would
      break every `getByRole('status')` in the editor's and the picker's tests.
    - **Keep** records every athlete the note named (`keptFrom`: `last` for far, `null` for no
      history), closes the note, and moves focus to the next open note after it, else the first left, else Save. It never saves.
      **Fix** keeps the note's text up, drops its buttons, and its count while another note is open, and
      puts the caret at the end of the weight field; a number left as it was is not kept, so the
      next Save asks again (B-20261223-2157). An edit of the number or unit, or Remove, drops
      the card's note and its Keep (`dropWeights`). Answering a note closes "Discard?"
      (`far-weight-note.test.tsx` has a case for Keep and one for Fix).
    - **The grace** (`SURE_GRACE_MS`, `useSureGrace`) **is one for the whole editor**, not one per
      note: it restarts when a note itself takes focus (a Tab onto a button is not that) and at every
      Keep and Fix, and within it every note's buttons and Save do nothing. With one per note, an
      answer moved the next note under the thumb and the same double tap answered it. A held Enter is
      held back on all of them. Save with a note open goes back to it.
    - 🔴 **After a tap on Keep, the page rests where no other Keep, Remove or link is under the finger**
      (`restAfterKeep`, `tap-rest.ts`), because the grace ends and a slow second tap would keep a
      weight nobody read. The finger rests on the next note's words, both its buttons below. Where
      the page ends first, and after the last Keep, it takes the smallest scroll that clears them.
      At the page's top, Fix can be under the
      finger; it keeps nothing. Never a smooth scroll, and focus never scrolls by itself (WebKit does it
      after the measuring). The answered save, a Save with a note open and a key's Keep show the
      focused note with its card's heading where both fit above the bar, scrolling as little as
      that takes (none when both are in view), since the note's words name only the number; else
      the note's top rests at the screen's (200% text). A tapped Keep starts from the note's top,
      so the rest above is measured from it (`focusNote`; `program-builder.a11y.spec.ts` holds
      the heading at 360px and 820px). Walked with four notes by `e2e/far-weight-taps.ts`.
    - **After a tap on Fix, the page rests with the note's words under the finger** (`restAfterFix`,
      `restingScroll`), the weight field still in view: Fix's place would otherwise go to
      Instructions or Unit, and a second tap there took the cursor. An answered note takes no focus
      (no `tabIndex`, its `mousedown` prevented), so a tap on its words leaves the cursor in the
      field. Where both can't be in view (200% text), the field itself goes under the finger. Left
      open, where the page can't scroll enough: Fix tapped near the screen's top, away from the weight
      field, can have Unit, Sets or Reps there; on a tablet with the page at its top (a first card, a
      short workout), Instructions.
      Walked by `expectFixKeepsCursor` (`e2e/far-weight-taps.ts`). A key's Fix only reveals the field.
    - **Fix's field clears the bar as measured** (`reveal`): the form's `scroll-mb-40` reaches its controls,
      never the note's `div`. The fit walk (`program-builder.a11y.spec.ts`) holds the two notes at
      320px, and at 320px with the browser's text at 200%.
    - The note's day is `shortDate` (`lib/entries/last-time.ts`), the day page's own rule: the year
      shows from 300 days back.

## Traps

- **Move day's "full" is the list's count, not the cap's** (the shape's P43 gap): a day can read
  open and answer `limit_reached`, which is why that refusal marks the day instead of reloading.
  "Logged" on a destination is read from `started` only: the program page's read holds no rows.
- **Move day's text rows are not the day chooser's `aria-disabled` boxes.** A day the write would
  refuse is a sentence, not an inactive radio (prototype A-01); the days fieldset's inactive
  checkboxes are a different pattern for a different question.
- **A radio inside a `<label>` is named by everything in the label**, its hint included. The Move
  day rows name each radio by its own words (`aria-labelledby`) and describe it with the hint.
- **`builder-text.test.ts` pins every `PROGRAM_REFUSALS` word against its line.** A word the
  contract adds lands in that pin first (F10): Beta 1's six schedule words (chunk 0 PR 2) show the
  default "Couldn’t save. Try again." until chunk 4a gives each its own words. Which words they are,
  and what each means, is `PROGRAM_REFUSALS` and its docblock in
  `packages/shared/src/program/actions.ts`.

- ⚠️ **Under forced colours, focus is `globals.css`'s, not this component's.** One unlayered rule
  gives every `:focus-visible` a 3px `Highlight` outline there (forced colours drop the `ring-*`
  shadows), and no utility can override it. A row whose container clips an outside outline sets
  `[--forced-focus-offset:-3px]`, as the workout list's Copy (and `NAV_ROW_CLASS`) does; a `forced-colors:` focus class does nothing
  (`docs/design.md`, the forced-colours focus rule).
- **`newItemAction` answers `owner`, `unitDefault` and `isBodyweight` too** (CAT-3 PR 2, Q6), copied
  field by field from the writer; `actions.test.ts` gives the existed case different values from
  the new one, so an action that wrote any of the three itself fails.

- **The DAL tests set the movement library explicitly** (`CAT-3` K29). Under vitest `DATABASE_URL` is
  local, so the real `lib/env.ts` would pick the test library: `picker.test.ts` and
  `program-dal.test.ts` mock `catalog-library` and have one case for each library.
- **Links on the builder's screens are measured by the suite's one link check**,
  `expectLinkTargets(page.getByRole('main'), context)` in `e2e/a11y-checks.ts`, which
  `program-builder.a11y.spec.ts` calls; there is no builder-local copy.

- **After a resize, poll a check that compares two positions.** Just after the page
  resizes, a sheet shortens (and unpins its footer below 480px of height) and the status bar follows
  the page's bottom edge. Either can happen between two `boundingBox()` reads: the Copy dialog's
  footer, already stacked, measured as upside down (`program-builder.a11y.spec.ts`).
- **200% text on a page already open is `doubleTextNow(page)`** (`e2e/contexts.ts`): it sets the
  browser's own setting, checks that rem media queries see it, and waits for the layout to settle.
- **A message that is already on screen does not prove a tap landed.** Unticking the weight check
  brings "tick the box" back, so its walk waits for the inactive Start's own click before reading it.

- **The sheet pops its history entry on close, and in jsdom that `popstate` lands in the next
  test**, closing its sheet. A test file that opens a sheet stubs `history.back` (as
  `sheet.test.tsx` does).
- **Put on's picks outlive a test too.** Once a weight check has shown, `put-on-picks.ts` keeps them
  in module state, so the next test's sheet opens with them ticked. A test that reaches the check
  calls `dropPicks` in its `afterEach`.

- **A name form assumes leaving the screen unmounts it.** `useNameForm` ends the attempt in an
  effect cleanup and leaves `pending` set. With `cacheComponents` on, Next hides a route in
  `<Activity>` instead of unmounting it, so a create answered while hidden would be dropped and
  the form would come back stuck on "Creating…". Revisit this if that flag is turned on.
- **Capturing the preview route: wait for `load`, not `networkidle`.** Before #593 the screens
  prefetched `/programs/<fixture id>` pages that 404, and the route never went idle under `next
start`. #593 stopped those prefetches; whether the route now reaches `networkidle` is unverified,
  so `screenshot:ephemeral`'s picker states keep `waitUntil: 'load'` and wait on elements
  (`scripts/capture.ts`). A throwaway `e2e/<step>-capture.a11y.spec.ts` does the same, and is never
  committed.
- **A hook result that holds a ref is read as a ref by the React compiler's lint.** Destructure
  `useNameForm()` (`const { name, fieldRef, … } = …`); `form.name` in JSX fails `react-hooks/refs`.
- **Focus a field in the same tap that opens it.** Mount the form with `flushSync`, then focus: a
  focus deferred to a frame may not raise the iPhone keyboard.
- **`app/programs/layout.tsx` must render nothing a ✓ changes** (PERF-3). The day page's row actions
  answer with `refresh()`, which keeps the router's prefetches, and this layout is one of them: a
  per-day count here would stay stale for up to 5 minutes after a ✓. Adding one returns those
  actions to `revalidatePath` ([write-path.md](./write-path.md) → "`revalidatePath` is not optional").

## Changing it

**A sentence on this screen is a key, never inline JSX** (BETA1-G1 chunk 0 PR 9): `apps/web/test/copy-is-keyed.test.ts` reads every `.tsx` under its `COPY_KEYED_PATHS` and fails on JSX text, a literal child, or a prose-shaped attribute value written in place. A sentence built in a `.ts` helper is not seen; its module's copy test holds it. A route's skeleton says `LOADING_LABEL` (`lib/constants.ts`).

Start from the step's row in the plan (§5) and its prototype states (§8). A screen step gets a UX
panel before it is built ([AGENTS.md](../../AGENTS.md) → "UI PR rules"). Re-run `pnpm test`, and
`pnpm e2e:local e2e/program-preview-a11y.spec.ts` for the screens on the preview route.
