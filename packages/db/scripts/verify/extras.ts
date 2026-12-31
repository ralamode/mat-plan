import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  addDays,
  type AddExtra,
  type ExtraResult,
  LENGTH_UNITS,
  MAX_DAY_EXTRAS,
  newId,
  QUANTITY_SLOT,
  RESTORE_REASON,
  ROW_REFUSAL,
  type RowRefusal,
  TRACKING_TYPE,
  type TrackingType,
  VALUE_ORIGIN,
} from '@mat-plan/shared';
import { buildStrengthLog } from '@mat-plan/shared/csv';
import { eq, inArray } from 'drizzle-orm';

import { schema } from '../../src/client';
import { resolveDayPlan } from '../../src/queries/day/day-plan';
import { foldStrengthMonth, strengthMonthRows } from '../../src/queries/export-month';
import { resolvePrescribed } from '../../src/queries/export-prescribed';
import { addExtra, removeExtra, restoreExtra } from '../../src/writers/day/extras';
import { clearDay, restoreClear, type RestoreItemResult } from '../../src/writers/hide';
import { insertMovementOwnedBy } from '../../src/writers/ownership';
import { fillExtras } from '../fill-extras';
import {
  expectOk,
  PROGRAM_ROW_FIXTURE_DAY as DAY,
  programRowFixture,
  type ProgramRowFixture,
} from './day';
import { asDb, asTx, lockTimeoutSetBy, rolledBack, type VerifyTx } from './harness';

/**
 * **Beta 1 G1 chunk 2w, 2w8 — extras are saved** (spec K9, L11;
 * [plan](../../../../docs/plans/beta1-g1-chunk-2w-writers.md) § 2w8). `addExtra`, `removeExtra` and
 * `restoreExtra` against FAM-1 11b's fixture, the day resolver listing what they wrote, and the
 * export carrying an extra. Each refusal is proved in the fake's order, so mutations
 * 1070–1079 each fail on a named assertion, 1210–1212 on a distance's unit and a count's,
 * and 1122, 1123, 1125 and 1129 on the day's limit; 1120, 1121 and
 * 1124 do in `verifyExtrasOnAClearedDay`.
 */
export async function verifyExtras(): Promise<void> {
  await verifyAddEachType();
  await verifyAddRefusals();
  await verifyAddReplay();
  await verifyRemoveAndRestore();
  await verifyExtraExported();
  await verifyDayLimit();
  verifyDayLimitLocks();
}

type Fixture = ProgramRowFixture & {
  item: Record<TrackingType, string>;
  add: (input: Partial<AddExtra> & Pick<AddExtra, 'itemPublicId'>) => Promise<ExtraResult>;
  remove: (
    entryPublicId: string,
    over?: { profilePublicId?: string; day?: string },
  ) => Promise<ExtraResult>;
  restore: (
    entryPublicId: string,
    over?: { profilePublicId?: string; day?: string },
  ) => Promise<ExtraResult>;
  listed: (
    profilePublicId?: string,
  ) => Promise<NonNullable<Awaited<ReturnType<typeof resolveDayPlan>>>['extras']>;
};

/** 11b's fixture, its movements given the units an extra of them stores, and the three writes. */
async function extrasFixture(tx: VerifyTx): Promise<Fixture> {
  const f = await programRowFixture(tx);
  // Both have a unit of their own (`movements.unit_default`), which an extra never takes: a distance
  // is stored in the unit sent, and a count in `count` (`extraUnit`).
  await tx
    .update(schema.movements)
    .set({ unitDefault: 'm' })
    .where(eq(schema.movements.id, f.moves.distance));
  await tx
    .update(schema.movements)
    .set({ unitDefault: 'lb' })
    .where(eq(schema.movements.id, f.moves.count));
  const rows = await tx
    .select({ id: schema.movements.id, publicId: schema.movements.publicId })
    .from(schema.movements)
    .where(inArray(schema.movements.id, Object.values(f.moves)));
  const item = {} as Record<TrackingType, string>;
  for (const type of Object.values(TRACKING_TYPE)) {
    item[type] = rows.find((r) => r.id === f.moves[type])!.publicId;
  }
  const window = (over?: { profilePublicId?: string; day?: string }) => ({
    profilePublicId: over?.profilePublicId ?? f.athlete.publicId,
    day: over?.day ?? DAY,
  });
  return {
    ...f,
    item,
    add: (input) =>
      addExtra(asDb(tx), {
        scope: f.H_SCOPE,
        today: DAY,
        activityTypeId: f.activityTypeId,
        input: { clientId: newId(), profilePublicId: f.athlete.publicId, day: DAY, ...input },
      }),
    remove: (entryPublicId, over) =>
      removeExtra(asDb(tx), {
        scope: f.H_SCOPE,
        today: DAY,
        input: { ...window(over), entryPublicId, clientId: newId() },
      }),
    restore: (entryPublicId, over) =>
      restoreExtra(asDb(tx), {
        scope: f.H_SCOPE,
        today: DAY,
        input: { ...window(over), entryPublicId, clientId: newId() },
      }),
    listed: async (profilePublicId = f.athlete.publicId) => {
      const plan = await resolveDayPlan(asTx(tx), {
        scope: f.H_SCOPE,
        profilePublicId,
        day: DAY,
        today: DAY,
        catalog: [],
      });
      assert.ok(plan, '2w8: the athlete’s day resolves');
      return plan.extras;
    },
  };
}

