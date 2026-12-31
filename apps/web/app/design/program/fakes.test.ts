import {
  CHECK_WEIGHTS,
  keptProgramWeight,
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  addDays,
  copyName,
  dayPlanSchema,
  existingItem,
  hiddenAtSchema,
  MAX_DAY_EXTRAS,
  MAX_DAY_SLOTS,
  MAX_HOUSEHOLD_ITEMS,
  MAX_PROGRAM_WORKOUTS,
  newId,
  PROGRAM_REFUSAL,
  programsByStay,
  programViewSchema,
  QUANTITY_SLOT,
  ROW_REFUSAL,
  TRACKING_TYPE,
  TRACKING_TYPES,
  WORKOUT_NAME_MAX,
  type DayPlan,
  type KeptWeight,
  type RowResult,
  type RowWrite,
  type SaveWorkoutResult,
  type WorkoutDraft,
  type Weekday,
  WEEKDAYS,
  type AssignDraft,
  lowerCaseUuidSchema,
  SETUP_PUBLIC_REFUSAL,
  SETUP_REFUSALS,
  type AddExtra,
  type ProgramView,
  VALUE_ORIGIN,
  type ValueOrigins,
  WEIGHT_OUTCOME,
} from '@mat-plan/shared';
import {
  adultProgramWithCopy,
  closedDayLoggedOnly,
  coachLabelProgramEndingToday,
  everyTypeOnce,
  familyProgram,
  familyProgramAfterTakeOff,
  familyProgramArchivedAthlete,
  familyProgramFullWeekday,
  FIXTURE_TODAY,
  fixtureIds,
  futurePreview,
  heavyADraft,
  heavyASupersets,
  newWorkoutEmpty,
  programsList,
  todayStretchingFirst,
  todayThreeProgramsOneEnding,
  todayTwoPrograms,
  unitEditedAfterLogging,
  workoutLeftTheWeek,
  yesterdayEditedAfterLogging,
  starterStandIn,
} from '@mat-plan/shared/program/fixtures';
import {
  CHANGE_DAYS_RESULTS,
  COPY_STARTER_RESULTS,
  EXTRA_RESULTS,
  MOVE_WORKOUT_RESULTS,
  PENDING_DAY_PLAN_FIXTURES,
  PENDING_PROGRAM_VIEW_FIXTURES,
  pendingDaySeed,
  pendingProgramFacts,
  PUT_ON_RESULTS,
  ROW_RESULTS,
  SAVE_WORKOUT_RESULTS,
  SETUP_RESULTS,
} from '@mat-plan/shared/program/fixtures/pending';
import { describe, expect, it } from 'vitest';

import { toCards } from '@/components/program-builder/editor-draft';
import { keptFrom, notesFromAnswer } from '@/components/program-builder/far-weight-note';
import type { MovementOptionDTO } from '@/lib/movements/movement-option';
import { appSources, code, WEB_DIR } from '@/test/source-scan';

import {
  createFakeDayActions,
  createFakeProgramActions,
  createFakeSetupActions,
  type FakeProgramState,
  type FakeSetupState,
} from './fakes';
import { catalogPickerOptions, pickerOptions } from './picker-options';
import { EDITOR_WEIGHTS, LONG_LIST_WEIGHTS } from './preview-seeds';

/**
 * A library row for a test, under another name. 🔴 **Spread from a real one, never written out**:
 * a library row's fields are whatever `catalogOptionOf` gives (its taxonomy among them), and the
 * picker's option type is about to require them (CAT-3 chunk B2-i), so a hand-written literal here
 * would stop compiling the day that type gains a field. Weight × reps, like the row it stands in for.
 */
function libraryRow(over: {
  readonly publicId: string;
  readonly name: string;
  readonly aliases: readonly string[];
}): MovementOptionDTO {
  const template = catalogPickerOptions.find(
    (option) => option.trackingType === TRACKING_TYPE.weight_reps,
  );
  if (!template || template.owner !== 'catalog') {
    throw new Error('the preview lists no library row that logs weight × reps');
  }
  return { ...template, ...over };
}

/**
 * The fakes follow the accepted prototype's rules (FAM-1 plan §8, "Behaviour"). Each rule a fake
 * implements is held here, so a screen built against a fake is built against the rule and not
 * against an accident of the fake.
 */

// ── The day ─────────────────────────────────────────────────────────────────────────────────────

/** A fake over a fixture, and the latest plan it handed back. */
function day(fixture: DayPlan) {
  let latest = fixture;
  const fake = createFakeDayActions(fixture, (plan) => void (latest = plan));
  return { ...fake, plan: () => latest };
}

const itemOf = (plan: DayPlan, name: string) => {
  for (const workout of plan.workouts) {
    const item = workout.items.find((i) => i.name === name);
    if (item) return { workout, item };
  }
  throw new Error(`no item named ${name}`);
};

/** The first row of the named item that is not logged yet, as an empty ✓ on it. */
function tick(plan: DayPlan, name: string, values: RowWrite['values'] = { quantities: [] }) {
  const { workout, item } = itemOf(plan, name);
  const row = item.rows.find((r) => !r.logged);
  if (!row || !workout.workoutPublicId || !item.prescriptionPublicId) {
    throw new Error(`no open, prescribed row on ${name}`);
  }
  return {
    clientId: newId(),
    profilePublicId: plan.profilePublicId,
    day: plan.day,
    workoutPublicId: workout.workoutPublicId,
    prescriptionPublicId: item.prescriptionPublicId,
    set: row.set,
    values,
  } satisfies RowWrite;
}

function succeeded(result: RowResult) {
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return result;
}

const lb = (value: number) => ({ slot: QUANTITY_SLOT.primary, unit: 'lb' as const, value });
/** A weight × reps row whose every number came from the prescription (P80). */
const ALL_PRESCRIBED: ValueOrigins = {
  reps: { origin: VALUE_ORIGIN.prescribed },
  quantities: [{ slot: QUANTITY_SLOT.primary, origin: VALUE_ORIGIN.prescribed }],
};

describe('the fake DayActions: ✓', () => {
  it('an empty ✓ logs the prescription for every tracking type: every-type-once', async () => {
    // The fixture logs each type's first row as prescribed. Clear them, tick each with nothing
    // typed, and the fake must store what the fixture holds.
    const cleared = structuredClone(everyTypeOnce);
    for (const workout of cleared.workouts) {
      workout.progress.done = 0;
      for (const item of workout.items) for (const row of item.rows) row.logged = null;
    }
    const { actions } = day(cleared);
    const items = everyTypeOnce.workouts.flatMap((w) => w.items);
    expect(items.map((i) => i.trackingType)).toEqual([...TRACKING_TYPES]);
    for (const item of items) {
      const result = succeeded(await actions.logRow(tick(cleared, item.name)));
      expect(result.values, item.name).toEqual(item.rows[0]?.logged?.values);
    }
  });

  it('an empty ✓ fills the row, its prescribed text and the workout’s count', async () => {
    // Athlete Two's Heavy A has nothing logged: 4 × 8 @ 25 lb on the bench.
    const { actions, plan } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press');
    const result = succeeded(await actions.logRow(write));

    expect(result.values).toEqual({ reps: 8, quantities: [lb(25)] });
    const { workout, item } = itemOf(plan(), 'DB bench press');
    expect(item.rows.find((r) => r.set === write.set)?.logged).toEqual({
      entryPublicId: result.entryPublicId,
      values: result.values,
      prescribedText: item.prescribedText,
      origins: ALL_PRESCRIBED,
    });
    expect(workout.progress.done).toBe(
      itemOf(heavyASupersets, 'DB bench press').workout.progress.done + 1,
    );
    expect(dayPlanSchema.safeParse(plan()).success).toBe(true);
  });

  it('an empty ✓ copies the reps of the nearest logged earlier set, unless they equal the prescription’s (R1, L2, L4)', async () => {
    // 4 × 8 @ 25 lb, nothing logged. Set 1 typed at 12 reps; set 2's empty ✓ copies them.
    const { actions, plan } = day(heavyASupersets);
    const first = tick(heavyASupersets, 'DB bench press', { reps: 12, quantities: [lb(25)] });
    succeeded(await actions.logRow(first));
    const second = tick(plan(), 'DB bench press');
    expect(second.set).toBe(first.set + 1);
    succeeded(await actions.logRow(second));
    expect(
      itemOf(plan(), 'DB bench press').item.rows.find((r) => r.set === second.set)?.logged,
    ).toMatchObject({
      values: { reps: 12, quantities: [lb(25)] },
      origins: {
        reps: { origin: VALUE_ORIGIN.copied, set: first.set },
        quantities: [{ slot: QUANTITY_SLOT.primary, origin: VALUE_ORIGIN.prescribed }],
      },
    });

    // Control, the equal case: set 1 logged at the prescribed 8, so set 2 is `prescribed`.
    const equal = day(heavyASupersets);
    succeeded(
      await equal.actions.logRow(
        tick(heavyASupersets, 'DB bench press', { reps: 8, quantities: [lb(25)] }),
      ),
    );
    const next = tick(equal.plan(), 'DB bench press');
    succeeded(await equal.actions.logRow(next));
    expect(
      itemOf(equal.plan(), 'DB bench press').item.rows.find((r) => r.set === next.set)?.logged
        ?.origins,
    ).toEqual(ALL_PRESCRIBED);
  });

  it('logs what was typed in place of the prescription', async () => {
    const { actions } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press', { reps: 6, quantities: [lb(30)] });
    expect(succeeded(await actions.logRow(write)).values).toEqual({
      reps: 6,
      quantities: [lb(30)],
    });
  });

  it('a Check logs with nothing measured', async () => {
    const { actions } = day(heavyASupersets);
    const check = heavyASupersets.workouts
      .flatMap((w) => w.items)
      .find((i) => i.trackingType === TRACKING_TYPE.check);
    expect(check, 'the fixture has a Check item').toBeDefined();
    const result = succeeded(await actions.logRow(tick(heavyASupersets, check!.name)));
    expect(result.values).toEqual({ quantities: [] });
  });

  it('a value that is not a number is bad_value, and nothing is logged', async () => {
    const { actions, plan } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press');
    for (const reps of [Number.NaN, '8' as unknown as number, 2.5]) {
      expect(await actions.logRow({ ...write, values: { reps, quantities: [] } })).toEqual({
        ok: false,
        reason: ROW_REFUSAL.bad_value,
      });
    }
    expect(plan()).toBe(heavyASupersets);
  });

  it('a number in another unit than the item logs in is bad_value', async () => {
    const { actions } = day(heavyASupersets);
    const kg = { slot: QUANTITY_SLOT.primary, unit: 'kg' as const, value: 12 };
    const write = tick(heavyASupersets, 'DB bench press', { quantities: [kg] });
    expect(await actions.logRow(write)).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
  });

  it('a retry under the same clientId answers as the first call did and logs once', async () => {
    const { actions, plan } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press');
    const first = await actions.logRow(write);
    expect(await actions.logRow(write)).toEqual(first);
    const { item } = itemOf(plan(), 'DB bench press');
    expect(item.rows.filter((r) => r.logged)).toHaveLength(1);
  });

  it('a second ✓ on a logged row is slot_taken', async () => {
    const { actions } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press');
    await actions.logRow(write);
    expect(await actions.logRow({ ...write, clientId: newId() })).toEqual({
      ok: false,
      reason: ROW_REFUSAL.slot_taken,
    });
  });

  it('a set past the prescribed ones is "+ Add set"', async () => {
    const { actions, plan } = day(heavyASupersets);
    const before = itemOf(heavyASupersets, 'DB bench press');
    const write = { ...tick(heavyASupersets, 'DB bench press'), set: before.item.rows.length + 1 };
    succeeded(await actions.logRow(write));

    const after = itemOf(plan(), 'DB bench press');
    expect(after.item.rows).toHaveLength(before.item.rows.length + 1);
    expect(after.workout.progress).toEqual({
      done: before.workout.progress.done + 1,
      total: before.workout.progress.total + 1,
    });
  });

  it('refuses a row of another athlete, another day or a prescription that is not there', async () => {
    const { actions } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press');
    const refused = async (change: Partial<RowWrite>) => {
      const result = await actions.logRow({ ...write, clientId: newId(), ...change });
      return result.ok ? 'ok' : result.reason;
    };
    expect(await refused({ profilePublicId: fixtureIds.athlete('a1') })).toBe(
      ROW_REFUSAL.not_found,
    );
    expect(await refused({ day: addDays(write.day, -1) })).toBe(ROW_REFUSAL.not_found);
    expect(await refused({ prescriptionPublicId: newId() })).toBe(ROW_REFUSAL.program_changed);
  });

  it('a workout that left the week takes no new row', async () => {
    const off = workoutLeftTheWeek.workouts.find((w) => !w.scheduled);
    const item = off?.items.find((i) => i.prescriptionPublicId);
    expect(off && item, 'the fixture has an off-week workout with a live item').toBeTruthy();
    const { actions } = day(workoutLeftTheWeek);
    const result = await actions.logRow({
      clientId: newId(),
      profilePublicId: workoutLeftTheWeek.profilePublicId,
      day: workoutLeftTheWeek.day,
      workoutPublicId: off!.workoutPublicId!,
      prescriptionPublicId: item!.prescriptionPublicId!,
      set: item!.rows.length + 1,
      values: { quantities: [] },
    });
    expect(result).toEqual({ ok: false, reason: ROW_REFUSAL.not_scheduled });
  });

  it.each([
    ['a closed day', closedDayLoggedOnly],
    ['a future day', futurePreview],
  ])('%s is read-only: no ✓, no un-tick, no Change', async (_name, fixture) => {
    const { actions } = day(fixture);
    const closed = { ok: false, reason: ROW_REFUSAL.closed_day };
    const { profilePublicId, day: on } = fixture;
    const workout = fixture.workouts[0]!;
    const item = workout.items[0]!;
    expect(
      await actions.logRow({
        clientId: newId(),
        profilePublicId,
        day: on,
        workoutPublicId: workout.workoutPublicId!,
        prescriptionPublicId: item.prescriptionPublicId!,
        set: 1,
        values: { quantities: [] },
      }),
    ).toEqual(closed);

    const logged = fixture.workouts
      .flatMap((w) => w.items.flatMap((i) => i.rows))
      .find((r) => r.logged);
    if (!logged?.logged) return; // a future day has no rows at all
    const { entryPublicId, values } = logged.logged;
    expect(await actions.untickRow({ profilePublicId, day: on, entryPublicId })).toEqual(closed);
    expect(await actions.amendRow({ profilePublicId, entryPublicId, values })).toEqual(closed);
  });
});

