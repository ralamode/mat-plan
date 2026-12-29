# Performance ledger — the budgets, and what was measured

One place for how fast the app's main actions must be, and for every measurement taken against that.
Added with Beta 1's slicing (maintainer, 2026-11-30 to 2026-12-01), once there was a number to
protect: a ✓ on a phone sat in its saving state for 0.65 to 1.4 s in the first week of real use.
The principle is [Fast is a feature](./principles.md#5--fast-is-a-feature); this file is its record.

## The rules

1. **A budget is provisional until the maintainer ratifies it, and a ratified budget only gets
   tighter.** § Budgets says which each one is. A provisional number is a placeholder: ratifying it
   may set it either way, once. After that it changes only downward, in a PR that cites the
   measurement that earned the new number. An action that misses a ratified budget gets a row in
   [plan.md](./plan.md) or [tech-debt.md](./tech-debt.md); the budget does not move to meet it.
2. **A measurement follows § How a number is taken.** One that lacks a field is still recorded, with
   the gap named. It cannot ratify or tighten a budget, and it cannot close a re-measure that is
   owed.
3. **Nothing here identifies a person, and nothing is sent anywhere unreviewed.** This repo is
   public, and the app holds children's training data.
   - **A route is written as its template,** `/p/[profileId]`, never as a URL that was opened. No
     athlete, profile or household id, no name, and no logged value goes in this file, in a PR or in
     a commit message.
   - **A network is a kind and a setting:** wifi or cellular, home or the gym. Never a network's
     name, an address or a place more exact than that.
   - **Measurements are taken in a test household or in the maintainer's own household,** on the
     preview deployment or on production, and never in an invited family's. Which household it was
     does not matter to this rule. What is written down does: timings, the device, the network and
     the method, and never an id, a name or a URL that carries one. _(maintainer, 2026-12-01; the
     first wording allowed a test household only.)_
   - **A screen recording or a raw trace stays private.** It is never committed here and never
     attached to a PR. Only the numbers in the table are.
   - **Anything that sends measurements to a third party waits for its privacy review.** Real-user
     monitoring is the first such thing. [ADR 0001](./decisions/0001-observability-and-web-vitals.md)
     §2 already makes it a condition: what the beacon sends is inspected first, and it must be the
     route pattern, with no id and no query string. The
     [data inventory](./privacy/data-inventory.md) records that an athlete's id sits in the request
     path, which is why. If the payload cannot be cut down to that, the work stops and the question
     goes to the maintainer.
4. **A phone is what counts.** A desktop or lab number shows where the time goes. It does not show
   what a person on a gym floor waits for, so it is context and never the standing, except for a server read's budget, which is
   set in the lab.
5. **Production is measured only with the maintainer's go.** A measured ✓ is a real write, in
   whichever of those two households. In the maintainer's own, time the logging that was going to
   happen anyway, or an entry made for the purpose and removed after. Never un-tick, change or
   re-enter a real past set to collect a timing.
6. **A new entry goes at the top of § Measurements,** in the PR that took it. A **Server read** goes in
   its own file instead, `docs/performance-ledger/<read>.md`, because several lanes time reads at once.
   The other measurements are few
   (a release, a `PERF-*` step, the maintainer's own re-measure), so one file holds them. If lanes
   start adding them in every PR, they move to one file each, as the changelog did.

## How a number is taken

Each metric has one start and one stop, so two entries can be compared.

| Metric               | Starts                                                                                                                                                                                      | Stops                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Shown                | The tap. On a phone: the frame the finger lands, from an outside camera filming the screen, or from an on-screen touch marker checked against one. In a scripted run: the click's timestamp | The first frame in which the row shows its new look                                                                                                          |
| Saved                | The same tap                                                                                                                                                                                | The first frame with the saving look gone and the row shown as saved. In a scripted run: `aria-busy` cleared on the row, which is `PERF-3`'s "the ✓ settles" |
| Sheet open           | The tap on its control                                                                                                                                                                      | The first frame with the sheet visible and able to take a tap                                                                                                |
| Opening the day page | The tap on the link or the day arrow                                                                                                                                                        | The first frame with that day's heading and its first workout visible                                                                                        |
| Server read          | The call of the one function that sends every query of a read, on warm connections, with 5 ms added before each statement                                                                   | Its answer. It leaves out the login and group lookups a page does first, drawing the page, and the network to the phone                                      |
| Core Web Vitals      | Each metric's own standard definition                                                                                                                                                       | The same. From real-user monitoring only, never from a hand-timed run, and never mixed with the rows above                                                   |

**A latency budget is met on the reference setup:** an iPhone in iOS Safari, on the gym's network,
warm, at the p75 of at least twenty taps. An entry on another device says so, and is context.
**A server read is a lab number too:** the p95 of 100 warm runs of `pnpm --filter web
db:timing:local`, in the worst of its cases. It compares reads and finds a missing index; it does not
predict production, and no budget for a tap is met by it. In place of the list below, its entry
records the machine and its OS, the Node and Postgres versions, the commit, the history's shape, how
many runs and how many failed, and for each case its times, statements, round trips and rows found. An
entry with all of that can ratify or tighten a server read's budget, and no other.
**Core Web Vitals are exempt** from the reference setup and from the sample rule below. They are
real-user measurements, read from monitoring over its own window and its own population.

**Every entry records:**

- **the device, its OS and its browser; the network's kind; and the deployment's commit;**
- **the sample:** how many taps, and the lowest, the median, the p75 and the highest. Twenty warm
  taps are the least for a p75, and that is a first p75, not a settled one. The first tap after a
  pause is cold and is reported apart;
- **what failed:** a refusal, a timeout or a save that did not land is counted apart, never timed in
  with the taps that worked;
- **the method:**
  - on a phone, a recording read frame by frame, with its frame rate stated: at 60 frames a second
    a reading is good to about 17 ms. The phone's own screen recording does not show the finger, so
    it times a tap only with a touch marker that has been checked against an outside camera;
  - in the lab, `PERF-3`'s method: a local production build on a throwaway database, a 4× slower
    CPU, LTE-like throttling, a scripted browser, and a named fixture day
    ([perf-3](./plans/perf-3-tick-latency.md), [perf-3b](./plans/perf-3b-page-rerender.md)
    § Amendment);
- **the workload:** which day was open, by how many items it holds.

## Budgets

An action that writes has two latency budgets: **shown**, when the screen answers the tap, and
**saved**, when the write has landed and the saving look is gone. Every latency budget below is at
p75, on the reference setup, except a server read's, which says so.

| Action                                                       | Metric                   | Budget                                                                        | Status                                                                                             | Where the number comes from                                                      | Standing                                                                                                                                                                                              |
| ------------------------------------------------------------ | ------------------------ | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ✓ on a set                                                   | Shown                    | Under 200 ms                                                                  | Provisional                                                                                        | The [accepted prototype](./prototypes/beta-1/index.html)'s budget page           | **Not measured.** In the lab, React commits the row's new look about 1 ms after the tap is handled (2026-11-26). That is not the time to a visible frame                                              |
| ✓ on a set                                                   | Saved                    | Within 1 s                                                                    | **Ratified as the starting budget** (maintainer, 2026-12-01). Tightened after the gym re-measure   | The prototype's figure for any save, which it calls a placeholder until measured | **Unknown at p75.** Before `PERF-3` a phone showed 0.65 to 1.4 s: a range with no percentile, whose slow end was over. Not re-measured since `PERF-3`'s PRs merged (#821, then six more through #858) |
| Opening the day page                                         | Opening the day page     | Under 200 ms                                                                  | Provisional                                                                                        | The prototype ("Go to a screen")                                                 | **Not measured on a phone.** The server's share: time to first byte p75 283 ms (2026-11-26)                                                                                                           |
| Move day                                                     | Sheet open; shown; saved | The sheet under 200 ms, with no request; shown under 200 ms; saved within 1 s | Provisional                                                                                        | The prototype ("Open a sheet"; "Save, Put on, Move, Change days")                | Not built: the G1 spec's chunks 2w and 4a                                                                                                                                                             |
| Change days                                                  | The same three           | The same                                                                      | Provisional                                                                                        | The same                                                                         | Not built                                                                                                                                                                                             |
| History, Progress and Last time, over five years of training | Server read              | Within 300 ms **at p95, in the lab**                                          | Provisional                                                                                        | The [gate 2 spec](./specs/beta-1-g2-three-to-five-groups.md), HP7                | Each read's own file in [performance-ledger/](./performance-ledger/)                                                                                                                                  |
| Core Web Vitals                                              | LCP, INP and CLS, mobile | Under 2.5 s, under 200 ms, under 0.1                                          | Ratified ([AGENTS.md](../AGENTS.md); [ADR 0001](./decisions/0001-observability-and-web-vitals.md)) | The same two                                                                     | **Not measured.** `PERF-1` (a), real-user monitoring, is not wired, and rule 3 holds it until its privacy review                                                                                      |

## Measurements

Newest first. "Lab" means a local production build on a throwaway database.

| Date       | What                                | Result                                                                                                                      | Device                                      | Network                                                    | Method                                                                                    | Source                                                                   |
| ---------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 2026-12-03 | First-load client JS, #865's growth | +0.7 to +3.0 KiB a route: #865's code about 0.6 KiB; the rest, on every route, longer module ids, which #879 reversed       | None: build output                          | None                                                       | Local production builds, no database: `next build` and `next analyze`, #865 and parent    | [tech-debt](./tech-debt.md) → Turbopack module ids                       |
| 2026-11-30 | The day page's reads                | Median 116 ms before `PERF-3`'s PR 4, 60 to 64 ms after                                                                     | None: in-process                            | None: 5 ms added before each statement                     | The real page, DAL and resolver over a gated pool, 25 renders. Not a production build     | [perf-3b](./plans/perf-3b-page-rerender.md) § PR 4                       |
| 2026-11-29 | A ✓'s write, and the page re-render | ✓ 149 ms, re-✓ 101 ms, un-✓ 79 ms; the re-render 96 to 118 ms                                                               | Lab, with and without a 4× slower CPU       | 5 ms added per query; with and without LTE-like throttling | Lab, 12 taps a run                                                                        | [perf-3b](./plans/perf-3b-page-rerender.md) § What the measurement found |
| 2026-11-26 | Saved                               | First tap, cold: 680 ms. Taps 2 to 12: 155 to 277 ms, median about 175                                                      | A desktop                                   | Broadband                                                  | Production, a scripted browser signed in with the maintainer's go, 12 taps on one row     | [perf-3](./plans/perf-3-tick-latency.md) § What was measured             |
| 2026-11-26 | Saved                               | No number recorded. The plan says it shows the same as the 2026-11-29 lab split: the saving look lasts as long as the write | The maintainer's iPhone; model not recorded | Not recorded                                               | Production, a screen recording                                                            | [perf-3b](./plans/perf-3b-page-rerender.md) § What the measurement found |
| 2026-11-26 | Opening the day page, server side   | Time to first byte p75: 283 ms                                                                                              | Not recorded                                | Not recorded                                               | Production, Vercel Observability for `/p/[profileId]`, 12 hours, 136 invocations          | [perf-3b](./plans/perf-3b-page-rerender.md) § Measurement, first pass    |
| 2026-11-26 | A ✓'s work on the main thread       | 33 to 53 ms of script and 2 to 6 ms of layout a tap; five React commits                                                     | Lab, a 4× slower CPU                        | LTE-like throttling                                        | Lab with React's profiler, six taps on a 12-item day                                      | [perf-3](./plans/perf-3-tick-latency.md) § What was measured             |
| 2026-11-24 | Saved                               | **0.65 to 1.4 s** in the saving state                                                                                       | The maintainer's iPhone; model not recorded | Not recorded                                               | Production, screen recordings; how the interval was read is not recorded. Before `PERF-3` | [perf-3](./plans/perf-3-tick-latency.md) § Goal                          |

⚠️ No entry above meets rule 2 in full: each was taken before the protocol was written, so each is
context. None has twenty taps or a p75. The 2026-11-24 entry is the number that started this ledger.
It names no network and no method, so it neither meets nor misses the ✓'s budget.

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

1. **The gym re-measure** (`PERF-3`): the reference setup, at the gym, on production, with the
   maintainer's go. The ✓, shown and saved, and opening the day page. It is the first entry that can
   meet rule 2, and it decides whether the ✓'s saved budget stands or tightens, or opens a new
   `PERF` row. It can be taken in the maintainer's own household. A test household on production
   is asked of `OPS-3`'s checklist, and no measurement waits for it.
2. **Core Web Vitals from the field:** `PERF-1` (a), after its privacy review (rule 3).
3. **Move day and Change days:** first measured in the G1 spec's invite week (chunk 6), once their
   writers are live. Proposed here; the spec does not ask for it.
