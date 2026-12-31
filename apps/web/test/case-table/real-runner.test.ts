import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { addDays, type WeekDraft, WEEKDAYS } from '@mat-plan/shared';
import { DAY_PLAN_FIXTURE_SOURCES } from '@mat-plan/shared/program/fixtures';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * 🔴 **The real runner: each case through the real Server Actions, against a migrated PGlite**
 * (Beta 1 chunk 0, PR 6; plan § Refresh · PR 6).
 *
 * The actions run for real down to the database: `enterMutation`, the session, the household
 * resolver, the DAL, the writers' transactions and the day's resolver. Only the edges are mocked:
 * the DB client (handed the gate over this file's PGlite), Clerk's `auth()` and whether Clerk is
 * configured, Clerk's `getUser` (each setup login's verified primary address, below), the session
 * bypass (off), the limiter's check, today's date and `next/cache`.
 *
 * **What this does NOT prove** (each stays with its own test): revalidation, the limiter, the
 * time-zone cookie, Clerk itself, and any lock's mode (`db:verify` proves that). A green case says
 * the action reached the database and stored what the case asserts, nothing more.
 *
 * **One database for the file, and each case owns its rows** (P19): every case runs alone (`-t`),
 * sets up its own preconditions and gives the same answer in any order. E1 and its controls are one
 * ordered scenario, below.
 */
const { boundaries, testDb, real, gate } = await vi.hoisted(async () => {
  const boundaries = await import('@/test/action-boundaries');
  // The one edge from `apps/web` into `packages/db/scripts` (pinned in `program-imports.test.ts`).
  const testDb = await import('../../../../packages/db/scripts/verify/test-database');
  const { gated } = await import('./gate');
  const real = testDb.createPglite();
  return { boundaries, testDb, real, gate: gated(real) };
});

/**
 * **Who Clerk says each setup login is** (chunk 2w 2w1): the verified primary address the setup
 * DAL compares with the admission the runner inserts. A login not listed has no primary address,
 * so setup would refuse it; the owner never reaches Clerk (a member is answered first).
 */
const clerk = vi.hoisted(() => {
  const VERIFIED_PRIMARY: Record<string, string> = {
    user_caseTableInvited: 'case-table-invited@example.test',
    user_caseTableJoinInvited: 'case-table-join-invited@example.test',
  };
  const PRIMARY = 'idn_caseTablePrimary';
  const getUser = async (id: string) => {
    const email = VERIFIED_PRIMARY[id];
    return {
      id,
      primaryEmailAddressId: email ? PRIMARY : null,
      emailAddresses: email
        ? [{ id: PRIMARY, emailAddress: email, verification: { status: 'verified' } }]
        : [],
    };
  };
  return { VERIFIED_PRIMARY, clerkClient: async () => ({ users: { getUser } }) };
});

vi.mock('@/lib/dal/db', () => ({ db: gate.client }));
vi.mock('@clerk/nextjs/server', () => ({
  ...boundaries.clerkServer(),
  clerkClient: clerk.clerkClient,
}));
vi.mock('@/lib/clerk', (importOriginal) => boundaries.clerk(importOriginal));
vi.mock('@/lib/env', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/env')>()),
  sessionBypassUserId: () => null,
}));
vi.mock('@/lib/rate-limit', (importOriginal) => boundaries.rateLimit(importOriginal));
vi.mock('@/lib/active-timezone', () => boundaries.activeTimezone());
vi.mock('next/cache', () => boundaries.nextCache());

import { auth } from '@clerk/nextjs/server';

import {
  addExtraAction,
  amendRowAction,
  logRowAction,
  removeExtraAction,
  reorderProgramsAction,
  restoreExtraAction,
  retickRowAction,
  untickRowAction,
} from '@/app/p/[profileId]/row-actions';
import { moveWorkoutAction } from '@/app/programs/actions';
import { PROGRAM_ACTIONS } from '@/app/programs/actions.contract';
import { renameHouseholdAction } from '@/app/settings/actions';
import { setupHouseholdAction } from '@/app/setup-actions';
import { getDayPlan } from '@/lib/dal/day/day';
import { EXPORT_ATHLETE, EXPORT_OWNER, seedExportAthlete } from '@/lib/csv/export-athlete';
import { buildExportZip } from '@/lib/dal/export';
import { getProgramView } from '@/lib/dal/program/reads';
import { MUTATING_ACTIONS } from '@/test/action-registry';
import { WEB_DIR } from '@/test/source-scan';

