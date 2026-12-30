import assert from 'node:assert/strict';

import {
  MAX_HOUSEHOLD_ITEMS,
  movementSlug,
  newId,
  PROGRAM_REFUSAL,
  TRACKING_TYPE,
  type TrackingType,
} from '@mat-plan/shared';
import { CATALOG_MOVEMENTS } from '@mat-plan/shared/catalog/data';
import { DAILY_FIVE } from '@mat-plan/shared/program/starters';
import { copyStarterResultSchema, type CopyStarterResult } from '@mat-plan/shared/program/writes';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import type { HouseholdScope } from '../../src/scope';
import { seedCatalog } from '../../src/seed';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { ADVISORY_LOCK } from '../../src/writers/locks';
import { insertMovementOwnedBy, movementIsCatalog } from '../../src/writers/ownership';
import { copyStarter, createProgram } from '../../src/writers/program';

import { asDb, asTx, lockTimeoutSetBy, rolledBack, type VerifyTx } from './harness';

/**
 * **Copying the starter** (Beta 1 spec K11, O2; chunk 2w 2w10): what `copyStarter` stores and what it
 * refuses. Two taps at once are proved in `../concurrency/starter.ts` (PGlite has one connection).
 *
 * Every case makes its own households, and the library rows The Daily Five names (the test library
 * holds one of the eight), in a transaction that is rolled back.
 */
export async function verifyStarter(): Promise<void> {
  await verifyCopyAndReplay();
  await verifyLibraryItems();
  await verifyRefusals();
}

const SLUGS = DAILY_FIVE.items.map((item) => item.slug);

async function household(tx: VerifyTx, name: string) {
  const [row] = await tx
    .insert(schema.households)
    .values({ publicId: newId(), name })
    .returning({ id: schema.households.id });
  const scope = householdScopeForScript(row!.id);
  return { id: row!.id, scope };
}

async function withLibrary(tx: VerifyTx) {
  await seedCatalog(
    asDb(tx),
    CATALOG_MOVEMENTS.filter((m) => SLUGS.includes(m.slug)),
  );
}

/** A throw becomes a value, so a mutation that makes one fails the assertion that names the rule. */
async function copy(tx: VerifyTx, scope: HouseholdScope, clientId: string = newId()) {
  const result: CopyStarterResult | { threw: string } = await copyStarter(asTx(tx), scope, {
    clientId,
  }).catch((e: unknown) => ({ threw: String(e).slice(0, 120) }));
  if (!('threw' in result)) copyStarterResultSchema.parse(result);
  return result;
}

const made = (result: CopyStarterResult | { threw: string }, what: string) => {
  assert.ok('ok' in result && result.ok, `${what}: ${JSON.stringify(result)}`);
  return result;
};

const blocksOf = (tx: VerifyTx, householdId: number) =>
  tx
    .select({
      id: schema.programBlocks.id,
      publicId: schema.programBlocks.publicId,
      name: schema.programBlocks.name,
      kind: schema.programBlocks.kind,
      starterSlug: schema.programBlocks.starterSlug,
      deletedAt: schema.programBlocks.deletedAt,
    })
    .from(schema.programBlocks)
    .where(eq(schema.programBlocks.householdId, householdId))
    .orderBy(asc(schema.programBlocks.id));

/** A block's items as stored, each with the movement row it names. */
const itemsOf = (tx: VerifyTx, blockId: number) =>
  tx
    .select({
      slug: schema.movements.slug,
      movementHousehold: schema.movements.householdId,
      sets: schema.prescriptions.sets,
      reps: schema.prescriptions.targetReps,
      sec: sql<number | null>`(
        select q.value_min::float8 from ${schema.prescriptionQuantities} q
        where q.prescription_id = ${schema.prescriptions.id} and q.unit = 'sec' and q.value_max is null and q.deleted_at is null
      )`,
      quantities: sql<number>`(
        select count(*)::int from ${schema.prescriptionQuantities} q
        where q.prescription_id = ${schema.prescriptions.id}
      )`,
      targets: sql<number>`(
        select count(*)::int from ${schema.prescriptionTargets} t
        where t.prescription_id = ${schema.prescriptions.id}
      )`,
      note: schema.prescriptions.notes,
    })
    .from(schema.prescriptions)
    .innerJoin(schema.movements, eq(schema.movements.id, schema.prescriptions.movementId))
    .where(eq(schema.prescriptions.blockId, blockId))
    .orderBy(asc(schema.prescriptions.idx));

/** The Daily Five as {@link itemsOf} reads it: the confirmed constant, on library rows, no loads. */
const CONFIRMED = DAILY_FIVE.items.map((item) => ({
  slug: item.slug,
  movementHousehold: null,
  sets: item.sets,
  reps: item.reps === undefined ? null : String(item.reps),
  sec: item.sec ?? null,
  quantities: item.sec === undefined ? 0 : 1,
  targets: 0,
  note: item.note,
}));

