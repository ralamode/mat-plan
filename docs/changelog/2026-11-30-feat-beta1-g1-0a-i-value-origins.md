# A day's logged numbers can say where each came from, and an older app reads a newer server's day

Beta 1 gate 1, chunk 0, PR 1 ([plan](../plans/beta1-g1-chunk-0-contract.md) → PR 1; spec K4, K5).
Contract only: nothing is stored and no screen changes.

- **Value origins.** A logged row in the day's read may carry an `origins` block beside its
  numbers: for the reps and for each weight, whether it was typed, copied from another set, filled
  from the prescription or from last time. A row logged before origins existed reads `unknown`. The
  server derives every origin: a write that sends one has it dropped, and a test proves it at three
  depths.
- **An un-ticked set** can carry what it held, for a screen to show after a reload. A row is logged
  or un-ticked, never both.
- **A never-copy mark** (`noCopy`) on a logged weight is in the shape, `true` or absent. Nothing sets
  it yet.
- **Reading a later build's day.** `tolerantDayPlanSchema` (on its own subpath,
  `@mat-plan/shared/program/tolerant`, so no screen ships it) reads a day from a newer server: a weight
  in a slot this build does not know is left out, and an origin it does not know reads `unknown`.
  The strict `dayPlanSchema` still refuses both, so this build's own producers are held to it. A
  fixture of such a day, and how it must read, prove it.
