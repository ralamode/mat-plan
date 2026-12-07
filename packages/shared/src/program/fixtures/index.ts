import { addDays } from '../../day';
import type { DayPlan } from '../day-shapes';
import { MAX_HOUSEHOLD_ATHLETES } from '../../profiles';
import { PROGRAM_NAME_MAX, WORKOUT_NAME_MAX } from '../../programming';
import { emptyWeek, MAX_DAY_SLOTS } from '../program-shapes';
import type { ProgramList, ProgramView, WorkoutDraft } from '../program-shapes';
import {
  dayPlan,
  deepFreeze,
  edit,
  normalizeSupersets,
  programList,
  programOf,
  programView,
  stamped,
  type World,
  workoutDraft,
  workoutOf,
} from './build';
import { FIXTURE_ITEM_KEYS, fixtureIds } from './ids';
import {
  baseCatalog,
  baseProgram,
  FIXTURE_SWITCH_DAY,
  FIXTURE_TODAY,
  type ProtoItem,
  type ProtoProgram,
  seedWorld,
} from './world';

/**
 * The contract's named fixtures (FAM-1 plan §4, §8): **the accepted prototype's data, state for
 * state.** Each one is the state a prototype "Jump to…" entry shows, built from the transcription in
 * `./world` by the prototype's own rules in `./build`.
 *
 * Both sides test against them. A screen renders a fixture on the preview route; the data lane seeds
 * the state a fixture describes and asserts its query deep-equals it (through step 0c's normalizer).
 *
 * Every fixture is deep-frozen: one object is shared by every test in a process, so a consumer that
 * needs to change one clones it first (`structuredClone`).
 *
 * `picker-options` is not here: it uses the web's `MovementOptionDTO`, so it is step 0b's
 * (`apps/web/app/design/program/picker-options.ts`), built from `FIXTURE_ITEMS` below and the test
 * library (`CATALOG_FIXTURE`).
 */

export { FIXTURE_SWITCH_DAY, FIXTURE_TODAY } from './world';
export { FIXTURE_ITEM_KEYS, fixtureIds, type FixtureItemKey } from './ids';
// For a data lane's proof that seeds a fixture's world (C17): the world's types and the helpers
// that read it. `workoutDraft` gives a workout in the contract's own shape, ready for the writer;
// `programView` gives a program's page, whose `week` is ready for `saveWeek` (C27).
export { programOf, programView, type Stamp, type World, workoutDraft, workoutOf } from './build';
export type {
  ProtoEntry,
  ProtoItem,
  ProtoProgram,
  ProtoValues,
  ProtoWorkout,
  ProtoWorld,
} from './world';

// A day as a LATER build serves it, and as this build reads it (Beta 1 chunk 0, PR 1). Never in
// `DAY_PLAN_FIXTURES`: no producer of this build ever makes it, so it is never pending either.
export { LATER_BUILD_DAY_WIRE, laterBuildDayAsRead } from './later-build';
// The named result values each lane builds against (Beta 1 chunk 0, PR 7b; refresh P49).
export {
  CHANGE_DAYS_RESULTS,
  COPY_STARTER_RESULTS,
  EXTRA_RESULTS,
  MOVE_WORKOUT_RESULTS,
  ROW_RESULTS,
  SETUP_RESULTS,
} from './results';

const YESTERDAY = '2026-11-13';
const seeded = stamped(seedWorld());

// ── The item catalog ────────────────────────────────────────────────────────────────────────────

/**
 * The prototype's item catalog (`baseCatalog()`), in its order, under the contract's ids: every item
 * a fixture names, with its tracking type. The item picker's `picker-options` fixture is built from
 * this list, so an item has one id and one type on both sides of the picker.
 */
export const FIXTURE_ITEMS = deepFreeze(
  FIXTURE_ITEM_KEYS.map((key) => ({
    itemPublicId: fixtureIds.item(key),
    name: seeded.catalog[key].name,
    trackingType: seeded.catalog[key].type,
  })),
);

// ── DayPlan ─────────────────────────────────────────────────────────────────────────────────────

/**
 * What a `DayPlan` fixture was built from (contract change C17): the world, whose day, and for
 * whom. **The fixtures below are built from these**, so the two cannot differ.
 *
 * A data lane's proof seeds `world` (its programs through the real writers, with `workoutDraft`
 * for each workout in the contract's own shape; its entries with the frozen `stamps`), runs its
 * query for `athlete` on `day` with `world.today` as today, and asserts the result deep-equals the
 * fixture of the same name: through step 0c's normalizer, or, stricter, with every id compared
 * exactly through a fixture-id to public-id map the proof's own seeder returns.
 *
 * `before` is the world before a change, for a fixture that describes "logged, then something
 * changed" (a program edited, the athlete's programs reordered, or the athlete archived), and
 * `null` otherwise. A proof
 * seeds `before`, logs its entries, then makes the change with the real writers and so reaches
 * `world`. `world`'s entries are `before`'s, stamps included.
 *
 * ⚠️ `assign[...].to` is the first day OFF the program (the prototype's rule); the database's
 * `active_to` is the inclusive last day, so `to` minus one.
 */
export type DayPlanFixtureSource = {
  world: World;
  athlete: string;
  day: string;
  before: World | null;
};

const from = (
  world: World,
  athlete: string,
  day: string,
  before: World | null = null,
): DayPlanFixtureSource => ({ world, athlete, day, before });

/** A week with one workout on every day, under no label. A new array for each day. */
function everyDay(wid: string): ProtoProgram['week'] {
  const slot = () => [{ label: '', wid }];
  return { 0: slot(), 1: slot(), 2: slot(), 3: slot(), 4: slot(), 5: slot(), 6: slot() };
}

/** The world of `closed-day-program-since-left`, before Morning habits was renamed. */
function sinceLeftWorld(): World {
  const world = seedWorld();
  return stamped({
    ...world,
    assign: {
      ...world.assign,
      // Listed FIRST, though they have come off it: the order below must not follow this array.
      a1: [{ prog: 'p3', from: FIXTURE_SWITCH_DAY, to: '2026-11-13' }, ...(world.assign.a1 ?? [])],
    },
    entries: [
      ...world.entries,
      // Logged before the Family program's row that day, so log order is not the page's order either.
      {
        n: 951,
        ath: 'a1',
        day: CLOSED_TUESDAY,
        prog: 'p3',
        wid: 'w6',
        iid: 'plank',
        set: 1,
        v: { sec: 30 },
      },
      { n: 952, ath: 'a1', day: CLOSED_TUESDAY, prog: 'p1', wid: 'w1', iid: 'grip', set: 1, v: {} },
    ],
  });
}
/**
 * The world of `coach-label-program-ending-today`, before the clean left Camp lifts.
 *
 * Two of its items ARE movements of the test library (`catalog[...].library`): Hang power clean,
 * which the library labels for a coach, and Goblet squat, which it does not. Push-ups is the
 * household's own. Camp week is listed FIRST in the athlete's order and ends today.
 */
