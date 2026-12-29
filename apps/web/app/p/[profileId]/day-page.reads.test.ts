import { HOUSEHOLD_ROLE } from '@mat-plan/shared';
import { createDb } from '@mat-plan/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * 🔴 **How many round trips the day page waits for** (PERF-3 PR 4,
 * [plan](../../../../../docs/plans/perf-3b-page-rerender.md) → "The split and order", row 4). A ✓'s
 * `refresh()` re-renders this page inside its response, so this is also the read half of every ✓.
 *
 * ## How it counts
 *
 * The real page (`TodayPage`), the real DAL and lane E's real resolver run over a **gated** pool:
 * every statement is held when it is sent. The harness lets everything that can start, start (two
 * macrotask turns; every other await here is already resolved), records what is in flight as one
 * round trip, answers all of it, and repeats until the page returns. So a round is one level of the
 * reads' dependency graph: the number of rounds is the critical path in sequential round trips, and
 * the widest round is the most statements one render holds connections for at once (the pool ceiling,
 * `docs/features/day-page.md` invariant 8). Each statement is named by `READS`, so a failure says
 * which read moved.
 *
 * ⚠️ **React's `cache()` is modelled, not real.** Outside a render it calls straight through
 * (`docs/lessons.md` → Next.js 16), which would add a membership lookup per DAL call and read the
 * athlete list twice, neither of which a render sends. Here it memoises by arguments, cleared before
 * each render, as React's does for one request.
 *
 * ## The world
 *
 * One athlete on one program, viewing today: one prescription of one set, ✓'d today, with a
 * Previous on an earlier day, and nothing weighed in. Every read the page can make on a writable day,
 * it makes. Before PR 4 the same 19 statements took 18 round trips, one at a time (this file run
 * against `main` at 49e235d0; the plan's as-built note for PR 4).
 */

const PROFILE_ID = '019826b4-0000-7000-8000-000000000001';
const PROGRAM_ID = '019826b4-0000-7000-8000-0000000000a1';
const WORKOUT_ID = '019826b4-0000-7000-8000-0000000000b1';
const PRESCRIPTION_ID = '019826b4-0000-7000-8000-0000000000d1';
const MOVEMENT_ID = '019826b4-0000-7000-8000-0000000000f1';
const ENTRY_ID = '019826b4-0000-7000-8000-0000000000e1';
const SET_ID = '019826b4-0000-7000-8000-0000000000c1';
const WEIGH_IN_ID = '019826b4-0000-7000-8000-0000000000e2';
const EXTRA_ID = '019826b4-0000-7000-8000-0000000000e3';
const HOUSEHOLD_ID = 4242;
/** Internal ids, as the rows carry them. */
const ID = { profile: 7, block: 100, workout: 10, prescription: 20, movement: 30, session: 50 };
const ENTRY = { today: 40, previous: 41, weighIn: 42, extra: 43 } as const;
const TODAY = '2031-03-04';
const TOMORROW = '2031-03-05';
/** The day after tomorrow: bound only when the page asks about tomorrow (its `onNextDay`). */
const AFTER_TOMORROW = '2031-03-06';
/** Three days back: read-only, so only a logged weigh-in makes the page read the one before it. */
const READ_ONLY_DAY = '2031-03-01';

/**
 * The world's three switches: whether the viewed day also holds a weigh-in (R4, BETA1-G1 3a), and
 * whether an earlier one exists for the read of the weigh-in before the day to find, and
 * whether an extra is logged today (2w8). All off by
 * default, so the first case's world is the one its docblock describes.
 */
const world = { weighedIn: false, weighedBefore: false, extra: false };
/** The earlier weigh-in, as `lastBodyweight` returns it when `world.weighedBefore`. */
const PRIOR = { value: 82, unit: 'lb', day: '2031-02-20' } as const;

/** Every statement the page sends, by what it reads. The first match names it. */
const READS = {
  scope: /^select "household_members"\."household_id"/,
  athlete: /^select "public_id", "name", "kind", "avatar", "routine_config"/,
  athletes: /^select "public_id", "name", "kind", "avatar", "archived_at"/,
  'plan: athlete': /^select "id", "archived_at" from "profiles"/,
  'plan: assignments': /^select "program_assignments"\."id"/,
  'plan: week slots': /^select "block_day_workouts"\."block_id"/,
  // Beta 1 G1 chunk 2w 2w5: what the athlete's schedule rules read (`scheduleFacts`).
  'plan: schedule facts': /^select "id", "archived_at", \(select coalesce\(json_agg/,
  'plan: logged rows':
    /^select "entries"\."id", "entries"\."public_id", "entries"\."prescription_set"/,
  // Beta 1 G1 chunk 2b: the slots an un-ticked set may be held in, on a writable day.
  'plan: held slots': /^select "entries"\."id", "entries"\."deleted_at", "entries"\."hide_reason"/,
  // Beta 1 G1 chunk 2w 2w8: the day's live extras (`readExtras`).
  'plan: extras': /^select "id", "public_id", "movement_id", to_char\("deleted_at"/,
  'plan: prescriptions': /^select "prescriptions"\."id"/,
  'plan: movements': /^select "id", "public_id", "name", "tracking_type"/,
  'plan: previous': /^select distinct on/,
  entries: /^select "entries"\."id", "entries"\."public_id", "entries"\."kind"/,
  clears: /^select to_char\("entries"\."deleted_at"/,
  'last bodyweight':
    /^select "entries"\."value_num", "entries"\."unit", "entries"\."activity_date"/,
  sets: /^select "id", "entry_id", "public_id", "idx", "reps"/,
  quantities: /^select "entry_set_id", "slot", "dimension", "unit", "value_num"/,
} as const;
type Read = keyof typeof READS;

function nameOf(text: string): Read {
  const name = (Object.keys(READS) as Read[]).find((n) => READS[n].test(text));
  if (!name) throw new Error(`a statement no read names:\n${text}`);
  return name;
}

/** `n` columns the reads leave empty (notes, labels, joined rows that did not match). */
const nulls = (n: number): null[] => Array.from({ length: n }, () => null);

/**
 * The world's answer to each statement. Rows are ARRAYS in the `.select({…})`'s order
 * (`lib/dal/recording-db.ts` says why). Unlisted reads answer no rows.
 */
function rowsFor(name: Read, values: unknown[]): unknown[][] {
  const tomorrow = values.includes(TOMORROW);
  switch (name) {
    case 'scope':
      return [[HOUSEHOLD_ID, HOUSEHOLD_ROLE.owner]];
    case 'athlete':
      return [[PROFILE_ID, 'Athlete', 'kid', null, null, '2026-01-01T00:00:00.000Z', null, true]];
    case 'athletes':
      return [[PROFILE_ID, 'Athlete', 'kid', null, null, true]];
    case 'plan: athlete':
      return [[ID.profile, null]];
    case 'plan: assignments': {
      // On the program today; asked about tomorrow (its next day bound), on it no longer, so
      // look-ahead falls back to today.
      const onDay = !values.includes(AFTER_TOMORROW);
      // Due on the day too (`dueOnDay`, chunk 2w 2w4): every weekday row is in effect.
      return [
        [1, ID.block, PROGRAM_ID, 'Program', 0, '2026-01-01', null, onDay, true, onDay, onDay],
      ];
    }
    case 'plan: week slots':
      return [[ID.block, 0, 'A', ID.workout, WORKOUT_ID, 'Workout', null]];
    case 'plan: schedule facts':
      // Seven lists, all empty: nothing moved, so the day is its week slots.
      return [[ID.profile, null, ...Array.from({ length: 7 }, () => [])]];
    case 'plan: logged rows':
      // Today, the one set's ✓; nothing on tomorrow.
      return tomorrow
        ? []
        : [
            [
              ...[ENTRY.today, ENTRY_ID, 1, '2031-03-04T18:00:00.000Z', '1 × 5', null, 'Squat'],
              ...[ID.movement, ID.session, 'Workout', ID.workout, WORKOUT_ID, null, true],
              ...[ID.block, PROGRAM_ID, true, ID.prescription, PRESCRIPTION_ID],
            ],
          ];
    case 'plan: extras':
      return world.extra && !tomorrow ? [[ENTRY.extra, EXTRA_ID, ID.movement, null]] : [];
    case 'plan: prescriptions':
      return [[ID.prescription, PRESCRIPTION_ID, ID.workout, ID.movement, 0, 1, '5', ...nulls(8)]];
    case 'plan: movements':
      return [[ID.movement, MOVEMENT_ID, 'Squat', 'reps', 'squat', null]];
    case 'plan: previous':
      return [[ENTRY.previous, ID.movement, 1]];
    case 'entries':
      // The same ✓, as the page's own entries read sees it: it carries a movement, so its sets are
      // read too. A weigh-in, when the world has one, carries none. The `null` after the logged name is
      // the group's own item's current name (MOV-1): the squat is the library's.
      return tomorrow
        ? []
        : [
            [ENTRY.today, ENTRY_ID, null, 'reps', 'Squat', null, ID.movement, null, 'done'].concat(
              nulls(11),
            ),
            ...(world.weighedIn
              ? [
                  [ENTRY.weighIn, WEIGH_IN_ID, null, 'lb', null, null, null, '84.5', 'done', null]
                    .concat(['bodyweight'])
                    .concat(nulls(10)),
                ]
              : []),
          ];
    case 'last bodyweight':
      // `numeric` arrives as text, as node-postgres returns it.
      return world.weighedBefore ? [[String(PRIOR.value), PRIOR.unit, PRIOR.day]] : [];
    case 'sets':
      // One live set, five reps, for each entry asked about (`readLiveSets`).
      return values
        .filter((v): v is number => typeof v === 'number')
        .map((entryId) => [1000 + entryId, entryId, SET_ID, 0, 5, false, false, 'done']);
    default:
      return [];
  }
}

type Held = { name: Read; values: unknown[]; release: () => void };

const { gate, renderCache } = vi.hoisted(() => {
  const gate = { held: [] as Held[] };
  /** React's per-request `cache()`, by arguments, cleared before each render. */
  const memos = new Set<Map<string, unknown>>();
  const renderCache = Object.assign(
    <A extends unknown[], R>(fn: (...args: A) => R) => {
      const memo = new Map<string, R>();
      memos.add(memo as Map<string, unknown>);
      return (...args: A): R => {
        const key = JSON.stringify(args);
        if (!memo.has(key)) memo.set(key, fn(...args));
        return memo.get(key)!;
      };
    },
    { clear: () => memos.forEach((m) => m.clear()) },
  );
  return { gate, renderCache };
});

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: renderCache,
}));
vi.mock('@/lib/dal/db', () => {
  // node-postgres is called as query(config) or query(config, params), as `recording-db.ts` records.
  const pool = {
    query: (q: { text: string; values?: unknown[] }, params?: unknown[]) =>
      new Promise((resolve) => {
        const name = nameOf(q.text);
        const values = params ?? q.values ?? [];
        gate.held.push({
          name,
          values,
          release: () => {
            const rows = rowsFor(name, values);
            resolve({ rows, rowCount: rows.length, fields: [] });
          },
        });
      }),
  };
  return { db: createDb(pool as unknown as Parameters<typeof createDb>[0]) };
});
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'user_dayPageReads' }) }));
vi.mock('@/lib/clerk', () => ({ clerkIsConfigured: () => true }));
vi.mock('@/lib/env', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/env')>()),
  sessionBypassUserId: () => null,
}));
vi.mock('@/lib/active-timezone', () => ({ getActiveTimeZone: async () => 'UTC' }));

