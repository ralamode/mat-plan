import type { AccountFact, ClerkInvitationsPort, InvitationFact } from '../../src/admit/clerk-port';

/**
 * **An in-memory Clerk for the admit correction** (Beta 1 G1 chunk 2w plan, 2w2): the port
 * `admit.ts` decides from, holding invitations and accounts and logging every call. Shared by
 * `admit.test.ts` (one test per K13 row) and `verify/admit.ts`, the `db:verify` proofs that
 * `db:mutations` turns red. Test support only: nothing in `src/` or the app imports it.
 */

/** A personal-looking address and id a failing call carries: neither may reach any output. */
export const CANARY_EMAIL = 'canary-address@leak.test';
export const CANARY_ID = 'user_CanaryLeak0000';

export type FakeClerkCall = { op: string; arg?: unknown };

/** A Clerk that holds invitations and accounts in memory and logs every call. */
export class FakeClerk implements ClerkInvitationsPort {
  calls: FakeClerkCall[] = [];
  invitations: Array<InvitationFact & { id: string; email: string }> = [];
  accounts: Array<AccountFact & { addresses: string[] }> = [];
  /** The one call that fails, with an error carrying the canaries. */
  failOn: string | null = null;
  private seq = 0;

  private hit(op: string, arg?: unknown) {
    this.calls.push({ op, arg });
    if (this.failOn === op) {
      // A Clerk error whose message, cause and body carry personal data: none may reach the output.
      throw Object.assign(new Error(`boom ${CANARY_EMAIL} ${CANARY_ID}`), {
        status: 403,
        errors: [{ code: 'authorization_invalid', message: CANARY_EMAIL }],
        cause: new Error(CANARY_ID),
      });
    }
  }
  invite(email: string, status: string, createdAt: number, revoked = status === 'revoked') {
    const id = `inv_${++this.seq}`;
    this.invitations.push({ id, email, status, revoked, createdAt });
    return id;
  }
  async findAccounts(email: string) {
    this.hit('findAccounts', email);
    return this.accounts.filter((a) => a.addresses.includes(email));
  }
  async listInvitations(email: string) {
    this.hit('listInvitations', email);
    // A search: it returns any address that CONTAINS the query, as Clerk's `query` may.
    return this.invitations.filter((i) => i.email.includes(email));
  }
  async listPendingInvitations() {
    this.hit('listPendingInvitations');
    return this.invitations.filter((i) => i.status === 'pending');
  }
  async createInvitation(email: string, expiresInDays: number) {
    this.hit('createInvitation', { email, expiresInDays });
    const id = this.invite(email, 'pending', Date.now());
    return this.invitations.find((i) => i.id === id)!;
  }
  async deleteInvitation(id: string) {
    this.hit('deleteInvitation', id);
    this.invitations = this.invitations.filter((i) => i.id !== id);
  }
  ops() {
    return this.calls.map((c) => c.op);
  }
}
