import { ACTIVITY_TYPE_KEYS, PROFILE_KIND, ROW_REFUSAL } from '@mat-plan/shared';
import { CATALOG_MOVEMENTS } from '@mat-plan/shared/catalog/data';
import { CATALOG_FIXTURE } from '@mat-plan/shared/catalog/fixture';
import { DAY_PLAN_FIXTURES } from '@mat-plan/shared/program/fixtures';
import { DrizzleQueryError } from 'drizzle-orm/errors';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../db', () => ({ db: { the: 'db' } }));
// CAT-3 K29: the library in effect, set per test (under vitest the real `lib/env.ts` would pick the
// test library, since DATABASE_URL is local). The name-to-list map has its own test.
const library = vi.hoisted(() => ({ entries: undefined as unknown }));
vi.mock('../catalog-library', async () => {
  const { CATALOG_MOVEMENTS: real } = await import('@mat-plan/shared/catalog/data');
  library.entries = real;
  return {
    get CATALOG_LIBRARY() {
      return library.entries;
    },
  };
});
vi.mock('../household', () => ({ getHouseholdScope: vi.fn() }));
vi.mock('../catalog', () => ({ getActivityTypeIdByKey: vi.fn(async () => ACTIVITY_TYPE_ID) }));
vi.mock('../profiles', () => ({ listProfiles: vi.fn(async () => ATHLETES) }));
// Which id missed is `report-miss.test.ts`'s; here, only WHEN the DAL asks, and with which ids.
vi.mock('./report-miss', () => ({ reportRowMiss: vi.fn(async () => {}) }));
// A row write's one scope resolve and its athlete read are `row-scope.test.ts`'s (PERF-3 2a); here,
// what the DAL does with the answer.
vi.mock('./row-scope', () => ({ rowScope: vi.fn() }));
vi.mock('@mat-plan/db', () => ({
  resolveDayPlan: vi.fn(async () => RESOLVED),
  logRow: vi.fn(async () => LOGGED),
  untickRow: vi.fn(async () => ({ ...LOGGED, hiddenAt: HIDDEN_AT })),
  retickRow: vi.fn(async () => LOGGED),
  amendRow: vi.fn(async () => LOGGED),
  addExtra: vi.fn(async () => EXTRA),
  removeExtra: vi.fn(async () => ({ ...EXTRA, hiddenAt: HIDDEN_AT })),
  restoreExtra: vi.fn(async () => EXTRA),
}));

import {
  addExtra,
  amendRow,
  logRow,
  removeExtra,
  resolveDayPlan,
  restoreExtra,
  retickRow,
  untickRow,
} from '@mat-plan/db';

import { getActivityTypeIdByKey } from '../catalog';
import { db } from '../db';
import { getHouseholdScope } from '../household';
import { listProfiles } from '../profiles';
import { DbWriteError } from '../quiet-db-errors';
import {
  addDayExtra,
  amendDayRow,
  getDayPlan,
  logDayRow,
  removeDayExtra,
  restoreDayExtra,
  retickDayRow,
  untickDayRow,
} from './day';
import { reportRowMiss } from './report-miss';
import { rowScope } from './row-scope';

/**
 * The day DAL (FAM-1 steps 12b and 12d). Lane E's resolver and writers are mocked: what they decide (the
 * window, an archived athlete, the schedule, a replay) is proven by `db:verify` (`verify/day.ts`)
 * and the resolver's own tests. Here: the scope is the caller's, `today` is the argument handed in
 * and never a clock, `athletes` is added, an answer passes through as it is, and a thrown database
 * error carries no data out.
 */

