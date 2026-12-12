# A failed production migration prints its error code, never the row it failed on

- **Who it affects:** people running or reading the database migrations. Nothing changes in the app.
  - Before, a migration that failed on an existing row (a backfill a new `CHECK` refuses, a unique
    index, a cast) left the error unhandled, and Node printed it whole into the log of `migrate.yml`
    (and `migrate-preview.yml`), which is public. Postgres's message and `detail` hold the row's
    values (`Failing row contains (…)`, `Key (…)=(…) is duplicated.`). One production run has ever
    failed, the workflow's first (2026-07-20); its log has expired.
  - Now `db:migrate` catches the failure and prints the SQLSTATE, plus the constraint and table only
    when the schema or a checked-in migration names them. It says that nothing was applied unless the
    `COMMIT` itself failed, points at the runbook, and exits 1. A connection that drops on the client
    the migration holds prints a fixed line instead of the driver's error, and anything else that
    escapes prints one fixed line and exits 1. Closing the pool is bounded (3 s), because a failed
    `BEGIN` leaves a client the pool would wait for forever.
- **Proofs:** `migrate-failure.test.ts` runs five failing migrations through drizzle's migrator on
  PGlite: a refused backfill, a unique index, a cast, a `DO $$` pre-check that raises with the row's
  value, and one that sets the constraint field from a row. Each asserts that Postgres put the value
  in the field it names, and that the printed lines never hold it. A two-file pending set proves the
  first file is rolled back with the second. Three runs of `migrate.ts` itself expect exit 1 and
  exactly the redacted lines: a refused connection, and a fake server that drops the connection at
  `BEGIN` and inside the transaction.
- **Docs:** the runbook's "A pending migration wedges prod" step 1 reads the SQLSTATE as a clue, with
  a branch for any other code; the data inventory records that GitHub receives less.
- **Reuse:** the code and constraint come from `corrections/redact.ts`, which now exports the field
  reader its own `redactedFailure` uses (its output is unchanged).
