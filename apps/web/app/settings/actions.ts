'use server';

import * as Sentry from '@sentry/nextjs';
import {
  RENAME_HOUSEHOLD_REFUSAL,
  TRANSPORT_REFUSALS,
  type RenameHouseholdResult,
} from '@mat-plan/shared';
import { renameHouseholdSchema } from '@mat-plan/shared/program/writes';
import { revalidatePath } from 'next/cache';

import { enterMutation } from '@/app/p/mutation-entry';
import { SETTINGS_PATH } from '@/lib/constants';
import { renameCallersHousehold } from '@/lib/dal/household-settings';

/**
 * **Renaming the caller's own group** (`GROUP-1` PR 1; plan `docs/plans/beta1-group-rename.md`). A
 * PUBLIC endpoint, on the builder actions' pattern (`app/programs/actions.ts`): Sentry's wrapper; the
 * session and the limiter; the shared schema; one DAL call, which takes the group from the caller's
 * membership, never from the request. PR 1 ships it with no page; PR 2's Group settings form calls it.
 *
 * No name reaches a Sentry event: the wrapper is given no options, so it is not handed the two typed
 * names, and the answer (a `stale` one carries the stored name) is not recorded because
 * `SENTRY_DATA_COLLECTION.httpBodies` (`lib/sentry-scrub.ts`) is empty.
 *
 * Group settings is read again on `ok` and on `stale`: the page then shows the name stored now, which
 * a `stale` answer also carries. Every other answer wrote nothing and reads nothing again.
 */
const INVALID = { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.invalid } as const;

export async function renameHouseholdAction(input: unknown): Promise<RenameHouseholdResult> {
  return await Sentry.withServerActionInstrumentation(
    'renameHouseholdAction',
    async (): Promise<RenameHouseholdResult> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = renameHouseholdSchema.safeParse(input);
      if (!parsed.success) return INVALID;
      const result = await renameCallersHousehold(parsed.data);
      if (result.ok) {
        revalidatePath(SETTINGS_PATH);
        return { ok: true };
      }
      if (result.reason === RENAME_HOUSEHOLD_REFUSAL.stale) {
        revalidatePath(SETTINGS_PATH);
        return { ok: false, reason: result.reason, current: result.current };
      }
      return { ok: false, reason: result.reason };
    },
  );
}
