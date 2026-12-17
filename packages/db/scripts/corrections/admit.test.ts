import { createHash } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { schema } from '../../src/client';
import { asNodePg, createPglite, migratePglite } from '../verify/test-database';
import {
  ADMIT_DAYS,
  ADMIT_FLAG,
  DUE_ADDRESSES_BEGIN,
  DUE_ADDRESSES_END,
  clerkKeyIssue,
  runAdmit,
  type AdmitDeps,
} from './admit';
import type { AccountFact, ClerkInvitationsPort, InvitationFact } from './clerk-invitations';
import { REHEARSAL_DB_HOST } from './erasure-gates';
import { isNote, isSummary, type CorrectionLine } from './summary';

/**
 * The admit correction against a migrated PGlite and a fake Clerk port (chunk 2w plan, 2w2): one
 * test per K13 row and RG49/RG50 vector, the dry run's throwing port, remove, purge, the key-target
 * refusals and a canary per failure path. RG50(f), two runs at once, needs two connections: it is
 * `scripts/concurrency/`'s.
 */

// The production pin, replaced by a digest this test can reach. Only the constant moves: the
// comparison in `clerkKeyIssue` is the module's own.
const { PROD_HOST } = vi.hoisted(() => ({ PROD_HOST: 'prod-pin.example.test' }));
vi.mock('./erasure-gates', async (importActual) => ({
  ...(await importActual<typeof import('./erasure-gates')>()),
  PRODUCTION_DB_HOST_SHA256: createHash('sha256').update(PROD_HOST).digest('hex'),
}));

const pg = createPglite();
const db = asNodePg(pg);

const EMAIL = 'parent@example.test';
const OTHER = 'parent@example.test.other';
const CANARY_EMAIL = 'canary-address@leak.test';
const CANARY_ID = 'user_CanaryLeak0000';
const LOCAL_URL = 'postgres://u:p@localhost:5432/mat_plan';
const DAY = 86_400_000;
const NOW = new Date();

type Call = { op: string; arg?: unknown };

/** A Clerk that holds invitations and accounts in memory and logs every call. */
class FakeClerk implements ClerkInvitationsPort {
  calls: Call[] = [];
  invitations: Array<InvitationFact & { id: string; email: string }> = [];
  accounts: Array<AccountFact & { addresses: string[] }> = [];
  failOn: string | null = null;
  private seq = 0;

  private hit(op: string, arg?: unknown) {
    this.calls.push({ op, arg });
    if (this.failOn === op) {
      // A Clerk error whose message, cause and body carry personal data: none may reach the output.
      throw Object.assign(new Error(`boom ${CANARY_EMAIL} ${CANARY_ID}`), {
        status: 403,
        errors: [{ code: 'authorization_invalid', message: CANARY_EMAIL }],
        cause: new Error(CANARY_ID),
      });
    }
  }
  invite(email: string, status: string, createdAt: number, revoked = status === 'revoked') {
    const id = `inv_${++this.seq}`;
    this.invitations.push({ id, email, status, revoked, createdAt });
    return id;
  }
  async findAccounts(email: string) {
    this.hit('findAccounts', email);
    return this.accounts.filter((a) => a.addresses.includes(email));
  }
  async listInvitations(email: string) {
    this.hit('listInvitations', email);
    // A search: it returns any address that CONTAINS the query, as Clerk's `query` may.
    return this.invitations.filter((i) => i.email.includes(email));
  }
  async listPendingInvitations() {
    this.hit('listPendingInvitations');
    return this.invitations.filter((i) => i.status === 'pending');
  }
  async createInvitation(email: string, expiresInDays: number) {
    this.hit('createInvitation', { email, expiresInDays });
    const id = this.invite(email, 'pending', Date.now());
    return this.invitations.find((i) => i.id === id)!;
  }
  async deleteInvitation(id: string) {
    this.hit('deleteInvitation', id);
    this.invitations = this.invitations.filter((i) => i.id !== id);
  }
  ops() {
    return this.calls.map((c) => c.op);
  }
}

let clerk: FakeClerk;
let printed: string[];

function deps(over: Partial<Omit<AdmitDeps, 'flags'>> & { flags?: string[] } = {}): AdmitDeps {
  const { flags, ...rest } = over;
  return {
    apply: true,
    flags: new Set(flags ?? []),
    env: { email: EMAIL, clerkKey: 'sk_test_abc', targetUrl: LOCAL_URL },
    reads: db,
    withLock: (fn) => fn(db, async () => {}),
    port: () => clerk,
    isTTY: false,
    print: (l) => printed.push(l),
    now: () => NOW,
    ...rest,
  };
}

