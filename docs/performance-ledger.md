# Performance ledger — the budgets, and what was measured

One place for how fast the app's main actions must be, and for every measurement taken against that.
Added with Beta 1's slicing (maintainer, 2026-11-30 to 2026-12-01), once there was a number to
protect: a ✓ on a phone sat in its saving state for 0.65 to 1.4 s in the first week of real use.
The principle is [Fast is a feature](./principles.md#5--fast-is-a-feature); this file is its record.

## The rules

1. **A budget only gets tighter.** It changes in a PR that cites the measurement that earned the new
   number. An action that misses its budget gets a row in [plan.md](./plan.md) or
   [tech-debt.md](./tech-debt.md); the budget does not move to meet it.
2. **A measurement says its date, device, network and method,** and whether it ran on production.
   The device is the model, its OS and the browser. The network is wifi or cellular, and where. The
   method is what marked the start and the end, how many taps (ten at least; twenty before quoting
   a p75), and the lowest, the median and the highest. An entry that lacks one of these is still
   recorded, with the gap named. It cannot tighten a budget, and it cannot close a re-measure that
   is owed.
3. **A phone is what counts.** A desktop or lab number shows where the time goes. It does not show
   what a person on a gym floor waits for, so it is context and never the standing.
4. **Production is measured only with the maintainer's go,** on the maintainer's own household. A
   measured ✓ is a real write, and the row is left as it was found.
5. **A new entry goes at the top of § Measurements,** in the PR that took it. Measurements are few
   (a release, a `PERF-*` step, the maintainer's own re-measure), so one file holds them. If lanes
   start adding them in every PR, they move to one file each, as the changelog did.

## Budgets

Latency budgets for an action that writes have two parts: when the tap is **shown** (the screen
answers) and when it is **saved** (the write has landed and the saving look is gone).

| Action               | What is timed                                      | Budget                                                                                                | Where the number comes from                                                                                                    | Standing                                                                                                                                                                 |
| -------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ✓ on a set           | Shown: the tap to the row's new look               | Under 200 ms                                                                                          | The [accepted prototype](./prototypes/beta-1/index.html)'s budget page                                                         | Lab only: the row re-renders at the tap, in about 1 ms of React time (2026-11-26). No phone number                                                                       |
| ✓ on a set           | Saved: the tap to the saving look gone             | **Proposed:** within 1 s at p75 on a phone                                                            | The prototype's figure for any save, which it calls a placeholder until measured. The maintainer has not yet set one for the ✓ | **Its slow end was over before `PERF-3`:** 0.65 to 1.4 s. **Not re-measured since `PERF-3`'s PRs merged** (#821, then six more through #858). The gym re-measure is owed |
| Opening the day page | The tap to the day's frame; then its largest paint | The frame in under 200 ms; LCP under 2.5 s at p75                                                     | The prototype ("Go to a screen"); [AGENTS.md](../AGENTS.md) → UI PR rules                                                      | No phone number. The server's share: time to first byte p75 283 ms (2026-11-26)                                                                                          |
| Move day             | Its sheet opening; shown; saved                    | The sheet in under 200 ms, with no request; shown under 200 ms; saved within 1 s at p75 (placeholder) | The prototype ("Open a sheet"; "Save, Put on, Move, Change days")                                                              | Not built: the G1 spec's chunks 2w and 4a                                                                                                                                |
| Change days          | The same three                                     | The same                                                                                              | The same                                                                                                                       | Not built                                                                                                                                                                |
| Core Web Vitals      | LCP, INP and CLS at p75, on mobile, from real use  | Under 2.5 s, under 200 ms, under 0.1                                                                  | [AGENTS.md](../AGENTS.md); [ADR 0001](./decisions/0001-observability-and-web-vitals.md)                                        | **Not measured.** `PERF-1` (a), real-user monitoring, is not wired, so nothing reads these from the field                                                                |

## Measurements

Newest first. "Lab" means a local production build on a throwaway database.

| Date       | What                                | Result                                                                                                                      | Device                                      | Network                                                    | Method                                                                                    | Source                                                                   |
| ---------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 2026-11-30 | The day page's reads                | Median 116 ms before `PERF-3`'s PR 4, 60 to 64 ms after                                                                     | None: in-process                            | None: 5 ms added before each statement                     | The real page, DAL and resolver over a gated pool, 25 renders. Not a production build     | [perf-3b](./plans/perf-3b-page-rerender.md) § PR 4                       |
| 2026-11-29 | A ✓'s write, and the page re-render | ✓ 149 ms, re-✓ 101 ms, un-✓ 79 ms; the re-render 96 to 118 ms                                                               | Lab, with and without a 4× slower CPU       | 5 ms added per query; with and without LTE-like throttling | Lab, 12 taps a run                                                                        | [perf-3b](./plans/perf-3b-page-rerender.md) § What the measurement found |
| 2026-11-26 | ✓ saved                             | First tap, cold: 680 ms. Taps 2 to 12: 155 to 277 ms, median about 175                                                      | A desktop                                   | Broadband                                                  | Production, Playwright signed in with the maintainer's go, 12 taps on one row             | [perf-3](./plans/perf-3-tick-latency.md) § What was measured             |
| 2026-11-26 | ✓ saved                             | No number recorded. The plan says it shows the same as the 2026-11-29 lab split: the saving look lasts as long as the write | The maintainer's iPhone; model not recorded | Not recorded                                               | Production, a screen recording                                                            | [perf-3b](./plans/perf-3b-page-rerender.md) § What the measurement found |
| 2026-11-26 | Opening the day page, server side   | Time to first byte p75: 283 ms                                                                                              | Not recorded                                | Not recorded                                               | Production, Vercel Observability for `/p/[profileId]`, 12 hours, 136 invocations          | [perf-3b](./plans/perf-3b-page-rerender.md) § Measurement, first pass    |
| 2026-11-26 | A ✓'s work on the main thread       | 33 to 53 ms of script and 2 to 6 ms of layout a tap; five React commits                                                     | Lab, a 4× slower CPU                        | LTE-like throttling                                        | Lab with React's profiler, six taps on a 12-item day                                      | [perf-3](./plans/perf-3-tick-latency.md) § What was measured             |
| 2026-11-24 | ✓ saved                             | **0.65 to 1.4 s** in the saving state                                                                                       | The maintainer's iPhone; model not recorded | Not recorded                                               | Production, screen recordings; how the interval was read is not recorded. Before `PERF-3` | [perf-3](./plans/perf-3-tick-latency.md) § Goal                          |

⚠️ No entry above meets rule 2 in full: each was taken before the rule was written, so each is
context. The 2026-11-24 entry is the number that started this ledger. It names no network and no
method, so it sets no budget.

## Counts a test already holds

`PERF-3`'s own targets were counts, not times. A test holds each one, on the count itself or on
what causes it, so none can drift without a red build.

| What                                 | Before                                                        | Now                                | Held by                                                                                             |
| ------------------------------------ | ------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| Requests one ✓ starts                | About 17: the write, then about 16 router prefetches          | 1 (lab: no prefetch follows a tap) | `row-actions.test.ts` (a success calls `refresh()`, never `revalidatePath`); `e2e/day-page.spec.ts` |
| Round trips to read the day page     | 18, for 19 statements                                         | 10                                 | `day-page.reads.test.ts`                                                                            |
| Before the writer, on each row write | 3 statements (a ✓: 4); 3 `auth()` calls; 2 membership lookups | 2 statements (a ✓: 3); 2; 1        | `row-actions.statements.test.ts`                                                                    |

This ledger holds no production count of the requests a ✓ starts since #821. `PERF-3`'s plan asks
for one.

## Owed

1. **The gym re-measure** (`PERF-3`; the maintainer's phone, on production, at the gym, with their
   go). The ✓, shown and saved, and opening the day page. It is the first entry that can meet rule
   2, and it decides whether the ✓'s proposed budget stands, tightens, or opens a new `PERF` row.
2. **Core Web Vitals from the field:** `PERF-1` (a).
3. **Move day and Change days:** first measured on a phone in the G1 spec's invite week (chunk 6),
   once their writers are live. Proposed here; the spec does not ask for it.
