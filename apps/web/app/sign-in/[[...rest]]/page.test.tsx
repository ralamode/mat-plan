// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The dark state: no keys, so no `<ClerkProvider>` and no Clerk component on the page.
vi.mock('@/lib/clerk', () => ({ clerkIsConfigured: () => false, SIGN_IN_APPEARANCE: {} }));
vi.mock('next/navigation', () => ({ usePathname: () => '/sign-in', useParams: () => ({}) }));

import { PROFILE_KIND } from '@mat-plan/shared';

import { forgetRail, RememberedRail, RememberRail } from '@/components/layout/nav-rail-memory';
import { NAV_RAIL_COPY } from '@/lib/constants';

import SignInPage from './page';

afterEach(() => {
  cleanup();
  forgetRail();
});

const ATHLETES = [
  { id: 'aaaaaaaa-0000-7000-8000-000000000001', name: 'Athlete One', kind: PROFILE_KIND.kid },
];
const PLACEHOLDER_ID = 'rail-placeholder';

/**
 * 🔴 **The sign-in page forgets the rail's memory** (`td-nav-rail-memory`). Every new session in a
 * tab passes through here, and Clerk redirects through Next's router, so the module survives a
 * sign-out: without this, the next household on a shared laptop would see the last one's athletes
 * during its first switch between athletes.
 */
describe('SignInPage — clears the nav rail’s tab memory', () => {
  it('a rail drawn after the sign-in page is the placeholder, not the last household', () => {
    render(<RememberRail athletes={ATHLETES} />).unmount();
    const reader = () => (
      <RememberedRail placeholder={<div data-testid={PLACEHOLDER_ID} aria-hidden />} />
    );
    const rail = () => screen.queryByRole('navigation', { name: NAV_RAIL_COPY.label });
    // The control: before the page, the memory draws the last household's rail.
    render(reader());
    expect(rail()).not.toBeNull();
    cleanup();

    render(<SignInPage />);
    cleanup();

    render(reader());
    expect(screen.queryByTestId(PLACEHOLDER_ID)).not.toBeNull();
    expect(rail()).toBeNull();
  });
});
