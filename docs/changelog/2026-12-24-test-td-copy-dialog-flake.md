## The Copy dialog's narrow-screen test no longer fails at random (2026-12-24)

- After the page narrows to 195px, the test read the Copy button's position and then Cancel's. The
  sheet resizes just after the page does, which could move the buttons between the two reads, so a
  correct footer sometimes measured as wrong. The test now repeats the same check until it holds,
  within Playwright's usual limit.
- The Move back button's check at 195px read its two positions the same way, and is polled too.
- Two other 195px checks now wait for the page to report its new width before they measure.
- No product code changed.