import { type Case, exactlyOne, SETUP_MEMBERS, type Transport } from './case';
import { CASES } from './cases';
import { noHouseholdTick } from './cases/no-household-tick';
import { PROGRAM, tickReadUntick } from './cases/tick-read-untick';
import { WITHOUT_A_CASE } from './coverage';
import { RG_ID } from './register';
import type { Observed } from './gate';

const OWNER = 'user_caseTableOwner';
const NOBODY = 'user_caseTableNobody';
const INVITED = 'user_caseTableInvited';
const JOIN_INVITED = 'user_caseTableJoinInvited';
/** Each `as` a case can name, to the login it signs in as: a new one fails to compile here. */
const LOGIN: Record<Case['as'], string> = {
  owner: OWNER,
  'no-household': NOBODY,
  invited: INVITED,
  'join-invited': JOIN_INVITED,
};
/**
 * The admission each setup login starts from, inserted by `run` before its case (each such case
 * runs once per file, so its admission is its own): `invited` a live create admission, and
 * `join-invited` a join admission to the seed household (RG48, "seeded directly").
 */
const ADMITTED: Partial<Record<Case['as'], 'create' | 'join'>> = {
  invited: 'create',
  'join-invited': 'join',
};
/** The admission `run` inserted for the case now running, by id. */
let admissionId: number | null = null;

/** The day page's object, member for member (pinned to `page.tsx` below, E6). */
const DAY_ACTIONS = {
  logRow: logRowAction,
  untickRow: untickRowAction,
  retickRow: retickRowAction,
  amendRow: amendRowAction,
  reorderPrograms: reorderProgramsAction,
  moveWorkout: moveWorkoutAction,
  addExtra: addExtraAction,
  removeExtra: removeExtraAction,
  restoreExtra: restoreExtraAction,
};

/** The setup screen's object (chunk 2w 2w1), member for member: its one write. */
const SETUP_ACTIONS = { setupHousehold: setupHouseholdAction };

/** Group settings' one write (`GROUP-1`). */
const GROUP_ACTIONS = { renameHousehold: renameHouseholdAction };

let household: Awaited<ReturnType<typeof testDb.seedTestHousehold>>;

/** Each watched member's call, with the transactions the gate saw during it (E1 step 7). */
const calls: { member: string; transactions: Observed['transactions'] }[] = [];

function watched<A, R>(member: string, call: (input: A) => Promise<R>) {
  return async (input: A): Promise<R> => {
    gate.observe();
    try {
      return await call(input);
    } finally {
      // A call that throws was still made: a case that expects its action to refuse by throwing
      // has called it.
      calls.push({ member, transactions: { ...gate.observed.transactions } });
    }
  };
}

/** Every member of an actions object, watched (P69 (3)): a case's calls are all on the record. */
function watchedAll<T extends object>(actions: T): T {
  return Object.fromEntries(
    Object.entries(actions).map(([member, call]) => [
      member,
      watched(member, call as (input: unknown) => Promise<unknown>),
    ]),
  ) as T;
}

/**
 * The case's fixture source: its world, athlete and day. The database holds one world, the seed's,
 * so a source on another world, or one that starts from a `before`, fails here by name rather than
 * running against rows its literals do not describe.
 */
function sourceOf(c: Case) {
  if (!(c.from in DAY_PLAN_FIXTURE_SOURCES)) throw new Error(`${c.id}: no fixture "${c.from}"`);
  const source = DAY_PLAN_FIXTURE_SOURCES[c.from as keyof typeof DAY_PLAN_FIXTURE_SOURCES];
  if (source.world !== DAY_PLAN_FIXTURE_SOURCES[testDb.SEEDED_SOURCE].world || source.before)
    throw new Error(`${c.id}: "${c.from}" is not the seeded world (${testDb.SEEDED_SOURCE}'s)`);
  return source;
}

/** The athlete `run` made for the case now running (`Case.ownAthlete`), by public id. */
let caseAthlete: string | null = null;
/** The week a case changed (`takeOffWeek`), as it was: `run` puts it back. */
let weekBefore: WeekDraft | null = null;

