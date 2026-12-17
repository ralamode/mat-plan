import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';

import { schema, type Database } from '../../src/client';
import {
  createAdmissionStanding,
  normalizeAdmissionEmail,
} from '../../src/queries/setup/admission';
import { countDue, isPurgeDue } from '../../src/queries/setup/purge';
import { ADMISSION_LIVE_CREATE_EMAIL_UNIQUE_INDEX } from '../../src/schema';
import { rowsOf, setLocalTimeouts, type Executor } from '../../src/writers/executor';
import { ADVISORY_LOCK } from '../../src/writers/locks';
import {
  ClerkCallFailed,
  guardedPort,
  INVITATION_STATUSES,
  isForAddress,
  type ClerkInvitationsPort,
  type InvitationFact,
} from './clerk-invitations';
import { PRODUCTION_DB_HOST_SHA256, productionHostDigest } from './erasure-gates';
import { CorrectionRefusal, driverErrorOf, redactedFailure } from './redact';
import { note, summaryLine, type CorrectionLine } from './summary';

/**
 * **The admit correction: one command admits a family** (spec K13, RG49, RG50; Beta 1 G1 chunk 2w
 * plan D7, PR 2w2). It creates the Clerk invitation for one adult's email and then writes the
 * `admissions` row that lets that email set up a household (`setupHousehold`, 2w1). The same entry
 * removes one address (`--remove`) and runs K13's weekly purge (`--purge`).
 *
 * ```
 * read -rs ADMIT_EMAIL; export ADMIT_EMAIL    (the address, never typed on a command line)
 * pnpm --filter @mat-plan/db db:correct admit              (dry run: reads the database only)
 * pnpm --filter @mat-plan/db db:correct admit --apply      (asks Clerk, then writes)
 * unset ADMIT_EMAIL
 * ```
 *
 * - **Inputs: the environment only.** The address from `ADMIT_EMAIL`, the key from
 *   `CLERK_SECRET_KEY`; neither is an argument, and neither is ever printed.
 * - **A dry run calls nothing at Clerk, in every mode** (spec `:461`): it is built with no port.
 * - **The key must match the target** ({@link clerkKeyIssue}): `sk_live_` only against production's
 *   pinned host, `sk_test_` never against it, anything else refused, before any call.
 * - **Read first, then act** (D7 steps 1–4): the database's standing admission, then Clerk's
 *   accounts, then its invitations decide the outcome; nothing is written, at Clerk or here, before
 *   step 4. Anything a read cannot confirm fails closed (RG49).
 * - **The invitation is created first and the admission written second.** README rule 7's
 *   departure: an invitation lives outside any transaction. A crash between the two leaves a pending
 *   invitation, which the next admit reads as "matching pending" and completes, or `--remove` deletes.
 * - **One run at a time** (RG50(f)): a session-scoped advisory lock on one dedicated client
 *   (`locks.ts` names the exception), checked before every write; a run that finds it held refuses.
 * - **Nothing reaches the output raw.** The whole body rethrows through `redact.ts`; a Clerk failure
 *   is a {@link ClerkCallFailed} (status and code only), turned into a refusal naming K13's row.
 */

export const ADMIT_NAME = 'admit';
/** The address to admit or remove, from the operator's environment (spec `:1805`). */
export const ADMIT_EMAIL_ENV = 'ADMIT_EMAIL';
/** The Clerk Backend API key, from the operator's environment; checked against the target. */
export const CLERK_SECRET_KEY_ENV = 'CLERK_SECRET_KEY';
/** Days an admission, and the invitation the correction creates, stays usable (Decided 4). */
export const ADMIT_DAYS = 14;

export const ADMIT_FLAG = {
  recover: '--recover',
  fresh: '--fresh',
  remove: '--remove',
  purge: '--purge',
  showDueAddresses: '--show-due-addresses',
} as const;
export const ADMIT_FLAGS: readonly string[] = Object.values(ADMIT_FLAG);

/** The marked block `--show-due-addresses` prints, so the runbook can say where it starts and ends. */
export const DUE_ADDRESSES_BEGIN = '----- due addresses: begin -----';
export const DUE_ADDRESSES_END = '----- due addresses: end -----';

const DAY_MS = 86_400_000;

type Mode = 'admit' | 'recover' | 'fresh' | 'remove' | 'purge';

