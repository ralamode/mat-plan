import { createHash } from 'node:crypto';

import {
  databaseNameOf,
  hasHostOverride,
  HOUSEHOLD_ROLE,
  isLocalDbHost,
  namesPreviewDatabase,
  PROFILE_KIND,
  SEED_PUBLIC_IDS,
  uuidSchema,
} from '@mat-plan/shared';

import {
  ErasureAthleteNotInHousehold,
  ErasureCountMismatch,
  ErasureForeignRow,
  ErasureItemNotInHousehold,
  ErasurePreflightRefused,
  ErasureProgramNotInHousehold,
  ErasureTargetNotFound,
  ErasureWorkoutNotInHousehold,
  type ErasureGrain,
  type ErasureReport,
  type ItemErasureReport,
  type WorkoutErasureReport,
} from '../../src/erasure/erase';
import {
  isAthleteGrain,
  isItemGrain,
  isProgramGrain,
  isWorkoutGrain,
} from '../../src/erasure/graph';
import { CorrectionRefusal, redactedFailure } from './redact';
import { note, type CorrectionLine } from './summary';

/**
 * The gates and the output of the three erasures: the fresh start's one-shot
 * (`erase-seeded-household-2026-11-19`, CAT-3 R0; plan `docs/plans/priv-3-fresh-start-prep.md`, D1),
 * the standing `erase-household` (`PRIV-3` 2b; `docs/plans/priv-3-guarded-deletion.md` → "Refresh ·
 * PR 2b") and the standing `erase-athlete` (`PRIV-3` 3-ii; the same plan → "Refresh · PR 3"). Pure, so every branch is unit-tested here (`erasure-gates.test.ts`) rather than
 * only through a database. Importing the core's error classes opens no connection
 * (`movement-gates.ts` is the precedent).
 *
 * 🔴 **Production's database is named `mat_plan`, like a local one or a copy.** So the gate refuses
 * everything it CAN recognise as not production, before connecting (the URL) and again on the
 * connection that writes (`current_database()`), and, since CX2, every `--apply` and production-only
 * read also needs production's pinned host (`PRODUCTION_DB_HOST_SHA256`): a Neon branch or a restored
 * copy keeps the name and the rows, never the host. An apply is rehearsed by `db:verify` on PGlite,
 * nowhere else (R2b-1).
 */

/**
 * The environment variables an erasure reads its target from (D1: by a hidden prompt, never a flag).
 * Distinct from the claim's `HOUSEHOLD_PUBLIC_ID`, so a value left over from a claim never reaches an
 * erasure. `erase-athlete` reads `household` and `athlete` (R3-4), `remove-programs` `household` and
 * `programs` (R3b-5), `remove-workout` and `remove-item` `household` and `workout` or `item` (R3c-3);
 * each entry refuses while any variable here it does not read is set (`otherTargetIssue`, derived
 * from this map, C8), so one sitting acts on one target (R2b-4).
 */
export const ERASURE_TARGET_ENV = {
  household: 'ERASE_HOUSEHOLD_PUBLIC_ID',
  athlete: 'ERASE_ATHLETE_PUBLIC_ID',
  programs: 'ERASE_REMOVE_PROGRAMS',
  workout: 'ERASE_REMOVE_WORKOUT',
  item: 'ERASE_REMOVE_ITEM',
} as const;

/** One of the target variables. */
type TargetVariable = (typeof ERASURE_TARGET_ENV)[keyof typeof ERASURE_TARGET_ENV];

const LOCAL_REFUSAL = 'this erasure does not run against a local database; nothing erased';

/**
 * The SHA-256 (hex) of production's direct database host, lower-cased: the gate's one POSITIVE test
 * for production (CX2, erasure-13, maintainer 2026-12-07; plan → "Refresh · CX2"). A writable copy of
 * production on another host keeps the name `mat_plan`, its rows and its journal, so every other check
 * passes it, and the run would print `✓ erased` while production still holds the person. The host
 * is not secret (the runbook says so); the digest keeps it out of the repo's text, and does not stop a
 * determined guess at a structured endpoint name.
 *
 * ⚠️ **If production moves to another Neon endpoint, every `--apply` refuses until a PR updates this**
 * (runbook → "Delete a household and everyone in it", step 3).
 */
export const PRODUCTION_DB_HOST_SHA256 =
  '3536a4ca0ec4ee6cdea08cb6f95443e5edecd3130d76103e71375f22e0efb310';

/**
 * The host `db:verify` names when it rehearses an entry on PGlite, where the URL is checked and never
 * dialled. It is the one other host the pin accepts: `.invalid` is reserved and never resolves (RFC
 * 6761 §6.4), so a URL naming it reaches no server.
 */
export const REHEARSAL_DB_HOST = 'ep-verify.invalid';

/**
 * The only query parameters a pinned target may carry. Fail closed: any other one could route the
 * connection away from the host the digest checks (`options=endpoint=…` picks a Neon endpoint;
 * `host`, `hostaddr`, `user`, `password` override the URL in `pg-connection-string`).
 */
const PINNED_URL_PARAMS: readonly string[] = ['sslmode', 'channel_binding'];

/**
 * Environment variables `pg` falls back to when the URL leaves a value out
 * (`pg/lib/connection-parameters.js`, `val()`): each could send the startup options, port or password
 * somewhere the URL does not say. A pinned run refuses while any is set, rather than reason about
 * which one the URL shadows.
 */
export const PINNED_ENV_FALLBACKS: readonly string[] = [
  'PGOPTIONS',
  'PGPORT',
  'PGPASSWORD',
  // Node's TLS: `pg` passes `ssl: {}`, so these decide whether `verify-full` verifies anything, and
  // against which certificate authorities (`NODE_OPTIONS` can carry `--use-system-ca` and friends).
  'NODE_TLS_REJECT_UNAUTHORIZED',
  'NODE_EXTRA_CA_CERTS',
  'NODE_OPTIONS',
  'NODE_USE_SYSTEM_CA',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
];

/** Postgres's port, the only one a pinned target may name (Neon's endpoints listen on it). */
const PINNED_PORT = '5432';

/** The `sslmode`s that make `pg` open TLS, whose SNI names the host the digest checks. */
const PINNED_SSLMODES: readonly string[] = ['require', 'verify-full'];

export const PIN_REFUSAL =
  "the target host is not production's pinned host (a copy of production on another host passes every other check); nothing erased";

/**
 * Why a target that `--apply` (or a production-only read) would act on is not production, or `null`
 * (CX2). Fixed text only: the host is never echoed. Reads `process.env` for `pg`'s fallbacks.
 */
export function pinnedHostIssue(url: string): string | null {
  // `pg-connection-string` re-encodes a string holding whitespace or a malformed `%` escape and
  // resolves it against a base host, so it would dial a different host than the one parsed here.
  if (/\s/.test(url) || /%(?![0-9a-f]{2})/i.test(url)) {
    return 'the target URL holds whitespace or a malformed % escape; nothing erased';
  }
  const parsed = new URL(url); // `hostIssueOf` has already parsed it
  const env = process.env;
  // The allowed keys and values need no escape. An escaped one (`sslmod%65=require`) reads as
  // `sslmode=require` here, while `withVerifiedTls` matches raw text and would not upgrade it.
  if (/[%+]/.test(parsed.search)) {
    return 'the target URL escapes a connection parameter; nothing erased';
  }
  for (const key of parsed.searchParams.keys()) {
    if (!PINNED_URL_PARAMS.includes(key)) {
      return `the target URL carries a connection parameter --apply does not allow (only ${PINNED_URL_PARAMS.join(', ')}); nothing erased`;
    }
    // `pg-connection-string` takes the LAST value and `withVerifiedTls` upgrades the FIRST, so
    // `sslmode=require&sslmode=disable` would pass a first-value check and connect without TLS.
    if (parsed.searchParams.getAll(key).length !== 1) {
      return `the target URL repeats ${key}; nothing erased`;
    }
  }
  const fallback = PINNED_ENV_FALLBACKS.find((name) => (env[name] ?? '') !== '');
  if (fallback)
    return `${fallback} is set in the environment: unset it and run again; nothing erased`;
  if (parsed.port !== '' && parsed.port !== PINNED_PORT) {
    return `the target URL names a port other than ${PINNED_PORT}; nothing erased`;
  }
  let password: string;
  let host: string;
  try {
    password = decodeURIComponent(parsed.password);
    host = decodeURIComponent(parsed.hostname).toLowerCase();
  } catch {
    return "the target URL's password or host cannot be decoded; nothing erased";
  }
  if (password === '') return 'the target URL carries no password; nothing erased';
  // Neon also reads an endpoint from the password (`endpoint=<id>;<password>`) for clients without SNI.
  if (/^(endpoint|project)=/i.test(password)) {
    return 'the target URL names a Neon endpoint in its password; nothing erased';
  }
  // TLS for the rehearsal host too: `createDbPool` upgrades both modes to `verify-full`, and no public
  // certificate names a `.invalid` host, so a hosts-file entry pointing it at a copy cannot connect.
  if (!PINNED_SSLMODES.includes(parsed.searchParams.get('sslmode') ?? '')) {
    return `the target URL's sslmode is not ${PINNED_SSLMODES.join(' or ')}; nothing erased`;
  }
  if (host === REHEARSAL_DB_HOST) return null;
  return productionHostDigest(host) === PRODUCTION_DB_HOST_SHA256 ? null : PIN_REFUSAL;
}

