- **2026-12-23** — **CAT-3 A3: a corrected movement in the library reaches a database that already has it**
  ([plan](../plans/beta1-g1b-chunk-8-catalog.md), § PR 8.1). Until now the seed only added missing
  movements, so a fixed name, muscle or piece of equipment never reached the live app. Each push now
  updates the library rows that differ from their entry, and only those. A household's own movement, a
  deleted row and a row with another tracking type are never written, and a movement the database would
  refuse is skipped and counted, so it can't block a deploy. Putting one deleted household back after a
  library correction has its remedy in the runbook.
