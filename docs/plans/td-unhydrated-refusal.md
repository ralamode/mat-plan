# Tech debt — a refusal on the add or rename form keeps what was typed, even before hydration

> Debt row: [tech-debt.md](../tech-debt.md) → "A refusal on the add or rename form, submitted before
> hydration, re-renders a blank form" (narrowed 2026-11-19 by #691). No `plan.md` row: a tech-debt
> payoff. Implementation branch, when claimed: `fix/td-unhydrated-refusal`.

> **Status: v2, in review (2026-12-12).** Un-parked for this plan only (board, 2026-12-12);
> implementation is a later claim, after this plan merges. v1 (parked 2026-11-20) is kept as written
> at the end, with its review log; v2 answers that log row by row.

_Roadmap alignment (2026-12-12): checked against the private roadmap; nothing to add here. Gates
nothing. The envelope change is web-only (a no-JS form's echo); ADR 0010's native transport reads
the DAL, not `ActionState`, so it is unaffected._

## Goal

Since #691 a form submitted before the page hydrates reaches its Server Action. On a **refusal**,
Next answers the browser's own POST with the page re-rendered, and `useActionState`'s first state is
the action's result. Both forms then mount from scratch and drop what was typed:

- **Add** (`/p/new`): `name` starts `''` and `kind` `null` (`add-athlete-form.tsx:94-96`). The
  duplicate callout renders only while `foldName(name)` equals the warning's fold (`:138-139`), so it
  never shows. A parent on a slow phone who taps Add and hits a duplicate sees a blank form with no
  message.
- **Rename** (`/p/[id]/edit`): the field re-seeds from the stored name (`rename-form.tsx:102`).
  ⚠️ **The stale refusal is worse than v1 said.** The latch (`:119-128`) compares `state` with
  `answered`, which is seeded from that same first state, so an unhydrated `stale` answer is never
  latched: no stale callout, and `seenName` is the stored name. Today nothing is lost but the typing
  (the field shows the stored name, and Save is a no-op). With v1's echo alone, the field would show
  the typed name and a plain Save would **overwrite the newer name without the deliberate tap**.
  v2 seeds the latch too (D3).

And nothing is seen: before hydration no effect runs, so nothing moves focus to the refusal, and on
a 360x640 phone it can sit below the fold (v1 U1).

Nothing is written on any of these paths; the cost is confusion and retyping, and on rename a risk
v2 must not create.

## Decisions

- **D1. The envelope echoes what was typed, on named branches only.** `ActionState` gains
  `typed?: { name: string; kind?: ProfileKind }`. It is set on exactly these returns, and no other
  (v1 C1):

  | Action                | Branch                     | Today                        |
  | --------------------- | -------------------------- | ---------------------------- |
  | `addAthleteAction`    | field error (name or kind) | `profile-actions.ts:341-345` |
  | `addAthleteAction`    | duplicate                  | `:360-368`                   |
  | `addAthleteAction`    | `full` (`HOUSEHOLD_FULL`)  | `:370`, `full` arm only      |
  | `renameAthleteAction` | field error (name)         | `:118`                       |
  | `renameAthleteAction` | `stale`                    | `:137`                       |
  | `renameAthleteAction` | duplicate                  | `:144-152`                   |

  Never on `enterMutation`'s refusal, a hidden-field refusal, `NO_ATHLETE_ADD` or
  `NO_ATHLETE_SAVE`: those are pinned byte-identical to the no-session answer
  (`test/action-matrix.ts:582-599`, `:655-669`), and an echo there would let a caller tell them
  apart. `stale` keeps its own rule ("never with `duplicate` or `fieldErrors`"); `typed` is allowed
  beside it.

- **D2. One non-exported `typedFrom(formData)` in `profile-actions.ts`** (v1 C6): the raw `name`
  field if it is a string, **sliced** to `PROFILE_NAME_MAX`, never trimmed or folded (the field shows
  what the parent typed); `kind` only if `profileKindSchema` parses it, else absent. Used on the
  parse-failure branches (where `parsed.data` does not exist) and the post-parse ones alike, so the
  echo is the raw text on every branch (v1 C7's raw-vs-parsed case). Not exported: a `'use server'`
  module publishes every export as an endpoint.
- **D3. Both forms seed from the first state, and only the first.**
  - Add: `useState(() => state.typed?.name ?? '')`, `useState(() => state.typed?.kind ?? null)`.
    `defaultChecked` already follows `kind`, so the server renders the radio checked.
  - Rename: `name` from `state.typed?.name ?? initialName`; `seenName` from
    `state.stale?.current ?? initialName`; `stale` from `state.stale ?? null`. The latch then holds
    on the first state as it does on later ones, so the stale callout and its deliberate
    "Save anyway" render before hydration.
  - Hydrated (today's path): the first state is `INITIAL_ACTION_STATE`, so every initializer takes
    its current default. Later refusals arrive as updates, where initializers are inert and the
    island's own state already holds the typing.
- **D4. Before hydration, the native `autofocus` attribute shows the refusal** (v1 U1). The target
  is the one the `[state]` effect would focus, in the same order: rename — stale callout, duplicate
  callout, name field, page-level error; add — duplicate callout, first radio, name field, and the
  page-level error for `full` (that `<p role="alert">`, `add-athlete-form.tsx:545-549`, gains
  `tabIndex={-1}` so it can hold focus). `autoFocus` is set only while `state` is still the first
  state and that state is one of the refusals above.
  - **Why this works, checked in the installed react-dom 19.3.1:** the server render emits
    `autoFocus` as the `autofocus` attribute on any element (`react-dom-server.node.development.js`,
    `pushBooleanAttribute`), and hydration never calls `focus()` for it (`prepareToHydrateHostInstance`
    marks no update; `commitMount` focuses only on a client mount, and only `button`/`input`/
    `select`/`textarea`). So the attribute acts once, at document load, which is exactly the native
    re-render. A client mount of these forms always starts from `INITIAL_ACTION_STATE`, so it never
    carries `autoFocus`.
  - The browser's focusing steps scroll the target into view, which answers "below the fold".
  - ⚠️ **iOS is a probe, not an assumption.** `autofocus` on a non-control element (the callout is
    a `div` with `tabIndex={-1}`, `components/ui/callout.tsx:47`) is newer in WebKit than in
    Chromium. The implementation PR runs the e2e once in WebKit locally and records the result. If
    WebKit ignores it, the residual (the refusal is unseen until hydration, which then focuses it by
    D5) is recorded in the debt entry, not fixed with script.
- **D5. At hydration, the focus effect does not steal focus** (v1 U2). Its first run (the mount)
  focuses only when `document.activeElement` is `<body>` or `null`: that is the "autofocus did not
  take" case. If the parent is already in a field, or autofocus put them on the callout, it does
  nothing. Every later run is unchanged. On the hydrated path the first run has nothing to focus
  (`INITIAL_ACTION_STATE`), so this changes nothing there.
- **D6. Restore answers before hydration too** (v1 U3, C5). The add form's Restore is a sibling
  native form (`:278-282`); once D3 renders the duplicate callout unhydrated, Restore is reachable
  without JS. Its native answer re-renders `/p/new` with the add form's state back at
  `INITIAL_ACTION_STATE` (that form was not the one submitted), so the callout and its error line
  (`:523-527`, gated on client state) are gone. v2 adds two page-level lines, rendered from
  `restoreState` alone, each with `autoFocus` under D4's first-state rule:
  - success: `ATHLETE_FORM_COPY.restored` ("Restored.") and a link to the athlete
    (`athletePath(restoreState.savedId)`). After hydration the existing effect (`:212-222`) still
    replaces the route, as today.
  - failure: the existing `restoreFailed` text cannot name the athlete (the callout is gone), so a
    nameless `ATHLETE_FORM_COPY.restoreFailedUnnamed`. Shown only when the callout is not, so the
    hydrated path keeps its named line.
  - New copy goes in `ATHLETE_FORM_COPY` beside its siblings; the UX lens reviews the words.
- **D7. Not fixed here, recorded** (v1 C4/U4): text typed into a field **before** hydration does not
  reach React state, so the next re-render can overwrite it. That is #361's pre-existing behaviour on
  every form, not this debt's. It stays a line in the debt entry.

## Proofs

- **Unit (`profile-actions.test.ts`):** each D1 branch returns `typed` equal to the raw submitted
  name (with surrounding spaces, and an over-long name sliced) and a valid kind; an invalid kind is
  absent. **Negatives:** each refusal outside D1's table has no `typed` key, which keeps the matrix's
  byte-identity a test, not a promise.
- **Server render (new, in each form's test):** `renderToString` of the form with `useActionState`
  mocked so its FIRST state is the refusal (v1 C2: the current tests reach a refusal by submitting,
  so they pass on main). Assert the HTML holds the typed `value`, the checked radio, the callout (and
  for rename the stale callout and its Save anyway), and `autofocus` on D4's target and nowhere else.
  **Each assertion is shown failing on main** by running it once before the fix.
- **Hydration (same files):** `hydrateRoot` over that HTML with focus put in the name field first,
  then assert focus did not move (D5); and once with focus on `<body>`, asserting it lands on the
  target.
- **e2e (`form-before-hydration.spec.ts`), one test** (v1 C3, U6): chunks blocked, viewport
  360x640; submit `SEED_PROFILE_NAME` in a different case with a trailing space, kind chosen.
  Guards that it was the native submit (as the existing test asserts). Then: the answer is a 200
  re-render; the field holds the typed text; the radio is checked; the callout is visible,
  `toBeFocused()` and `toBeInViewport()`; the acknowledgement button is visible. Nothing is created,
  so nothing is tracked or archived, and no household slot is spent.

## Files (the implementation PR)

`apps/web/app/p/[profileId]/action-state.ts` (the `typed` field and its docblock),
`apps/web/app/p/profile-actions.ts` (+ test), `apps/web/app/p/new/add-athlete-form.tsx` (+ test),
`apps/web/app/p/[profileId]/edit/rename-form.tsx` (+ test), `apps/web/lib/constants.ts` (two copy
strings, D6), `apps/web/e2e/form-before-hydration.spec.ts`; `docs/features/write-path.md` (it owns
`profile-actions.ts`: the envelope rule); `docs/tech-debt.md` (entry closed, D7 and any WebKit
residual kept); a changelog fragment. Lenses for that PR: correctness, architecture, one UX
reviewer, as for this plan.

## Privacy

The echo returns the name to the same session that sent it, in the same response. It is not
stored or logged, and it is not a new destination: Sentry's action wrapper records a result only
when `httpBodies` includes the response, and `lib/sentry-scrub.ts:73` sets it to `[]`.

## Review-response log (v2)

Panel (2026-12-12): correctness, architecture, one UX reviewer (all sub-lenses).

| #   | Lens | Finding | Response |
| --- | ---- | ------- | -------- |

## v1 (parked 2026-11-20), kept as written

### Goal

Since #691 (`Referrer-Policy: same-origin`) a form submitted before the page hydrates reaches its
Server Action. On success that is a redirect, which works. On a **refusal** (a duplicate name, a
field error, a full household), Next re-renders the page with the action's result as
`useActionState`'s state, and the client island mounts **fresh**:

- the add form's `name` starts `''` and `kind` `null`, so the typed name and choice are gone;
- the duplicate callout cannot show, because it renders only while `foldName(name)` equals
  `state.duplicate.folded`, and `name` is `''`;
- the rename form's name re-seeds from the STORED name, losing the attempted one.

So a parent on a slow phone who taps Add before the page loads, and hits a duplicate, sees a blank
form with no message. Nothing is written; the cost is confusion and retyping.

### Design

- **The envelope carries what was typed on every refusal.** `ActionState` gains
  `typed?: { name: string; kind?: ProfileKind }`, set by `addAthleteAction` and
  `renameAthleteAction` on each `ok: false` they return after parsing the body. It holds the **raw
  submitted** name (what the person sees in the field), not the folded or trimmed form. An invalid
  kind is left out. On a parse failure the raw `FormData` values are echoed back the same way,
  trimmed to the name's max length, so a field error keeps the text too.
- **The forms seed from it.** `useState(() => state.typed?.name ?? …)`, using the stored name for
  rename and `''` for add, and the same for `kind`.
  - **Hydrated** (today's path): `useActionState`'s first state is `INITIAL_ACTION_STATE`, so
    nothing changes. Later refusals update `state` while the island keeps its own `name`, which is
    already what was typed.
  - **Unhydrated:** the re-render's first state is the refusal, so the fresh island starts from what
    was typed, and the duplicate callout's fold comparison matches.
- **Why this is safe now and was reverted in a-1d (#361):** then, the unhydrated POST never arrived
  (the cause #691 fixed), so there was no envelope to seed from. A submit captured _during_
  hydration replays against an island already mounted, where the initializer is inert, but the
  island's own state already holds the typed text, so that case needs nothing either.
- **Privacy:** the name echoes back to the same session that sent it, in the same response. It is
  not logged or stored, and it is not a new destination.

### Proofs

- **Unit (`profile-actions.test.ts`):** each refusal (duplicate, field error, full, rename duplicate)
  returns `typed` equal to the submitted name and kind.
- **Component (`add-athlete-form.test.tsx`, the rename form's test):** rendered with a refusal as the
  initial state, the field shows the typed name, the kind is checked, and the duplicate callout shows.
- **e2e (`form-before-hydration.spec.ts`):** chunks blocked, submit a duplicate of a seeded name, and
  assert the native POST answers 200 (a re-render, not a redirect), the field holds the typed name,
  and the callout text is visible. This costs no household slot, since nothing is created.

### Files

`apps/web/app/p/[profileId]/action-state.ts`, `apps/web/app/p/profile-actions.ts` (+ test),
`apps/web/app/p/new/add-athlete-form.tsx` (+ test), `apps/web/app/p/[profileId]/edit/rename-form.tsx`
(+ test), `apps/web/e2e/form-before-hydration.spec.ts`; `docs/tech-debt.md` (this entry closed, plus
the empty-export entry marked closed per the maintainer, 2026-11-20); `docs/features/write-path.md`
(it owns `profile-actions.ts`); a changelog fragment.

### Review-response log

Panel (2026-11-20): correctness (Fable), UX (one reviewer). **v1 not ready; PARKED** while the
lane clears its merge queue (board, 2026-11-20). Revise before any code.

| #   | Lens        | Finding                                                                                                                     | Response (for v2)                                                                                                                                          |
| --- | ----------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | correctness | P1: `typed` on every ok:false breaks the byte-identical refusal matrix (action-matrix.ts:573-590, :645-659; no-session pin) | enumerate the carrying branches: add field error, add duplicate, add `full`; rename field error, rename duplicate. Never on a NO_ATHLETE_* / entry refusal |
| C2  | correctness | P1: the component proof passes on main (the tests reach a refusal by submitting)                                            | wrap the real `useActionState` in a test mock so the refusal is the FIRST state, as Fizz does                                                              |
| C3  | correctness | P1: the e2e can flake (renamed/archived seed names), its cleanup archives a seed athlete, and it can pass hydrated          | SEED_PROFILE_NAME in a different case + trailing space; don't track it; native-submit guards; assert the radio and the acknowledgement button              |
| C4  | correctness | P2: text typed BEFORE hydration never reaches state (pre-existing, #361)                                                    | a mount effect that reads the field and the checked radio into state, or record it                                                                         |
| C5  | correctness | P2: Restore becomes reachable unhydrated and its answer blanks the form                                                     | see U3                                                                                                                                                     |
| C6  | correctness | P2: one non-exported `typedFrom(formData)`: string-only, sliced (never trimmed), kind via the shared enum                   | accepted                                                                                                                                                   |
| C7  | correctness | P2: unit list missing the negatives and the raw-vs-parsed cases                                                             | accepted                                                                                                                                                   |
| U1  | UX          | P1: before hydration nothing scrolls to or announces the refusal; on 360x640 it is below the fold                           | `autoFocus` on the target (callout / first radio / an error wrapper) when `state.typed` is set; probe iOS                                                  |
| U2  | UX          | P1: at hydration the focus effect pulls focus out of a field the parent is already typing in                                | skip the first-run focus when `document.activeElement` is not `<body>`                                                                                     |
| U3  | UX          | P1: Restore without JS shows a blank form on success and a silent failure                                                   | a page-level `restoreState.error`, and a "Restored." line with a link to the athlete                                                                       |
| U4  | UX          | P2: pre-hydration edits are overwritten by the next re-render                                                               | = C4                                                                                                                                                       |
| U5  | UX          | P2: a parse failure can drop the kind                                                                                       | = C6                                                                                                                                                       |
| U6  | UX          | P2: the e2e at 1280 cannot see "below the fold"                                                                             | 360x640, `toBeFocused` and `toBeInViewport`                                                                                                                |