describe('the fake DayActions: un-tick, re-tick and Change', () => {
  /** Every type's first row is logged as prescribed in this fixture. */
  const loggedBench = () => {
    const { item } = itemOf(everyTypeOnce, 'DB bench press');
    const logged = item.rows[0]?.logged;
    if (!logged) throw new Error('the fixture logs the bench press');
    return logged;
  };
  const { profilePublicId, day: on } = everyTypeOnce;

  it('un-tick leaves no tomb, and answers with a token re-tick takes', async () => {
    const { actions, plan } = day(everyTypeOnce);
    const { entryPublicId, values } = loggedBench();
    const before = itemOf(everyTypeOnce, 'DB bench press').workout.progress.done;

    const unticked = succeeded(
      await actions.untickRow({ profilePublicId, day: on, entryPublicId }),
    );
    expect(unticked.values).toEqual(values);
    expect(hiddenAtSchema.safeParse(unticked.hiddenAt).success).toBe(true);
    let now = itemOf(plan(), 'DB bench press');
    expect(now.item.rows[0]).toMatchObject({ set: 1, logged: null });
    expect(now.workout.progress.done).toBe(before - 1);

    const reticked = await actions.retickRow({
      profilePublicId,
      day: on,
      entryPublicId,
      hiddenAt: unticked.hiddenAt!,
    });
    expect(reticked).toEqual({ ok: true, entryPublicId, values });
    now = itemOf(plan(), 'DB bench press');
    expect(now.item.rows[0]?.logged).toEqual(loggedBench());
    expect(now.workout.progress.done).toBe(before);
    expect(plan()).toEqual(everyTypeOnce);
  });

  it('a replayed un-tick answers with the same token', async () => {
    const { actions } = day(everyTypeOnce);
    const input = { profilePublicId, day: on, entryPublicId: loggedBench().entryPublicId };
    const first = await actions.untickRow(input);
    expect(await actions.untickRow(input)).toEqual(first);
  });

  it('🔴 un-tick and re-tick answer bad_value for input the schema refuses, and change nothing (C31)', async () => {
    const { actions, plan } = day(everyTypeOnce);
    const { entryPublicId, values } = loggedBench();
    const badValue = { ok: false, reason: ROW_REFUSAL.bad_value };
    // The real entry, with a day the schema refuses: `bad_value`, where the fake said `not_found`.
    expect(
      await actions.untickRow({ profilePublicId, day: on.slice(0, -1), entryPublicId }),
    ).toEqual(badValue);
    // An id that is not a UUID is refused the same way.
    expect(
      await actions.untickRow({ profilePublicId, day: on, entryPublicId: 'not-an-id' }),
    ).toEqual(badValue);
    expect(itemOf(plan(), 'DB bench press').item.rows[0]?.logged?.entryPublicId).toBe(
      entryPublicId,
    );

    const unticked = succeeded(
      await actions.untickRow({ profilePublicId, day: on, entryPublicId }),
    );
    const retick = { profilePublicId, day: on, entryPublicId };
    // The right shape, but not a token the app writes: 30 February and month 13 fail the
    // database's cast, and hour 24 and second 60 are a second spelling of the next midnight or minute.
    for (const hiddenAt of [
      '2026-02-30T00:00:00.000000Z',
      '2026-13-01T00:00:00.000000Z',
      '2026-11-17T24:00:00.000000Z',
      '2026-11-17T18:04:60.000000Z',
    ]) {
      expect(await actions.retickRow({ ...retick, hiddenAt }), hiddenAt).toEqual(badValue);
    }
    // Three fractional digits, as a token that went through a `Date`: the same answer.
    expect(await actions.retickRow({ ...retick, hiddenAt: '2026-11-14T15:04:05.123Z' })).toEqual(
      badValue,
    );
    // Nothing came back, and the true token still brings the entry back.
    expect(itemOf(plan(), 'DB bench press').item.rows[0]?.logged).toBeNull();
    expect(await actions.retickRow({ ...retick, hiddenAt: unticked.hiddenAt! })).toEqual({
      ok: true,
      entryPublicId,
      values,
    });
  });

  it('re-tick refuses another token; after a new ✓ the entry is already back, and it answers with it', async () => {
    const { actions } = day(everyTypeOnce);
    const { entryPublicId } = loggedBench();
    const unticked = succeeded(
      await actions.untickRow({ profilePublicId, day: on, entryPublicId }),
    );
    const retick = { profilePublicId, day: on, entryPublicId, hiddenAt: unticked.hiddenAt! };

    expect(await actions.retickRow({ ...retick, hiddenAt: '2026-11-14T00:00:00.000000Z' })).toEqual(
      { ok: false, reason: ROW_REFUSAL.not_found },
    );
    // A new ✓ on the set brings the same entry back (one entry per slot, plan D35), so the
    // re-tick that arrives late has nothing to restore and answers with the entry as it is now.
    const again = succeeded(
      await actions.logRow(
        tick(itemOnly(everyTypeOnce, 'DB bench press'), 'DB bench press', {
          reps: 9,
          quantities: [lb(30)],
        }),
      ),
    );
    expect(again.entryPublicId).toBe(entryPublicId);
    expect(await actions.retickRow(retick)).toEqual(again);
  });

  it('a new ✓ on an un-ticked set brings the same entry back with the new numbers: one entry per slot', async () => {
    const { actions, plan } = day(heavyASupersets);
    const first = tick(heavyASupersets, 'DB bench press', { reps: 8, quantities: [lb(25)] });
    const address = {
      profilePublicId: heavyASupersets.profilePublicId,
      day: heavyASupersets.day,
    };
    const made = succeeded(await actions.logRow(first));
    const before = itemOf(plan(), 'DB bench press');

    // Un-tick and ✓ again, five times over, each with another number and a new attempt.
    let latest = { ...first };
    for (const reps of [9, 10, 11, 12, 13]) {
      succeeded(await actions.untickRow({ ...address, entryPublicId: made.entryPublicId }));
      latest = { ...first, clientId: newId(), values: { reps, quantities: [lb(reps * 5)] } };
      const back = succeeded(await actions.logRow(latest));
      // The same entry every time, never a second one, holding what was just typed.
      expect(back.entryPublicId).toBe(made.entryPublicId);
      expect(back.values).toEqual({ reps, quantities: [lb(reps * 5)] });
    }
    const after = itemOf(plan(), 'DB bench press');
    expect(after.item.rows.map((r) => r.set)).toEqual(before.item.rows.map((r) => r.set));
    expect(after.workout.progress).toEqual(before.workout.progress);
    expect(after.item.rows[0]?.logged).toMatchObject({
      entryPublicId: made.entryPublicId,
      values: { reps: 13, quantities: [lb(65)] },
    });

    // A retry of the ✓ that brought it back answers as that ✓ did.
    expect(await actions.logRow(latest)).toMatchObject({
      ok: true,
      entryPublicId: made.entryPublicId,
      values: { reps: 13 },
    });
    // The ✓ it was FIRST logged under names nothing now: replayed, it is a ✓ on a logged set.
    expect(await actions.logRow(first)).toEqual({ ok: false, reason: ROW_REFUSAL.slot_taken });

    // Un-ticked once more, the entry's current ✓ answers `own_hidden`: a replay never revives.
    succeeded(await actions.untickRow({ ...address, entryPublicId: made.entryPublicId }));
    expect(await actions.logRow(latest)).toEqual({ ok: false, reason: ROW_REFUSAL.own_hidden });
    expect(itemOf(plan(), 'DB bench press').item.rows[0]?.logged).toBeNull();
  });

  it('a revived entry is what a new ✓ would have made: the numbers and the text of the prescription as it is now', async () => {
    // "Yesterday, after the program was edited": the bench press was logged as 4 × 8 @ 25 lb and
    // the prescription now reads 3 × 8 @ 30 lb.
    const { actions, plan } = day(yesterdayEditedAfterLogging);
    const { item } = itemOf(yesterdayEditedAfterLogging, 'DB bench press');
    const old = item.rows.find((r) => r.logged)!;
    expect(old.logged!.prescribedText).not.toBe(item.prescribedText);
    const address = {
      profilePublicId: yesterdayEditedAfterLogging.profilePublicId,
      day: yesterdayEditedAfterLogging.day,
    };
    succeeded(await actions.untickRow({ ...address, entryPublicId: old.logged!.entryPublicId }));

    // An empty ✓: the numbers come from the prescription as it is now, and so does the text.
    const fresh = succeeded(
      await actions.logRow({
        ...tick(itemOnly(yesterdayEditedAfterLogging, 'DB bench press'), 'DB bench press'),
        set: old.set,
      }),
    );
    expect(fresh.entryPublicId).toBe(old.logged!.entryPublicId);
    const row = itemOf(plan(), 'DB bench press').item.rows.find((r) => r.set === old.set)!;
    expect(row.logged).toEqual({
      entryPublicId: old.logged!.entryPublicId,
      values: { reps: item.target.reps, quantities: item.target.quantities },
      prescribedText: item.prescribedText,
      // Nothing sent: the prescription's, not the un-ticked numbers it held (P80).
      origins: ALL_PRESCRIBED,
    });
  });

  it('a ✓ that is refused leaves the un-ticked entry hidden and untouched', async () => {
    const { actions, plan } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press', { reps: 8, quantities: [lb(25)] });
    const address = {
      profilePublicId: heavyASupersets.profilePublicId,
      day: heavyASupersets.day,
    };
    const made = succeeded(await actions.logRow(write));
    const hidden = succeeded(
      await actions.untickRow({ ...address, entryPublicId: made.entryPublicId }),
    );

    // A number the type cannot hold, then a write that fails outright.
    expect(
      await actions.logRow({
        ...write,
        clientId: newId(),
        values: { reps: 8, quantities: [{ slot: QUANTITY_SLOT.primary, unit: 'sec', value: 5 }] },
      }),
    ).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
    expect(
      itemOf(plan(), 'DB bench press').item.rows.find((r) => r.set === write.set)?.logged,
    ).toBeNull();
    // Still restorable under its token, with the numbers it had.
    expect(
      await actions.retickRow({
        ...address,
        entryPublicId: made.entryPublicId,
        hiddenAt: hidden.hiddenAt!,
      }),
    ).toEqual({ ok: true, entryPublicId: made.entryPublicId, values: made.values });
  });

  it('a clientId a revive replaced is forgotten: the known limit, pinned so closing it is deliberate', async () => {
    // The entry stores one `clientId`. After ✓(c1), un-tick, ✓(c2), the entry answers to c2 and
    // nothing remembers c1.
    const { actions, plan } = day(heavyASupersets);
    const c1 = tick(heavyASupersets, 'DB bench press', { reps: 8, quantities: [lb(25)] });
    const address = {
      profilePublicId: heavyASupersets.profilePublicId,
      day: heavyASupersets.day,
    };
    const made = succeeded(await actions.logRow(c1));
    succeeded(await actions.untickRow({ ...address, entryPublicId: made.entryPublicId }));
    const c2 = { ...c1, clientId: newId(), values: { reps: 9, quantities: [lb(30)] } };
    succeeded(await actions.logRow(c2));

    // While the set is logged, c1 replayed is a ✓ on a logged set.
    expect(await actions.logRow(c1)).toEqual({ ok: false, reason: ROW_REFUSAL.slot_taken });

    // Un-ticked again: c2, the entry's current id, never revives...
    succeeded(await actions.untickRow({ ...address, entryPublicId: made.entryPublicId }));
    expect(await actions.logRow(c2)).toEqual({ ok: false, reason: ROW_REFUSAL.own_hidden });
    // ...but c1 cannot be told from a new ✓, and brings the entry back with its old numbers.
    // ⚠️ This is the limit `rowWriteSchema` records (plan D35), not a wanted behaviour: the real
    // writer has nowhere to remember c1 either. If replaced ids are ever kept, this becomes
    // `own_hidden` and this test changes with it.
    expect(await actions.logRow(c1)).toEqual({
      ok: true,
      entryPublicId: made.entryPublicId,
      values: { reps: 8, quantities: [lb(25)] },
    });
    expect(itemOf(plan(), 'DB bench press').item.rows[0]?.logged?.values).toEqual({
      reps: 8,
      quantities: [lb(25)],
    });
  });

  it('two un-ticks in the same instant get different tokens', async () => {
    const { actions } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press');
    const address = {
      profilePublicId: heavyASupersets.profilePublicId,
      day: heavyASupersets.day,
    };
    const made = succeeded(await actions.logRow(write));
    const first = succeeded(
      await actions.untickRow({ ...address, entryPublicId: made.entryPublicId }),
    );
    succeeded(await actions.logRow({ ...write, clientId: newId() }));
    const second = succeeded(
      await actions.untickRow({ ...address, entryPublicId: made.entryPublicId }),
    );
    expect(second.hiddenAt).not.toBe(first.hiddenAt);
    // The first un-tick's token is dead: it must not restore what the second un-tick hid.
    expect(
      await actions.retickRow({
        ...address,
        entryPublicId: made.entryPublicId,
        hiddenAt: first.hiddenAt!,
      }),
    ).toEqual({ ok: false, reason: ROW_REFUSAL.not_found });
    expect(
      (
        await actions.retickRow({
          ...address,
          entryPublicId: made.entryPublicId,
          hiddenAt: second.hiddenAt!,
        })
      ).ok,
    ).toBe(true);
  });

  it('a ✓ brings back only the entry of its own set', async () => {
    const { actions } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press');
    const one = succeeded(await actions.logRow(write));
    succeeded(
      await actions.untickRow({
        profilePublicId: heavyASupersets.profilePublicId,
        day: heavyASupersets.day,
        entryPublicId: one.entryPublicId,
      }),
    );
    // Another set of the same item, and the same set of another item, are other slots.
    const otherSet = succeeded(
      await actions.logRow({ ...write, clientId: newId(), set: write.set + 1 }),
    );
    expect(otherSet.entryPublicId).not.toBe(one.entryPublicId);
    const another = heavyASupersets.workouts
      .flatMap((w) => w.items)
      .find(
        (i) =>
          i.name !== 'DB bench press' && i.prescriptionPublicId && i.rows.some((r) => !r.logged),
      );
    if (!another) throw new Error('the fixture has a second item with an open row');
    const otherItem = succeeded(await actions.logRow(tick(heavyASupersets, another.name)));
    expect(otherItem.entryPublicId).not.toBe(one.entryPublicId);
  });

  it('the values are judged before the set: a bad number on a logged set is bad_value, not slot_taken', async () => {
    // The real writer has no slot pre-check; it learns a set is taken at the insert (contract C10).
    const { actions } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press', { reps: 8, quantities: [lb(25)] });
    succeeded(await actions.logRow(write));
    const onTheSameSet = { ...write, clientId: newId() };
    expect(await actions.logRow(onTheSameSet)).toEqual({
      ok: false,
      reason: ROW_REFUSAL.slot_taken,
    });
    expect(
      await actions.logRow({
        ...onTheSameSet,
        values: { reps: 8, quantities: [{ slot: QUANTITY_SLOT.primary, unit: 'sec', value: 5 }] },
      }),
    ).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
  });

  it('a slot named twice, and a value over the unit’s ceiling, are bad_value on ✓ and on Change', async () => {
    const { actions, plan } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press', { reps: 8, quantities: [lb(25)] });
    const refused = { ok: false, reason: ROW_REFUSAL.bad_value };
    expect(
      await actions.logRow({ ...write, values: { reps: 8, quantities: [lb(25), lb(30)] } }),
    ).toEqual(refused);
    expect(
      await actions.logRow({ ...write, values: { reps: 8, quantities: [lb(99_000)] } }),
    ).toEqual(refused);

    const made = succeeded(await actions.logRow(write));
    const amend = {
      profilePublicId: heavyASupersets.profilePublicId,
      entryPublicId: made.entryPublicId,
    };
    expect(
      await actions.amendRow({ ...amend, values: { reps: 8, quantities: [lb(25), lb(30)] } }),
    ).toEqual(refused);
    expect(
      await actions.amendRow({ ...amend, values: { reps: 8, quantities: [lb(99_000)] } }),
    ).toEqual(refused);
    // Nothing was changed by the refused amends: the row still holds what the ✓ wrote.
    expect(
      itemOf(plan(), 'DB bench press').item.rows.find((r) => r.set === write.set)?.logged,
    ).toMatchObject({
      entryPublicId: made.entryPublicId,
      values: { reps: 8, quantities: [lb(25)] },
    });
    expect(
      await actions.amendRow({ ...amend, values: { reps: 9, quantities: [lb(30)] } }),
    ).toMatchObject({ ok: true, values: { reps: 9, quantities: [lb(30)] } });
  });

  it('the ✓ that made an un-ticked row answers own_hidden while its entry is hidden', async () => {
    const { actions } = day(heavyASupersets);
    const write = tick(heavyASupersets, 'DB bench press');
    const { entryPublicId } = succeeded(await actions.logRow(write));
    await actions.untickRow({
      profilePublicId: heavyASupersets.profilePublicId,
      day: heavyASupersets.day,
      entryPublicId,
    });
    expect(await actions.logRow(write)).toEqual({ ok: false, reason: ROW_REFUSAL.own_hidden });
    // A new ✓ is a new attempt, and it brings that entry back; it does not make a second.
    expect(await actions.logRow({ ...write, clientId: newId() })).toMatchObject({
      ok: true,
      entryPublicId,
    });
  });

  it('a row whose item left the workout can be un-ticked and ticked back', async () => {
    const removed = yesterdayEditedAfterLogging.workouts
      .flatMap((w) => w.items)
      .find((i) => i.prescriptionPublicId === null);
    const logged = removed?.rows[0]?.logged;
    expect(logged, 'the fixture has a logged row whose prescription was removed').toBeTruthy();
    const { actions, plan } = day(yesterdayEditedAfterLogging);
    const ids = {
      profilePublicId: yesterdayEditedAfterLogging.profilePublicId,
      day: yesterdayEditedAfterLogging.day,
      entryPublicId: logged!.entryPublicId,
    };

    // Change is not offered on such a row.
    expect(await actions.amendRow({ ...ids, values: logged!.values })).toEqual({
      ok: false,
      reason: ROW_REFUSAL.program_changed,
    });

    const unticked = succeeded(await actions.untickRow(ids));
    // Its rows are in neither number of "6 of 10": the count is the same with the row un-ticked.
    expect(plan()).not.toEqual(yesterdayEditedAfterLogging);
    expect(plan().workouts.map((w) => w.progress)).toEqual(
      yesterdayEditedAfterLogging.workouts.map((w) => w.progress),
    );
    succeeded(await actions.retickRow({ ...ids, hiddenAt: unticked.hiddenAt! }));
    expect(plan()).toEqual(yesterdayEditedAfterLogging);
    // A replayed re-tick finds the row live and answers as the first did.
    expect((await actions.retickRow({ ...ids, hiddenAt: unticked.hiddenAt! })).ok).toBe(true);
  });

  it('a workout that left the week is read-only: no un-tick, no Change', async () => {
    const off = workoutLeftTheWeek.workouts.find((w) => !w.scheduled);
    const logged = off?.items.flatMap((i) => i.rows).find((r) => r.logged)?.logged;
    expect(logged, 'the off-week workout has a logged row').toBeTruthy();
    const { actions, plan } = day(workoutLeftTheWeek);
    const { profilePublicId, day: on } = workoutLeftTheWeek;
    const refused = { ok: false, reason: ROW_REFUSAL.not_scheduled };
    const { entryPublicId, values } = logged!;
    expect(await actions.untickRow({ profilePublicId, day: on, entryPublicId })).toEqual(refused);
    expect(await actions.amendRow({ profilePublicId, entryPublicId, values })).toEqual(refused);
    expect(plan()).toBe(workoutLeftTheWeek);
  });

  it('Change replaces a logged row’s numbers', async () => {
    const { actions, plan } = day(everyTypeOnce);
    const { entryPublicId } = loggedBench();
    const values = { reps: 5, quantities: [lb(35)] };
    expect(await actions.amendRow({ profilePublicId, entryPublicId, values })).toEqual({
      ok: true,
      entryPublicId,
      values,
    });
    expect(itemOf(plan(), 'DB bench press').item.rows[0]?.logged?.values).toEqual(values);
  });

  it('🔴 Change is judged in the unit the row was LOGGED in, not the item’s unit now (C28)', async () => {
    // The prescription's unit was edited from lb to kg after the bench press was logged in lb.
    const edited = structuredClone(everyTypeOnce);
    const bench = itemOf(edited, 'DB bench press').item;
    expect(bench.unit).toBe('lb');
    bench.unit = 'kg';
    const { actions, plan } = day(edited);
    const { entryPublicId } = loggedBench();
    const kg = (value: number) => ({ ...lb(value), unit: 'kg' as const });

    // A kg number would be stored on a row still labelled lb: refused, and nothing changes.
    expect(
      await actions.amendRow({
        profilePublicId,
        entryPublicId,
        values: { reps: 5, quantities: [kg(16)] },
      }),
    ).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
    expect(plan()).toBe(edited);

    // The same row is still changed in lb.
    const values = { reps: 5, quantities: [lb(35)] };
    expect(await actions.amendRow({ profilePublicId, entryPublicId, values })).toEqual({
      ok: true,
      entryPublicId,
      values,
    });
    expect(itemOf(plan(), 'DB bench press').item.rows[0]?.logged?.values).toEqual(values);
  });

  it('a new ✓ on that item is still in the item’s unit now, beside a row logged in lb', async () => {
    // C28 is about a logged row only: a new ✓ follows the prescription as it reads today, and
    // the lb row beside it is left as it is.
    const edited = structuredClone(everyTypeOnce);
    const { item, workout } = itemOf(edited, 'DB bench press');
    item.unit = 'kg';
    item.target = { reps: null, quantities: [] };
    const open = item.rows.find((row) => !row.logged);
    if (!open) throw new Error('the bench press has a set still to log');
    const { actions, plan } = day(edited);
    const write = (unit: 'lb' | 'kg') =>
      actions.logRow({
        profilePublicId,
        day: on,
        clientId: newId(),
        workoutPublicId: workout.workoutPublicId!,
        prescriptionPublicId: item.prescriptionPublicId!,
        set: open.set,
        values: { reps: 5, quantities: [{ ...lb(20), unit }] },
      });
    expect(await write('lb')).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
    expect((await write('kg')).ok).toBe(true);
    const rows = itemOf(plan(), 'DB bench press').item.rows;
    expect(rows[0]?.logged).toEqual(loggedBench());
    expect(rows.find((row) => row.set === open.set)?.logged?.values.quantities[0]?.unit).toBe('kg');
  });

  it('🔴 holds both rules on the fixture of that state: unit-edited-after-logging (C28)', async () => {
    // The fixture needs no hand edit: its bench reads kg and its two logged sets are in lb.
    const before = unitEditedAfterLogging;
    const bench = itemOf(before, 'DB bench press').item;
    const logged = bench.rows[0]?.logged;
    if (!logged) throw new Error('the fixture logs the bench press');
    expect([bench.unit, logged.values.quantities[0]?.unit]).toEqual(['kg', 'lb']);
    const { actions, plan } = day(before);
    const kg = (value: number) => ({ ...lb(value), unit: 'kg' as const });
    const amend = (values: RowWrite['values']) =>
      actions.amendRow({
        profilePublicId: before.profilePublicId,
        entryPublicId: logged.entryPublicId,
        values,
      });

    // A Change on a row logged in lb: a kg number is refused, an lb number is stored.
    expect(await amend({ reps: 8, quantities: [kg(14)] })).toEqual({
      ok: false,
      reason: ROW_REFUSAL.bad_value,
    });
    expect(plan()).toBe(before);
    const values = { reps: 8, quantities: [lb(30)] };
    expect(await amend(values)).toEqual({
      ok: true,
      entryPublicId: logged.entryPublicId,
      values,
    });

    // An empty ✓ on a set not logged yet takes the prescription as it reads now: 12.5 kg.
    const ticked = succeeded(await actions.logRow(tick(before, 'DB bench press')));
    expect(ticked.values).toEqual({ reps: 8, quantities: [kg(12.5)] });
    const rows = itemOf(plan(), 'DB bench press').item.rows;
    expect(rows.map((row) => row.logged?.values.quantities[0]?.unit ?? null)).toEqual([
      'lb',
      'lb',
      'kg',
      null,
    ]);
    expect(dayPlanSchema.parse(plan())).toEqual(plan());
  });

  it('Change keeps the old number when the new one is blank or not a number', async () => {
    const { actions, plan } = day(everyTypeOnce);
    const { entryPublicId } = loggedBench();
    const refused = { ok: false, reason: ROW_REFUSAL.bad_value };
    // Blank: no reps, or no load. Unlike a ✓, there is no prescription to fall back on.
    expect(
      await actions.amendRow({ profilePublicId, entryPublicId, values: { quantities: [lb(35)] } }),
    ).toEqual(refused);
    expect(
      await actions.amendRow({
        profilePublicId,
        entryPublicId,
        values: { reps: 5, quantities: [] },
      }),
    ).toEqual(refused);
    expect(
      await actions.amendRow({
        profilePublicId,
        entryPublicId,
        values: { reps: Number.NaN, quantities: [lb(35)] },
      }),
    ).toEqual(refused);
    expect(plan()).toBe(everyTypeOnce);
  });
});

/** The same plan with one item's first row cleared, to build a ✓ for a row the fake has un-ticked. */
function itemOnly(plan: DayPlan, name: string): DayPlan {
  const copy = structuredClone(plan);
  const row = itemOf(copy, name).item.rows[0];
  if (row) row.logged = null;
  return copy;
}

describe('the fake DayActions: the switch and the program order', () => {
  it('failNext makes the next call fail once with retry, and changes nothing', async () => {
    const { actions, failNext, plan } = day(todayTwoPrograms);
    const open = todayTwoPrograms.workouts
      .flatMap((w) => w.items)
      .find((i) => i.prescriptionPublicId && i.rows.some((r) => !r.logged));
    expect(open, 'today has a row still to log').toBeDefined();
    const write = tick(todayTwoPrograms, open!.name);

    failNext();
    expect(await actions.logRow(write)).toEqual({ ok: false, reason: ROW_REFUSAL.retry });
    expect(plan()).toBe(todayTwoPrograms);
    // The retry reuses the clientId (plan D24) and goes through.
    expect((await actions.logRow(write)).ok).toBe(true);
  });

  it('reordering the programs gives the day the prototype shows: today-stretching-first', async () => {
    const { actions, plan } = day(todayTwoPrograms);
    const result = await actions.reorderPrograms({
      profilePublicId: todayTwoPrograms.profilePublicId,
      programPublicIds: todayTwoPrograms.currentPrograms.map((p) => p.programPublicId).reverse(),
    });
    expect(result).toEqual({ ok: true });
    expect(plan()).toEqual(todayStretchingFirst);
  });

  it('🔴 keeps a program ending today last, whatever order is asked for (C37)', async () => {
    const before = coachLabelProgramEndingToday;
    const ids = before.currentPrograms.map((p) => p.programPublicId);
    expect(before.currentPrograms.map((p) => p.endsToday)).toEqual([undefined, true]);
    const { actions, plan } = day(before);
    // Camp week, which ends today, is asked for first.
    const result = await actions.reorderPrograms({
      profilePublicId: before.profilePublicId,
      programPublicIds: [...ids].reverse(),
    });
    expect(result).toEqual({ ok: true });
    expect(plan().currentPrograms).toEqual(before.currentPrograms);
    expect(plan().programs).toEqual(before.programs);
    expect(plan().workouts.map((w) => w.name)).toEqual(['Barbell day', 'Camp lifts']);
  });

  it('🔴 moves the two programs that stay, and leaves the one ending today below them (C37)', async () => {
    const before = todayThreeProgramsOneEnding;
    const { staying, ending } = programsByStay(before.currentPrograms);
    expect([staying.length, ending.length]).toEqual([2, 1]);
    const ids = (list: typeof staying) => list.map((p) => p.programPublicId);
    const { actions, plan } = day(before);
    // Asked for: the program ending today first, then the two that stay, swapped.
    const result = await actions.reorderPrograms({
      profilePublicId: before.profilePublicId,
      programPublicIds: [...ids(ending), ...ids(staying).reverse()],
    });
    expect(result).toEqual({ ok: true });
    // The two that stay swapped; the one ending today is where it was, still flagged.
    expect(plan().currentPrograms).toEqual([...[...staying].reverse(), ...ending]);
    expect(programsByStay(plan().currentPrograms).ending).toEqual(ending);
    expect(plan().programs.map((p) => [p.name, p.order])).toEqual([
      ['Stretching', 0],
      ['Family program', 1],
      ['Tournament prep', 2],
    ]);
    expect(plan().workouts.map((w) => w.name)).toEqual([
      'Evening stretch',
      'Morning habits',
      'Heavy B',
      'Conditioning',
      'Prep drills',
    ]);
    expect(dayPlanSchema.parse(plan())).toEqual(plan());

    // Asked for with the ending one in the middle: the same answer, since it cannot move.
    const [first, second] = ids(staying);
    const again = await actions.reorderPrograms({
      profilePublicId: before.profilePublicId,
      programPublicIds: [first!, ...ids(ending), second!],
    });
    expect(again).toEqual({ ok: true });
    expect(plan().currentPrograms).toEqual(before.currentPrograms);
    expect(plan().workouts).toEqual(before.workouts);
  });

  it('refuses an order that is not the athlete’s full list', async () => {
    const { actions } = day(todayTwoPrograms);
    const { profilePublicId } = todayTwoPrograms;
    const [first] = todayTwoPrograms.currentPrograms.map((p) => p.programPublicId);
    const invalid = { ok: false, reason: PROGRAM_REFUSAL.invalid };
    expect(await actions.reorderPrograms({ profilePublicId, programPublicIds: [first!] })).toEqual(
      invalid,
    );
    expect(
      await actions.reorderPrograms({ profilePublicId, programPublicIds: [first!, newId()] }),
    ).toEqual(invalid);
    expect(
      await actions.reorderPrograms({ profilePublicId, programPublicIds: [first!, first!] }),
    ).toEqual(invalid);
  });
});

// ── The program builder ─────────────────────────────────────────────────────────────────────────

/**
 * A Put on draft on every weekday, as the dialog sends one until chunk 2w (`assignDraftSchema`). The
 * fake takes any valid set; the tests here are not about the days.
 */
const onEveryDay = (draft: Omit<AssignDraft, 'weekdays'>): AssignDraft => ({
  ...draft,
  weekdays: [...WEEKDAYS],
});

function builder(seed: Partial<FakeProgramState> = {}) {
  const start: FakeProgramState = {
    programs: [...programsList],
    program: familyProgram,
    items: [...pickerOptions],
    ...seed,
  };
  let latest = start;
  const fake = createFakeProgramActions(start, (state) => void (latest = state));
  return { ...fake, state: () => latest, view: () => latest.program! };
}

const refusal = (reason: keyof typeof PROGRAM_REFUSAL) => ({ ok: false, reason });
const [heavyA, conditioning] = [
  familyProgram.workouts.find((w) => w.name === 'Heavy A')!,
  familyProgram.workouts.find((w) => w.name === 'Conditioning')!,
];

