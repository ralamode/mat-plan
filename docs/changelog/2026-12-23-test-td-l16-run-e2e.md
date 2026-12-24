# The day page's large-text browser test checks what its steps claim to check

- The test that walks every day state at 390px and 320px, with normal and doubled text, now also
  asserts that "Previous:" lines show under the sets at both large-text sizes and none at normal
  text, so the compact layout and the full-size one can no longer pass for each other.
- Before measuring, it checks that the fields still hold the widest numbers it typed, and that the
  widened values on a past day are still there afterwards, so a reset or re-render cannot make a
  step pass by measuring a short value. One of those past-day values is now written with its unit
  ("1012.5 kg" under a pounds column), the widest way a logged weight appears.
- Its taps on a failing ✓ and on the extras repeat until their effect shows, since a tap before
  the page is interactive does nothing; a step that hangs now fails on its own after 15 seconds instead of using the whole test's
  time and losing the report of every other state; and its button matchers and widest rep count
  come from the app's own copy and limits instead of re-typed text.
- No product code changed.
