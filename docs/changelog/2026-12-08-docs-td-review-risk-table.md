# Review by risk — one table decides which reviewers a change gets, and when a plan is owed

Docs and agent instructions only; the app does not change. **Draft until the maintainer approves the
table.**

- **2026-12-08** — **AGENTS.md → "Review by risk":** one table names the review lenses for each kind
  of change (schema, privacy and auth, the write path and contracts, anything a person sees, CI and
  hooks, other code, docs), at most three, and which rows also get an external read. Scope and reuse
  stop being standing lenses.
- **A plan is owed above one threshold:** a migration, auth, CI or hooks, a new subsystem, a new
  screen or flow, or more than about 200 changed lines across files. Below it, the PR description's
  new `## Review` section records the lenses and verdicts.
- **One review pass per finding set:** only a fix to a P0 or P1 is re-reviewed, by the lens that
  raised it, reading only the fix.
- `docs/plans/README.md`, the `plan-with-panel`, `review-pr` and `start-task` skills, three agent
  descriptions and the PR template now point to the table instead of keeping their own rules.
