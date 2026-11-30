# Paging days says the day, and focus survives the date bound

_Tech debt: "The route announcer sometimes says the athlete, not the day" (`docs/tech-debt.md`).
Status: **plan, reshaped by a three-lens panel (round 1); the focus target decided by the
maintainer (2026-11-30, § Decisions).** Built by lane S from Lane E's decided proposal: the maintainer picked
"Deferred announcer" and "Yes, same PR" for the focus fix (2026-11-26), and assigned the build to
lane S (2026-11-30, relayed by the board)._

## Where this sits

- **Owning row:** the tech-debt entry above. #798 titled the day page so Next's announcer would say
  the day, and it sometimes does not.
- **Standalone tech debt**, Beta 0. It gates nothing.
- _Roadmap alignment (2026-11-30): checked against the private roadmap; nothing to add here._
  Roadmap: none moved.
- **Gate 1 (2026-11-30), file by file:**
  - **`day-nav.tsx`** and the new island: touched by no open PR.
  - **`e2e/day-navigation.spec.ts`:** no open PR.
  - **`docs/tech-debt.md`:** shared with #849 and #851. Different entries.
  - **`docs/features/day-page.md`:** shared with #845. Invariant 25 only.
  - This PR does **not** edit `e2e/steps.ts` (open in #845), `lib/constants.ts` (open in #845 and
    #851) or `e2e/day-page.spec.ts`.
  - **#851's rail restore** fires only on the AppShell's mount, which a `?d=` turn never causes, and
    this fix consumes a recorded day-nav activation, so the two never compete.

## The defect

**Next's announcer.** Next 16.4.6's route announcer (`app-router-announcer.js:50-68`) is a passive
effect on the router tree. It reads `document.title`, else the first `<h1>`, and speaks it into an
**assertive** `role="alert"` node, but only when that differs from the last thing it spoke. The day
page's title is streamed metadata, so on a slow render:

- **an empty title:** it reads the `<h1>`, the athlete's name (seen on CI, run 44908009063);
- **the old title:** it says nothing, or the day just left.

**The focus fault.** At a date bound the arrow swaps from a `<Link>` to a `<button disabled>`
(`DayArrow`). The focused `<a>` unmounts and focus falls to `<body>`. Next does not move focus on
navigation (`layout-router.js:98-99`, `:153-154`).

**Settled from Next's source by the correctness lens:** a `?d=` turn does **not** remount the page
subtree. The page segment's key is the bare `__PAGE__`, and search params left the segment
(`decode-server-response.js:156-158`, `compute-changed-path.js:164-166`). Navigations run in a
transition, so an already-revealed `loading.tsx` boundary holds the old tree. An athlete switch does
remount (the `[profileId]` key carries the id). The repo already relies on this
(`docs/features/day-page.md:282`, the day-keyed islands in `page.tsx` and `day-screen.tsx`).

## Acceptance

1. **The deferred announcement.**
   - After a page turn (the same mounted island, a different `day`), a polite region says
     `dayTitle(day, today)` (for example "Tomorrow · Sat, Nov 21"), `DAY_ANNOUNCE_DELAY_MS` (200)
     after the turn commits. That is an ordering margin behind Next's assertive alert, **not a
     guarantee** that it is heard after it: whether the engine queues or drops the polite change is
     the device probe's question.
   - **A superseded timer never speaks:** a new turn clears the pending one. Turns are dynamic
     renders, so in practice each committed day is spoken. That is accepted; the guard exists so a
     day that is no longer shown is never said.
   - **First arrival is silent:** a mount is an arrival (a full load, the picker, an athlete
     switch, all of which mount the island), and Next owns it.
   - **No speech when only `title` changes** (midnight turns "Today · …" into "Yesterday · …" for the
     same viewed day). The region is **emptied** then, and 5 s after any write, so it is never a
     stale second copy of the date line under a swipe.
   - **A double announcement when Next is right is accepted** (the maintainer's pick).
2. **The focus fix.**
   - **Trigger:** the island records an **activation** of a day-nav arrow, a `click` captured on its
     wrapper. That covers Enter, a tap, a VoiceOver double-tap and a switch press, none of which
     depend on a `focusin` that Safari taps and the VoiceOver cursor never fire. It is consumed once,
     in the layout effect of the turn it caused.
   - **Expiry:** any later document-level `pointerdown`, or a `focusin` outside the nav, cancels it,
     the expiry rule of `lib/a11y/focus-handoff.ts` and #851's rail memory.
   - **It acts only if focus is nowhere** (`isNowhere`, exported from `lib/a11y/focus-handoff.ts`,
     not a third copy).
   - **The target:** the SAME arrow, which stays focusable at the bound (§ Decisions). A repeat press
     is a no-op, and there is one rule for every bound.
     Called with `{ preventScroll: true }`.
   - **Repeated presses:** two or more Link-to-Link presses keep the same `<a>` and its focus, so
     nothing happens until the bound. The activation from the LAST press is what is consumed.
3. **Render is pure.** Nothing is written during render. One `useLayoutEffect([day])` decides
   `turned`, runs the focus fix, starts the timer and then writes the ref. The memory is component
   refs, never module state: a `'use client'` module still renders on the server, where module state
   is shared across requests.

## Design

- **NEW `apps/web/app/p/[profileId]/day-nav-live.tsx`** (`'use client'`). `DayNav` returns
  `<DayNavLive …><nav>…</nav></DayNavLive>`, a client wrapper around server children.
  - **Its root** is a `<div className="contents">`, so it adds no box. That matters because the
    `<nav>` is `flex flex-col gap-2`, and the skeleton in `loading.tsx` is measured.
  - **The region** is an `Announcer` (polite, mounted empty), rendered **after the `<nav>`, outside
    it**. `e2e/steps.ts`'s `dayLineText` is scoped to the nav and would otherwise match twice
    (strict mode).
  - **The activation** is recorded by a capture `click` on the wrapper, for targets inside
    `[data-day-arrow]`.
  - **Refs:** `lastDay`, `timer`, `clearTimer` and `activation`. The region's text is `useState`,
    written from the effect and from the timers only.
  - **Props:** `day` and `title` (`dayTitle(day, today)`, computed on the server).
- **EDIT `day-nav.tsx`:**
  - `DayArrow` gains `data-day-arrow` (the attribute name a const in this file, exported for the
    test);
  - the bound arrow becomes `<button type="button" aria-disabled="true">`, with no
    `disabled` attribute and a no-op click;
  - `DayNav` wraps its `<nav>` in `DayNavLive`.
- **The delay and the 5 s clear** are named and exported from `day-nav-live.tsx`. Their only other
  user is its colocated test, so `lib/constants.ts` is untouched. The docblock says **200 ms is
  unmeasured**: the only measured precedent is 60 ms, for a different collision
  (`ANNOUNCE_AFTER_FOCUS_MS`).
- **The same title written twice** (A → B → A → B) uses `Announcer`'s per-message key, so a live
  region re-reads it.

## File-by-file changes

| File                                               | Change                                                                                                                                                                                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/app/p/[profileId]/day-nav-live.tsx`      | NEW. As Design.                                                                                                                                                                                                                                   |
| `apps/web/app/p/[profileId]/day-nav-live.test.tsx` | NEW. Each test names the mutation it kills (below). The focus tests render the real `DayNav` at a real bound.                                                                                                                                     |
| `apps/web/app/p/[profileId]/day-nav.tsx`           | EDIT. `data-day-arrow`, the wrapper, and the aria-disabled bound arrow.                                                                                                                                                                           |
| `apps/web/lib/a11y/focus-handoff.ts`               | EDIT. Export `isNowhere`.                                                                                                                                                                                                                         |
| `apps/web/e2e/day-navigation.spec.ts`              | EDIT, inside the existing no-program-athlete flow (`:87-119`), so no new athlete. By keyboard (focus, then Enter): Today → ‹ → Yesterday, the floor, gets the fix and the region says "Yesterday · …"; then › → Today gets the fix the other way. |
| `docs/tech-debt.md`                                | EDIT. The entry stays OPEN, narrowed to "shipped; device probe owed", and links this plan.                                                                                                                                                        |
| `docs/features/day-page.md`                        | EDIT. Invariant 25 describes the island and the probe owed.                                                                                                                                                                                       |
| `apps/web/e2e/day-page.spec.ts`                    | **Not** edited; its comment at `:213-215` still holds while the entry is open.                                                                                                                                                                    |
| `docs/changelog/…`                                 | NEW fragment.                                                                                                                                                                                                                                     |

About 220 lines plus this plan.

## Test plan

**Unit tests** (fake timers), each paired with the mutation it kills:

| Test                                                                                          | Mutation it kills                 |
| --------------------------------------------------------------------------------------------- | --------------------------------- |
| Silent on mount                                                                               | The mount path writes the region. |
| Silent at `DELAY - 1`, written at `DELAY`                                                     | A 0 ms delay.                     |
| Turn to D2, then D3 before D2's timer fires: at D2's fire time nothing is written, then D3 is | A missing `clearTimeout`.         |
| A `title`-only change is silent, and empties a held sentence                                  | Speaking on any title change.     |
| A → B → A → B is re-read                                                                      | The same string with no new key.  |
| An athlete switch (unmount, mount with another day) is silent                                 | Module memory.                    |
| Focus: › pressed twice, Link to Link, then at the bound: the target is focused                | A day-stamped record.             |
| Focus: a `pointerdown` after the press cancels the fix                                        | No expiry.                        |
| Focus: no move when focus is not `<body>`                                                     | Not checking `isNowhere`.         |

**The e2e above** runs on `e2e:local`, and its focus assertion fails on the parent.

**A device probe**, recorded in the PR and owed by the maintainer: VoiceOver on iOS (TalkBack only
if a device exists), on a normal network and on Slow 3G. Record:

- one ordinary turn;
- one bound turn with the focus move;
- three quick turns;
- whether VoiceOver re-reads the relabelled arrow;
- whether a focus ring shows after a plain tap;
- how "Sat" and "·" are read.

**Merge does not wait for the probe;** the tech-debt entry stays open until it is recorded.

## Alternatives considered

- **`htmlLimitedBots: /.*/`:** it holds every page's shell app-wide. Rejected in the entry.
- **Speak at once, with no delay:** Next's assertive alert interrupts a polite region spoken before it.
- **Our own assertive region:** two alerts fighting.
- **Module-level memory** (the first draft): it cannot tell a client navigation away and back from a
  page turn, so it speaks on arrival, and it is shared across requests during server rendering.
- **A `focusin` trigger stamped with the day** (the first draft): it misses two or more presses, a
  Safari tap and the VoiceOver cursor.
- **The region inside the `<nav>`:** `dayLineText` matches twice.
- **Three focus targets** (the first draft): the same-link and both-bounds cases are unreachable
  without a remount, and `effectiveFloor ≤ yesterday` means one arrow is always live.

## Risks / rollback

- **A double, or at a bound a triple, utterance:** accepted, and the probe's question.
- **Rollback:** revert. No data, no migration.

## Out-of-scope

- Silence between an activation and its commit on a slow link (pre-existing, recorded in the PR).
- Other pages' announcements.

## Decisions

- **Focus at a bound: the same arrow** _(maintainer, 2026-11-30, through the board)_. The pressed
  arrow stays focusable as `<button type="button" aria-disabled="true">`, and a repeat press is a
  no-op. This is a dated change to #166's `disabled` choice: the button is still read as dimmed and
  still measured at 44px, but it is no longer removed from focus. Lane E had proposed the other
  arrow.
- **The device check stays open** _(maintainer, 2026-11-30)_: the tech-debt entry reads "shipped,
  device check owed" until it is heard on VoiceOver or TalkBack.

## Review-response log (adversarial panel)

### Engineering + UX panel (round 1), 2026-11-30

> Models: Fable for all three lenses (plan-with-panel's sanctioned model).

| #   | Lens                              | Critique (short)                                                                                                           | Verdict                   | Resolution                                                                     |
| --- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------ |
| P1  | Scope, Correctness, UX (BLOCKING) | Module memory cannot tell away-and-back from a page turn, so it speaks on arrival; the remount premise is already answered | **accepted**              | Settled from Next's source: no remount. Component refs in an unkeyed island.   |
| P2  | Correctness, UX (BLOCKING)        | The day-stamped `focusin` trigger misses two or more presses, a Safari tap and the VoiceOver cursor                        | **accepted**              | A recorded activation (`click`), consumed once and expiring. A two-press test. |
| P3  | Correctness, Scope (BLOCKING)     | A region inside the `<nav>` makes `dayLineText` match twice                                                                | **accepted**              | The region is outside the `<nav>`; `steps.ts` is untouched.                    |
| P4  | Correctness, UX (BLOCKING)        | Writes "on a render": shared on the server, stale under transitions                                                        | **accepted**              | Render is pure; one layout effect.                                             |
| P5  | Scope, Correctness                | Three focus targets; two are unreachable                                                                                   | **accepted**              | One target; the strip fallback dropped.                                        |
| P6  | UX                                | "Other arrow" reverses direction under the same key                                                                        | **accepted** (maintainer) | § Decisions: the same arrow, aria-disabled.                                    |
| P7  | UX, Scope                         | Closing the entry with an unprobed fix                                                                                     | **accepted**              | The entry stays open, "device probe owed". Merge does not wait.                |
| P8  | UX                                | "After Next's alert" overclaims; collapse cannot happen                                                                    | **accepted**              | Reworded as an ordering margin and a superseded-timer guard.                   |
| P9  | UX                                | The region keeps a stale sentence                                                                                          | **accepted**              | Emptied on a title-only change and 5 s after a write.                          |
| P10 | Scope, Correctness                | Gate 1 was wrong; `constants.ts` and `day-page.md` were missing                                                            | **accepted**              | Gate 1 rewritten; constants exported from the island; the guide added.         |
| P11 | Scope, Correctness                | The e2e was weekday- and fixture-dependent, and cost a new athlete                                                         | **accepted**              | It rides the existing no-program-athlete flow, by keyboard, both bounds.       |
| P12 | Correctness                       | Unit tests that pass on a broken implementation                                                                            | **accepted**              | Each test names the mutation it kills.                                         |
| P13 | Scope, Correctness                | Reuse `isNowhere`; the same title needs a new key                                                                          | **accepted**              | Both in Design.                                                                |
| N   | All                               | NITs: one constant name, `contents` root, `preventScroll`, the #166 attribution                                            | **accepted**              | Applied.                                                                       |

### Built, 2026-11-30: one deviation

- **`DAY_ARROW_ATTR` lives in a plain `day-arrow.ts`, not in the island.** Exported from the `'use
client'` island, it reached the server `DayNav` as a client reference, and the arrows rendered with
  no marker. jsdom passed; `e2e:local` caught it. `docs/lessons.md` → Next.js 16.
