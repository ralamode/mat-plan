# Beta 1 gate 1, chunk 0 — the rules for moving a workout and changing an athlete's days, written once

[Plan → § Refresh · PR 8](../plans/beta1-g1-chunk-0-refresh-pr-8.md) (P53–P57, P60; PR 8a).
Contract code and tests only; nothing a person sees changes yet.

- **2026-12-07** — **BETA1-G1 chunk 0 PR 8a: the schedule rules.** A new pure module,
  `@mat-plan/shared/program/schedule-rules`, decides whether a workout may move (its replay, the
  look-ahead limit, the occurrence, then the refusals in the contract's order), what a move or a
  move home writes, whether Move back may be offered, the day a Change days applies from, whether
  it is allowed and how it changes the weekday rows. `scheduleKeys` derives a day's and a program
  page's schedule keys from the same rules, so a screen is never offered a Move back the write would
  refuse. The look-ahead limit is one function, `inMoveHorizon`. The move's and Change days' results
  now accept only their own refusal words (`MOVE_WORKOUT_REFUSALS`, `CHANGE_DAYS_REFUSALS`). PR 8b
  (the fakes and the remaining action members) comes next.
