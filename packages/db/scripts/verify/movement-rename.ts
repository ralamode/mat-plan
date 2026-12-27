import assert from 'node:assert/strict';

import {
  ENTRY_UNIT_WITHOUT_QUANTITY,
  MOVEMENT_RENAME_REFUSAL,
  movementNameKey,
  movementSlug,
  newId,
  PROFILE_KIND,
  SEED_ACTIVITY_TYPE_KEYS,
  TRACKING_TYPE,
} from '@mat-plan/shared';
import { movementRenameResultSchema } from '@mat-plan/shared/program/writes';
import { CATALOG_FIXTURE } from '@mat-plan/shared/catalog/fixture';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { strengthMonthRows } from '../../src/queries/export-month';
import { hiddenEntriesForDay } from '../../src/queries/hidden-entries';
import { householdMovementRows } from '../../src/queries/household-movements';
import { MOVEMENT_HOUSEHOLD_SLUG_UNIQUE_INDEX } from '../../src/schema';
import type { HouseholdScope } from '../../src/scope';
import { itemAlreadyNamed } from '../../src/writers/program/household-items';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { renameHouseholdMovement } from '../../src/writers/program/movement-rename';
import { insertMovementOwnedBy, movementIsGlobal } from '../../src/writers/ownership';
import { newItem } from '../../src/writers/program/new-item';
import { isUniqueViolationOn } from '../../src/writers/unique-violation';

import { asDb, asTx, lockTimeoutSetBy, rolledBack, type VerifyTx } from './harness';
import { legacyStrengthFixture } from './legacy-strength-fixture';

/**
 * **Renaming an item a group made** (`MOV-1`; Beta 1 G1b chunk 8, PR 8.5): the writer, the list of a
 * group's own items, and the hidden list's name. The day page's name is proved in `day-plan.ts`, and
 * two renames at once in `../concurrency/movement-rename.ts` (PGlite has one connection).
 *
 * Every case makes its own households in a transaction that is rolled back.
 */
export async function verifyMovementRename(): Promise<void> {
  await verifyRename();
  await verifyNamesTaken();
  await verifyHelperAgreesWithNewItem();
  await verifyLogsAndReads();
}

const DAY = '2026-03-04';
const LIBRARY = CATALOG_FIXTURE;

async function household(tx: VerifyTx, name: string) {
  const [row] = await tx
    .insert(schema.households)
    .values({ publicId: newId(), name })
    .returning({ id: schema.households.id });
  const scope = householdScopeForScript(row!.id);
  return { id: row!.id, scope };
}

async function item(tx: VerifyTx, scope: HouseholdScope, name: string, slug = movementSlug(name)) {
  const publicId = newId();
  await insertMovementOwnedBy(asTx(tx), scope, {
    publicId,
    slug,
    name,
    isBodyweight: false,
    trackingType: TRACKING_TYPE.reps,
  });
  return publicId;
}

/** Everything a rename may not touch, with what it may: `ctid` moves on any write. */
async function stored(tx: VerifyTx, publicId: string) {
  const [row] = await tx
    .select({
      id: schema.movements.id,
      householdId: schema.movements.householdId,
      name: schema.movements.name,
      slug: schema.movements.slug,
      deletedAt: schema.movements.deletedAt,
      ctid: sql<string>`${schema.movements}.ctid::text`,
    })
    .from(schema.movements)
    .where(eq(schema.movements.publicId, publicId));
  assert.ok(row, 'MOV-1: the item is still there');
  return row;
}

async function rename(
  tx: VerifyTx,
  scope: HouseholdScope,
  movementPublicId: string,
  seenName: string,
  name: string,
) {
  // A throw becomes a value, so a mutation that makes one fails the assertion that names the rule.
  const result = await renameHouseholdMovement(
    asTx(tx),
    scope,
    { movementPublicId, name, seenName },
    LIBRARY,
  ).catch((e: unknown) => ({ threw: String(e).slice(0, 80) }));
  if (!('threw' in result)) movementRenameResultSchema.parse(result);
  return result;
}

const NOT_FOUND = { ok: false, reason: MOVEMENT_RENAME_REFUSAL.not_found };
const STALE = { ok: false, reason: MOVEMENT_RENAME_REFUSAL.stale };

