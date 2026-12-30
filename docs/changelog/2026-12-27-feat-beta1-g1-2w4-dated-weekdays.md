# Each athlete's training days are dated, and the day page and the tick read them by date

- Putting someone on a program now records, for each weekday, the day it starts counting from. A
  later change of days will add new dated rows, so a past day keeps the days that were in effect on it.
- The day page lists a program's workouts only on a weekday the athlete trains it that day, and a
  tick on any other day is refused as "not scheduled". The program page's data now says which
  weekdays each athlete trains it on.
- Nothing on screen changes yet: everyone is still on all seven days until choosing days arrives.
- A tick, an un-tick, a re-tick and a change to a logged set now take the same lock on the athlete
  that putting them on or taking them off does, so the two can never cross. A tick that cannot get it
  within 5 seconds fails instead of hanging.
