import { and, eq, isNull, sql, type SQL } from 'drizzle-orm';

import { RENAME_HOUSEHOLD_REFUSAL, type RenameHouseholdResult } from '@mat-plan/shared';
import { renameHouseholdSchema } from '@mat-plan/shared/program/writes';

import { schema } from '../client';
import { householdName } from '../queries/household-name';
import type { OwnerScope } from '../scope';
import type { Executor } from './executor';
import { householdRowIs, isOwnerOf } from './ownership';

/**
 * **An admin renames their own group** (`GROUP-1` PR 1; plan `docs/plans/beta1-group-rename.md`
 * § Flow). No transaction: one read, one guarded `UPDATE`, and a second read only when the `UPDATE`
 * matched nothing, as `renameProfile` (`./profile.ts`) does for an athlete.
 *
 * 1. **Parse** with `renameHouseholdSchema`, else `invalid`. The action has parsed already; this keeps
 *    the writer the authority on what it stores.
 * 2. **Read the caller's live row** (`householdName`) and classify it ({@link classifyRename}).
 * 3. **One `UPDATE`**, its precondition written again in its `WHERE`: the caller's own row
 *    (`householdRowIs`), owner authority (`isOwnerOf`), live (`deleted_at IS NULL`), and still the
 *    name the form showed (`name = seenName`). READ COMMITTED re-checks a blocked `UPDATE`'s `WHERE`
 *    on the committed row, so a rival rename between step 2 and here matches 0 rows.
 * 4. **0 rows: read and classify again.** A stored name still equal to `seenName` answers `retry`,
 *    never `stale`: `stale` naming the name the form already shows would loop. That is a name that
 *    changed away and back around the write, or a scope whose role is not the owner's (`isOwnerOf`
 *    binds `'member' = 'owner'`); either way nothing was written.
 *
 * 🔴 **`OwnerScope`, not `HouseholdScope`: only the group's admin renames it** (plan decision 1). A
 * caller cannot reach this without `ownerScope()`; the DAL answers a member `not_owner` before this is
 * called (`apps/web/lib/dal/household-settings.ts`).
 *
 * **No `clientId`** (plan decision 4): the same rename sent again finds the name stored and answers
 * `ok`, with no write, so `updated_at` does not move. **No duplicate check** (decision 5): names are not
 * unique across groups, and an answer that said "taken" would tell one group another exists. **No
 * history** (decision 6): the old name is overwritten.
 *
 * The `UPDATE` changes no key column, so it does not block the foreign-key checks of anyone logging.
 * An erasure locks the same row: a rename waits for it, then matches no row and answers `not_found`
 * (`scripts/concurrency/household.ts`). That wait has no `lock_timeout`, as an athlete's rename has
 * none: an erasure is one short operator transaction.
 *
 * `updated_at` is the database's clock, a server-side audit column (as in `renameProfile`).
 */
export async function renameHousehold(
  exec: Executor,
  owner: OwnerScope,
  input: unknown,
): Promise<RenameHouseholdResult> {
  const parsed = renameHouseholdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.invalid };
  const { name, seenName } = parsed.data;

  const before = classifyRename(await householdName(exec, owner), name, seenName);
  if (before) return before;

  const rows = await exec
    .update(schema.households)
    .set({ name, updatedAt: sql`now()` })
    .where(
      and(
        householdRowIs(owner),
        isOwnerOf(owner),
        isNull(schema.households.deletedAt),
        eq(schema.households.name, seenName),
      ) as SQL,
    )
    .returning({ id: schema.households.id });
  if (rows.length > 0) return { ok: true };

  return (
    classifyRename(await householdName(exec, owner), name, seenName) ?? {
      ok: false,
      reason: RENAME_HOUSEHOLD_REFUSAL.retry,
    }
  );
}

/**
 * **The rename's answer from the name stored now**, or `null` to go on: the one rule the read before
 * the `UPDATE` and the read after a 0-row one both apply.
 *
 * - **No live row** → `not_found`: the group is gone.
 * - **Already the new name** → `ok`, with no write: the replay of a rename that landed, or two admins
 *   choosing the same name. A mutation patch drops this arm.
 * - **Not the name the form showed** → `stale`, with the stored name.
 */
function classifyRename(
  stored: string | null,
  name: string,
  seenName: string,
): RenameHouseholdResult | null {
  if (stored === null) return { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.not_found };
  if (stored === name) return { ok: true };
  if (stored !== seenName) {
    return { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.stale, current: stored };
  }
  return null;
}