async function verifyRename(): Promise<void> {
  await rolledBack(async (tx) => {
    const a = await household(tx, 'Verify rename A');
    const b = await household(tx, 'Verify rename B');
    // B holds the slug A will rename to, spelled its own way, and first, so a check that forgot its
    // group would meet B's row before A's.
    const sameSlug = await item(tx, b.scope, 'garden HOP');
    assert.equal(movementSlug('garden HOP'), movementSlug('Garden Hop'));
    const beforeSameSlug = await stored(tx, sameSlug);
    const mine = await item(tx, a.scope, 'Garden Hopz');
    const theirs = await item(tx, b.scope, 'Porch Hold');
    const [library] = await tx
      .select({ publicId: schema.movements.publicId, name: schema.movements.name })
      .from(schema.movements)
      .where(and(movementIsGlobal(), isNull(schema.movements.deletedAt)))
      .limit(1);
    assert.ok(library, 'MOV-1: the database holds a library movement');

    // Ownership first: each of these must fail on its own rule.
    const beforeTheirs = await stored(tx, theirs);
    assert.deepEqual(
      await rename(tx, a.scope, theirs, 'Porch Hold', 'Porch Hold Two'),
      NOT_FOUND,
      'MOV-1: another group’s item is not found',
    );
    assert.deepEqual(await stored(tx, theirs), beforeTheirs, 'MOV-1: …and is not written');
    const beforeLibrary = await stored(tx, library.publicId);
    assert.deepEqual(
      await rename(tx, a.scope, library.publicId, library.name, 'Our Own Name'),
      NOT_FOUND,
      'MOV-1: a library movement is not found, the same answer',
    );
    assert.deepEqual(await stored(tx, library.publicId), beforeLibrary, 'MOV-1: …nor written');
    assert.deepEqual(
      await rename(tx, a.scope, newId(), 'Garden Hopz', 'Garden Hop'),
      NOT_FOUND,
      'MOV-1: an unknown id is not found, the same answer',
    );
    assert.deepEqual(
      await renameHouseholdMovement(asTx(tx), a.scope, { movementPublicId: mine }, LIBRARY),
      { ok: false, reason: MOVEMENT_RENAME_REFUSAL.invalid },
      'MOV-1: an input the schema refuses is invalid',
    );

    const before = await stored(tx, mine);
    assert.deepEqual(
      await rename(tx, a.scope, mine, 'Garden Hop Old', 'Garden Hop'),
      STALE,
      'MOV-1: a form showing an older name is stale',
    );
    assert.deepEqual(await stored(tx, mine), before, 'MOV-1: …and writes nothing');

    const { set: timeoutSet, result: first } = await lockTimeoutSetBy(tx, () =>
      rename(tx, a.scope, mine, 'Garden Hopz', 'Garden Hop'),
    );
    const renamed = { ok: true, publicId: mine, name: 'Garden Hop', previousName: 'Garden Hopz' };
    assert.deepEqual(
      first,
      renamed,
      'MOV-1: a group renames its own item, whatever name another group’s item has',
    );
    assert.ok(timeoutSet, 'MOV-1: the rename sets lock_timeout before it waits on a lock');
    const after = await stored(tx, mine);
    assert.deepEqual(
      { ...after, ctid: '' },
      { ...before, ctid: '', name: 'Garden Hop', slug: 'garden_hop' },
      'MOV-1: the name and its slug change, and nothing else',
    );
    assert.deepEqual(
      await rename(tx, a.scope, mine, 'Garden Hopz', 'Garden Hop'),
      renamed,
      'MOV-1: a replay answers exactly what the first answered',
    );
    assert.equal((await stored(tx, mine)).ctid, after.ctid, 'MOV-1: …and writes nothing');

    // Typed text follows the new name; the old one is free again.
    const typed = (name: string) =>
      newItem(asTx(tx), a.scope, { name, trackingType: TRACKING_TYPE.reps }, LIBRARY);
    const corrected = await typed('garden hop');
    assert.ok(
      corrected.ok && corrected.existed && corrected.itemPublicId === mine,
      'MOV-1: the new name typed in the builder selects the renamed item',
    );
    // Undo is the same write, the other way round.
    assert.deepEqual(
      await rename(tx, a.scope, mine, 'Garden Hop', 'Garden Hopz'),
      { ok: true, publicId: mine, name: 'Garden Hopz', previousName: 'Garden Hop' },
      'MOV-1: undo gives the old name back',
    );
    assert.equal((await stored(tx, mine)).slug, before.slug, 'MOV-1: …and its slug');
    await rename(tx, a.scope, mine, 'Garden Hopz', 'Garden Hop');
    const old = await typed('Garden Hopz');
    assert.ok(old.ok && !old.existed, 'MOV-1: the old name, typed again, makes a new item');

    // A deleted item, and a group that is gone.
    await tx
      .update(schema.movements)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.movements.publicId, mine));
    assert.deepEqual(
      await rename(tx, a.scope, mine, 'Garden Hop', 'Garden Step'),
      NOT_FOUND,
      'MOV-1: a deleted item is not found',
    );
    // …but its row still holds its slug, which only the unique index sees.
    const live = await item(tx, a.scope, 'Yard Weave');
    let detail: unknown;
    await tx
      .transaction((sp) =>
        sp
          .update(schema.movements)
          .set({ slug: 'garden_hop' })
          .where(eq(schema.movements.publicId, live)),
      )
      .catch((e: unknown) => (detail = e));
    assert.ok(
      isUniqueViolationOn(detail, MOVEMENT_HOUSEHOLD_SLUG_UNIQUE_INDEX),
      'MOV-1: a deleted item’s row still holds its slug (non-vacuity)',
    );
    assert.deepEqual(
      await rename(tx, a.scope, live, 'Yard Weave', 'Garden Hop'),
      { ok: false, reason: MOVEMENT_RENAME_REFUSAL.name_taken, conflictName: 'Garden Hop' },
      'MOV-1: a name only the unique index refuses is name_taken, with the group’s own spelling',
    );
    assert.deepEqual(
      await stored(tx, sameSlug),
      beforeSameSlug,
      'MOV-1: another group’s item with the same name is never written',
    );
    assert.equal((await stored(tx, live)).name, 'Yard Weave', 'MOV-1: …and writes nothing');

    const gone = await household(tx, 'Verify rename gone');
    await tx.delete(schema.households).where(eq(schema.households.id, gone.id));
    assert.deepEqual(
      await rename(tx, gone.scope, live, 'Yard Weave', 'Yard Step'),
      NOT_FOUND,
      'MOV-1: a group that is gone is not_found',
    );
  });
  console.log(
    '✓ MOV-1: a group renames its own item only; stale, replay, undo and a deleted name each answer',
  );
}

