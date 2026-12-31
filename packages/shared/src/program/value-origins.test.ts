import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { QUANTITY_SLOT } from '../quantity-slots';

import { dayPlanSchema, type DayPlan, rowAmendSchema, rowWriteSchema } from './day-shapes';
import { fixtureIds, yesterdayHalfDone } from './fixtures';
import { type PrescribedTarget, rowValuesSchema } from './pieces';
import {
  fillRowWithOrigins,
  originOf,
  READ_VALUE_ORIGIN,
  READ_VALUE_ORIGINS,
  readValueOriginSchema,
  rowCopy,
  rowOrigins,
  VALUE_ORIGIN,
  VALUE_ORIGINS,
  valueOriginsSchema,
  type ValueOrigins,
} from './value-origins';

/**
 * Beta 1 G1's value origins and the day shape (spec K4, K5; chunk 0 plan, PR 1, tests 1 to 4 and
 * 7 to 9). The tolerant read, tests 5 and 6, is `tolerant-read.test.ts`.
 */

const ids = {
  client: '01936b2a-7c00-7000-8000-000000000001',
  profile: '01936b2a-7c00-7000-8000-000000000002',
  workout: '01936b2a-7c00-7000-8000-000000000003',
  prescription: '01936b2a-7c00-7000-8000-000000000004',
  entry: '01936b2a-7c00-7000-8000-000000000005',
};

describe('the origin lists', () => {
  it('pins what a writer may store, and keeps `unknown` to the read list (test 1)', () => {
    expect(VALUE_ORIGINS).toEqual(['typed', 'copied', 'prescribed', 'last']);
    // The read-only word is on the wire too, so its spelling is pinned once, by literal.
    expect(READ_VALUE_ORIGIN.unknown).toBe('unknown');
    expect(VALUE_ORIGINS).not.toContain(READ_VALUE_ORIGIN.unknown);
    expect(READ_VALUE_ORIGINS).toEqual([...VALUE_ORIGINS, READ_VALUE_ORIGIN.unknown]);
  });

  it('reads each of its members and refuses any other word (test 2)', () => {
    for (const origin of READ_VALUE_ORIGINS) {
      expect(readValueOriginSchema.parse(origin)).toBe(origin);
    }
    for (const word of ['origin_from_a_later_build', 'Typed', '', null, undefined, 1]) {
      expect(readValueOriginSchema.safeParse(word).success).toBe(false);
    }
  });
});

describe('no origin is taken from a write (test 3)', () => {
  /** A ✓'s values carrying an origin INSIDE `values`, and `origin`, `set`, `noCopy` on a quantity. */
  const valuesWithOrigins = {
    reps: 8,
    origins: { reps: { origin: VALUE_ORIGIN.typed } },
    quantities: [
      {
        slot: QUANTITY_SLOT.primary,
        unit: 'lb',
        value: 25,
        origin: VALUE_ORIGIN.copied,
        set: 1,
        noCopy: true,
      },
    ],
  };
  /** And an `origins` block at the top of the payload. */
  const topOrigins: ValueOrigins = {
    reps: { origin: VALUE_ORIGIN.typed },
    quantities: [{ slot: QUANTITY_SLOT.primary, origin: VALUE_ORIGIN.copied, set: 1 }],
  };

  const writes = {
    rowWriteSchema: {
      schema: rowWriteSchema,
      payload: {
        clientId: ids.client,
        profilePublicId: ids.profile,
        day: '2026-11-14',
        workoutPublicId: ids.workout,
        prescriptionPublicId: ids.prescription,
        set: 1,
        values: valuesWithOrigins,
        origins: topOrigins,
      },
    },
    rowAmendSchema: {
      schema: rowAmendSchema,
      payload: {
        profilePublicId: ids.profile,
        entryPublicId: ids.entry,
        values: valuesWithOrigins,
        origins: topOrigins,
      },
    },
  };

  /** The same schema, loose at one depth: a control that the payload carries the key there. */
  const looseQuantity = z.looseObject(rowValuesSchema.shape.quantities.element.shape);
  const looseAt = {
    top: (schema: z.ZodObject) => z.looseObject(schema.shape),
    values: (schema: z.ZodObject) =>
      schema.extend({ values: z.looseObject(rowValuesSchema.shape) }),
    quantity: (schema: z.ZodObject) =>
      schema.extend({
        values: rowValuesSchema.extend({ quantities: z.array(looseQuantity) }),
      }),
  };

  it('rowAmendSchema returns none of them in `seenValues` either', () => {
    const { schema, payload } = writes.rowAmendSchema;
    expect(schema.parse({ ...payload, seenValues: valuesWithOrigins })).toHaveProperty(
      'seenValues',
      schema.parse(payload).values,
    );
  });

  for (const [name, { schema, payload }] of Object.entries(writes)) {
    it(`${name} returns none of them, at any of the three depths`, () => {
      const parsed = schema.parse(payload);
      expect(parsed).not.toHaveProperty('origins');
      expect(parsed.values).not.toHaveProperty('origins');
      expect(parsed.values.quantities).toEqual([
        { slot: QUANTITY_SLOT.primary, unit: 'lb', value: 25 },
      ]);
    });

    it(`${name}: the control keeps each key when that depth is loose`, () => {
      expect(looseAt.top(schema).parse(payload)).toHaveProperty('origins', topOrigins);
      expect(looseAt.values(schema).parse(payload).values).toHaveProperty(
        'origins',
        valuesWithOrigins.origins,
      );
      expect(looseAt.quantity(schema).parse(payload)).toMatchObject({
        values: { quantities: [{ origin: VALUE_ORIGIN.copied, set: 1, noCopy: true }] },
      });
    });
  }
});

