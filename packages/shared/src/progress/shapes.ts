import { z } from 'zod';

import { BODYWEIGHT_CONTEXTS, BODYWEIGHT_UNITS } from '../bodyweight';
import { isoDaySchema } from '../date';
import { isoDayDiff } from '../iso-day-diff';
import { loggedRecordSchema } from '../history/shapes';
import { HISTORY_PAGES_MAX } from '../history/words';
import { movementLabelSchema } from '../movements';
import {
  lowerCaseUuidSchema,
  quantityValueSchema,
  rowValuesSchema,
  setNumberSchema,
} from '../program/pieces';
import { LOAD_BASES } from '../quantity-slots';
import {
  isMassUnit,
  UNIT_DIMENSION,
  unitSchema,
  unitsOfDimension,
  type UnitDimension,
} from '../units';
import {
  LEFT_OUT_REASONS,
  MOVEMENT_HISTORY_PAGE_SIZE,
  MOVEMENTS_PAGE_SIZE,
  WEIGHT_CARRIED,
  WEIGHT_RANGE_DAYS_MAX,
  WEIGHT_RANGES,
} from './words';

/**
 * **The Progress pages** (Beta 1 gate 2, F0 group 2; spec § Reads). `@mat-plan/shared/progress/shapes`,
 * never the root barrel. Plain facts of what was logged: no estimate, goal, average or trend. A best is
 * shown on Progress alone (HP8), so the day read has no key for one.
 */

/**
 * The last movement shown. **Its id and never its name:** a cursor sits in an address, and so in a request
 * log, and a name can be one a person typed. The read finds the name in the group's own query, to order by.
 */
export const movementsCursorSchema = z.strictObject({ itemPublicId: lowerCaseUuidSchema });
export type MovementsCursor = z.infer<typeof movementsCursorSchema>;

/** The movements this athlete has logged, by name, or those a search found. */
export const movementsLoggedSchema = z
  .object({
    profilePublicId: lowerCaseUuidSchema,
    movements: z
      .array(
        z.object({
          itemPublicId: lowerCaseUuidSchema,
          name: movementLabelSchema,
          lastDay: isoDaySchema,
        }),
      )
      .max(MOVEMENTS_PAGE_SIZE),
    /** How many there are in all, or in all that the search found. Counted in the page's own statement. */
    total: z.number().int().nonnegative(),
    next: movementsCursorSchema.nullable(),
    /** Whether to link to weigh-ins, which an athlete can have with no sets at all. */
    hasWeighIns: z.boolean(),
  })
  .refine((read) => read.movements.length <= read.total, 'the total counts at least this page');
export type MovementsLogged = z.infer<typeof movementsLoggedSchema>;

/**
 * The last set shown, by what the list is ordered on: day, recorded workout, item, set number. `null`
 * where the record has none; records in no workout are last in their day. Compared, never looked up.
 */
export const movementHistoryCursorSchema = z.strictObject({
  day: isoDaySchema,
  sessionPublicId: lowerCaseUuidSchema.nullable(),
  itemKey: lowerCaseUuidSchema,
  set: setNumberSchema.nullable(),
  entryPublicId: lowerCaseUuidSchema,
});
export type MovementHistoryCursor = z.infer<typeof movementHistoryCursorSchema>;

/**
 * Every record of one movement, newest day first. No note. Coming back works as History's does (AX6):
 * `entryPublicId`, with the set's number for an old entry of several sets, names the place.
 */
export const movementHistorySchema = z
  .object({
    profilePublicId: lowerCaseUuidSchema,
    itemPublicId: lowerCaseUuidSchema,
    name: movementLabelSchema,
    records: z
      .array(
        z.object({
          day: isoDaySchema,
          entryPublicId: lowerCaseUuidSchema,
          record: loggedRecordSchema,
        }),
      )
      .max(MOVEMENT_HISTORY_PAGE_SIZE * HISTORY_PAGES_MAX),
    next: movementHistoryCursorSchema.nullable(),
  })
  .refine(
    ({ records }) => records.every((r, i) => i === 0 || r.day <= records[i - 1]!.day),
    'the newest day is first',
  );
export type MovementHistory = z.infer<typeof movementHistorySchema>;

/** The whole set a best is, with its day: "185 lb × 1, fell short", never "185 lb" alone. */
const best = {
  day: isoDaySchema,
  values: rowValuesSchema,
  fellShort: z.literal(true).optional(),
};
const unitOf = (dimension: UnitDimension) => z.enum(unitsOfDimension(dimension));

