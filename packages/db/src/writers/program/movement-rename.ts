import { and, eq, isNull, sql } from 'drizzle-orm';

import {
  MOVEMENT_RENAME_REFUSAL,
  movementSlug,
  type CatalogMovement,
  type MovementRename,
  type MovementRenameResult,
} from '@mat-plan/shared';
import { movementRenameSchema } from '@mat-plan/shared/program/writes';

import { schema } from '../../client';
import { MOVEMENT_HOUSEHOLD_SLUG_UNIQUE_INDEX } from '../../schema';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../executor';
import { itemAlreadyNamed, lockHouseholdItems } from './household-items';
import { movementInHousehold } from '../ownership';
import { isUniqueViolationOn } from '../unique-violation';

/**
 * **A group renames an item it made** (`MOV-1`; Beta 1 G1b chunk 8, PR 8.5). In one transaction:
 *
 * 1. **Parse** with `movementRenameSchema`, else `invalid`.
 * 2. **The household-items lock** ({@link lockHouseholdItems}), as `newItem` takes it, so a name
 *    checked at step 5 is still free at step 6. A household that is gone is `not_found`.
 * 3. **The item, `FOR UPDATE`**, by public id and `movementInHousehold(scope)`. A library movement has
 *    no household, so it is `not_found`, the same answer as another group's item and an unknown id
 *    (ADR 0006). A ✓ reads this row `FOR KEY SHARE` before it copies the name onto its log
 *    (invariant 34, `docs/features/day-writers.md`): one in flight commits first with the old name,
 *    and a later one waits and copies the new name.
 * 4. **The name the form showed against the stored one.** Already the new name: a replay, or two
 *    people choosing the same name; the first success again, and no write. Otherwise a name that
 *    differs from the one shown is `stale`.
 * 5. **The new name against every other item** ({@link itemAlreadyNamed}): `name_taken` or
 *    `catalog_name`, with that item's name. **Skipped only when the slug does not change** (a fix of
 *    case or spacing), which can collide with nothing new. ⚠️ Never skipped on the "same movement"
 *    key: that drops a plural `s`, so "Bulgarian Split Squats" would take the library's slug.
 * 6. **The name and its slug**, together. The slug follows the name because typed text finds an item
 *    by slug: a frozen one would send the old typo here for ever, and make a second item from the
 *    corrected name. So a past export's `movement` column changes with a rename (decided 2026-10-23).
 *
 * **No log is rewritten.** Each keeps the name it was logged with; the reads show the current one for
 * the group's own items (`shownItemName`).
 *
 * The unique index stays the last guard, for a row made outside the lock. 🔴 Its error is caught
 * outside the transaction (inside, the transaction is already aborted) and never rethrown or logged:
 * its detail carries the typed name.
 */
export async function renameHouseholdMovement(
  exec: Executor,
  scope: HouseholdScope,
  input: unknown,
  /** The library in effect, as the picker's read gets it (K23): its other names count as taken. */
  library: readonly CatalogMovement[],
): Promise<MovementRenameResult> {
  const parsed = movementRenameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: MOVEMENT_RENAME_REFUSAL.invalid };
  try {
    return await exec.transaction((tx) => rename(tx, scope, parsed.data, library));
  } catch (error) {
    if (!isUniqueViolationOn(error, MOVEMENT_HOUSEHOLD_SLUG_UNIQUE_INDEX)) throw error;
  }
  // The holder can be a deleted item: its row keeps its slug, and the answer then carries its name.
  const [holder] = await exec
    .select({ name: schema.movements.name })
    .from(schema.movements)
    .where(
      and(eq(schema.movements.slug, movementSlug(parsed.data.name)), movementInHousehold(scope)),
    );
  return holder
    ? { ok: false, reason: MOVEMENT_RENAME_REFUSAL.name_taken, conflictName: holder.name }
    : { ok: false, reason: MOVEMENT_RENAME_REFUSAL.retry };
}

async function rename(
  exec: Executor,
  scope: HouseholdScope,
  { movementPublicId, name, seenName }: MovementRename,
  library: readonly CatalogMovement[],
): Promise<MovementRenameResult> {
  if (!(await lockHouseholdItems(exec, scope))) {
    return { ok: false, reason: MOVEMENT_RENAME_REFUSAL.not_found };
  }

  const [item] = await exec
    .select({ id: schema.movements.id, name: schema.movements.name, slug: schema.movements.slug })
    .from(schema.movements)
    .where(
      and(
        eq(schema.movements.publicId, movementPublicId),
        movementInHousehold(scope),
        isNull(schema.movements.deletedAt),
      ),
    )
    .for('update');
  if (!item) return { ok: false, reason: MOVEMENT_RENAME_REFUSAL.not_found };

  const renamed = { ok: true, publicId: movementPublicId, name, previousName: seenName } as const;
  if (item.name === name) return renamed;
  if (item.name !== seenName) return { ok: false, reason: MOVEMENT_RENAME_REFUSAL.stale };

  const slug = movementSlug(name);
  if (slug !== item.slug) {
    const taken = await itemAlreadyNamed(exec, scope, name, library, {
      exceptPublicId: movementPublicId,
    });
    if (taken) {
      return {
        ok: false,
        reason:
          taken.owner === 'catalog'
            ? MOVEMENT_RENAME_REFUSAL.catalog_name
            : MOVEMENT_RENAME_REFUSAL.name_taken,
        conflictName: taken.name,
      };
    }
  }

  await exec
    .update(schema.movements)
    .set({ name, slug, updatedAt: sql`now()` })
    // The locked row's own id: step 3 proved whose it is, and the lock holds it.
    .where(eq(schema.movements.id, item.id));
  return renamed;
}
