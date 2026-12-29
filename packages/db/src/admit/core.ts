import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';

import { isAdmittableEmail } from '@mat-plan/shared';

import { schema } from '../client';
import { createAdmissionStandingAndEnd, normalizeAdmissionEmail } from '../queries/setup/admission';
import { ADMISSION_LIVE_CREATE_EMAIL_UNIQUE_INDEX } from '../schema';
import type { Executor } from '../writers/executor';
import {
  guardedPort,
  INVITATION_STATUSES,
  isForAddress,
  type ClerkInvitationsPort,
  type InvitationFact,
} from './clerk-port';
import { driverErrorOf } from './driver-error';

/**
 * **The admit decision: who gets a create admission, and when an invitation is sent** (spec K13,
 * RG48–RG50; Beta 1 G1 chunk 2w plan D7). Moved here from the admit correction by the operator Admit
 * screen plan's PR 1 (`docs/plans/beta1-admit-screen.md` D2), so the correction and, from PR 3, the
 * app run the same rules.
 *
 * - **It answers in words** ({@link AdmitOutcome}), never in sentences: the correction maps each to
 *   the line it has always printed, and the app to a public word. A failure (Clerk's, the
 *   database's, a lost lock) is a throw, which each caller turns into its own answer.
 * - **Read first, then act** (D7 steps 1–4): the database's standing admission, then Clerk's
 *   accounts, then its invitations decide the outcome; nothing is written, at Clerk or here, before
 *   step 4. Anything a read cannot confirm fails closed (RG49).
 * - **The invitation is created first and the admission written second.** An invitation lives
 *   outside any transaction. A failure between the two leaves a pending invitation, which the next
 *   admit reads as "matching pending" and completes, or `--remove` deletes.
 * - **Only under the lock.** The caller holds `ADVISORY_LOCK.admitCorrection` and hands the decision
 *   an {@link AdmitHold}: the correction its session lock, the app its holder transaction (`lock.ts`).
 * - **The app reaches the plain admit only**, through {@link admitAddress}: `--recover` and `--fresh`
 *   are the correction's, and the package publishes nothing that takes a mode.
 */

/** Days an admission, and the invitation the admit creates, stays usable (Decided 4). */
export const ADMIT_DAYS = 14;

const DAY_MS = 86_400_000;

/** The modes the decision serves: a plain admit, and the correction's two replacements. */
export type AdmitMode = 'admit' | 'recover' | 'fresh';

/** What a caller holding the admit lock gives the decision. */
export type AdmitHold = {
  /** Where the decision reads. */
  reads: Executor;
  /**
   * Runs `fn` as one write (a transaction or a savepoint) while the lock is held, and throws when it
   * is not. Its own timeouts are set before `fn` runs.
   */
  write: <T>(fn: (tx: Executor) => Promise<T>) => Promise<T>;
};

/** What a run has done at Clerk and here so far, kept up to date as it goes (V4). */
export type AdmitTally = { sent: number; invitationsDeleted: number; admissionWritten: boolean };

export const newAdmitTally = (): AdmitTally => ({
  sent: 0,
  invitationsDeleted: 0,
  admissionWritten: false,
});

/**
 * **The decision's answer.** Every refusal names what stopped it; an admission that stands carries
 * its end date; a write says whether THIS run sent an invitation.
 */
export type AdmitOutcome =
  /** RG48: a join admission stands for the address. Clerk was not called. */
  | { kind: 'join' }
  /** A live create admission stands (RG50(b)); this run sent nothing and changed nothing. */
  | { kind: 'standing'; expiresAt: Date }
  /** A plain admit over an expired create admission (RG50(e)): `--fresh` or `--recover` replaces it. */
  | { kind: 'expired' }
  /** `--fresh` with no expired admission to replace. */
  | { kind: 'nothing_to_replace' }
  /** Clerk has an account for the address, and this is not `--recover` (RG50(d)). */
  | { kind: 'account'; accounts: number }
  /** `--recover`, and not exactly one account whose verified primary address is this one (A3). */
  | { kind: 'account_not_exact'; accounts: number }
  /** `--recover`, and Clerk has no account for the address. */
  | { kind: 'no_account' }
  /** An invitation for the address has an unknown status or a missing field (RG49). */
  | { kind: 'unreadable_invitation' }
  /** An invitation for the address was accepted, yet no account holds it. */
  | { kind: 'accepted' }
  /** More than one pending invitation for the address. */
  | { kind: 'several_pending'; pending: number }
  /** One pending invitation, too old to confirm usable for a day more. */
  | { kind: 'pending_too_old' }
  /** Only revoked or expired invitations (RG50(c)). */
  | { kind: 'revoked_or_expired' }
  /** `--fresh`: an invitation for the address has no id, so nothing was deleted. */
  | { kind: 'undeletable_invitation' }
  /**
   * The admission was written: after this run sent an invitation (`sent`), against a pending one
   * confirmed usable (`pending`, RG50(a)), or for an existing account (`account`, `--recover`).
   * `replaced`: an expired create admission was replaced in the same write.
   */
  | {
      kind: 'written';
      via: 'sent' | 'pending' | 'account';
      replaced: boolean;
      expiresAt: Date;
    }
  /**
   * Another writer's live create admission won the unique index first (RG50(b)'s backstop).
   * `sent`: this run had already sent an invitation. `expiresAt`: the standing row's end, or `null`
   * when it could not be read back.
   */
  | { kind: 'already'; sent: boolean; expiresAt: Date | null };

