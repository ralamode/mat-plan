import { keyBySelf } from '../key-by-self';
import type { KeptProgramWeight, KeptWeight } from './program-shapes';
import type { CheckProgramWeight, CheckWeight } from './writes';

/**
 * **What a screen needs to show the weights a write asked about, and to keep them** (chunk 9 plan
 * R19, R20). Zod-free, and re-exported by `@mat-plan/shared/values`, because Settings will ask before a
 * restore (P10) and loads no zod. The shapes are types here; their schemas are in `./program-shapes`
 * (what is kept) and `./writes` (what is asked). How many one request keeps is in `./limits`.
 */

/**
 * **What comparing one prescribed weight with one athlete's last found** (chunk 9 plan R19): not far
 * above it, far above it, or no logged weight to compare with. One vocabulary for every write that
 * checks; each says which outcomes make it ask (`./weight-check`). `near` is never sent.
 */
export const WEIGHT_OUTCOMES = ['near', 'far', 'no_history'] as const;
export type WeightOutcome = (typeof WEIGHT_OUTCOMES)[number];
export const WEIGHT_OUTCOME = keyBySelf(WEIGHT_OUTCOMES);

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
