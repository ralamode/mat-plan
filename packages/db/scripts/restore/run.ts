import { sql } from 'drizzle-orm';

import { type Reads, rowsOf } from '../../src/writers/executor';
import {
  erasureTargetIssue,
  isPreviewTarget,
  migrationIssue,
  PIN_REFUSAL,
  PINNED_ENV_FALLBACKS,
  pinnedHostIssue,
  PRODUCTION_PIN_PREFIX,
  productionPinLine,
} from '../corrections/erasure-gates';
import { CorrectionRefusal, redactedFailure } from '../corrections/redact';
import { appliedMigrations, checkoutMigrations } from '../corrections/registry';
import { copyHousehold, type CopyReport, extractHousehold, RestoreRefusal } from './copy';
import { clearRestore } from './ledger';
import { RESTORE_NAME } from './plan';

/**
 * `OPS-3` PR 4b: the runner's core (`docs/plans/ops-3-restore-drill.md` §2): the gate matrix, the
 * order of the checks, and what is printed. `scripts/restore-household.ts` reads the environment,
 * opens the two connections and hands them here; `db:verify` hands it one PGlite instead
 * (`scripts/verify/restore.ts`), so everything below runs in the proofs.
 *
 * The order (plan → Acceptance, item 2), each refusal leaving nothing written:
 *
 * 1. the gate matrix, on the URLs (`restoreGateIssue`), then again with `current_database()` read on
 *    each side as the first statement of its transaction;
 * 2. the source: its migration journal, then the extract (`copy.ts`: REPEATABLE READ, read-only);
 * 3. the ledger (`ledger.ts`'s `clearRestore`), on the extract's ids and the source's label;
 * 4. the target, in one transaction: its journal; the copy (H absent, one `households` row, not a
 *    seed, the clearance is this extract's, catalog keys, sequences, insert, compare); its journal
 *    read again;
 * 5. `COMMIT` with `--apply`, `ROLLBACK` without.
 *
 * ⚠️ **Deviation from the plan's order**: the ledger is checked before the target is opened, so
 * "H absent" (the plan's 2) comes after the ledger (its 4). `copyHousehold` takes the clearance as an
 * argument, so the ledger cannot come later; the drill's two refusals (no reversal, then "already
 * present") read the same either way.
 *
 * 🔴 **Nothing printed holds a value.** Lines name tables, counts, hosts and states; a failure is a
 * refusal (fixed text) or `redactedFailure`'s SQLSTATE and constraint. The hosts are printed because
 * the operator must see which databases are read and written (the erasure's step 3 does the same),
 * and only when one is a Neon endpoint host (`isEndpointHost`): a mispasted id or password in the
 * host slot is not printed. Never the user, the password or a parameter.
 */

/** The environment variables the runner reads (plan §2). Distinct from the erasure's and the claim's. */
export const RESTORE_ENV = {
  household: 'RESTORE_HOUSEHOLD_PUBLIC_ID',
  source: 'RESTORE_SOURCE_URL',
  target: 'DATABASE_URL_UNPOOLED',
  ledger: 'RESTORE_LEDGER',
} as const;

/** The suffix `erasureTargetIssue`'s messages carry, swapped for the restore's own. */
const ERASED_SUFFIX = /; nothing erased$/;

/**
 * The environment the runner refuses to start in: `pg`'s fallbacks the pin refuses, and `PGSSLMODE`
 * (security lens, #1008), so no setting outside the two URLs decides how either side connects.
 */
export const RESTORE_REFUSED_ENV: readonly string[] = [...PINNED_ENV_FALLBACKS, 'PGSSLMODE'];

/**
 * A Neon endpoint's direct host (`ep-<…>.<region…>.neon.tech`), or a rehearsal one under the reserved
 * `.invalid` (the pin's `REHEARSAL_DB_HOST` and the proofs' source). On a Neon host the TLS SNI names
 * the endpoint label, so the label the gate reads is the endpoint Neon routes to. Matched on the URL's
 * raw host, lower-cased: a `%` escape or a trailing dot does not match.
 */