async function verifyNamesTaken(): Promise<void> {
  await rolledBack(async (tx) => {
    const { scope } = await household(tx, 'Verify rename names');
    const nameTaken = (conflictName: string) => ({
      ok: false,
      reason: MOVEMENT_RENAME_REFUSAL.name_taken,
      conflictName,
    });
    const catalogName = (conflictName: string) => ({
      ok: false,
      reason: MOVEMENT_RENAME_REFUSAL.catalog_name,
      conflictName,
    });

    await item(tx, scope, 'Porch Jump');
    const typo = await item(tx, scope, 'Porch Jumpz');
    assert.deepEqual(
      await rename(tx, scope, typo, 'Porch Jumpz', 'Porch Jumps'),
      nameTaken('Porch Jump'),
      'MOV-1: a name that reads as another of the group’s items is taken, though its slug is free',
    );
    assert.deepEqual(
      await rename(tx, scope, typo, 'Porch Jumpz', 'porch  JUMP'),
      nameTaken('Porch Jump'),
      'MOV-1: …and so is that item’s own name in another case',
    );

    // An item never blocks itself: these two names read the same and have different slugs.
    const own = await item(tx, scope, 'Porch push ups');
    assert.deepEqual(
      await rename(tx, scope, own, 'Porch push ups', 'Porch pushups'),
      { ok: true, publicId: own, name: 'Porch pushups', previousName: 'Porch push ups' },
      'MOV-1: an item can take a name that reads as its own',
    );

    const press = LIBRARY.find((e) => e.slug === 'overhead_press')!;
    for (const name of [press.name, press.name.toUpperCase(), press.aliases[0]!]) {
      assert.deepEqual(
        await rename(tx, scope, typo, 'Porch Jumpz', name),
        catalogName(press.name),
        `MOV-1: "${name}" names a library movement`,
      );
    }

    // A group's row already on a library movement's key, by a plural: "skip the check when it reads
    // as the same movement" would hand it the library's slug here.
    const squat = LIBRARY.find((e) => e.slug === 'goblet_squat')!;
    const plural = `${squat.name}s`;
    const shadow = await item(tx, scope, plural);
    assert.equal(
      movementNameKey(plural),
      movementNameKey(squat.name),
      'MOV-1: the plural reads as the library movement',
    );
    assert.notEqual(movementSlug(plural), squat.slug, 'MOV-1: the plural has a slug of its own');
    assert.deepEqual(
      await rename(tx, scope, shadow, plural, squat.name),
      catalogName(squat.name),
      'MOV-1: a plural of a library movement cannot take the library’s own slug',
    );
    assert.equal(
      (await stored(tx, shadow)).slug,
      movementSlug(plural),
      'MOV-1: …and keeps its slug',
    );

    // A row that shares a library movement's slug since before the library had it: a case-only fix.
    const legacy = await item(tx, scope, press.name.toLowerCase(), press.slug);
    assert.deepEqual(
      await rename(tx, scope, legacy, press.name.toLowerCase(), press.name.toUpperCase()),
      {
        ok: true,
        publicId: legacy,
        name: press.name.toUpperCase(),
        previousName: press.name.toLowerCase(),
      },
      'MOV-1: a change of case alone is allowed, whatever else has the slug',
    );
  });
  console.log('✓ MOV-1: a name another item has is refused with that item’s name');
}

