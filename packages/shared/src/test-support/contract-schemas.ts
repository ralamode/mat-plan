import type { z } from 'zod';

import { CURRENT_AUDIENCE_STATEMENT_VERSION } from '../audience-statement';
import { CATALOG_FIXTURE } from '../catalog/fixture';
import { catalogHowToOf, catalogHowToSchema, listedItemsSchema } from '../catalog/option';
import { ACTIVITY_TYPE_KEYS } from '../catalog-activity-types';
import {
  CLEAR_DAY_CONFIRM_WORD,
  clearDayResultSchema,
  clearDaySchema,
  clearEventSchema,
  DAY_CLEAR_REFUSAL,
  dayClearRefusalSchema,
  restoreClearResultSchema,
  restoreClearSchema,
} from '../clear-day-shapes';
import { addDays, WEEKDAYS } from '../day';
import {
  HIDE_REASON,
  hiddenAtSchema,
  hideEntriesSchema,
  hideReasonSchema,
  RESTORE_REASON,
  restoreHiddenSchema,
  restoreReasonSchema,
} from '../hide';
import {
  ASK_FOR_EXPORT_RESULTS,
  CHANGE_ROLE_RESULTS,
  groupPeopleMember,
  groupPeopleOwner,
  LEAVE_HOUSEHOLD_RESULTS,
  REMOVE_MEMBER_RESULTS,
} from '../group/fixtures';
import {
  askForExportResultSchema,
  askForExportSchema,
  changeRoleResultSchema,
  changeRoleSchema,
  groupPeopleForMemberSchema,
  groupPeopleForOwnerSchema,
  leaveHouseholdResultSchema,
  leaveHouseholdSchema,
  removeMemberResultSchema,
  removeMemberSchema,
} from '../group/shapes';
import {
  ADD_FORGOTTEN_SETS_RESULTS,
  AMEND_ACTIVITY_RESULTS,
  AMEND_UNPLANNED_SET_RESULTS,
  deletedRecordsForOwner,
  HIDE_ENTRIES_RESULTS,
  historyPageFirst,
  lastTimeDetailBlocks,
  lastTimeToday,
  LOG_ACTIVITY_RESULTS,
  LOG_UNPLANNED_SET_RESULTS,
  REMOVE_ITEM_NOTE_RESULTS,
  RESTORE_HIDDEN_RESULTS,
  SET_ITEM_NOTE_RESULTS,
} from '../history/fixtures';
import {
  recordCursorSchema,
  historyCursorSchema,
  historyPageSchema,
  loggedRecordSchema,
  lastTimeSchema,
  lastTimeDetailSchema,
  deletedRecordsSchema,
} from '../history/shapes';
import {
  addForgottenSetsSchema,
  forgottenSetResultSchema,
  addForgottenSetsResultSchema,
  logUnplannedSetSchema,
  logUnplannedSetResultSchema,
  logActivitySchema,
  logActivityResultSchema,
  amendUnplannedSetSchema,
  amendUnplannedSetResultSchema,
  amendActivitySchema,
  amendActivityResultSchema,
  setItemNoteSchema,
  setItemNoteResultSchema,
  removeItemNoteSchema,
  removeItemNoteResultSchema,
  hideEntriesResultSchema,
  restoreEntryResultSchema,
  restoreHiddenResultSchema,
} from '../history/writes';
import {
  bestsPullUps,
  movementHistoryGoblet,
  movementsLoggedTwo,
  weightSeriesThreeMonths,
} from '../progress/fixtures';
import {
  movementsCursorSchema,
  movementsLoggedSchema,
  movementHistoryCursorSchema,
  movementHistorySchema,
  bestsSchema,
  weightSeriesSchema,
} from '../progress/shapes';
import { activityMinutesSchema, itemNoteSchema, noteWordsSchema } from '../program/pieces';
import {
  editPracticeSchema,
  logPracticeSchema,
  PRACTICE_AMEND_REFUSAL,
  practiceAmendRefusalSchema,
  practiceAmendResultSchema,
} from '../practice-shapes';