describe('the fake ProgramActions: programs', () => {
  it('a program is created by naming it, once per clientId', async () => {
    const { actions, state } = builder();
    const input = { clientId: newId(), name: 'Off season' };
    const created = await actions.createProgram(input);
    expect(created.ok).toBe(true);
    expect(await actions.createProgram(input)).toEqual(created);
    expect(state().programs.map((p) => p.name)).toEqual([
      ...programsList.map((p) => p.name),
      'Off season',
    ]);
  });

  it('refuses an empty name and a name another program has', async () => {
    const { actions } = builder();
    expect(await actions.createProgram({ clientId: newId(), name: '  ' })).toEqual(
      refusal('invalid'),
    );
    expect(await actions.createProgram({ clientId: newId(), name: familyProgram.name })).toEqual(
      refusal('name_taken'),
    );
  });

  it('a rename shows on the list, the page and the Put-on dialog, and not on a frozen "from"', async () => {
    const { actions, state, view } = builder();
    const { programPublicId } = familyProgram;
    await actions.copyWorkout({
      clientId: newId(),
      workoutPublicId: heavyA.workoutPublicId,
      toProgramPublicId: programPublicId,
      weekdays: [],
      label: null,
    });
    expect(await actions.renameProgram({ programPublicId, name: 'Winter block' })).toEqual({
      ok: true,
    });
    // Where the copy came from is the program's name on the day of the copy.
    expect(view().workouts.map((w) => w.copiedFrom?.programName ?? null)).toContain(
      familyProgram.name,
    );
    expect(view().candidates.map((c) => c.keeps)).toEqual(
      familyProgram.candidates.map((c) =>
        c.keeps.map((kept) => (kept === familyProgram.name ? 'Winter block' : kept)),
      ),
    );
    expect(view().name).toBe('Winter block');
    expect(state().programs.find((p) => p.programPublicId === programPublicId)?.name).toBe(
      'Winter block',
    );
    expect(view().candidates.flatMap((c) => c.keeps)).not.toContain(familyProgram.name);
    expect(programViewSchema.safeParse(view()).success).toBe(true);

    const other = programsList.find((p) => p.programPublicId !== programPublicId)!;
    expect(await actions.renameProgram({ programPublicId, name: other.name })).toEqual(
      refusal('name_taken'),
    );
    expect(await actions.renameProgram({ programPublicId: newId(), name: 'Nobody’s' })).toEqual(
      refusal('not_found'),
    );
  });
});

describe('the fake ProgramActions: workouts and the week', () => {
  it('saves a new workout once, however often the save is replayed', async () => {
    const { actions, view } = builder();
    const draft = { ...newWorkoutEmpty, name: 'Mobility' };
    const saved = await actions.saveWorkout(draft);
    expect(saved.ok).toBe(true);
    expect(await actions.saveWorkout(draft)).toEqual(saved);
    expect(view().workouts.filter((w) => w.name === 'Mobility')).toEqual([
      {
        workoutPublicId: saved.ok && saved.workoutPublicId,
        name: 'Mobility',
        itemCount: 0,
        usedOn: [],
        copiedFrom: null,
      },
    ]);
  });

  it('saves an edit in place', async () => {
    const { actions, view } = builder();
    const draft = { ...heavyADraft, name: 'Heavy day', items: heavyADraft.items.slice(0, 2) };
    expect(await actions.saveWorkout(draft)).toEqual({
      ok: true,
      workoutPublicId: heavyADraft.workoutPublicId,
    });
    expect(view().workouts).toHaveLength(familyProgram.workouts.length);
    expect(view().workouts.find((w) => w.workoutPublicId === heavyA.workoutPublicId)).toMatchObject(
      { name: 'Heavy day', itemCount: 2, usedOn: heavyA.usedOn },
    );
  });

  it('refuses a workout with no name, a name the program already has, and one it does not hold', async () => {
    const { actions } = builder();
    expect(await actions.saveWorkout(newWorkoutEmpty)).toEqual(refusal('invalid'));
    expect(await actions.saveWorkout({ ...newWorkoutEmpty, name: heavyA.name })).toEqual(
      refusal('name_taken'),
    );
    expect(await actions.saveWorkout({ ...heavyADraft, workoutPublicId: newId() })).toEqual(
      refusal('not_found'),
    );
    expect(await actions.saveWorkout({ ...heavyADraft, programPublicId: newId() })).toEqual(
      refusal('not_found'),
    );
  });

  it('refuses a save that breaks the sets rule, and changes nothing', async () => {
    // `saveWorkoutSchema`'s rule: a set count exactly when the item's type is logged set by set.
    const { actions, view } = builder();
    const [first, ...rest] = heavyADraft.items;
    expect(first.sets).not.toBeNull();
    expect(
      await actions.saveWorkout({ ...heavyADraft, items: [{ ...first, sets: null }, ...rest] }),
    ).toEqual(refusal('invalid'));
    const check = { ...first, trackingType: TRACKING_TYPE.check, sets: 3 };
    expect(await actions.saveWorkout({ ...heavyADraft, items: [check, ...rest] })).toEqual(
      refusal('invalid'),
    );
    const duration = { ...first, trackingType: TRACKING_TYPE.duration, sets: 3 };
    expect(await actions.saveWorkout({ ...heavyADraft, items: [duration, ...rest] })).toEqual(
      refusal('invalid'),
    );
    expect(view()).toEqual(familyProgram);
    // The same cards with the rule kept still save.
    const fixed = { ...check, sets: null };
    expect((await actions.saveWorkout({ ...heavyADraft, items: [fixed, ...rest] })).ok).toBe(true);
  });

  describe('🔴 a far weight is asked about before anything is saved (chunk 9 plan R19)', () => {
    /** Heavy A with these primary weights, by item name. */
    const heavyAWith = (weights: Record<string, number>, unit: 'lb' | 'kg' = 'lb') => ({
      ...heavyADraft,
      items: heavyADraft.items.map((item) =>
        item.itemName in weights
          ? {
              ...item,
              quantities: [{ slot: 'primary' as const, unit, value: weights[item.itemName]! }],
            }
          : item,
      ),
    });
    const far = heavyAWith({ 'DB bench press': 200, 'Goblet squat': 80 });
    /**
     * What a person who keeps every weight asked about sends back: the editor's own notes and Keep
     * (`notesFromAnswer`, `keptFrom`), so the fake's rule is run over what the screen sends.
     */
    const keepAll = (result: SaveWorkoutResult, sent: WorkoutDraft = far): KeptWeight[] => {
      if (result.ok || result.reason !== CHECK_WEIGHTS) throw new Error('the save did not ask');
      return notesFromAnswer(result.weights, sent, toCards(sent)).map(keptFrom);
    };

    it('answers the weights and saves nothing, then saves once they are kept', async () => {
      const { actions, state } = builder({ weights: EDITOR_WEIGHTS });
      const before = state();
      const asked = await actions.saveWorkout({ ...far, keptWeights: [] });
      expect(asked).toEqual(SAVE_WORKOUT_RESULTS.checkWeights);
      expect(state()).toBe(before);

      const keptWeights = keepAll(asked);
      // One of the two kept: only the other is asked about again.
      expect(await actions.saveWorkout({ ...far, keptWeights: keptWeights.slice(0, 1) })).toEqual({
        ...SAVE_WORKOUT_RESULTS.checkWeights,
        weights: SAVE_WORKOUT_RESULTS.checkWeights.weights.slice(1),
      });
      expect(await actions.saveWorkout({ ...far, keptWeights })).toEqual(
        SAVE_WORKOUT_RESULTS.saved,
      );
      // The kept weights are stored now, so saving them again changes none and asks nothing.
      expect(await actions.saveWorkout({ ...far, keptWeights: [] })).toEqual(
        SAVE_WORKOUT_RESULTS.saved,
      );
    });

    it('a new workout’s first save asks, asks again when sent again, and saves once kept', async () => {
      const { actions } = builder({ weights: EDITOR_WEIGHTS });
      const fresh = {
        ...far,
        workoutPublicId: null,
        workoutClientId: newId(),
        name: 'Heavy C',
        items: far.items.map((item) => ({ ...item, prescriptionClientId: newId() })),
      };
      const asked = await actions.saveWorkout({ ...fresh, keptWeights: [] });
      expect(asked).toMatchObject({ ok: false, reason: CHECK_WEIGHTS });
      // Nothing was stored or minted by asking: the same save asks the same.
      expect(await actions.saveWorkout({ ...fresh, keptWeights: [] })).toEqual(asked);

      const saved = await actions.saveWorkout({ ...fresh, keptWeights: keepAll(asked, fresh) });
      expect(saved.ok).toBe(true);
      // The replay changes no weight, so it answers the same workout and asks nothing.
      expect(await actions.saveWorkout({ ...fresh, keptWeights: [] })).toEqual(saved);
    });

    it('a save without the list is not checked, and neither is a fake with no weights', async () => {
      const seeded = builder({ weights: EDITOR_WEIGHTS });
      expect(await seeded.actions.saveWorkout(far)).toEqual(SAVE_WORKOUT_RESULTS.saved);
      const bare = builder();
      expect(await bare.actions.saveWorkout({ ...far, keptWeights: [] })).toEqual(
        SAVE_WORKOUT_RESULTS.saved,
      );
    });

    it('a save that changes no weight never asks, however far a stored one is', async () => {
      const weights = { ...EDITOR_WEIGHTS, stored: [far] };
      const { actions } = builder({ weights });
      const renamed = { ...far, description: 'Heavier now', keptWeights: [] };
      expect((await actions.saveWorkout(renamed)).ok).toBe(true);
      // The same number in another unit is a changed weight.
      const inKg = heavyAWith({ 'DB bench press': 200 }, 'kg');
      expect(await actions.saveWorkout({ ...inKg, keptWeights: [] })).toMatchObject({
        reason: CHECK_WEIGHTS,
      });
    });

    it('a copy is stored with its weights: its first save asks only about what changed', async () => {
      const { actions, state } = builder({ weights: EDITOR_WEIGHTS });
      const copied = await actions.copyWorkout({
        clientId: newId(),
        workoutPublicId: heavyA.workoutPublicId,
        toProgramPublicId: familyProgram.programPublicId,
        weekdays: [],
        label: null,
      });
      if (!copied.ok) throw new Error('the copy was refused');
      // What the editor loads for the copy: the writer's rows, as this fake stores them.
      const loaded = state().weights!.stored.find(
        (w) => w.workoutPublicId === copied.workoutPublicId,
      );
      expect(loaded).toMatchObject({
        name: copyName(heavyA.name),
        description: heavyADraft.description,
      });
      expect(loaded!.items.map(({ prescriptionClientId: _, ...item }) => item)).toEqual(
        heavyADraft.items.map(({ prescriptionClientId: _, ...item }) => item),
      );
      expect((await actions.saveWorkout({ ...loaded!, keptWeights: [] })).ok).toBe(true);
      const [first, ...rest] = loaded!.items;
      const heavier = {
        ...first!,
        quantities: [{ slot: 'primary' as const, unit: 'lb' as const, value: 200 }],
      };
      const asked = await actions.saveWorkout({
        ...loaded!,
        items: [heavier, ...rest],
        keptWeights: [],
      });
      if (asked.ok || asked.reason !== CHECK_WEIGHTS) throw new Error('the save did not ask');
      expect(new Set(asked.weights.map((w) => w.prescriptionClientId))).toEqual(
        new Set([heavier.prescriptionClientId]),
      );
    });

    it('a copy into another program is stored under that program, with the source’s name', async () => {
      const { actions, state } = builder({ weights: EDITOR_WEIGHTS });
      const clientId = newId();
      const toProgramPublicId = familyProgram.otherPrograms[0]!.programPublicId;
      const copied = await actions.copyWorkout({
        clientId,
        workoutPublicId: heavyA.workoutPublicId,
        toProgramPublicId,
        weekdays: [],
        label: null,
      });
      if (!copied.ok) throw new Error('the copy was refused');
      const stored = state().weights!.stored.find(
        (w) => w.workoutPublicId === copied.workoutPublicId,
      );
      expect(stored).toMatchObject({
        programPublicId: toProgramPublicId,
        workoutClientId: clientId,
        name: heavyA.name,
      });
    });

    it('is the last refusal: a taken name is said first', async () => {
      const { actions } = builder({ weights: EDITOR_WEIGHTS });
      expect(
        await actions.saveWorkout({ ...far, name: conditioning.name, keptWeights: [] }),
      ).toEqual(SAVE_WORKOUT_RESULTS.refused);
    });

    it('compares nobody whose last day has passed, and someone whose last day is today', async () => {
      const onUntil = (lastDay: string) => {
        const program = structuredClone(familyProgram);
        for (const athlete of program.athletes) athlete.lastDay = lastDay;
        return builder({ program, weights: EDITOR_WEIGHTS });
      };
      const draft = { ...far, keptWeights: [] };
      const yesterday = addDays(familyProgram.today, -1);
      expect((await onUntil(yesterday).actions.saveWorkout(draft)).ok).toBe(true);
      expect(await onUntil(familyProgram.today).actions.saveWorkout(draft)).toEqual(
        SAVE_WORKOUT_RESULTS.checkWeights,
      );
    });
  });

  it('saves a week, and each workout says which days use it, Monday first', async () => {
    const { actions, view } = builder();
    const days = structuredClone(familyProgram.week);
    days[0] = [{ workoutPublicId: heavyA.workoutPublicId, label: 'Evening' }];
    expect(
      await actions.saveWeek({ programPublicId: familyProgram.programPublicId, days }),
    ).toEqual({ ok: true });
    expect(view().week[0]).toEqual(days[0]);
    expect(
      view().workouts.find((w) => w.workoutPublicId === heavyA.workoutPublicId)?.usedOn,
    ).toEqual([...heavyA.usedOn, 0]);
    expect(programViewSchema.safeParse(view()).success).toBe(true);
  });

  it('a workout runs at most once a day: once_per_day', async () => {
    const { actions, view } = builder();
    const days = structuredClone(familyProgram.week);
    const slot = { workoutPublicId: heavyA.workoutPublicId, label: null };
    days[0] = [slot, { ...slot, label: 'Evening' }];
    expect(
      await actions.saveWeek({ programPublicId: familyProgram.programPublicId, days }),
    ).toEqual(refusal('once_per_day'));
    expect(view()).toBe(familyProgram);
  });

  describe('🔴 the caps: limit_reached, and nothing written (C35)', () => {
    /** The Family program with `count` workouts: its own, then made-up ones. */
    const programOf = (count: number) => {
      const program = structuredClone(familyProgram);
      while (program.workouts.length < count) {
        program.workouts.push({
          workoutPublicId: newId(),
          name: `Workout ${program.workouts.length}`,
          itemCount: 1,
          usedOn: [],
          copiedFrom: null,
        });
      }
      return program;
    };
    const copyOf = (name: string) => ({
      clientId: newId(),
      workoutPublicId: heavyA.workoutPublicId,
      toProgramPublicId: familyProgram.programPublicId,
      weekdays: [] as Weekday[],
      label: null,
      name,
    });

    it('a full program takes no new workout and no copy, whatever its name; one short of full takes one', async () => {
      const full = builder({ program: programOf(MAX_PROGRAM_WORKOUTS) });
      const before = full.view();
      expect(await full.actions.saveWorkout({ ...newWorkoutEmpty, name: 'One more' })).toEqual(
        refusal('limit_reached'),
      );
      // The cap is judged before the name: a taken name in a full program is still the cap.
      expect(await full.actions.saveWorkout({ ...newWorkoutEmpty, name: heavyA.name })).toEqual(
        refusal('limit_reached'),
      );
      expect(await full.actions.copyWorkout(copyOf('A copy'))).toEqual(refusal('limit_reached'));
      expect(await full.actions.copyWorkout(copyOf(heavyA.name))).toEqual(refusal('limit_reached'));
      expect(full.view()).toBe(before);

      const room = builder({ program: programOf(MAX_PROGRAM_WORKOUTS - 1) });
      const saved = await room.actions.saveWorkout({ ...newWorkoutEmpty, name: 'The last one' });
      expect(saved.ok).toBe(true);
      expect(room.view().workouts).toHaveLength(MAX_PROGRAM_WORKOUTS);
      // A replay of that save is not a new workout: it answers as the first call did.
      expect(await room.actions.saveWorkout({ ...newWorkoutEmpty, name: 'The last one' })).toEqual(
        saved,
      );
    });

    it('a copy is capped as a new workout is: one short takes it, a replay of it still answers', async () => {
      const { actions, view } = builder({ program: programOf(MAX_PROGRAM_WORKOUTS - 1) });
      const copy = copyOf('The last copy');
      const copied = await actions.copyWorkout(copy);
      expect(copied.ok).toBe(true);
      expect(view().workouts).toHaveLength(MAX_PROGRAM_WORKOUTS);
      // The program is full now. The same client id is not a new workout; another one is.
      expect(await actions.copyWorkout(copy)).toEqual(copied);
      expect(await actions.copyWorkout(copyOf('One too many'))).toEqual(refusal('limit_reached'));
      expect(view().workouts).toHaveLength(MAX_PROGRAM_WORKOUTS);
    });

    it('🔴 a copy onto a full weekday is refused whole, before its name; a day with room takes it', async () => {
      const { actions, view } = builder({ program: familyProgramFullWeekday });
      const before = view();
      expect(before.week[1]).toHaveLength(MAX_DAY_SLOTS);
      const onto = (weekdays: Weekday[], name: string) => ({ ...copyOf(name), weekdays });
      // Monday is full: the whole copy is refused, the Tuesday with room along with it.
      expect(await actions.copyWorkout(onto([1], 'Onto Monday'))).toEqual(refusal('limit_reached'));
      expect(await actions.copyWorkout(onto([2, 1], 'Onto both'))).toEqual(
        refusal('limit_reached'),
      );
      // Judged before the name: a taken name onto a full day is still the cap.
      expect(await actions.copyWorkout(onto([1], heavyA.name))).toEqual(refusal('limit_reached'));
      expect(view()).toBe(before);
      // A day with room takes it, and so does a copy that goes on no day.
      expect((await actions.copyWorkout(onto([2], 'Onto Tuesday'))).ok).toBe(true);
      expect((await actions.copyWorkout(onto([], 'On no day'))).ok).toBe(true);
      expect(view().week[1]).toHaveLength(MAX_DAY_SLOTS);
    });

    it('a weekday one short of full takes exactly one more copy', async () => {
      const program = structuredClone(familyProgramFullWeekday);
      program.week[1] = program.week[1].slice(0, MAX_DAY_SLOTS - 1);
      const { actions, view } = builder({ program });
      const onto = (name: string) => ({ ...copyOf(name), weekdays: [1] as Weekday[] });
      expect((await actions.copyWorkout(onto('The last on Monday'))).ok).toBe(true);
      expect(view().week[1]).toHaveLength(MAX_DAY_SLOTS);
      expect(await actions.copyWorkout(onto('One too many'))).toEqual(refusal('limit_reached'));
      expect(view().week[1]).toHaveLength(MAX_DAY_SLOTS);
    });

    it('the cap is the program’s the copy lands in: a full program can still be copied FROM', async () => {
      const { actions, view, state } = builder({ program: programOf(MAX_PROGRAM_WORKOUTS) });
      const other = state().programs.find((p) => p.programPublicId !== view().programPublicId)!;
      // ⚠️ The fake holds only the program on screen, so it cannot count the other one's workouts:
      // it never refuses this. The real writer counts the program the copy lands in.
      expect(
        (
          await actions.copyWorkout({
            ...copyOf('Into another'),
            toProgramPublicId: other.programPublicId,
          })
        ).ok,
      ).toBe(true);
      expect(view().workouts).toHaveLength(MAX_PROGRAM_WORKOUTS);
    });

    it('a full program still takes an edit of a workout it has', async () => {
      const { actions, view } = builder({ program: programOf(MAX_PROGRAM_WORKOUTS) });
      expect((await actions.saveWorkout({ ...heavyADraft, name: 'Heavy A, renamed' })).ok).toBe(
        true,
      );
      expect(view().workouts).toHaveLength(MAX_PROGRAM_WORKOUTS);
    });

    it('a household with every item it may make gets no new one, and still selects one it has', async () => {
      const own: MovementOptionDTO[] = Array.from({ length: MAX_HOUSEHOLD_ITEMS }, (_, i) => ({
        publicId: newId(),
        name: `Own item ${i}`,
        trackingType: TRACKING_TYPE.check,
        owner: 'household',
        unitDefault: null,
        isBodyweight: false,
      }));
      // The library's rows do not count: they are there as well, and the cap is the household's.
      const { actions, state } = builder({ items: [...catalogPickerOptions, ...own] });
      const before = state();
      expect(
        await actions.newItem({ name: 'One more item', trackingType: TRACKING_TYPE.check }),
      ).toEqual(refusal('limit_reached'));
      expect(state()).toBe(before);
      expect(
        await actions.newItem({ name: 'own item 7', trackingType: TRACKING_TYPE.check }),
      ).toMatchObject({ ok: true, existed: true, name: 'Own item 7' });

      const room = builder({ items: [...catalogPickerOptions, ...own.slice(1)] });
      expect(
        await room.actions.newItem({ name: 'One more item', trackingType: TRACKING_TYPE.check }),
      ).toMatchObject({ ok: true, existed: false });
    });

    it('a weekday holds MAX_DAY_SLOTS workouts and no more; a repeat is still once_per_day', async () => {
      const program = programOf(MAX_DAY_SLOTS + 1);
      const slots = program.workouts.map((w) => ({
        workoutPublicId: w.workoutPublicId,
        label: null,
      }));
      const week = (monday: typeof slots) => ({
        programPublicId: program.programPublicId,
        days: { ...structuredClone(program.week), 1: monday },
      });
      const { actions, view } = builder({ program });
      const before = view();
      expect(await actions.saveWeek(week(slots))).toEqual(refusal('limit_reached'));
      // Past the cap AND a repeat: the repeat is what is said, as for any other fault.
      expect(await actions.saveWeek(week([...slots, slots[0]!]))).toEqual(refusal('once_per_day'));
      expect(view()).toBe(before);
      expect((await actions.saveWeek(week(slots.slice(0, MAX_DAY_SLOTS)))).ok).toBe(true);
      expect(view().week[1]).toHaveLength(MAX_DAY_SLOTS);
    });
  });

  it('refuses a week that names a workout the program does not have', async () => {
    const { actions } = builder();
    const days = structuredClone(familyProgram.week);
    days[0] = [{ workoutPublicId: newId(), label: null }];
    expect(
      await actions.saveWeek({ programPublicId: familyProgram.programPublicId, days }),
    ).toEqual(refusal('not_found'));
  });

  it('a copy inside one program is renamed within the limit and says where it came from', async () => {
    const { actions, view } = builder();
    const long = 'A workout name of thirty chars';
    expect(long).toHaveLength(WORKOUT_NAME_MAX);
    await actions.saveWorkout({ ...heavyADraft, name: long });
    const copy = {
      clientId: newId(),
      workoutPublicId: heavyA.workoutPublicId,
      toProgramPublicId: familyProgram.programPublicId,
      weekdays: [0 as const, 3 as const],
      label: 'Evening',
    };
    const copied = await actions.copyWorkout(copy);
    expect(copied.ok).toBe(true);
    // A replay adds nothing.
    expect(await actions.copyWorkout(copy)).toEqual(copied);

    const made = view().workouts.filter((w) => w.copiedFrom);
    expect(made).toEqual([
      {
        workoutPublicId: copied.ok && copied.workoutPublicId,
        name: 'A workout name of thirt (copy)',
        itemCount: heavyA.itemCount,
        usedOn: [3, 0],
        copiedFrom: { programName: familyProgram.name, on: FIXTURE_TODAY },
      },
    ]);
    expect(made[0]?.name).toHaveLength(WORKOUT_NAME_MAX);
    expect(view().week[3].at(-1)).toEqual({
      workoutPublicId: made[0]?.workoutPublicId,
      label: 'Evening',
    });
    expect(programViewSchema.safeParse(view()).success).toBe(true);
  });

  it('a copy into another program answers with its id and leaves this page alone', async () => {
    const { actions, view } = builder();
    const [other] = familyProgram.otherPrograms;
    const copied = await actions.copyWorkout({
      clientId: newId(),
      workoutPublicId: conditioning.workoutPublicId,
      toProgramPublicId: other!.programPublicId,
      weekdays: [1],
      label: null,
    });
    expect(copied.ok).toBe(true);
    expect(view()).toEqual(familyProgram);
    expect(
      await actions.copyWorkout({
        clientId: newId(),
        workoutPublicId: conditioning.workoutPublicId,
        toProgramPublicId: newId(),
        weekdays: [],
        label: null,
      }),
    ).toEqual(refusal('not_found'));
  });

  it('a copy that would clash in another program is refused; with a name of its own it goes through', async () => {
    const { actions, view } = builder();
    const [other] = familyProgram.otherPrograms;
    const copy = (name?: string) => ({
      clientId: newId(),
      workoutPublicId: conditioning.workoutPublicId,
      toProgramPublicId: other!.programPublicId,
      weekdays: [],
      label: null,
      ...(name === undefined ? {} : { name }),
    });
    // The first copy lands under the workout's own name. A second would be a second workout of
    // that name in the other program: never (maintainer, 2026-11-16).
    expect((await actions.copyWorkout(copy())).ok).toBe(true);
    expect(await actions.copyWorkout(copy())).toEqual(refusal('name_taken'));
    // The dialog then asks for a name, and the copy goes through under it...
    const named = `${conditioning.name} (copy)`;
    expect((await actions.copyWorkout(copy(named))).ok).toBe(true);
    // ...once: that name is taken there now too, by its fold.
    expect(await actions.copyWorkout(copy(named.toUpperCase()))).toEqual(refusal('name_taken'));
    // Another program's names do not clash with this one's, and this page is untouched.
    const [, another] = familyProgram.otherPrograms;
    expect(another, 'the fixture has a second other program').toBeDefined();
    expect(
      (await actions.copyWorkout({ ...copy(), toProgramPublicId: another!.programPublicId })).ok,
    ).toBe(true);
    expect(view()).toEqual(familyProgram);
  });

  it('a refused copy is not remembered: the retry under the same attempt can still succeed', async () => {
    const { actions } = builder();
    const [other] = familyProgram.otherPrograms;
    const base = {
      workoutPublicId: conditioning.workoutPublicId,
      toProgramPublicId: other!.programPublicId,
      weekdays: [],
      label: null,
    };
    expect((await actions.copyWorkout({ ...base, clientId: newId() })).ok).toBe(true);
    const attempt = newId();
    expect(await actions.copyWorkout({ ...base, clientId: attempt })).toEqual(
      refusal('name_taken'),
    );
    // The same attempt, now with a name: it is a new request as far as the name goes.
    const renamed = await actions.copyWorkout({ ...base, clientId: attempt, name: 'Finisher' });
    expect(renamed.ok).toBe(true);
    // And replayed, it answers the same id.
    expect(await actions.copyWorkout({ ...base, clientId: attempt, name: 'Finisher' })).toEqual(
      renamed,
    );
  });
});

