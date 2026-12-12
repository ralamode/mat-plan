# Move a day names one "from" day for a workout moved twice

- **Who it affects:** a parent moving a workout that has already been moved more than once, from a
  program page. Not live yet: Move a day is wired on the design preview only until the move writer
  ships.
- **Why:** under a moved workout's choice, the hint said "moved from" the day its last move left,
  while the line shown once it is picked, and the athlete's row, named the workout's own day. For a
  workout moved Monday to Wednesday and then to Thursday, the sheet said "moved from Wed" and "the
  workout from Mon" side by side.
- **What changed:**
  - The hint names the workout's own day, the same day the picked line, the row and "Its own day"
    name, and the day a move home puts it back on. A workout moved once reads as before.
  - The hint and what a screen reader reads with the choice now come from one value, so they can
    no longer get out of step.
