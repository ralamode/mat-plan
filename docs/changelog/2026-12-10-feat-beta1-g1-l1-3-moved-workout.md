# A moved workout says where it went on the day page

On the preview route only; a real day page is unchanged until the writer that stores a move is
wired.

- **2026-12-10** — **BETA1-G1 chunk 3a L1-3 (part one): a moved workout on the day page**
  ([plan](../plans/beta1-g1-3a-day-page.md)). The day a workout left reads "Heavy A moved to Thu,
  Dec 3" with a link to that day, and no longer calls the day a rest day or says nothing was
  logged. The day it moved to marks the workout "Moved here from Wed, Dec 2". Each workout card
  has a place for the Move day control, which the release's wiring fills; once the workout is
  started the line says why it stays, in the same place, so nothing on the screen jumps. A UX
  review before any code moved that line from disappearing to staying put. Move back after a move
  follows in its own change.
