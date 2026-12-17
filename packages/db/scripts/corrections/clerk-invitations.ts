import { createClerkClient } from '@clerk/backend';

import { normalizeAdmissionEmail } from '../../src/queries/setup/admission';

/**
 * **The admit correction's one door to Clerk** (Beta 1 G1 chunk 2w plan D7, "Where the Clerk call
 * lives"). Four calls and nothing else: find accounts by email, list an address's invitations,
 * create one, delete one. `admit.ts` decides from what these return; tests inject a fake port
 * (`admit.test.ts`), and RG49 and RG50 run against it.
 *
 * - **What it sends: the email, and nothing else** (spec `:462`). No metadata rides on an
 *   invitation, so nothing is copied to the person's Clerk account.
 * - **Every listing is complete or it throws.** One call per status, each paged to the end, then
 *   unioned: the default listing omits revoked invitations (`InvitationApi.d.ts:72`).
 * - **Nothing here prints.** A failure is rethrown as {@link ClerkCallFailed}, which carries the
 *   HTTP status and Clerk's error `code` only, each shape-checked, never a message, URL or body.
 */

/** Every status Clerk's `InvitationStatus` names. Anything else read back fails closed in `admit.ts`. */
export const INVITATION_STATUSES = ['pending', 'accepted', 'revoked', 'expired'] as const;

/** One invitation, as `admit.ts` reads it. Fields are as Clerk returned them, unvalidated. */
export type InvitationFact = {
  id: unknown;
  /** As Clerk stores it; compared only through `normalizeAdmissionEmail`. */
  email: unknown;
  status: unknown;
  revoked: unknown;
  /** Unix milliseconds. */
  createdAt: unknown;
};

/** One account whose addresses include the searched one. */
export type AccountFact = {
  /** The account's primary address, or `null` when it has none. */
  primaryEmail: string | null;
  primaryVerified: boolean;
};

export interface ClerkInvitationsPort {
  /** Accounts holding `email` among their addresses, any of them (primary or not). */
  findAccounts(email: string): Promise<AccountFact[]>;
  /**
   * Every invitation Clerk's search returns for `email`, all four statuses. ⚠️ `query` is a search,
   * so this can include OTHER addresses: the caller matches exactly.
   */
  listInvitations(email: string): Promise<InvitationFact[]>;
  /** Every `pending` invitation on the instance, for the purge's stranded count. */
  listPendingInvitations(): Promise<InvitationFact[]>;
  createInvitation(email: string, expiresInDays: number): Promise<InvitationFact>;
  deleteInvitation(id: string): Promise<void>;
}

/** A Clerk call failed. The message holds a status and a code, each shape-checked, and nothing else. */
export class ClerkCallFailed extends Error {
  constructor(
    readonly status: string,
    readonly code: string,
  ) {
    super(`clerk: status ${status}, code ${code}`);
    this.name = 'ClerkCallFailed';
  }
}

/** Clerk's error codes are snake_case words (`form_identifier_exists`); anything else is `unknown`. */
function clerkCodeOf(err: unknown): string {
  const code = (err as { errors?: Array<{ code?: unknown }> } | null)?.errors?.[0]?.code;
  return typeof code === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(code) ? code : 'unknown';
}

function clerkStatusOf(err: unknown): string {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599
    ? String(status)
    : 'none';
}

/** Rethrow anything a Clerk call threw as a {@link ClerkCallFailed}: no message, cause or stack. */
export async function clerkCall<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ClerkCallFailed) throw err;
    throw new ClerkCallFailed(clerkStatusOf(err), clerkCodeOf(err));
  }
}

/** Page size for every listing; a page shorter than this is the last. */
const PAGE = 100;
/** A listing longer than this is not an admit correction's to read: it fails closed. */
const MAX_PAGES = 50;

