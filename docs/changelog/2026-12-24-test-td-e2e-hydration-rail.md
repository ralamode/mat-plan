# Browser tests for the setup screens and the side menu's loading page

- The setup and starter screens' browser tests now wait until the page is interactive before they
  tap or type. Before, they waited only for the server's markup, so a slow machine could tap too
  early and fail for no real reason.
- Opening an athlete's day from the side menu on a laptop, from Settings and from Programs, is now
  tested while the page loads: the loading placeholder keeps the page's column, marks the athlete
  being opened, and puts each part of the header where the page lands.
- The interactive check was private to one test file, and the held navigation was copied in
  several. Both are now shared from `e2e/contexts.ts`; two files still hold a navigation their own
  way. No product code changed.
