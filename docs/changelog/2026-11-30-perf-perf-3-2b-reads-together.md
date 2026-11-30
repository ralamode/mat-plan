# A ✓ reads the athlete and the activity type at the same time

PERF-3 2b ([plan](../plans/perf-3b-page-rerender.md) → PR 2). Nothing on the screen changes.

- A ✓'s two reads before the write, the household and athlete check and the activity type, now run
  together instead of one after the other, so the ✓ waits for the longer of them, not both. That
  is one database round trip off every ✓; un-✓, re-✓ and Change never read the activity type.
- The activity type is now read for an athlete that is then refused as well. It is reference data
  shared by every household, so this reveals nothing, and the refusal is unchanged.
