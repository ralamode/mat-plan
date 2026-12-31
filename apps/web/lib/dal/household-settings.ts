import 'server-only';

import { householdName, ownerScope, renameHousehold } from '@mat-plan/db';
import {
  RENAME_HOUSEHOLD_REFUSAL,
  type RenameHousehold,
  type RenameHouseholdResult,
} from '@mat-plan/shared';

import { db } from './db';
import { AUTHORITY_ACTION, getHouseholdScope, reportAuthorityRefusal } from './household';
import { quietDbErrors } from './quiet-db-errors';

/**
 * **The group's name in Group settings, and its rename** (`GROUP-1` PR 1; plan
 * `docs/plans/beta1-group-rename.md`), through the caller's membership: neither takes a group id
 * (plan decision 2). PR 1 ships them with no page; PR 2's `/settings` is the one reader of
 * `getHouseholdName` (`apps/web/test/program-imports.test.ts` pins the importers).
 *
 * 🔴 **The name never reaches a log.** Both run their query through `quietDbErrors`: a failed query's
 * message carries its params, the typed name among them, and Next prints an error thrown from a
 * Server Action. The authority refusal's Sentry event is the fixed one, with a fixed tag and no name.
 */

/** The caller's group's name, or `null` with no group (no session, none set up, or erased). */
export async function getHouseholdName(): Promise<string | null> {
  const scope = await getHouseholdScope();
  if (!scope) return null;
  return quietDbErrors('householdName', () => householdName(db, scope));
}

/**
 * Rename the caller's own group. **The order is the guard:** no group is `not_found`, the answer a
 * caller with no session gets; then a login that is not the admin is `not_owner`, reported once and
 * never written (plan decision 1); only then does the writer run, which is the authority on every
 * other answer.
 */
export async function renameCallersHousehold(
  input: RenameHousehold,
): Promise<RenameHouseholdResult> {
  const scope = await getHouseholdScope();
  if (!scope) return { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.not_found };
  const owner = ownerScope(scope);
  if (!owner) {
    await reportAuthorityRefusal(AUTHORITY_ACTION.renameHousehold);
    return { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.not_owner };
  }
  return quietDbErrors('renameHousehold', () => renameHousehold(db, owner, input));
}
