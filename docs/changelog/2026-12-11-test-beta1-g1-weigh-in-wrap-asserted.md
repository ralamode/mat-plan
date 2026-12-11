# The weigh-in's layout at large text is checked, not only described

- **Who it affects:** people working on the code. Nothing changes for a person using the app.
- **Why:** with the browser's text at 200%, the first weigh-in's row wraps: at a 390px phone the ✓
  moves beneath the field, and at 320px the unit moves beneath it too. The form's notes said so, but
  the browser test checked only that the widest weight fits its field, so a change that put the ✓
  back beside a just-wide-enough field would pass. And the field's minimum width at that size is
  typed by hand from the widest weight's length and the input's padding, with nothing tying it to
  the numbers it comes from.
- **What changed:**
  - The far weigh-in's browser test checks where the ✓ and the unit land at 320px and at 390px with
    200% text.
  - A unit test derives the widest weight's length from the weight bounds and decimal places, checks
    the input's padding and border classes, and expects the field's minimum width to match.
