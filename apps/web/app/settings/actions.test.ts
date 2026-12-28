import {
  E2E_SESSION_BYPASS_USER,
  RENAME_HOUSEHOLD_REFUSAL,
  type RenameHouseholdResult,
} from '@mat-plan/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The group rename's action (`GROUP-1` PR 1): the shared boundary matrices, then what it answers and
 * what it reads again. The DAL is mocked: its refusal order (a member is `not_owner`, never written)
 * is `lib/dal/household-settings.test.ts`'s, and that the write stays in the caller's own group is
 * `db:verify`'s (`packages/db/scripts/verify/household.ts`).
 */
vi.mock('next/cache', async () => (await import('@/test/action-boundaries')).nextCache());
vi.mock('next/navigation', async () => (await import('@/test/action-boundaries')).nextNavigation());
vi.mock('@/lib/dal/session', () => ({
  sessionUserOrNull: vi.fn(async () => ({ userId: PRINCIPAL })),
}));
vi.mock(
  '@/lib/rate-limit',
  async (importOriginal: () => Promise<typeof import('@/lib/rate-limit')>) =>
    (await import('@/test/action-boundaries')).rateLimit(importOriginal),
);
vi.mock('@/lib/dal/profiles', () => ({ getProfileByPublicId: vi.fn(async () => null) }));
vi.mock('@/lib/dal/household-settings', () => ({
  renameCallersHousehold: vi.fn(async () => RENAMED),
}));

import { revalidatePath } from 'next/cache';

import { SETTINGS_PATH } from '@/lib/constants';
import * as householdSettings from '@/lib/dal/household-settings';
import { describeActionMatrices, writer } from '@/test/action-matrix';

import * as actions from './actions';
import { ACTION_REGISTRY } from './actions.registry';

const { renameHouseholdAction } = actions;
const { renameCallersHousehold } = householdSettings;

const PRINCIPAL = E2E_SESSION_BYPASS_USER;
const RENAMED = { ok: true } as const;
const body = () => ({ name: 'Mat Rats', seenName: 'Home' });
const INVALID = { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.invalid } as const;
const NOT_FOUND = { ok: false, reason: RENAME_HOUSEHOLD_REFUSAL.not_found } as const;

beforeEach(() => vi.clearAllMocks());

describeActionMatrices({
  testFile: import.meta.url,
  module: actions,
  writerModules: [householdSettings],
  registry: ACTION_REGISTRY,
  profileId: '019826b4-0000-7000-8000-000000000001',
  principal: PRINCIPAL,
  bindings: {
    renameHouseholdAction: {
      fn: renameHouseholdAction,
      writers: [writer(renameCallersHousehold, RENAMED)],
      invalid: { key: 'seenName', value: '', answer: INVALID },
      scopeMiss: () => vi.mocked(renameCallersHousehold).mockResolvedValueOnce(NOT_FOUND),
    },
  },
  validBody: { renameHouseholdAction: body },
});

const settingsReadAgain = () =>
  expect(vi.mocked(revalidatePath).mock.calls).toStrictEqual([[SETTINGS_PATH]]);

describe('renameHouseholdAction (GROUP-1)', () => {
  it.each([
    ['an empty name', { ...body(), name: '' }],
    ['a name of 61 code points', { ...body(), name: '💪'.repeat(61) }],
    ['a line break inside the name', { ...body(), name: 'Mat\nRats' }],
    ['no name it was opened under', { name: 'Mat Rats' }],
    ['a string', 'Mat Rats'],
  ])('%s is invalid, and the DAL is never called', async (_label, input) => {
    expect(await renameHouseholdAction(input)).toStrictEqual(INVALID);
    expect(renameCallersHousehold).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('a group id in the body is dropped: the DAL gets the two names and nothing else', async () => {
    await renameHouseholdAction({
      ...body(),
      householdPublicId: '019826b4-0000-7000-8000-0000000000aa',
    });
    expect(renameCallersHousehold).toHaveBeenCalledWith(body());
  });

  it('ok answers ok alone, and reads Group settings again', async () => {
    vi.mocked(renameCallersHousehold).mockResolvedValueOnce({
      ok: true,
      id: 4242,
    } as RenameHouseholdResult);
    expect(await renameHouseholdAction(body())).toStrictEqual(RENAMED);
    settingsReadAgain();
  });

  it('stale carries the current name, nothing more, and reads Group settings again', async () => {
    const stale = {
      ok: false,
      reason: RENAME_HOUSEHOLD_REFUSAL.stale,
      current: 'Our Place',
    } as const;
    vi.mocked(renameCallersHousehold).mockResolvedValueOnce({
      ...stale,
      householdId: 4242,
    } as RenameHouseholdResult);
    expect(await renameHouseholdAction(body())).toStrictEqual(stale);
    settingsReadAgain();
  });

  it.each([
    RENAME_HOUSEHOLD_REFUSAL.not_owner,
    RENAME_HOUSEHOLD_REFUSAL.not_found,
    RENAME_HOUSEHOLD_REFUSAL.retry,
    RENAME_HOUSEHOLD_REFUSAL.invalid,
  ])('%s carries its word alone and reads nothing again: nothing was written', async (reason) => {
    vi.mocked(renameCallersHousehold).mockResolvedValueOnce({
      ok: false,
      reason,
      current: 'leak',
    } as unknown as RenameHouseholdResult);
    expect(await renameHouseholdAction(body())).toStrictEqual({ ok: false, reason });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
