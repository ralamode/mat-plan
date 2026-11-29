import { and, desc, eq, sql } from 'drizzle-orm';

import {
  existingItem,
  householdItemsFull,
  movementSlug,
  newItemSchema,
  PROGRAM_REFUSAL,
  trackingTypeSchema,
  unitSchema,
  type ProgramResult,
  type CatalogMovement,
  type TrackingType,
  type Unit,
} from '@mat-plan/shared';

import { schema } from '../../client';
import { matchableOption } from '../../queries/program/catalog-arm-option';
import { movementOptions } from '../../queries/program/movement-options';
import type { HouseholdScope } from '../../scope';
import { setLocalLockTimeout, type Executor } from '../executor';
import { findOrCreateTypedMovement } from '../movement-catalog';
import {
  householdRowIs,
  movementIsAvailableTo,
  movementIsCatalog,
  movementIsGlobal,
} from '../ownership';
import { ADVISORY_LOCK } from '../locks';
import { refuse } from './refuse';

type NewItemResult = ProgramResult<{
  itemPublicId: string;
  name: string;
  trackingType: TrackingType;
  existed: boolean;
  owner: 'catalog' | 'household';
  unitDefault: Unit | null;
  isBodyweight: boolean;
}>;

/**
 * `ProgramActions.newItem`'s writer (FAM-1 step 6a-iii-a; contract change C8): add an item by name
 * and type, **or select the item the name already names**.
 *
 * 1. **The picker's rule first** (`existingItem` over `movementOptions`): the same key as an item's
 *    name (`push ups` is Push-ups), as one of a catalog item's aliases (`RDL` is Romanian
 *    Deadlift), or an abbreviation that spells the item (`db row` is Dumbbell row; C30). That item is the answer, with `existed: true`, **its stored name and its own type**,
 *    whatever type was asked (D25: nothing retypes an item).
 * 2. **Then the resolver's slug**, for an available row the picker does not list: the same answer,
 *    with its stored name and own type. The resolver would reach that row anyway; this step is what
 *    makes `existed` truthful for it. Since CAT-3 P11-ii-a every library row is in `movementOptions`
 *    with its library aliases, so a re-spelled name of one is selected at step 1, not made again.
 * 3. **Otherwise a new household item** through `findOrCreateTypedMovement`, typed as asked, with
 *    `existed: false`.
 *
 * **The household's own items are capped** (`MAX_HOUSEHOLD_ITEMS`, contract change C35, invariant 30):
 * step 3 answers `limit_reached` when the household already made that many. Steps 1 and 2 never do:
 * selecting an item adds nothing. The library's items do not count. Race-safe: the whole call holds a
 * transaction-scoped advisory lock on the household (`ADVISORY_LOCK.householdItems`, `writers/locks.ts`; the second key
 * is `hashint8` of the household's id, so any bigint id fits), so two adds at once count one
 * after the other, and the second sees the first's row (and selects it, if it is the same name).
 *
 * Refusals: a name or type the schema refuses is `invalid`; it is never `name_taken`; past the cap,
 * `limit_reached`. D25's races are closed by the lock: a second add at the same moment waits, then
 * finds the first add's item by the picker's rule (`pushups` after `push ups` included) and selects
 * it with `existed: true`. Only `findOrCreateMovement`, which no app path calls since LEGACY-1,
 * still makes items outside the lock.
 */
export async function newItem(
  exec: Executor,
  scope: HouseholdScope,
  input: unknown,
  /** The library step 1 matches catalog aliases from, as the picker's read gets it (K23). */
  library: readonly CatalogMovement[],
): Promise<NewItemResult> {
  const parsed = newItemSchema.safeParse(input);
  if (!parsed.success) return refuse(PROGRAM_REFUSAL.invalid);
  const { name, trackingType } = parsed.data;
  return exec.transaction(async (tx) => addOrSelect(tx, scope, name, trackingType, library));
}

