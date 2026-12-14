# A changed number saved by letting go of Cancel is no longer sent twice by a quick ✓

- **Who it affects:** athletes and parents editing a logged set's numbers on the day page.
  - Before, pressing Cancel (✕) and sliding off it saves the typed number a moment later. If the ✓
    was pressed in the instant between that save starting and the page redrawing, the same number
    was sent a second time. Both writes carried the same numbers, so what was stored was right;
    the cost was a second request.
  - Now the row remembers that its own save is under way the moment it starts, not only once the
    page has redrawn, so a second press in that instant sends nothing.
  - A new test in `apps/web/components/day/change.test.tsx` presses the ✓ before the redraw: two
    writes on the old code, one now. Undo takes the same check as a backstop, with its own test.
