import { resolve } from 'node:path';

import { runScript } from './embedded-pg';
import { withThrowawayPostgres } from './throwaway-postgres';

import { runUnderSlot } from '../../../.github/scripts/heavy-slot.mjs';

/**
 * Run the race cases LOCALLY on a throwaway Postgres (`pnpm --filter web db:concurrency:local`; Beta 1
 * G1 chunk 2w, 2w0). The cases need two real connections, which PGlite cannot give, and CI runs them
 * in the e2e job against its Postgres service; this is the same run on an embedded cluster, deleted on
 * exit. The runner makes, migrates, seeds and drops a database of its own on it.
 *
 * Usage:
 *   pnpm --filter web db:concurrency:local                       # every race case
 *   pnpm --filter web db:concurrency:local --only harness        # the cases whose name has the text
 *   pnpm --filter web db:concurrency:local --mutations           # the race patches (`.runner`)
 *   pnpm --filter web db:concurrency:local --mutations --only 930  # one race patch
 *   pnpm --filter web db:concurrency:local --last-deploy <worktree>  # that older code on this checkout's
 *                                     migrations (docs/runbooks.md, "Before a migration merges")
 *
 * tsx/CJS caveat (docs/lessons.md): `apps/web` has no `"type":"module"`, so the body is wrapped in
 * `async function main()` rather than using top-level await.
 */

async function main(): Promise<void> {
  // One heavy local run machine-wide (DX-18 D3); `db:mutations` inside reads the slot as held.
  if (runUnderSlot('db:concurrency:local')) return;
  const args = process.argv.slice(2);
  if (args.includes('--last-deploy')) {
    // Anywhere but first and alone, it would run this checkout's own race cases and be green.
    if (args[0] !== '--last-deploy' || args.length !== 2) {
      throw new Error(
        'usage: --last-deploy <absolute path of the older checkout>, and nothing else',
      );
    }
    const script = resolve(__dirname, '../../../.github/scripts/last-deploy-run.sh');
    await withThrowawayPostgres({ label: 'race', context: '--last-deploy' }, (env) =>
      runScript('bash', [script, 'run', args[1]!, '--local'], env),
    );
    return;
  }
  const mutations = args.includes('--mutations');
  const rest = args.filter((a) => a !== '--mutations');

  await withThrowawayPostgres({ label: 'race', context: 'db:concurrency:local' }, (env) =>
    runScript(
      'pnpm',
      mutations
        ? ['--filter', '@mat-plan/db', 'db:mutations', '--runner', 'concurrency', ...rest]
        : ['--filter', '@mat-plan/db', 'db:concurrency', ...rest],
      env,
    ),
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
