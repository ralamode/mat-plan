import { MOVEMENT_RENAME_REFUSAL } from '@mat-plan/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../db', () => ({ db: {} }));
vi.mock('../household', () => ({ getHouseholdScope: vi.fn(async () => SCOPE) }));
vi.mock('./picker', () => ({ getItemPickerData: vi.fn(async () => ({ options: OPTIONS })) }));
vi.mock('./report-miss', () => ({ reportOwnItemMiss: vi.fn(async () => undefined) }));
vi.mock('@mat-plan/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mat-plan/db')>()),
  householdMovementRows: vi.fn(async () => ROWS),
  renameHouseholdMovement: vi.fn(),
}));

import { householdMovementRows, renameHouseholdMovement } from '@mat-plan/db';

import { getHouseholdScope } from '../household';
import { listOwnItems, renameOwnItem } from './own-items';
import { reportOwnItemMiss } from './report-miss';

const SCOPE = { householdId: 7 };
const ITEM_ID = '019826b4-0000-7000-8000-0000000000d1';
const row = (publicId: string, name: string, uses: number) => ({
  publicId,
  name,
  uses,
  createdAt: new Date('2026-01-05T12:00:00Z'),
});
const ROWS = [row(ITEM_ID, 'Pushups', 3), row('b', 'Porch Jumpz', 0), row('c', 'Yard Weave', 1)];
const OPTIONS = [
  { owner: 'catalog', publicId: 'x', name: 'Push-up', aliases: ['Pushups'] },
  // The group's own item is an option too: it must never be its own "library" match.
  { owner: 'household', publicId: 'b', name: 'Porch Jumpz' },
];
const INPUT = { movementPublicId: ITEM_ID, name: 'Porch Jump', seenName: 'Porch Jumpz' };

beforeEach(() => vi.clearAllMocks());

describe('listOwnItems (MOV-1)', () => {
  it('🔴 sends four fields per item: never the count of uses, never when it was made', async () => {
    expect(await listOwnItems()).toStrictEqual([
      { publicId: ITEM_ID, name: 'Pushups', inLogs: true, libraryName: 'Push-up' },
      { publicId: 'b', name: 'Porch Jumpz', inLogs: false, libraryName: null },
      { publicId: 'c', name: 'Yard Weave', inLogs: true, libraryName: null },
    ]);
    expect(vi.mocked(householdMovementRows).mock.calls[0]?.[1]).toEqual({ scope: SCOPE });
  });

  it('is null with no household, and reads nothing', async () => {
    vi.mocked(getHouseholdScope).mockResolvedValueOnce(null);
    expect(await listOwnItems()).toBeNull();
    expect(householdMovementRows).not.toHaveBeenCalled();
  });
});

describe('renameOwnItem (MOV-1)', () => {
  it('hands the writer the scope and the input, and reports nothing on success', async () => {
    const renamed = {
      ok: true,
      publicId: ITEM_ID,
      name: 'Porch Jump',
      previousName: 'Porch Jumpz',
    } as const;
    vi.mocked(renameHouseholdMovement).mockResolvedValueOnce(renamed);
    expect(await renameOwnItem(INPUT)).toEqual(renamed);
    expect(vi.mocked(renameHouseholdMovement).mock.calls[0]?.slice(1, 3)).toEqual([SCOPE, INPUT]);
    expect(reportOwnItemMiss).not.toHaveBeenCalled();
  });

  it('🔴 with no household is not_found, reported, and the writer is never called', async () => {
    vi.mocked(getHouseholdScope).mockResolvedValueOnce(null);
    expect(await renameOwnItem(INPUT)).toEqual({
      ok: false,
      reason: MOVEMENT_RENAME_REFUSAL.not_found,
    });
    expect(renameHouseholdMovement).not.toHaveBeenCalled();
    expect(reportOwnItemMiss).toHaveBeenCalledExactlyOnceWith(ITEM_ID);
  });

  it.each([
    [MOVEMENT_RENAME_REFUSAL.not_found, 1],
    [MOVEMENT_RENAME_REFUSAL.stale, 0],
  ])('a %s answer is reported %i times', async (reason, times) => {
    vi.mocked(renameHouseholdMovement).mockResolvedValueOnce({ ok: false, reason });
    await renameOwnItem(INPUT);
    expect(reportOwnItemMiss).toHaveBeenCalledTimes(times);
  });
});
