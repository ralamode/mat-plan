import assert from 'node:assert/strict';

import { MAX_DAY_EXTRAS, newId, PROFILE_KIND, ROW_REFUSAL, WEEKDAYS } from '@mat-plan/shared';
import type { ExtraResult } from '@mat-plan/shared/program/writes';
import { and, eq, isNull } from 'drizzle-orm';

import { schema } from '../../src/client';
import { addExtra, removeExtra, restoreExtra } from '../../src/writers/day';
import { clearDay, restoreClear, type RestoreClearResult } from '../../src/writers/hide';
import { fillExtras } from '../fill-extras';

import type { RaceCase, Session } from './harness';
import { householdWith, loggableItem, race, RACE_DAY, type Write } from './fixture';
import { renames } from './movement-rename';

/**
 * **An extra being added while something else happens to it** (Beta 1 G1 chunk 2w 2w8). Staged as
 * `./movement-rename.ts` stages its own: the winner holds its transaction open, and the loser must
 * be reported blocked by it before it commits.
 *
 * The rename case proves that the rename waits, not that `addExtra` takes its own lock on the item:
 * by the time the rename starts, the stored entry's foreign key holds the same lock. The writer's own
 * lock is pinned by mutation 1076.
 *
 * **The day's limit** (`MAX_DAY_EXTRAS`): each write that counts is raced against its own kind with
 * room for one. Paired with an Add, whose lock is exclusive, a write under a shared lock would still
 * wait, and dropping its own exclusive lock (mutations 1126–1128) would go unseen.
 */

/** A household with one item, and an athlete on a program today who may add it as an extra. */
async function world(setup: Session) {
  const { id, scope, ids } = await householdWith(setup, ['Yard One']);
  const item = ids[0]!;
  const {
    profilePublicId: athlete,
    activityTypeId,
    profileId,
  } = await loggableItem(setup, id, item);
  /** One send of `clientId`. A throw is an answer too, so the case fails on its own assertion. */
  const adds =
    (clientId: string, profilePublicId = athlete): Write<ExtraResult | { threw: string }> =>
    async (exec, inScope) => {
      try {
        // The writer opens its own transaction; inside the race's it is a savepoint.
        return await addExtra(exec as Session['db'], {
          scope: inScope,
          today: RACE_DAY,
          activityTypeId,
          input: {
            clientId,
            profilePublicId,
            day: RACE_DAY,
            itemPublicId: item,
            sets: 3,
            amount: 10,
          },
        });
      } catch (error) {
        return { threw: String(error) };
      }
    };
  const names = () =>
    setup.db
      .select({ name: schema.entries.movementName })
      .from(schema.entries)
      .where(eq(schema.entries.profileId, profileId));
  const [movement] = await setup.db
    .select({ id: schema.movements.id })
    .from(schema.movements)
    .where(eq(schema.movements.publicId, item));
  /** Fills the day until it has room for one more extra. */
  const roomForOne = async () =>
    fillExtras(setup.db, {
      profileId,
      day: RACE_DAY,
      activityTypeId,
      movementId: movement!.id,
      n: MAX_DAY_EXTRAS - 1 - (await live()),
    });
  /** The athlete's live extras. Nothing else is logged for them in these cases. */
  const live = async () =>
    (
      await setup.db
        .select({ id: schema.entries.id })
        .from(schema.entries)
        .where(and(eq(schema.entries.profileId, profileId), isNull(schema.entries.deletedAt)))
    ).length;
  /** A stored extra's id. */
  const added = async () => {
    const r = await adds(newId())(setup.db, scope);
    assert.ok('ok' in r && r.ok, '2w8 race: the setup stores an extra');
    return r.entryPublicId;
  };
  const target = (entryPublicId: string) => ({
    scope,
    today: RACE_DAY,
    input: { profilePublicId: athlete, day: RACE_DAY, entryPublicId, clientId: newId() },
  });
  return { scope, item, adds, names, athlete, householdId: id, roomForOne, live, added, target };
}

/** The second of two writes that each wanted the day's last place. */
const FULL = { ok: false, reason: ROW_REFUSAL.limit_reached };

/** Puts a second athlete on the household's program, from the race's day, on every weekday. */
async function putOnTheSameProgram(on: Session, householdId: number, profileId: number) {
  const [block] = await on.db
    .select({ id: schema.programBlocks.id })
    .from(schema.programBlocks)
    .where(eq(schema.programBlocks.householdId, householdId));
  const [assignment] = await on.db
    .insert(schema.programAssignments)
    .values({ publicId: newId(), profileId, blockId: block!.id, idx: 0, activeFrom: RACE_DAY })
    .returning({ id: schema.programAssignments.id });
  await on.db.insert(schema.programAssignmentWeekdays).values(
    WEEKDAYS.map((weekday) => ({
      assignmentId: assignment!.id,
      weekday,
      effectiveFrom: RACE_DAY,
    })),
  );
}