import {
  assignDraftSchema,
  athleteLabelSchema,
  athleteWeekdaysSchema,
  copyDraftSchema,
  createProgramSchema,
  dayExtraSchema,
  keptProgramWeightSchema,
  keptProgramWeightsSchema,
  keptWeightSchema,
  liveWorkoutRefSchema,
  occurrenceSchema,
  occurrencesSchema,
  dayPlanSchema,
  lowerCaseUuidSchema,
  MOVE_REASON,
  moveReasonSchema,
  newItemSchema,
  nullableNoteSchema,
  ON_PROGRAM,
  onProgramSchema,
  prescribedQuantitiesSchema,
  prescribedQuantitySchema,
  prescribedTextSchema,
  programListSchema,
  programNameSchema,
  programOrderSchema,
  PROGRAM_REFUSAL,
  programRefSchema,
  programRefusalSchema,
  programViewSchema,
  quantityValueSchema,
  READ_VALUE_ORIGIN,
  readValueOriginSchema,
  renameProgramSchema,
  repsSchema,
  rowAmendSchema,
  ROW_REFUSAL,
  rowRefusalSchema,
  rowResultSchema,
  rowRetickSchema,
  rowUntickSchema,
  rowValuesSchema,
  rowWriteSchema,
  saveWorkoutSchema,
  setNumberSchema,
  slotLabelSchema,
  STARTER_SLUG,
  supersetGroupSchema,
  supersetSchema,
  takeOffSchema,
  targetRepsSchema,
  VALUE_ORIGIN,
  valueOriginSchema,
  valueOriginsSchema,
  weekDaysSchema,
  weekdayListSchema,
  weekDraftSchema,
  workoutDraftItemSchema,
  workoutDraftSchema,
  workoutNameSchema,
} from '../program';
import {
  familyProgram,
  FIXTURE_TODAY,
  fixtureIds,
  heavyADraft,
  programsList,
  todayTwoPrograms,
} from '../program/fixtures';
import {
  CHANGE_DAYS_RESULTS,
  COPY_STARTER_RESULTS,
  EXTRA_RESULTS,
  MOVE_WORKOUT_RESULTS,
  PUT_ON_RESULTS,
  ROW_RESULTS,
  SAVE_WORKOUT_RESULTS,
  SETUP_RESULTS,
} from '../program/fixtures/pending';
import { tolerantDayPlanSchema } from '../program/tolerant';
import {
  addExtraSchema,
  changeDaysResultSchema,
  changeDaysSchema,
  checkProgramWeightSchema,
  checkWeightSchema,
  copyStarterResultSchema,
  copyStarterSchema,
  extraResultSchema,
  householdNameSchema,
  movementRenameResultSchema,
  movementRenameSchema,
  renameHouseholdResultSchema,
  renameHouseholdSchema,
  moveWorkoutResultSchema,
  moveWorkoutSchema,
  putOnResultSchema,
  removeExtraSchema,
  restoreAthleteSchema,
  restoreExtraSchema,
  saveWorkoutResultSchema,
  setupHouseholdSchema,
  setupResultSchema,
  starterSlugSchema,
} from '../program/writes';
import { dayFactsSchema } from '../streak/facts';
import {
  CHANGE_EXCUSAL_RESULTS,
  dayFactsWorkLeft,
  EXCUSE_DAYS_RESULTS,
  excusalsOfOne,
  REVOKE_EXCUSAL_RESULTS,
  SET_HIDE_COUNTERS_RESULTS,
  SET_STREAK_POLICY_RESULTS,
  SET_TRAINING_ZONE_RESULTS,
  streakCalendarOwner,
  streakForOwner,
  streakSettingsOwner,
} from '../streak/fixtures';
import {
  dayVerdictSchema,
  athleteStreakSchema,
  streakForSchema,
  streakCalendarSchema,
  streakSettingsSchema,
  excusalsOfSchema,
  setTrainingZoneSchema,
  setTrainingZoneResultSchema,
  setStreakPolicySchema,
  setStreakPolicyResultSchema,
  setHideCountersSchema,
  setHideCountersResultSchema,
  excuseDaysSchema,
  excuseDaysResultSchema,
  changeExcusalSchema,
  changeExcusalResultSchema,
  revokeExcusalSchema,
  revokeExcusalResultSchema,
} from '../streak/shapes';
import { HOUSEHOLD_DEFAULT_NAME } from '../enums';
import { TRACKING_TYPE } from '../movements';
import { QUANTITY_SLOT } from '../quantity-slots';

/**
 * **The one registry of the contract's schemas** (Beta 1 chunk 0 plan, PR 2). Every schema the
 * contract exports is here once, with its class and an input it accepts. The read-shape proof
 * (`program/read-shapes.test.ts`) and the id-case table (`program/id-case.test.ts`) read it, so a
 * schema added to the contract is added here, and both reach it without an edit of their own.
 * `read-shapes.test.ts` fails on a contract export that is missing, on a module of this package
 * whose schemas are neither here nor on its list of those that are not the contract, and on a
 * `…ResultSchema` classed as anything but a result. (`value-origins.test.ts`'s strip test keeps its own two
 * writes: it needs a payload carrying origins at three depths, not an example.)
 *
 * - `read`: what a screen loads (a day, a program page, the Programs list).
 * - `input`: what an action takes.
 * - `result`: what an action answers.
 * - `piece`: a part the others are built from (a name, a quantity, a refusal word). The read
 *   proof holds pieces too, so a read registered as a piece by mistake is still held.
 *
 * Test support only: nothing in the package's exports imports this file.
 */

export type SchemaClass = 'read' | 'input' | 'result' | 'piece';

export type ContractSchema = {
  /** The export's own name, so a failure names the schema. */
  name: string;
  schema: z.ZodType;
  class: SchemaClass;
  /** A value the schema accepts. Where it holds an id, the id-case table reads it. */
  example: unknown;
};

/** The example values the registry and the contract's tests share: ids from the fixture world. */
export const EXAMPLE = {
  profile: fixtureIds.athlete('a1'),
  program: fixtureIds.program('p1'),
  workout: fixtureIds.workout('w2'),
  item: fixtureIds.item('grip'),
  entry: fixtureIds.entry(1),
  clientId: fixtureIds.entry(7001),
  day: FIXTURE_TODAY,
  laterDay: addDays(FIXTURE_TODAY, 2),
  hideToken: '2026-11-14T15:04:05.123456Z',
} as const;