describe('ADR 0010 §5 is not foreclosed, on the concrete shapes (test 4)', () => {
  const write = {
    clientId: ids.client,
    profilePublicId: ids.profile,
    day: '2026-11-14',
    workoutPublicId: ids.workout,
    prescriptionPublicId: ids.prescription,
    set: 1,
  };

  it('an untouched ✓ is `quantities: []` with no `reps` key, never an omitted list', () => {
    const parsed = rowWriteSchema.parse({ ...write, values: { quantities: [] } });
    expect(parsed.values).toEqual({ quantities: [] });
    expect(parsed.values).not.toHaveProperty('reps');
    expect(rowWriteSchema.safeParse({ ...write, values: {} }).success).toBe(false);
  });

  it('a `confirmed` block beside `values` parses and is dropped', () => {
    const confirmed = { reps: { value: 8, revision: '2026-11-13T18:00:00.000Z' } };
    const parsed = rowWriteSchema.parse({ ...write, values: { quantities: [] }, confirmed });
    expect(parsed).not.toHaveProperty('confirmed');
    // The control: the payload does carry it.
    expect(
      z
        .looseObject(rowWriteSchema.shape)
        .parse({ ...write, values: { quantities: [] }, confirmed }),
    ).toHaveProperty('confirmed');
  });

  it('a `revision` beside a logged value and beside `target` parses and is dropped', () => {
    const day: DayPlan = structuredClone(yesterdayHalfDone);
    const item = day.workouts
      .flatMap((workout) => workout.items)
      .find((it) => it.itemPublicId === fixtureIds.item('dbbench'));
    const logged = item?.rows[0]?.logged;
    if (!item || !logged) throw new Error('yesterday-half-done: DB bench press set 1 is logged');
    Object.assign(logged, { revision: '2026-11-13T18:00:00.000Z' });
    Object.assign(item, { revision: 3 });

    expect(dayPlanSchema.parse(day)).toEqual(yesterdayHalfDone);
    // The control: the clone carries both, so the equality above is the strip.
    expect(day).not.toEqual(yesterdayHalfDone);
  });
});

describe('originOf: absent, at any level, reads `unknown` (test 7)', () => {
  const origins: ValueOrigins = {
    reps: { origin: VALUE_ORIGIN.last },
    quantities: [{ slot: QUANTITY_SLOT.vest, origin: VALUE_ORIGIN.prescribed }],
  };

  it('no `origins` at all', () => {
    expect(originOf(undefined, 'reps')).toBe(READ_VALUE_ORIGIN.unknown);
  });
  it('`reps` present', () => {
    expect(originOf(origins, 'reps')).toBe(VALUE_ORIGIN.last);
  });
  it('`reps` absent', () => {
    expect(originOf({ quantities: origins.quantities }, 'reps')).toBe(READ_VALUE_ORIGIN.unknown);
  });
  it('a slot present', () => {
    expect(originOf(origins, QUANTITY_SLOT.vest)).toBe(VALUE_ORIGIN.prescribed);
  });
  it('a slot absent', () => {
    expect(originOf(origins, QUANTITY_SLOT.primary)).toBe(READ_VALUE_ORIGIN.unknown);
  });
});

