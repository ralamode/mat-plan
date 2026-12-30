import { ENTRY_UNIT_WITHOUT_QUANTITY, newId } from '@mat-plan/shared';

import type { Executor } from '../src/writers/executor';
import { schema } from '../src/client';

/**
 * `n` live extras of an athlete on a day, stored directly (a plain ✓ with no set row), so a proof of
 * `MAX_DAY_EXTRAS` starts one short of full without that many Adds. Shared by `verify/extras.ts` and
 * `concurrency/extras.ts`.
 */
export async function fillExtras(
  exec: Executor,
  args: { profileId: number; day: string; activityTypeId: number; movementId: number; n: number },
): Promise<void> {
  await exec.insert(schema.entries).values(
    Array.from({ length: args.n }, () => ({
      publicId: newId(),
      clientId: newId(),
      profileId: args.profileId,
      activityDate: args.day,
      activityTypeId: args.activityTypeId,
      movementId: args.movementId,
      movementName: 'A filler',
      unit: ENTRY_UNIT_WITHOUT_QUANTITY.check,
    })),
  );
}