async function extrasProof(name: string, body: (f: Fixture, tx: VerifyTx) => Promise<void>) {
  await rolledBack(async (tx) => body(await extrasFixture(tx), tx));
  console.log(`✓ G1 2w8 ${name}`);
}

function ok(r: ExtraResult, title: string): Extract<ExtraResult, { ok: true }> {
  assert.ok(r.ok, `${title} — got ${JSON.stringify(r)}`);
  return r;
}

function refused(r: ExtraResult, reason: RowRefusal, title: string): void {
  assert.deepEqual(r, { ok: false, reason }, `${title} — got ${JSON.stringify(r)}`);
}

const values = (r: Extract<ExtraResult, { ok: true }>) => ({
  sets: r.sets,
  amount: r.amount,
  unit: r.unit,
});

/** The extras' entries of the fixture's athlete on the proof day, with their set rows. */
async function storedSets(tx: VerifyTx, entryPublicId: string) {
  const [entry] = await tx
    .select({
      id: schema.entries.id,
      unit: schema.entries.unit,
      sessionId: schema.entries.sessionId,
      prescriptionId: schema.entries.prescriptionId,
    })
    .from(schema.entries)
    .where(eq(schema.entries.publicId, entryPublicId));
  const sets = await tx
    .select({
      reps: schema.entrySets.reps,
      repsOrigin: schema.entrySets.repsOrigin,
      id: schema.entrySets.id,
    })
    .from(schema.entrySets)
    .where(eq(schema.entrySets.entryId, entry.id));
  const quantities = await tx
    .select({
      value: schema.entrySetQuantities.valueOrigin,
      slot: schema.entrySetQuantities.slot,
      unit: schema.entrySetQuantities.unit,
    })
    .from(schema.entrySetQuantities)
    .where(
      inArray(
        schema.entrySetQuantities.entrySetId,
        sets.map((s) => s.id),
      ),
    );
  return { entry, sets, quantities, quantityOrigins: quantities.map((q) => q.value) };
}

// ── addExtra ────────────────────────────────────────────────────────────────────────────────────────

/** K9's table, one row per type: what is sent, what is answered and listed. */
type Sent = Pick<AddExtra, 'sets' | 'amount' | 'unit'>;
const EACH_TYPE: { type: TrackingType; sent: Sent; reads: object }[] = [
  { type: TRACKING_TYPE.check, sent: {}, reads: { sets: null, amount: null, unit: null } },
  {
    type: TRACKING_TYPE.reps,
    sent: { sets: 3, amount: 10 },
    reads: { sets: 3, amount: 10, unit: null },
  },
  {
    type: TRACKING_TYPE.weight_reps,
    sent: { sets: 3, amount: 8 },
    reads: { sets: 3, amount: 8, unit: null },
  },
  {
    type: TRACKING_TYPE.time_sets,
    sent: { sets: 2, amount: 30 },
    reads: { sets: 2, amount: 30, unit: 'sec' },
  },
  {
    type: TRACKING_TYPE.distance,
    sent: { sets: 2, amount: 2.5, unit: 'mi' },
    reads: { sets: 2, amount: 2.5, unit: 'mi' },
  },
  // Too far in miles (refused below), and not in metres.
  {
    type: TRACKING_TYPE.distance,
    sent: { sets: 1, amount: 150, unit: 'm' },
    reads: { sets: 1, amount: 150, unit: 'm' },
  },
  // The other length units, so each is stored and read back.
  ...LENGTH_UNITS.filter((unit) => unit !== 'mi' && unit !== 'm').map((unit) => ({
    type: TRACKING_TYPE.distance,
    sent: { sets: 1, amount: 40, unit },
    reads: { sets: 1, amount: 40, unit },
  })),
  {
    type: TRACKING_TYPE.duration,
    sent: { sets: 1, amount: 45.5 },
    reads: { sets: 1, amount: 45.5, unit: 'sec' },
  },
  {
    type: TRACKING_TYPE.count,
    sent: { sets: 1, amount: 12 },
    reads: { sets: 1, amount: 12, unit: 'count' },
  },
  // A plain ✓ on a type that takes numbers.
  { type: TRACKING_TYPE.reps, sent: {}, reads: { sets: null, amount: null, unit: null } },
  { type: TRACKING_TYPE.distance, sent: {}, reads: { sets: null, amount: null, unit: null } },
];

