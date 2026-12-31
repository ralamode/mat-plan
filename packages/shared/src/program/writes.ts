import { z } from 'zod';

import { isoDaySchema } from '../date';
import { DAY_FINAL, hiddenAtSchema } from '../hide';
import { AUDIENCE_STATEMENT_VERSIONS } from '../audience-statement';
import {
  MOVEMENT_RENAME_CONFLICTS,
  MOVEMENT_RENAME_REFUSALS,
  MOVEMENT_SEEN_NAME_MAX,
} from '../movement-rename-words';
import { movementLabelSchema } from '../movements';
import { athleteActionSchema, MAX_HOUSEHOLD_ATHLETES } from '../profiles';
import { quantitySlotSchema } from '../quantity-slots';
import {
  HOUSEHOLD_NAME_MAX,
  RENAME_HOUSEHOLD_REFUSAL,
  RENAME_HOUSEHOLD_REFUSALS,
  SETUP_PUBLIC_REFUSALS,
} from '../setup-shapes';
import { LENGTH_UNITS, MASS_UNITS } from '../units';
import {
  CHANGE_DAYS_REFUSALS,
  CHECK_WEIGHTS,
  MOVE_WORKOUT_REFUSALS,
  programRefusalSchema,
  TRANSPORT_REFUSALS,
  WEIGHT_OUTCOME,
} from './actions';
import {
  dayExtraSchema,
  rowRefusalSchema,
  rowUntickSchema,
  SETS_WITH_AMOUNT,
  UNIT_WITH_AMOUNT,
} from './day-shapes';
import {
  athleteWeekdaysSchema,
  keptProgramWeightsSchema,
  newItemSchema,
  STARTER_SLUGS,
  weekdayListSchema,
} from './program-shapes';
import {
  athleteLabelSchema,
  lowerCaseUuidSchema,
  moveReasonSchema,
  programNameSchema,
  quantityValueSchema,
  setNumberSchema,
  shortTextSchema,
  workoutNameSchema,
} from './pieces';

/**
 * **Beta 1's write inputs and results** (spec K9, K11; chunk 0 plan, PR 2): the extras' three writes
 * and `copyStarter`. **Their own subpath, `@mat-plan/shared/program/writes`, never the root barrel.**
 * A Server Action, a fake and a later transport parse with them. A screen that really parses on
 * the client may import this subpath explicitly (chunk 0 plan § Amendment, 2026-12-01). In the
 * barrel they cost every program and day route 480–612 B of client JavaScript (the difference
 * between #876's two heads, CI runs 46667906236 and 46676049891), because a zod schema is built
 * at module scope and is not tree-shaken. Their types are in the barrel as `export type`, which costs nothing (`./index.ts`).
 * Setup's (PR 3), the move's and Change days' (PR 5), and the answers that ask about weights (the
 * workout save's, Put on's) and Restore's input (at the end) are exported from here too. The save's and
 * Put on's inputs are FAM-1's, in the barrel.
 *
 * What a day LISTS (`dayExtraSchema`, `DayPlan.extras`) is a read, and stays in `./day-shapes`.
 */

/**
 * **Log one item to today, outside any program** (Beta 1 spec K9). `clientId` is one attempt and
 * becomes the entry's `client_id`: a retry answers with the stored entry.
 *
 * `sets` and `amount` come together or not at all: both is "this many sets of this much", neither
 * is a plain ✓. **What `amount` means, by the item's type, is `dayExtraSchema`'s table.** `unit` is
 * the amount's, and only a distance has one to send: the type decides every other. The writer checks
 * all three against the type (`extraAmountFits`), so a `check` item sent an amount, a `reps` item sent
 * 10.5 or a unit, or a distance with no unit, answers `bad_value`.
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
    unit: z.enum(LENGTH_UNITS).optional(),
  })
  .refine(SETS_WITH_AMOUNT.check, { message: SETS_WITH_AMOUNT.message })
  .refine(UNIT_WITH_AMOUNT.check, { message: UNIT_WITH_AMOUNT.message });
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
 * a Remove. Refusals are row words, `limit_reached` (`MAX_DAY_EXTRAS`) among them.
 */
