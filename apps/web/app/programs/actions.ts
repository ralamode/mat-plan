'use server';

import * as Sentry from '@sentry/nextjs';
import {
  assignDraftSchema,
  CHECK_WEIGHTS,
  copyDraftSchema,
  createProgramSchema,
  newItemSchema,
  PROGRAM_REFUSAL,
  renameProgramSchema,
  saveWorkoutSchema,
  takeOffSchema,
  TRANSPORT_REFUSALS,
  WEEKDAYS,
  weekDraftSchema,
  weekExceedsDaySlots,
  weekRepeatsAWorkout,
} from '@mat-plan/shared';
import { copyStarterSchema, moveWorkoutSchema } from '@mat-plan/shared/program/writes';

import { enterMutation } from '@/app/p/mutation-entry';
import { getActiveLocalDay } from '@/lib/active-timezone';
import { refreshAssignment, refreshPrograms } from '@/lib/dal/program/revalidate';
import {
  copyHouseholdStarter,
  copyHouseholdWorkout,
  createHouseholdProgram,
  moveHouseholdWorkout,
  newHouseholdItem,
  putOnHouseholdProgram,
  renameHouseholdProgram,
  saveHouseholdWeek,
  saveHouseholdWorkout,
  takeOffHouseholdProgram,
  type ProgramAnswer,
} from '@/lib/dal/program/writes';

/**
 * The program builder's Server Actions (FAM-1 steps 7a-i, 7a-ii and 15): the six required members of
 * `ProgramActions`, Put on and Take off (step 15), and Move day (Beta 1 chunk 2w), assembled in `actions.contract.ts` (a
 * `'use server'` module exports only async functions). Each
 * is a PUBLIC endpoint, so each re-checks the boundary itself (AGENTS.md → Server conventions):
 *
 * 1. Sentry's wrapper, with NO options: headers and form data never reach a captured event (pinned
 *    by `app/pages-need-a-session.test.ts`).
 * 2. `enterMutation(TRANSPORT_REFUSALS)`: the session, then the limiter, refused in the contract's
 *    words (`not_found`, `retry`).
 * 3. The contract's own schema; anything else is `invalid`, and the DAL is not called.
 * 4. One DAL call, through the caller's household (`lib/dal/program/writes.ts`). Put on, Take
 *    off and Move day also read today HERE (`getActiveLocalDay`) and hand it down: the DAL and lane P's writers
 *    take the day as an argument, and the writer is the one check of `from` (today or tomorrow).
 * 5. On success only, the builder's pages are revalidated, and the answer is built field by field:
 *    never the writer's object as it stands, so a field a writer adds later does not reach the
 *    client by accident.
 *
 * Since 7b-i the program pages import `PROGRAM_ACTIONS`, so every action id is served. The day page
 * imports `moveWorkoutAction` alone: both pages' Move day is this one action.
 *
 * `copyStarterAction` (chunk 2w 2w10) is the one action here no page passes yet: the starter screen
 * is pending until 2w11, which wires it into `PROGRAM_ACTIONS` and `dayActions`.
 */

const INVALID = { ok: false, reason: PROGRAM_REFUSAL.invalid } as const;
/**
 * A week that names a workout twice on one day fails the schema, and is `once_per_day`, not
 * `invalid`, whatever else is wrong: the preview's fake and lane P's writer answer the same (C25),
 * and the builder reads it as "this page is stale" (`isStaleWeek`).
 */
const ONCE_PER_DAY = { ok: false, reason: PROGRAM_REFUSAL.once_per_day } as const;
const LIMIT_REACHED = { ok: false, reason: PROGRAM_REFUSAL.limit_reached } as const;

export async function createProgramAction(input: unknown): Promise<ProgramAnswer<'createProgram'>> {
  return await Sentry.withServerActionInstrumentation(
    'createProgramAction',
    async (): Promise<ProgramAnswer<'createProgram'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = createProgramSchema.safeParse(input);
      if (!parsed.success) return INVALID;
      const result = await createHouseholdProgram(parsed.data);
      if (!result.ok) return { ok: false, reason: result.reason };
      refreshPrograms();
      return { ok: true, programPublicId: result.programPublicId };
    },
  );
}

