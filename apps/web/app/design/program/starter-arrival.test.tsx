// @vitest-environment jsdom
import type { ProgramActions } from '@mat-plan/shared';
import { starterStandIn } from '@mat-plan/shared/program/fixtures';
import { COPY_STARTER_RESULTS } from '@mat-plan/shared/program/fixtures/pending';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { ONBOARDING_COPY } from '@/components/onboarding/onboarding-copy';
import { StarterScreen } from '@/components/onboarding/starter-screen';
import { BUILDER_COPY } from '@/components/program-builder/builder-text';
import { ProgramScreen } from '@/components/program-builder/program-screen';
import { ARRIVAL_MS, takeArrival } from '@/lib/arrival';

/**
 * From the starter's copy to the program page, with both real screens. It sits here because they
 * are two lanes' and neither may import the other's (`test/lane-imports.test.ts`).
 */

const COPY = ONBOARDING_COPY.starter;
/** The program page only shows its arrival here: no case calls an action. */
const NO_ACTIONS = {} as ProgramActions;

afterEach(() => {
  cleanup();
  push.mockClear();
  takeArrival(starterStandIn.programPublicId); // drop any note a case left
});

// One commit takes the starter off and puts the program page on, as Next's navigation does: the
// page's effects must run after the starter's cleanup.
it.each([
  ['takes focus from the button that is gone', false],
  ['leaves focus where the person has moved it', true],
])(
  '🔴 after a page change slower than ARRIVAL_MS the program page says it was copied, and %s',
  async (_, moved) => {
    const pages = (page: ReactNode) => (
      <>
        <input aria-label="elsewhere" />
        {page}
      </>
    );
    const view = render(
      pages(
        <StarterScreen
          key="starter"
          program={starterStandIn}
          clientId="019826b4-0000-7000-8000-000000022101"
          copyStarter={() => Promise.resolve(COPY_STARTER_RESULTS.created)}
        />,
      ),
    );
    const button = screen.getByRole('button', { name: ONBOARDING_COPY.makeCopy });
    button.focus();
    fireEvent.click(button);
    await waitFor(() => expect(push).toHaveBeenCalled());
    const elsewhere = screen.getByLabelText('elsewhere');
    if (moved) elsewhere.focus();
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + ARRIVAL_MS + 1_000);
    try {
      view.rerender(
        pages(<ProgramScreen key="program" program={starterStandIn} actions={NO_ACTIONS} />),
      );
    } finally {
      now.mockRestore();
    }
    // The bar sets its text a frame after the report.
    expect(await screen.findByText(COPY.copied(starterStandIn.name))).toBeTruthy();
    expect(document.activeElement).toBe(
      moved ? elsewhere : screen.getByRole('heading', { name: BUILDER_COPY.workouts }),
    );
  },
);
