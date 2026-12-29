import { TRANSPORT_REFUSALS } from '@mat-plan/shared';

import { ACTION_SCOPE, type ActionRegistry } from '@/app/p/[profileId]/mutating-actions';

/**
 * The program builder's actions in the boundary matrices (FAM-1 steps 7a-i, 7a-ii and 15;
 * Move day, Beta 1 chunk 2w). Each speaks
 * the FAM-1 contract (`TRANSPORT_REFUSALS`: no session is `not_found`, the limiter is `retry`), and
 * each is household-scoped: the ids it carries are resolved inside the caller's household by lane P's
 * writer. Put on, Take off and Move day carry athlete ids too, and still resolve no profile through
 * `getProfileByPublicId`: the writer locks the household's athletes itself (`lockAthletes`).
 */
export const ACTION_REGISTRY = {
  createProgramAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  renameProgramAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  saveWorkoutAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  saveWeekAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  copyWorkoutAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  newItemAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  putOnAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  takeOffAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  moveWorkoutAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  copyStarterAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
} as const satisfies ActionRegistry;
