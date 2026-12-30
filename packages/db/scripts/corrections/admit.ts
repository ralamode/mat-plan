import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';

import { hasAdmissionEmailShape, isAdmittableEmail, isLocalDbHost } from '@mat-plan/shared';

import {
  ClerkCallFailed,
  guardedPort,
  type ClerkInvitationsPort,
  type InvitationFact,
} from '../../src/admit/clerk-port';
import {
  ADMIT_DAYS,
  admitStepOne,
  decideAdmit,
  deleteInvitationsOf,
  type AdmitHold,
  type AdmitMode,
  type AdmitOutcome,
} from '../../src/admit/core';
import { schema, type Database } from '../../src/client';
import { normalizeAdmissionEmail } from '../../src/queries/setup/admission';
import {
  ADMISSION_PURGE_AFTER_DAYS,
  countDue,
  countDueInvites,
  isCreateAdmission,
  isPurgeDue,
  JOIN_PURGE_AFTER_DAYS,
} from '../../src/queries/setup/purge';
import { rowsOf, setLocalTimeouts, type Executor } from '../../src/writers/executor';
import { ADVISORY_LOCK } from '../../src/writers/locks';
import {
  PIN_REFUSAL,
  pinnedHostIssue,
  PRODUCTION_DB_HOST_SHA256,
  productionHostDigest,
} from './erasure-gates';
import { CorrectionRefusal, redactedFields } from './redact';
import { note, summaryLine, type CorrectionLine } from './summary';

/**
 * **The admit correction: one command admits a family** (spec K13, RG49, RG50; Beta 1 G1 chunk 2w
 * plan D7, PR 2w2). It creates the Clerk invitation for one adult's email and then writes the
 * `admissions` row that lets that email set up a household (`setupHousehold`, 2w1). The same entry
 * removes one address (`--remove`) and runs K13's weekly purge (`--purge`).
 *
 * ```
 * read -rs ADMIT_EMAIL; export ADMIT_EMAIL    (the address, never typed on a command line)
 * DATABASE_URL_UNPOOLED=… pnpm --filter @mat-plan/db db:correct admit           (dry run: reads only)
 * DATABASE_URL_UNPOOLED=… pnpm --filter @mat-plan/db db:correct admit --apply   (asks Clerk, then writes)
 * unset ADMIT_EMAIL
 * ```
 *
 * - **Inputs: the environment only.** The address from `ADMIT_EMAIL`, the key from
 *   `CLERK_SECRET_KEY`; neither is an argument, and neither is ever printed.
 * - **A dry run calls nothing at Clerk, in every mode** (spec `:461`): it is built with no port.
 * - **Every run reads `DATABASE_URL_UNPOOLED` or refuses**, the dry run included
 *   ({@link TARGET_UNSET}): the runner would otherwise fall back to `DATABASE_URL`, and a dry run
 *   must read the database its `--apply` acts on.
 * - **The key must match the target** ({@link clerkKeyIssue}), before any call: the target is
 *   `DATABASE_URL_UNPOOLED` alone; `sk_live_` only against production's exact pinned direct host,
 *   `sk_test_` never against any spelling of it and only against a target recognised as safe.
 * - **The decision is the admit core's** (`src/admit/core.ts`, since the operator Admit screen plan's
 *   PR 1): read first, then act (D7 steps 1–4), the invitation created first and the admission
 *   written second (README rule 7's departure). The core answers in words; {@link linesOf} turns each
 *   into the line or refusal this correction has always printed. Flags, the dry run, the key check,
 *   `--remove`, `--purge` and every printed line stay here.
 * - **One run at a time** (RG50(f)): a session-scoped advisory lock on one dedicated client
 *   (`locks.ts` names the exception), checked before every write; a run that finds it held refuses.
 * - **Nothing reaches the output raw.** A database failure prints its SQLSTATE and constraint
 *   (`redact.ts`'s `redactedFields`) and the run's progress in counts; a Clerk failure is a
 *   {@link ClerkCallFailed} (status and code only), turned into a refusal naming K13's row.
 */