async function verifyAddEachType(): Promise<void> {
  await extrasProof(
    '1: each type stores what K9’s table says, and the day lists it in order',
    async (f, tx) => {
      const added = [];
      for (const row of EACH_TYPE) {
        const r = ok(
          await f.add({ itemPublicId: f.item[row.type], ...row.sent }),
          `2w8 1: ${row.type}`,
        );
        assert.deepEqual(values(r), row.reads, `2w8 1: ${row.type} answers K9’s values`);
        assert.equal(r.hiddenAt, undefined, `2w8 1: ${row.type} is live`);
        added.push(r);
      }
      // Stored outside any program, one set row per set (a plain ✓ is one set with no number), each
      // number `typed` (plan D6).
      for (const [i, row] of EACH_TYPE.entries()) {
        const { entry, sets, quantities, quantityOrigins } = await storedSets(
          tx,
          added[i].entryPublicId,
        );
        assert.deepEqual(
          { session: entry.sessionId, prescription: entry.prescriptionId },
          { session: null, prescription: null },
          `2w8 1: ${row.type} is stored outside any program`,
        );
        assert.equal(
          sets.length,
          row.sent.sets ?? 1,
          `2w8 1: ${row.type} stores one set row per set`,
        );
        const origins = [
          ...sets.map((s) => s.repsOrigin).filter((o) => o !== null),
          ...quantityOrigins,
        ];
        assert.ok(
          origins.every((o) => o === VALUE_ORIGIN.typed) &&
            origins.length === (row.sent.amount === undefined ? 0 : sets.length),
          `2w8 1: ${row.type}'s every number is typed (got ${JSON.stringify(origins)})`,
        );
        if (row.sent.unit === undefined) continue;
        assert.deepEqual(
          { entry: entry.unit, sets: quantities.map((q) => [q.slot, q.unit]) },
          {
            entry: row.sent.unit,
            sets: sets.map(() => [QUANTITY_SLOT.distance, row.sent.unit]),
          },
          `2w8 1: a distance is stored in the unit sent (${row.sent.unit})`,
        );
      }
      const listed = await f.listed();
      assert.deepEqual(
        listed?.map((x) => ({
          entryPublicId: x.entryPublicId,
          sets: x.sets,
          amount: x.amount,
          unit: x.unit,
        })),
        added.map((r) => ({ entryPublicId: r.entryPublicId, ...values(r) })),
        '2w8 1: the day lists every extra, in the order it was logged, as its write answered',
      );
      assert.deepEqual(
        listed?.map((x) => x.itemPublicId),
        EACH_TYPE.map((row) => f.item[row.type]),
        '2w8 1: each listed extra names its item',
      );
      // The program rows are not extras, and an extra is not a program row.
      expectOk(await f.tick({ prescriptionPublicId: f.p.check.publicId }), '2w8 1: a ✓ on W1');
      assert.equal(
        (await f.listed())?.length,
        EACH_TYPE.length,
        '2w8 1: a program row ✓ is not listed as an extra',
      );
      // The library's count items have no unit of their own.
      await tx
        .update(schema.movements)
        .set({ unitDefault: null })
        .where(eq(schema.movements.id, f.moves.count));
      const plain = ok(
        await f.add({ itemPublicId: f.item.count, sets: 1, amount: 12 }),
        '2w8 1: a count whose item has no unit',
      );
      const read = { sets: 1, amount: 12, unit: 'count' };
      assert.deepEqual(values(plain), read, '2w8 1: a count whose item has no unit answers count');
      const stored = await storedSets(tx, plain.entryPublicId);
      assert.deepEqual(
        {
          session: stored.entry.sessionId,
          prescription: stored.entry.prescriptionId,
          unit: stored.entry.unit,
          sets: stored.sets.length,
          quantities: stored.quantities,
        },
        {
          session: null,
          prescription: null,
          unit: 'count',
          sets: 1,
          quantities: [{ value: VALUE_ORIGIN.typed, slot: QUANTITY_SLOT.primary, unit: 'count' }],
        },
        '2w8 1: a count whose item has no unit is stored in count, typed, outside any program',
      );
      const last = (await f.listed())?.at(-1);
      assert.deepEqual(
        last && {
          entryPublicId: last.entryPublicId,
          itemPublicId: last.itemPublicId,
          sets: last.sets,
          amount: last.amount,
          unit: last.unit,
        },
        { entryPublicId: plain.entryPublicId, itemPublicId: f.item.count, ...read },
        '2w8 1: the day lists a count whose item has no unit',
      );
    },
  );
}

