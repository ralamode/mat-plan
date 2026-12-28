import assert from 'node:assert/strict';

import { HOUSEHOLD_DEFAULT_NAME, newId, RENAME_HOUSEHOLD_REFUSAL } from '@mat-plan/shared';
import { renameHouseholdResultSchema } from '@mat-plan/shared/program/writes';
import { eq, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { householdName } from '../../src/queries/household-name';
import { renameHousehold } from '../../src/writers/household';
import { householdScopeForScript } from '../../src/writers/household-scope-script';

import { asOwner, asTx, rivalBeforeUpdate, rolledBack, type VerifyTx } from './harness';

/**
 * **An admin renames their own group** (`GROUP-1` PR 1; plan `docs/plans/beta1-group-rename.md`
 * § Test plan): the writer `renameHousehold` and the read `householdName`. A forged member scope is
 * proved in `verify.ts`, the one file `src/scope.test.ts` lets forge an owner; a rename waiting on an
 * erasure in `../concurrency/household.ts` (PGlite has one connection).
 *
 * 🔴 **Both groups are called "Home", the name most groups have.** With two different names,
 * `name = seenName` alone would keep the other group's row out of the `UPDATE`, and a lost household
 * conjunct would stay green. The other group is made first, so it has the lower id and is the row an
 * unscoped read meets first; the reads are proved after a rename, when the two names differ.
 *
 * Every case runs in a transaction that is rolled back.
 */
export async function verifyHouseholdRename(): Promise<void> {
  await verifyRenameStaysInItsGroup();
  await verifyStaleAndReplay();
  await verifyRivalsAroundTheWrite();
  console.log(
    '✓ GROUP-1: a rename changes only the caller’s group, even beside a group of the same name; ' +
      'a stale form writes nothing; a replay writes nothing; a rival, a delete or a flip around the ' +
      'write each answer without overwriting',
  );
}

/** A moment before any transaction here, so a write's `now()` is seen to move `updated_at`. */
const LONG_AGO = new Date('2020-01-01T00:00:00Z');

async function group(tx: VerifyTx, name: string) {
  const [row] = await tx
    .insert(schema.households)
    .values({ publicId: newId(), name, createdAt: LONG_AGO, updatedAt: LONG_AGO })
    .returning({ id: schema.households.id });
  const GROUP_SCOPE = householdScopeForScript(row!.id);
  return { id: row!.id, owner: asOwner(GROUP_SCOPE, 'GROUP-1') };
}

/** Everything a rename may change, with `ctid`, which moves on any write. */
async function stored(tx: VerifyTx, id: number) {
  const [row] = await tx
    .select({
      name: schema.households.name,
      updatedAt: schema.households.updatedAt,
      ctid: sql<string>`${schema.households}.ctid::text`,
    })
    .from(schema.households)
    .where(eq(schema.households.id, id));
  return row!;
}

/** Each answer must be one the contract can carry. */
function answer(result: unknown, what: string) {
  const parsed = renameHouseholdResultSchema.safeParse(result);
  assert.ok(parsed.success, `GROUP-1: ${what}: the answer parses as a rename result`);
  return result;
}

async function verifyRenameStaysInItsGroup() {
  await rolledBack(async (tx) => {
    const other = await group(tx, HOUSEHOLD_DEFAULT_NAME);
    const mine = await group(tx, HOUSEHOLD_DEFAULT_NAME);
    assert.ok(other.id < mine.id, 'GROUP-1: the other group has the lower id');
    const otherBefore = await stored(tx, other.id);

    assert.deepEqual(
      answer(
        await renameHousehold(asTx(tx), mine.owner, {
          name: 'Mat Rats',
          seenName: HOUSEHOLD_DEFAULT_NAME,
        }),
        'a rename',
      ),
      { ok: true },
      'GROUP-1: an admin renames their own group',
    );
    const after = await stored(tx, mine.id);
    assert.equal(after.name, 'Mat Rats', 'GROUP-1: the caller’s group has the new name');
    assert.ok(after.updatedAt > LONG_AGO, 'GROUP-1: and its updated_at moved');
    assert.deepEqual(
      await stored(tx, other.id),
      otherBefore,
      'GROUP-1: the other group called Home is not touched: its name, updated_at and row stay',
    );

    // The read, now that the two names differ: each group reads its own.
    assert.equal(
      await householdName(asTx(tx), mine.owner),
      'Mat Rats',
      'GROUP-1: the read gives the caller’s group’s name, never another group’s',
    );
    assert.equal(
      await householdName(asTx(tx), other.owner),
      HOUSEHOLD_DEFAULT_NAME,
      'GROUP-1: and the other group reads its own',
    );

    // A stale answer names the caller's own name, never the other group's.
    assert.deepEqual(
      answer(
        await renameHousehold(asTx(tx), mine.owner, {
          name: 'Mat Cats',
          seenName: HOUSEHOLD_DEFAULT_NAME,
        }),
        'a stale rename',
      ),
      { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.stale, current: 'Mat Rats' },
      'GROUP-1: a stale answer carries the caller’s group’s current name',
    );

    // A group that is gone answers not_found, and its row is not written.
    await tx
      .update(schema.households)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.households.id, other.id));
    const goneBefore = await stored(tx, other.id);
    assert.deepEqual(
      answer(
        await renameHousehold(asTx(tx), other.owner, {
          name: 'Ghosts',
          seenName: HOUSEHOLD_DEFAULT_NAME,
        }),
        'a deleted group',
      ),
      { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.not_found },
      'GROUP-1: a deleted group is not found',
    );
    assert.equal(await householdName(asTx(tx), other.owner), null, 'GROUP-1: and reads no name');
    assert.deepEqual(await stored(tx, other.id), goneBefore, 'GROUP-1: and is not written');
  });
}

