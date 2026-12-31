import { ENTRY_STATUS, type EntryStatus } from '@mat-plan/shared';

/**
 * **Five years of invented training** (Beta 1 gate 2, S4 PR 2;
 * [plan](../../../../docs/plans/v1-16-timing-run.md) D1 to D5), for timing the reads over a long
 * history. Every row is made up. 🔴 Never add a row, a count or a habit taken from a real person.
 *
 * A pure function of its arguments: no clock, no `Math.random`, no database. The same arguments give
 * the same rows, ids included, so two runs time the same thing.
 */

/** The library movements everyone here trains, by how often. The same list for every group: rows other
 * groups put on one movement are part of what is timed, so the seed never picks movements. */
export const HISTORY_MOVEMENTS = {
  /** Twice a week. */
  main: ['back_squat', 'bench_press', 'deadlift', 'overhead_press'],
  /** Once a week. */
  usual: [
    'front_squat',
    'barbell_row',
    'lat_pulldown',
    'romanian_deadlift',
    'incline_bench_press',
    'dumbbell_curl',
    'leg_press',
    'seated_cable_row',
    'triceps_pushdown',
    'hip_thrust',
    'dumbbell_bench_press',
    'face_pull',
  ],
  /** One week in five. */
  rare: ['push_press', 'good_morning', 'kettlebell_swing', 'hammer_curl'],
  /** Weekly in the first year, then never again. */
  stopped: ['leg_extension'],
} as const;

/** The seed of the history that is timed and loaded: `db:timing` and `db:history` make the same rows. */
export const HISTORY_SEED = 1;

/** A library movement nobody here has ever done. */
export const NEVER_LOGGED_MOVEMENT = 'sumo_deadlift';

/** The habits ticked off each day, by `activity_types.key`. */
const HABITS = ['brush_teeth', 'rice_bucket', 'splits'] as const;

/** Four workouts, on these weekdays (0 is Sunday). Each: two main lifts, three usual ones, one rare. */
const TRAINING_WEEKDAYS = [1, 2, 4, 5] as const;
export const PLANNED_SETS = 4;
export const PLANNED_REPS = 5;

/** The slugs of one workout's exercises, in order. */
export function workoutMovements(workout: number): string[] {
  const { main, usual, rare } = HISTORY_MOVEMENTS;
  const pair = (workout % 2) * 2;
  return [
    ...main.slice(pair, pair + 2),
    ...usual.slice(workout * 3, workout * 3 + 3),
    rare[workout]!,
  ];
}
export const WORKOUT_COUNT = TRAINING_WEEKDAYS.length;

/**
 * How a history is shaped. Another shape is a new entry in {@link HISTORY_SHAPES}; one that a ledger
 * entry was timed on never changes, or its number stops meaning anything.
 */
type HistoryShape = {
  /** The chance of missing a planned day, and of doing the rare exercise when it comes up. */
  missedDay: number;
  rareDone: number;
  /** Shares of rows: skipped, fallen short, hidden; of days with an exercise added, a weigh-in, a habit. */
  skipped: number;
  fellShort: number;
  hidden: number;
  extraDay: number;
  weighIn: number;
  habit: number;
};
export const HISTORY_SHAPES = {
  steady: {
    missedDay: 0.02,
    rareDone: 0.2,
    skipped: 0.02,
    fellShort: 0.05,
    hidden: 0.02,
    extraDay: 0.1,
    weighIn: 0.88,
    habit: 0.92,
  },
} as const satisfies Record<string, HistoryShape>;

export type HistoryShapeName = keyof typeof HISTORY_SHAPES;
/** The last day the timing runs use. Fixed, so a run next year times the same rows. */
export const HISTORY_UNTIL = '2026-12-27';
/** Five years, with one leap day. */
export const FIVE_YEARS_DAYS = 1826;
const DAYS_IN_YEAR = 365;

export type HistoryIds = { publicId: string; clientId: string };
export type HistorySet = HistoryIds & {
  idx: number;
  reps: number;
  status: EntryStatus;
  weightClientId: string;
  /** None on an added exercise: the app asks for its reps only. */
  weight: number | null;
};
export type HistoryEntry = HistoryIds & {
  /** `strength`: an old row, its sets inside it. `program`: one set of a planned exercise. `extra`: one
   * added in the day. */
  kind: 'strength' | 'program' | 'extra' | 'weighIn' | 'habit';
  activity: string | null;
  movement: string | null;
  value: number | null;
  /** The planned exercise and which of its sets this is, for a `program` row. */
  planned: { workout: number; idx: number; set: number } | null;
  status: EntryStatus;
  hidden: boolean;
  /** Minutes after midnight, UTC. Rising through the day, so it is also the order of logging. */
  minute: number;
  sets: HistorySet[];
};
export type HistoryDay = {
  day: string;
  session: (HistoryIds & { workout: number; program: boolean }) | null;
  entries: HistoryEntry[];
};

/** mulberry32: a small seeded generator of numbers in [0, 1). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Ids for one group's rows: the group and a running number, in a valid UUIDv7's shape. */
export function historyIds(group: number): () => string {
  let n = 0;
  return () => {
    n += 1;
    const hex = n.toString(16).padStart(12, '0');
    return `019826b5-${group.toString(16).padStart(4, '0')}-7000-8000-${hex}`;
  };
}

