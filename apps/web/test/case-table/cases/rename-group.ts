import { expect } from 'vitest';

import type { Case } from '../case';

/**
 * **An admin renames their own group** (`GROUP-1` PR 1; `docs/plans/beta1-group-rename.md`): the
 * answer is `ok`, the database holds the new name, and no group is made. The same request sent again,
 * as after a lost answer, is `ok` too and changes nothing: it finds the name stored, though the name
 * it was sent from is by then out of date.
 */

const NEW_NAME = 'The Case Table Crew';

export const renameGroup: Case = {
  id: 'rename-group',
  action: 'renameHousehold',
  layer: 'action',
  as: 'owner',
  from: 'today-two-programs',
  runners: ['real'],
  only: 'the group’s name has no fake',
  async steps(t) {
    const { group, stored } = t;
    if (!group || !stored) throw new Error('rename-group needs the real transport');

    const seenName = await stored.groupName();
    expect(seenName).not.toBe(NEW_NAME);
    const households = await stored.households();

    const rename = { name: NEW_NAME, seenName };
    expect(await group.renameHousehold(rename)).toStrictEqual({ ok: true });
    expect(await stored.groupName()).toBe(NEW_NAME);

    expect(await group.renameHousehold(rename)).toStrictEqual({ ok: true });
    expect(await stored.groupName()).toBe(NEW_NAME);
    expect(await stored.households()).toBe(households);
  },
};