/**
 * The digest the pin holds: SHA-256 (hex) of the host, lower-cased, nothing else (no newline, no
 * port). The runbook's `shasum` command computes the same value; the unit test holds the two equal.
 */
export function productionHostDigest(host: string): string {
  return createHash('sha256').update(host.toLowerCase(), 'utf8').digest('hex');
}

/** The pin line's fixed start, which the runbook's step 3 and its ledger row quote. */
export const PRODUCTION_PIN_PREFIX = 'production pin: ';

/**
 * The dry run's pin line (CX2): whether `--apply` would accept this target's host. Yes or no only,
 * never the host, so the operator confirms the pin against production before any `--apply`, and the
 * ledger records the apply's line.
 */
export function productionPinLine(url: string): string {
  const issue = pinnedHostIssue(url);
  // The reason is fixed text (never the host): a set `PGPASSWORD` is not a wrong host.
  return issue === null
    ? `${PRODUCTION_PIN_PREFIX}yes`
    : `${PRODUCTION_PIN_PREFIX}no, so --apply refuses this target: ${issue.replace(/; nothing erased$/, '')}`;
}

/**
 * Whether `--apply` would accept this target's host (CX2): the pin line's `yes`, and `idsPrintable`'s
 * second arm (R3-3: "production only" is the pin, not "not the preview"; a copy of production on
 * another host prints counts only).
 */
export function productionPinned(url: string): boolean {
  return pinnedHostIssue(url) === null;
}

/**
 * The total the dry run printed, which `--apply` must be given back. A number with no personal data.
 * ⚠️ **It makes `--apply` restate the CURRENT total, which is not a binding to one dry run**: a bare
 * `--apply` refuses, and so does an earlier number once the count has changed since, but a stale
 * number that still equals the count passes (security lens, #708). It is a "type back the size"
 * confirmation, run inside the transaction that writes.
 */
export const EXPECT_ERASED_ROWS = 'EXPECT_ERASED_ROWS';

/**
 * Why this erasure must not run against this target, or `null` when it may (`PRIV-3` 2b, R2b-1).
 *
 * - `url`: the target from `correctionTargetUrl({ kind: 'erasure' })` (the direct string only).
 * - `observed`: `current_database()` on the connection that writes, or `null` before connecting.
 *   A dry run never reads it: it writes nothing, and the check guards the one connection that writes.
 * - `productionOnly`: R0's one-shot (`true`) refuses the preview in both modes. `erase-household`
 *   (`false`) lets its DRY RUN read the preview, which writes nothing and shows only what that string
 *   already lets its operator read; its `--apply` refuses the preview like R0's.
 *
 * The checks, in R0's order: unset, unparseable, not `postgres:`, empty host, a socket path, loopback
 * in any spelling, a host override, no database name, the preview, then `observed`.
 *
 * Every message is fixed text: no part of the URL, which holds a password, is ever echoed.
 */
export function erasureTargetIssue(
  url: string | undefined,
  observed: string | null,
  { apply, productionOnly }: { apply: boolean; productionOnly: boolean },
): string | null {
  if (url === undefined || url === '') {
    return 'DATABASE_URL_UNPOOLED is not set: this erasure reads the direct string only; nothing erased';
  }
  const hostIssue = hostIssueOf(url);
  if (hostIssue) return hostIssue;
  if (hasHostOverride(url)) {
    return 'the target URL carries a host override (host= or hostaddr=); nothing erased';
  }
  if (isLocalDbHost(url)) return LOCAL_REFUSAL;
  const named = databaseNameOf(url);
  if (named === null) {
    return 'the target URL names no database, so which one would be written is unknown; nothing erased';
  }
  const previewRefused = productionOnly || apply;
  if (previewRefused && namesPreviewDatabase(named)) {
    return productionOnly
      ? 'the target is the preview database: this erasure runs against production only; nothing erased'
      : 'the target is the preview database: --apply does not run against the preview; nothing erased';
  }
  if (previewRefused) {
    const pinIssue = pinnedHostIssue(url);
    if (pinIssue) return pinIssue;
  }
  if (observed !== null) {
    if (previewRefused && namesPreviewDatabase(observed)) {
      return productionOnly
        ? 'the connected database is the preview: this erasure runs against production only; nothing erased'
        : 'the connected database is the preview: --apply does not run against the preview; nothing erased';
    }
    if (observed !== named) {
      return 'the connected database is not the one the URL names; nothing erased';
    }
  }
  return null;
}

/** Whether the URL names the preview database (`idsPrintable`'s first arm). */
export function isPreviewTarget(url: string): boolean {
  const named = databaseNameOf(url);
  return named !== null && namesPreviewDatabase(named);
}

/**
 * Whether an erasure's output may print ids (R3b-5; Tech-Debt (Beta 1) row 62): a target that is not
 * the preview and passes production's pin. A copy of production on another host keeps its rows and
 * its name, so the preview test alone would print a real person's ids from it. The one predicate
 * `erase-household`'s `PERSONAL` block, `erase-athlete`'s compare and programs blocks and
 * `remove-programs`' list read.
 */
export function idsPrintable(url: string): boolean {
  return !isPreviewTarget(url) && productionPinned(url);
}

/**
 * Hosts that mean "this machine" however they are spelled. A `postgres:` URL is a non-special scheme,
 * so `URL` does not normalise its host: `LOCALHOST`, `127.1`, `localhost.` and `%6cocalhost` all reach
 * `pg` as loopback while reading as remote (security lens, #708).
 */
function looksLocal(host: string): boolean {
  let h: string;
  try {
    h = decodeURIComponent(host).toLowerCase().replace(/\.$/, '');
  } catch {
    return true; // undecodable: refuse
  }
  h = h.replace(/^\[|\]$/g, '');
  return (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h === '0.0.0.0' ||
    h === '::1' ||
    /^127(\.\d+){0,3}$/.test(h) ||
    /^::ffff:(127\.|7f[0-9a-f]{2}:)/.test(h)
  );
}

/**
 * The host must be a named, remote host in a `postgres:` URL. An EMPTY host lets `$PGHOST` (or a local
 * socket) decide, and a host that decodes to a path (`%2Ftmp`) IS a unix socket: either way the URL
 * does not say which server is written, which is the same case as a URL with no database name.
 */
function hostIssueOf(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'the target URL cannot be parsed; nothing erased';
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    return 'the target URL is not a postgres:// URL; nothing erased';
  }
  if (parsed.hostname === '') {
    return 'the target URL names no host, so the environment would choose the server; nothing erased';
  }
  let decoded = parsed.hostname;
  try {
    decoded = decodeURIComponent(parsed.hostname);
  } catch {
    return "the target URL's host cannot be decoded; nothing erased";
  }
  if (decoded.includes('/')) {
    return "the target URL's host is a unix socket path; nothing erased";
  }
  if (looksLocal(parsed.hostname)) return LOCAL_REFUSAL;
  return null;
}

/**
 * `EXPECT_ERASED_ROWS` parsed: a whole number of rows (0 or more), or `null` when it is unset or not
 * one. `null` refuses before the core is called.
 */
export function parseExpectedRows(raw: string | undefined): number | null {
  if (raw === undefined || !/^\d{1,9}$/.test(raw.trim())) return null;
  return Number(raw.trim());
}

/**
 * The household id `erase-household` erases, from the environment, or a refusal (R2b-4). Parsed by
 * `uuidSchema` (lower-cased; braces, no hyphens and padding refused). Every refusal is fixed text
 * that never echoes the value.
 */
export function erasureTargetOf(
  env: Readonly<Record<string, string | undefined>>,
): { ok: true; publicId: string } | { ok: false; refusal: string } {
  const beside = otherTargetIssue(env, [ERASURE_TARGET_ENV.household]);
  if (beside) return { ok: false, refusal: beside };
  return targetIdOf(env, ERASURE_TARGET_ENV.household, 'a household id');
}

/**
 * One target per sitting (R2b-4, R3b-5, R3c-3): the first variable of `ERASURE_TARGET_ENV` that is
 * set and that this entry does not read (`reads`). Derived from the map, never typed per entry (C8),
 * so a target variable added there refuses beside every entry that does not read it. A refusal names
 * the variable, never its value.
 */
function otherTargetIssue(
  env: Readonly<Record<string, string | undefined>>,
  reads: readonly TargetVariable[],
): string | null {
  const set = Object.values(ERASURE_TARGET_ENV).find(
    (name) => !reads.includes(name) && (env[name] ?? '') !== '',
  );
  return set === undefined
    ? null
    : `${set} is set beside ${ERASURE_TARGET_ENV.household}: one target per sitting; nothing erased`;
}

/**
 * The two ids `erase-athlete` erases by (R3-4): the requesting household's, from the verified request,
 * and the athlete's. Both required, each parsed by `uuidSchema`; a refusal names the variable, never
 * the value. Another household's athlete is NOT FOUND at the resolve, never erased.
 */
