import assert from 'node:assert/strict';

import {
  ACTIVITY_TYPE_KEYS,
  addDays,
  ENTRY_KIND,
  ENTRY_STATUS,
  METRIC_KEYS,
  newId,
  SEED_ACTIVITY_TYPE_KEYS,
  SEED_METRIC_KEYS,
  SESSION_TYPE,
  SET_STATUS,
  TRACKING_TYPE,
} from '@mat-plan/shared';
import {
  type MovementHistory,
  type MovementHistoryCursor,
  type MovementsCursor,
} from '@mat-plan/shared/progress/shapes';
import { MOVEMENT_HISTORY_PAGE_SIZE, MOVEMENTS_PAGE_SIZE } from '@mat-plan/shared/progress/words';
import { eq } from 'drizzle-orm';

import { schema } from '../../src/client';
import { movementHistory } from '../../src/queries/progress/movement-history';
import { movementsLogged } from '../../src/queries/progress/movements-logged';
import { weightSeries } from '../../src/queries/progress/weight-series';
import { addExtra } from '../../src/writers/day/extras';
import { insertMovementOwnedBy } from '../../src/writers/ownership';
import {
  activityTypeIdOf,
  expectOk,
  PROGRAM_ROW_FIXTURE_DAY as DAY,
  programRowFixture,
  type ProgramRowFixture,
} from './day';
import { asDb, asTx, orFail, rolledBack, type VerifyTx } from './harness';

/**
 * **Beta 1 gate 2, S4 — what the Progress page reads**
 * ([plan](../../../../docs/plans/beta1-g2-s4-progress.md)), on FAM-1 11b's fixture. Each scope or
 * live-row condition has a row that only it keeps out, with the same movement and the same numbers;
 * mutations 1280–1289 and 1440–1449 each drop one.
 */
export async function verifyProgress(): Promise<void> {
  await proof('1: a record is a set or a whole extra, each with its own numbers', verifyRecords);
  await proof('2: only this athlete’s live records are listed', verifyOnlyLiveRecords);
  await proof('3: four kinds of “not yours” answer the same null', verifyNotYours);
  await proof('4: pages neither skip nor repeat a record', verifyPages);
  await proof('5: a correction moves nothing', verifyCorrectionStaysPut);
  await proof('6: the movements logged, by name, with their last day', verifyMovementsLogged);
  await proof('7: weigh-ins, one range at a time', verifyWeighIns);
}

type Fixture = Awaited<ReturnType<typeof progressFixture>>;

async function proof(name: string, body: (f: Fixture, tx: VerifyTx) => Promise<void>) {
  await rolledBack(async (tx) => body(await progressFixture(tx), tx));
  console.log(`✓ G2 S4 ${name}`);
}

