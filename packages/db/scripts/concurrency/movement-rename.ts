import assert from 'node:assert/strict';

import {
  MOVEMENT_RENAME_REFUSAL,
  type MovementRenameResult,
  TRACKING_TYPE,
} from '@mat-plan/shared';
import { CATALOG_FIXTURE } from '@mat-plan/shared/catalog/fixture';
import { eq } from 'drizzle-orm';

import { schema } from '../../src/client';
import { renameHouseholdMovement } from '../../src/writers/program/movement-rename';
import { newItem } from '../../src/writers/program/new-item';

import { athleteOnProgram, householdWith, race, RACE_MONDAY_WEEKDAY, type Write } from './fixture';
import type { RaceCase, Session } from './harness';

/**
 * **Two people naming a group's items at once** (`MOV-1`; Beta 1 G1b chunk 8, PR 8.5). Each case picks
 * two names that read as one item with **different slugs** ("Porch Jump", "Porch Jumps"), so the
 * unique index would let both through: only the household-items lock (`lockHouseholdItems`) makes the
 * second writer check after the first has written.
 *
 * As in `./setup.ts`, the winner's writer answers inside a transaction its session holds open, and
 * the loser must be reported blocked by that session before the winner commits. Every case makes its
 * own household.
 *
 * The last case is a ✓ against a rename, where the lock is the item's row, not the household's: the
 * ✓ reads the row `FOR KEY SHARE` and copies its name, and the rename takes it `FOR UPDATE`. The
 * rename's own `UPDATE` would not wait: its slug index is partial, so Postgres locks the row only
 * `FOR NO KEY UPDATE`, which a key share does not hold back.
 */

const renames =
  (movementPublicId: string, seenName: string, name: string): Write<MovementRenameResult> =>
  (exec, scope) =>
    renameHouseholdMovement(exec, scope, { movementPublicId, name, seenName }, CATALOG_FIXTURE);
const adds =
  (name: string): Write<Awaited<ReturnType<typeof newItem>>> =>
  (exec, scope) =>
    newItem(exec, scope, { name, trackingType: TRACKING_TYPE.reps }, CATALOG_FIXTURE);

const taken = (conflictName: string) => ({
  ok: false,
  reason: MOVEMENT_RENAME_REFUSAL.name_taken,
  conflictName,
});

async function namesIn(on: Session, householdId: number): Promise<string[]> {
  const rows = await on.db
    .select({ name: schema.movements.name })
    .from(schema.movements)
    .where(eq(schema.movements.householdId, householdId))
    .orderBy(schema.movements.name);
  return rows.map((r) => r.name);
}

/** A program with one workout holding `movementPublicId`, an athlete on it, and a ✓ on its set 1. */
async function loggableItem(on: Session, householdId: number, movementPublicId: string) {
  const athlete = await athleteOnProgram(on, householdId, movementPublicId, [
    { name: 'Yard day', weekday: RACE_MONDAY_WEEKDAY },
  ]);
  return { ticks: athlete.ticks('Yard day'), profileId: athlete.profileId };
}

export const MOVEMENT_RENAME_RACE_CASES: readonly RaceCase[] = [
  {
    name: 'rename: two items renamed to names that read the same: one is renamed, the other told it exists',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { id, scope, ids } = await householdWith(setup, ['Yard One', 'Yard Two']);
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        renames(ids[0]!, 'Yard One', 'Porch Jump'),
        renames(ids[1]!, 'Yard Two', 'Porch Jumps'),
        'MOV-1 race: the second rename waits for the first',
      );
      assert.equal(won.ok, true, 'MOV-1 race: the first rename is made');
      assert.deepEqual(
        lost,
        taken('Porch Jump'),
        'MOV-1 race: the second rename is told the item exists',
      );
      assert.deepEqual(
        await namesIn(setup, id),
        ['Porch Jump', 'Yard Two'],
        'MOV-1 race: one item has the name',
      );
    },
  },
  {
    name: 'rename: an item added while another is renamed to a name that reads the same: the add selects it',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { id, scope, ids } = await householdWith(setup, ['Yard One']);
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        renames(ids[0]!, 'Yard One', 'Porch Jump'),
        adds('Porch Jumps'),
        'MOV-1 race: the add waits for the rename',
      );
      assert.equal(won.ok, true, 'MOV-1 race: the rename is made');
      assert.ok(
        lost.ok && lost.existed && lost.itemPublicId === ids[0],
        'MOV-1 race: the add selects the renamed item',
      );
      assert.deepEqual(await namesIn(setup, id), ['Porch Jump'], 'MOV-1 race: no second item');
    },
  },
  {
    name: 'rename: an item renamed while one that reads the same is added: the rename is told it exists',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { id, scope, ids } = await householdWith(setup, ['Yard One']);
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        adds('Porch Jump'),
        renames(ids[0]!, 'Yard One', 'Porch Jumps'),
        'MOV-1 race: the rename waits for the add',
      );
      assert.ok(won.ok && !won.existed, 'MOV-1 race: the add makes the item');
      assert.deepEqual(lost, taken('Porch Jump'), 'MOV-1 race: the rename is told it exists');
      assert.deepEqual(
        await namesIn(setup, id),
        ['Porch Jump', 'Yard One'],
        'MOV-1 race: the losing item keeps its name',
      );
    },
  },
  {
    name: 'rename: an item renamed while a set of it is being logged: the rename waits for the log',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { id, scope, ids } = await householdWith(setup, ['Yard One']);
      const { ticks, profileId } = await loggableItem(setup, id, ids[0]!);
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        ticks,
        renames(ids[0]!, 'Yard One', 'Porch Jump'),
        'MOV-1 race: the rename waits for the set being logged',
      );
      assert.equal(won.ok, true, 'MOV-1 race: the set is logged');
      assert.equal(lost.ok, true, 'MOV-1 race: the rename is made once the set is logged');
      const logs = await setup.db
        .select({ name: schema.entries.movementName })
        .from(schema.entries)
        .where(eq(schema.entries.profileId, profileId));
      assert.deepEqual(
        logs,
        [{ name: 'Yard One' }],
        'MOV-1 race: the log keeps the name the item had when it was logged',
      );
      assert.deepEqual(await namesIn(setup, id), ['Porch Jump'], 'MOV-1 race: the new name is on');
    },
  },
];