export const extraResultSchema = z.discriminatedUnion('ok', [
  z
    .object(dayExtraSchema.shape)
    .pick({ entryPublicId: true, sets: true, amount: true, unit: true })
    .extend({ ok: z.literal(true), hiddenAt: hiddenAtSchema.optional(), ...DAY_FINAL })
    .refine(SETS_WITH_AMOUNT.check, { message: SETS_WITH_AMOUNT.message }),
  z.object({ ok: z.literal(false), reason: rowRefusalSchema }),
]);
export type ExtraResult = z.infer<typeof extraResultSchema>;

/**
 * **Copy the starter program into the household** (Beta 1 spec K11). `clientId` is the new
 * program's `client_id`: a retry answers with the copy it made. G1 has one starter, so the input
 * names none. The slug list and its schema ship here (`STARTER_SLUGS`, `starterSlugSchema`; migration
 * (e)'s CHECK reads the list); the starter's definition is `DAILY_FIVE` (`./starters`), and an
 * optional slug key comes on this input only if a second starter is ever offered.
 */
export const copyStarterSchema = z.object({ clientId: lowerCaseUuidSchema });
export type CopyStarter = z.infer<typeof copyStarterSchema>;

/** A starter's slug as a write would take it (`STARTER_SLUGS`, `./program-shapes`). No input reads it at G1. */
export const starterSlugSchema = z.enum(STARTER_SLUGS);

/**
 * What `copyStarter` answers. **`existed: true` means the household already had a live copy, made
 * by another attempt** (a second tap, another device), and `programPublicId` is that copy: no
 * second copy is made and it is not a refusal (chunk 0 plan P12, the `newItem` precedent). One
 * live starter copy per household is a G1 rule of this action, not of the model.
 *
 * **`limit_reached` has no cap behind it today, so the writer never answers it.** The copy uses the
 * library's movements and makes no item, so `MAX_HOUSEHOLD_ITEMS` is never met, and no cap counts a
 * household's programs. The reason stays for a starter that would pass one. `name_taken` means the
 * household already named another program as the starter is named.
 */
export const copyStarterResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), programPublicId: lowerCaseUuidSchema, existed: z.boolean() }),
  z.object({ ok: z.literal(false), reason: programRefusalSchema }),
]);
export type CopyStarterResult = z.infer<typeof copyStarterResultSchema>;

/**
 * **A household's name, as setup takes it** (Beta 1 spec K13): required, at most
 * `HOUSEHOLD_NAME_MAX`, one line with no control characters, and something to read, which is
 * `shortTextSchema`'s rule (`./pieces`). It is stored and shown, never put in a header or a filename.
 * **The rule holds for the name as stored:** whitespace at either end, a tab or a line break
 * included, is trimmed first, as for every required name in the contract, so a pasted `"Home\n"` is
 * `"Home"`; one inside the name is refused.
 * On this subpath with the write that takes it: the setup screen reads only the zod-free
 * `HOUSEHOLD_NAME_MAX` (`@mat-plan/shared/values`) for its `maxLength`.
 */
export const householdNameSchema = shortTextSchema(HOUSEHOLD_NAME_MAX);

/**
 * **Set up a household** (K13; chunk 0 plan, PR 3). Exactly three keys. **No email**: the server reads
 * the adult's verified primary email from Clerk, never from the request. **No household id**: setup
 * makes a household, or answers by the caller's own membership; it never names one (`ID-1`, and a
 * later join's household comes from its admission, § Delta 4). `clientId` is one attempt, recorded as
 * the admission's `used_client_id`, so a retry answers the identical first result.
 * **`audienceStatement` is the version of the 13+ statement the adult ticked** (13+ decided item 4;
 * § Delta 10), never its text: the server knows each version's wording (`AUDIENCE_STATEMENT_WORDING`),
 * so a client cannot store words of its own. Required, so a setup with no tick is `invalid`; one that is
 * listed but not current is the writer's `statement_outdated`.
 */
export const setupHouseholdSchema = z.object({
  clientId: lowerCaseUuidSchema,
  name: householdNameSchema,
  audienceStatement: z.enum(AUDIENCE_STATEMENT_VERSIONS),
});
export type SetupHousehold = z.infer<typeof setupHouseholdSchema>;

