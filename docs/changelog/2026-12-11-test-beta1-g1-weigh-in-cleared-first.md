# A browser test checks that clearing yesterday's weigh-in makes today's the first

- **Who it affects:** people working on the day page; nothing on screen changes.
  - Under a logged weight the day page says how much it changed since the weigh-in before, or
    "First weigh-in" when there is none. A weigh-in cleared with an empty ✓ must stop counting as
    the one before. Only the database read's own proof checked that; no browser test went back to
    a later day after a clear.
  - The weigh-in test now opens today after a fresh load and checks the line still reads the
    change since yesterday, clears yesterday's weigh-in, then opens today again and checks the line
    says "First weigh-in", describes Change, and the old change is gone.
  - The far weigh-in note's expected wording was built twice in the same file; one helper builds it
    for both tests.
- **Plan:** [the day page's 3a plan](../plans/beta1-g1-3a-day-page.md), L12 (the change since the
  weigh-in before).
