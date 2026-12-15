import { hiddenAtSchema, newId, type RowValues, WEEKDAYS } from '@mat-plan/shared';
import { expect } from 'vitest';

import { type Case, itemNamed, rowOf } from '../case';

/**
 * **E1, the write case** (log rows C1 and X12): put an athlete on a program, ✓ a set with a value
 * that is not the target, read it back, un-tick it, read again. Each answer, the day's read, and the
 * stored set and hide stamp read directly are asserted against values written here, so a writer
 * that stored the target, or a read that echoed something else, fails.
 *
 * **These literals are today's read.** Chunk 2b added the read's `origins` (step 4) and the
 * un-ticked set's `unticked` (step 6) in the same PR as the resolver, which is what a golden value
 * is for.
 */

/** The program nobody is on in the seed: Adult One has no seed profile. Its controls use it too. */
export const PROGRAM = 'Adult One’s program';
const WORKOUT = 'Run and core';
/** `3 × 30 s`: a timed item, so the value sent is a quantity, not reps. */
const ITEM = 'Side plank';
/** 25 seconds where 30 is prescribed. */
const SENT: RowValues = { quantities: [{ slot: 'primary', unit: 'sec', value: 25 }] };
/** How the day reads its origin back: typed, the number the person sent (chunk 2b). */
const ORIGINS = { quantities: [{ slot: 'primary', origin: 'typed' }] };
/**
 * What the database holds for it, written out rather than derived from `SENT`: one live row, no
 * reps, the quantity sent, stored `typed` because it differs from the target (spec L3; chunk 2a).
 */
const STORED = [
  {
    set: 1,
    live: true,
    reps: null,
    repsOrigin: null,
    repsOriginSet: null,
    quantities: [
      {
        slot: 'primary',
        unit: 'sec',
        value: 25,
        live: true,
        origin: 'typed',
        originSet: null,
        noCopy: null,
      },
    ],
  },
];

export const tickReadUntick: Case = {
  id: 'tick-read-untick',
  action: 'logRow',
  layer: 'action',
  as: 'owner',
  from: 'today-two-programs',
  runners: ['real'],
  only: 'Put on is a program member, and the day fake and the program fake share no state',
  async steps(t) {
    const { programs, programNamed, stored } = t;
    if (!programs?.putOn || !programNamed || !stored)
      throw new Error('E1 needs the real transport');

    // 1. The workout is not on the day yet.
    const before = await t.readDay();
    expect(before.workouts.map((w) => w.name)).not.toContain(WORKOUT);

    // 2. Put on, from today: the day now lists the workout.
    const put = await programs.putOn({
      programPublicId: programNamed(PROGRAM),
      profilePublicIds: [before.profilePublicId],
      from: before.today,
      weekdays: [...WEEKDAYS],
    });
    expect(put).toStrictEqual({ ok: true });
    const onIt = await t.readDay();
    expect(onIt.workouts.map((w) => w.name)).toContain(WORKOUT);

    // 3. ✓ set 1 with 25 s.
    const { workout, item } = itemNamed(onIt, ITEM);
    expect(workout.name).toBe(WORKOUT);
    expect(rowOf(item, 1).logged).toBeNull();
    const ticked = await t.day.logRow({
      clientId: newId(),
      profilePublicId: onIt.profilePublicId,
      day: onIt.day,
      workoutPublicId: workout.workoutPublicId!,
      prescriptionPublicId: item.prescriptionPublicId!,
      set: 1,
      values: SENT,
    });
    if (!ticked.ok) throw new Error(`the ✓ was refused: ${ticked.reason}`);
    const { entryPublicId } = ticked;
    expect(ticked).toStrictEqual({ ok: true, entryPublicId, values: SENT });
    // Read directly: one live row for set 1, no reps, holding exactly the quantity sent.
    expect(await stored.sets(entryPublicId)).toStrictEqual(STORED);

    // 4. The day reads the row back: these values, this id, the item's prescription.
    const logged = itemNamed(await t.readDay(), ITEM).item;
    expect(rowOf(logged, 1)).toStrictEqual({
      set: 1,
      previous: null,
      logged: {
        entryPublicId,
        values: SENT,
        prescribedText: item.prescribedText,
        origins: ORIGINS,
      },
    });
    expect([rowOf(logged, 2).logged, rowOf(logged, 3).logged]).toStrictEqual([null, null]);

    // 5. Un-tick: the same entry and values, and a hide token.
    const unticked = await t.day.untickRow({
      profilePublicId: onIt.profilePublicId,
      day: onIt.day,
      entryPublicId,
    });
    if (!unticked.ok) throw new Error(`the un-tick was refused: ${unticked.reason}`);
    const { hiddenAt } = unticked;
    expect(unticked).toStrictEqual({ ok: true, entryPublicId, values: SENT, hiddenAt });
    expect(hiddenAtSchema.safeParse(hiddenAt).success).toBe(true);
    if (hiddenAt === undefined) throw new Error('the un-tick answered no hide token');

    // 6. The day reads the row unlogged, holding what it held (L5); the entry is hidden at that
    //    token, with no reason (only clearing a day writes one), and its set row is kept, live.
    const after = itemNamed(await t.readDay(), ITEM).item;
    expect(rowOf(after, 1)).toStrictEqual({
      set: 1,
      previous: null,
      logged: null,
      unticked: { values: SENT, origins: ORIGINS },
    });
    expect(await stored.hide(entryPublicId, hiddenAt)).toStrictEqual({
      atToken: true,
      reason: null,
    });
    expect(await stored.sets(entryPublicId)).toStrictEqual(STORED);
  },
};