/**
 * **What `setupHousehold` answers: K13's outcome table**, trimmed to the rows a result shows; where
 * this copy and the spec's differ, the spec wins.
 *
 * | Request                                        | Answer                                                              |
 * | ---------------------------------------------- | ------------------------------------------------------------------- |
 * | The first setup that commits                   | `{ ok: true, existed: false }`, one household made                  |
 * | A retry with the same `clientId`               | The identical first result (`existed: false`); nothing is made      |
 * | A member calling again with another `clientId` | `{ ok: true, existed: true }`; nothing is made                      |
 * | Two concurrent submits                         | One household; each answers by the rows above once the first commits |
 * | The caller holds only a join admission         | `{ ok: false, reason: 'not_linked' }`; nothing is written (RG48)    |
 * | A `clientId` another household's setup used    | By the caller's own state: a member `existed: true`; no usable admission `not_linked`; a valid create admission `not_found`. Nothing is written. _(Chunk 0 plan § Amendment, 2026-12-03; K13 carries it since the spec's § Delta 6)_ |
 * | A listed 13+ statement that is not the current one, and neither a retry nor a member | `{ ok: false, reason: 'statement_outdated' }`, whatever the caller's admission; nothing is written |
 * | An invite is used, by `joinHouseholdSchema`'s write and never by setup | `{ ok: true, existed: false, joined: true }` |
 *
 * **At G1, `existed: true` means only one thing: a member called again with another `clientId`,**
 * and nothing was made. `existed: false` is the first setup that made the household, and a retry
 * of it with the same `clientId` (the identical first result). The same-id check runs first, so a
 * retry never turns into `existed: true`; a schema cannot hold that order, the writer does
 * (`./owed.test.ts`).
 *
 * **`joined` is the join's alone** (§ Delta 4; `JOIN-1`): `joinHousehold` answers it, and setup never
 * does. ⚠️ A join answers `existed: false` too, so **a client that routes on `existed` alone would
 * treat a joiner as a new household.** The setup screen may, because it never sends a join; the join
 * screen (`docs/plans/beta1-join.md` PR 4) reads `joined`. A failure's
 * word is a public one (`SETUP_PUBLIC_REFUSALS`); the writer's own is mapped by `publicSetupRefusal`.
 */
export const setupResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), existed: z.boolean(), joined: z.boolean().optional() }),
  z.object({ ok: z.literal(false), reason: z.enum(SETUP_PUBLIC_REFUSALS) }),
]);
export type SetupResult = z.infer<typeof setupResultSchema>;

/**
 * **Join the group an invite is for** (`JOIN-1`; plan `docs/plans/beta1-join.md` J2). Answered in
 * setup's words, `setupResultSchema`. `inviteId` is the invite's public id, which alone opens nothing:
 * the server also matches the adult's verified primary email. `clientId` is one attempt, recorded as
 * the invite's `used_client_id`, so a retry with both ids answers the identical first result.
 * `audienceStatement` is the ticked version, as at setup.
 *
 * **Strict: an extra key is refused, never dropped.** The group comes from the invite and the address
 * from Clerk, so a request that names either is not one this app's page sent.
 */
export const joinHouseholdSchema = z.strictObject({
  clientId: lowerCaseUuidSchema,
  inviteId: lowerCaseUuidSchema,
  audienceStatement: z.enum(AUDIENCE_STATEMENT_VERSIONS),
});
export type JoinHousehold = z.infer<typeof joinHouseholdSchema>;

/**
 * **Decline an invite** (`JOIN-1`, J2). No `clientId`: declining again finds nothing to end and answers
 * the same success (ADR 0010 §5, recognised by state). Strict, as {@link joinHouseholdSchema}.
 */
export const declineInviteSchema = z.strictObject({ inviteId: lowerCaseUuidSchema });
export type DeclineInvite = z.infer<typeof declineInviteSchema>;

/**
 * **Rename the caller's own group** (`GROUP-1` PR 1; plan `docs/plans/beta1-group-rename.md`
 * § Contract). Two keys, both held to the one rule for a group's name (`householdNameSchema`, plan
 * decision 7), so a rename stores nothing setup could not.
 *
 * - **No group id** (decision 2): the group is the caller's membership, as for every write. There is
 *   no other group for a request to name.
 * - **`seenName` is the name the form showed**, compared and never stored (decision 3): a rename from
 *   an out-of-date name is `stale`. Every stored name was written through this rule, so the rule
 *   bounds it too; one that breaks it (none can be written in the repo, but no CHECK forbids it) is
 *   the operator's to fix.
 * - **No `clientId`** (decision 4, an accepted exception to AGENTS.md's rule 6): the same rename sent
 *   again finds the name stored and answers `ok`, so a replay is recognised by state (ADR 0010 §5).
 *
 * Checked against ADR 0010: household administration is web-only (§1), so no `/api/v1` route carries
 * it; if one ever does, `not_owner` is §6's `forbidden` and `stale` a 409.
 */
