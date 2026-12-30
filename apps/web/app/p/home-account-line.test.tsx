// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** What the page reads: whether Clerk has keys, who is signed in, the household and its athletes. */
const world = vi.hoisted(() => ({
  configured: true,
  address: null as string | null,
  state: 'none' as 'none' | 'resolved',
  athletes: [] as { id: string; name: string; kind: 'kid'; avatar: null }[],
  eligible: false,
}));
const getSetupEligibility = vi.hoisted(() => vi.fn(async () => ({ eligible: world.eligible })));

vi.mock('next/navigation', () => ({ usePathname: () => '/p', useRouter: () => ({ replace }) }));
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
  listProfiles: vi.fn(async () => world.athletes),
  listHouseholdAthletes: vi.fn(async () => world.athletes),
}));
vi.mock('@/lib/dal/household', () => ({
  HOUSEHOLD_STATE: { none: 'none', resolved: 'resolved' },
  householdState: vi.fn(async () => ({ state: world.state })),
}));
vi.mock('@/lib/dal/setup/setup', () => ({ getSetupEligibility }));
const setupHouseholdAction = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());
vi.mock('@/app/setup-actions', () => ({ setupHouseholdAction }));
const fullLoad = vi.hoisted(() => vi.fn());
vi.mock('@/components/onboarding/full-load', () => ({ fullLoad }));
vi.mock('@/lib/active-timezone', () => ({ getActiveLocalDay: vi.fn(async () => '2026-11-19') }));
vi.mock('@/lib/dal/program/reads', () => ({ getProgramsByAthlete: vi.fn(async () => new Map()) }));
vi.mock('@/components/theme/theme-toggle', () => ({ ThemeToggle: () => null }));
vi.mock('./add-athlete-tile', () => ({ AddAthleteTile: () => null }));

import { HOUSEHOLD_DEFAULT_NAME, PROFILE_KIND } from '@mat-plan/shared';
import {
  AUDIENCE_STATEMENT_WORDING,
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  SETUP_PUBLIC_REFUSAL,
} from '@mat-plan/shared/values';
import { setupHouseholdSchema } from '@mat-plan/shared/program/writes';

import { NO_HOUSEHOLD_COPY, ONBOARDING_COPY } from '@/components/onboarding/onboarding-copy';
import { SIGNED_IN_AS_EXAMPLE, SIGNED_IN_AS_ID } from '@/components/onboarding/signed-in-as-line';
import { SIGN_OUT_CONSEQUENCE_ID } from '@/components/profiles/sign-out';
import {
  ADD_ATHLETE_PATH,
  APP_HOME_PATH,
  FOOTER_COPY,
  opensInNewTab,
  PICKER_COPY,
  PRIVACY_PATH,
  SIGN_OUT_COPY,
} from '@/lib/constants';

import ProfilePickerPage, { generateMetadata } from './page';

/** Not the example, so the two cannot be mistaken for each other. */
const LIVE_ADDRESS = 'live.account@example.com';
const ATHLETE = {
  id: '019826b4-0000-7000-8000-000000000001',
  name: 'Athlete One',
  kind: PROFILE_KIND.kid,
  avatar: null,
};

async function home(next: Partial<typeof world>) {
  Object.assign(
    world,
    { configured: true, address: null, state: 'none', athletes: [], eligible: false },
    next,
  );
  const view = render(await ProfilePickerPage());
  const signOut = screen.getByRole('button', { name: SIGN_OUT_COPY.action });
  return {
    view,
    line: document.getElementById(SIGNED_IN_AS_ID),
    describedBy: signOut.getAttribute('aria-describedby'),
  };
}

const page = () => document.body.textContent;
/** The no-group block's paragraphs. */
const NO_GROUP_LINES = [
  NO_HOUSEHOLD_COPY.what,
  NO_HOUSEHOLD_COPY.checkAgainHint,
  NO_HOUSEHOLD_COPY.checkAgain,
  NO_HOUSEHOLD_COPY.wrongAccount,
  NO_HOUSEHOLD_COPY.nextBefore + NO_HOUSEHOLD_COPY.nextLink + NO_HOUSEHOLD_COPY.nextAfter,
];

