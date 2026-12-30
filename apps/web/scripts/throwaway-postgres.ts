import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { assertLocalDbUrl, freePort, startEmbeddedPostgres } from './embedded-pg';

/**
 * Boot a throwaway embedded Postgres, hand `run` an environment that points at it, and delete it
 * after, on Ctrl-C and on a closed terminal too. For a local command that needs a real Postgres and
 * makes its own databases on it (`db:concurrency:local`, `db:timing:local`).
 */
export async function withThrowawayPostgres(
  { label, context }: { label: string; context: string },
  run: (env: NodeJS.ProcessEnv) => Promise<void>,
): Promise<void> {
  const dataDir = await mkdtemp(join(tmpdir(), `mat-plan-${label}-pg-`));
  const pgPort = await freePort();
  console.log(`▸ starting a throwaway embedded Postgres on 127.0.0.1:${pgPort}…`);
  const { pg, url } = await startEmbeddedPostgres({
    databaseDir: dataDir,
    port: pgPort,
    password: 'throwaway-local',
    persistent: false,
  });
  assertLocalDbUrl(url, context);

  let tornDown = false;
  const teardown = async (): Promise<void> => {
    if (tornDown) return;
    tornDown = true;
    await pg.stop().catch(() => {
      // Already stopped: the directory is deleted either way.
    });
    await rm(dataDir, { recursive: true, force: true });
  };
  process.on('SIGINT', () => void teardown().then(() => process.exit(130)));
  process.on('SIGTERM', () => void teardown().then(() => process.exit(143)));
  process.on('SIGHUP', () => void teardown().then(() => process.exit(129)));

  // A runner reads `DATABASE_URL_UNPOOLED` first, so both are this cluster's, never an ambient one.
  try {
    await run({ ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url });
  } finally {
    await teardown();
  }
}
