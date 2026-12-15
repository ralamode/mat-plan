# Tech debt — a refusal on the add or rename form keeps what was typed, even before hydration

> Debt row: [tech-debt.md](../tech-debt.md) → "A refusal on the add or rename form, submitted before
> hydration, re-renders a blank form" (narrowed 2026-11-19 by #691). No `plan.md` row: a tech-debt
> payoff. Implementation branch, when claimed: `fix/td-unhydrated-refusal`.

> **Status: v2, implemented (2026-12-12)** on `fix/td-unhydrated-refusal`. Un-parked for the plan
> (board, 2026-12-12), then claimed for the implementation; the PR records where it departs from
> this text. v1 (parked 2026-11-20) is kept as written
> at the end, with its review log; v2 answers that log, and its own panel's log is below.

_Roadmap alignment (2026-12-12): checked against the private roadmap; nothing to add here. Gates
nothing. The envelope change is web-only (a no-JS form's echo); ADR 0010's native transport calls the
DAL, not `ActionState` (`0010-api-transports.md` §1), so it is unaffected. Beta 1's onboarding sends
the first athlete through `/p/new` unchanged; the setup screen has its own contract._

## Goal

Since #691 a form submitted before the page hydrates reaches its Server Action. On a **refusal**,
Next answers the browser's own POST with the page re-rendered, and `useActionState`'s first state is
the action's result, on the server and again at hydration (Next passes it to `hydrateRoot` as
`formState`). Both forms then mount from scratch and drop what was typed:

- **Add** (`/p/new`): `name` starts `''` and `kind` `null` (`add-athlete-form.tsx:94-96`). The
  duplicate callout renders only while `foldName(name)` equals the warning's fold (`:138-139`), so it
  never shows. A parent on a slow phone who taps Add and hits a duplicate sees a blank form with no
  message.
- **Rename** (`/p/[id]/edit`): the field re-seeds from the stored name (`rename-form.tsx:102`), and
  the stale latch (`:119-128`) compares `state` with `answered`, which is seeded from that same first
  state, so an unhydrated `stale` answer is never latched. Today nothing is lost but the typing. **An
  echo alone would make it unsafe:** the field would show the typed name while `seenName` holds the
  newer stored one, and a plain Save would overwrite it with no refusal (D3).

And nothing is seen or heard: before hydration no effect runs, so nothing moves focus to the refusal,
and on a 360x640 phone it can sit below the fold (v1 U1).

Nothing is written on any of these paths; the cost is confusion and retyping, and on rename a risk
v2 must not create.

## Decisions

- **D1. The envelope echoes what was typed, on named branches only.** `ActionState` gains
  `typed?: { name: string; kind?: ProfileKind; seenName?: string }` (`kind` add-only, `seenName`
  rename-only). It is set on exactly these returns, and no other (v1 C1):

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
  - **No zod schema for the envelope**, by the precedent `td-stale-rename-refused.md` set for
    `stale` (its Files, `profile-actions.ts` bullet): the typed-result shape is for new mutations,
    the field is additive, and its only client is the co-deployed form.

- **D2. One non-exported `typedFrom(formData)` in `profile-actions.ts`** (v1 C6): the raw `name` if
  it is a string, **sliced** to `PROFILE_NAME_MAX` (it refills a field whose `maxLength` is that;
  `PROFILE_ECHO_MAX` bounds echoes that are compared, never shown), never trimmed or folded; `kind`
  only if `profileKindSchema` parses it; `seenName` as submitted (only reached once the schema has
  accepted it: a bad `seenName` returns `NO_ATHLETE_SAVE` first, `:113-114`). The raw text on every
  branch, parsed or not (v1 C7). Not exported: a `'use server'` module publishes every export.
