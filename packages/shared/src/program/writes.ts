import { z } from 'zod';

import { isoDaySchema } from '../date';
import { hiddenAtSchema } from '../hide';
import { programRefusalSchema } from './actions';
import { dayExtraSchema, rowRefusalSchema, rowUntickSchema, SETS_WITH_AMOUNT } from './day-shapes';
import { lowerCaseUuidSchema, setNumberSchema } from './pieces';

/**
 * **Beta 1's write inputs and results** (spec K9, K11; chunk 0 plan, PR 2): the extras' three writes
 * and `copyStarter`. **Their own subpath, `@mat-plan/shared/program/writes`, never the root barrel.**
 * A Server Action, a fake and a later transport parse with them. A screen that really parses on
 * the client may import this subpath explicitly (chunk 0 plan § Amendment, 2026-12-01). In the
 * barrel they cost every program and day route 480–612 B of client JavaScript (the difference
 * between #876's two heads, CI runs 46667906236 and 46676049891), because a zod schema is built
 * at module scope and is not tree-shaken. Their types are in the barrel as `export type`, which costs nothing (`./index.ts`).
 * Setup's write schemas (PR 3) and the move's and Change days' (PR 5) are exported from here too.
 *
 * What a day LISTS (`dayExtraSchema`, `DayPlan.extras`) is a read, and stays in `./day-shapes`.
 */

/**
 * **Log one item to today, outside any program** (Beta 1 spec K9). `clientId` is one attempt and
 * becomes the entry's `client_id`: a retry answers with the stored entry.
 *
 * `sets` and `amount` come together or not at all: both is "this many sets of this much", neither
 * is a plain ✓. **What `amount` means, by the item's type, is `dayExtraSchema`'s table**; it sends
 * no unit, because the type decides it. The writer checks it against that type, so a `check` item
 * sent an amount, or a `reps` item sent 10.5, answers `bad_value`.
 *
 * Refusals (spec K9's table): an athlete not on a program that day answers `not_scheduled`, which
 * is exactly the day's `onProgram` not being `yes` (a rest day of a program they are on is `yes`,
 * and takes an extra); a day that is not today, `closed_day`.
 */
export const addExtraSchema = z
  .object({
    clientId: lowerCaseUuidSchema,
    profilePublicId: lowerCaseUuidSchema,
    day: isoDaySchema,
    itemPublicId: lowerCaseUuidSchema,
    sets: setNumberSchema.optional(),
    amount: dayExtraSchema.shape.amount.unwrap().optional(),
  })
  .refine(SETS_WITH_AMOUNT.check, { message: SETS_WITH_AMOUNT.message });
export type AddExtra = z.infer<typeof addExtraSchema>;

/**
 * **Remove an extra:** un-tick's three fields, and a `clientId` (K9, K12: each new write carries
 * one). Recognised by state, as un-tick is: the answer carries the `hiddenAt` the entry was hidden
 * at, and a repeat answers the same token. G1 neither stores the `clientId` nor looks it up (ADR
 * 0010 §5 owes its kept ids, as it owes un-tick's).
 *
 * Its own write, not `untickRow`: the row writers find an entry through a program row's predicate,
 * which an extra does not match (chunk 0 plan, PR 2).
 */
export const removeExtraSchema = rowUntickSchema.extend({ clientId: lowerCaseUuidSchema });
export type RemoveExtra = z.infer<typeof removeExtraSchema>;

/**
 * **Undo of a Remove:** the same four fields. Recognised by state, as a re-tick is: an extra that
 * is live again answers with the entry as it is. Bounded to the writable window, as Remove is.
 */
export const restoreExtraSchema = rowUntickSchema.extend({ clientId: lowerCaseUuidSchema });
export type RestoreExtra = z.infer<typeof restoreExtraSchema>;

/**
 * **What all three extra writes answer.** Its own schema, because an extra has no `RowValues`: a
 * row's result cannot stand in for it (it lacks `sets`, `amount` and `unit`). `hiddenAt` is set by
 * a Remove. Refusals are row words; `ROW_REFUSALS` gains none.
 */
export const extraResultSchema = z.discriminatedUnion('ok', [
  z
    .object(dayExtraSchema.shape)
    .pick({ entryPublicId: true, sets: true, amount: true, unit: true })
    .extend({ ok: z.literal(true), hiddenAt: hiddenAtSchema.optional() })
    .refine(SETS_WITH_AMOUNT.check, { message: SETS_WITH_AMOUNT.message }),
  z.object({ ok: z.literal(false), reason: rowRefusalSchema }),
]);
export type ExtraResult = z.infer<typeof extraResultSchema>;

/**
 * **Copy the starter program into the household** (Beta 1 spec K11). `clientId` is the new
 * program's `client_id`: a retry answers with the copy it made. G1 has one starter, so the input
 * names none; a slug arrives with the starter's constant in chunk 2w, as an optional key, if a
 * second starter is ever offered.
 */
export const copyStarterSchema = z.object({ clientId: lowerCaseUuidSchema });
export type CopyStarter = z.infer<typeof copyStarterSchema>;

/**
 * What `copyStarter` answers. **`existed: true` means the household already had a live copy, made
 * by another attempt** (a second tap, another device), and `programPublicId` is that copy: no
 * second copy is made and it is not a refusal (chunk 0 plan P12, the `newItem` precedent). One
 * live starter copy per household is a G1 rule of this action, not of the model.
 */
export const copyStarterResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), programPublicId: lowerCaseUuidSchema, existed: z.boolean() }),
  z.object({ ok: z.literal(false), reason: programRefusalSchema }),
]);
export type CopyStarterResult = z.infer<typeof copyStarterResultSchema>;
