import {
  E2E_SESSION_BYPASS_USER,
  MOVEMENT_RENAME_REFUSAL,
  type MovementRenameResult,
} from '@mat-plan/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The rename action (`MOV-1`): the shared boundary matrices, then what it answers and what it reads
 * again. The DAL is mocked: that another household's id is `not_found` and that nothing else is
 * written are `db:verify`'s (`packages/db/scripts/verify/movement-rename.ts`).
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
vi.mock('@/lib/dal/program/own-items', () => ({ renameOwnItem: vi.fn(async () => RENAMED) }));

import { revalidatePath } from 'next/cache';

import { athletePath, SETTINGS_MOVEMENTS_PATH } from '@/lib/constants';
import * as ownItems from '@/lib/dal/program/own-items';
import { PROGRAMS_PATH } from '@/lib/program-routes';
import { describeActionMatrices, writer } from '@/test/action-matrix';

import * as actions from './actions';
import { ACTION_REGISTRY } from './actions.registry';

const { renameMovementAction } = actions;
const { renameOwnItem } = ownItems;

const PRINCIPAL = E2E_SESSION_BYPASS_USER;
const ITEM_ID = '019826b4-0000-7000-8000-0000000000d1';
const RENAMED = {
  ok: true,
  publicId: ITEM_ID,
  name: 'Porch Jump',
  previousName: 'Porch Jumpz',
} as const;
const body = () => ({ movementPublicId: ITEM_ID, name: 'Porch Jump', seenName: 'Porch Jumpz' });
const INVALID = { ok: false, reason: MOVEMENT_RENAME_REFUSAL.invalid } as const;
const NOT_FOUND = { ok: false, reason: MOVEMENT_RENAME_REFUSAL.not_found } as const;

beforeEach(() => vi.clearAllMocks());

describeActionMatrices({
  testFile: import.meta.url,
  module: actions,
  writerModules: [ownItems],
  registry: ACTION_REGISTRY,
  profileId: '019826b4-0000-7000-8000-000000000001',
  principal: PRINCIPAL,
  bindings: {
    renameMovementAction: {
      fn: renameMovementAction,
      writers: [writer(renameOwnItem, RENAMED)],
      invalid: { key: 'movementPublicId', value: 'not-a-uuid', answer: INVALID },
      scopeMiss: () => vi.mocked(renameOwnItem).mockResolvedValueOnce(NOT_FOUND),
    },
  },
  validBody: { renameMovementAction: body },
});

/** Whole calls: without its kind, a pattern path or the builder's layout reads nothing again. */
const EVERY_PAGE_THAT_SHOWS_A_NAME = [
  [SETTINGS_MOVEMENTS_PATH],
  [PROGRAMS_PATH, 'layout'],
  [athletePath('[profileId]'), 'page'],
];
const expectNamesReadAgain = () => {
  const calls = vi.mocked(revalidatePath).mock.calls;
  expect(calls).toHaveLength(EVERY_PAGE_THAT_SHOWS_A_NAME.length);
  expect(calls).toEqual(expect.arrayContaining(EVERY_PAGE_THAT_SHOWS_A_NAME));
};

describe('renameMovementAction (MOV-1)', () => {
  it.each([
    ['a blank name', { ...body(), name: ' ' }],
    ['no name it was opened under', { movementPublicId: ITEM_ID, name: 'Porch Jump' }],
    ['a string', 'Porch Jump'],
  ])('%s is invalid, and the DAL is never called', async (_label, input) => {
    expect(await renameMovementAction(input)).toEqual(INVALID);
    expect(renameOwnItem).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('answers the two names field by field, and reads every page that shows a name again', async () => {
    vi.mocked(renameOwnItem).mockResolvedValueOnce({ ...RENAMED, id: 77 } as MovementRenameResult);
    expect(await renameMovementAction(body())).toStrictEqual(RENAMED);
    expectNamesReadAgain();
  });

  it('stale reads the same pages again: the screen shows the name someone else saved', async () => {
    const stale = { ok: false, reason: MOVEMENT_RENAME_REFUSAL.stale } as const;
    vi.mocked(renameOwnItem).mockResolvedValueOnce(stale);
    expect(await renameMovementAction(body())).toStrictEqual(stale);
    expectNamesReadAgain();
  });

  it.each([MOVEMENT_RENAME_REFUSAL.catalog_name, MOVEMENT_RENAME_REFUSAL.name_taken])(
    '%s carries the name it met, nothing more, and reads nothing again',
    async (reason) => {
      const refusal = { ok: false, reason, conflictName: 'Box jump' } as const;
      vi.mocked(renameOwnItem).mockResolvedValueOnce({
        ...refusal,
        slug: 'box-jump',
      } as MovementRenameResult);
      expect(await renameMovementAction(body())).toStrictEqual(refusal);
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );
});
