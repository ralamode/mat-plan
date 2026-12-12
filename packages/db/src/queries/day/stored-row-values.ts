import {
  type HeldRow,
  READ_VALUE_ORIGIN,
  type RowValues,
  type ValueOrigins,
} from '@mat-plan/shared';

import type { Executor } from '../../writers/executor';
import { type LiveSetOriginColumns, readLiveSets } from '../live-sets';

/**
 * **A set's stored origin columns as `ValueOrigins`** (Beta 1 G1, spec K4; chunk 2 plan D7): the one
 * place a NULL column becomes "absent", which `originOf` reads as `unknown`. A number with no stored
 * origin has no entry; a set with none at all has no block (a row logged before 2a, or a Check), so
 * a pre-G1 row reads as it always did.
 *
 * `noCopy` only as `true` (`valueOriginsSchema`). A quantity marked but with no origin reads
 * `unknown`, which nothing stores: the writer maps it back to NULL (`session-rows.ts`).
 */
export function storedOrigins(columns: LiveSetOriginColumns): ValueOrigins | undefined {
  const origins: ValueOrigins = { quantities: [] };
  if (columns.repsOrigin !== null) {
    origins.reps = {
      origin: columns.repsOrigin,
      ...(columns.repsOriginSet !== null ? { set: columns.repsOriginSet } : {}),
    };
  }
  for (const q of columns.quantities) {
    if (q.valueOrigin === null && q.noCopy !== true) continue;
    origins.quantities.push({
      slot: q.slot,
      origin: q.valueOrigin ?? READ_VALUE_ORIGIN.unknown,
      ...(q.originSet !== null ? { set: q.originSet } : {}),
      ...(q.noCopy === true ? { noCopy: true as const } : {}),
    });
  }
  return origins.reps || origins.quantities.length > 0 ? origins : undefined;
}

/**
 * **What logged (or held) program rows store, with their origins**, keyed by internal entry id: the
 * numbers as `readRowValues` reads them, and `storedOrigins` beside them when any is stored. A ✓'s
 * revive reads its held row through it (chunk 2a), and Change the row as logged.
 *
 * The same one-live-set rule as `readRowValues`, which it backs. Takes owned internal ids only.
 */
export async function readStoredRows(
  exec: Executor,
  entryIds: readonly number[],
): Promise<Map<number, HeldRow>> {
  const rows = new Map<number, HeldRow>();
  for (const set of await readLiveSets(exec, entryIds)) {
    if (rows.has(set.entryId)) {
      throw new Error(`program row entry ${set.entryId} has more than one live set`);
    }
    const origins = storedOrigins(set.originColumns);
    rows.set(set.entryId, {
      values: {
        ...(set.reps !== null ? { reps: set.reps } : {}),
        quantities: set.quantities.map(({ slot, unit, value }) => ({ slot, unit, value })),
      },
      ...(origins ? { origins } : {}),
    });
  }
  return rows;
}

/**
 * **What logged program rows store, as `RowValues`**, keyed by internal entry id: the row writer's
 * answer to a replay and a re-tick (`writers/day/log-row.ts`), and 12a's `logged.values`.
 *
 * It reads through `readLiveSets` (`queries/live-sets.ts`), the one read of the live sets and their
 * live quantities that the day page's DAL read shares, so the load-bearing parent filter lives in
 * one place (mutation 172 drops it there).
 *
 * 🔴 **A program row has exactly one live set** (FAM-1 D3: one entry per ✓). An entry with two is a
 * broken row, and this throws rather than pick one. An entry with none is absent from the map.
 *
 * Takes internal ids the caller has already proved owned; it adds no ownership of its own.
 */
export async function readRowValues(
  exec: Executor,
  entryIds: readonly number[],
): Promise<Map<number, RowValues>> {
  const values = new Map<number, RowValues>();
  for (const [entryId, row] of await readStoredRows(exec, entryIds))
    values.set(entryId, row.values);
  return values;
}
