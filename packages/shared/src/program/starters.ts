import { WEEKDAYS, type Weekday } from '../day';
import { TRACKING_TYPE } from '../movements';
import { deepFreeze, stamped, type World } from './fixtures/build';
import { FIXTURE_ITEM_KEYS, type FixtureItemKey } from './fixtures/ids';
import { baseCatalog, type ProtoItem, type ProtoWorld } from './fixtures/world';
import { STARTER_SLUG, type StarterSlug } from './program-shapes';

export { STARTER_SLUG, STARTER_SLUGS, type StarterSlug } from './program-shapes';

/**
 * **The starter programs a household may copy** (Beta 1 spec K11, O2; chunk 2w plan § 2w10).
 *
 * 🔴 **The LLM never authors loads.** Every dose here is the maintainer's confirmed record, copied:
 * `docs/programs/daily-five-default.md` ("CONFIRMED by the maintainer, 2026-12-01"). No lens and no
 * session changes a set, a target or a note; `starters.test.ts` reads the record's table and fails
 * on any dose that differs from it. The notes are the record's "How to do it" text with what was not
 * written for a person taken out (board ruling `lane/feat-starter/four-choices`, 2026-12-27).
 *
 * No weights: every item is bodyweight, so a copy writes prescriptions and no targets (the record's
 * "Why it seeds clean"). Every set has a fixed target (O2): no open "max" set.
 *
 * Its own subpath, `@mat-plan/shared/program/starters`, never the root barrel: it loads the fixture
 * builder, which no client bundle needs.
 */

/** One prescribed item: a library movement, by its slug, and its confirmed dose. */
export type StarterItem = {
  /** The movement library's slug (CAT-3). A copy uses the library's row for it, never a household item. */
  slug: string;
  /** The library's name for it, as the read-only screen shows it. */
  name: string;
  trackingType: typeof TRACKING_TYPE.reps | typeof TRACKING_TYPE.time_sets;
  sets: number;
  /** For a `reps` item. */
  reps?: number;
  /** For a `time_sets` item: the seconds of each hold. */
  sec?: number;
  note: string;
};

export type StarterDefinition = {
  slug: StarterSlug;
  /** The program's name, and its one workout's. */
  name: string;
  description: string;
  items: readonly StarterItem[];
  /** The weekdays its workout is on, in the program's week. */
  weekdays: readonly Weekday[];
};

const { reps, time_sets } = TRACKING_TYPE;

/** **The Daily Five** (`docs/programs/daily-five-default.md`, "The seeded program"), in its order. */
export const DAILY_FIVE: StarterDefinition = deepFreeze({
  slug: STARTER_SLUG.daily_five,
  name: 'Daily Five',
  description:
    'About 8–10 minutes. Bodyweight only; a pull-up bar is optional and every item has a fallback. Finish with 15 clean penetration steps.',
  items: [
    {
      slug: 'neck_isometric_hold',
      name: 'Neck isometric hold',
      trackingType: time_sets,
      sets: 4,
      sec: 10,
      note: '4 holds = front and back × 2 rounds. Palm on forehead, push head into hand — no movement, just tension. Repeat behind head; then the round again. Head stays neutral, never cranked back.',
    },
    {
      slug: 'pull-up',
      name: 'Pull-up',
      trackingType: reps,
      sets: 3,
      reps: 2,
      note: 'Stop well short of a grind. Finish the last set with a 15s dead hang. No pull-up yet: 3 × 15s dead hang instead (negatives are optional, a few a week, not daily — they are near-maximal eccentric work for a child). No bar: 3 × 8 table rows.',
    },
    {
      slug: 'push-up',
      name: 'Push-up',
      trackingType: reps,
      sets: 2,
      reps: 8,
      note: 'Hands under shoulders, ribs down, body one line, full lockout. Stop 5+ reps short of failure. If form breaks: hands on a couch or counter — incline before knees.',
    },
    {
      slug: 'bodyweight_squat',
      name: 'Bodyweight squat',
      trackingType: reps,
      sets: 1,
      reps: 15,
      note: 'Slow, full depth, heels down. Flows straight into the deep squat hold.',
    },
    {
      slug: 'deep_squat_hold',
      name: 'Deep squat hold',
      trackingType: time_sets,
      sets: 1,
      sec: 45,
      note: 'Sit in the bottom of the squat and stay — elbows inside knees, chest tall. The ankle and hip block that feeds shot depth.',
    },
    {
      slug: 'cossack_squat',
      name: 'Cossack squat',
      trackingType: reps,
      sets: 1,
      reps: 5,
      note: 'Each side. Feet wide, shift all the way onto one bent leg, other leg straight, heel down.',
    },
    {
      slug: 'hollow_hold',
      name: 'Hollow hold',
      trackingType: time_sets,
      sets: 3,
      sec: 20,
      note: 'On back, low back pressed flat into the floor, arms and legs extended and lifted. If the back arches, tuck the knees until it doesn’t.',
    },
    {
      slug: 'side_plank',
      name: 'Side plank',
      trackingType: time_sets,
      sets: 2,
      sec: 20,
      note: 'Each side. On the forearm, hips stacked and lifted. Brace, don’t twist.',
    },
  ],
  // "The intent is one block, the same every day" (the record's Scheduling). Each athlete's own days
  // are chosen when they are put on it.
  weekdays: [...WEEKDAYS],
} satisfies StarterDefinition);

