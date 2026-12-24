# Two browser tests use the shared helper for holding a page load

- The athlete switcher's test and the loading skeleton's test each had their own copy of the code that
  keeps a loading page on screen while it is checked. Both now call the shared one. What they check has
  not changed, and nothing in the app does.
