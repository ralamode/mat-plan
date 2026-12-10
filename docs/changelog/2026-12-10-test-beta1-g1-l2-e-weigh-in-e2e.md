# A browser test proves the far-weigh-in question on the live day page, at the smallest screen

- **Who it affects:** people working on the code; nothing changes in the app.
  - The day page asks before it saves a weight more than 8% from the athlete's last weigh-in. Its
    rules were tested in isolation; now a browser test drives them on the real page, on a new
    athlete: the ✓ saves nothing and moves focus to the question without announcing anything,
    "Fix the number" puts the caret back after the number, typing dismisses the question, a weight
    that fits the other unit asks "Did you mean kg?", and "Save N lb" saves it and says so.
  - The same test opens the question on a 320px screen with the browser's text at 200% (Chrome's
    own setting, not a page zoom) and checks that nothing spills past the screen and both answers
    stay at least 44px tall, one above the other.
  - The weigh-in's "change since last time" line is not built yet; the PR that builds it adds its
    own checks to this test.
- **Plan:** [the day page's 3a plan](../plans/beta1-g1-3a-day-page.md), L2-e (amended: L12's live
  proof moves to L2-1).