export const renameHouseholdSchema = z.object({
  name: householdNameSchema,
  seenName: householdNameSchema,
});
export type RenameHousehold = z.infer<typeof renameHouseholdSchema>;

/**
 * What a group rename answers. `stale` carries the name stored now, which the form shows and a "Save
 * anyway" sends back as `seenName`. **Every refusal means nothing was written.**
 *
 * ⚠️ **Nested on purpose:** two `ok: false` arms side by side in one `discriminatedUnion('ok')` throw
 * at the first parse (a duplicate discriminator value), so the refusals are their own union on
 * `reason`.
 */
export const renameHouseholdResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.discriminatedUnion('reason', [
    z.object({
      ok: z.literal(false),
      reason: z.literal(RENAME_HOUSEHOLD_REFUSAL.stale),
      current: householdNameSchema,
    }),
    z.object({
      ok: z.literal(false),
      // Every other word: they carry nothing more.
      reason: z.enum(RENAME_HOUSEHOLD_REFUSALS).exclude([RENAME_HOUSEHOLD_REFUSAL.stale]),
    }),
  ]),
]);
export type RenameHouseholdResult = z.infer<typeof renameHouseholdResultSchema>;

// The transport's refusals must be words this result can carry, or `enterMutation`'s answer would not
// type as one. Checked at compile time.
TRANSPORT_REFUSALS satisfies Record<string, (typeof RENAME_HOUSEHOLD_REFUSALS)[number]>;

/**
 * **Move one occurrence of a workout to another day** (Beta 1 spec K6, K14; chunk 0 plan, PR 5,
 * P23). `clientId` is the move's `change_id`, by which a retry is recognised: its answer is step 4
 * of `PROGRAM_REFUSALS`' order (`./actions`), `moved_home` once the occurrence has been moved home
 * since (RG40).
 *
 * **The occurrence is named by K14's key:** the athlete, the workout and `firstDueDay`, the day it
 * was first due, which a day's read gives (`DayWorkout.moved`'s docblock). The workout names its
 * program (a workout belongs to one). **A move home is `toDay === firstDueDay`**, and is the only
 * move that may land on a past day (inside `MISSED_MOVE_WINDOW_DAYS`). `reason` is optional and
 * never free text.
 *
 * How it is refused, and in what order, is `PROGRAM_REFUSALS`' docblock (`./actions`); whether it
 * is allowed is `decideMove` (`./schedule-rules`). **No `movedBy`:** who moved it comes from the session.
 */
export const moveWorkoutSchema = z.object({
  clientId: lowerCaseUuidSchema,
  profilePublicId: lowerCaseUuidSchema,
  workoutPublicId: lowerCaseUuidSchema,
  firstDueDay: isoDaySchema,
  toDay: isoDaySchema,
  reason: moveReasonSchema.optional(),
});
export type MoveWorkout = z.infer<typeof moveWorkoutSchema>;

/**
 * What `moveWorkout` answers: **a durable receipt**, the day the occurrence left and the day it is
 * on now (chunk 0 plan P24). Both are on the stored move, so a replay answers the same receipt
 * while that move is live or superseded; once a move home has cleared it, `moved_home` (RG40). The
 * other limits are the spec's § Replay contract. A move to the day the occurrence is already on
 * writes nothing, and answers `fromDay` equal to `toDay`. **A move home's replay** takes `fromDay`
 * from its cleared chain's one row that was active when it was cleared (no `superseded_at`).
 *
 * **No `canMoveBack`, reason or id:** how Move back is offered is `DayWorkout.moved`'s docblock.
 */
export const moveWorkoutResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), fromDay: isoDaySchema, toDay: isoDaySchema }),
  z.object({ ok: z.literal(false), reason: z.enum(MOVE_WORKOUT_REFUSALS) }),
]);
export type MoveWorkoutResult = z.infer<typeof moveWorkoutResultSchema>;