async function verifyAddRefusals(): Promise<void> {
  await extrasProof('2: add refuses in the fake’s order', async (f, tx) => {
    const reps = f.item.reps;
    // 1 — another household's athlete, and one that does not exist.
    refused(
      await f.add({ itemPublicId: reps, profilePublicId: f.foreigner.publicId }),
      ROW_REFUSAL.not_found,
      '2w8 2: a foreign athlete',
    );
    refused(
      await f.add({ itemPublicId: reps, profilePublicId: newId() }),
      ROW_REFUSAL.not_found,
      '2w8 2: no such athlete',
    );
    // 2 — archived; yesterday and tomorrow (extras are today's only).
    refused(
      await f.add({ itemPublicId: reps, profilePublicId: f.archived.publicId }),
      ROW_REFUSAL.closed_day,
      '2w8 2: an archived athlete',
    );
    refused(
      await f.add({ itemPublicId: reps, day: addDays(DAY, -1) }),
      ROW_REFUSAL.closed_day,
      '2w8 2: yesterday',
    );
    refused(
      await f.add({ itemPublicId: reps, day: addDays(DAY, 1) }),
      ROW_REFUSAL.closed_day,
      '2w8 2: tomorrow',
    );
    // 4 — the item: none, another household's own, a hidden one (plan D9).
    refused(await f.add({ itemPublicId: newId() }), ROW_REFUSAL.not_found, '2w8 2: no such item');
    const foreign = { publicId: newId(), slug: 'verify-2w8-foreign', name: 'Foreign' };
    await insertMovementOwnedBy(asTx(tx), f.F_SCOPE, {
      ...foreign,
      isBodyweight: false,
      trackingType: TRACKING_TYPE.reps,
    });
    refused(
      await f.add({ itemPublicId: foreign.publicId, sets: 3, amount: 10 }),
      ROW_REFUSAL.not_found,
      '2w8 2: another household’s item',
    );
    await tx
      .update(schema.movements)
      .set({ deletedAt: new Date() })
      .where(eq(schema.movements.id, f.moves.reps));
    refused(
      await f.add({ itemPublicId: reps, sets: 3, amount: 10 }),
      ROW_REFUSAL.not_found,
      '2w8 2: a hidden item',
    );
    await tx
      .update(schema.movements)
      .set({ deletedAt: null })
      .where(eq(schema.movements.id, f.moves.reps));
    // 5 — an amount its type does not take.
    const bad: [TrackingType, Sent, string][] = [
      [TRACKING_TYPE.check, { sets: 1, amount: 1 }, 'a check with an amount'],
      [TRACKING_TYPE.reps, { sets: 3, amount: 10.5 }, 'part of a rep'],
      [TRACKING_TYPE.reps, { sets: 3, amount: 1001 }, 'more reps than a set holds'],
      [TRACKING_TYPE.weight_reps, { sets: 3, amount: 2.5 }, 'part of a rep, weighted'],
      [TRACKING_TYPE.duration, { sets: 2, amount: 30 }, 'a duration in two sets'],
      [TRACKING_TYPE.count, { sets: 1, amount: 12.5 }, 'part of a count'],
      [TRACKING_TYPE.count, { sets: 2, amount: 12 }, 'a count in two sets'],
      // Past the unit's ceiling, as a program row refuses it; and one the column would round to 0.
      [TRACKING_TYPE.count, { sets: 1, amount: 1001 }, 'a count past its ceiling'],
      [TRACKING_TYPE.time_sets, { sets: 2, amount: 86_401 }, 'more seconds than a day'],
      [TRACKING_TYPE.duration, { sets: 1, amount: 86_401 }, 'a duration past a day'],
      // Its item has a unit, and it is still refused: nobody picked that one.
      [TRACKING_TYPE.distance, { sets: 2, amount: 100 }, 'a distance with no unit sent'],
      [
        TRACKING_TYPE.distance,
        { sets: 1, amount: 150, unit: 'mi' },
        'a distance past its unit’s ceiling',
      ],
      [TRACKING_TYPE.reps, { sets: 3, amount: 10, unit: 'm' }, 'reps with a unit'],
      [TRACKING_TYPE.time_sets, { sets: 1, amount: 0.0004 }, 'an amount that would be stored as 0'],
    ];
    for (const [type, sent, what] of bad) {
      refused(
        await f.add({ itemPublicId: f.item[type], ...sent }),
        ROW_REFUSAL.bad_value,
        `2w8 2: ${what}`,
      );
    }
    await tx
      .update(schema.movements)
      .set({ unitDefault: null })
      .where(eq(schema.movements.id, f.moves.distance));
    refused(
      await f.add({ itemPublicId: f.item.distance, sets: 2, amount: 100 }),
      ROW_REFUSAL.bad_value,
      '2w8 2: a distance with no unit sent, whose item has none',
    );
    // 5 before 6: an athlete on no program, with a bad amount, answers bad_value (the fake's order).
    refused(
      await f.add({
        itemPublicId: reps,
        sets: 3,
        amount: 10.5,
        profilePublicId: f.unassigned.publicId,
      }),
      ROW_REFUSAL.bad_value,
      '2w8 2: the amount before the program',
    );
    // 6 — an athlete on no program that day, and one taken off yesterday.
    for (const who of [f.unassigned, f.takenOff]) {
      refused(
        await f.add({ itemPublicId: reps, sets: 3, amount: 10, profilePublicId: who.publicId }),
        ROW_REFUSAL.not_scheduled,
        '2w8 2: an athlete not on a program that day',
      );
    }
    assert.deepEqual(await f.listed(), [], '2w8 2: no refused add stored anything');
    // On a program, any program: an athlete on another one, and one put on today, may add.
    for (const who of [f.elsewhere, f.startsToday]) {
      ok(
        await f.add({ itemPublicId: reps, sets: 3, amount: 10, profilePublicId: who.publicId }),
        '2w8 2: an athlete on a program that day',
      );
    }
  });
}