async function allPages<T>(
  fetch: (offset: number) => Promise<{ data: T[]; totalCount: number }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data } = await fetch(page * PAGE);
    out.push(...data);
    if (data.length < PAGE) return out;
  }
  throw new ClerkCallFailed('none', 'listing_too_long');
}

function invitationFact(inv: {
  id: string;
  emailAddress: string;
  status: string;
  revoked?: boolean;
  createdAt: number;
}): InvitationFact {
  return {
    id: inv.id,
    email: inv.emailAddress,
    status: inv.status,
    revoked: inv.revoked,
    createdAt: inv.createdAt,
  };
}

/**
 * The real port, over `@clerk/backend` (a `packages/db` devDependency at the version
 * `@clerk/nextjs` resolves; `clerk-invitations.test.ts` pins the two equal). The secret is the
 * caller's, already checked against the target (`admit.ts`, `clerkKeyIssue`); it is never printed.
 * `makeClient` is the SDK's own factory; `verify/admit.ts` passes a recording stand-in to prove the
 * calls this makes (a delete, never a revoke; every status listed).
 */
export function clerkInvitationsPort(
  secretKey: string,
  makeClient: typeof createClerkClient = createClerkClient,
): ClerkInvitationsPort {
  // Telemetry off: the SDK's usage events would be a call to Clerk this correction does not name.
  const clerk = makeClient({ secretKey, telemetry: { disabled: true } });
  return {
    findAccounts: (email) =>
      clerkCall(async () => {
        const users = await allPages((offset) =>
          clerk.users.getUserList({ emailAddress: [email], limit: PAGE, offset }),
        );
        return users.map((u) => {
          const primary = u.emailAddresses.find((a) => a.id === u.primaryEmailAddressId) ?? null;
          return {
            primaryEmail: primary?.emailAddress ?? null,
            primaryVerified: primary?.verification?.status === 'verified',
          };
        });
      }),
    listInvitations: (email) =>
      clerkCall(async () => {
        const out: InvitationFact[] = [];
        for (const status of INVITATION_STATUSES) {
          const rows = await allPages((offset) =>
            clerk.invitations.getInvitationList({ query: email, status, limit: PAGE, offset }),
          );
          out.push(...rows.map(invitationFact));
        }
        return out;
      }),
    listPendingInvitations: () =>
      clerkCall(async () =>
        (
          await allPages((offset) =>
            clerk.invitations.getInvitationList({ status: 'pending', limit: PAGE, offset }),
          )
        ).map(invitationFact),
      ),
    createInvitation: (email, expiresInDays) =>
      clerkCall(async () =>
        invitationFact(
          await clerk.invitations.createInvitation({
            emailAddress: email,
            notify: true,
            ignoreExisting: false,
            expiresInDays,
          }),
        ),
      ),
    deleteInvitation: (id) =>
      clerkCall(async () => {
        await clerk.invitations.deleteInvitation(id);
      }),
  };
}

/** True when `fact`'s address is exactly `email`, trimmed and lower-cased (D7: every match exact). */
export function isForAddress(fact: { email: unknown }, email: string): boolean {
  return (
    typeof fact.email === 'string' &&
    normalizeAdmissionEmail(fact.email) === normalizeAdmissionEmail(email)
  );
}

/**
 * `port` with every call routed through {@link clerkCall}, so whatever a port throws (the real one,
 * or a fake in a test) reaches `admit.ts` as a {@link ClerkCallFailed} and nothing more. The real
 * port already does this; wrapping again makes it a property of the correction, not of each port.
 */
export function guardedPort(port: ClerkInvitationsPort): ClerkInvitationsPort {
  return {
    findAccounts: (email) => clerkCall(() => port.findAccounts(email)),
    listInvitations: (email) => clerkCall(() => port.listInvitations(email)),
    listPendingInvitations: () => clerkCall(() => port.listPendingInvitations()),
    createInvitation: (email, days) => clerkCall(() => port.createInvitation(email, days)),
    deleteInvitation: (id) => clerkCall(() => port.deleteInvitation(id)),
  };
}
