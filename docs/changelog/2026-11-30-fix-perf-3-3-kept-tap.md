# A tap during a save is kept and sent when the save lands

PERF-3 PR 3 ([plan](../plans/perf-3b-page-rerender.md) → Amendment, PR 3). A tap on a day-page ✓
while its row was still saving was dropped, so a quick ✓ then un-✓ (or un-✓ then ✓) left the row
showing the first tap's result.

- The tap is kept, one per row, the last tap winning, and sent from a fresh render once the save
  lands: an un-✓ then ✓ re-ticks the same entry; a ✓ then a tap un-ticks the entry the ✓ answered;
  a third tap clears the kept one. A tap within 300 ms of the one before it is a double tap and is
  ignored, even when the first tap's save has already landed, and the ✓ no longer zooms on a
  double tap.
- Until the row is quiet, the ✓ and the card follow the last tap, the ✓ stays dashed and "Saving…",
  and the row's numbers stay as text, so a field comes back once, filled, after an un-tick, and
  nothing can be typed while a save may still overwrite it. A kept tap holds "Done ✓", Collapse and
  the leave warning. One sentence is said when the row goes quiet.
- The ✓ is no longer `aria-disabled` during a ✓ or un-tick (only during a Change's save, when a tap
  is still dropped).
- A save refused with a tap kept drops the tap. The row shows what the last tap asked for, says
  "Couldn't confirm this saved." when the answer was lost, and offers Reload; it does not count as
  "not saved", and the page never reloads by itself (offline, that would lose every row's typing).
- A kept tap remembers what the person asked for: when another phone logs the same set while this
  one's un-✓ is saving, the kept ✓ sends nothing and never hides that phone's entry.
- A workout's count keeps room for three digits a side ("100 of 100"), so it never wraps the
  heading between a tap and its save.
- [Day page guide](../features/day-page.md) invariants 11, 22, 24 and 26.