export function erasureAthleteTargetOf(
  env: Readonly<Record<string, string | undefined>>,
):
  | { ok: true; householdPublicId: string; athletePublicId: string }
  | { ok: false; refusal: string } {
  const beside = otherTargetIssue(env, [ERASURE_TARGET_ENV.household, ERASURE_TARGET_ENV.athlete]);
  if (beside) return { ok: false, refusal: beside };
  const household = targetIdOf(env, ERASURE_TARGET_ENV.household, 'a household id');
  if (!household.ok) return household;
  const athlete = targetIdOf(env, ERASURE_TARGET_ENV.athlete, 'a profile id');
  if (!athlete.ok) return athlete;
  return { ok: true, householdPublicId: household.publicId, athletePublicId: athlete.publicId };
}

/**
 * What `remove-programs` removes (R3b-5): the household's id, and the "remove" answers, program
 * `public_id`s separated by whitespace (as `parseAccountList` reads its list). Parsed before
 * connecting: each a hyphenated UUID, lower-cased; at least one; no id twice. A refusal names the
 * variable and positions, never a value. `ERASE_ATHLETE_PUBLIC_ID` set beside them refuses: the
 * removal runs after the athlete's erasure, with the athlete's variables unset (runbook step 5).
 */
export function erasureProgramsTargetOf(
  env: Readonly<Record<string, string | undefined>>,
):
  | { ok: true; householdPublicId: string; programPublicIds: string[] }
  | { ok: false; refusal: string } {
  const beside = otherTargetIssue(env, [ERASURE_TARGET_ENV.household, ERASURE_TARGET_ENV.programs]);
  if (beside) return { ok: false, refusal: beside };
  const household = targetIdOf(env, ERASURE_TARGET_ENV.household, 'a household id');
  if (!household.ok) return household;
  const name = ERASURE_TARGET_ENV.programs;
  const raw = (env[name] ?? '').split(/\s+/).filter((id) => id.length > 0);
  if (raw.length === 0) {
    return {
      ok: false,
      refusal:
        `${name} is not set: the household's "remove" answers, program ids on one line separated ` +
        'by spaces, read with read -rs and passed inline; nothing erased',
    };
  }
  const ids: string[] = [];
  const first = new Map<string, number>();
  for (const [i, value] of raw.entries()) {
    const parsed = uuidSchema.safeParse(value);
    if (!parsed.success) {
      return {
        ok: false,
        refusal: `${name}: program ${i + 1} of ${raw.length} is not a program id (a hyphenated UUID); nothing erased`,
      };
    }
    const seen = first.get(parsed.data);
    if (seen !== undefined) {
      return {
        ok: false,
        refusal: `${name}: program ${i + 1} of ${raw.length} repeats program ${seen + 1}; nothing erased`,
      };
    }
    first.set(parsed.data, i);
    ids.push(parsed.data);
  }
  return { ok: true, householdPublicId: household.publicId, programPublicIds: ids };
}

/**
 * What `remove-workout` or `remove-item` removes (R3c-3): the household's id and ONE workout's or
 * item's `public_id` (one ledger entry, one target). Parsed before connecting: a hyphenated UUID,
 * lower-cased; a list (anything with whitespace between ids) refuses, since one run is one removal.
 * A refusal names the variable, never a value; any other target variable set beside them refuses.
 */
export function erasureOneTargetOf(
  env: Readonly<Record<string, string | undefined>>,
  grain: 'workout' | 'item',
):
  { ok: true; householdPublicId: string; targetPublicId: string } | { ok: false; refusal: string } {
  const name = ERASURE_TARGET_ENV[grain];
  const beside = otherTargetIssue(env, [ERASURE_TARGET_ENV.household, name]);
  if (beside) return { ok: false, refusal: beside };
  const household = targetIdOf(env, ERASURE_TARGET_ENV.household, 'a household id');
  if (!household.ok) return household;
  if ((env[name] ?? '').trim().split(/\s+/).length > 1) {
    return {
      ok: false,
      refusal: `${name} holds more than one id: one ${grain} per run, each its own dry run and ledger entry; nothing erased`,
    };
  }
  const target = targetIdOf(env, name, grain === 'workout' ? 'a workout id' : 'an item id');
  if (!target.ok) return target;
  return { ok: true, householdPublicId: household.publicId, targetPublicId: target.publicId };
}

/** One target variable, parsed by `uuidSchema` (lower-cased; braces, no hyphens and padding refused). */
function targetIdOf(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
  what: string,
): { ok: true; publicId: string } | { ok: false; refusal: string } {
  const raw = env[name];
  if (raw === undefined || raw === '') {
    return {
      ok: false,
      refusal: `${name} is not set: read it with read -rs and pass it inline; nothing erased`,
    };
  }
  const parsed = uuidSchema.safeParse(raw);
  return parsed.success
    ? { ok: true, publicId: parsed.data }
    : { ok: false, refusal: `${name} is not ${what} (a hyphenated UUID); nothing erased` };
}

/** Who asked for an athlete's erasure (D7, R3-5), passed inline beside the ids. */
export const ERASE_REQUESTER_ENV = 'ERASE_REQUESTER';

/** The two requesters "Who may ask" allows: the household's owner, or the adult athlete themself. */
const REQUESTERS: readonly string[] = [HOUSEHOLD_ROLE.owner, PROFILE_KIND.adult];

/**
 * Why `erase-athlete` must not act on this request, or `null` (R3-5). `value` is `ERASE_REQUESTER`;
 * `kind` is the athlete's stored `profiles.kind`, or `undefined` before it is read (the value alone is
 * checked before connecting). Under `adult` the profile must be adult: a child's erasure is the
 * owner's request. 🔴 **A kind refusal goes to the maintainer; it is never re-run as `owner`** (V4):
 * the runbook says so, and the text points there.
 */
export function requesterIssue(value: string | undefined, kind?: string): string | null {
  if (value === undefined || !REQUESTERS.includes(value)) {
    return `${ERASE_REQUESTER_ENV} must be ${REQUESTERS.join(' or ')} (who asked, from the verified request); nothing erased`;
  }
  if (value === PROFILE_KIND.adult && kind !== undefined && kind !== PROFILE_KIND.adult) {
    return (
      `${ERASE_REQUESTER_ENV} is ${PROFILE_KIND.adult} but this profile is not an adult's: stop and ` +
      `take it to the maintainer; never re-run it as ${HOUSEHOLD_ROLE.owner}; nothing erased`
    );
  }
  return null;
}

/** The runbook section a seed id belongs to; the pointer test holds it to `docs/runbooks.md`. */
export const SEED_RUNBOOK_HEADING = 'A household or athlete with a seed id';

/**
 * Precondition 2, enforced (R2b-4, R3-6): any stored id in `SEED_PUBLIC_IDS` refuses. The caller
 * chooses the list: `erase-household` passes the household's `public_id` and its LIVE profiles' (a
 * hidden seed profile goes with its household); `erase-athlete` passes the target profile's only, live
 * or hidden, so an app-added athlete of a seed household passes and a hidden seed profile refuses.
 * Unreachable in production since the fresh start; kept because it costs one read and the preview's
 * dry run meets the seeded household, which the seed re-creates there.
 */
export function seedTargetIssue(storedIds: readonly string[]): string | null {
  return storedIds.some((id) => SEED_PUBLIC_IDS.has(id))
    ? `a seed household or seed profile is not erased here (runbook: '${SEED_RUNBOOK_HEADING}'); nothing erased`
    : null;
}

/** The applied-migrations ledger, `drizzle.__drizzle_migrations`, or this checkout's journal. */
export type MigrationState = { readonly count: number; readonly last: number };

/**
 * Whether the database and this checkout are on one graph (R2b-2, db-safety S2): the ledger's row
 * count and `max(created_at)` against the bundled journal's entry count and last `when`. A checkout
 * older than the database would walk a graph without a newer table, and a `SET NULL` edge into it
 * would null another household's column silently. Both sides are numbers (`pg` returns `bigint` as a
 * string; the caller converts). The count arm is stricter than drizzle's own guard, which compares
 * only the last timestamp.
 */
export function migrationIssue(db: MigrationState, checkout: MigrationState): string | null {
  if (db.count === checkout.count && db.last === checkout.last) return null;
  const both =
    `the database has ${db.count} applied migration(s), the last at ${db.last}; this checkout's ` +
    `journal has ${checkout.count}, the last at ${checkout.last}`;
  if (db.last > checkout.last) {
    return (
      `${both}. The database is ahead of this checkout: fetch main and run from the commit whose ` +
      `journal ends at ${db.last} (git log -S'${db.last}' -- packages/db/migrations/meta/_journal.json)`
    );
  }
  if (db.last < checkout.last) {
    return (
      `${both}. This checkout has a migration the database has not applied: wait for migrate.yml, ` +
      `or run from the commit whose journal ends at ${db.last}`
    );
  }
  return `${both}. They agree on the last migration but not on the count: stop; no checkout fixes this`;
}

/** The global catalog's ids: `movements` with no household, and their two join tables' rows. */
export type CatalogIds = {
  readonly movements: readonly number[];
  readonly movementEquipment: readonly number[];
  readonly movementMuscles: readonly number[];
};