function coachLabelWorld(): World {
  const base = seedWorld();
  const clean = (): ProtoItem => ({
    iid: 'pushpress',
    note: '',
    ss: null,
    sets: 3,
    reps: 3,
    load: 45,
  });
  const barbell: ProtoProgram = {
    id: 'p910',
    name: 'Barbell club',
    workouts: [
      {
        wid: 'w910',
        name: 'Barbell day',
        desc: '',
        rests: {},
        items: [
          clean(),
          { iid: 'goblet', note: '', ss: null, sets: 3, reps: 10, load: 30 },
          { iid: 'pushups', note: '', ss: null, sets: 2, reps: 10 },
        ],
      },
    ],
    week: everyDay('w910'),
  };
  const camp: ProtoProgram = {
    id: 'p911',
    name: 'Camp week',
    workouts: [
      {
        wid: 'w911',
        name: 'Camp lifts',
        desc: '',
        rests: {},
        items: [clean(), { iid: 'pushups', note: '', ss: null, sets: 1, reps: 20 }],
      },
    ],
    week: everyDay('w911'),
  };
  return stamped({
    ...base,
    catalog: {
      ...base.catalog,
      pushpress: { name: 'Hang power clean', type: 'weight_reps', library: 'hang_power_clean' },
      goblet: { ...base.catalog.goblet, library: 'goblet_squat' },
    },
    programs: [barbell, camp],
    assign: {
      a1: [
        // `to` is the first day off: Camp week's last day is today.
        { prog: 'p911', from: FIXTURE_SWITCH_DAY, to: addDays(FIXTURE_TODAY, 1) },
        { prog: 'p910', from: FIXTURE_SWITCH_DAY },
      ],
    },
    entries: [
      {
        n: 961,
        ath: 'a1',
        day: FIXTURE_TODAY,
        prog: 'p911',
        wid: 'w911',
        iid: 'pushpress',
        set: 1,
        v: { reps: 3, load: 45 },
      },
    ],
  });
}
const coachLabelBefore = coachLabelWorld();

/**
 * The world of `today-three-programs-one-ending`: the seeded family, with Athlete One also on
 * Tournament prep since the switch day and taken off it today. It is SECOND in their own order,
 * between the two programs that stay. Its items are the prototype's, and nothing is logged in it.
 */
function threeProgramsWorld(): World {
  const base = seedWorld();
  const prep: ProtoProgram = {
    id: 'p920',
    name: 'Tournament prep',
    workouts: [
      {
        wid: 'w920',
        name: 'Prep drills',
        desc: 'Light and sharp. About 10 minutes.',
        rests: {},
        items: [
          { iid: 'stance', note: '', ss: null },
          { iid: 'sprawl', note: '', ss: null, sets: 3, reps: 10 },
          { iid: 'rope', note: '', ss: null, min: 5 },
        ],
      },
    ],
    week: everyDay('w920'),
  };
  const [first, ...rest] = base.assign.a1 ?? [];
  if (!first) throw new Error('fixture world: Athlete One is on no program in the seed');
  return stamped({
    ...base,
    programs: [...base.programs, prep],
    assign: {
      ...base.assign,
      a1: [
        first,
        // `to` is the first day off: Tournament prep's last day is today.
        { prog: prep.id, from: FIXTURE_SWITCH_DAY, to: addDays(FIXTURE_TODAY, 1) },
        ...rest,
      ],
    },
  });
}

/** A Tuesday four days back: closed, and before Stretching started. Two fixtures stand on it. */
const CLOSED_TUESDAY = '2026-11-10';
const sinceLeftBefore = sinceLeftWorld();

export const DAY_PLAN_FIXTURE_SOURCES = deepFreeze({
  'today-two-programs': from(seeded, 'a1', FIXTURE_TODAY),
  'yesterday-half-done': from(seeded, 'a1', YESTERDAY),
  'sunday-rest-stretch-only': from({ ...seeded, today: '2026-11-15' }, 'a1', '2026-11-15'),
  'no-program': from(
    stamped({
      today: FIXTURE_TODAY,
      athletes: [{ id: 'a9', name: 'Test Athlete' }],
      catalog: baseCatalog(),
      programs: [],
      assign: {},
      entries: [],
    }),
    'a9',
    FIXTURE_TODAY,
  ),
  'not-on-a-program-that-day': from(seeded, 'a1', '2026-11-08'),
  'today-stretching-first': from(
    edit(seeded, (world) => {
      world.assign.a1?.reverse();
    }),
    'a1',
    FIXTURE_TODAY,
    seeded,
  ),
  'tomorrow-read-only': from(seeded, 'a1', addDays(FIXTURE_TODAY, 1)),
  'heavy-a-supersets': from(seeded, 'a2', YESTERDAY),
  'yesterday-edited-after-logging': from(
    edit(seeded, (world) => {
      const heavyA = workoutOf(programOf(world, 'p1'), 'w2');
      heavyA.items = heavyA.items.filter((item) => item.iid !== 'pullup');
      normalizeSupersets(heavyA.items);
      for (const item of heavyA.items) {
        if (item.iid === 'dbbench') Object.assign(item, { sets: 3, load: 30 });
      }
      for (const item of workoutOf(programOf(world, 'p1'), 'w1').items) {
        if (item.iid === 'pushups') item.sets = 2;
      }
    }),
    'a1',
    YESTERDAY,
    seeded,
  ),
  'workout-left-the-week': from(
    edit(seeded, (world) => {
      const week = programOf(world, 'p1').week;
      week[5] = week[5].filter((slot) => slot.wid !== 'w2');
    }),
    'a1',
    YESTERDAY,
    seeded,
  ),
  'closed-day-logged-only': from(seeded, 'a1', '2026-11-11'),
  'closed-day-program-since-left': from(
    edit(sinceLeftBefore, (world) => {
      workoutOf(programOf(world, 'p1'), 'w1').name = 'Morning routine';
    }),
    'a1',
    CLOSED_TUESDAY,
    sinceLeftBefore,
  ),
  'archived-athlete-today': from(
    edit(seeded, (world) => {
      for (const athlete of world.athletes) if (athlete.id === 'a1') athlete.archived = true;
    }),
    'a1',
    FIXTURE_TODAY,
    seeded,
  ),
  'closed-day-nothing-logged': from(seeded, 'a1', CLOSED_TUESDAY),
  'archived-athlete-nothing-logged': from(
    edit(seeded, (world) => {
      for (const athlete of world.athletes) if (athlete.id !== 'a1') athlete.archived = true;
    }),
    'a2',
    FIXTURE_TODAY,
    seeded,
  ),
  'future-preview': from(seeded, 'a1', '2026-11-16'),
  'every-type-once': from(everyTypeWorld(), 'a1', FIXTURE_TODAY),
  'coach-label-program-ending-today': from(
    edit(coachLabelBefore, (world) => {
      const campLifts = workoutOf(programOf(world, 'p911'), 'w911');
      campLifts.items = campLifts.items.filter((item) => item.iid !== 'pushpress');
    }),
    'a1',
    FIXTURE_TODAY,
    coachLabelBefore,
  ),
  'today-three-programs-one-ending': from(threeProgramsWorld(), 'a1', FIXTURE_TODAY),
  'unit-edited-after-logging': from(
    edit(seeded, (world) => {
      // A save can edit a prescription's unit in place (C28): the numbers are the new unit's.
      for (const item of workoutOf(programOf(world, 'p1'), 'w2').items) {
        if (item.iid === 'dbbench') Object.assign(item, { unit: 'kg', load: 12.5 });
      }
      for (const item of workoutOf(programOf(world, 'p1'), 'w1').items) {
        if (item.iid === 'vest') Object.assign(item, { unit: 'kg', n: 5 });
      }
    }),
    'a1',
    YESTERDAY,
    seeded,
  ),
} satisfies Record<string, DayPlanFixtureSource>);

