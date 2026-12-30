import { and, eq, inArray, isNull, sql } from 'drizzle-orm';

import { PROGRAM_REFUSAL } from '@mat-plan/shared';
import {
  STARTER_SLUG,
  STARTERS,
  starterWorld,
  type StarterDefinition,
} from '@mat-plan/shared/program/starters';
import { copyStarterSchema, type CopyStarterResult } from '@mat-plan/shared/program/writes';

import { schema } from '../../client';
import { PROGRAM_BLOCK_STARTER_UNIQUE_INDEX } from '../../schema';
import type { HouseholdScope } from '../../scope';
import { setLocalLockTimeout, type Executor } from '../executor';
import { ADVISORY_LOCK } from '../locks';
import { householdRowIs, movementIsCatalog, programBlockInHousehold } from '../ownership';
import { isUniqueViolationOn } from '../unique-violation';
import { writeWorldProgram, type WorldItem } from './write-world';

/**
 * **`copyStarter`'s writer** (Beta 1 spec K11, O2; chunk 2w plan § 2w10): "Make an editable copy"
 * writes The Daily Five (`STARTERS`, `@mat-plan/shared/program/starters`) into the household as one
 * template program, through the world writer the test seed uses (`./write-world.ts`). Nobody is put
 * on it. Correct on a bare `db` or inside a transaction: it opens its own.
 *
 * The order, which is the preview fake's (`copyStarterOnce`, `apps/web/app/design/program/fakes.ts`):
 *
 * 1. **Parse** with `copyStarterSchema`: a bad input answers `invalid`.
 * 2. **The household's starter lock** ({@link lockHouseholdStarter}), so two taps are one at a time;
 *    a household that is gone answers `not_found`.
 * 3. **The replay, by `clientId`** (AGENTS.md → Idempotency): the starter copy this household holds
 *    under it answers with its id, `existed: false`, as the first call did; one removed since answers
 *    `not_found` (the key is spent, as `createProgram`'s is). A `clientId` this household already
 *    spent on a program that is not a starter copy answers `invalid`: it is not this write's id.
 * 4. **One live copy per household** (K11, a G1 rule of this action): a live copy under another
 *    `clientId` answers `{ ok: true, existed: true }` with that copy. Not a refusal.
 * 5. **The library's movements, by slug** (board ruling `lane/feat-starter/four-choices`): every item
 *    is the library's row for its slug, never a household item and never made, so a household item
 *    of the same name, whatever its type, is left alone. A slug the database does not hold as one
 *    live library row of the starter's type throws, with nothing written: it is a library that is not
 *    the one the starter was confirmed against, not something a person can cause.
 * 6. **Write** through `writeWorldProgram`, with `starter_slug` set, in a savepoint. A program the
 *    household already named "Daily Five" answers `name_taken`, nothing written. `createProgram`
 *    does not take the starter lock, so one may commit in between, under this `clientId` or this
 *    name: steps 3 and 4 are read again (`invalid` for the id), and `retry` answers the name.
 *
 * **What `limit_reached` means here: nothing today.** No copy makes a household item (step 5), so
 * `MAX_HOUSEHOLD_ITEMS` is never met, the copy is one program with one workout (`MAX_PROGRAM_WORKOUTS`)
 * on one slot a day (`MAX_DAY_SLOTS`), and no cap counts a household's programs. The word stays in
 * the contract (`copyStarterResultSchema`) for a starter that would pass a cap.
 *
 * **Unique violations (plan D9).** Under the lock no second copy can reach the insert. A plain
 * `createProgram` can: the slug's key answers one of the same name, and the re-read by `clientId` one
 * of the same id (step 6's `raced`). So a `23505` on `uq_program_blocks_household_starter` has no
 * known trigger; if one comes, by name, it rolls the savepoint back and answers the same way. Any
 * other error is thrown.
 */
