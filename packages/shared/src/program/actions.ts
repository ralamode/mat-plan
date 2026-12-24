import { z } from 'zod';

import { keyBySelf } from '../enums';
import type { TrackingType } from '../movements';
import type { SetupPublicRefusal } from '../setup-shapes';
import type { Unit } from '../units';
import type { RowAmend, RowRefusal, RowResult, RowRetick, RowUntick, RowWrite } from './day-shapes';
import type {
  AssignDraft,
  CopyDraft,
  CreateProgram,
  KeptProgramWeight,
  KeptWeight,
  NewItem,
  ProgramOrder,
  RenameProgram,
  SaveWorkout,
  TakeOff,
  WeekDraft,
} from './program-shapes';
import type {
  AddExtra,
  ChangeDays,
  ChangeDaysResult,
  CheckProgramWeight,
  CheckWeight,
  CopyStarter,
  CopyStarterResult,
  ExtraResult,
  MoveWorkout,
  MoveWorkoutResult,
  PutOnResult,
  RemoveExtra,
  RestoreExtra,
  SaveWorkoutResult,
  SetupHousehold,
  SetupResult,
} from './writes';

/**
 * The actions objects (FAM-1 plan §4): **the only way a screen writes.** A route mounts one screen
 * with the contract's data and one of these. The preview route passes in-memory fakes of both; a
 * production route passes the real actions it has, never a mix.
 *
 * **An optional member the wiring has not supplied is `undefined`, and the screen hides its
 * control.** The members marked `?` are the ones wired after the screen first ships.
 *
 * Every member resolves a typed result. None throws for a refusal.
 */

/**
 * Why a program write did not happen.
 *
 * `limit_reached` (contract change C35): the write would take the household's own items, a
 * program's workouts or a weekday's workouts past its cap (`MAX_HOUSEHOLD_ITEMS`,
 * `MAX_PROGRAM_WORKOUTS`, `MAX_DAY_SLOTS` in `./program-shapes`). Its own word, because `invalid`
 * reads as "something you typed is wrong" and a screen marks a field for it. A move answers it too, onto
 * a day that already holds the most moved workouts it may (RG03); a move home never does.
 *
 * **Beta 1's words (spec K12; chunk 0 plan, PR 2), appended after `retry`.** This docblock is the one
 * home for what each means; the guide links here and restates none of it. Each is answered by a
 * schedule write, as a program word, so `ROW_REFUSALS` gains none. The order a move checks them
 * in is below, not this list's.
 *
 * - `not_scheduled`: a move home, when the workout is no longer regularly due on its home day (its
 *   assignment, its weekday or the workout itself is gone from that day), so a move home never
 *   leaves it due on no day (RG45); and any move to a day outside the athlete's assignment
 *   (P56; spec § Delta 6, decision 5). A program word here; the row word of the same name is
 *   `ROW_REFUSALS`' and has its own rules (a ✓ on a day the workout is not due; `addExtra` on a day
 *   with no program).
 * - `already_on_day`: the day asked for already holds ANOTHER occurrence of the workout (a move, a
 *   move home, or one change of a Change days). A move to the day the occurrence is on already is
 *   not refused: it writes nothing and succeeds.
 * - `past_day`: a move to a day before today. The one exception is a move home to a missed
 *   workout's first due day, inside the window (`out_of_window`).
 * - `started`: a set of the occurrence is logged, live or un-ticked, on the day it is on now. A
 *   started occurrence stays: no further move, and no move home (RG19, RG38).
 * - `out_of_window`: the occurrence's first due day is further back than the missed-move window,
 *   counted from that day. Checked before `past_day`.
 * - `moved_home`: a replay of a move whose occurrence has since been moved home. Nothing changed
 *   (RG40).
 *
 * **A move further ahead than the day page opens (`MOVE_AHEAD_DAYS`, `./schedule`) has no word of
 * its own:** no screen offers one, so it is an input out of range and answers `invalid`, as does a
 * `firstDueDay` past that horizon. `out_of_window` is only the past side. (Sequencing thread,
 * 2026-12-01; spec P2 lists no word for it.)
 *
 * **The order a move is answered in** (chunk 0 plan P23), written here once. `decideMove`
 * (`./schedule-rules`) is steps 4 to 8; the first three are the caller's:
 *
 * 1. a transport's `not_found` or `retry` (`TRANSPORT_REFUSALS`);
 * 2. `invalid`: the input's shape (the schema). **Not the horizon:** that is step 5, after the
 *    replay lookup;
 * 3. `not_found` for an id that is not theirs: an athlete or a workout the caller's household does
 *    not hold, as for every write (ADR 0006). The workout names its program. **Ownership only:** an
 *    archived athlete or a hidden workout of theirs passes here, so a retry still finds its move at
 *    step 4; liveness is step 6's (a hidden workout or an archived athlete has no occurrence);
 * 4. **a replay:** a `clientId` already on one of that athlete and program's move rows answers that
 *    move's answer. It is looked up by `clientId`, never through what is due now, so a week edit
 *    that removed home after a move home still answers that move home's success (RG43), and a
 *    replay of an older move of an occurrence since moved home answers `moved_home` (RG40);
 * 5. `invalid`: the horizon, a `toDay` or a `firstDueDay` past today + `MOVE_AHEAD_DAYS`. **It
 *    follows the replay lookup** because today is the caller's local day (the time-zone cookie): a
 *    retry from a device whose day is one behind the first call's must still answer its receipt
 *    (§ Replay contract), not `invalid`. A new move is checked against it as before. **A move to the
 *    day the occurrence is already on stored nothing** (step 7), so it has no receipt to find: its
 *    retry across a day change is a new request and may answer `invalid` (nothing was written either
 *    time);
 * 6. `not_found`: no occurrence of the workout for that athlete on `firstDueDay`. **An occurrence
 *    with an active move row on that key exists whatever the week now says**, so a move home to a
 *    day the workout is no longer regularly due on gets past this step and answers
 *    `not_scheduled` (RG45), never `not_found`. With no active move row, it exists when the workout
 *    is regularly due on `firstDueDay`;
 * 7. a move to the day the occurrence (found at step 6) is already on: a success that writes
 *    nothing;
 * 8. P2's words: `started`, `out_of_window`, `past_day`, `not_scheduled`, `already_on_day`,
 *    `limit_reached`.
 *
 * Held out on purpose (spec Delta 2), and kept out by the pinned list in `shapes.test.ts`:
 * `reason_required`, `undo_expired`, `changed_elsewhere`, `logged_after`.
 */
