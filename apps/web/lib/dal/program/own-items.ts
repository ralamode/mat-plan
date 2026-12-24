import 'server-only';

import { householdMovementRows, renameHouseholdMovement } from '@mat-plan/db';
import {
  existingItem,
  MOVEMENT_RENAME_REFUSAL,
  type MovementRename,
  type MovementRenameResult,
} from '@mat-plan/shared';

import { matchable } from '@/lib/movements/movement-option';

import { CATALOG_LIBRARY } from '../catalog-library';
import { db } from '../db';
import { getHouseholdScope } from '../household';
import { quietDbErrors } from '../quiet-db-errors';
import { getItemPickerData } from './picker';
import { reportOwnItemMiss } from './report-miss';

/**
 * The exercises a group added itself, and renaming one (`MOV-1`; Beta 1 G1b chunk 8, PR 8.6), through
 * the caller's household. The screen is `/settings/movements`, its action `app/settings/movements/`.
 */

/** One exercise the group added, as the rename screen lists it. */
export type OwnItemDTO = {
  publicId: string;
  name: string;
  /** Whether a live log of the group's own athletes names it. Never how many: a row is one set. */
  inLogs: boolean;
  /** The library movement this name reads as, or `null`: the picker's own rule, nothing fuzzier. */
  libraryName: string | null;
};

/** The group's own exercises, oldest first, or `null` with no household. */
export async function listOwnItems(): Promise<OwnItemDTO[] | null> {
  const scope = await getHouseholdScope();
  if (!scope) return null;
  const [rows, picker] = await Promise.all([
    quietDbErrors('householdMovementRows', () => householdMovementRows(db, { scope })),
    getItemPickerData(),
  ]);
  const library = matchable((picker?.options ?? []).filter((o) => o.owner === 'catalog'));
  return rows.map((row) => ({
    publicId: row.publicId,
    name: row.name,
    inLogs: row.uses > 0,
    libraryName: existingItem(library, row.name)?.name ?? null,
  }));
}

/**
 * Renames one, by the writer that is the authority on every answer. An id the household does not have
 * (another group's, a library movement's, an unknown one) is `not_found`, and is reported once.
 */
export async function renameOwnItem(input: MovementRename): Promise<MovementRenameResult> {
  const scope = await getHouseholdScope();
  const result = scope
    ? await quietDbErrors('renameHouseholdMovement', () =>
        renameHouseholdMovement(db, scope, input, CATALOG_LIBRARY),
      )
    : ({ ok: false, reason: MOVEMENT_RENAME_REFUSAL.not_found } as const);
  if (!result.ok && result.reason === MOVEMENT_RENAME_REFUSAL.not_found) {
    await reportOwnItemMiss(input.movementPublicId);
  }
  return result;
}