export async function copyStarter(
  exec: Executor,
  scope: HouseholdScope,
  input: unknown,
): Promise<CopyStarterResult> {
  const parsed = copyStarterSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: PROGRAM_REFUSAL.invalid };
  // Postgres compares a uuid in any case; the stored id is the lower-case one the schema requires.
  const clientId = parsed.data.clientId.toLowerCase();
  // G1 has one starter, so the input names none (`copyStarterSchema`).
  const starter = STARTERS[STARTER_SLUG.daily_five];

  return exec.transaction(async (tx) => {
    if (!(await lockHouseholdStarter(tx, scope))) {
      return { ok: false, reason: PROGRAM_REFUSAL.not_found };
    }
    const found = await answer(tx, scope, clientId, starter);
    if (found) return found;

    const answerAgain = async (): Promise<CopyStarterResult> =>
      (await answer(tx, scope, clientId, starter)) ?? { ok: false, reason: PROGRAM_REFUSAL.retry };

    const items = await libraryItems(tx, starter);
    const { world, programId, slugOf } = starterWorld(starter);
    try {
      const outcome = await tx.transaction((sp) =>
        writeWorldProgram(sp, scope, world, programId, {
          clientId,
          starterSlug: starter.slug,
          itemFor: async (key) => items.get(slugOf.get(key) ?? '') ?? null,
        }),
      );
      if (outcome.written) {
        return { ok: true, programPublicId: outcome.programPublicId, existed: false };
      }
      if (outcome.why === 'name_taken') return { ok: false, reason: PROGRAM_REFUSAL.name_taken };
      if (outcome.why === 'raced') return await answerAgain();
      // `exists` was answered at step 3 under the lock, and every item resolved at step 5.
      throw new Error(`copyStarter: the world writer answered ${outcome.why}`);
    } catch (e) {
      if (!isUniqueViolationOn(e, PROGRAM_BLOCK_STARTER_UNIQUE_INDEX)) throw e;
      return await answerAgain();
    }
  });
}

/**
 * **Take the household's starter lock, held until the transaction ends**: `false` when the household
 * is gone, and then no lock is held. `lockHouseholdItems`' shape (`./household-items.ts`): reached
 * through the household row `FOR KEY SHARE`, so an erasure mid-call answers `false`, never a 23503.
 */
export async function lockHouseholdStarter(
  exec: Executor,
  scope: HouseholdScope,
): Promise<boolean> {
  await setLocalLockTimeout(exec);
  const locked = await exec
    .select({
      locked: sql`pg_advisory_xact_lock(${ADVISORY_LOCK.householdStarter}, hashint8(${schema.households.id}))`,
    })
    .from(schema.households)
    .where(householdRowIs(scope))
    .for('key share');
  return locked.length === 1;
}

/** Steps 3 and 4: the replay by `clientId`, then the household's live copy; `null` when neither. */
async function answer(
  tx: Executor,
  scope: HouseholdScope,
  clientId: string,
  starter: StarterDefinition,
): Promise<CopyStarterResult | null> {
  const [own] = await tx
    .select({
      publicId: schema.programBlocks.publicId,
      deletedAt: schema.programBlocks.deletedAt,
      starterSlug: schema.programBlocks.starterSlug,
    })
    .from(schema.programBlocks)
    .where(and(programBlockInHousehold(scope), eq(schema.programBlocks.clientId, clientId)))
    .limit(1);
  if (own) {
    if (own.starterSlug !== starter.slug) return { ok: false, reason: PROGRAM_REFUSAL.invalid };
    if (own.deletedAt !== null) return { ok: false, reason: PROGRAM_REFUSAL.not_found };
    return { ok: true, programPublicId: own.publicId, existed: false };
  }
  const [live] = await tx
    .select({ publicId: schema.programBlocks.publicId })
    .from(schema.programBlocks)
    .where(
      and(
        programBlockInHousehold(scope),
        eq(schema.programBlocks.starterSlug, starter.slug),
        isNull(schema.programBlocks.deletedAt),
      ),
    )
    .limit(1);
  return live ? { ok: true, programPublicId: live.publicId, existed: true } : null;
}

/**
 * Step 5: each of the starter's slugs as the one live library row of its type, by slug. Throws when
 * one is missing, doubled or of another type. Fixed text: the slug is the library's, never a
 * person's.
 */
async function libraryItems(
  tx: Executor,
  starter: StarterDefinition,
): Promise<Map<string, WorldItem>> {
  const slugs = starter.items.map((item) => item.slug);
  const rows = await tx
    .select({
      publicId: schema.movements.publicId,
      slug: schema.movements.slug,
      name: schema.movements.name,
      trackingType: schema.movements.trackingType,
    })
    .from(schema.movements)
    .where(
      and(
        inArray(schema.movements.slug, slugs),
        isNull(schema.movements.deletedAt),
        movementIsCatalog(),
      ),
    );
  const items = new Map<string, WorldItem>();
  for (const item of starter.items) {
    const matching = rows.filter((row) => row.slug === item.slug);
    if (matching.length !== 1 || matching[0]!.trackingType !== item.trackingType) {
      throw new Error(`copyStarter: the library holds no single ${item.trackingType} ${item.slug}`);
    }
    items.set(item.slug, { itemPublicId: matching[0]!.publicId, name: matching[0]!.name });
  }
  return items;
}
