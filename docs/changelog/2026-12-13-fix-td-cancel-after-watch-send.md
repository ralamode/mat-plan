# Cancel pressed just after a changed number started saving no longer announces "cancelled"

- **Who it affects:** athletes and parents editing a logged set's numbers on the day page,
  most of all anyone using a screen reader.
  - Before, pressing Cancel (✕) and sliding off it, once the number field had lost focus, saved
    the typed number a moment later. If Cancel was pressed again in the instant between that save
    starting and the page redrawing, the row announced "change cancelled", and then the save
    landed and announced "changed". What was stored was right; what a screen reader heard first
    was wrong.
  - Now Cancel checks the same "a save is under way" flag the ✓ has checked since the previous
    fix, so a Cancel in that instant does nothing and only the save is announced.
  - A new test in `apps/web/components/day/change.test.tsx` presses Cancel before the redraw: it
    announced "cancelled" on the old code, and announces only the change now.
