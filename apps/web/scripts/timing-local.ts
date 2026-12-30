import { runScript } from './embedded-pg';
import { withThrowawayPostgres } from './throwaway-postgres';

import { runUnderSlot } from '../../../.github/scripts/heavy-slot.mjs';

/**
 * Time the reads over a long training history, LOCALLY, on a throwaway Postgres
 * (`pnpm --filter web db:timing:local`; [plan](../../../docs/plans/v1-16-timing-run.md)). Never in CI:
 * a shared runner's timing says nothing.
 *
 * Usage:
 *   pnpm --filter web db:timing:local                         # every read
 *   pnpm --filter web db:timing:local --only previous-rows    # the reads whose name has the text
 *   pnpm --filter web db:timing:local --explain               # and print each statement's plan
 */
async function main(): Promise<void> {
  // One heavy local run machine-wide (DX-18 D3), which also keeps another run out of the timing.
  if (runUnderSlot('db:timing:local')) return;
  await withThrowawayPostgres({ label: 'timing', context: 'db:timing:local' }, (env) =>
    runScript('pnpm', ['--filter', '@mat-plan/db', 'db:timing', ...process.argv.slice(2)], env),
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
