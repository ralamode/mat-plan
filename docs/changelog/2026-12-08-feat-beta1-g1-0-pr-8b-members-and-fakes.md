# Beta 1 gate 1, chunk 0 — every Beta 1 write on the actions objects, each with a working fake

[Plan → § Refresh · PR 8](../plans/beta1-g1-chunk-0-refresh-pr-8.md) (P53, P58, P59, P61–P64;
PR 8b). Contract code and tests only; nothing a person sees changes yet.

- **2026-12-08** — **BETA1-G1 chunk 0 PR 8b: the members and their fakes.** `DayActions` gains the
  three extra writes, `moveWorkout` and `copyStarter`; `ProgramActions` gains `moveWorkout`,
  `changeDays` and `copyStarter`; the setup screen gets its own `SetupActions`. The preview's fakes
  answer each one: a move and a Change days are decided by the shared schedule rules from the
  athlete's facts, which a ✓, Put on, Take off and a week edit keep current, and each re-read's
  schedule keys come from the same rules. The fixture builder derives its schedule keys through
  them too, so the pending fixtures' moved-away workouts take the rules' order and offer Move back
  where the rules would accept it. Each fake answers the named result values lanes build against.
  In `apps/web` only the fakes may import the schedule rules (a pinned guard). PR 10 lists the
  pending fixtures on the preview route and seeds its fakes with their facts.