/** Reading is how a case observes, so it is always as the household's owner. */
async function asOwner<T>(read: () => Promise<T>): Promise<T> {
  const who = boundaries.signedIn.userId;
  boundaries.signedIn.userId = OWNER;
  try {
    return await read();
  } finally {
    boundaries.signedIn.userId = who;
  }
}

async function readDayOf(profilePublicId: string, day: string, from: string) {
  const plan = await getDayPlan({ profilePublicId, day, today: boundaries.localDay.today! });
  if (!plan) throw new Error(`${from}: ${day} did not resolve`);
  return plan;
}

function realTransport(c: Case): Transport {
  const source = sourceOf(c);
  const profilePublicId = caseAthlete ?? household.athletes[source.athlete];
  if (!profilePublicId) throw new Error(`the seed has no athlete ${source.athlete}`);
  return {
    day: watchedAll(DAY_ACTIONS),
    programs: watchedAll(PROGRAM_ACTIONS),
    setup: watchedAll(SETUP_ACTIONS),
    group: watchedAll(GROUP_ACTIONS),
    programNamed(name) {
      const program = exactlyOne(
        source.world.programs.filter((p) => p.name === name),
        `program "${name}"`,
        `${c.from}'s world`,
      );
      const publicId = household.programs[program.id];
      if (!publicId) throw new Error(`the seed wrote no program ${program.id}`);
      return publicId;
    },
    readDay: (day = source.day) => asOwner(() => readDayOf(profilePublicId, day, c.from)),
    async workoutNamed(name) {
      const { today } = source.world;
      const days = WEEKDAYS.map((n) => addDays(today, n));
      const plans = await asOwner(() =>
        Promise.all(days.map((day) => readDayOf(profilePublicId, day, c.from))),
      );
      const ids = new Set(
        plans.flatMap((p) =>
          p.workouts.filter((w) => w.name === name).map((w) => w.workoutPublicId),
        ),
      );
      return exactlyOne([...ids], `workout "${name}"`, `the week from ${today}`)!;
    },
    setToday(day) {
      boundaries.localDay.today = day;
    },
    async takeOffWeek(program, workout, weekday) {
      const programPublicId = this.programNamed!(program);
      const workoutPublicId = await this.workoutNamed(workout);
      const view = await asOwner(() => getProgramView(programPublicId, source.world.today, 'UTC'));
      if (!view) throw new Error(`${c.id}: no program "${program}"`);
      weekBefore ??= { programPublicId, days: view.week };
      const days = structuredClone(view.week);
      days[weekday] = days[weekday].filter((slot) => slot.workoutPublicId !== workoutPublicId);
      expect(days[weekday].length, 'the workout was on that weekday').toBe(
        view.week[weekday].length - 1,
      );
      expect(await PROGRAM_ACTIONS.saveWeek({ programPublicId, days })).toMatchObject({ ok: true });
    },
    stored: {
      hide: (entryPublicId, token) => testDb.storedHide(real, entryPublicId, token),
      sets: (entryPublicId) => testDb.storedSetsOf(real, entryPublicId),
      counts: () => testDb.storedCounts(real),
      moves: () => testDb.storedMovesOf(real, profilePublicId),
      households: () => testDb.storedHouseholds(real),
      groupName: () => testDb.storedGroupName(real),
      async admission() {
        if (admissionId === null)
          throw new Error(`${c.id}: signed in as ${c.as}, admitted nowhere`);
        return testDb.storedAdmission(real, admissionId, LOGIN[c.as]);
      },
    },
    async withNoDatabase(call) {
      gate.observe();
      gate.cut('all');
      let answer: Awaited<ReturnType<typeof call>>;
      try {
        answer = await call();
      } finally {
        gate.mend();
      }
      // After the call, so a throw from it is reported as itself.
      expect(gate.observed.refused, 'the call touched the database').toBeNull();
      return answer;
    },
    session: {
      userId: async () => (await auth()).userId,
      memberships: () => testDb.membershipsOf(real, boundaries.signedIn.userId ?? ''),
    },
  };
}

