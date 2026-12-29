import {
  DEFAULT_TRACKING_TYPE,
  emptyWeek,
  hasStarted,
  isPlainDecimal,
  MONDAY_FIRST,
  originOf,
  PLAIN_DECIMAL,
  programsByStay,
  QUANTITY_SLOT,
  quantityText,
  LATE_GRACE_MS,
  publicSetupRefusal,
  READ_VALUE_ORIGIN,
  SETUP_PUBLIC_REFUSAL,
  SETUP_REFUSALS,
  showsOnlyLogged,
  STARTER_SLUG,
  SURE_GRACE_MS,
  slotQuantity,
  supersetLabels,
  TRACKING_TYPE,
  type AddExtra,
  type AudienceStatementVersion,
  type ChangeDays,
  type ChangeDaysResult,
  type CopyStarter,
  type CopyStarterResult,
  type DayExtra,
  type DayItem,
  type DayPlan,
  type DayRow,
  type DayWorkout,
  type ExtraResult,
  type MoveReason,
  type MoveWorkout,
  type MoveWorkoutResult,
  type ProgramList,
  type ProgramResult,
  type ProgramListEntry,
  type ProgramView,
  type ReadValueOrigin,
  type RemoveExtra,
  type RenameHousehold,
  type RenameHouseholdResult,
  type RestoreExtra,
  type RowResult,
  type RowValues,
  type SetupHousehold,
  type SetupPublicRefusal,
  type SetupResult,
  type StarterSlug,
  type Superset,
  type TrackingType,
  type TransportRefusal,
  type ValueOrigins,
  type WeekDraft,
  type Weekday,
} from '@mat-plan/shared';
import {
  everyTypeOnce,
  familyProgram,
  heavyADraft,
  heavyASupersets,
  programsList,
  programView,
  todayThreeProgramsOneEnding,
  DAY_PLAN_FIXTURE_SOURCES,
} from '@mat-plan/shared/program/fixtures';
// Its own subpath, never the root barrel: no screen reads another build's day yet, and the barrel
// is client JavaScript on every route that imports it.
import { tolerantDayPlanSchema } from '@mat-plan/shared/program/tolerant';
import {
  HOUSEHOLD_NAME_MAX,
  LOOK_AHEAD_DAYS,
  MAX_MOVED_ONTO_DAY,
  MISSED_MOVE_WINDOW_DAYS,
  MOVE_AHEAD_DAYS,
  MOVE_REASON,
  MOVE_REASON_LABELS,
  MOVE_REASONS,
  RENAME_HOUSEHOLD_REFUSAL,
  RENAME_HOUSEHOLD_REFUSALS,
  type RenameHouseholdRefusal,
} from '@mat-plan/shared/values';
import { describe, expect, expectTypeOf, it } from 'vitest';

/**
 * The contract's shared helpers and types, as a lane imports them: from `@mat-plan/shared`, the
 * root barrel a `'use client'` component may read (FAM-1 contract change C1).
 *
 * ⚠️ **The type assertions are proven by `pnpm typecheck`, not by the test run.** `packages/shared`
 * has no typecheck project of its own, so a type test beside the shapes would check nothing; this
 * file is in `apps/web`, whose `tsc` reads it. The values are checked at run time as usual.
 */

describe('the day’s row types', () => {
  it('names each part of a DayPlan as the type DayPlan holds there', () => {
    expectTypeOf<DayWorkout>().toEqualTypeOf<DayPlan['workouts'][number]>();
    expectTypeOf<DayItem>().toEqualTypeOf<DayPlan['workouts'][number]['items'][number]>();
    expectTypeOf<DayRow>().toEqualTypeOf<
      DayPlan['workouts'][number]['items'][number]['rows'][number]
    >();

    // And a fixture's parts are those types, with nothing cast.
    const workout: DayWorkout = everyTypeOnce.workouts[0];
    const item: DayItem = workout.items[0];
    const row: DayRow | undefined = item.rows[0];
    expect(workout.items).toContain(item);
    expect(row === undefined || item.rows.includes(row)).toBe(true);
  });

  it('lets a logged row carry its origins, read through originOf (Beta 1 K4, K5)', () => {
    type Logged = NonNullable<DayRow['logged']>;
    expectTypeOf<Logged['origins']>().toEqualTypeOf<ValueOrigins | undefined>();
    expectTypeOf<NonNullable<DayRow['unticked']>['origins']>().toEqualTypeOf<
      ValueOrigins | undefined
    >();
    expectTypeOf(originOf).returns.toEqualTypeOf<ReadValueOrigin>();
    // A FAM-1 row has no origins, and reads `unknown`.
    const logged: Logged | null | undefined = everyTypeOnce.workouts[0].items[0].rows[0]?.logged;
    expect(originOf(logged?.origins, 'reps')).toBe(READ_VALUE_ORIGIN.unknown);
  });

  it('reads another build’s day as a DayPlan (chunk 0 plan, assumption A4)', () => {
    expectTypeOf(tolerantDayPlanSchema.parse).returns.toEqualTypeOf<DayPlan>();
    const day: DayPlan = tolerantDayPlanSchema.parse(everyTypeOnce);
    expect(day).toEqual(everyTypeOnce);
  });
});

