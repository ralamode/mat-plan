# The nav rail keeps its athletes through a switch between athletes

Tech debt: "The nav rail unmounts during a switch between athletes" (`docs/tech-debt.md`, added
2026-11-13). Maintainer's pick, 2026-11-30: "Fix it: client memory".

## Where this sits

- **Pillar:** the app shell (`UI-5`). **Milestone:** Beta 0, tech debt; a standalone fix, not a
  milestone step.
- **What it amends:** `UI-5`'s "no client boundary in the shell". The maintainer narrowed it on
  2026-11-30. The amendment is recorded where the rule lives (§ Amendment), not by editing the old
  text away.
- _Roadmap alignment (2026-11-30): advances `UI-5`'s rail; gates nothing; checked against the private
  roadmap, nothing to add here._

## The defect, measured

At `lg`, clicking an athlete in the rail navigates `/p/A` → `/p/B`. The rail is rendered by the day
page, inside `[profileId]`'s `loading.tsx` boundary, so the switch shows `<AppShell busy>`. That
reserves the rail's column (no layout shift) but cannot render its links, because a Suspense
fallback has no data. Measured on `main` (a temporary Playwright probe, production build, 1280px,
clicking the second athlete; layout-shift entries via `PerformanceObserver`):

| Download       | Rail links absent | CLS |
| -------------- | ----------------- | --- |
| unthrottled    | 226 ms            | 0   |
| ~50 KB/s (CDP) | 276 ms            | 0   |
| 8 KB/s (CDP)   | 2,129 ms          | 0   |

Keyboard focus is lost too: Enter on a rail link removes the focused node, and Next 16.4.6 leaves
focus on `<body>` (`layout-router.js`: "resetting focus on navigation is deferred").

## Options weighed (fact sheet against Next 16.4.6's own docs)

| Option                                                                                                                      | Verdict                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Client memory**: the real rail remembers its athletes in tab memory; the busy fallback renders the same `NavRail` from it | **Chosen.** The only option that keeps the links on screen with no layout boundary, no prefetch and no new request. Needs the amendment.                                                                                   |
| `prefetch={true}` on the rail's links                                                                                       | Rejected. A full prefetch would serve ✓-dependent data for up to 5 min, which `write-path.md` → "revalidatePath is not optional" names as the case that breaks PERF-3; about 6–8 DB round trips per athlete per page view. |
| A layout at `app/p/` or a `@rail` parallel slot                                                                             | Rejected. Not refetched on soft navigation (the list goes stale), and `current` would need a client hook anyway.                                                                                                           |
| A layout at `app/p/[profileId]/`                                                                                            | Rejected. Keyed by the segment, and its uncached read blocks navigation without `cacheComponents`.                                                                                                                         |
| Removing `[profileId]/loading.tsx`                                                                                          | Rejected. The nearest fallback becomes `app/p/loading.tsx` (no rail), so the rail vanishes and the 32px column jump returns.                                                                                               |
| A client keeper holding the server-rendered `<NavRail>` element                                                             | Rejected. No bundle cost, but `aria-current` would stay on the athlete being left.                                                                                                                                         |

## The change

### The memory: `apps/web/components/layout/nav-rail-memory.tsx` (`'use client'`)

- **What it holds:** `readonly NavRailAthlete[] | null`, where `NavRailAthlete` is
  `Pick<ProfileDTO, 'id' | 'name' | 'kind'>`, exported from `nav-rail.tsx`. These are exactly the
  three values the rail renders, so the browser receives nothing it did not already show; they now
  arrive as data where they used to arrive as rendered text.
- **Narrowed at the boundary, at runtime:** `AppShell` passes
  `athletes.map(({ id, name, kind }) => ({ id, name, kind }))`. A type alone strips nothing, and
  `listProfiles()` returns objects wider than `ProfileDTO` (`archived`, `hasHistory`, `avatar`).
- **The writer:** `RememberRail({ athletes })` writes from an effect with deps `[athletes]` and **no
  cleanup**, and renders `null`. Never during render: a server render must not write (the module is
  long-lived on the server, so a write in render is a cross-request store), and a discarded
  concurrent render must not either. A write notifies a small listener set, so the reader is correct
  even if the two are ever mounted together.