describe('the fake ProgramActions: items and athletes', () => {
  it('a new item joins the picker; an existing name selects that item, with its own type', async () => {
    const { actions, state } = builder();
    // Typed with spaces round it: the answer and the stored item hold the name without them.
    const made = await actions.newItem({
      name: '  Bear crawl ',
      trackingType: TRACKING_TYPE.distance,
    });
    expect(made).toMatchObject({
      ok: true,
      name: 'Bear crawl',
      trackingType: TRACKING_TYPE.distance,
      existed: false,
      // CAT-3 PR 2 (Q6): a new item is the household's own, with no unit and not bodyweight.
      owner: 'household',
      unitDefault: null,
      isBodyweight: false,
    });
    expect(state().items.at(-1)).toMatchObject({ name: 'Bear crawl', owner: 'household' });

    const pushUps = pickerOptions.find((o) => o.name === 'Push-ups')!;
    // The picker's "same movement" rule, not a name's fold: "push ups" is Push-ups.
    expect(
      await actions.newItem({ name: ' push ups ', trackingType: TRACKING_TYPE.check }),
    ).toEqual({
      ok: true,
      itemPublicId: pushUps.publicId,
      // The item's own name, not what was typed: the card shows "Push-ups".
      name: 'Push-ups',
      trackingType: pushUps.trackingType,
      existed: true,
      // CAT-3 PR 2 (Q6): the selected item's own owner, unit and bodyweight flag.
      owner: pushUps.owner,
      unitDefault: pushUps.unitDefault,
      isBodyweight: pushUps.isBodyweight,
    });
    expect(state().items).toHaveLength(pickerOptions.length + 1);
  });

  it('a typed alias selects the item it is another name for, and adds nothing', async () => {
    // No listed row answers to "RDL", so this seeds one library row that does, as the real picker
    // data will.
    const rdl = libraryRow({
      publicId: '019826b4-0000-7000-8000-0000000000d1',
      name: 'Romanian Deadlift',
      aliases: ['RDL'],
    });
    const { actions, state } = builder({ items: [...pickerOptions, rdl] });
    for (const typed of ['RDL', ' rdl ', 'romanian deadlifts']) {
      expect(
        await actions.newItem({ name: typed, trackingType: TRACKING_TYPE.check }),
        typed,
      ).toEqual({
        ok: true,
        itemPublicId: rdl.publicId,
        name: 'Romanian Deadlift',
        trackingType: TRACKING_TYPE.weight_reps,
        existed: true,
        owner: rdl.owner,
        unitDefault: rdl.unitDefault,
        isBodyweight: rdl.isBodyweight,
      });
    }
    expect(state().items).toHaveLength(pickerOptions.length + 1);
    // A name that only CONTAINS the alias is a new item: the alias rule is exact.
    expect(
      await actions.newItem({ name: 'RDL pause', trackingType: TRACKING_TYPE.weight_reps }),
    ).toMatchObject({ ok: true, name: 'RDL pause', existed: false });
  });

  it('a household item named after an alias is what that name means, as in the picker', async () => {
    // The picker lists a movement's own name before another movement's alias (CAT-3 spec P2,
    // contract change C30), so its guard offers the household's "RDL" for "rdl"; the answer must
    // be the same item, whichever order the list is in. (Until C30 both gave the catalog's.)
    const catalog = libraryRow({
      publicId: '019826b4-0000-7000-8000-0000000000d1',
      name: 'Romanian Deadlift',
      aliases: ['RDL'],
    });
    const stray: MovementOptionDTO = {
      publicId: '019826b4-0000-7000-8000-0000000000d2',
      name: 'RDL',
      trackingType: TRACKING_TYPE.check,
      owner: 'household',
      unitDefault: null,
      isBodyweight: false,
    };
    for (const items of [
      [stray, catalog],
      [catalog, stray],
    ]) {
      const { actions } = builder({ items });
      expect(
        await actions.newItem({ name: 'rdl', trackingType: TRACKING_TYPE.check }),
      ).toMatchObject({ itemPublicId: stray.publicId, name: 'RDL', existed: true });
      // The catalog's item is still itself by its own name.
      expect(
        await actions.newItem({ name: 'romanian deadlift', trackingType: TRACKING_TYPE.check }),
      ).toMatchObject({ itemPublicId: catalog.publicId, name: 'Romanian Deadlift', existed: true });
    }
  });

  it('an option list without the catalog flag is a type error, not a silent tie-break by name', () => {
    // Pinned here because this is the caller that holds `MovementOptionDTO`s. (When it was written
    // `pnpm typecheck` did not read the shared package's tests at all; #457 fixed that.)
    // @ts-expect-error — `MovementOptionDTO` has `owner`, not `isCatalog`; the caller maps it
    expect(existingItem([...pickerOptions], 'Push-ups')?.name).toBe('Push-ups');
  });

  it('a name with nothing to match on is refused, so it cannot be added twice', async () => {
    const { actions, state } = builder();
    for (const name of ['S', "S's", 's s']) {
      expect(await actions.newItem({ name, trackingType: TRACKING_TYPE.check }), name).toEqual(
        refusal('invalid'),
      );
    }
    expect(state().items).toHaveLength(pickerOptions.length);
  });

  it('take off ends a program after today: family-program-after-take-off', async () => {
    const { actions, view } = builder();
    const result = await actions.takeOff({
      programPublicId: familyProgram.programPublicId,
      profilePublicId: fixtureIds.athlete('a2'),
    });
    // They started before today, so they stay on through today; the answer says so.
    expect(result).toEqual({ ok: true, lastDay: FIXTURE_TODAY });
    expect(view()).toEqual(familyProgramAfterTakeOff);
  });

  it('Put on undoes a Take off whose last day is today: one stretch, no gap', async () => {
    const { actions, view } = builder();
    const { programPublicId } = familyProgram;
    const profilePublicId = fixtureIds.athlete('a2');
    const before = familyProgram.athletes.find((a) => a.profilePublicId === profilePublicId)!;
    expect(before.lastDay).toBeNull();

    expect(await actions.takeOff({ programPublicId, profilePublicId })).toEqual({
      ok: true,
      lastDay: FIXTURE_TODAY,
    });
    expect(view()).toEqual(familyProgramAfterTakeOff);

    // They are still `on` in the dialog's list, with a last day on the page: that is how the
    // dialog knows to offer them. Putting them on, from either day, clears the last day and
    // changes nothing else: the same `since`, the same place.
    for (const from of [FIXTURE_TODAY, addDays(FIXTURE_TODAY, 1)]) {
      await actions.takeOff({ programPublicId, profilePublicId });
      expect(view().candidates.find((c) => c.profilePublicId === profilePublicId)?.on).toBe(true);
      expect(
        await actions.putOn(
          onEveryDay({ programPublicId, profilePublicIds: [profilePublicId], from }),
        ),
      ).toEqual({ ok: true });
      expect(view()).toEqual(familyProgram);
    }
  });

  it('the fake takes Put on with any valid weekdays: all seven is the action’s rule, not the fake’s (P27)', async () => {
    // The control for `putOnAction`'s guard: the schema is the final contract, so lane P can build
    // Put on with days against this fake. It does not keep the days yet (PR 8's fake does).
    const { actions } = builder();
    const { programPublicId } = familyProgram;
    const off = familyProgram.candidates.find((c) => !c.on)!;
    const draft = { programPublicId, profilePublicIds: [off.profilePublicId], from: FIXTURE_TODAY };
    expect(await actions.putOn({ ...draft, weekdays: [1, 2, 3, 4, 5, 6] })).toEqual({ ok: true });
    expect(await actions.putOn({ ...draft, weekdays: [] })).toEqual(refusal('invalid'));
  });

  describe('🔴 Put on asks about the program’s weights before anyone starts (chunk 9 plan R20)', () => {
    const adult = familyProgram.candidates.find((c) => !c.on)!;
    const on = familyProgram.candidates.find((c) => c.on)!;
    const start = (profilePublicIds = [adult.profilePublicId], programPublicId?: string) =>
      onEveryDay({
        programPublicId: programPublicId ?? familyProgram.programPublicId,
        profilePublicIds,
        from: FIXTURE_TODAY,
      });

    it('answers the weights and puts nobody on, then puts them on once the weights are kept', async () => {
      const { actions, state, view } = builder({ weights: EDITOR_WEIGHTS });
      const before = state();
      const asked = await actions.putOn({ ...start(), keptWeights: [] });
      expect(asked).toEqual(PUT_ON_RESULTS.checkWeights);
      expect(state()).toBe(before);

      const keptWeights = PUT_ON_RESULTS.checkWeights.weights.map(keptProgramWeight);
      // The one they have nothing to compare with must be kept too.
      expect(await actions.putOn({ ...start(), keptWeights: keptWeights.slice(0, 1) })).toEqual(
        asked,
      );
      // A card's id is unique in its workout only: kept in another workout, it keeps nothing here.
      const elsewhere = keptWeights.map((kept) => ({
        ...kept,
        workoutPublicId: conditioning.workoutPublicId,
      }));
      expect(await actions.putOn({ ...start(), keptWeights: elsewhere })).toEqual(asked);

      expect(await actions.putOn({ ...start(), keptWeights })).toEqual(PUT_ON_RESULTS.done);
      expect(view().athletes.map((a) => a.profilePublicId)).toContain(adult.profilePublicId);
    });

    it('never asks about someone already on it, or kept on from their last day', async () => {
      const kept = { ...start([on.profilePublicId]), keptWeights: [] };
      // Heavier than they ever lifted, so only the rule keeps this quiet.
      const stored = structuredClone(EDITOR_WEIGHTS.stored);
      stored[0]!.items[0]!.quantities[0]!.value = 200;
      const weights = { ...EDITOR_WEIGHTS, stored };
      expect(await builder({ weights }).actions.putOn(kept)).toEqual({ ok: true });
      const ending = structuredClone(familyProgram);
      const athlete = ending.athletes.find((a) => a.profilePublicId === on.profilePublicId)!;
      athlete.lastDay = ending.today;
      const back = builder({ program: ending, weights });
      expect(await back.actions.putOn(kept)).toEqual({ ok: true });
      expect(
        back.view().athletes.find((a) => a.profilePublicId === on.profilePublicId)!.lastDay,
      ).toBeNull();
    });

    it('🔴 the long list asks about sixteen weights for two athletes, then starts them', async () => {
      const program = structuredClone(starterStandIn);
      const { actions, view } = builder({ program, weights: LONG_LIST_WEIGHTS });
      const two = program.candidates.slice(0, 2).map((c) => c.profilePublicId);
      const start = onEveryDay({
        programPublicId: program.programPublicId,
        profilePublicIds: two,
        from: FIXTURE_TODAY,
      });
      const asked = await actions.putOn({ ...start, keptWeights: [] });
      if (asked.ok || asked.reason !== CHECK_WEIGHTS) throw new Error('it did not ask');
      expect(asked.weights).toHaveLength(16);
      // Every workout is on the list, and every weight names both athletes.
      expect(new Set(asked.weights.map((w) => w.workoutPublicId)).size).toBe(4);
      expect(asked.weights.every((w) => w.athletes.length === 2)).toBe(true);
      expect(new Set(asked.weights.flatMap((w) => w.athletes.map((a) => a.outcome)))).toEqual(
        new Set([WEIGHT_OUTCOME.far, WEIGHT_OUTCOME.no_history]),
      );
      const keptWeights = asked.weights.map(keptProgramWeight);
      expect(await actions.putOn({ ...start, keptWeights })).toEqual({ ok: true });
      expect(view().athletes.map((a) => a.profilePublicId)).toEqual(two);
    });

    it('a workout copied into the program has its weights asked about too, as its own cards', async () => {
      const { actions } = builder({ weights: EDITOR_WEIGHTS });
      const copied = await actions.copyWorkout({
        clientId: newId(),
        workoutPublicId: heavyA.workoutPublicId,
        toProgramPublicId: familyProgram.programPublicId,
        weekdays: [],
        label: null,
      });
      if (!copied.ok) throw new Error('the copy was refused');
      const asked = await actions.putOn({ ...start(), keptWeights: [] });
      if (asked.ok || asked.reason !== CHECK_WEIGHTS) throw new Error('it did not ask');
      const of = (workoutPublicId: string) =>
        asked.weights.filter((w) => w.workoutPublicId === workoutPublicId);
      const original = PUT_ON_RESULTS.checkWeights.weights;
      expect(of(heavyA.workoutPublicId)).toEqual(original);
      // The same items and weights, under the copy's name and new card ids, as the writer copies them.
      const copy = of(copied.workoutPublicId);
      expect(
        copy.map(({ itemName, value, unit, athletes }) => ({ itemName, value, unit, athletes })),
      ).toEqual(
        original.map(({ itemName, value, unit, athletes }) => ({
          itemName,
          value,
          unit,
          athletes,
        })),
      );
      expect(new Set(copy.map((w) => w.workoutName))).toEqual(new Set([copyName(heavyA.name)]));
      const cards = new Set(original.map((w) => w.prescriptionClientId));
      expect(copy.some((w) => cards.has(w.prescriptionClientId))).toBe(false);
      // Keeping Heavy A's weights keeps nothing in the copy.
      const keptWeights = original.map(keptProgramWeight);
      expect(await actions.putOn({ ...start(), keptWeights })).toEqual(asked);
      expect(
        await actions.putOn({ ...start(), keptWeights: asked.weights.map(keptProgramWeight) }),
      ).toEqual(PUT_ON_RESULTS.done);
    });

    it('a Put on without the list is not checked', async () => {
      const { actions } = builder({ weights: EDITOR_WEIGHTS });
      expect(await actions.putOn(start())).toEqual({ ok: true });
    });

    it('is the last refusal: a day that has passed and an athlete who cannot be put on come first', async () => {
      const { actions } = builder({ weights: EDITOR_WEIGHTS });
      const late = { ...start(), from: addDays(FIXTURE_TODAY, 2), keptWeights: [] };
      expect(await actions.putOn(late)).toEqual(refusal('invalid'));
      const nobody = fixtureIds.athlete('a9');
      expect(
        await actions.putOn({ ...start([adult.profilePublicId, nobody]), keptWeights: [] }),
      ).toEqual(PUT_ON_RESULTS.refused);
    });
  });

  it('a Put on from today is undone by Take off the same day: the start is removed', async () => {
    const { actions, state, view } = builder();
    const { programPublicId } = familyProgram;
    const off = familyProgram.candidates.find((c) => !c.on)!;
    expect(
      await actions.putOn(
        onEveryDay({
          programPublicId,
          profilePublicIds: [off.profilePublicId],
          from: FIXTURE_TODAY,
        }),
      ),
    ).toEqual({ ok: true });
    expect(view().athletes.find((a) => a.profilePublicId === off.profilePublicId)).toMatchObject({
      since: FIXTURE_TODAY,
      lastDay: null,
    });

    // Nothing is logged under a start in this fake, so today's start is removed, not ended:
    // `lastDay: null`, and the page and the list are as they were before the Put on.
    expect(
      await actions.takeOff({ programPublicId, profilePublicId: off.profilePublicId }),
    ).toEqual({ ok: true, lastDay: null });
    expect(view()).toEqual(familyProgram);
    expect(
      state().programs.find((p) => p.programPublicId === programPublicId)?.athletes,
    ).not.toContain(off.name);
  });

  it('🔴 a repeat of a Take off that removed the start answers the same, and never-on is not_found', async () => {
    const { actions, view } = builder();
    const { programPublicId } = familyProgram;
    const off = familyProgram.candidates.find((c) => !c.on)!;
    const takeOff = () =>
      actions.takeOff({ programPublicId, profilePublicId: off.profilePublicId });
    // Never on it: there is nothing to take off.
    expect(await takeOff()).toEqual(refusal('not_found'));

    for (const from of [FIXTURE_TODAY, addDays(FIXTURE_TODAY, 1)]) {
      await actions.putOn(
        onEveryDay({ programPublicId, profilePublicIds: [off.profilePublicId], from }),
      );
      expect(await takeOff()).toEqual({ ok: true, lastDay: null });
      const after = view();
      // The double tap, and a third: the start is gone, and the answer is the first one's.
      expect(await takeOff()).toEqual({ ok: true, lastDay: null });
      expect(await takeOff()).toEqual({ ok: true, lastDay: null });
      expect(view()).toBe(after);
      expect(view()).toEqual(familyProgram);
    }
  });

  it('🔴 put on refuses an archived athlete, whoever else is named: not_found, nobody put on (C36)', async () => {
    // Athlete Two is archived and still on the Family program; they are no candidate, so the fake
    // answers as lane P's writer does for any athlete it cannot put on: the whole draft, refused.
    const { actions, view } = builder({ program: familyProgramArchivedAthlete });
    const before = view();
    const archived = fixtureIds.athlete('a2');
    expect(before.candidates.map((c) => c.profilePublicId)).not.toContain(archived);
    const other = before.candidates.find((c) => !c.on)!;
    const from = addDays(FIXTURE_TODAY, 1);
    const { programPublicId } = before;
    expect(
      await actions.putOn(onEveryDay({ programPublicId, profilePublicIds: [archived], from })),
    ).toEqual(refusal('not_found'));
    expect(
      await actions.putOn(
        onEveryDay({
          programPublicId,
          profilePublicIds: [other.profilePublicId, archived],
          from,
        }),
      ),
    ).toEqual(refusal('not_found'));
    expect(view()).toBe(before);
    // Take off answers the same for them: they are not on the page, though their assignment exists.
    expect(await actions.takeOff({ programPublicId, profilePublicId: archived })).toEqual(
      refusal('not_found'),
    );
    expect(view()).toBe(before);
    // Without the archived athlete the same draft is taken.
    expect(
      (
        await actions.putOn(
          onEveryDay({ programPublicId, profilePublicIds: [other.profilePublicId], from }),
        )
      ).ok,
    ).toBe(true);
  });

  it('put on starts today or tomorrow, skips whoever is on it, and needs someone picked', async () => {
    const { actions, state, view } = builder();
    const { programPublicId } = familyProgram;
    const off = familyProgram.candidates.find((c) => !c.on)!;
    const on = familyProgram.candidates.find((c) => c.on)!;
    const tomorrow = addDays(FIXTURE_TODAY, 1);

    expect(
      await actions.putOn(onEveryDay({ programPublicId, profilePublicIds: [], from: tomorrow })),
    ).toEqual(refusal('invalid'));
    expect(
      await actions.putOn(
        onEveryDay({
          programPublicId,
          profilePublicIds: [off.profilePublicId],
          from: addDays(FIXTURE_TODAY, 2),
        }),
      ),
    ).toEqual(refusal('invalid'));
    expect(
      await actions.putOn(
        onEveryDay({ programPublicId, profilePublicIds: [newId()], from: tomorrow }),
      ),
    ).toEqual(refusal('not_found'));

    expect(
      await actions.putOn(
        onEveryDay({
          programPublicId,
          profilePublicIds: [off.profilePublicId, on.profilePublicId],
          from: tomorrow,
        }),
      ),
    ).toEqual({ ok: true });
    expect(view().athletes).toEqual([
      ...familyProgram.athletes,
      {
        profilePublicId: off.profilePublicId,
        name: off.name,
        since: tomorrow,
        lastDay: null,
        alsoOn: off.keeps,
      },
    ]);
    // The Family program is first in the household's order, so it leads what they keep.
    expect(view().candidates.find((c) => c.profilePublicId === off.profilePublicId)).toEqual({
      ...off,
      on: true,
      keeps: [familyProgram.name, ...off.keeps],
    });
    expect(state().programs.find((p) => p.programPublicId === programPublicId)?.athletes).toContain(
      off.name,
    );

    // Taken off before they start, they simply leave, on the page and on the list.
    expect(
      await actions.takeOff({ programPublicId, profilePublicId: off.profilePublicId }),
    ).toEqual({ ok: true, lastDay: null });
    expect(view()).toEqual(familyProgram);
    expect(state().programs).toEqual(programsList);
  });

  it('failNext makes the next call fail once with retry', async () => {
    const { actions, failNext, state } = builder();
    const input = { clientId: newId(), name: 'Off season' };
    failNext();
    expect(await actions.createProgram(input)).toEqual(refusal('retry'));
    expect(state().programs).toHaveLength(programsList.length);
    expect((await actions.createProgram(input)).ok).toBe(true);
  });
});