describe('Beta 1’s extras and starter, from the root barrel (chunk 0 plan, PR 2)', () => {
  it('names an extra as a day lists it, and the day holds a list of them', () => {
    expectTypeOf<DayPlan['extras']>().toEqualTypeOf<DayExtra[] | undefined>();
    // A FAM-1 day has none: the field is optional until chunk 2w produces it.
    expect(everyTypeOnce.extras).toBeUndefined();
  });

  it('types the three extra writes and the starter’s, with results of their own', () => {
    expectTypeOf<AddExtra>().toHaveProperty('itemPublicId').toEqualTypeOf<string>();
    expectTypeOf<RemoveExtra>().toEqualTypeOf<RestoreExtra>();
    expectTypeOf<CopyStarter>().toEqualTypeOf<{ clientId: string }>();
    expectTypeOf<Extract<ExtraResult, { ok: true }>>().not.toHaveProperty('values');
    // The starter's answer is a program write's answer: its schema and `ProgramResult` agree.
    // Each assignable to the other: `ProgramResult` is an intersection, `z.infer` a flat object.
    type StarterAnswer = ProgramResult<{ programPublicId: string; existed: boolean }>;
    expectTypeOf<CopyStarterResult>().toExtend<StarterAnswer>();
    expectTypeOf<StarterAnswer>().toExtend<CopyStarterResult>();
    expectTypeOf<Extract<CopyStarterResult, { ok: true }>>()
      .toHaveProperty('existed')
      .toEqualTypeOf<boolean>();
    // `applied` is present and false (a losing write, a replay after an amend), or absent (P11).
    expectTypeOf<Extract<RowResult, { ok: true }>['applied']>().toEqualTypeOf<false | undefined>();
    const replayed: RowResult = {
      ok: true,
      entryPublicId: 'x',
      values: { quantities: [] },
      applied: false,
    };
    expect(replayed.ok).toBe(true);
  });
});

describe('household setup and the soft notes, from the root barrel (chunk 0 plan, PR 3)', () => {
  it('types setup’s input and K13’s answers, `joined` reserved', () => {
    expectTypeOf<SetupHousehold>().toEqualTypeOf<{
      clientId: string;
      name: string;
      audienceStatement: AudienceStatementVersion;
    }>();
    type Success = Extract<SetupResult, { ok: true }>;
    expectTypeOf<Success['existed']>().toEqualTypeOf<boolean>();
    expectTypeOf<Success['joined']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<
      Extract<SetupResult, { ok: false }>['reason']
    >().toEqualTypeOf<SetupPublicRefusal>();
    // A transport's refusal is a valid setup answer, as it is a program and a row answer.
    expectTypeOf<TransportRefusal>().toExtend<SetupResult>();
  });

  it('shows a client one word for every admission state', () => {
    for (const reason of SETUP_REFUSALS) {
      expect(publicSetupRefusal(reason)).toBe(SETUP_PUBLIC_REFUSAL.not_linked);
    }
  });

  it('imports the setup name’s limit from the values subpath, and names the graces and the starter', () => {
    expect(HOUSEHOLD_NAME_MAX).toBeGreaterThan(0);
    expect([SURE_GRACE_MS, LATE_GRACE_MS].every((ms) => ms > 0)).toBe(true);
    const slug: StarterSlug = STARTER_SLUG.daily_five;
    expect(STARTER_SLUG[slug]).toBe(slug);
  });
});

describe('renaming a group, from the root barrel and the values subpath (GROUP-1 PR 1)', () => {
  it('types the rename’s two names, no group id, and an answer only `stale` adds to', () => {
    expectTypeOf<RenameHousehold>().toEqualTypeOf<{ name: string; seenName: string }>();
    expectTypeOf<Extract<RenameHouseholdResult, { ok: true }>>().toEqualTypeOf<{ ok: true }>();
    type Stale = Extract<RenameHouseholdResult, { reason: 'stale' }>;
    expectTypeOf<Stale['current']>().toEqualTypeOf<string>();
    expectTypeOf<
      Extract<RenameHouseholdResult, { ok: false }>['reason']
    >().toEqualTypeOf<RenameHouseholdRefusal>();
    expectTypeOf<TransportRefusal>().toExtend<RenameHouseholdResult>();
  });

  it('imports the words a client form routes by from the values subpath', () => {
    expect(RENAME_HOUSEHOLD_REFUSALS).toContain(RENAME_HOUSEHOLD_REFUSAL.not_owner);
  });
});

