# Logging a set holds its exercise's name steady until the set is saved

Nothing a person sees changes. When an item's name is replaced (today by the runbook's hand procedure,
later by a script), a set logged at the same moment can no longer keep the old name once the rename
has committed.

- **2026-12-11** — the ✓ writer (`logRow`) reads the movement row `FOR KEY SHARE` before it copies
  `movements.name` onto the entry (`rowItem`'s opt-in `lockMovement`, in the same statement; only the
  locked call's type returns the name). A rename locks that row `FOR UPDATE` first (the runbook's
  Apply, and PRIV-3 3c-iii's script), so a ✓ in flight commits before the rename and is renamed with
  the rest, and a later ✓ reads the new name. Change (`amendRow`) never takes the lock: it locks its
  entry first, the reverse order, and never writes the name. Proof: `verifyLogLocksTheMovement`
  (`verify/day.ts`); mutations 700–703; `day-writers.md` invariant 34.
