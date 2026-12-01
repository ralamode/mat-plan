import { z } from 'zod';

import { keyBySelf } from '../enums';
import { type QuantitySlot, quantitySlotSchema } from '../quantity-slots';
import { MAX_QUANTITIES, setNumberSchema } from './pieces';

/**
 * Beta 1 G1's value origins (spec K4, K5;
 * [chunk 0 plan, PR 1](../../../../docs/plans/beta1-g1-chunk-0-contract.md)): how each number on a
 * logged row was derived. A ✓ is the completion affirmation for its set; the
 * origin says only where each of its numbers came from.
 *
 * 🔴 **An origin is never taken from a write.** The server derives it. No write schema names an
 * origin, so zod drops one a client sends (`rowWriteSchema`, `rowAmendSchema`), and the origins sit
 * in a block BESIDE a row's `values` in the day's read, never inside them: `rowValuesSchema` is
 * also the write input, and a key it named would be a key a client could send.
 */

/**
 * What a G1 writer may STORE. `typed` means supplied by the client (at G1, a person typed it);
 * `copied`, `prescribed` and `last` are filled by the server. A later writer whose value comes from
 * somewhere else owes a member of its own and never borrows `typed` (spec K4).
 *
 * Chunk 1 (a)'s member CHECK is pinned to this list, both ways.
 */
export const VALUE_ORIGINS = ['typed', 'copied', 'prescribed', 'last'] as const;
export type ValueOrigin = (typeof VALUE_ORIGINS)[number];
export const valueOriginSchema = z.enum(VALUE_ORIGINS);
export const VALUE_ORIGIN = keyBySelf(VALUE_ORIGINS);

/**
 * How an origin READS: the stored list plus `unknown`, which is a NULL column (a row logged before
 * origins existed). `unknown` is never stored. **Strict:** no other word parses. A reader of a
 * later build's payload, whose list may be longer, parses with `tolerantDayPlanSchema`, which reads
 * a word it does not know as `unknown`.
 */
export const READ_VALUE_ORIGINS = [...VALUE_ORIGINS, 'unknown'] as const;
export type ReadValueOrigin = (typeof READ_VALUE_ORIGINS)[number];
export const readValueOriginSchema = z.enum(READ_VALUE_ORIGINS);
export const READ_VALUE_ORIGIN = keyBySelf(READ_VALUE_ORIGINS);

/**
 * One number's origin. `set` is K4's `origin_set`: the set a `copied` value came from. Display
 * only, one hop (L4), so nothing ties it to `copied`.
 */
const originSchema = z.object({ origin: readValueOriginSchema, set: setNumberSchema.optional() });

/**
 * A logged row's origins, beside its `values`: the reps' origin, and one entry per quantity, keyed
 * by its slot. **Absent at any level reads `unknown`** (`originOf`).
 *
 * `noCopy` is the never-copy mark (K4's `no_copy`): present and `true`, or absent, never `false`.
 * It is on a quantity only. No G1a writer sets it; it is in the contract because its column
 * arrives in migration (a). A screen never shows a marked value as the muted copy (L4).
 */
export const valueOriginsSchema = z.object({
  reps: originSchema.optional(),
  quantities: z
    .array(originSchema.extend({ slot: quantitySlotSchema, noCopy: z.literal(true).optional() }))
    .max(MAX_QUANTITIES),
});
export type ValueOrigins = z.infer<typeof valueOriginsSchema>;

/**
 * The origin of a row's reps, or of its quantity in `slot`. **Absent, at any level, reads
 * `unknown`:** no `origins` block (nothing stored, or not produced yet), no `reps` entry, or no
 * entry for the slot. One function, so every reader treats absence the same way.
 */
export function originOf(
  origins: ValueOrigins | undefined,
  of: 'reps' | QuantitySlot,
): ReadValueOrigin {
  if (origins === undefined) return READ_VALUE_ORIGIN.unknown;
  const entry =
    of === 'reps' ? origins.reps : origins.quantities.find((quantity) => quantity.slot === of);
  return entry?.origin ?? READ_VALUE_ORIGIN.unknown;
}