/** 11b's fixture, a plain insert for rows no writer of today makes, and the two reads. */
async function progressFixture(tx: VerifyTx) {
  const f: ProgramRowFixture = await programRowFixture(tx);
  const activityTypeId = await activityTypeIdOf(tx, 'workout_item');
  const publicIdOf = async (movementId: number) =>
    (
      await tx
        .select({ publicId: schema.movements.publicId })
        .from(schema.movements)
        .where(eq(schema.movements.id, movementId))
    )[0]!.publicId;
  /** A live morning weigh-in. */
  const weighed = async (over: Partial<typeof schema.entries.$inferInsert>) =>
    tx.insert(schema.entries).values({
      publicId: newId(),
      clientId: newId(),
      profileId: f.athlete.id,
      activityDate: DAY,
      kind: ENTRY_KIND.bodyweight,
      unit: 'lb',
      valueNum: '80',
      metricKey: SEED_METRIC_KEYS.bodyweight,
      activityTypeId: await activityTypeIdOf(tx, SEED_ACTIVITY_TYPE_KEYS.weighIn),
      ...over,
    });
  /** An entry of `lift` with one set per number of reps, as the old strength log stored them. */
  const log = async (
    over: Partial<typeof schema.entries.$inferInsert> = {},
    sets: Partial<typeof schema.entrySets.$inferInsert>[] = [{ reps: 5 }],
  ) => {
    const publicId = newId();
    const [entry] = await tx
      .insert(schema.entries)
      .values({
        publicId,
        clientId: newId(),
        profileId: f.athlete.id,
        activityDate: DAY,
        kind: ENTRY_KIND.strength,
        movementName: 'verify-11b-weight_reps',
        movementId: f.moves.weight_reps,
        unit: 'lb',
        activityTypeId,
        ...over,
      })
      .returning({ id: schema.entries.id });
    if (sets.length > 0) {
      await tx.insert(schema.entrySets).values(
        sets.map((set, i) => ({
          publicId: newId(),
          clientId: newId(),
          entryId: entry!.id,
          idx: i + 1,
          ...set,
        })),
      );
    }
    return publicId;
  };
  const session = async (profileId: number) =>
    (
      await tx
        .insert(schema.sessions)
        .values({
          publicId: newId(),
          clientId: newId(),
          profileId,
          activityDate: DAY,
          sessionType: SESSION_TYPE.strength,
        })
        .returning({ id: schema.sessions.id, publicId: schema.sessions.publicId })
    )[0]!;
  const lift = await publicIdOf(f.moves.weight_reps);
  /** An item a group made, by its internal id. */
  const madeBy = async (scope: ProgramRowFixture['H_SCOPE'], name: string) => {
    const publicId = newId();
    await insertMovementOwnedBy(asTx(tx), scope, {
      publicId,
      slug: `verify-s4-${publicId}`,
      name,
      isBodyweight: false,
      trackingType: TRACKING_TYPE.weight_reps,
    });
    const [row] = await tx
      .select({ id: schema.movements.id })
      .from(schema.movements)
      .where(eq(schema.movements.publicId, publicId));
    return row!.id;
  };
  return {
    ...f,
    lift,
    madeBy,
    foreignMove: await madeBy(f.F_SCOPE, 'Zz another group’s lift'),
    publicIdOf,
    log,
    weighed,
    session,
    history: (
      over: Partial<Parameters<typeof movementHistory>[1]> = {},
    ): Promise<MovementHistory | null> =>
      movementHistory(asTx(tx), {
        scope: f.H_SCOPE,
        profilePublicId: f.athlete.publicId,
        itemPublicId: lift,
        cursor: null,
        ...over,
      }),
    logged: (over: Partial<Parameters<typeof movementsLogged>[1]> = {}) =>
      movementsLogged(asTx(tx), {
        scope: f.H_SCOPE,
        profilePublicId: f.athlete.publicId,
        search: null,
        cursor: null,
        ...over,
      }),
  };
}

const idsOf = (page: MovementHistory | null) => page?.records.map((r) => r.entryPublicId);

async function verifyRecords(f: Fixture, tx: VerifyTx) {
  const note = 'a note no Progress read selects';
  // An old entry: three sets, one short of its target and one with a band.
  const old = await f.log({ activityDate: addDays(DAY, -1), notes: note }, [
    { reps: 8 },
    { reps: 6, status: SET_STATUS.sub_failure },
    { reps: null, isBand: true },
  ]);
  const lb = (value: number) => ({
    reps: 8,
    quantities: [{ slot: 'primary' as const, unit: 'lb' as const, value }],
  });
  // Ticked out of order: the number is the prescription's, not the order they were saved in.
  const second = expectOk(
    await f.tick({ prescriptionPublicId: f.p.weightReps.publicId, set: 2, values: lb(30) }),
    'S4 1: set 2 is ticked',
  );
  const first = expectOk(
    await f.tick({ prescriptionPublicId: f.p.weightReps.publicId, set: 1, values: lb(25) }),
    'S4 1: set 1 is ticked',
  );
  const extra = await addExtra(asDb(tx), {
    scope: f.H_SCOPE,
    today: DAY,
    activityTypeId: await activityTypeIdOf(tx, 'workout_item'),
    input: {
      clientId: newId(),
      profilePublicId: f.athlete.publicId,
      day: DAY,
      itemPublicId: f.lift,
      sets: 3,
      amount: 10,
    },
  });
  assert.ok(extra.ok, 'S4 1: the extra is added');

  const page = await f.history();
  assert.deepEqual(
    page?.records,
    [
      {
        day: DAY,
        entryPublicId: first.entryPublicId,
        record: { kind: 'set', set: 1, values: lb(25) },
      },
      {
        day: DAY,
        entryPublicId: second.entryPublicId,
        record: { kind: 'set', set: 2, values: lb(30) },
      },
      {
        day: DAY,
        entryPublicId: extra.entryPublicId,
        record: { kind: 'extra', sets: 3, amount: 10, unit: null },
      },
      ...[
        { set: 1, values: { reps: 8, quantities: [] } },
        { set: 2, values: { reps: 6, quantities: [] }, fellShort: true },
        { set: 3, values: { quantities: [] }, band: true },
      ].map((record) => ({
        day: addDays(DAY, -1),
        entryPublicId: old,
        record: { kind: 'set', ...record },
      })),
    ],
    'S4 1: an old entry’s sets are records of their own, an extra is one, and no number is invented',
  );
  assert.equal(page?.next, null, 'S4 1: one page holds them all');
  assert.ok(!JSON.stringify(page).includes(note), 'S4 1: no note leaves');
}

