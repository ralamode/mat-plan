import { relative } from 'node:path';

import {
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  E2E_SESSION_BYPASS_USER,
  publicSetupRefusal,
  SETUP_PUBLIC_REFUSAL,
  SETUP_REFUSAL,
  SETUP_REFUSALS,
  type SetupRefusal,
} from '@mat-plan/shared';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * INTEGRATION TIER — `setupHouseholdAction` as a plain async function (chunk 2w PR 2w1; lane O's
 * plan `beta1-g1-5a-onboarding-and-ops.md`, item 7's tests). The REAL setup DAL runs
 * (`lib/dal/setup/setup.ts`); its edges are mocked: the session, the limiter, Clerk's Backend API
 * client and the two setup writers from `@mat-plan/db`.
 *
 * 🔴 **Clerk is mocked at its MODULE, and `fetch` throws on any call** (`docs/lessons.md` → "A
 * `fetch` stub installed after importing Clerk's backend SDK is never called"): `@clerk/backend`
 * binds `fetch` when it is imported, so a stub alone would be bypassed and the request would leave.
 * Here the SDK is never loaded, and the stub, installed in `vi.hoisted` before any import, fails
 * loudly if anything reaches the network anyway; `afterAll` asserts it was never called.
 *
 * ⚠️ **What this layer proves, and what it does not.** The writers are fakes over a small world
 * (`world` below), so these tests prove the ACTION's and the DAL's half: which address is compared,
 * that a member and a replay cost zero Clerk calls, that every writer word reaches the client as its
 * public word, and that nothing leaks to Sentry. That the writer refuses each state against a real
 * database, and that a member's call writes no row, is `db:verify`'s (`scripts/verify/setup.ts`)
 * and the concurrency runner's (`scripts/concurrency/setup.ts`).
 */

// Before any import: a `fetch` that throws, so a Clerk SDK that escaped its mock fails loudly.
const net = vi.hoisted(() => {
  const fetch = vi.fn(async (url: unknown) => {
    throw new Error(`setup-actions.test: unexpected network call to ${String(url)}`);
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch };
});

const boundaries = await vi.hoisted(() => import('@/test/action-boundaries'));
vi.mock('next/cache', () => boundaries.nextCache());
vi.mock('next/navigation', () => boundaries.nextNavigation());
vi.mock('@/lib/rate-limit', (importOriginal) => boundaries.rateLimit(importOriginal));
// The action's entry reads `sessionUserOrNull`; the DAL reads `getCurrentUser`. One principal.
vi.mock('@/lib/dal/session', () => ({
  sessionUserOrNull: vi.fn(async () => ({ userId: PRINCIPAL })),
  getCurrentUser: vi.fn(async () => ({ userId: PRINCIPAL })),
}));
// One of the six boundaries the matrices drive. Setup resolves no profile: a call is a finding.
vi.mock('@/lib/dal/profiles', () => ({ getProfileByPublicId: vi.fn(async () => null) }));
vi.mock('@/lib/dal/db', () => ({ db: { fake: 'db' } }));

/**
 * The caller's world, reset before every test (the matrices' rows included: a file-level
 * `beforeEach` runs before theirs). A row's `arrange` edits it.
 */
type FakeAddress = { id: string; emailAddress: string; status: string | null };
const world = vi.hoisted(() => ({
  /** A live membership: `setupAnswerWithoutClerk` answers `existed: true`. */
  member: false,
  /** The `clientId` this caller's own first setup used: a replay answers `existed: false`. */
  ownClientId: null as string | null,
  /** `clientId`s another household's setup used. */
  usedElsewhere: [] as string[],
  /** Admissions by stored (lower-cased) email. */
  admissions: {} as Record<string, 'create' | 'join' | 'expired' | 'used'>,
  /** What `users.getUser` answers, or the error it throws. */
  clerk: { addresses: [] as FakeAddress[], primaryId: null as string | null } as
    { addresses: FakeAddress[]; primaryId: string | null } | { throws: Error },
}));

/** The writers, as fakes over `world`. `normalizeAdmissionEmail` stays the real helper. */
vi.mock('@mat-plan/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mat-plan/db')>()),
  setupAnswerWithoutClerk: vi.fn(async (_db: unknown, args: { clientId: string }) => {
    if (world.ownClientId === args.clientId) return { ok: true, existed: false };
    if (world.member) return { ok: true, existed: true };
    return null;
  }),
  setupHousehold: vi.fn(
    async (
      _db: unknown,
      args: { verifiedPrimaryEmail: string | null; clientId: string },
    ): Promise<
      | { ok: true; existed: boolean }
      | { ok: false; reason: SetupRefusal | 'not_found' | 'statement_outdated' }
    > => {
      const standing =
        args.verifiedPrimaryEmail === null
          ? undefined
          : world.admissions[args.verifiedPrimaryEmail];
      if (world.usedElsewhere.includes(args.clientId)) {
        return standing === 'create'
          ? { ok: false, reason: 'not_found' }
          : { ok: false, reason: 'no_admission' };
      }
      if (standing === 'create') {
        // Stateful, as the real writer's commit is: the household now exists under this
        // `clientId`, so the same body sent again is answered by `setupAnswerWithoutClerk`
        // (`existed: false`, the replay) before any writer runs. `beforeEach` resets both.
        world.ownClientId = args.clientId;
        world.member = true;
        return { ok: true, existed: false };
      }
      if (standing === 'expired') return { ok: false, reason: 'admission_expired' };
      if (standing === 'used') return { ok: false, reason: 'admission_used' };
      return { ok: false, reason: 'no_admission' };
    },
  ),
}));

