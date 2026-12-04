# Beta 1 gate 1, chunk 0 — the plan for the G1a copy (PR 9), refreshed before its code

[Plan → § Refresh · PR 9](../plans/beta1-g1-chunk-0-contract.md#refresh--pr-9-0d-iii--2026-12-04-before-its-code).
Docs only; nothing in the app changes.

- **2026-12-04** — **BETA1-G1 chunk 0, PR 9: which words land before the screens, and how the copy
  guard works, are written down ahead of any code.**
- **PR 9 carries the wording the spec quotes and the weigh-in lines the child-wording rule (L17)
  covers.** Each lane's screen takes the rest of its wording from the accepted prototype. Where the
  two disagree the spec wins, and the prototype lines that are no longer true (Undo on a move, a
  required reason, "not by AI" on the starter) are named so no screen copies them.
- **The copy guard checks every screen file in the three lanes' lists, not only new ones,** including
  text inside a condition and labels passed to components. Eight strings in those files are written
  inline today, and PR 9 moves them into the copy maps first. The guard is the first step of the
  planned localisation row, `I18N-1`.
- **A weigh-in line on a child's profile is checked against one list of words,** stems included, and
  against any figure that is not the weight, its reference or their difference.
- **The refusal lines for moving a workout wait for its screen,** with their shape settled: each
  names its day and its way out, keyed by a list of the words a move can answer, which PR 8 adds to
  the contract.
- **Two questions go to the maintainer:** whether the child-profile selector waits until some
  wording differs by profile, and how "not linked yet" fits the existing rule against "yet" on the
  no-household screen.
- **Size:** about 135 source lines and 430 in the diff, with a two-PR cut named. Five lenses
  panelled it; every finding is in the plan's log.
