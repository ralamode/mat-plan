# A database copy cut before a migration is recorded on the migration's pull request

- **Who it affects:** the maintainer, when cutting the 7-day safety copy of production before a
  migration, or a data fix or seed change that rewrites rows.
  - Before, the migrations plan and the runbook said to record that copy in the deletion ledger.
    The ledger only holds entries that name one deletion target, and its reader refuses any entry
    without one, so following the step would have made the next household restore stop.
  - Now the copy is recorded as two comments on the pull request that ships the change: one when it
    is cut, with the date it must be deleted by, and one when it is deleted. Dates only, never its
    name, host or id. It is kept at most 7 days from the cut, and the next migration does not merge
    while an earlier copy is past its date with no deleted comment. A copy cut before an erasure
    still goes in that erasure's ledger entry.
