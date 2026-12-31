# Server read: weight-series

An athlete's weigh-ins over three months or a year, and the nearest range with readings when that one is
empty (`weightSeries`, `packages/db/src/queries/progress/weight-series.ts`). The Progress page will use
it.
How it is timed: [the ledger](../performance-ledger.md) → How a number is taken, and
`packages/db/scripts/timing/`.

## 2026-12-30

**19.4 ms at p95 in the worst case; the budget is 300 ms.** Another run gave 20.1 ms.

100 warm runs a case, 5 ms before each statement; no run failed. Ten groups of one athlete each, five
years, the `steady` shape, the same 21 library movements. Apple M1 Pro, macOS (Darwin 25.5.0), Node
26.0.0, embedded Postgres 18.4, at commit `6201e031a`. The machine's one-minute load was 4.1 to 4.8 in
this run and 4.1 to 4.9 in the other: other work was running, but no other heavy job.

| Case         | Lowest  | Median  | p75     | p95     | Highest | Statements | Round trips | Rows found |
| ------------ | ------- | ------- | ------- | ------- | ------- | ---------- | ----------- | ---------- |
| Three months | 11.9 ms | 14.1 ms | 14.5 ms | 14.9 ms | 18.1 ms | 2          | 2           | 79         |
| A year       | 15.9 ms | 18.4 ms | 19.0 ms | 19.4 ms | 19.8 ms | 2          | 2           | 322        |

**What the other groups' rows cost it,** with no delay added:

| Case         | Median with nine other groups | Without | Their share, this run | The other run |
| ------------ | ----------------------------- | ------- | --------------------- | ------------- |
| Three months | 1.0 ms                        | 1.2 ms  | -13%                  | 11%           |
| A year       | 4.7 ms                        | 1.6 ms  | 66%                   | 67%           |

The two added waits, near 6 ms each, are most of the median. **The year spends about two thirds of its
own time on other groups' rows,** which is over the plan's line for an index, but that is 3 ms of a 300 ms
budget. No index is added for it. The one the plan names is for looking up a movement, and was not tried
on this read.
