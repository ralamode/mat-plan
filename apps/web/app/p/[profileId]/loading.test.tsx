// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PROFILE_KIND } from '@mat-plan/shared';
import { yesterdayHalfDone } from '@mat-plan/shared/program/fixtures';

import { AthleteSwitcher } from '@/components/day/athlete-switcher';
import type { NavRailAthlete } from '@/components/layout/nav-rail';
import {
  DayNavTodayRowSkeleton,
  forgetRail,
  RememberedSwitcher,
  RememberRail,
} from '@/components/layout/nav-rail-memory';
import {
  ATHLETE_SWITCHER_LABEL,
  athleteEditPath,
  athletePath,
  athleteRoutinePath,
  LOADING_LABEL,
} from '@/lib/constants';

import Loading from './loading';

/**
 * The day page's loading skeleton draws the athlete switcher row from the rail's memory
 * (`RememberedSwitcher`), so a switch between athletes does not move the day nav at 390px.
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
  search: '',
}));
vi.mock('next/navigation', () => ({
  useParams: () => nav.params,
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

/** Opening `athlete`'s day page: the fallback sees its param, its path and its query. */
function opening(athlete: NavRailAthlete, pathname = athletePath(athlete.id), search = '') {
  nav.params = { profileId: athlete.id };
  nav.pathname = pathname;
  nav.search = search;
}

/** Writes the memory the way a landed page does: mount the writer, then leave. */
function remember(athletes: readonly NavRailAthlete[]) {
  render(<RememberRail athletes={athletes} />).unmount();
}

const switcher = () => screen.queryByRole('navigation', { name: ATHLETE_SWITCHER_LABEL });

