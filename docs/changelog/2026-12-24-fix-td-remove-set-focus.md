# A workout change no longer clears numbers typed in the exercises below, or drops keyboard focus

- When an exercise was taken out of a workout while someone had the day open, every ungrouped exercise
  below it was rebuilt, and a number typed there but not yet saved was lost. Those exercises now stay
  as they are.
- If the person was on the exercise that went, keyboard and screen-reader focus fell to the top of the
  page. It now goes to the workout's name, without scrolling, and only if focus is nowhere else.
- A number typed on the exercise that went is still lost without a message; that is tracked separately.
