# The week strip on the day page now has a test that taps it

- The browser test named "the week strip reaches a day in two taps" never tapped the strip. It only
  checked that one day was marked as the day being viewed and that today's cell was showing.
- It now taps another day in the strip, then today's cell. After each tap it checks the address,
  the date line, and that the viewed-day mark moved to the tapped cell and only that one. The other
  day is yesterday, or tomorrow on a Monday (yesterday then sits in the previous week, and the
  seeded athlete can open tomorrow because they are on a program).
- Checked by breaking it: with the mark stuck on today, the test fails. With the Monday branch
  forced, it passes. No product code changed.