async function verifyStaleAndReplay() {
  await rolledBack(async (tx) => {
    const mine = await group(tx, HOUSEHOLD_DEFAULT_NAME);
    const rename = (name: string, seenName: string) =>
      renameHousehold(asTx(tx), mine.owner, { name, seenName });

    const untouched = await stored(tx, mine.id);
    assert.deepEqual(
      answer(await rename('Mat Rats', 'Our Place'), 'a stale rename'),
      { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.stale, current: HOUSEHOLD_DEFAULT_NAME },
      'GROUP-1: a form showing another name is answered stale, with the stored name',
    );
    assert.deepEqual(await stored(tx, mine.id), untouched, 'GROUP-1: and nothing is written');

    assert.deepEqual(
      answer(await rename('Mat Rats', 'Line one\nline two'), 'an invalid seen name'),
      { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.invalid },
      'GROUP-1: a seen name the rule refuses is invalid',
    );
    assert.deepEqual(await stored(tx, mine.id), untouched, 'GROUP-1: and nothing is written');

    assert.deepEqual(answer(await rename('Mat Rats', HOUSEHOLD_DEFAULT_NAME), 'a rename'), {
      ok: true,
    });
    const landed = await stored(tx, mine.id);
    assert.deepEqual(
      answer(await rename('Mat Rats', HOUSEHOLD_DEFAULT_NAME), 'a replay'),
      { ok: true },
      'GROUP-1: the same rename again (its answer lost) answers ok, not stale',
    );
    assert.deepEqual(
      await stored(tx, mine.id),
      landed,
      'GROUP-1: and the replay writes nothing: the row and updated_at stay',
    );
  });
}

async function verifyRivalsAroundTheWrite() {
  await rolledBack(async (tx) => {
    const mine = await group(tx, HOUSEHOLD_DEFAULT_NAME);
    const setName = (name: string) => () =>
      tx.update(schema.households).set({ name }).where(eq(schema.households.id, mine.id));

    // A rival rename between the read and the UPDATE: not overwritten, answered stale.
    assert.deepEqual(
      answer(
        await renameHousehold(rivalBeforeUpdate(asTx(tx), setName('Rival Name')), mine.owner, {
          name: 'Mat Rats',
          seenName: HOUSEHOLD_DEFAULT_NAME,
        }),
        'a rival rename',
      ),
      { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.stale, current: 'Rival Name' },
      'GROUP-1: a rename committed between the read and the UPDATE is not overwritten',
    );
    assert.equal((await stored(tx, mine.id)).name, 'Rival Name', 'GROUP-1: the rival name stands');

    // A name that changed away and back around the write: nothing written, and `retry`, never a
    // `stale` that names the very name the form shows.
    await setName(HOUSEHOLD_DEFAULT_NAME)();
    assert.deepEqual(
      answer(
        await renameHousehold(
          rivalBeforeUpdate(asTx(tx), setName('Away'), setName(HOUSEHOLD_DEFAULT_NAME)),
          mine.owner,
          { name: 'Mat Rats', seenName: HOUSEHOLD_DEFAULT_NAME },
        ),
        'a flip around the write',
      ),
      { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.retry },
      'GROUP-1: a name that changed away and back around the UPDATE answers retry',
    );
    assert.equal(
      (await stored(tx, mine.id)).name,
      HOUSEHOLD_DEFAULT_NAME,
      'GROUP-1: and the name is the one put back, not the rename',
    );

    // A soft delete between the read and the UPDATE: not found, and the deleted row keeps its name.
    const deletes = () =>
      tx
        .update(schema.households)
        .set({ deletedAt: sql`now()` })
        .where(eq(schema.households.id, mine.id));
    assert.deepEqual(
      answer(
        await renameHousehold(rivalBeforeUpdate(asTx(tx), deletes), mine.owner, {
          name: 'Mat Rats',
          seenName: HOUSEHOLD_DEFAULT_NAME,
        }),
        'a delete around the write',
      ),
      { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.not_found },
      'GROUP-1: a group deleted between the read and the UPDATE is not found',
    );
    assert.equal(
      (await stored(tx, mine.id)).name,
      HOUSEHOLD_DEFAULT_NAME,
      'GROUP-1: and the deleted group is not renamed',
    );
  });
}
