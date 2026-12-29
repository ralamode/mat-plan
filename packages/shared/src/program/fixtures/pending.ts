import { addDays } from '../../day';
import type { DayPlan } from '../day-shapes';
import { MAX_HOUSEHOLD_ATHLETES } from '../../profiles';
import { PROGRAM_NAME_MAX, WORKOUT_NAME_MAX } from '../../programming';
import { emptyWeek, type ProgramView } from '../program-shapes';
import type { ScheduleFacts } from '../dueness';
import {
  dayFakeSeed,
  dayPlan,
  deepFreeze,
  edit,
  factsOf,
  programOf,
  programView,
  stamped,
  type DayFakeSeed,
  type World,
} from './build';
import { fixtureIds } from './ids';
import {
  CLOSED_TUESDAY,
  DAY_PLAN_FIXTURES,
  dayFixtureSource as from,
  type DayPlanFixtureSource,
  PROGRAM_LIST_FIXTURES,
  PROGRAM_VIEW_FIXTURES,
  type ProgramViewFixtureSource,
  WORKOUT_DRAFT_FIXTURES,
} from './index';
import { FIXTURE_SWITCH_DAY, FIXTURE_TODAY, seedWorld } from './world';

// The named result values each lane builds against (Beta 1 chunk 0, PR 7b; refresh P49).
export type { DayFakeSeed, ExtraItem } from './build';
export {
  CHANGE_DAYS_RESULTS,
  COPY_STARTER_RESULTS,
  EXTRA_RESULTS,
  MOVE_WORKOUT_RESULTS,
  PUT_ON_RESULTS,
  RESTORE_CHECK_WEIGHTS,
  ROW_RESULTS,
  SAVE_WORKOUT_RESULTS,
  SETUP_RESULTS,
} from './results';

const YESTERDAY = '2026-11-13';

// ── Beta 1: the pending maps (chunk 0 PR 7b) ────────────────────────────────────────────────────

/**
 * **Beta 1's read states, before any producer makes them** (chunk 0 plan § PR 7; refresh P47–P52).
 * Each is built from a world that opts in (`g1: true`), so the builder fills the G1 keys for it
 * and for no main fixture. **A pending fixture moves to its main map, with its source, in the PR
 * that passes its Gate B**: the names are disjoint from the main maps', so that is one key's move.
 *
 * The preview route lists them beside each main map through its registry's merged maps (chunk 0
 * PR 10, P71). Readers that check every fixture read them through `READ_FIXTURE_MAPS`, never a hand
 * spread.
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
          unit: 'lb',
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
 * **The day fake's seed for a pending day** (chunk 0 plan P59): its athlete's facts, the fixture
 * world's today, each movable occurrence's workout on that day, and the items an extra may name.
 * The preview's fake is seeded with it beside the fixture (chunk 0 PR 10), as the fakes' tests are.
 */
export function pendingDaySeed(name: keyof typeof PENDING_DAY_PLAN_FIXTURE_SOURCES): DayFakeSeed {
  const { world, athlete, day } = PENDING_DAY_PLAN_FIXTURE_SOURCES[name];
  return dayFakeSeed(world, athlete, day);
}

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
    // The contract's generated athletes, a1001–a1022 in its block (`lanes.ts`).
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

/**
 * **The program fake's facts for a pending view** (P59): each athlete's, by public id, built with
 * the view (`factsOf`). The preview's fake is seeded with them (chunk 0 PR 10), as the fakes' tests are.
 */
export function pendingProgramFacts(
  name: keyof typeof PENDING_PROGRAM_VIEW_FIXTURE_SOURCES,
): Record<string, ScheduleFacts> {
  const { world } = PENDING_PROGRAM_VIEW_FIXTURE_SOURCES[name];
  return Object.fromEntries(
    world.athletes.map((a) => [fixtureIds.athlete(a.id), factsOf(world, a.id)]),
  );
}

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
