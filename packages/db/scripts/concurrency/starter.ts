import assert from 'node:assert/strict';

import { newId, PROGRAM_REFUSAL } from '@mat-plan/shared';
import { CATALOG_MOVEMENTS } from '@mat-plan/shared/catalog/data';
import { DAILY_FIVE } from '@mat-plan/shared/program/starters';
import type { CopyStarterResult } from '@mat-plan/shared/program/writes';
import { eq } from 'drizzle-orm';

import { schema } from '../../src/client';
import { seedCatalog } from '../../src/seed';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { copyStarter, createProgram } from '../../src/writers/program';

import { inFlight, type RaceCase, type RaceContext, waitUntilBlocked } from './harness';

/**
 * **A plain `createProgram` that wins between the copy's checks and its insert.** It takes no starter
 * lock, so only the unique indexes make the copy wait. The create is held open until the copy is
 * reported blocked by it, then commits. The copy must refuse and leave the created program as it is.
 */
async function copyBehindACreate(
  ctx: RaceContext,
  what: string,
  create: { clientId: string; name: string },
  copyClientId: string,
): Promise<void> {
  const setup = await ctx.open('the setup');
  const slugs = DAILY_FIVE.items.map((item) => item.slug);
  await seedCatalog(
    setup.db,
    CATALOG_MOVEMENTS.filter((m) => slugs.includes(m.slug)),
  );
  const [row] = await setup.db
    .insert(schema.households)
    .values({ publicId: newId(), name: what.slice(0, 40) })
    .returning({ id: schema.households.id });
  const householdId = row!.id;
  const scope = householdScopeForScript(householdId);

  const creating = await ctx.open('the create');
  const copying = await ctx.open('the copy');
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let answered!: () => void;
  const created = new Promise<void>((resolve) => {
    answered = resolve;
  });
  const held = inFlight(
    creating.db.transaction(async (tx) => {
      const made = await createProgram(tx, scope, create);
      assert.ok(made.ok, `${what}: the create is made`);
      answered();
      await released;
    }),
  );
  await Promise.race([created, held.promise]);
  const losing = inFlight(copyStarter(copying.db, scope, { clientId: copyClientId }));
  try {
    await waitUntilBlocked(setup, copying, creating, losing, what);
  } finally {
    release();
  }
  await held.promise;
  const sameId = create.clientId === copyClientId;
  assert.deepEqual(
    await losing.promise,
    { ok: false, reason: sameId ? PROGRAM_REFUSAL.invalid : PROGRAM_REFUSAL.retry },
    `${what}: the copy is refused, not thrown and not answered as made`,
  );
  const blocks = await setup.db
    .select({ id: schema.programBlocks.id, name: schema.programBlocks.name })
    .from(schema.programBlocks)
    .where(eq(schema.programBlocks.householdId, householdId));
  assert.deepEqual(
    blocks.map(({ name }) => name),
    [create.name],
    `${what}: only the created program is there`,
  );
  const workouts = await setup.db
    .select({ id: schema.workouts.id })
    .from(schema.workouts)
    .where(eq(schema.workouts.blockId, blocks[0]!.id));
  assert.deepEqual(workouts, [], `${what}: nothing was written into the created program`);
}

/**
 * **Two taps on "Make an editable copy" at once** (Beta 1 spec K11; chunk 2w 2w10, D9), from two
 * devices, so with two `clientId`s. The first copy answers inside a transaction its session holds
 * open; the second must be reported blocked by that session before the first
 * commits (by the starter lock; without it, by the first's uncommitted row, so this case does not
 * prove the lock: `verifyStarter` does), and then finds the first's copy: `existed: true`, never a refusal and never a second copy.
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
  {
    name: 'starter: a create under the same client id wins: the copy writes nothing into it',
    async run(ctx) {
      const clientId = newId();
      await copyBehindACreate(ctx, 'K11 race, same id', { clientId, name: 'Our Own' }, clientId);
    },
  },
  {
    name: 'starter: a create of the same name wins: the copy answers retry',
    async run(ctx) {
      const create = { clientId: newId(), name: DAILY_FIVE.name };
      await copyBehindACreate(ctx, 'K11 race, same name', create, newId());
    },
  },
];
