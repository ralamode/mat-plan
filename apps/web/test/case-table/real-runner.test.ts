import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DAY_PLAN_FIXTURE_SOURCES } from '@mat-plan/shared/program/fixtures';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * 🔴 **The real runner: each case through the real Server Actions, against a migrated PGlite**
 * (Beta 1 chunk 0, PR 6; plan § Refresh · PR 6).
 *
 * The actions run for real down to the database: `enterMutation`, the session, the household
 * resolver, the DAL, the writers' transactions and the day's resolver. Only the edges are mocked:
 * the DB client (handed the gate over this file's PGlite), Clerk's `auth()` and whether Clerk is
 * configured, the session bypass (off), the limiter's check, today's date and `next/cache`.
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

vi.mock('@/lib/dal/db', () => ({ db: gate.client }));
vi.mock('@clerk/nextjs/server', () => boundaries.clerkServer());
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
  amendRowAction,
  logRowAction,
  reorderProgramsAction,
  retickRowAction,
  untickRowAction,
} from '@/app/p/[profileId]/row-actions';
import { PROGRAM_ACTIONS } from '@/app/programs/actions.contract';
import { getDayPlan } from '@/lib/dal/day/day';
import { MUTATING_ACTIONS } from '@/test/action-registry';
import { WEB_DIR } from '@/test/source-scan';

import { type Case, exactlyOne, itemNamed, type Transport } from './case';
import { CASES } from './cases';
import { tickReadUntick } from './cases/tick-read-untick';
import { WITHOUT_A_CASE } from './coverage';
import type { Observed } from './gate';

const OWNER = 'user_caseTableOwner';
const NOBODY = 'user_caseTableNobody';

/** The day page's object, member for member (pinned to `page.tsx` below, E6). */
const DAY_ACTIONS = {
  logRow: logRowAction,
  untickRow: untickRowAction,
  retickRow: retickRowAction,
  amendRow: amendRowAction,
  reorderPrograms: reorderProgramsAction,
};

let household: Awaited<ReturnType<typeof testDb.seedTestHousehold>>;

/** Each watched member's call, with the transactions the gate saw during it (E1 step 7). */
const calls: { member: string; transactions: Observed['transactions'] }[] = [];

function watched<A, R>(member: string, call: (input: A) => Promise<R>) {
  return async (input: A): Promise<R> => {
    gate.observe();
    const answer = await call(input);
    calls.push({ member, transactions: { ...gate.observed.transactions } });
    return answer;
  };
}

/** The case's fixture source: its world, athlete and day. */
function sourceOf(c: Case) {
  if (!(c.from in DAY_PLAN_FIXTURE_SOURCES)) throw new Error(`${c.id}: no fixture "${c.from}"`);
  return DAY_PLAN_FIXTURE_SOURCES[c.from as keyof typeof DAY_PLAN_FIXTURE_SOURCES];
}

function realTransport(c: Case): Transport {
  const source = sourceOf(c);
  const profilePublicId = household.athletes[source.athlete];
  if (!profilePublicId) throw new Error(`the seed has no athlete ${source.athlete}`);
  return {
    day: {
      ...DAY_ACTIONS,
      logRow: watched('logRow', DAY_ACTIONS.logRow),
      untickRow: watched('untickRow', DAY_ACTIONS.untickRow),
    },
    programs: { ...PROGRAM_ACTIONS, putOn: watched('putOn', PROGRAM_ACTIONS.putOn) },
    programNamed(name) {
      const program = exactlyOne(
        source.world.programs.filter((p) => p.name === name),
        `program "${name}"`,
        `${c.from}'s world`,
      );
      return household.programs[program.id]!;
    },
    async readDay() {
      const who = boundaries.signedIn.userId;
      boundaries.signedIn.userId = OWNER;
      try {
        const plan = await getDayPlan({
          profilePublicId,
          day: source.day,
          today: source.world.today,
        });
        if (!plan) throw new Error(`${c.from}: the day did not resolve`);
        return plan;
      } finally {
        boundaries.signedIn.userId = who;
      }
    },
    stored: {
      hiddenAt: (entryPublicId) => testDb.hiddenAtOf(real, entryPublicId),
      sets: (entryPublicId) => testDb.storedSetsOf(real, entryPublicId),
      counts: () => testDb.storedCounts(real),
    },
    async withNoDatabase(call) {
      gate.observe();
      gate.cut('all');
      try {
        return await call();
      } finally {
        gate.mend();
        expect(gate.observed.refused, 'the call touched the database').toBeNull();
      }
    },
    session: {
      userId: async () => (await auth()).userId,
      memberships: () => testDb.membershipsOf(real, boundaries.signedIn.userId ?? ''),
    },
  };
}

/** Sign in as the case says, set today to its source's, and run its steps on the real transport. */
async function run(c: Case): Promise<void> {
  boundaries.signedIn.userId = c.as === 'owner' ? OWNER : NOBODY;
  boundaries.localDay.today = sourceOf(c).world.today;
  await c.steps(realTransport(c));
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
  it('(a) with the database cut away, E1 fails for the gate’s reason and writes nothing', async () => {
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
    for (const { member, transactions } of calls) {
      expect(transactions.started, member).toBeGreaterThan(0);
      expect(transactions, member).toStrictEqual({
        started: transactions.started,
        entered: transactions.started,
        completed: transactions.started,
      });
    }
  });

  it('(b) with only `transaction` cut, each writer is reached and fails opening it', async () => {
    boundaries.signedIn.userId = OWNER;
    boundaries.localDay.today = sourceOf(tickReadUntick).world.today;
    const t = realTransport(tickReadUntick);
    const plan = await t.readDay();
    const { workout, item } = itemNamed(plan, 'Side plank');
    const before = await testDb.storedCounts(real);
    const writes = {
      putOn: () =>
        t.programs!.putOn!({
          programPublicId: t.programNamed!('Adult One’s program'),
          profilePublicIds: [plan.profilePublicId],
          from: plan.today,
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
      await run(c);
    },
  );
});

describe('coverage, by name, from the registry (E5)', () => {
  const members: Record<string, { name: string } | undefined> = {
    ...DAY_ACTIONS,
    ...PROGRAM_ACTIONS,
  };
  const covered = new Set(
    CASES.map((c) => {
      const member = members[c.action];
      if (!member) throw new Error(`${c.id}: ${c.action} is not a member of the real transport`);
      return member.name;
    }),
  );
  const registered = Object.keys(MUTATING_ACTIONS);

  it('every registered action has a case or a reason, never both', () => {
    expect(registered.length).toBeGreaterThan(20);
    expect(registered.filter((name) => covered.has(name) === name in WITHOUT_A_CASE)).toEqual([]);
  });

  it('every listed name is still registered, and every case’s action is', () => {
    expect(Object.keys(WITHOUT_A_CASE).filter((name) => !registered.includes(name))).toEqual([]);
    expect([...covered].filter((name) => !registered.includes(name))).toEqual([]);
    expect([...covered].sort()).toEqual(['logRowAction', 'untickRowAction']);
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
