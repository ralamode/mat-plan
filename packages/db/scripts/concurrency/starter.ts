import assert from 'node:assert/strict';

import { newId } from '@mat-plan/shared';
import { CATALOG_MOVEMENTS } from '@mat-plan/shared/catalog/data';
import { DAILY_FIVE } from '@mat-plan/shared/program/starters';
import type { CopyStarterResult } from '@mat-plan/shared/program/writes';
import { eq } from 'drizzle-orm';

import { schema } from '../../src/client';
import { seedCatalog } from '../../src/seed';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { copyStarter } from '../../src/writers/program';

import { inFlight, type RaceCase, waitUntilBlocked } from './harness';

/**
 * **Two taps on "Make an editable copy" at once** (Beta 1 spec K11; chunk 2w 2w10, D9), from two
 * devices, so with two `clientId`s. The first copy answers inside a transaction its session holds
 * open; the second must be reported blocked by that session (`lockHouseholdStarter`) before the first
 * commits, and then finds the first's copy: `existed: true`, never a refusal and never a second copy.
 */
export const STARTER_RACE_CASES: readonly RaceCase[] = [
  {
    name: 'starter: two copies at once: one is made, the other finds it',
    async run(ctx) {
      const what = 'K11 race: the second copy waits for the first';
      const setup = await ctx.open('the setup');
      // The test library holds one of the eight movements; `seedCatalog` adds what is missing.
      const slugs = DAILY_FIVE.items.map((item) => item.slug);
      await seedCatalog(
        setup.db,
        CATALOG_MOVEMENTS.filter((m) => slugs.includes(m.slug)),
      );
      const [row] = await setup.db
        .insert(schema.households)
        .values({ publicId: newId(), name: 'The Starter Race' })
        .returning({ id: schema.households.id });
      const householdId = row!.id;
      const scope = householdScopeForScript(householdId);

      const first = await ctx.open('the first copy');
      const second = await ctx.open('the second copy');
      let release!: () => void;
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      let answered!: (value: CopyStarterResult) => void;
      const firstAnswer = new Promise<CopyStarterResult>((resolve) => {
        answered = resolve;
      });
      const held = inFlight(
        first.db.transaction(async (tx) => {
          answered(await copyStarter(tx, scope, { clientId: newId() }));
          await released;
        }),
      );
      const won = await Promise.race([
        firstAnswer,
        held.promise.then(() => assert.fail(`${what}: the first ended before answering`)),
      ]);
      assert.ok(won.ok && !won.existed, 'K11 race: the first copy is made');

      const losing = inFlight(copyStarter(second.db, scope, { clientId: newId() }));
      try {
        await waitUntilBlocked(setup, second, first, losing, what);
      } finally {
        release();
      }
      await held.promise;
      assert.deepEqual(
        await losing.promise,
        { ok: true, programPublicId: won.programPublicId, existed: true },
        'K11 race: the second copy finds the first',
      );
      const blocks = await setup.db
        .select({ publicId: schema.programBlocks.publicId })
        .from(schema.programBlocks)
        .where(eq(schema.programBlocks.householdId, householdId));
      assert.deepEqual(
        blocks,
        [{ publicId: won.programPublicId }],
        'K11 race: the household holds one copy',
      );
    },
  },
];