const clerk = vi.hoisted(() => {
  const getUser = vi.fn(async (id: string) => {
    if ('throws' in world.clerk) throw world.clerk.throws;
    return {
      id,
      primaryEmailAddressId: world.clerk.primaryId,
      emailAddresses: world.clerk.addresses.map((a) => ({
        id: a.id,
        emailAddress: a.emailAddress,
        verification: a.status === null ? null : { status: a.status },
      })),
      // What `getUser` also returns, and what must never leave the DAL's projection.
      firstName: 'Parent',
      lastName: 'One',
      imageUrl: 'https://img.example.invalid/parent.png',
    };
  });
  return { getUser, clerkClient: vi.fn(async () => ({ users: { getUser } })) };
});
vi.mock('@clerk/nextjs/server', () => ({ clerkClient: clerk.clerkClient, auth: vi.fn() }));

// A partial mock: the real wrapper runs (inert with no DSN); the three calls a leak would use are spies.
vi.mock('@sentry/nextjs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sentry/nextjs')>()),
  captureMessage: vi.fn(),
  captureException: vi.fn(),
  setUser: vi.fn(),
}));

import * as Sentry from '@sentry/nextjs';
import { revalidatePath } from 'next/cache';

import { setupAnswerWithoutClerk, setupHousehold } from '@mat-plan/db';

import { setupHouseholdForCaller } from '@/lib/dal/setup/setup';
import { describeActionMatrices, writer } from '@/test/action-matrix';
import { appSources, code, WEB_DIR } from '@/test/source-scan';

import * as actions from './setup-actions';
import { setupHouseholdAction } from './setup-actions';
import { ACTION_REGISTRY } from './setup-actions.registry';

const PRINCIPAL = E2E_SESSION_BYPASS_USER;
const PROFILE_ID = '019826b4-0000-7000-8000-000000000001';
const CLIENT_ID = '019826b4-0000-7000-8000-0000000000c1';
const OTHER_CLIENT_ID = '019826b4-0000-7000-8000-0000000000c2';
/** As the adult typed it at Clerk: mixed case, with a stray space. */
const PRIMARY = ' Parent.One@Example.com';
const STORED = 'parent.one@example.com';
const SECONDARY = 'second@example.com';
/** A Clerk-shaped id and message, which must never reach Sentry. */
const CLERK_ERROR_TEXT = 'Clerk says user_2NNEqL2nrIRdJ194ndJqAHwEfxC is rate limited (429)';

