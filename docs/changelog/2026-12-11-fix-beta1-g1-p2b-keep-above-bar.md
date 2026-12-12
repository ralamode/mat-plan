# The program page stays where you scrolled when a move's confirmation arrives

- **Who it affects:** parents moving a workout on a program's page (shown today on the design
  preview; on real pages once moves are stored).
- **Why:** after a parent moves a workout off its own day, the confirmation and its Move back
  button can arrive a few seconds later. If they had scrolled elsewhere meanwhile, the page jumped
  back to the athlete's row. Separately, moving to the Move back button with the keyboard scrolled
  the page by about a bar's height for no reason.
- **What changed:**
  - When the bottom bar grows, the page scrolls only if the bar now covers the control that has
    focus. A control the parent scrolled away from stays where they left it. After a zoom or a
    turned phone, the focused control is still brought back into view, as before.
  - The bar's own buttons no longer take the page's "keep clear of the bar" scroll margin.
  - The browser checks now cover a move off a workout's own day at 200% text, a move back home
    (the button reads "Move to" and the weekday), and a control focused near the bottom while the
    bar is taller than its fallback height. Each was shown to fail with its fix removed.
