import { and, count, isNull, lt, sql, type SQL } from 'drizzle-orm';

import { schema } from '../../client';
import type { Executor } from '../../writers/executor';

/**
 * **Which admissions the weekly purge deletes: the one predicate** (spec K13; Beta 1 G1 chunk 2w
 * plan D7, "Retention, removal and the purge"; `docs/plans/purge-1-scheduled-purge.md`, "What this
 * asks of the admit correction", ask 1).
 *
 * An admission is **due** once it is unused and its expiry is more than
 * {@link ADMISSION_PURGE_AFTER_DAYS} days past. A used admission holds no email (K13,
 * `admissions_used_cleared_check`) and goes with its household (`HOUSEHOLD_GRAPH`), so it is never
 * due. An unused **join** admission is due the same way: it expires like a create one, and RG48
 * keeps it from being used meanwhile (recorded for `INVITE-1`).
 *
 * 🔴 **Written once, here.** The admit correction's `--purge` (`scripts/corrections/admit.ts`)
 * deletes by {@link isPurgeDue}, and PURGE-1's scheduled check counts by the same fragment through
 * {@link countDue} and {@link countOverdue}, so what is counted and what is deleted cannot drift.
 *
 * **No Clerk import, and numbers only**: this module reads `expires_at`, `used_at` and nothing else
 * that names a person, so the app's DAL may import the counts (PURGE-1 PR 1).
 */

/** K13: an unused admission is deleted this many days after it expires. */
export const ADMISSION_PURGE_AFTER_DAYS = 30;

/**
 * The instant the predicate compares against: the database's clock (`now()`, the transaction's
 * start) by default, or a caller's `now`, bound as a parameter.
 */
function asOfSql(now?: Date): SQL {
  return now === undefined ? sql`now()` : sql`${now.toISOString()}::timestamptz`;
}

/**
 * **THE purge predicate:** unused, and expired more than {@link ADMISSION_PURGE_AFTER_DAYS} days
 * (plus `extraDays`) before `now`. A `WHERE` fragment over `admissions`.
 */
export function isPurgeDue(opts: { now?: Date; extraDays?: number } = {}): SQL {
  const days = ADMISSION_PURGE_AFTER_DAYS + (opts.extraDays ?? 0);
  if (!Number.isInteger(days) || days < ADMISSION_PURGE_AFTER_DAYS) {
    throw new RangeError('extraDays must be a whole number of days, zero or more');
  }
  return and(
    isNull(schema.admissions.usedAt),
    lt(schema.admissions.expiresAt, sql`${asOfSql(opts.now)} - make_interval(days => ${days})`),
  )!;
}

/** How many admissions the purge would delete now (PURGE-1's "due"). A number, never a row. */
export async function countDue(exec: Executor, opts: { now?: Date } = {}): Promise<number> {
  const [row] = await exec
    .select({ n: count() })
    .from(schema.admissions)
    .where(isPurgeDue({ now: opts.now }));
  return Number(row?.n ?? 0);
}

/**
 * How many have been due for more than `graceDays` (PURGE-1's "overdue": the weekly run was
 * missed). A number, never a row.
 */
export async function countOverdue(
  exec: Executor,
  opts: { now?: Date; graceDays: number },
): Promise<number> {
  const [row] = await exec
    .select({ n: count() })
    .from(schema.admissions)
    .where(isPurgeDue({ now: opts.now, extraDays: opts.graceDays }));
  return Number(row?.n ?? 0);
}
