import 'server-only';

import {
  addExtra,
  amendRow,
  logRow,
  removeExtra,
  resolveDayPlan,
  restoreExtra,
  retickRow,
  untickRow,
} from '@mat-plan/db';
import {
  ACTIVITY_TYPE_KEYS,
  ROW_REFUSAL,
  isoDaySchema,
  uuidSchema,
  type AddExtra,
  type DayPlan,
  type ExtraResult,
  type RemoveExtra,
  type RestoreExtra,
  type RowAmend,
  type RowResult,
  type RowRetick,
  type RowUntick,
  type RowWrite,
} from '@mat-plan/shared';

import { getActivityTypeIdByKey } from '../catalog';
import { CATALOG_LIBRARY } from '../catalog-library';
import { db } from '../db';
import { getHouseholdScope } from '../household';
import { listProfiles } from '../profiles';
import { quietDbErrors } from '../quiet-db-errors';
import { reportRowMiss } from './report-miss';
import { rowScope } from './row-scope';

/**
 * The day page's data access (FAM-1 steps 12b and 12d; [guide](../../../../../docs/features/day-page.md)):
 * the athlete's `DayPlan`, the four row writes the day screen makes, and the three extras writes (Beta 1
 * G1 chunk 2w 2w8; the day screen is not passed them yet).
 *
 * - 🔴 **`today` is an argument, never read here.** The action (or, at 12c, the page) reads the
 *   time zone and passes its active-zone day. Nothing at or below this file reads a cookie or a
 *   clock, so a test passes fixed days.
 * - **The scope is resolved here, once per call**, from `getHouseholdScope()`. None means
 *   `not_found` (a write) or `null` (the read), and lane E's writer or resolver is never called.
 * - 🔴 **A row write resolves the household once** (PERF-3 2a): `rowScope` reads the scope and
 *   the athlete the input names in it, and the scope goes on to the writer and `reportRowMiss`.
 *   The action no longer pre-reads the athlete, so an athlete outside the household is refused
 *   HERE, as `not_found`, reported once (`resolve_profile`), with no writer call. Nothing above
 *   `lib/dal` holds the scope (`write-path.md` invariant 2).
 * - **Lane E's writers and resolver are the authority** on every id the input carries: the window,
 *   an archived athlete, the schedule and the slot are all theirs (`packages/db/src/writers/day/`,
 *   `queries/day/`). A writer's answer is passed through as it is.
 * - **A thrown database error carries no data out** (`quietDbErrors`): a logged number or a
 *   prescription's notes never reach the runtime log.
 */

const NOT_FOUND = { ok: false, reason: ROW_REFUSAL.not_found } as const;

/**
 * The athlete's day, with `athletes` added: the household's live athletes, not archived, for the
 * switcher. `writable`, `future` and `canGoForward` are the resolver's (contract change C17).
 * `null` when the athlete is not in the caller's household, or the id is not a uuid or a day is
 * not a day (no query).
 */
export async function getDayPlan(args: {
  profilePublicId: string;
  day: string;
  today: string;
}): Promise<DayPlan | null> {
  if (!uuidSchema.safeParse(args.profilePublicId).success) return null;
  if (!isoDaySchema.safeParse(args.day).success || !isoDaySchema.safeParse(args.today).success)
    return null;
  const scope = await getHouseholdScope();
  if (!scope) return null;
  // The day and the athlete list read together (PERF-3 PR 4): the list needs only the scope. Both are
  // awaited by the one `Promise.all`, so neither is left to reject unobserved. For an athlete the
  // resolver does not find, the list is read and discarded (the household's own live athletes, which
  // this caller may already see on the picker), and the answer is still `null`.
  const [plan, athletes] = await Promise.all([
    // C32: the library a day item's coach label is read from, by slug: the library in effect, the
    // one the picker and `newItem` read (`catalog-library.ts`), so the three cannot disagree after K29.
    resolveDayPlan(db, { scope, ...args, catalog: CATALOG_LIBRARY }),
    listProfiles(),
  ]);
  if (!plan) return null;
  return {
    ...plan,
    athletes: athletes.map((a) => ({ profilePublicId: a.id, name: a.name })),
  };
}

