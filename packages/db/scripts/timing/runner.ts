import os from 'node:os';

import { assertLocalDbUrl } from '@mat-plan/shared';
import { sql } from 'drizzle-orm';

import { createDb, createDbPool } from '../../src/client';
import { withOwnDatabase } from '../own-database';

import { HISTORY_UNTIL } from './history';
import { loadHistory } from './load';
import {
  createMeter,
  othersShare,
  percentile,
  type SentStatement,
  TIMED_RUNS,
  timeRuns,
} from './measure';
import { TIMED_READS } from './reads';

/**
 * `pnpm --filter @mat-plan/db db:timing`: **how long each read takes over five years of invented
 * training** ([plan](../../../../docs/plans/v1-16-timing-run.md)). By hand, on a Postgres on this
 * machine: `pnpm --filter web db:timing:local` boots one.
 *
 * Each read runs on two databases of its own, one with nine other groups on the same movements and one
 * without. The number to record is the worst case's 95th percentile with the other groups and 5 ms
 * before every statement. What the other groups cost comes from runs with no delay on both. A number
 * over its budget is printed, not failed: a laptop's timing is context (the ledger's rule 4).
 *
 * `--only <text>`: the reads whose name has the text. `--explain`: each statement's plan, after the timing.
 */

const CONTEXT = 'db:timing';
/** What the ledger's lab adds before each statement, standing in for the network. */
const STATEMENT_DELAY_MS = 5;
const SEED = 1;
const GROUPS = 10;

const ms = (n: number) => `${n.toFixed(1)} ms`;

function selectedReads() {
  const at = process.argv.indexOf('--only');
  if (at === -1) return TIMED_READS;
  const text = process.argv[at + 1];
  if (!text) throw new Error(`${CONTEXT}: --only needs the text of a read's name`);
  const reads = TIMED_READS.filter((r) => r.name.includes(text));
  if (reads.length === 0) throw new Error(`${CONTEXT}: no read matches --only ${text}`);
  return reads;
}

type Timing = Awaited<ReturnType<typeof timeRuns>>;
type CaseResult = { read: string; case: string; plain: Timing; delayed: Timing | null };

/** Every read and case on one new database holding `groups` groups. */
async function timeOn(
  adminUrl: string,
  { groups, delayed, explain }: { groups: number; delayed: boolean; explain: boolean },
): Promise<CaseResult[]> {
  return withOwnDatabase(
    { kind: 'timing', adminUrl, context: CONTEXT, fixtures: false },
    async (url) => {
      const { cases, until, ...athlete } = await loadHistory(url, {
        seed: SEED,
        until: HISTORY_UNTIL,
        groups,
        holdStill: true,
      });
      const meter = createMeter();
      const pool = createDbPool(url, { onConnect: (client) => meter.attach(client) });
      const db = createDb(pool);
      const results: CaseResult[] = [];
      const plans: { title: string; statements: SentStatement[] }[] = [];
      try {
        const version = await db.execute<{ server_version: string }>(sql`show server_version`);
        console.log(`▸ ${groups} group(s), Postgres ${version.rows[0]?.server_version}`);
        for (const read of selectedReads()) {
          for (const movement of cases) {
            const run = await read.prepare({ db, ...athlete, day: until, movement });
            const plain = await timeRuns(meter, run);
            meter.delayMs = STATEMENT_DELAY_MS;
            const slowed = delayed ? await timeRuns(meter, run) : null;
            meter.delayMs = 0;
            results.push({ read: read.name, case: movement.name, plain, delayed: slowed });
            if (explain) {
              meter.take();
              await run();
              plans.push({
                title: `${read.name}, ${movement.name}`,
                statements: meter.take().sent,
              });
            }
          }
        }
        for (const { title, statements } of plans) {
          for (const { text, values } of statements) {
            if (!/^\s*(select|with)\b/i.test(text)) continue;
            const plan = await pool.query<{ 'QUERY PLAN': string }>(
              `EXPLAIN (ANALYZE, BUFFERS) ${text}`,
              values,
            );
            console.log(`\n▸ ${title}, ${groups} group(s)\n${text}`);
            console.log(plan.rows.map((r) => `  ${r['QUERY PLAN']}`).join('\n'));
          }
        }
      } finally {
        await pool.end();
      }
      return results;
    },
  );
}

function report(withOthers: CaseResult[], alone: CaseResult[]): number {
  let failed = 0;
  console.log(
    `\n${os.cpus()[0]?.model}, ${os.platform()} ${os.release()}, Node ${process.version}; ` +
      `${TIMED_RUNS} warm runs a case, ${STATEMENT_DELAY_MS} ms before each statement`,
  );
  for (const read of selectedReads()) {
    const p95s: number[] = [];
    console.log(`\n${read.name}`);
    for (const [i, result] of withOthers.entries()) {
      if (result.read !== read.name) continue;
      const slowed = result.delayed!;
      const runs = [slowed, result.plain, alone[i]!.plain];
      const failures = runs.flatMap((r) => r.failures);
      failed += failures.length;
      if (failures.length > 0) {
        console.error(`  ✗ ${result.case}: ${failures.length} run(s) failed; the first:`);
        console.error(failures[0]);
      }
      if (runs.some((r) => r.times.length === 0)) continue;
      const at = (p: number) => ms(percentile(slowed.times, p));
      p95s.push(percentile(slowed.times, 95));
      const [ten, one] = [result.plain, alone[i]!.plain].map((r) => percentile(r.times, 50));
      console.log(
        `  ${result.case}: lowest ${at(0)}, median ${at(50)}, p75 ${at(75)}, p95 ${at(95)}, highest ${at(100)}; ` +
          `${slowed.statements} statement(s) in ${slowed.roundTrips} round trip(s), ${slowed.rows} row(s) found`,
      );
      console.log(
        `    with no delay: median ${ms(ten!)} with the other groups, ${ms(one!)} without; ` +
          `their share ${Math.round(othersShare(one!, ten!) * 100)}%`,
      );
    }
    if (p95s.length === 0) continue;
    const worst = Math.max(...p95s);
    console.log(
      `  → ${ms(worst)} at p95 in the worst case; the budget is ${read.budgetMs} ms` +
        `${worst > read.budgetMs ? ' (OVER)' : ''}`,
    );
  }
  return failed;
}

async function main(): Promise<number> {
  const adminUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!adminUrl) {
    console.error(`${CONTEXT}: set DATABASE_URL (a local Postgres), or run db:timing:local`);
    return 1;
  }
  assertLocalDbUrl(adminUrl, CONTEXT);
  selectedReads(); // a mistyped --only fails before the minutes of loading
  const explain = process.argv.includes('--explain');
  const withOthers = await timeOn(adminUrl, { groups: GROUPS, delayed: true, explain });
  const alone = await timeOn(adminUrl, { groups: 1, delayed: false, explain });
  return report(withOthers, alone) > 0 ? 1 : 0;
}

process.exitCode = await main();