export const ADMIT_NAME = 'admit';
/** The purge's instant, copied from its dry run (V3): `--purge --apply` deletes what was due then. */
export const PURGE_AS_OF_ENV = 'PURGE_AS_OF';
/** The address to admit or remove, from the operator's environment (spec `:1805`). */
export const ADMIT_EMAIL_ENV = 'ADMIT_EMAIL';
/** The Clerk Backend API key, from the operator's environment; checked against the target. */
export const CLERK_SECRET_KEY_ENV = 'CLERK_SECRET_KEY';
/** The one target any run accepts (`correctionTargetUrl({ kind: 'erasure' })` reads it, alone). */
export const TARGET_URL_ENV = 'DATABASE_URL_UNPOOLED';
/** Days an admission, and the invitation the correction creates, stays usable (Decided 4). */
export { ADMIT_DAYS };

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

type Mode = AdmitMode | 'remove' | 'purge';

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
 * A host as the production pin compares it for the key check: lower-cased, one trailing dot and
 * Neon's `-pooler` suffix on the first label removed, so production's pooled and dotted spellings
 * both count as production. Used only in the REFUSING direction (V1): an `sk_test_` key against any
 * spelling of production refuses, and an `sk_live_` key still needs the exact pinned host.
 */
export function keyCheckHost(host: string): string {
  const [first = '', ...rest] = host.toLowerCase().replace(/\.$/, '').split('.');
  return [first.replace(/-pooler$/, ''), ...rest].join('.');
}

/** A gate's refusal, re-worded for this correction: it erases nothing, it does nothing. */
const asAdmitRefusal = (issue: string) => `${issue.replace(/; nothing erased$/, '')}; nothing done`;

/** Every run's refusal when the direct string is unset, so a dry run reads what `--apply` writes. */
export const TARGET_UNSET = `${TARGET_URL_ENV} is not set: every admit, remove or purge run, dry run included, reads the direct string only; nothing done`;

const LIVE_KEY_NOT_PRODUCTION =
  'a production Clerk key against a database that is not production; nothing done';

/**
 * Why `key` may not be used against `targetUrl`, or `null` when it may (D7, "The key must match the
 * target"; round 1's V1). `targetUrl` is `DATABASE_URL_UNPOOLED` only (the registry reads it with
 * `correctionTargetUrl({ kind: 'erasure' })`): unset refuses, so `--apply` never runs, or takes its
 * lock, through the pooled string.
 *
 * - `sk_live_`: the target must pass the erasure pin (`pinnedHostIssue`: the exact direct host, no
 *   host override in the URL or the environment, TLS) and be production, not the rehearsal host.
 * - `sk_test_`: never production in any spelling ({@link keyCheckHost}); then recognised positively,
 *   as a local host (`isLocalDbHost`, which refuses a `?host=` override) or a named remote host whose
 *   URL passes every pin check except the production one. Anything else refuses.
 */