async function verifyAddReplay(): Promise<void> {
  await extrasProof('3: a retry answers the stored extra, pinned to it', async (f) => {
    const clientId = newId();
    const first = ok(
      await f.add({ clientId, itemPublicId: f.item.reps, sets: 3, amount: 10 }),
      '2w8 3: the first add',
    );
    // The retry sends other numbers: it answers what is stored, and stores nothing new.
    assert.deepEqual(
      await f.add({ clientId, itemPublicId: f.item.reps, sets: 5, amount: 5 }),
      first,
      '2w8 3: a retry answers the stored extra',
    );
    assert.equal((await f.listed())?.length, 1, '2w8 3: a retry stores no second extra');
    // Still so once the item is gone: the replay is looked up before the item and the program.
    const setItemDeleted = (deletedAt: Date | null) =>
      f.exec
        .update(schema.movements)
        .set({ deletedAt })
        .where(eq(schema.movements.id, f.moves.reps));
    await setItemDeleted(new Date());
    assert.deepEqual(
      await f.add({ clientId, itemPublicId: f.item.reps, sets: 3, amount: 10 }),
      first,
      '2w8 3: a retry answers the stored extra though its item is gone',
    );
    await setItemDeleted(null);
    // A retry after a Remove answers the extra with its token.
    const removed = ok(await f.remove(first.entryPublicId), '2w8 3: remove');
    assert.deepEqual(
      await f.add({ clientId, itemPublicId: f.item.reps }),
      { ...first, hiddenAt: removed.hiddenAt },
      '2w8 3: a retry of a removed extra answers its hiddenAt',
    );
    // A clientId a ✓ holds is not this write's: `not_found`, never the ✓'s values.
    const row = expectOk(await f.tick({ prescriptionPublicId: f.p.check.publicId }), '2w8 3: a ✓');
    const [held] = await f.exec
      .select({ clientId: schema.entries.clientId })
      .from(schema.entries)
      .where(eq(schema.entries.publicId, row.entryPublicId));
    refused(
      await f.add({ clientId: held.clientId, itemPublicId: f.item.reps }),
      ROW_REFUSAL.not_found,
      '2w8 3: a ✓’s clientId',
    );
    // Another athlete's extra, by its clientId.
    const sibling = newId();
    ok(
      await f.add({
        clientId: sibling,
        itemPublicId: f.item.reps,
        profilePublicId: f.sibling.publicId,
      }),
      '2w8 3: the sibling’s extra',
    );
    refused(
      await f.add({ clientId: sibling, itemPublicId: f.item.reps }),
      ROW_REFUSAL.not_found,
      '2w8 3: another athlete’s clientId',
    );
  });
}

// ── removeExtra and restoreExtra ──────────────────────────────────────────────────────────────────

