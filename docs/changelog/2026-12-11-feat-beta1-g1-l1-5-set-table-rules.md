# A ✓ right after changing a logged set keeps it logged, and an added set can be removed

- **2026-12-11** — **BETA1-G1 chunk 3a L1-5: the set table's last rules (L6, L7, L15)**
  ([plan](../plans/beta1-g1-3a-day-page.md)). Typing a new number into a logged set and then
  tapping its ✓ is one gesture: a ✓ less than 0.7 s after the change saved now keeps the set
  logged instead of un-ticking it. A set added with "+ Add set" and never logged can be taken back
  with "Remove set n", in the same place, and focus returns to "+ Add set"; it is not offered once
  the set was stored, nor after a save whose answer was lost, which may have stored it. Last time's
  numbers read "no weight × 15" beside a weight column, never a bare "15". A workout's Move day
  control now comes back after a failed ✓ on an added or extra set (it stayed hidden until a
  reload). A UX review before any code kept the grace silent for screen readers and found the
  lost-answer case.