async function verifyOnlyLiveRecords(f: Fixture) {
  const live = await f.log({}, [{ reps: 5 }, { reps: 5, deletedAt: new Date() }]);
  await f.log({ deletedAt: new Date() });
  await f.log({ status: ENTRY_STATUS.skipped });
  await f.log({ profileId: f.sibling.id });
  assert.deepEqual(
    idsOf(await f.history()),
    [live],
    'S4 2: a hidden entry, a hidden set, a skipped entry and a sibling’s entry are not listed',
  );
  await f.log({ movementId: f.moves.reps });
  assert.deepEqual(
    idsOf(await f.history()),
    [live],
    'S4 2: the athlete’s live entry of another movement is not listed',
  );

  // A session of the sibling's, older than the athlete's own, lends its place to nothing.
  const theirs = await f.session(f.sibling.id);
  const own = await f.session(f.athlete.id);
  assert.ok(theirs.publicId < own.publicId, 'S4 2: the sibling’s session would sort first');
  const day = addDays(DAY, 1);
  const inTheirs = await f.log({ activityDate: day, sessionId: theirs.id });
  const inOwn = await f.log({ activityDate: day, sessionId: own.id });
  assert.deepEqual(
    idsOf(await f.history())?.slice(0, 2),
    [inOwn, inTheirs],
    'S4 2: an entry in another athlete’s session is listed last in its day, as in no workout',
  );
}

async function verifyNotYours(f: Fixture, tx: VerifyTx) {
  await f.log();
  assert.ok(await f.history(), 'S4 3: the athlete’s own movement is answered');
  assert.equal(await f.history({ itemPublicId: newId() }), null, 'S4 3: no such movement');
  assert.equal(
    await f.history({ itemPublicId: await f.publicIdOf(f.moves.check) }),
    null,
    'S4 3: a movement this athlete never logged',
  );
  await f.log({ movementId: f.moves.count, status: ENTRY_STATUS.skipped }, []);
  assert.equal(
    await f.history({ itemPublicId: await f.publicIdOf(f.moves.count) }),
    null,
    'S4 3: nor one this athlete only ever skipped',
  );
  // A known data fault: an entry of this athlete's that names another group's movement.
  await f.log({ movementId: f.foreignMove });
  assert.equal(
    await f.history({ itemPublicId: await f.publicIdOf(f.foreignMove) }),
    null,
    'S4 3: another group’s movement, even where an entry names it',
  );
  // That group may read its own movement, so only the athlete's group can refuse this.
  assert.equal(
    await f.history({ scope: f.F_SCOPE, itemPublicId: await f.publicIdOf(f.foreignMove) }),
    null,
    'S4 3: another group cannot read this athlete',
  );
  assert.equal(await f.logged({ scope: f.F_SCOPE }), null, 'S4 3: nor list their movements');

  await tx
    .update(schema.entries)
    .set({ deletedAt: new Date() })
    .where(eq(schema.entries.profileId, f.athlete.id));
  const emptied = await f.history();
  assert.ok(emptied, 'S4 3: a movement whose every record is hidden still has its page');
  assert.deepEqual(emptied.records, [], 'S4 3: and nothing on it');

  await tx
    .update(schema.profiles)
    .set({ deletedAt: new Date() })
    .where(eq(schema.profiles.id, f.athlete.id));
  assert.equal(await f.history(), null, 'S4 3: a deleted athlete has no history');
  assert.equal(await f.logged(), null, 'S4 3: and no list of movements');
}

