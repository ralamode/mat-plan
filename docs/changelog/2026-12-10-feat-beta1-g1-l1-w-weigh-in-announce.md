# The weigh-in's announcement can carry its change since last time

Copy only, with no caller yet: what a screen reader hears after a weigh-in is unchanged until the
day page composes it.

- **2026-12-10** — **BETA1-G1 chunk 3a L1-w: the weigh-in copy gains the joiner that puts the change
  line after the ✓'s announcement** ([plan](../plans/beta1-g1-3a-day-page.md) § L1-w), in the shape
  of the accepted prototype's `bw.logged` and `bw.announce`: "Bodyweight logged: 70.5 lb. Since Tue:
  −0.4 lb (0.4 lb less)". The subject is the app's "Bodyweight", where the prototype says
  "Weigh-in". The announcement names the weight, so a mistyped number is heard. Empty lines are
  dropped, so with none it is the announcement alone. Its output is held to the same child-safe word
  and figure check as every other weigh-in line. The day page composes it in a later PR.
