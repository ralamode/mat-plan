# Server read: previous-rows

What the athlete last did for each set of one exercise, the day page's PREVIOUS (`previousRows`,
`packages/db/src/queries/day/previous.ts`). It is not on a page over a long history yet; it is the one
read today that looks through all of an athlete's past, so gate 2's Last time can be compared with it.
How it is timed: [the ledger](../performance-ledger.md) → How a number is taken, and
`packages/db/scripts/timing/`.

## 2026-12-29

**23.8 ms at p95 in the worst case; the budget is 300 ms.** Another run gave 22.7 ms.

100 warm runs a case, 5 ms before each statement; no run failed. Ten groups of one athlete each, five
years, the `steady` shape, the same 21 library movements. Apple M1 Pro, macOS (Darwin 25.5.0), Node
26.0.0, embedded Postgres 18.4, at commit `36237faf8`. Other work was running on the machine.

| Case                  | Lowest  | Median  | p75     | p95     | Highest | Statements | Round trips | Rows found |
| --------------------- | ------- | ------- | ------- | ------- | ------- | ---------- | ----------- | ---------- |
| A main lift           | 19.0 ms | 20.5 ms | 20.8 ms | 22.8 ms | 26.6 ms | 3          | 3           | 4          |
| A rare one            | 17.4 ms | 19.6 ms | 20.0 ms | 23.8 ms | 29.9 ms | 3          | 3           | 4          |
| One stopped years ago | 5.1 ms  | 6.7 ms  | 6.8 ms  | 8.2 ms  | 18.2 ms | 1          | 1           | 0          |
| One never logged      | 5.5 ms  | 6.3 ms  | 6.5 ms  | 8.1 ms  | 9.9 ms  | 1          | 1           | 0          |

This read looks at program rows only. The movement that stopped has none, so its case finds nothing, as
the never-logged one does.

**What the other groups' rows cost it,** with no delay added:

| Case                  | Median with nine other groups | Without | Their share, this run | The other run |
| --------------------- | ----------------------------- | ------- | --------------------- | ------------- |
| A main lift           | 2.3 ms                        | 1.3 ms  | 44%                   | 45%           |
| A rare one            | 1.3 ms                        | 0.8 ms  | 42%                   | 53%           |
| One stopped years ago | 0.6 ms                        | 0.2 ms  | 62%                   | 69%           |
| One never logged      | 0.3 ms                        | 0.2 ms  | 31%                   | 26%           |

The three added waits, near 6 ms each, and the query's own 1 to 2 ms make up the median. What the 95th
percentile adds to that is noise between runs. **The share is indicative only:** the two medians are
taken minutes apart, and on a read this small another program on the machine can move one of them more
than the other groups do. Judge an index by milliseconds, over more than one run.
