import { TRANSPORT_REFUSALS } from '@mat-plan/shared';

import { ACTION_SCOPE, type ActionRegistry } from '@/app/p/[profileId]/mutating-actions';

/** The group's rename in the boundary matrices (`GROUP-1`): household-scoped, no profile to name. */
export const ACTION_REGISTRY = {
  renameHouseholdAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
} as const satisfies ActionRegistry;
