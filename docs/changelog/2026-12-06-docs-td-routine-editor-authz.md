# The routine editor: who may edit an athlete's routine, and what is not allowed

[Plan](../plans/td-routine-editor-authz.md). Nothing in the app changes in this PR yet; the follow-up
rides on it once the maintainer answers the plan's open questions.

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
