# A screen reader can read the program page's move confirmation by touch

- **Who it affects:** parents using a screen reader on a phone, moving a workout on a program's
  page (shown today on the design preview; on real pages once moves are stored).
- **Why:** after a move, the confirmation line in the bottom bar was a visible copy hidden from
  screen readers, with the spoken version kept out of sight. Touching the line said nothing, and
  the Move back button briefly said "Move back" again before it disappeared.
- **What changed:**
  - The line people see is now the one that is announced. The extra sentence that points to the
    button ("Move back is at the bottom of the screen.") is still spoken and still not shown.
  - Each move's confirmation is still announced in full, including the pointer, when two moves
    say the same thing.
  - Move back stays marked as working until the answer replaces it, and ignores a tap in that
    moment, instead of flashing its label for one frame.
