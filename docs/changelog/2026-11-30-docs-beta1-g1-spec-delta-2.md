# Beta 1 gate 1 spec — a second Delta: a smaller first gate, and the roadmap checked against it

[Spec → § Delta 2](../specs/beta-1-g1-first-invited-family.md). Docs only; nothing in the app changes.

- Before the contract freezes, the spec was checked against the product vision and every later roadmap
  row that reads its data (`MOT-1`, `ID-1`, `API-1`, `TIMER-1`, `IMPORT-1`, `MCP-1`, `DASH-1`). Nothing
  blocked the freeze; the first gate had grown past what its decisions needed.
- Decisions (maintainer, 2026-11-30):
  - **Schedule changes have no Undo at G1.** The way back from a move is **Move back** (a plain move to
    where it came from, or a move home, which may return a missed workout to its past day inside the
    missed-workout window); the way back from Change days is Change days again. Put on and Take off
    keep the same-day inverses they already have.
  - **Move reasons are optional** until streaks read them.
  - **The starter says "Drafted with AI help; every rep checked by a person"**, true once the
    maintainer confirms it, and its first run says no set goes to failure.
  - **Gate 2 can start once gate 1a has passed** with the invited family; the weight work no longer
    holds it.
  - **A child's weigh-ins carry no cut wording, goal or descent rate**, keyed on the profile's kind;
    no age is asked.
- Contract hardening for later readers: an origin a reader doesn't know reads as `unknown`; the
  settle rule commits only its invariant and leaves the mechanism to `MOT-1`; two offline rules join
  0b's ADR 0010 Delta; a per-value load `basis` is decided before chunk 7b.
- A move home now marks its rows `cleared_*` and a replayed move answers `moved_home`. Ten regression
  ids that only Undo used are retired, keeping their numbers; RG44 covers a missed workout's Move back.
- Gate 1a is about 39 to 54 PRs (was 42 to 58); gate 1 about 54 to 75.
