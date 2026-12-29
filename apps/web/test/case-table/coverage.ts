/**
 * **Every registered Server Action without a case, and why** (Beta 1 chunk 0, PR 6, P18).
 *
 * Coverage is by name: each action in `MUTATING_ACTIONS` is the function behind some case's
 * `action` on the real transport, or is listed here with a reason. Both, or neither, fails
 * (`real-runner.test.ts`, E5). **It is a floor:** it stops a new action landing with no case and no
 * stated reason, and says nothing about what a case proves. A case counts for its PRIMARY action
 * only; an action a case calls as a step is listed as one.
 */

export const WITHOUT_A_CASE_BECAUSE = {
  /** It takes `FormData` and previous state, not the contract's typed input. */
  form: 'a form action, outside the contract',
  /** It speaks the contract, and shipped in Beta 0 before the case table existed. */
  earlier: 'shipped before the case table',
  /** It has a contract of its own, outside the three action objects a case can name. */
  apart:
    'not a member of the case table’s action objects; its action and writer have their own tests',
  /** A case calls it to set up what it is about. */
  step: 'a step of another case',
  /**
   * Its cases are named by its plan and not written yet; the entry names them, and the PR that
   * writes them deletes it (the "never both" rule then fails if it stays).
   */
  owed: 'its cases are owed, named beside it',
} as const;

const { form, earlier, apart, step } = WITHOUT_A_CASE_BECAUSE;

export const WITHOUT_A_CASE: Readonly<Record<string, string>> = {
  // `app/p/[profileId]/actions.ts`
  logBodyweightAction: form,
  logLifeActivitiesAction: form,
  editBodyweightAction: form,
  editRoutineAction: form,
  editPracticeAction: earlier,
  // `app/p/[profileId]/clear-day-actions.ts`
  clearDayAction: earlier,
  restoreClearAction: earlier,
  // `app/p/profile-actions.ts`
  renameAthleteAction: form,
  archiveAthleteAction: form,
  restoreAthleteAction: form,
  addAthleteAction: form,
  // `app/p/[profileId]/row-actions.ts`: `logRowAction` and `untickRowAction` have cases.
  amendRowAction: earlier,
  retickRowAction: earlier,
  addExtraAction: apart,
  removeExtraAction: apart,
  restoreExtraAction: apart,
  reorderProgramsAction: earlier,
  // `app/programs/actions.ts`
  createProgramAction: earlier,
  renameProgramAction: earlier,
  saveWorkoutAction: earlier,
  saveWeekAction: earlier,
  copyWorkoutAction: earlier,
  newItemAction: earlier,
  putOnAction: step,
  takeOffAction: earlier,
  // Not in `PROGRAM_ACTIONS` until the starter screen goes live (chunk 2w 2w11).
  copyStarterAction: apart,
  // `app/settings/movements/actions.ts`
  renameMovementAction: apart,
  // `app/setup-actions.ts`: `setupHouseholdAction` has cases (RG10, RG48).
  // `app/settings/actions.ts`: `renameHouseholdAction` has cases (rename-group, rename-group-stale).
};