const built = (name: keyof typeof DAY_PLAN_FIXTURE_SOURCES): DayPlan => {
  const { world, athlete, day } = DAY_PLAN_FIXTURE_SOURCES[name];
  return deepFreeze(dayPlan(world, athlete, day));
};

/** "Athlete One · today, on two programs": Saturday, three workouts and the evening stretch. */
export const todayTwoPrograms: DayPlan = built('today-two-programs');

/** "Athlete One · yesterday, half done": Heavy A has two of four sets logged on its first superset. */
export const yesterdayHalfDone: DayPlan = built('yesterday-half-done');

/** "Sunday": today is Sunday Nov 15. A rest day on the Family program; Stretching only. */
export const sundayRestStretchOnly: DayPlan = built('sunday-rest-stretch-only');

/** "A new athlete, not on a program yet": a new test family with one athlete and no programs. */
export const noProgram: DayPlan = built('no-program');

/**
 * The same day with Athlete One's programs in the other order: Stretching, then the Family program.
 * The evening stretch comes first, ahead of the workout labelled Morning, because order is the
 * athlete's and a label never sorts (plan D8). The prototype reaches it from "the order of their
 * programs", by moving Stretching up.
 */
export const todayStretchingFirst: DayPlan = built('today-stretching-first');

/**
 * Tomorrow, the nearest future day: read-only, always (plan D32). It is a Sunday, so only the
 * evening stretch is coming up.
 */
export const tomorrowReadOnly: DayPlan = built('tomorrow-read-only');

/**
 * "Not on a program on this day": Athlete One on the Sunday before the Family program started.
 * No "Jump to…" entry opens it; paging back from today reaches it.
 */
export const notOnAProgramThatDay: DayPlan = built('not-on-a-program-that-day');

/**
 * Heavy A with nothing logged, so both supersets show every row and their rest: Athlete Two's
 * yesterday (a Friday), on the Family program alone. No "Jump to…" entry opens it; switching to
 * Athlete Two on yesterday does.
 */
export const heavyASupersets: DayPlan = built('heavy-a-supersets');

/**
 * "Yesterday, after the program was edited": the prototype's `edited` jump. After yesterday was
 * logged, Heavy A's bench went to 3 sets at 30 lb and lost Pull-up, and Morning habits' Push-ups went
 * to 2 sets. A logged row keeps what it was logged against; the third logged Push-ups set still
 * shows; Pull-up shows its logged rows as removed; the bench's unlogged third set shows the edit.
 */
export const yesterdayEditedAfterLogging: DayPlan = built('yesterday-edited-after-logging');

/**
 * Heavy A was taken off Fridays after yesterday (a Friday) was logged. It still shows on that day,
 * after the scheduled workouts, with its logged rows only, `scheduled: false`, and **no label**:
 * the label was its slot's heading and the slot is gone _(maintainer, 2026-11-17: "No label")_.
 * This is the one place a fixture differs from the prototype's own state, which shows the label
 * the slot had. Its second
 * superset has no row logged, so neither its items nor its rest are here. The prototype renders
 * this state but has no "Jump to…" entry for it.
 */
export const workoutLeftTheWeek: DayPlan = built('workout-left-the-week');

/** "Athlete One · Nov 11 (closed day)": read-only, logged rows only. */
export const closedDayLoggedOnly: DayPlan = built('closed-day-logged-only');

/**
 * A closed Tuesday on which Athlete One was on two programs, one of which they have since come
 * off, and after which Morning habits was renamed. NOT a prototype state (C17): it is here for two
 * rules no prototype state reaches.
 *
 * - **`programs`, and so `workouts`, list the current programs first** and a program since left
 *   after them, with `order: null`. The assignment list holds the left program first, and its row
 *   was logged first, so neither of those orders is the page's.
 * - **A closed day shows the workout's name as it was when logged** ("Morning habits"), not the
 *   name it has now ("Morning routine").
 */
export const closedDayProgramSinceLeft: DayPlan = built('closed-day-program-since-left');

/**
 * Athlete One's today after they were archived: the same day as `today-two-programs`, read like a
 * closed day. NOT a prototype state (C18). The row writer refuses an archived athlete, so their
 * day is never writable _(maintainer, 2026-11-17: "Like a closed day")_: only what they logged
 * shows, with no PREVIOUS, and the workouts they did not log are absent.
 */
export const archivedAthleteToday: DayPlan = built('archived-athlete-today');

/**
 * A closed Tuesday on which Athlete One was on the Family program and logged nothing: no workouts
 * at all, since a closed day lists only what was logged. NOT a prototype state (C22): the day
 * screen's line for it, "No workouts logged on <day>.", needs a state to render _(maintainer,
 * 2026-11-17)_.
 */
export const closedDayNothingLogged: DayPlan = built('closed-day-nothing-logged');

/**
 * Athlete Two's today after Athlete Two and Adult One were archived, with nothing logged: no
 * workouts, and a switcher's list of one, Athlete One, who is not the athlete on the page. NOT a
 * prototype state (C22). It is the household the switcher's rule is for: it shows whenever there
 * is another athlete to go to _(maintainer, 2026-11-17)_, and here there is exactly one.
 */
