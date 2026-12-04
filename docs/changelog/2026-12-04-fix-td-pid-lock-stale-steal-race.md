# The heavy-run lock's race test no longer fails when a runner is slow

Tech debt. Nothing on the screen changes, and the lock itself does not change.

- `heavy-slot.test.sh`'s "three takers racing" case failed `quality` intermittently with "trial N:
  2 holders". Most likely those were two holds one after the other, not at once. The winner held the
  lock for a fixed second and exited, so a taker that booted late on a loaded runner took the lock it
  left. The winner now holds until every taker has answered, and each must answer exactly `HELD` or
  `BUSY`, so the case fails only on two holds at the same time, or on a taker that crashed.
- Evidence: a taker delayed 1.4 s reproduced the false failure every time on the old test, and the
  new test counts it as one holder. Reading `pid-lock.mjs` finds no way for two live takers to hold
  the lock at once. The case still catches a broken steal guard, but probabilistically: 4 of 10
  stale-lock trials in one run, 1 of 40 in another. Across the 74 failed CI runs since 2026-11-19,
  this case failed in one.
- [lessons](../lessons.md) records the symptom and how to recognise it. [tech-debt](../tech-debt.md)
  records the one gap in the lock's crashed-stealer recovery that no test covers.
