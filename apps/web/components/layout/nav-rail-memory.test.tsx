// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useLayoutEffect, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { PROFILE_KIND } from '@mat-plan/shared';

import { AthleteSwitcherLinks } from '@/components/day/athlete-switcher';
import {
  ATHLETE_SWITCHER_LABEL,
  athletePath,
  NAV_RAIL_COPY,
  PROGRAMS_LABEL,
} from '@/lib/constants';

import { AppShell } from './app-shell';
import { ATHLETES_LABEL_ID, NavRail, type NavRailAthlete, type NavRailCurrent } from './nav-rail';
import { forgetRail, RememberedRail, RememberedSwitcher, RememberRail } from './nav-rail-memory';

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
const pathname = vi.hoisted(() => ({ value: '/p' }));
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.value,
  useParams: () => params.value,
}));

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
  pathname.value = '/p';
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

  it('a mount that marks nothing still takes focus on the link it was on', async () => {
    // `/p/new`'s fallback marks nothing, but a Tab into the rail during that load is still theirs.
    await leaveFromRail();
    params.value = {};
    render(reader());
    expect(document.activeElement).toBe(linkFor(ATHLETES[1]));
  });

  it('a mount with no link to take focus spends the restore: a later rail does not pull it', async () => {
    // Nothing marked and the link gone (an athlete the memory no longer holds): the hand-off ends
    // there rather than waiting for whichever rail mounts next.
    await leaveFromRail();
    remember([ATHLETES[0]]);
    params.value = {};
    const { unmount } = render(reader());
    expect(rail()).not.toBeNull();
    expect(document.activeElement).toBe(document.body);

    unmount();
    render(page(ATHLETES[1]));
    expect(document.activeElement).toBe(document.body);
  });

  it('a Tab to another rail link while the page loads is kept when the page lands', async () => {
    await leaveFromRail();
    params.value = { profileId: ATHLETES[1].id };
    const { unmount } = render(reader());
    screen.getByRole('link', { name: PROGRAMS_LABEL }).focus();

    unmount();
    await settle();
    render(page(ATHLETES[1]));
    expect(document.activeElement).toBe(screen.getByRole('link', { name: PROGRAMS_LABEL }));
  });

  it('browser Back after a switch lands on the athlete now open, not the one left', async () => {
    await leaveFromRail();
    const two = render(page(ATHLETES[1]));
    expect(document.activeElement).toBe(linkFor(ATHLETES[1]));
    two.unmount();
    await settle();

    render(page(ATHLETES[0]));
    expect(document.activeElement).toBe(linkFor(ATHLETES[0]));
  });

  it('a link the landed rail does not have falls back to the marked one', async () => {
    const gone = {
      ...ATHLETES[1],
      id: 'aaaaaaaa-0000-7000-8000-000000000003',
      name: 'Athlete Gone',
    };
    const { unmount } = render(
      <NavRail athletes={[...ATHLETES, gone]} current={{ athlete: ATHLETES[0].id }} />,
    );
    remember(ATHLETES); // installs the listeners
    linkFor(gone).focus();
    unmount();
    await settle();

    render(page(ATHLETES[1]));
    expect(document.activeElement).toBe(linkFor(ATHLETES[1]));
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

/**
 * The athlete list's offset (the docblock's **The athlete list's scroll offset**). jsdom keeps a
 * `scrollTop` it is given but lays nothing out, so the geometry is stubbed: a list `LIST_HEIGHT`
 * tall at the top of the viewport, each row `ROW_HEIGHT` tall, laid out by its index and moved by
 * the list's `scrollTop`, as a browser would. The browser half is `e2e/nav-rail-scroll.spec.ts`.
 */
describe('the athlete list keeps its place through a switch, and shows the marked row', () => {
  const ROW_HEIGHT = 62;
  const SIX: readonly NavRailAthlete[] = Array.from({ length: 6 }, (_, i) => ({
    id: `aaaaaaaa-0000-7000-8000-00000000010${i}`,
    name: `Athlete ${i}`,
    kind: PROFILE_KIND.kid,
  }));
  let listHeight = 120;

  const isList = (el: Element) => el.matches(`ul[aria-labelledby="${ATHLETES_LABEL_ID}"]`);
  const list = () => screen.getByRole('list', { name: NAV_RAIL_COPY.athletes }) as HTMLElement;
  const box = (top: number, height: number) =>
    ({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top }) as DOMRect;

  beforeEach(() => {
    listHeight = 120;
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return isList(this) ? listHeight : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (isList(this)) return box(0, listHeight);
      const ul = this.closest('ul');
      const li = this.closest('li');
      if (!ul || !li || !isList(ul)) return box(0, 0);
      const index = Array.from(ul.children).indexOf(li);
      return box(index * ROW_HEIGHT - ul.scrollTop, ROW_HEIGHT);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const shell = (current: NavRailCurrent) => (
    <AppShell athletes={SIX.map((a) => ({ ...a, avatar: null }))} current={current}>
      body
    </AppShell>
  );
  const on = (i: number) => shell({ athlete: SIX[i].id });

  /** The parent scrolls the list, as the browser reports it: a `scroll` event on the list. */
  function scrollList(to: number) {
    list().scrollTop = to;
    fireEvent.scroll(list());
  }

  it('a first rail brings a marked row below the fold into view, by the least scroll (the control)', () => {
    render(on(5));
    // Row 5 spans 310–372; a 120px list shows it whole at 252.
    expect(list().scrollTop).toBe(5 * ROW_HEIGHT + ROW_HEIGHT - 120);
  });

  it('a switch keeps the offset the parent scrolled to: the landed rail does not move', () => {
    const { unmount } = render(on(0));
    scrollList(200);
    unmount();

    render(on(4)); // row 4 spans 248–310, inside 200–320
    expect(list().scrollTop).toBe(200);
  });

  /**
   * Reads the list's offset in the layout phase. Rendered AFTER the rail, its layout effect runs
   * after the rail's own and before any passive effect, so it sees what the first painted frame
   * shows. RTL's `act` flushes both phases before `render` returns, so an offset read afterwards
   * cannot tell a layout effect from a passive one; this can.
   */
  function BeforePaint({ seen }: { seen: number[] }) {
    useLayoutEffect(() => {
      seen.push(list().scrollTop);
    }, []);
    return null;
  }

  it("the kept offset is in place before the first paint, on the landed rail and the fallback's", () => {
    const { unmount } = render(on(0));
    scrollList(200);
    unmount();

    const landed: number[] = [];
    render(
      <>
        {on(4)}
        <BeforePaint seen={landed} />
      </>,
    ).unmount();

    params.value = { profileId: SIX[4].id };
    const fallback: number[] = [];
    render(
      <>
        {reader()}
        <BeforePaint seen={fallback} />
      </>,
    );
    // A passive placement would let both frames paint at 0 first.
    expect({ landed, fallback }).toEqual({ landed: [200], fallback: [200] });
  });

  it('a marked row outside the kept offset is revealed before the first paint too', () => {
    const { unmount } = render(on(5));
    scrollList(200);
    unmount();

    const seen: number[] = [];
    render(
      <>
        {on(0)}
        <BeforePaint seen={seen} />
      </>,
    );
    // Row 0 spans 0–62, above the kept 200: a passive reveal would paint it out of view first.
    expect(seen).toEqual([0]);
  });

  it("the fallback's rail keeps it too", () => {
    const { unmount } = render(on(0));
    scrollList(200);
    unmount();

    params.value = { profileId: SIX[4].id };
    render(reader());
    expect(list().scrollTop).toBe(200);
  });

  it('a marked row outside the kept offset is brought into view (arriving from elsewhere)', () => {
    const { unmount } = render(on(5));
    scrollList(200);
    unmount();

    render(on(0)); // row 0 spans 0–62, above 200
    expect(list().scrollTop).toBe(0);
  });

  it('a row tabbed to during the load is the one revealed, since it is the one taking focus', async () => {
    const { unmount } = render(on(0));
    unmount();
    params.value = { profileId: SIX[1].id };
    const fallback = render(reader());
    // A Tab down to row 5 (310–372): the browser scrolls the list to show it, at 252.
    within(list())
      .getByRole('link', { name: /Athlete 5/ })
      .focus();
    scrollList(252);
    fallback.unmount();
    await act(async () => {});

    render(on(1));
    expect(document.activeElement).toBe(within(list()).getByRole('link', { name: /Athlete 5/ }));
    // Revealing the marked row 1 instead would scroll to 62 and leave the focused row clipped.
    expect(list().scrollTop).toBe(252);
  });

  it('Programs and Settings keep the offset and reveal nothing: their marked link is not a row', () => {
    for (const current of ['programs', 'settings'] as const) {
      const { unmount } = render(on(0));
      scrollList(60);
      unmount();

      const page = render(shell(current));
      expect(list().scrollTop, current).toBe(60);
      page.unmount();
    }
  });

  it('a row taller than the list is aligned by its top, where the name is', () => {
    listHeight = 40;
    render(on(1));
    expect(list().scrollTop).toBe(ROW_HEIGHT);
  });

  it('below lg (the rail not displayed: no height) the list is not touched', () => {
    listHeight = 0;
    render(on(5));
    expect(list().scrollTop).toBe(0);
  });

  it('forgetRail() forgets the offset', () => {
    const { unmount } = render(on(0));
    scrollList(200);
    unmount();

    forgetRail();
    // Row 2 spans 124–186: a forgotten offset reveals it at 66; a remembered 200 would show 124.
    render(on(2));
    expect(list().scrollTop).toBe(3 * ROW_HEIGHT - 120);
  });

  it('a hard load: a list the parent scrolled before hydration is left where they put it', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    container.innerHTML = renderToString(on(5));
    const ul = container.querySelector<HTMLElement>(`ul[aria-labelledby="${ATHLETES_LABEL_ID}"]`);
    if (!ul) throw new Error('the server render has no athlete list');
    ul.scrollTop = 30;

    const root = await act(async () => hydrateRoot(container, on(5)));
    expect(ul.isConnected, 'hydration kept the server-rendered list').toBe(true);
    expect(ul.scrollTop).toBe(30);
    act(() => root.unmount());
    container.remove();
  });
});

/**
 * The switcher row's half of the hand-off (the docblock's **The switcher row too.**): below `lg` a
 * keyboard switch starts from the day page's row, not the rail. jsdom lays nothing out, so both
 * navs are in the document at once here, which is what lets a test show that each restore goes to
 * the nav focus was in and never the other. The browser half is `e2e/a11y.spec.ts`.
 */
describe('focus: a keyboard switch from the switcher row lands on the opened pill', () => {
  /** Athlete `a`'s day page: the shell (rail) and the page's own switcher row, as `page.tsx` draws. */
  const dayPage = (a: NavRailAthlete) => (
    <AppShell athletes={ATHLETES.map((x) => ({ ...x, avatar: null }))} current={{ athlete: a.id }}>
      <AthleteSwitcherLinks
        athletes={ATHLETES.map((x) => ({ profilePublicId: x.id, name: x.name }))}
        currentId={a.id}
        hrefFor={athletePath}
      />
    </AppShell>
  );
  /** The day fallback's row, opening `a`: what `[profileId]/loading.tsx` draws below `lg`. */
  const fallbackRow = (a: NavRailAthlete) => {
    params.value = { profileId: a.id };
    pathname.value = athletePath(a.id);
    return <RememberedSwitcher placeholder={<Placeholder />} />;
  };
  const switcherNav = () => screen.getByRole('navigation', { name: ATHLETE_SWITCHER_LABEL });
  const pill = (a: NavRailAthlete) =>
    within(switcherNav()).getByRole('link', { name: a.name }) as HTMLElement;
  const railLink = (a: NavRailAthlete) =>
    within(rail()!).getByRole('link', { name: new RegExp(a.name) }) as HTMLElement;
  const settle = () => act(async () => {});

  /** On athlete One's day page, focus `from()`, then the page goes; focus falls to `<body>`. */
  async function leave(from: () => HTMLElement = () => pill(ATHLETES[1])) {
    const { unmount } = render(dayPage(ATHLETES[0]));
    from().focus();
    unmount();
    await settle();
    expect(document.activeElement, 'the switch left focus on <body>').toBe(document.body);
  }

  it("the fallback's row takes focus on the opened pill, and the landed row after it (the control)", async () => {
    await leave();

    const { unmount } = render(fallbackRow(ATHLETES[1]));
    expect(pill(ATHLETES[1]).getAttribute('aria-current')).toBe('page');
    expect(document.activeElement, "the fallback's row").toBe(pill(ATHLETES[1]));

    unmount();
    await settle();
    render(dayPage(ATHLETES[1]));
    expect(document.activeElement, 'the landed row').toBe(pill(ATHLETES[1]));
  });

  it('the landed row restores when the fallback drew the bar, not the row (memory not trusted)', async () => {
    await leave();
    // An id the memory does not hold (stale memory): the fallback draws the 44px bar.
    params.value = { profileId: 'not-in-memory' };
    pathname.value = athletePath('not-in-memory');
    const { unmount } = render(<RememberedSwitcher placeholder={<Placeholder />} />);
    expect(placeholder(), 'the bar, not the row').not.toBeNull();
    expect(document.activeElement).toBe(document.body);

    unmount();
    render(dayPage(ATHLETES[1]));
    expect(document.activeElement, 'the landed row').toBe(pill(ATHLETES[1]));
  });

  it("focus moved along the fallback's row stays on that pill when the page lands", async () => {
    await leave();
    const { unmount } = render(fallbackRow(ATHLETES[1]));
    pill(ATHLETES[0]).focus(); // a Tab, or Shift+Tab, to another pill while the page loads

    unmount();
    await settle();
    render(dayPage(ATHLETES[1]));
    expect(document.activeElement, 'the pill tabbed to, not the opened one').toBe(
      pill(ATHLETES[0]),
    );
  });

  it('a tap or click after the switch expires it', async () => {
    await leave();
    fireEvent.pointerDown(document.body);

    render(dayPage(ATHLETES[1]));
    expect(document.activeElement).toBe(document.body);
  });

  it('a blur from the row to nowhere clears it', async () => {
    const { unmount } = render(dayPage(ATHLETES[0]));
    pill(ATHLETES[1]).focus();
    pill(ATHLETES[1]).blur();
    await settle();
    unmount();
    await settle();

    render(dayPage(ATHLETES[1]));
    expect(document.activeElement).toBe(document.body);
  });

  it('focus is restored to the nav it was in, never the other, while that nav is displayed', async () => {
    await leave(() => pill(ATHLETES[1]));
    render(dayPage(ATHLETES[1]));
    expect(document.activeElement, 'from the row: the row').toBe(pill(ATHLETES[1]));
    cleanup();

    await leave(() => railLink(ATHLETES[1]));
    render(dayPage(ATHLETES[1]));
    expect(document.activeElement, 'from the rail: the rail').toBe(railLink(ATHLETES[1]));
  });

  /** What crossing `lg` does to a nav: its breakpoint class turns it off. jsdom has no such CSS. */
  const hide = (label: string) => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = `nav[aria-label="${label}"] { display: none }`;
    onTestFinished(() => style.remove());
  };

  it.each([
    { from: 'rail', hidden: NAV_RAIL_COPY.label, options: undefined },
    { from: 'switcher', hidden: ATHLETE_SWITCHER_LABEL, options: { preventScroll: true } },
  ] as const)(
    'the $from hidden while the page loads: the other nav takes focus',
    async ({ from, hidden, options }) => {
      const start = from === 'rail' ? railLink : pill;
      const land = from === 'rail' ? pill : railLink;
      const { unmount } = render(dayPage(ATHLETES[0]));
      const left = start(ATHLETES[1]);
      left.focus();
      hide(hidden);
      // Chromium drops focus from a hidden link and fires `focusout` with the link still connected.
      left.blur();
      await settle();
      unmount();
      await settle();

      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      onTestFinished(() => focus.mockRestore());
      render(dayPage(ATHLETES[1]));
      expect(document.activeElement).toBe(land(ATHLETES[1]));
      // The page may scroll for the row, never for the rail: the nav focused decides, not the one left.
      expect(focus.mock.lastCall?.[0]).toEqual(options);
    },
  );

  it('focus on an input elsewhere is never moved', async () => {
    const { getByRole } = render(<input aria-label="elsewhere" />);
    await leave();
    (getByRole('textbox', { name: 'elsewhere' }) as HTMLElement).focus();

    render(dayPage(ATHLETES[1]));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'elsewhere' }));
  });
});