export const archivedAthleteNothingLogged: DayPlan = built('archived-athlete-nothing-logged');

/** "Athlete One · look ahead to Monday": a future day. Items and prescriptions, no rows. */
export const futurePreview: DayPlan = built('future-preview');

/**
 * One item of each tracking type, in `TRACKING_TYPES` order, each with its first row logged as
 * prescribed. NOT a prototype state (no prototype workout holds exactly one of each): the items,
 * prescriptions and instructions are the prototype's, put in one workout of a program with no
 * earlier history, so every type's prescribed text, unit and logged row is in one small fixture.
 */
export const everyTypeOnce: DayPlan = built('every-type-once');

/**
 * The library's coach label, and a program that ends today (contract changes C32 and C37). NOT a
 * prototype state: the prototype has no library and no program with an end.
 *
 * - **Barbell day** holds a library movement the library labels for a coach (Hang power clean:
 *   `supervision: 'coach'`), a library movement it does not label (Goblet squat) and the
 *   household's own item (Push-ups). The last two carry no `supervision` key.
 * - **Camp lifts** was logged against Hang power clean, which then left the workout: the row still
 *   shows, and its item carries the label, because the label follows the movement.
 * - **Camp week** is first in the athlete's own order and ends today, so it is last in
 *   `currentPrograms`, with `endsToday: true`, and its workout is after Barbell day.
 */
export const coachLabelProgramEndingToday: DayPlan = built('coach-label-program-ending-today');

/**
 * Athlete One's today on three programs, one of which ends today. NOT a prototype state (the
 * prototype has no program with an end): it is `today-two-programs` with a third program,
 * Tournament prep, so the Program order dialog has two programs to move and one it cannot.
 *
 * - **Tournament prep** is second in the athlete's own order and its last day is today, so it is
 *   last in `currentPrograms`, with `endsToday: true`: `programsByStay` gives two staying (the
 *   Family program, Stretching) and one ending.
 * - **Each of the three has a workout today.** Prep drills comes after the evening stretch, as its
 *   program does, and nothing is logged in it.
 * - Every other part of the day is `today-two-programs`.
 */
export const todayThreeProgramsOneEnding: DayPlan = built('today-three-programs-one-ending');

/**
 * `yesterday-half-done` after two prescriptions' units were edited from lb to kg (contract change
 * C28). NOT a prototype state: the prototype's weights are all in pounds. It is the state where a
 * logged row is in another unit than its item now logs in.
 *
 * - **Heavy A's DB bench press** now reads 4 × 8 @ 12.5 kg: `unit` is `kg` and so is `target`. Its
 *   two logged sets keep the pounds they were logged in and the text they were logged against;
 *   sets 3 and 4 are not logged, and a ✓ there is in kg. PREVIOUS stays in pounds: it is what was
 *   logged.
 * - **Morning habits' Vest weight** (a Count, one row) now reads 5 kg, and its one row is logged
 *   at 10 lb. So a type with set rows and a type with one row both hold the case.
 * - A Change on such a row is judged in the row's own unit (`loggedRowUnit`), never the item's.
 * - Every other part of the day is `yesterday-half-done`.
 */
export const unitEditedAfterLogging: DayPlan = built('unit-edited-after-logging');

function everyTypeWorld() {
  const family = baseProgram();
  const from = (wid: string, iid: ProtoItem['iid']): ProtoItem => {
    const item = workoutOf(family, wid).items.find((it) => it.iid === iid);
    if (!item) throw new Error(`fixture world: no ${iid} in ${wid}`);
    return { ...item, ss: null };
  };
  const items = [
    from('w1', 'grip'),
    from('w1', 'vest'),
    from('w1', 'pushups'),
    from('w2', 'dbbench'),
    from('w1', 'splits'),
    from('w1', 'neck'),
    from('w4', 'sprint'),
  ];
  const program: ProtoProgram = {
    id: 'p900',
    name: 'Every type',
    workouts: [{ wid: 'w900', name: 'One of each', desc: '', rests: {}, items }],
    week: everyDay('w900'),
  };
  return stamped({
    ...seedWorld(),
    programs: [program],
    assign: { a1: [{ prog: 'p900', from: FIXTURE_SWITCH_DAY }] },
    // An empty ✓ on a prescribed row logs the prescription (plan D13).
    entries: items.map((item, i) => ({
      n: 901 + i,
      ath: 'a1',
      day: FIXTURE_TODAY,
      prog: 'p900',
      wid: 'w900',
      iid: item.iid,
      set: 1,
      v: item,
    })),
  });
}

// ── WorkoutDraft ────────────────────────────────────────────────────────────────────────────────

/** "Edit a workout: Heavy A, with supersets". */
export const heavyADraft: WorkoutDraft = deepFreeze(workoutDraft(seeded, 'p1', 'w2'));

/** "+ New workout" on the Family program: no name yet, no items, nothing saved. */
export const newWorkoutEmpty: WorkoutDraft = deepFreeze({
  programPublicId: fixtureIds.program('p1'),
  workoutClientId: fixtureIds.workoutClient('w1001'),
  workoutPublicId: null,
  name: '',
  description: null,
  items: [],
});

// ── ProgramList, ProgramView ────────────────────────────────────────────────────────────────────

/**
 * The world each program fixture was built from, for the data lane (plan §6, "Fixtures are tested
 * from both sides"; C36, mirroring `DAY_PLAN_FIXTURE_SOURCES`): a proof seeds this state and
 * asserts its read deep-equals the fixture. `program` is the program whose page the fixture is.
 *
 * `before` is the world the fixture changes from, or `null` when the fixture is the seeded world
 * itself: the proof seeds `before ?? world` and makes the change (a Take off, a copy, a create,
 * an archive) with the real writers, and so reaches `world`.
 */
export type ProgramViewFixtureSource = { world: World; program: string; before: World | null };
export type ProgramListFixtureSource = { world: World; before: World | null };

