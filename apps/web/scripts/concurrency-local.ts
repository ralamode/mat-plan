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
 *
 * tsx/CJS caveat (docs/lessons.md): `apps/web` has no `"type":"module"`, so the body is wrapped in
 * `async function main()` rather than using top-level await.
 */

async function main(): Promise<void> {
  // One heavy local run machine-wide (DX-18 D3); `db:mutations` inside reads the slot as held.
  if (runUnderSlot('db:concurrency:local')) return;
  const args = process.argv.slice(2);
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
