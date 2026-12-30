/**
 * 🔴 **The pinned lists the boundary matrices compare every Server Action module against** (DX-21
 * PR 1, plan `docs/plans/dx-21-action-boundary-tests.md` → "The pins and the binding's identity").
 *
 * Each list is a fact about an action that a PR could otherwise change in the module's own test or
 * registry, which every feature PR edits, and so loosen the proof without anyone reading why: mark
 * an action excluded, move it to a looser addressing, give it the bigger rate-limit budget, stop
 * replaying it, or bind a decoy writer. With the lists here, each of those is an edit to this file,
 * next to its reason.
 *
 * The comparisons live with the lists, not in the per-module tests: `describeActionMatrices`
 * (`test/action-matrix.ts`) checks the registry it is given against these, both ways, and the
 * merged checks in `app/p/[profileId]/mutating-actions.test.ts` and `action-wiring.test.ts` read the
 * same lists. This file is a verifier path (`.github/verifier-paths`): a change to it is the
 * maintainer's to approve. What each module may import is pinned beside it, in
 * `server-actions.json`.
 *
 * ⚠️ **One entry per line, SORTED, each with a trailing comment.** Two PRs that add one each then
 * insert on different lines, and the comment keeps the formatter from folding the array onto one.
 * Both sides are sorted before they are compared, so the order the modules are scanned in is not
 * pinned.
 */

/**
 * Actions excused from the matrices. Pinned EMPTY, the `ALLOWLIST` idiom: its only ever candidate
 * was the access gate's own action, which AUTH-1 1d deleted. Every future entry is an edit to this
 * line, read by a human.
 */
export const EXCLUDED_ACTIONS: readonly string[] = [];

/**
 * Actions addressed by the caller's LOGIN alone (no household yet), which the principal matrix drives
 * by their own rows (chunk 2w PR 2w1).
 */
export const PRINCIPAL_ACTIONS: readonly string[] = [
  'setupHouseholdAction', // chunk 2w 2w1, `app/setup-actions.ts`
];

/**
 * Actions that carry no `profileId` to make foreign: the household matrix drives each one's scope
 * miss through its DAL (PROF-1 a-1w).
 */
export const HOUSEHOLD_ACTIONS: readonly string[] = [
  'addAthleteAction', // PROF-1 a-1w, `app/p/profile-actions.ts`
  'addExtraAction', // chunk 2w 2w8, `row-actions.ts`: the day DAL checks the athlete
  'amendRowAction', // PERF-3 2a, `row-actions.ts`: the day DAL checks the athlete
  'copyStarterAction', // chunk 2w 2w10, `app/programs/actions.ts`
  'copyWorkoutAction', // FAM-1 7a-ii, `app/programs/actions.ts`
  'createProgramAction', // FAM-1 7a-i, `app/programs/actions.ts`
  'logRowAction', // PERF-3 2a, `row-actions.ts`: the day DAL checks the athlete
  'moveWorkoutAction', // Beta 1 chunk 2w 2w6, `app/programs/actions.ts`
  'newItemAction', // FAM-1 7a-ii, `app/programs/actions.ts`
  'putOnAction', // FAM-1 15, `app/programs/actions.ts`
  'removeExtraAction', // chunk 2w 2w8, `row-actions.ts`: the day DAL checks the athlete
  'renameHouseholdAction', // GROUP-1 PR 1, `app/settings/actions.ts`
  'renameMovementAction', // MOV-1, `app/settings/movements/actions.ts`
  'renameProgramAction', // FAM-1 7a-i, `app/programs/actions.ts`
  'reorderProgramsAction', // FAM-1 15c, `row-actions.ts`
  'restoreExtraAction', // chunk 2w 2w8, `row-actions.ts`: the day DAL checks the athlete
  'retickRowAction', // PERF-3 2a, `row-actions.ts`: the day DAL checks the athlete
  'saveWeekAction', // FAM-1 7a-ii, `app/programs/actions.ts`
  'saveWorkoutAction', // FAM-1 7a-i, `app/programs/actions.ts`
  'takeOffAction', // FAM-1 15, `app/programs/actions.ts`
  'untickRowAction', // PERF-3 2a, `row-actions.ts`: the day DAL checks the athlete
];

/**
 * Actions that enter with `ROW_WRITE_RATE_LIMIT` (600 per 5 minutes) in place of the default 120
 * (FAM-1 D23): the day page's row writes, from FAM-1 step 12b (and 12d's Change). A ✓ is one write,
 * and a parent logging two athletes' days passes the default.
 */
export const ROW_WRITE_LIMIT_ACTIONS: readonly string[] = [
  'addExtraAction', // chunk 2w 2w8, `row-actions.ts`: an extra logged
  'amendRowAction', // FAM-1 12d, `row-actions.ts`: a Change of a logged row's numbers
  'logRowAction', // FAM-1 12b, `row-actions.ts`: a ✓
  'removeExtraAction', // chunk 2w 2w8, `row-actions.ts`: an extra removed
  'restoreExtraAction', // chunk 2w 2w8, `row-actions.ts`: a removed extra put back
  'retickRowAction', // FAM-1 12b, `row-actions.ts`: a ✓ put back after an un-tick
  'untickRowAction', // FAM-1 12b, `row-actions.ts`: an un-tick
];

