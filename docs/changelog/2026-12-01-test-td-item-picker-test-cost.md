# The item picker's tests render only the movements each one needs

- `item-picker.test.tsx` timed out at vitest's 5s limit on a loaded machine, a different test each
  run, while passing alone. Each test rendered the preview's whole option list, opened its folded
  browse groups one click at a time, and found rows by role and name, which names every row in
  jsdom; the cap tests drew 500 rows.
- Most tests now render `shortList`, eight real rows few enough that every group starts open; the
  tests about the catalog or its folded tree keep the whole list. The cap tests open the sheet
  without opening the custom section's 500 rows, and `row()` names only the rows whose text holds
  the name. No assertion changed.
- Run alone at similar load, the file went from 11–26s to 3.6–10.5s, and its median test from
  0.13–0.28s to 0.04–0.13s. [Lessons](../lessons.md) → Vitest / RTL has the symptom and how to
  time a file.