const fixture = DAY_PLAN_FIXTURES['today-two-programs'];
const { athletes: _fixtureAthletes, ...RESOLVED } = fixture;
const SCOPE = { householdId: 7 } as never;
const ACTIVITY_TYPE_ID = 42;
const PROFILE_ID = fixture.profilePublicId;
const ENTRY_ID = '019826b4-0000-7000-8000-0000000000e1';
const HIDDEN_AT = '2026-11-17T18:30:00.000000Z';
const LOGGED = { ok: true, entryPublicId: ENTRY_ID, values: { reps: 5, quantities: [] } } as const;
const EXTRA = { ok: true, entryPublicId: ENTRY_ID, sets: 3, amount: 10, unit: null } as const;
// A day far from the real clock, so a DAL that read one would hand the writer a different day.
const TODAY = '2031-03-04';
// The row's day differs from today, so a DAL that handed the writer `day` as `today` is caught.
const YESTERDAY = '2031-03-03';
const ATHLETES = [
  { id: PROFILE_ID, name: 'Athlete One', kind: PROFILE_KIND.kid, avatar: null },
  {
    id: '019826b4-0000-7000-8000-000000000002',
    name: 'Athlete Two',
    kind: PROFILE_KIND.kid,
    avatar: null,
  },
];

const write = {
  clientId: '019826b4-0000-7000-8000-0000000000c1',
  profilePublicId: PROFILE_ID,
  day: YESTERDAY,
  workoutPublicId: '019826b4-0000-7000-8000-0000000000b1',
  prescriptionPublicId: '019826b4-0000-7000-8000-0000000000d1',
  set: 1,
  values: { reps: 5, quantities: [] },
};
const untick = { profilePublicId: PROFILE_ID, day: YESTERDAY, entryPublicId: ENTRY_ID };
const retick = { ...untick, hiddenAt: HIDDEN_AT };
const amend = {
  profilePublicId: PROFILE_ID,
  entryPublicId: ENTRY_ID,
  values: { reps: 6, quantities: [] },
};

const newExtra = {
  clientId: '019826b4-0000-7000-8000-0000000000c2',
  profilePublicId: PROFILE_ID,
  day: YESTERDAY,
  itemPublicId: '019826b4-0000-7000-8000-0000000000a1',
  sets: 3,
  amount: 10,
};
const anExtraId = { ...untick, clientId: '019826b4-0000-7000-8000-0000000000c3' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getHouseholdScope).mockResolvedValue(SCOPE);
  vi.mocked(rowScope).mockResolvedValue(SCOPE);
  library.entries = CATALOG_MOVEMENTS;
});

describe('getDayPlan (FAM-1 12b)', () => {
  it('CAT-3 K29: on a fixtures database the day reads its labels from the test library', async () => {
    library.entries = CATALOG_FIXTURE;
    await getDayPlan({ profilePublicId: PROFILE_ID, day: YESTERDAY, today: TODAY });
    expect(vi.mocked(resolveDayPlan).mock.calls[0]?.[1]).toMatchObject({
      catalog: CATALOG_FIXTURE,
    });
  });

  it('resolves through the caller’s scope with the day and today handed in, and adds athletes', async () => {
    const plan = await getDayPlan({ profilePublicId: PROFILE_ID, day: YESTERDAY, today: TODAY });
    expect(resolveDayPlan).toHaveBeenCalledWith(db, {
      scope: SCOPE,
      profilePublicId: PROFILE_ID,
      day: YESTERDAY,
      today: TODAY,
      // C32: the real library, read by slug for a day item's coach label.
      catalog: CATALOG_MOVEMENTS,
    });
    expect(plan).toEqual({
      ...RESOLVED,
      athletes: ATHLETES.map((a) => ({ profilePublicId: a.id, name: a.name })),
    });
  });

  it('the resolver’s writable, future and canGoForward reach the plan unchanged', async () => {
    const flags = { writable: false, future: true, canGoForward: false };
    vi.mocked(resolveDayPlan).mockResolvedValueOnce({ ...RESOLVED, ...flags } as never);
    expect(
      await getDayPlan({ profilePublicId: PROFILE_ID, day: YESTERDAY, today: TODAY }),
    ).toMatchObject(flags);
  });

  it('an athlete the resolver does not find, no household, a non-uuid id or a non-day: null', async () => {
    vi.mocked(resolveDayPlan).mockResolvedValueOnce(null);
    expect(
      await getDayPlan({ profilePublicId: PROFILE_ID, day: YESTERDAY, today: TODAY }),
    ).toBeNull();

    vi.mocked(getHouseholdScope).mockResolvedValueOnce(null);
    expect(
      await getDayPlan({ profilePublicId: PROFILE_ID, day: YESTERDAY, today: TODAY }),
    ).toBeNull();
    expect(await getDayPlan({ profilePublicId: 'x', day: YESTERDAY, today: TODAY })).toBeNull();
    expect(
      await getDayPlan({ profilePublicId: PROFILE_ID, day: '2031-02-30', today: TODAY }),
    ).toBeNull();
    expect(
      await getDayPlan({ profilePublicId: PROFILE_ID, day: YESTERDAY, today: 'tomorrow' }),
    ).toBeNull();
    expect(resolveDayPlan).toHaveBeenCalledTimes(1);
  });

  it('reads the athlete list while the resolver is still answering (PERF-3 PR 4)', async () => {
    let answer!: (plan: typeof RESOLVED) => void;
    vi.mocked(resolveDayPlan).mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve)) as never,
    );
    const plan = getDayPlan({ profilePublicId: PROFILE_ID, day: YESTERDAY, today: TODAY });
    await vi.waitFor(() => expect(resolveDayPlan).toHaveBeenCalled());
    // Asked for before the day has answered: the two reads overlap, not one after the other.
    expect(listProfiles).toHaveBeenCalledTimes(1);
    answer(RESOLVED);
    expect((await plan)?.athletes).toHaveLength(ATHLETES.length);
  });
});