/**
 * A household erasure never removes a global row (R2b-2). Any id present before the core and missing
 * after it refuses, which rolls the erasure back. A concurrent seed can only add rows, so an addition
 * is not a refusal. Defence behind P7 and mutations 318 and 319, which prove the predicates.
 */
export function catalogLossIssue(before: CatalogIds, after: CatalogIds): string | null {
  const lost = (Object.keys(before) as (keyof CatalogIds)[]).filter((k) => {
    const kept = new Set(after[k]);
    return before[k].some((id) => !kept.has(id));
  });
  return lost.length === 0
    ? null
    : `aborted: the erasure removed global catalog rows (${lost.join(', ')}); rolled back, nothing erased`;
}

/**
 * The words that differ by grain (R3-3, U6): who else depends on a row a pre-flight counts. At athlete
 * grain (b) and (c) are usually a sibling's entries, so "another household" would send the operator
 * looking in the wrong place.
 */
export const ERASURE_WORDING = {
  household: { dependent: 'another household' },
  athlete: { dependent: 'another athlete or household' },
  programs: { dependent: 'an athlete or another household' },
  workout: { dependent: 'an athlete or another household' },
  item: { dependent: 'an athlete or another household' },
} as const satisfies Record<ErasureGrain['kind'], { dependent: string }>;

/**
 * The pre-flights that would refuse `--apply`: letters and counts only. At the workout and item
 * grains (R3c-0, R3c-3) each failing check is named with its half, and the line says what the
 * operator does next: any foreign half is held for the maintainer, the household told nothing yet,
 * whatever the own halves read (foreign wins); otherwise the household is told who.
 */
export function preflightNotes(report: ErasureReport): CorrectionLine[] {
  if (report.grain === 'workout' || report.grain === 'item') return halvesNotes(report);
  const failing = Object.entries(report.preflights).filter(([, n]) => n > 0);
  return failing.length === 0
    ? []
    : [
        note(
          `pre-flight ${failing.map(([c, n]) => `(${c}) ${n}`).join(', ')}: --apply WILL refuse ` +
            `until ${ERASURE_WORDING[report.grain].dependent} stops depending on these rows`,
        ),
      ];
}

/** The halves' refusal note (R3c-0): the foreign halves when any is non-zero, else the own ones. */
function halvesNotes(report: WorkoutErasureReport | ItemErasureReport): CorrectionLine[] {
  const halves: Readonly<Record<string, { own: number; foreign: number }>> = report.halves;
  const named = (half: 'own' | 'foreign') =>
    Object.entries(halves)
      .filter(([, x]) => x[half] > 0)
      .map(([check, x]) => `(${check}, ${half}) ${x[half]}`);
  const foreign = named('foreign');
  if (foreign.length > 0) {
    return [
      note(
        `pre-flight ${foreign.join(', ')}: --apply WILL refuse; a row of another household is held ` +
          'for the maintainer, tell the household nothing yet',
      ),
    ];
  }
  const own = named('own');
  if (own.length === 0) return [];
  const live = Object.entries(halves).some(([check, x]) => check === 'live' && x.own > 0);
  return [
    note(
      `pre-flight ${own.join(', ')}: --apply WILL refuse; tell the household who and offer the ` +
        'alternative first' +
        (live ? ' (a live workout item: they take it out of its workouts in the app first)' : ''),
    ),
  ];
}

/**
 * Each check's two halves, own then foreign (R3c-3: "each check's own and foreign halves", in both
 * modes). Counts only: never whose row.
 */
export function halvesLine(report: WorkoutErasureReport | ItemErasureReport): CorrectionLine {
  const halves: Readonly<Record<string, { own: number; foreign: number }>> = report.halves;
  return note(
    `${HALVES_PREFIX}${Object.entries(halves)
      .map(([check, x]) => `${check} ${x.own}/${x.foreign}`)
      .join(', ')}`,
  );
}

/** The start of `halvesLine`. */
export const HALVES_PREFIX = 'pre-flight checks (own/foreign): ';

/** Whether any check reads non-zero, either half: the dry run then prints no digest (R3c-3, X8). */
export function anyCheckRefuses(report: ErasureReport): boolean {
  return Object.values(report.preflights).some((n) => n !== 0);
}

export const tablesWithRows = (report: ErasureReport) =>
  report.counts.filter((c) => c.rows > 0).length;

/** Counts only: one CHANGE per table that has rows, then the total as a note. No id of any kind. */
export function erasureLines(
  report: ErasureReport,
  verb: 'would erase' | 'erased',
): CorrectionLine[] {
  return [
    ...report.counts.filter((c) => c.rows > 0).map((c) => `${verb} ${c.rows} ${c.table} row(s)`),
    note(`total: ${report.total} row(s)`),
  ];
}

/** The runbook section `erase-household` belongs to; its unit test holds the heading to the file. */
export const HOUSEHOLD_RUNBOOK_HEADING = 'Delete a household and everyone in it';

/**
 * The section every deletion runs on the apply day, after its database steps: the mailbox and the
 * read-back (R2b-8). It replaced "A family withdraws consent" when the signed form went (13+
 * decided items 6 and 7): a withdrawal is now an owner's deletion request.
 */
export const OUTSIDE_STORES_RUNBOOK_HEADING = 'Leaving: the mailbox, the read-back and every store';

/**
 * The step labels `erase-household`'s pointers cite, by section (R2b-8). The output points at the
 * runbook and restates nothing; `erasure-gates.test.ts` holds each label to its section of
 * `docs/runbooks.md` and to the text below, so a renumber turns it red.
 */
export const HOUSEHOLD_RUNBOOK_CITES = {
  household: ['1', '5', '5b', '6', '7'],
  outside: ['1', '2'],
} as const;

/** The dry run's pointer: what must be done before `--apply` (R2b-8). */
export const HOUSEHOLD_RUNBOOK_BEFORE =
  `before --apply: docs/runbooks.md → "${HOUSEHOLD_RUNBOOK_HEADING}": Precondition 1 (for an ` +
  "outside family, OPS-3's rehearsal first), step 1 (the export, and the full copy delivered or " +
  'declined), merges to main frozen, and a restore branch cut with no compute, the Neon console ' +
  'showing no other branch with compute.';

/** The apply's pointer: what comes after (R2b-8). A `here: hidden` account is never deleted. */
export const HOUSEHOLD_RUNBOOK_AFTER =
  `next: docs/runbooks.md → "${HOUSEHOLD_RUNBOOK_HEADING}": steps 5, 5b and 6, then step 7. Delete a ` +
  'sign-in account only as step 6 allows; one marked here: hidden is never deleted. After step 6, ' +
  `the same day: "${OUTSIDE_STORES_RUNBOOK_HEADING}" steps 1 and 2.`;

/** The runbook section `erase-athlete` belongs to (R3-7); the pointer test holds it to the file. */
export const ATHLETE_RUNBOOK_HEADING = 'Erase one athlete';

/** The step labels `erase-athlete`'s pointers cite (R3-7), held to the runbook like the household's. */
export const ATHLETE_RUNBOOK_CITES = { athlete: ['1', '5'] } as const;

/** `erase-athlete`'s dry-run pointer: what must be done before `--apply` (R3-7). */
export const ATHLETE_RUNBOOK_BEFORE =
  `before --apply: docs/runbooks.md → "${ATHLETE_RUNBOOK_HEADING}": the Preconditions, step 1 (the ` +
  "household's keep-or-remove answer for each program listed above), merges to main frozen, and a " +
  'restore branch cut with no compute, the Neon console showing no other branch with compute.';

/** `erase-athlete`'s apply pointer (R3-7). */
export const ATHLETE_RUNBOOK_AFTER = `next: docs/runbooks.md → "${ATHLETE_RUNBOOK_HEADING}": step 5.`;

/** The step labels `remove-programs`' pointers cite (R3b-6), held to the runbook like the athlete's. */
export const REMOVAL_RUNBOOK_CITES = { athlete: ['5a'] } as const;

/** `remove-programs`' dry-run pointer (R3b-6): the read-back and the copies' answers come first. */
export const REMOVAL_RUNBOOK_BEFORE =
  `before --apply: docs/runbooks.md → "${ATHLETE_RUNBOOK_HEADING}": step 5a (each id above read ` +
  'back against the ledger\'s "remove" answers, an answer for each kept copy, merges to main still ' +
  'frozen). A removal that follows no erasure is "Remove one program, workout or typed item on ' +
  'request", with its own restore branch.';

/** `remove-programs`' apply pointer (R3b-6). */
export const REMOVAL_RUNBOOK_AFTER = `next: docs/runbooks.md → "${ATHLETE_RUNBOOK_HEADING}": step 5a's record.`;

/** The runbook section a removal that follows no erasure belongs to (R3c-6). */
export const REMOVE_ONE_RUNBOOK_HEADING = 'Remove one program, workout or typed item on request';

/** The cases of that section `remove-workout` and `remove-item` point at (R3c-6), by heading. */
export const REMOVE_ONE_RUNBOOK_CASES = { workout: 'One workout', item: 'One typed item' } as const;

/**
 * `remove-workout`'s and `remove-item`'s pointers (R3c-6): the case's steps before the script, and
 * its record after. They point and restate nothing; the unit test holds both headings to the file.
 */
