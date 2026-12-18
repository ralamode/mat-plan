# A test checks that "Remove set" stays away from an added set another phone un-ticked

- **Who it affects:** no one using the app; nothing on screen changes.
- **What it proves:** a set added on the day page, ticked, shown as logged by the page's data, then
  un-ticked on another phone, gets no "Remove set" button when the fresh data arrives without it:
  the set was stored, so it is not "never logged". The row itself remembers that (`wasStored` in
  `use-row.ts`), and no test reached it, so deleting it left every test green.
- **What it does not check:** "+ Add set" is hidden in the same state until the set is ticked again
  or the page reloads. That is a known defect, tracked on its own, so the test says nothing about it.
- **Probe:** with `stored` reading only what the row holds now (`holdsEntry`), this case fails and
  every other test under `components/day` passes.
