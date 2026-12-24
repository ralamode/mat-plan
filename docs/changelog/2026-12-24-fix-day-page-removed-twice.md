# The day page opens again when one exercise was removed from a workout twice in a day

- If an exercise was logged, taken out of the workout, added back, logged and taken out again on the same
  day, that athlete's day page showed an error instead of the day. It now opens and lists the exercise
  twice, each with the sets that were logged for it.
- Nothing was lost while the page did not open: the logged sets were stored correctly.
