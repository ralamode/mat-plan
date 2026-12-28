import assert from 'node:assert/strict';

import {
  ACTIVITY_TYPE_KEYS,
  addDays,
  CHECK_WEIGHTS,
  keptWeight,
  movementSlug,
  newId,
  PROFILE_KIND,
  PROGRAM_REFUSAL,
  QUANTITY_SLOT,
  UNIT_DIMENSION,
  WEIGHT_OUTCOME,
  type MassUnit,
  type WorkoutDraft,
} from '@mat-plan/shared';
import { heavyADraft } from '@mat-plan/shared/program/fixtures';
import { saveWorkoutResultSchema, type CheckWeight } from '@mat-plan/shared/program/writes';
import { eq, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { readWorkoutDraft } from '../../src/queries/program';
import type { HouseholdScope } from '../../src/scope';
import {
  insertMovementOwnedBy,
  insertProfileOwnedBy,
  profileByClientId,
} from '../../src/writers/ownership';
import { createProgram } from '../../src/writers/program/create-program';
import { saveWorkout } from '../../src/writers/program/save-workout';
import { activityTypeIdOf } from './day';
import { asTx, rolledBack, type VerifyContext, type VerifyTx } from './harness';

const TODAY = '2026-11-17';
const [YESTERDAY, TOMORROW, EARLIER] = [-1, 1, -7].map((n) => addDays(TODAY, n)) as [
  string,
  string,
  string,
];

/** A card of the contract's fixture that takes a weight: the shape every case below varies. */
const WEIGHT_CARD = heavyADraft.items.find((item) => item.quantities.some((q) => q.unit === 'lb'))!;

/** Every row a save can write, with its `ctid` (a rewrite shows as a new tuple): "nothing changed". */
async function programRows(tx: VerifyTx) {
  const ctids = async (table: 'workouts' | 'prescriptions' | 'prescriptionQuantities') =>
    tx
      .select({ id: schema[table].id, ctid: sql<string>`${schema[table]}.ctid::text` })
      .from(schema[table])
      .orderBy(schema[table].id);
  return [
    await ctids('workouts'),
    await ctids('prescriptions'),
    await ctids('prescriptionQuantities'),
  ];
}

async function addAthlete(tx: VerifyTx, scope: HouseholdScope, name: string) {
  const clientId = newId();
  await insertProfileOwnedBy(asTx(tx), scope, { name, kind: PROFILE_KIND.kid, clientId });
  const row = await profileByClientId(asTx(tx), scope, clientId);
  assert.ok(row, `R19 (b): adding "${name}" succeeds`);
  const [{ id }] = await tx
    .select({ id: schema.profiles.id })
    .from(schema.profiles)
    .where(eq(schema.profiles.publicId, row.publicId));
  return { id, publicId: row.publicId, name };
}

/**
 * `db:verify` proofs for **the check on a prescribed weight inside `saveWorkout`** (chunk 9 plan
 * R19 (b)). The rule's own vectors are `packages/shared/src/program/weight-check.test.ts`; these prove
 * what only the database can: who is compared, which logged sets are read, and that nothing is written
 * when it asks.
 */
export async function verifySaveAsksAboutFarWeights({
  A_SCOPE,
  B_SCOPE,
}: VerifyContext): Promise<void> {
  await rolledBack(async (tx) => {
    const exec = asTx(tx);
    const activityTypeId = await activityTypeIdOf(tx, ACTIVITY_TYPE_KEYS.workout_item);
    const program = await createProgram(exec, A_SCOPE, { clientId: newId(), name: 'Weights' });
    assert.ok(program.ok, 'R19 (b): the program is made');
    const { programPublicId } = program;
    const [block] = await tx
      .select({ id: schema.programBlocks.id })
      .from(schema.programBlocks)
      .where(eq(schema.programBlocks.publicId, programPublicId));

    /** An item of A's own that takes a weight, by its internal and public ids. */
    const addItem = async (name: string) => {
      const publicId = newId();
      await insertMovementOwnedBy(exec, A_SCOPE, {
        publicId,
        slug: `r19b-${movementSlug(name)}`,
        name,
        isBodyweight: false,
        trackingType: WEIGHT_CARD.trackingType,
      });
      const [row] = await tx
        .select({ id: schema.movements.id })
        .from(schema.movements)
        .where(eq(schema.movements.publicId, publicId));
      return { id: row!.id, publicId, name };
    };
    const press = await addItem('Weight check press');
    const row = await addItem('Weight check row');

    let idx = 0;
    const putOn = (profileId: number, activeFrom: string, activeTo: string | null) =>
      tx.insert(schema.programAssignments).values({
        publicId: newId(),
        profileId,
        blockId: block!.id,
        idx: idx++,
        activeFrom,
        activeTo,
      });

    /** One logged set of an item in the item's weight slot. */
    const logged = async (
      athlete: { id: number },
      item: { id: number; name: string },
      day: string,
      value: number,
      over: {
        unit?: MassUnit;
        noCopy?: true;
        hidden?: 'entry' | 'set' | 'quantity';
        /** Logged as minutes in the same slot, not as a weight. */
        minutes?: true;
      } = {},
    ) => {
      const gone = (what: string) => (over.hidden === what ? new Date() : null);
      const unit = over.minutes ? 'min' : (over.unit ?? 'lb');
      const [entry] = await tx
        .insert(schema.entries)
        .values({
          publicId: newId(),
          clientId: newId(),
          profileId: athlete.id,
          activityDate: day,
          activityTypeId,
          movementId: item.id,
          movementName: item.name,
          unit,
          deletedAt: gone('entry'),
        })
        .returning({ id: schema.entries.id });
      const [set] = await tx
        .insert(schema.entrySets)
        .values({
          publicId: newId(),
          clientId: newId(),
          entryId: entry!.id,
          idx: 1,
          reps: 5,
          deletedAt: gone('set'),
        })
        .returning({ id: schema.entrySets.id });
      await tx.insert(schema.entrySetQuantities).values({
        clientId: newId(),
        entrySetId: set!.id,
        slot: QUANTITY_SLOT.primary,
        dimension: over.minutes ? UNIT_DIMENSION.time : UNIT_DIMENSION.mass,
        unit,
        valueNum: String(value),
        noCopy: over.noCopy ?? null,
        deletedAt: gone('quantity'),
      });
    };

    const card = (
      item: { publicId: string; name: string },
      value: number,
      unit: MassUnit = 'lb',
    ) => ({
      ...WEIGHT_CARD,
      prescriptionClientId: newId(),
      itemPublicId: item.publicId,
      itemName: item.name,
      superset: null,
      restAfter: null,
      quantities: [{ slot: QUANTITY_SLOT.primary, unit, value }],
    });
    const workoutOf = (name: string, items: WorkoutDraft['items']): WorkoutDraft => ({
      ...heavyADraft,
      programPublicId,
      workoutPublicId: null,
      workoutClientId: newId(),
      name,
      items,
    });
    const save = (draft: object, today = TODAY) => saveWorkout(exec, A_SCOPE, draft, today);
    /** The save asks, writes nothing, and answers in the contract's shape. Its weights. */
    const asks = async (what: string, draft: object): Promise<CheckWeight[]> => {
      const before = await programRows(tx);
      const answer = await save(draft);
      assert.ok(
        !answer.ok && answer.reason === CHECK_WEIGHTS,
        `R19 (b): ${what}: the save asks (it answered ${answer.ok ? 'ok' : answer.reason})`,
      );
      assert.deepEqual(
        await programRows(tx),
        before,
        `R19 (b): ${what}: a save that asks writes nothing`,
      );
      assert.deepEqual(
        saveWorkoutResultSchema.parse(answer),
        answer,
        `R19 (b): ${what}: the answer is the contract's`,
      );
      // What the schema cannot say: each weight once, each athlete once, and somebody far.
      const places = answer.weights.map((w) => `${w.prescriptionClientId}:${w.slot}`);
      assert.equal(new Set(places).size, places.length, `R19 (b): ${what}: each weight once`);
      for (const { athletes } of answer.weights) {
        const ids = athletes.map((athlete) => athlete.profilePublicId);
        assert.equal(new Set(ids).size, ids.length, `R19 (b): ${what}: each athlete once`);
        assert.ok(
          athletes.some((athlete) => athlete.outcome === WEIGHT_OUTCOME.far),
          `R19 (b): ${what}: a save never asks when nobody is far`,
        );
      }
      return answer.weights;
    };
    const saves = async (what: string, draft: object) => {
      const answer = await save(draft);
      assert.ok(answer.ok, `R19 (b): ${what}: the save goes through`);
      return answer.workoutPublicId;
    };
    const named = (weight: CheckWeight) =>
      weight.athletes.map((athlete) => [athlete.name, athlete.outcome]);

    // ── Who is on the program, each having last pressed 50 lb ──
    const now = await addAthlete(tx, A_SCOPE, 'On it now');
    const lastDay = await addAthlete(tx, A_SCOPE, 'Last day today');
    const later = await addAthlete(tx, A_SCOPE, 'Starts later');
    const takenOff = await addAthlete(tx, A_SCOPE, 'Off since yesterday');
    const archived = await addAthlete(tx, A_SCOPE, 'Archived');
    const removed = await addAthlete(tx, A_SCOPE, 'Removed');
    const unassigned = await addAthlete(tx, A_SCOPE, 'Never on it');
    const theirs = await addAthlete(tx, B_SCOPE, 'Another household');
    await putOn(now.id, EARLIER, null);
    await putOn(lastDay.id, EARLIER, TODAY);
    await putOn(lastDay.id, addDays(TODAY, 1), null); // and back on tomorrow: two rows, one athlete
    await putOn(later.id, addDays(TODAY, 5), null);
    await putOn(takenOff.id, EARLIER, YESTERDAY);
    await putOn(archived.id, EARLIER, null);
    await putOn(removed.id, EARLIER, null);
    // No writer makes this row: a stray one must still name nobody of another household.
    await putOn(theirs.id, EARLIER, null);
    for (const athlete of [now, lastDay, later, takenOff, archived, removed, unassigned, theirs]) {
      await logged(athlete, press, YESTERDAY, 50);
    }
    await tx
      .update(schema.profiles)
      .set({ archivedAt: sql`now()` })
      .where(eq(schema.profiles.id, archived.id));
    await tx
      .update(schema.profiles)
      .set({ deletedAt: sql`now()` })
      .where(eq(schema.profiles.id, removed.id));

    // ── A draft without the list is not checked, and one with it is ──
    const far = card(press, 200);
    const unchecked = await saveWorkout(exec, A_SCOPE, workoutOf('Unchecked', [far]), TODAY);
    assert.ok(unchecked.ok, 'R19 (b): a save without the list stores, as before the check');

    const heavy = workoutOf('Heavy', [card(press, 200)]);
    const [asked, ...others] = await asks('200 lb after 50', { ...heavy, keptWeights: [] });
    assert.deepEqual(others, [], 'R19 (b): one far weight is one question');
    assert.deepEqual(
      asked!.athletes,
      [now, lastDay, later].map(({ publicId, name }) => ({
        outcome: WEIGHT_OUTCOME.far,
        profilePublicId: publicId,
        name,
        last: { value: 50, unit: 'lb', day: YESTERDAY },
      })),
      'R19 (b): exactly the athletes on the program today or later, live, of this household, are named',
    );

    // ── Every other refusal comes first ──
    assert.deepEqual(
      await save({ ...heavy, name: 'Unchecked', keptWeights: [] }),
      { ok: false, reason: PROGRAM_REFUSAL.name_taken },
      'R19 (b): a save that would be refused anyway never asks',
    );

    // ── Kept, it saves; saved, the same number is not asked about again ──
    const keptWeights = [keptWeight(asked!)];
    const heavyId = await saves('the weight was kept', { ...heavy, keptWeights });
    await saves('a repeat of a saved workout', { ...heavy, keptWeights: [] });

    // ── The latest of the other refusals comes first too: a card's id known under another item ──
    const light = workoutOf('Known card', [card(row, 5)]);
    await saves('a card for the row', { ...light, keptWeights: [] });
    const { prescriptionClientId } = light.items[0]!;
    assert.deepEqual(
      await save({
        ...light,
        items: [{ ...card(press, 200), prescriptionClientId }],
        keptWeights: [],
      }),
      { ok: false, reason: PROGRAM_REFUSAL.invalid },
      'R19 (b): a card known under another item is refused, never asked about',
    );
    const stored = await readWorkoutDraft(exec, A_SCOPE, {
      programPublicId,
      workoutPublicId: heavyId,
    });
    assert.ok(stored, 'R19 (b): the saved workout reads back');
    await saves('the workout as the editor reads it back', { ...stored, keptWeights: [] });
    const changed = (value: number, unit: MassUnit = 'lb') => ({
      ...stored,
      items: stored.items.map((item) => ({
        ...item,
        quantities: item.quantities.map((q) => ({ ...q, value, unit })),
      })),
    });
    await asks('a new number on a saved card', { ...changed(210), keptWeights });
    await asks('a new unit on a saved card', { ...changed(200, 'kg'), keptWeights });

    // ── Someone put on since the question is asked about ──
    const second = workoutOf('Second', [card(press, 200)]);
    const [first] = await asks('before someone joins', { ...second, keptWeights: [] });
    await putOn(unassigned.id, TOMORROW, null);
    const [again] = await asks('someone was put on since', {
      ...second,
      keptWeights: [keptWeight(first!)],
    });
    assert.deepEqual(
      named(again!).map(([name]) => name),
      [now.name, lastDay.name, later.name, unassigned.name],
      'R19 (b): the second question names who joined too',
    );

    // ── Which logged sets count: only `now` has rowed, so the others have nothing to compare ──
    const rowing = (value: number) => ({
      ...workoutOf('Rowing', [card(row, value)]),
      keptWeights: [],
    });
    const lastRowed = async (what: string, value: number) => {
      const [weight] = await asks(what, rowing(value));
      const who = weight!.athletes[0]!;
      assert.equal(who.name, now.name, `R19 (b): ${what}: the far athlete comes first`);
      assert.ok(who.outcome === WEIGHT_OUTCOME.far);
      return who.last;
    };
    await saves('a weight nobody has a history for', { ...rowing(500), name: 'No history' });

    await logged(now, row, EARLIER, 5);
    await logged(now, press, TODAY, 400); // another movement's weight never answers
    assert.deepEqual(
      await lastRowed('25 lb after 5, with nobody saying what either counts', 25),
      { value: 5, unit: 'lb', day: EARLIER },
      'R19 (b): the last weight is that movement’s own',
    );
    await logged(now, row, YESTERDAY, 40, { noCopy: true });
    assert.deepEqual(
      await lastRowed('a later set marked never-copy', 25),
      { value: 5, unit: 'lb', day: EARLIER },
      'R19 (b): a marked set is skipped for an earlier day’s',
    );
    await logged(now, row, YESTERDAY, 40, { minutes: true });
    assert.deepEqual(
      await lastRowed('a later set logged as minutes', 25),
      { value: 5, unit: 'lb', day: EARLIER },
      'R19 (b): a time in the same slot is not a last weight',
    );
    for (const hidden of ['entry', 'set', 'quantity'] as const) {
      await logged(now, row, YESTERDAY, 40, { hidden });
      assert.deepEqual(
        await lastRowed(`a later removed ${hidden}`, 25),
        { value: 5, unit: 'lb', day: EARLIER },
        `R19 (b): a removed ${hidden} is not a last weight`,
      );
    }
    await logged(now, row, YESTERDAY, 20);
    await logged(now, row, YESTERDAY, 30);
    assert.deepEqual(
      await lastRowed('100 lb after a day of 20 and 30', 100),
      { value: 30, unit: 'lb', day: YESTERDAY },
      'R19 (b): the heaviest set of the latest day',
    );

    // ── The number checked is the number stored: 59.9995 is kept as 60, twice 30 ──
    const [rounded] = await asks('a fourth decimal', rowing(59.9995));
    assert.equal(rounded!.value, 60, 'R19 (b): the question shows the number that is stored');
    const roundedId = await saves('a fourth decimal, kept', {
      ...rowing(59.9995),
      items: [{ ...card(row, 59.9995), prescriptionClientId: rounded!.prescriptionClientId }],
      keptWeights: [keptWeight(rounded!)],
    });
    const readBack = await readWorkoutDraft(exec, A_SCOPE, {
      programPublicId,
      workoutPublicId: roundedId,
    });
    assert.equal(
      readBack!.items[0]!.quantities[0]!.value,
      60,
      'R19 (b): the number stored is the number checked',
    );

    // ── A weight logged in kilograms is compared in pounds, and shown as it was logged ──
    await logged(now, row, TODAY, 20, { unit: 'kg' });
    const [fromKilograms] = await asks('100 lb after 20 kg', { ...rowing(100), name: 'Kilograms' });
    const inKilograms = fromKilograms!.athletes[0]!;
    assert.ok(inKilograms.outcome === WEIGHT_OUTCOME.far);
    assert.deepEqual(
      [inKilograms.last.value, inKilograms.last.unit, inKilograms.last.day],
      [20, 'kg', TODAY],
      'R19 (b): the last weight keeps its unit',
    );

    // ── The list without a day is the caller's bug: it throws, and nothing is saved unchecked ──
    const before = await programRows(tx);
    await assert.rejects(
      saveWorkout(exec, A_SCOPE, { ...workoutOf('No day', []), keptWeights: [] }),
      'R19 (b): the list with no day to check as of is refused',
    );
    assert.deepEqual(await programRows(tx), before, 'R19 (b): and nothing is written');
  });
  console.log(
    '✓ G1b R19 (b): saveWorkout asks about a far weight (who, which sets, kept, order, nothing written)',
  );
}
