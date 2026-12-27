# A set ticked with its reps left empty takes the reps of the set before

- **Who it affects:** anyone logging sets on the day page.
- **What changed:** type 10 reps on set 1 and set 2's empty field shows a muted 10, "as set 1".
  Ticking set 2 without typing now stores those 10 reps and records that they came from set 1.
  Before, it stored the program's reps.
- **What stays the same:** the weight is never copied; an empty weight still takes the program's. Reps
  someone types are never replaced. When the set before did exactly the program's reps, the set is
  recorded as the program's. A set that was un-ticked is not copied from.
- **Backlog:** `BETA1-G1` chunk 2c ([plan](../plans/beta1-g1-chunk-2-thin-slice.md)), the thin
  slice's last writer PR.
