import { CURRENT_AUDIENCE_STATEMENT_VERSION, newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import type { Case } from '../case';

/**
 * **RG10: retry setup after a committed setup whose response was lost** (spec K13, O1; the replay
 * contract). An invited adult sets up their household; the answer never reaches the screen, so it
 * sends the same `clientId` again and must get the identical first result (`existed: false`), not
 * `existed: true`, and no second household. The same adult with another `clientId` is a member
 * calling again: `existed: true`, nothing made. Real only, beside: one household, one membership,
 * and the admission holds the first `clientId`, used, its email cleared, recording that household.
 */

const NAME = 'The Case Family';
const audienceStatement = CURRENT_AUDIENCE_STATEMENT_VERSION;

export const rg10: Case = {
  id: 'RG10',
  action: 'setupHousehold',
  layer: 'action',
  as: 'invited',
  from: 'today-two-programs',
  runners: ['real', 'fake'],
  async steps(t) {
    const { session, stored } = t;
    const householdsBefore = await stored?.households();
    if (session) expect(await session.memberships()).toBe(0);

    const clientId = newId();
    const first = await t.setup.setupHousehold({ clientId, name: NAME, audienceStatement });
    expect(first).toStrictEqual({ ok: true, existed: false });

    // The response was lost: the screen retries with the same attempt.
    expect(await t.setup.setupHousehold({ clientId, name: NAME, audienceStatement })).toStrictEqual(
      first,
    );

    // A member calling again, with another attempt and another name.
    expect(
      await t.setup.setupHousehold({ clientId: newId(), name: 'Another name', audienceStatement }),
    ).toStrictEqual({ ok: true, existed: true });

    if (session && stored) {
      expect(await stored.households()).toBe(householdsBefore! + 1);
      expect(await session.memberships()).toBe(1);
      expect(await stored.admission()).toStrictEqual({
        used: true,
        usedClientId: clientId,
        emailCleared: true,
        household: 'the caller’s',
      });
    }
  },
};
