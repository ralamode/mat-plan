- **2026-12-25** — **BETA1-G1 chunk 1 (e): a program can record which starter program it was copied
  from** ([plan](../plans/beta1-g1-chunk-1-migrations.md)). Nobody sees a change: nothing writes the
  new column until "Try the starter" ships. Migration `0038` adds a nullable
  `program_blocks.starter_slug`, a CHECK that accepts only `STARTER_SLUGS`, and a unique index that
  allows a household one live copy of each starter, so a second tap can't make a twin while a
  household that deleted its copy can make another. `db:verify` proves each rule, and mutation
  patches `772` and `783` show the proofs fail without the index's `deleted_at` condition or the
  CHECK. The inventory's §1a lists the column.
