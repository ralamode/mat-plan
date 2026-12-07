# The routine editor: who may edit a child's routine, and what is not allowed

[Plan](../plans/td-routine-editor-authz.md). Docs only; nothing in the app changes.

- **2026-12-06** — **A plan for the tech-debt row "Coach routine editor: no real authz, and two
  accepted write semantics", re-scoped by the maintainer:** any adult member of a household may edit
  any child's routine in that household, by design. The plan checks what is not intended: a
  signed-in non-member (already refused), a child (no child login exists; a check on age would break
  `ID-1` keep-open item 5), another household's athlete (refused at three layers since AUTH-1 1c-4),
  and the two-tab overwrite and default-freeze (recommended: kept and documented, with a stale-save
  refusal owed to `ACT-1`).