describe('the row writes (FAM-1 12b; Change, 12d)', () => {
  it('each write goes through the caller’s scope with today handed in, and answers as the writer did', async () => {
    expect(await logDayRow(write, TODAY)).toEqual(LOGGED);
    expect(getActivityTypeIdByKey).toHaveBeenCalledWith(ACTIVITY_TYPE_KEYS.workout_item);
    expect(logRow).toHaveBeenCalledWith(db, {
      scope: SCOPE,
      today: TODAY,
      activityTypeId: ACTIVITY_TYPE_ID,
      write,
    });

    expect(await untickDayRow(untick, TODAY)).toEqual({ ...LOGGED, hiddenAt: HIDDEN_AT });
    expect(untickRow).toHaveBeenCalledWith(db, { scope: SCOPE, today: TODAY, input: untick });

    expect(await retickDayRow(retick, TODAY)).toEqual(LOGGED);
    expect(retickRow).toHaveBeenCalledWith(db, { scope: SCOPE, today: TODAY, input: retick });

    expect(await amendDayRow(amend, TODAY)).toEqual(LOGGED);
    expect(amendRow).toHaveBeenCalledWith(db, { scope: SCOPE, today: TODAY, input: amend });

    // PERF-3 2a: each write resolves the household once, through `rowScope`, for the athlete its
    // input names, and never a second time.
    expect(vi.mocked(rowScope).mock.calls).toEqual([
      [PROFILE_ID],
      [PROFILE_ID],
      [PROFILE_ID],
      [PROFILE_ID],
    ]);
    expect(getHouseholdScope).not.toHaveBeenCalled();
  });

  it.each([
    ROW_REFUSAL.closed_day,
    ROW_REFUSAL.not_found,
    ROW_REFUSAL.slot_taken,
    ROW_REFUSAL.not_scheduled,
  ])('a writer’s %s is passed through as it is', async (reason) => {
    const refused = { ok: false, reason } as const;
    vi.mocked(logRow).mockResolvedValueOnce(refused);
    vi.mocked(untickRow).mockResolvedValueOnce(refused);
    vi.mocked(retickRow).mockResolvedValueOnce(refused);
    vi.mocked(amendRow).mockResolvedValueOnce(refused);
    expect(await logDayRow(write, TODAY)).toEqual(refused);
    expect(await untickDayRow(untick, TODAY)).toEqual(refused);
    expect(await retickDayRow(retick, TODAY)).toEqual(refused);
    expect(await amendDayRow(amend, TODAY)).toEqual(refused);
  });

  it('a ✓ the writer answers not_found asks which id missed, with the scope and the write; nothing else does', async () => {
    const notFound = { ok: false, reason: ROW_REFUSAL.not_found } as const;
    vi.mocked(logRow).mockResolvedValueOnce(notFound);
    expect(await logDayRow(write, TODAY)).toEqual(notFound);
    expect(vi.mocked(reportRowMiss).mock.calls).toEqual([[SCOPE, write]]);

    vi.mocked(reportRowMiss).mockClear();
    vi.mocked(logRow).mockResolvedValueOnce({ ok: false, reason: ROW_REFUSAL.slot_taken });
    await logDayRow(write, TODAY);
    await logDayRow(write, TODAY);
    vi.mocked(untickRow).mockResolvedValueOnce(notFound);
    vi.mocked(retickRow).mockResolvedValueOnce(notFound);
    vi.mocked(amendRow).mockResolvedValueOnce(notFound);
    await untickDayRow(untick, TODAY);
    await retickDayRow(retick, TODAY);
    // A Change carries only an entry id, as un-tick does: answered, not reported.
    expect(await amendDayRow(amend, TODAY)).toEqual(notFound);
    expect(reportRowMiss).not.toHaveBeenCalled();
  });

  /**
   * 🔴 **The wrong-owner refusal of the four row writes lives here since PERF-3 2a**, moved from the
   * action's `getProfileByPublicId` returning `null` (`row-actions.test.ts`). `rowScope` answers
   * `null` for an athlete outside the household and for no household alike (`row-scope.test.ts`
   * proves both, and the report); the answer is the same `not_found`, and lane E's writer never
   * runs, so an unknown athlete still means no writer call.
   */
  it('an athlete outside the household, or no household: not_found, and no writer runs', async () => {
    vi.mocked(rowScope).mockResolvedValue(null);
    const notFound = { ok: false, reason: ROW_REFUSAL.not_found };
    expect(await logDayRow(write, TODAY)).toEqual(notFound);
    expect(await untickDayRow(untick, TODAY)).toEqual(notFound);
    expect(await retickDayRow(retick, TODAY)).toEqual(notFound);
    expect(await amendDayRow(amend, TODAY)).toEqual(notFound);
    expect(logRow).not.toHaveBeenCalled();
    expect(untickRow).not.toHaveBeenCalled();
    expect(retickRow).not.toHaveBeenCalled();
    expect(amendRow).not.toHaveBeenCalled();
    // The athlete's miss is `rowScope`'s report; the ✓'s id-by-id report is never asked for.
    expect(reportRowMiss).not.toHaveBeenCalled();
    // The ✓ reads the activity type alongside the scope (PERF-3 2b): a shared reference read, so it
    // reveals nothing for a refused athlete. The other three writes never read it.
    expect(getActivityTypeIdByKey).toHaveBeenCalledTimes(1);
  });

  it('a ✓ reads the activity type while the scope is still resolving (PERF-3 2b)', async () => {
    let answer!: (scope: typeof SCOPE) => void;
    vi.mocked(rowScope).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const logged = logDayRow(write, TODAY);
    await Promise.resolve();
    // Asked for before the scope has answered: the two reads overlap, not one after the other.
    expect(getActivityTypeIdByKey).toHaveBeenCalledWith(ACTIVITY_TYPE_KEYS.workout_item);
    expect(logRow).not.toHaveBeenCalled();
    answer(SCOPE);
    expect(await logged).toEqual(LOGGED);
    expect(logRow).toHaveBeenCalledWith(db, {
      scope: SCOPE,
      today: TODAY,
      activityTypeId: ACTIVITY_TYPE_ID,
      write,
    });
  });

  it('a thrown database error leaves without the logged numbers', async () => {
    const leak = 'reps 5, knee sore';
    const failed = () =>
      new DrizzleQueryError(
        'insert into "entry_sets" ("note") values ($1)',
        [leak],
        new Error(leak),
      );
    vi.mocked(logRow).mockRejectedValueOnce(failed());
    vi.mocked(untickRow).mockRejectedValueOnce(failed());
    vi.mocked(retickRow).mockRejectedValueOnce(failed());
    vi.mocked(amendRow).mockRejectedValueOnce(failed());
    for (const call of [
      () => logDayRow(write, TODAY),
      () => untickDayRow(untick, TODAY),
      () => retickDayRow(retick, TODAY),
      () => amendDayRow(amend, TODAY),
    ]) {
      const thrown = await call().catch((error: unknown) => error);
      expect(thrown).toBeInstanceOf(DbWriteError);
      expect(String((thrown as Error).stack)).not.toContain(leak);
      expect((thrown as Error).message).not.toContain(leak);
    }
  });
});