/**
 * Sign in as the case says, set today to its source's, and run its steps on the real transport. A
 * register case (an `RG` id) whose steps never call its `action` fails (P69 (3)): an empty case does
 * not activate its entry.
 */
async function run(c: Case): Promise<void> {
  boundaries.signedIn.userId = LOGIN[c.as];
  boundaries.localDay.today = sourceOf(c).world.today;
  calls.length = 0;
  const admitted = ADMITTED[c.as];
  admissionId = admitted
    ? await testDb.admitForCase(real, clerk.VERIFIED_PRIMARY[LOGIN[c.as]]!, admitted)
    : null;
  caseAthlete = null;
  if (c.ownAthlete) {
    const { world, athlete } = sourceOf(c);
    const [on] = world.assign[athlete]!;
    caseAthlete = await testDb.addCaseAthlete(real, household.programs[on!.prog]!, on!.from);
  }
  try {
    await c.steps(realTransport(c));
  } finally {
    caseAthlete = null;
    const week = weekBefore;
    weekBefore = null;
    if (week)
      expect(await asOwner(() => PROGRAM_ACTIONS.saveWeek(week))).toMatchObject({ ok: true });
  }
  if (RG_ID.test(c.id) && !calls.some((call) => call.member === c.action))
    throw new Error(`${c.id}: its steps never called ${c.action}`);
}

beforeAll(async () => {
  try {
    await testDb.migratePglite(real);
    household = await testDb.seedTestHousehold(real, [OWNER]);
  } catch (e) {
    await real.$client.close();
    throw e;
  }
}, 60_000);

afterAll(async () => {
  await real.$client.close();
});

afterEach(() => {
  gate.mend();
  boundaries.reset();
});

describe('E1, the write case, and its controls (one ordered scenario: a file runs its tests in order)', () => {
  it('(a) with the database cut away, E1 fails at its first read, for the gate’s reason', async () => {
    const before = await testDb.storedCounts(real);
    gate.observe();
    gate.cut('all');
    try {
      await expect(run(tickReadUntick)).rejects.toMatchObject({
        name: 'DbWriteError',
        message: expect.stringMatching(/ failed \(DbTouched\)$/),
      });
      expect(gate.observed.refused).toEqual(expect.any(String));
    } finally {
      gate.mend();
    }
    expect(await testDb.storedCounts(real)).toStrictEqual(before);
  });

  it('E1: put on, ✓, read, un-tick, read, each write in a transaction that ran', async () => {
    calls.length = 0;
    await run(tickReadUntick);
    expect(calls.map((call) => call.member)).toEqual(['putOn', 'logRow', 'untickRow']);
    // Each writer opens exactly one transaction, and its callback ran to the end.
    for (const { member, transactions } of calls)
      expect(transactions, member).toStrictEqual({ started: 1, entered: 1, completed: 1 });
  });

  // Needs nothing E1 wrote: each writer fails before it reads, so any planned item will do.
  it('(b) with only `transaction` cut, each writer is reached and fails opening it', async () => {
    boundaries.signedIn.userId = OWNER;
    boundaries.localDay.today = sourceOf(tickReadUntick).world.today;
    const t = realTransport(tickReadUntick);
    const plan = await t.readDay();
    const first = plan.workouts.flatMap((w) =>
      w.items.filter((i) => i.prescriptionPublicId).map((i) => ({ workout: w, item: i })),
    )[0];
    if (!first) throw new Error('(b) needs a planned item on the day');
    const { workout, item } = first;
    const before = await testDb.storedCounts(real);
    const writes = {
      putOn: () =>
        t.programs!.putOn!({
          programPublicId: t.programNamed!(PROGRAM),
          profilePublicIds: [plan.profilePublicId],
          from: plan.today,
          weekdays: [...WEEKDAYS],
        }),
      logRow: () =>
        t.day.logRow({
          clientId: '019826b4-0000-7000-8000-0000000000c6',
          profilePublicId: plan.profilePublicId,
          day: plan.day,
          workoutPublicId: workout.workoutPublicId!,
          prescriptionPublicId: item.prescriptionPublicId!,
          set: 2,
          values: { quantities: [{ slot: 'primary', unit: 'sec', value: 20 }] },
        }),
      // The writer opens its transaction before it reads the entry, so any well-formed id reaches it.
      untickRow: () =>
        t.day.untickRow({
          profilePublicId: plan.profilePublicId,
          day: plan.day,
          entryPublicId: '019826b4-0000-7000-8000-0000000000e6',
        }),
    };
    for (const [writer, write] of Object.entries(writes)) {
      gate.observe();
      gate.cut('transaction');
      try {
        await expect(write(), writer).rejects.toMatchObject({
          name: 'DbWriteError',
          message: `${writer} failed (DbTouched)`,
        });
      } finally {
        gate.mend();
      }
      expect(gate.observed.refused, writer).toBe('transaction');
      expect(gate.observed.transactions.entered, writer).toBe(0);
    }
    expect(await testDb.storedCounts(real)).toStrictEqual(before);
  });
});

