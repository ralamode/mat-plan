import { RENAME_HOUSEHOLD_REFUSAL } from '@mat-plan/shared';
import { expect } from 'vitest';

import type { Case } from '../case';

/**
 * **A rename from an out-of-date name writes nothing** (`GROUP-1` PR 1, plan decision 3): the answer
 * is `stale` with the name stored now, and the stored name does not move. Sent again from that name,
 * as "Save anyway" does, it lands.
 */

const OUT_OF_DATE = 'A Name No Longer Stored';
const NEW_NAME = 'The Second Admin’s Name';

export const renameGroupStale: Case = {
  id: 'rename-group-stale',
  action: 'renameHousehold',
  layer: 'action',
  as: 'owner',
  from: 'today-two-programs',
  runners: ['real'],
  only: 'the group’s name has no fake',
  async steps(t) {
    const { group, stored } = t;
    if (!group || !stored) throw new Error('rename-group-stale needs the real transport');

    const current = await stored.groupName();
    expect([OUT_OF_DATE, NEW_NAME]).not.toContain(current);

    expect(await group.renameHousehold({ name: NEW_NAME, seenName: OUT_OF_DATE })).toStrictEqual({
      ok: false,
      reason: RENAME_HOUSEHOLD_REFUSAL.stale,
      current,
    });
    expect(await stored.groupName()).toBe(current);

    expect(await group.renameHousehold({ name: NEW_NAME, seenName: current })).toStrictEqual({
      ok: true,
    });
    expect(await stored.groupName()).toBe(NEW_NAME);
  },
};