/**
 * Actions whose valid body carries a top-level `clientId`, so the matrix's replay row drives them:
 * the same body twice, one answer, the same id to the writer both times. Derived from each module's
 * valid bodies and compared with this list both ways, so an action that stops carrying an id, or
 * starts, is an edit here. There is no opt-out: an action with an idempotency key is replayed.
 */
export const REPLAYED_ACTIONS: readonly string[] = [
  'addAthleteAction', // PROF-1 a-1w, `app/p/profile-actions.ts`
  'addExtraAction', // chunk 2w 2w8, `row-actions.ts`
  'copyStarterAction', // chunk 2w 2w10, `app/programs/actions.ts`
  'copyWorkoutAction', // FAM-1 7a-ii, `app/programs/actions.ts`
  'createProgramAction', // FAM-1 7a-i, `app/programs/actions.ts`
  'logBodyweightAction', // `app/p/[profileId]/actions.ts`
  'logLifeActivitiesAction', // `app/p/[profileId]/actions.ts`
  'logRowAction', // FAM-1 12b, `row-actions.ts`
  'moveWorkoutAction', // Beta 1 chunk 2w 2w6, `app/programs/actions.ts`
  'removeExtraAction', // chunk 2w 2w8, `row-actions.ts`
  'restoreExtraAction', // chunk 2w 2w8, `row-actions.ts`
  'setupHouseholdAction', // chunk 2w 2w1, `app/setup-actions.ts`
];

/** A function that writes, as `[module specifier, export name]`. */
export type WriterPin = readonly [specifier: string, exportName: string];

/**
 * 🔴 **The functions that WRITE, per Server Action module** (keyed by its path under `apps/web/`).
 *
 * The bad-body row asserts none of these ran, and no other mocked export of their modules either;
 * the replay row asserts at least one of them ran on each call and that each one that ran was handed
 * the body's `clientId`. Pinned here rather than read from the bindings' `writers`, which a PR could
 * thin by binding a decoy.
 *
 * Functions, not modules: a module that holds a writer also holds reads (`@/lib/dal/profiles`
 * exports `getProfileByPublicId` beside `updateProfileRoutine`). The specifier is **the module the
 * test mocks**, which is not always one the action imports: setup's test keeps
 * `@/lib/dal/setup/setup` real and mocks `@mat-plan/db`, where the write happens.
 */
export const WRITER_FNS: Readonly<Record<string, readonly WriterPin[]>> = {
  'app/p/[profileId]/actions.ts': [
    ['@/lib/dal/entries', 'clearBodyweightEntry'],
    ['@/lib/dal/entries', 'clearPracticeEntry'],
    ['@/lib/dal/entries', 'editBodyweight'],
    ['@/lib/dal/entries', 'editPractice'],
    ['@/lib/dal/entries', 'logBodyweight'],
    ['@/lib/dal/entries', 'logCheckinEntries'],
    ['@/lib/dal/profiles', 'updateProfileRoutine'],
  ],
  'app/p/[profileId]/clear-day-actions.ts': [
    ['@/lib/dal/entries', 'clearDayEntries'],
    ['@/lib/dal/entries', 'restoreClearedDay'],
  ],
  'app/p/[profileId]/row-actions.ts': [
    ['@/lib/dal/day/day', 'addDayExtra'],
    ['@/lib/dal/day/day', 'amendDayRow'],
    ['@/lib/dal/day/day', 'logDayRow'],
    ['@/lib/dal/day/day', 'removeDayExtra'],
    ['@/lib/dal/day/day', 'restoreDayExtra'],
    ['@/lib/dal/day/day', 'retickDayRow'],
    ['@/lib/dal/day/day', 'untickDayRow'],
    ['@/lib/dal/program/writes', 'reorderHouseholdPrograms'],
  ],
  'app/p/profile-actions.ts': [
    ['@/lib/dal/profiles', 'archiveAthlete'],
    ['@/lib/dal/profiles', 'createAthlete'],
    ['@/lib/dal/profiles', 'renameAthlete'],
    ['@/lib/dal/profiles', 'restoreAthlete'],
  ],
  'app/programs/actions.ts': [
    ['@/lib/dal/program/writes', 'copyHouseholdStarter'],
    ['@/lib/dal/program/writes', 'copyHouseholdWorkout'],
    ['@/lib/dal/program/writes', 'createHouseholdProgram'],
    ['@/lib/dal/program/writes', 'moveHouseholdWorkout'],
    ['@/lib/dal/program/writes', 'newHouseholdItem'],
    ['@/lib/dal/program/writes', 'putOnHouseholdProgram'],
    ['@/lib/dal/program/writes', 'renameHouseholdProgram'],
    ['@/lib/dal/program/writes', 'saveHouseholdWeek'],
    ['@/lib/dal/program/writes', 'saveHouseholdWorkout'],
    ['@/lib/dal/program/writes', 'takeOffHouseholdProgram'],
  ],
  'app/settings/actions.ts': [['@/lib/dal/household-settings', 'renameCallersHousehold']],
  'app/settings/movements/actions.ts': [['@/lib/dal/program/own-items', 'renameOwnItem']],
  'app/setup-actions.ts': [['@mat-plan/db', 'setupHousehold']],
};
