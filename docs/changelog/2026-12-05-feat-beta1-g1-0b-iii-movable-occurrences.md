# The contract gains the list of an athlete's workouts that Move day shows

Beta 1 gate 1, chunk 0, PR 12, 0b-iii ([plan](../plans/beta1-g1-chunk-0-refresh-pr-7.md) → § Refresh ·
PR 7, "0b-iii · the movable-occurrences read", P41–P44). Contract only: nothing is stored, no
writer or screen fills the list yet, and nothing a person sees changes.

- **One list per athlete, in two places.** `occurrencesSchema` is on a day's read
  (`DayPlan.occurrences`) and on each athlete of the program page (`ProgramView`). It holds every
  occurrence of the athlete's workouts that sits within the move horizon and either sits inside the
  missed-workout window or was first due inside it. It is what Move day and the missed-workout sheet
  will read.
- **Each entry** names the workout and its program, the day it was first due and the day it sits on.
  Optionally it also carries the day its move left, the reason it was moved, whether a set of it is logged there, and
  whether Move back is possible. A workout is listed at most once on a day, and one occurrence
  (its workout and first due day) once. Listed does not mean movable: the write decides.
- `liveWorkoutRefSchema`, the piece a day's "moved away" list also uses, moves from `day-shapes.ts`
  to `program-shapes.ts`, beside `programRefSchema`, as P41 places it.
- Both keys are optional until chunk 2w fills them. Absent means not computed, and `[]` means none.
- Tests: the entry's keys, the two `true`-or-absent flags, live ids only, the reason's five words,
  the one-per-day and one-occurrence refines with their controls, `fromDay` a day or absent, both reads with and without the list, and the
  read-shape walker reaching the new `canMoveBack` and `onDay`. Owed lines cover chunk 2w's
  resolver, PR 8's fakes and chunk 4a's sheets.
- Docs: the program-contract guide gains invariant 41, and the Beta 1 chart marks PR 12 in progress.
