# The contract gains the shapes for moving a workout and changing an athlete's training days

Beta 1 gate 1, chunk 0, PR 5 ([plan](../plans/beta1-g1-chunk-0-refresh-pr-5.md) → § Refresh · PR 5;
spec K6, K7, K14). Contract only: nothing new is stored, no new action is wired, and no screen
changes. Put on now needs its weekdays, which the program page's dialog sends.

- **Moving a workout.** `moveWorkout` names one occurrence of a workout by the athlete, the workout
  and the day it was first due, and the day to move it to; a reason is optional, one of five
  (`rest`, `competition`, `travel`, `family`, `other`). Its answer is the day the workout left and
  the day it is on. The order a move is refused in is written once, in `PROGRAM_REFUSALS`'
  docblock, including two answers that were missing: a first due day past the look-ahead is
  `invalid`, and one with no such workout due is `not_found`. The look-ahead is checked after a
  retry is recognised, so a retry from a device whose day is one behind still gets its answer.
  Move back after a move home is offered only when the re-read shows that same move, and never
  after a move to the day the workout was already on.
- **Changing an athlete's days.** `changeDays` takes the athlete, the program and the whole new set
  of weekdays (one to seven); its answer is the weekdays added and dropped and the day the change
  applies from.
- **What a day and a program page will show** (optional until the writers produce them): a workout
  moved onto a day says where it came from; its home day lists it under "moved away" instead of
  among the day's workouts; each may say Move back is possible. The program page may list an
  athlete's weekdays and the day they apply from.
- **One weekday-set rule** (each day once) for every weekday list; an athlete's days need at least
  one.
- **The move's limits and reasons** live in one zod-free module: the day page's look-ahead (6 days,
  moved from the web app, which re-exports it), the move horizon (the same value, never a second
  number), the 7-day window for a missed workout, and at most 2 moved workouts on a day.
- **Put on's weekdays.** The draft now carries `weekdays`. Until the dated Put on of chunk 2w, the
  action accepts only all seven, because the deployed writer puts an athlete on every weekday; the
  dialog, the seed and every `db:verify` draft send all seven, and `db:verify` gains two refusal
  rows (no weekdays, an empty list). The preview's fake takes any valid set.
- Tests: the new shapes by hand, the receipts, the read fields with their refusals, the action's
  guard (with a control that the fake does not apply it), the read-shape and id-case proofs over the
  four new schemas, and the owed lines for PR 8, chunk 2w and lane L.
- Docs: the program-contract guide gains two invariants (the weekday set; how a move is named and
  shown); the builder and writers guides note Put on's weekdays; the plan records PR 5 as built; the
  Beta 1 chart marks PR 3 done and PR 5 in progress.