async function verifyRemoveAndRestore(): Promise<void> {
  await extrasProof('4: remove hides, Undo puts it back in its place', async (f, tx) => {
    const a = ok(await f.add({ itemPublicId: f.item.reps, sets: 3, amount: 10 }), '2w8 4: A');
    const b = ok(await f.add({ itemPublicId: f.item.check }), '2w8 4: B');
    const removed = ok(await f.remove(a.entryPublicId), '2w8 4: remove A');
    assert.ok(removed.hiddenAt, '2w8 4: a Remove answers its token');
    assert.deepEqual(values(removed), values(a), '2w8 4: a Remove answers the extra’s values');
    assert.deepEqual(
      (await f.listed())?.map((x) => x.entryPublicId),
      [b.entryPublicId],
      '2w8 4: a removed extra is not listed',
    );
    assert.deepEqual(
      await f.remove(a.entryPublicId),
      removed,
      '2w8 4: a second Remove answers the same token',
    );
    const back = ok(await f.restore(a.entryPublicId), '2w8 4: Undo A');
    assert.deepEqual(back, a, '2w8 4: Undo answers the extra as it was, live');
    assert.deepEqual(
      (await f.listed())?.map((x) => x.entryPublicId),
      [a.entryPublicId, b.entryPublicId],
      '2w8 4: Undo keeps its place',
    );
    assert.deepEqual(
      await f.restore(a.entryPublicId),
      a,
      '2w8 4: Undo of a live extra answers it as it is',
    );

    // Refusals: another athlete, a day outside the window, an id that is not this athlete's extra.
    refused(
      await f.remove(a.entryPublicId, { profilePublicId: f.foreigner.publicId }),
      ROW_REFUSAL.not_found,
      '2w8 4: remove, a foreign athlete',
    );
    refused(
      await f.remove(a.entryPublicId, { profilePublicId: f.sibling.publicId }),
      ROW_REFUSAL.not_found,
      '2w8 4: remove, another athlete’s extra',
    );
    refused(
      await f.remove(a.entryPublicId, { day: addDays(DAY, -2) }),
      ROW_REFUSAL.closed_day,
      '2w8 4: remove, outside the window',
    );
    refused(
      await f.remove(a.entryPublicId, { day: addDays(DAY, -1) }),
      ROW_REFUSAL.not_found,
      '2w8 4: remove, the wrong day',
    );
    refused(
      await f.restore(a.entryPublicId, { day: addDays(DAY, 1) }),
      ROW_REFUSAL.closed_day,
      '2w8 4: Undo, tomorrow',
    );
    refused(await f.remove(newId()), ROW_REFUSAL.not_found, '2w8 4: remove, no such entry');
    const row = expectOk(await f.tick({ prescriptionPublicId: f.p.check.publicId }), '2w8 4: a ✓');
    refused(
      await f.remove(row.entryPublicId),
      ROW_REFUSAL.not_found,
      '2w8 4: remove, a program row',
    );
    refused(
      await f.restore(row.entryPublicId),
      ROW_REFUSAL.not_found,
      '2w8 4: Undo, a program row',
    );
    await tx
      .update(schema.profiles)
      .set({ archivedAt: new Date() })
      .where(eq(schema.profiles.id, f.athlete.id));
    refused(
      await f.remove(b.entryPublicId),
      ROW_REFUSAL.closed_day,
      '2w8 4: remove, an archived athlete',
    );
    await tx
      .update(schema.profiles)
      .set({ archivedAt: null })
      .where(eq(schema.profiles.id, f.athlete.id));
  });
}

/**
 * Clear this day hides the extras with the rest, and only its own Restore all brings them back.
 * `verify.ts` runs it after `verifySingleValues`, not from `verifyExtras`: it calls `restoreClear`,
 * whose own proofs are there, and mutations 155, 162 and 163 must fail on those first.
 */
export async function verifyExtrasOnAClearedDay(): Promise<void> {
  await extrasProof('4: a cleared day and its extras', async (f, tx) => {
    const kept = ok(await f.add({ itemPublicId: f.item.reps, sets: 3, amount: 10 }), '2w8 4: kept');
    const gone = ok(await f.add({ itemPublicId: f.item.check }), '2w8 4: gone');
    // Removed and put back on one device, so another may still show the Undo of that Remove.
    ok(await f.remove(kept.entryPublicId), '2w8 4: remove the kept one');
    ok(await f.restore(kept.entryPublicId), '2w8 4: put it back');
    const removed = ok(await f.remove(gone.entryPublicId), '2w8 4: remove the other');
    const theDay = { profilePublicId: f.athlete.publicId, scope: f.H_SCOPE, day: DAY };
    const cleared = await clearDay(asTx(tx), theDay);
    assert.ok('hiddenAt' in cleared, '2w8 4: Clear this day');
    assert.deepEqual(await f.listed(), [], '2w8 4: Clear this day hides the extras');
    refused(
      await f.restore(kept.entryPublicId),
      ROW_REFUSAL.not_found,
      '2w8 4: an old Undo does not bring back an extra cleared with its day',
    );
    assert.deepEqual(await f.listed(), [], '2w8 4: the refused Undo changed nothing');
    refused(
      await f.remove(kept.entryPublicId),
      ROW_REFUSAL.not_found,
      '2w8 4: Remove, from a page that has not seen the clear, offers no Undo it would refuse',
    );
    const back = await restoreClear(asTx(tx), { ...theDay, hiddenAt: cleared.hiddenAt });
    assert.ok('items' in back, '2w8 4: Restore all');
    assert.deepEqual(
      (await f.listed())?.map((x) => x.entryPublicId),
      [kept.entryPublicId],
      '2w8 4: Restore all brings back what the clear hid, not an extra removed before it',
    );
    assert.deepEqual(
      await f.remove(gone.entryPublicId),
      removed,
      '2w8 4: the one removed before the clear keeps its own token',
    );
    ok(await f.restore(gone.entryPublicId), '2w8 4: and its own Undo still brings it back');
  });
  await extrasProof('7: Restore all brings back what the day has room for', async (f, tx) => {
    const theDay = { profilePublicId: f.athlete.publicId, scope: f.H_SCOPE, day: DAY };
    // Logged before the program row, so a restore in plain logged order would spend the room on them.
    // One transaction gives them one `created_at`: which is older rests on `id` here.
    const older = ok(await f.add({ itemPublicId: f.item.check }), '2w8 7: the older extra');
    const newer = ok(await f.add({ itemPublicId: f.item.check }), '2w8 7: the newer extra');
    const row = expectOk(await f.tick({ prescriptionPublicId: f.p.check.publicId }), '2w8 7: a ✓');
    const cleared = await clearDay(asTx(tx), theDay);
    assert.ok('hiddenAt' in cleared, '2w8 7: Clear this day');
    await fill(f, tx, MAX_DAY_EXTRAS - 1);

    // Only the entries answered `ok`: one refused (`slot_taken`) is not back.
    const broughtBack = (items: readonly RestoreItemResult[]) =>
      items
        .filter((i) => i.reason === RESTORE_REASON.ok)
        .map((i) => i.entryPublicId)
        .sort();
    const restoreAll = () => restoreClear(asTx(tx), { ...theDay, hiddenAt: cleared.hiddenAt });
    const { set: bounded, result: some } = await lockTimeoutSetBy(tx, restoreAll);
    assert.ok('items' in some, '2w8 7: Restore all, with room for one extra');
    assert.ok(bounded, '2w8 7: Restore all bounds its lock waits (lock_timeout)');
    assert.deepEqual(
      { back: broughtBack(some.items), pastLimit: some.pastLimit },
      { back: [row.entryPublicId, older.entryPublicId].sort(), pastLimit: 1 },
      '2w8 7: the program row and the older extra come back; the one past the limit is counted',
    );
    assert.equal((await f.listed())?.length, MAX_DAY_EXTRAS, '2w8 7: the day is full, not past it');
    // Nothing fits: it answers, and changes nothing.
    assert.deepEqual(
      await restoreAll(),
      { items: [], pastLimit: 1 },
      '2w8 7: Restore all on a full day leaves the extra under its clear',
    );
    ok(await f.remove(older.entryPublicId), '2w8 7: make room');
    const rest = await restoreAll();
    assert.ok('items' in rest && rest.pastLimit === 0, '2w8 7: Restore all again, with room');
    assert.deepEqual(
      broughtBack(rest.items),
      [newer.entryPublicId],
      '2w8 7: the extra left out was still under the same clear, and comes back',
    );
    assert.equal((await f.listed())?.length, MAX_DAY_EXTRAS, '2w8 7: and it is on the day');
  });
}

