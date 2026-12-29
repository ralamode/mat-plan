import { assertLocalDbUrl } from '@mat-plan/shared';

import { withOwnDatabase } from '../own-database';

import { RACE_CASES } from './cases';
import { CASE_TIMEOUT_MS, openSession, type RaceCase, type Session } from './harness';

/**
 * `pnpm --filter @mat-plan/db db:concurrency` — **the race cases, on a real Postgres** (Beta 1 G1
 * chunk 2w, 2w0; [plan](../../../../docs/plans/beta1-g1-chunk-2w-writers.md) § 2w0).
 *
 * 1. Reads `DATABASE_URL_UNPOOLED` (or `DATABASE_URL`) and refuses it unless it is on this machine
 *    (`assertLocalDbUrl`), BEFORE it connects: a shell that still holds production's URL gets a
 *    refusal, never a test row.
 * 2. Creates a database of its own on that server (`mat_plan_race_<16 hex>`), so a run never shares
 *    rows with the e2e smoke's `mat_plan_test` or with another run, then migrates it and seeds it with
 *    the fixtures, as the smoke's database is.
 * 3. Runs each case in `cases.ts` with fresh sessions, stopping at the first failure (as `db:verify`
 *    does, so a mutation's `.expect` names the first assertion to fail), and drops its database.
 *
 * `--only <text>` runs the cases whose name contains the text.
 *
 * Where it runs: CI's e2e job, against its Postgres service, outside the smoke's skip; locally,
 * `pnpm --filter web db:concurrency:local`, which boots a throwaway embedded Postgres. A run killed
 * mid-way leaves its database behind on that throwaway server; the prefix names it.
 */

const CONTEXT = 'db:concurrency';

function selectedCases(): readonly RaceCase[] {
  const at = process.argv.indexOf('--only');
  if (at === -1) return RACE_CASES;
  const text = process.argv[at + 1];
  if (!text) throw new Error(`${CONTEXT}: --only needs the text of a case's name`);
  const cases = RACE_CASES.filter((c) => c.name.includes(text));
  if (cases.length === 0) throw new Error(`${CONTEXT}: no case matches --only ${text}`);
  return cases;
}

/** Run one case with its own sessions, all closed afterwards, within `CASE_TIMEOUT_MS`. */
async function runCase(url: string, race: RaceCase): Promise<void> {
  const sessions: Session[] = [];
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      race.run({
        open: async (name) => {
          const session = await openSession(url, name);
          sessions.push(session);
          return session;
        },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${race.name}: did not finish in ${CASE_TIMEOUT_MS} ms`)),
          CASE_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
    // Closing a session ends its open transaction, so no case's lock outlives it.
    await Promise.all(sessions.map((s) => s.client.end().catch(() => {})));
  }
}

async function main(): Promise<number> {
  const adminUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!adminUrl) {
    console.error(`${CONTEXT}: set DATABASE_URL (a local Postgres) to run the race cases`);
    return 1;
  }
  assertLocalDbUrl(adminUrl, CONTEXT);
  const cases = selectedCases();

  let failed = 0;
  await withOwnDatabase(
    { kind: 'race', adminUrl, context: CONTEXT, fixtures: true },
    async (url) => {
      for (const race of cases) {
        try {
          await runCase(url, race);
          console.log(`✓ ${race.name}`);
        } catch (error) {
          console.error(`✗ ${race.name}`);
          console.error(error);
          failed += 1;
          break; // the first failure is the one a mutation's .expect names
        }
      }
    },
  );
  if (failed > 0) return 1;
  console.log(`\n✓ ${CONTEXT}: ${cases.length} race case(s) green`);
  return 0;
}

process.exitCode = await main();
