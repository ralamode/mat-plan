import { CURRENT_AUDIENCE_STATEMENT_VERSION, newId, SETUP_PUBLIC_REFUSAL } from '@mat-plan/shared';
import { expect } from 'vitest';

import type { Case } from '../case';

/**
 * **RG48: a join admission does not set up a household** (spec K13, O1, § Delta 4), the action half.
 * An adult whose verified email holds only an unused, unexpired admission with its household already
 * set (a join admission, seeded directly) calls `setupHousehold`: the answer is "not linked yet"
 * (`not_linked`), no household and no membership are made, and the admission is untouched: still
 * unused, holding the household it was seeded with. The page half (the landing, the Sentry tag) is
 * lane O's sign-in test (an owed line, P72).
 */

export const rg48: Case = {
  id: 'RG48',
  action: 'setupHousehold',
  layer: 'action',
  as: 'join-invited',
  from: 'today-two-programs',
  runners: ['real', 'fake'],
  async steps(t) {
    const { session, stored } = t;
    const householdsBefore = await stored?.households();
    const admissionBefore = await stored?.admission();
    if (admissionBefore) {
      expect(admissionBefore).toStrictEqual({
        used: false,
        usedClientId: null,
        emailCleared: false,
        household: 'the seed',
      });
    }

    expect(
      await t.setup.setupHousehold({
        clientId: newId(),
        name: 'The Joiners',
        audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
      }),
    ).toStrictEqual({
      ok: false,
      reason: SETUP_PUBLIC_REFUSAL.not_linked,
    });

    if (session && stored) {
      expect(await session.memberships()).toBe(0);
      expect(await stored.households()).toBe(householdsBefore);
      expect(await stored.admission()).toStrictEqual(admissionBefore);
    }
  },
};
