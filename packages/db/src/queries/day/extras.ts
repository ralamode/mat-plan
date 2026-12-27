import {
  MAX_REPS_PER_SET,
  MAX_STORABLE_QUANTITY,
  type QuantitySlot,
  TRACKING_TYPE,
  TRACKING_TYPE_FIELDS,
  type TrackingType,
  type Unit,
} from '@mat-plan/shared';
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';

import { schema } from '../../client';
import type { Executor } from '../../writers/executor';
import { hiddenAtText } from '../clear-events';
import { readLiveSets } from '../live-sets';

/**
 * **Extras** (Beta 1 G1 spec K9, L11; chunk 2w plan § 2w8): one item logged on a day outside any
 * program. The read side, shared by the writer (`writers/day/extras.ts`) and the day resolver
 * (`day-plan.ts`), so what a write answers and what the page lists are read the one way.
 *
 * **What an extra is, as rows:** one `entries` row of the athlete on the day, naming a movement,
 * with no session and no prescription (so no workout), and no legacy `kind`; its sets are
 * `entry_sets` rows. A plain ✓ is one set with no number, as a program Check's ✓ is; "3 × 10" is
 * three sets of 10. `extraOf` is that predicate, and nothing else spells it.
 */

/**
 * **An extra of this athlete on this day**, live or hidden: a movement entry outside any session
 * and prescription. `kind IS NULL` keeps a legacy strength entry (V0's dual writer, which wrote
 * `kind = 'strength'` and no session) out, so no old row reads as an extra.
 */
export function extraOf(profileId: number, day: string) {
  return and(
    eq(schema.entries.profileId, profileId),
    eq(schema.entries.activityDate, day),
    isNotNull(schema.entries.movementId),
    isNull(schema.entries.sessionId),
    isNull(schema.entries.prescriptionId),
    isNull(schema.entries.prescriptionSet),
    isNull(schema.entries.kind),
  );
}

/** What one extra stores, as `dayExtraSchema` reads it: both numbers, or neither (a plain ✓). */
export type ExtraValues = { sets: number | null; amount: number | null; unit: Unit | null };

/** A plain ✓'s values: no sets, no amount, no unit. */
const PLAIN: ExtraValues = { sets: null, amount: null, unit: null };

/**
 * **What an extra's stored sets read as** (`dayExtraSchema`'s table, read back). No set with a
 * number is a plain ✓. Otherwise `sets` is the number of live sets and `amount` the first set's
 * number: its reps, or its quantity's value, with that quantity's unit. The writer stores one number
 * on every set (`extraSetRows`), so the first set speaks for them all.
 */
export function extraValuesOf(
  sets: readonly { reps: number | null; quantities: readonly { unit: Unit; value: number }[] }[],
): ExtraValues {
  const first = sets.find((s) => s.reps !== null || s.quantities.length > 0);
  if (!first) return PLAIN;
  const [quantity] = first.quantities;
  return {
    sets: sets.length,
    amount: first.reps ?? quantity.value,
    unit: first.reps !== null ? null : quantity.unit,
  };
}

/** One extra entry as the writer and the resolver read it, with its values. */
export type ExtraRow = {
  id: number;
  publicId: string;
  movementId: number;
  /** The hide token (`hiddenAtText`) of a hidden extra; `null` while it is live. */
  hiddenAt: string | null;
} & ExtraValues;

/**
 * **The athlete's extras on the day**, in the order they were logged (`created_at`, then `id`, so
 * Undo puts one back in its place). `live` only, or one entry by public id, live or hidden.
 * Takes the internal profile id the caller has already proved live in its scope.
 */
