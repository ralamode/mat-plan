# A small gain and a small loss in a weigh-in now round to the same tenth

- **Who it affects:** anyone reading the line under a logged weigh-in that says how it changed since
  the one before ("Since Tue: +0.3 lb (0.3 lb more)").
  - The change was rounded to a tenth with a rule that rounds a half up, so a loss rounded toward
    zero: +0.25 lb read +0.3, but −0.25 lb read −0.2. Floating-point error also decided some halves,
    so 70.55 lb after 70.5 lb read "0 lb (the same)" while 70.65 lb after 70.6 lb read +0.1.
  - Now both weights are taken as whole thousandths (a weight is stored to three places), and a half
    rounds away from zero, so the same change reads the same either way and a true 0.05 lb is a
    tenth. The ✓'s spoken announcement uses the same line, so it changes the same way.
  - The note that asks before a far weight is saved ("5.2 lb from yesterday's 60 lb") now rounds
    its gap with the same rule, so it and the change line after the save never give one pair of
    weights two different tenths.
  - A unit test now pins the rounding, and another covers the ✓'s plain "Bodyweight logged"
    announcement for a value the form cannot read, which had no test.
- **Plan:** [the day page's 3a plan](../plans/beta1-g1-3a-day-page.md), L12 (the change line).
