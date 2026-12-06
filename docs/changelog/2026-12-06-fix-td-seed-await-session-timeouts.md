# Seed — its lock and statement timeouts are set before its first query, not alongside it

[Tech debt → "The seed's session timeouts…"](../tech-debt.md). No change to what the seed writes.

- **2026-12-06** — **`db:seed` now waits for `SET lock_timeout` / `SET statement_timeout` on each
  new connection before it runs a statement there.** They were sent from the pool's `connect`
  event, which nothing awaits, so the seed's first query was issued while the `SET` still ran: pg 8
  queued it (with a deprecation warning in every run, production's included), and pg 9 would not.
- **How:** `createDbPool` takes an optional `onConnect` hook, which pg-pool (3.13+; 3.14.0 in the lockfile) awaits before a
  connection serves a query; a hook that fails rejects the connect with its error rather than
  hanging. The other callers pass nothing and are unchanged. `migrate.ts` sets no session timeouts.
- **Proof:** `seed.test.ts`. On the installed pg-pool with a stub client: the `SET` finishes before
  the first query, and a failing hook rejects the connect; both fail on a pg-pool without the
  option. For the seed's own shape: `createDbPool` passes the hook through, and the source pin wants
  the `onConnect` line and no `pool.on('connect'`; both fail on the old shape.
