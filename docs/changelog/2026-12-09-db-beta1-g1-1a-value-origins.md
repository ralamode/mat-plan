# The database can record where each logged set's numbers came from

No screen changes; nothing writes the new columns yet.

- **2026-12-09** — **Migration `0033`** (Beta 1 G1, chunk 1, letter (a);
  [plan](../plans/beta1-g1-chunk-1-migrations.md) → § (a)) adds five nullable columns:
  `entry_sets.reps_origin` and `reps_origin_set`, and `entry_set_quantities.value_origin`,
  `origin_set` and `no_copy`. Each origin column is held to `VALUE_ORIGINS` by a CHECK, and each set
  column to `>= 1`; `no_copy` is TRUE or NULL, never FALSE. Every existing row holds NULL, which reads
  as `unknown`; the G1 writers fill them.
  `db:verify` proves each CHECK refuses `'unknown'`, set `0` and a FALSE `no_copy` by name, accepts every
  member, sets `1` and `2` and NULL, and equals `VALUE_ORIGINS` both ways; mutations `760`, `761` and
  `789` prove those proofs can fail.
- **Docs:** the privacy inventory names the five columns (§1a, §2, §6, re-review trigger 3), the
  program contract's owed list drops line `1a` and its guide records the proof, and the chunk 1 plan
  records the `no_copy` CHECK.
