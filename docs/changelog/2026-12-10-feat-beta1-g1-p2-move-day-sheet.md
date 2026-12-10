# A parent can move one of an athlete's coming workouts to another day

On the preview route only; a real program page is unchanged until the writer that stores a move is
wired.

- **2026-12-10** — **BETA1-G1 P2: the Move day sheet on the program page**
  ([plan](../plans/beta1-g1-p2-move-day-sheet.md)). "Move a day" on an athlete's row in "Who's on
  it" opens a sheet that asks which of their coming workouts to move and to which day this week or
  next, with an optional reason. The plan was reshaped by three UX lenses and a correctness lens
  before any code: a day the move would be refused on is shown as text with the reason, never as a
  choice; a refusal from an out-of-date page reloads it and says nothing was moved; the success line
  says how to put the workout back. Move back from the success line, and moving a workout missed on an earlier day,
  follow in their own changes.
