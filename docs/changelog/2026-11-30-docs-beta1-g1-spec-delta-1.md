# Beta 1 gate 1 spec — a dated Delta from an external adversarial review

[Spec → § Delta](../specs/beta-1-g1-first-invited-family.md). Docs only; nothing in the app changes.

- An external adversarial review of the signed-off spec (findings A–V, regression cases RG01–RG34),
  reconciled, then an external re-review of this Delta. Every finding has a disposition in the Delta's
  own log; criteria not named are unchanged, and each changed one is marked in place.
- A **workout occurrence** keeps one active destination however often it moves. Due is decided per
  workout at read time (`workoutDueOn`), so no move is cancelled eagerly and a past day never changes.
  Once a set is logged on a moved workout's new day, no later edit takes that day away from it.
- **Undo needs no table:** each schedule write stamps its client `change_id` on the rows it writes; the
  latest change id decides what Undo may reverse. This follows the Roadmap Thread's review of this PR.
- **A replay contract:** for each action, the stored fact its repeated answer rests on, with its
  stated limits. It is checked in chunk 0 and blocks the contract freeze.
- The spec now matches the accepted prototype where it was looser: copy precedence, the far-weight
  predicates, the weigh-in calendar's noon rules, which earlier weigh-in the 8% check measures from,
  weight labels, Undo's refusals and a post-save grace on ✓.
- Decisions (maintainer, 2026-11-30): G2 streaks count from the day G2 ships; and a weight is marked
  never-copy when the far-weight note fires on it and the value is kept. The mark is stored, and
  typing a new number into that field clears it.
- Recorded for later, with nothing built now: what a workout moved across G2's first day keeps for
  the streak rules, and how a later offline transport stores the number an athlete confirmed
  (ADR 0010 §5).
- Lanes get two gates: one to start building against fixtures, one per shape before a screen merges
  for real. A screen that is still pending is mounted only on the fixture preview route. Chunk 0
  becomes 0a–0f; chunk 1 holds eleven migrations, one letter each (thirteen if a non-overlap EXCLUDE
  passes its probe); G1a is about 43 to 59 PRs.
- After a narrow external re-review: an undone change keeps a 48-hour marker, so a late replay answers
  `undone` instead of re-applying it; Undo re-validates its whole inverse; and the new weekday key is
  spelled out on local columns.