afterEach(() => {
  cleanup();
  getSetupEligibility.mockClear();
  setupHouseholdAction.mockReset();
  replace.mockClear();
  fullLoad.mockClear();
});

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

  it.each([
    { configured: true, athletes: [] },
    { configured: true, athletes: [ATHLETE] },
    { configured: false, athletes: [] },
    { configured: false, athletes: [ATHLETE] },
  ])(
    'a member (Clerk keys: $configured, athletes: $athletes.length): no account line, and Sign out does not point at one',
    async ({ configured, athletes }) => {
      const { line, describedBy } = await home({
        configured,
        athletes,
        address: LIVE_ADDRESS,
        state: 'resolved',
      });
      expect(screen.queryAllByText(ATHLETE.name)).toHaveLength(athletes.length);
      expect(line).toBeNull();
      expect(page()).not.toContain(LIVE_ADDRESS);
      expect(page()).not.toContain(SIGNED_IN_AS_EXAMPLE);
      expect(describedBy).toBe(SIGN_OUT_CONSEQUENCE_ID);
    },
  );
});

/** Slice 2 (chunk 2w PR 2w3): who Home shows household setup to. */
describe('Home shows household setup only to an invited adult with no group', () => {
  const headings = () => screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent);
  const tickAndCreate = () => {
    const statement = AUDIENCE_STATEMENT_WORDING[CURRENT_AUDIENCE_STATEMENT_VERSION].text;
    fireEvent.click(screen.getByRole('checkbox', { name: statement }));
    fireEvent.click(screen.getByRole('button', { name: ONBOARDING_COPY.setup.create }));
  };

  it('no group and an eligible invitation: setup is the page, and the account line sits by Sign out', async () => {
    const { line, describedBy } = await home({ address: LIVE_ADDRESS, eligible: true });
    expect(headings()).toEqual([ONBOARDING_COPY.setup.heading]);
    expect(screen.getByRole('button', { name: ONBOARDING_COPY.setup.create })).toBeTruthy();
    expect(page()).not.toContain(NO_HOUSEHOLD_COPY.subhead);
    for (const line of NO_GROUP_LINES) expect(page()).not.toContain(line);
    expect(document.querySelectorAll(`#${SIGNED_IN_AS_ID}`)).toHaveLength(1);
    const signOut = screen.getByRole('button', { name: SIGN_OUT_COPY.action });
    expect(line?.parentElement?.contains(signOut)).toBe(true);
    expect(describedBy).toBe(`${SIGNED_IN_AS_ID} ${SIGN_OUT_CONSEQUENCE_ID}`);
    expect((await generateMetadata()).title).toBe(ONBOARDING_COPY.setup.heading);
  });

  it('on setup the footer’s privacy notice opens in a new tab and says so; elsewhere it does not', async () => {
    const notice = () =>
      within(screen.getByRole('contentinfo')).getByRole('link', { name: /^Privacy notice/ });
    await home({ address: LIVE_ADDRESS, eligible: true });
    expect(notice().textContent).toBe(opensInNewTab(FOOTER_COPY.privacy));
    expect(notice().getAttribute('target')).toBe('_blank');
    expect(notice().getAttribute('rel')).toBe('noopener');
    expect(notice().getAttribute('href')).toBe(PRIVACY_PATH);
    cleanup();
    await home({ address: LIVE_ADDRESS, eligible: false });
    expect(notice().textContent).toBe(FOOTER_COPY.privacy);
    expect(notice().hasAttribute('target')).toBe(false);
  });

  it('on setup the footer has no link that leaves the page; elsewhere it links the app’s name', async () => {
    const footerLinks = () =>
      within(screen.getByRole('contentinfo'))
        .getAllByRole('link')
        .map((link) => [link.getAttribute('href'), link.getAttribute('target')]);
    await home({ address: LIVE_ADDRESS, eligible: true });
    expect(footerLinks()).toEqual([[PRIVACY_PATH, '_blank']]);
    cleanup();
    await home({ address: LIVE_ADDRESS, eligible: false });
    expect(footerLinks()).toEqual([
      ['/', null],
      [PRIVACY_PATH, null],
    ]);
  });

  it('Create sends the page’s own clientId, the name and the ticked 13+ statement to the real action', async () => {
    setupHouseholdAction.mockResolvedValueOnce({ ok: true, existed: false });
    await home({ address: LIVE_ADDRESS, eligible: true });
    tickAndCreate();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(ADD_ATHLETE_PATH));
    expect(setupHouseholdAction).toHaveBeenCalledTimes(1);
    const sent: unknown = setupHouseholdAction.mock.calls[0]?.[0];
    expect(setupHouseholdSchema.safeParse(sent).success).toBe(true);
    expect(sent).toMatchObject({
      name: HOUSEHOLD_DEFAULT_NAME,
      audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
    });
  });

  it('a refresh of Home keeps the typed name, and Create still sends the first clientId', async () => {
    setupHouseholdAction.mockResolvedValue({ ok: false, reason: SETUP_PUBLIC_REFUSAL.retry });
    const { view } = await home({ address: LIVE_ADDRESS, eligible: true });
    fireEvent.change(screen.getByRole('textbox', { name: ONBOARDING_COPY.setup.nameLabel }), {
      target: { value: 'Home team' },
    });
    view.rerender(await ProfilePickerPage());
    tickAndCreate();
    await screen.findByRole('group', { name: ONBOARDING_COPY.setup.retry });

    // And after a failed save. Each render mints another id; the mounted screen keeps its own.
    view.rerender(await ProfilePickerPage());
    fireEvent.click(screen.getByRole('button', { name: ONBOARDING_COPY.setup.create }));
    expect(setupHouseholdAction).toHaveBeenCalledTimes(2);
    const [first, second] = setupHouseholdAction.mock.calls.map(([input]) =>
      setupHouseholdSchema.parse(input),
    );
    expect(first?.name).toBe('Home team');
    expect(second).toEqual(first);
    await screen.findByRole('group', { name: ONBOARDING_COPY.setup.retryAgain(2) });
  });

  it('after a refused clientId, the next load of Home sends a new one', async () => {
    setupHouseholdAction.mockResolvedValueOnce({
      ok: false,
      reason: SETUP_PUBLIC_REFUSAL.not_found,
    });
    await home({ address: LIVE_ADDRESS, eligible: true });
    tickAndCreate();
    await waitFor(() => expect(fullLoad).toHaveBeenCalledWith(APP_HOME_PATH));

    // The full load: the browser drops this page, and the server renders Home again.
    cleanup();
    setupHouseholdAction.mockResolvedValueOnce({ ok: true, existed: false });
    await home({ address: LIVE_ADDRESS, eligible: true });
    tickAndCreate();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(ADD_ATHLETE_PATH));

    const [refused, next] = setupHouseholdAction.mock.calls.map(([input]) =>
      setupHouseholdSchema.parse(input),
    );
    expect(setupHouseholdAction).toHaveBeenCalledTimes(2);
    expect(next?.clientId).not.toBe(refused?.clientId);
  });

  it('no group and no eligible invitation: the no-group state, with no setup form', async () => {
    await home({ address: LIVE_ADDRESS });
    expect(headings()).toEqual([NO_HOUSEHOLD_COPY.heading]);
    for (const line of NO_GROUP_LINES) expect(page()).toContain(line);
    expect(screen.queryByRole('button', { name: ONBOARDING_COPY.setup.create })).toBeNull();
    expect((await generateMetadata()).title).toBe(NO_HOUSEHOLD_COPY.heading);
  });

  it('a member never sees setup, and the eligibility read is not made', async () => {
    await home({ state: 'resolved', athletes: [ATHLETE], eligible: true });
    expect(headings()).toEqual([PICKER_COPY.heading]);
    expect((await generateMetadata()).title).toBe(PICKER_COPY.heading);
    expect(getSetupEligibility).not.toHaveBeenCalled();
  });
});
