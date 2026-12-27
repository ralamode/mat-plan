# A browser test walks copied reps and a held set's numbers on the real day page

- Since the last release, a set ticked with its reps left empty takes the reps of the set before,
  and a set that was ticked and then un-ticked keeps its numbers after a reload. Both were proved in
  component tests and in the database checks, but no test drove them through a real browser on the
  real page.
- The new journey builds its own athlete and program, logs set 1 with reps that differ from the
  plan, checks that the next sets show those reps as their placeholder and say where they came from,
  ticks set 2 untouched and checks it stored set 1's reps, also after a reload; then un-ticks set 2
  and a typed set, reloads, and checks each field still holds its number, and that a tick stores it
  (set 2 still saying it came from set 1).
- No product code changed.