/**
 * **Change the weekdays one athlete trains a program on** (Beta 1 spec K7; chunk 0 plan P25). The
 * weekdays are the whole new set, one to seven. **No effective day is sent:** the day it applies
 * from is the server's (`ProgramView`'s `days.from` states the rule). `clientId` is one attempt,
 * recorded on the weekday rows it stamps, by which a retry is recognised; what a retry answers once
 * those rows are soft-deleted or purged is a stated bound (below).
 */
export const changeDaysSchema = z.object({
  clientId: lowerCaseUuidSchema,
  profilePublicId: lowerCaseUuidSchema,
  programPublicId: lowerCaseUuidSchema,
  weekdays: athleteWeekdaysSchema,
});
export type ChangeDays = z.infer<typeof changeDaysSchema>;

/**
 * What `changeDays` answers: the weekdays it **added** and **dropped**, each Monday first and either
 * possibly empty, never one in both, and **`from`**, the day the change applies from (the later of
 * its effective day and the athlete's start, as `ProgramView`'s `days.from`). Sending the set in
 * effect answers both lists empty and writes nothing.
 *
 * **All or nothing** (chunk 0 plan P24): when an added weekday would make a workout regularly due
 * on a day a move already lands it on, the whole change is refused `already_on_day`, and nothing is
 * written. What a replay answers once its rows have been soft-deleted or purged is a stated bound
 * in the spec, beside RG22 (spec § Delta 6, decision 7).
 */
export const changeDaysResultSchema = z.discriminatedUnion('ok', [
  z
    .object({
      ok: z.literal(true),
      added: weekdayListSchema,
      dropped: weekdayListSchema,
      from: isoDaySchema,
    })
    .refine((result) => result.added.every((day) => !result.dropped.includes(day)), {
      message: 'a weekday is added or dropped, never both',
    }),
  z.object({ ok: z.literal(false), reason: z.enum(CHANGE_DAYS_REFUSALS) }),
]);
export type ChangeDaysResult = z.infer<typeof changeDaysResultSchema>;

/**
 * **One prescribed weight to check before it is stored** (chunk 9 plan R19): the card, the slot, the
 * number and unit, and the athletes it was compared for, the `far` ones first. An athlete whose last
 * weight is `near` is never sent. `keptWeight` (`./kept-weights`) makes the entry that keeps it.
 *
 * - `far`: `last` is the heaviest weight they logged on their latest day with one to compare, in the
 *   unit they logged it, with that day. `inTargetUnit` is the same weight in the prescribed weight's
 *   unit, rounded to `CONVERTED_WEIGHT_DECIMALS` for showing, and is there only when the units differ.
 * - `no_history`: nothing they logged can be compared, so there is no weight to show.
 *
 * It names athletes and what they lifted, so it goes to no log and no error report. What a weight
 * counts (`LOAD_BASES`) is not sent yet: no stored row says it. It is an additive key (ADR 0010 §2).
 */
export const checkWeightSchema = z.object({
  prescriptionClientId: lowerCaseUuidSchema,
  slot: quantitySlotSchema,
  value: quantityValueSchema,
  unit: z.enum(MASS_UNITS),
  athletes: z
    .array(
      z.discriminatedUnion('outcome', [
        z.object({
          outcome: z.literal(WEIGHT_OUTCOME.far),
          profilePublicId: lowerCaseUuidSchema,
          name: athleteLabelSchema,
          last: z.object({
            value: quantityValueSchema,
            unit: z.enum(MASS_UNITS),
            day: isoDaySchema,
            inTargetUnit: z.number().min(0).optional(),
          }),
        }),
        z.object({
          outcome: z.literal(WEIGHT_OUTCOME.no_history),
          profilePublicId: lowerCaseUuidSchema,
          name: athleteLabelSchema,
        }),
      ]),
    )
    .min(1)
    .max(MAX_HOUSEHOLD_ATHLETES),
});
export type CheckWeight = z.infer<typeof checkWeightSchema>;

/**
 * What `saveWorkout` answers. **`check_weights` means nothing was saved**: `weights` are the new or
 * changed ones far above an assigned athlete's last (each entry also names who had nothing to compare
 * with). The person fixes a number or keeps it, and the next save sends what they kept as
 * `keptWeights`. Answered only to a save that sent that list, and only when nothing else refuses it.
 */
export const saveWorkoutResultSchema = z.union([
  z.object({ ok: z.literal(true), workoutPublicId: lowerCaseUuidSchema }),
  z.object({ ok: z.literal(false), reason: programRefusalSchema }),
  z.object({
    ok: z.literal(false),
    reason: z.literal(CHECK_WEIGHTS),
    weights: z.array(checkWeightSchema).min(1),
  }),
]);
export type SaveWorkoutResult = z.infer<typeof saveWorkoutResultSchema>;

