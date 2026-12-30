- **2026-12-30** — **BETA1-G2 S3: a deleted record can be put back for 30 days, by one rule.**
  The day of the delete is day 0, and days are counted in UTC: a restore works through day 30 and answers
  `expired` from day 31 ([plan](../plans/beta1-g2-s3a-delete-and-restore.md), R2). The rule is written once for
  the app and once in SQL, and one table of cases runs through both.
  No screen changes: every Undo and Restore all offered today is for today or yesterday, and nothing is
  erased yet. Roadmap: none moved.
