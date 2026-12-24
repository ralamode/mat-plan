# The day page's large-text browser test waits until the page is ready before it types or taps

- The test that walks every day state at 390px and 320px, with normal and doubled text, now waits
  until the page is interactive before it types, taps or writes a value, so a tap or a
  number is not lost, and a value it is about to measure is not replaced. A page that takes more than
  5 seconds to get there fails with a message that says so.
- It finds each number field by its name instead of its position, repeats the two ✓ taps in its
  copied-set step only while the set is still un-ticked, and matches the "Set 2" line from the copy
  that renders it.
- When a tap never takes effect, no tap starts that could outlast its step, so a leftover tap does
  not land on the next step's page and fail that one too.
- No product code changed.
