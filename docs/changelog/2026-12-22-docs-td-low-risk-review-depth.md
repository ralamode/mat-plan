- **2026-12-22** — **Low-risk pull requests get at most one review lens and no external read, and a
  session may ship more than one PR while its context lasts**
  ([AGENTS.md → Review by risk](../../AGENTS.md#review-by-risk)). Low-risk is defined by the risk
  table's own rows plus a list of what never counts; a change that matches both kinds is strict.
  Strict changes keep the review they had, and the UX pass before implementation still runs on every screen
  change. The session limit is now context (about 220k tokens), not one PR
  ([parallel-work](../parallel-work.md)).
