// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PROFILE_KIND } from '@mat-plan/shared';

import { forgetRail, RememberedRail, RememberRail } from '@/components/layout/nav-rail-memory';
import { NAV_RAIL_COPY, SIGN_OUT_COPY } from '@/lib/constants';
import { code, WEB_DIR } from '@/test/source-scan';

import { SIGN_OUT_CONSEQUENCE_ID, SignOutButton, SignOutPlaceholder } from './sign-out';

const signOut = vi.hoisted(() => vi.fn());
const loaded = vi.hoisted(() => ({ value: true }));
vi.mock('@clerk/nextjs', () => ({ useClerk: () => ({ signOut, loaded: loaded.value }) }));
// The remembered rail reads the route's params; none here, so nothing is marked.
vi.mock('next/navigation', () => ({ useParams: () => ({}) }));

afterEach(() => {
  cleanup();
  forgetRail();
  signOut.mockClear();
  loaded.value = true;
});

describe('SignOutButton (AUTH-1 1c-3b)', () => {
  it('🔴 clears the Clerk session and touches no cookie API itself', () => {
    // ⚠️ **`1d` deleted one third of this test, and deliberately not the other two.** The removed
    // assertion was `not.toContain(GATE_COOKIE_NAME)`, which went TAUTOLOGICAL when the symbol did:
    // a test that cannot fail is worse than no test. Its subject — the permanent lockout, where
    // clearing both cookies bounced an invited parent to `/gate` and demanded a shared code they
    // never had — is now impossible by construction, so there is nothing left to guard.
    //
    // 🔴 The two surviving assertions are NOT tautological, because the `tz` cookie still exists
    // (`TimeZoneSync` writes it). "Sign out should clear cookies too" remains a reachable wrong turn,
    // and hand-rolled cookie clearing in a component is the shape to refuse.
    //
    // Asserted against the SOURCE because the clearing is done by `@clerk/clerk-js`, fetched from a
    // CDN at a floating major and absent from the lockfile — so the only honest claim is about our
    // own code. The runbook carries the manual check.
    // ⚠️ `code()`, not the raw file: the docblock above explains the historical lockout and names
    // the cookie. Comments stripped, the claim is about what the component does.
    const src = code(join(WEB_DIR, 'components/profiles/sign-out.tsx'));
    expect(src).not.toMatch(/\bcookies?\s*\(/);
    expect(src).not.toMatch(/document\.cookie/);
  });

  it('calls Clerk signOut with no arguments — the redirect lives on the provider', () => {
    render(<SignOutButton />);
    screen.getByRole('button', { name: SIGN_OUT_COPY.action }).click();
    // ⚠️ No `redirectUrl`: `ClerkRoot` sets `afterSignOutUrl` once, and the first time a
    // redirect target comes from a prop or a query parameter it must go through `safeInternalPath`
    // (SEC-4). A per-call argument here would be a second source for one value.
    expect(signOut).toHaveBeenCalledWith();
  });

  it("🔴 forgets the nav rail's memory on the click (sign-out.tsx calls it before signOut)", () => {
    // Clerk redirects through Next's router, so the tab's memory of this household's athletes
    // survives a sign-out; on a shared laptop the next household would see them during a switch.
    render(
      <>
        <RememberRail
          athletes={[
            {
              id: 'aaaaaaaa-0000-7000-8000-000000000001',
              name: 'Athlete One',
              kind: PROFILE_KIND.kid,
            },
          ]}
        />
        <RememberedRail placeholder={null} />
        <SignOutButton />
      </>,
    );
    const rail = () => screen.queryByRole('navigation', { name: NAV_RAIL_COPY.label });
    expect(rail(), 'the control: the memory was written').not.toBeNull();

    act(() => screen.getByRole('button', { name: SIGN_OUT_COPY.action }).click());
    expect(rail(), 'forgotten').toBeNull();
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('is DISABLED until clerk-js has loaded', () => {
    // A dead-but-enabled button is the worst variant on the one screen whose copy prescribes
    // pressing it — and on gym LTE the CDN fetch is not instant.
    loaded.value = false;
    render(<SignOutButton />);
    expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true);
  });

  it('describes its consequence, and the description is wired to the control', () => {
    render(<SignOutButton />);
    expect(screen.getByRole('button').getAttribute('aria-describedby')).toBe(
      SIGN_OUT_CONSEQUENCE_ID,
    );
  });

  it.each([
    ['live', SignOutButton],
    ['placeholder', SignOutPlaceholder],
  ])('the %s control reads the account line first, where the page has one', (_name, Control) => {
    render(<Control accountLineId="account-line" />);
    expect(screen.getByRole('button').getAttribute('aria-describedby')).toBe(
      `account-line ${SIGN_OUT_CONSEQUENCE_ID}`,
    );
  });
});

describe('SignOutPlaceholder — what the keyless harness captures', () => {
  it('renders the same label and description, disabled', () => {
    // Not cosmetic: both harnesses blank the Clerk keys on purpose, so `clerkIsConfigured()` is
    // false, no `<ClerkProvider>` renders, and a `useClerk()` component would THROW. Without this
    // the control would ship with no screenshot, no axe scan and no tap-target measurement.
    render(<SignOutPlaceholder />);
    const button = screen.getByRole('button', { name: SIGN_OUT_COPY.action });
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(button.getAttribute('aria-describedby')).toBe(SIGN_OUT_CONSEQUENCE_ID);
  });

  it('its BODY never calls useClerk — it must render where there is no provider', () => {
    // ⚠️ Named for what it proves. "Imports nothing from Clerk" is false of the FILE (line 3 is
    // `import { useClerk }`) and the slice below starts at the placeholder, so a test with that
    // title could never fail on it. What matters is that the placeholder's own body is provider-free.
    const src = code(join(WEB_DIR, 'components/profiles/sign-out.tsx'));
    const placeholder = src.slice(src.indexOf('export function SignOutPlaceholder'));
    expect(placeholder).not.toMatch(/useClerk|@clerk/);
  });
});
