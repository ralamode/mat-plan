# A screen reader no longer says "try again" after a refused save the person already undid

- A refused ✓ or un-tick, tapped again in the instant between the refusal's answer and its render,
  shows "Couldn't confirm this saved." and Reload (day-page invariant 22). The row's screen said
  that, but its live region had already said "Couldn't save. Try again.", the one instruction
  invariant 22 says such a refusal never gives: following it would log what the person had just
  undone.
- `fail` in `apps/web/components/day/use-row.ts` now leaves its sentence to the effect that already
  waits for a kept tap, so the recast happens first and the row says one sentence: the recast's, or
  the refusal's own words when the recast keeps them. A refusal with no tap behind it is said as
  before.
- `kept-tap.test.tsx` checks what is heard as well as what is shown; three of its cases fail on the
  old code. [Feature guide](../features/day-page.md) invariant 22 and
  [tech-debt](../tech-debt.md) are updated, with a new row for the Reload button's name.
