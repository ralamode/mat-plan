# Beta 1 gate 1, chunk 0 — the plan for moving a workout and the preview's fake actions (PR 8), refreshed before its code

[Plan → § Refresh · PR 8](../plans/beta1-g1-chunk-0-contract.md#refresh--pr-8-0d-ii--2026-12-04-before-its-code).
Docs only; nothing in the app changes.

- **2026-12-04** — **BETA1-G1 chunk 0, PR 8: how a move is decided, and how the preview's fake
  actions answer the new writes, are written down ahead of any code.**
- **One shared rule decides a move and whether Move back is offered,** so the preview's fakes and
  the real writer cannot disagree. Changing an athlete's training days gets one shared rule too.
- **PR 8 is two PRs:** the rules first, which need only the move shapes and the due rule, then the
  new actions with their fakes.
- **The fakes now decide from the athlete's schedule,** not from the one screen they show, so a set
  ticked in the preview counts when a move is refused.
- **Two questions were answered by the maintainer (2026-12-05):** a move to a day outside an
  athlete's time on a program is refused as "not scheduled", and an un-ticked set still counts as
  "logged today" when training days change.
- Four lenses panelled it; every finding is in the plan's log.
