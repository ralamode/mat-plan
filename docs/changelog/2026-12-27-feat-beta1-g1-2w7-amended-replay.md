- **2026-12-27** — **BETA1-G1 2w7: a ✓ sent again after its set was changed says it was not applied**
  ([plan](../plans/beta1-g1-chunk-2w-writers.md)). A phone that lost the first answer sends the ✓
  again. If the set was changed in between, the answer now carries the numbers as stored with
  `applied: false`; before, it looked like the first ✓ succeeding. Un-tick and re-tick keep that
  record of a change, and a new ✓ on the set clears it. Nothing on screen changes: the day page
  already shows the stored numbers.
