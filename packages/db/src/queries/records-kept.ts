import { RECORDS_KEPT_DAYS } from '@mat-plan/shared/records-kept';
import { sql, type AnyColumn, type SQL } from 'drizzle-orm';

/**
 * **The SQL twin of `keptDaysOver`** (`@mat-plan/shared/records-kept`, which has the rule): whether the
 * 30 days of a delete stamped `deletedAt` are over, on the DATABASE's clock. NULL for a live row.
 *
 * `db:verify` runs the shared table of cases through this fragment (`scripts/verify/records-kept.ts`).
 *
 * - **Both `at time zone 'UTC'` are needed.** The first takes the clock's UTC day, the second turns that
 *   day's midnight back into an instant; without either, the session's own zone moves the end.
 * - **`clock_timestamp()`, never `now()`.** `now()` is the transaction's start, so a restore that
 *   waited on a lock past midnight would still judge by yesterday.
 * - **A scan passes `now`** (the purge's search, a list's page), a clock it has read already. The default
 *   is VOLATILE: judged row by row, and never an index condition. ⚠️ It is SQL, never a caller's `Date`: a request never chooses the clock.
 */
export function keptDaysOverSql(
  deletedAt: SQL | AnyColumn,
  now: SQL = sql`clock_timestamp()`,
): SQL<boolean | null> {
  return sql<
    boolean | null
  >`((${deletedAt}) < ((((${now}) at time zone 'UTC')::date - ${RECORDS_KEPT_DAYS}::int)::timestamp at time zone 'UTC'))`;
}
