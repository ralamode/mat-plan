# A weigh-in far from the last one asks before it is saved

On the day page, for everyone: a morning weight more than 8% away from the last weigh-in now asks
first instead of saving at once.

- **2026-12-10** — **BETA1-G1 L2-2: the note before a far weigh-in is saved** (spec L13;
  [plan](../plans/beta1-g1-3a-day-page.md), § L2-2). The first ✓ on such a weight saves nothing and
  says "Check the number: 77.9 lb is 7 lb from Tuesday’s weigh-in, 70.9 lb.", with "Fix the number"
  and "Save 77.9 lb".
  - When the number fits the other unit, the note adds "Did you mean kg?". It names no percentage.
  - A ✓ within a second of the note is ignored; a ✓ on the same number after that saves it, and
    "Save 77.9 lb" saves at once. Typing or changing the unit clears the note.
  - The note takes focus, and nothing is announced; Fix puts the caret back at the end of the number.
  - The check is on the screen only: the server saves any weight in range, as before.
  - Below 20rem (320px, or any phone with 200% text) the weight, unit and ✓ row may wrap.