describe('the never-copy mark (test 8)', () => {
  const marked = (noCopy: unknown) => ({
    quantities: [{ slot: QUANTITY_SLOT.primary, origin: VALUE_ORIGIN.typed, noCopy }],
  });

  it('is `true` or absent, never `false`', () => {
    expect(valueOriginsSchema.safeParse(marked(true)).success).toBe(true);
    expect(valueOriginsSchema.safeParse(marked(undefined)).success).toBe(true);
    expect(valueOriginsSchema.safeParse(marked(false)).success).toBe(false);
  });
});

describe('a row is logged or un-ticked, never both (test 9)', () => {
  /** `yesterday-half-done`, with one change to DB bench press's row `set`. */
  function withRow(
    set: number,
    change: (row: DayPlan['workouts'][number]['items'][number]['rows'][number]) => void,
  ) {
    const day: DayPlan = structuredClone(yesterdayHalfDone);
    const item = day.workouts
      .flatMap((workout) => workout.items)
      .find((it) => it.itemPublicId === fixtureIds.item('dbbench'));
    const row = item?.rows.find((r) => r.set === set);
    if (!row) throw new Error(`yesterday-half-done: DB bench press has a row ${set}`);
    change(row);
    return day;
  }
  const unticked = {
    values: {
      reps: 8,
      quantities: [{ slot: QUANTITY_SLOT.primary, unit: 'lb' as const, value: 25 }],
    },
  };

  it('refuses a logged row that also carries `unticked`', () => {
    const both = withRow(1, (row) => {
      expect(row.logged).not.toBeNull();
      row.unticked = unticked;
    });
    const result = dayPlanSchema.safeParse(both);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.at(-1))).toEqual(['unticked']);
  });

  it('takes an un-ticked row with no `logged`, and a logged row alone', () => {
    const untickedOnly = withRow(3, (row) => {
      expect(row.logged).toBeNull();
      row.unticked = { ...unticked, origins: { quantities: [] } };
    });
    expect(dayPlanSchema.parse(untickedOnly)).toEqual(untickedOnly);
    expect(dayPlanSchema.parse(yesterdayHalfDone)).toEqual(yesterdayHalfDone);
  });
});

/**
 * The one origin rule a ✓ and an amend share (chunk 0 PR 13, P80): the day fake and the live
 * writer both call it. Each case has its control beside it.
 */