async function ownItem(
  tx: VerifyTx,
  scope: HouseholdScope,
  name: string,
  trackingType: TrackingType,
) {
  const publicId = newId();
  await insertMovementOwnedBy(asTx(tx), scope, {
    publicId,
    slug: movementSlug(name),
    name,
    isBodyweight: false,
    trackingType,
  });
  return publicId;
}

async function verifyCopyAndReplay(): Promise<void> {
  await rolledBack(async (tx) => {
    await withLibrary(tx);
    const a = await household(tx, 'Verify starter A');
    const b = await household(tx, 'Verify starter B');
    // A program of A's own, never a starter's copy.
    const own = await createProgram(asTx(tx), a.scope, { clientId: newId(), name: 'Our Own' });
    assert.ok(own.ok, 'K11: a program of the household’s own is made');

    const clientId = newId();
    const { set: timeoutSet, result: answer } = await lockTimeoutSetBy(tx, () =>
      copy(tx, a.scope, clientId),
    );
    const first = made(answer, 'K11: a household copies The Daily Five');
    assert.equal(first.existed, false, 'K11: …and the copy is new');
    assert.ok(timeoutSet, 'K11: the copy sets lock_timeout before it waits on the starter lock');
    const [key] = (await tx.execute(sql`select hashint8(${a.id}::bigint) as k`)).rows as Array<{
      k: number;
    }>;
    const locks = (
      await tx.execute(
        sql`select classid::bigint as c, objid::bigint as o from pg_locks where locktype = 'advisory' and objsubid = 2`,
      )
    ).rows as Array<{ c: string | number; o: string | number }>;
    assert.ok(
      locks.some(
        (l) =>
          Number(l.c) === ADVISORY_LOCK.householdStarter &&
          Number(l.o) === (Number(key!.k) + 2 ** 32) % 2 ** 32,
      ),
      'K11: the copy holds the starter lock, keyed by its household',
    );

    const stored = await blocksOf(tx, a.id);
    assert.deepEqual(
      stored.map(({ publicId, name, kind, starterSlug }) => ({
        publicId,
        name,
        kind,
        starterSlug,
      })),
      [
        { publicId: own.programPublicId, name: 'Our Own', kind: 'template', starterSlug: null },
        {
          publicId: first.programPublicId,
          name: 'Daily Five',
          kind: 'template',
          starterSlug: 'daily_five',
        },
      ],
      'K11: the copy is one template program, marked with its starter; no other program is',
    );
    const block = stored[1]!;
    const workouts = await tx
      .select({
        id: schema.workouts.id,
        name: schema.workouts.name,
        description: schema.workouts.description,
      })
      .from(schema.workouts)
      .where(eq(schema.workouts.blockId, block.id));
    assert.deepEqual(
      workouts.map(({ name, description }) => ({ name, description })),
      [{ name: 'Daily Five', description: DAILY_FIVE.description }],
      'K11: …with one workout, named and described as the record says',
    );
    assert.deepEqual(
      await itemsOf(tx, block.id),
      CONFIRMED,
      'K11: …holding the confirmed items in order, each on the library’s row, with no weight',
    );
    assert.deepEqual(
      await tx
        .select({
          weekday: schema.blockDayWorkouts.weekday,
          idx: schema.blockDayWorkouts.idx,
          workoutId: schema.blockDayWorkouts.workoutId,
        })
        .from(schema.blockDayWorkouts)
        .where(eq(schema.blockDayWorkouts.blockId, block.id))
        .orderBy(asc(schema.blockDayWorkouts.weekday)),
      [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, idx: 0, workoutId: workouts[0]!.id })),
      'K11: …on every day of the week, once',
    );
    assert.deepEqual(
      await tx
        .select({ id: schema.programAssignments.id })
        .from(schema.programAssignments)
        .where(eq(schema.programAssignments.blockId, block.id)),
      [],
      'K11: …and nobody is put on it',
    );

    assert.deepEqual(
      await copy(tx, a.scope, clientId.toUpperCase()),
      { ok: true, programPublicId: first.programPublicId, existed: false },
      'K11: the same tap sent again answers as it did the first time',
    );
    assert.deepEqual(
      await copy(tx, a.scope),
      { ok: true, programPublicId: first.programPublicId, existed: true },
      'K11: a second tap finds the household’s copy, and is not refused',
    );
    assert.deepEqual(await blocksOf(tx, a.id), stored, 'K11: …and neither writes a program');

    // B sends A's own clientId: an id is one household's, so it finds nothing of A's.
    const other = made(await copy(tx, b.scope, clientId), 'K11: another household copies it too');
    assert.equal(
      other.existed,
      false,
      'K11: another household’s copy is its own, never the first’s',
    );
    assert.notEqual(other.programPublicId, first.programPublicId, 'K11: …under an id of its own');
    assert.deepEqual(
      await blocksOf(tx, a.id),
      stored,
      'K11: …and the first household’s is as it was',
    );

    // Hidden, as deleting a program hides it (no writer deletes one yet).
    await tx
      .update(schema.programBlocks)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.programBlocks.id, block.id));
    assert.deepEqual(
      await copy(tx, a.scope, clientId),
      { ok: false, reason: PROGRAM_REFUSAL.not_found },
      'K11: the tap that made a copy deleted since answers not_found, and makes no second one',
    );
    const again = made(
      await copy(tx, a.scope),
      'K11: a household that deleted its copy makes another',
    );
    assert.equal(again.existed, false, 'K11: …which is new');
    assert.notEqual(again.programPublicId, first.programPublicId, 'K11: …and not the deleted one');
  });
  console.log(
    '✓ K11: copying the starter stores the confirmed Daily Five once per household, on library rows, with no weight and nobody on it; a repeat answers the same copy',
  );
}