- **The reader:** `RememberedRail({ current, placeholder })` reads through `useSyncExternalStore` with
  a server snapshot of `null`. During hydration of a streamed fallback it renders the placeholder,
  the same markup as the server sent. It renders the placeholder unless the memory holds at least
  one athlete and, when `useParams().profileId` is set, that id is one of them. Memory without the
  clicked athlete is provably stale (another household, or an athlete added elsewhere). Otherwise it
  renders `<NavRail athletes={remembered} current={current ?? { athlete: profileId }} />`.
- **Forgetting:** `forgetRail()` clears it. It is called in `SignOutButton` before `signOut()`, and
  from an effect on the sign-in page, which every new session in a tab passes through (sign-out,
  expiry, the proxy's redirect). Clerk redirects through Next's router, so the module realm survives
  a sign-out. Without this, the next household to sign in on a shared laptop would see the previous
  household's athletes for the length of a switch.
- **Focus:** a module flag records whether focus was inside the rail (`focusin`/`focusout` on the
  rail's `<nav>`). On mount, the fallback's rail and the landed rail both move focus to the
  `[aria-current="page"]` link with `preventScroll` **only if** focus is on `<body>` and the flag is
  set. So a keyboard switch keeps the user in the rail, and a mouse user's focus is never moved.
  _(As built: the listeners are on the DOCUMENT, installed once, because the `<nav>` is replaced on
  every switch and `NavRail` stays a server component with no ref to hand out; the rail is found by
  its label. The flag expires as `lib/a11y/focus-handoff.ts`'s claims do: a restore clears it before
  `focus()` (one shot; that focus's own `focusin` sets it again, which carries a keyboard switch from
  the fallback's rail to the landed one), and any `pointerdown` clears it. So a mouse switch differs
  by browser. In Chrome a click focuses the link on mousedown, after `pointerdown`, so the flag is set
  again and the switch is restored, with no `:focus-visible` ring; a click on the link that already
  has focus fires no `focusin` and is not restored. In Safari, and Firefox on macOS, a click does not
  focus a link, so a mouse or touch switch leaves focus where the browser put it.)_

### Edits

- **`app-shell.tsx`:** renders `<RememberRail>` whenever `nav && athletes !== undefined`, **an empty
  list included**, so archiving the last athlete overwrites the memory. The busy branch renders
  `<RememberedRail placeholder={<the existing aria-hidden div />} />`. The grid, `<main>` and
  `PAGE_COLUMN_BOX_CLASS` are untouched (the day-section bands, #849, depend on that padding). Its
  docblocks are amended (§ Amendment), and the busy comment's "aria-hidden and empty" and "its only
  callers" are corrected.
- **`app/p/page.tsx`** (the picker, `nav={false}`) renders `<RememberRail>` with the list it already
  fetches, so the first switch after a sign-in shows this household.
- **The three busy callers:**
  - `app/p/[profileId]/loading.tsx` passes nothing, so `useParams` supplies the athlete;
  - `app/programs/loading.tsx` passes `current="programs"`;
  - `app/p/new/loading.tsx` passes nothing, so nothing is marked, matching `/p/new`.

  The first and third get their stale "inert placeholder" docblocks corrected.

- **`nav-rail.tsx`:** exports `NavRailAthlete` and takes it as the prop type. It stops importing
  `builder-text.ts`: that is a 37 KB object that cannot be tree-shaken by key, and it would otherwise
  enter the first-load bundle of every shell route. The one word it needs becomes
  `PROGRAMS_LABEL` in `lib/constants.ts`, which `NavRail` already imports, and `BUILDER_COPY`
  reuses it (one source). _(As built: not `program-builder/routes.ts`, whose `routes.test.ts` pins
  its exports to the five paths.)_
- **`components/profiles/sign-out.tsx`** and **`app/sign-in/[[...rest]]/page.tsx`** call `forgetRail`.
- **`docs/architecture.md`:** the SHELL node and the "no client boundary" lines (:316, :324) are
  amended, and the memory's edges are added.
- **`docs/privacy/data-inventory.md`:** a §8 row and a dated re-read note: the rail's athlete list
  (public id, name, kind) is held in the tab's memory to draw the rail during a switch; same
  audience as the rendered rail; nothing persisted or sent; cleared on sign-out, at the sign-in
  page, or when the tab closes.
- **`docs/features/write-path.md`**'s "turning on PPR or `cacheComponents`" re-check list gains this
  module. Under `cacheComponents`, `useParams` in this fallback would suspend and escalate to
  `app/p/loading.tsx`.
- **`app/pages-need-a-session.test.ts`**'s `LOADING` list gains `app/programs/loading.tsx`, which it
  omits today.
- **Status:** the tech-debt entry is closed, plus a changelog fragment. A new entry is added for
  Settings having no loading state, and one for the rail list's scroll position resetting
  (both pre-existing). The roadmap moves no item.

**The trade-off, stated in the docblocks:** for the length of a switch the rail shows the athletes
as this tab last saw them. An athlete renamed, archived or erased on another device shows its old row
until the page lands, and then the real rail replaces it.

## Amendment

A dated note is added, never replacing the old text, at each place the rule is stated:
`app-shell.tsx` (decision 1), `nav-rail.tsx` ("A server component, deliberately"),
`docs/plans/ui-5-app-shell.md` (its `app-shell.tsx` file row), and `docs/architecture.md`. It reads:

> _Amended (maintainer, 2026-11-30):_ the shell has two client leaves and no other client boundary:
> the footer (`AUTH-1` 1d) and the rail's memory (`nav-rail-memory.tsx`), so the rail keeps its
> athletes through a switch between athletes. [td-nav-rail-memory](./td-nav-rail-memory.md).

No feature guide owns these files (`grep -l 'app-shell\|nav-rail' docs/features/*.md` is empty).

## Acceptance

1. **The parent-fail test, at the level that exists on `main`** (`app-shell.test.tsx`, with
   `useParams` mocked to athlete B): mount `AppShell athletes={ATHLETES}`, **unmount it**, then
   render `app/p/[profileId]/loading.tsx`'s default export. Expect:
   - exactly one navigation named "Primary";
   - every athlete as a link with its `href`;
   - B as `aria-current="page"`.

   On `main` there is no navigation, so it fails for the right reason. The same check runs with
   `app/programs/loading.tsx`, where Programs is current and no athlete is.

2. **A committed e2e, deterministic:** in `e2e/a11y.spec.ts`'s "UI-5 · the app shell at 1280px"
   describe. `page.route` holds the navigation's RSC request (`rsc` header, no
   `next-router-prefetch`). Click the second athlete with the keyboard (Tab to it, then Enter).
   While the request is held, expect:
   - `main[aria-busy="true"]`;
   - one "Primary" navigation, with every athlete link;
   - `aria-current` on the clicked athlete;
   - focus on that link.

   Then release the request. This fails on `main`.

3. **Guards** (`nav-rail-memory.test.tsx`; memory reset in `afterEach` through `forgetRail`). Each
   of these has its expected rendering:
   - empty memory renders the placeholder;
   - `RememberRail athletes={[]}` renders the placeholder;
   - after `forgetRail()`, the placeholder;
   - a `profileId` not in memory, the placeholder;
   - `renderToString(<RememberRail …/>)`, then a client `RememberedRail`, still the placeholder
     (nothing writes during render);
   - `renderToString(<RememberedRail/>)` with memory set, the placeholder (the server snapshot);
   - `RememberRail` given objects with extra keys remembers exactly `id`, `kind` and `name`;
   - the shell wrapper's element-child count is the same with and without `athletes`
     (`RememberRail` renders nothing into the grid);
   - a `SignOutButton` click (Clerk mocked) forgets.
4. **The probe, re-run on this branch** at the three downloads, with a MutationObserver on the rail
   and a sighting of `main[aria-busy]` required in each run: the rail's links are present throughout,
   and CLS stays 0.
5. **Bundle:** every row of the bundle-size gate within tolerance, with the per-route delta stated in
   the PR (or the baseline updated from the measured JSON, with the reason).
6. **Phones:** unchanged. `e2e/ui5-geometry.spec.ts`'s `navRail toHaveCount(0)` below `lg` stays
   green.

## Not doing

- No persistence (`sessionStorage`, cookies), no fetch, no prefetch change.
- No change to the grid, `<main>`, or any spacing constant.
- No pending cue on the clicked link: for athletes and Programs the remembered rail moves the outline
  at the click, which is the cue. **Settings has no `loading.tsx`**, so a click on Settings gives no
  feedback until it renders. That predates this plan and is filed as tech debt.
- No fix for the rail list's scroll position resetting when it mounts (a 9+ athlete household). The
  landed rail already resets it today; filed as tech debt.

## Review-response log — four lenses, 2026-11-30 (before implementation)

Lenses: UX (one reviewer, three sub-lenses), architecture, correctness and tests, privacy. Each was
verified against the code before it was accepted.

| #   | Lens(es)                                | Finding                                                                                                                                                                | Verdict                  | Where it landed                                                                                                                   |
| --- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| 1   | privacy (P0), architecture, correctness | The memory survives a sign-out: Clerk redirects through Next's router, so on a shared laptop the next household sees the previous household's athletes during a switch | **accepted**             | `forgetRail` on sign-out and at the sign-in page; write `[]`; `/p` writes; placeholder unless the clicked id is remembered; tests |
| 2   | privacy, architecture, UX               | A client prop serializes whole objects; `listProfiles()` returns `archived`, `hasHistory` and `avatar`, so every rail page would ship them                             | **accepted**             | `NavRailAthlete` + a runtime projection to `{ id, name, kind }`; a keys test; the "same DTOs" claim corrected                     |
| 3   | privacy                                 | The inventory needs a line                                                                                                                                             | **accepted**             | `data-inventory.md` §8 row + re-read note                                                                                         |
| 4   | UX (P1)                                 | Keyboard focus still drops to `<body>`, now twice per switch                                                                                                           | **accepted**             | the focus restore, gated on focus having been in the rail; asserted in the e2e                                                    |
| 5   | UX, correctness (P1)                    | No committed test could fail on the real `useParams` wiring; the planned module tests fail on `main` only because the module is missing                                | **accepted**             | Acceptance 1 (shell + real loading file, unmount first) and 2 (the held-request e2e)                                              |
| 6   | correctness                             | The probe could pass without the fallback ever rendering, and rAF misses sub-frame gaps                                                                                | **accepted**             | Acceptance 4: MutationObserver + a required `main[aria-busy]` sighting                                                            |
| 7   | architecture                            | `NavRail` would pull all of `BUILDER_COPY` into every shell route's client bundle                                                                                      | **accepted**             | `PROGRAMS_LABEL` in `lib/constants.ts`; Acceptance 5 states the deltas                                                            |
| 8   | architecture                            | The amendment's wording is already false (the footer is a client leaf since AUTH-1 1d), and `architecture.md` states the rule too                                      | **accepted**             | the "two client leaves" wording; `architecture.md` amended                                                                        |
| 9   | UX, correctness, architecture           | `app/p/new/loading.tsx` is a third busy caller; three docblocks become false; `app-shell.test.tsx`'s mock lacks `useParams`                                            | **accepted**             | § Edits; the mock; the `LOADING` list                                                                                             |
| 10  | correctness                             | The effect's lifecycle was left open (a "tidy" cleanup breaks re-renders; `[]` deps miss renames)                                                                      | **accepted**             | no cleanup, deps `[athletes]`, a listener set                                                                                     |
| 11  | architecture                            | Under `cacheComponents`, `useParams` here suspends                                                                                                                     | **accepted**             | docblock + `write-path.md`'s re-check list                                                                                        |
| 12  | architecture                            | `RememberRail` must render nothing into the grid                                                                                                                       | **accepted**             | the wrapper child-count test                                                                                                      |
| 13  | UX                                      | The clicked athlete may be missing from memory, and a row would be inserted when the page lands                                                                        | **accepted**             | placeholder unless the clicked id is remembered (#1's guard)                                                                      |
| 14  | privacy                                 | A test that SSR never writes; "erased" in the trade-off                                                                                                                | **accepted**             | Acceptance 3; § The change                                                                                                        |
| 15  | UX                                      | Settings has no loading state, so "the rail is the pending cue" is false there                                                                                         | **pushed back on scope** | pre-existing; filed as tech debt; § Not doing says so                                                                             |
| 16  | UX                                      | The rail list's scroll position resets on mount                                                                                                                        | **pushed back on scope** | pre-existing on landing; filed as tech debt                                                                                       |
| 17  | architecture                            | The TEN-2c membership entry in `tech-debt.md` is unrelated to this PR                                                                                                  | **pushed back**          | the board relayed it to ship with this PR (2026-11-30); it is one docs entry and is named in the PR body                          |
