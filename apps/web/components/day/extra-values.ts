import {
  extraAmountFits,
  extraTakesUnit,
  isPlainDecimal,
  isWholeNumber,
  MAX_REPS_PER_SET,
  MAX_SETS_PER_MOVEMENT,
  QUANTITY_DECIMALS,
  quantityCeiling,
  quantityText,
  TRACKING_TYPE,
  type DayExtra,
  type LengthUnit,
  type TrackingType,
} from '@mat-plan/shared';

import { EXTRA_COPY } from './day-copy';

const SECONDS_PER_MINUTE = 60;

/**
 * **What an extra's fields mean** (Beta 1 L11, K9; chunk 3a L1-4), as pure functions: which fields
 * "Add an extra" shows for an item's type, what was typed as `sets` and `amount`, and how a listed
 * extra reads ("3 × 15"). The table is `dayExtraSchema`'s and its rule `extraAmountFits`
 * (`packages/shared`), which the writer checks too, so a sent extra is never `bad_value`.
 */

export type ExtraField = 'sets' | 'amount' | 'unit';
/** What the fields hold: the numbers as typed, and the unit picked, '' until one is. */
export type ExtraText = { sets: string; amount: string; unit: LengthUnit | '' };
/** ⚠️ No unit is picked for the person: the privacy notice says a distance is in the one they pick. */
export const EMPTY_EXTRA: ExtraText = { sets: '', amount: '', unit: '' };

/** A quantity as the column keeps it: at most `QUANTITY_DECIMALS` places. */
const kept = (n: number) => Number(n.toFixed(QUANTITY_DECIMALS));

/**
 * The fields an item's type takes. `null` for a plain ✓ with nothing to type: a `check`.
 * **A `duration` is typed and shown in minutes and stored in seconds**: a run is minutes long, and
 * "30" typed for one must not store 30 seconds. `sets: false`
 * for a `duration` or a `count`: one value, sent with `sets: 1` (the shape's table). `whole`: reps
 * and counts take digits only; seconds and a distance take a decimal. `unit`: a distance's, beside it.
 */
export type ExtraFields = {
  sets: boolean;
  amountLabel: string;
  whole: boolean;
  unit: boolean;
} | null;

export function extraFields(type: TrackingType): ExtraFields {
  const unit = extraTakesUnit(type);
  switch (type) {
    case TRACKING_TYPE.check:
      return null;
    case TRACKING_TYPE.reps:
    case TRACKING_TYPE.weight_reps:
      return { sets: true, amountLabel: EXTRA_COPY.reps, whole: true, unit };
    case TRACKING_TYPE.time_sets:
      return { sets: true, amountLabel: EXTRA_COPY.seconds, whole: false, unit };
    case TRACKING_TYPE.distance:
      return { sets: true, amountLabel: EXTRA_COPY.distance, whole: false, unit };
    case TRACKING_TYPE.duration:
      return { sets: false, amountLabel: EXTRA_COPY.minutes, whole: false, unit };
    case TRACKING_TYPE.count:
      return { sets: false, amountLabel: EXTRA_COPY.howMany, whole: true, unit };
  }
}

/** The hint under the fields: what may be left empty, and that a lift's weight is not logged. */
export function fieldsHint(type: TrackingType, sets: boolean): string {
  if (extraTakesUnit(type)) return EXTRA_COPY.distanceHint;
  const hint = sets ? EXTRA_COPY.doneHint : EXTRA_COPY.oneHint;
  return type === TRACKING_TYPE.weight_reps ? `${hint} ${EXTRA_COPY.weightLater}` : hint;
}

/** What a field says when its number cannot be sent, by the amount's meaning. */
function amountError(type: TrackingType): string {
  switch (type) {
    case TRACKING_TYPE.time_sets:
      return EXTRA_COPY.err.seconds;
    case TRACKING_TYPE.duration:
      return EXTRA_COPY.err.minutes;
    case TRACKING_TYPE.count:
      return EXTRA_COPY.err.howMany(MAX_REPS_PER_SET);
    default:
      return EXTRA_COPY.err.reps(MAX_REPS_PER_SET);
  }
}

export type ReadExtra =
  | { ok: true; sets?: number; amount?: number; unit?: LengthUnit }
  | { ok: false; errors: ExtraErrors };
export type ExtraErrors = Partial<Record<ExtraField, string>>;

/**
 * What was typed, as `addExtra`'s `sets` and `amount`: both, or neither (a plain ✓). One filled
 * alone marks the EMPTY one with "Fill in both…" (the prototype's `extra.err.both`); a number the
 * writer would refuse marks its own field. A `check` sends neither, whatever was typed. A distance
 * also sends its unit, and with Sets empty it is one set.
 */