describe('the builder’s named types and constants', () => {
  it('names one entry of the Programs list as the type the list holds', () => {
    expectTypeOf<ProgramListEntry>().toEqualTypeOf<ProgramList[number]>();
    // A screen handed one program takes an entry of the fixture as it is.
    const program: ProgramListEntry = programsList[0];
    expect(programsList).toContain(program);
    expect(Object.keys(program).sort()).toEqual(['athletes', 'name', 'programPublicId']);
  });

  it('hands a week editor an empty week as the type a WeekDraft holds', () => {
    expectTypeOf(emptyWeek()).toEqualTypeOf<WeekDraft['days']>();
    // And a week of something else, where a caller names its slot.
    expectTypeOf(emptyWeek<{ wid: string }>()).toEqualTypeOf<
      Record<Weekday, Array<{ wid: string }>>
    >();
    const days: WeekDraft['days'] = emptyWeek();
    expect(Object.keys(days)).toHaveLength(7);
  });

  it('gets a program page from a fixture world, with a week saveWeek takes (C27)', () => {
    const { world } = DAY_PLAN_FIXTURE_SOURCES['today-two-programs'];
    expectTypeOf(programView).returns.toEqualTypeOf<ProgramView>();
    const days: WeekDraft['days'] = programView(world, 'p1').week;
    expect(Object.keys(days)).toHaveLength(7);
  });

  it('types the default tracking type as a tracking type, not a string', () => {
    expectTypeOf(DEFAULT_TRACKING_TYPE).toEqualTypeOf<TrackingType>();
    expect(DEFAULT_TRACKING_TYPE).toBe(TRACKING_TYPE.weight_reps);
  });
});

describe('the helpers, with the arguments the lanes pass', () => {
  it('slotQuantity takes a day’s item and hands back the list’s own quantity type', () => {
    const item: DayItem = everyTypeOnce.workouts[0].items[0];
    const logged: RowValues = {
      quantities: [{ slot: QUANTITY_SLOT.primary, unit: 'min', value: 5 }],
    };
    // A row's values keep their type (`value: number`); a prescription's keep theirs (`| null`).
    expectTypeOf(slotQuantity(item, logged.quantities)).toEqualTypeOf<
      RowValues['quantities'][number] | null
    >();
    expectTypeOf(slotQuantity(item, item.target.quantities)).toEqualTypeOf<
      DayItem['target']['quantities'][number] | null
    >();
    expect(slotQuantity({ trackingType: TRACKING_TYPE.duration }, logged.quantities)).toBe(
      logged.quantities[0],
    );
  });

  it('quantityText takes a logged quantity’s value and unit', () => {
    const logged: RowValues['quantities'][number] = {
      slot: QUANTITY_SLOT.primary,
      unit: 'sec',
      value: 30,
    };
    expectTypeOf(quantityText(logged.value, logged.unit)).toEqualTypeOf<string>();
    expect(quantityText(logged.value, logged.unit)).toBe('30 s');
  });

  it('hasStarted takes a program page’s athlete and its today', () => {
    const view: ProgramView = familyProgram;
    expectTypeOf(hasStarted).toBeCallableWith(view.athletes[0], view.today);
    expect(view.athletes.every((athlete) => hasStarted(athlete, view.today))).toBe(true);
  });

  it('supersetLabels takes the items each screen has, and answers a label or null for each', () => {
    // The day page's items, the editor's draft items, and the editor's own card shape (a superset
    // and a rest) all fit: it reads `superset` and nothing else.
    const card: { superset: Superset; restAfter: string | null }[] = heavyADraft.items.map(
      ({ superset, restAfter }) => ({ superset, restAfter }),
    );
    expectTypeOf(supersetLabels(card)).toEqualTypeOf<(string | null)[]>();
    expectTypeOf(supersetLabels).toBeCallableWith(heavyADraft.items);
    expectTypeOf(supersetLabels).toBeCallableWith(heavyASupersets.workouts[0].items);
    expect(supersetLabels(card)).toEqual(supersetLabels(heavyADraft.items));
  });

  it('isPlainDecimal takes a field’s text; PLAIN_DECIMAL is the pattern itself', () => {
    expectTypeOf(isPlainDecimal).toEqualTypeOf<(text: string) => boolean>();
    expectTypeOf(PLAIN_DECIMAL).toEqualTypeOf<RegExp>();
    const typed = ' 5.5 '.trim();
    expect(isPlainDecimal(typed)).toBe(PLAIN_DECIMAL.test(typed));
  });

  it('showsOnlyLogged takes a day plan, or just its two flags (C23)', () => {
    expectTypeOf(showsOnlyLogged).toBeCallableWith(everyTypeOnce);
    expectTypeOf(showsOnlyLogged).toBeCallableWith({ writable: false, future: false });
    expectTypeOf(showsOnlyLogged(everyTypeOnce)).toEqualTypeOf<boolean>();
    expect(showsOnlyLogged(everyTypeOnce)).toBe(false);
  });

  it('programsByStay takes a plan’s current programs and hands back their own type', () => {
    type Current = DayPlan['currentPrograms'][number];
    const plan: DayPlan = todayThreeProgramsOneEnding;
    expectTypeOf(programsByStay(plan.currentPrograms)).toEqualTypeOf<{
      staying: Current[];
      ending: Current[];
    }>();
    // A caller's own rows keep their fields: the Program order dialog's, say, with a place.
    const rows = plan.currentPrograms.map((program, place) => ({ ...program, place }));
    expectTypeOf(programsByStay(rows).staying).toEqualTypeOf<typeof rows>();
    expectTypeOf(programsByStay(rows).ending).items.toHaveProperty('place').toEqualTypeOf<number>();
    // A frozen list is taken as it is.
    expectTypeOf(programsByStay).toBeCallableWith(Object.freeze([...plan.currentPrograms]));
    // A list that cannot carry the flag is refused: `programs` is the day's, not the current ones.
    // @ts-expect-error `DayPlan.programs` has no `endsToday`, so every one would read as staying.
    programsByStay(plan.programs);
    const { staying, ending } = programsByStay(plan.currentPrograms);
    expect([staying.length, ending.length]).toEqual([2, 1]);
    expect(rows.find((row) => row.endsToday)?.place).toBe(2);
  });

  it('MONDAY_FIRST is weekdays, so each one indexes a program’s week', () => {
    expectTypeOf(MONDAY_FIRST).toEqualTypeOf<readonly Weekday[]>();
    const view: ProgramView = familyProgram;
    expect(MONDAY_FIRST.map((weekday) => view.week[weekday].length)).toHaveLength(7);
  });
});

