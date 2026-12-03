# Beta 1: the plan for the first invited family's database changes

Docs only; nothing in the app or the database changes.

- `docs/plans/beta1-g1-chunk-1-migrations.md` plans chunk 1: the G1a migrations, one unapplied at a
  time, in the queue's order (a), (d), (b), (c), (e), then (f)–(k) once the writers are live. Two
  pairs of letters each ship as one PR, (h)–(i) and (l)–(m), so chunk 1 is 10 PRs, or 11 with the
  weekday non-overlap constraint. For each one it gives what it waits for, the SQL, the locks, the
  deploy window, the proofs and the rollback.
- It decides the weekday non-overlap constraint (`EXCLUDE`, migrations (l)–(m)). The constraint is
  adopted only if all five environments support `btree_gist`: PGlite and embedded Postgres pass, and
  CI's image, production and the preview project are still to be checked.
- The Beta 1 chart marks chunk 1's first bar active.
