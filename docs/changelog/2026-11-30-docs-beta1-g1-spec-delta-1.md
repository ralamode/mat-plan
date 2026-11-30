# Beta 1 gate 1 spec — a dated Delta from an external adversarial review

[Spec → § Delta](../specs/beta-1-g1-first-invited-family.md). Docs only; nothing in the app changes.

- An external adversarial review of the signed-off spec (findings A–V, regression cases R01–R18),
  reconciled. Every finding has a disposition in the Delta's own log; criteria not named are unchanged,
  and each changed one is marked in place.
- A **workout occurrence** keeps one active destination however often it moves. Due is decided per
  workout at read time (`workoutDueOn`), so no move is cancelled eagerly and a past day never changes.
- **Undo needs no table:** each schedule write stamps its client `change_id` on the rows it writes; the
  latest change id decides what Undo may reverse. This follows the Roadmap Thread's review of this PR.
- The spec now matches the accepted prototype where it was looser: copy precedence, the far-weight
  predicates, the weigh-in calendar's noon rules, weight labels, Undo's refusals and a post-save grace
  on ✓.
- Decisions (maintainer, 2026-11-30): G2 streaks count from the day G2 ships, and a far weight is never
  copied to later sets.
- Lanes get two gates: one to start building against fixtures, one per shape before a screen merges
  for real. Chunk 0 becomes 0a–0f; chunk 1 holds eleven migrations (thirteen if a non-overlap EXCLUDE passes its probe); G1a is about 43 to 59 PRs.