describe('rowOrigins and fillRowWithOrigins (P80)', () => {
  const { typed, prescribed, copied } = VALUE_ORIGIN;
  const slot = QUANTITY_SLOT.primary;
  const bench = { trackingType: 'weight_reps', unit: 'lb' } as const;
  const target: PrescribedTarget = { reps: 8, quantities: [{ slot, unit: 'lb', value: 25 }] };
  const lb = (value: number) => ({ quantities: [{ slot, unit: 'lb' as const, value }] });
  const marked: ValueOrigins = {
    reps: { origin: copied, set: 1 },
    quantities: [{ slot, origin: copied, set: 1, noCopy: true }],
  };

  it('a ✓: a number sent is typed, one filled from the prescription is prescribed', () => {
    expect(fillRowWithOrigins(bench, lb(30), target)).toEqual({
      values: { reps: 8, ...lb(30) },
      origins: { reps: { origin: prescribed }, quantities: [{ slot, origin: typed }] },
    });
    // Control: everything sent, nothing prescribed.
    expect(fillRowWithOrigins(bench, { reps: 5, ...lb(30) }, target)?.origins).toEqual({
      reps: { origin: typed },
      quantities: [{ slot, origin: typed }],
    });
  });

  it('a Check stores no origins block; a refused fill is null', () => {
    expect(fillRowWithOrigins({ trackingType: 'check', unit: null }, lb(0), null)).toBeNull();
    expect(
      fillRowWithOrigins({ trackingType: 'check', unit: null }, { quantities: [] }, null),
    ).toEqual({ values: { quantities: [] } });
  });

  it('a ✓ over an un-ticked set: a number sent equal to the held one keeps its origin and mark', () => {
    const held = { values: { reps: 8, ...lb(30) }, origins: marked };
    expect(fillRowWithOrigins(bench, { reps: 8, ...lb(30) }, target, held)?.origins).toEqual(
      marked,
    );
    // Control: a changed weight is typed and loses the mark; the unchanged reps keep theirs.
    expect(fillRowWithOrigins(bench, { reps: 8, ...lb(35) }, target, held)?.origins).toEqual({
      reps: marked.reps,
      quantities: [{ slot, origin: typed }],
    });
    // An absent number is the prescription's, held or not (plan D13).
    expect(fillRowWithOrigins(bench, lb(30), target, held)?.origins?.reps).toEqual({
      origin: prescribed,
    });
  });

  it('held numbers in a unit the item no longer has: sent, `bad_value`; a fresh ✓ fills in the item’s (E2)', () => {
    // The prescription moved to kg after the un-tick; the set still holds pounds (L5's fixture).
    const kgBench = { trackingType: 'weight_reps', unit: 'kg' } as const;
    const kgTarget: PrescribedTarget = { reps: 8, quantities: [{ slot, unit: 'kg', value: 12.5 }] };
    const held = { values: { reps: 8, ...lb(25) }, origins: marked };
    expect(fillRowWithOrigins(kgBench, { reps: 8, ...lb(25) }, kgTarget, held)).toBeNull();
    // So the screen sends no held quantity in another unit: the ✓ fills from the prescription.
    expect(fillRowWithOrigins(kgBench, { reps: 8, quantities: [] }, kgTarget, held)).toEqual({
      values: { reps: 8, quantities: [{ slot, unit: 'kg', value: 12.5 }] },
      origins: { reps: marked.reps, quantities: [{ slot, origin: prescribed }] },
    });
  });

  it('an amend: a changed number becomes typed and loses noCopy; the rest keep theirs', () => {
    const logged = { values: { reps: 8, ...lb(30) }, origins: marked };
    expect(
      rowOrigins('weight_reps', { reps: 6, ...lb(30) }, { reps: 6, ...lb(30) }, logged),
    ).toEqual({
      reps: { origin: typed },
      quantities: marked.quantities,
    });
    // An amend back to the same numbers changes nothing.
    expect(rowOrigins('weight_reps', logged.values, logged.values, logged)).toEqual(marked);
    // A held number with no origin keeps none: it still reads `unknown`.
    const bare = rowOrigins('weight_reps', logged.values, logged.values, { values: logged.values });
    expect(bare).toEqual({ quantities: [] });
    expect(originOf(bare, 'reps')).toBe(READ_VALUE_ORIGIN.unknown);
  });
});

/**
 * The copy forward (spec L2 and L4, § Delta 1; chunk 3a's R1): the one rule the fake, the live
 * writer and the screen's placeholder read. Each case has its control beside it.
 */