// ── The day's limit (`MAX_DAY_EXTRAS`) ────────────────────────────────────────────────────────────

/** `n` more extras of the fixture's athlete, or of another, on the proof day or another. */
const fill = (
  f: Fixture,
  tx: VerifyTx,
  n: number,
  over?: { profileId?: number; day?: string },
): Promise<void> =>
  fillExtras(asTx(tx), {
    profileId: over?.profileId ?? f.athlete.id,
    day: over?.day ?? DAY,
    activityTypeId: f.activityTypeId,
    movementId: f.moves.check,
    n,
  });

async function verifyDayLimit(): Promise<void> {
  await extrasProof(`6: a day holds ${MAX_DAY_EXTRAS} extras, and no more`, async (f, tx) => {
    const add = (clientId = newId()) =>
      f.add({ clientId, itemPublicId: f.item.reps, sets: 3, amount: 10 });
    const live = async () => (await f.listed())?.length;
    // Not counted: a sibling's extras today, this athlete's yesterday, and a program row's ✓.
    await fill(f, tx, MAX_DAY_EXTRAS, { profileId: f.sibling.id });
    await fill(f, tx, MAX_DAY_EXTRAS, { day: addDays(DAY, -1) });
    expectOk(await f.tick({ prescriptionPublicId: f.p.check.publicId }), '2w8 6: a ✓');
    await fill(f, tx, MAX_DAY_EXTRAS - 2);

    const { set: addBounded, result: added } = await lockTimeoutSetBy(tx, () => add());
    const first = ok(added, '2w8 6: one below the limit, with other days and people full');
    assert.ok(addBounded, '2w8 6: an Add bounds its lock waits (lock_timeout)');
    const lastId = newId();
    const last = ok(await add(lastId), '2w8 6: the extra that fills the day');
    assert.equal(await live(), MAX_DAY_EXTRAS, '2w8 6: the day is full');
    refused(await add(), ROW_REFUSAL.limit_reached, '2w8 6: an Add on a full day');
    assert.equal(await live(), MAX_DAY_EXTRAS, '2w8 6: the refused Add stored nothing');
    assert.deepEqual(await add(lastId), last, '2w8 6: a retry of the last one still answers it');
    assert.deepEqual(
      await f.restore(last.entryPublicId),
      last,
      '2w8 6: Undo of a live extra on a full day answers it as it is',
    );

    // A removed extra gives its place up, and its Undo needs one.
    const removed = ok(await f.remove(first.entryPublicId), '2w8 6: Remove on a full day');
    const next = ok(await add(), '2w8 6: a removed extra leaves room for another');
    refused(
      await f.restore(first.entryPublicId),
      ROW_REFUSAL.limit_reached,
      '2w8 6: Undo on a full day',
    );
    assert.equal(await live(), MAX_DAY_EXTRAS, '2w8 6: the refused Undo brought nothing back');
    assert.deepEqual(
      await f.remove(first.entryPublicId),
      removed,
      '2w8 6: the refused Undo left the extra removed, under its own token',
    );
    ok(await f.remove(next.entryPublicId), '2w8 6: make room');
    const { set: undoBounded, result: undone } = await lockTimeoutSetBy(tx, () =>
      f.restore(first.entryPublicId),
    );
    assert.deepEqual(undone, first, '2w8 6: with room again, the same Undo brings it back');
    assert.ok(undoBounded, '2w8 6: an Undo bounds its lock waits (lock_timeout)');
  });
}

