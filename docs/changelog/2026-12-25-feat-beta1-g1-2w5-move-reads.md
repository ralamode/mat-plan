# The day page and the program page read which workouts were moved to another day

- The day page's data now says which workouts were moved onto a day, which were moved off it, and
  which may be moved. The program page's data says the same for each athlete on the program.
- Nothing on screen changes yet: nothing can store a move until the next step, which adds the Move day
  control.
- Neither page's data says who moved a workout.
- One new query reads all of it, for one athlete or a whole program's. Today's page makes no extra
  round trip to the database for it; a day a workout was moved onto will make one.
