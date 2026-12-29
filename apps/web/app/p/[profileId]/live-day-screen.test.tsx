// @vitest-environment jsdom
import { ON_PROGRAM, type DayActions, type DayPlan } from '@mat-plan/shared';
import {
  PENDING_DAY_PLAN_FIXTURES,
  pendingDaySeed,
} from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { EXTRA_COPY } from '@/components/day/day-copy';

import { LiveDayScreen } from './live-day-screen';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(cleanup);

const PUSH_UPS = 'Push-ups';
const day = (name: 'extras-today' | 'extras-after-remove') =>
  structuredClone(PENDING_DAY_PLAN_FIXTURES[name]) as DayPlan;
const button = (name: string) => screen.getByRole('button', { name });
const click = (target: HTMLElement) =>
  act(async () => {
    target.focus();
    fireEvent.click(target);
  });

describe('LiveDayScreen: the screen as the live page mounts it (BETA1-G1 2w8)', () => {
  it('🔴 off a program, Remove on the only extra keeps the screen, so its Undo stays', async () => {
    const start = day('extras-today');
    start.onProgram = ON_PROGRAM.never;
    start.workouts = [];
    start.extras = start.extras!.slice(0, 1);
    function Page() {
      const [plan, setPlan] = useState(start);
      const [actions] = useState(
        () => createFakeDayActions(start, setPlan, pendingDaySeed('extras-today')).actions,
      );
      // `dayPageView`'s `screen` for an athlete on no program with no workouts.
      return (
        <main>
          <LiveDayScreen shown={Boolean(plan.extras?.length)} plan={plan} actions={actions} />
        </main>
      );
    }
    render(<Page />);
    await click(button(EXTRA_COPY.removeLabel(PUSH_UPS)));
    const undo = button(EXTRA_COPY.undoLabel(PUSH_UPS));
    expect(document.activeElement).toBe(undo);
    await click(undo);
    expect(button(EXTRA_COPY.removeLabel(PUSH_UPS))).toBeTruthy();
  });

  it('never shown, it renders nothing', () => {
    const plan = day('extras-after-remove');
    const { container } = render(
      <LiveDayScreen shown={false} plan={plan} actions={{} as DayActions} />,
    );
    expect(container.textContent).toBe('');
  });
});