export async function renameProgramAction(input: unknown): Promise<ProgramAnswer<'renameProgram'>> {
  return await Sentry.withServerActionInstrumentation(
    'renameProgramAction',
    async (): Promise<ProgramAnswer<'renameProgram'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = renameProgramSchema.safeParse(input);
      if (!parsed.success) return INVALID;
      const result = await renameHouseholdProgram(parsed.data);
      if (!result.ok) return { ok: false, reason: result.reason };
      refreshPrograms();
      return { ok: true };
    },
  );
}

export async function saveWorkoutAction(draft: unknown): Promise<ProgramAnswer<'saveWorkout'>> {
  return await Sentry.withServerActionInstrumentation(
    'saveWorkoutAction',
    async (): Promise<ProgramAnswer<'saveWorkout'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = saveWorkoutSchema.safeParse(draft);
      if (!parsed.success) return INVALID;
      const result = await saveHouseholdWorkout(parsed.data);
      if (!result.ok) {
        // Nothing was saved, and the weights to look at come with the word (chunk 9 plan R19).
        if (result.reason === CHECK_WEIGHTS) {
          return { ok: false, reason: result.reason, weights: result.weights };
        }
        return { ok: false, reason: result.reason };
      }
      refreshPrograms();
      return { ok: true, workoutPublicId: result.workoutPublicId };
    },
  );
}

export async function saveWeekAction(draft: unknown): Promise<ProgramAnswer<'saveWeek'>> {
  return await Sentry.withServerActionInstrumentation(
    'saveWeekAction',
    async (): Promise<ProgramAnswer<'saveWeek'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = weekDraftSchema.safeParse(draft);
      // In the fake's order (C25, C35): a workout twice on a day, then a day past MAX_DAY_SLOTS.
      if (!parsed.success) {
        if (weekRepeatsAWorkout(draft)) return ONCE_PER_DAY;
        return weekExceedsDaySlots(draft) ? LIMIT_REACHED : INVALID;
      }
      const result = await saveHouseholdWeek(parsed.data);
      if (!result.ok) return { ok: false, reason: result.reason };
      refreshPrograms();
      return { ok: true };
    },
  );
}

export async function copyWorkoutAction(draft: unknown): Promise<ProgramAnswer<'copyWorkout'>> {
  return await Sentry.withServerActionInstrumentation(
    'copyWorkoutAction',
    async (): Promise<ProgramAnswer<'copyWorkout'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = copyDraftSchema.safeParse(draft);
      if (!parsed.success) return INVALID;
      const result = await copyHouseholdWorkout(parsed.data);
      if (!result.ok) return { ok: false, reason: result.reason };
      refreshPrograms();
      return { ok: true, workoutPublicId: result.workoutPublicId };
    },
  );
}

/**
 * A name that already names an item answers that item (`existed: true`), never a refusal. The
 * picker's pages are revalidated either way: a new item is a new row in every builder page's list.
 */
export async function newItemAction(input: unknown): Promise<ProgramAnswer<'newItem'>> {
  return await Sentry.withServerActionInstrumentation(
    'newItemAction',
    async (): Promise<ProgramAnswer<'newItem'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = newItemSchema.safeParse(input);
      if (!parsed.success) return INVALID;
      const result = await newHouseholdItem(parsed.data);
      if (!result.ok) return { ok: false, reason: result.reason };
      refreshPrograms();
      return {
        ok: true,
        itemPublicId: result.itemPublicId,
        name: result.name,
        trackingType: result.trackingType,
        existed: result.existed,
        owner: result.owner,
        unitDefault: result.unitDefault,
        isBodyweight: result.isBodyweight,
      };
    },
  );
}

