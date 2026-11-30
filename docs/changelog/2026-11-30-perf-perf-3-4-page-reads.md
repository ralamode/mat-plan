# The day page reads what it needs at the same time, not one after another

PERF-3 PR 4 ([plan](../plans/perf-3b-page-rerender.md) → PR 4). Nothing on the screen changes.

- The day page's database reads, which a ✓ also re-runs before it answers, now start as soon as
  what they need is known: the day's plan beside its entries, clears and "Last time", the athlete
  list beside the plan, and inside the plan the scheduled workouts beside what was logged. On a day
  with a program, a logged set and a Previous, the same 19 queries take 10 round trips to the
  database instead of 18.
- One page load now uses up to 4 database connections at once instead of 2, well under the 10 the
  app's pool allows on each server instance.
