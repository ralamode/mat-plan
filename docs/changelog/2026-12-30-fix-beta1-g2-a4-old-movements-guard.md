- **2026-12-30** — **BETA1-G2 S1 A4, before its migration: the cleanup of old shared movements is not blocked
  only because kept copies of a day can exist** ([plan](../plans/beta1-g2-s1a-days-kept.md)). The operator's cleanup refuses any link into `movements` that
  would be cleared by a delete, since that would change a row with no word said. A kept copy of a day is about to add one such link.
  The cleanup now accepts that one link by name and still refuses if any kept row uses it, or if nobody counted them. Nothing changes until the table exists.
