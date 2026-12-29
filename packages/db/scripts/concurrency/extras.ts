import assert from 'node:assert/strict';

import { newId } from '@mat-plan/shared';
import type { ExtraResult } from '@mat-plan/shared/program/writes';
import { eq } from 'drizzle-orm';

import { schema } from '../../src/client';
import { addExtra } from '../../src/writers/day';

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
 */

/** A household with one item, and an athlete on a program today who may add it as an extra. */
async function world(setup: Session) {
  const { id, scope, ids } = await householdWith(setup, ['Yard One']);
  const item = ids[0]!;
  const { profilePublicId, activityTypeId, profileId } = await loggableItem(setup, id, item);
  /** One send of `clientId`. A throw is an answer too, so the case fails on its own assertion. */
  const adds =
    (clientId: string): Write<ExtraResult | { threw: string }> =>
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
  return { scope, item, adds, names };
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
