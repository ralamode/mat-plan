# A logged set's ✓ looks un-ticked while a changed number is not saved yet

- **Who it affects:** anyone changing a logged set or single row on the day page. Typing a new
  number over a logged one used to leave the row's ✓ solid green beside "Not saved. Was 5 reps.",
  which read as "tap this to save". The save itself always worked.
- **What changes:** while a typed number differs from the stored one and has not been sent, the ✓
  looks like an unlogged set's (no green fill, `aria-pressed="false"`), and the line reads "Not saved
  yet. Was 5 reps.". The ✓ fills again at the tap, keyboard Done, Enter or a tap outside the set
  (dashed while it is sent, as a first ✓ is), and stays filled when the save lands; a refused save
  empties it again beside "Couldn't save", and ✕ or Escape fills it. Save-on-leave is unchanged.
- **Tests:** the day screen's tests and the smoke match the line through `DAY_COPY` instead of a
  re-typed "Not saved. Was", so a reworded line moves them with it.
- **Roadmap:** nothing moves; `BETA1-G1` stays in flight.
