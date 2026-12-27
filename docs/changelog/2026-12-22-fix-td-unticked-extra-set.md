# After un-ticking an extra set, "+ Add set" and "Collapse" are offered again

- An extra set ticked and then un-ticked hid "+ Add set" and held "Collapse" until a reload. The set
  table counted it as an added set still waiting for its ✓.
- Now only an added set that was never stored holds "+ Add set" back. The un-ticked set keeps its row
  and its ✓, and the next set takes the number after it.
- "Collapse" still waits while a number is typed over the un-ticked set, so nothing unsaved is folded
  away.
- Proved in `set-rows.test.tsx` and `collapse.test.tsx`.
