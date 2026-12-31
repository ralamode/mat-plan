import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The setup screen resolver, `getSetupEligibility` (chunk 2w PR 2w1, for 2w3; D8, lane O's plan
 * items 3-5). The write path is proved through the action (`app/setup-actions.test.ts`); this file
 * proves the resolver's own order: no Clerk call for no session or a member, Clerk failing is "not
 * linked yet", and the answer is the one predicate asked with the verified primary address.
 *
 * ⚠️ `cache()` is not exercised here: outside a render React's `cache()` calls straight through
 * (`docs/lessons.md` → Next.js 16), so "one render, one Clerk call" is the wrapper's, by
 * construction, not something a node test can observe.
 */

const net = vi.hoisted(() => {
  const fetch = vi.fn(async (url: unknown) => {
    throw new Error(`setup.test: unexpected network call to ${String(url)}`);
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch };
});

const state = vi.hoisted(() => ({
  principal: 'user_resolverPrincipal' as string | null,
  memberships: [] as unknown[],
  clerk: { primaryStatus: 'verified' as string | null } as
    { primaryStatus: string | null } | { throws: Error },
}));

vi.mock('../db', () => ({ db: { fake: 'db' } }));
vi.mock('../session', () => ({
  getCurrentUser: vi.fn(async () => (state.principal ? { userId: state.principal } : null)),
}));
vi.mock('../household', () => ({
  getHouseholdScope: vi.fn(async () => (state.memberships.length > 0 ? { scope: 'fake' } : null)),
}));
vi.mock('@mat-plan/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mat-plan/db')>()),
  holdsEligibleCreateAdmission: vi.fn(
    async (_db: unknown, email: string | null) => email === 'parent.one@example.com',
  ),
}));
const clerk = vi.hoisted(() => {
  const getUser = vi.fn(async () => {
    if ('throws' in state.clerk) throw state.clerk.throws;
    const status = state.clerk.primaryStatus;
    return {
      primaryEmailAddressId: 'ea_1',
      emailAddresses: [
        { id: 'ea_2', emailAddress: 'second@example.com', verification: { status: 'verified' } },
        {
          id: 'ea_1',
          emailAddress: 'Parent.One@Example.com',
          verification: status === null ? null : { status },
        },
      ],
    };
  });
  return { getUser, clerkClient: vi.fn(async () => ({ users: { getUser } })) };
});
vi.mock('@clerk/nextjs/server', () => ({ clerkClient: clerk.clerkClient, auth: vi.fn() }));
vi.mock('@sentry/nextjs', () => ({ captureMessage: vi.fn(), setUser: vi.fn() }));

import * as Sentry from '@sentry/nextjs';

import { holdsEligibleCreateAdmission } from '@mat-plan/db';

import { getSetupEligibility } from './setup';

beforeEach(() => {
  vi.clearAllMocks();
  state.principal = 'user_resolverPrincipal';
  state.memberships = [];
  state.clerk = { primaryStatus: 'verified' };
});

