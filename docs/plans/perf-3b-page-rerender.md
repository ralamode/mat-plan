# PERF-3 step 2 — measure the page re-render, then make it cheaper before removing it

> Backlog: [plan.md](../plan.md) row PERF-3, step 2. Parent: [perf-3-tick-latency.md](./perf-3-tick-latency.md)
> (step 1, #821). Milestone: Beta 0. Tags: `FAM-1`, `tech-debt`. **Plan only; reshaped by a seven-lens
> panel. The maintainer picked A then C (2026-11-26).**

## Amendment (2026-11-29): measured, and re-ordered by the maintainer

⚠️ This block supersedes "A cheaper step that keeps today's behaviour", the order in "Decision for
the maintainer", and "If A is chosen: acceptance". They stay below as the record. Built by the Tech
Debt lane (the board handed it over, 2026-11-28).

### What the measurement found

A local production build, a throwaway database, a delay injected before every query (5 and 10 ms,
for Neon's round trip), 12 taps per run, with and without LTE plus a 4× slower CPU; the method is
step 1's. The maintainer's iPhone recording of production (2026-11-26) shows the same picture.

| A ✓ at 5 ms per query          | Queries / sequential round trips | ms                       |
| ------------------------------ | -------------------------------- | ------------------------ |
| (a) the write                  | 12–23 / all serial               | ✓ 149, re-✓ 101, un-✓ 79 |
| (b) the page re-render         | 15–17 / 14–16                    | 96–118                   |
| the row settles (tap → answer) | —                                | ≈ (a) + 8                |
| the page is applied            | —                                | ≈ (a) + (b) + 7–20       |

1. **The dashed look lasts as long as the write, not the re-render.** Next resolves the action's
   result and streams it before the page (`server-action-reducer.js:258`, then `:298-316`), so the
   row settles at (a). Running the page's reads together (the old step 2) would not shorten the
   dashed look; it would only shorten the catch-up below. In production, (a) also carries Clerk
   (≈ 130 ms a call) and Upstash (≈ 20 ms), which are blank locally.
2. **The card's flash is the card trailing its rows.** A set-table card's "all done" tint
   (`set-table.tsx:115`) and the workout's "N of 10" (`workout-card.tsx:56`) are read from the
   server's rows, so they change at (a) + (b): ≈ 110 ms after the row on a ✓, ≈ 200 ms on an un-✓.
   A single-row card tints from the row's own state (`item-card.tsx:107`), at the tap. So the two
   kinds of card disagree, and a set-card repaints twice when a quick ✓ and un-✓ cross "all done".
   No layout moves: the measured layout shift is 0, with no long tasks.
3. **A tap on a row that is saving is dropped.** `press()` returns while a write is pending
   (`use-row.ts:480`), so a quick undo is lost; another row's ✓ waits for the first to be sent
   (Next sends one action at a time). No row reverted on its own in 15 timed sequences.

### The order (maintainer, 2026-11-28: "card first, then the save"; "queue the last tap")

| PR    | What                                                                                                                                                                                                                                | Why first                                                                 |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **1** | **The card follows its rows at the tap.** Each row reports its shown state to the day, beside `setRowBusy`, and the set-card's "all done" and the workout's count read the rows' shown states over the server's. Client only.       | The flash the maintainer sees; small; no server change                    |
| **2** | **A faster write.** The action reads the household scope once and passes it down (`cache()` does not de-duplicate inside an action), stops re-reading the athlete, runs its independent reads together, and counts its Clerk calls. | The dashed look's length; step 3 of the parent plan                       |
| **3** | **The last tap during a save is kept.** A press while the row is saving records the state the person asked for; when the save settles, the row sends it if it differs. The last tap wins.                                           | The lost undo; after 2 the window is shorter, so its UX is easier to read |
| **4** | **The page's reads run together.** The old step 2, now the smallest win: it shortens only the catch-up of counts that PR 1 already shows at the tap.                                                                                | Last                                                                      |

PR 1 and PR 3 change what a person sees, so each gets the UX panel before code (AGENTS.md → UI PR
rules). PR 2 and PR 4 change nothing on screen.

### PR 1's design

- **What a row reports.** `setRowShown(rowKey, logged | null)` on the day context, beside
  `setRowBusy`. `null` means "agree with the page". A row reports `true` or `false` only while its
  shown state differs from its prop (a pending ✓, a pending un-✓, or its own settled answer the page
  has not caught up with), and goes back to `null` when the page agrees, so nothing is counted twice.
- **What reads it.** `SetTable`'s `allDone` and the workout's `done` overlay the reported states on
  the server rows. A row that refuses (an error) reports `null` at once, so the tint and the count
  never claim a set the server refused.
- **What does not change.** The single-row card (already shown at the tap), Collapse (held while
  busy, as today), the "Done ✓" wording, and the server's answer, which still corrects everything when
  it lands.

### PR 3's design (the UX panel decides the open question)

- **Where the extra tap goes.** A `queued` intent in `useRow`: a press while `pending` records the
  opposite of the state being saved, and a second press clears it; the last one wins. On settle, if
  `queued` differs from the settled state, the row presses once more.
- **Open:** does the row show the queued state at once (the ✓ empties while the first save is still
  in flight) or keep the dashed look until both are done? And what does a screen reader hear?

### Acceptance

- PR 1: the set-card tint and the count change in the same commit as the row (React profiler), on
  both ✓ and un-✓, and a refused ✓ never tints. Unit tests over the overlay, and an e2e that times
  the tint against the row.
- PR 2: fewer sequential queries in the write, recorded before and after with the counting wrapper,
  and the number of Clerk calls per ✓. Every boundary test, `db:verify` and mutation proof unchanged.
- PR 3: ✓ then a quick un-✓ ends un-✓'d, a third tap ends ✓'d, and no tap is lost (e2e with timed taps).
- All: the maintainer's phone, re-measured after deploy (with the maintainer's go).

## Where this sits

- **Pillar:** the day page (FAM-1). Step 1 (#821) stopped the ≈ 16 prefetches after each ✓. What is
  left on the server side of a ✓ is the day page re-rendered inside the response (≈ 17 queries) and
  the write itself (≈ 15, step 3).
- **The wider performance track** _(maintainer, 2026-11-26)_ owns the "send only what changed"
  design below; this step records what it will take.
- _Roadmap alignment (2026-11-26): checked against the private roadmap; nothing to add here. The
  v1.5 offline queue (`/api/sync`, TanStack Query, [spec](../spec.md) §6) is where a client-side copy
  of the day naturally lands._

## What the panel found (2026-11-26)

The first draft of this plan made the ✓ answer with its row only: the phone would patch its own copy
of the day, and re-read it at defined moments through a new GET route. Seven lenses (correctness,
scope, architecture, reuse, security, privacy, UX) reviewed it. None found a security or privacy
blocker. All found that it is far larger than it looked, because today the rest of the screen learns
about a ✓ from the page that comes back with it. Doing it correctly needs all of this:

| Need                                                                                                                                                                                                                                                                                                                               | Found by                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **Contract additions:** `DayRow.extra` (an un-✓'d extra set is dropped by the server, and the phone cannot tell it from a prescribed one), `prescribedText` in `RowResult` (re-✓ and revive restore or re-freeze it), and `previous` for a new extra set                                                                           | correctness, architecture, reuse    |
| **A keyed store at module level** (`useSyncExternalStore`, keyed by athlete and day) that wraps the actions (send, success, settle), so a ✓ answering after an athlete or day switch lands on its own day, never another child's                                                                                                   | correctness, architecture, security |
| **A log of settled writes replayed onto every server copy** (props or a re-read), instead of "props wait for pending writes", which brings back an un-✓'d set as ticked                                                                                                                                                            | correctness, UX                     |
| **Midnight:** a tab left open overnight logs onto yesterday under a "Today" title, because nothing re-renders the page; needs a date check on returning to the tab                                                                                                                                                                 | UX                                  |
| **Clear this day's dialog** computed on the phone from the same copy, or it names stale counts in a destructive confirmation                                                                                                                                                                                                       | correctness, UX, architecture       |
| **The re-read route:** refresh the Clerk token first (it expires in ≈ 60 s and is not refreshed in a hidden tab, so the first read after unlock is likely a 404), one shared day-resolution helper, no `athletes` in the response, a 404 that clears what the phone kept, a reset on sign-out, SECURITY.md and data-inventory rows | security, privacy, reuse            |
| **A page-wide rule** for what a re-read may change silently (row states only) and when it must ask (archived, programs changed, `writable` turned false)                                                                                                                                                                           | UX, architecture                    |
| **The design-preview fake becomes the shared patch**, not a third copy; the contract proof lives in `db:verify`, chained (✓ → un-✓ → re-✓), with a mutation patch that turns it red                                                                                                                                                | reuse, correctness                  |

That is several PRs in the app's most important screen, and the panel's scope lens asked the question
it could not answer: **how many milliseconds of a ✓ is the page re-render?** The parent plan measured
the phone's render at ≈ 10 ms, after the row settles. The server's share of the production POST
(137–258 ms to first byte) has not been split out.

## A cheaper step that keeps today's behaviour

The re-render is slow mostly because its reads run **one after another**. On a ✓ today
(`app/p/[profileId]/page.tsx`): session → athlete (`:82`) → household state (`:86`) → time zone
(`:92`) → the day's plan (`:100`, itself ≈ 8 queries in a row in `day-plan.ts:107-233`) → entries and
clears (`:151`, together) → last bodyweight (`:169`) → the athlete list (`:200`). Several do not
depend on each other: household state, the time zone and the athlete list do not need the plan, and
some of the plan's own reads (logged rows, prescriptions) need only the athlete and day.

Running the independent reads together keeps everything the page shows exactly as it is (the response
still carries the page, so counts, Collapse, Clear and midnight all behave as today), and it shortens
every page load, not only a ✓.

## Decision for the maintainer

| Option                                         | What                                                                                                                                                                                                                           | Size           | Risk                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | -------------------------------------------------------------------- |
| **A. Measure, then parallelise (recommended)** | (1) split the production POST's time into write vs re-render from Vercel's function logs and the Sentry action span (no code); (2) run the page's independent reads together; (3) step 3 (the write reads the household once). | 1–2 small PRs  | low: no change to what the screen shows                              |
| B. The row-only design now                     | everything in the table above                                                                                                                                                                                                  | 4–5 PRs        | high: the screen's state moves to the phone, in the heart of the app |
| C. Defer to v1.5                               | do A now; build the row-only design with the offline queue, where TanStack Query and an outbox provide the store, the write log and the re-read the panel asked for                                                            | A now, B later | low now                                                              |

**Maintainer's pick (2026-11-26): "A then C".** _(Recommendation was A now, then C.)_ If the measurement shows the re-render is a large share of a
phone ✓ even after parallelising, B comes back with this table as its requirements list.

## If A is chosen: acceptance

- The production POST's time is split into write and re-render, recorded here, before any code.
- On a local production build with a counting wrapper, the ✓'s response does the same queries in
  fewer sequential round trips (the number is recorded before and after).
- Production, with the maintainer's go: time to first byte of the ✓'s POST, before and after.
- Nothing the page shows changes; every unit, `db:verify` and e2e proof passes unchanged.

## Review-response log (seven lenses, 2026-11-26)

> Lenses: correctness, scope, architecture, reuse, security, privacy, UX (all three sub-lenses).

| #                         | Lens                          | Critique (short)                                                                                         | Verdict      | Resolution                                                                 |
| ------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------- |
| SC-B1                     | Scope                         | The catch-up route, epoch and visibility rule are a hand-built query cache before v1.5                   | **accepted** | Option C defers it to the offline queue.                                   |
| SC-S1                     | Scope                         | No millisecond figure for what the work saves                                                            | **accepted** | Option A measures first.                                                   |
| SC-S2                     | Scope, UX, arch.              | `WorkoutCard` and `ItemCard` are already memoised                                                        | **accepted** | Draft's `React.memo` row was wrong; removed.                               |
| SC-S6                     | Scope                         | The 2b "safety net" claim was wrong (server props replace the patch in the same answer)                  | **accepted** | Split removed with the design.                                             |
| C-B1, R-B2, A-B1          | Correctness, reuse, arch.     | Un-✓ of an extra set cannot be patched without a contract field                                          | **accepted** | Listed as a requirement for B.                                             |
| C-B2, R-B1, A-B2          | Correctness, reuse, arch.     | `workoutProgress(workout)` cannot be the server's rule (it counts before filtering)                      | **accepted** | Requirement for B: delta update, server's loop untouched.                  |
| C-B3, A-B1                | Correctness, arch.            | The wire input cannot locate or rebuild a re-✓'d row                                                     | **accepted** | Requirement for B: a located patch input; `prescribedText` in `RowResult`. |
| C-B4, UX-P1-1             | Correctness, UX               | "Props wait for pending writes" restores a saved or un-✓'d row wrongly                                   | **accepted** | Requirement for B: replay a settled-write log onto every server copy.      |
| C-B5, A-S1, SEC-S4        | Correctness, arch., security  | The store must be keyed by athlete and day and live beyond one mount                                     | **accepted** | Requirement for B.                                                         |
| UX-P1-3/4                 | UX                            | Midnight: dropping the in-response render loses today's "Yesterday" correction                           | **accepted** | Requirement for B; A keeps the render, so nothing changes.                 |
| UX-P1-5, C-S1, A-B3, R-S5 | UX, correctness, arch., reuse | Clear this day's dialog names stale counts                                                               | **accepted** | Requirement for B; A keeps the server's summary current.                   |
| SEC-S3, PRIV-S2/S3        | Security, privacy             | Clerk token expiry makes the re-read's first try a 404; a 404 must clear the kept day; reset on sign-out | **accepted** | Requirements for B's route.                                                |
| PRIV-S1, SEC-S1/S2, R-B3  | Privacy, security, reuse      | No `athletes` in the response; `today` from the cookie; one shared day resolver                          | **accepted** | Requirements for B's route.                                                |
| R-S2, A-S2                | Reuse, arch.                  | The design-preview fake already applies writes; it must become the shared patch                          | **accepted** | Requirement for B.                                                         |
| UX-P2-2                   | UX                            | A 60 s re-read lands under a thumb; re-read after a stale refusal instead                                | **accepted** | Open question 1 of the draft answered: no timer.                           |
| —                         | Privacy, security             | No blocker: same audience, `no-store`, no new processor, bodyweight absent                               | noted        |                                                                            |

### Measurement, first pass (2026-11-26, production dashboards, read with the maintainer's go)

Vercel Observability, `/p/[profileId]`, last 12 h, 136 invocations: time to first byte p75 **283 ms**;
duration avg 2.31 s / p75 3.47 s / p95 9 s (includes streaming and Fluid's shared time, not what a
phone waits for); active CPU p75 481 ms, which does not reconcile with the route's 10 s total over 136
calls (≈ 74 ms average), so it is not relied on; cold starts 5.9 %. External calls: Clerk ≈ 130 ms
(32 calls), Upstash ≈ 20 ms. Neon is not listed (not a `fetch`). Vercel tracing is not configured, so
production cannot split write from re-render. **Next:** a local breakdown on a production build with
an injected per-query delay matching Neon's in-region round trip, before any parallelising PR.
