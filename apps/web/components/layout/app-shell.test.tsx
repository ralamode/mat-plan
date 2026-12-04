// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// `site-footer.tsx` is a client component: it reads `usePathname()` for `aria-current`. The shell
// renders it, so the hook has to answer something — any authenticated route will do. `useParams` is
// the remembered rail's (`nav-rail-memory.tsx`): a busy fallback marks the param's athlete.
const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/p',
  useParams: () => params.value,
  // The day skeleton's Today row reads the query (`DayNavTodayRowSkeleton`); none here.
  useSearchParams: () => new URLSearchParams(),
}));
// The real writer, spied, so a test can read the props the SHELL hands it (what a server render
// serializes), not what the writer re-projects in its own effect.
vi.mock('./nav-rail-memory', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./nav-rail-memory')>();
  return { ...actual, RememberRail: vi.fn(actual.RememberRail) };
});

import { PROFILE_KIND, PROFILE_KIND_LABELS } from '@mat-plan/shared';

import { MAIN_CONTENT_ID, NAV_RAIL_COPY, SETTINGS_COPY, athletePath } from '@/lib/constants';
import type { ProfileDTO } from '@/lib/dal/profiles';

import { BUILDER_COPY } from '@/components/program-builder/builder-text';
import { PROGRAMS_PATH } from '@/components/program-builder/routes';
import DayLoading from '@/app/p/[profileId]/loading';
import ProgramsLoading from '@/app/programs/loading';

import { AppShell } from './app-shell';
import { forgetRail, RememberRail } from './nav-rail-memory';

/**
 * COMPONENT TIER for the shell (the `no-household-state.test.tsx` pattern — `AppShell` and `NavRail`
 * are sync Server Components, so RTL renders them directly).
 *
 * 🔴 **What this tier CANNOT see, stated so it is not mistaken for the acceptance proof.** jsdom has
 * no layout and no cascade: `hidden lg:flex` does not hide the rail here, the grid does not exist, and
 * `getBoundingClientRect` returns zeroes. So **every assertion below is about the DOM the shell
 * builds** — which landmarks exist, how they nest, what is linked. The geometry — that the phone
 * layout did not move — is `e2e/ui5-geometry.spec.ts`, which measures real boxes in a real browser.
 * Two tiers, two different claims; neither substitutes for the other.
 */
const ATHLETES: readonly ProfileDTO[] = [
  {
    id: 'aaaaaaaa-0000-7000-8000-000000000001',
    name: 'Athlete One',
    kind: PROFILE_KIND.kid,
    avatar: null,
  },
  {
    id: 'aaaaaaaa-0000-7000-8000-000000000002',
    name: 'Athlete Two',
    kind: PROFILE_KIND.kid,
    avatar: null,
  },
];

afterEach(cleanup);

describe('AppShell — the landmarks', () => {
  it('renders exactly one <main>, carrying only the skip target and the focus fallback', () => {
    render(<AppShell athletes={ATHLETES}>body</AppShell>);

    const mains = screen.getAllByRole('main');
    expect(mains).toHaveLength(1);
    const main = mains[0];
    expect(main.id, 'the skip link and sheet.tsx both address it by id').toBe(MAIN_CONTENT_ID);
    // `sheet.tsx:433` patches `tabIndex` onto `document.querySelector('main')` when it restores
    // focus. Setting it here is what makes that deterministic rather than a runtime mutation.
    expect(main.getAttribute('tabindex')).toBe('-1');
    expect(main.getAttribute('aria-busy'), 'absent unless asked for').toBeNull();
  });

  it('puts the footer OUTSIDE <main>', () => {
    render(<AppShell athletes={ATHLETES}>body</AppShell>);

    // 🔴 Not cosmetic. A `<footer>` inside `<main>` is not exposed as `contentinfo` at all — and
    // `e2e/privacy.spec.ts` clicks `getByRole('contentinfo')` on an authenticated page — while
    // `a11y.spec.ts`'s `expectLinkTapTargets` counts links inside `main` and would start counting
    // the footer's two.
    const footer = screen.getByRole('contentinfo');
    expect(screen.getByRole('main').contains(footer)).toBe(false);
  });

  it('carries aria-busy only when asked (app/p/loading.tsx)', () => {
    render(<AppShell busy>body</AppShell>);
    expect(screen.getByRole('main').getAttribute('aria-busy')).toBe('true');
  });

  it('offers a skip link to the main landmark', () => {
    render(<AppShell athletes={ATHLETES}>body</AppShell>);
    const skip = screen.getByRole('link', { name: NAV_RAIL_COPY.skipToContent });
    expect(skip.getAttribute('href')).toBe(`#${MAIN_CONTENT_ID}`);
  });
});

