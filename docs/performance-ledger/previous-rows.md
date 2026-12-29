# Server read: previous-rows

What the athlete last did for each set of one exercise, the day page's PREVIOUS (`previousRows`,
`packages/db/src/queries/day/previous.ts`). It is not on a page over a long history yet; it is the one
read today that looks through all of an athlete's past, so gate 2's Last time can be compared with it.
How it is timed: [the ledger](../performance-ledger.md) → How a number is taken, and
`packages/db/scripts/timing/`.

## 2026-12-29

**29.5 ms at p95 in the worst case; the budget is 300 ms.** Two more runs gave 24.1 and 21.8 ms.

100 warm runs a case, 5 ms before each statement; no run failed. Ten groups of one athlete each, five
years, the same 21 library movements. Apple M1 Pro, macOS (Darwin 25.5.0), Node 26.0.0, embedded
Postgres 18.4, on the commit that added the timing run.

| Case                  | Lowest  | Median  | p75     | p95     | Highest | Statements | Round trips | Rows found |
| --------------------- | ------- | ------- | ------- | ------- | ------- | ---------- | ----------- | ---------- |
| A main lift           | 18.3 ms | 21.0 ms | 25.6 ms | 29.5 ms | 33.9 ms | 3          | 3           | 4          |
| A rare one            | 17.2 ms | 19.1 ms | 19.5 ms | 19.9 ms | 20.5 ms | 3          | 3           | 4          |
| One stopped years ago | 5.6 ms  | 8.3 ms  | 9.2 ms  | 10.0 ms | 10.7 ms | 1          | 1           | 0          |
| One never logged      | 5.0 ms  | 6.4 ms  | 6.6 ms  | 7.8 ms  | 10.5 ms | 1          | 1           | 0          |

This read looks at program rows only. The movement that stopped has none, so its case finds nothing, as
the never-logged one does.

**What the other groups' rows cost it,** with no delay added:

| Case                  | Median with nine other groups | Without | Their share, this run | The second run |
| --------------------- | ----------------------------- | ------- | --------------------- | -------------- |
| A main lift           | 2.4 ms                        | 1.3 ms  | 48%                   | 40%            |
| A rare one            | 1.6 ms                        | 0.7 ms  | 54%                   | 27%            |
| One stopped years ago | 0.7 ms                        | 0.3 ms  | 66%                   | 68%            |
| One never logged      | 0.3 ms                        | 0.2 ms  | 26%                   | 2%             |

Nearly all of the 29.5 ms is the three added waits. The query itself takes 1 to 3 ms, and at that size
the share moves by up to half between runs: judge an index by the main lift's milliseconds, not by a
small read's percentage.
