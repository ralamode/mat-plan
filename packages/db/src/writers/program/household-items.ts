import { and, desc, eq, ne, sql } from 'drizzle-orm';

import { existingItem, movementSlug, type CatalogMovement } from '@mat-plan/shared';

import { schema } from '../../client';
import { matchableOption } from '../../queries/program/catalog-arm-option';
import { movementOptions } from '../../queries/program/movement-options';
import type { HouseholdScope } from '../../scope';
import { setLocalLockTimeout, type Executor } from '../executor';
import { ADVISORY_LOCK } from '../locks';
import { householdRowIs, movementIsAvailableTo, movementIsGlobal } from '../ownership';

/**
 * What the writers of a household's own items share: the lock they take first (`newItem`,
 * `renameHouseholdMovement`), and the check that a new name does not already name another item.
 */

/**
 * **Take the household-items lock, held until the transaction ends.** `false` when the household is
 * gone, and then no lock is held: the caller answers `not_found`. Call it first in the transaction.
 *
 * Two names can read as one item and still have different slugs ("Push ups", "Pushups"), which the
 * unique index does not see. So a writer that checks a name and then stores it holds this from before
 * the check, and a second one waits, then sees the first one's row.
 *
 * - The wait is bounded (`setLocalLockTimeout`): a stuck holder cannot keep a request queued.
 * - The lock is reached through the household row, so the tenant id is never unwrapped here. Its
 *   second key is `hashint8` of the id, so any bigint id fits.
 * - 🔴 **`FOR KEY SHARE` on the household row: an erasure mid-call answers `false`, never a 23503.**
 *   The erasure core locks the household `FOR UPDATE` before it deletes it (`erasure/erase.ts`). A
 *   plain read would see the row the erasure is about to delete, and a later insert would then fail its
 *   foreign key. With the row lock this read waits for the erasure; under READ COMMITTED it re-checks
 *   the row, finds it gone, and returns nothing. The core never takes the advisory lock, but it does
 *   wait on the household row this holds: with a log write between them, all three can deadlock, and
 *   Postgres aborts one whole (`40P01`). An erasure slower than `lock_timeout` answers `55P03`.
 */
export async function lockHouseholdItems(exec: Executor, scope: HouseholdScope): Promise<boolean> {
  await setLocalLockTimeout(exec);
  const locked = await exec
    .select({
      locked: sql`pg_advisory_xact_lock(${ADVISORY_LOCK.householdItems}, hashint8(${schema.households.id}))`,
    })
    .from(schema.households)
    .where(householdRowIs(scope))
    .for('key share');
  return locked.length === 1;
}

/**
 * **The other item a new name for `exceptPublicId` already names**, or `undefined`: the check behind
 * a rename. It asks what `newItem` asks of a typed name, without the item being renamed:
 *
 * 1. a library movement on the name's own slug, whatever the picker's rule prefers, so a rename can
 *    never put a group's row on a library movement's slug;
 * 2. the picker's rule (`existingItem` over `movementOptions`): the same words, a library
 *    movement's other names, and short forms ("db row");
 * 3. an item of the household on that slug which the picker does not list.
 *
 * `newItem` keeps its own two steps, because it answers with the whole item it selects; `db:verify`
 * holds the two to the same item for the same name. Call it under {@link lockHouseholdItems}.
 */
export async function itemAlreadyNamed(
  exec: Executor,
  scope: HouseholdScope,
  name: string,
  library: readonly CatalogMovement[],
  { exceptPublicId }: { exceptPublicId: string },
): Promise<{ name: string; owner: 'catalog' | 'household' } | undefined> {
  const [sameSlug] = await exec
    .select({ name: schema.movements.name, isGlobal: sql<boolean>`${movementIsGlobal()}` })
    .from(schema.movements)
    .where(
      and(
        eq(schema.movements.slug, movementSlug(name)),
        movementIsAvailableTo(scope),
        ne(schema.movements.publicId, exceptPublicId),
      ),
    )
    .orderBy(desc(movementIsGlobal()))
    .limit(1);
  if (sameSlug?.isGlobal) return { name: sameSlug.name, owner: 'catalog' };

  const others = (await movementOptions(exec, scope, library)).filter(
    (option) => option.publicId !== exceptPublicId,
  );
  const hit = existingItem(others.map(matchableOption), name);
  if (hit) return { name: hit.name, owner: hit.owner };
  return sameSlug && { name: sameSlug.name, owner: 'household' };
}
