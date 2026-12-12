// @vitest-environment jsdom
import type { DayPlan, ProgramView } from '@mat-plan/shared';
import { DAY_PLAN_FIXTURES, programsList } from '@mat-plan/shared/program/fixtures';
import {
  G1_READ_PATHS,
  PENDING_DAY_PLAN_FIXTURES,
  PENDING_PROGRAM_VIEW_FIXTURES,
  READ_FIXTURE_MAPS,
} from '@mat-plan/shared/program/fixtures/pending';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DayScreen } from '@/components/day/day-screen';
import { ProgramScreen } from '@/components/program-builder/program-screen';

import {
  isPathCovered,
  valuePaths,
  withoutPaths,
} from '../../../../../packages/shared/src/test-support/deep-keys';
import { createFakeDayActions, createFakeProgramActions } from './fakes';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

/**
 * **Gate A's consumer proof, by its true name: "a render with the new keys equals a render without
 * them"** (Beta 1 chunk 0 plan § PR 7; refresh P48). Each pending fixture is rendered by the
 * SHIPPED day or program screen, and the HTML equals the render of the same fixture with its G1
 * keys removed (`G1_READ_PATHS`, by path).
 *
 * It proves the shipped screens neither break on the new keys nor show anything for them. **It does
 * NOT prove any screen uses them:** that is each lane's own test, listed in its `owed.test.ts`. A
 * lane that starts reading a key changes this proof for that fixture in its own PR (the fixture
 * moves to its main map at its Gate B).
 */

afterEach(cleanup);

/**
 * The HTML with React's `useId` ids named by order of first appearance: each render draws new ids
 * from one counter, so two renders of one fixture differ only there (the stability control below).
 */
function stableIds(html: string) {
  const seen = new Map<string, string>();
  return html.replace(/_r_[0-9a-z]+_/g, (id) => {
    if (!seen.has(id)) seen.set(id, `id${seen.size}`);
    return seen.get(id)!;
  });
}

/** The G1 key paths a value still holds: the stripped input must hold none, or the proof is void. */
const g1PathsOf = (value: unknown) =>
  [...valuePaths(value)].filter((path) => isPathCovered(path, G1_READ_PATHS));

const dayHtml = (plan: DayPlan) => {
  const html = render(
    <DayScreen plan={plan} actions={createFakeDayActions(plan, () => {}).actions} />,
  ).container.innerHTML;
  cleanup();
  return stableIds(html);
};
const programHtml = (program: ProgramView) => {
  const seed = { programs: [...programsList], program, items: [] };
  const html = render(
    <ProgramScreen program={program} actions={createFakeProgramActions(seed, () => {}).actions} />,
  ).container.innerHTML;
  cleanup();
  return stableIds(html);
};

/**
 * **The G1 keys the day screen now reads**, each added by the lane PR that starts reading it (the
 * docblock above; lane/day-page/pending-render-exempt). The day screen's proof leaves exactly these
 * in place and still strips, and asserts absent, every other G1 path, so it still proves the screen
 * ignores the rest. Each one has a control below: removing it changes a fixture's render.
 *
 * - `rows[].unticked`: an un-ticked set opens holding its numbers (chunk 3a L1-1, spec L5).
 * - `movedAway`: the old day's "moved to" line (chunk 3a L1-3, spec P4).
 * - `workouts[].moved`: the new day's "Moved here from", and the Move day slot's `firstDueDay`
 *   (chunk 3a L1-3, spec P4; crossing 1).
 * - `extras`: the day's Extras section, each extra's card (chunk 3a L1-4, spec L11).
 * - `rows[].logged.origins`: a logged set's reps copied from another set read "as set n" or
 *   "copied" (chunk 3a L1-2, spec L4). Only the reps' origin; the quantities' stay unread below.
 */
const DAY_SCREEN_READS = [
  'workouts[].items[].rows[].unticked',
  'movedAway',
  'workouts[].moved',
  'extras',
  'workouts[].items[].rows[].logged.origins',
] as const;
/**
 * Below a read key, what the screen still does not read: stripped and asserted absent like any G1
 * path (an exemption by prefix would otherwise excuse it too). `unticked.origins` is read only by
 * a ✓ (L1-2: a reps sent as held keeps a held copy's set), so no first render reads it; a logged
 * row's quantity origins are not shown; the moves' `reason` for the shared reason labels; an away move's `fromDay` and `firstDueDay`, and
 * a moved-in one's `toDay`, are not shown at all. The moves' `canMoveBack` is read only after a
 * move, by the line's Move back (L1-3b, `components/day/move-back-line.test.tsx`), so no first
 * render reads it and it stays stripped here. An extra's `itemPublicId` is not shown (its card names
 * the item and acts on its entry).
 */