/**
 * ✓ on a row. `write` is the parsed `RowWrite`; `today` is the athlete's, from the action.
 *
 * The scope and the activity type are read together (PERF-3 2b): neither depends on the other, so a
 * ✓ waits for the longer of the two, not their sum. The activity type is a reference read shared by
 * every household (`catalog.ts`), so reading it for an athlete `rowScope` then refuses reveals
 * nothing, and the refusal is the same `not_found`. Nothing inside the writer's transaction moves.
 */
export async function logDayRow(write: RowWrite, today: string): Promise<RowResult> {
  const [scope, activityTypeId] = await Promise.all([
    rowScope(write.profilePublicId),
    getActivityTypeIdByKey(ACTIVITY_TYPE_KEYS.workout_item),
  ]);
  if (!scope) return NOT_FOUND;
  const result = await quietDbErrors('logRow', () =>
    logRow(db, { scope, today, activityTypeId, write }),
  );
  // A miss reports which of the ✓'s ids is not the household's (`report-miss.ts`), on that path only.
  if (!result.ok && result.reason === ROW_REFUSAL.not_found) await reportRowMiss(scope, write);
  return result;
}

/**
 * Un-tick a row. It carries only an entry id past the athlete, and an entry is not a kind
 * `reportScopeMiss` reports, so a writer's `not_found` here is answered and not reported (plan row
 * 12b). An athlete outside the household is reported by `rowScope`, before the writer.
 */
export async function untickDayRow(input: RowUntick, today: string): Promise<RowResult> {
  const scope = await rowScope(input.profilePublicId);
  if (!scope) return NOT_FOUND;
  return quietDbErrors('untickRow', () => untickRow(db, { scope, today, input }));
}

/**
 * Change a logged row's numbers (FAM-1 12d; lane E's writer, 11c-i). Like un-tick it carries only an
 * entry id past the athlete, so a writer's `not_found` is answered and not reported. The writer
 * checks the entry in the scope, its day against `today`'s window, and the numbers in the unit the
 * row was logged in (C28).
 */
export async function amendDayRow(input: RowAmend, today: string): Promise<RowResult> {
  const scope = await rowScope(input.profilePublicId);
  if (!scope) return NOT_FOUND;
  return quietDbErrors('amendRow', () => amendRow(db, { scope, today, input }));
}

/**
 * Re-tick a row un-ticked in this page visit. A writer's `not_found` is answered and not reported,
 * as un-tick's is.
 */
export async function retickDayRow(input: RowRetick, today: string): Promise<RowResult> {
  const scope = await rowScope(input.profilePublicId);
  if (!scope) return NOT_FOUND;
  return quietDbErrors('retickRow', () => retickRow(db, { scope, today, input }));
}

/**
 * **Log an extra** (Beta 1 K9; chunk 2w 2w8): one item today, outside any program. The scope and the
 * activity type are read together, as a ✓'s are. The writer checks the item, the amount and the day;
 * its `not_found` is answered and not reported: `reportRowMiss` reads a program row's ids, and an
 * extra has none.
 */
export async function addDayExtra(input: AddExtra, today: string): Promise<ExtraResult> {
  const [scope, activityTypeId] = await Promise.all([
    rowScope(input.profilePublicId),
    getActivityTypeIdByKey(ACTIVITY_TYPE_KEYS.workout_item),
  ]);
  if (!scope) return NOT_FOUND;
  return quietDbErrors('addExtra', () => addExtra(db, { scope, today, activityTypeId, input }));
}

/** Remove an extra. A writer's `not_found` is answered and not reported, as un-tick's is. */
export async function removeDayExtra(input: RemoveExtra, today: string): Promise<ExtraResult> {
  const scope = await rowScope(input.profilePublicId);
  if (!scope) return NOT_FOUND;
  return quietDbErrors('removeExtra', () => removeExtra(db, { scope, today, input }));
}

/** Undo a Remove. A writer's `not_found` is answered and not reported, as un-tick's is. */
export async function restoreDayExtra(input: RestoreExtra, today: string): Promise<ExtraResult> {
  const scope = await rowScope(input.profilePublicId);
  if (!scope) return NOT_FOUND;
  return quietDbErrors('restoreExtra', () => restoreExtra(db, { scope, today, input }));
}
