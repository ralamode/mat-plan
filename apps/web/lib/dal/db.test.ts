import { createServer, type Server, type Socket } from 'node:net';

import { sql } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from 'vitest';

/**
 * db.ts's real pool, through the installed pg, pg-pool, drizzle and @vercel/functions, against a
 * minimal Postgres server that can drop a connection. Without db.ts's listeners the drop is an
 * uncaught exception. `uncaught` watches for it so the test fails too; vitest's own handler stays on.
 */
const message = (type: string, payload: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeInt32BE(payload.length + 4);
  return Buffer.concat([Buffer.from(type), length, payload]);
};
const READY = message('Z', Buffer.from('I'));
const AUTH_OK = message('R', Buffer.from([0, 0, 0, 0]));
/** What Postgres sends when an operator or a restart ends a connection, before it closes it. */
const FATAL = message('E', Buffer.from('SFATAL\0VFATAL\0C57P01\0Mterminating connection\0\0'));
const DONE = message('C', Buffer.from('SELECT 0\0'));

const env = vi.hoisted(() => ({ DATABASE_URL: '' }));
vi.mock('@/lib/env', () => ({ env }));

let server: Server;
let sockets: Socket[] = [];
/** Drop the connection instead of answering the next statement that contains this. */
let dropAt: string | null = null;
let dropWith: 'reset' | 'fatal' = 'reset';
let db: (typeof import('./db'))['db'];

const uncaught: unknown[] = [];
const recordUncaught = (error: unknown) => uncaught.push(error);

beforeAll(async () => {
  server = createServer((socket) => {
    let started = false;
    sockets.push(socket);
    socket.on('error', () => undefined);
    socket.on('close', () => (sockets = sockets.filter((open) => open !== socket)));
    socket.on('data', (chunk) => {
      if (!started) {
        started = true;
        socket.write(Buffer.concat([AUTH_OK, READY]));
      } else if (dropAt !== null && chunk.includes(dropAt)) {
        dropAt = null;
        if (dropWith === 'fatal') socket.end(FATAL);
        else socket.resetAndDestroy();
      } else if (chunk.toString('latin1', 0, 1) === 'Q') {
        socket.write(Buffer.concat([DONE, READY]));
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('no port');
  env.DATABASE_URL = `postgres://someone:hunter2@127.0.0.1:${address.port}/app`;
  ({ db } = await import('./db'));
  process.on('uncaughtExceptionMonitor', recordUncaught);
});

afterAll(async () => {
  process.removeListener('uncaughtExceptionMonitor', recordUncaught);
  await db.$client.end();
  await new Promise((resolve) => server.close(resolve));
});

let warn: MockInstance<typeof console.warn>;
beforeEach(() => {
  uncaught.length = 0;
  dropAt = null;
  dropWith = 'reset';
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

// Exactly these and nothing else: the error carries the client, and with it the connection details.
const IDLE = [['[dal/db] an idle database connection dropped']];
const IN_USE = [['[dal/db] a database connection in use dropped']];

/** The pool let go of every client: the drop was heard, and no place in the pool is lost. */
const dropSeen = () => vi.waitFor(() => expect(db.$client.totalCount).toBe(0));

/**
 * Rejects, and not because the client was released twice: pg-pool throws "Release called on client
 * which has already been released" then, and a test that took any rejection would pass on it.
 */
const rejectsWithTheDrop = (work: Promise<unknown>) =>
  expect(work).rejects.not.toThrow(/already been released/);

describe('a database connection that drops', () => {
  it('while idle: logs one fixed line and the next query opens a new connection', async () => {
    await db.execute(sql`select 1`);
    expect(db.$client.idleCount).toBe(1);

    for (const socket of sockets) socket.resetAndDestroy();
    await dropSeen();

    expect(uncaught).toEqual([]);
    expect(warn.mock.calls).toEqual(IDLE);
    await expect(db.execute(sql`select 2`)).resolves.toBeDefined();
  });

  // drizzle awaits BEGIN before the `try` that releases, so only db.ts gives this one back.
  it.each(['reset', 'fatal'] as const)(
    'at BEGIN (%s): rejects, and the place in the pool is not lost',
    async (how) => {
      dropAt = 'begin';
      dropWith = how;
      const body = vi.fn();
      await rejectsWithTheDrop(db.transaction(body));
      await dropSeen();

      expect(body).not.toHaveBeenCalled();
      expect(uncaught).toEqual([]);
      expect(warn.mock.calls).toEqual(IN_USE);
      await expect(db.execute(sql`select 8`)).resolves.toBeDefined();
    },
  );

  it('under a statement in a transaction: rejects it, and the pool carries on', async () => {
    dropAt = 'select 3';
    await rejectsWithTheDrop(db.transaction((tx) => tx.execute(sql`select 3`)));
    await dropSeen();

    expect(uncaught).toEqual([]);
    expect(warn.mock.calls).toEqual(IN_USE);
    await expect(db.execute(sql`select 4`)).resolves.toBeDefined();
  });

  it('under a query outside a transaction: rejects it, and the pool carries on', async () => {
    dropAt = 'select 9';
    await rejectsWithTheDrop(db.execute(sql`select 9`));
    await dropSeen();

    expect(uncaught).toEqual([]);
    expect(warn.mock.calls).toEqual(IN_USE);
    await expect(db.execute(sql`select 10`)).resolves.toBeDefined();
  });

  it('between two statements of a transaction: rejects the second, and the pool carries on', async () => {
    const second = vi.fn();
    await rejectsWithTheDrop(
      db.transaction(async (tx) => {
        await tx.execute(sql`select 5`);
        const closed = Promise.all(
          sockets.map((socket) => new Promise((resolve) => socket.once('close', resolve))),
        );
        for (const socket of sockets) socket.resetAndDestroy();
        await closed;
        // The app's side hears of it a moment after the server's socket closes.
        await new Promise((resolve) => setTimeout(resolve, 50));
        await tx.execute(sql`select 6`).then(second);
      }),
    );
    await dropSeen();

    expect(second).not.toHaveBeenCalled();
    expect(uncaught).toEqual([]);
    expect(warn.mock.calls).toEqual(IN_USE);
    await expect(db.execute(sql`select 7`)).resolves.toBeDefined();
  });
});
