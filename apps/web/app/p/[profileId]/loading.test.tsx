// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PROFILE_KIND } from '@mat-plan/shared';
import { yesterdayHalfDone } from '@mat-plan/shared/program/fixtures';

import { AthleteSwitcher } from '@/components/day/athlete-switcher';
import type { NavRailAthlete } from '@/components/layout/nav-rail';
import { forgetRail, RememberRail } from '@/components/layout/nav-rail-memory';
import {
  ATHLETE_SWITCHER_LABEL,
  athleteEditPath,
  athletePath,
  athleteRoutinePath,
} from '@/lib/constants';

import Loading from './loading';

/**
 * The day page's loading skeleton draws the athlete switcher row from the rail's memory
 * (`remembered-switcher.tsx`), so a switch between athletes does not move the day nav at 390px.
 *
 * jsdom has no layout, so this tier proves the DOM: the row is there, the same row the page renders,
 * or the 44px placeholder exactly where memory cannot be trusted. The geometry (the row's box and
 * the day nav's top through a held switch) is `e2e/day-page.spec.ts`'s.
 */
const [A, B, C] = (['1', '2', '3'] as const).map((n): NavRailAthlete => ({
  id: `aaaaaaaa-0000-7000-8000-00000000000${n}`,
  name: `Athlete ${n}`,
  kind: PROFILE_KIND.kid,
})) as [NavRailAthlete, NavRailAthlete, NavRailAthlete];

const nav = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  pathname: '/p',
}));
vi.mock('next/navigation', () => ({
  useParams: () => nav.params,
  usePathname: () => nav.pathname,
}));

/** Opening `athlete`'s day page: the fallback sees its param and its path. */
function opening(athlete: NavRailAthlete, pathname = athletePath(athlete.id)) {
  nav.params = { profileId: athlete.id };
  nav.pathname = pathname;
}

/** Writes the memory the way a landed page does: mount the writer, then leave. */
function remember(athletes: readonly NavRailAthlete[]) {
  render(<RememberRail athletes={athletes} />).unmount();
}

const switcher = () => screen.queryByRole('navigation', { name: ATHLETE_SWITCHER_LABEL });

/** The skeleton's header stack: the element after the screen-reader "Loading…". */
function headerStack(): Element {
  const stack = screen.getByText('Loading…').nextElementSibling;
  expect(stack).not.toBeNull();
  return stack!;
}

/** The header stack's children with the placeholder bar (today's shape, before any memory). */
const WITH_PLACEHOLDER = 5;

afterEach(() => {
  cleanup();
  forgetRail();
  nav.params = {};
  nav.pathname = '/p';
});

describe('the day skeleton draws the switcher row from memory', () => {
  it('two remembered athletes: the row, linked to each athlete, the one being opened marked', () => {
    remember([A, B]);
    // The SECOND athlete: marking the first remembered one instead would pass with A.
    opening(B);
    render(<Loading />);

    const row = switcher();
    expect(row, 'a switcher row in the skeleton').not.toBeNull();
    const links = within(row!).getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      athletePath(A.id),
      athletePath(B.id),
    ]);
    expect(links.map((l) => l.getAttribute('aria-current'))).toEqual([null, 'page']);
    // The row takes the placeholder's place, not a place beside it.
    expect(headerStack().childElementCount).toBe(WITH_PLACEHOLDER);
  });

  it('is the row the landed page renders, byte for byte', () => {
    remember([A, B]);
    opening(B);
    render(<Loading />);
    const fromMemory = switcher()!.outerHTML;
    cleanup();

    const plan = {
      ...yesterdayHalfDone,
      profilePublicId: B.id,
      athletes: [A, B].map((a) => ({ profilePublicId: a.id, name: a.name })),
    };
    render(<AthleteSwitcher plan={plan} hrefFor={athletePath} className="lg:hidden" />);
    expect(switcher()!.outerHTML).toBe(fromMemory);
  });

  it('a tap on the marked pill does nothing while the page loads; the others still navigate', () => {
    remember([A, B]);
    opening(B);
    render(<Loading />);
    const [other, opened] = within(switcher()!).getAllByRole('link');
    expect(opened!.getAttribute('aria-current')).toBe('page');
    // `fireEvent` returns false when a handler called `preventDefault()`.
    expect(fireEvent.click(opened!), 'the marked pill: default prevented').toBe(false);
    expect(fireEvent.click(other!), 'another athlete: left to the link').toBe(true);
  });

  it('one remembered athlete: no row and no bar, as the landed page of a household of one', () => {
    // Baseline first: the same skeleton with nothing remembered reserves the 44px bar.
    opening(A);
    render(<Loading />);
    expect(headerStack().childElementCount).toBe(WITH_PLACEHOLDER);
    cleanup();

    remember([A]);
    render(<Loading />);
    expect(switcher()).toBeNull();
    expect(headerStack().childElementCount, 'the bar is gone').toBe(WITH_PLACEHOLDER - 1);
  });
});

describe('the placeholder, wherever memory cannot be trusted for this row', () => {
  /** The placeholder bar: no switcher, the stack at full count, its third child the 44px guess. */
  function expectPlaceholder() {
    expect(switcher()).toBeNull();
    const stack = headerStack();
    expect(stack.childElementCount).toBe(WITH_PLACEHOLDER);
    expect(stack.children[2]!.getAttribute('aria-hidden')).toBe('true');
    expect(stack.children[2]!.className).toContain('h-11');
  }

  it('empty memory (a hard load)', () => {
    opening(A);
    render(<Loading />);
    expectPlaceholder();
  });

  it('memory that does not hold the athlete being opened (stale)', () => {
    remember([B, C]);
    opening(A);
    render(<Loading />);
    expectPlaceholder();
  });

  it.each([
    ['/edit', athleteEditPath],
    ['/routine', athleteRoutinePath],
  ])('the same fallback serving %s, which has no switcher row', (_, pathFor) => {
    remember([A, B]);
    opening(A, pathFor(A.id));
    render(<Loading />);
    expectPlaceholder();
  });

  it('after forgetRail() (sign-out, the sign-in page): the placeholder, and a mounted skeleton follows at once', () => {
    remember([A, B]);
    opening(A);
    render(<Loading />);
    expect(switcher(), 'the row from memory, before the forget').not.toBeNull();
    act(() => forgetRail());
    expectPlaceholder();
  });

  it('a server render, whatever the tab remembers', () => {
    remember([A, B]);
    opening(A);
    const html = renderToString(<Loading />);
    expect(html).not.toContain(ATHLETE_SWITCHER_LABEL);
    expect(html).toContain('h-11 w-48 lg:hidden');
  });
});
