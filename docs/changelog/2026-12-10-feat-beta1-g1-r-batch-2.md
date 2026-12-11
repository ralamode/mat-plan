# The copy-forward rule for an empty reps field, a listed-only movement picker, and the day screen's picker data

Nothing a person sees on a live page changes yet. The preview's day page now copies an empty reps
field from the set logged before it, as the live page will once its writer is wired, and the three
pieces are what the day page's next screens build on.

- **2026-12-10** — BETA1-G1 3a's contract requests R1, R2 and R3 (board `day-page-2`,
  `lane/day-page/3a-panel-answers`):
  - **R1:** `rowCopy(item, set)` (`packages/shared/src/program/value-origins.ts`) is the one
    copy-forward rule (spec L2 and L4): the nearest logged earlier set's reps, `null` when they
    equal the prescription's. `fillRowWithOrigins` takes its answer and stores empty reps `copied`,
    with the set, before the prescription. The preview's day fake calls both. The live writer still
    fills from the prescription only: owed line P80 keeps the writer's half for 2w.
  - **R2:** the movement picker's `existingOnly` (single mode): no "Use as typed", a placeholder that
    does not invite a new movement, and "No matches." shown on screen when nothing is listed.
    `onPick` then takes only a listed movement.
  - **R3:** `DayScreen` takes `picker` and `howTo`, and the preview harness hands it the builder's
    picker fixture and "How to" loader. Nothing reads them until L1-4.