const ENDPOINT_HOSTS = [/^ep-[a-z0-9-]+(\.[a-z0-9-]+)*\.neon\.tech$/, /^ep-[a-z0-9-]+\.invalid$/];

/** Whether `url`'s host is a Neon endpoint host (or a rehearsal one): `ENDPOINT_HOSTS`. */
export function isEndpointHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return ENDPOINT_HOSTS.some((re) => re.test(host));
  } catch {
    return false;
  }
}

/** A Neon host's endpoint label: its first DNS label, lower case (`ep-…`, or `ep-…-pooler`). */
export function endpointLabelOf(url: string): string | null {
  try {
    const label = decodeURIComponent(new URL(url).hostname).toLowerCase().split('.')[0];
    return label === '' ? null : label;
  } catch {
    return null;
  }
}

/**
 * The host to print, or fixed text: only a Neon endpoint host (`isEndpointHost`) is printed, so an id
 * or a password pasted into the host slot never is (Codex, #1008). Never the user, the password, the
 * port or a parameter.
 */
export function printableHost(url: string): string {
  return isEndpointHost(url)
    ? new URL(url).hostname.toLowerCase()
    : '(not a Neon endpoint host: not printed)';
}

/** The pin line for the header: `productionPinLine`, or fixed text when the URL does not parse. */
function headerPinLine(url: string): string {
  try {
    return productionPinLine(url);
  } catch {
    return `${PRODUCTION_PIN_PREFIX}no (unparseable)`;
  }
}

/**
 * Why the source URL's shape lets it read another endpoint than its host names, or `null` (security
 * lens and Codex, #1008). The pin's own shape rules (`pinnedHostIssue`: only `sslmode` and
 * `channel_binding`, each once and unescaped; `sslmode` `require` or `verify-full`; port 5432; a
 * password that names no endpoint; no whitespace or malformed `%`), with the host compare left out:
 * `pinnedHostIssue` reaches `PIN_REFUSAL` only after every shape rule has passed, so that answer
 * means "well-shaped, not production". Then a Neon endpoint host (`isEndpointHost`), whose SNI
 * names the label the ledger's `source:` and the endpoint compare read.
 */
function sourceUrlIssue(url: string): string | null {
  const shape = pinnedHostIssue(url);
  if (shape !== null && shape !== PIN_REFUSAL) return shape;
  return isEndpointHost(url)
    ? null
    : 'the source host is not a Neon endpoint host (ep-….neon.tech)';
}

/** An erasure gate's message as the restore's, on one side: the source's never says "target". */
const sided = (side: 'source' | 'target', issue: string) => {
  const own = issue.replace(ERASED_SUFFIX, '');
  return `${side}: ${
    side === 'source'
      ? own
          .replace(/the target URL/g, 'the source URL')
          .replace('--apply does not allow', 'the restore does not allow')
      : own
  }`;
};

/**
 * Why this pair of URLs must not be read and written, or `null` (plan §2, "The gate matrix"); the
 * same in both modes, because a dry run inserts too. `observed` is `current_database()` on each side,
 * or `null` before connecting. Fixed text only: no part of either URL is echoed. Reads `env` for
 * `pg`'s fallbacks.
 *
 * - target: production by the pin, the preview refused (`erasureTargetIssue`, `productionOnly`);
 * - source: a remote, named database, not the preview, shaped like the pin's URLs on a Neon
 *   endpoint host (`sourceUrlIssue`);
 * - both: no `-pooler` host; none of `RESTORE_REFUSED_ENV` set (the source's connection reads them
 *   too); different endpoints, by the first DNS label with `-pooler` stripped.
 */
