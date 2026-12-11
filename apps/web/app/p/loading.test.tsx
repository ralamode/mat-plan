// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PROFILE_KIND } from '@mat-plan/shared';

import type { NavRailAthlete } from '@/components/layout/nav-rail';
import { forgetRail, RememberRail } from '@/components/layout/nav-rail-memory';
import {
  APP_HOME_PATH,
  ADD_ATHLETE_PATH,
  athleteEditPath,
  athletePath,
  athleteRoutinePath,
  NAV_RAIL_COPY,
} from '@/lib/constants';

import AthleteLoading from './[profileId]/loading';
import Loading from './loading';

/**
 * The outer athlete fallback (`app/p/loading.tsx`) draws the athlete's frame on an athlete's URL.
 *
 * Next streams this file, not `[profileId]/loading.tsx`, on some navigations into an athlete (at
 * `lg`, Household settings → Rename, in most runs: `FrameForRoute` in `nav-rail-memory.tsx`). It drew
 * the picker's skeleton there, with no rail, so the column jumped sideways when the page landed.
 * jsdom has no layout, so this tier proves the markup: on an athlete's URL it is the inner file's,
 * byte for byte; on `/p` it is the picker's, with no rail. The geometry at 1280px is
 * `e2e/athlete-skeleton.spec.ts`'s.
 */
const ID = 'aaaaaaaa-0000-7000-8000-000000000001';
const ATHLETE: NavRailAthlete = { id: ID, name: 'Athlete 1', kind: PROFILE_KIND.kid };

const nav = vi.hoisted(() => ({ params: {} as Record<string, string>, pathname: '/p' }));
vi.mock('next/navigation', () => ({
  useParams: () => nav.params,
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

function opening(pathname: string, profileId?: string) {
  nav.pathname = pathname;
  nav.params = profileId === undefined ? {} : { profileId };
}

/** Writes the rail's memory the way a landed page does (Settings has, before the tap). */
function remember() {
  render(<RememberRail athletes={[ATHLETE]} />).unmount();
}

const rail = () => screen.queryByRole('navigation', { name: NAV_RAIL_COPY.label });

afterEach(() => {
  cleanup();
  forgetRail();
  opening(APP_HOME_PATH);
});

describe('the outer athlete fallback draws the frame of the route being opened', () => {
  it('the picker (`/p`): its own skeleton, with no rail (the baseline the routes below differ from)', () => {
    remember();
    opening(APP_HOME_PATH);
    render(<Loading />);
    expect(rail(), 'the picker reserves no rail column').toBeNull();
    cleanup();
    render(<AthleteLoading />);
    expect(rail(), 'the athlete fallback draws one from memory').not.toBeNull();
  });

  it.each([
    ['Rename (the route Settings opens)', athleteEditPath(ID)],
    ['the day page (a rail click from Settings or Programs)', athletePath(ID)],
    ['the routine editor', athleteRoutinePath(ID)],
  ])('%s: the inner fallback, byte for byte, the athlete marked in the rail', (_, pathname) => {
    remember();
    opening(pathname, ID);
    const outer = render(<Loading />).container.innerHTML;
    const link = rail()?.querySelector(`a[href="${athletePath(ID)}"]`);
    expect(link?.getAttribute('aria-current'), 'the rail marks the athlete being opened').toBe(
      'page',
    );
    cleanup();
    const inner = render(<AthleteLoading />).container.innerHTML;
    expect(outer).toBe(inner);
  });

  it('`/p/new` (Add athlete, no athlete in its URL): the rail, as the page that lands has one', () => {
    remember();
    opening(ADD_ATHLETE_PATH);
    const outer = render(<Loading />).container.innerHTML;
    expect(rail(), 'only `/p` has no rail').not.toBeNull();
    cleanup();
    expect(outer).toBe(render(<AthleteLoading />).container.innerHTML);
  });

  it('a server render (a typed URL) picks the same frame before hydration', () => {
    opening(athleteEditPath(ID), ID);
    expect(renderToString(<Loading />)).toBe(renderToString(<AthleteLoading />));
    opening(APP_HOME_PATH);
    expect(renderToString(<Loading />)).not.toBe(renderToString(<AthleteLoading />));
  });
});