/** `itemAlreadyNamed` and `newItem` ask the same question of a name, so they must find the same item. */
async function verifyHelperAgreesWithNewItem(): Promise<void> {
  await rolledBack(async (tx) => {
    const { scope } = await household(tx, 'Verify rename agreement');
    const exec = asTx(tx);
    const other = await item(tx, scope, 'Unrelated Drill');
    await item(tx, scope, 'Fence Row');
    await item(tx, scope, 'Single-leg RDL');
    const press = LIBRARY.find((e) => e.slug === 'overhead_press')!;
    // Shadowed by the library's slug: the picker lists the library's row, and both must answer it.
    await item(tx, scope, `${press.name} (ours)`, press.slug);
    const names = [
      ...LIBRARY.flatMap((e) => [e.name, ...e.aliases]),
      'Fence Rows',
      'fence row',
      'Single-leg RDL',
      'Nobody Has This',
    ];
    let found = 0;
    for (const name of names) {
      const named = await itemAlreadyNamed(exec, scope, name, LIBRARY, { exceptPublicId: other });
      await rolledBack(async (sp) => {
        const answer = await newItem(
          asTx(sp),
          scope,
          { name, trackingType: TRACKING_TYPE.reps },
          LIBRARY,
        );
        assert.ok(answer.ok, `MOV-1: newItem takes "${name}"`);
        assert.deepEqual(
          named ?? null,
          answer.existed ? { name: answer.name, owner: answer.owner } : null,
          `MOV-1: the rename’s check and newItem find the same item for "${name}"`,
        );
      }, tx);
      if (named) found += 1;
    }
    assert.equal(found, names.length - 1, 'MOV-1: every name but the new one is found');
  });
  console.log('✓ MOV-1: the rename’s name check and newItem agree on every library name and alias');
}

