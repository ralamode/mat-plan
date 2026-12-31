import { createHash } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { schema } from '../../src/client';
import { joinAdmissionValues } from '../verify/test-database';
import { asNodePg, createPglite, migratePglite } from '../verify/test-database';
import {
  ADMIT_DAYS,
  ADMIT_FLAG,
  DUE_ADDRESSES_BEGIN,
  DUE_ADDRESSES_END,
  TARGET_UNSET,
  clerkKeyIssue,
  runAdmit,
  type AdmitDeps,
} from './admit';
import { REHEARSAL_DB_HOST } from './erasure-gates';
import { CANARY_EMAIL, CANARY_ID, FakeClerk } from './fake-clerk';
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
const LOCAL_URL = 'postgres://u:p@localhost:5432/mat_plan';
const DAY = 86_400_000;
const NOW = new Date();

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
    ...(householdId === null ? {} : await joinAdmissionValues(db, householdId)),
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

  it('V2: --fresh over a usable pending invitation replaces the expired row and sends no second email', async () => {
    await admission(EMAIL, -1);
    const createdAt = NOW.getTime() - DAY;
    clerk.invite(EMAIL, 'pending', createdAt);
    const lines = await runAdmit(deps({ flags: [ADMIT_FLAG.fresh] }));
    expect(writes(lines)[0]).toContain(
      'replaced 1 expired create admission for a matching pending',
    );
    expect(clerk.ops()).not.toContain('createInvitation');
    expect(clerk.ops()).not.toContain('deleteInvitation');
    const after = await rows();
    expect(after).toHaveLength(1);
    expect(after[0]!.expiresAt.getTime()).toBe(createdAt + ADMIT_DAYS * DAY);
  });

  it('V2: a --fresh that sent and then failed to write is finished by --fresh again, with no second email', async () => {
    await admission(EMAIL, -1);
    clerk.invite(EMAIL, 'expired', NOW.getTime() - 20 * DAY);
    let failWrite = true;
    const failingLock: AdmitDeps['withLock'] = (fn) =>
      fn(db, async () => {
        if (failWrite) {
          failWrite = false;
          throw Object.assign(new Error(`params: ${EMAIL}`), {
            cause: { code: '57014', constraint: undefined, detail: EMAIL },
          });
        }
      });
    const message = await refusal(deps({ flags: [ADMIT_FLAG.fresh], withLock: failingLock }));
    expect(message).toContain('1 invitation(s) sent');
    expect(message).toContain('no admission written');
    expect(clerk.ops().filter((o) => o === 'createInvitation')).toHaveLength(1);

    clerk.calls = [];
    const lines = await runAdmit(deps({ flags: [ADMIT_FLAG.fresh] }));
    expect(writes(lines)[0]).toContain(
      'replaced 1 expired create admission for a matching pending',
    );
    expect(clerk.ops()).not.toContain('createInvitation');
    const after = await rows();
    expect(after).toHaveLength(1);
    expect(after[0]!.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('V2: an expired admission and an exact account: --recover replaces the row and sends nothing', async () => {
    await admission(EMAIL, -1);
    clerk.accounts.push({ primaryEmail: EMAIL, primaryVerified: true, addresses: [EMAIL] });
    const lines = await runAdmit(deps({ flags: [ADMIT_FLAG.recover] }));
    expect(writes(lines)[0]).toContain('replaced 1 expired create admission');
    expect(clerk.ops()).not.toContain('createInvitation');
    const after = await rows();
    expect(after).toHaveLength(1);
    expect(after[0]!.expiresAt.getTime()).toBeGreaterThan(Date.now());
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

  it('V4: a database failure after the send says the invitation went out', async () => {
    const failWrite: AdmitDeps['withLock'] = (fn) =>
      fn(db, async () => {
        throw Object.assign(new Error(`params: ${EMAIL}`), {
          cause: { code: '23514', constraint: 'admissions_email_shape_check', detail: EMAIL },
        });
      });
    const message = await refusal(deps({ withLock: failWrite }));
    expect(message).toBe(
      'admit failed after 1 invitation(s) sent, 0 invitation(s) deleted, 0 admission(s) deleted, ' +
        'no admission written: 23514 admissions_email_shape_check',
    );
  });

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

// The runner falls back to DATABASE_URL when DATABASE_URL_UNPOOLED is unset; --apply never does.
// So a dry run reading with no direct string could show another database than the one --apply
// acts on (sheet row from #1114's db-safety re-check). Every mode refuses, before any read.
describe('a dry run reads the direct string only, as --apply does', () => {
  it.each([
    [[], undefined],
    [[ADMIT_FLAG.fresh], undefined],
    [[ADMIT_FLAG.recover], ''],
    [[ADMIT_FLAG.remove], undefined],
    [[ADMIT_FLAG.purge], undefined],
    [[ADMIT_FLAG.purge, ADMIT_FLAG.showDueAddresses], ''],
  ])('flags %j with the target %j refuse, reading nothing', async (flags, targetUrl) => {
    const reads = new Proxy(db, {
      get() {
        throw new Error('a dry run with no direct string read the database');
      },
    });
    const message = await refusal(
      deps({
        apply: false,
        flags,
        port: throwingPort,
        isTTY: true,
        reads,
        env: { email: EMAIL, targetUrl },
      }),
    );
    expect(message).toBe(TARGET_UNSET);
    expect(printed).toEqual([]);
  });

  it('--apply names the missing target before the missing key, address or PURGE_AS_OF', async () => {
    for (const flags of [[], [ADMIT_FLAG.purge]]) {
      const message = await refusal(deps({ flags, port: throwingPort, env: {} }));
      expect(message).toBe(TARGET_UNSET);
    }
    expect(await rows()).toHaveLength(0);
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
    ['sk_live_ against production', 'sk_live_x', `postgres://u:p@${PROD_HOST}/db?sslmode=require`],
    ['sk_test_ against a local database', 'sk_test_x', LOCAL_URL],
    [
      'sk_test_ against a well-formed remote that is not production',
      'sk_test_x',
      'postgres://u:p@ep-dev.example.test:5432/db?sslmode=require',
    ],
    [
      'sk_test_ against the rehearsal host',
      'sk_test_x',
      `postgres://u:p@${REHEARSAL_DB_HOST}:5432/db?sslmode=require`,
    ],
  ])('accepts %s', (_label, key, url) => {
    expect(clerkKeyIssue(key, url)).toBeNull();
  });

  // V1: what `pg` dials, not only the URL's host, decides. Each refuses before any call.
  const pooled = PROD_HOST.replace(/^([^.]+)/, '$1-pooler');
  it.each([
    [
      'sk_live_ through ?host= to production',
      'sk_live_x',
      `postgres://u:p@localhost/db?host=${PROD_HOST}&sslmode=require`,
    ],
    [
      'sk_live_ through ?%68ost=',
      'sk_live_x',
      `postgres://u:p@${PROD_HOST}/db?%68ost=localhost&sslmode=require`,
    ],
    [
      'sk_live_ against production with ?host= elsewhere',
      'sk_live_x',
      `postgres://u:p@${PROD_HOST}/db?host=elsewhere.test&sslmode=require`,
    ],
    [
      'sk_live_ against the pooled host',
      'sk_live_x',
      `postgres://u:p@${pooled}/db?sslmode=require`,
    ],
    [
      'sk_live_ against a trailing dot',
      'sk_live_x',
      `postgres://u:p@${PROD_HOST}./db?sslmode=require`,
    ],
    ['sk_live_ without TLS', 'sk_live_x', `postgres://u:p@${PROD_HOST}/db`],
    [
      'sk_test_ against the pooled host',
      'sk_test_x',
      `postgres://u:p@${pooled}/db?sslmode=require`,
    ],
    [
      'sk_test_ against a trailing dot',
      'sk_test_x',
      `postgres://u:p@${PROD_HOST}./db?sslmode=require`,
    ],
    [
      'sk_test_ through ?host= to production',
      'sk_test_x',
      `postgres://u:p@localhost/db?host=${PROD_HOST}`,
    ],
    [
      'sk_test_ through ?%68ost= to production',
      'sk_test_x',
      `postgres://u:p@localhost/db?%68ost=${PROD_HOST}`,
    ],
    ['sk_test_ against a hostless URL', 'sk_test_x', 'postgres:///db?sslmode=require'],
    ['sk_test_ against a remote without TLS', 'sk_test_x', 'postgres://u:p@ep-dev.example.test/db'],
    ['no target (DATABASE_URL_UNPOOLED unset)', 'sk_test_x', undefined],
  ])('V1: refuses %s', async (_label, key, url) => {
    expect(clerkKeyIssue(key, url)).not.toBeNull();
    expect(clerkKeyIssue(key, url)).toMatch(/; nothing done$/);
    await refusal(
      deps({ env: { email: EMAIL, clerkKey: key, targetUrl: url }, port: throwingPort }),
    );
    expect(await rows()).toHaveLength(0);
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

  it('a plain admit refuses an address with no dot in its domain, calling Clerk nothing', async () => {
    const message = await refusal(
      deps({ env: { ...deps().env, email: 'parent@example' }, port: throwingPort }),
    );
    expect(message).toContain('domain needs a dot between two names');
    expect(message).not.toContain('parent@example');
    expect(await rows()).toHaveLength(0);
  });

  it('--remove still takes an address with no dot in its domain, stored before that rule', async () => {
    await admission('parent@example', 7);
    clerk.invite('parent@example', 'pending', NOW.getTime());
    const lines = await runAdmit(
      deps({ flags: [ADMIT_FLAG.remove], env: { ...deps().env, email: 'parent@example' } }),
    );
    expect(writes(lines)).toEqual([
      'deleted 1 invitation(s) and 1 unused admission(s) for the address',
    ]);
    expect(await rows()).toHaveLength(0);
  });

  it.each([ADMIT_FLAG.fresh, ADMIT_FLAG.recover])(
    '%s still replaces an expired admission for an address with no dot in its domain',
    async (flag) => {
      const old = 'parent@example';
      await admission(old, -1);
      if (flag === ADMIT_FLAG.recover) {
        clerk.accounts.push({ primaryEmail: old, primaryVerified: true, addresses: [old] });
      }
      await runAdmit(deps({ flags: [flag], env: { ...deps().env, email: old } }));
      const [row] = await rows();
      expect(row!.expiresAt.getTime()).toBeGreaterThan(Date.now());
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

  it('an invitation for the address with no id fails closed before any delete', async () => {
    await admission(EMAIL, 7);
    clerk.invite(EMAIL, 'pending', NOW.getTime());
    clerk.invitations.push({
      id: '',
      email: EMAIL,
      status: 'expired',
      revoked: false,
      createdAt: 1,
    });
    expect(await refusal(deps({ flags: [ADMIT_FLAG.remove] }))).toContain('no id');
    expect(clerk.ops()).not.toContain('deleteInvitation');
    expect(await rows()).toHaveLength(1);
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
  const PURGE_ENV = (asOf = new Date(Date.now() - 1000)) => ({
    clerkKey: 'sk_test_x',
    targetUrl: LOCAL_URL,
    purgeAsOf: asOf.toISOString(),
  });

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
    const lines = await runAdmit(deps({ flags: [ADMIT_FLAG.purge], env: PURGE_ENV() }));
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
    const message = await refusal(deps({ flags: [ADMIT_FLAG.purge], env: PURGE_ENV() }));
    expect(message).toContain('kept for a re-run');
    expect((await rows()).map((r) => r.email)).toContain(DUE);
  });

  it('a dry run counts, and --show-due-addresses prints only to a terminal outside CI', async () => {
    const dry = await runAdmit(
      deps({ apply: false, port: throwingPort, flags: [ADMIT_FLAG.purge] }),
    );
    expect(dry.filter(isNote)[0]!.note).toMatch(
      /^2 unused admission\(s\) are due: 1 admitted by the operator .* and 1 group invite/,
    );
    expect(printed).toEqual([]);

    const show = {
      apply: false,
      port: throwingPort,
      flags: [ADMIT_FLAG.purge, ADMIT_FLAG.showDueAddresses],
    };
    expect(await refusal(deps({ ...show, isTTY: false }))).toContain('interactive terminal');
    expect(
      await refusal(deps({ ...show, isTTY: true, env: { targetUrl: LOCAL_URL, ci: 'true' } })),
    ).toContain('interactive terminal');
    expect(printed).toEqual([]);

    const DUE_TOO = 'due-too@example.test';
    await admission(DUE_TOO, -33);
    await runAdmit(deps({ ...show, isTTY: true, env: { targetUrl: LOCAL_URL } }));
    expect(printed[0]).toBe(DUE_ADDRESSES_BEGIN);
    expect(printed.at(-1)).toBe(DUE_ADDRESSES_END);
    // BESIDE is a due invite: counted above, its address never printed (JOIN-1, J4).
    expect(printed.slice(1, -1).sort()).toEqual([DUE_TOO, DUE]);
  });

  it('V3: the dry run prints its instant, and --apply deletes only what was due then', async () => {
    const dry = await runAdmit(
      deps({ apply: false, port: throwingPort, flags: [ADMIT_FLAG.purge] }),
    );
    const asOfNote = dry.filter(isNote).find((n) => n.note.startsWith('as of '))!.note;
    expect(asOfNote).toMatch(/^as of \d{4}-\d{2}-\d{2}T[\d:.]+Z: set PURGE_AS_OF/);
    // Two days earlier, DUE (expired 31 days ago) was not yet due: nothing is deleted.
    const lines = await runAdmit(
      deps({ flags: [ADMIT_FLAG.purge], env: PURGE_ENV(new Date(Date.now() - 2 * DAY)) }),
    );
    expect(writes(lines)[0]).toMatch(/^purged 1 due admission/); // BESIDE's join row, 40 days
    expect((await rows()).map((r) => r.email)).toContain(DUE);
  });

  it.each([
    ['missing', undefined],
    ['unparseable', 'last tuesday'],
    ['in another spelling', '2026-12-01T00:00:00Z'],
    ['later than the database clock', new Date(Date.now() + 3_600_000).toISOString()],
  ])('V3: --purge --apply refuses PURGE_AS_OF %s', async (_label, purgeAsOf) => {
    const message = await refusal(
      deps({ flags: [ADMIT_FLAG.purge], env: { ...PURGE_ENV(), purgeAsOf } }),
    );
    expect(message).toContain('PURGE_AS_OF');
    expect(clerk.ops()).not.toContain('deleteInvitation');
    expect(await rows()).toHaveLength(5);
  });

  it('V4: a database failure at address 2 says what the run already deleted', async () => {
    let writesSeen = 0;
    const failSecond: AdmitDeps['withLock'] = (fn) =>
      fn(db, async () => {
        writesSeen += 1;
        if (writesSeen === 2) {
          throw Object.assign(new Error(`params: ${CANARY_EMAIL}`), {
            cause: { code: '57014', detail: CANARY_EMAIL },
          });
        }
      });
    const message = await refusal(
      deps({ flags: [ADMIT_FLAG.purge], env: PURGE_ENV(), withLock: failSecond }),
    );
    expect(message).toMatch(/^admit failed after /);
    expect(message).toContain('1 admission(s) deleted');
    expect(message).toContain('stopped at address 2 of 2');
    expect(message).toContain('57014');
    expect(message).not.toContain('nothing committed');
  });

  it('V4: a failed stranded read is a note after the purge, never a failure', async () => {
    clerk.failOn = 'listPendingInvitations';
    const lines = await runAdmit(deps({ flags: [ADMIT_FLAG.purge], env: PURGE_ENV() }));
    expect(writes(lines)[0]).toMatch(/^purged 2 due admission/);
    expect(lines.filter(isNote).map((n) => n.note)).toContain(
      'stranded count unavailable (403, authorization_invalid)',
    );
  });

  it('--show-due-addresses refuses beside --apply, and outside --purge', async () => {
    printed = [];
    await refusal(deps({ isTTY: true, flags: [ADMIT_FLAG.purge, ADMIT_FLAG.showDueAddresses] }));
    await refusal(deps({ apply: false, isTTY: true, flags: [ADMIT_FLAG.showDueAddresses] }));
    expect(printed).toEqual([]);
  });
});