const {
  profile: A_PROFILE,
  program: A_PROGRAM,
  workout: A_WORKOUT,
  item: AN_ITEM,
  entry: AN_ENTRY,
  clientId: A_CLIENT_ID,
  day: A_DAY,
  laterDay: A_LATER_DAY,
  hideToken: A_HIDE_TOKEN,
} = EXAMPLE;

/**
 * `value`, or a throw naming what the fixtures lack. A function, not a top-level `if`: this package
 * is `"sideEffects": false`, and `side-effect-free.test.ts` allows only declarations at top level.
 */
function present<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(what);
  return value;
}

const aPrescription = present(
  todayTwoPrograms.workouts
    .flatMap((workout) => workout.items)
    .find((item) => item.prescriptionPublicId)?.prescriptionPublicId ?? undefined,
  'today-two-programs has no live item',
);
const aCard = present(heavyADraft.items[0], 'heavy-a-draft has no card');
const aProgram = present(programsList[0], 'programs-list has no program');
const aHowTo = present(
  CATALOG_FIXTURE.map(({ slug }) => catalogHowToOf(CATALOG_FIXTURE, slug)).find(Boolean),
  'the test library has no movement with instructions',
);

const A_QUANTITY = { slot: QUANTITY_SLOT.primary, unit: 'lb', value: 25 } as const;
const aKeptWeight = {
  prescriptionClientId: aCard.prescriptionClientId,
  slot: QUANTITY_SLOT.primary,
  value: 200,
  unit: 'lb',
  athletes: [{ profilePublicId: EXAMPLE.profile, last: { value: 25, unit: 'lb' } }],
} as const;
const aKeptProgramWeight = { ...aKeptWeight, workoutPublicId: EXAMPLE.workout };
const AN_EXTRA = {
  itemPublicId: AN_ITEM,
  name: 'Grip',
  trackingType: TRACKING_TYPE.check,
  unit: null,
  entryPublicId: AN_ENTRY,
  sets: null,
  amount: null,
} as const;
const AN_OCCURRENCE = {
  programPublicId: A_PROGRAM,
  workoutPublicId: A_WORKOUT,
  name: 'Heavy A',
  programName: 'Spring',
  firstDueDay: A_DAY,
  onDay: A_LATER_DAY,
  reason: MOVE_REASON.travel,
  canMoveBack: true,
} as const;
const AN_UNTICK = { profilePublicId: A_PROFILE, day: A_DAY, entryPublicId: AN_ENTRY };

const AN_EXCUSAL = fixtureIds.excusal(1);
const A_NOTE = { itemKey: AN_ITEM, noteWords: 'Used the red kettlebell.', version: A_HIDE_TOKEN };
const EXCUSED_DAYS = { fromDay: A_DAY, toDay: A_DAY, excusalReason: MOVE_REASON.travel } as const;

