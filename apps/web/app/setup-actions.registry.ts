import { TRANSPORT_REFUSALS } from '@mat-plan/shared';

import { ACTION_SCOPE, type ActionRegistry } from '@/app/p/[profileId]/mutating-actions';

/**
 * Household setup's action in the boundary matrices (chunk 2w, PR 2w1). It speaks the FAM-1
 * contract (`TRANSPORT_REFUSALS`), and it is addressed by the caller's LOGIN alone
 * (`ACTION_SCOPE.principal`): the caller has no household yet, and the body names none, so neither
 * the profile matrix nor the household matrix can drive it. The principal matrix drives its own
 * rows instead (`test/action-matrix.ts`).
 */
export const ACTION_REGISTRY = {
  setupHouseholdAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.principal },
} as const satisfies ActionRegistry;