describe('getSetupEligibility — who may be shown setup', () => {
  it('no session: ineligible, and nothing read', async () => {
    state.principal = null;
    expect(await getSetupEligibility()).toEqual({ eligible: false });
    expect(clerk.getUser).not.toHaveBeenCalled();
    expect(holdsEligibleCreateAdmission).not.toHaveBeenCalled();
  });

  it('a member: ineligible, with zero Clerk calls (the cost rule, 5a item 4)', async () => {
    state.memberships = [{ householdId: 1, role: 'owner' }];
    expect(await getSetupEligibility()).toEqual({ eligible: false });
    expect(clerk.clerkClient).not.toHaveBeenCalled();
    expect(clerk.getUser).not.toHaveBeenCalled();
  });

  it('a verified primary holding a create admission: eligible, through the one predicate', async () => {
    expect(await getSetupEligibility()).toEqual({ eligible: true });
    expect(vi.mocked(holdsEligibleCreateAdmission).mock.calls[0]?.[1]).toBe(
      'parent.one@example.com',
    );
  });

  it.each(['unverified', 'transferable', 'expired', 'failed', null])(
    'a primary whose verification is %s asks the predicate with no address',
    async (status) => {
      state.clerk = { primaryStatus: status };
      expect(await getSetupEligibility()).toEqual({ eligible: false });
      expect(vi.mocked(holdsEligibleCreateAdmission).mock.calls[0]?.[1]).toBeNull();
    },
  );

  it('Clerk failing: "not linked yet", with a fixed tag and no Clerk text', async () => {
    state.clerk = { throws: new Error('user_resolverPrincipal: 503 from Clerk') };
    expect(await getSetupEligibility()).toEqual({ eligible: false });
    expect(holdsEligibleCreateAdmission).not.toHaveBeenCalled();
    const sent = JSON.stringify(vi.mocked(Sentry.captureMessage).mock.calls);
    expect(sent).toContain('clerk_unavailable');
    expect(sent).not.toContain('user_resolverPrincipal');
    expect(sent).not.toContain('503');
  });

  it('answers a DTO: a boolean, never an address', async () => {
    const answer = await getSetupEligibility();
    expect(Object.keys(answer)).toEqual(['eligible']);
    expect(JSON.stringify(answer)).not.toContain('@');
    expect(Sentry.setUser).not.toHaveBeenCalled();
    expect(net.fetch).not.toHaveBeenCalled();
  });
});

describe('getSetupEligibility — Clerk not answering', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => void vi.useRealTimers());

  /** The answer once it has settled, so a test can say it had not yet. */
  function ask() {
    const asked: { answer?: unknown } = {};
    void getSetupEligibility().then((answer) => (asked.answer = answer));
    return asked;
  }

  it.each([
    ['the user read', () => clerk.getUser.mockReturnValueOnce(new Promise<never>(() => {}))],
    ['the client', () => clerk.clerkClient.mockReturnValueOnce(new Promise<never>(() => {}))],
  ])('%s never answers: "not linked yet" at 5 seconds, not before', async (_label, stall) => {
    stall();
    const asked = ask();
    await vi.advanceTimersByTimeAsync(4_999);
    expect(asked.answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(asked.answer).toEqual({ eligible: false });
    expect(holdsEligibleCreateAdmission).not.toHaveBeenCalled();
  });

  it('an error that arrives after the limit is dropped, never an unhandled rejection', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      let fail: (error: Error) => void = () => {};
      clerk.getUser.mockReturnValueOnce(new Promise<never>((_resolve, reject) => (fail = reject)));
      const asked = ask();
      await vi.advanceTimersByTimeAsync(5_000);
      fail(new Error('user_resolverPrincipal: late 503 from Clerk'));
      // Node reports an unhandled rejection after the microtasks, so wait one real turn.
      await new Promise((resolve) => setImmediate(resolve));
      expect(asked.answer).toEqual({ eligible: false });
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it.each([
    [5_000, 0],
    [4_999, 1],
  ])('a client that is ready at %i ms leads to %i reads of the user', async (ms, reads) => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      let ready: () => void = () => {};
      const late = new Promise<{ users: { getUser: typeof clerk.getUser } }>(
        (resolve) => (ready = () => resolve({ users: { getUser: clerk.getUser } })),
      );
      clerk.clerkClient.mockReturnValueOnce(late);
      const asked = ask();
      await vi.advanceTimersByTimeAsync(ms);
      ready();
      await new Promise((resolve) => setImmediate(resolve));
      expect(clerk.getUser).toHaveBeenCalledTimes(reads);
      expect(asked.answer).toEqual({ eligible: reads === 1 });
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('an answer in time leaves no timer running', async () => {
    expect(await getSetupEligibility()).toEqual({ eligible: true });
    expect(vi.getTimerCount()).toBe(0);
  });
});