export const CONTRACT_SCHEMAS: readonly ContractSchema[] = [
  // Reads
  { name: 'dayPlanSchema', schema: dayPlanSchema, class: 'read', example: todayTwoPrograms },
  // The `/program/tolerant` subpath: another build's day, read as `dayPlanSchema` reads it.
  {
    name: 'tolerantDayPlanSchema',
    schema: tolerantDayPlanSchema,
    class: 'read',
    example: todayTwoPrograms,
  },
  { name: 'programListSchema', schema: programListSchema, class: 'read', example: programsList },
  { name: 'programViewSchema', schema: programViewSchema, class: 'read', example: familyProgram },
  // What `GET /programs/items` and `GET /programs/how-to/[optionId]` answer.
  {
    name: 'listedItemsSchema',
    schema: listedItemsSchema,
    class: 'read',
    example: {
      options: [
        {
          publicId: AN_ITEM,
          owner: 'household',
          name: 'Grip',
          trackingType: TRACKING_TYPE.check,
          unitDefault: null,
          isBodyweight: false,
        },
      ],
    },
  },
  { name: 'catalogHowToSchema', schema: catalogHowToSchema, class: 'read', example: aHowTo },

  // Inputs
  // Also what the workout editor LOADS. Its `workoutClientId` and `prescriptionClientId` are the
  // editor's own stable keys (ADR 0007 Amendment 3), not a request's `clientId`.
  { name: 'workoutDraftSchema', schema: workoutDraftSchema, class: 'input', example: heavyADraft },
  { name: 'saveWorkoutSchema', schema: saveWorkoutSchema, class: 'input', example: heavyADraft },
  {
    name: 'weekDraftSchema',
    schema: weekDraftSchema,
    class: 'input',
    example: { programPublicId: A_PROGRAM, days: familyProgram.week },
  },
  {
    name: 'createProgramSchema',
    schema: createProgramSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, name: 'Spring' },
  },
  {
    name: 'renameProgramSchema',
    schema: renameProgramSchema,
    class: 'input',
    example: { programPublicId: A_PROGRAM, name: 'Spring' },
  },
  {
    name: 'newItemSchema',
    schema: newItemSchema,
    class: 'input',
    example: { name: 'Grip', trackingType: TRACKING_TYPE.check },
  },
  {
    name: 'assignDraftSchema',
    schema: assignDraftSchema,
    class: 'input',
    example: {
      programPublicId: A_PROGRAM,
      profilePublicIds: [A_PROFILE],
      from: A_DAY,
      weekdays: [...WEEKDAYS],
    },
  },
  {
    name: 'restoreAthleteSchema',
    schema: restoreAthleteSchema,
    class: 'input',
    example: { profileId: A_PROFILE, keptWeights: [aKeptProgramWeight] },
  },
  {
    name: 'takeOffSchema',
    schema: takeOffSchema,
    class: 'input',
    example: { programPublicId: A_PROGRAM, profilePublicId: A_PROFILE },
  },
  {
    name: 'programOrderSchema',
    schema: programOrderSchema,
    class: 'input',
    example: {
      profilePublicId: A_PROFILE,
      programPublicIds: [A_PROGRAM, fixtureIds.program('p2')],
    },
  },
  {
    name: 'copyDraftSchema',
    schema: copyDraftSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      workoutPublicId: A_WORKOUT,
      toProgramPublicId: A_PROGRAM,
      weekdays: [1],
      label: null,
    },
  },
  {
    name: 'copyStarterSchema',
    schema: copyStarterSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID },
  },
  {
    name: 'rowWriteSchema',
    schema: rowWriteSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      day: A_DAY,
      workoutPublicId: A_WORKOUT,
      prescriptionPublicId: aPrescription,
      set: 1,
      values: { quantities: [] },
    },
  },
  { name: 'rowUntickSchema', schema: rowUntickSchema, class: 'input', example: AN_UNTICK },
  {
    name: 'rowRetickSchema',
    schema: rowRetickSchema,
    class: 'input',
    example: { ...AN_UNTICK, hiddenAt: A_HIDE_TOKEN },
  },
  {
    name: 'rowAmendSchema',
    schema: rowAmendSchema,
    class: 'input',
    example: {
      profilePublicId: A_PROFILE,
      entryPublicId: AN_ENTRY,
      values: { quantities: [] },
      seenValues: { quantities: [] },
    },
  },
  {
    name: 'addExtraSchema',
    schema: addExtraSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      day: A_DAY,
      itemPublicId: AN_ITEM,
      sets: 1,
      amount: 2.5,
      unit: 'mi',
    },
  },
  {
    name: 'removeExtraSchema',
    schema: removeExtraSchema,
    class: 'input',
    example: { ...AN_UNTICK, clientId: A_CLIENT_ID },
  },
  {
    name: 'restoreExtraSchema',
    schema: restoreExtraSchema,
    class: 'input',
    example: { ...AN_UNTICK, clientId: A_CLIENT_ID },
  },
  {
    name: 'setupHouseholdSchema',
    schema: setupHouseholdSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      name: HOUSEHOLD_DEFAULT_NAME,
      audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
    },
  },
  {
    name: 'moveWorkoutSchema',
    schema: moveWorkoutSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      workoutPublicId: A_WORKOUT,
      firstDueDay: A_DAY,
      toDay: A_LATER_DAY,
      reason: MOVE_REASON.travel,
    },
  },
  {
    name: 'changeDaysSchema',
    schema: changeDaysSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      programPublicId: A_PROGRAM,
      weekdays: [1, 3, 5],
    },
  },
  {
    name: 'movementRenameSchema',
    schema: movementRenameSchema,
    class: 'input',
    example: { movementPublicId: AN_ITEM, name: 'Grip', seenName: 'Gripp' },
  },
  {
    name: 'renameHouseholdSchema',
    schema: renameHouseholdSchema,
    class: 'input',
    example: { name: 'Mat Rats', seenName: HOUSEHOLD_DEFAULT_NAME },
  },
  // Hiding and restoring named entries. No action takes either yet.
  {
    name: 'hideEntriesSchema',
    schema: hideEntriesSchema,
    class: 'input',
    example: { profilePublicId: A_PROFILE, day: A_DAY, entryPublicIds: [AN_ENTRY] },
  },
  {
    name: 'restoreHiddenSchema',
    schema: restoreHiddenSchema,
    class: 'input',
    example: {
      profilePublicId: A_PROFILE,
      day: A_DAY,
      hiddenAt: A_HIDE_TOKEN,
      entryPublicIds: [AN_ENTRY],
      keepInsteadOf: fixtureIds.entry(2),
    },
  },
  {
    name: 'logPracticeSchema',
    schema: logPracticeSchema,
    class: 'input',
    example: {
      activityKey: ACTIVITY_TYPE_KEYS.wrestling_practice,
      profileId: A_PROFILE,
      clientId: A_CLIENT_ID,
      day: A_DAY,
      minutes: '90',
    },
  },
  {
    name: 'editPracticeSchema',
    schema: editPracticeSchema,
    class: 'input',
    example: { profilePublicId: A_PROFILE, entryId: AN_ENTRY, value: '90', seenValue: 60 },
  },
  {
    name: 'clearDaySchema',
    schema: clearDaySchema,
    class: 'input',
    example: { profilePublicId: A_PROFILE, day: A_DAY, confirm: CLEAR_DAY_CONFIRM_WORD },
  },
  {
    name: 'restoreClearSchema',
    schema: restoreClearSchema,
    class: 'input',
    example: { profilePublicId: A_PROFILE, day: A_DAY, hiddenAt: A_HIDE_TOKEN },
  },

  // Results
  {
    name: 'rowResultSchema',
    schema: rowResultSchema,
    class: 'result',
    example: ROW_RESULTS.replayed,
  },
  {
    name: 'extraResultSchema',
    schema: extraResultSchema,
    class: 'result',
    example: EXTRA_RESULTS.added,
  },
  {
    name: 'copyStarterResultSchema',
    schema: copyStarterResultSchema,
    class: 'result',
    example: COPY_STARTER_RESULTS.created,
  },
  {
    name: 'setupResultSchema',
    schema: setupResultSchema,
    class: 'result',
    example: SETUP_RESULTS.created,
  },
  {
    name: 'moveWorkoutResultSchema',
    schema: moveWorkoutResultSchema,
    class: 'result',
    example: MOVE_WORKOUT_RESULTS.moved,
  },
  {
    name: 'changeDaysResultSchema',
    schema: changeDaysResultSchema,
    class: 'result',
    example: CHANGE_DAYS_RESULTS.changed,
  },
  {
    name: 'saveWorkoutResultSchema',
    schema: saveWorkoutResultSchema,
    class: 'result',
    example: SAVE_WORKOUT_RESULTS.checkWeights,
  },
  {
    name: 'putOnResultSchema',
    schema: putOnResultSchema,
    class: 'result',
    example: PUT_ON_RESULTS.checkWeights,
  },
  {
    name: 'movementRenameResultSchema',
    schema: movementRenameResultSchema,
    class: 'result',
    example: { ok: true, publicId: AN_ITEM, name: 'Grip', previousName: 'Gripp' },
  },
  {
    name: 'renameHouseholdResultSchema',
    schema: renameHouseholdResultSchema,
    class: 'result',
    example: { ok: false, reason: 'stale', current: 'Mat Rats' },
  },
  {
    name: 'practiceAmendResultSchema',
    schema: practiceAmendResultSchema,
    class: 'result',
    example: { ok: false, reason: PRACTICE_AMEND_REFUSAL.stale },
  },
  {
    name: 'clearDayResultSchema',
    schema: clearDayResultSchema,
    class: 'result',
    example: { ok: true, count: 3 },
  },
  {
    name: 'restoreClearResultSchema',
    schema: restoreClearResultSchema,
    class: 'result',
    example: { ok: true, restored: 2, keptHidden: 1 },
  },

  // Pieces
  { name: 'lowerCaseUuidSchema', schema: lowerCaseUuidSchema, class: 'piece', example: A_PROGRAM },
  { name: 'programNameSchema', schema: programNameSchema, class: 'piece', example: 'Spring' },
  { name: 'workoutNameSchema', schema: workoutNameSchema, class: 'piece', example: 'Heavy A' },
  {
    name: 'householdNameSchema',
    schema: householdNameSchema,
    class: 'piece',
    example: HOUSEHOLD_DEFAULT_NAME,
  },
  {
    name: 'starterSlugSchema',
    schema: starterSlugSchema,
    class: 'piece',
    example: STARTER_SLUG.daily_five,
  },
  { name: 'supersetGroupSchema', schema: supersetGroupSchema, class: 'piece', example: 'a' },
  { name: 'slotLabelSchema', schema: slotLabelSchema, class: 'piece', example: 'Morning' },
  { name: 'targetRepsSchema', schema: targetRepsSchema, class: 'piece', example: '8' },
  { name: 'athleteLabelSchema', schema: athleteLabelSchema, class: 'piece', example: 'Athlete' },
  { name: 'nullableNoteSchema', schema: nullableNoteSchema, class: 'piece', example: null },
  { name: 'prescribedTextSchema', schema: prescribedTextSchema, class: 'piece', example: '3 × 8' },
  { name: 'setNumberSchema', schema: setNumberSchema, class: 'piece', example: 1 },
  { name: 'repsSchema', schema: repsSchema, class: 'piece', example: 8 },
  { name: 'quantityValueSchema', schema: quantityValueSchema, class: 'piece', example: 25 },
  {
    name: 'prescribedQuantitySchema',
    schema: prescribedQuantitySchema,
    class: 'piece',
    example: A_QUANTITY,
  },
  {
    name: 'prescribedQuantitiesSchema',
    schema: prescribedQuantitiesSchema,
    class: 'piece',
    example: [A_QUANTITY],
  },
  {
    name: 'rowValuesSchema',
    schema: rowValuesSchema,
    class: 'piece',
    example: { reps: 8, quantities: [A_QUANTITY] },
  },
  {
    name: 'supersetSchema',
    schema: supersetSchema,
    class: 'piece',
    example: { group: 'a', order: 1 },
  },
  { name: 'onProgramSchema', schema: onProgramSchema, class: 'piece', example: ON_PROGRAM.yes },
  {
    name: 'moveReasonSchema',
    schema: moveReasonSchema,
    class: 'piece',
    example: MOVE_REASON.competition,
  },
  { name: 'weekdayListSchema', schema: weekdayListSchema, class: 'piece', example: [] },
  { name: 'athleteWeekdaysSchema', schema: athleteWeekdaysSchema, class: 'piece', example: [0] },
  { name: 'dayExtraSchema', schema: dayExtraSchema, class: 'piece', example: AN_EXTRA },
  {
    name: 'liveWorkoutRefSchema',
    schema: liveWorkoutRefSchema,
    class: 'piece',
    example: { programPublicId: A_PROGRAM, workoutPublicId: A_WORKOUT, name: 'Heavy A' },
  },
  { name: 'occurrenceSchema', schema: occurrenceSchema, class: 'piece', example: AN_OCCURRENCE },
  {
    name: 'occurrencesSchema',
    schema: occurrencesSchema,
    class: 'piece',
    example: [AN_OCCURRENCE],
  },
  {
    name: 'rowRefusalSchema',
    schema: rowRefusalSchema,
    class: 'piece',
    example: ROW_REFUSAL.closed_day,
  },
  {
    name: 'programRefusalSchema',
    schema: programRefusalSchema,
    class: 'piece',
    example: PROGRAM_REFUSAL.started,
  },
  {
    name: 'valueOriginSchema',
    schema: valueOriginSchema,
    class: 'piece',
    example: VALUE_ORIGIN.typed,
  },
  {
    name: 'readValueOriginSchema',
    schema: readValueOriginSchema,
    class: 'piece',
    example: READ_VALUE_ORIGIN.unknown,
  },
  {
    name: 'valueOriginsSchema',
    schema: valueOriginsSchema,
    class: 'piece',
    example: { reps: { origin: VALUE_ORIGIN.typed }, quantities: [] },
  },
  {
    name: 'workoutDraftItemSchema',
    schema: workoutDraftItemSchema,
    class: 'piece',
    example: aCard,
  },
  {
    name: 'keptWeightSchema',
    schema: keptWeightSchema,
    class: 'piece',
    example: aKeptWeight,
  },
  {
    name: 'keptProgramWeightSchema',
    schema: keptProgramWeightSchema,
    class: 'piece',
    example: aKeptProgramWeight,
  },
  {
    name: 'keptProgramWeightsSchema',
    schema: keptProgramWeightsSchema,
    class: 'piece',
    example: [aKeptProgramWeight],
  },
  {
    name: 'checkWeightSchema',
    schema: checkWeightSchema,
    class: 'piece',
    example: SAVE_WORKOUT_RESULTS.checkWeights.weights[0],
  },
  {
    name: 'checkProgramWeightSchema',
    schema: checkProgramWeightSchema,
    class: 'piece',
    example: PUT_ON_RESULTS.checkWeights.weights[0],
  },
  { name: 'weekDaysSchema', schema: weekDaysSchema, class: 'piece', example: familyProgram.week },
  {
    name: 'programRefSchema',
    schema: programRefSchema,
    class: 'piece',
    example: { programPublicId: aProgram.programPublicId, name: aProgram.name },
  },
  { name: 'hiddenAtSchema', schema: hiddenAtSchema, class: 'piece', example: A_HIDE_TOKEN },
  {
    name: 'hideReasonSchema',
    schema: hideReasonSchema,
    class: 'piece',
    example: HIDE_REASON.clear_day,
  },
  {
    name: 'restoreReasonSchema',
    schema: restoreReasonSchema,
    class: 'piece',
    example: RESTORE_REASON.slot_taken,
  },
  {
    name: 'practiceAmendRefusalSchema',
    schema: practiceAmendRefusalSchema,
    class: 'piece',
    example: PRACTICE_AMEND_REFUSAL.stale,
  },
  // One clear, as the day's read and the banner hold it.
  {
    name: 'clearEventSchema',
    schema: clearEventSchema,
    class: 'piece',
    example: { hiddenAt: A_HIDE_TOKEN, count: 3 },
  },
  {
    name: 'dayClearRefusalSchema',
    schema: dayClearRefusalSchema,
    class: 'piece',
    example: DAY_CLEAR_REFUSAL.closed_day,
  },
  // Beta 1 gate 2, F0 group 1: the streak (`/streak/facts`, `/streak/shapes`).
  { name: 'dayFactsSchema', schema: dayFactsSchema, class: 'piece', example: dayFactsWorkLeft },
  {
    name: 'dayVerdictSchema',
    schema: dayVerdictSchema,
    class: 'piece',
    example: { outcome: 'earned', finality: 'provisional', because: 'all_done' },
  },
  {
    name: 'athleteStreakSchema',
    schema: athleteStreakSchema,
    class: 'piece',
    example: present(streakForOwner.athletes[0], 'streak-for-owner has no athlete'),
  },
  { name: 'streakForSchema', schema: streakForSchema, class: 'read', example: streakForOwner },
  {
    name: 'streakCalendarSchema',
    schema: streakCalendarSchema,
    class: 'read',
    example: streakCalendarOwner,
  },
  {
    name: 'streakSettingsSchema',
    schema: streakSettingsSchema,
    class: 'read',
    example: streakSettingsOwner,
  },
  { name: 'excusalsOfSchema', schema: excusalsOfSchema, class: 'read', example: excusalsOfOne },
  {
    name: 'setTrainingZoneSchema',
    schema: setTrainingZoneSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, zone: 'America/New_York' },
  },
  {
    name: 'setTrainingZoneResultSchema',
    schema: setTrainingZoneResultSchema,
    class: 'result',
    example: SET_TRAINING_ZONE_RESULTS.saved,
  },
  {
    name: 'setStreakPolicySchema',
    schema: setStreakPolicySchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, profilePublicId: A_PROFILE, policy: 'daily_activity' },
  },
  {
    name: 'setStreakPolicyResultSchema',
    schema: setStreakPolicyResultSchema,
    class: 'result',
    example: SET_STREAK_POLICY_RESULTS.saved,
  },
  {
    name: 'setHideCountersSchema',
    schema: setHideCountersSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, profilePublicId: A_PROFILE, hidden: true },
  },
  {
    name: 'setHideCountersResultSchema',
    schema: setHideCountersResultSchema,
    class: 'result',
    example: SET_HIDE_COUNTERS_RESULTS.hidden,
  },
  {
    name: 'excuseDaysSchema',
    schema: excuseDaysSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, profilePublicId: A_PROFILE, ...EXCUSED_DAYS },
  },
  {
    name: 'excuseDaysResultSchema',
    schema: excuseDaysResultSchema,
    class: 'result',
    example: EXCUSE_DAYS_RESULTS.overlaps,
  },
  {
    name: 'changeExcusalSchema',
    schema: changeExcusalSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, excusalPublicId: AN_EXCUSAL, ...EXCUSED_DAYS },
  },
  {
    name: 'changeExcusalResultSchema',
    schema: changeExcusalResultSchema,
    class: 'result',
    example: CHANGE_EXCUSAL_RESULTS.saved,
  },
  {
    name: 'revokeExcusalSchema',
    schema: revokeExcusalSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, excusalPublicId: AN_EXCUSAL },
  },
  {
    name: 'revokeExcusalResultSchema',
    schema: revokeExcusalResultSchema,
    class: 'result',
    example: REVOKE_EXCUSAL_RESULTS.revoked,
  },
  // Beta 1 gate 2, F0 group 2: History, Last time, Progress and their writes.
  { name: 'activityMinutesSchema', schema: activityMinutesSchema, class: 'piece', example: 45 },
  {
    name: 'noteWordsSchema',
    schema: noteWordsSchema,
    class: 'piece',
    example: 'Used the red kettlebell.',
  },
  { name: 'itemNoteSchema', schema: itemNoteSchema, class: 'piece', example: A_NOTE },
  {
    name: 'recordCursorSchema',
    schema: recordCursorSchema,
    class: 'piece',
    example: { at: A_HIDE_TOKEN, publicId: AN_ENTRY },
  },
  {
    name: 'historyCursorSchema',
    schema: historyCursorSchema,
    class: 'piece',
    example: { day: A_DAY, after: { at: A_HIDE_TOKEN, publicId: AN_ENTRY } },
  },
  {
    name: 'historyPageSchema',
    schema: historyPageSchema,
    class: 'read',
    example: historyPageFirst,
  },
  {
    name: 'loggedRecordSchema',
    schema: loggedRecordSchema,
    class: 'piece',
    example: { kind: 'extra', sets: 3, amount: 10, unit: null },
  },
  { name: 'lastTimeSchema', schema: lastTimeSchema, class: 'read', example: lastTimeToday },
  {
    name: 'lastTimeDetailSchema',
    schema: lastTimeDetailSchema,
    class: 'read',
    example: lastTimeDetailBlocks,
  },
  {
    name: 'deletedRecordsSchema',
    schema: deletedRecordsSchema,
    class: 'read',
    example: deletedRecordsForOwner,
  },
  {
    name: 'movementsCursorSchema',
    schema: movementsCursorSchema,
    class: 'piece',
    example: { itemPublicId: AN_ITEM },
  },
  {
    name: 'movementsLoggedSchema',
    schema: movementsLoggedSchema,
    class: 'read',
    example: movementsLoggedTwo,
  },
  {
    name: 'movementHistoryCursorSchema',
    schema: movementHistoryCursorSchema,
    class: 'piece',
    example: present(movementHistoryGoblet.next, 'the history fixture has no next page'),
  },
  {
    name: 'movementHistorySchema',
    schema: movementHistorySchema,
    class: 'read',
    example: movementHistoryGoblet,
  },
  { name: 'bestsSchema', schema: bestsSchema, class: 'read', example: bestsPullUps },
  {
    name: 'weightSeriesSchema',
    schema: weightSeriesSchema,
    class: 'read',
    example: weightSeriesThreeMonths,
  },
  {
    name: 'addForgottenSetsSchema',
    schema: addForgottenSetsSchema,
    class: 'input',
    example: {
      profilePublicId: A_PROFILE,
      day: A_DAY,
      workoutPublicId: A_WORKOUT,
      sets: [
        {
          clientId: A_CLIENT_ID,
          prescriptionPublicId: AN_ITEM,
          set: 1,
          values: { reps: 10, quantities: [] },
        },
      ],
    },
  },
  {
    name: 'forgottenSetResultSchema',
    schema: forgottenSetResultSchema,
    class: 'result',
    example: { ok: false, reason: 'not_started' },
  },
  {
    name: 'addForgottenSetsResultSchema',
    schema: addForgottenSetsResultSchema,
    class: 'result',
    example: ADD_FORGOTTEN_SETS_RESULTS.each,
  },
  {
    name: 'logUnplannedSetSchema',
    schema: logUnplannedSetSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      day: A_DAY,
      sessionClientId: A_CLIENT_ID,
      itemPublicId: AN_ITEM,
      values: { reps: 10, quantities: [] },
    },
  },
  {
    name: 'logUnplannedSetResultSchema',
    schema: logUnplannedSetResultSchema,
    class: 'result',
    example: LOG_UNPLANNED_SET_RESULTS.logged,
  },
  {
    name: 'logActivitySchema',
    schema: logActivitySchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      day: A_DAY,
      activity: 'walk',
      minutes: null,
    },
  },
  {
    name: 'logActivityResultSchema',
    schema: logActivityResultSchema,
    class: 'result',
    example: LOG_ACTIVITY_RESULTS.logged,
  },
  {
    name: 'amendUnplannedSetSchema',
    schema: amendUnplannedSetSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      entryPublicId: AN_ENTRY,
      values: { reps: 10, quantities: [] },
    },
  },
  {
    name: 'amendUnplannedSetResultSchema',
    schema: amendUnplannedSetResultSchema,
    class: 'result',
    example: AMEND_UNPLANNED_SET_RESULTS.saved,
  },
  {
    name: 'amendActivitySchema',
    schema: amendActivitySchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      entryPublicId: AN_ENTRY,
      minutes: 30,
      seenMinutes: null,
    },
  },
  {
    name: 'amendActivityResultSchema',
    schema: amendActivityResultSchema,
    class: 'result',
    example: AMEND_ACTIVITY_RESULTS.saved,
  },
  {
    name: 'setItemNoteSchema',
    schema: setItemNoteSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      sessionPublicId: AN_ENTRY,
      itemKey: AN_ITEM,
      noteWords: A_NOTE.noteWords,
      seenVersion: null,
    },
  },
  {
    name: 'setItemNoteResultSchema',
    schema: setItemNoteResultSchema,
    class: 'result',
    example: SET_ITEM_NOTE_RESULTS.saved,
  },
  {
    name: 'removeItemNoteSchema',
    schema: removeItemNoteSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      profilePublicId: A_PROFILE,
      sessionPublicId: AN_ENTRY,
      itemKey: AN_ITEM,
      seenVersion: A_HIDE_TOKEN,
    },
  },
  {
    name: 'removeItemNoteResultSchema',
    schema: removeItemNoteResultSchema,
    class: 'result',
    example: REMOVE_ITEM_NOTE_RESULTS.removed,
  },
  {
    name: 'hideEntriesResultSchema',
    schema: hideEntriesResultSchema,
    class: 'result',
    example: HIDE_ENTRIES_RESULTS.hidden,
  },
  {
    name: 'restoreEntryResultSchema',
    schema: restoreEntryResultSchema,
    class: 'result',
    example: { ok: false, reason: 'expired' },
  },
  {
    name: 'restoreHiddenResultSchema',
    schema: restoreHiddenResultSchema,
    class: 'result',
    example: RESTORE_HIDDEN_RESULTS.each,
  },
  // Beta 1 gate 2, F0 group 4: a group's people, and asking for an export.
  {
    name: 'groupPeopleForMemberSchema',
    schema: groupPeopleForMemberSchema,
    class: 'read',
    example: groupPeopleMember,
  },
  {
    name: 'groupPeopleForOwnerSchema',
    schema: groupPeopleForOwnerSchema,
    class: 'read',
    example: groupPeopleOwner,
  },
  {
    name: 'changeRoleSchema',
    schema: changeRoleSchema,
    class: 'input',
    example: {
      clientId: A_CLIENT_ID,
      membershipPublicId: fixtureIds.membership(1),
      role: 'member',
    },
  },
  {
    name: 'changeRoleResultSchema',
    schema: changeRoleResultSchema,
    class: 'result',
    example: CHANGE_ROLE_RESULTS.madeAdmin,
  },
  {
    name: 'removeMemberSchema',
    schema: removeMemberSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, membershipPublicId: fixtureIds.membership(1) },
  },
  {
    name: 'removeMemberResultSchema',
    schema: removeMemberResultSchema,
    class: 'result',
    example: REMOVE_MEMBER_RESULTS.removed,
  },
  {
    name: 'leaveHouseholdSchema',
    schema: leaveHouseholdSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, membershipPublicId: fixtureIds.membership(1) },
  },
  {
    name: 'leaveHouseholdResultSchema',
    schema: leaveHouseholdResultSchema,
    class: 'result',
    example: LEAVE_HOUSEHOLD_RESULTS.left,
  },
  {
    name: 'askForExportSchema',
    schema: askForExportSchema,
    class: 'input',
    example: { clientId: A_CLIENT_ID, profilePublicId: A_PROFILE },
  },
  {
    name: 'askForExportResultSchema',
    schema: askForExportResultSchema,
    class: 'result',
    example: ASK_FOR_EXPORT_RESULTS.asked,
  },
];

/** The registry's entries of one class. */
export const contractSchemasOf = (schemaClass: SchemaClass) =>
  CONTRACT_SCHEMAS.filter((entry) => entry.class === schemaClass);
