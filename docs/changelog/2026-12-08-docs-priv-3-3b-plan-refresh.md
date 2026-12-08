- **2026-12-08** — **PRIV-3 3b is planned against the athlete erasure as built: a guarded script
  removes a program no one's data refers to, run after its only athlete is erased**
  ([plan](../plans/priv-3-guarded-deletion.md) → "Refresh · PR 3b"). Plan only, no code.
  - 3b covers the program removal only; the one-workout removal, the typed-item removal and the
    rename of a typed name on logs move to a later 3c, which migration (c) does not wait on.
  - It ships as two PRs: 3b-i adds a third grain to the erasure core (a list of programs), with its
    own lock, checks and a catalog proof that turns red when a new table refers to a program; 3b-ii
    adds the `remove-programs` entry, its runbook, and the notice and inventory changes that end the
    owner's wait.
  - `--apply` is bound to the dry run by a digest of the program ids and the kept copies, not by the
    row total alone, so a same-sized program cannot be removed by a wrong paste.
  - Hardened by a five-lens panel (database safety, correctness, privacy, security, and an
    independent read): no P0; every finding has a verdict in the plan's log.
