# The page's side margin narrows on the smallest screens, and the day page gets three hooks its next screens need

At 320px, or on any phone with the browser's text at 200%, every page's side margin narrows from 1rem
to 0.5rem, as the accepted prototype does, so a workout's set row fits. Nothing else a person sees
changes: the other three pieces are hooks the day-page and program-page lanes build on.

- **2026-12-10** — BETA1-G1 3a's contract requests R4, R7, R10 and R11 (board `day-page-2`,
  `lane/contract-shapes/move-reason-labels`):
  - **R10:** `PAGE_GUTTER_CLASS` (`apps/web/lib/constants.ts`), `px-4 narrow:px-2` (`narrow:` is `@media (max-width: 20rem)`, one named variant in `app/globals.css`),
    is the one side gutter: the shell's column, the footer, the error page and the privacy notice take
    it, and `WORKOUT_BAND_CLASS` bleeds through it at both sizes (`band-tokens.test.ts`). A departure
    from the prototype, recorded in `docs/design.md`: the query is width-only, so it also fires at
    320px with normal text.
  - **R4:** the day page reads the weigh-in before a day that has one logged (on any day) and passes
    it to the bodyweight section as `prior`; "Last time" is unchanged. `day-page.reads.test.ts` holds
    the round trips on a weighed-in day and proves the read on a read-only one.
  - **R7:** `SingleValueAmend` takes an optional `ask`, a question asked before a save is sent, for
    L2-3's far weigh-in note on Change. No row passes one yet.
  - **R11:** `MOVE_REASON_LABELS` joins `MOVE_REASONS` in `packages/shared/src/program/schedule.ts`
    (re-exported from `@mat-plan/shared/values`); the program page's interim copy is deleted.
