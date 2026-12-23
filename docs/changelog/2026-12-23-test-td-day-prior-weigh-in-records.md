# A test checks which earlier weigh-in the day page hands to its bodyweight section

- The day page reads the weigh-in before the viewed day for two things: the "Last time" hint over an
  empty weigh-in, and the change since then once a weight is logged. The tests counted that read but
  never checked what the page passed on, so handing the earlier weight to the wrong one, or saying
  "no weigh-in before" when none was looked for, would have gone unnoticed.
- The new cases render the page over a world with and without an earlier weigh-in, on today and on a
  read-only day, with and without a weight logged, and check both values the section receives.
- No product code changed.
