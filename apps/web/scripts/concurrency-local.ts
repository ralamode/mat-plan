import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { assertLocalDbUrl, freePort, runScript, startEmbeddedPostgres } from './embedded-pg';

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

const EPHEMERAL_DB_PASSWORD = 'concurrency-local';

async function main(): Promise<void> {
  // One heavy local run machine-wide (DX-18 D3); `db:mutations` inside reads the slot as held.
  if (runUnderSlot('db:concurrency:local')) return;
  const args = process.argv.slice(2);
  const mutations = args.includes('--mutations');
  const rest = args.filter((a) => a !== '--mutations');

  const dataDir = await mkdtemp(join(tmpdir(), 'mat-plan-race-pg-'));
  const pgPort = await freePort();
  console.log(`▸ starting a throwaway embedded Postgres on 127.0.0.1:${pgPort}…`);
  const { pg, url } = await startEmbeddedPostgres({
    databaseDir: dataDir,
    port: pgPort,
    password: EPHEMERAL_DB_PASSWORD,
    persistent: false,
  });
  assertLocalDbUrl(url, 'db:concurrency:local');

  let tornDown = false;
  const teardown = async (): Promise<void> => {
    if (tornDown) return;
    tornDown = true;
    await pg.stop().catch(() => {});
    await rm(dataDir, { recursive: true, force: true });
  };
  process.on('SIGINT', () => void teardown().then(() => process.exit(130)));
  process.on('SIGTERM', () => void teardown().then(() => process.exit(143)));
  process.on('SIGHUP', () => void teardown().then(() => process.exit(129)));

  // The runner reads `DATABASE_URL_UNPOOLED` first, so both are this cluster's, never an ambient one.
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url };
  try {
    await runScript(
      'pnpm',
      mutations
        ? ['--filter', '@mat-plan/db', 'db:mutations', '--runner', 'concurrency', ...rest]
        : ['--filter', '@mat-plan/db', 'db:concurrency', ...rest],
      env,
    );
  } finally {
    await teardown();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
