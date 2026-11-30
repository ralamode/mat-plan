// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PROFILE_KIND } from '@mat-plan/shared';

import { NAV_RAIL_COPY } from '@/lib/constants';

import { AppShell } from './app-shell';
import { NavRail, type NavRailAthlete } from './nav-rail';
import { forgetRail, RememberedRail, RememberRail } from './nav-rail-memory';

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock('next/navigation', () => ({ usePathname: () => '/p', useParams: () => params.value }));

// The real `NavRail`, spied, so a test can read exactly what the memory handed it.
vi.mock('./nav-rail', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./nav-rail')>();
  return { ...actual, NavRail: vi.fn(actual.NavRail) };
});

/**
 * The rail's memory (`td-nav-rail-memory`, Acceptance 3): each guard against drawing the WRONG rail
 * from memory, or writing it where it must not be written. The end-to-end "the rail survives a
 * switch" is `app-shell.test.tsx` (this tier) and `e2e/a11y.spec.ts` (a real browser).
 */
const ATHLETES: readonly NavRailAthlete[] = [
  { id: 'aaaaaaaa-0000-7000-8000-000000000001', name: 'Athlete One', kind: PROFILE_KIND.kid },
  { id: 'aaaaaaaa-0000-7000-8000-000000000002', name: 'Athlete Two', kind: PROFILE_KIND.kid },
];

const PLACEHOLDER_ID = 'rail-placeholder';
const Placeholder = () => <div data-testid={PLACEHOLDER_ID} aria-hidden />;
const reader = () => <RememberedRail placeholder={<Placeholder />} />;

const rail = () => screen.queryByRole('navigation', { name: NAV_RAIL_COPY.label });
const placeholder = () => screen.queryByTestId(PLACEHOLDER_ID);

/** Writes the memory the way a landed page does: mount the writer, then leave. */
function remember(athletes: readonly NavRailAthlete[]) {
  render(<RememberRail athletes={athletes} />).unmount();
}

afterEach(() => {
  cleanup();
  forgetRail();
  params.value = {};
  vi.mocked(NavRail).mockClear();
});

describe('RememberedRail — the placeholder, unless memory can be trusted', () => {
  it('draws the rail from memory, the param athlete marked (the control)', () => {
    remember(ATHLETES);
    params.value = { profileId: ATHLETES[1].id };
    render(reader());

    expect(rail()).not.toBeNull();
    expect(placeholder()).toBeNull();
    expect(
      screen.getByRole('link', { name: new RegExp(ATHLETES[1].name) }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('empty memory renders the placeholder', () => {
    render(reader());
    expect(placeholder()).not.toBeNull();
    expect(rail()).toBeNull();
  });

  it('a remembered EMPTY list renders the placeholder (the last athlete archived)', () => {
    remember(ATHLETES);
    remember([]);
    render(reader());
    expect(placeholder()).not.toBeNull();
    expect(rail()).toBeNull();
  });

  it('after forgetRail(), the placeholder — and a mounted reader follows at once', () => {
    remember(ATHLETES);
    render(reader());
    expect(rail()).not.toBeNull();

    act(() => forgetRail());
    expect(placeholder()).not.toBeNull();
    expect(rail()).toBeNull();
  });

  it('a profileId the memory does not hold renders the placeholder (stale memory)', () => {
    // Another household's memory, or an athlete added on another device: the clicked id is the
    // proof, and drawing the rail without it would insert a row when the page lands.
    remember(ATHLETES);
    params.value = { profileId: 'aaaaaaaa-0000-7000-8000-00000000ffff' };
    render(reader());
    expect(placeholder()).not.toBeNull();
    expect(rail()).toBeNull();
  });
});

describe('the memory is written only in an effect, and holds only a rail row', () => {
  it('a server render of the WRITER writes nothing', () => {
    // 🔴 The module is long-lived on the server: a write during render would be a store shared
    // across requests, which is to say across households.
    renderToString(<RememberRail athletes={ATHLETES} />);
    render(reader());
    expect(placeholder()).not.toBeNull();
    expect(rail()).toBeNull();
  });

  it('a server render of the READER is the placeholder, whatever the tab remembers', () => {
    remember(ATHLETES);
    const html = renderToString(reader());
    expect(html).toContain(PLACEHOLDER_ID);
    expect(html).not.toContain(NAV_RAIL_COPY.label);
  });

  it('remembers exactly id, kind and name, whatever it is handed', () => {
    // `listProfiles()` returns wider objects than a rail row; a type strips nothing at runtime.
    const wide = ATHLETES.map((a) => ({ ...a, avatar: null, archived: false, hasHistory: true }));
    remember(wide);
    render(reader());

    const handed = vi.mocked(NavRail).mock.lastCall?.[0].athletes;
    expect(handed).toEqual(ATHLETES);
    for (const athlete of handed ?? []) {
      expect(Object.keys(athlete).sort()).toEqual(['id', 'kind', 'name']);
    }
  });

  it('RememberRail renders nothing into the shell grid', () => {
    // With no `athletes`, the shell renders no writer; with `[]` it renders one and no rail. The
    // wrapper's element children must be the same either way, or the writer took a grid cell.
    const { container, unmount } = render(<AppShell>body</AppShell>);
    const without = container.firstElementChild?.childElementCount;
    unmount();

    const { container: withWriter } = render(<AppShell athletes={[]}>body</AppShell>);
    expect(without).toBeGreaterThan(0);
    expect(withWriter.firstElementChild?.childElementCount).toBe(without);
  });
});
