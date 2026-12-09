# Review by risk — one table decides which reviewers a change gets, and when a plan is owed

Docs and agent instructions only; the app does not change. **Draft until the maintainer approves the
table.**

- **2026-12-08** — **AGENTS.md → "Review by risk":** one table names the review lenses for each kind
  of change (schema, auth, privacy paths, the write path and contracts, a new subsystem, CI and hooks,
  anything a person sees, other code, docs), at most three engineering lenses, and which rows also get
  an external read. The database, privacy, security and UX lenses are never dropped by the cap. Scope
  and reuse stop being standing lenses.
- **A plan is owed above one threshold:** a migration, auth, CI or hooks, a new subsystem, a new
  screen or flow, a contract or writer change across files, or more than about 200 changed lines
  across files; docs, copy, config one-liners and single-file mechanical changes stay exempt. Below it, the PR description's
  new `## Review` section records the lenses and verdicts.
- **One review pass per finding set:** only a fix to a P0 or P1 is re-reviewed, by the lens that
  raised it, reading only the fix.
- **A shipit no longer needs a second full pass:** only each P0 or P1 fix is re-checked.
- `docs/plans/README.md`, the Definition of Done, `docs/principles.md`, `docs/working-with-agents.md`,
  the `plan-with-panel`, `review-pr` and `start-task` skills, four agent descriptions and the PR
  template now point to the table instead of keeping their own rules.