export function clerkKeyIssue(
  key: string | undefined,
  targetUrl: string | undefined,
): string | null {
  if (!key) return `${CLERK_SECRET_KEY_ENV} is not set; nothing done`;
  // Defence in depth: `runAdmit` refuses an unset target first (TARGET_UNSET); kept for a direct caller.
  if (!targetUrl) {
    return `${TARGET_URL_ENV} is not set: --apply connects through the direct string only; nothing done`;
  }
  let host: string;
  try {
    host = decodeURIComponent(new URL(targetUrl).hostname).toLowerCase();
  } catch {
    return 'the target URL cannot be parsed, so the key cannot be matched to it; nothing done';
  }
  const isProduction = productionHostDigest(keyCheckHost(host)) === PRODUCTION_DB_HOST_SHA256;
  // `pinnedHostIssue` returns PIN_REFUSAL only after every other check passed (no host override in
  // the URL or the environment, TLS, a password, the port): a well-formed target. Which host it is
  // is decided here, against this module's digest.
  const pin = pinnedHostIssue(targetUrl);
  const wellFormed = pin === null || pin === PIN_REFUSAL;
  if (key.startsWith('sk_live_')) {
    // The rehearsal host is not production by digest, so it refuses here too.
    if (!isProduction) return LIVE_KEY_NOT_PRODUCTION;
    if (productionHostDigest(host) !== PRODUCTION_DB_HOST_SHA256) {
      return "the target names production's host through its pooled or dotted spelling; --apply needs the direct host; nothing done";
    }
    return wellFormed ? null : asAdmitRefusal(pin);
  }
  if (key.startsWith('sk_test_')) {
    if (isProduction) {
      return 'a development Clerk key against the production database; nothing done';
    }
    if (isLocalDbHost(targetUrl)) return null;
    if (host === '') return 'the target URL names no host; nothing done';
    return wellFormed ? null : asAdmitRefusal(pin!);
  }
  return `${CLERK_SECRET_KEY_ENV} is not a Clerk secret key (sk_live_ or sk_test_); nothing done`;
}

/**
 * The address from the environment, normalized, or a refusal that never echoes it. A plain admit
 * also needs a dot in the domain (`isAdmittableEmail`, the screen's own check); `--remove`,
 * `--recover` and `--fresh` keep the shape alone, so an address stored before that rule can still be
 * removed or replaced.
 */
