# The day page is checked in a browser at every phone width with large text

- **2026-12-12**: **BETA1-G1 chunk 3a L1-7: the browser run for L16**
  ([plan](../plans/beta1-g1-3a-day-page.md)). A new browser check opens every day state the preview
  route can show at 390px and 320px, with the browser's text at its default and at 200%, and a
  named set at tablet and laptop widths. For each state it checks that nothing scrolls sideways,
  that tables stay inside their cards, that every cell and field holds its widest value, and that
  every control is a 44px target both ways. It also drives a failed ✓, Remove then Undo on an
  extra, and the Add an extra sheet through its fields. It found two defects, both fixed here.
  First, on a past day with large text, a logged weight of `1012.5` spilled out of its column; the
  read-only columns now take the same widths as the fields. Second, the movement picker (Add an
  extra, and the program builder) scrolled sideways at 200% text on any phone, because its search
  field kept a 12rem minimum width; it now shrinks to the sheet and Filters moves to its own line.
