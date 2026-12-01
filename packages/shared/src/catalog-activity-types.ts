import { z } from 'zod';

import { activityCategorySchema } from './activity-categories';
import { activityInputShapeSchema } from './activity-shapes';
import { unitSchema } from './units';

/**
 * The shape of an `activity_types` seed row, as a zod schema (the coverage test parses every row with
 * it). The rows themselves, `ACTIVITY_TYPE_KEYS` and `ActivityTypeKey` live in the zod-free
 * `./catalog-seed`, so a client can import the keys through `@mat-plan/shared/values` without loading
 * zod; they are re-exported here, where their importers find them.
 */
export const activityTypeSeedRowSchema = z.object({
  publicId: z.string(),
  key: z.string(),
  label: z.string(),
  category: activityCategorySchema,
  inputShape: activityInputShapeSchema,
  defaultUnit: unitSchema.nullable(),
});

export type ActivityTypeSeedRow = z.infer<typeof activityTypeSeedRowSchema>;

export { ACTIVITY_TYPE_KEYS, ACTIVITY_TYPE_SEED_ROWS } from './catalog-seed';
export type { ActivityTypeKey } from './catalog-seed';