async function verifyLibraryItems(): Promise<void> {
  await rolledBack(async (tx) => {
    await withLibrary(tx);
    const a = await household(tx, 'Verify starter items');
    // The household's own "Side plank", counted in reps, where the library's is timed.
    const mine = await ownItem(tx, a.scope, 'Side plank', TRACKING_TYPE.reps);
    // …and the household is at its item cap: a copy makes no item, so no cap refuses it.
    await tx.insert(schema.movements).values(
      Array.from({ length: MAX_HOUSEHOLD_ITEMS - 1 }, (_, i) => ({
        publicId: newId(),
        householdId: a.id,
        slug: `verify_starter_${i}`,
        name: `Verify starter ${i}`,
        isBodyweight: false,
        trackingType: TRACKING_TYPE.reps,
      })),
    );
    const owned = () =>
      tx
        .select({
          publicId: schema.movements.publicId,
          name: schema.movements.name,
          trackingType: schema.movements.trackingType,
          ctid: sql<string>`${schema.movements}.ctid::text`,
        })
        .from(schema.movements)
        .where(eq(schema.movements.householdId, a.id))
        .orderBy(asc(schema.movements.id));
    const before = await owned();
    assert.equal(before.length, MAX_HOUSEHOLD_ITEMS);
    assert.equal(before[0]!.publicId, mine);

    const result = made(await copy(tx, a.scope), 'K11: a household at its item cap still copies');
    const block = (await blocksOf(tx, a.id)).find((b) => b.publicId === result.programPublicId)!;
    assert.deepEqual(
      await itemsOf(tx, block.id),
      CONFIRMED,
      'K11: the copy uses the library’s movement, never the household’s item of the same name',
    );
    assert.deepEqual(await owned(), before, 'K11: …and no household item is made or changed');
  });

  await rolledBack(async (tx) => {
    await withLibrary(tx);
    const a = await household(tx, 'Verify starter library');
    await tx
      .update(schema.movements)
      .set({ deletedAt: sql`now()` })
      .where(
        and(
          inArray(schema.movements.slug, [DAILY_FIVE.items.at(-1)!.slug]),
          movementIsCatalog(),
          isNull(schema.movements.deletedAt),
        ),
      );
    // The household's own item under that slug does not stand in for the library's.
    await ownItem(
      tx,
      a.scope,
      DAILY_FIVE.items.at(-1)!.name,
      DAILY_FIVE.items.at(-1)!.trackingType,
    );
    assert.deepEqual(
      await copy(tx, a.scope),
      { threw: 'Error: copyStarter: the library holds no single time_sets side_plank' },
      'K11: a movement missing from the library throws',
    );
    assert.deepEqual(await blocksOf(tx, a.id), [], 'K11: …and writes nothing');
  });
  console.log(
    '✓ K11: the starter’s items are the library’s rows: a household’s own item of the same name is left alone, the item cap does not apply, and a missing library row writes nothing',
  );
}

async function verifyRefusals(): Promise<void> {
  await rolledBack(async (tx) => {
    await withLibrary(tx);
    const a = await household(tx, 'Verify starter refusals');
    const spent = newId();
    const named = await createProgram(asTx(tx), a.scope, { clientId: spent, name: 'daily  five' });
    assert.ok(named.ok, 'K11: a household names its own program Daily Five');
    const before = await blocksOf(tx, a.id);
    assert.deepEqual(
      await copy(tx, a.scope),
      { ok: false, reason: PROGRAM_REFUSAL.name_taken },
      'K11: a program already named Daily Five refuses the copy',
    );
    assert.deepEqual(
      await copy(tx, a.scope, spent),
      { ok: false, reason: PROGRAM_REFUSAL.invalid },
      'K11: a clientId already spent on another program is refused, never answered as a copy',
    );
    assert.deepEqual(
      await copy(tx, a.scope, 'not-a-uuid'),
      { ok: false, reason: PROGRAM_REFUSAL.invalid },
      'K11: a clientId that is not a uuid is refused',
    );
    assert.deepEqual(await blocksOf(tx, a.id), before, 'K11: …and no refusal writes a program');
    const gone = householdScopeForScript(2 ** 40);
    assert.deepEqual(
      await copy(tx, gone),
      { ok: false, reason: PROGRAM_REFUSAL.not_found },
      'K11: a household that is gone is not_found',
    );
  });
  console.log(
    '✓ K11: a name already taken, a spent or malformed id and a missing household are refused, with nothing written',
  );
}
