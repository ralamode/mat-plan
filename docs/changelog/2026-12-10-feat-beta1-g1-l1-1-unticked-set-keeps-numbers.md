# An un-ticked set keeps its numbers after a reload

What a person sees changes only once the day's read lists un-ticked sets (chunk 2w); until then
every set opens as it does today.

- **2026-12-10** — **BETA1-G1 chunk 3a L1-1: a set un-ticked earlier opens with the numbers it
  held, even after the page is reloaded, today or yesterday** ([plan](../plans/beta1-g1-3a-day-page.md)
  § L1-1, spec L5). A ✓ with nothing changed stores exactly those numbers; a number typed over one
  is stored instead. One exception, fixed by the contract: a held load in a unit the exercise no
  longer uses (its prescription moved from lb to kg since) is never shown in the new unit's field.
  That field shows the prescription, the ✓ stores the prescription's load, and the row says what it
  held and what the ✓ will store ("Logged as 25 pounds before the workout changed to kilograms.
  Tap ✓ to log 12.5 kilograms."), or, once a load is typed, "Tap ✓ to log what you typed." The proof that the
  day screen ignores Beta 1's unbuilt read keys now excuses this one key, and checks that the screen
  reads it.
