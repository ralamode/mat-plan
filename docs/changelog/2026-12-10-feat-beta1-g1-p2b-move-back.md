# After moving a workout, a parent can move it back with one tap

On the preview route only; a real program page is unchanged until the writer that stores a move is
wired.

- **2026-12-10** — **BETA1-G1 P2b: Move back, and the "Moved" lines, on the program page**
  ([plan](../plans/beta1-g1-p2b-move-back.md)). After a move, the page's status bar says whose
  workout moved and from which day to which, with a **Move back** button that puts it back; a
  screen reader hears where the button is. A workout moved off its own day waits for the page to
  re-read before the button is offered, since only the server knows whether that day can still take
  it back. Each athlete's row in "Who's on it" now lists their moved workouts from today on, the
  workout's own day first. The bar measures its own height, so a focused control is never left
  under it, including at 200% text.