/**
 * One best, among the sets it can be compared with and no others: nothing is converted. A `heaviest`
 * is compared only with sets whose weight has the same unit, counts the same thing (`basis`), is
 * carried the same way (`built_in`: the exercise's own weight) and is or is not on top of bodyweight.
 */
const bestGroupSchema = z
  .discriminatedUnion('measure', [
    z.object({
      measure: z.literal('heaviest'),
      unit: unitOf(UNIT_DIMENSION.mass),
      basis: z.enum(LOAD_BASES),
      carried: z.enum(WEIGHT_CARRIED),
      onTopOfBodyweight: z.boolean(),
      ...best,
    }),
    z.object({ measure: z.literal('most_reps'), ...best }),
    /** Static holds only: for a sprint, longest is worst. */
    z.object({ measure: z.literal('longest'), unit: unitOf(UNIT_DIMENSION.time), ...best }),
    z.object({ measure: z.literal('farthest'), unit: unitOf(UNIT_DIMENSION.length), ...best }),
  ])
  .refine((group) => {
    // A zero is no measure: twelve pull-ups with a zero typed are twelve reps.
    const measured = group.values.quantities.filter(({ value }) => value > 0);
    if (group.measure === 'most_reps')
      return group.values.reps !== undefined && measured.length === 0;
    if (group.measure === 'heaviest') {
      const weights = measured.filter(({ unit }) => isMassUnit(unit));
      return weights.length === 1 && weights[0]?.unit === group.unit;
    }
    return (
      group.values.reps === undefined && measured.length === 1 && measured[0]?.unit === group.unit
    );
  }, 'a best holds the number it is best at, and nothing that puts its set in another group');
const groupKey = (group: z.infer<typeof bestGroupSchema>) =>
  JSON.stringify([
    group.measure,
    'unit' in group ? group.unit : null,
    ...(group.measure === 'heaviest' ? [group.basis, group.carried, group.onTopOfBodyweight] : []),
  ]);
const eachOnce = (keys: readonly string[]) => new Set(keys).size === keys.length;

/** One movement's bests, the group logged most recently first, and what was left out and why. */
export const bestsSchema = z.object({
  profilePublicId: lowerCaseUuidSchema,
  itemPublicId: lowerCaseUuidSchema,
  groups: z
    .array(bestGroupSchema)
    .refine((groups) => eachOnce(groups.map(groupKey)), 'one best for each group'),
  leftOut: z
    .array(z.object({ why: z.enum(LEFT_OUT_REASONS), sets: z.number().int().positive() }))
    .refine((out) => eachOnce(out.map(({ why }) => why)), 'each reason once'),
});
export type Bests = z.infer<typeof bestsSchema>;

/**
 * Weigh-ins over one range, each name its own series, never joined. A name is a word, not a label; an
 * empty one is the morning's. No note, and no difference between two readings. `fromDay` to `toDay` is
 * the range shown; `olderTo` and `newerTo` are the days the neighbouring ranges end on, where there are
 * readings that way.
 */
export const weightSeriesSchema = z
  .object({
    profilePublicId: lowerCaseUuidSchema,
    range: z.enum(WEIGHT_RANGES),
    fromDay: isoDaySchema,
    toDay: isoDaySchema,
    series: z
      .array(
        z.object({
          weighInName: z.enum(BODYWEIGHT_CONTEXTS),
          readings: z
            .array(
              z.object({
                day: isoDaySchema,
                value: quantityValueSchema.positive(),
                unit: unitSchema.extract(BODYWEIGHT_UNITS),
              }),
            )
            .min(1),
        }),
      )
      .refine((all) => eachOnce(all.map((one) => one.weighInName)), 'each name once'),
    olderTo: isoDaySchema.nullable(),
    newerTo: isoDaySchema.nullable(),
  })
  .refine(
    ({ fromDay, toDay, series }) =>
      series.every(({ readings }) =>
        readings.every(
          ({ day }, i) => day >= fromDay && day <= toDay && (i === 0 || day > readings[i - 1]!.day),
        ),
      ),
    'readings run oldest first, inside the range',
  )
  .refine(({ fromDay, toDay }) => {
    const days = isoDayDiff(toDay, fromDay);
    return days >= 0 && days <= WEIGHT_RANGE_DAYS_MAX;
  }, 'at most one year at a time');
export type WeightSeries = z.infer<typeof weightSeriesSchema>;
