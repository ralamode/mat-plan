# Lanes run one session per PR, and report status in files instead of messages

- **2026-12-03** — **DX-19: the session and messaging rules for parallel lanes are written down**
  ([parallel-work](../parallel-work.md) → "Once lanes run: sessions and messages"). Two weeks of
  transcripts put 61% of model usage in long-lived lane and orchestrator sessions carrying a median
  429k tokens per request, woken mostly by other sessions. A lane now stops at merge, never waits
  cold, appends status to its own file on the board, and messages only for blockers.
- AGENTS.md, `start-task` and `ship-pr` point at the rules, so a lane meets them at its start and at
  its merge.
- `review-pr` names the reviewed SHA in its report, lists a lens or external reviewer that did not
  finish as incomplete (no `## shipit` until it is re-run), re-reviews only the fix commits at medium
  effort, and spawns the owning lens for a high-stakes path even in a small diff.
