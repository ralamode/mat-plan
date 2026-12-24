# The plan for storing a removed extra weight, so Undo can put it back

- **2026-12-24** — **BETA1-G1 chunk 7: migration (b) is planned with two more columns**
  ([plan](../plans/beta1-g1b-chunk-7-migrations.md), D8). When a person takes an added weight (a vest,
  say) off a day's sets, the app will keep the removed numbers, remember which removal took them, and
  know whether Undo is still offered. One column holds the removal's id and the other says whether Undo
  is open. Both are empty until the screens that use them ship.
- The plan also follows the spec's answer for older weights that don't say whether they were a total or
  per hand: such a number never fills a per-hand field, and it still counts when the app checks a new
  weight for being far above the last one.
- No product code changed, and no migration was written. No roadmap item moved.
