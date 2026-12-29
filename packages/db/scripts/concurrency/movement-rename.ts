import assert from 'node:assert/strict';

import {
  ACTIVITY_TYPE_KEYS,
  MOVEMENT_RENAME_REFUSAL,
  movementSlug,
  newId,
  PROFILE_KIND,
  TRACKING_TYPE,
  type MovementRenameResult,
  WEEKDAYS,
} from '@mat-plan/shared';
import { CATALOG_FIXTURE } from '@mat-plan/shared/catalog/fixture';
import { eq } from 'drizzle-orm';

import { schema } from '../../src/client';
import type { HouseholdScope } from '../../src/scope';
import type { Executor } from '../../src/writers/executor';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { logRow } from '../../src/writers/day';
import { renameHouseholdMovement } from '../../src/writers/program/movement-rename';
import {
  insertMovementOwnedBy,
  insertProgramBlockOwnedBy,
  insertWorkoutOwnedBy,
  programBlockByClientId,
} from '../../src/writers/ownership';
import { newItem } from '../../src/writers/program/new-item';

import { inFlight, type RaceCase, type Session, waitUntilBlocked } from './harness';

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

export type Write<T> = (exec: Executor, scope: HouseholdScope) => Promise<T>;

export async function householdWith(on: Session, names: readonly string[]) {
  const [row] = await on.db
    .insert(schema.households)
    .values({ publicId: newId(), name: 'The Rename Race' })
    .returning({ id: schema.households.id });
  const scope = householdScopeForScript(row!.id);
  const ids: string[] = [];
  for (const name of names) {
    const publicId = newId();
    await insertMovementOwnedBy(on.db, scope, {
      publicId,
      slug: movementSlug(name),
      name,
      isBodyweight: false,
      trackingType: TRACKING_TYPE.reps,
    });
    ids.push(publicId);
  }
  return { id: row!.id, scope, ids };
}

export async function race<W, L>(
  ctx: Parameters<RaceCase['run']>[0],
  observer: Session,
  scope: HouseholdScope,
  winner: Write<W>,
  loser: Write<L>,
  what: string,
): Promise<{ won: W; lost: L }> {
  const first = await ctx.open('the winning write');
  const second = await ctx.open('the losing write');
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let answered!: (value: W) => void;
  const wonAnswer = new Promise<W>((resolve) => {
    answered = resolve;
  });
  const held = inFlight(
    first.db.transaction(async (tx) => {
      answered(await winner(tx, scope));
      await released;
    }),
  );
  const won = await Promise.race([
    wonAnswer,
    held.promise.then(() =>
      assert.fail(`${what}: the winner's transaction ended before answering`),
    ),
  ]);
  const losing = inFlight(loser(second.db, scope));
  try {
    await waitUntilBlocked(observer, second, first, losing, what);
  } finally {
    release();
  }
  await held.promise;
  return { won, lost: await losing.promise };
}

export const renames =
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

/** A Monday, the day {@link loggableItem}'s workout is on. */
export const DAY = '2026-11-16';
const MONDAY = 1;

/** A program with one workout holding `movementPublicId`, an athlete on it, and a ✓ on its set 1. */
export async function loggableItem(on: Session, householdId: number, movementPublicId: string) {
  const scope = householdScopeForScript(householdId);
  const blockClientId = newId();
  const athlete = newId();
  const prescriptionPublicId = newId();
  const [movement] = await on.db
    .select({ id: schema.movements.id })
    .from(schema.movements)
    .where(eq(schema.movements.publicId, movementPublicId));
  await insertProgramBlockOwnedBy(on.db, scope, {
    clientId: blockClientId,
    slug: 'rename-race',
    name: 'Rename race',
    notes: null,
  });
  const blockId = (await programBlockByClientId(on.db, scope, blockClientId))!.id;
  const workout = (await insertWorkoutOwnedBy(on.db, scope, {
    blockId,
    clientId: newId(),
    name: 'Yard day',
    description: null,
  }))!;
  await on.db
    .insert(schema.blockDayWorkouts)
    .values({ blockId, weekday: MONDAY, idx: 0, workoutId: workout.id });
  await on.db.insert(schema.prescriptions).values({
    publicId: prescriptionPublicId,
    clientId: newId(),
    blockId,
    workoutId: workout.id,
    movementId: movement!.id,
    idx: 0,
    sets: 1,
    targetReps: '5',
  });
  const [profile] = await on.db
    .insert(schema.profiles)
    .values({ publicId: athlete, name: 'Race athlete', kind: PROFILE_KIND.kid, householdId })
    .returning({ id: schema.profiles.id });
  const [assignment] = await on.db
    .insert(schema.programAssignments)
    .values({
      publicId: newId(),
      profileId: profile!.id,
      blockId,
      idx: 0,
      activeFrom: DAY,
      activeTo: null,
    })
    .returning({ id: schema.programAssignments.id });
  // Its seven weekday rows, dated from its first day, as Put on writes them: the ✓ is refused
  // `not_scheduled` on a weekday with no row in effect (Beta 1 chunk 2w 2w4).
  await on.db
    .insert(schema.programAssignmentWeekdays)
    .values(
      WEEKDAYS.map((weekday) => ({ assignmentId: assignment!.id, weekday, effectiveFrom: DAY })),
    );
  const [activity] = await on.db
    .select({ id: schema.activityTypes.id })
    .from(schema.activityTypes)
    .where(eq(schema.activityTypes.key, ACTIVITY_TYPE_KEYS.workout_item));
  /** A ✓ under its own `clientId`: a second call of one ✓ is a retry of it. */
  const newTick = (): Write<Awaited<ReturnType<typeof logRow>>> => {
    const clientId = newId();
    // The writer opens its own transaction; inside the race's it is a savepoint.
    return (exec, inScope) =>
      logRow(exec as Session['db'], {
        scope: inScope,
        today: DAY,
        activityTypeId: activity!.id,
        write: {
          clientId,
          profilePublicId: athlete,
          day: DAY,
          workoutPublicId: workout.publicId,
          prescriptionPublicId,
          set: 1,
          values: { quantities: [] },
        },
      });
  };
  return {
    newTick,
    athlete,
    profilePublicId: athlete,
    day: DAY,
    activityTypeId: activity!.id,
    profileId: profile!.id,
  };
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
      const { newTick, profileId } = await loggableItem(setup, id, ids[0]!);
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        newTick(),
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
