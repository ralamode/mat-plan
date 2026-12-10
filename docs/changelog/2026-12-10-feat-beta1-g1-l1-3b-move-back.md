# After a workout is moved from the day page, a Move back button puts it back

Nothing changes on a real day page until the Move day control is wired onto the cards.

- **2026-12-10** — **BETA1-G1 chunk 3a L1-3 (part two): Move back after a move**
  ([plan](../plans/beta1-g1-3a-day-page.md)). After a parent moves a workout from its card, the day
  says "Moved Heavy B from today to Mon, Nov 16." with a Move back button, and focus goes to that
  line, because the card it was moved from has left the day. Move back is offered only where the
  app would accept it: never to a past day, and back to the workout's own day only when the server
  confirms it is still due there. A Move back that loses its connection keeps the button and
  retries the same request; one the app refuses says why. A UX review before any code moved focus
  onto the line after every answer and named it for screen readers.