/** An invitation as the decision reads it, or `null` when a field is missing or unknown. */
type Invitation = {
  id: string;
  status: (typeof INVITATION_STATUSES)[number];
  revoked: boolean;
  createdAt: number;
};
function invitationOf(fact: InvitationFact): Invitation | null {
  const { id, status, revoked, createdAt } = fact;
  if (typeof id !== 'string' || id === '') return null;
  if (!(INVITATION_STATUSES as readonly unknown[]).includes(status)) return null;
  if (revoked !== undefined && typeof revoked !== 'boolean') return null;
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) return null;
  return {
    id,
    status: status as Invitation['status'],
    revoked: revoked === true,
    createdAt,
  };
}

/** `email`'s invitations, exact match only, every field checked; anything unreadable fails closed. */
async function invitationsFor(
  port: ClerkInvitationsPort,
  email: string,
): Promise<Invitation[] | 'unreadable'> {
  const out: Invitation[] = [];
  for (const fact of await port.listInvitations(email)) {
    if (!isForAddress(fact, email)) continue;
    const inv = invitationOf(fact);
    if (!inv) return 'unreadable';
    out.push(inv);
  }
  return out;
}

/**
 * Deletes each invitation for `email`, re-checking on the delete path itself that it is for that
 * address, and returns how many went. An invitation for this exact address with no id answers
 * `no_id` BEFORE any delete, so a caller's admission is never deleted beside an invitation that
 * could not be. Shared by `--fresh` here and by the correction's `--remove` and `--purge`.
 */
export async function deleteInvitationsOf(
  port: ClerkInvitationsPort,
  email: string,
  tally: Pick<AdmitTally, 'invitationsDeleted'>,
): Promise<number | 'no_id'> {
  // D7: `query` is a search and can return other addresses; a delete matches exactly, here.
  const mine = (await port.listInvitations(email)).filter((fact) => isForAddress(fact, email));
  const ids = mine.map((fact) => fact.id);
  if (ids.some((id) => typeof id !== 'string' || id === '')) return 'no_id';
  let deleted = 0;
  for (const id of ids as string[]) {
    await port.deleteInvitation(id);
    deleted += 1;
    tally.invitationsDeleted += 1;
  }
  return deleted;
}

