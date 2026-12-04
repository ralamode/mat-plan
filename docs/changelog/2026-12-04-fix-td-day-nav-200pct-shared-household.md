# The day nav's 200%-text check no longer fails when another test changes the household's athletes

Tech debt; a test-only fix. Nothing in the app changes.

- `e2e/day-navigation.spec.ts`'s "the day nav at 200% root text" (added by #906) compared each
  arrow's position on the page across two loads, today and yesterday. Below `lg` the athlete
  switcher sits above the day nav, and it lists the athletes of the household every e2e spec shares.
  On #900 another spec archived an athlete between the two loads, the switcher lost a row at 320px,
  and the arrows "moved" 104px on both attempts.
- The check now measures each arrow's `y` from the nav's own top, which is what "paging never moves
  an arrow" promises. L14's Today-link check had the same exposure and gets the same change. `x`,
  width and height are still compared as before.
- Proved locally: a 104px block added above the nav on yesterday fails the old check and passes the
  new one, and arrows centred in their row instead of top-aligned (the bug the check exists for)
  still fail it. A [lessons](../lessons.md) entry records how to spot the pattern, and
  [day-page.md](../features/day-page.md) invariant 28 names the measurement.
