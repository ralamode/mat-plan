# A test proves a set kept from before a reload does not count toward a workout's "n of m"

- **Who it affects:** no one using the app; nothing on screen changes. It guards the day page.
- **What it proves:** after a reload, a set someone un-ticked opens holding its numbers, but it is
  not done. `unticked-reload.test.tsx` now checks, for today's and yesterday's case, that the
  workout's count is the number of rows with a stored entry (counted from the rows, not the page's
  own total), and that a ✓ on the held set moves it up by exactly one.
- **Probe:** counting a held row as done in `shownProgress` turns both cases red.
- **Docs:** the day-page guide's count invariant (26) says a held row is out of `done` until its ✓.
