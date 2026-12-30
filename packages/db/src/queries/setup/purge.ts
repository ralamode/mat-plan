import { and, count, isNotNull, isNull, lt, or, sql, type SQL } from 'drizzle-orm';

import { schema } from '../../client';
import type { Executor } from '../../writers/executor';

/**
 * **Which admissions the weekly purge deletes: the one predicate** (spec K13; Beta 1 G1 chunk 2w
 * plan D7, "Retention, removal and the purge"; `docs/plans/purge-1-scheduled-purge.md`, "What this
 * asks of the admit correction", ask 1).
 *
 * An admission is **due** once it is unused and its expiry is more than
 * {@link ADMISSION_PURGE_AFTER_DAYS} days past, or {@link JOIN_PURGE_AFTER_DAYS} for a **join**
 * admission, an invite (`docs/plans/beta1-join.md` J4). A used admission holds no email (K13,
 * `admissions_used_cleared_check`) and goes with its household (`HOUSEHOLD_GRAPH`), so it is never
 * due.
 *
 * 🔴 **Written once, here.** The admit correction's `--purge` (`scripts/corrections/admit.ts`)
 * deletes by {@link isPurgeDue}, and PURGE-1's scheduled check counts by the same fragment through
 * {@link countDue} and {@link countOverdue}, so what is counted and what is deleted cannot drift.
 *
 * **No Clerk import, and numbers only**: this module reads `expires_at`, `used_at` and nothing else
 * that names a person, so the app's DAL may import the counts (PURGE-1 PR 1).
 */

/** K13: an unused create admission is deleted this many days after it expires. */
export const ADMISSION_PURGE_AFTER_DAYS = 30;

/**
 * An unused invite is deleted this many days after it expires. Shorter than a create's 30, which let
 * the operator recover an admission: an invite only has to last long enough for its admin to see that
 * it ended (J4).
 */
export const JOIN_PURGE_AFTER_DAYS = 7;

/**
 * The instant the predicate compares against: the database's clock (`now()`, the transaction's
 * start) by default, or a caller's `now`, bound as a parameter.
 */
function asOfSql(now?: Date): SQL {
  return now === undefined ? sql`now()` : sql`${now.toISOString()}::timestamptz`;
}

/** An unused row with no household: the operator's own admission, never an invite. */
export function isCreateAdmission(): SQL {
  return isNull(schema.admissions.householdId);
}

/**
 * **THE purge predicate:** unused, and expired more than its kind's number of days (plus
 * `extraDays`) before `now`: {@link ADMISSION_PURGE_AFTER_DAYS} for a create,
 * {@link JOIN_PURGE_AFTER_DAYS} for a join. A `WHERE` fragment over `admissions`.
 */
export function isPurgeDue(opts: { now?: Date; extraDays?: number } = {}): SQL {
  const extraDays = opts.extraDays ?? 0;
  if (!Number.isInteger(extraDays) || extraDays < 0) {
    throw new RangeError('extraDays must be a whole number of days, zero or more');
  }
  const expiredMoreThan = (days: number) =>
    lt(
      schema.admissions.expiresAt,
      sql`${asOfSql(opts.now)} - make_interval(days => ${days + extraDays})`,
    );
  return and(
    isNull(schema.admissions.usedAt),
    or(
      and(isCreateAdmission(), expiredMoreThan(ADMISSION_PURGE_AFTER_DAYS)),
      and(isNotNull(schema.admissions.householdId), expiredMoreThan(JOIN_PURGE_AFTER_DAYS)),
    ),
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

/** How many of {@link countDue}'s are invites. A number, never a row. */
export async function countDueInvites(exec: Executor, opts: { now?: Date } = {}): Promise<number> {
  const [row] = await exec
    .select({ n: count() })
    .from(schema.admissions)
    .where(and(isPurgeDue({ now: opts.now }), isNotNull(schema.admissions.householdId)));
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
