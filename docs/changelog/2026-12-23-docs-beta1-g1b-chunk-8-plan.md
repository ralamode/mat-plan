# A plan for the movement library's half of logging weights on carries and holds

- Adds the plan for six changes: corrections to the movement library reach databases that already
  hold it, 17 carries and holds become movements that log a weight, every library movement gets a
  reviewed answer to whether its weight is a total or per hand, and a group can rename an item it
  made.
- The change of type runs as a guarded correction with an undo beside it, and refuses to run if it
  would change what an already logged number means.
- No product code changed.
