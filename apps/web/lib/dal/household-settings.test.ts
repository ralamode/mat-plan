import { HOUSEHOLD_ROLE, RENAME_HOUSEHOLD_REFUSAL } from '@mat-plan/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * **The group rename's DAL** (`GROUP-1` PR 1; plan `docs/plans/beta1-group-rename.md` § Test plan):
 * the refusal order, and what reaches Sentry and the log. The DAL and the scope resolver are real;
 * the membership row comes from `household.test.ts`'s recording pool, and the two `@mat-plan/db`
 * functions this module calls are mocked. What the writer stores, in whose group, is `db:verify`'s
 * (`packages/db/scripts/verify/household.ts`).
 */
const { state, recording, captureMessage, renameHousehold, householdName } = await vi.hoisted(
  async () => {
    const { createRecordingDb } = await import('./recording-db');
    const { HOUSEHOLD_ROLE: ROLE } = await import('@mat-plan/shared');
    const state = {
      /** The caller's live membership, or none. */
      membership: [[4242, ROLE.owner]] as unknown[][],
      /** A fresh principal per case: `reportAuthorityRefusal` reports once per principal per process. */
      principal: 'user_groupRenameFixture0',
    };
    const recording = createRecordingDb((sql) =>
      /from "household_members"/.test(sql) ? state.membership : [],
    );
    const { vi: v } = await import('vitest');
    return {
      state,
      recording,
      captureMessage: v.fn(),
      renameHousehold: v.fn(async () => ({ ok: true }) as const),
      householdName: v.fn(async () => 'Mat Rats' as string | null),
    };
  },
);

vi.mock('./db', () => ({ db: recording.db }));
vi.mock('@sentry/nextjs', () => ({ captureMessage }));
vi.mock('./session', () => ({ getCurrentUser: async () => ({ userId: state.principal }) }));
vi.mock('@mat-plan/db', async (importOriginal: () => Promise<typeof import('@mat-plan/db')>) => ({
  ...(await importOriginal()),
  renameHousehold,
  householdName,
}));

import { getHouseholdName, renameCallersHousehold } from './household-settings';

const NAME = 'Mat Rats';
const BODY = { name: NAME, seenName: 'Home' };
const authorityEvents = () =>
  captureMessage.mock.calls.filter(([m]) => m === 'athlete authority refused');

let principalSeq = 0;
beforeEach(() => {
  vi.clearAllMocks();
  state.membership = [[4242, HOUSEHOLD_ROLE.owner]];
  state.principal = `user_groupRenameFixture${++principalSeq}`;
});

describe('renameCallersHousehold (GROUP-1)', () => {
  it('an admin’s rename reaches the writer with an owner scope and the input, and answers its answer', async () => {
    renameHousehold.mockResolvedValueOnce({
      ok: false,
      reason: RENAME_HOUSEHOLD_REFUSAL.stale,
      current: 'Our Place',
    } as never);
    expect(await renameCallersHousehold(BODY)).toStrictEqual({
      ok: false,
      reason: RENAME_HOUSEHOLD_REFUSAL.stale,
      current: 'Our Place',
    });
    expect(renameHousehold).toHaveBeenCalledTimes(1);
    const [exec, owner, input] = renameHousehold.mock.calls[0] as unknown as [
      unknown,
      { role: string },
      unknown,
    ];
    expect(exec).toBe(recording.db);
    expect(owner.role).toBe(HOUSEHOLD_ROLE.owner);
    expect(input).toStrictEqual(BODY);
    expect(authorityEvents()).toHaveLength(0);
  });

  it('a member gets not_owner; the writer is never called; one fixed event, with no name', async () => {
    state.membership = [[4242, HOUSEHOLD_ROLE.member]];
    expect(await renameCallersHousehold(BODY)).toStrictEqual({
      ok: false,
      reason: RENAME_HOUSEHOLD_REFUSAL.not_owner,
    });
    expect(renameHousehold).not.toHaveBeenCalled();
    expect(authorityEvents()).toStrictEqual([
      [
        'athlete authority refused',
        {
          level: 'warning',
          tags: { authority_outcome: 'owner_only', authority_action: 'rename_household' },
        },
      ],
    ]);
    expect(JSON.stringify(captureMessage.mock.calls)).not.toContain(NAME);
    expect(JSON.stringify(captureMessage.mock.calls)).not.toContain('Home');
  });

  it('no group is not_found, the same answer as no session, and nothing is reported or written', async () => {
    state.membership = [];
    expect(await renameCallersHousehold(BODY)).toStrictEqual({
      ok: false,
      reason: RENAME_HOUSEHOLD_REFUSAL.not_found,
    });
    expect(renameHousehold).not.toHaveBeenCalled();
    expect(authorityEvents()).toHaveLength(0);
  });

  it('a database error reaches the log with no name in it', async () => {
    renameHousehold.mockRejectedValueOnce(
      new Error(`Failed query: update "households" set "name" = $1\nparams: ${NAME},Home`),
    );
    const error = await renameCallersHousehold(BODY).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(error?.name).toBe('DbWriteError');
    expect(error?.message).toBe('renameHousehold failed (Error)');
    expect(`${error?.message}\n${error?.stack}`).not.toContain(NAME);
    expect(error).not.toHaveProperty('cause');
  });
});

describe('getHouseholdName (GROUP-1)', () => {
  it('reads the caller’s group’s name through its scope', async () => {
    expect(await getHouseholdName()).toBe(NAME);
    expect(householdName).toHaveBeenCalledTimes(1);
  });

  it('is null with no group, and reads nothing', async () => {
    state.membership = [];
    expect(await getHouseholdName()).toBeNull();
    expect(householdName).not.toHaveBeenCalled();
  });

  it('a database error reaches the log with no name in it', async () => {
    householdName.mockRejectedValueOnce(new Error(`Failed query: select\nparams: ${NAME}`));
    const error = await getHouseholdName().then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(error?.message).toBe('householdName failed (Error)');
    expect(`${error?.message}\n${error?.stack}`).not.toContain(NAME);
  });
});