export const EXTRA_RACE_CASES: readonly RaceCase[] = [
  {
    name: 'extras: one Add sent twice at once: one extra is stored, and both are told about it',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { scope, adds, names } = await world(setup);
      const clientId = newId();
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        adds(clientId),
        adds(clientId),
        '2w8 race: the second send waits for the first',
      );
      assert.ok('ok' in won && won.ok, '2w8 race: the first send stores the extra');
      assert.deepEqual(lost, won, '2w8 race: the second send answers the extra the first stored');
      assert.equal((await names()).length, 1, '2w8 race: one extra is stored');
    },
  },
  {
    name: 'extras: one client id sent for two athletes at once: the second is not told of the first’s extra',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { scope, adds, names, householdId } = await world(setup);
      // Two athletes, so neither waits on the other's profile: the id itself is what they meet on.
      const other = newId();
      const [profile] = await setup.db
        .insert(schema.profiles)
        .values({ publicId: other, name: 'Race sibling', kind: PROFILE_KIND.kid, householdId })
        .returning({ id: schema.profiles.id });
      await putOnTheSameProgram(setup, householdId, profile!.id);
      const clientId = newId();
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        adds(clientId),
        adds(clientId, other),
        '2w8 race: the second athlete’s send waits for the first',
      );
      assert.ok('ok' in won && won.ok, '2w8 race: the first athlete’s extra is stored');
      assert.deepEqual(
        lost,
        { ok: false, reason: ROW_REFUSAL.not_found },
        '2w8 race: a send that met another athlete’s extra answers not_found',
      );
      assert.equal((await names()).length, 1, '2w8 race: the first athlete has one extra');
    },
  },
  {
    name: 'extras: two Adds with room for one: one is stored, the other told the day is full',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { scope, adds, roomForOne, live } = await world(setup);
      await roomForOne();
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        adds(newId()),
        adds(newId()),
        '2w8 limit race: the second Add waits for the first',
      );
      assert.ok('ok' in won && won.ok, '2w8 limit race: the first Add is stored');
      assert.deepEqual(lost, FULL, '2w8 limit race: the second Add is told the day is full');
      assert.equal(await live(), MAX_DAY_EXTRAS, '2w8 limit race: two Adds leave the day full');
    },
  },
  {
    name: 'extras: two Undos with room for one: one extra comes back, the other Undo is told the day is full',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { scope, added, target, roomForOne, live } = await world(setup);
      const removed = [await added(), await added()];
      for (const id of removed) {
        assert.ok((await removeExtra(setup.db, target(id))).ok, '2w8 limit race: a Remove');
      }
      await roomForOne();
      const undoes =
        (id: string): Write<ExtraResult> =>
        (exec) =>
          restoreExtra(exec as Session['db'], target(id));
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        undoes(removed[0]!),
        undoes(removed[1]!),
        '2w8 limit race: the second Undo waits for the first',
      );
      assert.equal(won.ok, true, '2w8 limit race: the first Undo brings its extra back');
      assert.deepEqual(lost, FULL, '2w8 limit race: the second Undo is told the day is full');
      assert.equal(await live(), MAX_DAY_EXTRAS, '2w8 limit race: two Undos leave the day full');
    },
  },
  {
    name: 'extras: Restore all on two clears with room for one: one extra comes back, the other is left under its clear',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { scope, athlete, added, roomForOne, live } = await world(setup);
      const theDay = { profilePublicId: athlete, scope, day: RACE_DAY };
      const clearOne = async () => {
        await added();
        const cleared = await clearDay(setup.db, theDay);
        assert.ok('hiddenAt' in cleared, '2w8 limit race: a clear');
        return cleared.hiddenAt;
      };
      const clears = [await clearOne(), await clearOne()];
      await roomForOne();
      const restores =
        (hiddenAt: string): Write<RestoreClearResult> =>
        (exec) =>
          restoreClear(exec, { ...theDay, hiddenAt });
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        restores(clears[0]!),
        restores(clears[1]!),
        '2w8 limit race: the second Restore all waits for the first',
      );
      assert.ok('items' in won && won.pastLimit === 0, '2w8 limit race: the first clear is back');
      assert.deepEqual(
        lost,
        { items: [], pastLimit: 1 },
        '2w8 limit race: the second clear keeps the extra the day has no room for',
      );
      assert.equal(
        await live(),
        MAX_DAY_EXTRAS,
        '2w8 limit race: two Restore alls leave the day full',
      );
    },
  },
  {
    name: 'extras: an item renamed while it is being added as an extra: the rename waits for the extra',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { scope, item, adds, names } = await world(setup);
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        adds(newId()),
        renames(item, 'Yard One', 'Porch Jump'),
        '2w8 race: the rename waits for the extra being added',
      );
      assert.ok('ok' in won && won.ok, '2w8 race: the extra is stored');
      assert.equal(lost.ok, true, '2w8 race: the rename is made once the extra is stored');
      assert.deepEqual(
        await names(),
        [{ name: 'Yard One' }],
        '2w8 race: the extra keeps the name the item had when it was added',
      );
    },
  },
];
