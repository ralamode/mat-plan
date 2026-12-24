import { TRANSPORT_REFUSALS } from '@mat-plan/shared';

import { ACTION_SCOPE, type ActionRegistry } from '@/app/p/[profileId]/mutating-actions';

/** The rename of a group's own exercise in the boundary matrices (`MOV-1`): household-scoped. */
export const ACTION_REGISTRY = {
  renameMovementAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
} as const satisfies ActionRegistry;
