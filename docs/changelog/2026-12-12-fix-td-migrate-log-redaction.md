# A failed production migration prints its error code, never the row it failed on

- **Who it affects:** people running or reading the database migrations. Nothing changes in the app.
  - Before, a migration that failed on an existing row (a new `CHECK`, a unique index, a cast) left
    the error unhandled, and Node printed it whole into `migrate.yml`'s log, which is public:
    Postgres's message and `detail` hold the row's values (`Failing row contains (…)`,
    `Key (…)=(…) is duplicated.`). No run had failed yet, so no row reached the log.
  - Now `db:migrate` catches the failure, prints the SQLSTATE, the constraint and the table (the
    table only when it is one of the schema's), says that nothing was applied unless the `COMMIT`
    itself failed, points at the runbook, and exits 1.
- **Proofs:** `migrate-failure.test.ts` runs four failing migrations through drizzle's migrator on
  PGlite (a `CHECK`, a unique index, a cast, a `DO $$` pre-check that raises with the row's value);
  each error carries the value when printed whole, and the printed lines never do. A second test runs
  `migrate.ts` itself against a closed port and expects exit 1 and exactly the redacted lines.
- **Docs:** the runbook's "A pending migration wedges prod" step 1 now reads the SQLSTATE; the data
  inventory records that GitHub receives less.
- **Reuse:** the code and constraint come from `corrections/redact.ts`, which now exports the field
  reader its own `redactedFailure` uses.