/**
 * Each write that counts takes the athlete's lock exclusively BEFORE it counts, read from its source:
 * PGlite has one connection, so no proof here can see two of them meet (`concurrency/extras.ts` does).
 */
function verifyDayLimitLocks(): void {
  const read = (file: string) =>
    readFileSync(new URL(`../../src/writers/${file}`, import.meta.url), 'utf8').replace(
      /\s+/g,
      ' ',
    );
  const bodyOf = (src: string, name: string) => {
    const from = src.indexOf(`export async function ${name}(`);
    assert.ok(from !== -1, `2w8 6: ${name} exists`);
    const to = src.indexOf('export ', from + 1);
    return src.slice(from, to === -1 ? undefined : to);
  };
  // The transaction's FIRST await, so no other lock comes before it, and the count comes after.
  const before = (body: string, lock: string, title: string) => {
    const tx = body.indexOf('async (tx) => {');
    const first = body.indexOf('await ', tx);
    const counted = body.indexOf('await roomForExtras(');
    assert.ok(tx !== -1 && body.startsWith(lock, first) && first < counted, title);
  };
  const extras = read('day/extras.ts');
  before(
    bodyOf(extras, 'addExtra'),
    'await openProfileExclusive(tx,',
    '2w8 6: Add locks the athlete before it counts',
  );
  before(
    bodyOf(extras, 'restoreExtra'),
    'await openExtra(tx, openProfileExclusive, args)',
    '2w8 6: Undo locks the athlete before it counts',
  );
  assert.ok(
    bodyOf(extras, 'removeExtra').includes('await openExtra(tx, openProfile, args)'),
    '2w8 6: Remove counts nothing, and shares the athlete as the other row writes do',
  );
  before(
    bodyOf(read('hide.ts'), 'restoreClear'),
    'await lockProfileExclusive(tx, args)',
    '2w8 6: Restore all locks the athlete before it counts',
  );
  assert.ok(
    bodyOf(read('day/row-steps.ts'), 'openProfileExclusive').includes(
      '{ const profile = await lockProfileExclusive(exec, args);',
    ),
    '2w8 6: openProfileExclusive starts with the exclusive lock',
  );
  const lock = bodyOf(read('ownership.ts'), 'lockProfileExclusive');
  const timeout = lock.indexOf('await setLocalLockTimeout(exec);');
  assert.ok(
    timeout !== -1 && timeout < lock.indexOf('.from(schema.profiles)'),
    '2w8 6: the exclusive lock sets lock_timeout before it waits on the athlete',
  );
  assert.ok(
    lock.includes(".for('no key update')"),
    '2w8 6: the exclusive lock reads the profile FOR NO KEY UPDATE',
  );
  console.log('✓ G1 2w8 6: each write that counts the day’s extras locks the athlete first');
}

// ── The export (L11) ──────────────────────────────────────────────────────────────────────────────

async function verifyExtraExported(): Promise<void> {
  await extrasProof('5: the month export carries an extra (L11)', async (f, tx) => {
    ok(await f.add({ itemPublicId: f.item.reps, sets: 2, amount: 12 }), '2w8 5: an extra');
    const removed = ok(await f.add({ itemPublicId: f.item.check }), '2w8 5: a second extra');
    ok(await f.remove(removed.entryPublicId), '2w8 5: removed');
    const rows = await strengthMonthRows(asDb(tx), {
      profilePublicId: f.athlete.publicId,
      month: DAY.slice(0, 7),
      scope: f.H_SCOPE,
    });
    const file = buildStrengthLog(
      foldStrengthMonth(rows).map((r) => ({ ...r, prescribed: resolvePrescribed(r, null) })),
    );
    // One line per entry outside a program (`foldStrengthMonth`): its two sets of 12, no workout.
    const lines = file.split('\n').filter((line) => line.includes('verify-11b-reps'));
    assert.deepEqual(
      lines,
      [`${DAY},,verify-11b-reps,2,12,,,,`],
      '2w8 5: the extra is in the file, as two sets of 12, with no workout',
    );
    assert.ok(!file.includes('verify-11b-check'), '2w8 5: a removed extra is not in the file');
  });
}