/** "Take off" on Athlete Two, today: `to` is the first day off, so tomorrow. */
const afterTakeOffWorld = edit(seeded, (world) => {
  const assignment = world.assign.a2?.find((a) => a.prog === 'p1');
  if (assignment) assignment.to = addDays(world.today, 1);
});
/** A program right after it was created: named, and nothing else. */
const newProgramWorld = edit(seeded, (world) => {
  world.programs.push({ id: 'p1001', name: 'New program', workouts: [], week: emptyWeek() });
});
/** Conditioning copied from the Family program into Adult One's, on Mondays, labelled Evening. */
const withCopyWorld = edit(seeded, (world) => {
  const copy = structuredClone(workoutOf(programOf(world, 'p1'), 'w4'));
  copy.wid = 'w1001';
  copy.from = { prog: 'Family program', on: world.today };
  const adult = programOf(world, 'p3');
  adult.workouts.push(copy);
  adult.week[1].push({ label: 'Evening', wid: copy.wid });
});
/** Athlete Two archived while still on the Family program: the assignment is untouched. */
const fullWeekdayWorld = edit(seeded, (world) => {
  const family = programOf(world, 'p1');
  const monday = family.week[1];
  for (let n = 1; monday.length < MAX_DAY_SLOTS; n += 1) {
    const wid = `w${3000 + n}`;
    family.workouts.push({
      wid,
      name: `Extra ${n}`,
      desc: '',
      rests: {},
      items: [{ iid: 'pushups', note: '', ss: null, sets: 1, reps: 10 }],
    });
    monday.push({ label: '', wid });
  }
});
/**
 * The starter's stand-in (P51): the Family program's workouts and week, copied into the household
 * under its own name, with nobody on it yet, as a starter copy is right after it is made. A copy's
 * workouts are new rows, so each takes its own id (`w1` → `w9401`), never the Family program's.
 */
const starterStandInWorld = edit(seeded, (world) => {
  const copied = (wid: string) => `w94${wid.slice(1).padStart(2, '0')}`;
  const family = baseProgram();
  const week = Object.fromEntries(
    Object.entries(family.week).map(([day, slots]) => [
      day,
      slots.map((slot) => ({ ...slot, wid: copied(slot.wid) })),
    ]),
  ) as typeof family.week;
  world.programs.push({
    ...family,
    id: 'p940',
    name: 'Starter stand-in',
    workouts: family.workouts.map((w) => ({ ...w, wid: copied(w.wid) })),
    week,
  });
});
const archivedAthleteWorld = edit(seeded, (world) => {
  for (const athlete of world.athletes) if (athlete.id === 'a2') athlete.archived = true;
});

export const PROGRAM_LIST_FIXTURE_SOURCES = deepFreeze({
  'programs-list': { world: seeded, before: null },
  'programs-list-archived-athlete': { world: archivedAthleteWorld, before: seeded },
} satisfies Record<string, ProgramListFixtureSource>);

export const PROGRAM_VIEW_FIXTURE_SOURCES = deepFreeze({
  'family-program': { world: seeded, program: 'p1', before: null },
  'family-program-after-take-off': { world: afterTakeOffWorld, program: 'p1', before: seeded },
  'new-program-empty': { world: newProgramWorld, program: 'p1001', before: seeded },
  'adult-program-with-copy': { world: withCopyWorld, program: 'p3', before: seeded },
  'family-program-archived-athlete': {
    world: archivedAthleteWorld,
    program: 'p1',
    before: seeded,
  },
  'family-program-full-weekday': { world: fullWeekdayWorld, program: 'p1', before: seeded },
  'starter-stand-in': { world: starterStandInWorld, program: 'p940', before: seeded },
} satisfies Record<string, ProgramViewFixtureSource>);

const listOf = (name: keyof typeof PROGRAM_LIST_FIXTURE_SOURCES): ProgramList =>
  deepFreeze(programList(PROGRAM_LIST_FIXTURE_SOURCES[name].world));
const viewOf = (name: keyof typeof PROGRAM_VIEW_FIXTURE_SOURCES): ProgramView => {
  const { world, program } = PROGRAM_VIEW_FIXTURE_SOURCES[name];
  return deepFreeze(programView(world, program));
};

/** "Programs: the list, with who's on each". */
export const programsList: ProgramList = listOf('programs-list');

/** "One program": the Family program's page. Also what the Put-on and Copy dialogs open with. */
export const familyProgram: ProgramView = viewOf('family-program');

/**
 * The Family program's page after "Take off" on Athlete Two, today: they stay listed until the end
 * of today, with today as their last day.
 */
export const familyProgramAfterTakeOff: ProgramView = viewOf('family-program-after-take-off');

/**
 * "Build a new program from scratch", right after it was created: nobody on it, no workouts, an
 * empty week.
 *
 * **A program is created by naming it** (`createProgram` takes the name), so there is no unnamed
 * program on the server and no fixture for one. The prototype's screen before that, an untitled
 * program with its name field open, holds nothing a query could return; this fixture is the first
 * state that does, under the prototype's placeholder name.
 */
export const newProgramEmpty: ProgramView = viewOf('new-program-empty');

/**
 * "A copied workout, showing where it came from": Conditioning copied from the Family program into
 * Adult One's, on Mondays, labelled Evening.
 */
export const adultProgramWithCopy: ProgramView = viewOf('adult-program-with-copy');

/**
 * The Family program's page with Athlete Two archived while still on it. NOT a prototype state
 * (C36). **An archived athlete is in neither `athletes` nor `candidates`**: every list of a
 * household leaves them out (the day page's switcher, C18), and Put on refuses them, so offering
 * one would be a choice that always fails. Their assignment is untouched, so they are back on the
 * page when restored.
 */
export const familyProgramArchivedAthlete: ProgramView = viewOf('family-program-archived-athlete');

/**
 * The Family program's page with Monday holding `MAX_DAY_SLOTS` workouts. NOT a prototype state
 * (C35): the state where a copy onto Monday, or one more workout on Monday in the week dialog, is
 * refused with `limit_reached`. Monday keeps its own workouts and gains one-item workouts
 * ("Extra 1", "Extra 2", …) up to the cap; every other day is the prototype's.
 */
export const familyProgramFullWeekday: ProgramView = viewOf('family-program-full-weekday');

/**
 * **A stand-in for the starter screen, NOT the Daily Five** (chunk 0 PR 7b, P51): the Family
 * program's workouts and week under the name "Starter stand-in", right after it was copied in, so
 * nobody is on it. The starter's own content arrives with its constant in chunk 2w; until then a
 * screen built against this must not read anything from it as the starter's. No G1 key.
 */
export const starterStandIn: ProgramView = viewOf('starter-stand-in');

/** The Programs list of that same household: the Family program names Athlete One alone (C36). */
export const programsListArchivedAthlete: ProgramList = listOf('programs-list-archived-athlete');

// ── The lists a suite iterates ──────────────────────────────────────────────────────────────────