/**
 * **A weight to check before someone starts, or starts again** (R20): the same entry, with where it
 * sits, because the person is not in that workout's editor. Here `no_history` alone makes an entry
 * too, so one may have no `far` athlete. It names athletes and what they lifted: no log, no error
 * report.
 */
export const checkProgramWeightSchema = checkWeightSchema.extend({
  programName: programNameSchema,
  workoutPublicId: lowerCaseUuidSchema,
  workoutName: workoutNameSchema,
  itemName: movementLabelSchema,
});
export type CheckProgramWeight = z.infer<typeof checkProgramWeightSchema>;

/**
 * What `putOn` answers. **`check_weights` means nobody was put on**: `weights` are the program's that
 * are far above an athlete's last, or that an athlete has nothing to compare with, for those it would
 * newly put on. Someone already on it, or kept on from today, is not compared. Last of its refusals,
 * and only for a request that sent `keptWeights`.
 */
export const putOnResultSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: programRefusalSchema }),
  z.object({
    ok: z.literal(false),
    reason: z.literal(CHECK_WEIGHTS),
    weights: z.array(checkProgramWeightSchema).min(1),
  }),
]);
export type PutOnResult = z.infer<typeof putOnResultSchema>;

/**
 * **Restore an athlete**: the archive body (`athleteActionSchema`), and the weights kept (R20). No
 * list means "do not check", which is what Undo sends. Its answer is the page's `ActionState`, whose
 * `checkWeights` lists the weights of every program the athlete is on as of today or starting later,
 * and means they are still archived. An athlete who is not archived is never checked. A form sends the
 * list as text (`./kept-weights-form`).
 */
export const restoreAthleteSchema = athleteActionSchema.extend({
  keptWeights: keptProgramWeightsSchema.optional(),
});
export type RestoreAthlete = z.infer<typeof restoreAthleteSchema>;

/**
 * **Renaming an item a group made** (`MOV-1`; Beta 1 G1b chunk 8, PR 8.5): the input and the answer.
 * The writer is `renameHouseholdMovement` (`packages/db/src/writers/program/movement-rename.ts`), which
 * says what each answer means in order. The screen and its action are PR 8.6.
 *
 * Checked against ADR 0010: a planning write (§1, online only); every refusal is a domain word or one
 * of the transport's two (`TRANSPORT_REFUSALS`); a replay is recognised by state (§5), so the input needs
 * no `clientId`. It answers the first success again while the name is unchanged since; after a change to
 * another name it is `stale`, and after a change back it is a new rename.
 */
export const movementRenameSchema = z.object({
  movementPublicId: lowerCaseUuidSchema,
  /** The rule a new item's name is held to (`newItemSchema`), so a rename can store nothing an add cannot. */
  name: newItemSchema.shape.name,
  /** The name the person saw when they opened the form, sent back untouched. */
  seenName: z.string().max(MOVEMENT_SEEN_NAME_MAX),
});
export type MovementRename = z.infer<typeof movementRenameSchema>;

/**
 * What a rename answers. `previousName` is the name the caller saw, which an Undo sends back as `name`.
 * ⚠️ Two limits on that Undo: a `previousName` that today's name rule refuses ("Old, name") answers
 * `invalid`; and when the item already had the new name (a replay, or two people choosing it), nothing
 * was replaced by this call.
 */
export const movementRenameResultSchema = z.union([
  z.object({
    ok: z.literal(true),
    publicId: lowerCaseUuidSchema,
    name: z.string(),
    previousName: z.string(),
  }),
  z.object({ ok: z.literal(false), reason: z.enum(MOVEMENT_RENAME_REFUSALS) }),
  z.object({
    ok: z.literal(false),
    reason: z.enum(MOVEMENT_RENAME_CONFLICTS),
    conflictName: z.string(),
  }),
]);
export type MovementRenameResult = z.infer<typeof movementRenameResultSchema>;

// The transport's refusals must be reasons this result can carry, or `enterMutation`'s answer would
// not type as one. Checked at compile time.
TRANSPORT_REFUSALS satisfies Record<string, (typeof MOVEMENT_RENAME_REFUSALS)[number]>;