export function restoreGateIssue(
  urls: { source: string | undefined; target: string | undefined },
  observed: { source: string | null; target: string | null },
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (urls.target === undefined || urls.target === '') {
    return `${RESTORE_ENV.target} is not set: the restore writes the direct string only`;
  }
  if (urls.source === undefined || urls.source === '') {
    return `${RESTORE_ENV.source} is not set`;
  }
  const fallback = RESTORE_REFUSED_ENV.find((name) => (env[name] ?? '') !== '');
  if (fallback) return `${fallback} is set in the environment: unset it and run again`;
  const target = erasureTargetIssue(urls.target, observed.target, {
    apply: true,
    productionOnly: true,
  });
  if (target) return sided('target', target);
  const source = erasureTargetIssue(urls.source, observed.source, {
    apply: false,
    productionOnly: false,
  });
  if (source) return sided('source', source);
  if (isPreviewTarget(urls.source)) return `source: the source is the preview database`;
  const shape = sourceUrlIssue(urls.source);
  if (shape) return sided('source', shape);
  const sourceLabel = endpointLabelOf(urls.source);
  const targetLabel = endpointLabelOf(urls.target);
  if (sourceLabel === null || targetLabel === null) {
    return `a host has no endpoint label`;
  }
  if (sourceLabel.endsWith('-pooler') || targetLabel.endsWith('-pooler')) {
    return `a URL names a pooled host (-pooler): use the direct string`;
  }
  if (sourceLabel === targetLabel) {
    return `the source and the target are the same endpoint`;
  }
  return null;
}

/** The two databases, each opened by the caller. Every statement runs inside one of these. */
export type RestoreSides = {
  /** `fn` in a REPEATABLE READ, read-only transaction on the source; always ended without writing. */
  readSource<T>(fn: (tx: Reads) => Promise<T>): Promise<T>;
  /**
   * `fn` in one transaction on the target: committed when `fn` returns, rolled back when it throws.
   * A dry run throws after the compare, so nothing but a returned `fn` can commit.
   */
  writeTarget<T>(fn: (tx: Reads) => Promise<T>): Promise<T>;
};

export type RestoreInputs = {
  readonly householdPublicId: string;
  readonly sourceUrl: string | undefined;
  readonly targetUrl: string | undefined;
  readonly ledgerText: string;
  readonly apply: boolean;
};

/** What `restoreHousehold` returns: the per-table report, for the caller's last line. */
export type RestoreOutcome = { readonly report: CopyReport; readonly committed: boolean };

async function currentDatabase(tx: Reads): Promise<string> {
  return rowsOf<{ name: string }>(await tx.execute(sql`SELECT current_database() AS name`))[0].name;
}

async function journalIssue(tx: Reads, side: 'source' | 'target'): Promise<string | null> {
  const issue = migrationIssue(await appliedMigrations(tx), checkoutMigrations());
  return issue && `${side}: ${issue}`;
}

/**
 * The lines printed before anything connects: the mode, which inputs are set (by name), and each
 * side's host with the pin line. Exported for the proof that holds them value-free.
 */
export function headerLines(
  inputs: Omit<RestoreInputs, 'ledgerText'>,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const set = Object.values(RESTORE_ENV).filter((name) => (env[name] ?? '') !== '');
  return [
    RESTORE_NAME,
    `  mode: ${inputs.apply ? 'APPLY: this writes production' : 'dry run: the copy runs, then ROLLBACK'}`,
    `  inputs set: ${set.join(', ') || '(none)'}`,
    `  source: ${inputs.sourceUrl ? printableHost(inputs.sourceUrl) : '(unset)'} (read-only)`,
    `  target: ${inputs.targetUrl ? printableHost(inputs.targetUrl) : '(unset)'}`,
    `  ${inputs.targetUrl ? headerPinLine(inputs.targetUrl) : `${PRODUCTION_PIN_PREFIX}no (unset)`}`,
  ];
}