export const ONE_REMOVAL_RUNBOOK = {
  workout: {
    before: `before --apply: docs/runbooks.md → "${REMOVE_ONE_RUNBOOK_HEADING}" → "${REMOVE_ONE_RUNBOOK_CASES.workout}": everything the case does before the script (the id above read back against the ledger's "remove" answer, an answer for each kept copy, the athletes on the program told).`,
    apply: `next: docs/runbooks.md → "${REMOVE_ONE_RUNBOOK_HEADING}" → "${REMOVE_ONE_RUNBOOK_CASES.workout}": the record.`,
  },
  item: {
    before: `before --apply: docs/runbooks.md → "${REMOVE_ONE_RUNBOOK_HEADING}" → "${REMOVE_ONE_RUNBOOK_CASES.item}": everything the case does before the script (the id above read back against the ledger's "remove" answer).`,
    apply: `next: docs/runbooks.md → "${REMOVE_ONE_RUNBOOK_HEADING}" → "${REMOVE_ONE_RUNBOOK_CASES.item}": the record.`,
  },
} as const;

/** The dry run's NOT FOUND notes (R3-3, C5, D8): which id missed, never the id. */
export const NOT_FOUND = {
  household:
    'NOT FOUND: no household has that id (already erased, never here, or a mistyped id); nothing to erase',
  athlete:
    'NOT FOUND: athlete not in this household (already erased, moved, never here, or a mistyped id); nothing to erase',
} as const;

/** The start of the line that follows the athlete's NOT FOUND (Codex 3); the runbook's 4b reads it. */
export const ELSEWHERE_PREFIX = 'elsewhere: ';

/**
 * Whether a profile with the athlete's id is in ANY household, printed after the athlete's NOT FOUND
 * (R3-3, Codex 3): "not in this household" alone cannot tell an erasure that committed (`no`) from an
 * athlete moved to another household before `--apply` (`yes`). Yes or no only: never the household,
 * its id, or anything about the profile.
 */
export function elsewhereLine(elsewhere: boolean): CorrectionLine {
  return note(
    elsewhere
      ? `${ELSEWHERE_PREFIX}yes (a profile with that id is in another household: not erased here; take it to the maintainer)`
      : `${ELSEWHERE_PREFIX}no (no household holds a profile with that id)`,
  );
}

/**
 * Why `--apply` must not start, before it connects (correctness 2): the id tail or the programs
 * digest is not given. Both are knowable before `BEGIN`; checked late, the core would take the
 * athlete's locks and run every `DELETE` before a typo rolled it back. A refusal names the variable.
 */
export function missingRestatementIssue(
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  for (const variable of [EXPECT_ATHLETE_ID_TAIL, EXPECT_ATHLETE_BLOCKS] as const) {
    if ((env[variable] ?? '').trim() === '') return missingRestatement(variable);
  }
  return null;
}

/**
 * The one refusal text for a restatement `--apply` was not given: used before `BEGIN`
 * (`missingRestatementIssue`) and again by the late checks, which keep it for any caller that skips
 * the early one. Names the variable, never a value.
 */
function missingRestatement(variable: keyof typeof RESTATED): string {
  return `--apply needs ${variable}, the ${RESTATED[variable]} this sitting's dry run printed; nothing erased`;
}

/**
 * The variable `erasure-account-recheck` reads its accounts from (R2b-6): the ids of the last dry
 * run's `PERSONAL` block, from the private ledger, by hidden prompt, passed inline, never exported.
 */
export const ERASE_RECHECK_ACCOUNTS_ENV = 'ERASE_RECHECK_CLERK_USER_IDS';

/**
 * The re-check's answer, by position only (R2b-6): `yes` is any live membership row, whatever its
 * household's state, the wider set and so the safe direction when the question is "may this account
 * be deleted". No id and no household is printed.
 */
export function recheckLines(
  ids: readonly string[],
  withLiveMembership: ReadonlySet<string>,
): CorrectionLine[] {
  return ids.map((id, i) =>
    note(
      `account ${i + 1} of ${ids.length}: a live membership: ${withLiveMembership.has(id) ? 'yes' : 'no'}`,
    ),
  );
}

/**
 * The re-check's one refusal that is not `recheckRefusal`'s (the last-household rule, maintainer
 * 2026-12-05): no live household outside the seed, and no account in the list has a live membership
 * row in any household, seed and hidden ones included. The runbook's step 6 acts on these words, so
 * they point at it and restate nothing; `erasure-gates.test.ts` holds the step to its section.
 */
export function recheckLastHousehold(hidden: number, read: number): CorrectionRefusal {
  return new CorrectionRefusal(
    `${RECHECK_LAST_HOUSEHOLD_PREFIX}${hidden}; none of the ${read} account(s) read has a live ` +
      `membership row; no answer. docs/runbooks.md → "${HOUSEHOLD_RUNBOOK_HEADING}": step 6 says ` +
      'which accounts this permits deleting',
  );
}

/** The refusal's opening words, which the runbook quotes; its unit test holds the two together. */
export const RECHECK_LAST_HOUSEHOLD_PREFIX = 'households not in SEED_PUBLIC_IDS: live 0, hidden ';

/**
 * A re-check refusal (R2b-6). The shared gates end "nothing erased", which is true and beside the
 * point here: the re-check's refusal means it gave no answer, and no answer permits no deletion
 * (`recheckLastHousehold`'s, above, is the runbook's one exception).
 */
export function recheckRefusal(reason: string): CorrectionRefusal {
  return new CorrectionRefusal(
    `${reason.replace(/; nothing erased$/, '')}; no answer, so delete no account on this run`,
  );
}

/** The heading of the one block that prints sign-in account ids (R2b-5). */
export const PERSONAL_HEADING = 'PERSONAL — private ledger only; never in a PR, issue or commit';

/**
 * The household's sign-in accounts, for the deletion ledger (R2b-5): one line per Clerk id with two
 * marks, never another household's name or id.
 *
 * - `here: live | hidden`: `hidden` means the membership here is soft-deleted AS OF THIS RUN. Such an
 *   account is never deleted by the household erasure: it belongs to someone removed from the
 *   household, not part of the family's request _(maintainer, 2026-12-04)_. An id with both a hidden
 *   and a live row here prints once, as `live`. ⚠️ The mark does not say WHEN the row was hidden;
 *   2b-ii's runbook decides a membership hidden after the request.
 * - `elsewhere: yes | no`: a live membership in another household, as the core measures it.
 *
 * Where `idsPrintable` fails (`countsOnly: true`: the preview, or a copy of production on another
 * host) it prints counts only, so no `user_` id leaves a dry run that is not production's. Positions, never ids, are the only thing any OTHER line may carry.
 */
export function personalLines(
  members: ErasureReport['members'],
  { countsOnly }: { countsOnly: boolean },
): CorrectionLine[] {
  const byId = new Map<string, { hidden: boolean; liveElsewhere: boolean }>();
  for (const m of members) {
    const seen = byId.get(m.clerkUserId);
    byId.set(m.clerkUserId, {
      hidden: (seen?.hidden ?? true) && m.hidden,
      liveElsewhere: m.liveElsewhere,
    });
  }
  const accounts = [...byId.values()];
  const count = (f: (a: (typeof accounts)[number]) => boolean) => accounts.filter(f).length;
  if (countsOnly || accounts.length === 0) {
    return [
      note(
        `sign-in accounts: ${accounts.length} (here: live ${count((a) => !a.hidden)}, hidden ` +
          `${count((a) => a.hidden)}; elsewhere: yes ${count((a) => a.liveElsewhere)})` +
          (countsOnly && accounts.length > 0 ? '; ids are printed against production only' : ''),
      ),
    ];
  }
  return [
    note(PERSONAL_HEADING),
    ...[...byId].map(([id, a]) =>
      note(
        `  ${id}  here: ${a.hidden ? 'hidden' : 'live'}  elsewhere: ${a.liveElsewhere ? 'yes' : 'no'}`,
      ),
    ),
  ];
}

/**
 * The heading of the athlete's compare block (R3-3, PV1): the name and the id tail, printed so the
 * operator can match them with the request, and recorded nowhere. Never `PERSONAL_HEADING`, whose
 * block the runbook copies into the ledger.
 */
export const COMPARE_HEADING = 'COMPARE WITH THE REQUEST — record nowhere';

/**
 * The heading of the athlete report's programs (R3-3, V2, PV2): `public_id`s only, for the household's
 * keep-or-remove answer, and the digest `--apply` restates.
 */
export const BLOCKS_HEADING =
  'PROGRAMS ONLY THIS ATHLETE WAS ON — ids for the keep-or-remove answer; the ledger keeps ids and answers only';

/** How many characters of the athlete's `public_id` the compare block prints and `--apply` restates. */
export const ATHLETE_ID_TAIL_LENGTH = 8;

/** `--apply` restates the athlete's id tail (CX1): siblings can share a name, a `kind` and a total. */
export const EXPECT_ATHLETE_ID_TAIL = 'EXPECT_ATHLETE_ID_TAIL';

/** `--apply` restates the dry run's programs digest (CX3), checked against the report before commit. */
export const EXPECT_ATHLETE_BLOCKS = 'EXPECT_ATHLETE_BLOCKS';