describe('moves and Change days, from the root barrel (chunk 0 plan, PR 5)', () => {
  it('types the two writes, their receipts as program answers, and the reads they leave', () => {
    expectTypeOf<MoveWorkout>().toHaveProperty('firstDueDay').toEqualTypeOf<string>();
    expectTypeOf<MoveWorkout['reason']>().toEqualTypeOf<MoveReason | undefined>();
    expectTypeOf<ChangeDays['weekdays']>().toEqualTypeOf<Weekday[]>();
    // Each receipt is a program write's answer: a transport's refusal is one of them.
    expectTypeOf<TransportRefusal>().toExtend<MoveWorkoutResult>();
    expectTypeOf<TransportRefusal>().toExtend<ChangeDaysResult>();
    expectTypeOf<MoveWorkoutResult>().toExtend<ProgramResult<{ fromDay: string; toDay: string }>>();
    expectTypeOf<Extract<MoveWorkoutResult, { ok: true }>>().not.toHaveProperty('canMoveBack');
    // The reads: a moved-in workout, the day's moved-away list, an athlete's weekdays.
    expectTypeOf<NonNullable<DayWorkout['moved']>['canMoveBack']>().toEqualTypeOf<
      true | undefined
    >();
    expectTypeOf<
      NonNullable<DayPlan['movedAway']>[number]['workoutPublicId']
    >().toEqualTypeOf<string>();
    expectTypeOf<NonNullable<ProgramView['athletes'][number]['days']>['weekdays']>().toEqualTypeOf<
      Weekday[]
    >();
    // A FAM-1 day lists no move: both fields are optional until chunk 2w produces them.
    expect(everyTypeOnce.movedAway).toBeUndefined();
  });

  it('imports a move’s limits and reasons from the values subpath, for a client screen', () => {
    // The values are pinned beside them (`program/schedule.test.ts`); this is the import path.
    const limits = [LOOK_AHEAD_DAYS, MOVE_AHEAD_DAYS, MISSED_MOVE_WINDOW_DAYS, MAX_MOVED_ONTO_DAY];
    expect(limits.every((days) => Number.isInteger(days) && days > 0)).toBe(true);
    expect(MOVE_REASONS).toContain(MOVE_REASON.other);
    // Each reason's label, for the Move day sheet and the day page's reason line alike.
    expect(MOVE_REASON_LABELS[MOVE_REASON.other]).toBeTruthy();
  });
});
