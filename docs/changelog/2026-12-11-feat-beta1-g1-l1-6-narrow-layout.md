# The day page fits a small phone with large text

- **2026-12-11**: **BETA1-G1 chunk 3a L1-6: the day page at 320px with 200% text (L16's layout)**
  ([plan](../plans/beta1-g1-3a-day-page.md)). With the browser's text at 200%, the set tables spilled
  up to 195px past the screen on a 320px phone and 125px on a 390px one. They now fit. Each card,
  workout band and folded line lays out by its own width, through two container variants, `compact:`
  and `two-line:`. In a small card, Previous moves to its own line under each set ("Previous:
  25 lb × 8"). Each field is sized for its widest value, and the ✓ is 44px at the right edge with
  room kept before it. Where even that does not fit, "Set N" takes a line of its own above the set's
  fields. A screen reader still hears one row per set. A workout's count and Collapse stack, so
  "N not saved" never moves the rows. A single-value card puts "Last time" on its own line. A folded
  line stacks its name, detail and count, so Bodyweight's folded line shows its change since the
  last weigh-in again. With normal text, the screens at 360px and wider are unchanged.