export function readExtra(type: TrackingType, text: ExtraText): ReadExtra {
  const fields = extraFields(type);
  if (!fields) return { ok: true };
  const setsText = fields.sets ? text.sets.trim() : '';
  const amountText = text.amount.trim();
  if (setsText === '' && amountText === '') return { ok: true };

  const errors: ExtraErrors = {};
  let sets = 1;
  if (fields.sets && !(fields.unit && setsText === '')) {
    const n = Number(setsText);
    if (setsText === '') errors.sets = EXTRA_COPY.err.both;
    else if (!isWholeNumber(setsText) || n < 1 || n > MAX_SETS_PER_MOVEMENT) {
      errors.sets = EXTRA_COPY.err.sets(MAX_SETS_PER_MOVEMENT);
    } else sets = n;
  }
  if (fields.unit) {
    const read = readDistance(sets, amountText, text.unit);
    if ('errors' in read || errors.sets) {
      return { ok: false, errors: { ...errors, ...('errors' in read ? read.errors : {}) } };
    }
    return { ok: true, sets, ...read };
  }
  const typed = Number(amountText);
  const amount = type === TRACKING_TYPE.duration ? kept(typed * SECONDS_PER_MINUTE) : typed;
  if (amountText === '') errors.amount = EXTRA_COPY.err.both;
  else if (
    !(fields.whole ? isWholeNumber(amountText) : isPlainDecimal(amountText)) ||
    !extraAmountFits(type, { sets, amount })
  ) {
    errors.amount = amountError(type);
  }
  if (errors.sets || errors.amount) return { ok: false, errors };
  return { ok: true, sets, amount };
}

/** The decimals past the `QUANTITY_DECIMALS` the column keeps. */
const PAST_DECIMALS = new RegExp(`(\\.\\d{${QUANTITY_DECIMALS}})\\d+$`);

/**
 * A distance's number and unit. In this order, so the field marked is the one to fix: the number as
 * a number, then a unit picked, then the number against that unit's most.
 */
function readDistance(
  sets: number,
  text: string,
  unit: ExtraText['unit'],
): { amount: number; unit: LengthUnit } | { errors: ExtraErrors } {
  const { err } = EXTRA_COPY;
  const amount = Number(text);
  if (text === '') return { errors: { amount: err.distanceEmpty } };
  // `isPlainDecimal` refuses extra decimals too, so they are cut off first to be told apart.
  const cut = text.replace(PAST_DECIMALS, '$1');
  if (!isPlainDecimal(cut) || amount <= 0) return { errors: { amount: err.distance } };
  if (cut !== text) return { errors: { amount: err.distanceDecimals } };
  if (unit === '') return { errors: { unit: err.unit } };
  if (extraAmountFits(TRACKING_TYPE.distance, { sets, amount, unit })) return { amount, unit };
  const most = quantityCeiling(unit);
  return {
    errors: {
      amount: most === undefined ? err.distance : err.distanceMost(quantityText(most, unit)),
    },
  };
}

/**
 * The errors still true after a field changed: only fields already marked, each with what it would
 * say now. A field nobody has submitted is never marked while it is being filled in.
 */
export function errorsAfterChange(
  type: TrackingType,
  was: ExtraErrors,
  text: ExtraText,
): ExtraErrors {
  const read = readExtra(type, text);
  if (read.ok) return {};
  const still = (Object.keys(was) as ExtraField[]).filter((field) => read.errors[field]);
  return Object.fromEntries(still.map((field) => [field, read.errors[field]]));
}

/**
 * A listed extra as its card reads it: "3 × 15", "3 × 30 s", "3 × 100 m", "2 mi", "30 min", "12", or
 * "Done" for a plain ✓. A `duration` or a `count` is one value (`sets: 1`), and one set of a distance
 * reads as one, as a program's does, so none of them shows a "1 ×".
 */
export function extraText(extra: Pick<DayExtra, 'trackingType' | 'sets' | 'amount' | 'unit'>) {
  if (extra.sets === null || extra.amount === null) return EXTRA_COPY.plain;
  if (extra.trackingType === TRACKING_TYPE.duration && extra.unit === 'sec') {
    return quantityText(kept(extra.amount / SECONDS_PER_MINUTE), 'min');
  }
  const value = extra.unit ? quantityText(extra.amount, extra.unit) : String(extra.amount);
  const single =
    extra.trackingType === TRACKING_TYPE.duration ||
    extra.trackingType === TRACKING_TYPE.count ||
    (extra.trackingType === TRACKING_TYPE.distance && extra.sets === 1);
  return single ? value : `${extra.sets} × ${value}`;
}
