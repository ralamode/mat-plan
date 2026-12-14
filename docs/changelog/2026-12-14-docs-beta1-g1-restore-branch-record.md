# A database copy cut before a migration is recorded on the migration's pull request

- **Who it affects:** the maintainer, when cutting the 7-day safety copy of production before a
  migration that rewrites rows.
  - Before, the migrations plan and the runbook said to record that copy in the deletion ledger.
    The ledger only holds entries that name one deletion target, and its reader refuses any entry
    without one, so following the step would have made the next household restore stop.
  - Now the copy is recorded as two comments on the migration's pull request, one when it is cut and
    one when it is deleted, with dates only and never its name, host or id, the same way a rehearsal
    copy is recorded. A copy cut before an erasure still goes in that erasure's ledger entry.