- **D3. Both forms seed from the first state, and only the first.**
  - Add: `useState(() => state.typed?.name ?? '')`, `useState(() => state.typed?.kind ?? null)`.
    `defaultChecked` already follows `kind`, so the server renders the radio checked.
  - Rename: `name` from `state.typed?.name ?? initialName`; **`seenName` from
    `state.stale?.current ?? state.typed?.seenName ?? initialName`**; `stale` from
    `state.stale ?? null`. The next Save then posts the name the parent last saw (or the sentinel's
    `""`), so a newer stored name is refused as `stale` again, never overwritten. This holds across
    two native answers in a row (stale, then a blank Go → field error): the second echo carries the
    sentinel's `""`, and no stored name is blank. `write-path.md` (4b) is reworded to "captured at
    mount from the first answer's echo, else the stored name".
  - Hydrated (today's path): the first state is `INITIAL_ACTION_STATE`, so every initializer takes
    its current default.
- **D4. Before hydration, the native `autofocus` attribute shows the refusal** (v1 U1).
  - **When:** only while `state` is still the first state and that first state is a refusal
    (`firstState !== INITIAL_ACTION_STATE`; a client mount always starts from that constant, by
    identity). Any refusal, not only D1's: a page-level `NO_ATHLETE_*` or rate-limit line is the
    likeliest to sit unseen at the bottom.
  - **Where:** one `refusalFocusTarget(state)` per form, used by both this and the `[state]` effect,
    so the order is written once. Rename: stale callout, duplicate callout, name field, page-level
    error. Add: duplicate callout, first radio, name field, page-level error.
  - **Two changes to the hydrated path, on purpose:** the add form's effect gains the
    `state.error` arm rename already has (`rename-form.tsx:213`), and the add form's page-level
    error gets rename's wrapper (`tabIndex={-1}`, `outline-none` plus the ring, `:407-409`).
  - **`Callout` gains `autoFocus?: boolean`**, passed to its `div` (`components/ui/callout.tsx`).
    Its docblock says the component focuses itself only at document load; script focus still goes
    through `ref`. Its two other callers pass nothing and are unchanged.
  - **Why the attribute works**, checked in the react-dom Next renders with (its vendored
    `next/dist/compiled/react-dom`, 19.3.0-canary; the installed 19.3.1 agrees): the server render
    emits `autoFocus` as `autofocus=""` on any element (`pushBooleanAttribute`), and hydration never
    calls `focus()` for it (`prepareToHydrateHostInstance` marks no update; `commitMount` focuses only
    on a client mount, and only `button`/`input`/`select`/`textarea`). Probed: after `hydrateRoot`
    over `<input autofocus>`, the active element stays `<body>`.
  - ⚠️ **Streaming is the open question.** Both routes have a `loading.tsx`, so the form can arrive
    in a hidden streamed segment that React's inline script moves into place. Whether the browser
    honours `autofocus` after that move is browser behaviour. The e2e asserts `toBeFocused()` on the
    real route, which is the evidence; the implementation PR also records whether the native answer
    streams (`grep -c '<div hidden id="S:'` on the response). If autofocus is lost, D5's fallback
    focuses the target at hydration.
  - ⚠️ **iOS is unverified.** Playwright's WebKit is desktop WebKit, not iOS Safari. The debt entry
    records "Chromium (e2e) and desktop WebKit (one local run) verified; iOS Safari, VoiceOver and
    TalkBack unverified", with the maintainer's device check as the owed step.
- **D5. At hydration: announce, focus only when nothing else is focused, and never navigate over
  the parent** (v1 U2).
  - **The first run** of the `[state]` effect is `state === firstState` (`firstState` from
    `useState(state)`), not a mounted ref: dev StrictMode re-runs effects, and a ref would count the
    re-run as a later run. On it: if `document.activeElement` is `<body>` or `null` (autofocus did
    not take), focus the target. Otherwise leave focus alone and **write one line into the form's
    polite live region**: `ATHLETE_FORM_COPY.notSavedCheckMessage` ("Not saved. Check the message on
    this form."). It names no direction: the reason sits above the line on rename (whose announcer
    is after Save, `rename-form.tsx:398-401`) and above the field on add's kind error. A load-time
    focus is not announced by mobile screen readers, and re-focusing the focused element fires
    nothing. The add form gains an always-mounted, empty `<Announcer>`. Later runs are unchanged.
  - **The decision is made once.** The first run stores which branch it took in a ref, and the dev
    StrictMode re-run reads that instead of `activeElement` (which the first run's focus has
    changed), so a script focus is never followed by the line.
  - **Polite, not `role="alert"`, on purpose.** `announcer.tsx`'s rule 2 sends a refusal the person
    must act on to an alert; here the reason is already on screen, and an alert would cut into the
    page-load reading. The implementation PR keeps it polite and says why beside it.
  - **One region, two writers on rename.** Its message is `saved ? ATHLETE_FORM_COPY.saved :
refusalLine`, where `refusalLine` is set only while `state === firstState`; the next answer is a
    new state, so a later "Name saved." replaces it and a later refusal clears it.
  - **The two navigation effects follow the same rule.** The add form's Restore `router.replace`
    (`add-athlete-form.tsx:212-215`) cannot strand anything, because D6 renders its success in place
    of the form. Rename's `router.back()` after a success (`:182-188`): the e2e logs
    `history.length` before and after a native submit; if the browser pushed the POST answer as a
    new entry, a form that arrived by POST (`firstState !== INITIAL_ACTION_STATE`) uses
    `router.replace(from ?? fallbackPath)` instead of `back()`.
  - The shared part (first state, the `activeElement` check, the announcement) is one hook beside
    `app/p/[profileId]/use-on-action-success.ts`, used by both forms.
- **D6. Restore answers before hydration, at the top, in place of the form** (v1 U3, C5). Once D3
  renders the duplicate callout unhydrated, its Restore (a sibling native form, `:278-282`) is
  reachable without JS. Its native answer seeds `restoreState`, and the add form's state comes back
  as `INITIAL_ACTION_STATE`, so the callout and its named error line (`:523-527`) are gone. Gated on
  `restoreState` still being its first state (so a hydrated failure never shows a nameless line), the
  island renders, at the top:
  - success, **instead of the form**: "Restored. They’re back on your list." and a link, "Open the
    restored athlete" (`athletePath(restoreState.savedId)`, `NAV_LINK_CLASS`, 44px), with
    `autoFocus` on the line. Nameless because the envelope carries only `savedId`; that is why it
    does not reuse `SETTINGS_COPY.restoredResult(name)`. Hydration's late `replace` then loses
    nothing.
  - failure, above the form: "Couldn’t restore that athlete. You can restore them from Household
    settings." and a link to `SETTINGS_PATH` on its own line (44px), with `autoFocus`. At
    hydration it follows D5's rule with `restoreState`'s first state: focus it if nothing is
    focused, else write the failure sentence itself into the add form's live region. (Success needs
    no line: the late `replace` opens the athlete's page, which is announced.)
  - Copy in `ATHLETE_FORM_COPY` as `restoredBeforeLoad`, `openRestored`,
    `restoreFailedBeforeLoad`. Rejected for cost: answering this Restore with a server redirect,
    which needs a new public action or a change to `restoreAthleteAction`'s contract.
- **D7. Text typed before hydration is kept, on these two forms** (v1 C4/U4). v2's own callout
  invites typing in that window ("Add an initial"), and hydration keeps the DOM value while state
  does not, so the next re-render would overwrite it. A mount effect copies the name field's DOM
  value into `name`, and the checked radio into `kind`, when they differ. Every other form keeps
  #361's behaviour, recorded in the debt entry.
- **D8. Reload after a native POST** asks to resend the form. Every case is data-safe (a refusal
  refuses again; Restore and an unchanged rename write nothing), so it is recorded in the debt
  entry, not changed.

## Proofs

Every assertion below is shown failing on `main` once before the fix, and the PR says which.

- **Unit (`profile-actions.test.ts`):** each D1 branch returns `typed` with the raw submitted name
  (surrounding spaces kept, an over-long one sliced), a valid kind, and rename's submitted
  `seenName`; an invalid kind is absent. **Negatives:** every refusal outside D1's table has no
  `typed` key, so the matrix's byte-identity stays a test.
- **Server render (each form's test):** `renderToString` with `useActionState` mocked **by action**
  (the add form calls it twice), so the refusal is the FIRST state (v1 C2). Assert the typed
  `value`, the checked radio, the callout, and exactly one `autofocus`, on D4's target. Rename adds:
  - the stale structure that keeps Enter safe before hydration: the first submit is the sentinel
    with `value=""`, there is no hidden `seenName` input, and Save anyway carries `stale.current`;
  - **stale, then a field error, as two native answers:** with the second answer as the first state,
    no plain Save posts the stored name (the hidden `seenName` is the echoed one).
  - Add adds **D6:** `restoreState` first as `{ ok: true, savedId }` (the success block, the link,
    no form, one `autofocus`) and as `{ ok: false, error }` (the failure line and link above the
    form). And the page-level `full` line autofocused in its wrapper.
- **Hydration (same files):** `hydrateRoot` over that HTML.
  - With focus first put in the name field, on the **add kind-error** answer (on `main` that focus
    moves to the first radio): focus does not move, and the live region holds the line.
  - With focus on `<body>`: focus lands on the target and the live region stays empty.
  - The D7 sync: text set in the field's DOM before `hydrateRoot` is in state after one re-render.
  - ⚠️ jsdom defines `autofocus` only on `input`/`select`/`button`, so a `div` or `p` target logs a
    hydration-mismatch error in the test environment only (real browsers have
    `HTMLElement.autofocus`). Assert that exact error rather than dropping `autoFocus` on the client
    render, which would cause a real mismatch.
- **e2e (`form-before-hydration.spec.ts`), one test** (v1 C3, U6): chunks blocked, viewport 360x640;
  submit `SEED_PROFILE_NAME` in a different case with a trailing space, kind chosen. Guards that it
  was the native submit (as the existing test asserts). Then: a 200 re-render; the field holds the
  typed text; the radio is checked; the callout is visible, `toBeFocused()` and
  `toBeInViewport()`; the acknowledgement button is visible. It logs `history.length` before and
  after (D5). Nothing is created, so nothing is tracked or archived. A second e2e for rename's stale
  Enter was weighed and left to the server-render proof above (the e2e budget; two pages).

## Files (the implementation PR)

`apps/web/app/p/[profileId]/action-state.ts` (the `typed` field and its docblock);
`apps/web/app/p/profile-actions.ts` (+ test); `apps/web/app/p/new/add-athlete-form.tsx` (+ test);
`apps/web/app/p/[profileId]/edit/rename-form.tsx` (+ test); the D5 hook beside
`apps/web/app/p/[profileId]/use-on-action-success.ts` (+ test); `apps/web/components/ui/callout.tsx`
(+ `callout.test.tsx`); `apps/web/lib/constants.ts` (four strings: D5, D6);
`apps/web/e2e/form-before-hydration.spec.ts`; `docs/features/write-path.md` (owns `action-state.ts`
and `profile-actions.ts`: the envelope rule, its `action-state.ts` file-map row, and (4b)'s
`seenName` wording); `docs/tech-debt.md` (entry closed; D4's device residual, D7's other forms and
D8 kept); a changelog fragment. Lenses for that PR: correctness, architecture, one UX reviewer, as
for this plan.

## Privacy

The echo returns the name (and rename's `seenName`, a name the same session was shown) to the same
session that sent it, in the same response. It is not stored or logged, and it is not a new
destination: Sentry's action wrapper records a result only when `httpBodies` includes the response,
and `lib/sentry-scrub.ts:73` sets it to `[]`.

## Review-response log (v2)

Panel (2026-12-12): correctness, architecture, one UX reviewer (all sub-lenses), Opus 5.5. Round 1:
P0 0 · P1 6 · P2 18. Every P1 holds (verdicts on the PR); every P2 corrected the plan's own text and
is taken in, none rejected. Fix-only re-checks (round 2): architecture P0 0 · P1 0 · P2 0; correctness P0 0 · P1 0 · P2 1 (C10); UX P0 0 · P1 1 · P2 2 (U9–U11). All taken in; U9 is re-checked by the UX lens.

| #   | Lens         | Finding                                                                                      | Response                                                    |
| --- | ------------ | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| C1  | correctness  | P1: rename's `seenName` seeds from the stored name on a non-stale refusal; a Save overwrites | D1 echoes `seenName`; D3 seeds from it; two-answer proof    |
| C2  | correctness  | P1: D6's branches have no proof                                                              | Proofs: both `restoreState` first states                    |
| C3  | correctness  | P2: a mounted-ref "first run" breaks under dev StrictMode; fallback misses `full` and D6     | D5: `state === firstState`; D4 adds the `state.error` arm   |
| C4  | correctness  | P2: hydration proofs pass on `main`                                                          | the add kind-error case; "shown failing on main" covers all |
| C5  | correctness  | P2: jsdom logs a mismatch for a `div`/`p` autofocus target                                   | noted in Proofs; assert the error                           |
| C6  | correctness  | P2: the nameless failure line leaks onto the hydrated path                                   | D6 gated on `restoreState`'s first state                    |
| C7  | correctness  | P2: `Callout` cannot take `autoFocus`; not in Files                                          | = A1                                                        |
| C8  | correctness  | P2: wrong react-dom copy cited; streaming moves the form                                     | D4 cites the vendored copy; streaming probed in the e2e     |
| C9  | correctness  | P2: mock `useActionState` by action; rename's page-level target dead                         | Proofs; D4's rule is now any refusal                        |
| A1  | architecture | P1: `components/ui/callout.tsx` must change and is not in Files                              | D4: `autoFocus?: boolean`, docblock; Files                  |
| A2  | architecture | P1: the add effect does not focus `state.error`; rename's page-level target unreachable      | D4: the arm and wrapper, recorded as hydrated-path changes  |
| A3  | architecture | P2: focus order and the mount check written twice                                            | D4 `refusalFocusTarget`; D5's shared hook                   |
| A4  | architecture | P2: the Contract rule's zod schema is not addressed                                          | D1 cites the `stale` precedent                              |
| A5  | architecture | P2: `write-path.md` (4b) and the file-map row are not named                                  | Files                                                       |
| A6  | architecture | P2: `PROFILE_ECHO_MAX` vs `PROFILE_NAME_MAX`; D6 copy vs `restoredResult`                    | D2 and D6 say why                                           |
| U1  | UX           | P1: autofocus is not announced by mobile screen readers                                      | D5: a polite live line when focus is not moved              |
| U2  | UX           | P1: a late `router.replace` over a live blank form after Restore                             | D6: success replaces the form, at the top                   |
| U3  | UX           | P2: the failure line needs a route                                                           | D6: "…restore them from Household settings." + link         |
| U4  | UX           | P2: desktop WebKit is not iOS; streaming                                                     | D4's residual wording; device check owed                    |
| U5  | UX           | P2: rename's late `back()` after a native POST; reload prompts                               | D5 probe and `replace`; D8                                  |
| U6  | UX           | P2: v2's callout invites pre-hydration typing that is then overwritten                       | D7: mount sync on these two forms                           |
| U7  | UX           | P2: pin the stale Enter structure                                                            | Proofs: sentinel, no hidden `seenName`, Save anyway         |
| U8  | UX           | P2: page-level refusals excluded; a bare `<p tabIndex>` outline                              | D4: any refusal; rename's wrapper                           |
| C10 | correctness  | round 2, P2: under dev StrictMode the re-run announces after a focus that worked             | D5: the first run's decision is kept in a ref               |
| U9  | UX           | round 2, P1: "The reason is below" points the wrong way (rename's announcer is after Save)   | D5: "Not saved. Check the message on this form."            |
| U10 | UX           | round 2, P2: Restore's failure is unannounced on mobile screen readers                       | D6: D5's rule on `restoreState`'s first state               |
| U11 | UX           | round 2, P2: say why the line is polite, not an alert                                        | D5: the reason, and one region with two writers on rename   |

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