export const DAY_PLAN_FIXTURES = {
  'today-two-programs': todayTwoPrograms,
  'yesterday-half-done': yesterdayHalfDone,
  'sunday-rest-stretch-only': sundayRestStretchOnly,
  'no-program': noProgram,
  'not-on-a-program-that-day': notOnAProgramThatDay,
  'today-stretching-first': todayStretchingFirst,
  'tomorrow-read-only': tomorrowReadOnly,
  'heavy-a-supersets': heavyASupersets,
  'yesterday-edited-after-logging': yesterdayEditedAfterLogging,
  'workout-left-the-week': workoutLeftTheWeek,
  'closed-day-logged-only': closedDayLoggedOnly,
  'closed-day-program-since-left': closedDayProgramSinceLeft,
  'archived-athlete-today': archivedAthleteToday,
  'closed-day-nothing-logged': closedDayNothingLogged,
  'archived-athlete-nothing-logged': archivedAthleteNothingLogged,
  'future-preview': futurePreview,
  'every-type-once': everyTypeOnce,
  'coach-label-program-ending-today': coachLabelProgramEndingToday,
  'today-three-programs-one-ending': todayThreeProgramsOneEnding,
  'unit-edited-after-logging': unitEditedAfterLogging,
} as const satisfies Record<keyof typeof DAY_PLAN_FIXTURE_SOURCES, DayPlan>;

export const WORKOUT_DRAFT_FIXTURES = {
  'heavy-a-draft': heavyADraft,
  'new-workout-empty': newWorkoutEmpty,
} as const satisfies Record<string, WorkoutDraft>;

export const PROGRAM_LIST_FIXTURES = {
  'programs-list': programsList,
  'programs-list-archived-athlete': programsListArchivedAthlete,
} as const satisfies Record<keyof typeof PROGRAM_LIST_FIXTURE_SOURCES, ProgramList>;

export const PROGRAM_VIEW_FIXTURES = {
  'family-program': familyProgram,
  'family-program-after-take-off': familyProgramAfterTakeOff,
  'new-program-empty': newProgramEmpty,
  'adult-program-with-copy': adultProgramWithCopy,
  'family-program-archived-athlete': familyProgramArchivedAthlete,
  'family-program-full-weekday': familyProgramFullWeekday,
  'starter-stand-in': starterStandIn,
} as const satisfies Record<keyof typeof PROGRAM_VIEW_FIXTURE_SOURCES, ProgramView>;

// ── Beta 1: the pending maps (chunk 0 PR 7b) ────────────────────────────────────────────────────

/**
 * **Beta 1's read states, before any producer makes them** (chunk 0 plan § PR 7; refresh P47–P52).
 * Each is built from a world that opts in (`g1: true`), so the builder fills the G1 keys for it
 * and for no main fixture. **A pending fixture moves to its main map, with its source, in the PR
 * that passes its Gate B**: the names are disjoint from the main maps', so that is one key's move.
 *
 * The preview route does not list them until chunk 0 PR 10 (P47). Readers that check every fixture
 * read them through `READ_FIXTURE_MAPS`, never a hand spread.
 */

/** A seeded-family world with Beta 1's facts switched on, the change applied, then stamped. */
const g1World = (change: (world: World) => void = () => {}): World =>
  edit(stamped({ ...seedWorld(), g1: true }), change);

/** The `n` of a seeded logged row: by its athlete, day, workout, item and set, never its number. */
function entryNumber(world: World, ath: string, day: string, wid: string, iid: string, set = 1) {
  const found = world.entries.find(
    (e) => e.ath === ath && e.day === day && e.wid === wid && e.iid === iid && e.set === set,
  );
  if (!found) throw new Error(`fixture world: no ${ath} ${day} ${wid} ${iid} set ${set}`);
  return found.n;
}

const TOMORROW = addDays(FIXTURE_TODAY, 1);
/** Thursday Nov 12: Athlete One logged only the evening stretch, so Conditioning was missed. */
const MISSED_THURSDAY = '2026-11-12';

/** Athlete One added two extras today: Push-ups, 3 × 15, and a plain ✓ of Watch one technique clip. */
const extrasWorld = g1World((world) => {
  world.extras = [
    { n: 1001, ath: 'a1', day: FIXTURE_TODAY, iid: 'pushups', sets: 3, amount: 15 },
    { n: 1002, ath: 'a1', day: FIXTURE_TODAY, iid: 'film' },
  ];
});

/** Athlete Two's Heavy A, first due yesterday and missed, moved to today for travel. */
const movedWorld = g1World((world) => {
  world.moves = [
    {
      n: 1,
      ath: 'a2',
      prog: 'p1',
      wid: 'w2',
      firstDueDay: YESTERDAY,
      fromDay: YESTERDAY,
      toDay: FIXTURE_TODAY,
      reason: 'travel',
    },
  ];
});

/** Athlete One's Conditioning, missed on Thursday, moved onto today, where it is due too. */
/**
 * The Family program with no Conditioning on Saturday: a move of Thursday's Conditioning onto
 * Saturday is then allowed, since the write refuses a day that already holds the workout
 * (`already_on_day`, spec P2/P3).
 */
const noSaturdayConditioning = (world: World) => {
  const family = programOf(world, 'p1');
  family.week[6] = family.week[6].filter((slot) => slot.wid !== 'w4');
};
const movedOntoDueWorld = g1World((world) => {
  noSaturdayConditioning(world);
  world.moves = [
    {
      n: 3,
      ath: 'a1',
      prog: 'p1',
      wid: 'w4',
      firstDueDay: MISSED_THURSDAY,
      fromDay: MISSED_THURSDAY,
      toDay: FIXTURE_TODAY,
      reason: 'rest',
    },
  ];
});

/** Athlete One changed their Family program days today to drop Friday: in effect from tomorrow. */
const changeDaysWorld = g1World((world) => {
  world.weekdays = [
    { ath: 'a1', prog: 'p1', days: [0, 1, 2, 3, 4, 5, 6], from: FIXTURE_SWITCH_DAY, to: TOMORROW },
    { ath: 'a1', prog: 'p1', days: [0, 1, 2, 3, 4, 6], from: TOMORROW },
    // Every day until today, as Athlete Two's logged Thursday needs; Monday, Wednesday, Friday since.
    {
      ath: 'a2',
      prog: 'p1',
      days: [0, 1, 2, 3, 4, 5, 6],
      from: FIXTURE_SWITCH_DAY,
      to: FIXTURE_TODAY,
    },
    { ath: 'a2', prog: 'p1', days: [1, 3, 5], from: FIXTURE_TODAY },
  ];
});

/** A program, workout and names at their longest (`PROGRAM_NAME_MAX`, `WORKOUT_NAME_MAX`). */
const longest = (stem: string, max: number) => `${stem} `.padEnd(max, 'x');