async function verifyPages(f: Fixture) {
  // 41 entries of three sets, three to a day, under one single set: the first page ends between two
  // records that only their entries' ids tell apart.
  const sets = [{ reps: 5 }, { reps: 5 }, { reps: 5 }];
  const own = await f.session(f.athlete.id);
  await f.log({ activityDate: addDays(DAY, 1) });
  for (let i = 0; i < 41; i++) {
    await f.log(
      { activityDate: addDays(DAY, -Math.floor(i / 3)), sessionId: i % 3 === 0 ? own.id : null },
      sets,
    );
  }
  const placeOf = (r: MovementHistory['records'][number]) =>
    `${r.entryPublicId}/${r.record.kind === 'set' ? r.record.set : ''}`;
  const walked: string[] = [];
  const sizes: number[] = [];
  let cursor: MovementHistoryCursor | null = null;
  do {
    const page: MovementHistory | null = await f.history({ cursor });
    assert.ok(page, 'S4 4: every page is answered');
    walked.push(...page.records.map(placeOf));
    sizes.push(page.records.length);
    cursor = page.next;
  } while (cursor !== null && sizes.length < 5);
  assert.deepEqual(
    sizes,
    [MOVEMENT_HISTORY_PAGE_SIZE, MOVEMENT_HISTORY_PAGE_SIZE, 24],
    'S4 4: 124 records are three pages',
  );
  assert.equal(new Set(walked).size, 124, 'S4 4: no record is repeated, so none is skipped');
  const atOnce = await f.history({ pages: 3 });
  assert.deepEqual(
    atOnce?.records.map(placeOf),
    walked,
    'S4 4: three pages at once are the same records in the same order',
  );
}

async function verifyCorrectionStaysPut(f: Fixture) {
  const ticked = [];
  for (const set of [1, 2, 3]) {
    ticked.push(
      expectOk(
        await f.tick({
          prescriptionPublicId: f.p.reps.publicId,
          set,
          values: { reps: 10, quantities: [] },
        }),
        `S4 5: set ${set} is ticked`,
      ).entryPublicId,
    );
  }
  const reps = { itemPublicId: await f.publicIdOf(f.moves.reps) };
  assert.deepEqual(idsOf(await f.history(reps)), ticked, 'S4 5: in set order');
  expectOk(await f.amend(ticked[1]!, { reps: 4, quantities: [] }), 'S4 5: set 2 is corrected');
  const after = await f.history(reps);
  assert.deepEqual(idsOf(after), ticked, 'S4 5: a corrected set keeps its place');
  assert.deepEqual(
    after?.records[1]?.record,
    { kind: 'set', set: 2, values: { reps: 4, quantities: [] } },
    'S4 5: with its new number',
  );
}

