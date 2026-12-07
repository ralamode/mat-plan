# The routine editor: who may edit an athlete's routine, and what is not allowed

[Plan](../plans/td-routine-editor-authz.md). Nothing in the app behaves differently: the follow-up
adds two tests, corrects three code comments and records the decisions in the docs.

- **2026-12-06** — **A plan for the tech-debt row "Coach routine editor: no real authz, and two
  accepted write semantics", re-scoped by the maintainer:** any member of a household may edit any
  athlete's routine there, under the household rule "anyone in the household records and corrects".
  The plan checks what is not intended. A signed-in person outside the household is refused, and
  another household's athlete is refused, both since AUTH-1 1c-4. No child has a login (members are
  adults by who is admitted), and a child using an adult's signed-in phone is accepted. The two-tab
  overwrite and the default-freeze are recommended kept, with a concurrent-save requirement owed to
  `ACT-1` and an invite rule owed to G2 and `INVITE-1`.
- **Reshaped by the panel** (security, correctness and architecture lenses, plus a Codex read): the
  editor lists one item since FAM-1 12f PR 5, so a stale save can take practice off and hide that
  athlete's logged practice; one refusal has no test, and the follow-up adds it.
- **2026-12-07** — **The maintainer kept both write semantics, and the follow-up landed on the same
  PR.** The tech-debt entry is rewritten as "The routine editor: a second open editor overwrites a
  save" (the old anchor still resolves). The CRUD-1 spec's acts table gains "Edit an athlete's
  routine — any member". `ACT-1` and `INVITE-1` carry their owed lines in `docs/plan.md`. Two tests:
  the action refuses and refreshes nothing when the write matches no row, and the routine `UPDATE`'s
  WHERE is pinned exactly, so an alternation can no longer pass. Three stale comments are corrected
  (the editor is unlinked, the writer's placement is a bound until `ACT-1`, the authz gap is closed).
