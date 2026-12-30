import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { FakeClerk } from '../../scripts/corrections/fake-clerk';
import { joinAdmissionValues } from '../../scripts/verify/join-admission';
import { asNodePg, createPglite, migratePglite } from '../../scripts/verify/pglite';
import { schema } from '../client';
import { setLocalTimeouts } from '../writers/executor';
import { admitAddress, ADMIT_DAYS, type AdmitAnswer, type AdmitLock } from './core';
import { boundedPort, type AdmitDeadline } from './lock';

/**
 * **The admit core's plain admit, every answer** (the operator Admit screen plan, PR 1's tests), on a
 * migrated PGlite with the fake Clerk: the answer, the exact port calls and the rows. The holder
 * transaction itself needs two connections, so its races are `scripts/concurrency/admit.ts`'s; here
 * the lock is a PGlite stand-in that bounds the port as the holder does (`boundedPort`).
 */

const pg = createPglite();
const db = asNodePg(pg);

const EMAIL = 'parent@example.test';
const DAY = 86_400_000;
const NOW = new Date();
/**
 * Short limits, so a held call can pass them in a test: no call starts after 150 ms, sends wait 600.
 * Only the deadline cases use them: a slow first read on a busy machine can outlast 150 ms.
 */
const SHORT: AdmitDeadline = { start: 150, send: 600 };
/** Limits no other case can reach: vitest's own timeout comes first. */
const AMPLE: AdmitDeadline = { start: 60_000, send: 60_000 };

let clerk: FakeClerk;

/** A stand-in for `withAdmitLockTx` on PGlite's one connection, bounding the port the same way. */
function pgliteLock(
  options: { busy?: boolean; limits?: AdmitDeadline; beforeWrite?: () => Promise<void> } = {},
): AdmitLock {
  return async (port, fn) => {
    if (options.busy) return { held: false };
    let open = true;
    const isOpen = () => open;
    try {
      const value = await fn({
        reads: db,
        port: boundedPort(port, {
          takenAt: Date.now(),
          now: Date.now,
          limits: options.limits ?? AMPLE,
          isOpen,
        }),
        write: async (write) => {
          if (!isOpen()) throw new Error('the hold ended');
          await options.beforeWrite?.();
          return db.transaction(async (tx) => {
            await setLocalTimeouts(tx, '30s');
            return write(tx);
          });
        },
      });
      return { held: true, value };
    } finally {
      open = false;
    }
  };
}

const admit = (over: { email?: string; lock?: AdmitLock } = {}) =>
  admitAddress({
    lock: over.lock ?? pgliteLock(),
    port: clerk,
    email: over.email ?? EMAIL,
    now: () => NOW,
  });

async function rows() {
  return db
    .select({
      email: schema.admissions.email,
      expiresAt: schema.admissions.expiresAt,
      householdId: schema.admissions.householdId,
    })
    .from(schema.admissions);
}

async function admission(expiresInDays: number, householdId: number | null = null) {
  const [row] = await db
    .insert(schema.admissions)
    .values({
      email: EMAIL,
      expiresAt: sql`now() + make_interval(days => ${expiresInDays})`,
      ...(householdId === null ? {} : await joinAdmissionValues(db, householdId)),
    })
    .returning({ expiresAt: schema.admissions.expiresAt });
  return row!.expiresAt;
}

async function household(): Promise<number> {
  const [h] = await db
    .insert(schema.households)
    .values({ publicId: crypto.randomUUID(), name: 'Join target' })
    .returning({ id: schema.households.id });
  return h!.id;
}

/** A promise and the function that settles it. */
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, opened };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeAll(async () => {
  await migratePglite(pg);
}, 60_000);

afterAll(async () => {
  await pg.$client.close();
});

beforeEach(async () => {
  await db.execute(sql`DELETE FROM admissions`);
  clerk = new FakeClerk();
});

type Row = {
  name: string;
  arrange: () => Promise<void>;
  email?: string;
  answer: AdmitAnswer['kind'];
  calls: string[];
  rows: number;
};

const FIND = 'findAccounts';
const LIST = 'listInvitations';
const CREATE = 'createInvitation';