export function admitEmailOf(raw: string | undefined, mode: Mode): string {
  if (raw === undefined || raw.trim() === '') {
    throw new CorrectionRefusal(`${ADMIT_EMAIL_ENV} is not set; nothing done`);
  }
  const email = normalizeAdmissionEmail(raw);
  // `admissions_email_shape_check`'s own shape, checked here so a refusal names the input, not a
  // constraint; 254 is an address's longest valid length.
  if (!hasAdmissionEmailShape(email)) {
    throw new CorrectionRefusal(
      `${ADMIT_EMAIL_ENV} is not one printable-ASCII address with an @; nothing done`,
    );
  }
  if (mode === 'admit' && !isAdmittableEmail(email)) {
    throw new CorrectionRefusal(
      `${ADMIT_EMAIL_ENV}'s domain needs a dot between two names, so it cannot be admitted; nothing done`,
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
  env: { email?: string; clerkKey?: string; targetUrl?: string; ci?: string; purgeAsOf?: string };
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

/**
 * What a run has done so far, kept up to date by each apply function, so a failure part-way says
 * what already happened (V4): an invitation sent or deleted lives outside any transaction.
 */
export type AdmitProgress = {
  sent: number;
  invitationsDeleted: number;
  admissionsDeleted: number;
  admissionWritten: boolean;
  /** The purge's place: "address 2 of 5". */
  position: string | null;
};

const newProgress = (): AdmitProgress => ({
  sent: 0,
  invitationsDeleted: 0,
  admissionsDeleted: 0,
  admissionWritten: false,
  position: null,
});

/** The progress as counts only (never an address), for a failure's message. */
export function progressText(p: AdmitProgress): string {
  return (
    `${p.sent} invitation(s) sent, ${p.invitationsDeleted} invitation(s) deleted, ` +
    `${p.admissionsDeleted} admission(s) deleted, ${p.admissionWritten ? '1' : 'no'} admission written` +
    (p.position === null ? '' : `, stopped at ${p.position}`)
  );
}

/** Clerk's failure as K13's last row: fails closed, with the status and code only (RG49). */
function failedClosed(err: unknown, done: string): never {
  if (err instanceof ClerkCallFailed) {
    throw new CorrectionRefusal(
      `K13: an unrecognised refusal, a timeout or a permission failure at Clerk; fails closed, ${done} (${err.message})`,
    );
  }
  throw err;
}

/** The core's `no_id`, as this correction has always refused it. */
const NO_ID_REFUSAL =
  'K13: an invitation for this address has no id, so it cannot be deleted; fails closed, nothing deleted';

/** {@link deleteInvitationsOf}, refusing as this correction does when an invitation has no id. */
async function deleteInvitations(
  port: ClerkInvitationsPort,
  email: string,
  progress: AdmitProgress,
): Promise<number> {
  const deleted = await deleteInvitationsOf(port, email, progress);
  if (deleted === 'no_id') throw new CorrectionRefusal(NO_ID_REFUSAL);
  return deleted;
}

const ALREADY_LINE = note(
  'another run wrote a live create admission for this address first; unchanged (K13, RG50(b))',
);

/**
 * **The core's word as this correction's line**, or its refusal, word for word what it printed before
 * the decision moved (the operator Admit screen plan, D2). `mode` picks the line where one word has
 * two: a standing admission is a plain admit's note and a replacement's refusal.
 */
export function linesOf(outcome: AdmitOutcome, mode: AdmitMode): CorrectionLine[] {
  const refuse = (message: string): never => {
    throw new CorrectionRefusal(message);
  };
  const wrote = (replaced: boolean) =>
    replaced ? 'replaced 1 expired create admission' : 'wrote 1 create admission';
  switch (outcome.kind) {
    case 'join':
      return refuse(
        'this address holds a join admission, which this correction never touches (RG48); nothing done',
      );
    case 'standing':
      if (mode !== 'admit') {
        return refuse(
          `a live create admission already stands for this address, so ${ADMIT_FLAG[mode]} does not apply; nothing done`,
        );
      }
      // RG50(b): returned unchanged, its expiry not extended.
      return [
        note('a live create admission already stands for this address; unchanged (K13, RG50(b))'),
      ];
    case 'expired':
      return refuse(
        `this address's create admission has expired; nothing written. ${ADMIT_FLAG.fresh} replaces it, ` +
          `or ${ADMIT_FLAG.recover} when the address already has an account (RG50(e))`,
      );
    case 'nothing_to_replace':
      return refuse(
        `${ADMIT_FLAG.fresh} replaces an expired admission, and this address holds none; nothing done`,
      );
    case 'account':
      return refuse(
        `K13: an account already exists for this address (${outcome.accounts} found); nothing written. ` +
          `${ADMIT_FLAG.recover} writes the admission for an exact verified-primary match (RG50(d))`,
      );
    case 'account_not_exact':
      return refuse(
        `${ADMIT_FLAG.recover} needs exactly one account whose verified primary address is this one ` +
          `(${outcome.accounts} found, none or more than one exact); nothing written (A3, RG50(d))`,
      );
    case 'no_account':
      return refuse(
        `${ADMIT_FLAG.recover} needs an existing account for this address, and Clerk has none; nothing written`,
      );
    case 'unreadable_invitation':
      return refuse(
        'K13: an invitation for this address has an unknown status or a missing field; fails closed, nothing written',
      );
    case 'accepted':
      return refuse(
        'K13: an accepted invitation for this address, with no account behind it; fails closed, nothing written',
      );
    case 'several_pending':
      return refuse(
        `K13: ${outcome.pending} pending invitations for this address; fails closed, nothing written`,
      );
    case 'pending_too_old':
      return refuse(
        'K13: the pending invitation for this address is too old to confirm usable; nothing written. ' +
          `Run ${ADMIT_FLAG.remove}, then a plain admit`,
      );
    case 'revoked_or_expired':
      return refuse(
        `K13: this address's invitations are revoked or expired; nothing written. Run ${ADMIT_FLAG.remove}, then a plain admit (RG50(c))`,
      );
    case 'undeletable_invitation':
      return refuse(NO_ID_REFUSAL);
    case 'already':
      return [ALREADY_LINE];
    case 'written':
      if (outcome.via === 'account') {
        return [
          `${wrote(outcome.replaced)} for an existing account's address; no invitation sent (K13, RG50(d))`,
        ];
      }
      if (outcome.via === 'pending') {
        return [
          `${wrote(outcome.replaced)} for a matching pending invitation; no second invitation sent (K13, RG50(a))`,
        ];
      }
      return [
        mode === 'fresh'
          ? `replaced 1 expired create admission and sent 1 new invitation (K13, RG50(e))`
          : `sent 1 invitation and wrote 1 create admission (K13)`,
      ];
  }
}

/** This correction's session lock as the core's hold: each write is a transaction, re-checked. */
function sessionHold(exec: Executor, assertHeld: () => Promise<void>): AdmitHold {
  return {
    reads: exec,
    write: (fn) =>
      exec.transaction(async (tx) => {
        await setLocalTimeouts(tx, '30s');
        await assertHeld();
        return fn(tx);
      }),
  };
}

/** The admit, `--recover` and `--fresh` modes, holding the lock (D7 steps 1–4, in the core). */
async function admitApply(
  exec: Executor,
  assertHeld: () => Promise<void>,
  port: ClerkInvitationsPort,
  email: string,
  mode: AdmitMode,
  now: Date,
  progress: AdmitProgress,
): Promise<CorrectionLine[]> {
  const outcome = await decideAdmit(
    sessionHold(exec, assertHeld),
    port,
    email,
    mode,
    now,
    progress,
  );
  return linesOf(outcome, mode);
}

/** `--remove`, holding the lock: every invitation for the address, then its unused admissions. */
async function removeApply(
  exec: Executor,
  assertHeld: () => Promise<void>,
  port: ClerkInvitationsPort,
  email: string,
  progress: AdmitProgress,
): Promise<CorrectionLine[]> {
  // Invitations first: a Clerk failure stops here with the admission kept, so a re-run can finish.
  const invitations = await deleteInvitations(port, email, progress);
  const admissions = await exec.transaction(async (tx) => {
    await setLocalTimeouts(tx, '30s');
    await assertHeld();
    const gone = await tx
      .delete(schema.admissions)
      .where(and(eq(schema.admissions.email, email), isNull(schema.admissions.usedAt)))
      .returning({ id: schema.admissions.id });
    return gone.length;
  });
  progress.admissionsDeleted += admissions;
  return [
    `deleted ${invitations} invitation(s) and ${admissions} unused admission(s) for the address`,
  ];
}

/** The database's clock, to the millisecond: the purge's "as of" comes from here, never the laptop's. */
async function databaseNow(exec: Executor): Promise<Date> {
  const [row] = rowsOf<{ ms: string }>(
    await exec.execute(sql`SELECT floor(extract(epoch FROM now()) * 1000)::bigint::text AS ms`),
  );
  return new Date(Number(row?.ms));
}

/** `PURGE_AS_OF`'s one accepted spelling: what the dry run prints (`Date.toISOString()`). */
const AS_OF_SHAPE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** The purge's instant from the environment, or a refusal (V3). Not yet checked against the clock. */
export function purgeAsOfOf(raw: string | undefined): Date {
  if (raw === undefined || raw === '') {
    throw new CorrectionRefusal(
      `${ADMIT_FLAG.purge} --apply needs ${PURGE_AS_OF_ENV}, the instant its dry run printed; nothing done`,
    );
  }
  const asOf = new Date(raw);
  if (!AS_OF_SHAPE.test(raw) || Number.isNaN(asOf.getTime())) {
    throw new CorrectionRefusal(
      `${PURGE_AS_OF_ENV} is not the dry run's instant (YYYY-MM-DDTHH:MM:SS.mmmZ); nothing done`,
    );
  }
  return asOf;
}

/**
 * `--purge`, holding the lock (K13's weekly run; D7, "Retention, removal and the purge"). It deletes
 * what was due AS OF the dry run's instant (V3), so an admission that fell due between the by-hand
 * form step and this run waits for next week's, and the operator's list matches what is deleted.
 */
async function purgeApply(
  exec: Executor,
  assertHeld: () => Promise<void>,
  port: ClerkInvitationsPort,
  asOf: Date,
  progress: AdmitProgress,
): Promise<CorrectionLine[]> {
  if (asOf.getTime() > (await databaseNow(exec)).getTime()) {
    throw new CorrectionRefusal(
      `${PURGE_AS_OF_ENV} is later than the database's clock; nothing done`,
    );
  }
  const due = await exec
    .select({ id: schema.admissions.id, email: schema.admissions.email })
    .from(schema.admissions)
    .where(isPurgeDue({ now: asOf }));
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
    progress.position = `address ${position} of ${byAddress.size}`;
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
      else invitations += await deleteInvitations(port, email, progress);
      const gone = await exec.transaction(async (tx) => {
        await setLocalTimeouts(tx, '30s');
        await assertHeld();
        const rows = await tx
          .delete(schema.admissions)
          .where(and(inArray(schema.admissions.id, ids), isPurgeDue({ now: asOf })))
          .returning({ id: schema.admissions.id });
        return rows.length;
      });
      admissions += gone;
      progress.admissionsDeleted += gone;
    } catch (err) {
      if (err instanceof ClerkCallFailed) {
        failedClosed(
          err,
          `stopped at address ${position} of ${byAddress.size}; ${admissions} admission(s) and ` +
            `${progress.invitationsDeleted} invitation(s) deleted before it; the rest are kept for a re-run`,
        );
      }
      throw err;
    }
  }
  progress.position = null;
  return [
    `purged ${admissions} due admission(s) over ${byAddress.size} address(es); deleted ${invitations} invitation(s)`,
    note(`as of ${asOf.toISOString()}`),
    note(`addresses whose invitations were kept for another unused admission: ${kept}`),
    await strandedNote(exec, port),
  ];
}

/**
 * Stranded: a pending invitation for an address with no unused admission. Counted from reads, never
 * acted on: acting on one is `--remove` for that address (D7). A read that fails is a note, never a
 * failure: the purge's deletes have already happened, and a thrown error would say otherwise (V4).
 */
async function strandedNote(exec: Executor, port: ClerkInvitationsPort): Promise<CorrectionLine> {
  let pendingAll: InvitationFact[];
  try {
    pendingAll = await port.listPendingInvitations();
  } catch (err) {
    if (err instanceof ClerkCallFailed) {
      return note(`stranded count unavailable (${err.status}, ${err.code})`);
    }
    throw err;
  }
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
  return note(
    `stranded pending invitations (an address with no unused admission): ${stranded}; act on one with ${ADMIT_FLAG.remove}`,
  );
}

/** The dry run of every mode: database reads only, and no port exists to call (spec `:461`). */
async function dryRun(deps: AdmitDeps, mode: Mode): Promise<CorrectionLine[]> {
  const exec = deps.reads;
  if (mode === 'purge') {
    // V3: one instant, read once, for the count, the addresses and the apply that follows.
    const asOf = await databaseNow(exec);
    const total = await countDue(exec, { now: asOf });
    const invites = await countDueInvites(exec, { now: asOf });
    const lines: CorrectionLine[] = [
      note(
        `${total} unused admission(s) are due: ${total - invites} admitted by the operator (expired more than ${ADMISSION_PURGE_AFTER_DAYS} days) and ${invites} group invite(s) (more than ${JOIN_PURGE_AFTER_DAYS} days); Clerk is not called on a dry run`,
      ),
      note(`as of ${asOf.toISOString()}: set ${PURGE_AS_OF_ENV} to this instant for --apply`),
    ];
    if (deps.flags.has(ADMIT_FLAG.showDueAddresses)) {
      // The consent-form step needs the addresses; only to a terminal nothing captures (D7). Never an
      // invite's: a group's admin typed it, and the operator has no step that needs it (J4).
      if (!deps.isTTY || deps.env.ci) {
        throw new CorrectionRefusal(
          `${ADMIT_FLAG.showDueAddresses} prints only to an interactive terminal, outside CI; nothing printed`,
        );
      }
      const rows = await exec
        .select({ email: schema.admissions.email })
        .from(schema.admissions)
        .where(and(isPurgeDue({ now: asOf }), isCreateAdmission()));
      deps.print(DUE_ADDRESSES_BEGIN);
      for (const r of rows) if (r.email !== null) deps.print(r.email);
      deps.print(DUE_ADDRESSES_END);
    }
    return lines;
  }
  const email = admitEmailOf(deps.env.email, mode);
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
  const early = await admitStepOne(exec, email, mode);
  if (early) return linesOf(early, mode);
  return [
    note(
      `--apply would ask Clerk for this address's accounts and invitations, then act by K13's table (${mode}); Clerk is not called on a dry run`,
    ),
  ];
}

/** What a Clerk failure says was done, from the progress (V4): never "nothing" after a delete. */
function clerkSideDone(mode: Mode, p: AdmitProgress): string {
  const deleted =
    p.invitationsDeleted > 0 ? `; ${p.invitationsDeleted} invitation(s) deleted before it` : '';
  return mode === 'remove'
    ? `the admission is kept for a re-run${deleted}`
    : `no admission written${deleted}`;
}

/** The correction's body, with every dependency injected (`admit.test.ts` passes fakes). */
export async function runAdmit(deps: AdmitDeps): Promise<CorrectionLine[]> {
  const progress = newProgress();
  try {
    const mode = admitModeOf(deps.flags, deps.apply);
    // Every run, the dry run included, reads the direct string or refuses. The runner falls back to
    // `DATABASE_URL` when it is unset (`correctionTargetUrl()`), so without this a dry run could
    // list a leftover database's due set, and the `--apply` copying its PURGE_AS_OF would then
    // delete production's, never listed.
    if (!deps.env.targetUrl) throw new CorrectionRefusal(TARGET_UNSET);
    if (!deps.apply) return await dryRun(deps, mode);

    // Before any call: the address or the purge's instant, and the key against the target.
    const email = mode === 'purge' ? null : admitEmailOf(deps.env.email, mode);
    const asOf = mode === 'purge' ? purgeAsOfOf(deps.env.purgeAsOf) : null;
    const keyIssue = clerkKeyIssue(deps.env.clerkKey, deps.env.targetUrl);
    if (keyIssue) throw new CorrectionRefusal(keyIssue);
    const port = guardedPort(deps.port(deps.env.clerkKey!));

    const lines = await deps.withLock(async (exec, assertHeld) => {
      try {
        if (mode === 'purge') return await purgeApply(exec, assertHeld, port, asOf!, progress);
        if (mode === 'remove') return await removeApply(exec, assertHeld, port, email!, progress);
        return await admitApply(exec, assertHeld, port, email!, mode, deps.now(), progress);
      } catch (err) {
        return failedClosed(err, clerkSideDone(mode, progress));
      }
    });
    return [...lines, summaryLine(`${ADMIT_NAME} (${mode}) finished`)];
  } catch (err) {
    if (err instanceof CorrectionRefusal) throw err;
    // V4: not `redactedFailure`'s "nothing committed": an invitation may have been sent or deleted,
    // and the purge may have committed addresses before this one. The counts say which.
    const { code, constraint } = redactedFields(err);
    throw new Error(`${ADMIT_NAME} failed after ${progressText(progress)}: ${code} ${constraint}`);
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
    let releaseError: Error | undefined;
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
        // A failed unlock must not replace the run's own outcome; the release below drops the
        // session, and with it the lock.
        await client.query('SELECT pg_advisory_unlock($1, 0)', [ns]).catch(() => {
          releaseError = new Error('unlock failed');
        });
      }
    } finally {
      // A client whose unlock failed is destroyed, not returned to the pool still holding the lock.
      client.release(releaseError);
    }
  };
}
