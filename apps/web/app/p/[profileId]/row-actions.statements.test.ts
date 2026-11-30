import { ROW_REFUSAL } from '@mat-plan/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * 🔴 **What one row write costs before lane E's writer runs** (PERF-3 PR 2a,
 * [plan](../../../../../docs/plans/perf-3b-page-rerender.md) → Acceptance, "2a / 2b").
 *
 * The four row actions run for real, through `enterMutation`, the session, the day DAL and the
 * scope resolver, over the recording pool (`lib/dal/recording-db.ts`). Only the edges are replaced:
 * Clerk's `auth()` (counted), the limiter, the time-zone cookie, `refresh()`, and lane E's four
 * writers, which answer as a stored row would. The writers' own statements are not counted: 2a does
 * not touch them, and they are proved by `db:verify` (`scripts/verify/day.ts`).
 *
 * ⚠️ **React's `cache()` memoises nothing here, and that is the point, not a gap.** Outside a
 * render, React's `cache()` calls straight through, which is also what it does inside a Server
 * Action in production (`docs/lessons.md` → Next.js 16). So these counts are the action's real
 * counts, not a test's.
 *
 * | Per write (each kind)       | Before 2a | After 2a |
 * | --------------------------- | --------- | -------- |
 * | Clerk `auth()`              | 3         | 2        |
 * | membership lookups          | 2         | 1        |
 * | statements before the write | 3 (✓: 4)  | 2 (✓: 3) |
 *
 * Before: the session (`auth()` 1), the action's `getProfileByPublicId` (`auth()` 2, membership 1,
 * the profile with its `EXISTS`), then the DAL's own scope (`auth()` 3, membership 2), and for a ✓
 * the activity type. After: the session, then one scope in the DAL (`auth()` 2, membership 1) and
 * the athlete in it, and for a ✓ the activity type. The `auth()` left over is `enterMutation`'s; the
 * other actions that still resolve twice are a `tech-debt.md` row.
 */
const { recording, auth, athlete } = await vi.hoisted(async () => {
  const { createRecordingDb, oneHouseholdThenEmpty } = await import('@/lib/dal/recording-db');
  const athlete = { found: true };
  return {
    athlete,
    recording: createRecordingDb((sql) => {
      // The athlete is this household's: one row, in the order either pre-read selects
      // (`public_id` first). Extra columns are ignored by a narrower select. With `found` off, no
      // row: unknown, foreign and deleted look alike to a scoped read.
      if (/from "profiles"/.test(sql)) {
        if (!athlete.found) return [];
        return [
          [PROFILE_ID, 'Athlete', 'kid', null, null, '2026-01-01T00:00:00.000Z', null, false],
        ];
      }
      // The ✓'s activity type (`getActivityTypeIdByKey`).
      if (/from "activity_types"/.test(sql)) return [[ACTIVITY_TYPE_ID, null]];
      return oneHouseholdThenEmpty(sql);
    }),
    auth: vi.fn(async () => ({ userId: 'user_statementCountPrincipal' })),
  };
});

const PROFILE_ID = '019826b4-0000-7000-8000-000000000001';
const ENTRY_ID = '019826b4-0000-7000-8000-0000000000e1';
const ACTIVITY_TYPE_ID = 42;
const HIDDEN_AT = '2026-11-17T18:30:00.000000Z';
const TODAY = '2031-03-04';
const LOGGED = { ok: true, entryPublicId: ENTRY_ID, values: { reps: 5, quantities: [] } } as const;

vi.mock('@/lib/dal/db', () => ({ db: recording.db }));
// The real session module, with Clerk configured and `auth()` counted: `getCurrentUser()` is the one
// caller of `auth()` (`session.ts`), so this counts every principal lookup the write makes.
vi.mock('@clerk/nextjs/server', () => ({ auth }));
vi.mock('@/lib/clerk', () => ({ clerkIsConfigured: () => true }));
vi.mock('@/lib/env', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/env')>()),
  sessionBypassUserId: () => null,
}));
vi.mock('@/lib/rate-limit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rate-limit')>()),
  checkMutationLimit: vi.fn(async () => ({ allowed: true, reason: 'ok' })),
}));
vi.mock('@/lib/active-timezone', () => ({ getActiveLocalDay: vi.fn(async () => TODAY) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), refresh: vi.fn() }));
// Lane E's writers answer as a stored row would; everything else in the package is real.
vi.mock('@mat-plan/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mat-plan/db')>()),
  logRow: vi.fn(async () => LOGGED),
  untickRow: vi.fn(async () => ({ ...LOGGED, hiddenAt: HIDDEN_AT })),
  retickRow: vi.fn(async () => LOGGED),
  amendRow: vi.fn(async () => LOGGED),
}));

import { amendRow, logRow, retickRow, untickRow } from '@mat-plan/db';

import { amendRowAction, logRowAction, retickRowAction, untickRowAction } from './row-actions';

const untickInput = { profilePublicId: PROFILE_ID, day: TODAY, entryPublicId: ENTRY_ID };
const KINDS = [
  {
    kind: '✓',
    call: () =>
      logRowAction({
        clientId: '019826b4-0000-7000-8000-0000000000c1',
        profilePublicId: PROFILE_ID,
        day: TODAY,
        workoutPublicId: '019826b4-0000-7000-8000-0000000000b1',
        prescriptionPublicId: '019826b4-0000-7000-8000-0000000000d1',
        set: 1,
        values: { reps: 5, quantities: [] },
      }),
    writer: logRow,
    statements: 3,
  },
  { kind: 'un-✓', call: () => untickRowAction(untickInput), writer: untickRow, statements: 2 },
  {
    kind: 're-✓',
    call: () => retickRowAction({ ...untickInput, hiddenAt: HIDDEN_AT }),
    writer: retickRow,
    statements: 2,
  },
  {
    kind: 'Change',
    call: () =>
      amendRowAction({
        profilePublicId: PROFILE_ID,
        entryPublicId: ENTRY_ID,
        values: { reps: 6, quantities: [] },
      }),
    writer: amendRow,
    statements: 2,
  },
] as const;

const membershipLookups = () =>
  recording.queries.filter((q) => /from "household_members"/.test(q.text)).length;

beforeEach(() => {
  vi.clearAllMocks();
  recording.queries.length = 0;
  athlete.found = true;
});

describe('a row write resolves the household once (PERF-3 2a)', () => {
  it.each(KINDS)(
    'a $kind: one membership lookup, two auth() calls, $statements statements before the writer',
    async ({ call, writer, statements }) => {
      expect(await call()).toMatchObject({ ok: true });
      expect(writer).toHaveBeenCalledTimes(1);
      expect(membershipLookups(), 'membership lookups per write').toBe(1);
      expect(auth, 'auth() calls per write').toHaveBeenCalledTimes(2);
      expect(
        recording.queries.map((q) => q.text),
        'statements the action and the DAL send',
      ).toHaveLength(statements);
    },
  );

  it.each(KINDS)(
    'a $kind for an athlete not in the household: not_found, and the writer never runs',
    async ({ call, writer }) => {
      athlete.found = false;
      expect(await call()).toEqual({ ok: false, reason: ROW_REFUSAL.not_found });
      expect(writer).not.toHaveBeenCalled();
      // The miss is reported (`reportScopeMiss`'s existence probe: the same id, no household
      // conjunct), as `getProfileByPublicId` reported it before 2a.
      const probe = recording.queries.filter(
        (q) => /from "profiles"/.test(q.text) && !/household_id/.test(q.text),
      );
      expect(probe.map((q) => q.values)).toEqual([[PROFILE_ID, 1]]);
    },
  );
});