describe('admitAddress: every answer, its Clerk calls and its rows', () => {
  it.each<Row>([
    {
      name: 'a new address: sends one invitation, then writes the admission',
      arrange: async () => {},
      answer: 'written',
      calls: [FIND, LIST, CREATE],
      rows: 1,
    },
    {
      name: 'RG50(a): a usable pending invitation: writes the admission, sends none',
      arrange: async () => {
        clerk.invite(EMAIL, 'pending', NOW.getTime() - DAY);
      },
      answer: 'written',
      calls: [FIND, LIST],
      rows: 1,
    },
    {
      name: 'RG50(b): a live create admission: unchanged, and Clerk is not called',
      arrange: async () => {
        await admission(7);
      },
      answer: 'standing',
      calls: [],
      rows: 1,
    },
    {
      name: 'RG48: a join admission: never touched, and Clerk is not called',
      arrange: async () => {
        await admission(7, await household());
      },
      answer: 'join',
      calls: [],
      rows: 1,
    },
    {
      name: 'RG50(e): an expired create admission: a plain admit writes nothing',
      arrange: async () => {
        await admission(-1);
      },
      answer: 'expired',
      calls: [],
      rows: 1,
    },
    {
      name: 'RG50(d): an account for the address',
      arrange: async () => {
        clerk.accounts.push({ addresses: [EMAIL], primaryEmail: EMAIL, primaryVerified: true });
      },
      answer: 'account',
      calls: [FIND],
      rows: 0,
    },
    {
      name: 'an accepted invitation with no account',
      arrange: async () => {
        clerk.invite(EMAIL, 'accepted', NOW.getTime());
      },
      answer: 'accepted',
      calls: [FIND, LIST],
      rows: 0,
    },
    {
      name: 'two pending invitations',
      arrange: async () => {
        clerk.invite(EMAIL, 'pending', NOW.getTime());
        clerk.invite(EMAIL, 'pending', NOW.getTime());
      },
      answer: 'several_pending',
      calls: [FIND, LIST],
      rows: 0,
    },
    {
      name: 'a pending invitation too old to confirm usable',
      arrange: async () => {
        clerk.invite(EMAIL, 'pending', NOW.getTime() - (ADMIT_DAYS - 0.5) * DAY);
      },
      answer: 'pending_too_old',
      calls: [FIND, LIST],
      rows: 0,
    },
    {
      name: 'RG50(c): revoked and expired invitations only',
      arrange: async () => {
        clerk.invite(EMAIL, 'revoked', NOW.getTime());
        clerk.invite(EMAIL, 'expired', NOW.getTime());
      },
      answer: 'revoked_or_expired',
      calls: [FIND, LIST],
      rows: 0,
    },
    {
      name: 'RG49: an invitation with an unknown status',
      arrange: async () => {
        clerk.invite(EMAIL, 'archived', NOW.getTime());
      },
      answer: 'unreadable_invitation',
      calls: [FIND, LIST],
      rows: 0,
    },
    {
      name: 'RG49: a Clerk failure at the send is unsure, and nothing is written',
      arrange: async () => {
        clerk.failOn = CREATE;
      },
      answer: 'unsure',
      calls: [FIND, LIST, CREATE],
      rows: 0,
    },
    {
      name: 'an address with no dot in its domain is invalid, before any call',
      arrange: async () => {},
      email: 'parent@example',
      answer: 'invalid',
      calls: [],
      rows: 0,
    },
  ])('$name', async ({ arrange, email, answer, calls, rows: count }) => {
    await arrange();
    const got = await admit({ email });
    expect(got.kind).toBe(answer);
    expect(clerk.ops()).toEqual(calls);
    // Every call names the normalized address, never another.
    expect(
      clerk.calls.every((c) => c.arg === undefined || JSON.stringify(c.arg).includes(EMAIL)),
    ).toBe(true);
    expect(await rows()).toHaveLength(count);
  });

  it('a new address: the answer says this run sent, and carries the stored end date', async () => {
    const got = await admit({ email: `  ${EMAIL.toUpperCase()} ` });
    expect(got).toMatchObject({ kind: 'written', via: 'sent', replaced: false });
    const [row] = await rows();
    expect(row!.email).toBe(EMAIL);
    expect((got as { expiresAt: Date }).expiresAt.getTime()).toBe(row!.expiresAt.getTime());
  });

  it('a usable pending invitation: the end date is the invitation’s, and nothing is sent', async () => {
    const createdAt = NOW.getTime() - DAY;
    clerk.invite(EMAIL, 'pending', createdAt);
    const got = await admit();
    expect(got).toMatchObject({ kind: 'written', via: 'pending' });
    expect((got as { expiresAt: Date }).expiresAt.getTime()).toBe(createdAt + ADMIT_DAYS * DAY);
  });

  it('a standing admission: its end date, unchanged', async () => {
    const expiresAt = await admission(7);
    const got = await admit();
    expect(got).toEqual({ kind: 'standing', expiresAt });
  });

  it('replay: the same address twice is sent, then standing, with one invitation and one row', async () => {
    expect((await admit()).kind).toBe('written');
    expect((await admit()).kind).toBe('standing');
    expect(clerk.ops().filter((op) => op === CREATE)).toHaveLength(1);
    expect(await rows()).toHaveLength(1);
  });

  it('another run’s row wins the unique index first: already, sent, with that row’s end date', async () => {
    let competing: Date | undefined;
    const got = await admit({
      lock: pgliteLock({
        beforeWrite: async () => {
          competing = await admission(10);
        },
      }),
    });
    expect(got).toEqual({ kind: 'already', sent: true, expiresAt: competing });
    expect(await rows()).toHaveLength(1);
  });

  it('a race lost after a usable pending invitation says this run sent nothing', async () => {
    clerk.invite(EMAIL, 'pending', NOW.getTime() - DAY);
    let competing: Date | undefined;
    const got = await admit({
      lock: pgliteLock({
        beforeWrite: async () => {
          competing = await admission(10);
        },
      }),
    });
    expect(got).toEqual({ kind: 'already', sent: false, expiresAt: competing });
    expect(clerk.ops()).not.toContain(CREATE);
  });

  it('a race lost to a row whose end date cannot be read back is unsure', async () => {
    const inner = pgliteLock({ beforeWrite: async () => void (await admission(10)) });
    const lock: AdmitLock = (port, fn) =>
      inner(port, async (held) => {
        let lostRace = false;
        const reads = new Proxy(held.reads, {
          get(target, key, self) {
            if (key === 'select' && lostRace) throw new Error('the read-back failed');
            return Reflect.get(target, key, self) as unknown;
          },
        });
        return fn({
          ...held,
          reads,
          write: (write) =>
            held.write(write).finally(() => {
              lostRace = true;
            }),
        });
      });
    expect(await admit({ lock })).toEqual({ kind: 'unsure' });
    expect(await rows()).toHaveLength(1);
  });

  it('busy: another run holds the lock, and Clerk is not called', async () => {
    expect(await admit({ lock: pgliteLock({ busy: true }) })).toEqual({ kind: 'busy' });
    expect(clerk.calls).toEqual([]);
    expect(await rows()).toHaveLength(0);
  });

  it('a database failure is unsure, never a throw', async () => {
    const failing: AdmitLock = async (port, fn) => ({
      held: true,
      value: await fn({
        reads: db,
        port,
        write: async () => {
          throw new Error(`boom ${EMAIL}`);
        },
      }),
    });
    expect(await admit({ lock: failing })).toEqual({ kind: 'unsure' });
  });
});