/** Step 1's other half: an unused JOIN admission for `email` (never touched, RG48). */
async function holdsJoinAdmission(exec: Executor, email: string): Promise<boolean> {
  const rows = await exec
    .select({ id: schema.admissions.id })
    .from(schema.admissions)
    .where(
      and(
        eq(schema.admissions.email, email),
        isNull(schema.admissions.usedAt),
        isNotNull(schema.admissions.householdId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

type Standing =
  { kind: 'eligible'; expiresAt: Date } | { kind: 'expired' } | { kind: 'join' } | { kind: 'none' };
async function standingOf(exec: Executor, email: string): Promise<Standing> {
  const create = await createAdmissionStandingAndEnd(exec, email);
  if (create.standing === 'eligible') return { kind: 'eligible', expiresAt: create.expiresAt };
  if (create.standing === 'expired') return { kind: 'expired' };
  return (await holdsJoinAdmission(exec, email)) ? { kind: 'join' } : { kind: 'none' };
}

/**
 * **D7 step 1**, shared by the correction's dry run and every apply: what the database already holds
 * decides first, before any Clerk call. Returns a finished answer, or `null` to go on.
 */
export async function admitStepOne(
  exec: Executor,
  email: string,
  mode: AdmitMode,
): Promise<AdmitOutcome | null> {
  return stepOne(await standingOf(exec, email), mode);
}

function stepOne(standing: Standing, mode: AdmitMode): AdmitOutcome | null {
  if (standing.kind === 'join') return { kind: 'join' };
  // RG50(b): returned unchanged, its expiry not extended. `--recover` and `--fresh` stop here too.
  if (standing.kind === 'eligible') return { kind: 'standing', expiresAt: standing.expiresAt };
  // V2: `--recover` and `--fresh` both replace an expired row (each by its own branch of K13's table);
  // a plain admit never does, so a replacement is always named on the command line.
  if (standing.kind === 'expired' && mode === 'admit') return { kind: 'expired' };
  if (standing.kind === 'none' && mode === 'fresh') return { kind: 'nothing_to_replace' };
  return null;
}

/** An admission row for `email`, expiring `expiresAt`, written only while the lock is held. */
async function writeAdmission(
  hold: AdmitHold,
  email: string,
  expiresAt: Date | 'now+ADMIT_DAYS',
  replaceExpired: boolean,
): Promise<{ written: Date } | 'already'> {
  try {
    const [row] = await hold.write(async (tx) => {
      if (replaceExpired) {
        // `--fresh` and `--recover`: the expired row and its replacement in one write (RG50(e)).
        await tx
          .delete(schema.admissions)
          .where(
            and(
              eq(schema.admissions.email, email),
              isNull(schema.admissions.usedAt),
              isNull(schema.admissions.householdId),
              sql`${schema.admissions.expiresAt} <= now()`,
            ),
          );
      }
      return tx
        .insert(schema.admissions)
        .values({
          email,
          expiresAt:
            expiresAt === 'now+ADMIT_DAYS'
              ? sql`now() + make_interval(days => ${ADMIT_DAYS})`
              : expiresAt,
        })
        .returning({ expiresAt: schema.admissions.expiresAt });
    });
    return { written: row!.expiresAt };
  } catch (err) {
    const cause = driverErrorOf(err) as { code?: unknown; constraint?: unknown };
    // The backstop for RG50(f): another writer's live create row won. The write rolled back; the
    // answer is row (b), never a throw.
    if (cause?.code === '23505' && cause.constraint === ADMISSION_LIVE_CREATE_EMAIL_UNIQUE_INDEX) {
      return 'already';
    }
    throw err;
  }
}

/** The answer to a write: the row it wrote, or the row that won the race, read back. */
async function wroteOrAlready(
  hold: AdmitHold,
  email: string,
  r: { written: Date } | 'already',
  tally: AdmitTally,
  written: { via: 'sent' | 'pending' | 'account'; replaced: boolean },
): Promise<AdmitOutcome> {
  tally.admissionWritten = r !== 'already';
  if (r !== 'already') return { kind: 'written', ...written, expiresAt: r.written };
  // This run lost to a live row either way: `null` says its end date could not be read back.
  const winner = await createAdmissionStandingAndEnd(hold.reads, email).catch(() => null);
  return {
    kind: 'already',
    sent: written.via === 'sent',
    expiresAt: winner?.standing === 'eligible' ? winner.expiresAt : null,
  };
}

/**
 * **The decision, holding the lock** (D7 steps 1–4). `email` is already normalized and checked by
 * the caller; `port` is already guarded (every failure a `ClerkCallFailed`).
 */
export async function decideAdmit(
  hold: AdmitHold,
  port: ClerkInvitationsPort,
  email: string,
  mode: AdmitMode,
  now: Date,
  tally: AdmitTally,
): Promise<AdmitOutcome> {
  const standing = await standingOf(hold.reads, email);
  const early = stepOne(standing, mode);
  if (early) return early;
  // Past step 1, an expired create admission stands only under `--recover` or `--fresh`, and every
  // write below replaces it in its own write (RG50(e)).
  const replaceExpired = standing.kind === 'expired';

  // Step 2: an account for this address.
  const accounts = await port.findAccounts(email);
  if (accounts.length > 0) {
    const exact =
      accounts.length === 1 &&
      accounts[0]!.primaryVerified &&
      accounts[0]!.primaryEmail !== null &&
      normalizeAdmissionEmail(accounts[0]!.primaryEmail) === email;
    if (mode !== 'recover') return { kind: 'account', accounts: accounts.length };
    if (!exact) return { kind: 'account_not_exact', accounts: accounts.length };
    // A3: the admission is written and nothing is sent.
    const r = await writeAdmission(hold, email, 'now+ADMIT_DAYS', replaceExpired);
    return wroteOrAlready(hold, email, r, tally, { via: 'account', replaced: replaceExpired });
  }
  if (mode === 'recover') return { kind: 'no_account' };

  // Step 3: the address's invitations.
  const invitations = await invitationsFor(port, email);
  if (invitations === 'unreadable') return { kind: 'unreadable_invitation' };
  if (invitations.some((i) => i.status === 'accepted')) return { kind: 'accepted' };
  const pending = invitations.filter((i) => i.status === 'pending' && !i.revoked);
  if (pending.length > 1) return { kind: 'several_pending', pending: pending.length };
  const onlyPending = pending[0];
  if (onlyPending) {
    const expiresAt = onlyPending.createdAt + ADMIT_DAYS * DAY_MS;
    if (expiresAt >= now.getTime() + DAY_MS) {
      // RG50(a): confirmed usable, whoever made it; write the admission, send nothing. Under
      // `--fresh` this is how a run that sent and then failed to write is finished (V2): the
      // expired row is replaced against the invitation already sent, never a second email.
      const r = await writeAdmission(hold, email, new Date(expiresAt), replaceExpired);
      return wroteOrAlready(hold, email, r, tally, { via: 'pending', replaced: replaceExpired });
    }
    if (mode !== 'fresh') return { kind: 'pending_too_old' };
  } else if (invitations.length > 0 && mode !== 'fresh') {
    // RG50(c): revoked or expired only; never treated as usable.
    return { kind: 'revoked_or_expired' };
  }

  // Step 4: act.
  if (mode === 'fresh' && (await deleteInvitationsOf(port, email, tally)) === 'no_id') {
    return { kind: 'undeletable_invitation' };
  }
  const created = await port.createInvitation(email, ADMIT_DAYS);
  tally.sent += 1;
  const createdAt = invitationOf(created)?.createdAt;
  const r = await writeAdmission(
    hold,
    email,
    createdAt === undefined ? 'now+ADMIT_DAYS' : new Date(createdAt + ADMIT_DAYS * DAY_MS),
    replaceExpired,
  );
  return wroteOrAlready(hold, email, r, tally, { via: 'sent', replaced: replaceExpired });
}

/** What the lock gives a run that holds it: the decision's hold, and the port bounded by it. */
export type HeldAdmitLock = AdmitHold & { port: ClerkInvitationsPort };

/**
 * Runs `fn` holding the admit lock, with `port` bounded by the hold (`lock.ts`, D1), or answers
 * `{ held: false }` when another run holds it. A failure, the lock's own included, is a throw.
 */
export type AdmitLock = <T>(
  port: ClerkInvitationsPort,
  fn: (held: HeldAdmitLock) => Promise<T>,
) => Promise<{ held: true; value: T } | { held: false }>;

/** The kinds only `--recover` or `--fresh` can reach. */
type ReplacementOnly =
  'nothing_to_replace' | 'account_not_exact' | 'no_account' | 'undeletable_invitation';

/** A plain admit's answer: a decision, or what stopped one. */
export type AdmitAnswer =
  | Exclude<AdmitOutcome, { kind: ReplacementOnly | 'already' }>
  /** Another writer's admission landed first; one whose end date can't be read back is `unsure`. */
  | { kind: 'already'; sent: boolean; expiresAt: Date }
  /** Another admit, remove or purge run holds the lock. Nothing was called or written. */
  | { kind: 'busy' }
  /** The address fails the shared check (`isAdmittableEmail`). Nothing was called or written. */
  | { kind: 'invalid' }
  /**
   * It could not be confirmed: Clerk failed or timed out, the database failed, the lock was lost.
   * An invitation may have been sent; a retry finds it and sends no second email.
   */
  | { kind: 'unsure' };

const REPLACEMENT_ONLY: ReadonlySet<string> = new Set<ReplacementOnly>([
  'nothing_to_replace',
  'account_not_exact',
  'no_account',
  'undeletable_invitation',
]);

/**
 * **The plain admit, for the app** (the operator Admit screen plan, D2): the address normalized and
 * checked, then the decision under `lock`, in `admit` mode only. It never throws: every failure is
 * `unsure`, so a caller cannot turn one into a sentence that names the address.
 */
export async function admitAddress(input: {
  lock: AdmitLock;
  port: ClerkInvitationsPort;
  email: string;
  now?: () => Date;
}): Promise<AdmitAnswer> {
  const email = normalizeAdmissionEmail(input.email);
  if (!isAdmittableEmail(email)) return { kind: 'invalid' };
  const now = input.now ?? (() => new Date());
  try {
    const run = await input.lock(guardedPort(input.port), (held) =>
      decideAdmit(held, held.port, email, 'admit', now(), newAdmitTally()),
    );
    if (!run.held) return { kind: 'busy' };
    const outcome = run.value;
    // A plain admit cannot reach these; if it ever did, it is not confirmed.
    if (REPLACEMENT_ONLY.has(outcome.kind)) return { kind: 'unsure' };
    if (outcome.kind === 'already' && outcome.expiresAt === null) return { kind: 'unsure' };
    return outcome as AdmitAnswer;
  } catch {
    return { kind: 'unsure' };
  }
}
