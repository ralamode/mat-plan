# The database can record where each logged set's numbers came from, and when a logged row was changed

No screen changes; nothing writes the new columns yet.

- **2026-12-09** — **Migration `0033`** (Beta 1 G1, chunk 1, letter (a);
  [plan](../plans/beta1-g1-chunk-1-migrations.md) → § (a)) adds five nullable columns:
  `entry_sets.reps_origin` and `reps_origin_set`, and `entry_set_quantities.value_origin`,
  `origin_set` and `no_copy`. Each origin column is held to `VALUE_ORIGINS` by a CHECK, and each set
  column to `>= 1`; `no_copy` is TRUE or NULL, never FALSE. Every existing row holds NULL, which reads
  as `unknown`; the G1 writers fill them. The same migration adds `entries.amended_at`, when a logged
  row was last amended (set by the amend, cleared by the revive), so a replayed ✓ can answer that the
  row changed since.
  `db:verify` proves each CHECK refuses `'unknown'`, set `0` and a FALSE `no_copy` by name, accepts every
  member, sets `1` and `2` and NULL, and equals `VALUE_ORIGINS` both ways, and that `amended_at` has no
  default and an `entries` insert that leaves it out stores NULL; mutations `760`, `761`, `789`, `790`
  and `791` prove those proofs can fail.
- **Docs:** the privacy inventory names the six columns (§1a, §2, §6, re-review trigger 3), the
  program contract's owed list drops line `1a` and its guide records the proof, and the chunk 1 plan
  records the `no_copy` CHECK and the `amended_at` amendment, the runbook names `0033`'s deploy window,
  and the architecture diagram shows `entries.amended_at`.
