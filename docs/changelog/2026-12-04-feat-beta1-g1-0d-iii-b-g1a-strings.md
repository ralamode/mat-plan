# The G1a screens' new lines are written, and a child's weigh-in line is held to a plain difference

Beta 1 gate 1, chunk 0, PR 9b ([plan](../plans/beta1-g1-chunk-0-refresh-pr-9.md) → § Refresh · PR 9,
P34–P38). The lines are written, not yet shown: each lane's screen PR puts them on screen. The one
visible change is the no-household screen's last two lines.

- **Lane L:** `DAY_COPY` gains a set's copied-values words (L4), Remove set (L7), "+ Add an extra"
  (L11), the moved-workout lines with the reason only when given (P4), and Move back (P2). A new
  `WEIGH_IN_COPY` holds the change since the last weigh-in (L12 Simple) and the far-weight note (L13),
  without the prototype's percentage.
- **Lane P:** a new `MOVE_COPY` (Move day, Change days), which chunk 4a fills; the item picker's
  "N picked · View", which the existing picked summary now builds on.
- **Lane O:** a new `ONBOARDING_COPY` for the starter (O2), and `NO_HOUSEHOLD_COPY` moves into the
  same module. Its "wrong account" line no longer calls signing in again "the fix", and its last line
  points at the privacy notice's address instead of a reply to the invitation, which is not known to
  reach anyone. "Nothing is linked to this account." stays.
- **L17:** `CHILD_WEIGH_IN_EXCLUDED_WORDS` and its matcher `excludedWordsIn` in `packages/shared`; a
  test renders every weigh-in line for a child's profile with a loss and fails on any listed word, a
  rate, an amount left to lose or a percentage. `isChildProfile` waits for the first line that
  differs by profile kind (maintainer, 2026-12-04).
- The day page's and the builder's "Couldn't save. Try again." is one constant.
- Docs: the day-page, program-builder and write-path guides; the runbook's and lane O's plan's path
  for `NO_HOUSEHOLD_COPY`.
