# The day page reads what it needs at the same time, not one after another

PERF-3 PR 4 ([plan](../plans/perf-3b-page-rerender.md) → PR 4). Nothing on the screen changes.

- The day page's database reads, which a ✓ also re-runs before it answers, now start as soon as
  what they need is known: the day's plan beside its entries, clears and "Last time", the athlete
  list beside the plan, and inside the plan the scheduled workouts beside what was logged. On a day
  with a program, a logged set and a Previous, the same 19 queries take 10 round trips to the
  database instead of 18.
- One page load now has up to 4 database queries in flight at once instead of 2, under the 10
  connections the app's pool allows on each server instance (now set explicitly, not left to the
  library's default).
- A future day that falls back to today reads today's plan and records together.
