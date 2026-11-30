# A set card turns green the moment its last set is ticked

PERF-3 1a ([plan](../plans/perf-3b-page-rerender.md) → Amendment). A set card's "all done" look (the
green edge and tint) read the page's data, so it changed only once the write and the page's
re-render had both landed, ~0.1–0.3 s after the row itself. It now follows what its rows show.

- Each set row tells its card whether it shows logged, in the same update as the tap, the settle or
  a refusal, so the row and the card change together. A refused ✓ takes the tint back with the row.
- A row that leaves the card stops counting, and a write that settles after it left changes nothing.
- A row's message now reaches its card before the paint, so a refused save never shows the green
  tint under its error, not even for a frame (a refused Change could, before).
- No tint while a row shows a message, as before. Single-row cards already worked this way. The
  workout's "N of M", "Done ✓" and Collapse are unchanged (PR 1b), and the server's answer still
  corrects everything when it lands.
- [Day page guide](../features/day-page.md) invariant 26: what the shown state is, and what it is not.
- `screenshot:ephemeral --state day-set-saving` captures that moment: the last set's save is held in
  the browser, so the shot shows the row still saving and the card already done.
