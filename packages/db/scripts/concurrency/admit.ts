import assert from 'node:assert/strict';

import { and, eq, isNull, sql } from 'drizzle-orm';
import { Pool } from 'pg';

import { admitAddress, type AdmitAnswer } from '../../src/admit/core';
import { withAdmitLockTx } from '../../src/admit/lock';
import { createDb, schema, type Database } from '../../src/client';
import { rowsOf } from '../../src/writers/executor';
import { ADVISORY_LOCK } from '../../src/writers/locks';
import { ADMIT_DAYS, admitLockOn, runAdmit, type AdmitDeps } from '../corrections/admit';
import { FakeClerk } from '../corrections/fake-clerk';
import { isNote } from '../corrections/summary';
import { inFlight, type RaceCase, type Session, waitUntilBlocked } from './harness';

/**
 * **The admit correction's races** (Beta 1 G1 chunk 2w plan, 2w2; RG50(f)), on 2w0's real-Postgres
 * runner: the lock and the unique index need two connections, which PGlite does not have.
 *
 * - **Two runs at once:** the second refuses on the lock and calls Clerk nothing; the first finishes
 *   and writes one admission; once it ends, the lock is free again. Each run builds its own pool, as
 *   two operator processes would, and takes the lock through `admitLockOn`, the registry's own.
 * - **The backstop:** a writer that holds no lock (a live create row another session has not yet
 *   committed) makes the run's insert wait on `uq_admissions_live_create_email`, then answer
 *   RG50(b)'s line once that row commits, never a throw.
 * - **The app's holder transaction and the correction's session lock exclude each other** (the
 *   operator Admit screen plan, D1), in both directions: while one holds the key, the other answers
 *   `busy` or refuses, calling Clerk nothing.
 * - **A holder whose connection is ended mid-run** (`pg_terminate_backend` while it waits on Clerk)
 *   answers `unsure`, writes nothing, calls Clerk no more, and the process keeps running: its own `error` listener takes
 *   the event a pooled client would otherwise throw as uncaught.
 * - **The admission is written on the holder's own connection**, so losing the lock loses the write.
 */

const EMAIL = 'race-admit@example.test';
/** The key check passes on a development key against a host that is not production. */
const ENV = { email: EMAIL, clerkKey: 'sk_test_race', targetUrl: 'postgres://u:p@localhost/race' };

/** A pool on the race database, from a session's own connection settings. */
function poolLike(on: Session, max = 2): { pool: Pool; db: Database } {
  const p = (on.client as unknown as { connectionParameters: Record<string, unknown> })
    .connectionParameters;
  const pool = new Pool({
    host: p.host as string,
    port: p.port as number,
    user: p.user as string,
    password: p.password as string | undefined,
    database: p.database as string,
    max,
  });
  return { pool, db: createDb(pool) };
}

/** A Clerk whose first account lookup waits for `gate`: the run holds the lock meanwhile. */
class HeldClerk extends FakeClerk {
  constructor(
    private readonly gate: Promise<void>,
    private readonly entered: () => void,
  ) {
    super();
  }
  override async findAccounts(email: string) {
    this.entered();
    await this.gate;
    return super.findAccounts(email);
  }
}

function deps(db: Database, clerk: FakeClerk): AdmitDeps {
  return {
    apply: true,
    flags: new Set(),
    env: ENV,
    reads: db,
    withLock: admitLockOn(db),
    port: () => clerk,
    isTTY: false,
    print: () => assert.fail('the correction printed'),
    now: () => new Date(),
  };
}

async function unusedCount(on: Session): Promise<number> {
  const rows = await on.db
    .select({ id: schema.admissions.id })
    .from(schema.admissions)
    .where(and(eq(schema.admissions.email, EMAIL), isNull(schema.admissions.usedAt)));
  return rows.length;
}

async function errorOf(p: Promise<unknown>): Promise<Error | null> {
  return p.then(
    () => null,
    (e: unknown) => (e instanceof Error ? e : new Error(String(e))),
  );
}

