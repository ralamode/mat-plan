// @vitest-environment jsdom
import { todayTwoPrograms } from '@mat-plan/shared/program/fixtures';
import { cleanup, within } from '@testing-library/react';
import { memo, type ComponentProps, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';

import { DAY_COPY } from './day-copy';
import { card, held, makeMount, press, tick } from './day-test-utils';

/**
 * PERF-3 1b: a tap re-renders its row, its card and its workout's heading, and nothing else (plan
 * `perf-3b-page-rerender.md` § Acceptance; day-page.md invariant 7). Each card's and workout's
 * render is counted by wrapping its memoised component's own function, so a render for any reason
 * counts: new props, its own state, or a context value that changed.
 */

const renders = vi.hoisted(() => new Map<string, number>());
const bump = (key: string) => renders.set(key, (renders.get(key) ?? 0) + 1);

/** The memoised component, re-memoised around a function that counts each render of the original. */
function counted<P extends object>(component: unknown, keyOf: (props: P) => string) {
  const render = (component as { type: (props: P) => ReactNode }).type;
  return memo(function Counted(props: P) {
    bump(keyOf(props));
    return render(props);
  });
}

vi.mock('./item-card', async (importOriginal) => {
  const original = await importOriginal<typeof import('./item-card')>();
  return {
    ...original,
    ItemCard: counted<ComponentProps<typeof original.ItemCard>>(
      original.ItemCard,
      (p) => `item:${p.workout.name}/${p.item.name}`,
    ),
  };
});
vi.mock('./workout-card', async (importOriginal) => {
  const original = await importOriginal<typeof import('./workout-card')>();
  return {
    ...original,
    WorkoutCard: counted<ComponentProps<typeof original.WorkoutCard>>(
      original.WorkoutCard,
      (p) => `workout:${p.workout.name}`,
    ),
  };
});

// One router for every render, as Next's is: a new object each call would change the day's
// context value on every render, and re-render every card for a reason the app never has.
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  router.refresh.mockReset();
  renders.clear();
});

const { mountHeld } = makeMount(createFakeDayActions);

/** What rendered since the last call, as sorted keys. */
function renderedSince(): string[] {
  const keys = [...renders.keys()].sort();
  renders.clear();
  return keys;
}

describe('a tap re-renders only its row, its card and its workout (PERF-3 1b)', () => {
  // The tapped row re-renders inside its card (`SingleItem` or `SetItem`, from its own state), so
  // the card itself is never counted: a count on any card is a render from above or from context.
  it('a ✓ on a single row: no card re-renders from above, and only its workout does', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    renderedSince();
    hold.gate = held();
    await press(tick(card('Evening stretch', 'Hamstring stretch')));
    expect(renderedSince()).toEqual(['workout:Evening stretch']);
    await hold.gate.resolve();
  });

  it('a ✓ on a set: no card re-renders from above, and only its workout does', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    renderedSince();
    hold.gate = held();
    await press(
      within(card('Morning habits', 'Push-ups')).getByRole('button', {
        name: DAY_COPY.logLabel(DAY_COPY.setLabel('Push-ups', 1)),
      }),
    );
    expect(renderedSince()).toEqual(['workout:Morning habits']);
    await hold.gate.resolve();
  });
});
