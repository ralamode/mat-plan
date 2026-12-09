import {
  DAY_PLAN_FIXTURE_SOURCES,
  DAY_PLAN_FIXTURES,
  PROGRAM_LIST_FIXTURES,
  PROGRAM_VIEW_FIXTURE_SOURCES,
  PROGRAM_VIEW_FIXTURES,
  WORKOUT_DRAFT_FIXTURES,
} from '@mat-plan/shared/program/fixtures';
import {
  PENDING_DAY_PLAN_FIXTURE_SOURCES,
  PENDING_DAY_PLAN_FIXTURES,
  PENDING_PROGRAM_VIEW_FIXTURE_SOURCES,
  PENDING_PROGRAM_VIEW_FIXTURES,
} from '@mat-plan/shared/program/fixtures/pending';

import { SETUP_SEEDS, STARTER_SEEDS } from './preview-seeds';

/**
 * What the program preview route can show: every screen, with every named fixture of the shape that
 * screen takes (FAM-1 plan §4, §8).
 *
 * **One list, three readers.** The route's index links to each entry, the route's parser accepts
 * exactly these, and `e2e/program-preview-a11y.spec.ts` scans each one. So a lane that adds a state
 * adds a fixture to the contract and edits nothing here, and a screen can never be on the route
 * without being in the scan.
 *
 * **Beta 1's pending fixtures are listed beside each main map** (chunk 0 PR 10, P71): a lane builds
 * its screen against them here before the writer behind them exists. Their names are disjoint from
 * the main maps' (`fixtures.test.ts` holds it), so one name picks one fixture.
 *
 * Data only, with relative and workspace imports only: the Playwright spec imports this module, and
 * it must not pull a component in with it.
 */

export const PROGRAM_PREVIEW_PATH = '/design/program';

/**
 * Each read shape the preview shows, main then pending (P71), and the sources the fakes are seeded
 * from: the one place the maps are merged. The harness, its test and the screens below read these.
 */
export const PREVIEW_PROGRAM_VIEWS = { ...PROGRAM_VIEW_FIXTURES, ...PENDING_PROGRAM_VIEW_FIXTURES };
export const PREVIEW_PROGRAM_VIEW_SOURCES = {
  ...PROGRAM_VIEW_FIXTURE_SOURCES,
  ...PENDING_PROGRAM_VIEW_FIXTURE_SOURCES,
};
export const PREVIEW_DAY_PLANS = { ...DAY_PLAN_FIXTURES, ...PENDING_DAY_PLAN_FIXTURES };
export const PREVIEW_DAY_SOURCES = {
  ...DAY_PLAN_FIXTURE_SOURCES,
  ...PENDING_DAY_PLAN_FIXTURE_SOURCES,
};

/** The route's search params. `fail=next` arms the fake's switch: the next write answers `retry`. */
export const PREVIEW_PARAM = { screen: 'screen', fixture: 'fixture', fail: 'fail' } as const;
export const PREVIEW_FAIL_NEXT = 'next';

/** Each screen: its name on the index, the lane that fills it in, and its fixtures by name. */
export const PREVIEW_SCREENS = {
  'programs-list': {
    title: 'Programs list',
    lane: 'B',
    fixtures: Object.keys(PROGRAM_LIST_FIXTURES),
  },
  program: {
    title: 'Program page',
    lane: 'B',
    fixtures: Object.keys(PREVIEW_PROGRAM_VIEWS),
  },
  'workout-editor': {
    title: 'Workout editor',
    lane: 'B',
    fixtures: Object.keys(WORKOUT_DRAFT_FIXTURES),
  },
  day: {
    title: 'Day page',
    lane: 'C',
    fixtures: Object.keys(PREVIEW_DAY_PLANS),
  },
  // Lane O's two screens (chunk 0 PR 13, P77): their states are the fakes' seeds, not read
  // fixtures. Every setup result leaves for a live route on a tap (`preview-seeds.ts`), accepted
  // on a dev route.
  setup: {
    title: 'Household setup',
    lane: 'O',
    fixtures: Object.keys(SETUP_SEEDS),
  },
  starter: {
    title: 'Starter',
    lane: 'O',
    fixtures: Object.keys(STARTER_SEEDS),
  },
} as const satisfies Record<string, { title: string; lane: string; fixtures: readonly string[] }>;

export type PreviewScreen = keyof typeof PREVIEW_SCREENS;
export const PREVIEW_SCREEN_NAMES = Object.keys(PREVIEW_SCREENS) as PreviewScreen[];