const DAY_UNREAD_BELOW = [
  'workouts[].items[].rows[].unticked.origins',
  'workouts[].items[].rows[].logged.origins.quantities',
  'movedAway[].fromDay',
  'movedAway[].firstDueDay',
  'movedAway[].reason',
  'movedAway[].canMoveBack',
  'workouts[].moved.toDay',
  'workouts[].moved.reason',
  'workouts[].moved.canMoveBack',
  'extras[].itemPublicId',
];
const DAY_STRIPPED = [
  ...G1_READ_PATHS.filter((path) => !(DAY_SCREEN_READS as readonly string[]).includes(path)),
  ...DAY_UNREAD_BELOW,
];

/**
 * **The G1 keys the program screen now reads**, as `DAY_SCREEN_READS` (lane/day-page/pending-render-exempt;
 * board answer programs-pages-4).
 *
 * - `athletes[].occurrences`: each row's "Moved" lines (chunk 4a P2b, spec P2). Only moved entries
 *   render, and only their names and days; the Move a day trigger never reads the list (the second
 *   control below).
 */
const PROGRAM_SCREEN_READS = ['athletes[].occurrences'] as const;
/** Below it, what the rows do not read: stripped and asserted absent like any G1 path. */
const PROGRAM_UNREAD_BELOW = [
  'athletes[].occurrences[].reason',
  'athletes[].occurrences[].started',
  'athletes[].occurrences[].canMoveBack',
  'athletes[].occurrences[].programName',
  'athletes[].occurrences[].fromDay',
];
const PROGRAM_STRIPPED = [
  ...G1_READ_PATHS.filter((path) => !(PROGRAM_SCREEN_READS as readonly string[]).includes(path)),
  ...PROGRAM_UNREAD_BELOW,
];
/** Moved or not is `onDay !== firstDueDay` (the shape's docblock). */
const isMovedEntry = (o: { onDay: string; firstDueDay: string }) => o.onDay !== o.firstDueDay;

describe('the shipped screens render a pending fixture as they render it without its G1 keys', () => {
  it.each(Object.entries(PENDING_DAY_PLAN_FIXTURES))('DayScreen, %s', (_name, plan) => {
    const stripped = withoutPaths(plan, DAY_STRIPPED);
    const unexcused = (path: string) =>
      !isPathCovered(path, DAY_SCREEN_READS) || isPathCovered(path, DAY_UNREAD_BELOW);
    expect(g1PathsOf(stripped).filter(unexcused)).toEqual([]);
    expect(dayHtml(plan)).toBe(dayHtml(stripped));
  });
  it.each([
    ['workouts[].items[].rows[].unticked', 'unticked-set'],
    ['movedAway', 'move-source'],
    ['workouts[].moved', 'move-destination'],
    ['extras', 'extras-today'],
    ['workouts[].items[].rows[].logged.origins', 'origins-and-marked-weight'],
  ] as const)(
    'DayScreen reads each key it is excused from: removing `%s` changes `%s`',
    (path, name) => {
      const plan = PENDING_DAY_PLAN_FIXTURES[name];
      expect(DAY_SCREEN_READS.every((read) => G1_READ_PATHS.includes(read))).toBe(true);
      expect(dayHtml(withoutPaths(plan, [path]))).not.toBe(dayHtml(plan));
    },
  );
  it.each(Object.entries(PENDING_PROGRAM_VIEW_FIXTURES))('ProgramScreen, %s', (_name, view) => {
    const stripped = withoutPaths(view, PROGRAM_STRIPPED);
    const unexcused = (path: string) =>
      !isPathCovered(path, PROGRAM_SCREEN_READS) || isPathCovered(path, PROGRAM_UNREAD_BELOW);
    expect(g1PathsOf(stripped).filter(unexcused)).toEqual([]);
    expect(programHtml(view)).toBe(programHtml(stripped));
  });
  it('ProgramScreen reads the key it is excused from: removing `athletes[].occurrences` changes `occurrences-two-programs`', () => {
    const view = PENDING_PROGRAM_VIEW_FIXTURES['occurrences-two-programs'];
    expect(PROGRAM_SCREEN_READS.every((read) => G1_READ_PATHS.includes(read))).toBe(true);
    expect(programHtml(withoutPaths(view, ['athletes[].occurrences']))).not.toBe(programHtml(view));
  });
  it('ProgramScreen reads only moved entries: a list cut to its unmoved ones renders as no list at all', () => {
    const view = PENDING_PROGRAM_VIEW_FIXTURES['occurrences-two-programs'];
    // One athlete's list is only its moved entries, so cut to the unmoved ones it is empty: a
    // control that an empty list (as against none) changes nothing, the trigger included.
    const index = view.athletes.findIndex((a) => a.occurrences?.some(isMovedEntry));
    expect(index).toBeGreaterThanOrEqual(0);
    const onlyMoved = {
      ...view,
      athletes: view.athletes.map((a, i) =>
        i === index ? { ...a, occurrences: a.occurrences!.filter(isMovedEntry) } : a,
      ),
    };
    const unmoved = {
      ...onlyMoved,
      athletes: onlyMoved.athletes.map((a) =>
        a.occurrences ? { ...a, occurrences: a.occurrences.filter((o) => !isMovedEntry(o)) } : a,
      ),
    };
    expect(unmoved.athletes[index]!.occurrences).toEqual([]);
    expect(programHtml(unmoved)).toBe(
      programHtml(withoutPaths(onlyMoved, ['athletes[].occurrences'])),
    );
  });
});

