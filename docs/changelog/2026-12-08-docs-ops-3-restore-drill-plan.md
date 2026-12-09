# Restore one household from backup — the plan

Docs only; the app does not change.

- **2026-12-08** — **A plan for putting one family's data back after a mistaken deletion**
  ([plan](../plans/ops-3-restore-drill.md)), the step that gates inviting the first outside family.
  A guarded script copies one household from a Neon branch into production, checks the deletion
  ledger before it commits so nothing someone asked to have deleted comes back, and is rehearsed once
  in production, on a throwaway household that holds nobody's data, before the first invite. It reuses the erasure's table graph,
  target gates and production pin rather than defining its own.
- `docs/plan.md`, `docs/roadmap.md` and the Beta 1 milestone now link the plan instead of saying none
  exists.