/** The one mode the flags name; more than one, or a flag in the wrong mode, refuses. */
export function admitModeOf(flags: ReadonlySet<string>, apply: boolean): Mode {
  const modes = (['recover', 'fresh', 'remove', 'purge'] as const).filter((m) =>
    flags.has(ADMIT_FLAG[m]),
  );
  if (modes.length > 1) {
    throw new CorrectionRefusal(`${modes.length} modes named; name one at most; nothing done`);
  }
  const mode = modes[0] ?? 'admit';
  if (flags.has(ADMIT_FLAG.showDueAddresses) && (mode !== 'purge' || apply)) {
    throw new CorrectionRefusal(
      `${ADMIT_FLAG.showDueAddresses} runs only with ${ADMIT_FLAG.purge} and without --apply; nothing done`,
    );
  }
  return mode;
}

/**
 * Why `key` may not be used against `targetUrl`, or `null` when it may (D7, "The key must match the
 * target"). Compared directly against production's pinned host digest, NOT through the erasure gate,
 * which also accepts the rehearsal host: an `sk_live_` key against the rehearsal host refuses.
 */
export function clerkKeyIssue(
  key: string | undefined,
  targetUrl: string | undefined,
): string | null {
  if (!key) return `${CLERK_SECRET_KEY_ENV} is not set; nothing done`;
  let host: string;
  try {
    host = new URL(targetUrl ?? '').hostname;
  } catch {
    return 'the target URL cannot be parsed, so the key cannot be matched to it; nothing done';
  }
  const isProduction = productionHostDigest(host) === PRODUCTION_DB_HOST_SHA256;
  if (key.startsWith('sk_live_')) {
    return isProduction
      ? null
      : 'a production Clerk key against a database that is not production; nothing done';
  }
  if (key.startsWith('sk_test_')) {
    return isProduction
      ? 'a development Clerk key against the production database; nothing done'
      : null;
  }
  return `${CLERK_SECRET_KEY_ENV} is not a Clerk secret key (sk_live_ or sk_test_); nothing done`;
}

/** The address from the environment, normalized, or a refusal that never echoes it. */
export function admitEmailOf(raw: string | undefined): string {
  if (raw === undefined || raw.trim() === '') {
    throw new CorrectionRefusal(`${ADMIT_EMAIL_ENV} is not set; nothing done`);
  }
  const email = normalizeAdmissionEmail(raw);
  // `admissions_email_shape_check`'s own shape, checked here so a refusal names the input, not a
  // constraint; 254 is an address's longest valid length.
  if (email.length > 254 || !/^[!-~]+@[!-~]+$/.test(email)) {
    throw new CorrectionRefusal(
      `${ADMIT_EMAIL_ENV} is not one printable-ASCII address with an @; nothing done`,
    );
  }
  return email;
}

/** Runs `fn` holding the correction's lock; `assertHeld` re-checks it before a write. */
export type WithAdmitLock = <T>(
  fn: (exec: Executor, assertHeld: () => Promise<void>) => Promise<T>,
) => Promise<T>;

export type AdmitDeps = {
  apply: boolean;
  flags: ReadonlySet<string>;
  env: { email?: string; clerkKey?: string; targetUrl?: string; ci?: string };
  /** For the dry run's reads; an apply reads and writes through `withLock`'s executor only. */
  reads: Executor;
  withLock: WithAdmitLock;
  /** Built only on `--apply`, after the key check: a dry run has no port to call. */
  port: (key: string) => ClerkInvitationsPort;
  isTTY: boolean;
  /** Prints `--show-due-addresses`' block; nothing else in this module prints. */
  print: (line: string) => void;
  now: () => Date;
};

/** Clerk's failure as K13's last row: fails closed, with the status and code only (RG49). */
function failedClosed(err: unknown, done: string): never {
  if (err instanceof ClerkCallFailed) {
    throw new CorrectionRefusal(
      `K13: an unrecognised refusal, a timeout or a permission failure at Clerk; fails closed, ${done} (${err.message})`,
    );
  }
  throw err;
}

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
async function invitationsFor(port: ClerkInvitationsPort, email: string): Promise<Invitation[]> {
  const out: Invitation[] = [];
  for (const fact of await port.listInvitations(email)) {
    if (!isForAddress(fact, email)) continue;
    const inv = invitationOf(fact);
    if (!inv) {
      throw new CorrectionRefusal(
        'K13: an invitation for this address has an unknown status or a missing field; fails closed, nothing written',
      );
    }
    out.push(inv);
  }
  return out;
}