export const admitTwoRuns: RaceCase = {
  name: 'admit: two runs at once, the second refuses on the lock (RG50(f))',
  async run(ctx) {
    const observer = await ctx.open('the observer');
    await observer.db.delete(schema.admissions).where(eq(schema.admissions.email, EMAIL));
    const first = poolLike(observer);
    const second = poolLike(observer);
    try {
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let entered!: () => void;
      const inside = new Promise<void>((resolve) => {
        entered = resolve;
      });
      const held = new HeldClerk(gate, entered);
      const running = inFlight(runAdmit(deps(first.db, held)));
      await Promise.race([
        inside,
        running.promise.then(() => assert.fail('admit race: the first run ended before Clerk')),
      ]);

      const other = new FakeClerk();
      const refused = await errorOf(runAdmit(deps(second.db, other)));
      release();
      // A refusal here (the lock lost before the write) is this case's failure, not a crash.
      const lines = await running.promise.catch(() => null);

      assert.ok(
        refused?.message.includes('holds the lock') === true && other.calls.length === 0,
        'admit race: a second run while the first holds the lock refuses, calling Clerk nothing',
      );
      assert.ok(
        lines?.some((l) => typeof l === 'string' && l.startsWith('sent 1 invitation')) === true &&
          (await unusedCount(observer)) === 1,
        'admit race: the run that holds the lock sends one invitation and writes one admission',
      );
      const after = await runAdmit(deps(second.db, new FakeClerk()));
      assert.ok(
        after.some((l) => isNote(l) && l.note.includes('RG50(b)')),
        'admit race: once the first run ends the lock is free, and a third run finds the admission',
      );
    } finally {
      await first.pool.end();
      await second.pool.end();
    }
  },
};

