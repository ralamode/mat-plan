/**
 * What `db:migrate` prints when a migration fails: the SQLSTATE, the constraint and the table, never
 * a value.
 *
 * `migrate.yml` runs this script on every push to `main`, and its log is world-readable (a public
 * repo's Actions logs are). A Postgres error raised while a migration runs against existing rows
 * carries those rows' values in more than one place:
 *
 * - `detail`: `Failing row contains (…)` for a `CHECK` or `NOT NULL` refusal, `Key (email)=(…) is
 *   duplicated.` for a unique index;
 * - the message itself: `invalid input syntax for type integer: "…"` for a cast in `USING`;
 * - `where`: the PL/pgSQL context of a migration's `DO $$` pre-check, with its variables;
 * - drizzle's `DrizzleQueryError`, whose message repeats the statement and whose `cause` is the
 *   driver's error with every field above.
 *
 * Left unhandled, the rejection reaches Node, which prints the message, the stack and the `cause` with
 * every field. So `migrate.ts` catches, prints only `migrateFailureLines`, and exits non-zero.
 */
import { getTableName, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';

import * as schema from '../src/schema';

import { driverErrorOf, redactedFields } from './corrections/redact';

/** Where an operator goes next: the section that reads a failed migrate run. */
export const MIGRATE_FAILURE_RUNBOOK =
  'docs/runbooks.md -> "A pending migration wedges prod and the seed with it"';

/**
 * This schema's table names. The table is printed only when it is one of them, so a driver that put
 * something else in the field cannot get it into the log: a list, not a shape, because a table name
 * and a lower-case value can look alike.
 */
const SCHEMA_TABLES: ReadonlySet<string> = new Set(
  Object.values(schema).flatMap((value) => (is(value, PgTable) ? [getTableName(value)] : [])),
);

/** The error's `table`, if it names one of this schema's tables; otherwise `unknown`. */
export function redactedTable(err: unknown): string {
  const table = (driverErrorOf(err) as Record<string, unknown> | null | undefined)?.table;
  return typeof table === 'string' && SCHEMA_TABLES.has(table) ? table : 'unknown';
}

/**
 * The lines `migrate.ts` prints for a failure, and nothing else from the error. drizzle's `migrate()`
 * runs every pending file in one transaction (AGENTS.md → Database), so a failure applied none of
 * them, unless it was the `COMMIT` itself that failed (a dropped connection), whose outcome the
 * runbook's last step checks.
 */
export function migrateFailureLines(err: unknown): string[] {
  const { code, constraint } = redactedFields(err);
  return [
    `✗ db:migrate failed: SQLSTATE ${code}, constraint ${constraint}, table ${redactedTable(err)}`,
    '  The pending migrations run in one transaction, so none was applied, unless the COMMIT itself failed.',
    "  Postgres's message and detail are not printed: they can hold a row's values, and this log is public.",
    `  Next: ${MIGRATE_FAILURE_RUNBOOK}.`,
  ];
}
