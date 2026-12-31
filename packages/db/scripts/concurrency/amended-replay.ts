import assert from 'node:assert/strict';

import { ROW_REFUSAL, type RowValues } from '@mat-plan/shared';

import { amendRow, untickRow } from '../../src/writers/day';

import type { RaceCase, Session } from './harness';
import { householdWith, loggableItem, race, RACE_DAY } from './fixture';

/**
 * **A ✓ retried while a Change of its row is being saved** (Beta 1 G1 chunk 2w, 2w7; P79). The replay
 * reads the row's flag and its numbers in separate statements, so it takes the entry `FOR SHARE`
 * first and waits for the Change (`answerHolder`, `writers/day/log-row.ts`). Without the lock, a
 * Change committed between the two reads would answer its numbers with no `applied: false`.
 *
 * And **a ✓ retried while a new ✓ of the un-ticked set is being saved**: the new one takes the entry
 * over, so the retry is `slot_taken`, never `ok` with the new ✓'s numbers.
 *
 * And **two Changes sent from the same numbers** (`seenValues`): `amendRow` locks the entry before it
 * reads the row, so the second waits, finds the first's numbers and answers them, `applied: false`.
 */

const CHANGED: RowValues = { reps: 7, quantities: [] };

export const AMENDED_REPLAY_RACE_CASES: readonly RaceCase[] = [
  {
    name: 'amended replay: a ✓ retried while its row is being changed: the retry waits, then says it was not applied',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { id, scope, ids } = await householdWith(setup, ['Yard One']);
      const { newTick, profilePublicId } = await loggableItem(setup, id, ids[0]!);
      const tick = newTick();
      const first = await tick(setup.db, scope);
      assert.ok(first.ok, '2w7 race: the set is logged');
      const { entryPublicId } = first;
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        (exec, inScope) =>
          // The writer opens its own transaction; inside the race's it is a savepoint.
          amendRow(exec as Session['db'], {
            scope: inScope,
            today: RACE_DAY,
            input: { profilePublicId, entryPublicId, values: CHANGED },
          }),
        tick,
        '2w7 race: the retried ✓ waits for the Change',
      );
      assert.deepEqual(
        won,
        { ok: true, entryPublicId, values: CHANGED },
        '2w7 race: the Change is made',
      );
      assert.deepEqual(
        lost,
        { ok: true, entryPublicId, values: CHANGED, applied: false },
        '2w7 race: the retry answers the changed row, `applied: false`',
      );
    },
  },
  {
    name: 'amended replay: a ✓ retried while a new ✓ of its un-ticked set is being saved: the set is taken',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { id, scope, ids } = await householdWith(setup, ['Yard One']);
      const { newTick, profilePublicId } = await loggableItem(setup, id, ids[0]!);
      const tick = newTick();
      const first = await tick(setup.db, scope);
      assert.ok(first.ok, '2w7 race: the set is logged');
      const { entryPublicId } = first;
      const gone = await untickRow(setup.db, {
        scope,
        today: RACE_DAY,
        input: { profilePublicId, day: RACE_DAY, entryPublicId },
      });
      assert.ok(gone.ok, '2w7 race: the set is un-ticked');
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        newTick(),
        tick,
        '2w7 race: the retried ✓ waits for the new ✓',
      );
      assert.ok(
        won.ok && won.entryPublicId === entryPublicId,
        '2w7 race: the new ✓ brings the entry back as its own',
      );
      assert.deepEqual(
        lost,
        { ok: false, reason: ROW_REFUSAL.slot_taken },
        '2w7 race: the retry is told the set is taken, never given the new ✓’s numbers',
      );
    },
  },
  {
    name: 'two Changes from the same screen’s numbers: the second waits, then answers the first’s numbers, not applied',
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const { id, scope, ids } = await householdWith(setup, ['Yard One']);
      const { newTick, profilePublicId } = await loggableItem(setup, id, ids[0]!);
      const first = await newTick()(setup.db, scope);
      assert.ok(first.ok, 'stale Change race: the set is logged');
      const { entryPublicId, values: seenValues } = first;
      const change =
        (values: RowValues) =>
        (exec: unknown, inScope: typeof scope): ReturnType<typeof amendRow> =>
          amendRow(exec as Session['db'], {
            scope: inScope,
            today: RACE_DAY,
            input: { profilePublicId, entryPublicId, values, seenValues },
          });
      const { won, lost } = await race(
        ctx,
        setup,
        scope,
        change(CHANGED),
        change({ reps: 9, quantities: [] }),
        'stale Change race: the second Change waits for the first',
      );
      assert.deepEqual(
        [won, lost],
        [
          { ok: true, entryPublicId, values: CHANGED },
          { ok: true, entryPublicId, values: CHANGED, applied: false },
        ],
        'stale Change race: one is saved, the other answers its numbers, `applied: false`',
      );
    },
  },
];