export const PROGRAM_REFUSALS = [
  'name_taken',
  'invalid',
  'not_found',
  'once_per_day',
  'limit_reached',
  'retry',
  'not_scheduled',
  'already_on_day',
  'past_day',
  'started',
  'out_of_window',
  'moved_home',
] as const;
export type ProgramRefusal = (typeof PROGRAM_REFUSALS)[number];
export const programRefusalSchema = z.enum(PROGRAM_REFUSALS);
export const PROGRAM_REFUSAL = keyBySelf(PROGRAM_REFUSALS);

/**
 * **The words a move answers** (chunk 0 plan P40, P60): the transport's two, `invalid`, and the
 * ones the order above reaches. `moveWorkoutResultSchema`'s `reason` is this list, so a screen
 * indexes a `Record` of lines with no cast and no default. Adding a word is additive on the wire
 * (ADR 0010 §2) and a deliberate compile break for that `Record`. What answers each is
 * `./schedule-rules`' `decideMove`.
 */
export const MOVE_WORKOUT_REFUSALS = [
  'not_found',
  'retry',
  'invalid',
  'started',
  'out_of_window',
  'past_day',
  'not_scheduled',
  'already_on_day',
  'limit_reached',
  'moved_home',
] as const satisfies readonly ProgramRefusal[];
export type MoveWorkoutRefusal = (typeof MOVE_WORKOUT_REFUSALS)[number];

/**
 * **The words a Change days answers** (P40, P60): the transport's two, `invalid`, and
 * `already_on_day` (the whole change refused). `changeDaysResultSchema`'s `reason` is this list.
 * What answers each is `./schedule-rules`' `decideChangeDays`.
 */
export const CHANGE_DAYS_REFUSALS = [
  'not_found',
  'retry',
  'invalid',
  'already_on_day',
] as const satisfies readonly ProgramRefusal[];
export type ChangeDaysRefusal = (typeof CHANGE_DAYS_REFUSALS)[number];

/**
 * **What comparing one prescribed weight with one athlete's last found** (chunk 9 plan R19): not far
 * above it, far above it, or no logged weight to compare with. One vocabulary for every write that
 * checks; each says which outcomes make it ask (`./weight-check`). `near` is never sent.
 */