/** A port that fails the test on any call: the dry run must not have one to call. */
const throwingPort = () => {
  throw new Error('a dry run built a Clerk port');
};

async function rows() {
  return db
    .select({
      email: schema.admissions.email,
      expiresAt: schema.admissions.expiresAt,
      householdId: schema.admissions.householdId,
      usedAt: schema.admissions.usedAt,
    })
    .from(schema.admissions);
}

async function admission(email: string, expiresInDays: number, householdId: number | null = null) {
  await db.insert(schema.admissions).values({
    email,
    expiresAt: sql`now() + make_interval(days => ${expiresInDays})`,
    householdId,
  });
}

async function household(): Promise<number> {
  const [h] = await db
    .insert(schema.households)
    .values({ publicId: crypto.randomUUID(), name: 'Join target' })
    .returning({ id: schema.households.id });
  return h!.id;
}

const writes = (lines: CorrectionLine[]) =>
  lines.filter((l) => !isNote(l) && !isSummary(l)) as string[];

async function refusal(d: AdmitDeps): Promise<string> {
  const err = await runAdmit(d).then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(Error);
  const e = err as Error;
  const surface = `${e.message}\n${e.stack ?? ''}\n${String(e.cause ?? '')}`;
  expect(surface).not.toContain(CANARY_EMAIL);
  expect(surface).not.toContain(CANARY_ID);
  expect(surface).not.toContain(EMAIL);
  return e.message;
}

beforeAll(async () => {
  await migratePglite(pg);
}, 60_000);

afterAll(async () => {
  await pg.$client.close();
});

beforeEach(async () => {
  await db.execute(sql`DELETE FROM admissions`);
  clerk = new FakeClerk();
  printed = [];
});