/**
 * The programs digest (R3-3): SHA-256 of the sorted `public_id`s, one per line, its first 12 hex
 * characters; `none` when there are none. Not an identifier of the athlete.
 */
export function blocksDigest(blocks: readonly string[]): string {
  if (blocks.length === 0) return 'none';
  const sorted = [...blocks].sort();
  return createHash('sha256').update(sorted.join('\n'), 'utf8').digest('hex').slice(0, 12);
}

/** The athlete the entry resolved, as its output needs it: never the internal id. */
export type ResolvedAthlete = { publicId: string; name: string; kind: string };

/**
 * The stored name as the compare block prints it (security 5): every control and format character
 * (`\p{Cc}`, `\p{Cf}`: an escape sequence, a line break, a bidi override) escaped as `\u{…}`, so a
 * name a later writer stored unchecked cannot rewrite the operator's terminal or reorder what they
 * compare by eye. The app's own writers refuse `\p{Cc}` already.
 */
export function printableName(name: string): string {
  return name.replace(/[\p{Cc}\p{Cf}]/gu, (c) => `\\u{${(c.codePointAt(0) ?? 0).toString(16)}}`);
}

/** The line that says who asked (security 4, R3-5): `owner` or `adult`, in both modes, for the ledger. */
export const REQUESTER_PREFIX = 'requester: ';

/** The mark after each id under `BLOCKS_HEADING` (R3b-3): whether `remove-programs` could remove it. */
export const REMOVABLE_MARK = '  removable: ';

/**
 * What `erase-athlete` prints about its target (R3-3, PF5). `kind` and `requester` on their own
 * lines in both modes (V4; security 4). The dry run adds, when `countsOnly` is false (`idsPrintable`
 * holds: not the preview, and production's pin passes), the name and the id tail under
 * `COMPARE_HEADING`, and the programs under `BLOCKS_HEADING` with their digest; otherwise counts only
 * (no name, no tail, no `public_id`, and no digest, as `removalLines`; the row total still prints, as
 * a count). ⚠️ Not a full bar: with no program only this athlete was on, the count says `0` and the
 * digest is the constant `none`, so `--apply` can still be restated without the compare block
 * (Tech-Debt row "erase-athlete's empty programs digest is a constant"). `--apply` prints the kind,
 * the requester and the digest, never the name or the tail.
 *
 * Each program line carries `removable: yes|no` from the report's `removable` (R3b-3, `PRIV-3`
 * 3b-ii): whether, once this athlete is erased, `remove-programs` could remove it. On the same line
 * as its id, so the block cannot be pasted as the removal's list (the household's "remove" answers
 * are that list) and a `no` is read beside the program it is about. Why a `no` is a `no` is read
 * from `remove-programs`' own dry run after the erasure, by the operator only (runbook step 5).
 */
export function athleteLines(
  athlete: ResolvedAthlete,
  blocks: readonly string[],
  {
    apply,
    countsOnly,
    requester,
    removable,
  }: {
    apply: boolean;
    countsOnly: boolean;
    requester: string;
    /**
     * The report's `removable`: `null` under `--apply`, which reads it not. On a dry run, `null`
     * (a report of another grain, which `db:verify`'s survivor proofs refuse) drops only the marks:
     * the compare block still prints, so a wrong grain still reaches those proofs (mutation 819).
     */
    removable: readonly string[] | null;
  },
): CorrectionLine[] {
  const kind = note(`kind: ${athlete.kind}`);
  const asked = note(`${REQUESTER_PREFIX}${requester}`);
  const digest = note(`programs digest: ${blocksDigest(blocks)}`);
  if (apply) return [kind, asked, digest];
  const canRemove = new Set(removable ?? []);
  const mark = (id: string) =>
    removable === null ? '' : `${REMOVABLE_MARK}${canRemove.has(id) ? 'yes' : 'no'}`;
  if (countsOnly) {
    const marked =
      removable === null
        ? ''
        : ` (removable: ${blocks.filter((b) => canRemove.has(b)).length} of ${blocks.length})`;
    return [
      kind,
      asked,
      note(
        `programs only this athlete was on: ${blocks.length}${marked}; ids are printed ` +
          'against production only',
      ),
    ];
  }
  return [
    kind,
    asked,
    note(COMPARE_HEADING),
    note(`  name: ${printableName(athlete.name)}`),
    note(`  id ends: ${athlete.publicId.slice(-ATHLETE_ID_TAIL_LENGTH)}`),
    note(BLOCKS_HEADING),
    ...(blocks.length === 0
      ? [note('  none')]
      : [...blocks].sort().map((id) => note(`  ${id}${mark(id)}`))),
    digest,
  ];
}

/**
 * The dry run's summary for `erase-athlete` (correctness 4): what step 4 restates, all three. Where
 * the compare block prints, the total and the digest by value (neither identifies anyone) and the
 * tail by name only, typed at a hidden prompt, since it prints in the compare block alone; elsewhere
 * no value, and where to get them (as `removalApplyHint`).
 */
export function athleteApplyHint(
  total: number,
  blocks: readonly string[],
  { printIds }: { printIds: boolean },
): string {
  if (!printIds) {
    return (
      `${EXPECT_ERASED_ROWS}, ${EXPECT_ATHLETE_BLOCKS} and ${EXPECT_ATHLETE_ID_TAIL} from a dry run ` +
      'against production, where the compare block and the digest print, and --apply (runbook step 4)'
    );
  }
  return (
    `${EXPECT_ERASED_ROWS}=${total}, ${EXPECT_ATHLETE_BLOCKS}=${blocksDigest(blocks)}, ` +
    `${EXPECT_ATHLETE_ID_TAIL} (the compare block's id ending, at a hidden prompt) and --apply ` +
    '(runbook step 4)'
  );
}

/**
 * Why the core's report is not the grain the entry asked for, or `null` (R3-3, D1; correctness 1,
 * security 2): a report of another grain refuses, and so does an athlete report that counts a row
 * of a table outside `ATHLETE_GRAPH`, or a program report (`PRIV-3` PR 3b) one outside
 * `PROGRAM_GRAPH`, or a workout or item report (`PRIV-3` PR 3c) one outside `WORKOUT_GRAPH` or
 * `ITEM_GRAPH` (the block a workout's removal only locks is never counted). Run on both modes' reports, before any line is printed and before the commit.
 * ⚠️ It compares with the entry's own `grain`, so an entry that ASKS for the household grain passes
 * it: the survivor proofs in `db:verify` are the guard for that (mutations 819, 840).
 */
export function grainIssue(asked: ErasureGrain['kind'], report: ErasureReport): string | null {
  if (report.grain !== asked) {
    return `aborted: the erasure was asked for ${asked} grain and reported ${report.grain} grain; rolled back, nothing erased`;
  }
  const [inGrain, whose] = GRAIN_TABLES[report.grain];
  if (inGrain === null) return null;
  const outside = report.counts.filter((c) => c.rows > 0 && !inGrain(c.table));
  return outside.length === 0
    ? null
    : `aborted: the ${whose} erasure counted rows outside the ${whose}'s tables (${outside.map((c) => c.table).join(', ')}); rolled back, nothing erased`;
}

/** Each grain's tables, as `grainIssue` holds a report to them (`null`: every graph table). */
const GRAIN_TABLES = {
  household: [null, 'household'],
  athlete: [isAthleteGrain, 'athlete'],
  programs: [isProgramGrain, 'program'],
  workout: [isWorkoutGrain, 'workout'],
  item: [isItemGrain, 'item'],
} as const satisfies Record<
  ErasureGrain['kind'],
  readonly [((t: string) => boolean) | null, string]
>;

/**
 * `--apply`'s restated id tail against the resolved athlete (CX1), checked before the core runs.
 * A refusal names the variable, never the value.
 */
export function athleteTailIssue(raw: string | undefined, athletePublicId: string): string | null {
  const value = (raw ?? '').trim();
  if (value === '') return missingRestatement(EXPECT_ATHLETE_ID_TAIL);
  return value.toLowerCase() === athletePublicId.slice(-ATHLETE_ID_TAIL_LENGTH)
    ? null
    : `${EXPECT_ATHLETE_ID_TAIL} does not match this athlete: stop and compare with the request; nothing erased`;
}

/**
 * `--apply`'s restated programs digest against the report's `blocks` (CX3), checked before the commit:
 * a program the athlete was alone on that was not put to the household refuses.
 */
export function athleteBlocksIssue(
  raw: string | undefined,
  blocks: readonly string[],
): string | null {
  const value = (raw ?? '').trim();
  if (value === '') return missingRestatement(EXPECT_ATHLETE_BLOCKS);
  return value.toLowerCase() === blocksDigest(blocks)
    ? null
    : `${EXPECT_ATHLETE_BLOCKS} does not match the programs only this athlete was on: rolled back, nothing erased; re-run the dry run and put the list to the household`;
}

/** `--apply` restates the removal's digest (R3b-5), checked against the report before the commit. */
export const EXPECT_REMOVE_PROGRAMS = 'EXPECT_REMOVE_PROGRAMS';

/** `remove-workout`'s and `remove-item`'s digests (R3c-3), checked against the report before the commit. */
export const EXPECT_REMOVE_WORKOUT = 'EXPECT_REMOVE_WORKOUT';
export const EXPECT_REMOVE_ITEM = 'EXPECT_REMOVE_ITEM';

