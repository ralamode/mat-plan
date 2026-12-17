# The admit correction's dry run reads the same database its --apply writes

- `--apply` reads `DATABASE_URL_UNPOOLED` and nothing else, but the runner connects through
  `DATABASE_URL` when that is unset, so a dry run run without the direct string could read a leftover
  database. For the weekly purge that meant a due set and an as-of instant from one database, copied
  into `PURGE_AS_OF` for an `--apply` that then deleted another's, never listed.
- Every run of the correction (admit, `--remove`, `--purge`, dry run included) now refuses before
  any read when `DATABASE_URL_UNPOOLED` is unset, as the erasure entries already do. The runner and
  every other correction are unchanged.
- Proved in `admit.test.ts` (each mode, unset and empty) and in `db:verify` (a dry run that reads
  nothing and prints nothing), with mutation 680 turning the proof red; mutation 950 is re-cut onto
  the new lines. The runbook's "Admit a family" prerequisites say a dry run needs the direct string.