export const WEIGHT_OUTCOMES = ['near', 'far', 'no_history'] as const;
export type WeightOutcome = (typeof WEIGHT_OUTCOMES)[number];
export const WEIGHT_OUTCOME = keyBySelf(WEIGHT_OUTCOMES);

/**
 * **Nothing was stored, and these weights need a look first** (R19, R20): the workout save's word, and
 * Put on's. Not in `PROGRAM_REFUSALS`: it comes with the weights, and only a write that checks can
 * answer it.
 */
export const CHECK_WEIGHTS = 'check_weights';

/**
 * **Keep a weight as the note showed it**: the entry a screen sends back in `keptWeights`, for the
 * workout save.
 */
export function keptWeight(shown: CheckWeight): KeptWeight {
  const { prescriptionClientId, slot, value, unit, athletes } = shown;
  return {
    prescriptionClientId,
    slot,
    value,
    unit,
    athletes: athletes.map((athlete) => ({
      profilePublicId: athlete.profilePublicId,
      last:
        athlete.outcome === WEIGHT_OUTCOME.far
          ? { value: athlete.last.value, unit: athlete.last.unit }
          : null,
    })),
  };
}

/** The same for Put on and Restore, whose entries name the workout. */
export const keptProgramWeight = (shown: CheckProgramWeight): KeptProgramWeight => ({
  ...keptWeight(shown),
  workoutPublicId: shown.workoutPublicId,
});

/** What a program write resolves to: `{ ok: true }` plus what it made, or a typed refusal. */
export type ProgramResult<T extends object = object> =
  ({ ok: true } & T) | { ok: false; reason: ProgramRefusal };

/**
 * **What a transport answers before the action's own work starts**, in the contract's words. A
 * transport is whatever carries a call to an action: the web app's Server Actions today
 * (`enterMutation`, `apps/web/app/p/mutation-entry.ts`), an API route later. Each one checks the
 * caller, then the rate limit, then hands the input to the schema; these are the two refusals that
 * can come out of the first two checks.
 *
 * - **No session answers `not_found`**, the same answer as an id from another household and an id
 *   that does not exist. A caller must not be able to tell the three apart (ADR 0006: 404, never
 *   403), so there is no "signed out" or "forbidden" member in any refusal list, and none may be
 *   added for this.
 * - **Over the rate limit answers `retry`.** The limit is checked before the input is parsed and
 *   before anything is read or written, so nothing happened and the same `clientId` may be sent
 *   again.
 *
 * Both words are members of `PROGRAM_REFUSALS`, of `ROW_REFUSALS` and of `SETUP_PUBLIC_REFUSALS`
 * (the `satisfies` below is that check), so one refusal value is a valid `ProgramResult`, a valid
 * `RowResult` and a valid `SetupResult`.
 *
 * An input the schema refuses is the action's own answer, after these: `invalid` for a program
 * write and for setup, `bad_value` for a row write.
 */
export const TRANSPORT_REFUSALS = {
  noSession: 'not_found',
  rateLimited: 'retry',
} as const satisfies Record<string, ProgramRefusal & RowRefusal & SetupPublicRefusal>;

/** A transport's refusal: assignable to every `ProgramResult`, to `RowResult` and to `SetupResult`. */
export type TransportRefusal = {
  ok: false;
  reason: (typeof TRANSPORT_REFUSALS)[keyof typeof TRANSPORT_REFUSALS];
};

/**
 * Each member's input has a schema in `./program-shapes` (`createProgramSchema`,
 * `renameProgramSchema`, `saveWorkoutSchema`, `weekDraftSchema`, `copyDraftSchema`, `newItemSchema`,
 * `assignDraftSchema`, `takeOffSchema`). A fake and a real action both parse with it and answer
 * `invalid` when it fails, so a screen sees the same refusal on the preview route and in production.
 */
