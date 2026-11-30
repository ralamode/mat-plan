// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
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

/**
 * Focus through a switch (the docblock's **Focus**). Enter on a rail link removes it and leaves
 * focus on `<body>`; the landed rail's writer takes it back. jsdom has the DOM half of that: a
 * removed focused node leaves `document.activeElement` on `<body>`. The browser half is
 * `e2e/a11y.spec.ts`'s held switch.
 */
describe('focus: the landed rail takes it back after a keyboard switch, and only then', () => {
  /** A page with the rail open on `athlete`. */
  const page = (athlete: NavRailAthlete, children: ReactNode = 'body') => (
    <AppShell
      athletes={ATHLETES.map((a) => ({ ...a, avatar: null }))}
      current={{ athlete: athlete.id }}
    >
      {children}
    </AppShell>
  );
  const linkFor = (a: NavRailAthlete) =>
    screen.getByRole('link', { name: new RegExp(a.name) }) as HTMLElement;
  /** Waits out the `focusout` listener's microtask. */
  const settle = () => act(async () => {});

  /** The switch: focus is in the rail on athlete One's page, that page goes, focus falls to body. */
  async function leaveFromRail(
    focusThenGo: () => void | Promise<void> = () => linkFor(ATHLETES[1]).focus(),
    children?: ReactNode,
  ) {
    const { unmount } = render(page(ATHLETES[0], children));
    await focusThenGo();
    unmount();
    await settle();
  }

  it('the landed rail focuses its aria-current link (the control)', async () => {
    await leaveFromRail();
    expect(document.activeElement, 'the switch left focus on <body>').toBe(document.body);

    render(page(ATHLETES[1]));
    expect(linkFor(ATHLETES[1]).getAttribute('aria-current')).toBe('page');
    expect(document.activeElement).toBe(linkFor(ATHLETES[1]));
  });

  it('focus on an input elsewhere is never moved', async () => {
    const { getByRole } = render(<input aria-label="elsewhere" />);
    await leaveFromRail(() => {
      linkFor(ATHLETES[1]).focus();
      (getByRole('textbox', { name: 'elsewhere' }) as HTMLElement).focus();
    });

    render(page(ATHLETES[1]));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'elsewhere' }));
  });

  it('focus already on another rail link is never moved when a writer mounts', async () => {
    // Only the `activeElement !== body` guard protects this: the flag IS set (focus is in the rail).
    render(page(ATHLETES[0]));
    linkFor(ATHLETES[1]).focus();
    render(<RememberRail athletes={ATHLETES} />);
    expect(document.activeElement).toBe(linkFor(ATHLETES[1]));
  });

  it('focus that moved out of the rail before the page went is not pulled back', async () => {
    // An input in the page itself: its `focusin` clears the flag, then the page (and it) goes.
    await leaveFromRail(
      () => {
        linkFor(ATHLETES[1]).focus();
        screen.getByRole('textbox', { name: 'in the page' }).focus();
      },
      <input aria-label="in the page" />,
    );
    expect(document.activeElement).toBe(document.body);

    render(page(ATHLETES[1]));
    expect(document.activeElement).toBe(document.body);
  });

  it('a blur from the rail to nowhere clears it', async () => {
    await leaveFromRail(async () => {
      linkFor(ATHLETES[1]).focus();
      linkFor(ATHLETES[1]).blur();
      await settle(); // the microtask that tells a blur (still connected) from a removal
    });
    expect(document.activeElement).toBe(document.body);

    render(page(ATHLETES[1]));
    expect(document.activeElement).toBe(document.body);
  });

  it('a tap or click after the switch expires it: a late mount never pulls focus back', async () => {
    await leaveFromRail();
    expect(document.activeElement).toBe(document.body);

    fireEvent.pointerDown(document.body);
    render(page(ATHLETES[1]));
    expect(document.activeElement).toBe(document.body);
  });

  it('a mount with no marked link spends the restore: a later rail does not pull focus', async () => {
    // `/p/new`'s fallback marks nothing, so there is nowhere to put focus; the hand-off ends there
    // rather than waiting for whichever rail mounts next.
    await leaveFromRail();
    params.value = {};
    const { unmount } = render(reader());
    expect(rail()).not.toBeNull();
    expect(document.activeElement).toBe(document.body);

    unmount();
    render(page(ATHLETES[1]));
    expect(document.activeElement).toBe(document.body);
  });

  it('the fallback rail takes focus once, and the landed rail after it', async () => {
    // The page left behind wrote the memory, as a real one does.
    await leaveFromRail();
    params.value = { profileId: ATHLETES[1].id };
    const { unmount } = render(reader());
    expect(document.activeElement, 'the fallback rail').toBe(linkFor(ATHLETES[1]));

    unmount();
    await settle();
    render(page(ATHLETES[1]));
    expect(document.activeElement, 'the landed rail').toBe(linkFor(ATHLETES[1]));
  });
});
