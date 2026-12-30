# Small fixes to putting someone on a program

- Closing "Put someone on this program" while a start was being sent, then opening it again and picking
  someone else, could forget the newer picks when the first answer arrived. Only the people who were
  sent are forgotten now.
- Holding Escape on the weight check goes back one step. It no longer closes the whole sheet as well.
- When a start needs days and none is picked, the first day is scrolled to the middle of the screen,
  as it already is when adding a workout to the week.
- Tests now hold that the missing days are announced once, and that the week's add form shows its
  message before it moves focus.