/** The three extras writes (Beta 1 G1 chunk 2w 2w8): the row writes' rules, over their own writers. */
describe('the extras writes (Beta 1 K9)', () => {
  const calls = [
    ['addExtra', addExtra, () => addDayExtra(newExtra, TODAY)],
    ['removeExtra', removeExtra, () => removeDayExtra(anExtraId, TODAY)],
    ['restoreExtra', restoreExtra, () => restoreDayExtra(anExtraId, TODAY)],
  ] as const;

  it('each goes through the caller’s scope, once, with today handed in, and answers as the writer did', async () => {
    expect(await addDayExtra(newExtra, TODAY)).toEqual(EXTRA);
    expect(getActivityTypeIdByKey).toHaveBeenCalledWith(ACTIVITY_TYPE_KEYS.workout_item);
    expect(addExtra).toHaveBeenCalledWith(db, {
      scope: SCOPE,
      today: TODAY,
      activityTypeId: ACTIVITY_TYPE_ID,
      input: newExtra,
    });
    expect(await removeDayExtra(anExtraId, TODAY)).toEqual({ ...EXTRA, hiddenAt: HIDDEN_AT });
    expect(removeExtra).toHaveBeenCalledWith(db, { scope: SCOPE, today: TODAY, input: anExtraId });
    expect(await restoreDayExtra(anExtraId, TODAY)).toEqual(EXTRA);
    expect(restoreExtra).toHaveBeenCalledWith(db, { scope: SCOPE, today: TODAY, input: anExtraId });
    expect(vi.mocked(rowScope).mock.calls).toEqual([[PROFILE_ID], [PROFILE_ID], [PROFILE_ID]]);
    expect(getHouseholdScope).not.toHaveBeenCalled();
  });

  it.each(calls)(
    '🔴 %s for an athlete outside the household, or no household: not_found, and no writer runs',
    async (_name, writer, call) => {
      vi.mocked(rowScope).mockResolvedValueOnce(null);
      expect(await call()).toEqual({ ok: false, reason: ROW_REFUSAL.not_found });
      expect(writer).not.toHaveBeenCalled();
    },
  );

  it.each(calls)(
    '%s: a refusal passes through and is not reported as a row miss; a database error carries no data out',
    async (_name, writer, call) => {
      const refused = { ok: false, reason: ROW_REFUSAL.not_found } as const;
      vi.mocked(writer).mockResolvedValueOnce(refused);
      expect(await call()).toEqual(refused);
      expect(reportRowMiss).not.toHaveBeenCalled();

      const leak = 'Knee drill, 12.5';
      vi.mocked(writer).mockRejectedValueOnce(
        new DrizzleQueryError('insert into "entries" values ($1)', [leak], new Error(leak)),
      );
      const thrown = await call().catch((error: unknown) => error);
      expect(thrown).toBeInstanceOf(DbWriteError);
      expect(String((thrown as Error).stack)).not.toContain(leak);
    },
  );
});
