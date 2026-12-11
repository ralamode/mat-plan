# A command puts one deleted household back from its held branch

Operator tooling only: nothing changes in the app. Not yet rehearsed: the drill is the next step.

- **2026-12-10** — **OPS-3: the restore runner.** `pnpm --filter @mat-plan/db db:restore-household`
  copies one household from the Neon branch held across its deletion into production, ids kept, in
  one transaction: a dry run by default (the whole copy and the comparison, then `ROLLBACK`),
  `--apply` to commit. It writes only to production by the pin, in both modes; reads the branch
  read-only in one snapshot; refuses unless the deletion ledger marks the household `reversing` and
  names the branch read; and restores no sign-in access. Nothing it prints holds a value.
  - The copy core now copies nothing without the ledger check's clearance, and refuses one issued
    for another household, another source or other ids at any grain. The extract lists every public
    id by ledger grain, read in SQL, and prints counts only.
  - runbooks.md has "Restore one household from a Neon branch (OPS-3)": who may ask, the sitting,
    the bind, the partial-loss paths and an empty Drill log.