/**
 * Restore one household (module docblock). Throws a `CorrectionRefusal` (a `RestoreRefusal` or the
 * ledger's `LedgerRefusal`) for a refusal, or `redactedFailure`'s error for anything else; prints
 * through `log` only lines that hold no value.
 */
export async function restoreHousehold(
  inputs: RestoreInputs,
  sides: RestoreSides,
  log: (line: string) => void,
): Promise<RestoreOutcome> {
  try {
    return await run(inputs, sides, log);
  } catch (err) {
    throw redactedFailure(RESTORE_NAME, err);
  }
}

class DryRun extends Error {}

async function run(
  inputs: RestoreInputs,
  sides: RestoreSides,
  log: (line: string) => void,
): Promise<RestoreOutcome> {
  const urls = { source: inputs.sourceUrl, target: inputs.targetUrl };
  const before = restoreGateIssue(urls, { source: null, target: null });
  if (before) throw new RestoreRefusal(before);
  // The gate has parsed both URLs and found an endpoint label on each.
  const sourceLabel = endpointLabelOf(inputs.sourceUrl!)!;

  const extract = await sides.readSource(async (tx) => {
    const observed = await currentDatabase(tx);
    const gate = restoreGateIssue(urls, { source: observed, target: null });
    if (gate) throw new RestoreRefusal(gate);
    const journal = await journalIssue(tx, 'source');
    if (journal) throw new RestoreRefusal(journal);
    return extractHousehold(tx, inputs.householdPublicId, sourceLabel);
  });
  log(
    `  extract: ${extract.tables.reduce((n, t) => n + t.rows, 0)} rows in ${extract.tables.length} tables`,
  );
  for (const m of extract.members) {
    log(
      `  not restored: ${m.n} ${m.hidden ? 'hidden' : 'live'} ${m.role} membership(s) (bound later)`,
    );
  }

  const clearance = clearRestore(inputs.ledgerText, {
    household: inputs.householdPublicId,
    extract: extract.ids,
    source: sourceLabel,
  });
  log(
    `  ledger: entry ${clearance.entry} is reversing; ${clearance.mentions.length} other mention(s) of the household's ids`,
  );

  let report: CopyReport | undefined;
  try {
    await sides.writeTarget(async (tx) => {
      const observed = await currentDatabase(tx);
      const gate = restoreGateIssue(urls, { source: null, target: observed });
      if (gate) throw new RestoreRefusal(gate);
      const journal = await journalIssue(tx, 'target');
      if (journal) throw new RestoreRefusal(journal);
      report = await copyHousehold(tx, extract, clearance);
      // The schema could change under the copy (migrate.yml runs on every push to main). This sees
      // committed migrations only: one still running is the runbook's merge freeze's to stop.
      const after = await journalIssue(tx, 'target');
      if (after) throw new RestoreRefusal(`after the copy, ${after}`);
      if (!inputs.apply) throw new DryRun();
    });
  } catch (err) {
    if (!(err instanceof DryRun)) throw err;
  }
  for (const t of report!.tables) log(`  ${t.table}: ${t.rows} ${t.match ? 'match' : 'MISMATCH'}`);
  return { report: report!, committed: inputs.apply };
}

/** The last line: what happened, and what the operator does next (runbooks.md, OPS-3 section). */
export function outcomeLine(outcome: RestoreOutcome, committedAt: string): string {
  return outcome.committed
    ? `✓ restored: committed at ${committedAt}. Next: re-run the dry run; it must refuse "already holds the household". Only then mark the line reversed, with this time.`
    : `dry run: every table matches; rolled back, nothing restored. Re-run with --apply to write.`;
}

/** What a failure prints: a refusal's own message, or the redacted failure's. Never a stack. */
export function failureLine(err: unknown): string {
  const e = redactedFailure(RESTORE_NAME, err);
  return e instanceof CorrectionRefusal ? `✗ REFUSED: ${e.message}` : `✗ FAILED: ${e.message}`;
}
