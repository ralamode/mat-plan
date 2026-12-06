# Beta 1 gate 1, chunk 0 — where a workout is due, written once, and the fixtures built from it

[Plan → § Refresh · PR 7](../plans/beta1-g1-chunk-0-refresh-pr-7.md) (P45, P46; PR 7a).
Contract code and fixtures only; nothing a person sees changes, and every existing fixture is
byte-for-byte what it was.

- **2026-12-06** — **BETA1-G1 chunk 0 PR 7a: the G1 due rule is one module.**
  `packages/shared/src/program/dueness.ts` (`@mat-plan/shared/program/dueness`) answers, from one
  athlete's scheduling facts, whether a workout is due on a day (both branches of the spec's
  `workoutDueOn`), which workouts a day holds and in what order, and which occurrences Move day may
  list. The fixture builder now reads its schedule from it through `factsOf`, the one place a
  world's end date becomes a last day. A digest test, committed before the builder changed, proves
  every main fixture unchanged. PR 7b adds the G1 fixtures; PR 8 and chunk 2w call the same rule.
