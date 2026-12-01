# Beta 1: the plan for the first invited family's database changes

Docs only; nothing in the app or the database changes.

- `docs/plans/beta1-g1-chunk-1-migrations.md` plans chunk 1: each G1a migration as its own PR, in
  the queue's order (a), (d), (b), (c), (e), then (f)–(k) once the writers are live. For each one it
  gives what it waits for, the SQL, the locks, the proofs and the rollback.
- It decides the weekday non-overlap constraint (`EXCLUDE`, migrations (l) and (m)). The constraint
  is adopted only if all four environments support `btree_gist`. PGlite and embedded Postgres pass.
  CI's image and production are still to be checked.
- The Beta 1 chart marks chunk 1's first bar active.
