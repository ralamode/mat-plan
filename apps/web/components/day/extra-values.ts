import {
  isPlainDecimal,
  isWholeNumber,
  MAX_SETS_PER_MOVEMENT,
  MAX_STORABLE_QUANTITY,
  quantityText,
  TRACKING_TYPE,
  type DayExtra,
  type TrackingType,
  type Unit,
} from '@mat-plan/shared';

import { EXTRA_COPY } from './day-copy';

/**
 * **What an extra's fields mean** (Beta 1 L11, K9; chunk 3a L1-4), as pure functions: which fields
 * "Add an extra" shows for an item's type, what was typed as `sets` and `amount`, and how a listed
 * extra reads ("3 × 15"). The table is `dayExtraSchema`'s (`packages/shared`), which the writer
 * checks; this only reads what was typed by the same rules, so a sent extra is never `bad_value`.
 */

export type ExtraField = 'sets' | 'amount';
export type ExtraText = Record<ExtraField, string>;
export const EMPTY_EXTRA: ExtraText = { sets: '', amount: '' };

/**
 * The fields an item's type takes. `null` for a `check` (a plain ✓, nothing to type). `sets: false`
 * for a `duration` or a `count`: one value, sent with `sets: 1` (the shape's table). `whole`: reps
 * and counts take digits only; seconds and a distance take a decimal.
 */
export type ExtraFields = { sets: boolean; amountLabel: string; whole: boolean } | null;

export function extraFields(type: TrackingType, unit: Unit | null): ExtraFields {
  switch (type) {
    case TRACKING_TYPE.check:
      return null;
    case TRACKING_TYPE.reps:
    case TRACKING_TYPE.weight_reps:
      return { sets: true, amountLabel: EXTRA_COPY.reps, whole: true };
    case TRACKING_TYPE.time_sets:
      return { sets: true, amountLabel: EXTRA_COPY.seconds, whole: false };
    case TRACKING_TYPE.distance:
      return { sets: true, amountLabel: EXTRA_COPY.distanceIn(unit ?? ''), whole: false };
    case TRACKING_TYPE.duration:
      return { sets: false, amountLabel: EXTRA_COPY.seconds, whole: false };
    case TRACKING_TYPE.count:
      return { sets: false, amountLabel: EXTRA_COPY.howMany, whole: true };
  }
}

/** What a field says when its number cannot be sent, by the amount's meaning. */
function amountError(type: TrackingType): string {
  switch (type) {
    case TRACKING_TYPE.time_sets:
    case TRACKING_TYPE.duration:
      return EXTRA_COPY.err.seconds;
    case TRACKING_TYPE.distance:
      return EXTRA_COPY.err.distance;
    case TRACKING_TYPE.count:
      return EXTRA_COPY.err.howMany;
    default:
      return EXTRA_COPY.err.reps;
  }
}

export type ReadExtra =
  | { ok: true; sets?: number; amount?: number }
  | { ok: false; errors: Partial<Record<ExtraField, string>> };

/**
 * What was typed, as `addExtra`'s `sets` and `amount`: both, or neither (a plain ✓). One filled
 * alone marks the EMPTY one with "Fill in both…" (the prototype's `extra.err.both`); a number the
 * writer would refuse marks its own field. A `check` sends neither, whatever was typed.
 */
export function readExtra(type: TrackingType, unit: Unit | null, text: ExtraText): ReadExtra {
  const fields = extraFields(type, unit);
  if (!fields) return { ok: true };
  const setsText = fields.sets ? text.sets.trim() : '';
  const amountText = text.amount.trim();
  if (setsText === '' && amountText === '') return { ok: true };

  const errors: Partial<Record<ExtraField, string>> = {};
  let sets = 1;
  if (fields.sets) {
    const n = Number(setsText);
    if (setsText === '') errors.sets = EXTRA_COPY.err.both;
    else if (!isWholeNumber(setsText) || n < 1 || n > MAX_SETS_PER_MOVEMENT) {
      errors.sets = EXTRA_COPY.err.sets(MAX_SETS_PER_MOVEMENT);
    } else sets = n;
  }
  const amount = Number(amountText);
  if (amountText === '') errors.amount = EXTRA_COPY.err.both;
  else if (
    !(fields.whole ? isWholeNumber(amountText) : isPlainDecimal(amountText)) ||
    !(amount > 0) ||
    amount > MAX_STORABLE_QUANTITY
  ) {
    errors.amount = amountError(type);
  }
  if (errors.sets || errors.amount) return { ok: false, errors };
  return { ok: true, sets, amount };
}

/**
 * A listed extra as its card reads it: "3 × 15", "3 × 30 s", "3 × 100 m", "45 s", "12", or "Done"
 * for a plain ✓. A `duration` or a `count` is one value (`sets: 1`), so it shows no "1 ×".
 */
export function extraText(extra: Pick<DayExtra, 'trackingType' | 'sets' | 'amount' | 'unit'>) {
  if (extra.sets === null || extra.amount === null) return EXTRA_COPY.plain;
  const value = extra.unit ? quantityText(extra.amount, extra.unit) : String(extra.amount);
  const single =
    extra.trackingType === TRACKING_TYPE.duration || extra.trackingType === TRACKING_TYPE.count;
  return single ? value : `${extra.sets} × ${value}`;
}
