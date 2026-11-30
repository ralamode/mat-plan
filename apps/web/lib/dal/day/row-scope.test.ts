import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `rowScope` (PERF-3 PR 2a): a row write's one household resolve and the athlete in it, run over the
 * recording pool so the emitted SQL is the real builder's. Moved here from the action: until 2a the
 * wrong-household refusal of the four row writes was the action's `getProfileByPublicId` returning
 * `null` (`row-actions.test.ts`'s matrix rows).
 *
 * What this proves: the athlete read carries the household conjunct, bound to the resolved
 * household; a miss (no athlete in the scope, or no scope at all) answers `null` and reports
 * `resolve_profile` once with the id sent; and a hit reports nothing. Which rows the predicate
 * returns against two real households is `db:verify`'s (`isLiveProfile`'s matrix).
 */
const { recording, athlete } = await vi.hoisted(async () => {
  const { createRecordingDb, oneHouseholdThenEmpty } = await import('../recording-db');
  const athlete = { found: true, household: true };
  return {
    athlete,
    recording: createRecordingDb((sql) => {
      if (/from "household_members"/.test(sql) && !athlete.household) return [];
      if (/from "profiles"/.test(sql)) return athlete.found ? [[PROFILE_ID]] : [];
      return oneHouseholdThenEmpty(sql);
    }),
  };
});

const PROFILE_ID = '019826b4-0000-7000-8000-000000000001';

vi.mock('../db', () => ({ db: recording.db }));
// The scope resolver reads the principal first; `../session` is the seam (see `../profiles.test.ts`).
vi.mock('../session', () => ({
  getCurrentUser: async () => ({ userId: 'user_recordingDbFixturePrincipal' }),
}));
// A PARTIAL mock: the real scope resolver and constants; only the report is replaced.
vi.mock('../household', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../household')>()),
  reportScopeMiss: vi.fn(async () => {}),
}));

import { reportScopeMiss, SCOPE_MISS_ACTION } from '../household';
import { ONE_HOUSEHOLD_ID, queryMatching, whereOf } from '../recording-db';
import { rowScope } from './row-scope';

const RESOLVE_PROFILE_MISS = [
  [{ action: SCOPE_MISS_ACTION.resolveProfile, profilePublicId: PROFILE_ID }],
];

beforeEach(() => {
  vi.clearAllMocks();
  recording.queries.length = 0;
  athlete.found = true;
  athlete.household = true;
});

describe('rowScope (PERF-3 2a)', () => {
  it('reads the athlete inside the resolved household, and answers that scope', async () => {
    const scope = await rowScope(PROFILE_ID);
    expect(scope).not.toBeNull();
    const read = queryMatching(recording, /from "profiles"/);
    expect(whereOf(read)).toContain('"profiles"."household_id" = $');
    expect(whereOf(read)).toContain('"profiles"."deleted_at" is null');
    expect(read.values).toEqual(expect.arrayContaining([PROFILE_ID, ONE_HOUSEHOLD_ID]));
    expect(reportScopeMiss).not.toHaveBeenCalled();
  });

  it('resolves the household once: one membership lookup, then one athlete read', async () => {
    await rowScope(PROFILE_ID);
    expect(recording.queries.map((q) => /from "household_members"/.test(q.text))).toEqual([
      true,
      false,
    ]);
  });

  it('🔴 an athlete not in the household (unknown, deleted or another’s): null, reported once as resolve_profile', async () => {
    athlete.found = false;
    expect(await rowScope(PROFILE_ID)).toBeNull();
    expect(vi.mocked(reportScopeMiss).mock.calls).toEqual(RESOLVE_PROFILE_MISS);
  });

  it('an id that is not a uuid: null, nothing read and nothing reported, as getProfileByPublicId does', async () => {
    expect(await rowScope('not-a-uuid')).toBeNull();
    expect(recording.queries).toEqual([]);
    expect(reportScopeMiss).not.toHaveBeenCalled();
  });

  it('no household for the caller: null, no athlete read, reported once as resolve_profile', async () => {
    athlete.household = false;
    expect(await rowScope(PROFILE_ID)).toBeNull();
    expect(recording.queries.some((q) => /from "profiles"/.test(q.text))).toBe(false);
    expect(vi.mocked(reportScopeMiss).mock.calls).toEqual(RESOLVE_PROFILE_MISS);
  });
});