async function verifyMovementsLogged(f: Fixture) {
  const named = (name: string) => f.madeBy(f.H_SCOPE, name);
  await f.weighed({ deletedAt: new Date() });
  await f.weighed({ profileId: f.sibling.id });
  assert.deepEqual(
    await f.logged(),
    {
      profilePublicId: f.athlete.publicId,
      movements: [],
      total: 0,
      next: null,
      hasWeighIns: false,
    },
    'S4 6: nothing logged, and a hidden or a sibling’s weigh-in is none',
  );
  await f.weighed({});
  assert.equal((await f.logged())?.hasWeighIns, true, 'S4 6: weigh-ins with no sets still show');

  const [pull, row, apple] = [
    await named('Pull-Ups'),
    await named('row'),
    await named('Apple Picker'),
  ];
  const early = addDays(DAY, -9);
  await f.log({ movementId: pull, activityDate: addDays(DAY, -12) }); // an earlier live day is not its last
  await f.log({ movementId: pull, activityDate: early });
  await f.log({ movementId: pull, deletedAt: new Date() }); // a hidden later one is not its last day
  await f.log({ movementId: row });
  await f.log({ movementId: apple });
  await f.log({ movementId: f.moves.check, status: ENTRY_STATUS.skipped });
  await f.log({ movementId: f.moves.count }, [{ reps: 5, deletedAt: new Date() }]);
  await f.log({ movementId: f.moves.duration, profileId: f.sibling.id });
  await f.log({ movementId: f.foreignMove });
  const page = await f.logged();
  assert.deepEqual(
    page?.movements.map((m) => [m.name, m.lastDay]),
    [
      ['Apple Picker', DAY],
      ['Pull-Ups', early],
      ['row', DAY],
    ],
    'S4 6: by name whatever the case, each with its last live day, and nothing of anyone else’s',
  );
  assert.equal(page?.total, 3, 'S4 6: the total counts them');
  assert.deepEqual(
    (await f.logged({ search: 'pullup' }))?.movements.map((m) => m.name),
    ['Pull-Ups'],
    'S4 6: a search matches the name as the picker does',
  );
  assert.equal((await f.logged({ search: 'zzz' }))?.total, 0, 'S4 6: a search that finds nothing');
  // Proof 3 asks this of an athlete with no weigh-ins; here they have one, so a read that let another
  // group in only through a weigh-in is refused too.
  assert.equal(await f.logged({ scope: f.F_SCOPE }), null, 'S4 6: another group reads no list');

  // Past one page, with two movements of one name to tie on. "Mid Name" sorts after Apple Picker and the
  // 48 Lifts and before Pull-Ups, so the pair takes places 50 and 51: the tie falls on the page's end.
  const tied: string[] = [];
  for (let i = 0; i < MOVEMENTS_PAGE_SIZE; i++) {
    const movementId = await named(i < 2 ? 'Mid Name' : `Lift ${i}`);
    await f.log({ movementId });
    if (i < 2) tied.push(await f.publicIdOf(movementId));
  }
  const walked: string[] = [];
  let cursor: MovementsCursor | null = null;
  do {
    const next = await f.logged({ cursor });
    assert.ok(next, 'S4 6: every page is answered');
    assert.equal(next.total, MOVEMENTS_PAGE_SIZE + 3, 'S4 6: every page has the same total');
    walked.push(...next.movements.map((m) => m.itemPublicId));
    cursor = next.next;
  } while (cursor !== null && walked.length < 200);
  assert.equal(walked.length, MOVEMENTS_PAGE_SIZE + 3, 'S4 6: the pages hold every movement');
  assert.equal(new Set(walked).size, walked.length, 'S4 6: each once');
  assert.deepEqual(
    new Set(walked.slice(MOVEMENTS_PAGE_SIZE - 1, MOVEMENTS_PAGE_SIZE + 1)),
    new Set(tied),
    'S4 6: the two of one name end one page and start the next',
  );
  // Its name sorts last, so a page that started after it would be empty.
  const fromTheirs = await f.logged({
    cursor: { itemPublicId: await f.publicIdOf(f.foreignMove) },
  });
  assert.deepEqual(
    fromTheirs?.movements.map((m) => m.itemPublicId),
    walked.slice(0, MOVEMENTS_PAGE_SIZE),
    'S4 6: a cursor naming another group’s movement starts at the first page',
  );
}

