// @vitest-environment jsdom
import type { DayPlan, ProgramView } from '@mat-plan/shared';
import {
  DAY_PLAN_FIXTURES,
  G1_READ_PATHS,
  PENDING_DAY_PLAN_FIXTURES,
  PENDING_PROGRAM_VIEW_FIXTURES,
  programsList,
  READ_FIXTURE_MAPS,
} from '@mat-plan/shared/program/fixtures';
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

describe('the shipped screens render a pending fixture as they render it without its G1 keys', () => {
  it.each(Object.entries(PENDING_DAY_PLAN_FIXTURES))('DayScreen, %s', (_name, plan) => {
    const stripped = withoutPaths(plan, G1_READ_PATHS);
    expect(g1PathsOf(stripped)).toEqual([]);
    expect(dayHtml(plan)).toBe(dayHtml(stripped));
  });
  it.each(Object.entries(PENDING_PROGRAM_VIEW_FIXTURES))('ProgramScreen, %s', (_name, view) => {
    const stripped = withoutPaths(view, G1_READ_PATHS);
    expect(g1PathsOf(stripped)).toEqual([]);
    expect(programHtml(view)).toBe(programHtml(stripped));
  });
});

describe('the proof’s controls', () => {
  const pendingPaths = new Set(
    [
      ...Object.values(PENDING_DAY_PLAN_FIXTURES),
      ...Object.values(PENDING_PROGRAM_VIEW_FIXTURES),
    ].flatMap((fixture) => [...valuePaths(fixture)]),
  );
  const mainPaths = new Set(
    Object.entries(READ_FIXTURE_MAPS)
      .filter(([map]) => !map.startsWith('PENDING_'))
      .flatMap(([, fixtures]) => Object.values(fixtures).flatMap((f) => [...valuePaths(f)])),
  );

  it('a render is stable: one fixture rendered twice is the same HTML (A31)', () => {
    const plan = PENDING_DAY_PLAN_FIXTURES['worst-case-day'];
    expect(dayHtml(plan)).toBe(dayHtml(plan));
  });

  it('every key path a pending fixture holds and no main fixture does is a G1 path, or below one', () => {
    const added = [...pendingPaths].filter((path) => !mainPaths.has(path));
    expect(added.length).toBeGreaterThan(0);
    expect(added.filter((path) => !isPathCovered(path, G1_READ_PATHS))).toEqual([]);
  });

  it('catches a new key planted beside a listed one (control)', () => {
    const [first, ...rest] = PENDING_DAY_PLAN_FIXTURES['moved-onto-a-due-day'].workouts;
    const planted = { workouts: [{ ...first, movedX: true }, ...rest] };
    const uncovered = [...valuePaths(planted)].filter(
      (path) => !mainPaths.has(path) && !isPathCovered(path, G1_READ_PATHS),
    );
    expect(uncovered).toEqual(['workouts[].movedX']);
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