export const PENDING_DAY_PLAN_FIXTURE_SOURCES = deepFreeze({
  'extras-today': from(extrasWorld, 'a1', FIXTURE_TODAY),
  'extras-after-remove': from(
    edit(extrasWorld, (world) => {
      world.extras = world.extras?.filter((extra) => extra.n !== 1001);
    }),
    'a1',
    FIXTURE_TODAY,
    extrasWorld,
  ),
  'move-destination': from(movedWorld, 'a2', FIXTURE_TODAY),
  'move-source': from(movedWorld, 'a2', YESTERDAY),
  'after-move-home': from(
    edit(movedWorld, (world) => {
      // Moving home clears the row: its reason goes with it.
      for (const move of world.moves ?? []) {
        move.clearedBy = 2;
        delete move.reason;
      }
    }),
    'a2',
    YESTERDAY,
    movedWorld,
  ),
  'moved-onto-a-due-day': from(movedOntoDueWorld, 'a1', FIXTURE_TODAY),
  // Then a week edit put Conditioning back on Saturday: `saveWeek` is not refused, and the day
  // lists it once, as the moved one, under its slot's label (spec § Workout occurrences).
  'moved-onto-a-day-made-due': from(
    edit(movedOntoDueWorld, (world) => {
      programOf(world, 'p1').week[6].push({ label: 'Evening', wid: 'w4' });
    }),
    'a1',
    FIXTURE_TODAY,
    movedOntoDueWorld,
  ),
  'moved-onto-a-full-day': from(
    g1World((world) => {
      // Sunday is Family-program rest: both land where neither has a slot, so both have no label.
      const sunday = TOMORROW;
      world.moves = [
        {
          n: 4,
          ath: 'a1',
          prog: 'p1',
          wid: 'w4',
          firstDueDay: CLOSED_TUESDAY,
          fromDay: CLOSED_TUESDAY,
          toDay: sunday,
        },
        {
          n: 5,
          ath: 'a1',
          prog: 'p1',
          wid: 'w1',
          firstDueDay: MISSED_THURSDAY,
          fromDay: MISSED_THURSDAY,
          toDay: sunday,
          reason: 'family',
        },
      ];
    }),
    'a1',
    TOMORROW,
  ),
  'origins-and-marked-weight': from(
    g1World((world) => {
      const n = (wid: string, iid: string, set: number) =>
        entryNumber(world, 'a1', YESTERDAY, wid, iid, set);
      world.origins = {
        // 8 reps as prescribed; 27.5 lb typed over the prescribed 25.
        [n('w2', 'dbbench', 1)]: {
          reps: { origin: 'prescribed' },
          quantities: [{ slot: 'primary', origin: 'typed' }],
        },
        // The never-copy mark on a weight (K4's `no_copy`).
        [n('w2', 'dbbench', 2)]: {
          reps: { origin: 'copied', set: 1 },
          quantities: [{ slot: 'primary', origin: 'copied', set: 1, noCopy: true }],
        },
        [n('w2', 'pullup', 1)]: { reps: { origin: 'last' }, quantities: [] },
      };
    }),
    'a1',
    YESTERDAY,
  ),
  'unticked-set': from(
    g1World((world) => {
      world.unticked = [
        {
          n: 1101,
          ath: 'a1',
          day: FIXTURE_TODAY,
          prog: 'p1',
          wid: 'w1',
          iid: 'neck',
          set: 1,
          v: { sec: 30 },
          origins: { quantities: [{ slot: 'primary', origin: 'typed' }] },
        },
      ];
    }),
    'a1',
    FIXTURE_TODAY,
  ),
  'unticked-yesterday': from(
    g1World((world) => {
      world.unticked = [
        {
          n: 1102,
          ath: 'a2',
          day: YESTERDAY,
          prog: 'p1',
          wid: 'w2',
          iid: 'dbbench',
          set: 1,
          v: { load: 25, reps: 8 },
        },
      ];
    }),
    'a2',
    YESTERDAY,
  ),
  'yesterday-after-change-days': from(changeDaysWorld, 'a1', YESTERDAY, g1World()),
  'today-with-occurrences': from(
    g1World((world) => {
      // On the Family program from the Monday before the switch, so an occurrence can be first due
      // before the move window: Heavy A of Nov 2, moved to Sunday Nov 8, is listed and too old.
      for (const assignment of world.assign.a1 ?? []) {
        if (assignment.prog === 'p1') assignment.from = '2026-11-02';
      }
      world.moves = [
        {
          n: 6,
          ath: 'a1',
          prog: 'p1',
          wid: 'w2',
          firstDueDay: '2026-11-02',
          fromDay: '2026-11-02',
          toDay: '2026-11-08',
          reason: 'competition',
        },
      ];
    }),
    'a1',
    FIXTURE_TODAY,
  ),
  'archived-athlete-occurrences': from(
    g1World((world) => {
      for (const athlete of world.athletes) if (athlete.id === 'a1') athlete.archived = true;
    }),
    'a1',
    FIXTURE_TODAY,
    g1World(),
  ),
  'worst-case-day': from(
    g1World((world) => {
      noSaturdayConditioning(world);
      world.programs.push({
        id: 'p930',
        name: longest('Pre-season strength and conditioning', PROGRAM_NAME_MAX),
        workouts: [
          {
            wid: 'w930',
            name: longest('Lower body and core', WORKOUT_NAME_MAX),
            desc: '',
            rests: {},
            items: [{ iid: 'squat', note: '', ss: null, sets: 3, reps: 15 }],
          },
        ],
        week: {
          ...emptyWeek(),
          1: [{ label: 'Evening', wid: 'w930' }],
          5: [{ label: 'Evening', wid: 'w930' }],
        },
      });
      world.assign.a1?.push({ prog: 'p930', from: FIXTURE_SWITCH_DAY });
      // Two moved in, at MAX_MOVED_ONTO_DAY: one with a reason, one without (a missing value).
      world.moves = [
        {
          n: 7,
          ath: 'a1',
          prog: 'p1',
          wid: 'w4',
          firstDueDay: MISSED_THURSDAY,
          fromDay: MISSED_THURSDAY,
          toDay: FIXTURE_TODAY,
          reason: 'competition',
        },
        {
          n: 8,
          ath: 'a1',
          prog: 'p930',
          wid: 'w930',
          firstDueDay: YESTERDAY,
          fromDay: YESTERDAY,
          toDay: FIXTURE_TODAY,
        },
      ];
      // A plain ✓ extra: no sets and no amount (a missing value).
      world.extras = [{ n: 1003, ath: 'a1', day: FIXTURE_TODAY, iid: 'film' }];
    }),
    'a1',
    FIXTURE_TODAY,
  ),
} satisfies Record<string, DayPlanFixtureSource>);

const pendingDay = (name: keyof typeof PENDING_DAY_PLAN_FIXTURE_SOURCES): DayPlan => {
  const { world, athlete, day } = PENDING_DAY_PLAN_FIXTURE_SOURCES[name];
  return deepFreeze(dayPlan(world, athlete, day));
};