const body = (over: object = {}) => ({
  clientId: CLIENT_ID,
  name: 'The One family',
  audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
  ...over,
});
/** The valid body with one key gone, so a refusal can only be about that key. */
const bodyWithout = (key: 'name' | 'audienceStatement') =>
  Object.fromEntries(Object.entries(body()).filter(([k]) => k !== key));

/** A primary (`ea_1`) with `status`, and optionally a VERIFIED secondary (`ea_2`) listed first. */
function clerkUser(status: string | null, opts: { secondary?: boolean; primaryId?: null } = {}) {
  const addresses: FakeAddress[] = [{ id: 'ea_1', emailAddress: PRIMARY, status }];
  if (opts.secondary)
    addresses.unshift({ id: 'ea_2', emailAddress: SECONDARY, status: 'verified' });
  world.clerk = { addresses, primaryId: opts.primaryId === null ? null : 'ea_1' };
}

beforeEach(() => {
  vi.clearAllMocks();
  world.member = false;
  world.ownClientId = null;
  world.usedElsewhere = [];
  world.admissions = { [STORED]: 'create', [SECONDARY]: 'create' };
  clerkUser('verified');
});

afterAll(() => {
  // Over the whole file: nothing reached the network, and no event was ever identified.
  expect(net.fetch).not.toHaveBeenCalled();
  expect(Sentry.setUser).not.toHaveBeenCalled();
});

const NOT_LINKED = { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_linked } as const;

/**
 * 🔴 **The boundary matrices** (AGENTS.md → Backend / API PR rules): unauthenticated and
 * rate-limited for every action, and, setup being addressed by the caller's login
 * (`ACTION_SCOPE.principal`), the principal matrix's rows: each state the login can be in, and the
 * exact answer it gets (chunk 2w plan, 2w1's table row for `test/action-matrix.ts`).
 */
describeActionMatrices({
  testFile: import.meta.url,
  registry: ACTION_REGISTRY,
  profileId: PROFILE_ID,
  principal: PRINCIPAL,
  bindings: {
    setupHouseholdAction: {
      fn: setupHouseholdAction,
      // The real writer's replay (`setup-household.ts`: `setupAnswerWithoutClerk` inside its
      // transaction) answers the identical first result.
      writers: [writer(setupHousehold, { ok: true, existed: false })],
      invalid: {
        key: 'clientId',
        value: 'abc',
        answer: { ok: false, reason: SETUP_PUBLIC_REFUSAL.invalid },
      },
      // The fake above records the first setup, so the action's own pre-writer read answers the replay.
      replay: 'before-writer',
      principalRows: [
        {
          state: "another email's admission",
          arrange: () => {
            world.admissions = { 'someone.else@example.com': 'create' };
          },
          answer: NOT_LINKED,
        },
        {
          state: 'an unverified primary with a verified secondary that holds an admission',
          arrange: () => clerkUser('unverified', { secondary: true }),
          answer: NOT_LINKED,
        },
        {
          state: 'a join admission (RG48)',
          arrange: () => {
            world.admissions = { [STORED]: 'join' };
          },
          answer: NOT_LINKED,
        },
        {
          state: "another household's clientId, with a create admission",
          arrange: () => {
            world.usedElsewhere = [CLIENT_ID];
          },
          answer: { ok: false, reason: SETUP_PUBLIC_REFUSAL.not_found },
        },
        {
          state: 'a member calling again with another clientId',
          arrange: () => {
            world.member = true;
          },
          answer: { ok: true, existed: true },
          zeroWrites: true,
        },
        {
          state: 'a retry of its own first setup',
          arrange: () => {
            world.member = true;
            world.ownClientId = CLIENT_ID;
          },
          answer: { ok: true, existed: false },
          zeroWrites: true,
        },
        {
          state: 'Clerk failing',
          arrange: () => {
            world.clerk = { throws: new Error(CLERK_ERROR_TEXT) };
          },
          answer: { ok: false, reason: SETUP_PUBLIC_REFUSAL.retry },
          zeroWrites: true,
        },
      ],
    },
  },
  validBody: { setupHouseholdAction: body },
  module: actions,
  // The mocked modules this module's writers live in (DX-21: `action-pins.ts` → WRITER_FNS).
  writerModules: [{ setupAnswerWithoutClerk, setupHousehold }],
});

