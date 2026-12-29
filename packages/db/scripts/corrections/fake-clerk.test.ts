import { describe, expect, it } from 'vitest';

import {
  clerkInvitationsPortOver,
  INVITATION_STATUSES,
  type ClerkBackendClient,
  type InvitationFact,
} from '../../src/admit/clerk-port';
import { FakeClerk } from './fake-clerk';

/**
 * **The fake Clerk answers as the real port does** (the operator Admit screen plan, PR 1): for an
 * invitation of each status, the fake's listing and the real port's, over a stand-in Backend API
 * that stores the same invitation as Clerk would, are the same facts. A fake that drifted from the
 * port would let every K13 test pass against answers Clerk never gives.
 */

const EMAIL = 'parent@example.test';
const CREATED_AT = 1_700_000_000_000;

type Stored = {
  id: string;
  emailAddress: string;
  status: string;
  revoked?: boolean;
  createdAt: number;
};

/** A Backend API that holds `stored` and answers as Clerk's does: a search, one status per call. */
function standIn(stored: Stored[]): ClerkBackendClient {
  return {
    users: { getUserList: async () => ({ data: [], totalCount: 0 }) },
    invitations: {
      getInvitationList: async ({ query, status }) => {
        const data = stored.filter(
          (i) => i.status === status && (query === undefined || i.emailAddress.includes(query)),
        );
        return { data, totalCount: data.length };
      },
      createInvitation: async ({ emailAddress }) => ({
        id: 'inv_new',
        emailAddress,
        status: 'pending',
        // Clerk's invitation object carries `revoked`, false on a new one.
        revoked: false,
        createdAt: CREATED_AT,
      }),
      deleteInvitation: async () => ({}),
    },
  };
}

const byId = (facts: InvitationFact[]) =>
  [...facts].sort((a, b) => String(a.id).localeCompare(String(b.id)));

describe('the fake Clerk and the real port, row by row', () => {
  it.each(INVITATION_STATUSES)('an invitation that is %s', async (status) => {
    const fake = new FakeClerk();
    const id = fake.invite(EMAIL, status, CREATED_AT);
    const revoked = status === 'revoked';
    const real = clerkInvitationsPortOver(
      standIn([{ id, emailAddress: EMAIL, status, revoked, createdAt: CREATED_AT }]),
    );
    expect(byId(await fake.listInvitations(EMAIL))).toEqual(
      byId(await real.listInvitations(EMAIL)),
    );
    expect(await fake.listPendingInvitations()).toEqual(await real.listPendingInvitations());
  });

  it('a search hit for another address is in both listings, for the caller to match exactly', async () => {
    const other = `${EMAIL}.other`;
    const fake = new FakeClerk();
    const id = fake.invite(other, 'pending', CREATED_AT);
    const real = clerkInvitationsPortOver(
      standIn([
        { id, emailAddress: other, status: 'pending', revoked: false, createdAt: CREATED_AT },
      ]),
    );
    expect(await fake.listInvitations(EMAIL)).toEqual(await real.listInvitations(EMAIL));
  });

  it('a created invitation has the same fields from both', async () => {
    const fake = await new FakeClerk().createInvitation(EMAIL, 14);
    const real = await clerkInvitationsPortOver(standIn([])).createInvitation(EMAIL, 14);
    expect(Object.keys(fake).sort()).toEqual(Object.keys(real).sort());
    expect({ ...fake, id: 'x', createdAt: 0 }).toEqual({ ...real, id: 'x', createdAt: 0 });
  });
});
