# A test now fails if the side list of athletes could flash at the top for a frame during a switch

- **Who it affects:** people working on the code. Nothing changes for a person using the app.
- **Why:** the side list is put back where the parent left it before the screen is drawn, so a
  switch never shows it at the top for a frame. No test could tell "before the screen is drawn"
  from "just after": moving that step later kept every test green.
- **What changed:**
  - A unit test reads the list's position at the last moment before the first frame is drawn, on
    the page that lands and on its loading screen, and expects the kept position. Moving either
    step to run after drawing fails it (checked for both).
  - The function that installs the side list's listeners is renamed from `trackRailFocus` to
    `trackRail`: it has also watched the list's scrolling since #999, and its docblock now names
    all four listeners. No behaviour change.
