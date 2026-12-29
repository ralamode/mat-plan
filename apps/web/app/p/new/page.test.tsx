// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => ({
  state: 'resolved' as 'none' | 'resolved',
  athletes: [] as { archived: boolean }[],
}));
const requireSession = vi.hoisted(() => vi.fn(async () => {}));

vi.mock('@/lib/dal/session', () => ({ requireSession }));
vi.mock('@/lib/dal/household', () => ({
  HOUSEHOLD_STATE: { none: 'none', resolved: 'resolved' },
  householdState: vi.fn(async () => ({ state: world.state, canArchiveAthletes: true })),
}));
vi.mock('@/lib/dal/profiles', () => ({
  listProfiles: vi.fn(async () => world.athletes.filter((a) => !a.archived)),
  listHouseholdAthletes: vi.fn(async () => world.athletes),
}));
// The shell and the form have their own tests; this one is about the page's heading block.
vi.mock('@/components/layout/app-shell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock('./add-athlete-form', () => ({ AddAthleteForm: () => null }));

import { NO_HOUSEHOLD_COPY, ONBOARDING_COPY } from '@/components/onboarding/onboarding-copy';
import { ADD_ATHLETE_COPY } from '@/lib/constants';

import AddAthletePage, { generateMetadata } from './page';

const { title, line } = ONBOARDING_COPY.firstAthlete;

afterEach(() => {
  cleanup();
  requireSession.mockClear();
});

/** The page's title and what it renders, for one group. */
async function open(next: typeof world) {
  Object.assign(world, next);
  const metadata = await generateMetadata();
  expect(requireSession).toHaveBeenCalledTimes(1);
  render(await AddAthletePage());
  return metadata.title;
}

describe('Add an athlete, when setup has just made the group', () => {
  it('says the group is set up, under the heading and in the title', async () => {
    expect(await open({ state: 'resolved', athletes: [] })).toBe(title);
    const heading = screen.getByRole('heading', { level: 1, name: ADD_ATHLETE_COPY.pageHeading });
    expect(heading.nextElementSibling?.textContent).toBe(line);
  });

  it.each([
    ['has an athlete', [{ archived: false }]],
    ['has only archived athletes, who may need restoring instead', [{ archived: true }]],
  ])('says nothing of setup when the group %s', async (_when, athletes) => {
    expect(await open({ state: 'resolved', athletes })).toBe(ADD_ATHLETE_COPY.pageHeading);
    expect(screen.queryByText(line)).toBeNull();
  });

  it('never claims a group for an account without one', async () => {
    expect(await open({ state: 'none', athletes: [] })).toBe(ADD_ATHLETE_COPY.pageHeading);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(NO_HOUSEHOLD_COPY.heading);
    expect(screen.queryByText(line)).toBeNull();
  });
});