/** Every starter, by slug: what `copyStarter` writes. */
export const STARTERS: Readonly<Record<StarterSlug, StarterDefinition>> = deepFreeze({
  [STARTER_SLUG.daily_five]: DAILY_FIVE,
});

/** The program's and its workout's ids inside {@link starterWorld}: placeholders a writer replaces. */
export const STARTER_WORLD_PROGRAM = 'p950';
const STARTER_WORLD_WORKOUT = 'w9501';

export type StarterWorld = {
  world: World;
  /** The world's program: {@link STARTER_WORLD_PROGRAM}. */
  programId: string;
  /** Each world item key's library slug, so a writer can resolve the item. */
  slugOf: ReadonlyMap<FixtureItemKey, string>;
};

/**
 * **A starter as a fixture `World`**, the shape the program writers are fed from
 * (`writers/program/write-world.ts`) and the read-only screen's `programView` reads (spec K11).
 *
 * The world's item keys are the prototype's (`FIXTURE_ITEM_KEYS`, pinned to it), and they do not
 * cover every movement here, so the adapter lends them in order, whatever each names: item `i` takes the `i`-th key, with the
 * starter's own name and type. Which key it is never leaves this function: a writer resolves an item
 * through `slugOf`, and `starters.test.ts` holds that every name, set, rep, second and note that comes
 * out equals the constant's row, in order. The keys no item uses keep the prototype's entries, which
 * nothing reads (the world has no entries and nobody on it).
 *
 * `today` is read only by `programView`'s own `today`, for the screen; a writer passes none, since no
 * write reads the world's day.
 */
export function starterWorld(starter: StarterDefinition, today = ''): StarterWorld {
  if (starter.items.length > FIXTURE_ITEM_KEYS.length) {
    throw new Error(`starterWorld: ${starter.slug} has more items than the world has keys`);
  }
  const catalog = baseCatalog();
  const slugOf = new Map<FixtureItemKey, string>();
  const items: ProtoItem[] = starter.items.map((item, i) => {
    const iid = FIXTURE_ITEM_KEYS[i]!;
    catalog[iid] = { name: item.name, type: item.trackingType };
    slugOf.set(iid, item.slug);
    return {
      iid,
      note: item.note,
      ss: null,
      sets: item.sets,
      ...(item.reps === undefined ? {} : { reps: item.reps }),
      ...(item.sec === undefined ? {} : { sec: item.sec }),
    };
  });
  const slot = [{ label: '', wid: STARTER_WORLD_WORKOUT }];
  const week = Object.fromEntries(
    WEEKDAYS.map((day) => [day, starter.weekdays.includes(day) ? [...slot] : []]),
  ) as Record<Weekday, Array<{ label: string; wid: string }>>;
  const proto: ProtoWorld = {
    today,
    athletes: [],
    catalog,
    programs: [
      {
        id: STARTER_WORLD_PROGRAM,
        name: starter.name,
        workouts: [
          {
            wid: STARTER_WORLD_WORKOUT,
            name: starter.name,
            desc: starter.description,
            rests: {},
            items,
          },
        ],
        week,
      },
    ],
    assign: {},
    entries: [],
  };
  return { world: stamped(proto), programId: STARTER_WORLD_PROGRAM, slugOf };
}