/** What each restatement `--apply` takes is, in the words its refusal uses. */
const RESTATED = {
  [EXPECT_ATHLETE_ID_TAIL]: 'id ending',
  [EXPECT_ATHLETE_BLOCKS]: 'programs digest',
  [EXPECT_REMOVE_PROGRAMS]: 'removal digest',
  [EXPECT_REMOVE_WORKOUT]: 'removal digest',
  [EXPECT_REMOVE_ITEM]: 'removal digest',
} as const;

/** A removal digest `--apply` restates: one per removal entry. */
type RemovalDigestVariable =
  typeof EXPECT_REMOVE_PROGRAMS | typeof EXPECT_REMOVE_WORKOUT | typeof EXPECT_REMOVE_ITEM;

/**
 * `remove-programs`' digest (R3b-5): SHA-256 over the sorted program `public_id`s, one per line, then
 * a separator line, then the sorted kept copies' workout `public_id`s; its first 12 hex characters.
 * Two programs with the same total do not share it, and a copy made since the dry run changes it.
 * Not an identifier of anyone.
 */
export function removalDigest(programs: readonly string[], copiesKept: readonly string[]): string {
  return idsDigest([programs, copiesKept]);
}

/**
 * The removal digests' one construction (R3b-5, R3c-3): each group of ids lower-cased and sorted, one
 * per line, the groups in order with a `--` line between them; SHA-256, its first 12 hex characters.
 * Ids are UUIDs, so no id reads as the separator, and an id moved from one group to another changes
 * the digest.
 */
function idsDigest(groups: readonly (readonly string[])[]): string {
  const sorted = (ids: readonly string[]) => [...ids].map((id) => id.toLowerCase()).sort();
  return createHash('sha256')
    .update(
      groups.flatMap((g, i) => (i === 0 ? sorted(g) : ['--', ...sorted(g)])).join('\n'),
      'utf8',
    )
    .digest('hex')
    .slice(0, 12);
}

/**
 * Why a removal's `--apply` must not start, before it connects: its digest (`EXPECT_REMOVE_PROGRAMS`
 * by default) is not given. The same check runs again against the report.
 */
export function missingRemovalDigestIssue(
  env: Readonly<Record<string, string | undefined>>,
  variable: RemovalDigestVariable = EXPECT_REMOVE_PROGRAMS,
): string | null {
  return (env[variable] ?? '').trim() === '' ? missingRestatement(variable) : null;
}

/**
 * `--apply`'s restated digest against the programs it resolved and the copies it read under the
 * lock (R3b-5, mutation 847), before the commit: a copy made since the dry run, or another list,
 * refuses and rolls back.
 */
export function removalDigestIssue(
  raw: string | undefined,
  programs: readonly string[],
  copiesKept: readonly string[],
): string | null {
  const value = (raw ?? '').trim();
  if (value === '') return missingRestatement(EXPECT_REMOVE_PROGRAMS);
  return value.toLowerCase() === removalDigest(programs, copiesKept)
    ? null
    : `${EXPECT_REMOVE_PROGRAMS} does not match these programs and the copies they keep: rolled back, nothing erased; re-run the dry run and read its list back again`;
}

/**
 * The heading of `remove-programs`' id block (R3b-5): the programs it would remove, then the copies
 * it keeps. Never `BLOCKS_HEADING`: this entry cannot know a program was only one athlete's.
 */
export const REMOVAL_HEADING =
  "PROGRAMS TO REMOVE — read each back against the ledger's remove answers";

/** The line between the programs and the kept copies inside `REMOVAL_HEADING`'s block. */
export const KEPT_COPIES_LINE =
  'COPIES KEPT (their link to the program is cleared; ask keep, clear the name, or remove for each)';

/**
 * The workout grain's line before its kept copies (R3c-6): keep or remove only. A "clear the name"
 * answer for a workout's copy waits for `PRIV-3` 3c-iii, so no workout entry waits on an answer
 * with no end date.
 */
export const WORKOUT_KEPT_COPIES_LINE =
  'COPIES KEPT (their link to the removed workout is cleared; ask keep or remove for each)';

/** The start of the digest line, in both modes; `db:verify` reads the value after it. */
export const REMOVAL_DIGEST_PREFIX = 'removal digest: ';

/**
 * What `remove-programs` prints about its list (R3b-5). Both modes: how many programs and kept
 * copies, and the digest. A dry run whose target `idsPrintable` passes adds the ids under
 * `REMOVAL_HEADING`, the programs and then the kept copies; `--apply` never prints an id.
 */
export function removalLines(
  programs: readonly string[],
  copiesKept: readonly string[],
  { apply, printIds }: { apply: boolean; printIds: boolean },
): CorrectionLine[] {
  const counts = note(
    `programs: ${programs.length}; copies kept: ${copiesKept.length}` +
      (apply || printIds ? '' : '; ids are printed against production only'),
  );
  const digest = note(`${REMOVAL_DIGEST_PREFIX}${removalDigest(programs, copiesKept)}`);
  // Round 1 (Codex, db-safety): a dry run that prints no id prints no digest either, so `--apply`
  // cannot be restated from a run whose ids were never read back.
  if (!apply && !printIds) return [counts];
  if (apply) return [counts, digest];
  return [
    counts,
    note(REMOVAL_HEADING),
    ...[...programs].sort().map((id) => note(`  ${id}`)),
    note(KEPT_COPIES_LINE),
    ...(copiesKept.length === 0 ? [note('  none')] : copiesKept.map((id) => note(`  ${id}`))),
    digest,
  ];
}

/**
 * The dry run's summary for `remove-programs`: the total and the digest, both by value, where the
 * ids print; elsewhere neither, and where to get them.
 */
export function removalApplyHint(
  total: number,
  programs: readonly string[],
  copiesKept: readonly string[],
  { printIds }: { printIds: boolean },
): string {
  if (!printIds) {
    return (
      `${EXPECT_ERASED_ROWS} and ${EXPECT_REMOVE_PROGRAMS} from a dry run against production, where ` +
      'the ids and the digest print, and --apply'
    );
  }
  return (
    `${EXPECT_ERASED_ROWS}=${total}, ${EXPECT_REMOVE_PROGRAMS}=${removalDigest(programs, copiesKept)} ` +
    'and --apply, once each id above is read back'
  );
}

/**
 * The dry run's NOT FOUND for one workout or one typed item (R3c-1, R3c-2): the core's resolve found
 * no such row of this household. Fixed text, never the id.
 */
export const GRAIN_NOT_FOUND = {
  workout:
    "NOT FOUND: the workout is not in this household's programs (already removed, another household's, a legacy program's, or a mistyped id); nothing to erase",
  item: "NOT FOUND: the item is not this household's own (already removed, another household's, a shared-catalog item, or a mistyped id); nothing to erase",
} as const;

/** The dry run's NOT FOUND for the program list: positions only, never an id (R3b-5). */
export function programsNotFound(listed: number, unresolved: readonly number[]): string {
  return (
    `NOT FOUND: ${unresolved.length} of ${listed} program(s) are not this household's (position(s) ` +
    `${unresolved.join(', ')}: already removed, another household's, not a program, or a mistyped ` +
    'id); nothing to erase'
  );
}

/**
 * `remove-workout`'s digest (R3c-3, V3): over the household's id, the workout's, the copies of it the
 * removal keeps and the open assignments to its program (the household's own athletes), each read
 * under the lock. An athlete put on the program, or a copy made, since the dry run changes it.
 */
export function workoutRemovalDigest(
  householdPublicId: string,
  workoutPublicId: string,
  report: Pick<WorkoutErasureReport, 'copiesKept' | 'assignments'>,
): string {
  return idsDigest([[householdPublicId], [workoutPublicId], report.copiesKept, report.assignments]);
}

/**
 * `remove-item`'s digest (R3c-3): over the household's id, the item's and the hidden workout items
 * naming it that the removal deletes, read under the lock. A card naming the item hidden, or one
 * removed, since the dry run changes it.
 */
export function itemRemovalDigest(
  householdPublicId: string,
  itemPublicId: string,
  report: Pick<ItemErasureReport, 'prescriptions'>,
): string {
  return idsDigest([[householdPublicId], [itemPublicId], report.prescriptions]);
}

/**
 * `--apply`'s restated digest against the one the report gives (R3c-3), checked before the commit:
 * a missing one names the variable; another value refuses and rolls back. Never echoes a value.
 */
export function oneRemovalDigestIssue(
  variable: typeof EXPECT_REMOVE_WORKOUT | typeof EXPECT_REMOVE_ITEM,
  raw: string | undefined,
  digest: string,
): string | null {
  const value = (raw ?? '').trim();
  if (value === '') return missingRestatement(variable);
  if (value.toLowerCase() === digest) return null;
  return variable === EXPECT_REMOVE_WORKOUT
    ? `${variable} does not match this workout, the copies it keeps and the athletes on its program: rolled back, nothing erased; re-run the dry run and read it back again`
    : `${variable} does not match this item and the hidden workout items naming it: rolled back, nothing erased; re-run the dry run and read it back again`;
}