/**
 * Beta 1's `DayPlan` states (chunk 0 plan § PR 7's inventory, P49, P50, P52), by name:
 *
 * - **Extras:** `extras-today` (two extras, one a plain ✓) and `extras-after-remove` (Push-ups
 *   removed).
 * - **Scheduling:** `move-destination` (Athlete Two's Heavy A, moved from yesterday to today, for
 *   travel; no slot today, so no label), `move-source` (yesterday: Heavy A is in `movedAway`, not
 *   `workouts`) and `after-move-home` (the move cleared: Heavy A back at home).
 * - **The risky cases:** `moved-onto-a-due-day` (Thursday's Conditioning moved onto a Saturday
 *   whose week then had none: listed after the day's due ones, all tickable),
 *   `moved-onto-a-day-made-due` (a week edit then put Conditioning back on Saturday: listed once,
 *   moved, with its slot's label; the move write itself refuses such a day), `moved-onto-a-full-day` (Sunday at `MAX_MOVED_ONTO_DAY`),
 *   `unticked-set` and `unticked-yesterday` (whose Heavy A is started, so not in the list), and
 *   `yesterday-after-change-days` (yesterday, a Friday, after today's change dropped Fridays from
 *   tomorrow: its workouts equal the day's before the change).
 * - **Day logging:** `origins-and-marked-weight` (each stored origin, and a weight with the
 *   never-copy mark), `unticked-set`.
 * - **Occurrences:** `today-with-occurrences` (missed ones, one moved in from before the window,
 *   so too old, and today's started Morning habits) and `archived-athlete-occurrences` (`[]`).
 * - **The worst case** (P52): `worst-case-day`, three programs, two moved in, the longest names,
 *   a move with no reason and an extra with no amount.
 */
export const PENDING_DAY_PLAN_FIXTURES = {
  'extras-today': pendingDay('extras-today'),
  'extras-after-remove': pendingDay('extras-after-remove'),
  'move-destination': pendingDay('move-destination'),
  'move-source': pendingDay('move-source'),
  'after-move-home': pendingDay('after-move-home'),
  'moved-onto-a-due-day': pendingDay('moved-onto-a-due-day'),
  'moved-onto-a-day-made-due': pendingDay('moved-onto-a-day-made-due'),
  'moved-onto-a-full-day': pendingDay('moved-onto-a-full-day'),
  'origins-and-marked-weight': pendingDay('origins-and-marked-weight'),
  'unticked-set': pendingDay('unticked-set'),
  'unticked-yesterday': pendingDay('unticked-yesterday'),
  'yesterday-after-change-days': pendingDay('yesterday-after-change-days'),
  'today-with-occurrences': pendingDay('today-with-occurrences'),
  'archived-athlete-occurrences': pendingDay('archived-athlete-occurrences'),
  'worst-case-day': pendingDay('worst-case-day'),
} as const satisfies Record<keyof typeof PENDING_DAY_PLAN_FIXTURE_SOURCES, DayPlan>;

const FULL_WINDOW_START = '2026-11-02';

/** The worst-case household (P52): `MAX_HOUSEHOLD_ATHLETES` athletes, all on the Family program. */
const fullHouseholdWorld = g1World((world) => {
  const extra = Array.from({ length: MAX_HOUSEHOLD_ATHLETES - world.athletes.length }, (_, i) => ({
    // Outside every lane's athlete block (`decisions.md`, 2026-12-01): chunk 0 PR 10 encodes it.
    id: `a${1001 + i}`,
    name: `Athlete ${i + 4}`,
  }));
  world.athletes.push(...extra);
  for (const athlete of extra)
    // From before the move window opens, so each lists the full two weeks P42 covers.
    world.assign[athlete.id] = [{ prog: 'p1', from: FULL_WINDOW_START }];
  // Adult One too, after their own program, so every athlete of the household is on this page.
  world.assign.a3?.push({ prog: 'p1', from: FIXTURE_SWITCH_DAY });
});

export const PENDING_PROGRAM_VIEW_FIXTURE_SOURCES = deepFreeze({
  'athlete-weekdays': { world: changeDaysWorld, program: 'p1', before: g1World() },
  'occurrences-two-programs': {
    world: movedOntoDueWorld,
    program: 'p1',
    before: g1World(noSaturdayConditioning),
  },
  'worst-case-program': { world: fullHouseholdWorld, program: 'p1', before: null },
} satisfies Record<string, ProgramViewFixtureSource>);

const pendingView = (name: keyof typeof PENDING_PROGRAM_VIEW_FIXTURE_SOURCES): ProgramView => {
  const { world, program } = PENDING_PROGRAM_VIEW_FIXTURE_SOURCES[name];
  return deepFreeze(programView(world, program));
};

/**
 * Beta 1's `ProgramView` states: `athlete-weekdays` (Athlete One's days after today's change, in
 * effect from tomorrow; Athlete Two on Monday, Wednesday and Friday), `occurrences-two-programs`
 * (Athlete One's list across the Family program and Stretching, one moved in with a reason) and
 * `worst-case-program` (`MAX_HOUSEHOLD_ATHLETES` athletes, each with `days` and two weeks of
 * occurrences).
 */
export const PENDING_PROGRAM_VIEW_FIXTURES = {
  'athlete-weekdays': pendingView('athlete-weekdays'),
  'occurrences-two-programs': pendingView('occurrences-two-programs'),
  'worst-case-program': pendingView('worst-case-program'),
} as const satisfies Record<keyof typeof PENDING_PROGRAM_VIEW_FIXTURE_SOURCES, ProgramView>;

/**
 * **Every read fixture map, main and pending** (P47): what the generic checks and the `movedBy` scan
 * read, so a new map is one line here. Never the later build's day (`./later-build`), which no
 * producer of this build makes. Their names are disjoint (a test holds it), so spreading them loses
 * nothing.
 */
export const READ_FIXTURE_MAPS = deepFreeze({
  DAY_PLAN_FIXTURES,
  WORKOUT_DRAFT_FIXTURES,
  PROGRAM_LIST_FIXTURES,
  PROGRAM_VIEW_FIXTURES,
  PENDING_DAY_PLAN_FIXTURES,
  PENDING_PROGRAM_VIEW_FIXTURES,
});

/**
 * **The read keys Beta 1 adds that no shipped screen reads** (P48), as `valuePaths` writes a path:
 * the pending-render proof removes them and asserts the render is unchanged. A pending fixture's
 * every key path that no main fixture has must lie at or below one of these.
 */
export const G1_READ_PATHS = [
  'workouts[].moved',
  'workouts[].items[].rows[].unticked',
  'workouts[].items[].rows[].logged.origins',
  'extras',
  'movedAway',
  'occurrences',
  'athletes[].days',
  'athletes[].occurrences',
] as const;
