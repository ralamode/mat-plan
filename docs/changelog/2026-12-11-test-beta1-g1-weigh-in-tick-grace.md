# A browser test checks that a double ✓ on a far weigh-in saves nothing, and a later ✓ saves it

- **Who it affects:** people working on the day page; nothing on screen changes.
  - When a weigh-in is far from the last one, the first ✓ asks before saving. A second ✓ within a
    second of the question is a double tap, not an answer, so it must save nothing; a ✓ after that
    second, on the same number, is an answer and saves it. Only unit tests with a fake clock checked
    those two rules; nothing checked them on the real page.
  - The new test, on a new athlete, double-taps ✓ on a far weight, on the first log and again on
    Change. Each time it checks that the question stays and that no save reached the server, then
    moves the browser's clock past the second and checks that one ✓ saves exactly once. It also
    asserts the second tap landed inside the second, so a slow runner fails loudly instead of
    testing nothing.
  - The test fails when the one-second rule is removed, when it never ends, and on Change alone.
- **Plan:** [the day page's 3a plan](../plans/beta1-g1-3a-day-page.md), L13 (the note before a far
  weigh-in) and L2-3 (the same note on Change).
