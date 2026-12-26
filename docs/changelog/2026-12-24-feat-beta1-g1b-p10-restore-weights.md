# Restoring an athlete shows weights to check before they are back (not live yet)

- When an archived athlete is still on programs whose weights are far above what they last lifted, or
  that they have no logged weight to compare with, Restore no longer brings them straight back. Their
  row in Group settings lists those weights, the far ones first, each with its program and workout.
  "Keep archived" closes the list; "Restore with these weights" restores them, once "I've checked these
  weights" is ticked. The app never suggests or changes a number.
- The code that shows the list loads when Restore is tapped, not with Group settings. If that takes a
  moment, their row says "Checking {name}'s weights…". If it can't load, nobody is restored: the row
  says so, and the next tap tries again.
- An athlete with nothing to check is still back in one tap, and Undo right after archiving never asks.
- Restore on "Add an athlete" doesn't skip this: it says the athlete is still archived and links to
  their row.
- For a second after a list opens or closes, or a Restore is answered, no Restore, Archive or Undo on the page answers a tap: the
  rows may have moved, and a double tap could reach another athlete's button.
- On a busy phone, the second half of a double tap on the words "I've checked these weights" no longer
  ticks the box, here or when putting someone on a program.
- In Group settings, a Restore that fails says so in that athlete's row, and a dropped connection no
  longer replaces the page with an error.
- **The live app does not ask yet:** the real action checks weights when the server half ships
  ([plan](../plans/beta1-g1b-chunk-9-weights-screens.md), P10 and R20;
  [feature guide](../features/program-builder.md), invariant 18).
