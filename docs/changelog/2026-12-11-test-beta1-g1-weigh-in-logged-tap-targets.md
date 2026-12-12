# A logged weigh-in's Change button is checked for size at large text

- **Who it affects:** people working on the code. Nothing changes for a person using the app.
- **Why:** the browser test for a far weigh-in already checked that the logged row fits a 320px
  phone with the browser's text at 200%, but not that its Change button stays a 44px target there.
  And the unit test behind the weigh-in field's minimum width checked that the input has its usual
  padding and border classes, not that it has no others, so an added override could leave that
  minimum wrong with the test still green.
- **What changed:**
  - After the far weigh-in is saved at 320px with 200% text, the browser test checks that every
    button and field on the page, Change included, is at least 44px tall.
  - The unit test reads the rendered input's classes and expects its padding classes to be exactly
    `px-3` and its border-width classes exactly `border`, at any breakpoint.