import { BodyweightSection } from './bodyweight-section';
import TodayPage from './page';

/** Let everything that can start, start: every await here that is not a held statement settles. */
const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

type Round = { name: Read; values: unknown[] }[];

/**
 * Render the page once over the gate, answering what is in flight a round at a time until it
 * returns. Each round is the statements that were in flight together.
 */
async function roundsOf(d?: string): Promise<Round[]> {
  return (await rendered(d)).rounds;
}

/** As `roundsOf`, and the element tree the page returned. */
async function rendered(d?: string): Promise<{ rounds: Round[]; tree: unknown }> {
  const page = TodayPage({
    params: Promise.resolve({ profileId: PROFILE_ID }),
    searchParams: Promise.resolve(d === undefined ? {} : { d }),
  });
  // Observed now, awaited below: a rejection is never left unobserved while the rounds run.
  page.catch(() => {});
  const rounds: Round[] = [];
  for (;;) {
    await settle();
    if (gate.held.length === 0) break;
    const round = gate.held.splice(0);
    rounds.push(round.map(({ name, values }) => ({ name, values })));
    for (const q of round) q.release();
  }
  return { rounds, tree: await page };
}

/** Every element of one component type in a returned tree, found through children (none rendered). */
function elementsOf(tree: unknown, type: unknown): { props: Record<string, unknown> }[] {
  if (Array.isArray(tree)) return tree.flatMap((t) => elementsOf(t, type));
  if (typeof tree !== 'object' || tree === null || !('props' in tree)) return [];
  const el = tree as { type: unknown; props: Record<string, unknown> };
  return [...(el.type === type ? [el] : []), ...elementsOf(el.props.children, type)];
}

