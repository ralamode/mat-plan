# PERF-3 step 2 — measure the page re-render, then make it cheaper before removing it

> Backlog: [plan.md](../plan.md) row PERF-3, step 2. Parent: [perf-3-tick-latency.md](./perf-3-tick-latency.md)
> (step 1, #821). Milestone: Beta 0. Tags: `FAM-1`, `tech-debt`. **Plan only; reshaped by a seven-lens
> panel. The maintainer picked A then C (2026-11-26).**

## Amendment (2026-11-29, v2 after a three-lens panel): measured, re-ordered, re-split

⚠️ Supersedes "A cheaper step that keeps today's behaviour", the order in "Decision for the
maintainer", and "If A is chosen: acceptance" (left below as the record, each with a signpost).
Built by the Tech Debt lane (the board handed PERF-3 step 2 over, 2026-11-28).

| Superseded passage                                     | Replaced by                                                           |
| ------------------------------------------------------ | --------------------------------------------------------------------- |
| "A cheaper step…": run the page's reads together first | the PR table below: the card first, then the write, the tap, the page |
| "Decision…": A = measure, parallelise, then step 3     | the maintainer's order (2026-11-28) and this block's split            |
| "If A is chosen: acceptance"                           | "Acceptance" below                                                    |

### What the measurement found

Local production build, throwaway database, 5 and 10 ms injected before every query (Neon's round
trip), 12 taps per run, with and without LTE + a 4× slower CPU; step 1's method. The maintainer's
iPhone recording of production (2026-11-26) shows the same.

| A ✓ at 5 ms per query  | Queries / sequential round trips | ms                       |
| ---------------------- | -------------------------------- | ------------------------ |
| (a) the write          | 12–23 / all serial               | ✓ 149, re-✓ 101, un-✓ 79 |
| (b) the page re-render | 15–17 / 14–16                    | 96–118                   |
| the row settles        | —                                | ≈ (a) + 8                |
| the page is applied    | —                                | ≈ (a) + (b) + 7–20       |

1. **The dashed look lasts as long as the write.** Next resolves the action's result and streams it
   before the page (`server-action-reducer.js:258`, `:298-316`). Running the page's reads together
   only shortens the catch-up of what the page alone draws. Of a ✓'s ≈ 20 statements, four run
   before the transaction (membership, the athlete, membership again, the activity type); the rest
   share one connection in an order `docs/architecture.md` §2i calls the contract, so they cannot run
   together. In production the write also carries Clerk (≈ 130 ms a call, how many per ✓ is not yet
   counted) and Upstash (≈ 20 ms).
2. **The card's flash is the card trailing its rows.** A set-card's "all done" tint
   (`set-table.tsx:115`) and the workout's count (`workout-card.tsx:56`) read the server's rows, so
   they change at (a) + (b); a single-row card tints from the row's own state at the tap
   (`item-card.tsx:107`). No layout moves (0 layout shift, no long tasks).
3. **A tap on a row that is saving is dropped** (`use-row.ts:481`). No row reverted on its own in 15
   timed sequences.
4. **Found by the panel:** every un-✓ of a row with a number flips it three ways (logged, an empty
   field with the placeholder, refilled at settle; `use-row.ts:232-233`, `:422-423`, since #446), and
   anything typed in that window is overwritten.

### The split and order (maintainer, 2026-11-28: card, then the write; keep the last tap)

| PR     | What                                                                                                                            | Changes the screen | Gate                |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------- |
| **1a** | The set-card's tint follows its rows' shown state at the tap                                                                    | yes                | UX panel (this log) |
| **1b** | The workout's numbers follow at the tap through one tested `shownProgress()`; "Done ✓" and Collapse wait for the last save      | yes                | UX panel (this log) |
| **2a** | The row actions stop pre-reading the athlete, so a write resolves the household once                                            | no                 | security lens       |
| **2b** | The athlete and the activity type, both before the transaction, read together                                                   | no                 | —                   |
| **3**  | A tap during a ✓ or un-✓ is kept and sent from a fresh render after the save; the number cells show text until the row is quiet | yes                | UX panel (this log) |
| **4**  | The page's independent reads run together                                                                                       | no                 | —                   |

### PR 1 (1a, 1b): what the card reads

- **1a, the tint, is `SetItem`-local.** _As built (2026-11-29, #837):_ each `SetRow` reports
  whether it shows logged through a sibling channel, `onShown`, kept beside `onMessage` by one
  per-set state helper (`usePerSet` in `set-table.tsx`); `allDone` reads each report, or the row's
  prop where there is none. No day-level state. **What makes it correct** is a layout effect in
  `use-row.ts` that, after every commit, reports what the row shows when it differs from the last
  report, before the paint. `start` (a ✓ or un-tick begins) and `fail` (a refused ✓) also report
  in the batch that changes the row, which only saves the second render pass; a refused un-tick is
  left to the layout effect, so its "logged again" lands with the row's message (also reported
  from a layout effect) and the card is never tinted under it. A row that leaves drops its report,
  and a write that settles after it left reports nothing. Replaced: _"Each `SetRow` reports its
  shown state through the existing `onMessage`/`withMessage` channel (`set-table.tsx:77-89`),
  widened; … The report is made in `press()` in the same batch as `setPending` (effect cleanup kept
  for unmount), so the row and the card change in one paint, on a tap, a settle and a refusal."_
- **1b, the count, is one pure function**, `shownProgress(workout, shown)` in `components/day/`,
  fed by a day-level map in `DayBody` state (only its stable setter on the context, so a tap
  re-renders its row, its card and its workout heading only) and passed to the memoised
  `WorkoutCard` as numbers, as `notSaved` is. **Rules:** it compares each report with the row's
  current prop at render (never a stored delta); only items with `prescriptionPublicId !== null`
  count; a reported-✓ row the page does not list adds to `done` and `total` together; an extra set
  moves `total` with its ✓ and un-✓ through `DayRow.extra` (decided 3). _As built (2026-11-30,
  1b):_ the signature is `shownProgress(workout, workoutKey, shown)`, the map keyed by `rowKeyOf`;
  it is fed by the same report as 1a's tint (one report in `use-row.ts`, two readers, both kept by
  `useReports`, 1a's `usePerSet` lifted to `use-reports.ts`); and an extra set is
  `prescribedSets !== null && row.set > prescribedSets`, the contract's `DayItem.prescribedSets`
  (decided 3, as built). Replaced: _"an extra set moves `total` with its ✓ and un-✓ through
  `DayRow.extra` (decided 3)"_.
- **"Done ✓" and Collapse wait for the last save.** While a row of the workout has a ✓ or un-✓ in
  flight, the heading reads the plain count ("10 of 10"); "Done ✓" and Collapse arrive when it
  settles (an in-flight prop separate from `busy`). _(maintainer, 2026-11-30): only a save that
  can change done-ness holds it._ A ✓ or un-✓ of a prescribed set within its prescription; a bonus
  or listed extra set and a removed item's row never hold it, and Collapse stays held for any write
  through `busy`. Replaced: _"While a row of the workout has a ✓ or un-✓ in flight"_, which held it
  for any of them.
- **No new live region and no new sentence**: a ✓ still says one sentence at settle.

### PR 2 (2a, 2b): the write, inside the DAL rules

- **2a.** The row actions stop calling `getProfileByPublicId` before the write; the one DAL call per
  write resolves the scope once and hands it to its private helpers in `lib/dal/day/`. No scope
  crosses into `app/` (write-path invariant 2; `scope.test.ts`; the parent panel's row in
  `perf-3-tick-latency.md`). The writer's in-transaction `openProfile` stays. The profile scope-miss
  report moves to the DAL's `not_found` path for all four writes. The tests that move are named in
  the PR (`row-actions.test.ts`, the action matrix's four actions become household-addressed as
  `reorderProgramsAction` is, `day.test.ts`). Every refusal's bytes are unchanged, and an unknown
  athlete still means no writer call. _As built (2026-11-30, 2a):_ the helper is `rowScope` in
  `lib/dal/day/row-scope.ts` (the scope, then the athlete in it by `isLiveProfile`, selecting
  `public_id` only; a miss reports `resolve_profile` there). Recorded per write, by
  `row-actions.statements.test.ts` over the recording pool with lane E's writers stubbed: Clerk
  `auth()` 3 → 2, membership lookups 2 → 1, statements before the writer 3 → 2 (a ✓: 4 → 3, its
  activity type). The `auth()` left is `enterMutation`'s. Ten other actions resolve two to four
  times, not the 12 estimated (`tech-debt.md`); `catalog.ts`'s docblock and a comment in
  `app/p/profile-actions.ts` were corrected with the three. `rowScope` returns a scope, so it is a
  household resolver: its review added it to `scope.test.ts` → `SCOPE_RESOLVERS`, the list guard 5
  keeps above `lib/dal` and `scoped.test.ts` reads as a resolved scope.
- **2b.** The athlete and the activity type, read together before the transaction and after the
  limiter. Nothing inside the transaction is reordered; the session → limiter → parse order stays.
  _As built (2026-11-30, 2b):_ `logDayRow` awaits `rowScope` and `getActivityTypeIdByKey` together.
  After 2a the athlete read lives inside `rowScope` (scope, then athlete), so "together" is the
  activity type alongside that pair: one round trip off a ✓, none off the other three writes, which
  never read the activity type. The activity type is now read for a refused athlete too (a shared
  reference read, revealing nothing).
- **Honest size:** locally 2a + 2b remove ≈ 3 of ≈ 20 round trips (≈ 15 ms of 149). The production
  win is the duplicate scope resolve: 2a records the `auth()` and membership calls per ✓ before and
  after, and corrects the three docblocks that say `cache()` shares them inside an action
  (`session.ts`, `household.ts`, `profiles.ts`), with a lessons entry and one tech-debt entry for
  the other 12 actions that resolve twice. No request-scoped memo is built here.

### PR 3: the kept tap

- **What is kept.** Only during a ✓ or un-✓; a press during a Change's save stays dropped (keyboard
  included). One slot per row, last tap wins; a tap that undoes the queued one clears it.
- **When it is sent.** From an effect on "not pending and queued", reading fresh state, cleared in the
  same batch — never from the settling closure. It follows invariant 11: if anything was typed since
  the tap, the un-tick's settle does not overwrite it, and the follow-up is a `logRow` with the
  typed numbers, never a re-tick of the old load.
- **What is shown.** Every tap flips the ✓ and `aria-pressed` at once; the dashed border, `aria-busy`
  and "Saving…" hold until nothing is in flight or queued. The number cells show text (logged style
  or the muted kept style) until the row is quiet, so fields come back once, filled. No
  `aria-disabled` during a ✓ or un-✓ (kept for a Change). One sentence when quiet, naming the final
  state; a tap that only clears the queue says nothing. A queued tap counts as pending (the leave
  warning) and busy (Collapse).
- **When the first save is refused.** The queue is dropped and the row shows that refusal as today;
  on `retry` with a tap queued, the page reloads to show what is stored. `closed_day` drops it.
- _As built (2026-11-30, PR 3):_ the slot is `keptTap` in `use-row.ts`; `press` keeps or clears it
  and `send` (the old `press` body) makes the write, from an effect on "not pending and kept".
  `send` clears the slot in the batch that starts its write: `react-hooks/set-state-in-effect`
  refuses a clear written in the effect itself, and no rule is disabled. Recorded differences:
  (1) the double-tap guard was first built for a busy row only, so that a second tap after a fast
  save had landed was sent as before; reversed: the guard applies on every tap ("Always, as
  decided", maintainer, 2026-11-30), so a fast double tap never un-logs a set and a deliberate
  un-tick inside 300 ms is ignored, the accepted cost. It compares the taps' `event.timeStamp`s,
  as the program builder's `isSameTap` does, so tests state each tap's time (`taps` in
  `day-test-utils.tsx`); (2) the
  "un-tick's settle does not overwrite typing" rule holds by construction, since the cells are text
  until the row is quiet and no field exists to type in, so there is no separate guard; the test
  watches every commit for the field coming back empty; (3) an un-tick in flight keeps the numbers
  it removes (`Pending`), since the page's data can drop the entry before the action answers and
  the cells would otherwise empty for a commit; (4) only a repeating Enter is cancelled at the key,
  since Space clicks on release; (5) "one sentence when quiet" moves every row write's sentence
  from the settle to an effect; (6) the e2e named "✓ in flight" does not hold its POST, so a
  sibling test in `day-page.spec.ts` holds the un-tick's POST, taps again and checks the reload;
  (7) #839's P2: the count's reserved width is `min-w-[10ch]`, which holds "600 of 600" (30 items
  × 20 sets), not a two-digit bound; (8) **"on `retry` the page reloads" is replaced** (#845's
  review, P1-1): offline, Next 16 turns a failed `router.refresh()` into a browser navigation, so
  the automatic reload put the browser's offline page over the screen and lost every row's typing.
  A refused save that drops a kept tap now shows "Couldn't confirm this saved." (`retry`,
  `own_hidden`) or its own refusal, with Reload for the person to press, and does not count as "not
  saved" (P2-1); (9) the kept tap holds what the person asked for (`want`), not a toggle (P1-2):
  when the save lands on a row that already shows it, because another phone wrote the same set,
  nothing is sent. Replaced: _"on `retry` with a tap queued, the page reloads to show what is
  stored"_; (10) a tap landing after a refusal's answer and before its render gets the same
  dropped-tap copy (one rule, `refusalShown`, recast in `send`), and after `closed_day` nothing is
  said (#845's final review round).

### PR 4: the page's reads

- _As built (2026-11-30, PR 4):_ the reads that need only the athlete and the day start together;
  every statement is the one it was, with the same SQL and values. **The graph** (a day with a
  program, a logged set and a Previous, nothing weighed in): the session, then the athlete, then four
  at once (the resolver's athlete, the athlete list, entries, clears), then the resolver's live anchor
  (assignments → week slots) beside its logged rows (→ their values), the entries' sets beside them
  and "Last time" after the entries; then the prescriptions, movements and PREVIOUS (with its
  values), which need what came before. **Counted** by `day-page.reads.test.ts` (the real page, DAL
  and resolver over a gated pool, one round trip answered at a time; React's `cache()` modelled per
  render): **19 statements in 18 round trips before** (the same file run against `main` at 49e235d0),
  **10 after**; the resolver alone 11 → 8. **Pool ceiling:** `DB_POOL_MAX`, 10 per instance, pinned in
  `createDbPool` (#858's review; it was pg-pool's default). A render's peak is 4 statements in
  flight, in one round trip only, 3 or fewer in the others (2 before); a connection is held for one
  statement, so the ceiling is on statements in flight across the instance, and one past it queues
  (`day-page.md` invariant 8). ≈ 20 would be safe behind Neon's transaction-mode PgBouncer if the
  re-measure shows queueing. **Timing:** not on a
  production build. In-process, with 5 ms before every statement's answer, 25 renders: median
  **116 ms before, 60–64 ms after** (the same model as the 2026-11-29 measurement's (b), 96–118 ms).
  Recorded differences: (1) the page's entries, clears and "Last time" moved into `resolveDayView`
  (`readDayRecords`), so they can start beside the plan; a future day's still wait for its plan,
  because only a future day can fall back to today; on a fallback, today's records read beside
  today's plan (12 round trips, 16 before; #858's review), and records read for a day that moved
  are read again; (2) `getDayPlan` reads the athlete list for an athlete the resolver then does not find (the
  household's own live athletes; the answer is still `null`); (3) on a pool that has fewer idle
  connections than a render's fan-out, the render opens new ones (a TLS handshake each), so the first
  render on a cold instance may gain less than the count says; pg closes an idle one after 10 s.
  (4) `resolveDayPlan` now overlaps its own queries, so its executor must be a pool in the app
  (its docblock; a single pg client queues them with a pg 8 deprecation that pg 9 removes); no guard,
  since `db:verify` hands it a PGlite transaction.
  Not measured in production; the maintainer's re-measure at the gym is the check.

### What PR 1 and PR 3 are not (a day-page invariant)

The shown map and the queue are booleans and one slot per row, in React state inside `DayBody` or
the row, never module-level; written only by a row's report and read only by `SetItem.allDone` and
`shownProgress`; never read by a write, Clear or a notice; `refresh()` stays in every row action.
This is not option B's store. A new reader needs this plan amended. _As built (2026-11-30, PR 3,
after #845's review):_ the kept tap is also read by its row's `busy` (which `amend` and `press`
check), by `press` (which clears it or keeps one), and by `send(kept)`, whose comparison of `want`
with what is stored decides whether a write is sent; `fail` drops it. A ref mirror (`keptNow`) is
what `press`, `fail` and the sending effect read, so a tap landing after a write starts or lands
and before the next render is never overridden or dropped; what a tap toggles is the committed
render (what is on screen), never a value `fail` has already moved (F1). `fail`'s `keep(null)`
drops the slot with the refusal, so the row is not busy under its message and the tap never
reaches the effect (F2). It decides no write's numbers and never reloads the page.

### Acceptance (each can fail)

- **1a / 1b:** component tests with a held action (`day-test-utils.tsx`'s `held()`): while the write
  is unresolved, the card's tint and the count change on ✓ and un-✓; "Done ✓" never appears while a
  save is in flight (a `MutationObserver` over the heading); after a refusal resolves: no tint, the
  server's count, "1 not saved"; the added-set, removed-item and catch-up-commit cases of
  `shownProgress`; a tap re-renders its row, its card and its workout heading only.
- **2a / 2b:** the statement count per write kind pinned in a test over `lib/dal/recording-db.ts`
  (before N, after at most M); the wrong-owner and scope-miss proofs still exist and name where they
  moved; `db:verify` and the mutation proofs unchanged; `auth()` and membership counts per ✓
  recorded here.
- **3:** component tests with held, then resolved or rejected, actions: un-✓ then ✓ → one
  `retickRow`, no `logRow`; un-✓, type another load, Enter → one `logRow` with the typed load, no
  `retickRow`; ✓ then tap → one `logRow`, then one `untickRow` with the result's id; ✓, tap, tap →
  one `logRow` only; H9's fixture through the queue; a rejected first save with a tap queued → the
  page reloads, nothing sent; one sentence per quiet row. The `day-page.spec.ts` "✓ in flight" e2e
  (which holds the POST) is extended, asserting the stored state after a reload.
- **All:** the maintainer's phone, re-measured after deploy (with the maintainer's go).

### Docs that ride with each PR

| PR      | Guide(s)                                                                        | Also                                                                                    |
| ------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1a / 1b | `day-page.md`: the invariant above, invariant 7 (re-render rule), 24 (finished) | screenshots at three widths                                                             |
| 2a      | `day-page.md` invariant 8; `write-path.md` invariants 1, 2, 13                  | the three docblocks; `architecture.md` §2b and §2i labels; `lessons.md`; `tech-debt.md` |
| 2b / 4  | `day-page.md`; `day-writers.md` if `day-plan.ts` changes                        | the pool ceiling for PR 4's parallel reads                                              |
| 3       | `day-page.md` invariants 11, 22 and the recorded-gap paragraph                  | `day-copy.ts` for the one new sentence                                                  |

### Decided (maintainer, 2026-11-29)

1. **"Done ✓" and Collapse wait for the last save**; the numbers and the tint move at the tap.
   _(maintainer, 2026-11-30): only a save that can change done-ness holds it_ (a prescribed set's
   ✓ or un-✓; a bonus or extra set's save never does).
2. **A second tap within ≈ 300 ms of the accepted one is ignored** (a named constant), and a tap
   after that is kept; `touch-action: manipulation` on the ✓, and `event.repeat` ignored.
3. **The extra-set case is fixed now, not accepted:** `DayRow` gains `extra` (a set beyond the
   prescription), so `shownProgress()` moves `total` with an extra set's ✓ and un-✓ and never
   understates. `day-shapes.ts` is a contract file (`program-contract.md`), so the field, its row in
   that guide and the resolver's value are the contract owner's commit (the Roadmap Thread) on
   1b's branch; 1b is therefore not client-only. _As built (2026-11-30, 1b):_ the contract owner
   chose `DayItem.prescribedSets: number | null` instead (the resolver's own count, `null` for a
   one-row type and a removed prescription); a row whose set is above it is an extra. It also
   covers an added set that is not logged yet, which a per-row flag could not, since the page lists
   no such row. Replaced: _"`DayRow` gains `extra` (a set beyond the
   prescription)"_.
4. **Still open, after 1a–2b are measured:** delay the dashed look ≈ 150 ms on a fast save (amends
   12c).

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

⚠️ Superseded 2026-11-29 — see § Amendment.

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

⚠️ Superseded 2026-11-29 — see § Amendment.

| Option                                         | What                                                                                                                                                                                                                           | Size           | Risk                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | -------------------------------------------------------------------- |
| **A. Measure, then parallelise (recommended)** | (1) split the production POST's time into write vs re-render from Vercel's function logs and the Sentry action span (no code); (2) run the page's independent reads together; (3) step 3 (the write reads the household once). | 1–2 small PRs  | low: no change to what the screen shows                              |
| B. The row-only design now                     | everything in the table above                                                                                                                                                                                                  | 4–5 PRs        | high: the screen's state moves to the phone, in the heart of the app |
| C. Defer to v1.5                               | do A now; build the row-only design with the offline queue, where TanStack Query and an outbox provide the store, the write log and the re-read the panel asked for                                                            | A now, B later | low now                                                              |

**Maintainer's pick (2026-11-26): "A then C".** _(Recommendation was A now, then C.)_ If the measurement shows the re-render is a large share of a
phone ✓ even after parallelising, B comes back with this table as its requirements list.

## If A is chosen: acceptance

⚠️ Superseded 2026-11-29 — see § Amendment.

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

## Review-response log (three lenses on the 2026-11-29 amendment)

> Lenses: UX (interaction, a11y, trust), correctness, architecture (all Fable). All three: v1 not
> ready. Every finding was checked against the code; v2 above is the result.

| #                | Lens               | Finding (short)                                                                                                                                                | Verdict           | Resolution in v2                                                                                                                       |
| ---------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| U1, C3, A-B2     | all                | A count overlay claims "Done ✓" on an added set, a removed item and the catch-up commit; un-✓ of an extra set flickers (C-B1, C-B2)                            | **accepted** (P0) | 1b's `shownProgress()` rules, one test per case; the extra-set case fixed with `DayRow.extra` (decided 3, the contract owner's commit) |
| A-B1, C-P0-2     | arch., correctness | "The action reads the scope once and passes it down" breaks write-path invariant 2 and `scope.test.ts`; already rejected by the parent panel                   | **accepted** (P0) | 2a drops the action's athlete pre-read instead; the scope stays in `lib/dal`                                                           |
| C-P0-1           | correctness        | The kept tap sent from the settling closure writes the wrong thing; during an un-✓, a typed new load could be re-ticked as the OLD load (the injury-risk rule) | **accepted** (P0) | 3 sends from a fresh render and follows invariant 11: typed numbers → `logRow`, never a re-tick                                        |
| U2               | UX                 | "Done ✓" at the tap is a claim before the save, on iOS with no leave warning                                                                                   | **accepted**      | the numbers move at the tap; "Done ✓" and Collapse wait for the last save (decided 1)                                                  |
| U3, C-out        | UX, correctness    | Fields churn and overwrite typing while a ✓/un-✓ settles (also today, since #446)                                                                              | **accepted**      | the cells show text until the row is quiet                                                                                             |
| U4               | UX                 | The kept tap's screen-reader contract: `aria-disabled` says "dimmed", two sentences per action                                                                 | **accepted**      | no `aria-disabled` during a ✓/un-✓; one sentence when quiet                                                                            |
| U5, C-P1-5       | UX, correctness    | A refused first save with a tap queued is undefined; "no tap is lost" is false for it                                                                          | **accepted**      | the queue drops; `retry` reloads the page; `closed_day` drops it                                                                       |
| U6               | UX                 | "Last tap wins" turns a double-tap into "not logged"                                                                                                           | **accepted**      | decided 2: ignore a second tap inside ≈ 300 ms; `touch-action: manipulation`                                                           |
| U7, A-S2, C-P1-4 | all                | "Beside `setRowBusy`" is effect-timed (one commit late), and a map in the context value re-renders every row                                                   | **accepted**      | 1a `SetItem`-local, reported in `press()`; 1b's map in `DayBody`, stable setter only                                                   |
| U8, A-S5         | UX, arch.          | The queue must not form behind a Change; a queued tap must count as pending and busy                                                                           | **accepted**      | stated in PR 3                                                                                                                         |
| A-S1             | arch.              | The line between a projection and option B's store is not written down                                                                                         | **accepted**      | "What PR 1 and PR 3 are not", mirrored as a day-page invariant                                                                         |
| A-S3, C-P1-6     | arch., correctness | The write's reads mostly share one transaction and cannot run together; PR 2's acceptance could not fail; the boundary tests move                              | **accepted**      | 2a / 2b split; ≈ 15 ms locally stated; a pinned statement count; the moved tests named                                                 |
| A-S4, C-P2-8     | arch., correctness | `cache()` does not share across an action's calls, but three docblocks say it does; 13 actions resolve twice                                                   | **accepted**      | 2a corrects the docblocks, adds a lessons and a tech-debt entry; no request memo here                                                  |
| A-S6             | arch.              | `plan.md`, `roadmap.md` and the parent plan still state the old order; no signposts                                                                            | **accepted**      | fixed in this PR                                                                                                                       |
| C-P1-7, A-also   | correctness, arch. | Wall-clock e2e and "React profiler" acceptance cannot fail on the bug                                                                                          | **accepted**      | component tests with `held()`; the e2e extends the held-POST test                                                                      |
| U-also           | UX                 | Delay the dashed look ≈ 150 ms on a fast save                                                                                                                  | **open**          | decided 4: still open, after 1a–2b are measured                                                                                        |
| A-nits           | arch.              | `use-row.ts:480` → `:481`; PR 4's pool ceiling; PR 3 vs Bodyweight/Life's tap                                                                                  | **accepted**      | citation fixed; pool ceiling in PR 4's docs row; the UX panel decided the program row's tap knowingly                                  |
