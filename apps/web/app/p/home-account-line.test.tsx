// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** What the page reads: whether Clerk has keys, who is signed in, and the household state. */
const world = vi.hoisted(() => ({
  configured: true,
  address: null as string | null,
  state: 'none' as 'none' | 'member',
}));

vi.mock('next/navigation', () => ({ usePathname: () => '/p', useRouter: () => ({}) }));
vi.mock('@/lib/dal/session', () => ({ requireSession: vi.fn(async () => {}) }));
vi.mock('@/lib/clerk', () => ({ clerkIsConfigured: () => world.configured }));
// Without keys there is no `<ClerkProvider>`, and the real hooks throw. So do these.
vi.mock('@clerk/nextjs', () => {
  const needsProvider = () => {
    if (!world.configured) throw new Error('no <ClerkProvider>');
  };
  return {
    useUser: () => {
      needsProvider();
      const primary = world.address === null ? null : { emailAddress: world.address };
      return { user: primary ? { primaryEmailAddress: primary } : undefined };
    },
    useClerk: () => {
      needsProvider();
      return { loaded: true, signOut: vi.fn() };
    },
  };
});
vi.mock('@/lib/dal/profiles', () => ({
  listProfiles: vi.fn(async () => []),
  listHouseholdAthletes: vi.fn(async () => []),
}));
vi.mock('@/lib/dal/household', () => ({
  HOUSEHOLD_STATE: { none: 'none', member: 'member' },
  householdState: vi.fn(async () => ({ state: world.state })),
}));
vi.mock('@/lib/active-timezone', () => ({ getActiveLocalDay: vi.fn(async () => '2026-11-19') }));
vi.mock('@/lib/dal/program/reads', () => ({ getProgramsByAthlete: vi.fn(async () => new Map()) }));
vi.mock('@/components/theme/theme-toggle', () => ({ ThemeToggle: () => null }));
vi.mock('./add-athlete-tile', () => ({ AddAthleteTile: () => null }));

import { NO_HOUSEHOLD_COPY } from '@/components/onboarding/onboarding-copy';
import { SIGNED_IN_AS_EXAMPLE, SIGNED_IN_AS_ID } from '@/components/onboarding/signed-in-as-line';
import { SIGN_OUT_CONSEQUENCE_ID } from '@/components/profiles/sign-out';
import { SIGN_OUT_COPY } from '@/lib/constants';

import ProfilePickerPage from './page';

/** Not the example, so the two cannot be mistaken for each other. */
const LIVE_ADDRESS = 'live.account@example.com';

async function home(next: Partial<typeof world>) {
  Object.assign(world, { configured: true, address: null, state: 'none' }, next);
  render(await ProfilePickerPage());
  const signOut = screen.getByRole('button', { name: SIGN_OUT_COPY.action });
  return {
    line: document.getElementById(SIGNED_IN_AS_ID),
    describedBy: signOut.getAttribute('aria-describedby'),
  };
}

const page = () => document.body.textContent;

afterEach(cleanup);

describe('the account line Home picks', () => {
  it('no group, with Clerk keys: the live address, and never the example', async () => {
    const { line, describedBy } = await home({ address: LIVE_ADDRESS });
    expect(line?.textContent).toBe(`${NO_HOUSEHOLD_COPY.signedInAs} ${LIVE_ADDRESS}`);
    expect(page()).not.toContain(SIGNED_IN_AS_EXAMPLE);
    expect(describedBy).toBe(`${SIGNED_IN_AS_ID} ${SIGN_OUT_CONSEQUENCE_ID}`);
  });

  it('no group, with Clerk keys, before the address arrives: an empty line, not the example', async () => {
    const { line } = await home({ address: null });
    expect(line?.textContent).toBe('');
    expect(page()).not.toContain(SIGNED_IN_AS_EXAMPLE);
  });

  it('no group, without Clerk keys: the example stands in', async () => {
    const { line, describedBy } = await home({ configured: false });
    expect(line?.textContent).toBe(`${NO_HOUSEHOLD_COPY.signedInAs} ${SIGNED_IN_AS_EXAMPLE}`);
    expect(describedBy).toBe(`${SIGNED_IN_AS_ID} ${SIGN_OUT_CONSEQUENCE_ID}`);
  });

  it.each([true, false])(
    'a member (Clerk keys: %s): no account line, and Sign out does not point at one',
    async (configured) => {
      const { line, describedBy } = await home({
        configured,
        address: LIVE_ADDRESS,
        state: 'member',
      });
      expect(line).toBeNull();
      expect(page()).not.toContain(LIVE_ADDRESS);
      expect(page()).not.toContain(SIGNED_IN_AS_EXAMPLE);
      expect(describedBy).toBe(SIGN_OUT_CONSEQUENCE_ID);
    },
  );
});
