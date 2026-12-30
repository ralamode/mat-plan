- **2026-12-29** — **BETA1-G2: the code in production is tested against each new migration before it merges**
  ([plan](../plans/beta1-g2-cd5-last-deploy-run.md)). A migration reaches production before the code written with it, and
  nothing tested that pairing. On a PR that adds a migration, `migrate-upgrade` now runs the base's own `db:verify`, race cases and
  PGlite test files on the PR's migrations. The proofs that list every table leave out a new one; anything else a
  migration changes on purpose is named, with its reason, in one file that is red when it matches nothing. A migration also
  merges only when production serves the commit its CI run tested.
