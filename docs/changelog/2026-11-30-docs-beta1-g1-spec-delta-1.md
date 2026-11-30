# Beta 1 gate 1 spec — a dated Delta from an external adversarial review

[Spec → § Delta](../specs/beta-1-g1-first-invited-family.md). Docs only; nothing in the app changes.

- An external adversarial review of the signed-off spec (findings A–V, regression cases R01–R18),
  reconciled. Every finding has a disposition in the Delta's own log; criteria not named are unchanged,
  and each changed one is marked in place.
- New shapes: a **workout occurrence** (one active destination per missed workout, however often it
  moves; the move cap counts active destinations) and a **schedule change** record that Undo needs
  across reloads and devices, which is not the G2 audit table.
- The spec now matches the accepted prototype where it was looser: copy precedence, the far-weight
  predicates, the weigh-in calendar's noon rules, weight labels, Undo's refusals and a post-save grace
  on ✓.
- Decisions (maintainer, 2026-11-30): G2 streaks count from the day G2 ships, and a far weight is never
  copied to later sets.
- Lanes get two gates: one to start building against fixtures, one per shape before a screen merges
  for real. Chunk 0 becomes 0a–0f; chunk 1 holds eleven migrations; G1a is about 39 to 53 PRs.