/**
 * A future day that falls back: the session and the athlete (2), tomorrow's plan (2: its athlete,
 * then the anchors, which find nothing on the day), the schedule facts after its assignments (1, chunk
 * 2w 2w5), then today's plan (8) with today's records beside it. 17 if the records waited for
 * today's plan (#858's review).
 */
const ROUNDS_ON_A_FALLBACK = 13;

const namesOf = (rounds: Round[]) => rounds.map((r) => r.map((q) => q.name).sort());

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  renderCache.clear();
  gate.held.length = 0;
  world.weighedIn = false;
  world.weighedBefore = false;
  world.extra = false;
});

describe('the day page reads what it needs at the same time (PERF-3 PR 4)', () => {
  it('today: 22 statements in 10 round trips (19 in 18 before), at most 5 in flight', async () => {
    const rounds = await roundsOf();
    // The same statements as before PR 4, by read, each one's SQL and values unchanged, plus chunk
    // 2b's held slots (`heldEntriesOnDay`), 2w5's schedule facts (`scheduleFacts`) and 2w8's extras
    // (`readExtras`), each of which adds a statement and no round trip.
    expect(
      rounds
        .flat()
        .map((q) => q.name)
        .sort(),
      'the statements one render sends',
    ).toEqual(
      (
        [
          'scope',
          'athlete',
          'plan: athlete',
          'plan: assignments',
          'plan: week slots',
          'plan: schedule facts',
          'plan: logged rows',
          'plan: held slots',
          'plan: extras',
          'sets', // the logged rows' values, and the held sets'
          'quantities',
          'plan: prescriptions',
          'plan: movements',
          'plan: previous',
          'sets', // Previous's values
          'quantities',
          'athletes',
          'entries',
          'clears',
          'sets', // the entries' sets
          'quantities',
          'last bodyweight',
        ] satisfies Read[]
      ).sort(),
    );
    // The dependency graph, one level per round trip.
    expect(namesOf(rounds), 'what is in flight together, round by round').toEqual([
      ['scope'],
      ['athlete'],
      // The plan's athlete, beside the athlete list and the day's records: none needs another.
      ['athletes', 'clears', 'entries', 'plan: athlete'],
      // The resolver's two anchors, and the entries' sets.
      // The held slots start beside the logged rows; the stored values wait for both.
      // So do the day's extras; with none logged there are no sets to read for them.
      ['plan: assignments', 'plan: extras', 'plan: held slots', 'plan: logged rows', 'sets'],
      // The schedule facts wait for the assignments, as the week's slots do.
      ['plan: schedule facts', 'plan: week slots', 'quantities', 'sets'],
      ['last bodyweight', 'plan: prescriptions', 'quantities'],
      ['plan: movements'],
      ['plan: previous'],
      ['sets'],
      ['quantities'],
    ]);
    expect(Math.max(...rounds.map((r) => r.length)), 'the widest round').toBe(5);
  });

  it('an extra logged today adds its sets and their quantities, and no round trip (2w8)', async () => {
    world.extra = true;
    const rounds = await roundsOf();
    expect(rounds, 'round trips').toHaveLength(10);
    expect(rounds.flat(), 'statements').toHaveLength(24);
    expect(Math.max(...rounds.map((r) => r.length)), 'the widest round').toBe(5);
    // Its movement rides the one movement read.
    expect(rounds.flat().filter((q) => q.name === 'plan: movements')).toHaveLength(1);
  });

  it('a future day that falls back reads today’s records once, beside today’s plan, in 13 rounds', async () => {
    const rounds = await roundsOf(TOMORROW);
    const bound = (name: Read) =>
      rounds
        .flat()
        .filter((q) => q.name === name)
        .map((q) => q.values);
    // Tomorrow's plan is read first and falls back; the records are read once, for today.
    expect(bound('plan: athlete')).toHaveLength(2);
    for (const name of ['entries', 'clears', 'last bodyweight'] as const) {
      expect(bound(name), name).toHaveLength(1);
      expect(bound(name)[0], name).toContain(TODAY);
      expect(bound(name)[0], name).not.toContain(TOMORROW);
    }
    // The records start with the SECOND plan (today's, after the fallback), never beside the first
    // (tomorrow's), whose day was not yet final.
    const names = namesOf(rounds);
    const planRounds = names.flatMap((r, i) => (r.includes('plan: athlete') ? [i] : []));
    const recordsRound = names.findIndex((r) => r.includes('entries'));
    expect(planRounds, 'the rounds the two plans start in').toHaveLength(2);
    expect(recordsRound, 'the records start beside the second plan').toBe(planRounds[1]);
    expect(rounds, 'round trips on a fallback').toHaveLength(ROUNDS_ON_A_FALLBACK);
  });

  it('a day with a weigh-in reads the one before it, in the same rounds as a day without (R4)', async () => {
    // Today, weighed in: "Last time" is not shown, but the change since last time needs the same
    // read (spec L12). Before R4 the page skipped it, so a change line could never be drawn.
    const plain = namesOf(await roundsOf());
    renderCache.clear();
    world.weighedIn = true;
    const rounds = await roundsOf();
    expect(
      namesOf(rounds),
      'the same reads, round by round, as a day with nothing weighed',
    ).toEqual(plain);
    const lastReads = rounds.flat().filter((q) => q.name === 'last bodyweight');
    expect(lastReads, 'one read of the weigh-in before the day').toHaveLength(1);
    expect(lastReads[0]!.values).toContain(TODAY);
  });

  it('a read-only day reads the weigh-in before it only when one is logged there (R4)', async () => {
    const lastReadsOn = (rounds: Round[]) =>
      rounds.flat().filter((q) => q.name === 'last bodyweight');
    // Nothing weighed: no ✓ row on a read-only day, so nothing to read ("Last time" is unchanged).
    const plain = await roundsOf(READ_ONLY_DAY);
    expect(lastReadsOn(plain), 'no weigh-in logged').toHaveLength(0);
    renderCache.clear();
    world.weighedIn = true;
    const weighed = await roundsOf(READ_ONLY_DAY);
    const reads = lastReadsOn(weighed);
    expect(reads, 'a weigh-in logged').toHaveLength(1);
    expect(reads[0]!.values).toContain(READ_ONLY_DAY);
    // It waits on the entries, as "Last time" does on a writable day: one more round at most.
    expect(weighed.length, 'round trips with the extra read').toBeLessThanOrEqual(plain.length + 1);
  });
});