/** Deletes each invitation, re-checking on the delete path itself that it is for `email`. */
async function deleteInvitationsOf(port: ClerkInvitationsPort, email: string): Promise<number> {
  let deleted = 0;
  for (const fact of await port.listInvitations(email)) {
    // D7: `query` is a search and can return other addresses; a delete matches exactly, here.
    if (!isForAddress(fact, email) || typeof fact.id !== 'string' || fact.id === '') continue;
    await port.deleteInvitation(fact.id);
    deleted += 1;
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

type Standing = 'eligible' | 'expired' | 'join' | 'none';
async function standingOf(exec: Executor, email: string): Promise<Standing> {
  const create = await createAdmissionStanding(exec, email);
  if (create !== 'none') return create;
  return (await holdsJoinAdmission(exec, email)) ? 'join' : 'none';
}

/**
 * D7 step 1, shared by the dry run and the apply: what the database already holds decides first,
 * before any Clerk call. Returns a finished answer, or `null` to go on.
 */
function stepOne(standing: Standing, mode: 'admit' | 'recover' | 'fresh'): CorrectionLine[] | null {
  if (standing === 'join') {
    throw new CorrectionRefusal(
      'this address holds a join admission, which this correction never touches (RG48); nothing done',
    );
  }
  if (standing === 'eligible') {
    if (mode !== 'admit') {
      throw new CorrectionRefusal(
        `a live create admission already stands for this address, so ${ADMIT_FLAG[mode]} does not apply; nothing done`,
      );
    }
    // RG50(b): returned unchanged, its expiry not extended.
    return [
      note('a live create admission already stands for this address; unchanged (K13, RG50(b))'),
    ];
  }
  if (standing === 'expired' && mode !== 'fresh') {
    throw new CorrectionRefusal(
      `this address's create admission has expired; nothing written. ${ADMIT_FLAG.fresh} replaces it (RG50(e))`,
    );
  }
  if (standing === 'none' && mode === 'fresh') {
    throw new CorrectionRefusal(
      `${ADMIT_FLAG.fresh} replaces an expired admission, and this address holds none; nothing done`,
    );
  }
  return null;
}

/** An admission row for `email`, expiring `expiresAt`, written only while the lock is held. */
async function writeAdmission(
  exec: Executor,
  assertHeld: () => Promise<void>,
  email: string,
  expiresAt: Date | 'now+ADMIT_DAYS',
  replaceExpired: boolean,
): Promise<'written' | 'already'> {
  try {
    await exec.transaction(async (tx) => {
      await setLocalTimeouts(tx, '30s');
      await assertHeld();
      if (replaceExpired) {
        // `--fresh`: the expired row and its replacement in one transaction (K13, RG50(e)).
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
      await tx.insert(schema.admissions).values({
        email,
        expiresAt:
          expiresAt === 'now+ADMIT_DAYS'
            ? sql`now() + make_interval(days => ${ADMIT_DAYS})`
            : expiresAt,
      });
    });
    return 'written';
  } catch (err) {
    const cause = driverErrorOf(err) as { code?: unknown; constraint?: unknown };
    // The backstop for RG50(f): another writer's live create row won. The transaction rolled back;
    // the answer is row (b), read again by the caller, never a throw.
    if (cause?.code === '23505' && cause.constraint === ADMISSION_LIVE_CREATE_EMAIL_UNIQUE_INDEX) {
      return 'already';
    }
    throw err;
  }
}

const ALREADY_LINE = note(
  'another run wrote a live create admission for this address first; unchanged (K13, RG50(b))',
);

/** The admit, `--recover` and `--fresh` modes, holding the lock (D7 steps 1–4). */
async function admitApply(
  exec: Executor,
  assertHeld: () => Promise<void>,
  port: ClerkInvitationsPort,
  email: string,
  mode: 'admit' | 'recover' | 'fresh',
  now: Date,
): Promise<CorrectionLine[]> {
  const early = stepOne(await standingOf(exec, email), mode);
  if (early) return early;

  // Step 2: an account for this address.
  const accounts = await port.findAccounts(email);
  if (accounts.length > 0) {
    const exact =
      accounts.length === 1 &&
      accounts[0]!.primaryVerified &&
      accounts[0]!.primaryEmail !== null &&
      normalizeAdmissionEmail(accounts[0]!.primaryEmail) === email;
    if (mode !== 'recover') {
      throw new CorrectionRefusal(
        `K13: an account already exists for this address (${accounts.length} found); nothing written. ` +
          `${ADMIT_FLAG.recover} writes the admission for an exact verified-primary match (RG50(d))`,
      );
    }
    if (!exact) {
      throw new CorrectionRefusal(
        `${ADMIT_FLAG.recover} needs exactly one account whose verified primary address is this one ` +
          `(${accounts.length} found, none or more than one exact); nothing written (A3, RG50(d))`,
      );
    }
    // A3: the admission is written and nothing is sent.
    const r = await writeAdmission(exec, assertHeld, email, 'now+ADMIT_DAYS', false);
    return r === 'written'
      ? [
          `wrote 1 create admission for an existing account's address; no invitation sent (K13, RG50(d))`,
        ]
      : [ALREADY_LINE];
  }
  if (mode === 'recover') {
    throw new CorrectionRefusal(
      `${ADMIT_FLAG.recover} needs an existing account for this address, and Clerk has none; nothing written`,
    );
  }

  // Step 3: the address's invitations.
  const invitations = await invitationsFor(port, email);
  if (invitations.some((i) => i.status === 'accepted')) {
    throw new CorrectionRefusal(
      'K13: an accepted invitation for this address, with no account behind it; fails closed, nothing written',
    );
  }
  const pending = invitations.filter((i) => i.status === 'pending' && !i.revoked);
  if (pending.length > 1) {
    throw new CorrectionRefusal(
      `K13: ${pending.length} pending invitations for this address; fails closed, nothing written`,
    );
  }
  const onlyPending = pending[0];
  if (onlyPending) {
    const expiresAt = onlyPending.createdAt + ADMIT_DAYS * DAY_MS;
    if (expiresAt >= now.getTime() + DAY_MS) {
      if (mode === 'fresh') {
        throw new CorrectionRefusal(
          `a usable pending invitation stands for this address, so ${ADMIT_FLAG.fresh} would send a second; nothing done. ` +
            'A plain admit after --remove, or this run without --fresh once the expired row is removed',
        );
      }
      // RG50(a): confirmed usable, whoever made it; write the admission, send nothing.
      const r = await writeAdmission(exec, assertHeld, email, new Date(expiresAt), false);
      return r === 'written'
        ? [
            'wrote 1 create admission for a matching pending invitation; no second invitation sent (K13, RG50(a))',
          ]
        : [ALREADY_LINE];
    }
    if (mode !== 'fresh') {
      throw new CorrectionRefusal(
        'K13: the pending invitation for this address is too old to confirm usable; nothing written. ' +
          `Run ${ADMIT_FLAG.remove}, then a plain admit`,
      );
    }
  } else if (invitations.length > 0 && mode !== 'fresh') {
    // RG50(c): revoked or expired only; never treated as usable.
    throw new CorrectionRefusal(
      `K13: this address's invitations are revoked or expired; nothing written. Run ${ADMIT_FLAG.remove}, then a plain admit (RG50(c))`,
    );
  }

  // Step 4: act.
  if (mode === 'fresh') await deleteInvitationsOf(port, email);
  const created = await port.createInvitation(email, ADMIT_DAYS);
  const createdAt = invitationOf(created)?.createdAt;
  const r = await writeAdmission(
    exec,
    assertHeld,
    email,
    createdAt === undefined ? 'now+ADMIT_DAYS' : new Date(createdAt + ADMIT_DAYS * DAY_MS),
    mode === 'fresh',
  );
  if (r === 'already') return [ALREADY_LINE];
  return [
    mode === 'fresh'
      ? `replaced 1 expired create admission and sent 1 new invitation (K13, RG50(e))`
      : `sent 1 invitation and wrote 1 create admission (K13)`,
  ];
}

/** `--remove`, holding the lock: every invitation for the address, then its unused admissions. */
async function removeApply(
  exec: Executor,
  assertHeld: () => Promise<void>,
  port: ClerkInvitationsPort,
  email: string,
): Promise<CorrectionLine[]> {
  // Invitations first: a Clerk failure stops here with the admission kept, so a re-run can finish.
  const invitations = await deleteInvitationsOf(port, email);
  const admissions = await exec.transaction(async (tx) => {
    await setLocalTimeouts(tx, '30s');
    await assertHeld();
    const gone = await tx
      .delete(schema.admissions)
      .where(and(eq(schema.admissions.email, email), isNull(schema.admissions.usedAt)))
      .returning({ id: schema.admissions.id });
    return gone.length;
  });
  return [
    `deleted ${invitations} invitation(s) and ${admissions} unused admission(s) for the address`,
  ];
}

/** `--purge`, holding the lock (K13's weekly run; D7, "Retention, removal and the purge"). */
async function purgeApply(
  exec: Executor,
  assertHeld: () => Promise<void>,
  port: ClerkInvitationsPort,
): Promise<CorrectionLine[]> {
  const due = await exec
    .select({ id: schema.admissions.id, email: schema.admissions.email })
    .from(schema.admissions)
    .where(isPurgeDue());
  const byAddress = new Map<string, number[]>();
  for (const row of due) {
    if (row.email === null) continue; // an unused row always has one (`admissions_unused_has_email_check`)
    byAddress.set(row.email, [...(byAddress.get(row.email) ?? []), row.id]);
  }
  let admissions = 0;
  let invitations = 0;
  let kept = 0;
  let position = 0;
  for (const [email, ids] of byAddress) {
    position += 1;
    try {
      const [{ others } = { others: 0 }] = rowsOf<{ others: number }>(
        await exec.execute(
          sql`SELECT count(*)::int AS others FROM ${schema.admissions}
              WHERE ${schema.admissions.email} = ${email} AND ${schema.admissions.usedAt} IS NULL
                AND NOT (${inArray(schema.admissions.id, ids)})`,
        ),
      );
      // A due row beside another unused one (a due join beside a live create): the due row only,
      // and the invitations stay for the live one.
      if (others > 0) kept += 1;
      else invitations += await deleteInvitationsOf(port, email);
      admissions += await exec.transaction(async (tx) => {
        await setLocalTimeouts(tx, '30s');
        await assertHeld();
        const gone = await tx
          .delete(schema.admissions)
          .where(and(inArray(schema.admissions.id, ids), isPurgeDue()))
          .returning({ id: schema.admissions.id });
        return gone.length;
      });
    } catch (err) {
      if (err instanceof ClerkCallFailed) {
        failedClosed(
          err,
          `stopped at address ${position} of ${byAddress.size}; ${admissions} admission(s) and ` +
            `${invitations} invitation(s) deleted before it; the rest are kept for a re-run`,
        );
      }
      throw err;
    }
  }
  // Stranded: a pending invitation for an address with no unused admission. Counted from reads,
  // never acted on: acting on one is --remove for that address (D7).
  const pendingAll = await port.listPendingInvitations();
  const addresses = [
    ...new Set(
      pendingAll
        .map((f) => (typeof f.email === 'string' ? normalizeAdmissionEmail(f.email) : null))
        .filter((e): e is string => e !== null),
    ),
  ];
  let stranded = 0;
  if (addresses.length > 0) {
    const held = new Set(
      (
        await exec
          .selectDistinct({ email: schema.admissions.email })
          .from(schema.admissions)
          .where(and(inArray(schema.admissions.email, addresses), isNull(schema.admissions.usedAt)))
      ).map((r) => r.email),
    );
    stranded = addresses.filter((a) => !held.has(a)).length;
  }
  return [
    `purged ${admissions} due admission(s) over ${byAddress.size} address(es); deleted ${invitations} invitation(s)`,
    note(`addresses whose invitations were kept for another unused admission: ${kept}`),
    note(
      `stranded pending invitations (an address with no unused admission): ${stranded}; act on one with ${ADMIT_FLAG.remove}`,
    ),
  ];
}

/** The dry run of every mode: database reads only, and no port exists to call (spec `:461`). */
async function dryRun(deps: AdmitDeps, mode: Mode): Promise<CorrectionLine[]> {
  const exec = deps.reads;
  if (mode === 'purge') {
    const n = await countDue(exec);
    const lines: CorrectionLine[] = [
      note(
        `${n} unused admission(s) are due (expired more than 30 days); Clerk is not called on a dry run`,
      ),
    ];
    if (deps.flags.has(ADMIT_FLAG.showDueAddresses)) {
      // The consent-form step needs the addresses; only to a terminal nothing captures (D7).
      if (!deps.isTTY || deps.env.ci) {
        throw new CorrectionRefusal(
          `${ADMIT_FLAG.showDueAddresses} prints only to an interactive terminal, outside CI; nothing printed`,
        );
      }
      const rows = await exec
        .select({ email: schema.admissions.email })
        .from(schema.admissions)
        .where(isPurgeDue());
      deps.print(DUE_ADDRESSES_BEGIN);
      for (const r of rows) if (r.email !== null) deps.print(r.email);
      deps.print(DUE_ADDRESSES_END);
    }
    return lines;
  }
  const email = admitEmailOf(deps.env.email);
  if (mode === 'remove') {
    const rows = await exec
      .select({ id: schema.admissions.id })
      .from(schema.admissions)
      .where(and(eq(schema.admissions.email, email), isNull(schema.admissions.usedAt)));
    return [
      note(
        `--apply would delete ${rows.length} unused admission(s) and every invitation for the address; Clerk is not called on a dry run`,
      ),
    ];
  }
  const early = stepOne(await standingOf(exec, email), mode);
  if (early) return early;
  return [
    note(
      `--apply would ask Clerk for this address's accounts and invitations, then act by K13's table (${mode}); Clerk is not called on a dry run`,
    ),
  ];
}

/** The correction's body, with every dependency injected (`admit.test.ts` passes fakes). */
export async function runAdmit(deps: AdmitDeps): Promise<CorrectionLine[]> {
  try {
    const mode = admitModeOf(deps.flags, deps.apply);
    if (!deps.apply) return await dryRun(deps, mode);

    // Before any call: the address (for every mode but the purge) and the key against the target.
    const email = mode === 'purge' ? null : admitEmailOf(deps.env.email);
    const keyIssue = clerkKeyIssue(deps.env.clerkKey, deps.env.targetUrl);
    if (keyIssue) throw new CorrectionRefusal(keyIssue);
    const port = guardedPort(deps.port(deps.env.clerkKey!));

    const lines = await deps.withLock(async (exec, assertHeld) => {
      try {
        if (mode === 'purge') return await purgeApply(exec, assertHeld, port);
        if (mode === 'remove') return await removeApply(exec, assertHeld, port, email!);
        return await admitApply(exec, assertHeld, port, email!, mode, deps.now());
      } catch (err) {
        return failedClosed(
          err,
          mode === 'remove' ? 'the admission is kept for a re-run' : 'no admission written',
        );
      }
    });
    return [...lines, summaryLine(`${ADMIT_NAME} (${mode}) finished`)];
  } catch (err) {
    throw redactedFailure(ADMIT_NAME, err);
  }
}

/**
 * The real lock: one dedicated client from the pool, held to the end (a pooled query could land the
 * lock on a connection the pool then closes while idle, which releases it), a non-blocking
 * session-scoped advisory lock on it, released in `finally`.
 */
export function admitLockOn(db: Database): WithAdmitLock {
  return async (fn) => {
    const client = await db.$client.connect();
    try {
      const exec = drizzle(client, { schema, casing: 'snake_case' });
      const ns = ADVISORY_LOCK.admitCorrection;
      const got = await client.query<{ got: boolean }>(
        'SELECT pg_try_advisory_lock($1, 0) AS got',
        [ns],
      );
      if (got.rows[0]?.got !== true) {
        throw new CorrectionRefusal(
          'another admit, remove or purge run holds the lock; nothing done. Re-run once it finishes',
        );
      }
      const assertHeld = async () => {
        const held = await client.query<{ held: boolean }>(
          `SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid()
             AND classid = $1 AND objid = 0 AND objsubid = 2 AND granted) AS held`,
          [ns],
        );
        if (held.rows[0]?.held !== true) {
          throw new CorrectionRefusal('the run lost its lock before a write; nothing more written');
        }
      };
      try {
        return await fn(exec, assertHeld);
      } finally {
        await client.query('SELECT pg_advisory_unlock($1, 0)', [ns]);
      }
    } finally {
      client.release();
    }
  };
}
