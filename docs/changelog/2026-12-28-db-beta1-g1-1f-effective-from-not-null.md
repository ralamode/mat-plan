- **2026-12-28** — **BETA1-G1 chunk 1 (f): the database refuses a training day with no start date**
  ([plan](../plans/beta1-g1-chunk-1-migrations.md)). Nobody sees a change: Put on already stores the
  date each training day starts. Migration `0039` takes the weekday table's lock, adds a CHECK that
  every row has `effective_from` (NOT VALID; migration (g) validates it), then runs migration (b)'s
  guard and backfill again for any row put on before the dated Put on shipped, and rolls everything
  back if a row is still undated. `db:verify` proves the CHECK refuses a missing date on insert and on
  update, that (f)'s own backfill dates live and removed rows from their program's start, that the
  closing check raises while a row is undated, and that the guard and backfill are (b)'s byte for byte.
  Mutation patches `773` and `784` show the proofs fail without the CHECK or with a backfill that skips
  removed rows.
