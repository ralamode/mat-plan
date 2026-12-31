# Server read: movement-history

Every set an athlete has logged of one movement, newest first, in pages of 50 (`movementHistory`,
`packages/db/src/queries/progress/movement-history.ts`). The Progress page will use it.
How it is timed: [the ledger](../performance-ledger.md) → How a number is taken, and
`packages/db/scripts/timing/`.

## 2026-12-30

**42.0 ms at p95 in the worst case; the budget is 300 ms.** Another run gave 40.0 ms.

100 warm runs a case, 5 ms before each statement; no run failed. Ten groups of one athlete each, five
years, the `steady` shape, the same 21 library movements. Apple M1 Pro, macOS (Darwin 25.5.0), Node
26.0.0, embedded Postgres 18.4, at commit `586a63699`. The machine's one-minute load was 4.1 to 4.8 in
this run and 4.1 to 4.9 in the other: other work was running, but no other heavy job.

| Case                            | Lowest  | Median  | p75     | p95     | Highest  | Statements | Round trips | Rows found |
| ------------------------------- | ------- | ------- | ------- | ------- | -------- | ---------- | ----------- | ---------- |
| A main lift                     | 28.4 ms | 33.3 ms | 33.9 ms | 35.0 ms | 36.8 ms  | 4          | 4           | 50         |
| A rare one                      | 25.7 ms | 31.8 ms | 35.6 ms | 42.0 ms | 171.7 ms | 4          | 4           | 50         |
| One stopped years ago           | 29.4 ms | 32.1 ms | 33.0 ms | 34.5 ms | 36.2 ms  | 4          | 4           | 50         |
| One never logged                | 8.3 ms  | 10.1 ms | 10.4 ms | 10.8 ms | 13.3 ms  | 1          | 1           | 0          |
| A main lift, its last page      | 27.2 ms | 30.2 ms | 33.7 ms | 38.2 ms | 42.8 ms  | 4          | 4           | 33         |
| A main lift, five pages at once | 32.2 ms | 35.5 ms | 36.6 ms | 38.1 ms | 50.2 ms  | 4          | 4           | 250        |

**What the other groups' rows cost it,** with no delay added:

| Case                            | Median with nine other groups | Without | Their share, this run | The other run |
| ------------------------------- | ----------------------------- | ------- | --------------------- | ------------- |
| A main lift                     | 7.0 ms                        | 6.5 ms  | 7%                    | 4%            |
| A rare one                      | 4.0 ms                        | 3.3 ms  | 18%                   | 27%           |
| One stopped years ago           | 6.0 ms                        | 4.9 ms  | 18%                   | 31%           |
| One never logged                | 3.2 ms                        | 2.6 ms  | 18%                   | 26%           |
| A main lift, its last page      | 2.8 ms                        | 2.4 ms  | 16%                   | 16%           |
| A main lift, five pages at once | 10.0 ms                       | 9.8 ms  | 2%                    | 2%            |

**The first statement was rewritten because of this timing.** It checks that the athlete ever logged the
movement. Written as an `exists`, Postgres answered it by reading every group's entries, about 30 ms with
ten groups: 69% to 90% of each case, and 73.4 ms at p95 in the worst one. Two indexes on athlete,
movement and day were tried, one of them for live rows only, and changed nothing.

It now asks for the newest such entry, and Postgres walks the athlete's own day index back to it. The cost
is that athlete's rows, not every group's: a movement never logged reads all of theirs, about 3 ms over
five years.

**No index is asked for.** The plan adds one when a read misses 300 ms, or spends more than half its time
on other groups' rows. No case here does either: the largest share in the two runs is 31%.
