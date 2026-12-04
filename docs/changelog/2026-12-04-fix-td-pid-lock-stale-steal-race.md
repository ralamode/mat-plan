# The heavy-run lock's race test no longer fails when a runner is slow

Tech debt. Nothing on the screen changes, and the lock itself does not change.

- `heavy-slot.test.sh`'s "three takers racing" case failed `quality` intermittently with "trial N:
  2 holders". Those were two holds one after the other, not at once. The winner held the lock for a
  fixed second and exited, so a taker that booted late on a loaded runner took the lock it left.
  The winner now holds until every taker has answered, so the case fails only on two holds at the
  same time.
- Evidence: a taker delayed 1.4 s reproduced the false failure every time on the old test, and the
  new test counts it as one holder. With `pid-lock.mjs`'s steal guard removed, the new test fails 4
  of its 10 stale-lock trials, so it still catches a real double hold. Across the 60 failed CI runs
  since 2026-11-19, this case failed in one.
- [lessons](../lessons.md) records the symptom and how to recognise it. [tech-debt](../tech-debt.md)
  records the one gap in the lock's crashed-stealer recovery that no test covers.