describe('K13 and RG50: what Clerk answers decides what is written', () => {
  it('no account and no invitation: sends one invitation, then writes the admission', async () => {
    const lines = await runAdmit(deps());
    expect(writes(lines)).toEqual(['sent 1 invitation and wrote 1 create admission (K13)']);
    expect(clerk.calls.filter((c) => c.op === 'createInvitation')).toEqual([
      { op: 'createInvitation', arg: { email: EMAIL, expiresInDays: ADMIT_DAYS } },
    ]);
    const [row] = await rows();
    expect(row).toMatchObject({ email: EMAIL, householdId: null, usedAt: null });
    expect(row!.expiresAt.getTime()).toBeGreaterThan(Date.now() + (ADMIT_DAYS - 1) * DAY);
  });

  it('RG50(a): a matching pending invitation confirmed usable writes the admission and sends none', async () => {
    const createdAt = NOW.getTime() - 2 * DAY;
    clerk.invite(EMAIL, 'pending', createdAt);
    const lines = await runAdmit(deps());
    expect(writes(lines)[0]).toContain('RG50(a)');
    expect(clerk.ops()).not.toContain('createInvitation');
    const [row] = await rows();
    // Its expiry is the invitation's createdAt plus ADMIT_DAYS: never past the invitation's own.
    expect(row!.expiresAt.getTime()).toBe(createdAt + ADMIT_DAYS * DAY);
  });

  it('a pending invitation too old to confirm usable writes nothing', async () => {
    clerk.invite(EMAIL, 'pending', NOW.getTime() - (ADMIT_DAYS - 0.5) * DAY);
    expect(await refusal(deps())).toContain('too old to confirm usable');
    expect(await rows()).toHaveLength(0);
    expect(clerk.ops()).not.toContain('createInvitation');
  });

  it('RG50(b): the same run again returns the standing admission unchanged, calling Clerk nothing', async () => {
    await runAdmit(deps());
    const [before] = await rows();
    clerk.calls = [];
    const lines = await runAdmit(deps());
    expect(writes(lines)).toEqual([]);
    expect(clerk.calls).toEqual([]);
    const after = await rows();
    expect(after).toHaveLength(1);
    expect(after[0]!.expiresAt.getTime()).toBe(before!.expiresAt.getTime());
  });

  it.each(['revoked', 'expired'])(
    'RG50(c): a %s invitation and no pending one writes nothing',
    async (status) => {
      clerk.invite(EMAIL, status, NOW.getTime() - DAY);
      expect(await refusal(deps())).toContain('RG50(c)');
      expect(await rows()).toHaveLength(0);
      expect(clerk.ops()).not.toContain('createInvitation');
    },
  );

  it('a pending invitation flagged revoked is never usable', async () => {
    clerk.invite(EMAIL, 'pending', NOW.getTime() - DAY, true);
    expect(await refusal(deps())).toContain('RG50(c)');
    expect(await rows()).toHaveLength(0);
  });

  it('RG50(d): an account for the address writes nothing without --recover', async () => {
    clerk.accounts.push({ primaryEmail: EMAIL, primaryVerified: true, addresses: [EMAIL] });
    expect(await refusal(deps())).toContain('RG50(d)');
    expect(await rows()).toHaveLength(0);
  });

  it('RG50(d): --recover writes the admission for an exact verified primary match, and sends nothing', async () => {
    clerk.accounts.push({ primaryEmail: EMAIL, primaryVerified: true, addresses: [EMAIL] });
    const lines = await runAdmit(deps({ flags: [ADMIT_FLAG.recover] }));
    expect(writes(lines)[0]).toContain('RG50(d)');
    expect(await rows()).toHaveLength(1);
    expect(clerk.ops()).not.toContain('createInvitation');
    expect(clerk.ops()).not.toContain('listInvitations');
  });

  it.each([
    ['a secondary address', { primaryEmail: OTHER, primaryVerified: true }],
    ['an unverified primary', { primaryEmail: EMAIL, primaryVerified: false }],
  ])('A3: --recover refuses %s', async (_label, account) => {
    clerk.accounts.push({ ...account, addresses: [EMAIL] });
    expect(await refusal(deps({ flags: [ADMIT_FLAG.recover] }))).toContain('A3');
    expect(await rows()).toHaveLength(0);
  });

  it('A3: --recover refuses a second matching account', async () => {
    clerk.accounts.push({ primaryEmail: EMAIL, primaryVerified: true, addresses: [EMAIL] });
    clerk.accounts.push({ primaryEmail: OTHER, primaryVerified: true, addresses: [EMAIL] });
    expect(await refusal(deps({ flags: [ADMIT_FLAG.recover] }))).toContain('A3');
    expect(await rows()).toHaveLength(0);
  });

  it('RG50(e): an expired admission writes nothing without --fresh', async () => {
    await admission(EMAIL, -1);
    expect(await refusal(deps())).toContain('RG50(e)');
    expect(clerk.calls).toEqual([]);
  });

  it('RG50(e): --fresh deletes the address’s invitations, sends a new one and replaces the row', async () => {
    await admission(EMAIL, -1);
    clerk.invite(EMAIL, 'expired', NOW.getTime() - 20 * DAY);
    const lines = await runAdmit(deps({ flags: [ADMIT_FLAG.fresh] }));
    expect(writes(lines)[0]).toContain('RG50(e)');
    const after = await rows();
    expect(after).toHaveLength(1);
    expect(after[0]!.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(clerk.invitations.map((i) => i.status)).toEqual(['pending']);
  });

  it('--fresh refuses a usable pending invitation (no second email)', async () => {
    await admission(EMAIL, -1);
    clerk.invite(EMAIL, 'pending', NOW.getTime() - DAY);
    expect(await refusal(deps({ flags: [ADMIT_FLAG.fresh] }))).toContain('second');
    expect(clerk.ops()).not.toContain('createInvitation');
    expect(clerk.ops()).not.toContain('deleteInvitation');
  });

  it('--fresh refuses when no expired admission stands', async () => {
    expect(await refusal(deps({ flags: [ADMIT_FLAG.fresh] }))).toContain('holds none');
    expect(clerk.calls).toEqual([]);
  });

  it('a join admission is never touched (RG48)', async () => {
    await admission(EMAIL, 7, await household());
    expect(await refusal(deps())).toContain('RG48');
    expect(clerk.calls).toEqual([]);
  });

  it.each([
    [
      'an accepted invitation with no account',
      () => clerk.invite(EMAIL, 'accepted', NOW.getTime()),
    ],
    [
      'two pending invitations',
      () => {
        clerk.invite(EMAIL, 'pending', NOW.getTime());
        clerk.invite(EMAIL, 'pending', NOW.getTime());
      },
    ],
    ['an unknown status', () => clerk.invite(EMAIL, 'paused', NOW.getTime())],
  ])('fails closed on %s', async (_label, arrange) => {
    arrange();
    expect(await refusal(deps())).toContain('fails closed');
    expect(await rows()).toHaveLength(0);
    expect(clerk.ops()).not.toContain('createInvitation');
  });
});

describe('RG49: a Clerk failure fails closed and prints nothing of it', () => {
  it.each(['findAccounts', 'listInvitations', 'createInvitation'])(
    'a failure in %s writes no admission and prints only a status and a code',
    async (op) => {
      clerk.failOn = op;
      const message = await refusal(deps());
      expect(message).toContain('status 403, code authorization_invalid');
      expect(await rows()).toHaveLength(0);
    },
  );

  it('a database failure prints a SQLSTATE and a constraint, never the address', async () => {
    const message = await refusal(
      deps({
        withLock: () => {
          throw Object.assign(new Error(`params: ${EMAIL}`), {
            cause: { code: '23514', constraint: 'admissions_email_shape_check', detail: EMAIL },
          });
        },
      }),
    );
    expect(message).toContain('23514 admissions_email_shape_check');
  });
});

describe('a dry run calls nothing at Clerk, in every mode (spec :461)', () => {
  it.each([[], [ADMIT_FLAG.recover], [ADMIT_FLAG.remove], [ADMIT_FLAG.purge]])(
    'flags %j',
    async (...flags) => {
      await runAdmit(deps({ apply: false, port: throwingPort, flags: flags.flat() }));
      expect(await rows()).toHaveLength(0);
    },
  );

  it('--fresh on a dry run reads the expired row and calls nothing', async () => {
    await admission(EMAIL, -1);
    await runAdmit(deps({ apply: false, port: throwingPort, flags: [ADMIT_FLAG.fresh] }));
    expect(await rows()).toHaveLength(1);
  });
});

describe('the key must match the target', () => {
  it.each([
    ['sk_live_ against the rehearsal host', 'sk_live_x', `postgres://u:p@${REHEARSAL_DB_HOST}/db`],
    ['sk_live_ against a local database', 'sk_live_x', LOCAL_URL],
    ['sk_test_ against production', 'sk_test_x', `postgres://u:p@${PROD_HOST}/db`],
    ['a key of neither shape', 'pk_test_x', LOCAL_URL],
    ['no key', undefined, LOCAL_URL],
  ])('refuses %s before any call', async (_label, key, url) => {
    expect(clerkKeyIssue(key, url)).not.toBeNull();
    await refusal(
      deps({ env: { email: EMAIL, clerkKey: key, targetUrl: url }, port: throwingPort }),
    );
    expect(await rows()).toHaveLength(0);
  });

  it.each([
    ['sk_live_ against production', 'sk_live_x', `postgres://u:p@${PROD_HOST}/db`],
    ['sk_test_ against a local database', 'sk_test_x', LOCAL_URL],
  ])('accepts %s', (_label, key, url) => {
    expect(clerkKeyIssue(key, url)).toBeNull();
  });
});

describe('the address and the modes', () => {
  it.each([undefined, '', 'no-at-sign', 'two words@example.test', 'café@example.test'])(
    'refuses ADMIT_EMAIL %j without echoing it',
    async (raw) => {
      const message = await refusal(
        deps({ env: { ...deps().env, email: raw }, port: throwingPort }),
      );
      if (raw) expect(message).not.toContain(raw);
    },
  );

  it('compares the address trimmed and lower-cased', async () => {
    await runAdmit(deps({ env: { ...deps().env, email: `  ${EMAIL.toUpperCase()} ` } }));
    expect((await rows())[0]!.email).toBe(EMAIL);
  });

  it('refuses two modes at once', async () => {
    expect(await refusal(deps({ flags: [ADMIT_FLAG.fresh, ADMIT_FLAG.remove] }))).toContain(
      '2 modes',
    );
    expect(clerk.calls).toEqual([]);
  });
});

describe('--remove', () => {
  it('deletes the address’s unused admission and every invitation for it, any status, exact match only', async () => {
    await admission(EMAIL, 7);
    clerk.invite(EMAIL, 'pending', NOW.getTime());
    clerk.invite(EMAIL, 'revoked', NOW.getTime());
    clerk.invite(OTHER, 'pending', NOW.getTime()); // a search hit for another address
    const lines = await runAdmit(deps({ flags: [ADMIT_FLAG.remove] }));
    expect(writes(lines)).toEqual([
      'deleted 2 invitation(s) and 1 unused admission(s) for the address',
    ]);
    expect(await rows()).toHaveLength(0);
    expect(clerk.invitations.map((i) => i.email)).toEqual([OTHER]);
  });

  it('a Clerk failure keeps the admission for a re-run', async () => {
    await admission(EMAIL, 7);
    clerk.invite(EMAIL, 'pending', NOW.getTime());
    clerk.failOn = 'deleteInvitation';
    expect(await refusal(deps({ flags: [ADMIT_FLAG.remove] }))).toContain('kept for a re-run');
    expect(await rows()).toHaveLength(1);
  });
});

describe('--purge (K13’s weekly run)', () => {
  const DUE = 'due@example.test';
  const RECENT = 'recent@example.test';
  const BESIDE = 'beside@example.test';
  const STRANDED = 'stranded@example.test';

  beforeEach(async () => {
    await admission(DUE, -31); // due: expired more than 30 days ago
    await admission(RECENT, -29); // expired, not yet due
    await admission(BESIDE, -40, await household()); // a due join admission…
    await admission(BESIDE, 7); // …beside a live create one
    await db.insert(schema.admissions).values({
      email: null,
      expiresAt: sql`now() - interval '60 days'`,
      usedAt: sql`now() - interval '70 days'`,
      usedClientId: crypto.randomUUID(),
      householdId: await household(),
    }); // used: never due
    clerk.invite(DUE, 'expired', NOW.getTime() - 50 * DAY);
    clerk.invite(DUE, 'revoked', NOW.getTime() - 50 * DAY);
    clerk.invite(BESIDE, 'pending', NOW.getTime());
    clerk.invite(STRANDED, 'pending', NOW.getTime());
  });

  it('deletes each due admission and its address’s invitations; keeps the rest', async () => {
    const lines = await runAdmit(
      deps({ flags: [ADMIT_FLAG.purge], env: { clerkKey: 'sk_test_x', targetUrl: LOCAL_URL } }),
    );
    expect(writes(lines)).toEqual([
      'purged 2 due admission(s) over 2 address(es); deleted 2 invitation(s)',
    ]);
    const left = await rows();
    expect(left.map((r) => r.email).sort()).toEqual([BESIDE, RECENT, null].sort());
    expect(clerk.invitations.map((i) => i.email).sort()).toEqual([BESIDE, STRANDED]);
    const notes = lines.filter(isNote).map((n) => n.note);
    expect(notes).toContain(
      'addresses whose invitations were kept for another unused admission: 1',
    );
    expect(notes.find((n) => n.startsWith('stranded'))).toContain(': 1;');
  });

  it('a Clerk failure stops the run with the address’s admission kept', async () => {
    clerk.failOn = 'deleteInvitation';
    const message = await refusal(
      deps({ flags: [ADMIT_FLAG.purge], env: { clerkKey: 'sk_test_x', targetUrl: LOCAL_URL } }),
    );
    expect(message).toContain('kept for a re-run');
    expect((await rows()).map((r) => r.email)).toContain(DUE);
  });

  it('a dry run counts, and --show-due-addresses prints only to a terminal outside CI', async () => {
    const dry = await runAdmit(
      deps({ apply: false, port: throwingPort, flags: [ADMIT_FLAG.purge] }),
    );
    expect(dry.filter(isNote)[0]!.note).toMatch(/^2 unused admission/);
    expect(printed).toEqual([]);

    const show = {
      apply: false,
      port: throwingPort,
      flags: [ADMIT_FLAG.purge, ADMIT_FLAG.showDueAddresses],
    };
    expect(await refusal(deps({ ...show, isTTY: false }))).toContain('interactive terminal');
    expect(await refusal(deps({ ...show, isTTY: true, env: { ci: 'true' } }))).toContain(
      'interactive terminal',
    );
    expect(printed).toEqual([]);

    await runAdmit(deps({ ...show, isTTY: true, env: {} }));
    expect(printed[0]).toBe(DUE_ADDRESSES_BEGIN);
    expect(printed.at(-1)).toBe(DUE_ADDRESSES_END);
    expect(printed.slice(1, -1).sort()).toEqual([BESIDE, DUE]);
  });

  it('--show-due-addresses refuses beside --apply, and outside --purge', async () => {
    printed = [];
    await refusal(deps({ isTTY: true, flags: [ADMIT_FLAG.purge, ADMIT_FLAG.showDueAddresses] }));
    await refusal(deps({ apply: false, isTTY: true, flags: [ADMIT_FLAG.showDueAddresses] }));
    expect(printed).toEqual([]);
  });
});
