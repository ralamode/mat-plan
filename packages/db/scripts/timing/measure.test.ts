import { describe, expect, it, vi } from 'vitest';

import { createMeter, othersShare, percentile, roundTripsOf, timeRuns } from './measure';

const DELAY_MS = 5;

/** A connection that answers each statement with its text, after a turn of the event loop. */
function connection() {
  const query = vi.fn(async (text: string) => {
    await new Promise((resolve) => setImmediate(resolve));
    if (text === 'broken') throw new Error('broken');
    return text;
  });
  return { query };
}
type Client = { query: (...args: unknown[]) => Promise<unknown> };

async function attached(delayMs = 0) {
  const meter = createMeter();
  const [a, b] = [connection(), connection()];
  const sent = [a.query, b.query];
  await meter.attach(a as never);
  await meter.attach(b as never);
  meter.delayMs = delayMs;
  return { meter, sent, a: a as unknown as Client, b: b as unknown as Client };
}

describe('the meter', () => {
  it('counts a plain statement once, waits before it, and keeps what was sent', async () => {
    const { meter, sent, a } = await attached(DELAY_MS);
    const start = performance.now();
    const answer = a.query('select $1', [7]);
    await new Promise((resolve) => setImmediate(resolve));
    expect(sent[0]).not.toHaveBeenCalled(); // still waiting
    expect(await answer).toBe('select $1');
    // A timer may fire a hair early against this clock.
    expect(performance.now() - start).toBeGreaterThan(DELAY_MS - 1);
    expect(meter.take()).toMatchObject({
      statements: 1,
      roundTrips: 1,
      sent: [{ text: 'select $1', values: [7] }],
    });
    expect(meter.take().statements).toBe(0);
  });

  it('counts a transaction’s begin, body and commit', async () => {
    const { meter, a } = await attached();
    for (const text of ['begin', 'select 1', 'commit']) await a.query(text);
    expect(meter.take()).toMatchObject({ statements: 3, roundTrips: 3 });
  });

  it('counts two statements at once as one trip on two connections, and two on one', async () => {
    const { meter, a, b } = await attached();
    await Promise.all([a.query('x'), b.query('y')]);
    expect(meter.take()).toMatchObject({ statements: 2, roundTrips: 1 });
    await Promise.all([a.query('x'), a.query('y')]);
    expect(meter.take()).toMatchObject({ statements: 2, roundTrips: 2 });
  });

  it('answers a callback, as pg-pool’s own query asks', async () => {
    const { meter, a } = await attached();
    const answer = await new Promise((resolve) => {
      void a.query('x', undefined, (error: unknown, result: unknown) => resolve([error, result]));
    });
    expect(answer).toEqual([null, 'x']);
    const failure = await new Promise((resolve) => {
      void a.query('broken', undefined, (error: unknown) => resolve(error));
    });
    expect(failure).toEqual(new Error('broken'));
    expect(meter.take().statements).toBe(2);
  });

  it('passes a failure on, and still sends the next statement', async () => {
    const { a } = await attached();
    await expect(a.query('broken')).rejects.toThrow('broken');
    expect(await a.query('x')).toBe('x');
  });
});

describe('roundTripsOf', () => {
  it('counts the longest chain, not the groups that overlap', () => {
    // A overlaps B, B overlaps C, and C starts after A ends: two waits.
    expect(
      roundTripsOf([
        { start: 1, end: 3 },
        { start: 2, end: 5 },
        { start: 4, end: 6 },
      ]),
    ).toBe(2);
    expect(roundTripsOf([])).toBe(0);
  });
});

describe('percentile', () => {
  it('takes the nearest rank', () => {
    const times = Array.from({ length: 100 }, (_, i) => 100 - i); // 100 down to 1
    expect([0, 50, 75, 95, 100].map((p) => percentile(times, p))).toEqual([1, 50, 75, 95, 100]);
    expect(percentile([3, 1, 2], 50)).toBe(2);
  });
});

describe('othersShare', () => {
  it('is what the other groups add, over the time with them', () => {
    expect(othersShare(1, 3)).toBeCloseTo(2 / 3);
    expect(othersShare(4, 4)).toBe(0);
    expect(othersShare(5, 4)).toBeLessThan(0); // printed as it is
  });
});

describe('timeRuns', () => {
  it('leaves out the warm-up, and counts a run that throws without timing it', async () => {
    const { meter, a } = await attached();
    let run = 0;
    const result = await timeRuns(
      meter,
      async () => {
        run += 1;
        await a.query('x');
        if (run === 4) throw new Error('lost');
        return run;
      },
      { warmUp: 2, runs: 5 },
    );
    expect(run).toBe(7);
    expect(result.times).toHaveLength(4);
    expect(result.failures).toEqual([new Error('lost')]);
    expect(result).toMatchObject({ statements: 1, roundTrips: 1, rows: 7 });
  });
});