describe('setupHouseholdAction — the input', () => {
  it.each([
    ['no name', bodyWithout('name')],
    ['no 13+ statement (the box was never ticked)', bodyWithout('audienceStatement')],
    ['a 13+ statement that is not listed', body({ audienceStatement: 'v0' })],
    ['a 13+ statement sent as a bare tick', body({ audienceStatement: true })],
    ['a blank name', body({ name: '   ' })],
    ['a name with a line break inside', body({ name: 'The\nOnes' })],
    ['a clientId that is not a lower-case UUID', body({ clientId: 'abc' })],
    ['not an object', 'setup'],
  ])('refuses %s as invalid, before any read', async (_label, input) => {
    expect(await setupHouseholdAction(input)).toEqual({
      ok: false,
      reason: SETUP_PUBLIC_REFUSAL.invalid,
    });
    expect(setupAnswerWithoutClerk).not.toHaveBeenCalled();
    expect(clerk.getUser).not.toHaveBeenCalled();
    expect(setupHousehold).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('an email in the body is never the one compared: Clerk is the only source', async () => {
    world.admissions = { 'attacker@example.com': 'create' };
    const res = await setupHouseholdAction(body({ email: 'attacker@example.com' }));
    expect(res).toEqual(NOT_LINKED);
    expect(vi.mocked(setupHousehold).mock.calls[0]?.[1]).toMatchObject({
      verifiedPrimaryEmail: STORED,
    });
  });
});

describe('setupHouseholdAction — a member and a replay cost zero Clerk calls (5a item 2)', () => {
  it('a member answers existed: true with no getUser call and no write', async () => {
    world.member = true;
    expect(await setupHouseholdAction(body({ clientId: OTHER_CLIENT_ID }))).toEqual({
      ok: true,
      existed: true,
    });
    expect(clerk.clerkClient).not.toHaveBeenCalled();
    expect(clerk.getUser).not.toHaveBeenCalled();
    expect(setupHousehold).not.toHaveBeenCalled();
  });

  it('a replay answers the identical first result with no getUser call and no write', async () => {
    world.member = true;
    world.ownClientId = CLIENT_ID;
    expect(await setupHouseholdAction(body())).toEqual({ ok: true, existed: false });
    expect(clerk.getUser).not.toHaveBeenCalled();
    expect(setupHousehold).not.toHaveBeenCalled();
  });

  it('the no-Clerk answer is asked by the session principal and the clientId', async () => {
    await setupHouseholdAction(body());
    expect(vi.mocked(setupAnswerWithoutClerk).mock.calls[0]?.[1]).toEqual({
      clerkUserId: PRINCIPAL,
      clientId: CLIENT_ID,
    });
  });
});

describe('setupHouseholdAction — the identity is the verified PRIMARY address (5a item 1)', () => {
  const comparedEmail = () => vi.mocked(setupHousehold).mock.calls[0]?.[1].verifiedPrimaryEmail;

  it('a verified primary matches the stored lower-cased email, case-insensitively', async () => {
    expect(await setupHouseholdAction(body())).toEqual({ ok: true, existed: false });
    expect(clerk.getUser).toHaveBeenCalledExactlyOnceWith(PRINCIPAL);
    expect(comparedEmail()).toBe(STORED);
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith('/', 'layout');
  });

  it('the writer is handed the principal, the clientId, the name and the ticked statement, and nothing of the User', async () => {
    await setupHouseholdAction(body());
    expect(vi.mocked(setupHousehold).mock.calls[0]?.[1]).toEqual({
      clerkUserId: PRINCIPAL,
      verifiedPrimaryEmail: STORED,
      clientId: CLIENT_ID,
      name: 'The One family',
      audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
    });
  });

  it('the DAL hands on the version it was given, never the current one it could look up', async () => {
    // Past the action's schema and the type: a DAL that filled the version in itself would record a
    // statement nobody was shown.
    await setupHouseholdForCaller(body({ audienceStatement: 'v0' }) as never);
    expect(vi.mocked(setupHousehold).mock.calls[0]?.[1]).toMatchObject({ audienceStatement: 'v0' });
  });

  it('the primary is found by its id, never as emailAddresses[0]', async () => {
    // A verified secondary is listed FIRST; the primary (second) is verified and is the one used.
    clerkUser('verified', { secondary: true });
    await setupHouseholdAction(body());
    expect(comparedEmail()).toBe(STORED);
  });

  it('an unverified primary with a verified secondary refuses, and compares no address', async () => {
    clerkUser('unverified', { secondary: true });
    expect(await setupHouseholdAction(body())).toEqual(NOT_LINKED);
    expect(comparedEmail()).toBeNull();
  });

  it('a null primary refuses', async () => {
    clerkUser('verified', { secondary: true, primaryId: null });
    expect(await setupHouseholdAction(body())).toEqual(NOT_LINKED);
    expect(comparedEmail()).toBeNull();
  });

  it('a primary whose verification is null refuses', async () => {
    clerkUser(null, { secondary: true });
    expect(await setupHouseholdAction(body())).toEqual(NOT_LINKED);
    expect(comparedEmail()).toBeNull();
  });

  it.each(['transferable', 'expired', 'failed', 'unverified'])(
    'a primary whose status is %s refuses',
    async (status) => {
      clerkUser(status);
      expect(await setupHouseholdAction(body())).toEqual(NOT_LINKED);
      expect(comparedEmail()).toBeNull();
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );
});

describe('setupHouseholdAction — Clerk failing answers retry, and Sentry learns only a word (5a item 5)', () => {
  it.each([
    ['a throw', new Error(CLERK_ERROR_TEXT)],
    ['a 429', Object.assign(new Error(CLERK_ERROR_TEXT), { status: 429 })],
    ['a 5xx', Object.assign(new Error(CLERK_ERROR_TEXT), { status: 503 })],
    ['a 404', Object.assign(new Error(CLERK_ERROR_TEXT), { status: 404 })],
  ])('%s answers retry and writes nothing', async (_label, error) => {
    world.clerk = { throws: error };
    expect(await setupHouseholdAction(body())).toEqual({
      ok: false,
      reason: SETUP_PUBLIC_REFUSAL.retry,
    });
    expect(setupHousehold).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('no answer for 5 seconds answers retry, and a late one writes nothing', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const user = await clerk.getUser(PRINCIPAL);
      let answerLate: () => void = () => {};
      clerk.getUser.mockReturnValueOnce(
        new Promise((resolve) => (answerLate = () => resolve(user))),
      );
      const answer = setupHouseholdAction(body());
      await vi.advanceTimersByTimeAsync(5_000);
      expect(await answer).toEqual({ ok: false, reason: SETUP_PUBLIC_REFUSAL.retry });
      answerLate();
      await vi.advanceTimersByTimeAsync(0);
      expect(setupHousehold).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('its report is the fixed tag alone, and carries no Clerk text', async () => {
    // A fresh module graph: the report is once per process, and earlier tests may have spent it.
    vi.resetModules();
    const fresh = await import('./setup-actions');
    const SentryFresh = await import('@sentry/nextjs');
    world.clerk = { throws: new Error(CLERK_ERROR_TEXT) };
    await fresh.setupHouseholdAction(body());

    const calls = vi.mocked(SentryFresh.captureMessage).mock.calls;
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[1]).toMatchObject({ tags: { setup_outcome: 'clerk_unavailable' } });
    const sent = JSON.stringify(calls);
    expect(sent).not.toContain('user_2NNEqL2nrIRdJ194ndJqAHwEfxC');
    expect(sent).not.toContain('rate limited');
    expect(sent).not.toContain(PRINCIPAL);
    expect(SentryFresh.captureException).not.toHaveBeenCalled();
  });
});

describe('setupHouseholdAction — the client hears only public words (K12, O1)', () => {
  it.each(SETUP_REFUSALS)(
    'the writer word %s reaches the client as its public word',
    async (word) => {
      vi.mocked(setupHousehold).mockResolvedValueOnce({ ok: false, reason: word });
      const res = await setupHouseholdAction(body());
      expect(res).toEqual({ ok: false, reason: publicSetupRefusal(word) });
      expect(res).not.toEqual({ ok: false, reason: word });
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  it.each(SETUP_REFUSALS)(
    'the writer word %s is reported by its tag, with no email',
    async (word) => {
      vi.mocked(setupHousehold).mockResolvedValueOnce({ ok: false, reason: word });
      await setupHouseholdAction(body());
      const calls = vi.mocked(Sentry.captureMessage).mock.calls;
      expect(calls).toHaveLength(1);
      expect(calls[0]?.[1]).toMatchObject({ tags: { setup_outcome: word } });
      expect(JSON.stringify(calls)).not.toMatch(/@|parent|user_/i);
    },
  );

  it('a join admission is reported as no_admission: no new word (RG48)', async () => {
    world.admissions = { [STORED]: 'join' };
    await setupHouseholdAction(body());
    expect(vi.mocked(Sentry.captureMessage).mock.calls[0]?.[1]).toMatchObject({
      tags: { setup_outcome: SETUP_REFUSAL.no_admission },
    });
  });

  it('not_found passes as itself', async () => {
    vi.mocked(setupHousehold).mockResolvedValueOnce({ ok: false, reason: 'not_found' });
    expect(await setupHouseholdAction(body())).toEqual({
      ok: false,
      reason: SETUP_PUBLIC_REFUSAL.not_found,
    });
  });

  it('statement_outdated passes as itself, is not reported, and revalidates nothing', async () => {
    vi.mocked(setupHousehold).mockResolvedValueOnce({ ok: false, reason: 'statement_outdated' });
    expect(await setupHouseholdAction(body())).toEqual({
      ok: false,
      reason: SETUP_PUBLIC_REFUSAL.statement_outdated,
    });
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('a success is built field by field: nothing else a writer returns reaches the client', async () => {
    vi.mocked(setupHousehold).mockResolvedValueOnce({
      ok: true,
      existed: false,
      householdId: 7,
      email: STORED,
    } as never);
    expect(await setupHouseholdAction(body())).toEqual({ ok: true, existed: false });
  });
});

/**
 * **One page serves this action** (chunk 2w PR 2w3): the landing, which mounts the setup screen and
 * hands it the action as a prop. A second importer puts the action in another route's manifest, so
 * it is a reviewed change to this list. Read from disk, not from git, so an uncommitted importer
 * fails too; `test/program-imports.test.ts` pins the same on the resolved import graph.
 */
describe('only the landing imports the setup action module', () => {
  const IMPORTS_IT =
    /from\s+['"][^'"]*\/setup-actions['"]|import\(\s*['"][^'"]*\/setup-actions['"]/;

  it('reads real sources (an empty scan would pass for ever)', () => {
    expect(appSources().length).toBeGreaterThan(50);
    expect(IMPORTS_IT.test("import { x } from '@/app/setup-actions';")).toBe(true);
    expect(IMPORTS_IT.test("import { x } from './setup-actions.registry';")).toBe(false);
  });

  it('no non-test file under apps/web but app/p/page.tsx imports it', () => {
    const importers = appSources()
      .filter((f) => IMPORTS_IT.test(code(f)))
      .map((f) => relative(WEB_DIR, f));
    expect(importers).toEqual(['app/p/page.tsx']);
  });
});
