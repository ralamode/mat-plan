# A logged weight shows how much it changed since the last weigh-in

- **Who it affects:** anyone logging a weight on the day page.
  - Under a logged weight, a line now says how much it changed since the weigh-in before it:
    "Since Tue: +0.4 lb (0.4 lb more)", with the sign and in words, in the same grey whichever
    way it went. With nothing before it, the line says "First weigh-in". When the weigh-in before
    was in the other unit, the line shows that weight as it was logged, "Tue: 38.6 kg (another
    unit)", and never converts it.
  - The line shows on every day with one logged weight, read-only days included. Two weights on
    one day still show as a problem to resolve, with no line.
  - Screen readers hear it as the Change button's description, and after a ✓ the announcement
    names the weight and its change: "Bodyweight logged: 72 lb. Since Wed: +1.5 lb (1.5 lb more)".
  - When the section folds to one line, that line still shows only the weight for now: on a 320px
    phone with large text the folded line is too narrow to carry the change as well, so the change
    joins it once that layout is fixed.
  - The wording is the same plain difference on every profile, a child's included: no goal, rate
    or "cut" wording, and no figure but the difference.
  - A browser test checks the line on the live page with and without a weigh-in before, and at
    320px with the browser's text at 200%.
- **Plan:** [the day page's 3a plan](../plans/beta1-g1-3a-day-page.md), L2-1 (R4, R5, and R7b
  added 2026-12-10).