describe('every other case that lists the real runner', () => {
  it.each(CASES.filter((c) => c !== tickReadUntick && c.runners.includes('real')))(
    '$id',
    async (c) => {
      calls.length = 0;
      await run(c);
      // Signed in as anyone but the owner, no watched write opened a transaction. The day writers
      // write only inside `rowTransaction` today, so their writes were refused before any; a write
      // added outside a transaction would not show here, which is why a case still compares
      // `stored.counts()` before and after. Setup is the exception: it is the one write a login
      // with no household is meant to reach, and it decides inside its one transaction (the
      // re-check under `lock_timeout`), so a setup case holds its refusals by its stored reads.
      if (c.as !== 'owner') {
        expect(calls.length, 'the case called a watched write').toBeGreaterThan(0);
        for (const { member, transactions } of calls)
          if (!(SETUP_MEMBERS as readonly string[]).includes(member))
            expect(transactions, member).toStrictEqual({ started: 0, entered: 0, completed: 0 });
      }
    },
  );
});

describe('a register case activates only when its steps call its action (P69 (3))', () => {
  it('control: an RG case with empty steps fails through run(), and writes nothing', async () => {
    const before = await testDb.storedCounts(real);
    const empty: Case = {
      ...tickReadUntick,
      id: 'RG02',
      action: 'moveWorkout',
      steps: async () => {},
    };
    await expect(run(empty)).rejects.toThrow('RG02: its steps never called moveWorkout');
    expect(await testDb.storedCounts(real)).toStrictEqual(before);
  });

  it('control: a watched call that throws is still on the record, so it counts as called', async () => {
    calls.length = 0;
    const throwing = watched('moveWorkout', async (_input: unknown) => {
      throw new Error('refused by throwing');
    });
    await expect(throwing(undefined)).rejects.toThrow('refused by throwing');
    expect(calls.map((call) => call.member)).toEqual(['moveWorkout']);
  });

  it('control: an RG case whose steps call another member, not its action, fails', async () => {
    // The steps call `logRow` (refused: no household) and write nothing; the action is another.
    const before = await testDb.storedCounts(real);
    const other: Case = { ...noHouseholdTick, id: 'RG02', action: 'moveWorkout' };
    await expect(run(other)).rejects.toThrow('RG02: its steps never called moveWorkout');
    expect(calls.map((call) => call.member)).toContain('logRow');
    expect(await testDb.storedCounts(real)).toStrictEqual(before);
  });
});

describe('coverage, by name, from the registry (E5)', () => {
  const objects: Record<string, { name: string } | undefined>[] = [
    DAY_ACTIONS,
    PROGRAM_ACTIONS,
    SETUP_ACTIONS,
    GROUP_ACTIONS,
  ];
  /** The Server Action behind a member: one function, or the member is ambiguous and fails. */
  const actionOf = (c: Case) => {
    const names = new Set(objects.map((o) => o[c.action]?.name).filter(Boolean));
    if (names.size !== 1)
      throw new Error(`${c.id}: ${c.action} is behind ${names.size} actions on the real transport`);
    return [...names][0]!;
  };
  // Only a case the real runner runs covers a Server Action: a fake passing proves nothing about it.
  const realCases = () => CASES.filter((c) => c.runners.includes('real'));
  const covered = () => new Set(realCases().map(actionOf));
  const registered = Object.keys(MUTATING_ACTIONS);

  it('every registered action has a case or a reason, never both', () => {
    expect(registered.length).toBeGreaterThan(20);
    const real = covered();
    expect(registered.filter((name) => real.has(name) === name in WITHOUT_A_CASE)).toEqual([]);
  });

  it('every listed name is still registered, and every case’s action is', () => {
    expect(Object.keys(WITHOUT_A_CASE).filter((name) => !registered.includes(name))).toEqual([]);
    const real = [...covered()];
    expect(real.filter((name) => !registered.includes(name))).toEqual([]);
    expect(real.sort()).toEqual([
      'amendRowAction',
      'logRowAction',
      'moveWorkoutAction',
      'renameHouseholdAction',
      'setupHouseholdAction',
      'untickRowAction',
    ]);
  });
});

