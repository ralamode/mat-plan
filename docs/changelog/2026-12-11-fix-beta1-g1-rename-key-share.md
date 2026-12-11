# Logging a set holds its exercise's name steady until the set is saved

Nothing a person sees changes today. It prepares the planned "rename an item" operator script: a set
logged at the same moment as a rename will now carry the new name, never the old one.

- **2026-12-11** — the ✓ writer (`logRow`) reads the movement row `FOR KEY SHARE` before it copies
  `movements.name` onto the entry (`rowItem`'s opt-in `lockMovement`, in the same statement). PRIV-3
  3c-iii's rename locks that row `FOR UPDATE` first, so a ✓ in flight finishes before the rename and
  is renamed with the rest, and a later ✓ reads the new name. Change (`amendRow`) never takes the
  lock: it locks its entry first, the reverse order, and never writes the name. Proof:
  `verifyLogLocksTheMovement` (`verify/day.ts`); mutations 700 and 701; `day-writers.md` invariant 34.