describe('the fakes: rules found in review', () => {
  describe('an id is one id in either case (C25)', () => {
    // The fixtures' ids are all digits, so the ids here are the ones a client mints. Postgres reads
    // the two spellings as one uuid; the schemas hand the fakes one spelling, so they do too.
    // Each replay is sent both ways round, and every action gets a client id of its own: a fake
    // that read the raw id would pass one order by luck.
    const lettered = (n: number) =>
      `0193a2b4-7c5d-7e8f-9a0b-1c2d3e4f5a${String(n).padStart(2, '0')}`;
    const ORDERS: Array<[string, (id: string) => string, (id: string) => string]> = [
      ['lower case, then upper', (id) => id, (id) => id.toUpperCase()],
      ['upper case, then lower', (id) => id.toUpperCase(), (id) => id],
    ];

    it('the two spellings differ', () => {
      expect(lettered(1).toUpperCase()).not.toBe(lettered(1));
      expect(lettered(1)).not.toBe(lettered(2));
    });

    it.each(ORDERS)(
      'createProgram replays under the other spelling: %s',
      async (_, first, then) => {
        const { actions, state } = builder();
        const clientId = lettered(1);
        const created = await actions.createProgram({
          clientId: first(clientId),
          name: 'Off season',
        });
        expect(created.ok).toBe(true);
        // The second call is the first one again, not a second program of that name (`name_taken`).
        expect(
          await actions.createProgram({ clientId: then(clientId), name: 'Off season' }),
        ).toEqual(created);
        expect(state().programs.filter((p) => p.name === 'Off season')).toHaveLength(1);
      },
    );

    it.each(ORDERS)('saveWorkout replays a new workout: %s', async (_, first, then) => {
      const { actions, view } = builder();
      const workoutClientId = lettered(2);
      const draft = { ...newWorkoutEmpty, name: 'Mobility' };
      const saved = await actions.saveWorkout({
        ...draft,
        workoutClientId: first(workoutClientId),
      });
      expect(saved.ok).toBe(true);
      // A replay, not a second workout of that name (`name_taken`).
      expect(
        await actions.saveWorkout({ ...draft, workoutClientId: then(workoutClientId) }),
      ).toEqual(saved);
      expect(view().workouts.filter((w) => w.name === 'Mobility')).toHaveLength(1);
    });

    it.each(ORDERS)('copyWorkout replays a copy: %s', async (_, first, then) => {
      const { actions, view } = builder();
      const clientId = lettered(3);
      const copy = {
        workoutPublicId: heavyA.workoutPublicId,
        toProgramPublicId: familyProgram.programPublicId,
        weekdays: [],
        label: null,
      };
      const copied = await actions.copyWorkout({ ...copy, clientId: first(clientId) });
      expect(copied.ok).toBe(true);
      // A replay, not a second copy under the default name (`name_taken`).
      expect(await actions.copyWorkout({ ...copy, clientId: then(clientId) })).toEqual(copied);
      expect(view().workouts).toHaveLength(familyProgram.workouts.length + 1);
    });

    it.each(ORDERS)('logRow replays a ✓: %s', async (_, first, then) => {
      const { actions, plan } = day(heavyASupersets);
      const write = tick(heavyASupersets, 'DB bench press');
      const clientId = lettered(4);
      const logged = succeeded(await actions.logRow({ ...write, clientId: first(clientId) }));
      // The first answer again, not a second ✓ on a set that is taken (`slot_taken`).
      expect(await actions.logRow({ ...write, clientId: then(clientId) })).toEqual(logged);
      expect(itemOf(plan(), 'DB bench press').item.rows.filter((r) => r.logged)).toHaveLength(1);
    });

    it('saveWorkout refuses two cards under one id spelled two ways', async () => {
      const { actions } = builder();
      const [first, second] = heavyADraft.items;
      if (!first || !second) throw new Error('heavy-a-draft needs two cards');
      const cards = (a: string, b: string) => ({
        ...heavyADraft,
        items: [
          { ...first, prescriptionClientId: a },
          { ...second, prescriptionClientId: b },
        ],
      });
      expect(await actions.saveWorkout(cards(lettered(5), lettered(5).toUpperCase()))).toEqual(
        refusal('invalid'),
      );
      expect((await actions.saveWorkout(cards(lettered(5), lettered(6).toUpperCase()))).ok).toBe(
        true,
      );
    });

    it('saveWeek answers once_per_day for one workout spelled two ways, and saves an upper-case week', async () => {
      // The fake's view holds the fixture's ids, which are all digits; give them letters first.
      const spell = <T>(value: T, letters: string): T =>
        JSON.parse(
          JSON.stringify(value).replaceAll(
            '"00000000-0000-7000-8000-',
            `"${letters}-0000-7000-8000-`,
          ),
        ) as T;
      const page = spell(familyProgram, 'abcdef00');
      expect(page.programPublicId).not.toBe(page.programPublicId.toUpperCase());
      const { actions, view } = builder({
        programs: spell([...programsList], 'abcdef00'),
        program: page,
      });
      const workoutPublicId = page.workouts[0]?.workoutPublicId;
      if (!workoutPublicId) throw new Error('the family program has no workout');

      const twice = structuredClone(page.week);
      twice[0] = [
        { workoutPublicId, label: null },
        { workoutPublicId: workoutPublicId.toUpperCase(), label: 'Evening' },
      ];
      expect(
        await actions.saveWeek({ programPublicId: page.programPublicId, days: twice }),
      ).toEqual(refusal('once_per_day'));

      // A week whose every id is upper case names the page's own workouts: it saves.
      const shouted = spell(familyProgram.week, 'ABCDEF00');
      expect(shouted).not.toEqual(page.week);
      expect(
        await actions.saveWeek({
          programPublicId: page.programPublicId.toUpperCase(),
          days: shouted,
        }),
      ).toEqual({ ok: true });
      expect(view().week).toEqual(page.week);
    });
  });

  it('a name is taken whatever its case or spacing: "heavy a" beside "Heavy A"', async () => {
    const { actions } = builder();
    const { programPublicId } = familyProgram;
    // A workout, in its program.
    expect(await actions.saveWorkout({ ...newWorkoutEmpty, name: 'heavy a' })).toEqual(
      refusal('name_taken'),
    );
    expect(await actions.saveWorkout({ ...newWorkoutEmpty, name: 'Héavy  A' })).toEqual(
      refusal('name_taken'),
    );
    // Saving Heavy A under its own name, re-cased, is not a clash with itself.
    expect((await actions.saveWorkout({ ...heavyADraft, name: 'HEAVY A' })).ok).toBe(true);
    // A program, in the household: created and renamed.
    expect(
      await actions.createProgram({ clientId: newId(), name: familyProgram.name.toUpperCase() }),
    ).toEqual(refusal('name_taken'));
    const other = programsList.find((p) => p.programPublicId !== programPublicId)!;
    expect(
      await actions.renameProgram({ programPublicId, name: other.name.toLowerCase() }),
    ).toEqual(refusal('name_taken'));
  });

  it('"+ Add set" may skip a number, makes no row nobody logged, and only a set type has a second row', async () => {
    const { actions, plan } = day(heavyASupersets);
    const before = itemOf(heavyASupersets, 'DB bench press');
    const sets = before.item.rows.length;

    // The screen keeps an un-ticked row for the visit, so its next number can be two past the rows
    // the data lists. That is a valid ✓, and it adds ONE row: the logged one.
    succeeded(await actions.logRow({ ...tick(heavyASupersets, 'DB bench press'), set: sets + 2 }));
    const after = itemOf(plan(), 'DB bench press');
    expect(after.item.rows.map((r) => r.set)).toEqual([
      ...Array.from({ length: sets }, (_, i) => i + 1),
      sets + 2,
    ]);
    expect(after.item.rows.at(-1)?.logged).not.toBeNull();
    expect(after.workout.progress).toEqual({
      done: before.workout.progress.done + 1,
      total: before.workout.progress.total + 1,
    });
    expect(dayPlanSchema.safeParse(plan()).success).toBe(true);

    const check = heavyASupersets.workouts
      .flatMap((w) => w.items)
      .find((i) => i.trackingType === TRACKING_TYPE.check)!;
    expect(await actions.logRow({ ...tick(heavyASupersets, check.name), set: 2 })).toEqual({
      ok: false,
      reason: ROW_REFUSAL.bad_value,
    });
  });

  it('two added sets un-ticked in turn: the later one can be logged again with a new number', async () => {
    const { actions, plan } = day(heavyASupersets);
    const sets = itemOf(heavyASupersets, 'DB bench press').item.rows.length;
    const add = (set: number) =>
      actions.logRow({ ...tick(heavyASupersets, 'DB bench press'), clientId: newId(), set });
    const address = { profilePublicId: heavyASupersets.profilePublicId, day: heavyASupersets.day };

    const fifth = succeeded(await add(sets + 1));
    const sixth = succeeded(await add(sets + 2));
    succeeded(await actions.untickRow({ ...address, entryPublicId: sixth.entryPublicId }));
    succeeded(await actions.untickRow({ ...address, entryPublicId: fifth.entryPublicId }));
    expect(itemOf(plan(), 'DB bench press').item.rows).toHaveLength(sets);

    // The screen still shows both rows un-ticked; a changed number on the later one is a new ✓.
    succeeded(await add(sets + 2));
    // And "+ Add set" from there is one past the highest the screen shows.
    succeeded(await add(sets + 3));
    expect(itemOf(plan(), 'DB bench press').item.rows.map((r) => r.set)).toEqual([
      ...Array.from({ length: sets }, (_, i) => i + 1),
      sets + 2,
      sets + 3,
    ]);
    expect(dayPlanSchema.safeParse(plan()).success).toBe(true);
  });

  it('an added set is a row only while it is logged: un-tick removes it, re-tick returns it', async () => {
    const { actions, plan } = day(heavyASupersets);
    const before = itemOf(heavyASupersets, 'DB bench press');
    const sets = before.item.rows.length;
    const add = (set: number) =>
      actions.logRow({ ...tick(heavyASupersets, 'DB bench press'), clientId: newId(), set });

    const fourth = succeeded(await add(sets + 1));
    const fifth = succeeded(await add(sets + 2));
    expect(itemOf(plan(), 'DB bench press').item.rows.map((r) => r.set)).toEqual(
      Array.from({ length: sets + 2 }, (_, i) => i + 1),
    );

    // Un-tick the first added set: the row goes, leaving a gap, and the total follows it.
    const hidden = succeeded(
      await actions.untickRow({
        profilePublicId: heavyASupersets.profilePublicId,
        day: heavyASupersets.day,
        entryPublicId: fourth.entryPublicId,
      }),
    );
    const gapped = itemOf(plan(), 'DB bench press');
    expect(gapped.item.rows.map((r) => r.set)).toEqual([
      ...Array.from({ length: sets }, (_, i) => i + 1),
      sets + 2,
    ]);
    expect(gapped.workout.progress).toEqual({
      done: before.workout.progress.done + 1,
      total: before.workout.progress.total + 1,
    });
    expect(dayPlanSchema.safeParse(plan()).success).toBe(true);

    // The row count plus one names the set that is still there; the next NEW set is one past the
    // highest set shown.
    expect(await add(sets + 2)).toEqual({ ok: false, reason: ROW_REFUSAL.slot_taken });
    succeeded(await add(sets + 3));

    // Re-tick puts the row back where its number belongs.
    const retick = {
      profilePublicId: heavyASupersets.profilePublicId,
      day: heavyASupersets.day,
      entryPublicId: fourth.entryPublicId,
      hiddenAt: hidden.hiddenAt!,
    };
    succeeded(await actions.retickRow(retick));
    const back = itemOf(plan(), 'DB bench press');
    expect(back.item.rows.map((r) => r.set)).toEqual(
      Array.from({ length: sets + 3 }, (_, i) => i + 1),
    );
    expect(back.item.rows.every((r) => r.set <= sets || r.logged)).toBe(true);
    expect(fifth.entryPublicId).not.toBe(fourth.entryPublicId);
  });

  it('a set the FIXTURE already holds past the prescription is a row only while logged too (PERF-3 1b)', async () => {
    // A plan whose extra set came with it, not from this fake's "+ Add set": the fake tells it from a
    // prescribed set by `prescribedSets`, as the real read does, so un-ticking it drops the row.
    const first = day(heavyASupersets);
    const before = itemOf(heavyASupersets, 'DB bench press');
    const prescribed = before.item.prescribedSets!;
    const extra = succeeded(
      await first.actions.logRow({
        ...tick(heavyASupersets, 'DB bench press'),
        clientId: newId(),
        set: prescribed + 1,
      }),
    );
    const held = first.plan();
    const { actions, plan } = day(held);
    const total = itemOf(held, 'DB bench press').workout.progress.total;

    succeeded(
      await actions.untickRow({
        profilePublicId: held.profilePublicId,
        day: held.day,
        entryPublicId: extra.entryPublicId,
      }),
    );
    const after = itemOf(plan(), 'DB bench press');
    expect(after.item.rows.map((r) => r.set)).toEqual(
      Array.from({ length: prescribed }, (_, i) => i + 1),
    );
    expect(after.workout.progress.total).toBe(total - 1);
    expect(dayPlanSchema.safeParse(plan()).success).toBe(true);
  });

  it('a gap an un-ticked added set left can be logged again, and it is the same entry', async () => {
    const { actions, plan } = day(heavyASupersets);
    const sets = itemOf(heavyASupersets, 'DB bench press').item.rows.length;
    const add = (set: number) =>
      actions.logRow({ ...tick(heavyASupersets, 'DB bench press'), clientId: newId(), set });
    const address = {
      profilePublicId: heavyASupersets.profilePublicId,
      day: heavyASupersets.day,
    };

    const fourth = succeeded(await add(sets + 1));
    succeeded(await add(sets + 2));
    const hidden = succeeded(
      await actions.untickRow({ ...address, entryPublicId: fourth.entryPublicId }),
    );

    // A changed number on the un-ticked set is a new ✓ for the same set number, and it brings the
    // set's own entry back (plan D35): the row returns where its number belongs.
    const again = succeeded(await add(sets + 1));
    expect(again.entryPublicId).toBe(fourth.entryPublicId);
    expect(itemOf(plan(), 'DB bench press').item.rows.map((r) => r.set)).toEqual(
      Array.from({ length: sets + 2 }, (_, i) => i + 1),
    );
    // The re-tick that arrives late finds the entry live and answers with it.
    expect(
      await actions.retickRow({
        ...address,
        entryPublicId: fourth.entryPublicId,
        hiddenAt: hidden.hiddenAt!,
      }),
    ).toEqual(again);
    expect(dayPlanSchema.safeParse(plan()).success).toBe(true);
  });

  it('a prescribed set stays a row when it is un-ticked', async () => {
    const { actions, plan } = day(heavyASupersets);
    const before = itemOf(heavyASupersets, 'DB bench press');
    const first = succeeded(await actions.logRow(tick(heavyASupersets, 'DB bench press')));
    succeeded(
      await actions.untickRow({
        profilePublicId: heavyASupersets.profilePublicId,
        day: heavyASupersets.day,
        entryPublicId: first.entryPublicId,
      }),
    );
    const after = itemOf(plan(), 'DB bench press');
    expect(after.item.rows).toHaveLength(before.item.rows.length);
    expect(after.workout.progress).toEqual(before.workout.progress);
  });

  it('a number the type has no field for is bad_value, never dropped', async () => {
    const { actions } = day(heavyASupersets);
    const bad = { ok: false, reason: ROW_REFUSAL.bad_value };
    const distance = { slot: QUANTITY_SLOT.distance, unit: 'm' as const, value: 40 };
    expect(
      await actions.logRow(tick(heavyASupersets, 'DB bench press', { quantities: [distance] })),
    ).toEqual(bad);
    const check = heavyASupersets.workouts
      .flatMap((w) => w.items)
      .find((i) => i.trackingType === TRACKING_TYPE.check)!;
    expect(
      await actions.logRow(tick(heavyASupersets, check.name, { reps: 3, quantities: [] })),
    ).toEqual(bad);
  });

  it('an empty ✓ asks for a number the prescription cannot give', async () => {
    // Reps written as text ("10 per side") give no whole number to copy (plan D13).
    const noReps = structuredClone(heavyASupersets);
    itemOf(noReps, 'DB bench press').item.target.reps = null;
    const { actions } = day(noReps);
    const write = tick(noReps, 'DB bench press');
    expect(await actions.logRow(write)).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
    expect(
      succeeded(await actions.logRow({ ...write, values: { reps: 9, quantities: [] } })).values,
    ).toEqual({ reps: 9, quantities: [lb(25)] });
  });

  it('a reorder leaves a workout that left the week last', async () => {
    const { actions, plan } = day(workoutLeftTheWeek);
    const ids = workoutLeftTheWeek.currentPrograms.map((p) => p.programPublicId);
    expect(ids.length, 'the fixture athlete is on two programs').toBeGreaterThan(1);
    expect(
      await actions.reorderPrograms({
        profilePublicId: workoutLeftTheWeek.profilePublicId,
        programPublicIds: ids.toReversed(),
      }),
    ).toEqual({ ok: true });
    expect(
      plan()
        .workouts.map((w) => w.scheduled)
        .lastIndexOf(true),
    ).toBe(plan().workouts.filter((w) => w.scheduled).length - 1);
    expect(plan().workouts.at(-1)?.name).toBe(workoutLeftTheWeek.workouts.at(-1)?.name);
    expect(plan().programs.map((p) => p.programPublicId)).toEqual(ids.toReversed());
    expect(dayPlanSchema.safeParse(plan()).success).toBe(true);
  });

  it('put on lists athletes in the household’s order, on the page and on the list', async () => {
    // Only Adult One is on their program; Athlete Two comes before them in the household.
    const { actions, state, view } = builder({ program: adultProgramWithCopy });
    const { programPublicId } = adultProgramWithCopy;
    const two = adultProgramWithCopy.candidates.find((c) => c.name === 'Athlete Two')!;
    expect(two.on).toBe(false);
    expect(
      await actions.putOn(
        onEveryDay({
          programPublicId,
          profilePublicIds: [two.profilePublicId],
          from: FIXTURE_TODAY,
        }),
      ),
    ).toEqual({ ok: true });
    const household = adultProgramWithCopy.candidates.map((c) => c.name);
    const inOrder = (names: string[]) => household.filter((name) => names.includes(name));
    const onPage = view().athletes.map((a) => a.name);
    expect(onPage).toContain('Athlete Two');
    expect(onPage[0]).toBe('Athlete Two');
    expect(onPage).toEqual(inOrder(onPage));
    const onList = state().programs.find((p) => p.programPublicId === programPublicId)!.athletes;
    expect(onList).toEqual(onPage);
    // They keep their other programs, and this one takes its place in the household's order: last.
    expect(view().candidates.find((c) => c.name === 'Athlete Two')?.keeps).toEqual([
      ...two.keeps,
      adultProgramWithCopy.name,
    ]);
    expect(programViewSchema.safeParse(view()).success).toBe(true);
  });

  it('a second copy inside one program meets the name the first took', async () => {
    const { actions, view } = builder();
    const copy = () => ({
      clientId: newId(),
      workoutPublicId: heavyA.workoutPublicId,
      toProgramPublicId: familyProgram.programPublicId,
      weekdays: [],
      label: null,
    });
    expect((await actions.copyWorkout(copy())).ok).toBe(true);
    expect(await actions.copyWorkout(copy())).toEqual(refusal('name_taken'));
    expect(view().workouts.filter((w) => w.copiedFrom)).toHaveLength(1);
  });

  it('a repeat copy takes the name the person gave it, and a taken name is still refused', async () => {
    const { actions, view } = builder();
    const copy = (name?: string) => ({
      clientId: newId(),
      workoutPublicId: heavyA.workoutPublicId,
      toProgramPublicId: familyProgram.programPublicId,
      weekdays: [],
      label: null,
      ...(name === undefined ? {} : { name }),
    });
    // The default first; then a second copy needs a name of its own.
    expect((await actions.copyWorkout(copy())).ok).toBe(true);
    expect((await actions.copyWorkout(copy('Heavy A, deload'))).ok).toBe(true);
    expect(
      view()
        .workouts.filter((w) => w.copiedFrom)
        .map((w) => w.name),
    ).toEqual(['Heavy A (copy)', 'Heavy A, deload']);
    // A given name is held to the same rule as any workout name in the program, by its fold.
    expect(await actions.copyWorkout(copy('heavy a'))).toEqual(refusal('name_taken'));
    expect(await actions.copyWorkout(copy('  HEAVY A, DELOAD '))).toEqual(refusal('name_taken'));
    // ...and to the name schema: empty, too long, or nothing to read.
    expect(await actions.copyWorkout(copy(''))).toEqual(refusal('invalid'));
    expect(await actions.copyWorkout(copy('x'.repeat(WORKOUT_NAME_MAX + 1)))).toEqual(
      refusal('invalid'),
    );
    expect(view().workouts.filter((w) => w.copiedFrom)).toHaveLength(2);
  });

  it('refuses a week that is not a week, and one for a program that is not on screen', async () => {
    const { actions } = builder();
    const { programPublicId, week } = familyProgram;
    expect(
      await actions.saveWeek({ programPublicId, days: { 0: [] } as unknown as typeof week }),
    ).toEqual(refusal('invalid'));
    const [other] = familyProgram.otherPrograms;
    expect(await actions.saveWeek({ programPublicId: other!.programPublicId, days: week })).toEqual(
      refusal('not_found'),
    );
  });

  it('failNext fails every member once, before it looks at what was sent', async () => {
    const dayFake = createFakeDayActions(todayTwoPrograms);
    for (const [name, action] of Object.entries(dayFake.actions)) {
      dayFake.failNext();
      const failed = await (action as (input: unknown) => Promise<unknown>)({});
      expect(failed, name).toEqual({ ok: false, reason: ROW_REFUSAL.retry });
      const next = await (action as (input: unknown) => Promise<unknown>)({});
      expect(next, `${name}, the call after`).not.toEqual(failed);
    }
    const programs = builder();
    for (const [name, action] of Object.entries(programs.actions)) {
      programs.failNext();
      const failed = await (action as (input: unknown) => Promise<unknown>)({});
      expect(failed, name).toEqual(refusal('retry'));
      const next = await (action as (input: unknown) => Promise<unknown>)({});
      expect(next, `${name}, the call after`).toEqual(refusal('invalid'));
    }
  });
});

