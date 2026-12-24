# The day page's large-text browser test no longer depends on how fast the page loads

- The test that walks every day state at 390px and 320px, with normal and doubled text, now waits
  until the page is interactive before it types, taps or writes a value, so a slow load cannot fail
  a step or replace a value it is about to measure.
- It finds each number field by its name instead of its position, repeats the two ✓ taps in its
  copied-set step only while the set is still un-ticked, and matches the "Set 2" line from the copy
  that renders it.
- When a tap never takes effect, the step stops tapping before its own time runs out, so a leftover
  tap can no longer land on the next step's page and fail that one too.
- No product code changed.
