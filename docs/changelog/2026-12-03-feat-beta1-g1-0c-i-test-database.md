- **2026-12-03** — **BETA1-G1 chunk 0, PR 6a: one PGlite bootstrap for `db:verify` and the case
  table, and a seeded test database with signed-in owners** ([plan](../plans/beta1-g1-chunk-0-refresh-pr-6.md)
  → "Refresh · PR 6" and its 2026-12-03 amendment). `packages/db/scripts/verify/pglite.ts` builds and
  migrates an in-process Postgres; the `db:verify` harness and `verify.ts` now use it instead of their
  own copies. `test-database.ts` runs the test seed and makes each given login an owner of the seed
  household, so the case table's real runner (PR 6b) can sign in through the real household lookup.
  Its test pins that the bootstrap leaves the database unmigrated until asked, which the harness's
  own test needs.
