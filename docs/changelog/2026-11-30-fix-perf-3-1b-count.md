# A workout's count moves the moment a set is ticked, and "Done ✓" waits for the save

PERF-3 1b ([plan](../plans/perf-3b-page-rerender.md) → Amendment, PR 1). A workout's "N of M" read
the page's data, so it changed only once the write and the page's re-render had both landed, behind
the row and (since 1a) the card's tint. It now follows what the rows show.

- Every row's report of what it shows (1a's, for the card's tint) also reaches the day, which works
  out each workout's count from it (`shownProgress`): a ✓ or un-tick moves the count in the same
  update as the row, an added set counts in both numbers at its ✓, and an extra set's un-tick takes
  it out of the total, as the page will.
- "Done ✓" and Collapse wait for the last save: while a ✓ or un-tick of the workout is in flight the
  heading shows the count ("3 of 3"), and "Done ✓" comes when it settles. A refused ✓ leaves the
  page's count and "1 not saved".
- A tap re-renders its row, its card and its workout's heading, and no other card.
- `DayItem.prescribedSets` (the contract owner's commit on this branch) tells an extra set from a
  prescribed one; `db:verify` proves the resolver fills it (3 prescribed and set 5 logged: 3; a
  one-row type and a removed prescription: none).
- [Day page guide](../features/day-page.md) invariants 7, 24 and 26.