export async function readExtras(
  exec: Executor,
  args: { profileId: number; day: string } & ({ live: true } | { entryPublicId: string }),
): Promise<ExtraRow[]> {
  const e = schema.entries;
  const rows = await exec
    .select({ id: e.id, publicId: e.publicId, movementId: e.movementId, hiddenAt: hiddenAtText })
    .from(e)
    .where(
      and(
        extraOf(args.profileId, args.day),
        'live' in args ? isNull(e.deletedAt) : eq(e.publicId, args.entryPublicId),
      ),
    )
    .orderBy(asc(e.createdAt), asc(e.id));
  const sets = await readLiveSets(
    exec,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({
    id: r.id,
    publicId: r.publicId,
    // `extraOf` requires it.
    movementId: r.movementId!,
    hiddenAt: r.hiddenAt,
    ...extraValuesOf(sets.filter((s) => s.entryId === r.id)),
  }));
}

// ── The write rule ───────────────────────────────────────────────────────────────────────────────

/** Both of an extra's numbers, as `addExtra` sends them (`SETS_WITH_AMOUNT`: both or neither). */
export type SentExtra = { sets?: number; amount?: number };

/** A set row as the extra writer stores it: reps, or one quantity in its type's slot. */
export type ExtraSetRow = {
  reps?: number;
  quantities: { slot: QuantitySlot; unit: Unit; value: number }[];
};

/**
 * **The set rows an extra stores, or `null` when its type does not take the amount** (`bad_value`).
 * `dayExtraSchema`'s table, as a write:
 *
 * | Type          | Takes                                   | Stored as                         |
 * | ------------- | --------------------------------------- | --------------------------------- |
 * | `check`       | no amount                               | —                                 |
 * | `reps`        | whole reps, 1–`MAX_REPS_PER_SET`        | `reps` on each set                |
 * | `weight_reps` | the same (never a load)                 | `reps` on each set                |
 * | `time_sets`   | seconds                                 | a `sec` quantity on each set      |
 * | `distance`    | a distance in the item's own unit       | that quantity on each set         |
 * | `duration`    | seconds, `sets: 1`                      | one `sec` quantity                |
 * | `count`       | a whole count in its own unit, `sets: 1`| one quantity in the item's unit   |
 *
 * A quantity is in its type's slot (`TRACKING_TYPE_FIELDS`), so the export and every set reader
 * find it where a ✓ puts it. A `duration` extra is in `sec`, not the `min` a program row logs in
 * (`dayExtraSchema`'s table): the quantity carries its unit, so nothing reads one as the other.
 *
 * Nothing sent is a plain ✓ on any type: one set with no number. `amount` is above 0 and at most
 * `MAX_STORABLE_QUANTITY` (the schema's); a quantity in the item's own unit needs the item to have
 * one (`movements.unit_default`), or there is no unit to store it in.
 */
export function extraSetRows(
  item: { trackingType: TrackingType; unit: Unit | null },
  sent: SentExtra,
): ExtraSetRow[] | null {
  if (sent.sets === undefined || sent.amount === undefined) return [{ quantities: [] }];
  const { sets, amount } = sent;
  if (!(amount > 0) || amount > MAX_STORABLE_QUANTITY) return null;
  const each = (row: ExtraSetRow) => Array.from({ length: sets }, () => row);
  // In the type's own slot (`TRACKING_TYPE_FIELDS`: a distance's is `distance`), as a ✓ stores it.
  const slot = TRACKING_TYPE_FIELDS[item.trackingType].slot;
  const quantity = (unit: Unit | null) =>
    unit === null || slot === null ? null : { quantities: [{ slot, unit, value: amount }] };
  switch (item.trackingType) {
    case TRACKING_TYPE.check:
      return null;
    case TRACKING_TYPE.reps:
    case TRACKING_TYPE.weight_reps:
      if (!Number.isInteger(amount) || amount > MAX_REPS_PER_SET) return null;
      return each({ reps: amount, quantities: [] });
    case TRACKING_TYPE.time_sets:
      return each(quantity('sec')!);
    case TRACKING_TYPE.distance: {
      const row = quantity(item.unit);
      return row && each(row);
    }
    case TRACKING_TYPE.duration:
      return sets === 1 ? [quantity('sec')!] : null;
    case TRACKING_TYPE.count: {
      const row = quantity(item.unit);
      return sets === 1 && Number.isInteger(amount) && row ? [row] : null;
    }
  }
}
