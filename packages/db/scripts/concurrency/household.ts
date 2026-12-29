import assert from 'node:assert/strict';

import { newId, RENAME_HOUSEHOLD_REFUSAL } from '@mat-plan/shared';
import { eq } from 'drizzle-orm';

import { schema } from '../../src/client';
import { eraseHousehold, HOUSEHOLD_GRAIN } from '../../src/erasure/erase';
import { ownerScope } from '../../src/scope';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { renameHousehold } from '../../src/writers/household';

import { inFlight, type RaceCase, waitUntilBlocked } from './harness';

/**
 * **A group renamed while it is erased** (`GROUP-1` PR 1; plan `docs/plans/beta1-group-rename.md`
 * § Flow). The erasure locks the household row `FOR UPDATE`; a rename that read the row before the
 * erasure committed waits on that lock at its `UPDATE`, then matches no row, reads again, finds the
 * group gone and answers `not_found`. The wait has no `lock_timeout` of the writer's own, as an
 * athlete's rename has none: an erasure is one short operator transaction.
 *
 * The erasure runs inside a transaction its session holds open (its own transaction is then a
 * savepoint), so the rename is seen blocked by it before it commits.
 */
export const HOUSEHOLD_RACE_CASES: readonly RaceCase[] = [
  {
    name: 'group rename: a rename waiting on an erasure of its group answers not_found',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const [row] = await setup.db
        .insert(schema.households)
        .values({ publicId: newId(), name: 'Erased Group' })
        .returning({ id: schema.households.id });
      const owner = ownerScope(householdScopeForScript(row!.id));
      assert.ok(owner, 'GROUP-1 race: the script scope is an owner scope');

      const erasing = await ctx.open('the erasure');
      const renaming = await ctx.open('the rename');
      let release!: () => void;
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      let erased!: () => void;
      const lockedAndErased = new Promise<void>((resolve) => {
        erased = resolve;
      });
      const held = inFlight(
        erasing.db.transaction(async (tx) => {
          await eraseHousehold(tx, owner, { apply: true, grain: HOUSEHOLD_GRAIN });
          erased();
          await released;
        }),
      );
      await Promise.race([
        lockedAndErased,
        held.promise.then(() =>
          assert.fail('GROUP-1 race: the erasure’s transaction ended before erasing'),
        ),
      ]);

      const rename = inFlight(
        renameHousehold(renaming.db, owner, { name: 'Renamed Anyway', seenName: 'Erased Group' }),
      );
      try {
        await waitUntilBlocked(
          setup,
          renaming,
          erasing,
          rename,
          'GROUP-1 race: the rename waits for the erasure',
        );
      } finally {
        release();
      }
      await held.promise;

      assert.deepEqual(
        await rename.promise,
        { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.not_found },
        'GROUP-1 race: a rename that waited on an erasure answers not_found',
      );
      assert.deepEqual(
        await setup.db
          .select({ id: schema.households.id })
          .from(schema.households)
          .where(eq(schema.households.id, row!.id)),
        [],
        'GROUP-1 race: and the group stays erased',
      );
    },
  },
];