// ── Containment ─────────────────────────────────────────────────────────────────────────────────

describe('the fakes stay on the preview route', () => {
  /**
   * A production route passes the real actions it has, never a fake (plan §6). So no module outside
   * the preview route's own directory may import this one. Fixtures are held the same way: they are
   * preview and test data.
   *
   * **Tests may read them.** `appSources()` already leaves out the unit tests (`*.test.ts`). The
   * end-to-end tests are Playwright's `*.spec.ts` and their helpers, all under `apps/web/e2e/`:
   * they are left out here, by directory, so a spec can read a fixture's names and never re-type
   * them (12c's `day-page.spec.ts`). ⚠️ Here and not in `appSources()`: the session and secrets
   * guards share that list, and they must keep seeing `e2e/`.
   *
   * 🔴 **That makes `e2e/` a way round this guard**, which reads each file's own imports: a helper
   * there may import a fixture, and a route importing the helper would look clean (`@/e2e/…`
   * resolves from anywhere in the app). So the last test here holds the other half: nothing in the
   * app imports from `e2e/` at all, nor from `scripts/`, whose screenshot script drives the same
   * steps and so may import `e2e/` itself.
   */
  const mayReadPreviewData = (file: string) =>
    file.startsWith(`${WEB_DIR}/app/design/program/`) || file.startsWith(`${WEB_DIR}/e2e/`);
  const outside = appSources().filter((file) => !mayReadPreviewData(file));

  it('leaves out the preview route and the end-to-end tests, and nothing that only looks like them', () => {
    for (const file of [
      'app/design/program/preview-harness.tsx',
      'e2e/day-page.spec.ts',
      'e2e/steps.ts',
    ]) {
      expect(mayReadPreviewData(`${WEB_DIR}/${file}`), file).toBe(true);
    }
    for (const file of [
      'app/e2e/page.tsx',
      'app/design/tokens/page.tsx',
      'components/e2e/steps.ts',
      'lib/e2e.ts',
      'e2e.ts',
    ]) {
      expect(mayReadPreviewData(`${WEB_DIR}/${file}`), file).toBe(false);
    }
    // The end-to-end tests are in the list this guard starts from, so leaving them out is a choice.
    expect(appSources().some((file) => file.startsWith(`${WEB_DIR}/e2e/`))).toBe(true);
  });

  it('finds the sources (an empty glob would pass the scan below)', () => {
    expect(outside.length).toBeGreaterThan(100);
  });

  /**
   * A path that ends in the fakes, the picker fixture or the contract's fixtures, however it is
   * spelled: by the alias, by the package subpath, or relatively. A sibling under `app/design/`
   * reaches the fakes as `./program/fakes`, with no `design/` in the path at all.
   */
  const IMPORTS_PREVIEW_DATA = /(^|\/)program\/(fakes|picker-options|fixtures)\b/;

  it('the matcher sees every spelling of the import', () => {
    for (const source of [
      `import { createFakeDayActions } from '@/app/design/program/fakes';`,
      `import { createFakeDayActions } from './program/fakes';`,
      `import { createFakeDayActions } from '../program/fakes';`,
      `import { pickerOptions } from '../design/program/picker-options';`,
      `import { familyProgram } from '@mat-plan/shared/program/fixtures';`,
      `import { familyProgram } from '../../packages/shared/src/program/fixtures/index';`,
      `const fakes = await import('./program/fakes');`,
    ]) {
      expect(IMPORTS_PREVIEW_DATA.test(source), source).toBe(true);
    }
    for (const source of [
      `import { DayScreen } from '@/components/day/day-screen';`,
      `import type { DayPlan } from '@mat-plan/shared';`,
      `import { listPrograms } from '@/lib/dal/program/programs';`,
      `import { previewHref } from './program/preview-registry';`,
    ]) {
      expect(IMPORTS_PREVIEW_DATA.test(source), source).toBe(false);
    }
  });

  it('nothing outside app/design/program imports the fakes or the fixtures', () => {
    const importers = outside.filter((file) => IMPORTS_PREVIEW_DATA.test(code(file)));
    expect(importers.map((file) => file.slice(WEB_DIR.length + 1))).toEqual([]);
  });

  /** An import from the end-to-end directory or from `scripts/`: by the alias, or relatively. */
  const IMPORTS_E2E_OR_SCRIPTS = /['"](?:@\/|(?:\.\.?\/)+)(?:e2e|scripts)\//;
  /** Test and tooling code, which no route bundles: the specs' directory and the dev scripts'. */
  const isTestOrTooling = (file: string) =>
    file.startsWith(`${WEB_DIR}/e2e/`) || file.startsWith(`${WEB_DIR}/scripts/`);

  it('the e2e matcher sees every spelling of the import', () => {
    for (const source of [
      `import { signIn } from '@/e2e/steps';`,
      `import { signIn } from '../../e2e/steps';`,
      `import { signIn } from "../e2e/steps";`,
      `const steps = await import('./e2e/steps');`,
      `import { capture } from '@/scripts/screenshot-ephemeral';`,
      `import { capture } from '../scripts/screenshot-ephemeral';`,
    ]) {
      expect(IMPORTS_E2E_OR_SCRIPTS.test(source), source).toBe(true);
    }
    for (const source of [
      `import { test } from '@playwright/test';`,
      `import { thing } from '@/lib/e2e';`,
      `import { thing } from '@/lib/scripts';`,
      `import { thing } from '@/components/e2e-banner';`,
      `import { steps } from './steps';`,
    ]) {
      expect(IMPORTS_E2E_OR_SCRIPTS.test(source), source).toBe(false);
    }
  });

  it('test and tooling code is the two directories, and nothing that only looks like them', () => {
    for (const file of ['e2e/steps.ts', 'scripts/screenshot-ephemeral.ts']) {
      expect(isTestOrTooling(`${WEB_DIR}/${file}`), file).toBe(true);
    }
    for (const file of [
      'sentry.server.config.ts',
      'lib/scripts.ts',
      'app/scripts/page.tsx',
      'app/e2e/page.tsx',
      'proxy.ts',
    ]) {
      expect(isTestOrTooling(`${WEB_DIR}/${file}`), file).toBe(false);
    }
  });

  it('🔴 nothing in the app imports from e2e/ or scripts/, so neither can carry a fixture into a route', () => {
    // The screenshot script drives the same steps as the specs, so `scripts/` may import `e2e/`.
    // The app may import neither: through either one a helper's fixture would reach a route.
    const app = appSources().filter((file) => !isTestOrTooling(file));
    expect(app.length).toBeGreaterThan(100);
    const importers = app.filter((file) => IMPORTS_E2E_OR_SCRIPTS.test(code(file)));
    expect(importers.map((file) => file.slice(WEB_DIR.length + 1))).toEqual([]);
  });
});

// ── Beta 1's members (chunk 0 PR 8b) ────────────────────────────────────────────────────────────

/**
 * **A fake's answer is its named value in `results.ts`, its minted id taken from the answer** (P63):
 * the id is checked as a lower-case UUID, never compared as a literal, since a fake mints a new one
 * on every run (F81).
 */
function withMintedId<T extends object>(value: T, answer: object, key: keyof T & string): T {
  const id: unknown = (answer as Record<string, unknown>)[key];
  expect(lowerCaseUuidSchema.parse(id)).toBe(id);
  return { ...value, [key]: id };
}

const TODAY = FIXTURE_TODAY;
const YESTERDAY = addDays(TODAY, -1);
const TOMORROW = addDays(TODAY, 1);
const W = {
  morningHabits: fixtureIds.workout('w1'),
  heavyA: fixtureIds.workout('w2'),
  heavyB: fixtureIds.workout('w3'),
  conditioning: fixtureIds.workout('w4'),
};

/** A day fake over a pending fixture, seeded with its facts (P59), and the latest plan it handed back. */
function g1Day(name: keyof typeof PENDING_DAY_PLAN_FIXTURES, change?: (plan: DayPlan) => void) {
  const fixture = structuredClone(PENDING_DAY_PLAN_FIXTURES[name]) as DayPlan;
  change?.(fixture);
  let latest = fixture;
  const fake = createFakeDayActions(fixture, (plan) => void (latest = plan), pendingDaySeed(name));
  const move = (workoutPublicId: string, firstDueDay: string, toDay: string, clientId = newId()) =>
    fake.actions.moveWorkout({
      clientId,
      profilePublicId: fixture.profilePublicId,
      workoutPublicId,
      firstDueDay,
      toDay,
    });
  return { ...fake, move, plan: () => latest };
}

const names = (plan: DayPlan) => plan.workouts.map((w) => w.name);
const workoutOf = (plan: DayPlan, id: string) =>
  plan.workouts.find((w) => w.workoutPublicId === id);

describe('the fake DayActions: extras (K9)', () => {
  const pushUps = fixtureIds.item('pushups');
  const add = (plan: DayPlan, over: Partial<AddExtra> = {}): AddExtra => ({
    clientId: newId(),
    profilePublicId: plan.profilePublicId,
    day: plan.day,
    itemPublicId: pushUps,
    sets: 3,
    amount: 15,
    ...over,
  });

  it('adds, removes and restores, answering each named value', async () => {
    const fake = g1Day('extras-after-remove');
    const added = await fake.actions.addExtra(add(fake.plan()));
    expect(added).toEqual(withMintedId(EXTRA_RESULTS.added, added, 'entryPublicId'));
    expect(fake.plan().extras?.map((e) => e.name)).toEqual([
      'Watch one technique clip',
      'Push-ups',
    ]);

    const { entryPublicId } = added as { entryPublicId: string };
    const target = { profilePublicId: fake.plan().profilePublicId, day: TODAY, entryPublicId };
    const removed = await fake.actions.removeExtra({ ...target, clientId: newId() });
    const { hiddenAt } = removed as { hiddenAt: string };
    // The entry Add minted, never one the later answer brings: compared against Add's id.
    expect(removed).toEqual({
      ...EXTRA_RESULTS.removed,
      entryPublicId,
      hiddenAt: hiddenAtSchema.parse(hiddenAt),
    });
    expect(fake.plan().extras?.map((e) => e.name)).toEqual(['Watch one technique clip']);
    // A second Remove answers the same token (recognised by state).
    expect(await fake.actions.removeExtra({ ...target, clientId: newId() })).toEqual(removed);

    const restored = await fake.actions.restoreExtra({ ...target, clientId: newId() });
    expect(restored).toEqual({ ...EXTRA_RESULTS.restored, entryPublicId });
    expect(fake.plan().extras?.map((e) => e.name)).toEqual([
      'Watch one technique clip',
      'Push-ups',
    ]);
    // Undo of an extra that is live answers it as it is.
    expect(await fake.actions.restoreExtra({ ...target, clientId: newId() })).toEqual(restored);
  });

  it('a retry of an Add after its Remove answers the stored entry, hidden, and leaves it hidden', async () => {
    const fake = g1Day('extras-after-remove');
    const input = add(fake.plan());
    const added = (await fake.actions.addExtra(input)) as { entryPublicId: string };
    const { profilePublicId } = fake.plan();
    const target = { profilePublicId, day: TODAY, entryPublicId: added.entryPublicId };
    const removed = await fake.actions.removeExtra({ ...target, clientId: newId() });
    expect(await fake.actions.addExtra(input)).toEqual(removed);
    expect(fake.plan().extras?.map((e) => e.name)).toEqual(['Watch one technique clip']);
  });

  it('Remove and Undo: a day outside the writable window is closed_day before any lookup; one inside it this fake does not hold is not_found', async () => {
    const fake = g1Day('extras-today');
    const { profilePublicId } = fake.plan();
    const entryPublicId = fake.plan().extras![0]!.entryPublicId;
    for (const write of [fake.actions.removeExtra, fake.actions.restoreExtra]) {
      const at = (day: string, id = entryPublicId) =>
        write({ clientId: newId(), profilePublicId, day, entryPublicId: id });
      // An entry nobody holds: closed_day proves the window is judged before any lookup.
      expect(await at(addDays(TODAY, -3), newId())).toEqual(EXTRA_RESULTS.refused);
      expect(await at(YESTERDAY)).toEqual({ ok: false, reason: ROW_REFUSAL.not_found });
    }
    expect(fake.plan().extras).toHaveLength(2);
  });

  it('a retry under the same clientId answers the first add and adds nothing', async () => {
    const fake = g1Day('extras-after-remove');
    const input = add(fake.plan());
    const first = await fake.actions.addExtra(input);
    expect(await fake.actions.addExtra(input)).toEqual(first);
    expect(fake.plan().extras).toHaveLength(2);
  });

  it('a plain ✓ has no amount and no unit, even on an item whose unit is a time', async () => {
    const fake = g1Day('extras-after-remove');
    for (const key of ['film', 'neck'] as const) {
      const plain = await fake.actions.addExtra(
        add(fake.plan(), {
          itemPublicId: fixtureIds.item(key),
          sets: undefined,
          amount: undefined,
        }),
      );
      expect(plain).toMatchObject({ ok: true, sets: null, amount: null, unit: null });
    }
  });

  it('an archived athlete: Add is closed_day', async () => {
    const fake = g1Day('archived-athlete-occurrences');
    expect(await fake.actions.addExtra(add(fake.plan()))).toEqual(EXTRA_RESULTS.refused);
  });

  it('a full day refuses an Add and an Undo, answers a retry, and takes both again with room', async () => {
    const fake = g1Day('extras-after-remove');
    const full = { ok: false, reason: ROW_REFUSAL.limit_reached };
    const extra = async (input = add(fake.plan())) =>
      ((await fake.actions.addExtra(input)) as { entryPublicId: string }).entryPublicId;
    const target = (entryPublicId: string) => ({
      profilePublicId: fake.plan().profilePublicId,
      day: TODAY,
      entryPublicId,
      clientId: newId(),
    });
    const removed = await extra();
    await fake.actions.removeExtra(target(removed));
    while (fake.plan().extras!.length < MAX_DAY_EXTRAS - 1) await extra();
    const lastInput = add(fake.plan());
    const last = await extra(lastInput);

    expect(await fake.actions.addExtra(add(fake.plan()))).toEqual(full);
    expect(await fake.actions.restoreExtra(target(removed))).toEqual(full);
    expect(fake.plan().extras).toHaveLength(MAX_DAY_EXTRAS);
    expect(await fake.actions.addExtra(lastInput)).toMatchObject({ ok: true, entryPublicId: last });

    await fake.actions.removeExtra(target(last));
    expect(await fake.actions.restoreExtra(target(removed))).toMatchObject({ ok: true });
  });

  it('Undo of two removed extras puts each back where it was logged', async () => {
    const fake = g1Day('extras-after-remove');
    const first = (await fake.actions.addExtra(add(fake.plan()))) as { entryPublicId: string };
    const neck = fixtureIds.item('neck');
    await fake.actions.addExtra(add(fake.plan(), { itemPublicId: neck, sets: 1, amount: 30 }));
    const order = fake.plan().extras!.map((e) => e.name);
    const { profilePublicId } = fake.plan();
    const ids = [fake.plan().extras![0]!.entryPublicId, first.entryPublicId];
    const at = (entryPublicId: string) => ({ profilePublicId, day: TODAY, entryPublicId });
    for (const id of ids) await fake.actions.removeExtra({ ...at(id), clientId: newId() });
    for (const id of ids) await fake.actions.restoreExtra({ ...at(id), clientId: newId() });
    expect(fake.plan().extras!.map((e) => e.name)).toEqual(order);
  });

  it.each([
    ['a day that is not today', { day: YESTERDAY }, EXTRA_RESULTS.refused],
    ['an unknown item', { itemPublicId: newId() }, { ok: false, reason: ROW_REFUSAL.not_found }],
    [
      'a check item sent an amount',
      { itemPublicId: fixtureIds.item('film') },
      { ok: false, reason: ROW_REFUSAL.bad_value },
    ],
    ['10.5 reps', { amount: 10.5 }, { ok: false, reason: ROW_REFUSAL.bad_value }],
    [
      "another athlete's day",
      { profilePublicId: newId() },
      { ok: false, reason: ROW_REFUSAL.not_found },
    ],
  ])('%s is refused, and nothing is added', async (_case, over, answer) => {
    const fake = g1Day('extras-after-remove');
    expect(await fake.actions.addExtra(add(fake.plan(), over))).toEqual(answer);
    expect(fake.plan().extras).toHaveLength(1);
  });

  it('a duration or a count is one value (sets: 1), in its own unit; a time in seconds', async () => {
    const fake = g1Day('extras-after-remove');
    const splits = fixtureIds.item('splits');
    expect(
      await fake.actions.addExtra(add(fake.plan(), { itemPublicId: splits, sets: 3, amount: 60 })),
    ).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
    expect(
      await fake.actions.addExtra(add(fake.plan(), { itemPublicId: splits, sets: 1, amount: 60 })),
    ).toMatchObject({ ok: true, sets: 1, amount: 60, unit: 'sec' });
    const vest = fixtureIds.item('vest');
    for (const over of [
      { sets: 1, amount: 2.5 },
      { sets: 3, amount: 2 },
    ]) {
      expect(
        await fake.actions.addExtra(add(fake.plan(), { itemPublicId: vest, ...over })),
      ).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
    }
    expect(
      await fake.actions.addExtra(add(fake.plan(), { itemPublicId: vest, sets: 1, amount: 2 })),
      // Its prescription is in lb; an extra of a count is a count.
    ).toMatchObject({ ok: true, sets: 1, amount: 2, unit: 'count' });
    const neck = fixtureIds.item('neck');
    expect(
      await fake.actions.addExtra(add(fake.plan(), { itemPublicId: neck, sets: 3, amount: 30 })),
    ).toMatchObject({ ok: true, sets: 3, amount: 30, unit: 'sec' });
  });

  it('a distance is stored in the unit sent, never the item’s own, and is refused without one', async () => {
    const fake = g1Day('extras-after-remove');
    // Prescribed in yards in this world.
    const sprint = (over: object) =>
      fake.actions.addExtra(
        add(fake.plan(), {
          itemPublicId: fixtureIds.item('sprint'),
          sets: 1,
          amount: 150,
          ...over,
        }),
      );
    const refused = { ok: false, reason: ROW_REFUSAL.bad_value };
    expect(await sprint({})).toEqual(refused);
    expect(await sprint({ unit: 'mi' })).toEqual(refused);
    expect(await fake.actions.addExtra(add(fake.plan(), { unit: 'm' }))).toEqual(refused);
    expect(fake.plan().extras).toHaveLength(1);
    expect(await sprint({ unit: 'm' })).toMatchObject({ ok: true, amount: 150, unit: 'm' });
    expect(fake.plan().extras!.at(-1)).toMatchObject({ name: 'Sprints', unit: 'm' });
  });

  it('an athlete on no program that day is not_scheduled; on one, the same add succeeds (control)', async () => {
    const off = g1Day('extras-after-remove', (plan) => void (plan.onProgram = 'never'));
    expect(await off.actions.addExtra(add(off.plan()))).toEqual({
      ok: false,
      reason: ROW_REFUSAL.not_scheduled,
    });
    const on = g1Day('extras-after-remove');
    expect(await on.actions.addExtra(add(on.plan()))).toMatchObject({ ok: true });
  });

  it('Remove and Undo outside the writable window are closed_day', async () => {
    const fake = g1Day('extras-today', (plan) => void (plan.writable = false));
    const [extra] = fake.plan().extras!;
    const target = {
      clientId: newId(),
      profilePublicId: fake.plan().profilePublicId,
      day: TODAY,
      entryPublicId: extra!.entryPublicId,
    };
    expect(await fake.actions.removeExtra(target)).toEqual(EXTRA_RESULTS.refused);
    expect(await fake.actions.restoreExtra(target)).toEqual(EXTRA_RESULTS.refused);
  });
});

describe('the fake DayActions: moves, from the facts (P59)', () => {
  it("moves today's moved-in Heavy A home: the named value, and it leaves the day", async () => {
    const fake = g1Day('move-destination');
    const clientId = newId();
    const home = await fake.move(W.heavyA, YESTERDAY, YESTERDAY, clientId);
    expect(home).toEqual(MOVE_WORKOUT_RESULTS.movedHome);
    expect(names(fake.plan())).not.toContain('Heavy A');
    // A retry answers the same receipt.
    expect(await fake.move(W.heavyA, YESTERDAY, YESTERDAY, clientId)).toEqual(home);
  });

  it('Move back on the source day brings Heavy A back from the seed, and empties movedAway', async () => {
    const fake = g1Day('move-source');
    expect(fake.plan().movedAway).toHaveLength(1);
    expect(await fake.move(W.heavyA, YESTERDAY, YESTERDAY)).toEqual(MOVE_WORKOUT_RESULTS.movedHome);
    expect(names(fake.plan())).toEqual(['Morning habits', 'Heavy A']);
    expect(fake.plan().movedAway).toEqual([]);
  });

  it('a move off the day leaves a movedAway entry with canMoveBack, and Move back restores it with its rows', async () => {
    const fake = g1Day('after-move-home');
    const before = workoutOf(fake.plan(), W.heavyA);
    expect(await fake.move(W.heavyA, YESTERDAY, TODAY)).toEqual(MOVE_WORKOUT_RESULTS.moved);
    expect(workoutOf(fake.plan(), W.heavyA)).toBeUndefined();
    expect(fake.plan().movedAway).toEqual([
      expect.objectContaining({ workoutPublicId: W.heavyA, toDay: TODAY, canMoveBack: true }),
    ]);

    expect(await fake.move(W.heavyA, YESTERDAY, YESTERDAY)).toEqual(MOVE_WORKOUT_RESULTS.movedHome);
    expect(workoutOf(fake.plan(), W.heavyA)).toEqual(before);
    expect(fake.plan().movedAway).toEqual([]);
  });

  it("a later occurrence moved onto today arrives from the seed, with its move's keys", async () => {
    const fake = g1Day('today-with-occurrences');
    const monday = addDays(TODAY, 2);
    expect(await fake.move(W.heavyA, monday, TODAY)).toEqual({
      ok: true,
      fromDay: monday,
      toDay: TODAY,
    });
    const arrived = workoutOf(fake.plan(), W.heavyA);
    expect(arrived?.items.length).toBeGreaterThan(0);
    expect(arrived?.moved).toEqual({
      fromDay: monday,
      toDay: TODAY,
      firstDueDay: monday,
      canMoveBack: true,
    });
    // The list as of today follows: the moved occurrence once, on today, not on Monday.
    const listed = fake
      .plan()
      .occurrences?.filter((o) => o.workoutPublicId === W.heavyA && o.firstDueDay === monday);
    expect(listed).toEqual([expect.objectContaining({ onDay: TODAY })]);
  });

  it('a reorder holds through a later move: the workouts follow the new program order', async () => {
    const fake = g1Day('today-with-occurrences');
    const { profilePublicId, currentPrograms } = fake.plan();
    expect(currentPrograms.length).toBeGreaterThan(1);
    const reversed = currentPrograms.map((p) => p.programPublicId).reverse();
    expect(
      await fake.actions.reorderPrograms({ profilePublicId, programPublicIds: reversed }),
    ).toEqual({ ok: true });
    expect(await fake.move(W.heavyA, addDays(TODAY, 2), TODAY)).toMatchObject({ ok: true });
    const plan = fake.plan();
    const rank = plan.workouts
      .filter((w) => w.scheduled)
      .map((w) => reversed.indexOf(w.programPublicId!));
    expect(rank).toEqual([...rank].sort((a, b) => a - b));
    expect(new Set(rank).size).toBe(currentPrograms.length);
  });

  it('a ✓ sent for a workout that has since moved off the day is not_scheduled', async () => {
    const fake = g1Day('today-with-occurrences');
    const heavyB = workoutOf(fake.plan(), W.heavyB);
    expect(heavyB).toBeDefined();
    const stale = tick(fake.plan(), heavyB!.items[0]!.name);
    expect(await fake.move(W.heavyB, TODAY, TOMORROW)).toMatchObject({ ok: true });
    expect(await fake.actions.logRow(stale)).toEqual({
      ok: false,
      reason: ROW_REFUSAL.not_scheduled,
    });
  });

  it('a workout listed as left the week that a move brings back is one card', async () => {
    const arrival = pendingDaySeed('move-source').arrivals.find(
      (w) => w.workoutPublicId === W.heavyA,
    )!;
    const fake = g1Day('move-source', (plan) => {
      plan.workouts.push({ ...structuredClone(arrival), scheduled: false });
    });
    expect(await fake.move(W.heavyA, YESTERDAY, YESTERDAY)).toEqual(MOVE_WORKOUT_RESULTS.movedHome);
    expect(fake.plan().workouts.filter((w) => w.workoutPublicId === W.heavyA)).toEqual([
      expect.objectContaining({ scheduled: true }),
    ]);
  });

  it('a third move onto a full day is the named refusal', async () => {
    const fake = g1Day('moved-onto-a-full-day');
    expect(await fake.move(W.heavyA, addDays(TODAY, 2), TOMORROW)).toEqual(
      MOVE_WORKOUT_RESULTS.refused,
    );
  });

  describe('control for the facts: a ✓ in the session counts as started', () => {
    async function tickHeavyA(fake: ReturnType<typeof g1Day>) {
      const answer = await fake.actions.logRow(tick(fake.plan(), 'DB bench press'));
      expect(answer).toMatchObject({ ok: true });
      return answer as Extract<RowResult, { ok: true }>;
    }

    it('a ✓ on the moved-in workout takes away its canMoveBack, and its move is started', async () => {
      const fake = g1Day('move-destination');
      expect(workoutOf(fake.plan(), W.heavyA)?.moved?.canMoveBack).toBe(true);
      await tickHeavyA(fake);
      expect(workoutOf(fake.plan(), W.heavyA)?.moved).not.toHaveProperty('canMoveBack');
      expect(await fake.move(W.heavyA, YESTERDAY, YESTERDAY)).toEqual({
        ok: false,
        reason: PROGRAM_REFUSAL.started,
      });
    });

    it('a ✓ on the moved-in workout, then a move of another: the first keeps no canMoveBack', async () => {
      const fake = g1Day('move-destination');
      await tickHeavyA(fake);
      // Heavy B leaves today, which rebuilds the day's workouts from the facts.
      expect(await fake.move(W.heavyB, TODAY, TOMORROW)).toMatchObject({ ok: true });
      expect(workoutOf(fake.plan(), W.heavyB)).toBeUndefined();
      expect(workoutOf(fake.plan(), W.heavyA)?.moved).toMatchObject({ toDay: TODAY });
      expect(workoutOf(fake.plan(), W.heavyA)?.moved).not.toHaveProperty('canMoveBack');
    });

    it('so does a ✓ then an un-tick', async () => {
      const fake = g1Day('move-destination');
      const { entryPublicId } = await tickHeavyA(fake);
      const plan = fake.plan();
      expect(
        await fake.actions.untickRow({
          profilePublicId: plan.profilePublicId,
          day: plan.day,
          entryPublicId,
        }),
      ).toMatchObject({ ok: true });
      expect(await fake.move(W.heavyA, YESTERDAY, YESTERDAY)).toEqual({
        ok: false,
        reason: PROGRAM_REFUSAL.started,
      });
    });
  });

  it("another athlete's retry of a move is not_found before its replay (step 3, the caller's)", async () => {
    const fake = g1Day('move-destination');
    const clientId = newId();
    expect(await fake.move(W.heavyA, YESTERDAY, YESTERDAY, clientId)).toMatchObject({ ok: true });
    const retry = {
      clientId,
      profilePublicId: fixtureIds.athlete('a1'),
      workoutPublicId: W.heavyA,
      firstDueDay: YESTERDAY,
      toDay: YESTERDAY,
    };
    expect(await fake.actions.moveWorkout(retry)).toEqual({
      ok: false,
      reason: PROGRAM_REFUSAL.not_found,
    });
  });

  it('a FAM-1 fixture, which has no facts, answers a move not_found', async () => {
    const { actions } = day(todayTwoPrograms);
    expect(
      await actions.moveWorkout({
        clientId: newId(),
        profilePublicId: todayTwoPrograms.profilePublicId,
        workoutPublicId: W.heavyA,
        firstDueDay: TODAY,
        toDay: TOMORROW,
      }),
    ).toEqual({ ok: false, reason: PROGRAM_REFUSAL.not_found });
  });
});

describe('the fakes: the starter copy (K11)', () => {
  it.each([
    ['the day fake', () => day(todayTwoPrograms).actions],
    ['the program fake', () => builder().actions],
  ])(
    '%s: the first clientId copies it, a retry answers the same, another finds it',
    async (_name, make) => {
      const actions = make();
      const clientId = newId();
      expect(await actions.copyStarter({ clientId })).toEqual(COPY_STARTER_RESULTS.created);
      expect(await actions.copyStarter({ clientId })).toEqual(COPY_STARTER_RESULTS.created);
      expect(await actions.copyStarter({ clientId: newId() })).toEqual(
        COPY_STARTER_RESULTS.existed,
      );
    },
  );

  it('a household whose list already holds the copy finds it on the first call', async () => {
    const starter = { ...starterStandIn, athletes: [] };
    const fake = builder({ programs: [...programsList, starter] });
    expect(await fake.actions.copyStarter({ clientId: newId() })).toEqual(
      COPY_STARTER_RESULTS.existed,
    );
  });

  it('the copy is on the Programs list once', async () => {
    const fake = builder();
    await fake.actions.copyStarter({ clientId: newId() });
    await fake.actions.copyStarter({ clientId: newId() });
    const listed = fake
      .state()
      .programs.filter((p) => p.programPublicId === starterStandIn.programPublicId);
    expect(listed).toEqual([
      { programPublicId: starterStandIn.programPublicId, name: starterStandIn.name, athletes: [] },
    ]);
  });

  it('a failing call is the named refusal', async () => {
    const fake = builder();
    fake.failNext();
    expect(await fake.actions.copyStarter({ clientId: newId() })).toEqual(
      COPY_STARTER_RESULTS.refused,
    );
  });
});

describe('the fake ProgramActions: moves and Change days, from the facts (P59)', () => {
  function g1Builder(name: keyof typeof PENDING_PROGRAM_VIEW_FIXTURES) {
    return builder({
      program: structuredClone(PENDING_PROGRAM_VIEW_FIXTURES[name]) as ProgramView,
      facts: pendingProgramFacts(name),
    });
  }
  const [athleteOne, athleteTwo, adultOne] = [1, 2, 3].map((n) => fixtureIds.athlete(`a${n}`));
  const athlete = (fake: ReturnType<typeof builder>, id: string) =>
    fake.view().athletes.find((a) => a.profilePublicId === id);
  const p1 = fixtureIds.program('p1');
  const changeDays = (profilePublicId: string, weekdays: Weekday[], clientId = newId()) => ({
    clientId,
    profilePublicId,
    programPublicId: p1,
    weekdays,
  });
  const moveOf = (
    profilePublicId: string,
    workoutPublicId: string,
    firstDueDay: string,
    toDay: string,
  ) => ({
    clientId: newId(),
    profilePublicId,
    workoutPublicId,
    firstDueDay,
    toDay,
  });

  it("a move re-derives the athlete's occurrences, with Move back offered", async () => {
    const fake = g1Builder('athlete-weekdays');
    expect(await fake.actions.moveWorkout(moveOf(athleteTwo, W.heavyA, YESTERDAY, TODAY))).toEqual(
      MOVE_WORKOUT_RESULTS.moved,
    );
    // Listed once, on its new day (0b-iii).
    const listed = athlete(fake, athleteTwo)?.occurrences?.filter(
      (o) => o.workoutPublicId === W.heavyA && o.firstDueDay === YESTERDAY,
    );
    expect(listed).toEqual([
      expect.objectContaining({ onDay: TODAY, fromDay: YESTERDAY, canMoveBack: true }),
    ]);
  });

  it('a move, then a week that takes the workout off its first day: no Move back, and it is not_scheduled (RG45)', async () => {
    const fake = g1Builder('athlete-weekdays');
    await fake.actions.moveWorkout(moveOf(athleteTwo, W.heavyA, YESTERDAY, TODAY));
    const week = structuredClone(fake.view().week);
    week[5] = week[5].filter((slot) => slot.workoutPublicId !== W.heavyA);
    expect(await fake.actions.saveWeek({ programPublicId: p1, days: week })).toEqual({ ok: true });
    const moved = athlete(fake, athleteTwo)?.occurrences?.find(
      (o) => o.workoutPublicId === W.heavyA && o.firstDueDay === YESTERDAY,
    );
    expect(moved).toBeDefined();
    expect(moved).not.toHaveProperty('canMoveBack');
    expect(
      await fake.actions.moveWorkout(moveOf(athleteTwo, W.heavyA, YESTERDAY, YESTERDAY)),
    ).toEqual({
      ok: false,
      reason: PROGRAM_REFUSAL.not_scheduled,
    });
  });

  it("Change days answers the named value, and the re-read's days follow", async () => {
    const fake = g1Builder('occurrences-two-programs');
    expect(await fake.actions.changeDays(changeDays(athleteOne, [1, 2, 3, 4, 6, 0]))).toEqual(
      CHANGE_DAYS_RESULTS.changed,
    );
    expect(athlete(fake, athleteOne)?.days).toEqual({
      weekdays: [1, 2, 3, 4, 6, 0],
      from: TOMORROW,
    });
  });

  it('a Change days that makes a moved workout due where it was moved is refused, and nothing changes', async () => {
    const fake = g1Builder('athlete-weekdays');
    // Wednesday's Heavy B, moved onto today, a Saturday Athlete Two does not train.
    const wednesday = addDays(TODAY, -3);
    expect(
      await fake.actions.moveWorkout(moveOf(athleteTwo, W.heavyB, wednesday, TODAY)),
    ).toMatchObject({
      ok: true,
    });
    const before = athlete(fake, athleteTwo)?.days;
    expect(await fake.actions.changeDays(changeDays(athleteTwo, [1, 3, 5, 6]))).toEqual(
      CHANGE_DAYS_RESULTS.refused,
    );
    expect(athlete(fake, athleteTwo)?.days).toEqual(before);
    // Control: another weekday is not refused.
    expect(await fake.actions.changeDays(changeDays(athleteTwo, [1, 3, 5, 2]))).toMatchObject({
      ok: true,
    });
  });

  it('an unchanged Change days stores nothing, so its retry after a change applies again (RG46 (b))', async () => {
    const fake = g1Builder('athlete-weekdays');
    const unchanged = changeDays(athleteTwo, [1, 3, 5]);
    expect(await fake.actions.changeDays(unchanged)).toEqual({
      ok: true,
      added: [],
      dropped: [],
      from: TODAY,
    });
    expect(await fake.actions.changeDays(changeDays(athleteTwo, [1, 3]))).toMatchObject({
      dropped: [5],
    });
    expect(await fake.actions.changeDays(unchanged)).toEqual({
      ok: true,
      added: [5],
      dropped: [],
      from: TODAY,
    });
    expect(athlete(fake, athleteTwo)?.days?.weekdays).toEqual([1, 3, 5]);
  });

  it('a drop, an add back, then the drop retried: the first answer, and the weekday stays (RG22)', async () => {
    const fake = g1Builder('athlete-weekdays');
    const drop = changeDays(athleteTwo, [1, 3]);
    const dropped = await fake.actions.changeDays(drop);
    expect(dropped).toEqual({ ok: true, added: [], dropped: [5], from: TODAY });
    expect(await fake.actions.changeDays(changeDays(athleteTwo, [1, 3, 5]))).toMatchObject({
      added: [5],
    });
    expect(await fake.actions.changeDays(drop)).toEqual(dropped);
    expect(athlete(fake, athleteTwo)?.days?.weekdays).toEqual([1, 3, 5]);
  });

  it("a Change days clientId is another athlete's own: the same id for them is judged, not replayed", async () => {
    const fake = g1Builder('athlete-weekdays');
    const clientId = newId();
    expect(
      await fake.actions.changeDays(changeDays(athleteOne, [1, 2, 3, 4, 0], clientId)),
    ).toEqual({ ok: true, added: [], dropped: [6], from: TOMORROW });
    expect(await fake.actions.changeDays(changeDays(athleteTwo, [1, 3], clientId))).toEqual({
      ok: true,
      added: [],
      dropped: [5],
      from: TODAY,
    });
    expect(athlete(fake, athleteTwo)?.days?.weekdays).toEqual([1, 3]);
  });

  it('a Take off ending today: the occurrences stop after today', async () => {
    const fake = g1Builder('athlete-weekdays');
    expect(athlete(fake, athleteTwo)?.occurrences?.some((o) => o.onDay > TODAY)).toBe(true);
    await fake.actions.takeOff({ programPublicId: p1, profilePublicId: athleteTwo });
    expect(athlete(fake, athleteTwo)?.occurrences?.some((o) => o.onDay > TODAY)).toBe(false);
  });

  it('Put on ranks the program among the ones the athlete keeps, in the occurrences too', async () => {
    const fake = g1Builder('athlete-weekdays');
    await fake.actions.putOn({
      programPublicId: p1,
      profilePublicIds: [adultOne],
      from: TODAY,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
    });
    const keeps = fake.view().candidates.find((c) => c.profilePublicId === adultOne)!.keeps;
    expect(keeps.length).toBeGreaterThan(1);
    const occurrences = athlete(fake, adultOne)!.occurrences!;
    for (const day of new Set(occurrences.map((o) => o.onDay))) {
      const rank = occurrences
        .filter((o) => o.onDay === day)
        .map((o) => keeps.indexOf(o.programName));
      expect(rank).toEqual([...rank].sort((a, b) => a - b));
    }
    expect(new Set(occurrences.map((o) => o.programName)).size).toBe(keeps.length);
  });

  it("a new workout put on the week, and a rename, reach every athlete's occurrences", async () => {
    const fake = g1Builder('athlete-weekdays');
    const saved = await fake.actions.saveWorkout({
      ...newWorkoutEmpty,
      programPublicId: p1,
      name: 'Mobility',
    });
    expect(saved.ok).toBe(true);
    const workoutPublicId = (saved as { workoutPublicId: string }).workoutPublicId;
    const days = structuredClone(fake.view().week);
    for (const k of [1, 3, 5] as const) days[k] = [...days[k], { workoutPublicId, label: '' }];
    expect(await fake.actions.saveWeek({ programPublicId: p1, days })).toEqual({ ok: true });
    expect(await fake.actions.renameProgram({ programPublicId: p1, name: 'Winter block' })).toEqual(
      { ok: true },
    );
    const occurrences = athlete(fake, athleteTwo)!.occurrences!;
    expect(occurrences.some((o) => o.workoutPublicId === workoutPublicId)).toBe(true);
    expect(new Set(occurrences.map((o) => o.programName))).toEqual(new Set(['Winter block']));
  });

  it("a copy onto the week and a workout's new name reach the occurrences", async () => {
    const fake = g1Builder('athlete-weekdays');
    const copied = await fake.actions.copyWorkout({
      clientId: newId(),
      workoutPublicId: W.heavyA,
      toProgramPublicId: p1,
      weekdays: [2],
      label: null,
      name: 'Heavy A copy',
    });
    const copyId = (copied as { workoutPublicId: string }).workoutPublicId;
    const copyIsDue = () =>
      athlete(fake, athleteTwo)!.occurrences!.some((o) => o.workoutPublicId === copyId);
    expect(copyIsDue()).toBe(true);
    expect(
      await fake.actions.saveWorkout({
        ...heavyADraft,
        programPublicId: p1,
        workoutPublicId: W.heavyB,
        name: 'Heavy B, long',
      }),
    ).toMatchObject({ ok: true });
    const occurrences = athlete(fake, athleteTwo)!.occurrences!;
    expect(occurrences.some((o) => o.workoutPublicId === copyId)).toBe(true);
    const heavyB = occurrences.filter((o) => o.workoutPublicId === W.heavyB);
    expect(heavyB.length).toBeGreaterThan(0);
    expect(new Set(heavyB.map((o) => o.name))).toEqual(new Set(['Heavy B, long']));
  });

  it('a seeded assignment ending today, with its weekday rows: Put on undoes both', async () => {
    const facts = pendingProgramFacts('athlete-weekdays');
    const ending = <T extends { lastDay: string | null }>(row: T) => ({ ...row, lastDay: TODAY });
    const two = facts[athleteTwo]!;
    const onP1 = two.assignments.find((a) => a.programPublicId === p1)!.assignmentId;
    facts[athleteTwo] = {
      ...two,
      assignments: two.assignments.map((a) => (a.assignmentId === onP1 ? ending(a) : a)),
      weekdays: two.weekdays.map((w) =>
        w.assignmentId === onP1 && w.lastDay === null ? ending(w) : w,
      ),
    };
    const program = structuredClone(
      PENDING_PROGRAM_VIEW_FIXTURES['athlete-weekdays'],
    ) as ProgramView;
    const shown = program.athletes.find((a) => a.profilePublicId === athleteTwo)!;
    shown.lastDay = TODAY;
    const fake = builder({ program, facts });
    await fake.actions.putOn({
      programPublicId: p1,
      profilePublicIds: [athleteTwo],
      from: TODAY,
      weekdays: [1, 3, 5],
    });
    expect(athlete(fake, athleteTwo)?.occurrences?.some((o) => o.onDay > TODAY)).toBe(true);
  });

  it("a copy into another program reaches that program's athletes' occurrences", async () => {
    const fake = g1Builder('occurrences-two-programs');
    const stretching = fixtureIds.program('p2');
    const copied = await fake.actions.copyWorkout({
      clientId: newId(),
      workoutPublicId: W.heavyA,
      toProgramPublicId: stretching,
      weekdays: [1],
      label: null,
    });
    const copyId = (copied as { workoutPublicId: string }).workoutPublicId;
    const copy = athlete(fake, athleteOne)?.occurrences?.filter(
      (o) => o.workoutPublicId === copyId,
    );
    expect(copy?.length).toBeGreaterThan(0);
    expect(new Set(copy?.map((o) => o.programName))).toEqual(new Set(['Stretching']));
  });

  it('a program ending today ranks after the one that stays (C37)', async () => {
    const fake = g1Builder('occurrences-two-programs');
    const today = () => athlete(fake, athleteOne)!.occurrences!.filter((o) => o.onDay === TODAY);
    expect(today()[0]?.programName).toBe(fake.view().name);
    await fake.actions.takeOff({ programPublicId: p1, profilePublicId: athleteOne });
    const names = today().map((o) => o.programName);
    expect(names).toContain(fake.view().name);
    expect(names.at(-1)).toBe(fake.view().name);
    expect(names[0]).toBe('Stretching');
  });

  it('an undone Take off puts the program back in its place (D41)', async () => {
    const fake = g1Builder('occurrences-two-programs');
    const first = () =>
      athlete(fake, athleteOne)!.occurrences!.find((o) => o.onDay === TODAY)?.programName;
    const before = first();
    await fake.actions.takeOff({ programPublicId: p1, profilePublicId: athleteOne });
    expect(first()).not.toBe(before);
    await fake.actions.putOn({
      programPublicId: p1,
      profilePublicIds: [athleteOne],
      from: TODAY,
      weekdays: [1],
    });
    expect(first()).toBe(before);
  });

  it('Put on ranks a new program ahead of a kept one ending today (C37)', async () => {
    const facts = pendingProgramFacts('athlete-weekdays');
    const adult = facts[adultOne]!;
    facts[adultOne] = {
      ...adult,
      assignments: adult.assignments.map((a) => ({ ...a, lastDay: TODAY })),
    };
    const program = structuredClone(
      PENDING_PROGRAM_VIEW_FIXTURES['athlete-weekdays'],
    ) as ProgramView;
    // The household lists the adult's program first, so by rank alone it would stay ahead.
    const kept = adult.programs[0]!;
    const programs = [
      { programPublicId: kept.programPublicId, name: kept.name, athletes: [] },
      ...programsList,
    ];
    const fake = builder({ program, facts, programs });
    await fake.actions.putOn({
      programPublicId: p1,
      profilePublicIds: [adultOne],
      from: TODAY,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
    });
    const names = athlete(fake, adultOne)!
      .occurrences!.filter((o) => o.onDay === TODAY)
      .map((o) => o.programName);
    expect(new Set(names).size).toBe(2);
    expect(names[0]).toBe(fake.view().name);
    expect(names.at(-1)).not.toBe(fake.view().name);
  });

  it('a copy into another program under a name its facts hold is name_taken', async () => {
    const fake = g1Builder('occurrences-two-programs');
    const stretching = fixtureIds.program('p2');
    const held = pendingProgramFacts('occurrences-two-programs')[athleteOne]!.programs.find(
      (p) => p.programPublicId === stretching,
    )!.workouts[0]!.name;
    const copy = {
      workoutPublicId: W.heavyA,
      toProgramPublicId: stretching,
      weekdays: [],
      label: null,
    };
    expect(await fake.actions.copyWorkout({ ...copy, clientId: newId(), name: held })).toEqual({
      ok: false,
      reason: PROGRAM_REFUSAL.name_taken,
    });
    expect(
      await fake.actions.copyWorkout({ ...copy, clientId: newId(), name: 'Heavy A, again' }),
    ).toMatchObject({ ok: true });
  });

  it('an undone Take off of a program in the middle puts it back between the same two, even after a repeat', async () => {
    const facts = pendingProgramFacts('athlete-weekdays');
    const own = facts[adultOne]!.programs[0]!;
    const one = facts[athleteOne]!;
    facts[athleteOne] = {
      ...one,
      programs: [
        { ...own, order: 0 },
        ...one.programs.map((p) => ({ ...p, order: p.order === null ? null : p.order + 1 })),
      ],
      assignments: [
        ...one.assignments,
        {
          assignmentId: newId(),
          programPublicId: own.programPublicId,
          from: '2026-11-09',
          lastDay: null,
        },
      ],
    };
    const program = structuredClone(
      PENDING_PROGRAM_VIEW_FIXTURES['athlete-weekdays'],
    ) as ProgramView;
    const fake = builder({ program, facts });
    const order = () =>
      fake
        .state()
        .facts![athleteOne]!.programs.filter((p) => p.order !== null)
        .sort((a, b) => a.order! - b.order!)
        .map((p) => p.programPublicId);
    const before = order();
    expect(before.indexOf(p1)).toBe(1);
    const takeOff = { programPublicId: p1, profilePublicId: athleteOne };
    await fake.actions.takeOff(takeOff);
    expect(await fake.actions.takeOff(takeOff)).toEqual({ ok: true, lastDay: TODAY });
    expect(order().at(-1)).toBe(p1);
    await fake.actions.putOn({
      programPublicId: p1,
      profilePublicIds: [athleteOne],
      from: TODAY,
      weekdays: [1],
    });
    expect(order()).toEqual(before);
  });

  it('Take off then Put on leaves a Change days made today alone', async () => {
    const fake = g1Builder('athlete-weekdays');
    const before = athlete(fake, athleteOne)?.days;
    await fake.actions.takeOff({ programPublicId: p1, profilePublicId: athleteOne });
    await fake.actions.putOn({
      programPublicId: p1,
      profilePublicIds: [athleteOne],
      from: TODAY,
      weekdays: [1],
    });
    expect(athlete(fake, athleteOne)?.days).toEqual(before);
  });

  it('a Take off ending today, then a Put on that undoes it, keeps the weekdays', async () => {
    const fake = g1Builder('athlete-weekdays');
    const before = athlete(fake, athleteTwo)?.days;
    expect(
      await fake.actions.takeOff({ programPublicId: p1, profilePublicId: athleteTwo }),
    ).toEqual({ ok: true, lastDay: TODAY });
    expect(
      await fake.actions.putOn({
        programPublicId: p1,
        profilePublicIds: [athleteTwo],
        from: TODAY,
        weekdays: [1, 3, 5],
      }),
    ).toEqual({ ok: true });
    expect(athlete(fake, athleteTwo)?.days).toEqual(before);
    expect(athlete(fake, athleteTwo)?.occurrences).toContainEqual(
      expect.objectContaining({ workoutPublicId: W.heavyA, onDay: addDays(TODAY, 2) }),
    );
  });

  it('a start dated today with a set logged under it ends today; with none it is removed (control)', async () => {
    const withSet = pendingProgramFacts('athlete-weekdays');
    const p1Set = { programPublicId: p1, workoutPublicId: W.morningHabits, day: TODAY };
    withSet[adultOne] = { ...withSet[adultOne]!, sets: [...withSet[adultOne]!.sets, p1Set] };
    for (const [facts, lastDay] of [
      [withSet, TODAY],
      [pendingProgramFacts('athlete-weekdays'), null],
    ] as const) {
      const fake = builder({
        program: structuredClone(PENDING_PROGRAM_VIEW_FIXTURES['athlete-weekdays']) as ProgramView,
        facts,
      });
      const putOn = { programPublicId: p1, profilePublicIds: [adultOne], from: TODAY };
      await fake.actions.putOn({ ...putOn, weekdays: [1, 3] });
      expect(
        await fake.actions.takeOff({ programPublicId: p1, profilePublicId: adultOne }),
      ).toEqual({ ok: true, lastDay });
    }
  });

  it('Put on keeps its weekdays in the facts, so the re-read has days', async () => {
    const fake = g1Builder('athlete-weekdays');
    expect(
      await fake.actions.putOn({
        programPublicId: p1,
        profilePublicIds: [adultOne],
        from: TODAY,
        weekdays: [1, 3],
      }),
    ).toEqual({ ok: true });
    expect(athlete(fake, adultOne)?.days).toEqual({ weekdays: [1, 3], from: TODAY });
  });

  it('a FAM-1 fixture, which has no facts, answers a move and a Change days not_found', async () => {
    const fake = builder();
    expect(await fake.actions.moveWorkout(moveOf(athleteOne, W.heavyA, TODAY, TOMORROW))).toEqual({
      ok: false,
      reason: PROGRAM_REFUSAL.not_found,
    });
    expect(await fake.actions.changeDays(changeDays(athleteOne, [1]))).toEqual({
      ok: false,
      reason: PROGRAM_REFUSAL.not_found,
    });
  });
});

describe('the fake SetupActions: the table, in order (P61)', () => {
  const setup = (state: FakeSetupState) => createFakeSetupActions(state).actions;
  const input = (clientId = newId()) => ({
    clientId,
    name: 'Home',
    audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
  });

  it('the first setup makes the household; its retry is the identical first result', async () => {
    const actions = setup({ member: false, admission: 'create' });
    const first = input();
    expect(await actions.setupHousehold(first)).toEqual(SETUP_RESULTS.created);
    expect(await actions.setupHousehold(first)).toEqual(SETUP_RESULTS.created);
    // Another clientId from the member it made is `existed`.
    expect(await actions.setupHousehold(input())).toEqual(SETUP_RESULTS.existing);
  });

  it('a member calling again is existed: true', async () => {
    expect(
      await setup({ member: true, admission: 'admission_used' }).setupHousehold(input()),
    ).toEqual(SETUP_RESULTS.existing);
  });

  it.each(SETUP_REFUSALS)('no usable admission (%s) is not_linked', async (admission) => {
    expect(await setup({ member: false, admission }).setupHousehold(input())).toEqual(
      SETUP_RESULTS.notLinked,
    );
  });

  it("another household's clientId is not_found with a create admission, which stays usable", async () => {
    const used = newId();
    const actions = setup({ member: false, admission: 'create', usedElsewhere: [used] });
    expect(await actions.setupHousehold(input(used))).toEqual(SETUP_RESULTS.notFound);
    expect(await actions.setupHousehold(input())).toEqual(SETUP_RESULTS.created);
  });

  it("another household's clientId is not_linked with none, and existed for a member", async () => {
    const used = newId();
    expect(
      await setup({
        member: false,
        admission: 'no_admission',
        usedElsewhere: [used],
      }).setupHousehold(input(used)),
    ).toEqual(SETUP_RESULTS.notLinked);
    expect(
      await setup({
        member: true,
        admission: 'admission_used',
        usedElsewhere: [used],
      }).setupHousehold(input(used)),
    ).toEqual(SETUP_RESULTS.existing);
  });

  it.each(['create', ...SETUP_REFUSALS] as const)(
    'a page older than the 13+ statement is statement_outdated, whatever the admission (%s)',
    async (admission) => {
      const used = newId();
      const actions = setup({
        member: false,
        admission,
        usedElsewhere: [used],
        statementOutdated: true,
      });
      const outdated = { ok: false, reason: SETUP_PUBLIC_REFUSAL.statement_outdated };
      expect(await actions.setupHousehold(input())).toEqual(outdated);
      // Before the used-elsewhere check too, as the writer has it.
      expect(await actions.setupHousehold(input(used))).toEqual(outdated);
    },
  );

  it('a member on an old page is existed: the statement is asked of a new household only', async () => {
    // The replay's half (the first answer kept across a wording change) is `db:verify`'s: this
    // fake's state is seeded, so no call sequence reaches it.
    expect(
      await setup({
        member: true,
        admission: 'admission_used',
        statementOutdated: true,
      }).setupHousehold(input()),
    ).toEqual(SETUP_RESULTS.existing);
  });

  it('a body with no 13+ statement is invalid', async () => {
    const { audienceStatement: _dropped, ...noTick } = input();
    expect(
      await setup({ member: false, admission: 'create' }).setupHousehold(noTick as never),
    ).toEqual({ ok: false, reason: SETUP_PUBLIC_REFUSAL.invalid });
  });

  it('a name the schema refuses is invalid, and a failing call is the named retry', async () => {
    const fake = createFakeSetupActions({ member: false, admission: 'create' });
    expect(await fake.actions.setupHousehold({ ...input(), name: '' })).toEqual({
      ok: false,
      reason: 'invalid',
    });
    fake.failNext();
    expect(await fake.actions.setupHousehold(input())).toEqual(SETUP_RESULTS.retry);
  });
});

/**
 * Chunk 0 PR 13, P78–P81: the day fake's `unticked`, its replay answers and its origins, each from
 * a named start and action, and each with a control. After every path the whole plan parses, so an
 * `unticked` left beside `logged` fails here.
 */
describe('the fake DayActions: un-ticked sets, replays and origins (P78–P81)', () => {
  const { typed, prescribed } = VALUE_ORIGIN;
  const primary = QUANTITY_SLOT.primary;
  const sec = (value: number) => ({ slot: primary, unit: 'sec' as const, value });
  const NECK = 'Neck bridge';
  const parses = (plan: DayPlan) => expect(dayPlanSchema.safeParse(plan).success).toBe(true);
  const rowOf = (plan: DayPlan, name: string, set: number) => {
    const row = itemOf(plan, name).item.rows.find((r) => r.set === set);
    if (!row) throw new Error(`no set ${set} on ${name}`);
    return row;
  };
  /** A ✓ on one set of an item, sending `values`. */
  const tickSet = (plan: DayPlan, name: string, set: number, values: RowWrite['values']) => ({
    ...tick(plan, name),
    set,
    values,
  });
  const address = (plan: DayPlan) => ({ profilePublicId: plan.profilePublicId, day: plan.day });

  /** `unticked-set`'s world with its Neck set 1 never un-ticked: the fixture's logged neighbour. */
  const neverUnticked = () => {
    const plan = structuredClone(PENDING_DAY_PLAN_FIXTURES['unticked-set']) as DayPlan;
    delete rowOf(plan, NECK, 1).unticked;
    // Nothing un-ticked, so no entry behind the set either.
    const seed = pendingDaySeed('unticked-set');
    delete seed.hidden;
    let latest = plan;
    const fake = createFakeDayActions(plan, (next) => void (latest = next), seed);
    return { ...fake, start: plan, plan: () => latest };
  };

  it('P81 `unticked-set`: ✓ the Neck set 1 at 30 sec, un-tick it, and the row is the fixture’s', async () => {
    const { actions, start, plan } = neverUnticked();
    const made = succeeded(
      await actions.logRow(tickSet(start, NECK, 1, { quantities: [sec(30)] })),
    );
    succeeded(await actions.untickRow({ ...address(start), entryPublicId: made.entryPublicId }));
    expect(rowOf(plan(), NECK, 1)).toEqual(
      rowOf(PENDING_DAY_PLAN_FIXTURES['unticked-set'], NECK, 1),
    );
    parses(plan());
  });

  it('a ✓ over the un-ticked set sending the held number keeps its origin; an empty one is the prescription’s', async () => {
    // The held origin is one a fresh derive cannot make (`copied`, from set 1, never-copy), so a
    // fake that ignored the held row would answer `typed` and fail (K1).
    const held: ValueOrigins = {
      quantities: [{ slot: primary, origin: VALUE_ORIGIN.copied, set: 1, noCopy: true }],
    };
    const cases: Array<[RowWrite['values'], ValueOrigins, number]> = [
      [{ quantities: [sec(30)] }, held, 30],
      // Control: nothing sent fills from the prescription, which is also 30 sec, but `prescribed`.
      [{ quantities: [] }, { quantities: [{ slot: primary, origin: prescribed }] }, 30],
      // Control: a number other than the held one is the client's own: `typed`, the mark gone.
      [{ quantities: [sec(35)] }, { quantities: [{ slot: primary, origin: typed }] }, 35],
    ];
    for (const [values, origins, seconds] of cases) {
      const fake = g1Day('unticked-set', (p) => {
        rowOf(p, NECK, 1).unticked!.origins = structuredClone(held);
      });
      const start = PENDING_DAY_PLAN_FIXTURES['unticked-set'];
      succeeded(await fake.actions.logRow(tickSet(start, NECK, 1, values)));
      const row = rowOf(fake.plan(), NECK, 1);
      expect(row.logged?.values).toEqual({ quantities: [sec(seconds)] });
      expect(row.logged?.origins).toEqual(origins);
      expect(row.unticked).toBeUndefined();
      parses(fake.plan());
    }
  });

  it('P78: an un-tick of an added set leaves no `unticked`, it leaves the list (invariant 13)', async () => {
    const { actions, plan } = day(heavyASupersets);
    const { item } = itemOf(heavyASupersets, 'DB bench press');
    const added = item.prescribedSets! + 1;
    const made = succeeded(
      await actions.logRow(
        tickSet(heavyASupersets, 'DB bench press', added, { reps: 8, quantities: [lb(25)] }),
      ),
    );
    succeeded(
      await actions.untickRow({ ...address(heavyASupersets), entryPublicId: made.entryPublicId }),
    );
    expect(itemOf(plan(), 'DB bench press').item.rows.some((r) => r.set === added)).toBe(false);
    // Control: a prescribed set keeps its row, with what it held.
    const set1 = succeeded(
      await actions.logRow(tickSet(plan(), 'DB bench press', 1, { reps: 6, quantities: [lb(30)] })),
    );
    succeeded(
      await actions.untickRow({ ...address(heavyASupersets), entryPublicId: set1.entryPublicId }),
    );
    expect(rowOf(plan(), 'DB bench press', 1)).toMatchObject({
      logged: null,
      unticked: {
        values: { reps: 6, quantities: [lb(30)] },
        origins: { reps: { origin: typed }, quantities: [{ slot: primary, origin: typed }] },
      },
    });
    parses(plan());
  });

  /**
   * `origins-and-marked-weight`'s Morning habits with Push-ups and Neck bridge's prescriptions
   * removed: two items of logged rows only, as the read lists a removed prescription.
   */
  const twoRemoved = () => {
    const plan = structuredClone(PENDING_DAY_PLAN_FIXTURES['origins-and-marked-weight']) as DayPlan;
    for (const name of ['Push-ups', NECK]) {
      const { item } = itemOf(plan, name);
      Object.assign(item, {
        prescriptionPublicId: null,
        prescribedSets: null,
        target: { reps: null, quantities: [] },
        notes: null,
      });
    }
    parses(plan);
    return plan;
  };
  const namesIn = (plan: DayPlan, workout: string) =>
    plan.workouts.find((w) => w.name === workout)!.items.map((i) => i.name);

  it('P78: a removed prescription’s row leaves on un-tick, its item with its last row, and both come back in order', async () => {
    const start = twoRemoved();
    const { actions, plan } = day(start);
    const order = namesIn(start, 'Morning habits');
    const progress = { ...itemOf(start, NECK).workout.progress };
    const hiddenAts: Array<{ entryPublicId: string; hiddenAt: string }> = [];
    // Neck bridge first, then Push-ups: each item's every row.
    for (const name of [NECK, 'Push-ups']) {
      for (const row of itemOf(start, name).item.rows) {
        const { entryPublicId } = row.logged!;
        const gone = succeeded(await actions.untickRow({ ...address(start), entryPublicId }));
        hiddenAts.push({ entryPublicId, hiddenAt: gone.hiddenAt! });
      }
    }
    expect(namesIn(plan(), 'Morning habits')).toEqual(
      order.filter((n) => n !== NECK && n !== 'Push-ups'),
    );
    expect(itemOf(plan(), 'Vest weight').workout.progress).toEqual(progress);
    parses(plan());
    // Re-ticked in the order they were dropped: each item returns to its own place, not the end.
    for (const handle of hiddenAts) {
      succeeded(await actions.retickRow({ ...address(start), ...handle }));
    }
    expect(namesIn(plan(), 'Morning habits')).toEqual(order);
    expect(itemOf(plan(), NECK).item.rows).toEqual(itemOf(start, NECK).item.rows);
    expect(itemOf(plan(), NECK).workout.progress).toEqual(progress);
    parses(plan());
    // And it can be un-ticked again.
    const again = itemOf(start, NECK).item.rows[0]!.logged!.entryPublicId;
    succeeded(await actions.untickRow({ ...address(start), entryPublicId: again }));
    parses(plan());
  });

  it('P79: a replay answers the first answer, then `applied: false` once amended, and `own_hidden` while hidden', async () => {
    const { actions, plan } = day(heavyASupersets);
    const write = tickSet(heavyASupersets, 'DB bench press', 1, { reps: 8, quantities: [lb(25)] });
    const first = succeeded(await actions.logRow(write));
    // Unchanged: the identical first answer, no `applied`.
    expect(await actions.logRow(write)).toEqual(first);
    const amend = { profilePublicId: write.profilePublicId, entryPublicId: first.entryPublicId };
    succeeded(await actions.amendRow({ ...amend, values: { reps: 6, quantities: [lb(25)] } }));
    expect(await actions.logRow(write)).toEqual({
      ok: true,
      entryPublicId: first.entryPublicId,
      values: { reps: 6, quantities: [lb(25)] },
      applied: false,
    });
    // An amend back to the first numbers is still an amend: the flag stays (A→B→A).
    succeeded(await actions.amendRow({ ...amend, values: { reps: 8, quantities: [lb(25)] } }));
    expect(await actions.logRow(write)).toMatchObject({ applied: false });
    // Hidden comes first.
    const gone = succeeded(
      await actions.untickRow({ ...address(heavyASupersets), entryPublicId: first.entryPublicId }),
    );
    expect(await actions.logRow(write)).toEqual({ ok: false, reason: ROW_REFUSAL.own_hidden });
    // A re-tick leaves the flag.
    succeeded(
      await actions.retickRow({
        ...address(heavyASupersets),
        entryPublicId: first.entryPublicId,
        hiddenAt: gone.hiddenAt!,
      }),
    );
    expect(await actions.logRow(write)).toMatchObject({ applied: false });
    parses(plan());
  });

  it('P79 control: a revive is the entry’s new ✓, so an amend before it is not "since" it', async () => {
    const { actions } = day(heavyASupersets);
    const write = tickSet(heavyASupersets, 'DB bench press', 1, { reps: 8, quantities: [lb(25)] });
    const first = succeeded(await actions.logRow(write));
    const { entryPublicId } = first;
    succeeded(
      await actions.amendRow({
        profilePublicId: write.profilePublicId,
        entryPublicId,
        values: { reps: 6, quantities: [lb(25)] },
      }),
    );
    succeeded(await actions.untickRow({ ...address(heavyASupersets), entryPublicId }));
    const revive = { ...write, clientId: newId(), values: { reps: 7, quantities: [lb(25)] } };
    const revived = succeeded(await actions.logRow(revive));
    expect(revived.entryPublicId).toBe(entryPublicId);
    const again = await actions.logRow(revive);
    expect(again).toEqual(revived);
    expect(again).not.toHaveProperty('applied');
  });

  it('P81 `ROW_RESULTS.replayed`: the seeded hidden 1101 revived under C, amended to 45, then C replayed', async () => {
    const start = PENDING_DAY_PLAN_FIXTURES['unticked-set'];
    const { actions, plan } = g1Day('unticked-set');
    const write = tickSet(start, NECK, 1, { quantities: [sec(30)] });
    const revived = succeeded(await actions.logRow(write));
    expect(revived.entryPublicId).toBe(fixtureIds.entry(1101));
    // Control: before the amend, the replay is the first answer.
    expect(await actions.logRow(write)).toEqual(revived);
    succeeded(
      await actions.amendRow({
        profilePublicId: start.profilePublicId,
        entryPublicId: revived.entryPublicId,
        values: { quantities: [sec(45)] },
      }),
    );
    expect(await actions.logRow(write)).toEqual(ROW_RESULTS.replayed);
    parses(plan());
  });

  it('`ROW_RESULTS.staleChange`: 1101 at 30, changed to 35 elsewhere, then to 45 from a screen showing 30', async () => {
    const start = PENDING_DAY_PLAN_FIXTURES['unticked-set'];
    const { actions, plan } = g1Day('unticked-set');
    const at30 = { quantities: [sec(30)] };
    const { entryPublicId } = succeeded(await actions.logRow(tickSet(start, NECK, 1, at30)));
    const { profilePublicId } = start;
    const change = (n: number) => ({
      profilePublicId,
      entryPublicId,
      values: { quantities: [sec(n)] },
      seenValues: at30,
    });
    succeeded(await actions.amendRow(change(35)));
    const before = structuredClone(plan());
    expect(await actions.amendRow(change(45))).toEqual(ROW_RESULTS.staleChange);
    expect(plan()).toEqual(before);
  });

  it('P81 `origins-and-marked-weight`: a ✓ derives typed and prescribed; an amend of one field leaves the other origins and the mark', async () => {
    const start = PENDING_DAY_PLAN_FIXTURES['origins-and-marked-weight'];
    const { actions, plan } = g1Day('origins-and-marked-weight');
    // Set 1 is logged: `slot_taken`, so the ✓ goes on set 3, sending only the weight.
    expect(
      await actions.logRow(tickSet(start, 'DB bench press', 1, { quantities: [lb(27.5)] })),
    ).toEqual({ ok: false, reason: ROW_REFUSAL.slot_taken });
    succeeded(
      await actions.logRow(tickSet(start, 'DB bench press', 3, { quantities: [lb(27.5)] })),
    );
    expect(rowOf(plan(), 'DB bench press', 3).logged?.origins).toEqual({
      reps: { origin: prescribed },
      quantities: [{ slot: primary, origin: typed }],
    });
    // Set 2 carries copied numbers and the never-copy mark: change only its reps.
    const set2 = rowOf(start, 'DB bench press', 2).logged!;
    succeeded(
      await actions.amendRow({
        profilePublicId: start.profilePublicId,
        entryPublicId: set2.entryPublicId,
        values: { reps: (set2.values.reps ?? 0) + 1, quantities: set2.values.quantities },
      }),
    );
    expect(rowOf(plan(), 'DB bench press', 2).logged?.origins).toEqual({
      reps: { origin: typed },
      quantities: set2.origins!.quantities,
    });
    // Control: every other row's origins are the fixture's.
    for (const set of [1]) {
      expect(rowOf(plan(), 'DB bench press', set).logged?.origins).toEqual(
        rowOf(start, 'DB bench press', set).logged?.origins,
      );
    }
    expect(rowOf(plan(), 'Pull-up', 1).logged?.origins).toEqual(
      rowOf(start, 'Pull-up', 1).logged?.origins,
    );
    parses(plan());
  });
});
