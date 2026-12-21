# The admit correction's dry run refuses without DATABASE_URL_UNPOOLED instead of reading DATABASE_URL

- `--apply` reads `DATABASE_URL_UNPOOLED` and nothing else, but the runner connects through
  `DATABASE_URL` when that is unset, so a dry run run without the direct string could read a leftover
  database. For the weekly purge that meant a due set and an as-of instant from one database, copied
  into `PURGE_AS_OF` for an `--apply` that then deleted another's, never listed.
- Every run of the correction (admit, `--remove`, `--purge`, dry run included) now refuses before
  any read when `DATABASE_URL_UNPOOLED` is unset, as the erasure entries already do. The runner and
  every other correction are unchanged.
- Not covered: a direct string that differs between the dry run and `--apply`, or a URL that names
  no database. The two runs can still reach different databases that way; both are Tech-Debt rows.
- Proved in `admit.test.ts` (each mode, with the target unset or empty, and `--apply`'s order) and
  in `db:verify` (a dry run that reads nothing and whose correction prints nothing), with mutation 680
  turning the proof red; mutation 950 is re-cut onto the new lines. The runbook's "Admit a family"
  prerequisites say a dry run needs the direct string.
