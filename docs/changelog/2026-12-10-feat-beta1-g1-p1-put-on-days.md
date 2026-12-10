# Put on asks which days an athlete trains the program

On the preview route only; a real program page is unchanged until the writer that stores the days
is wired.

- **2026-12-10** — **BETA1-G1 P1: the Put-on dialog asks which weekdays the people put on train the
  program** ([plan](../plans/beta1-g1-p1-put-on-days.md)). It asks only once Change days is wired,
  which is when the action accepts fewer than seven days; until then it sends all seven, as before.
  - Nothing is picked at first. A day the program has no workout on can't be picked. A shortcut
    picks every day the program has a workout on, and names those days.
  - Under the days: each picked day with its workouts, and the workouts the pick leaves out of their
    week. The footer says who starts and on which days; the start line counts only the picked days.
  - Start with nobody's days picked says so beside the days and in the footer, and moves focus to
    the first day. Everyone ticked in one go gets the same days, and is told so; someone ticked back
    on keeps the days they had.
  - The day grid (`DaysFieldset`) takes rest days, per-day names and content under the grid; the
    week editor and Copy dialog use it unchanged.
