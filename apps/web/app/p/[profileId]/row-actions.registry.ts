import { TRANSPORT_REFUSALS } from '@mat-plan/shared';

import { ACTION_SCOPE, type ActionRegistry } from './mutating-actions';

/**
 * The day page's writes in the boundary matrices (FAM-1 steps 12b, 12d and 15c; the extras, Beta 1
 * G1 chunk 2w 2w8). Each speaks the
 * FAM-1 contract (`TRANSPORT_REFUSALS`: no session is `not_found`, the limiter is `retry`).
 *
 * - **All eight are household-addressed**, as Put on and Take off are
 *   (`app/programs/actions.registry.ts`): each body carries an athlete id, but the action resolves
 *   no athlete itself, so the matrix drives a DAL scope miss, and the module's test hands each one
 *   another household's athlete id (`write-path.md` invariant 13).
 * - **The four row writes moved here from `profile` at PERF-3 2a.** They no longer call
 *   `getProfileByPublicId`: the day DAL resolves the household once and checks the athlete in it
 *   (`lib/dal/day/row-scope.ts`), where the wrong-household refusal is now proved
 *   (`lib/dal/day/row-scope.test.ts`, `lib/dal/day/day.test.ts`).
 * - **Program order (15c)**: lane P's writer (`lockAthletes`) is the one check of the athlete.
 */
export const ACTION_REGISTRY = {
  addExtraAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  amendRowAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  logRowAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  removeExtraAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  reorderProgramsAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  restoreExtraAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  retickRowAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  untickRowAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
} as const satisfies ActionRegistry;