/**
 * A Clerk whose `op` waits for a gate, so a test can hold it past a deadline. A held list is logged
 * when it starts; a held create lands at Clerk only once the gate opens.
 */
class HeldClerk extends FakeClerk {
  constructor(
    private readonly op: 'listInvitations' | 'createInvitation',
    private readonly held: Promise<void>,
  ) {
    super();
  }
  override async listInvitations(email: string) {
    // Logged on entry, answered once the gate opens.
    const answer = await super.listInvitations(email);
    if (this.op === 'listInvitations') await this.held;
    return answer;
  }
  override async createInvitation(email: string, expiresInDays: number) {
    if (this.op === 'createInvitation') await this.held;
    return super.createInvitation(email, expiresInDays);
  }
}

describe('the deadline lives in the port (D1)', () => {
  it('a read held past the start limit is abandoned: unsure, then no further call and no row', async () => {
    const g = gate();
    clerk = new HeldClerk('listInvitations', g.opened);
    expect((await admit({ lock: pgliteLock({ limits: SHORT }) })).kind).toBe('unsure');
    g.open();
    await settle();
    // The abandoned read was the last call: nothing was sent after it.
    expect(clerk.ops()).toEqual([FIND, LIST]);
    expect(await rows()).toHaveLength(0);
  });

  it('a send let go between the two limits is awaited: written, and one row', async () => {
    const g = gate();
    clerk = new HeldClerk('createInvitation', g.opened);
    setTimeout(g.open, (SHORT.start + SHORT.send) / 2);
    expect(await admit({ lock: pgliteLock({ limits: SHORT }) })).toMatchObject({
      kind: 'written',
      via: 'sent',
    });
    expect(await rows()).toHaveLength(1);
  });

  it('a send held past the send limit is unsure, and no row exists once it lands', async () => {
    const g = gate();
    const held = new HeldClerk('createInvitation', g.opened);
    clerk = held;
    expect((await admit({ lock: pgliteLock({ limits: SHORT }) })).kind).toBe('unsure');
    g.open();
    await settle();
    // The invitation landed at Clerk after the answer: no admission was written for it.
    expect(held.invitations).toHaveLength(1);
    expect(await rows()).toHaveLength(0);
  });

  it('no call starts once the hold has ended', async () => {
    let open = true;
    const port = boundedPort(clerk, {
      takenAt: Date.now(),
      now: Date.now,
      limits: SHORT,
      isOpen: () => open,
    });
    open = false;
    await expect(port.findAccounts(EMAIL)).rejects.toThrow('no longer held');
    expect(clerk.calls).toEqual([]);
  });

  it('no call starts past the start limit', async () => {
    const port = boundedPort(clerk, {
      takenAt: Date.now() - SHORT.start,
      now: Date.now,
      limits: SHORT,
      isOpen: () => true,
    });
    await expect(port.createInvitation(EMAIL, ADMIT_DAYS)).rejects.toThrow('deadline');
    expect(clerk.calls).toEqual([]);
  });
});
