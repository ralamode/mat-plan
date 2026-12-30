import { setTimeout as sleep } from 'node:timers/promises';

import type { ClientBase } from 'pg';

/** Counting, slowing and timing a read's statements ([plan](../../../../docs/plans/v1-16-timing-run.md) D7 to D9). */

export type SentStatement = { text: string; values: unknown[] };
type Interval = { start: number; end: number };
type Query = (...args: unknown[]) => unknown;

/**
 * The most statements that ran one after another: the longest chain where each started after the one
 * before it ended. Taking whichever ends first, again and again, finds it.
 */
export function roundTripsOf(statements: readonly Interval[]): number {
  let trips = 0;
  let free = -Infinity;
  for (const { start, end } of [...statements].sort((a, b) => a.end - b.end)) {
    if (start < free) continue;
    trips += 1;
    free = end;
  }
  return trips;
}

/**
 * Counts every statement a pool sends, and can wait before each. Pass `attach` as `createDbPool`'s
 * `onConnect`: it wraps the CONNECTION, so a transaction's `begin`, body and `commit` are seen too.
 */
export function createMeter() {
  let sent: (SentStatement & Interval)[] = [];
  // Starts and ends in the order they happened. A clock could give two of them the same time.
  let tick = 0;
  const meter = {
    /** Waited before each statement, while its connection is held. */
    delayMs: 0,
    async attach(client: Pick<ClientBase, 'query'>): Promise<void> {
      const send = client.query.bind(client) as Query;
      let last: Promise<unknown> = Promise.resolve();
      const query: Query = (...args) => {
        // pg-pool's own `query` passes a callback; everything else awaits a promise.
        const callback =
          typeof args.at(-1) === 'function'
            ? (args.pop() as (error: unknown, result?: unknown) => void)
            : null;
        const result = last.then(async () => {
          const [first, second] = args as [string | { text: string; values?: unknown[] }, unknown];
          const statement = {
            text: typeof first === 'string' ? first : first.text,
            values: (typeof first === 'string' ? second : (first.values ?? second)) as unknown[],
            start: (tick += 1),
            end: Infinity,
          };
          sent.push(statement);
          try {
            if (meter.delayMs > 0) await sleep(meter.delayMs);
            return await send(...args);
          } finally {
            statement.end = tick += 1;
          }
        });
        last = result.catch(() => {}); // the caller gets the failure; the next statement still runs
        if (!callback) return result;
        result.then(
          (value) => callback(null, value),
          (error: unknown) => callback(error),
        );
        return undefined;
      };
      client.query = query as typeof client.query;
    },
    /** What was sent since the last call. */
    take() {
      const taken = sent;
      sent = [];
      return { sent: taken, statements: taken.length, roundTrips: roundTripsOf(taken) };
    },
  };
  return meter;
}
export type Meter = ReturnType<typeof createMeter>;

/** The value at a percentile, by nearest rank: the 95th of 100 sorted values is the 95th percentile. */
export function percentile(times: readonly number[], p: number): number {
  if (times.length === 0) throw new Error('no times to take a percentile of');
  const sorted = [...times].sort((a, b) => a - b);
  return sorted[Math.max(1, Math.ceil((p / 100) * sorted.length)) - 1]!;
}

/**
 * The share of a read's time that other groups' rows cost it, from its median without them and with
 * them. Both with no added delay: a timer overshoots, so a delay cannot be taken back out.
 */
export function othersShare(alone: number, withOthers: number): number {
  return (withOthers - alone) / withOthers;
}

export const WARM_UP_RUNS = 5;
export const TIMED_RUNS = 100;

/** Time `run`, one at a time, after a few thrown away. A run that throws is counted, never timed. */
export async function timeRuns(
  meter: Meter,
  run: () => Promise<number>,
  { warmUp = WARM_UP_RUNS, runs = TIMED_RUNS }: { warmUp?: number; runs?: number } = {},
) {
  const times: number[] = [];
  const failures: unknown[] = [];
  let statements = 0;
  let roundTrips = 0;
  let rows = 0;
  for (let i = 0; i < warmUp + runs; i += 1) {
    meter.take();
    const start = performance.now();
    try {
      rows = await run();
    } catch (error) {
      failures.push(error);
      continue;
    }
    const time = performance.now() - start;
    if (i < warmUp) continue;
    times.push(time);
    const counts = meter.take();
    statements = Math.max(statements, counts.statements);
    roundTrips = Math.max(roundTrips, counts.roundTrips);
  }
  return { times, failures, statements, roundTrips, rows };
}