const DAY_MS = 86_400_000;

/** One group's athlete: every day with something on it, oldest first. */
export function historyOf(args: {
  seed: number;
  group: number;
  /** The last day, `YYYY-MM-DD`. */
  until: string;
  /** How many days, `until` included. */
  days?: number;
  shape?: HistoryShapeName;
  /** The group's id source, when its other rows (the login, the program) draw from it too. */
  nextId?: () => string;
}): HistoryDay[] {
  const { seed, group, until, days = FIVE_YEARS_DAYS, shape = 'steady' } = args;
  const odds: HistoryShape = HISTORY_SHAPES[shape];
  const random = seeded(Math.imul(seed, 1_000_003) + group);
  const nextId = args.nextId ?? historyIds(group);
  const chance = (p: number) => random() < p;
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  const ids = (): HistoryIds => ({ publicId: nextId(), clientId: nextId() });
  const first = Date.parse(`${until}T00:00:00Z`) - (days - 1) * DAY_MS;

  const out: HistoryDay[] = [];
  for (let at = 0; at < days; at += 1) {
    const date = new Date(first + at * DAY_MS);
    const day = date.toISOString().slice(0, 10);
    const entries: HistoryEntry[] = [];
    let minute = 7 * 60;

    const add = (
      row: Pick<HistoryEntry, 'kind'> & Partial<Omit<HistoryEntry, 'publicId' | 'clientId'>>,
    ) => {
      minute += 1;
      entries.push({
        ...ids(),
        activity: null,
        movement: null,
        value: null,
        planned: null,
        status: ENTRY_STATUS.done,
        hidden: chance(odds.hidden),
        minute,
        sets: [],
        ...row,
      });
    };
    /** Weights rise slowly over the years and vary by movement and day. */
    const set = (movement: string, idx: number): HistorySet => {
      const short = chance(odds.fellShort);
      return {
        ...ids(),
        idx,
        reps: short ? between(1, PLANNED_REPS - 1) : PLANNED_REPS + between(0, 3),
        status: short ? ENTRY_STATUS.sub_failure : ENTRY_STATUS.done,
        weightClientId: nextId(),
        weight: 45 + (movement.length % 7) * 10 + Math.floor(at / 60) * 2.5 + between(0, 4) * 5,
      };
    };

    if (chance(odds.weighIn)) add({ kind: 'weighIn', value: between(1400, 1600) / 10 });
    for (const activity of HABITS) {
      if (chance(odds.habit)) add({ kind: 'habit', activity, value: 1 });
    }

    // Two weeks off a year, a planned day missed now and then.
    const workout = TRAINING_WEEKDAYS.indexOf(
      date.getUTCDay() as (typeof TRAINING_WEEKDAYS)[number],
    );
    const weekOff = Math.floor(at / 7) % 26 === 25;
    let session: HistoryDay['session'] = null;
    if (workout !== -1 && !weekOff && !chance(odds.missedDay)) {
      const program = at >= days / 2;
      session = { ...ids(), workout, program };
      minute = 17 * 60;
      const planned = workoutMovements(workout);
      for (const [idx, movement] of planned.entries()) {
        const isRare = idx === planned.length - 1;
        if (isRare && !chance(odds.rareDone)) continue;
        const done = between(PLANNED_SETS - 1, PLANNED_SETS + 1);
        if (!program) {
          const skipped = chance(odds.skipped);
          add({
            kind: 'strength',
            movement,
            status: skipped ? ENTRY_STATUS.skipped : ENTRY_STATUS.done,
            sets: skipped ? [] : Array.from({ length: done }, (_, i) => set(movement, i + 1)),
          });
          continue;
        }
        for (let n = 1; n <= done; n += 1) {
          if (chance(odds.skipped)) continue; // an un-ticked set stores no row
          add({
            kind: 'program',
            movement,
            planned: { workout, idx, set: n },
            // Fewer reps than planned is only a smaller number here: a ✓ stores no other status.
            sets: [{ ...set(movement, 1), status: ENTRY_STATUS.done }],
          });
        }
      }
      if (workout === 0 && at < DAYS_IN_YEAR) {
        const [movement] = HISTORY_MOVEMENTS.stopped;
        add({ kind: 'strength', movement, sets: [1, 2, 3].map((i) => set(movement, i)) });
      }
      if (program && chance(odds.extraDay)) {
        const movement = HISTORY_MOVEMENTS.usual[between(0, 11)]!;
        const reps = between(PLANNED_REPS, PLANNED_REPS + 3);
        const sets = [1, 2, 3].map((idx): HistorySet => {
          const plain = { idx, reps, status: ENTRY_STATUS.done, weight: null };
          return { ...ids(), ...plain, weightClientId: nextId() };
        });
        add({ kind: 'extra', movement, sets });
      }
    }
    if (entries.length > 0) out.push({ day, session, entries });
  }
  return out;
}

/** What a history holds, to check against the database after a load. */
export function countHistory(days: readonly HistoryDay[]) {
  const entries = days.flatMap((d) => d.entries);
  const sets = entries.flatMap((e) => e.sets);
  return {
    sessions: days.filter((d) => d.session).length,
    entries: entries.length,
    sets: sets.length,
    weights: sets.filter((s) => s.weight !== null).length,
  };
}
