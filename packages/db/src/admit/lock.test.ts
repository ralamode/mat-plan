import { EventEmitter } from 'node:events';

import { beforeEach, describe, expect, it } from 'vitest';

import { FakeClerk } from '../../scripts/corrections/fake-clerk';
import type { Database } from '../client';
import { clerkInvitationsPortOver, guardedPort, type ClerkBackendClient } from './clerk-port';
import { admitAddress } from './core';
import { ADMIT_DEADLINE_MS, boundedPort, withAdmitLockTx } from './lock';

/**
 * **The app's admit lock, over a stand-in connection** (the operator Admit screen plan, D1): that
 * `withAdmitLockTx` itself bounds the Clerk port it hands out, and what it gives back to the pool.
 * What needs a real server (exclusion, a terminated holder, whose connection writes) is
 * `scripts/concurrency/admit.ts`'s.
 */

const EMAIL = 'parent@example.test';

/** A pool client that grants the lock, answers every read empty, and fails an insert on request. */
class StandInClient extends EventEmitter {
  released: unknown[] = [];
  failInsert = false;
  inserts = 0;
  async query(q: string | { text: string }) {
    const text = typeof q === 'string' ? q : q.text;
    if (text.includes('pg_try_advisory_xact_lock')) return { rows: [{ got: true }], rowCount: 1 };
    // `setLocalTimeouts` reads its settings back.
    if (text.includes("current_setting('lock_timeout')"))
      return { rows: [{ ok: true }], rowCount: 1 };
    if (text.startsWith('insert')) {
      this.inserts += 1;
      if (this.failInsert) throw new Error('the insert failed');
    }
    return { rows: [], rowCount: 0 };
  }
  release(err?: unknown) {
    this.released.push(err);
  }
}

let client: StandInClient;
let clerk: FakeClerk;
let db: Database;

beforeEach(() => {
  client = new StandInClient();
  clerk = new FakeClerk();
  db = { $client: { connect: async () => client } } as unknown as Database;
});

describe('withAdmitLockTx bounds the port it hands out', () => {
  it('calls Clerk no more once the holder’s connection is lost', async () => {
    await expect(
      withAdmitLockTx(db, clerk, async (held) => {
        await held.port.findAccounts(EMAIL);
        client.emit('error', new Error('the server ended the connection'));
        await held.port.createInvitation(EMAIL, 14);
      }),
    ).rejects.toThrow('no longer held');
    expect(clerk.ops()).toEqual(['findAccounts']);
  });

  it('starts no Clerk call from 20 s after taking the lock', async () => {
    expect(ADMIT_DEADLINE_MS).toEqual({ start: 20_000, send: 45_000 });
    let at = 0;
    await expect(
      withAdmitLockTx(
        db,
        clerk,
        async (held) => {
          at = ADMIT_DEADLINE_MS.start - 1;
          await held.port.findAccounts(EMAIL);
          at = ADMIT_DEADLINE_MS.start;
          await held.port.createInvitation(EMAIL, 14);
        },
        { now: () => at },
      ),
    ).rejects.toThrow('deadline');
    expect(clerk.ops()).toEqual(['findAccounts']);
  });

  it('refuses a send that settles after 45 s, even before its timer has run', async () => {
    let at = 0;
    const slow = new FakeClerk();
    const send = slow.createInvitation.bind(slow);
    slow.createInvitation = async (email, days) => {
      at = ADMIT_DEADLINE_MS.send;
      return send(email, days);
    };
    await expect(
      withAdmitLockTx(db, slow, (held) => held.port.createInvitation(EMAIL, 14), {
        now: () => at,
      }),
    ).rejects.toThrow('deadline');
  });
});

describe('a listing asks before each of its requests', () => {
  it('requests no further status once the deadline has passed', async () => {
    let at = 0;
    const asked: string[] = [];
    const real = clerkInvitationsPortOver({
      invitations: {
        getInvitationList: async ({ status }: { status: string }) => {
          asked.push(status);
          at = ADMIT_DEADLINE_MS.start;
          return { data: [], totalCount: 0 };
        },
      },
    } as unknown as ClerkBackendClient);
    const port = boundedPort(guardedPort(real), {
      takenAt: 0,
      now: () => at,
      limits: ADMIT_DEADLINE_MS,
      isOpen: () => true,
    });
    await expect(port.listInvitations(EMAIL)).rejects.toThrow();
    expect(asked).toEqual(['pending']);
  });
});

describe('what goes back to the pool', () => {
  it('returns a healthy client with no error', async () => {
    await withAdmitLockTx(db, clerk, async () => null);
    expect(client.released).toEqual([undefined]);
  });

  it('destroys the client after a failed insert, with an error that does not carry the address', async () => {
    client.failInsert = true;
    // The decision's reads: every one empty, so it goes on to send and write.
    const reads = { limit: async () => [] };
    const select = () => ({ from: () => ({ where: () => reads }) });
    const answer = await admitAddress({
      lock: (port, fn) => withAdmitLockTx(Object.assign(db, { select }), port, fn),
      port: clerk,
      email: EMAIL,
    });
    expect(answer).toEqual({ kind: 'unsure' });
    expect(clerk.ops()).toContain('createInvitation');
    expect(client.inserts).toBe(1);
    const [err] = client.released as [Error];
    expect(err).toBeInstanceOf(Error);
    expect(JSON.stringify([err.message, err.stack, err.cause])).not.toContain(EMAIL);
  });
});
