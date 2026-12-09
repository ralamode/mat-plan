# A Beta 1 pull request names itself on the schedule chart it embeds

Docs only; the app does not change.

- **2026-12-09** — A pull request that embeds Beta 1's schedule chart now appends `(this PR #NNN)`
  to the label of the bar it advances, in its description's copy only, as well as marking that bar
  `active`. A Gantt chart has no `style` line, so the label is the only highlight a reader sees; the
  milestone doc's chart never carries a PR number. Stated once each in `AGENTS.md` ("Milestone PRs
  also embed a progress chart"), the pull request template's chart comment and the milestone doc's
  paragraph on embedding the chart.