describe("the runner's day object is the day page's (E6)", () => {
  it('member for member, read from page.tsx', () => {
    const page = readFileSync(join(WEB_DIR, 'app/p/[profileId]/page.tsx'), 'utf8');
    const body = /const dayActions = \{([^}]*)\};/.exec(page)?.[1];
    expect(body, 'page.tsx builds `dayActions` inline').toBeDefined();
    const onPage = [...body!.matchAll(/(\w+):\s*(\w+),?/g)].map(([, key, value]) => [key, value]);
    expect(onPage.length).toBeGreaterThan(0);
    expect(Object.entries(DAY_ACTIONS).map(([key, action]) => [key, action.name])).toEqual(onPage);
  });
});

/**
 * **Today's export, byte for byte** (Beta 1 gate 2, S4 PR 1, EX1): the real `buildExportZip`, over the
 * invented athlete in `lib/csv/export-athlete.ts`, against the files in `lib/csv/export-golden/`.
 *
 * 🔴 **A red here means a file people already download has changed.** If nobody decided that, fix the
 * code. If somebody did (a new column, say), re-record in that PR and say why in its description: run
 * this test with `-u`, read the diff of `export-golden/`, then change `ZIP_SHA256` by hand, which `-u`
 * does not touch.
 */
describe("today's export, byte for byte (S4 PR 1)", () => {
  const GOLDEN = join(WEB_DIR, 'lib/csv/export-golden');
  const ZIP_SHA256 = 'd459cefc8ab236b5aa24f5376225a25f071ef22b76fd82ca6d2b9377576020f1';

  /** The zip's files, by its central directory: every file is stored, never compressed. */
  function filesIn(zip: Uint8Array): Map<string, string> {
    const bytes = Buffer.from(zip);
    const files = new Map<string, string>();
    const end = bytes.length - 22;
    let at = bytes.readUInt32LE(end + 16);
    for (let n = bytes.readUInt16LE(end + 10); n > 0; n -= 1) {
      const size = bytes.readUInt32LE(at + 24);
      const nameEnd = at + 46 + bytes.readUInt16LE(at + 28);
      const local = bytes.readUInt32LE(at + 42);
      const data = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
      files.set(
        bytes.toString('utf8', at + 46, nameEnd),
        bytes.toString('utf8', data, data + size),
      );
      at = nameEnd;
    }
    return files;
  }

  beforeAll(() => seedExportAthlete(real));

  it('every file, and the zip itself, is what it was', async () => {
    boundaries.signedIn.userId = EXPORT_OWNER;
    const zip = await buildExportZip(EXPORT_ATHLETE);
    expect(zip, 'the owner gets an export').not.toBeNull();
    const files = filesIn(zip!);

    for (const [path, content] of files)
      await expect(content, path).toMatchFileSnapshot(join(GOLDEN, path));
    // No golden file is left without its file in the zip.
    const recorded = await readdir(GOLDEN, { recursive: true, encoding: 'utf8' });
    expect(recorded.filter((path) => path.endsWith('.csv')).sort()).toEqual(
      [...files.keys()].sort(),
    );
    expect(createHash('sha256').update(zip!).digest('hex')).toBe(ZIP_SHA256);
  });

  it('holds nothing hidden, and nothing of a teammate', async () => {
    boundaries.signedIn.userId = EXPORT_OWNER;
    const all = [...filesIn((await buildExportZip(EXPORT_ATHLETE))!).values()].join('');
    expect(all).not.toMatch(/HIDDEN|TEAMMATE|HIGHER SET|99/);
  });
});
