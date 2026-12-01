# Beta 1 — household setup becomes slice 2, ahead of the starter

[Milestone → The slices](../milestones/beta-1.md#the-slices) ·
[performance ledger](../performance-ledger.md). Docs only; nothing in the app changes.

- **Decided (maintainer, 2026-12-01): signing in with an invite has to create a household as early
  as it can.** The slicing's last slice, "Invite and setup", is split. **Household setup is slice
  2:** the `admissions` migration, the `setupHousehold` writer with the admission correction, and
  lane O's setup and not-linked-yet screens. **The starter is slice 5,** the last, and the only one
  that waits for The Daily Five to be confirmed. Days and moves become slice 3, extras and the
  weigh-in slice 4. A slice still closes only at its Gate B.
- **The migration queue's order is (a), (d), (b), (c), (e).** (d) is a new table that no other
  letter reads or alters, with no backfill and no deploy window, so it can take any slot after (a).
  The cost is stated: the days slice's migrations start one slot later.
- **The schedule chart** draws it: the setup writer waits for the thin slice and (d) only, and a
  milestone, "Signing in with an invite creates a household", marks slice 2 live. Its integration PR
  takes the next slot in the contract owner's queue, ahead of the days writer. The milestone proves
  the capability with a test admission; the first family's invite still waits for every launch gate. The two planning
  bars that are now on `main` are marked done. No G1b bar waits for a G2 bar or the reverse, O4's
  test still precedes (a), and lane O's runbook entries still precede (c).
- **The performance ledger** allows a measurement in the maintainer's own household as well as in a
  test household. Its privacy rule is about what is written down: timings, the device, the network
  and the method, never an id, a name or a URL that carries one.
