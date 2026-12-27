'use server';

import * as Sentry from '@sentry/nextjs';
import {
  MOVEMENT_RENAME_REFUSAL,
  TRANSPORT_REFUSALS,
  type MovementRenameResult,
} from '@mat-plan/shared';
import { movementRenameSchema } from '@mat-plan/shared/program/writes';

import { enterMutation } from '@/app/p/mutation-entry';
import { renameOwnItem } from '@/lib/dal/program/own-items';
import { refreshItemNames } from '@/lib/dal/program/revalidate';

/**
 * **Renaming an exercise a group added** (`MOV-1`; Beta 1 G1b chunk 8, PR 8.6). A PUBLIC endpoint, on
 * the builder actions' pattern (`app/programs/actions.ts`): Sentry's wrapper with no options, so
 * neither name reaches a captured event; the session and the limiter; the shared schema; one DAL call.
 *
 * The pages are read again on success, and on `stale` too, because the screen then shows the name
 * someone else saved. `not_found` reads nothing again: it answers exactly as no session does.
 */
const INVALID = { ok: false, reason: MOVEMENT_RENAME_REFUSAL.invalid } as const;

export async function renameMovementAction(input: unknown): Promise<MovementRenameResult> {
  return await Sentry.withServerActionInstrumentation(
    'renameMovementAction',
    async (): Promise<MovementRenameResult> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = movementRenameSchema.safeParse(input);
      if (!parsed.success) return INVALID;
      const result = await renameOwnItem(parsed.data);
      if (result.ok) {
        refreshItemNames();
        const { publicId, name, previousName } = result;
        return { ok: true, publicId, name, previousName };
      }
      if (result.reason === MOVEMENT_RENAME_REFUSAL.stale) refreshItemNames();
      return 'conflictName' in result
        ? { ok: false, reason: result.reason, conflictName: result.conflictName }
        : { ok: false, reason: result.reason };
    },
  );
}
