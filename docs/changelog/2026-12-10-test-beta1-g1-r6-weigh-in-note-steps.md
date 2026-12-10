# The browser tests confirm the weigh-in note instead of stalling at it

- **Who it affects:** people working on the code; nothing changes in the app.
  - The day page is about to ask before it saves a weight more than 8% from the athlete's last
    weigh-in. Two browser tests log Athlete One's weight on neighbouring days. When the test that
    logs yesterday's runs first, the one that logs today's would have stopped at that question.
  - Now the shared weigh-in step waits for either the saved weight or the question, and taps
    "Save N lb" when the question shows. Before the question ships, the step is unchanged.
- **Plan:** [the day page's 3a plan](../plans/beta1-g1-3a-day-page.md), request R6.