export const admitUniqueBackstop: RaceCase = {
  name: 'admit: an uncommitted live create row makes the run answer RG50(b), not a throw',
  async run(ctx) {
    const observer = await ctx.open('the observer');
    const writer = await ctx.open('the writer that holds no lock');
    await observer.db.delete(schema.admissions).where(eq(schema.admissions.email, EMAIL));
    // One connection, so the pid read below is the backend the run's insert waits on.
    const run = poolLike(observer, 1);
    try {
      let release!: () => void;
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      let inserted!: () => void;
      const rowIn = new Promise<void>((resolve) => {
        inserted = resolve;
      });
      const holding = inFlight(
        writer.db.transaction(async (tx) => {
          await tx.insert(schema.admissions).values({
            email: EMAIL,
            expiresAt: sql`now() + make_interval(days => ${ADMIT_DAYS})`,
          });
          inserted();
          await released;
        }),
      );
      await rowIn;

      // The run's pool connection is not a Session; the barrier names the backend by its pid.
      const client = await run.pool.connect();
      const pid = (await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!
        .pid;
      client.release();
      const pooled: Session = { name: 'the admit run', client: observer.client, db: run.db, pid };
      const admitting = inFlight(
        runAdmit({
          ...deps(run.db, new FakeClerk()),
          withLock: (fn) => fn(run.db, async () => {}),
        }),
      );
      try {
        await waitUntilBlocked(observer, pooled, writer, admitting, 'admit backstop');
      } finally {
        release();
      }
      await holding.promise;
      const lines = await admitting.promise;
      assert.ok(
        lines.some((l) => isNote(l) && l.note.startsWith('another run wrote')),
        'admit backstop: the run that loses the unique index answers RG50(b)’s line, never a throw',
      );
      assert.equal(await unusedCount(observer), 1, 'admit backstop: one admission stands');
    } finally {
      await run.pool.end();
    }
  },
};

/** The app's plain admit through the real holder transaction on `db`. */
const appAdmit = (db: Database, clerk: FakeClerk): Promise<AdmitAnswer> =>
  admitAddress({
    lock: (port, fn) => withAdmitLockTx(db, port, fn),
    port: clerk,
    email: EMAIL,
  });

/** A gate, and a promise that settles when a held call has entered. */
function heldClerk(): { clerk: HeldClerk; release: () => void; inside: Promise<void> } {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let entered!: () => void;
  const inside = new Promise<void>((resolve) => {
    entered = resolve;
  });
  return { clerk: new HeldClerk(gate, entered), release, inside };
}

/** The backend holding the admit key as a transaction lock, by `pg_locks`. */
async function xactHolderPid(observer: Session): Promise<number | undefined> {
  const res = await observer.client.query<{ pid: number }>(
    `SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND classid = $1 AND objid = 0
       AND objsubid = 2 AND granted AND pid <> pg_backend_pid()`,
    [ADVISORY_LOCK.admitCorrection],
  );
  return res.rows[0]?.pid;
}

export const admitTxRefusesSession: RaceCase = {
  name: 'admit: the app’s holder transaction makes the correction refuse, calling Clerk nothing (D1)',
  async run(ctx) {
    const observer = await ctx.open('the observer');
    await observer.db.delete(schema.admissions).where(eq(schema.admissions.email, EMAIL));
    const app = poolLike(observer);
    const cli = poolLike(observer);
    try {
      const held = heldClerk();
      const running = inFlight(appAdmit(app.db, held.clerk));
      await Promise.race([
        held.inside,
        running.promise.then(() =>
          assert.fail('admit exclusion: the app’s run ended before Clerk'),
        ),
      ]);
      const other = new FakeClerk();
      const refused = await errorOf(runAdmit(deps(cli.db, other)));
      held.release();
      const answer = await running.promise;
      assert.ok(
        refused?.message.includes('holds the lock') === true && other.calls.length === 0,
        'admit exclusion: while the app’s holder transaction holds the key, the correction refuses and calls Clerk nothing',
      );
      assert.ok(
        answer.kind === 'written' && (await unusedCount(observer)) === 1,
        'admit exclusion: the app’s run that held the key sends and writes one admission',
      );
    } finally {
      await app.pool.end();
      await cli.pool.end();
    }
  },
};

export const admitSessionRefusesTx: RaceCase = {
  name: 'admit: the correction’s session lock makes the app answer busy, calling Clerk nothing (D1)',
  async run(ctx) {
    const observer = await ctx.open('the observer');
    await observer.db.delete(schema.admissions).where(eq(schema.admissions.email, EMAIL));
    const app = poolLike(observer);
    const cli = poolLike(observer);
    try {
      const held = heldClerk();
      const running = inFlight(runAdmit(deps(cli.db, held.clerk)));
      await Promise.race([
        held.inside,
        running.promise.then(() =>
          assert.fail('admit exclusion: the correction ended before Clerk'),
        ),
      ]);
      const other = new FakeClerk();
      const answer = await appAdmit(app.db, other);
      held.release();
      await running.promise;
      assert.ok(
        answer.kind === 'busy' && other.calls.length === 0,
        'admit exclusion: while the correction holds the key, the app answers busy and calls Clerk nothing',
      );
      assert.equal(await unusedCount(observer), 1, 'admit exclusion: one admission stands');
    } finally {
      await app.pool.end();
      await cli.pool.end();
    }
  },
};

export const admitHolderTerminated: RaceCase = {
  name: 'admit: a holder ended during the Clerk calls answers unsure, writes nothing, and the process survives (D1)',
  async run(ctx) {
    const observer = await ctx.open('the observer');
    await observer.db.delete(schema.admissions).where(eq(schema.admissions.email, EMAIL));
    const app = poolLike(observer);
    const uncaught: unknown[] = [];
    const record = (err: unknown) => uncaught.push(err);
    process.on('uncaughtException', record);
    try {
      const held = heldClerk();
      const running = inFlight(appAdmit(app.db, held.clerk));
      await held.inside;
      const pid = await xactHolderPid(observer);
      assert.ok(
        pid !== undefined,
        'admit terminated: the app’s run holds the key as a transaction lock',
      );
      await observer.client.query('SELECT pg_terminate_backend($1)', [pid]);
      // Let the server's goodbye reach the holder's client before Clerk answers.
      await new Promise((resolve) => setTimeout(resolve, 200));
      held.release();
      const answer = await running.promise;
      assert.ok(
        answer.kind === 'unsure' && (await unusedCount(observer)) === 0,
        'admit terminated: a holder ended during the Clerk calls answers unsure and writes nothing',
      );
      assert.deepEqual(
        uncaught.length,
        0,
        'admit terminated: the ended connection raised no uncaught exception',
      );
      assert.deepEqual(
        held.clerk.ops(),
        ['findAccounts'],
        'admit terminated: once the holder is lost, no further Clerk call starts',
      );
    } finally {
      process.off('uncaughtException', record);
      await app.pool.end();
    }
  },
};

export const admitWritesOnTheHolder: RaceCase = {
  name: 'admit: the admission is written on the connection that holds the key, which may not sit idle for long (D1)',
  async run(ctx) {
    const observer = await ctx.open('the observer');
    const app = poolLike(observer);
    try {
      const run = await withAdmitLockTx(app.db, new FakeClerk(), async (held) => ({
        lockPid: await xactHolderPid(observer),
        writer: await held.write(
          async (tx) =>
            rowsOf<{ pid: number; idle: string }>(
              await tx.execute(
                sql`SELECT pg_backend_pid() AS pid,
                      current_setting('idle_in_transaction_session_timeout') AS idle`,
              ),
            )[0]!,
        ),
      }));
      assert.ok(run.held, 'admit holder: the key was free');
      assert.equal(
        run.value.writer.pid,
        run.value.lockPid,
        'admit holder: the admission is written on the connection that holds the key',
      );
      assert.equal(
        run.value.writer.idle,
        '1min',
        'admit holder: the server ends a holder left idle for a minute',
      );
    } finally {
      await app.pool.end();
    }
  },
};

export const ADMIT_RACE_CASES: readonly RaceCase[] = [
  admitTwoRuns,
  admitUniqueBackstop,
  admitTxRefusesSession,
  admitSessionRefusesTx,
  admitHolderTerminated,
  admitWritesOnTheHolder,
];
