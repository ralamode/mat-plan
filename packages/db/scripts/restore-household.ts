import { readFileSync } from 'node:fs';

import { sql } from 'drizzle-orm';

import { createDb, createDbPool } from '../src/client';
import { rowsOf } from '../src/writers/executor';
import { RestoreRefusal } from './restore/copy';
import {
  failureLine,
  headerLines,
  outcomeLine,
  RESTORE_ENV,
  restoreGateIssue,
  restoreHousehold,
  type RestoreSides,
} from './restore/run';

/**
 * Restore one household from the Neon branch held across its deletion
 * (`pnpm --filter @mat-plan/db db:restore-household [--apply]`; `OPS-3`,
 * `docs/plans/ops-3-restore-drill.md` §2; the procedure is runbooks.md → "Restore one household from
 * a Neon branch (OPS-3)").
 *
 * **A dry run by default**: the whole copy and the comparison against production, then `ROLLBACK`.
 * `--apply` commits. Every input is an environment variable passed inline from a hidden prompt, never
 * exported (`RESTORE_ENV`), and `DATABASE_URL_UNPOOLED` has no `DATABASE_URL` fallback.
 *
 * This file only reads the environment and the ledger file, opens the two connections and prints;
 * the checks and their order are `restore/run.ts`'s, which `db:verify` runs on PGlite.
 *
 * 🔴 **Nothing printed holds a value.** Both URLs hold a password and the copy binds a household's
 * rows, so every failure goes through `failureLine` (a refusal's fixed text, or a SQLSTATE and a
 * constraint name), the process-wide handlers print fixed text, and no stack is printed.
 */

const FIXED_CRASH = `✗ FAILED: an unexpected error; nothing is known to be restored. Re-run the dry run to see the current state.`;
process.on('uncaughtException', () => {
  console.error(FIXED_CRASH);
  process.exit(1);
});
process.on('unhandledRejection', () => {
  console.error(FIXED_CRASH);
  process.exit(1);
});

const args = process.argv.slice(2);
const unknown = args.filter((a) => a !== '--apply');
if (unknown.length > 0) {
  console.error('Usage: pnpm --filter @mat-plan/db db:restore-household [--apply]');
  process.exit(1);
}
const apply = args.includes('--apply');
const env = process.env;
const inputs = {
  householdPublicId: env[RESTORE_ENV.household] ?? '',
  sourceUrl: env[RESTORE_ENV.source],
  targetUrl: env[RESTORE_ENV.target],
  apply,
};

for (const line of headerLines(inputs)) console.log(line);
console.log('');

const ledgerPath = env[RESTORE_ENV.ledger];
let ledgerText: string;
try {
  if (!ledgerPath) throw new Error();
  ledgerText = readFileSync(ledgerPath, 'utf8');
} catch {
  // The path is the operator's and may name the household; fs's message would print it.
  console.error(
    `✗ REFUSED: ${RESTORE_ENV.ledger} is unset or its file cannot be read; nothing restored`,
  );
  process.exit(1);
}

// The gate's first pass, before a pool exists: no URL is handed to `pg` until both are parsed and
// gated (`restoreHousehold` runs it again, and once more on each side with `current_database()`).
const gate = restoreGateIssue(
  { source: inputs.sourceUrl, target: inputs.targetUrl },
  { source: null, target: null },
);
if (gate) {
  console.error(`✗ REFUSED: ${gate}; nothing restored`);
  process.exit(1);
}

const sourcePool = createDbPool(inputs.sourceUrl ?? '', {
  // The session default too, not only the transaction's: no statement on this pool can write.
  onConnect: (client) => client.query('SET default_transaction_read_only = on'),
});
const targetPool = createDbPool(inputs.targetUrl ?? '');
// An idle client's error is emitted on the pool; unhandled, Node prints it with its message. The run
// goes on, so this is not the crash text: the last line says what happened.
const DROPPED = '  a connection dropped; the outcome line decides';
sourcePool.on('error', () => console.error(DROPPED));
targetPool.on('error', () => console.error(DROPPED));
const source = createDb(sourcePool);
const target = createDb(targetPool);

const sides: RestoreSides = {
  readSource: (fn) =>
    source.transaction(
      async (tx) => {
        // The session default `onConnect` set, read back: the transaction's own mode is the extract's.
        const [r] = rowsOf<{ ro: string }>(
          await tx.execute(sql`SELECT current_setting('default_transaction_read_only') AS ro`),
        );
        if (r.ro !== 'on')
          throw new RestoreRefusal('the source session is not read-only by default');
        return fn(tx);
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    ),
  writeTarget: (fn) => target.transaction((tx) => fn(tx)),
};

try {
  const outcome = await restoreHousehold({ ...inputs, ledgerText }, sides, (line) =>
    console.log(line),
  );
  console.log('');
  console.log(outcomeLine(outcome, new Date().toISOString()));
} catch (err) {
  console.error('');
  console.error(failureLine(err));
  process.exitCode = 1;
} finally {
  await Promise.allSettled([sourcePool.end(), targetPool.end()]);
}
