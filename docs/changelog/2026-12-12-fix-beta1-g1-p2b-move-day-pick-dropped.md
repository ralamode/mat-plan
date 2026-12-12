# Move a day says when a choice is taken away, and keeps focus in the sheet

- **Who it affects:** a parent using Move a day on a program page, most of all with a screen reader.
  Not live yet: Move a day is wired on the design preview only until the move writer ships.
- **Why:** the page can refresh while the sheet is open, for example when an earlier Move back lands
  or another phone moves a workout. If the workout or the day the parent had picked stopped being a
  choice, the pick vanished without a word, and keyboard focus fell to the sheet itself. The same
  fall happened when a refusal marked the last open day.
- **What changed:**
  - A day that can no longer take the workout is dropped and said, with the reason its row now shows
    ("Wed, Nov 18 can’t take it now. Already takes 2 moved workouts…"), and the parent is asked for
    another day only when one is left.
  - If the workout is now on the picked day, the sheet says so instead ("Heavy B is set for tomorrow
    now"): the move already happened.
  - A picked workout that was started, or left the list, is said, and the one entry left is never
    picked in its place.
  - Focus moves only if it fell: to the day list, else the workout list, else the sheet's Close. A
    parent on another control keeps it.
  - When no choice is left the footer is gone, so the line is said in the sheet's own status.
