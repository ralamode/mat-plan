# On a laptop, opening Rename from Household settings no longer shifts the screen sideways while it loads

- **Who it affects:** a parent renaming an athlete from Household settings on a laptop or a wide
  tablet, where the side menu is shown.
- **Why:** while Rename loaded, the screen showed the placeholder for the list of athletes, with no
  side menu, then jumped sideways by the menu's width when Rename appeared. On a laptop the app
  fetches each athlete's page ahead of time from the side menu, and that changed which of two
  placeholders the browser used. It happened in most tries on a laptop. On a narrower tablet, where
  the side menu is hidden, the wrong placeholder showed now and then too, as bars of the wrong shape.
- **What changed:**
  - The outer placeholder now draws the athlete's frame (the side menu, and Rename's or the day
    page's shape) for every address under the athlete list except the list itself, so it no
    longer matters which placeholder the browser picks.
  - The browser test for Rename's placeholder now also runs at laptop width. It checks that the
    page's column doesn't move and that the side menu marks the athlete being opened.
  - Two tests now check that the athlete switcher row and the Today row stay out of Rename's and
    the routine editor's placeholder. Until now, no test covered either check directly.