describe('the proof’s controls', () => {
  const pathsOf = (fixtures: Record<string, unknown>) =>
    new Set(Object.values(fixtures).flatMap((fixture) => [...valuePaths(fixture)]));
  // Day against day and view against view: a path one shape has is no alibi for the other (P48).
  const shapes = [
    {
      pending: pathsOf(PENDING_DAY_PLAN_FIXTURES),
      main: pathsOf(READ_FIXTURE_MAPS.DAY_PLAN_FIXTURES),
    },
    {
      pending: pathsOf(PENDING_PROGRAM_VIEW_FIXTURES),
      main: pathsOf(READ_FIXTURE_MAPS.PROGRAM_VIEW_FIXTURES),
    },
  ];
  const pendingPaths = new Set(shapes.flatMap((shape) => [...shape.pending]));
  const mainDayPaths = shapes[0]!.main;

  it('a render is stable: one fixture rendered twice is the same HTML (A31)', () => {
    const plan = PENDING_DAY_PLAN_FIXTURES['worst-case-day'];
    expect(dayHtml(plan)).toBe(dayHtml(plan));
  });

  it('every key path a pending fixture holds and no main fixture of its shape does is a G1 path, or below one', () => {
    for (const { pending, main } of shapes) {
      const added = [...pending].filter((path) => !main.has(path));
      expect(added.length).toBeGreaterThan(0);
      expect(added.filter((path) => !isPathCovered(path, G1_READ_PATHS))).toEqual([]);
    }
  });

  it('catches a new key planted beside a listed one, and a view’s key planted on a day (control)', () => {
    const [first, ...rest] = PENDING_DAY_PLAN_FIXTURES['moved-onto-a-due-day'].workouts;
    // `itemCount` is a ProgramView workout's key: a day's main paths must not excuse it.
    const planted = { workouts: [{ ...first, movedX: true, itemCount: 3 }, ...rest] };
    const uncovered = [...valuePaths(planted)].filter(
      (path) => !mainDayPaths.has(path) && !isPathCovered(path, G1_READ_PATHS),
    );
    expect(uncovered.sort()).toEqual(['workouts[].itemCount', 'workouts[].movedX']);
  });

  it('every listed path occurs in some pending fixture', () => {
    for (const path of G1_READ_PATHS) expect(pendingPaths.has(path), path).toBe(true);
  });

  it('removes by path: a key of the same name elsewhere stays', () => {
    const value = { days: 1, athletes: [{ days: 2, name: 'A' }] };
    expect(withoutPaths(value, ['athletes[].days'])).toEqual({
      days: 1,
      athletes: [{ name: 'A' }],
    });
  });

  it('a change to a key the screen reads changes the render (control)', () => {
    const plan = PENDING_DAY_PLAN_FIXTURES['moved-onto-a-due-day'];
    const [first, ...rest] = plan.workouts;
    if (!first) throw new Error('the fixture has no workout');
    const renamed = { ...plan, workouts: [{ ...first, name: 'Renamed' }, ...rest] };
    expect(dayHtml(renamed)).not.toBe(dayHtml(plan));
    // And the main fixtures hold no G1 key at all, so the proof is about the pending ones.
    for (const fixture of Object.values(DAY_PLAN_FIXTURES)) {
      expect([...valuePaths(fixture)].filter((p) => isPathCovered(p, G1_READ_PATHS))).toEqual([]);
    }
  });
});