export interface ProgramActions {
  /** A program is created by naming it. `clientId` is one create attempt; a retry reuses it. */
  createProgram(input: CreateProgram): Promise<ProgramResult<{ programPublicId: string }>>;
  renameProgram(input: RenameProgram): Promise<ProgramResult>;
  /**
   * Parsed by `saveWorkoutSchema`: the draft, with a name. **With `keptWeights`, the save asks before
   * it stores a weight far above an athlete's last** (`saveWorkoutResultSchema`, `./writes`): the
   * check is last in the refusal order and before any write.
   */
  saveWorkout(draft: SaveWorkout): Promise<SaveWorkoutResult>;
  saveWeek(draft: WeekDraft): Promise<ProgramResult>;
  copyWorkout(draft: CopyDraft): Promise<ProgramResult<{ workoutPublicId: string }>>;
  /**
   * A name that already names an item selects that item: `existed` is true, and `name` and
   * `trackingType` are the item's own, not what was typed.
   *
   * **"Already names an item" is the picker's rule, the same on the server as in the picker**
   * (`existingItem` in `./pieces`): the typed name has the same key as an item's name (`push ups`
   * is Push-ups), or the same key as one of its aliases (`RDL` is Romanian Deadlift). Either selects
   * that item. It is never a refusal and never a second item: a household must not end up with an
   * item called "RDL" beside Romanian Deadlift because a stale page or a direct call got past the
   * picker, which withholds "add as new" for both cases.
   *
   * `name` is on every success, so the caller shows the stored name without looking it up: the item
   * may not be in the list the page loaded, and the typed text is not the stored name (`' rdl '`).
   */
  newItem(input: NewItem): Promise<
    ProgramResult<{
      itemPublicId: string;
      name: string;
      trackingType: TrackingType;
      existed: boolean;
      /**
       * CAT-3 PR 2 (Q6): whose item it is (the option's own two-word owner, never an id), its unit and
       * whether it is bodyweight, so a caller can show an item the page did not list without a read.
       */
      owner: 'catalog' | 'household';
      unitDefault: Unit | null;
      isBodyweight: boolean;
    }>
  >;
  /**
   * **With `keptWeights`, it asks before anyone starts** (`putOnResultSchema`, `./writes`), about the
   * weights far above an athlete's last and those they have nothing to compare with.
   */
  putOn?(draft: AssignDraft): Promise<PutOnResult>;
  /**
   * Resolves what it did, so the screen can say it truthfully (`takeOffSchema` has the rule):
   * `lastDay` is the day the athlete stays on through (today), or `null` when the start was removed
   * and they were never on it. A start dated today can be either, so the screen cannot tell from
   * `since` alone. A repeat of a Take off that removed the start answers `lastDay: null` again.
   */
  takeOff?(input: TakeOff): Promise<ProgramResult<{ lastDay: string | null }>>;
  /**
   * Beta 1's members (chunk 0 plan § Who calls what; PR 8b): each parses with its schema in
   * `./writes`, and a move is decided by `decideMove` (`./schedule-rules`) after the caller's
   * ownership check.
   */
  moveWorkout?(input: MoveWorkout): Promise<MoveWorkoutResult>;
  changeDays?(input: ChangeDays): Promise<ChangeDaysResult>;
  copyStarter?(input: CopyStarter): Promise<CopyStarterResult>;
}

export interface DayActions {
  logRow(input: RowWrite): Promise<RowResult>;
  /** Resolves with the `hiddenAt` token a re-tick needs. */
  untickRow(input: RowUntick): Promise<RowResult>;
  retickRow(input: RowRetick): Promise<RowResult>;
  amendRow?(input: RowAmend): Promise<RowResult>;
  /**
   * Resolves a `ProgramResult`, not a `RowResult`: a reorder touches no entry, so it has no
   * `entryPublicId` to answer with, and its refusals are the program writers'. A list that is not a
   * permutation of the athlete's `currentPrograms` answers `invalid`.
   */
  reorderPrograms?(input: ProgramOrder): Promise<ProgramResult>;
  /** Beta 1's (§ Who calls what): an extra's three writes answer `ExtraResult`, in row words (K9). */
  addExtra?(input: AddExtra): Promise<ExtraResult>;
  removeExtra?(input: RemoveExtra): Promise<ExtraResult>;
  restoreExtra?(input: RestoreExtra): Promise<ExtraResult>;
  /** The move toast's Move back (lane L): the same write as `ProgramActions.moveWorkout`. */
  moveWorkout?(input: MoveWorkout): Promise<MoveWorkoutResult>;
  /** The not-on-a-program page's "Try the starter": the same write as `ProgramActions.copyStarter`. */
  copyStarter?(input: CopyStarter): Promise<CopyStarterResult>;
}

/**
 * **The setup screen's one write** (K13; chunk 0 plan P61). Required, unlike every other member:
 * the screen has nothing else to do, so a route that mounts it has wired this.
 */
export interface SetupActions {
  setupHousehold(input: SetupHousehold): Promise<SetupResult>;
}
