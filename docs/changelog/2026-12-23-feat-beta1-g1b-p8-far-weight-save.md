# The workout editor asks before a weight far above an athlete's last is saved (preview only)

- When a save answers that a weight is far above what someone on the program last lifted, the
  workout editor saves nothing and shows a note under that item: the number, each athlete's last
  weight with its day (and the year, from 300 days back), who has nothing to compare with yet, and
  that everyone on the program gets this number. Each note offers "Fix the number" and
  "Keep 200 lb". The number stays the adult's: the app never suggests or changes it.
- The save bar says "Not saved yet. 2 weights to check." in its own line, until each note is
  answered, then "Press Save to finish." The next Save sends the weights kept, with the athletes
  each note named. Fix leaves the note's words up to type against; a number left as it was is asked
  about again _(maintainer, 2026-12-23)_.
- A double tap never answers a note nobody read, and never saves: a tap within a second of a note
  taking focus, or a Save within a second of the last Keep, is ignored. Editing a number or unit,
  or removing the item, drops its note and its Keep.
- **The live app does not ask yet:** the real save does not check weights until the writer ships
  (R19 b). The preview at `/design/program` shows it. Every Save already sends the kept list, empty
  on the first ([plan](../plans/beta1-g1b-chunk-9-weights-screens.md), P8;
  [feature guide](../features/program-builder.md), invariant 22).