describe('rowCopy and the copied fill (R1, L2, L4)', () => {
  const { typed, prescribed, copied } = VALUE_ORIGIN;
  const slot = QUANTITY_SLOT.primary;
  const lb = (value: number) => ({ quantities: [{ slot, unit: 'lb' as const, value }] });
  const target: PrescribedTarget = { reps: 8, quantities: [{ slot, unit: 'lb', value: 25 }] };
  const bench = { trackingType: 'weight_reps', unit: 'lb' } as const;
  const loggedRow = (set: number, reps: number) => ({
    set,
    logged: { values: { reps, ...lb(25) } },
  });
  const item = (
    rows: { set: number; logged: { values: { reps?: number } & ReturnType<typeof lb> } | null }[],
    t = target,
  ) => ({
    trackingType: 'weight_reps' as const,
    target: t,
    rows,
  });

  it('copies the nearest logged earlier set’s reps, and names that set', () => {
    const rows = [loggedRow(1, 10), loggedRow(2, 12), { set: 3, logged: null }];
    expect(rowCopy(item(rows), 3)).toEqual({ reps: 12, set: 2 });
    // In any order; a later logged set is never a source.
    expect(rowCopy(item([loggedRow(4, 6), loggedRow(2, 12), loggedRow(1, 10)]), 3)).toEqual({
      reps: 12,
      set: 2,
    });
    // Control: the first set has nothing before it.
    expect(rowCopy(item(rows), 1)).toBeNull();
  });

  it('an un-ticked set is not a source, and the rule never looks further back', () => {
    const rows = [loggedRow(1, 10), { set: 2, logged: null }];
    // Set 2 is not logged, so set 3 copies set 1, the nearest LOGGED one.
    expect(rowCopy(item(rows), 3)).toEqual({ reps: 10, set: 1 });
    // The nearest logged set equals the prescription's 8: set 3 is `prescribed`, and set 1's 12
    // further back is never reached (L2: no looking further back).
    const nearestEqual = item([loggedRow(1, 12), loggedRow(2, 8)]);
    expect(rowCopy(nearestEqual, 3)).toBeNull();
    expect(
      fillRowWithOrigins(bench, lb(25), target, undefined, rowCopy(nearestEqual, 3))?.origins?.reps,
    ).toEqual({ origin: prescribed });
  });

  it('the equal case: a copy equal to the prescribed reps gives way to the base', () => {
    // Target 8; set 1 logged 8: set 2 is `prescribed`, not `copied` (L2's equality rule).
    expect(rowCopy(item([loggedRow(1, 8)]), 2)).toBeNull();
    expect(
      fillRowWithOrigins(bench, lb(25), target, undefined, rowCopy(item([loggedRow(1, 8)]), 2)),
    ).toEqual({
      values: { reps: 8, ...lb(25) },
      origins: { reps: { origin: prescribed }, quantities: [{ slot, origin: typed }] },
    });
    // Control: with no prescribed reps, the same copy differs from the base and is taken.
    expect(rowCopy(item([loggedRow(1, 8)], { reps: null, quantities: [] }), 2)).toEqual({
      reps: 8,
      set: 1,
    });
  });

  it('a type with no reps copies nothing, even from a source row that holds reps', () => {
    // The source row holds reps, so only the type's own fields can refuse the copy.
    const timed = { ...item([loggedRow(1, 10)]), trackingType: 'time_sets' as const };
    expect(rowCopy(timed, 2)).toBeNull();
    // Control: the same rows on a type with reps copy.
    expect(rowCopy(item([loggedRow(1, 10)]), 2)).toEqual({ reps: 10, set: 1 });
  });

  it('an empty reps field is filled from the copy, `copied` with its set; sent reps are never replaced', () => {
    const copy = rowCopy(item([loggedRow(1, 12)]), 2);
    expect(fillRowWithOrigins(bench, lb(25), target, undefined, copy)).toEqual({
      values: { reps: 12, ...lb(25) },
      origins: { reps: { origin: copied, set: 1 }, quantities: [{ slot, origin: typed }] },
    });
    // Control: reps typed (even equal to the copy) are typed, never the copy.
    expect(
      fillRowWithOrigins(bench, { reps: 12, ...lb(25) }, target, undefined, copy)?.origins?.reps,
    ).toEqual({
      origin: typed,
    });
    // Control: no copy, the prescription's.
    expect(fillRowWithOrigins(bench, lb(25), target)?.values.reps).toBe(8);
  });

  it('a copy equal to the prescription’s reps gives way to it, however it was built', () => {
    expect(
      fillRowWithOrigins(bench, lb(25), target, undefined, { reps: 8, set: 1 })?.origins?.reps,
    ).toEqual({
      origin: prescribed,
    });
  });

  it('with no copy and no prescribed reps, an empty reps field is refused', () => {
    const none: PrescribedTarget = { reps: null, quantities: target.quantities };
    expect(fillRowWithOrigins(bench, lb(25), none)).toBeNull();
    expect(
      fillRowWithOrigins(bench, lb(25), none, undefined, { reps: 9, set: 1 })?.values.reps,
    ).toBe(9);
  });

  it('over an un-ticked copied set: reps sent unchanged keep `copied` and the set (RG07); left out, the copy refills', () => {
    const held = {
      values: { reps: 12, ...lb(25) },
      origins: {
        reps: { origin: copied, set: 1 },
        quantities: [{ slot, origin: typed }],
      } satisfies ValueOrigins,
    };
    expect(fillRowWithOrigins(bench, held.values, target, held, null)?.origins).toEqual(
      held.origins,
    );
    // Left out, the field is filled as any empty one is, never from the held row.
    const copy = rowCopy(item([loggedRow(1, 11)]), 2);
    expect(fillRowWithOrigins(bench, lb(25), target, held, copy)?.origins?.reps).toEqual({
      origin: copied,
      set: 1,
    });
    expect(fillRowWithOrigins(bench, lb(25), target, held, copy)?.values.reps).toBe(11);
  });
});
