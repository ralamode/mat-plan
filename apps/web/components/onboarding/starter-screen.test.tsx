// @vitest-environment jsdom
import { PROGRAM_REFUSAL, type CopyStarterResult, type ProgramActions } from '@mat-plan/shared';
import { starterStandIn } from '@mat-plan/shared/program/fixtures';
import { COPY_STARTER_RESULTS } from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { programPreviewHref } from '@/app/design/program/preview-registry';
import { BUILDER_COPY } from '@/components/program-builder/builder-text';
import { ProgramScreen } from '@/components/program-builder/program-screen';
import { ARRIVAL_MS, takeArrival } from '@/lib/arrival';
import { programPath } from '@/lib/program-routes';

import { ONBOARDING_COPY } from './onboarding-copy';
import { starterOutcome } from './starter-copy';
import { StarterScreen } from './starter-screen';
import { starterWorkoutLine } from './starter-text';

/**
 * COMPONENT TIER for the starter screen (lane O's plan § O-8): the read-only page, then one case per
 * `CopyStarterResult` with its next step and announcement, the double tap, a lost response, an answer
 * that lands after the screen is gone, and a refusal repeated on a second tap.
 * Layout, contrast, 44px targets and 360px are the preview route's a11y walk.
 */

const COPY = ONBOARDING_COPY.starter;
const CLIENT_ID = '019826b4-0000-7000-8000-000000022101';
const COPY_ID = starterStandIn.programPublicId;
const PREVIEW_HREF = programPreviewHref(COPY_ID);
/** The program page here only shows its arrival: no case calls an action. */
const NO_ACTIONS = {} as ProgramActions;