describe('what the weigh-in before the day hands to the bodyweight section (R4)', () => {
  /** The bodyweight section's `last` ("Last time") and `prior` (the change since then) props. */
  async function handedOn(d?: string) {
    const sections = elementsOf((await rendered(d)).tree, BodyweightSection);
    expect(sections, 'one bodyweight section').toHaveLength(1);
    const { last, prior } = sections[0]!.props;
    return { last, prior };
  }
  const days = [
    ['a writable day (today)', undefined],
    ['a read-only day', READ_ONLY_DAY],
  ] as const;

  it.each(days)(
    'on %s, an earlier weigh-in reaches the change line only when one is logged',
    async (_, d) => {
      world.weighedBefore = true;
      const writable = d === undefined;
      // Nothing weighed in: "Last time" over the ✓ row, on a writable day only; no change line.
      expect(await handedOn(d), 'nothing logged').toEqual({
        last: writable ? PRIOR : null,
        prior: undefined,
      });
      renderCache.clear();
      world.weighedIn = true;
      // Weighed in: the change since the earlier one, on either kind of day; "Last time" is not shown.
      expect(await handedOn(d), 'a weigh-in logged').toEqual({
        last: null,
        prior: { weighIn: PRIOR },
      });
    },
  );

  it.each(days)(
    'on %s, "no weigh-in before" is said only after the read found none',
    async (_, d) => {
      // No earlier weigh-in exists. Nothing logged: no change line at all, never `{ weighIn: null }`,
      // which would claim the read ran and found nothing.
      expect(await handedOn(d), 'nothing logged').toEqual({ last: null, prior: undefined });
      renderCache.clear();
      world.weighedIn = true;
      expect(await handedOn(d), 'a weigh-in logged').toEqual({
        last: null,
        prior: { weighIn: null },
      });
    },
  );
});