async function verifyLogsAndReads(): Promise<void> {
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const a = await household(tx, 'Verify rename logs A');
    const b = await household(tx, 'Verify rename logs B');
    const athlete = async (householdId: number) => {
      const [row] = await tx
        .insert(schema.profiles)
        .values({
          publicId: newId(),
          name: 'Verify rename athlete',
          kind: PROFILE_KIND.kid,
          householdId,
        })
        .returning({ id: schema.profiles.id, publicId: schema.profiles.publicId });
      return row!;
    };
    const ours = await athlete(a.id);
    const theirs = await athlete(b.id);
    const [activity] = await tx
      .select({ id: schema.activityTypes.id })
      .from(schema.activityTypes)
      .where(eq(schema.activityTypes.key, SEED_ACTIVITY_TYPE_KEYS.scLift));

    // The older item is stored second, so its date and its id disagree about which comes first.
    const unused = await item(tx, a.scope, 'Yard Weave');
    const logged = await item(tx, a.scope, 'Garden Hopz');
    await tx
      .update(schema.movements)
      .set({ createdAt: new Date('2026-01-05T12:00:00Z') })
      .where(eq(schema.movements.publicId, logged));
    await item(tx, b.scope, 'Porch Hold');
    const deleted = await item(tx, a.scope, 'Shed Climb');
    await tx
      .update(schema.movements)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.movements.publicId, deleted));
    const loggedId = (await stored(tx, logged)).id;

    const {
      entries: [live, hidden],
    } = await legacyStrengthFixture(exec, {
      profilePublicId: ours.publicId,
      scope: a.scope,
      day: DAY,
      activityTypeId: activity!.id,
      movements: [1, 2].map(() => ({
        movementId: loggedId,
        movementName: 'garden hopz',
        unit: 'lb' as const,
        prescribedSnapshot: '3 × 5',
        sets: [{ reps: 5, weight: 10 }],
      })),
    });
    // Group B's log naming group A's item: the known data fault, which no writer makes.
    const [foreign] = await tx
      .insert(schema.entries)
      .values({
        publicId: newId(),
        clientId: newId(),
        profileId: theirs.id,
        activityDate: DAY,
        unit: ENTRY_UNIT_WITHOUT_QUANTITY.reps,
        movementName: 'as B logged it',
        activityTypeId: activity!.id,
        movementId: loggedId,
      })
      .returning({ id: schema.entries.id });
    const hide = (id: number, on: boolean) =>
      tx
        .update(schema.entries)
        .set({ deletedAt: on ? sql`now()` : null })
        .where(eq(schema.entries.id, id));
    await hide(hidden!.id, true);

    const list = async (scope: HouseholdScope) =>
      (await householdMovementRows(exec, { scope })).map((r) => [r.publicId, r.name, r.uses]);
    const listed = await list(a.scope);
    assert.deepEqual(
      listed.map(([publicId, name]) => [publicId, name]),
      [
        [logged, 'Garden Hopz'],
        [unused, 'Yard Weave'],
      ],
      'MOV-1: the list is the group’s own items, oldest first: no other group’s, none deleted',
    );
    assert.deepEqual(
      listed.map(([, , uses]) => uses),
      [1, 0],
      'MOV-1: an item’s uses are the live logs of the group’s own athletes, never another group’s',
    );

    const logs = () =>
      tx
        .select({
          id: schema.entries.id,
          name: schema.entries.movementName,
          snapshot: schema.entries.prescribedSnapshot,
          movementId: schema.entries.movementId,
          ctid: sql<string>`${schema.entries}.ctid::text`,
        })
        .from(schema.entries)
        .where(eq(schema.entries.movementId, loggedId))
        .orderBy(schema.entries.id);
    const before = await logs();
    const answer = await rename(tx, a.scope, logged, 'Garden Hopz', 'Garden Hop');
    assert.ok('ok' in answer && answer.ok, 'MOV-1: the logged item is renamed');
    assert.deepEqual(await logs(), before, 'MOV-1: a rename writes no log');

    // The hidden list: the group's own item by its current name; another group's as it was logged.
    const hiddenNames = async (profilePublicId: string, scope: HouseholdScope) =>
      (await hiddenEntriesForDay(exec, { profilePublicId, scope, day: DAY })).map(
        (r) => r.movementName,
      );
    assert.deepEqual(
      await hiddenNames(ours.publicId, a.scope),
      ['Garden Hop'],
      'MOV-1: the hidden list shows the group’s own item by its current name',
    );
    await hide(foreign!.id, true);
    assert.deepEqual(
      await hiddenNames(theirs.publicId, b.scope),
      ['as B logged it'],
      'MOV-1: a log naming another group’s item keeps the logged name after that group renames it',
    );
    await hide(foreign!.id, false);

    // The export prints the item's slug, so it follows a rename; for B's faulty log that is A's
    // current slug. Pinned as it is today: B's export already prints A's slug without a rename.
    const slugs = async (profilePublicId: string, scope: HouseholdScope) =>
      (await strengthMonthRows(asDb(tx), { profilePublicId, scope, month: DAY.slice(0, 7) })).map(
        (r) => r.movementSlug,
      );
    assert.deepEqual(
      [await slugs(ours.publicId, a.scope), await slugs(theirs.publicId, b.scope)],
      [['garden_hop'], ['garden_hop']],
      'MOV-1: the export prints the item’s current slug, for a log in another group too',
    );

    // A deleted athlete's logs do not count; an archived one's do.
    await tx
      .update(schema.profiles)
      .set({ archivedAt: sql`now()` })
      .where(eq(schema.profiles.id, ours.id));
    assert.equal(
      (await list(a.scope))[0]?.[2],
      1,
      'MOV-1: an archived athlete’s logs count as uses',
    );
    await tx
      .update(schema.profiles)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.profiles.id, ours.id));
    assert.equal(
      (await list(a.scope))[0]?.[2],
      0,
      'MOV-1: a deleted athlete’s logs do not count as uses',
    );
    assert.ok(live, 'MOV-1: the live log was planted');
  });
  console.log(
    '✓ MOV-1: a rename writes no log; the list counts the group’s live logs; the hidden list never shows another group’s current name',
  );
}
