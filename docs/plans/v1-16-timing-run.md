# V1-16: five years of invented history, and a timing run

> Backlog: [plan.md](../plan.md) row V1-16. Branches: `refactor/v1-16-race-setup` (D16, first), then `test/v1-16-timing-run`.
>
> PR 2 of gate 2's Progress (S4's plan, open as [#1229](https://github.com/ralamode/mat-plan/pull/1229)). Spec:
> [beta-1-g2-three-to-five-groups.md](../specs/beta-1-g2-three-to-five-groups.md), HP7.

## Goal

History, Progress and Last time must each read in at most 300 ms at the 95th percentile with five years of training behind them.
This PR builds the way to find out, before any of those reads exists: ten invented groups with five years each, and a run that times a
named read. It changes nothing in the app.

## Acceptance

- One command loads the history into a throwaway Postgres, times each read's cases 100 times with 5 ms added before every statement, and
  prints the 95th percentile beside the 300 ms budget.
- It prints how much slower each case is with nine other groups in the tables than with none.
- Two loads from the same seed and last day hold the same rows.
- A second command loads the same history into a local database and leaves it there.
- Neither can write to a database that is not on this machine.
- No file the app ships changes.

## Where this sits

- **Pillar:** Insight. **Milestone:** [beta-1.md](../milestones/beta-1.md), bar `gs4`.
- **Next:** S4's PRs 3, 5 and 7, and S3's and S5's reads, each add a read here and record its number. S4's PR 9 (the streamed export)
  loads the same history for its memory test.
- _Roadmap alignment (2026-12-29): advances `V1-16`; `ID-1` is not touched, since nothing here stores or reads a real person._

## What `main` has today

- `db:concurrency` (`packages/db/scripts/concurrency/runner.ts`) refuses a database that is not local, makes one of its own, migrates
  and seeds it, and drops it. `pnpm --filter web db:concurrency:local` boots the throwaway Postgres for it.
- The ledger's 5 ms rows came from code that was never committed, so nobody can take the same number again.
- One read already searches an athlete's whole past: `previousRows` (`packages/db/src/queries/day/previous.ts`). S5's `lastTime` replaces it.
- Most reads reach an athlete by joining `profiles`, not by filtering `entries` on it (`isLiveProfile`, `packages/db/src/writers/ownership.ts`).

## Decisions

### The history

- **D1. A pure function,** `historyOf({ seed, until, days, group, shape })`: plain rows, with no clock, no `Math.random` and no database. Public and
  client ids come from the seed too. The generator is a small seeded one written here; no dependency.
- **D2. One shape ships, `steady`; a later one is a new entry.** S3 needs others (every day saved, none saved, 30 cards spread over five
  years). A shape already used for a ledger entry never changes.
- **D3. What `steady` holds, for one athlete:** four sessions a week with two weeks off a year, about 1,000 in all. The older half is old strength rows
  (an entry a movement, its sets inside it). The newer half is program rows (an entry a set) with a real program, four workouts and their exercises
  behind them. Three to five sets a movement, each with its weight in `entry_set_quantities`. Some old rows skipped, some sets that fell short, some exercises added in the day, one row in fifty hidden. Every program row has exactly one set, as the app stores it and `previousRows` requires. Weigh-ins most days, three check-ins a day. Roughly 12,700 strength entries, 20,000 sets and as many weights, 1,600 weigh-ins and 5,000 check-ins.
- **D4. The movements are fixed here, the same for every group, and unevenly used,** because that decides the number:

  | Library movements | How often each is done         | Sessions in five years |
  | ----------------- | ------------------------------ | ---------------------- |
  | 4 main lifts      | Twice a week                   | About 500              |
  | 12 usual ones     | Once a week                    | About 250              |
  | 4 rare ones       | One week in five               | About 50               |
  | 1 that stopped    | Weekly, in the first year only | About 50               |

  The seed varies days off, sets and values, never which movements. The loader hands each read four **movements**: a main lift, a rare one, the stopped
  one, and one never logged.

- **D5. Ten groups, one athlete each.** Ten athletes stand in for the rows ten groups put on one movement. It is not a claim about how many
  athletes a group has.
- **D6. Rows go in by day across all groups,** in bulk inserts split by parameter count (Postgres allows 65,535 a statement). Loading group by group would put an athlete's rows
  side by side, which real use never does, and flatter every read. Then `VACUUM (ANALYZE)`, with autovacuum off on those tables while a run is timed, so no plan changes half-way through it. `db:history` leaves it on. The counts are read back against the generator's.

### The timing

- **D7. 5 ms before every statement, on the connection.** It wraps `client.query` once for each new connection, through `createDbPool`'s `onConnect`,
  one statement at a time and while the connection is held. Wrapping the pool would miss every statement in a transaction; wrapping both would count
  plain ones twice.
- **D8. 100 warm runs a case, after five thrown away.** It prints the lowest, median, 75th and 95th percentile and highest, by nearest rank (the 95th of 100 sorted values); the
  statements sent, and the round trips (the longest chain of statements where each starts after the one before it ended); the machine and the Postgres version. The worst case's 95th percentile is the read's number. A run that
  throws is counted apart and fails the command. The budget is printed beside the number and is not a gate: a laptop's timing is context
  (the ledger's rule 4).
- **D9. The other groups' share is measured, not read from a plan.** Each case runs on two databases: the timed group alone, and all
  ten. This takes 100 more runs a case with no added delay, because a timer that overshoots 5 ms cannot be subtracted back out. The share is the difference between the two medians over the ten-group median, printed as it is, beside both. It also holds the cost of the athlete's own rows lying further apart, which an index would not remove, so a share near one half is read together with `--explain`. A plan cannot give it: other groups' rows are dropped at the join
  to `profiles`, where a hash join reports nothing.
- **D10. `--explain` prints each statement's plan** on both databases, for a person to read. It runs after the timed runs, with no delay, so it never touches the numbers.
- **D11. A read is one `packages/db` function that sends every query of that read:** `{ name, budgetMs, prepare }`. `prepare` is not timed; it gets the database, an owner's scope, the athlete, the last day and D4's movements, and returns the read's **cases**, each a name and the read to time, which answers how many rows it found. A read about one movement has a case for each; History has its pages, and Last time a day's exercises. The number leaves out the login and group lookups a page does first; the
  ledger says so.
- **D12. One file a read under `timing/reads/`,** and an index of imports only, as the race cases do. Several lanes add reads at once.
- **D13. The first read is `previousRows`.** It gives the runner something to time now, and S5 a number to compare `lastTime` with.

### Where it runs

- **D14. By hand, never in CI,** in the machine-wide heavy-run slot (`runUnderSlot`). A timing on a shared runner says nothing. CI runs the unit tests.
- **D15. `db:history` loads and leaves.** It loads one group or ten into the local URL it is given and prints the athlete's public id. `--owner <login>` binds a login, which the
  export needs. PR 9 runs it as a child process, as the local harnesses run `db:migrate`, and imports nothing: `program-imports.test.ts` refuses a second import from `apps/web` into
  `packages/db/scripts`, and the rows would otherwise be built inside the process whose memory is measured.
- **D16. The race runner's lifecycle is shared, not copied.** The refusal of a non-local database and the check on a name put into `CREATE DATABASE` stay in one place. **It ships first, in a PR of its own** (this plan rides with it): the race cases are a check CI depends on, so their change is reviewed as a move and nothing else.

## File-by-file changes

| Path                                                             | Change | What & why                                                                                                                                                                                                  |
| ---------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/timing/history.ts`                          | NEW    | `historyOf`, the `steady` shape, the movement list (D1 to D4)                                                                                                                                               |
| `packages/db/scripts/timing/load.ts`                             | NEW    | `loadHistory(url, …)`: refuses a non-local URL before it connects, then calls `fillHistory(db, …)`, which does D6 and returns the athlete, the scope and the cases. Only it and the test call `fillHistory` |
| `packages/db/scripts/timing/measure.ts`                          | NEW    | The delay and its two counts, the percentiles, the other groups' share                                                                                                                                      |
| `packages/db/scripts/timing/reads/{read,previous-rows,index}.ts` | NEW    | The read's type; the first read; the list                                                                                                                                                                   |
| `packages/db/scripts/timing/runner.ts`                           | NEW    | Two databases, load, time, print, drop. `--only <read>`, `--explain`                                                                                                                                        |
| `packages/db/scripts/timing/history-cli.ts`                      | NEW    | `db:history` (D15)                                                                                                                                                                                          |
| `packages/db/scripts/own-database.ts`                            | NEW    | First PR. `withOwnDatabase({ kind, adminUrl, context }, run)`: out of the race runner, which now calls it. The timing run adds its own `kind`, seeded without fixtures                                      |
| `packages/db/scripts/concurrency/{runner,harness}.ts`            | EDIT   | Call it; no change in what the race cases do                                                                                                                                                                |
| `apps/web/scripts/throwaway-postgres.ts`                         | NEW    | First PR. `withThrowawayPostgres({ label, context }, run)`: out of `concurrency-local.ts`, which now calls it                                                                                               |
| `apps/web/scripts/concurrency-local.ts`                          | EDIT   | Calls it                                                                                                                                                                                                    |
| `apps/web/scripts/timing-local.ts`                               | NEW    | `pnpm --filter web db:timing:local`                                                                                                                                                                         |
| both `package.json` files                                        | EDIT   | `db:timing`, `db:history`, `db:timing:local`                                                                                                                                                                |
| `docs/performance-ledger.md`                                     | EDIT   | A **Server read** metric (start, stop, sample, what it leaves out); HP7's 300 ms as a budget, marked p95 and lab; one file a read under `docs/performance-ledger/`, and rule 6 says so                      |
| `docs/performance-ledger/previous-rows.md`                       | NEW    | The first entry                                                                                                                                                                                             |

## Test plan

In CI, beside the code:

- **`history.test.ts`:** the same seed gives the same rows; another group's rows differ in content, not only in ids; five years are covered; every kind of row in D3 is
  there; each case's movement has live rows in all ten groups, in the numbers D4 states, and the never-logged one has none.
- **`load.test.ts`,** on a migrated in-process Postgres, one group and 90 days: the counts match; a chunk size small enough to need several inserts gives the same rows; rows go in by day; a non-local URL is refused with the refusal's own message, before any connection is made.
- **`measure.test.ts`:** percentiles on known numbers; on a fake connection, a plain statement counts once and waits once, a transaction's `begin`, body and `commit` each count, two statements on two connections are one round trip, two on one connection are two; a chain where A overlaps B and B overlaps C, with C after A, is two; the share on known medians.

By hand, pasted in the PR:

- One full run, and a second one beside it.
- **The number moves when it should:** the first read with one extra statement gains one statement, one round trip and about 5 ms; with `idx_entries_profile_date` dropped, the share of the other groups grows.
- `pnpm --filter web db:concurrency:local`, green after the move (CI runs the runner's half too).

## Risks / rollback

- **An invented history may not look like a real one.** D3 and D4 are guesses on the busy side, stated so a reader can disagree. No real history is read to set them.
- **Postgres here is not Neon.** The number compares reads and finds a missing index. It does not predict production.
- **The race runner is a check CI depends on.** Its change is a move only, and CI's race cases and race patches run on this PR.
- **Rollback:** revert the PR. Nothing the app ships imports any of it, and no database is changed.

## Out-of-scope / deferred

The reads themselves, the index, S3's other shapes, and any change to an existing budget.

## Open questions

None.

## Review-response log (adversarial panel)

> Panel cost: correctness: 167k · 3 min, architecture: 214k · 3 min
> Models: high-stakes no · correctness: opus, architecture: opus

Round 1, 2026-12-29. C is the correctness lens, A the architecture lens.

| Finding                                                                                               | Severity | Verdict                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1, A1: a plan's "rows removed" does not count other groups' rows                                     | BLOCKING | **Accepted,** confirmed by a probe: a scan returned 6,250 rows and reported none removed, with 625 of them the athlete's. D9 measures it on two databases. Loading one group first, as both proposed, would undo C4's order by day |
| C2: the movements, their overlap, the weights and the program's own rows were not stated              | BLOCKING | **Accepted.** D3, D4 and their test                                                                                                                                                                                                |
| C3, A2: a read could not say which movement it times                                                  | SHOULD   | **Accepted.** D4's cases, D11                                                                                                                                                                                                      |
| C4: loading group by group, with no vacuum, flatters the number                                       | SHOULD   | **Accepted.** D6                                                                                                                                                                                                                   |
| C5, A6: a delay on the pool misses statements in a transaction or counts twice                        | SHOULD   | **Accepted.** D7, with round trips printed beside statements                                                                                                                                                                       |
| C6: nothing tests the refusal of a non-local database, and the loader had none                        | SHOULD   | **Accepted.** The loader takes a URL and refuses; tested                                                                                                                                                                           |
| C7, A9: the loader's test had no file, no way to ask for three months, and missed the parameter limit | SHOULD   | **Accepted**                                                                                                                                                                                                                       |
| A3: S3 needs other shapes of history                                                                  | SHOULD   | **Accepted.** D2: the argument now, the shapes with S3                                                                                                                                                                             |
| A4: PR 9 could not load the history without the runner dropping it                                    | SHOULD   | **Accepted.** D15, which also answers the open question both lenses were asked                                                                                                                                                     |
| A5: parallel lanes would edit one list and one ledger table                                           | SHOULD   | **Accepted.** D12, and a ledger file a read                                                                                                                                                                                        |
| A7: the wrapper and the database of its own would be copies                                           | SHOULD   | **Accepted.** D16. The helper goes in a file of its own because `embedded-pg.ts` is being edited in #1178                                                                                                                          |
| A8: the ledger had no place for a server read or for a 95th percentile                                | SHOULD   | **Accepted**                                                                                                                                                                                                                       |
| C8, C16: another read over a long history exists, and the export's skips the older rows               | NIT      | **Accepted.** D13                                                                                                                                                                                                                  |
| C9, C10, C11, C13, C15: wording, nearest rank, the slot, the version, content not ids                 | NIT      | **Accepted**                                                                                                                                                                                                                       |
| C12: the page's own statements are not timed                                                          | NIT      | **Accepted** as stated in D11                                                                                                                                                                                                      |
| C14: one athlete a group understates shared movements                                                 | NIT      | **Accepted** as wording: D5 says what ten athletes stand for                                                                                                                                                                       |
| A10: AGENTS.md's list of local runs does not name this one                                            | NIT      | **Filed, not done here.** AGENTS.md is a file the bar check watches and #1191 is editing it                                                                                                                                        |

Re-check, 2026-12-29, each lens on its own findings: architecture closed all eight. Correctness closed six and left one open.

| Finding                                                                                                                                                                                           | Severity | Verdict                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------- |
| C1, again: the share's formula subtracted the added delay, and a timer that overshoots could turn 67% into 33%                                                                                    | SHOULD   | **Accepted** as proposed: D9 takes the share from runs with no delay |
| The loader's test has no URL to give; D3's totals did not follow from D4; `db:history` left autovacuum off; a round trip was not defined; two of the first read's four cases find nothing; rule 6 | NIT      | **Accepted**                                                         |

On the diff, 2026-12-29, architecture (P0 0 · P1 2 · P2 4):

| Finding                                                                                                                   | Severity | Verdict                                                                            |
| ------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------- |
| A1: every read was timed on the four movements, so a read about none was timed four times under wrong names               | P1       | **Holds.** Each read now names its own cases (D11)                                 |
| A2: the seed, the planned sets and reps, and two enum values were typed twice                                             | P1       | **Holds.** One constant each                                                       |
| A3: the ledger asked a server read for a browser, a network and taps                                                      | P2       | **Fixed:** the ledger says what such an entry records and which budgets it can set |
| A4: two lanes adding a read would edit one line of the index and one cell of the ledger                                   | P2       | **Fixed:** one read a line, and the cell points at the folder                      |
| A5: no command or read can choose a history's shape, and S3's "every day saved" needs rows the loader does not make       | P2       | **Stated here:** S3's H1 adds the shape, the runner's choice of it and those rows  |
| A6: only the history's four tables were analyzed, so the library's could be analyzed, and a plan could change, in mid-run | P2       | **Fixed:** the whole database is analyzed after the load                           |

On the diff, correctness (P0 0 · P1 2 · P2 5):

| Finding                                                                                               | Severity | Verdict                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1: tables outside the history's four had no statistics, so a plan could change in mid-run (A6 again) | P1       | **Holds at P1:** the reviewer showed the plan change. Fixed, and tested                                                                                                                                                 |
| C2: ticked sets and added exercises were not stored as the app stores them                            | P1       | **Holds.** Both use `workout_item`; a ticked set keeps its planned text, an added exercise has reps and no weight, and the program states its weights' unit. Tested by kind. The first entry's numbers were taken again |
| C3: the ledger called the whole 95th percentile the added waits                                       | P2       | **Fixed:** they explain the median                                                                                                                                                                                      |
| C4: the share moves more than the ledger said                                                         | P2       | **Fixed** as wording: indicative only, and why                                                                                                                                                                          |
| C5: a load that failed could not be run again                                                         | P2       | **Fixed:** it is one transaction, and tested                                                                                                                                                                            |
| C6: `--explain` skipped a union without saying so                                                     | P2       | **Fixed**                                                                                                                                                                                                               |
| C7: nothing tested the vacuum, or that the tables are held still                                      | P2       | **Fixed**                                                                                                                                                                                                               |
