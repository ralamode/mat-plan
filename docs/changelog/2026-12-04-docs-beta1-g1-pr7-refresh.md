# Beta 1 gate 1, chunk 0 — the plan for the fixtures and the due rule (PR 7), and a list of movable workouts before it

[Plan → § Refresh · PR 7](../plans/beta1-g1-chunk-0-contract.md#refresh--pr-7-0d-i-and-0b-iii-before-it--2026-12-04-before-their-code).
Docs only; nothing in the app changes.

- **2026-12-04** — **BETA1-G1 chunk 0: the plan for PR 7, refreshed before its code, and a new PR
  ahead of it.**
- **A new shape PR, 0b-iii, gives Move day a list to read.** The missed-workout sheet and Move day on
  the program page had no read. Each athlete gets one list of their workouts from seven days back to
  six ahead, across every program they are on: the day each was first due, the day it sits on, the
  move's reason and whether it has started. The program page and the day page (on any day a card can be
  moved from) carry the same list; the missed sheet shows its past entries.
- **One rule decides when a workout is due, written once.** Today the fixture builder and the
  database each decide it their own way, and the program fake reads a flag. PR 7a writes the rule,
  moves, weekdays and all, and moves the fixture builder onto it without changing any fixture.
- **PR 7b adds the fixtures the lanes build against,** in pending maps beside the shipped ones, and a
  test that the shipped screens render each one the same with or without its new fields.
- **Chunk 0 is now 14 PRs** (15 if PR 8 splits). Five lenses reviewed the plan; every finding is in
  its log.
