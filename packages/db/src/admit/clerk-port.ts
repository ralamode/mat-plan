import { normalizeAdmissionEmail } from '../queries/setup/admission';

/**
 * **The admit core's one door to Clerk** (Beta 1 G1 chunk 2w plan D7, "Where the Clerk call lives";
 * moved here from `scripts/corrections/clerk-invitations.ts` by the operator Admit screen plan's PR 1,
 * D2). Five calls and nothing else: find accounts by email, list an address's invitations, list every
 * pending one (the purge's stranded count), create one, delete one. `core.ts` decides from what these
 * return; tests inject a fake port, and RG49 and RG50 run against it.
 *
 * - **No SDK import here.** The port's body runs over {@link ClerkBackendClient}, a structural type:
 *   the correction passes the SDK client it builds from its key, and the app the one its framework
 *   gives it. `clerk-invitations.test.ts` pins that nothing under `src` names the SDK.
 * - **What it sends: the email, and nothing else** (spec `:462`). No metadata rides on an
 *   invitation, so nothing is copied to the person's Clerk account.
 * - **What it keeps: the fields the decision reads, and nothing else** (D2). Of an account, its
 *   primary address and whether that is verified; of an invitation, its id, address, status, revoked
 *   flag and creation time. Clerk's whole records are dropped here, in the function that read them.
 * - **Every listing is complete or it throws.** One call per status, each paged to the end, then
 *   unioned: the default listing omits revoked invitations (`InvitationApi.d.ts:72`).
 * - **Nothing here prints.** A failure is rethrown as {@link ClerkCallFailed}, which carries the
 *   HTTP status and Clerk's error `code` only, each shape-checked, never a message, URL or body.
 */

/** Every status Clerk's `InvitationStatus` names. Anything else read back fails closed in `core.ts`. */
export const INVITATION_STATUSES = ['pending', 'accepted', 'revoked', 'expired'] as const;

/** One invitation, as `core.ts` reads it. Fields are as Clerk returned them, unvalidated. */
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

/**
 * Throws when no further request to Clerk may start. A listing is several requests (a status and a
 * page each), so it asks before every one; the app's lock passes its deadline here (`lock.ts`, D1).
 */
export type MayCall = () => void;

export interface ClerkInvitationsPort {
  /** Accounts holding `email` among their addresses, any of them (primary or not). */
  findAccounts(email: string, mayCall?: MayCall): Promise<AccountFact[]>;
  /**
   * Every invitation Clerk's search returns for `email`, all four statuses. ⚠️ `query` is a search,
   * so this can include OTHER addresses: the caller matches exactly.
   */
  listInvitations(email: string, mayCall?: MayCall): Promise<InvitationFact[]>;
  /** Every `pending` invitation on the instance, for the purge's stranded count. */
  listPendingInvitations(mayCall?: MayCall): Promise<InvitationFact[]>;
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
/** A listing longer than this is not an admit's to read: it fails closed. */
const MAX_PAGES = 50;

async function allPages<T>(
  mayCall: MayCall | undefined,
  fetch: (offset: number) => Promise<{ data: T[]; totalCount: number }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    mayCall?.();
    const { data } = await fetch(page * PAGE);
    out.push(...data);
    if (data.length < PAGE) return out;
  }
  throw new ClerkCallFailed('none', 'listing_too_long');
}

/** An invitation as Clerk's Backend API returns it: the fields the port reads. */
type ClerkInvitation = {
  id: string;
  emailAddress: string;
  status: string;
  revoked?: boolean;
  createdAt: number;
};

/** A listing page as Clerk's Backend API returns it. */
type ClerkPage<T> = { data: T[]; totalCount: number };

/**
 * **The part of Clerk's Backend API client the port calls**, by shape. Both the SDK's own client and
 * the framework's satisfy it; a test passes a recording stand-in.
 */
export type ClerkBackendClient = {
  users: {
    getUserList(params: { emailAddress: string[]; limit: number; offset: number }): Promise<
      ClerkPage<{
        primaryEmailAddressId: string | null;
        emailAddresses: Array<{
          id: string;
          emailAddress: string;
          verification: { status: string } | null;
        }>;
      }>
    >;
  };
  invitations: {
    getInvitationList(params: {
      query?: string;
      status: (typeof INVITATION_STATUSES)[number];
      limit: number;
      offset: number;
    }): Promise<ClerkPage<ClerkInvitation>>;
    createInvitation(params: {
      emailAddress: string;
      notify: boolean;
      ignoreExisting: boolean;
      expiresInDays: number;
    }): Promise<ClerkInvitation>;
    deleteInvitation(id: string): Promise<unknown>;
  };
};

function invitationFact(inv: ClerkInvitation): InvitationFact {
  return {
    id: inv.id,
    email: inv.emailAddress,
    status: inv.status,
    revoked: inv.revoked,
    createdAt: inv.createdAt,
  };
}

/**
 * The real port, over a Clerk Backend API client. The client's key is the caller's: the correction
 * checks it against its target first (`scripts/corrections/admit.ts`, `clerkKeyIssue`); it is never
 * printed. `verify/admit.ts` passes a recording stand-in to prove the calls this makes (a delete,
 * never a revoke; every status listed).
 */
export function clerkInvitationsPortOver(clerk: ClerkBackendClient): ClerkInvitationsPort {
  return {
    findAccounts: (email, mayCall) =>
      clerkCall(async () => {
        const users = await allPages(mayCall, (offset) =>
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
    listInvitations: (email, mayCall) =>
      clerkCall(async () => {
        const out: InvitationFact[] = [];
        for (const status of INVITATION_STATUSES) {
          const rows = await allPages(mayCall, (offset) =>
            clerk.invitations.getInvitationList({ query: email, status, limit: PAGE, offset }),
          );
          out.push(...rows.map(invitationFact));
        }
        return out;
      }),
    listPendingInvitations: (mayCall) =>
      clerkCall(async () =>
        (
          await allPages(mayCall, (offset) =>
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
 * or a fake in a test) reaches the core as a {@link ClerkCallFailed} and nothing more. The real port
 * already does this; wrapping again makes it a property of every caller, not of each port.
 */
export function guardedPort(port: ClerkInvitationsPort): ClerkInvitationsPort {
  return {
    findAccounts: (email, mayCall) => clerkCall(() => port.findAccounts(email, mayCall)),
    listInvitations: (email, mayCall) => clerkCall(() => port.listInvitations(email, mayCall)),
    listPendingInvitations: (mayCall) => clerkCall(() => port.listPendingInvitations(mayCall)),
    createInvitation: (email, days) => clerkCall(() => port.createInvitation(email, days)),
    deleteInvitation: (id) => clerkCall(() => port.deleteInvitation(id)),
  };
}
