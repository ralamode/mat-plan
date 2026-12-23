# A plan for the database changes behind logging weights on more kinds of exercise

- Adds the plan for the five database changes the second half of the first-invited-family release
  needs before its weight screens can be built: two new ways to log an item (a weight with a
  distance, a weight with a time), two new places to store a weight on a set, a label for what kind
  of weight it is, each movement's load class and basis, and three more times of day for a weigh-in,
  with a per-household choice between a simple and a detailed weigh-in.
- Each change is expand-only and lands one at a time behind the existing migration queue. Nothing in
  the app offers the new options until the screens that use them ship.
- Plans to record, on each logged and prescribed weight, whether it was a total or per hand or side,
  as the person was shown it, so a later correction to the movement library never changes the meaning
  of weights already logged.
- No product code changed.