async function verifyWeighIns(f: Fixture, tx: VerifyTx) {
  const back = (n: number) => addDays(DAY, -n);
  const read = (over: Partial<Parameters<typeof weightSeries>[1]> = {}) =>
    weightSeries(asTx(tx), {
      scope: f.H_SCOPE,
      profilePublicId: f.athlete.publicId,
      range: '3_months',
      to: null,
      today: DAY,
      ...over,
    });
  const daysOf = (page: Awaited<ReturnType<typeof read>>) =>
    page?.series.flatMap(({ readings }) => readings.map(({ day }) => day));

  // What must not show: each on a day of its own, so its day alone would give it away.
  await f.weighed({ activityDate: back(2), deletedAt: new Date() });
  await f.weighed({ activityDate: back(3), profileId: f.sibling.id });
  await f.weighed({ activityDate: back(4), status: ENTRY_STATUS.skipped });
  await f.weighed({ activityDate: addDays(DAY, 1) });
  // The same, in the ranges to either side: none of them may make a link.
  await f.weighed({ activityDate: back(100), deletedAt: new Date() });
  await f.weighed({ activityDate: back(100), profileId: f.sibling.id });
  // A practice holds a number too, its minutes.
  await f.weighed({
    activityDate: back(100),
    kind: null,
    metricKey: METRIC_KEYS.practice_minutes,
    activityTypeId: await activityTypeIdOf(tx, ACTIVITY_TYPE_KEYS.wrestling_practice),
    unit: 'min',
  });
  const empty = {
    profilePublicId: f.athlete.publicId,
    range: '3_months',
    fromDay: back(91),
    toDay: DAY,
    series: [],
    olderTo: null,
    newerTo: null,
  };
  // `orFail`: another athlete's row can hold a name the shape refuses, and that must fail here by name.
  const kept =
    'S4 7: a hidden, a sibling’s, a skipped and a later weigh-in, and a practice, are neither shown nor linked to';
  assert.deepEqual(await orFail(kept, () => read()), empty, kept);

  // Both ends of the range, a change of unit, an empty name beside a morning one, and a note.
  await f.weighed({ valueNum: '81.5', notes: 'a private note' });
  await f.weighed({ activityDate: back(91), valueNum: '36', unit: 'kg', context: 'morning' });
  const newest = {
    ...empty,
    series: [
      {
        weighInName: 'morning',
        readings: [
          { day: back(91), value: 36, unit: 'kg' },
          { day: DAY, value: 81.5, unit: 'lb' },
        ],
      },
    ],
  };
  assert.deepEqual(
    await read(),
    newest,
    'S4 7: one range, oldest first, as typed, and no note leaves',
  );

  // One day past the range, then one long before: 92 to 183 back, and 368 to 459 back.
  await f.weighed({ activityDate: back(92) });
  await f.weighed({ activityDate: back(400) });
  assert.deepEqual(
    await read(),
    { ...newest, olderTo: back(92) },
    'S4 7: the day before the range is the older one’s last',
  );
  const older = await read({ to: back(92) });
  assert.deepEqual(
    [older?.fromDay, older?.toDay, daysOf(older), older?.olderTo, older?.newerTo],
    [back(183), back(92), [back(92)], back(184), DAY],
    'S4 7: the older range joins the newer with no day between or twice',
  );
  const gap = await read({ to: back(184) });
  assert.deepEqual(
    [daysOf(gap), gap?.olderTo, gap?.newerTo],
    [[], back(368), back(92)],
    'S4 7: an empty range names the nearest each way that holds something',
  );
  assert.deepEqual(
    daysOf(await read({ to: back(368) })),
    [back(400)],
    'S4 7: and that range holds it',
  );
  assert.equal(
    (await read({ to: back(276) }))?.newerTo,
    back(92),
    'S4 7: the newer link passes over an empty range too',
  );
  await f.weighed({ activityDate: back(700) });
  assert.equal(
    (await read({ to: back(184) }))?.olderTo,
    back(368),
    'S4 7: the older link stops at the nearest, not at the first weigh-in ever',
  );

  const year = await read({ range: '1_year' });
  assert.deepEqual(
    [year?.fromDay, year?.toDay, daysOf(year), year?.olderTo],
    [back(364), DAY, [back(92), back(91), DAY], back(365)],
    'S4 7: a year is 365 days',
  );

  // An address says which range, never where one starts or ends.
  assert.equal(
    (await read({ to: back(100) }))?.toDay,
    back(92),
    'S4 7: a day inside an older range answers that whole range',
  );
  for (const to of [back(1), back(45), back(91)]) {
    assert.equal((await read({ to }))?.toDay, DAY, `S4 7: ${to} is in the newest range`);
  }
  for (const to of ['', 'yesterday', '2026-02-30', '0000-06-01', '0001-01-01', addDays(DAY, 1)]) {
    assert.equal(
      (await read({ to }))?.toDay,
      DAY,
      `S4 7: "${to}" is answered with the newest range`,
    );
  }
  for (const range of [null, '', '2_years', 'toString']) {
    assert.equal((await read({ range }))?.range, '3_months', `S4 7: ${range} is the first range`);
  }

  assert.equal(await read({ scope: f.F_SCOPE }), null, 'S4 7: another group reads no weigh-in');
  assert.equal(await read({ profilePublicId: newId() }), null, 'S4 7: nor is there one of nobody');
  await tx
    .update(schema.profiles)
    .set({ deletedAt: new Date() })
    .where(eq(schema.profiles.id, f.athlete.id));
  assert.equal(await read(), null, 'S4 7: nor of a deleted athlete');
}
