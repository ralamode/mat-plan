# Beta 1 gate 1, chunk 0 — the Beta 1 states each lane builds against, and proof the shipped screens ignore them

[Plan → § Refresh · PR 7](../plans/beta1-g1-chunk-0-refresh-pr-7.md) (P46–P52; PR 7b).
Contract fixtures and tests only; nothing a person sees changes, and every existing fixture is
unchanged.

- **2026-12-07** — **BETA1-G1 chunk 0 PR 7b: the pending fixtures, the named results and the render
  proof.** The fixture world can now hold Beta 1's facts (moves, an athlete's weekdays, extras,
  value origins, un-ticked sets and hidden programs), and only a world marked as Beta 1's may. From
  such worlds, 15 pending `DayPlan` and 3 pending `ProgramView` fixtures cover each lane's inventory,
  the spec's risky cases and realistic worst cases (three programs with two workouts moved in; a
  household of 25 athletes). `fixtures/results.ts` names the write results each lane builds against;
  the schema registry's examples import them. Every generic fixture check reads one list of maps,
  `READ_FIXTURE_MAPS`. A new test renders each pending fixture with the shipped day and program
  screens and proves the output equals the render without the new keys. A starter-screen stand-in
  joins the main program fixtures. PR 8 (the move rule and the fakes) comes next.