afterEach(() => {
  cleanup();
  push.mockClear();
  takeArrival(COPY_ID); // drop any note a case left
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function mount(
  answer: (input: { clientId: string }) => Promise<CopyStarterResult>,
  copyHref?: string,
) {
  const copyStarter = vi.fn(answer);
  const view = render(
    <StarterScreen
      program={starterStandIn}
      clientId={CLIENT_ID}
      copyStarter={copyStarter}
      copyHref={copyHref}
    />,
  );
  return { copyStarter, view };
}

const answering = (result: CopyStarterResult) => () => Promise.resolve(result);
/** The one button, whatever it reads ("Copying…" while pending). */
const button = () => screen.getByRole('button');
const alert = () => screen.getByRole('alert');

describe('starterWorkoutLine: the programs page’s words, pinned here too', () => {
  // The same literals as builder-text.test.ts pins for `workoutSummary`: the two copies drift only
  // if one of these tests changes.
  it('says the items and the days, or that it is on no day', () => {
    expect(starterWorkoutLine(6, [1, 2, 3, 4, 5, 6])).toBe(
      '6 items · Used Mon, Tue, Wed, Thu, Fri, Sat',
    );
    expect(starterWorkoutLine(1, [])).toBe('1 item · Not on any day yet');
  });
});

describe('StarterScreen: the starter, read-only', () => {
  it('has one <h1>, the program’s name, and both O2 lines', () => {
    mount(answering(COPY_STARTER_RESULTS.created));
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.textContent).toBe(starterStandIn.name);
    const text = document.body.textContent ?? '';
    expect(text).toContain(ONBOARDING_COPY.aiLine);
    expect(text).toContain(ONBOARDING_COPY.noFailure);
    expect(text).toContain(ONBOARDING_COPY.noLoads);
  });

  it('shows each workout as a labelled section, with its items and days in the program page’s words', () => {
    mount(answering(COPY_STARTER_RESULTS.created));
    expect(starterStandIn.workouts.length).toBeGreaterThan(0);
    for (const workout of starterStandIn.workouts) {
      const section = screen.getByRole('region', { name: workout.name });
      expect(section.querySelector('h2')?.textContent).toBe(workout.name);
      expect(section.textContent).toContain(starterWorkoutLine(workout.itemCount, workout.usedOn));
    }
  });

  it('offers no link and no input before a copy exists: the one control is the button', () => {
    const { view } = mount(answering(COPY_STARTER_RESULTS.created));
    expect(view.container.querySelectorAll('a, input, textarea, select')).toHaveLength(0);
    expect(button().textContent).toBe(ONBOARDING_COPY.makeCopy);
    const hint = screen.getByText(COPY.copyHint);
    expect(hint.id).toBeTruthy();
    expect(button().getAttribute('aria-describedby')).toBe(hint.id);
  });

  it('never says nobody is put on it (the plan holds that line for the contract owner)', () => {
    mount(answering(COPY_STARTER_RESULTS.created));
    expect(document.body.textContent).not.toMatch(/nobody/i);
  });
});

describe('StarterScreen: each CopyStarterResult and its next step', () => {
  it('a first copy opens the copy where the caller says, and notes the arrival as the screen leaves', async () => {
    const { copyStarter, view } = mount(answering(COPY_STARTER_RESULTS.created), PREVIEW_HREF);
    fireEvent.click(button());
    await waitFor(() => expect(push).toHaveBeenCalledWith(PREVIEW_HREF));
    expect(copyStarter).toHaveBeenCalledWith({ clientId: CLIENT_ID });
    // Pending until the page changes: no second-tap window.
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(button().textContent).toBe(COPY.copying);
    expect(takeArrival(COPY_ID)).toBeNull();
    view.unmount();
    expect(takeArrival(COPY_ID)).toBe(COPY.copied(starterStandIn.name));
  });

  // One commit takes the starter off and puts the program page on, as Next's navigation does, with
  // the real page as the reader: its effects must run after the starter's cleanup.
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
            clientId={CLIENT_ID}
            copyStarter={answering(COPY_STARTER_RESULTS.created)}
          />,
        ),
      );
      button().focus();
      fireEvent.click(button());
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

  it('leaving after “you already have a copy”, not opened, notes no arrival', async () => {
    const { view } = mount(answering(COPY_STARTER_RESULTS.existed));
    await act(async () => {
      fireEvent.click(button());
    });
    view.unmount();
    expect(takeArrival(COPY_ID)).toBeNull();
  });

  it('with no href from the caller, a first copy opens the program page the result names', async () => {
    mount(answering(COPY_STARTER_RESULTS.created));
    fireEvent.click(button());
    await waitFor(() => expect(push).toHaveBeenCalledWith(programPath(COPY_ID)));
  });

  it('existed: "You already have a copy" shows above "Open your copy", whose name says both, and which replaces the button and takes focus', async () => {
    mount(answering(COPY_STARTER_RESULTS.existed));
    expect(screen.queryByText(ONBOARDING_COPY.alreadyHave)).toBeNull();
    // Inside `act`, the answer, its render and the focus effect are all done on return.
    await act(async () => {
      fireEvent.click(button());
    });
    const line = screen.getByText(ONBOARDING_COPY.alreadyHave);
    expect(push).not.toHaveBeenCalled();
    // The copy button is gone: the one action now opens the copy.
    expect(screen.queryByRole('button')).toBeNull();
    const link = screen.getByRole('link', {
      name: `${ONBOARDING_COPY.alreadyHave} ${COPY.openCopy}`,
    });
    expect(link.textContent).toBe(COPY.openCopy);
    expect(link.getAttribute('href')).toBe(programPath(COPY_ID));
    // Heard once: focus reads the name, so neither a description nor a live region repeats the line.
    expect(link.getAttribute('aria-describedby')).toBeNull();
    expect(line.closest('[role="status"], [role="alert"], [aria-live]')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.activeElement).toBe(link);
    // The line comes first, as in the prototype, so it is seen with the action under the thumb.
    expect(line.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(takeArrival(COPY_ID)).toBeNull();
    fireEvent.click(link);
    // Nothing was copied (K11), so the program page does not say "copied".
    expect(takeArrival(COPY_ID)).toBe(COPY.opened);
  });

  it('limit_reached: an alert that the household can take no more programs', async () => {
    mount(answering({ ok: false, reason: PROGRAM_REFUSAL.limit_reached }));
    expect(alert().textContent).toBe('');
    fireEvent.click(button());
    await waitFor(() => expect(alert().textContent).toBe(COPY.full));
    expect(push).not.toHaveBeenCalled();
    // The button names the refusal, so it is heard again on returning to the button.
    expect(button().getAttribute('aria-describedby')?.split(' ')).toContain(alert().id);
    expect(button().getAttribute('aria-disabled')).toBeNull();
  });

  it('retry: an alert with the builder’s copy words, and the button back', async () => {
    mount(answering(COPY_STARTER_RESULTS.refused));
    fireEvent.click(button());
    await waitFor(() => expect(alert().textContent).toBe(COPY.failed));
    expect(button().textContent).toBe(ONBOARDING_COPY.makeCopy);
  });

  it('a lost response behaves as retry, and the next tap sends the same clientId', async () => {
    const { copyStarter } = mount(() => Promise.reject(new Error('network')));
    fireEvent.click(button());
    await waitFor(() => expect(alert().textContent).toBe(COPY.failed));
    fireEvent.click(button());
    await waitFor(() => expect(copyStarter).toHaveBeenCalledTimes(2));
    expect(copyStarter.mock.calls.map(([input]) => input)).toEqual([
      { clientId: CLIENT_ID },
      { clientId: CLIENT_ID },
    ]);
  });

  it('a double tap sends one request', async () => {
    const answer = deferred<CopyStarterResult>();
    const { copyStarter } = mount(() => answer.promise);
    fireEvent.click(button());
    fireEvent.click(button());
    expect(copyStarter).toHaveBeenCalledTimes(1);
    await act(async () => answer.resolve(COPY_STARTER_RESULTS.created));
    expect(copyStarter).toHaveBeenCalledTimes(1);
  });

  it.each<[string, CopyStarterResult | 'lost']>([
    ['a first copy', COPY_STARTER_RESULTS.created],
    ['“you already have a copy”', COPY_STARTER_RESULTS.existed],
    ['a refusal', COPY_STARTER_RESULTS.refused],
    ['a full household', { ok: false, reason: PROGRAM_REFUSAL.limit_reached }],
    ['a lost response', 'lost'],
  ])(
    '%s that lands after leaving the screen opens nothing and notes no arrival',
    async (_, late) => {
      const answer = deferred<CopyStarterResult>();
      const { copyStarter, view } = mount(() => answer.promise);
      fireEvent.click(button());
      expect(copyStarter).toHaveBeenCalledTimes(1);
      view.unmount();
      await act(async () =>
        late === 'lost' ? answer.reject(new Error('network')) : answer.resolve(late),
      );
      // The person has moved on: a late answer must not pull them to the copy, nor leave a note that
      // a later visit to the program page would read as "copied".
      expect(push).not.toHaveBeenCalled();
      expect(takeArrival(COPY_ID)).toBeNull();
    },
  );

  it('a second tap after a refusal clears the alert while it is out, so the same refusal is read again', async () => {
    const second = deferred<CopyStarterResult>();
    const { copyStarter } = mount(
      vi
        .fn<(input: { clientId: string }) => Promise<CopyStarterResult>>()
        .mockResolvedValueOnce(COPY_STARTER_RESULTS.refused)
        .mockReturnValueOnce(second.promise),
    );
    fireEvent.click(button());
    await waitFor(() => expect(alert().textContent).toBe(COPY.failed));
    fireEvent.click(button());
    expect(copyStarter).toHaveBeenCalledTimes(2);
    // Pending: the old refusal is gone and the button no longer names it.
    expect(button().textContent).toBe(COPY.copying);
    expect(alert().textContent).toBe('');
    expect(button().getAttribute('aria-describedby')?.split(' ')).not.toContain(alert().id);
    await act(async () => second.resolve(COPY_STARTER_RESULTS.refused));
    expect(alert().textContent).toBe(COPY.failed);
  });

  it('an unknown reason word is retry (the result is typed, not parsed)', () => {
    const unknown = { ok: false, reason: 'something_new' } as unknown as CopyStarterResult;
    expect(starterOutcome(unknown)).toEqual({ kind: 'refused', text: COPY.failed });
  });
});
