import { and, isNull } from 'drizzle-orm';

import { schema } from '../client';
import type { HouseholdScope } from '../scope';
import type { Executor } from '../writers/executor';
import { householdRowIs } from '../writers/ownership';

/**
 * **The caller's group's name: its own live row's, or `null`** (`GROUP-1` PR 1; plan
 * `docs/plans/beta1-group-rename.md`). `null` is a group that is gone (erased meanwhile) and nothing
 * more: a caller with no scope never gets here.
 *
 * 🔴 **Scoped by `householdRowIs(scope)`, the household row itself**, so `scope.householdId` keeps
 * leaving only `writers/ownership.ts` (`src/scope.test.ts`'s `UNWRAPS_SCOPE`). Names are not unique
 * across groups, and most are "Home", so a lost scope would still read a plausible name:
 * `db:verify`'s proof (`scripts/verify/household.ts`) reads after a rename, when the two groups'
 * names differ, and a mutation patch drops this conjunct.
 *
 * Two readers: the rename writer (`writers/household.ts`), before and after its `UPDATE`, and the
 * app's Group settings read (`apps/web/lib/dal/household-settings.ts`, the one importer
 * `apps/web/test/program-imports.test.ts` allows). The name is never on `HouseholdScope` (plan
 * decision 9): it has this read of its own.
 */
export async function householdName(exec: Executor, scope: HouseholdScope): Promise<string | null> {
  const rows = await exec
    .select({ name: schema.households.name })
    .from(schema.households)
    .where(and(householdRowIs(scope), isNull(schema.households.deletedAt)));
  return rows[0]?.name ?? null;
}
