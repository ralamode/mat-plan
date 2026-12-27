# The database can record a workout moved to another day, and who moved it

No screen changes. Nothing writes a move yet.

- **2026-12-16**: **Migration `0036`** (Beta 1 G1, chunk 1, letter (c);
  [plan](../plans/beta1-g1-chunk-1-migrations.md) → § (c) and its 2026-12-16 amendment) adds the
  `workout_moves` table. Each row is one move of one workout occurrence, keyed by (athlete,
  assignment, workout, the day it was first due). It holds the day it moved from and to, an
  optional reason from `MOVE_REASONS`, and the household member who moved it (`ON DELETE SET NULL`).
  A later move supersedes a row and a move home clears the chain. A row may carry both marks, so
  there is no one-mark CHECK. A partial unique key allows one active row per occurrence, and
  `change_id` (the move's client id) is unique. CHECKs refuse an unknown reason, a move to the same
  day, a half-set mark, and a cleared row that keeps its reason or mover.
- **Erasure:** the table joins the household and athlete graphs. The program and workout removals
  refuse while a move names the workout (`moves`). A household's erasure is refused first by the new
  pre-flight (j) while another household's move names one of its members, so it never nulls that
  family's row.
- **Docs:** the privacy inventory names the table (§1a, §2, §6, re-review trigger 3); the runbook
  gains "Roll back Vercel and re-dispatch `migrate.yml`" and pre-flight (j); the architecture diagram
  shows the table.
