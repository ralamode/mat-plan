# Server read: movements-logged

The movements an athlete has logged, by name, each with its last day, and whether they have a weigh-in
(`movementsLogged`, `packages/db/src/queries/progress/movements-logged.ts`). The Progress page will
start from it.
How it is timed: [the ledger](../performance-ledger.md) → How a number is taken, and
`packages/db/scripts/timing/`.

## 2026-12-30

**34.9 ms at p95 in the worst case; the budget is 300 ms.** Another run gave 32.0 ms.

100 warm runs a case, 5 ms before each statement; no run failed. Ten groups of one athlete each, five
years, the `steady` shape, the same 21 library movements. Apple M1 Pro, macOS (Darwin 25.5.0), Node
26.0.0, embedded Postgres 18.4, at commit `586a63699`. The machine's one-minute load was 4.1 to 4.8 in
this run and 4.1 to 4.9 in the other: other work was running, but no other heavy job.

| Case        | Lowest  | Median  | p75     | p95     | Highest | Statements | Round trips | Rows found |
| ----------- | ------- | ------- | ------- | ------- | ------- | ---------- | ----------- | ---------- |
| All of them | 26.8 ms | 29.9 ms | 30.3 ms | 31.5 ms | 44.7 ms | 2          | 2           | 21         |
| A search    | 27.0 ms | 29.6 ms | 30.3 ms | 34.9 ms | 89.4 ms | 2          | 2           | 2          |

**What the other groups' rows cost it,** with no delay added:

| Case        | Median with nine other groups | Without | Their share, this run | The other run |
| ----------- | ----------------------------- | ------- | --------------------- | ------------- |
| All of them | 17.1 ms                       | 8.5 ms  | 50%                   | 49%           |
| A search    | 16.6 ms                       | 8.3 ms  | 50%                   | 46%           |

**About half of it goes on other groups' rows,** 46% to 50% over these two runs and up to 54% in earlier
ones, so it sits on the plan's line for an index. The one the plan names does not help: with an index on
athlete, movement and day the medians with no delay were 16.6 ms in both cases. The time goes on the
sets, not the entries: Postgres reads every group's sets and joins them to this athlete's entries. That
grows with the number of groups, so time it again when there are many more than ten.