async function addOrSelect(
  exec: Executor,
  scope: HouseholdScope,
  name: string,
  trackingType: TrackingType,
  library: readonly CatalogMovement[],
): Promise<NewItemResult> {
  // The wait below is bounded: a stuck holder cannot keep this request queued (`setLocalLockTimeout`).
  await setLocalLockTimeout(exec);
  // Held until the transaction ends. Reached through the household row, so the tenant id is never
  // unwrapped here. No row means the household is gone: `not_found`, so the count below never runs
  // without the lock.
  //
  // 🔴 **`FOR KEY SHARE` on the household row: an erasure mid-call answers `not_found`, never a 23503.**
  // The erasure core locks the household `FOR UPDATE` before it deletes it (`erasure/erase.ts`). A plain
  // read would see the row the erasure is about to delete, and the insert below would then fail its
  // foreign key once the erasure commits. With the row lock this read waits for the erasure; under READ
  // COMMITTED it re-checks the row, finds it gone, and returns nothing. No deadlock: the core never takes
  // the advisory lock below, and this holds nothing the core waits on. The wait is bounded by the
  // `lock_timeout` above, so an erasure slower than that answers `55P03` instead.
  const locked = await exec
    .select({
      locked: sql`pg_advisory_xact_lock(${ADVISORY_LOCK.householdItems}, hashint8(${schema.households.id}))`,
    })
    .from(schema.households)
    .where(householdRowIs(scope))
    .for('key share');
  if (locked.length !== 1) return refuse(PROGRAM_REFUSAL.not_found);

  const options = await movementOptions(exec, scope, library);
  const hit = existingItem(options.map(matchableOption), name);
  if (hit) {
    return {
      ok: true,
      itemPublicId: hit.publicId,
      name: hit.name,
      trackingType: hit.trackingType,
      existed: true,
      owner: hit.owner,
      unitDefault: hit.unitDefault,
      isBodyweight: hit.isBodyweight,
    };
  }

  const columns = {
    publicId: schema.movements.publicId,
    name: schema.movements.name,
    trackingType: schema.movements.trackingType,
    // 🔴 **The owner is the read's own predicate, selected, never re-derived** (`movementIsCatalog()`,
    // the arm `movementOptions` lists): "global" alone would also call an old built-in (a global row
    // with no modality, which the read does not list) a catalog item. The slug step below cannot
    // filter those rows out instead: `findOrCreateTypedMovement` is global-first, so a name an old
    // built-in holds would still reach that row, answered `existed: false`. So the slug step still
    // selects such a row (truthfully `existed: true`) and answers it by the read's rule: not catalog.
    // The persistent preview holds old built-ins until its reset; no other database the app reads does.
    isCatalog: sql<boolean>`${movementIsCatalog()}`,
    unitDefault: schema.movements.unitDefault,
    isBodyweight: schema.movements.isBodyweight,
  };
  /** The three fields every answer carries (CAT-3 PR 2, Q6), from a selected row. */
  const shown = (row: {
    isCatalog: boolean;
    unitDefault: string | null;
    isBodyweight: boolean;
  }) => ({
    owner: row.isCatalog ? ('catalog' as const) : ('household' as const),
    unitDefault: row.unitDefault === null ? null : unitSchema.parse(row.unitDefault),
    isBodyweight: row.isBodyweight,
  });
  const [sameSlug] = await exec
    .select(columns)
    .from(schema.movements)
    .where(and(eq(schema.movements.slug, movementSlug(name)), movementIsAvailableTo(scope)))
    // Global first, as the resolver reads: a catalog row wins over the household's own.
    .orderBy(desc(movementIsGlobal()))
    .limit(1);
  if (sameSlug) {
    return {
      ok: true,
      itemPublicId: sameSlug.publicId,
      name: sameSlug.name,
      trackingType: trackingTypeSchema.parse(sameSlug.trackingType),
      existed: true,
      ...shown(sameSlug),
    };
  }

  // The household's own items, as the picker lists them (live, not shadowed by a catalog item):
  // the fake's count, from the list already read under the lock.
  if (householdItemsFull(options)) return refuse(PROGRAM_REFUSAL.limit_reached);

  const made = await findOrCreateTypedMovement(exec, scope, name, trackingType);
  const [row] = await exec
    .select(columns)
    .from(schema.movements)
    .where(eq(schema.movements.id, made.id));
  if (!row) return refuse(PROGRAM_REFUSAL.retry);
  return {
    ok: true,
    itemPublicId: row.publicId,
    name: row.name,
    trackingType: made.trackingType,
    existed: false,
    ...shown(row),
  };
}
