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
 *
 * Two more paths reach the log without passing that catch, and each prints a fixed line instead:
 * pg emits `'error'` on a checked-out client whose socket drops (`CONNECTION_DROPPED`; pg-pool listens
 * only on idle ones), and anything else uncaught (`UNEXPECTED_FAILURE`).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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
 * The error's constraint, if its name appears in one of the checked-in migration files under
 * `migrationsFolder`; otherwise `unknown`. The shape check (`redactedFields`) is not enough on its own:
 * a migration's `DO $$` block can set the field from a row (`RAISE … USING CONSTRAINT = v`), and a
 * lower-case value passes the shape. A name the repository's own SQL holds is public already.
 */
export function redactedConstraint(err: unknown, migrationsFolder: string): string {
  const { constraint } = redactedFields(err);
  if (constraint === 'unknown') return constraint;
  // The shape check allows only [a-z0-9_], so the name is safe inside a pattern.
  const named = new RegExp(`(^|[^a-z0-9_])${constraint}([^a-z0-9_]|$)`, 'm');
  try {
    for (const file of readdirSync(migrationsFolder)) {
      if (file.endsWith('.sql') && named.test(readFileSync(join(migrationsFolder, file), 'utf8')))
        return constraint;
    }
  } catch {
    // An unreadable folder proves nothing about the name.
  }
  return 'unknown';
}

/**
 * The lines `migrate.ts` prints for a failure, and nothing else from the error. drizzle's `migrate()`
 * runs every pending file in one transaction (AGENTS.md → Database), so a failure applied none of
 * them, unless it was the `COMMIT` itself that failed (a dropped connection), whose outcome the
 * runbook's last step checks.
 */
export function migrateFailureLines(err: unknown, migrationsFolder: string): string[] {
  const { code } = redactedFields(err);
  const constraint = redactedConstraint(err, migrationsFolder);
  return [
    `✗ db:migrate failed: SQLSTATE ${code}, constraint ${constraint}, table ${redactedTable(err)}`,
    '  The pending migrations run in one transaction, so none was applied, unless the COMMIT itself failed.',
    "  Postgres's message and detail are not printed: they can hold a row's values, and this log is public.",
    `  Next: ${MIGRATE_FAILURE_RUNBOOK}.`,
  ];
}

/** What a dropped connection prints: fixed text, because the driver's error is never printed. */
export const CONNECTION_DROPPED = '  a database connection dropped; the outcome line decides';

/** What anything else that escapes prints, before the run exits 1. */
export const UNEXPECTED_FAILURE =
  "✗ db:migrate failed: an unexpected error (not printed: it can hold a row's values, and this log is public)";