/**
 * Put athletes on a program, from today or tomorrow (FAM-1 step 15). No check of `from` here: lane
 * P's writer refuses any other day as `invalid` against the same today (`writers/program/assign.ts`).
 *
 * ⚠️ **`invalid` unless all seven weekdays are sent, until chunk 2w's dated Put on deletes this
 * check** (chunk 0 plan P27). The schema takes one to seven, which is the final contract, but the
 * deployed writer puts an athlete on every weekday whatever it is sent, so a shorter list would be
 * accepted for days it does not get. Checked before the DAL, so nothing is read for it.
 */
export async function putOnAction(draft: unknown): Promise<ProgramAnswer<'putOn'>> {
  return await Sentry.withServerActionInstrumentation(
    'putOnAction',
    async (): Promise<ProgramAnswer<'putOn'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = assignDraftSchema.safeParse(draft);
      if (!parsed.success) return INVALID;
      if (parsed.data.weekdays.length !== WEEKDAYS.length) return INVALID;
      const result = await putOnHouseholdProgram(parsed.data, await getActiveLocalDay());
      if (!result.ok) {
        // Nobody was put on, and the weights to look at come with the word (chunk 9 plan R20).
        if (result.reason === CHECK_WEIGHTS) {
          return { ok: false, reason: result.reason, weights: result.weights };
        }
        return { ok: false, reason: result.reason };
      }
      refreshAssignment(parsed.data.profilePublicIds);
      return { ok: true };
    },
  );
}

/**
 * Take an athlete off a program (FAM-1 step 15). The answer's `lastDay` is the writer's (today, or
 * `null` when the start was removed), so the screen says what happened, never what the dates suggest
 * (C15).
 */
export async function takeOffAction(input: unknown): Promise<ProgramAnswer<'takeOff'>> {
  return await Sentry.withServerActionInstrumentation(
    'takeOffAction',
    async (): Promise<ProgramAnswer<'takeOff'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = takeOffSchema.safeParse(input);
      if (!parsed.success) return INVALID;
      const result = await takeOffHouseholdProgram(parsed.data, await getActiveLocalDay());
      if (!result.ok) return { ok: false, reason: result.reason };
      refreshAssignment([parsed.data.profilePublicId]);
      return { ok: true, lastDay: result.lastDay };
    },
  );
}

/**
 * Move day, and Move back (Beta 1 G1 chunk 2w, 2w6; spec P2, P3), for the program page and the day
 * card. The body says nothing of who moved it or of today: who moved it is never stored, and today is
 * read here. `fromDay` and `toDay` are the writer's, so the line after a move says where the workout
 * was and is, not what the screen believed. Both of its pages, the days included, are revalidated.
 */
export async function moveWorkoutAction(input: unknown): Promise<ProgramAnswer<'moveWorkout'>> {
  return await Sentry.withServerActionInstrumentation(
    'moveWorkoutAction',
    async (): Promise<ProgramAnswer<'moveWorkout'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = moveWorkoutSchema.safeParse(input);
      if (!parsed.success) return INVALID;
      const result = await moveHouseholdWorkout(parsed.data, await getActiveLocalDay());
      if (!result.ok) return { ok: false, reason: result.reason };
      refreshAssignment([parsed.data.profilePublicId]);
      return { ok: true, fromDay: result.fromDay, toDay: result.toDay };
    },
  );
}

/**
 * "Make an editable copy" of the starter (spec K11, O2; chunk 2w 2w10). **Not wired**: no page
 * passes it until 2w11. A second copy, from any tap, answers the household's copy with `existed:
 * true`, which is a success (K11), so the pages are revalidated on every success.
 */
export async function copyStarterAction(input: unknown): Promise<ProgramAnswer<'copyStarter'>> {
  return await Sentry.withServerActionInstrumentation(
    'copyStarterAction',
    async (): Promise<ProgramAnswer<'copyStarter'>> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = copyStarterSchema.safeParse(input);
      if (!parsed.success) return INVALID;
      const result = await copyHouseholdStarter(parsed.data);
      if (!result.ok) return { ok: false, reason: result.reason };
      refreshPrograms();
      return { ok: true, programPublicId: result.programPublicId, existed: result.existed };
    },
  );
}
