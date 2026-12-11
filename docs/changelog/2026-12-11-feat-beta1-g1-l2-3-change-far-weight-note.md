# Changing a logged weight to a far-off number asks first, as the first log does

- **Who it affects:** anyone correcting a logged weight on the day page with Change.
  - A ✓ on a number more than 8% from the weigh-in before that day now saves nothing and asks
    "Check the number: 90 lb is 20 lb from Wednesday’s weigh-in, 70 lb.", with "Fix the number"
    and "Save 90 lb", the same note and rules as when a weight is first logged: typing clears it,
    a second ✓ within a second is ignored, and "Save" stores at once.
  - The note measures from the weigh-in before the day, never from the weight being changed, so
    fixing a wrong 97.9 back to 77.9 against Tuesday's 77.5 saves at once without a question.
  - A ✓ on the stored weight, unedited, still just closes the editor.
  - Change does not suggest the other unit ("Did you mean kg?"), because Change has no unit
    picker to switch.
  - After "Save", focus stays on the note's Save until the corrected weight shows, then moves to
    Change, which a screen reader reads with the new change since last time.
  - On a 320px phone with the browser's text at 200%, Change's field no longer shrinks until the
    number cannot be seen, with ✕ off the edge of the screen: the ✓ and ✕ move under the field.
    The line is unchanged at 360px with normal text, for weights and for practice.
  - A browser test checks the note on Change, and the whole section with it open, at 320px with
    200% text.
- **Plan:** [the day page's 3a plan](../plans/beta1-g1-3a-day-page.md), L2-3 (R7, and R7c added
  2026-12-11).