/** One thing the route mounts. */
export type PreviewSelection = { screen: PreviewScreen; fixture: string; failNext: boolean };

/**
 * The states that need the failing fake, beyond each screen × fixture: plan §8's "A ✓ that fails"
 * is `today-two-programs` with the next write failing.
 */
const FAILING: readonly PreviewSelection[] = [
  { screen: 'day', fixture: 'today-two-programs', failNext: true },
  // Each onboarding write's `retry` (P77).
  { screen: 'setup', fixture: 'setup-created', failNext: true },
  { screen: 'starter', fixture: 'starter-first-copy', failNext: true },
];

export function previewHref({ screen, fixture, failNext }: PreviewSelection): string {
  const params = new URLSearchParams({
    [PREVIEW_PARAM.screen]: screen,
    [PREVIEW_PARAM.fixture]: fixture,
  });
  if (failNext) params.set(PREVIEW_PARAM.fail, PREVIEW_FAIL_NEXT);
  return `${PROGRAM_PREVIEW_PATH}?${params}`;
}

/** Every state on the route, in the index's order: each screen's fixtures, then its failing ones. */
export function previewEntries(): PreviewSelection[] {
  return PREVIEW_SCREEN_NAMES.flatMap((screen) => [
    ...PREVIEW_SCREENS[screen].fixtures.map((fixture) => ({ screen, fixture, failNext: false })),
    ...FAILING.filter((entry) => entry.screen === screen),
  ]);
}

/**
 * Where the day preview's athlete switcher goes for one athlete: the first day fixture that is that
 * athlete's, or `current` when the fixtures hold none for them. Built from the contract's fixture
 * list, never from a request, so every link the switcher shows is a state this route lists.
 *
 * The real page's `hrefFor` opens the athlete's today; the preview has no "today" page, so it opens
 * the first state it has for them.
 */
export function dayPreviewHrefFor(current: PreviewSelection): (profilePublicId: string) => string {
  return (profilePublicId) => {
    const fixture = Object.entries(DAY_PLAN_FIXTURES).find(
      ([, plan]) => plan.profilePublicId === profilePublicId,
    )?.[0];
    return previewHref(fixture ? { screen: 'day', fixture, failNext: false } : current);
  };
}

/** Where the day preview's Programs link goes: the preview's own Programs list. */
export const PREVIEW_PROGRAMS_HREF = previewHref({
  screen: 'programs-list',
  fixture: 'programs-list',
  failNext: false,
});

/**
 * Where a program's name on the day preview goes (FAM-1 15c, plan D49): the first Program page
 * fixture that is that program, or the preview's Programs list when the fixtures hold no page for
 * it. Built from the contract's fixture list, never from a request, so every link the line shows
 * is a state this route lists.
 *
 * The real page passes `programPath`, which opens `/programs/<id>`. The preview has no such
 * route, so it opens the nearest state it has, as the athlete switcher and the Programs link do.
 */
export function programPreviewHref(programPublicId: string): string {
  const fixture = Object.entries(PROGRAM_VIEW_FIXTURES).find(
    ([, view]) => view.programPublicId === programPublicId,
  )?.[0];
  return fixture
    ? previewHref({ screen: 'program', fixture, failNext: false })
    : PREVIEW_PROGRAMS_HREF;
}

/** A short name for one state: `day · today-two-programs · the next write fails`. */
export function previewLabel({ screen, fixture, failNext }: PreviewSelection): string {
  return `${screen} · ${fixture}${failNext ? ' · the next write fails' : ''}`;
}

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * The selection the search params name, or `null` for the index. An unknown screen or fixture is
 * `null` too: the route then lists what exists instead of rendering a screen with no data.
 */
export function parsePreview(searchParams: SearchParams): PreviewSelection | null {
  const one = (key: string) => {
    const value = searchParams[key];
    return typeof value === 'string' ? value : undefined;
  };
  const screen = PREVIEW_SCREEN_NAMES.find((name) => name === one(PREVIEW_PARAM.screen));
  const fixture = one(PREVIEW_PARAM.fixture);
  if (!screen || !fixture) return null;
  if (!(PREVIEW_SCREENS[screen].fixtures as readonly string[]).includes(fixture)) return null;
  return { screen, fixture, failNext: one(PREVIEW_PARAM.fail) === PREVIEW_FAIL_NEXT };
}