/** The heading of `remove-workout`'s id block (R3c-3): the workout, then the copies it keeps. */
export const WORKOUT_REMOVAL_HEADING =
  "WORKOUT TO REMOVE — read it back against the ledger's remove answer";

/** The heading of `remove-item`'s id block (R3c-3): the item. */
export const ITEM_REMOVAL_HEADING =
  "ITEM TO REMOVE — read it back against the ledger's remove answer";

/** Where the entry's printing stands: the mode, whether ids may print, whether a check refuses. */
type RemovalPrint = { apply: boolean; printIds: boolean; blocked: boolean };

/**
 * What `remove-workout` prints about its target (R3c-3). Both modes: each check's halves, the kept
 * copies and the athletes on the program as counts (`on the program: n (adult a, child c)`). A dry
 * run whose target `idsPrintable` passes and whose checks all read 0 adds the workout and its kept
 * copies under `WORKOUT_REMOVAL_HEADING`, then the digest; `--apply` adds the digest, never an id. A
 * dry run that prints no id, or with any check non-zero, prints no digest (X8). Never a name.
 */
export function workoutRemovalLines(
  householdPublicId: string,
  workoutPublicId: string,
  report: WorkoutErasureReport,
  at: RemovalPrint,
): CorrectionLine[] {
  const { athletes, adult, child } = report.onProgram;
  const counts = [
    halvesLine(report),
    note(
      `copies kept: ${report.copiesKept.length}; on the program: ${athletes} (adult ${adult}, child ${child})` +
        idsElsewhere(at),
    ),
  ];
  const digest = note(
    `${REMOVAL_DIGEST_PREFIX}${workoutRemovalDigest(householdPublicId, workoutPublicId, report)}`,
  );
  if (at.apply) return [...counts, digest];
  if (!at.printIds || at.blocked) return counts;
  return [
    ...counts,
    note(WORKOUT_REMOVAL_HEADING),
    note(`  ${workoutPublicId}`),
    note(WORKOUT_KEPT_COPIES_LINE),
    ...(report.copiesKept.length === 0
      ? [note('  none')]
      : report.copiesKept.map((id) => note(`  ${id}`))),
    digest,
  ];
}

/**
 * What `remove-item` prints about its target (R3c-3), as `workoutRemovalLines`: each check's halves
 * and the hidden workout items it deletes as a count, in both modes; the item's id under
 * `ITEM_REMOVAL_HEADING` and the digest on a production dry run whose checks all read 0; the digest
 * under `--apply`. Never a name, never a workout item's id.
 */
export function itemRemovalLines(
  householdPublicId: string,
  itemPublicId: string,
  report: ItemErasureReport,
  at: RemovalPrint,
): CorrectionLine[] {
  const counts = [
    halvesLine(report),
    note(
      // A dry run reads the live ones too (`rowsFor` has no `deleted_at`): only hidden ones are counted.
      `hidden workout items naming it: ${report.prescriptions.length - report.halves.live.own}${idsElsewhere(at)}`,
    ),
  ];
  const digest = note(
    `${REMOVAL_DIGEST_PREFIX}${itemRemovalDigest(householdPublicId, itemPublicId, report)}`,
  );
  if (at.apply) return [...counts, digest];
  if (!at.printIds || at.blocked) return counts;
  return [...counts, note(ITEM_REMOVAL_HEADING), note(`  ${itemPublicId}`), digest];
}

/** A dry run's counts line where no id prints: why. */
function idsElsewhere({ apply, printIds, blocked }: RemovalPrint): string {
  if (apply) return '';
  if (blocked) return '; a pre-flight is non-zero, so no id and no digest print';
  return printIds ? '' : '; ids are printed against production only';
}

/**
 * The dry run's summary for `remove-workout` and `remove-item` (R3c-3): the total and the digest by
 * value only on a production dry run whose checks all read 0; elsewhere neither, and where to get
 * them. A blocked run (`blockedSummary`) names neither.
 */
export function oneRemovalApplyHint(
  variable: typeof EXPECT_REMOVE_WORKOUT | typeof EXPECT_REMOVE_ITEM,
  total: number,
  digest: string,
  { printIds }: { printIds: boolean },
): string {
  if (!printIds) {
    return (
      `${EXPECT_ERASED_ROWS} and ${variable} from a dry run against production, where the id ` +
      'and the digest print, and --apply'
    );
  }
  return `${EXPECT_ERASED_ROWS}=${total}, ${variable}=${digest} and --apply, once the id above is read back`;
}

/** The dry run's summary when a check is non-zero (R3c-3, X8): `--apply` refuses, so no values. */
export const BLOCKED_SUMMARY =
  '--apply refuses while a pre-flight above is non-zero, so no apply values are printed; see the pre-flight line for what comes next';

/** The core's restore point, as `--apply` prints it (R2b-2). Not an identifier. */
export function restorePointLine(report: ErasureReport): CorrectionLine[] {
  return report.restorePoint
    ? [note(`restore point: ${report.restorePoint.at} LSN ${report.restorePoint.walLsn}`)]
    : [];
}

/**
 * What an erasure entry rethrows from its one `catch` (R2b-3): the core's typed errors become
 * refusals built from their fixed fields; anything else goes through `redactedFailure`, which prints
 * a SQLSTATE and a constraint name only. `subject` is `'the seeded household'`, `'the household'` or
 * `'the athlete'`; `grain` picks the pre-flight's words (R3-3). A pre-flight with a half (the workout
 * and item grains, R3c-0) says which, and what the operator does next, never whose row.
 */
export function erasureRefusal(
  err: unknown,
  { name, subject, grain }: { name: string; subject: string; grain: ErasureGrain['kind'] },
): Error {
  if (err instanceof ErasurePreflightRefused && err.half === 'foreign') {
    return new CorrectionRefusal(
      `pre-flight (${err.check}, foreign) found ${err.count} row(s) of another household; held for ` +
        'the maintainer, tell the household nothing yet; nothing erased',
    );
  }
  if (err instanceof ErasurePreflightRefused && err.half === 'own' && err.check === 'live') {
    // The item grain's `live`: the household's own live workout items, no athlete's row (runbook
    // STOP 3), so there is no one to name; the household takes the item out in the app first.
    return new CorrectionRefusal(
      `pre-flight (live, own) found ${err.count} live workout item(s) of this household naming it; ` +
        'ask the household to take it out of those workouts in the app first, then re-run from the ' +
        'dry run; nothing erased',
    );
  }
  if (err instanceof ErasurePreflightRefused && err.half === 'own') {
    return new CorrectionRefusal(
      `pre-flight (${err.check}, own) found ${err.count} row(s) of this household's athletes; tell ` +
        'the household who and offer the alternative first; nothing erased',
    );
  }
  if (err instanceof ErasurePreflightRefused) {
    return new CorrectionRefusal(
      `pre-flight (${err.check}) found ${err.count} row(s) ${ERASURE_WORDING[grain].dependent} depends on; nothing erased`,
    );
  }
  if (err instanceof ErasureAthleteNotInHousehold) {
    // The core's resolve after its locks (DF2): erased or moved since the dry run. Fixed text, no id.
    return new CorrectionRefusal(
      'athlete not in this household (erased or moved since the dry run); rolled back, nothing erased; reconcile with a dry run',
    );
  }
  if (err instanceof ErasureProgramNotInHousehold) {
    // The core's resolve (R3b-2), before or after its locks: positions only, never an id.
    return new CorrectionRefusal(
      err.listed === 0
        ? 'no program listed; nothing erased'
        : err.duplicates.length > 0
          ? `the program list repeats position(s) ${err.duplicates.join(', ')}; nothing erased`
          : `${err.unresolved.length} of ${err.listed} program(s) not found in this household (position(s) ${err.unresolved.join(', ')}; another household's, not a program, or removed since the dry run); rolled back, nothing erased`,
    );
  }
  if (err instanceof ErasureWorkoutNotInHousehold) {
    // The core's resolve (R3c-1), before or after its locks. Fixed text, no id.
    return new CorrectionRefusal(
      "workout not found in this household's programs (another household's, a legacy program's, or removed since the dry run); rolled back, nothing erased",
    );
  }
  if (err instanceof ErasureItemNotInHousehold) {
    // The core's resolve (R3c-2), before or after its locks. Fixed text, no id.
    return new CorrectionRefusal(
      "item not found among this household's own (another household's, a shared-catalog item, or removed since the dry run); rolled back, nothing erased",
    );
  }
  if (err instanceof ErasureCountMismatch) {
    return new CorrectionRefusal(
      `aborted: ${err.table} expected ${err.expected} row(s), got ${err.actual} (rows changed ` +
        'during the erasure); rolled back, nothing erased; re-run the dry run',
    );
  }
  if (err instanceof ErasureForeignRow) {
    return new CorrectionRefusal(
      `aborted: a deleted ${err.table} row was not ${subject}'s; rolled back, nothing erased`,
    );
  }
  if (err instanceof ErasureTargetNotFound) {
    // The core throws it for a missing household row, at athlete grain too (correctness 3).
    return new CorrectionRefusal(
      `${grain === 'household' ? subject : 'the household'} is not here; nothing erased`,
    );
  }
  return redactedFailure(name, err);
}