describe('AppShell — when the rail appears', () => {
  const rail = () => screen.queryByRole('navigation', { name: NAV_RAIL_COPY.label });

  it('lists every athlete, linked to their own day page, with their kind', () => {
    render(<AppShell athletes={ATHLETES}>body</AppShell>);

    expect(rail()).not.toBeNull();
    for (const athlete of ATHLETES) {
      // 🔴 **Name AND kind**, which is why the accessible name is the two together. The app permits
      // duplicate names and relies on the kind line to tell them apart — `/edit` records that as
      // the reason a picker tile shows both — so a switcher that showed only the name would render
      // two identical rows for a Child and an Adult who share one. A UX lens found it.
      // ⚠️ Matched by REGEX, not by the full composed name: Chromium joins the two spans with a
      // space ("Athlete One Child") and jsdom's accessible-name implementation does not
      // ("Athlete OneChild"). The kind is asserted from `textContent` below instead, so this test
      // pins the behaviour rather than one engine's string-joining.
      const link = screen.getByRole('link', { name: new RegExp(athlete.name) });
      expect(
        link.getAttribute('href'),
        'the rail invents no destination — every item is a link /p already renders',
      ).toBe(athletePath(athlete.id));
      expect(link.textContent, 'the kind is what tells two same-named athletes apart').toContain(
        PROFILE_KIND_LABELS[athlete.kind],
      );
    }
  });

  it('marks the open athlete, and only them', () => {
    render(
      <AppShell athletes={ATHLETES} current={{ athlete: ATHLETES[1].id }}>
        body
      </AppShell>,
    );

    // `aria-current` from a PROP, not `usePathname()` — which is what keeps this whole PR free of a
    // client boundary. The page knows what it is; the rail does not have to ask the router.
    const linkFor = (a: ProfileDTO) => screen.getByRole('link', { name: new RegExp(a.name) });
    expect(linkFor(ATHLETES[1]).getAttribute('aria-current')).toBe('page');
    expect(linkFor(ATHLETES[0]).getAttribute('aria-current')).toBeNull();
  });

  it('labels the settings row "Settings", never "Household settings"', () => {
    render(
      <AppShell athletes={ATHLETES} current="settings">
        body
      </AppShell>,
    );

    // 🔴 The rail's label must stay DISTINCT from the prose link `/p/new`, `/edit` and the archived
    // day page each render, or those screens show two visible links with the same accessible name —
    // the Playwright strict-mode collision this repo has shipped once. This test is the record of
    // why the shorter label is not a style choice.
    expect(
      screen.getByRole('link', { name: NAV_RAIL_COPY.settings }).getAttribute('aria-current'),
    ).toBe('page');
    // ⚠️ `SETTINGS_COPY.heading`, not a re-typed 'Household settings'. This asserts the ABSENCE of
    // another constant's value, so a literal here would quietly stop proving anything the day that
    // wording changes — the opposite of the contract-test exception, which pins a const's OWN value.
    expect(screen.queryByRole('link', { name: SETTINGS_COPY.heading })).toBeNull();
  });

  it('has a Programs row above Settings, marked on a program page (FAM-1 7b-i)', () => {
    render(
      <AppShell athletes={ATHLETES} current="programs">
        body
      </AppShell>,
    );
    const programs = screen.getByRole('link', { name: BUILDER_COPY.programs });
    const settings = screen.getByRole('link', { name: NAV_RAIL_COPY.settings });
    expect(programs.getAttribute('href')).toBe(PROGRAMS_PATH);
    expect(programs.getAttribute('aria-current')).toBe('page');
    expect(settings.getAttribute('aria-current')).toBeNull();
    // Above Settings, in reading order.
    expect(programs.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('renders no rail with no athletes, and none when the page opts out', () => {
    // `/p`'s no-household branch: a rail here would be an empty region.
    const { unmount } = render(<AppShell athletes={[]}>body</AppShell>);
    expect(rail()).toBeNull();
    unmount();

    // `/p` itself: the page IS the athlete switcher, so a rail would link every athlete twice.
    render(<AppShell nav={false}>body</AppShell>);
    expect(rail()).toBeNull();
    expect(screen.getByRole('main')).toBeTruthy();
  });
});

/**
 * 🔴 **The rail through a switch between athletes** (`td-nav-rail-memory`, Acceptance 1). The
 * sequence a click in the rail produces, at the level this tier can see: the page's shell (and its
 * rail) unmounts, and the route's REAL `loading.tsx` renders in its place. Before the memory, that
 * fallback's column was an empty `aria-hidden` div, so this failed on "no navigation" — the defect
 * itself, not a missing module. The browser-level proof, with the request held, is
 * `e2e/a11y.spec.ts`'s UI-5 describe.
 */
describe('AppShell — the rail keeps its athletes through a switch', () => {
  const rails = () => screen.queryAllByRole('navigation', { name: NAV_RAIL_COPY.label });
  const linkFor = (a: ProfileDTO) => screen.getByRole('link', { name: new RegExp(a.name) });

  afterEach(() => {
    forgetRail();
    params.value = {};
    vi.mocked(RememberRail).mockClear();
  });

  /** The `athletes` prop of every writer the shell rendered: the props the server serializes. */
  const handedToWriter = () => vi.mocked(RememberRail).mock.calls.map(([props]) => props.athletes);

  it('hands the writer a rail row per athlete, projected to exactly id, kind and name', () => {
    // 🔴 `ProfileDTO` is wider than a rail row (`avatar`). The writer re-projects in its effect, so
    // only a spy on its PROPS sees whether the shell projected before the server serialized them.
    render(<AppShell athletes={ATHLETES}>body</AppShell>);
    const handed = handedToWriter();
    expect(handed.length).toBeGreaterThan(0);
    for (const athletes of handed) {
      expect(athletes.map((a) => a.id)).toEqual(ATHLETES.map((a) => a.id));
      for (const athlete of athletes) {
        expect(Object.keys(athlete).sort(), 'the shell projects before the wire').toEqual([
          'id',
          'kind',
          'name',
        ]);
      }
    }
  });

  it('writes an EMPTY list too, so archiving the last athlete overwrites the memory', () => {
    render(<AppShell athletes={[]}>body</AppShell>);
    expect(handedToWriter().length, 'a writer is rendered with no athletes').toBeGreaterThan(0);
    expect(handedToWriter().at(-1)).toEqual([]);
  });

  it("the day page's fallback draws the remembered rail, the opened athlete marked", () => {
    const { unmount } = render(
      <AppShell athletes={ATHLETES} current={{ athlete: ATHLETES[0].id }}>
        body
      </AppShell>,
    );
    unmount();

    // The click: the router now reports the athlete being opened, and the fallback renders.
    params.value = { profileId: ATHLETES[1].id };
    render(<DayLoading />);

    expect(screen.getByRole('main').getAttribute('aria-busy'), 'this IS the fallback').toBe('true');
    expect(rails(), 'exactly one rail, drawn from memory').toHaveLength(1);
    for (const athlete of ATHLETES) {
      expect(linkFor(athlete).getAttribute('href')).toBe(athletePath(athlete.id));
    }
    expect(linkFor(ATHLETES[1]).getAttribute('aria-current'), 'the athlete being opened').toBe(
      'page',
    );
    expect(linkFor(ATHLETES[0]).getAttribute('aria-current'), 'not the one being left').toBeNull();
  });

  it("the program builder's fallback marks Programs, and no athlete", () => {
    const { unmount } = render(
      <AppShell athletes={ATHLETES} current="programs">
        body
      </AppShell>,
    );
    unmount();

    params.value = { programId: 'bbbbbbbb-0000-7000-8000-000000000001' };
    render(<ProgramsLoading />);

    expect(rails()).toHaveLength(1);
    const programs = screen.getByRole('link', { name: BUILDER_COPY.programs });
    expect(programs.getAttribute('aria-current')).toBe('page');
    for (const athlete of ATHLETES) {
      expect(linkFor(athlete).getAttribute('href')).toBe(athletePath(athlete.id));
      expect(linkFor(athlete).getAttribute('aria-current')).toBeNull();
    }
  });
});