/** The skeleton's header stack: the element after the screen-reader "Loading…". */
function headerStack(): Element {
  const stack = screen.getByText(LOADING_LABEL).nextElementSibling;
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
  nav.search = '';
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

/**
 * The Today row (L14) on a URL that names a day: the page draws it whenever the day shown is not
 * today, so the skeleton reserves it from `?d=` (td: the day skeleton's height off today). The bar
 * is the header stack's LAST child, after the day nav's two. The 52px it saves is
 * `e2e/day-navigation.spec.ts`'s to measure.
 */
describe('the Today row, from the URL', () => {
  /** The stack's last child is a right-aligned row holding one bar. */
  const lastIsTodayRow = () => {
    const last = headerStack().lastElementChild!;
    return (
      last.className.includes('justify-end') && last.firstElementChild?.className.includes('h-11')
    );
  };

  it('a dated URL: one more row, last, holding a 44px bar', () => {
    opening(A, athletePath(A.id), 'd=2026-12-02');
    render(<Loading />);
    expect(headerStack().childElementCount).toBe(WITH_PLACEHOLDER + 1);
    expect(lastIsTodayRow()).toBe(true);
    // Once in the whole fallback, not also among the sections below the header.
    const main = headerStack().closest('main')!;
    expect(main.querySelectorAll('.justify-end > .h-11')).toHaveLength(1);
  });

  it.each([
    ['no `d` (today)', ''],
    // `page.tsx` reads `?d=a&d=b` as no day, so it renders today and draws no Today row.
    ['two `d`s', 'd=2026-12-01&d=2026-12-02'],
  ])('%s: no row', (_, search) => {
    opening(A, athletePath(A.id), search);
    render(<Loading />);
    expect(headerStack().childElementCount).toBe(WITH_PLACEHOLDER);
    expect(lastIsTodayRow()).toBe(false);
  });

  it('a server render: the row is there (the route is dynamic, so the query is known)', () => {
    opening(A, athletePath(A.id), 'd=2026-12-02');
    const html = renderToString(<Loading />);
    expect(html).toContain('justify-end');
  });
});

/**
 * **One fallback, three shapes** (`ShapeForRoute`, `nav-rail-memory.tsx`). This file also serves Rename and the routine
 * editor (Next streams it whenever a navigation enters an athlete from outside, such as Settings →
 * Rename), so it draws the shape of the route being opened: the day page's on the day page's path
 * only, Rename's on Rename's, and a header (back link and heading) on any other path. The bars'
 * heights against the landed page are `e2e/athlete-skeleton.spec.ts`'s to measure.
 */
describe('the shape follows the route being opened', () => {
  /** The skeleton's blocks after the screen-reader "Loading…", each as its child count. */
  const blocks = () => {
    const out: number[] = [];
    for (let el = headerStack(); el; el = el.nextElementSibling!) {
      out.push(el.childElementCount);
      if (!el.nextElementSibling) break;
    }
    return out;
  };
  /** Rename: the header's three bars (back link, heading, kind), then the form's two blocks. */
  const RENAME = [3, 2];
  /** Any other route: the header's two bars and nothing below. */
  const HEADER_ONLY = [2];
  /** The day page: its header stack, the notice bar, its two sections. */
  const DAY = [WITH_PLACEHOLDER, 0, 2];

  it('the day page keeps the day shape (the baseline the routes below must differ from)', () => {
    opening(A);
    render(<Loading />);
    expect(blocks()).toEqual(DAY);
  });

  it.each([
    ['no memory, no `d`', [], ''],
    // Memory that would draw the day's switcher row, and a `d` that would add its Today row.
    ['two remembered athletes and a `d`', [A, B], 'd=2026-12-02'],
  ])('Rename (%s): the Rename shape, no switcher, no Today row', (_, remembered, search) => {
    if (remembered.length) remember(remembered);
    opening(A, athleteEditPath(A.id), search);
    render(<Loading />);
    expect(blocks()).toEqual(RENAME);
    expect(switcher()).toBeNull();
    expect(headerStack().closest('main')!.querySelectorAll('.justify-end')).toHaveLength(0);
  });

  it('Rename from Settings (`?from=/settings`): the query does not change the shape', () => {
    opening(A, athleteEditPath(A.id), 'from=/settings');
    render(<Loading />);
    expect(blocks()).toEqual(RENAME);
  });

  it('an upper-case id in the URL: the param and the path carry the same segment', () => {
    const upper = A.id.toUpperCase();
    nav.params = { profileId: upper };
    nav.pathname = athleteEditPath(upper);
    render(<Loading />);
    expect(blocks()).toEqual(RENAME);
    cleanup();
    nav.pathname = athletePath(upper);
    render(<Loading />);
    expect(blocks()).toEqual(DAY);
  });

  it.each([
    ['the routine editor', (id: string) => athleteRoutinePath(id)],
    ['a route this file does not know', (id: string) => `${athletePath(id)}/program`],
  ])('%s: the header only, never the day shape', (_, pathFor) => {
    remember([A, B]);
    opening(A, pathFor(A.id), 'd=2026-12-02');
    render(<Loading />);
    expect(blocks()).toEqual(HEADER_ONLY);
    expect(switcher()).toBeNull();
  });

  it('a server render draws the shape of the path the hooks report', () => {
    opening(A, athleteEditPath(A.id));
    const rename = renderToString(<Loading />);
    expect(rename).toContain('h-9 w-56');
    expect(rename).not.toContain('h-16 w-full');

    opening(A, athletePath(A.id));
    const day = renderToString(<Loading />);
    expect(day).toContain('h-16 w-full');
    expect(day).not.toContain('h-9 w-56');
  });
});

/**
 * The two components' own day-path gates, rendered directly: through the fallback `ShapeForRoute`
 * draws them on the day page's path only, so no case above reaches the gates, and deleting either
 * would pass every one of them.
 */
describe("the switcher row's and the Today row's own gates, off the day page", () => {
  it.each([
    ['Rename', athleteEditPath(A.id)],
    ['the routine editor', athleteRoutinePath(A.id)],
  ])('%s: the switcher is its placeholder, even with the athlete remembered', (_, pathname) => {
    remember([A, B]);
    opening(A, pathname);
    render(<RememberedSwitcher placeholder={<p>placeholder</p>} />);
    expect(switcher()).toBeNull();
    expect(screen.getByText('placeholder')).toBeTruthy();
    // The control: the same memory on the day page's path draws the row.
    cleanup();
    opening(A);
    render(<RememberedSwitcher placeholder={<p>placeholder</p>} />);
    expect(switcher()).not.toBeNull();
  });

  it.each([
    ['Rename', athleteEditPath(A.id)],
    ['the routine editor', athleteRoutinePath(A.id)],
  ])('%s with one `d`: no Today row', (_, pathname) => {
    opening(A, pathname, 'd=2026-12-02');
    expect(renderToString(<DayNavTodayRowSkeleton />)).toBe('');
    // The control: the same query on the day page's path draws it.
    opening(A, athletePath(A.id), 'd=2026-12-02');
    expect(renderToString(<DayNavTodayRowSkeleton />)).not.toBe('');
  });
});
