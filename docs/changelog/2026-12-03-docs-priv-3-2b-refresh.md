# The household erasure's plan is brought up to date with the one-shot erasure and Beta 1's runbooks

- `PRIV-3` PR 2b, the guarded `erase-household` correction, was planned on 2026-11-17, before the
  fresh start's one-shot erasure shipped and before the consent-withdrawal runbook existed. A dated
  refresh section in [the plan](../plans/priv-3-guarded-deletion.md) now governs 2b, panelled by
  three lenses (privacy, correctness, DB safety), with a second pass on the revised text.
- 2b takes the one-shot erasure's stricter database checks, its type-back row total and its
  in-entry redaction. A dry run may read the preview, so the consent-withdrawal walk can run there;
  `--apply` stays refused on the preview and on any local database, and refuses when the operator's
  checkout and the database disagree about which migrations have run.
- Before any sign-in account is deleted, a new read-only check confirms it holds no membership in
  another household. It refuses to answer against the wrong database or an empty one, and redacts
  its own errors. An account removed from the household before the request is never deleted by
  this procedure.
- An apply whose result was lost in transit counts as unknown, not as rolled back, until a dry run
  on the same database reconciles it. Nothing outside the database is touched before then.
- The runbook keeps its delete order and its pre-flight reference as prose; only the hand-typed
  delete SQL goes. Every step number the consent-withdrawal section cites survives.
- 2b now ships as two PRs: the entry (2b-i), then the account check and the runbook rewrite (2b-ii).
  Both land before Beta 1's migration (c).
- Plan only. No code, procedure or database changes until 2b-i is built.
