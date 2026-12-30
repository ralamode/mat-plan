// @vitest-environment jsdom
import {
  type CheckProgramWeight,
  keptProgramWeight,
  MAX_KEPT_PROGRAM_WEIGHTS,
  PROFILE_KIND,
  SURE_GRACE_MS,
} from '@mat-plan/shared';
import { RESTORE_CHECK_WEIGHTS } from '@mat-plan/shared/program/fixtures/pending';
import {
  KEPT_WEIGHTS_FIELD,
  keptWeightsFromForm,
} from '@mat-plan/shared/program/kept-weights-form';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/p/profile-actions', () => ({
  archiveAthleteAction: vi.fn(),
  restoreAthleteAction: vi.fn(),
}));
// The real loader, which a test can make slow or fail.
vi.mock('./load-restore-check', async (importOriginal) => {
  const real = await importOriginal<typeof import('./load-restore-check')>();
  return { ...real, loadRestoreCheck: vi.fn(real.loadRestoreCheck) };
});
// A Restore sent before the script loaded arrives as `useActionState`'s first state.
const arrived = await vi.hoisted(() => import('@/test/arrived-answer'));
vi.mock('react', (importOriginal) => arrived.reactWithFirstAnswers(importOriginal));

import { archiveAthleteAction, restoreAthleteAction } from '@/app/p/profile-actions';
import type { ActionState } from '@/app/p/[profileId]/action-state';
import { athleteRowId, RESTORE_CHECK_COPY } from '@/components/weights-check/restore-check-text';
import { RESTORE_LIST_COPY } from '@/components/weights-check/restore-list-text';
import { WEIGHTS_CHECK_COPY } from '@/components/weights-check/weights-check-text';
import { summaryOf } from '@/components/weights-check/weights-to-check';
import { ATHLETE_FORM_COPY, RATE_LIMITED, SETTINGS_COPY } from '@/lib/constants';
import { PROGRAMS_PATH } from '@/lib/program-routes';

import { AthleteList } from './athlete-list';
import { loadRestoreCheck, type RestoreCheckUi } from './load-restore-check';

/**
 * Restore asks about the weights first (chunk 9 plan P10), with a mocked action: the live one does
 * not answer `checkWeights` yet (R20 b). `event.timeStamp` is jsdom's `Date.now()`, so `pass()`
 * moves the clock past the double-tap grace. The layout is not visible here.
 */
const { profilePublicId, name } = RESTORE_CHECK_WEIGHTS[0].athletes[0];
const TWO = { profilePublicId, name };
const BEA = { profilePublicId: '019826b4-0000-7000-8000-0000000000b1', name: 'Bea' };
const LIVE = { profilePublicId: '019826b4-0000-7000-8000-0000000000c1', name: 'Cal' };
type Who = { profilePublicId: string; name: string };

const weightsFor = (who: Who): CheckProgramWeight[] =>
  RESTORE_CHECK_WEIGHTS.map((w) => ({
    ...w,
    athletes: w.athletes.map((a) => ({ ...a, ...who })),
  }));
const asks = (who: Who, checkWeights = weightsFor(who)): ActionState => ({
  ok: false,
  error: null,
  checkWeights,
});
const back = (who: Who): ActionState => ({ ok: true, error: null, savedId: who.profilePublicId });

const row = (who: Who, archived: boolean) => ({
  id: who.profilePublicId,
  name: who.name,
  kind: PROFILE_KIND.kid,
  archived,
  avatar: null,
  hasHistory: false,
});
const list = (gone: Who[] = [TWO, BEA], here: Who[] = [LIVE]) => (
  <AthleteList
    athletes={[...here.map((w) => row(w, false)), ...gone.map((w) => row(w, true))]}
    canArchive
    canExport={false}
  />
);

const answers = (...all: (ActionState | Promise<ActionState> | Error)[]) => {
  for (const one of all)
    vi.mocked(restoreAthleteAction).mockImplementationOnce(() =>
      one instanceof Error ? Promise.reject(one) : Promise.resolve(one),
    );
};
/** The kept list the nth request sent; `undefined` when it sent none. */
const kept = (n: number) =>
  keptWeightsFromForm(vi.mocked(restoreAthleteAction).mock.calls[n]![1].get(KEPT_WEIGHTS_FIELD));
const requests = () => vi.mocked(restoreAthleteAction).mock.calls.length;

const pass = () => vi.setSystemTime(Date.now() + SURE_GRACE_MS);
const click = (el: HTMLElement) => act(async () => void fireEvent.click(el));
const restoreOf = (who: Who) =>
  screen.getByRole('button', { name: SETTINGS_COPY.restoreFor(who.name) });
const checkOf = (who: Who) =>
  screen.queryByRole('group', { name: new RegExp(`${who.name} isn’t restored yet`) });
const box = () => screen.getByRole<HTMLInputElement>('checkbox');
const keep = (who: Who) =>
  screen.getByRole('button', { name: RESTORE_LIST_COPY.keepArchivedFor(who.name) });
const send = (who: Who) =>
  screen.getByRole('button', { name: RESTORE_LIST_COPY.restoreWithFor(who.name) });
/** Opens the check and waits out the grace. */
const opened = async (who: Who) => {
  await click(restoreOf(who));
  expect(checkOf(who)).toBeTruthy();
  pass();
};

// Loaded once, so a tap's answer is on screen when `click` returns.
beforeAll(async () => void (await loadRestoreCheck()));
beforeEach(() => {
  vi.mocked(loadRestoreCheck).mockClear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T12:00:00'));
});
afterEach(() => {
  cleanup();
  arrived.reset();
  vi.mocked(restoreAthleteAction).mockReset();
  vi.mocked(archiveAthleteAction).mockReset();
  vi.useRealTimers();
});

describe('Restore asks about the weights', () => {
  it('sends the empty list first, and an athlete with nothing to check is back in one tap', async () => {
    render(list());
    answers(back(TWO));
    await click(restoreOf(TWO));
    expect(kept(0)).toEqual([]);
    expect(checkOf(TWO)).toBeNull();
    expect(screen.getByText(SETTINGS_COPY.restoredResult(TWO.name))).toBeTruthy();
  });

  it('opens in their row: far first, each naming its program; focus on the heading, then the summary', async () => {
    render(list());
    answers(asks(TWO));
    await click(restoreOf(TWO));
    const check = checkOf(TWO)!;
    expect(check.closest('li')).toBe(restoreOf(TWO).closest('li'));
    const headings = within(check).getAllByRole('heading');
    expect(headings.map((h) => [h.tagName, h.textContent])).toEqual([
      ['H3', RESTORE_CHECK_COPY.heading(TWO.name, false)],
      ['H4', WEIGHTS_CHECK_COPY.farHeading],
      ['H4', WEIGHTS_CHECK_COPY.noneHeading],
      ['H5', 'Stretching · Evening stretch'],
    ]);
    expect(within(check).getByText('Family program · Heavy A')).toBeTruthy();
    expect(document.activeElement).toBe(headings[0]);
    await waitFor(() =>
      expect(screen.getAllByRole('status')[0]!.textContent).toBe(summaryOf(weightsFor(TWO))),
    );
    // Two programs, so neither is named.
    expect(check.textContent).toContain(RESTORE_LIST_COPY.toChangeBefore(null));
    expect(within(check).getByRole('link').getAttribute('href')).toBe(PROGRAMS_PATH);
  });

  it('restores only once ticked, and sends back exactly what was shown', async () => {
    render(list());
    answers(asks(TWO), back(TWO));
    await opened(TWO);
    await click(send(TWO));
    expect(requests()).toBe(1);
    await click(box());
    await click(send(TWO));
    expect(kept(1)).toEqual(weightsFor(TWO).map(keptProgramWeight));
    expect(checkOf(TWO)).toBeNull();
  });

  it('weights that changed: the new list, unticked, says so', async () => {
    const [far, none] = weightsFor(TWO) as [CheckProgramWeight, CheckProgramWeight];
    render(list());
    answers(asks(TWO), asks(TWO, [{ ...far, value: 210 }, none]));
    await opened(TWO);
    await click(box());
    await click(send(TWO));
    expect(
      screen.getByRole('group', { name: RESTORE_CHECK_COPY.heading(TWO.name, true) }),
    ).toBeTruthy();
    expect(box().checked).toBe(false);
    expect(screen.getAllByText(`· ${WEIGHTS_CHECK_COPY.changed}`)).toHaveLength(1);
  });

  it.each(['Keep archived', 'Escape'])(
    '%s closes it, sends nothing and returns to Restore',
    async (how) => {
      render(list());
      answers(asks(TWO), asks(TWO));
      await opened(TWO);
      if (how === 'Escape') fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
      else await click(keep(TWO));
      expect(checkOf(TWO)).toBeNull();
      expect(requests()).toBe(1);
      expect(document.activeElement).toBe(restoreOf(TWO));
      // Forgotten: the next Restore asks afresh.
      pass();
      await click(restoreOf(TWO));
      expect(kept(1)).toEqual([]);
    },
  );

  it('Restore on an open check goes back to its top, unticked, and sends nothing', async () => {
    render(list());
    answers(asks(TWO));
    await opened(TWO);
    await click(box());
    expect(box().checked).toBe(true);
    await click(restoreOf(TWO));
    expect(requests()).toBe(1);
    expect(box().checked).toBe(false);
    expect(document.activeElement).toBe(within(checkOf(TWO)!).getAllByRole('heading')[0]);
    // …and the double tap's second half ticks nothing.
    await click(box());
    expect(box().checked).toBe(false);
  });

  it('more weights than a request may keep: says what to do, and only Keep archived works', async () => {
    const [far] = weightsFor(TWO) as [CheckProgramWeight];
    render(list());
    answers(
      asks(
        TWO,
        Array.from({ length: MAX_KEPT_PROGRAM_WEIGHTS + 1 }, (_, i) => ({
          ...far,
          prescriptionClientId: `w${i}`,
        })),
      ),
    );
    await opened(TWO);
    expect(screen.getByText(RESTORE_LIST_COPY.tooMany(TWO.name))).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await click(send(TWO));
    expect(requests()).toBe(1);
    await click(keep(TWO));
    expect(checkOf(TWO)).toBeNull();
  });
});

describe('two rows', () => {
  it('another row’s answer replaces the open check, unticked', async () => {
    render(list());
    answers(asks(TWO), asks(BEA));
    await opened(TWO);
    await click(box());
    await click(restoreOf(BEA));
    expect(checkOf(TWO)).toBeNull();
    expect(checkOf(BEA)).toBeTruthy();
    expect(box().checked).toBe(false);
  });

  it('another row’s restore that fails leaves the open check and its tick, and says so in its own row', async () => {
    render(list());
    answers(asks(TWO), { ok: false, error: 'nope' });
    await opened(TWO);
    await click(box());
    await click(restoreOf(BEA));
    expect(checkOf(TWO)).toBeTruthy();
    expect(box().checked).toBe(true);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(ATHLETE_FORM_COPY.restoreFailed(BEA.name));
    expect(alert.closest('li')).toBe(restoreOf(BEA).closest('li'));
  });

  it('while another row sends, only that send is said to be restoring', async () => {
    render(list());
    let settle!: (answer: ActionState) => void;
    answers(asks(TWO), new Promise<ActionState>((resolve) => (settle = resolve)));
    await opened(TWO);
    await click(box());
    await click(restoreOf(BEA));
    expect(send(TWO).textContent).toBe(RESTORE_LIST_COPY.restoreWith);
    expect(send(TWO).getAttribute('aria-disabled')).toBe('true');
    // React holds every later transition behind an unfinished one, the next test's included.
    await act(async () => settle(back(BEA)));
  });
});

describe('the double tap', () => {
  it('a check opening holds back every row’s buttons, not only its own', async () => {
    render(list());
    answers(asks(TWO));
    await click(restoreOf(TWO));
    await click(restoreOf(BEA));
    await click(screen.getByRole('button', { name: SETTINGS_COPY.archiveFor(LIVE.name) }));
    await click(keep(TWO));
    await click(box());
    expect(requests()).toBe(1);
    expect(archiveAthleteAction).not.toHaveBeenCalled();
    expect(checkOf(TWO)).toBeTruthy();
    expect(box().checked).toBe(false);
  });

  it('Keep archived brings the rows below up: a second tap restores nobody', async () => {
    render(list());
    answers(asks(TWO), back(BEA));
    await opened(TWO);
    await click(keep(TWO));
    await click(restoreOf(BEA));
    expect(requests()).toBe(1);
    pass();
    await click(restoreOf(BEA));
    expect(requests()).toBe(2);
  });

  it('a check opening holds back Undo for somebody else, which would restore them unasked', async () => {
    const { rerender } = render(list([BEA], [TWO]));
    vi.mocked(archiveAthleteAction).mockResolvedValue(back(TWO));
    await click(screen.getByRole('button', { name: SETTINGS_COPY.archiveFor(TWO.name) }));
    rerender(list([TWO, BEA], []));
    const undo = () => screen.getByRole('button', { name: SETTINGS_COPY.undoLabel(TWO.name) });
    answers(asks(BEA), back(TWO));
    await click(restoreOf(BEA));
    await click(undo());
    expect(requests()).toBe(1);
    pass();
    await click(undo());
    expect(requests()).toBe(2);
  });

  it('a restore that closes an open check holds back the next tap', async () => {
    render(list());
    answers(asks(TWO), back(TWO));
    await opened(TWO);
    await click(box());
    await click(send(TWO));
    expect(checkOf(TWO)).toBeNull();
    await click(restoreOf(BEA));
    expect(requests()).toBe(2);
  });

  it('while one is on its way, a second tap and Escape do nothing', async () => {
    render(list());
    let settle!: (answer: ActionState) => void;
    answers(asks(TWO), new Promise<ActionState>((resolve) => (settle = resolve)));
    await opened(TWO);
    await click(box());
    await click(send(TWO));
    await click(restoreOf(BEA));
    await act(async () => void fireEvent.keyDown(checkOf(TWO)!, { key: 'Escape' }));
    expect(checkOf(TWO)).toBeTruthy();
    await act(async () => settle(back(TWO)));
    expect(requests()).toBe(2);
  });
});

describe('a restore that fails', () => {
  it.each([
    ['a refusal', { ok: false, error: 'nope' }, ATHLETE_FORM_COPY.restoreFailed(TWO.name)],
    ['a dropped connection', new Error('offline'), ATHLETE_FORM_COPY.restoreFailed(TWO.name)],
    ['too many saves', { ok: false, error: RATE_LIMITED }, RATE_LIMITED],
  ] as const)('%s, from the open check: said once, the tick kept', async (_, answer, text) => {
    render(list());
    answers(asks(TWO), answer, back(TWO));
    await opened(TWO);
    await click(box());
    await click(send(TWO));
    expect(screen.getByRole('alert').textContent).toBe(text);
    expect(send(TWO).getAttribute('aria-describedby')).toContain(screen.getByRole('alert').id);
    expect(box().checked).toBe(true);
    // A tap already on its way is a double tap's second half, not a retry.
    await click(send(TWO));
    expect(requests()).toBe(2);
    pass();
    await click(send(TWO));
    expect(kept(2)).toEqual(weightsFor(TWO).map(keptProgramWeight));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Keep archived puts the failure away', async () => {
    render(list());
    answers(asks(TWO), new Error('offline'));
    await opened(TWO);
    await click(box());
    await click(send(TWO));
    pass();
    await click(keep(TWO));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Keep archived on one athlete leaves another’s failure on screen', async () => {
    render(list());
    answers(asks(TWO), new Error('offline'));
    await opened(TWO);
    await click(restoreOf(BEA));
    pass();
    await click(keep(TWO));
    expect(screen.getByRole('alert').closest('li')).toBe(restoreOf(BEA).closest('li'));
  });

  it('from the first tap: said in their row', async () => {
    render(list());
    answers(new Error('offline'));
    await click(restoreOf(TWO));
    expect(screen.getByRole('alert').closest('li')).toBe(restoreOf(TWO).closest('li'));
  });
});

describe('Undo', () => {
  const archivedJustNow = async () => {
    const { rerender } = render(list([], [TWO]));
    vi.mocked(archiveAthleteAction).mockResolvedValue(back(TWO));
    await click(screen.getByRole('button', { name: SETTINGS_COPY.archiveFor(TWO.name) }));
    rerender(list([TWO], []));
  };
  const undo = () => screen.queryByRole('button', { name: SETTINGS_COPY.undoLabel(TWO.name) });

  it('never asks: it sends no list', async () => {
    await archivedJustNow();
    answers(back(TWO));
    await click(undo()!);
    expect(kept(0)).toBeUndefined();
    // …and needs no check to load.
    expect(loadRestoreCheck).not.toHaveBeenCalled();
  });

  it('moves focus to the restored athlete, wherever Safari put it on the tap', async () => {
    await archivedJustNow();
    answers(back(TWO));
    // Safari focuses the nearest thing around a tapped button that can take focus: the page's `main`.
    const main = document.body.appendChild(document.createElement('main'));
    main.tabIndex = -1;
    main.focus();
    await click(undo()!);
    expect(document.activeElement?.id).toBe(athleteRowId(TWO.profilePublicId));
    main.remove();
  });

  it('slow: no row says it is checking weights', async () => {
    await archivedJustNow();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    let settle!: (answer: ActionState) => void;
    answers(new Promise<ActionState>((resolve) => (settle = resolve)));
    await click(undo()!);
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    expect(requests()).toBe(1);
    expect(screen.queryByText(RESTORE_CHECK_COPY.wait(TWO.name))).toBeNull();
    await act(async () => settle(back(TWO)));
  });

  it('archived again after a restore elsewhere: the old check is gone, not ticked beside Undo', async () => {
    const { rerender } = render(list([TWO], []));
    answers(asks(TWO));
    await opened(TWO);
    await click(box());
    rerender(list([], [TWO]));
    vi.mocked(archiveAthleteAction).mockResolvedValue(back(TWO));
    await click(screen.getByRole('button', { name: SETTINGS_COPY.archiveFor(TWO.name) }));
    rerender(list([TWO], []));
    expect(undo()).toBeTruthy();
    expect(checkOf(TWO)).toBeNull();
  });

  it('is withdrawn once that athlete’s check opens, and stays so after Keep archived', async () => {
    await archivedJustNow();
    answers(asks(TWO));
    await opened(TWO);
    expect(undo()).toBeNull();
    await click(keep(TWO));
    expect(undo()).toBeNull();
  });
});

describe('a Restore sent before the script loaded', () => {
  const form = () => restoreOf(TWO).closest('form')!;

  it('its form carries the empty list', () => {
    arrived.serverRender(list());
    expect(keptWeightsFromForm(new FormData(form()).get(KEPT_WEIGHTS_FIELD))).toEqual([]);
  });

  it('the answer’s page shows the heading, focused, and says the weights are on their way', () => {
    arrived.firstAnswers.set(restoreAthleteAction, asks(TWO));
    const { html } = arrived.serverRender(list());
    const check = checkOf(TWO)!;
    expect(arrived.autofocusCount(html)).toBe(1);
    expect(check.querySelector('h3')!.hasAttribute('autofocus')).toBe(true);
    const wait = document.getElementById(
      check.querySelector('h3')!.getAttribute('aria-describedby')!,
    );
    expect(wait!.textContent).toBe(RESTORE_CHECK_COPY.wait(TWO.name));
    expect(check.textContent).not.toContain('DB bench press');
    expect(within(check).queryByRole('checkbox')).toBeNull();
    expect(within(check).queryByRole('button')).toBeNull();
  });

  it('once hydrated the lists load and nothing is sent; focus is on the heading, and it restores', async () => {
    arrived.firstAnswers.set(restoreAthleteAction, asks(TWO));
    const { container } = arrived.serverRender(list());
    arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, list()));
    expect(document.activeElement).toBe(checkOf(TWO)!.querySelector('h3'));
    // A first list, not a changed one.
    expect(checkOf(TWO)!.textContent).toContain('DB bench press');
    expect(screen.queryByText(`· ${WEIGHTS_CHECK_COPY.changed}`)).toBeNull();
    // They pushed the rows below down: a tap already on its way must not reach another athlete.
    await click(restoreOf(BEA));
    expect(requests()).toBe(0);
    pass();
    answers(back(TWO));
    await click(box());
    await click(send(TWO));
    expect(kept(0)).toEqual(weightsFor(TWO).map(keptProgramWeight));
  });

  it('a refusal the page arrived with is said', () => {
    arrived.firstAnswers.set(restoreAthleteAction, { ok: false, error: 'refused' });
    arrived.serverRender(list());
    expect(screen.getByRole('alert').textContent).toBe('refused');
  });

  it('with focus elsewhere at hydration, the heading and the summary are said instead', async () => {
    arrived.firstAnswers.set(restoreAthleteAction, asks(TWO));
    const { container } = arrived.serverRender(list());
    restoreOf(BEA).focus();
    await arrived.hydrate(container, list());
    expect(document.activeElement).toBe(restoreOf(BEA));
    await waitFor(() =>
      expect(screen.getAllByRole('status')[0]!.textContent).toBe(
        `${RESTORE_CHECK_COPY.heading(TWO.name, false)} ${summaryOf(weightsFor(TWO))}`,
      ),
    );
  });

  it('lists that can’t load: the check goes, focus is on Restore, and a tap starts again', async () => {
    arrived.firstAnswers.set(restoreAthleteAction, asks(TWO));
    vi.mocked(loadRestoreCheck).mockRejectedValueOnce(new Error('offline'));
    const { container } = arrived.serverRender(list());
    await arrived.hydrate(container, list());
    expect(checkOf(TWO)).toBeNull();
    expect(screen.getByRole('alert').textContent).toBe(RESTORE_CHECK_COPY.loadFailed(TWO.name));
    expect(document.activeElement).toBe(restoreOf(TWO));
    expect(requests()).toBe(0);
    // The rows moved up: a tap now is held back.
    await click(restoreOf(TWO));
    expect(loadRestoreCheck).toHaveBeenCalledTimes(1);
    pass();
    answers(asks(TWO));
    await click(restoreOf(TWO));
    expect(kept(0)).toEqual([]);
    expect(box()).toBeTruthy();
  });
});

describe('the weight check loads on the tap', () => {
  /** A load the test finishes or fails. */
  const heldLoad = () => {
    let done!: () => Promise<void>;
    let fail!: () => Promise<void>;
    vi.mocked(loadRestoreCheck).mockImplementationOnce(
      () =>
        new Promise<RestoreCheckUi>((resolve, reject) => {
          done = () => act(async () => resolve(await import('./restore-check')));
          fail = () => act(async () => reject(new Error('offline')));
        }),
    );
    return { done: () => done(), fail: () => fail() };
  };
  const later = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const said = () => screen.getAllByRole('status')[0]!.textContent;

  it('not with the page', () => {
    render(list());
    expect(loadRestoreCheck).not.toHaveBeenCalled();
  });

  it('can’t load: nothing is sent, their row says so, focus stays, and the next tap loads again', async () => {
    render(list());
    vi.mocked(loadRestoreCheck).mockRejectedValueOnce(new Error('offline'));
    restoreOf(TWO).focus();
    await click(restoreOf(TWO));
    expect(requests()).toBe(0);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(RESTORE_CHECK_COPY.loadFailed(TWO.name));
    expect(alert.closest('li')).toBe(restoreOf(TWO).closest('li'));
    expect(document.activeElement).toBe(restoreOf(TWO));
    expect(restoreOf(TWO).getAttribute('aria-describedby')).toBe(alert.id);
    // The end of a wait is where a repeated tap lands: held back, on every row.
    await click(restoreOf(BEA));
    expect(loadRestoreCheck).toHaveBeenCalledTimes(1);
    pass();
    answers(asks(TWO));
    await click(restoreOf(TWO));
    expect(checkOf(TWO)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('slow: nothing is sent until it loads, no other tap counts, and the wait is seen, then said', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    render(list());
    const load = heldLoad();
    answers(asks(TWO));
    await click(restoreOf(TWO));
    const wait = RESTORE_CHECK_COPY.wait(TWO.name);
    await later(399);
    expect(screen.queryByText(wait)).toBeNull();
    await later(1);
    expect(screen.getByText(wait).closest('li')).toBe(restoreOf(TWO).closest('li'));
    expect(said()).toBe('');
    await later(600);
    expect(said()).toBe(wait);

    await click(restoreOf(TWO));
    await click(restoreOf(BEA));
    await click(screen.getByRole('button', { name: SETTINGS_COPY.archiveFor(LIVE.name) }));
    expect(loadRestoreCheck).toHaveBeenCalledTimes(1);
    expect(archiveAthleteAction).not.toHaveBeenCalled();
    expect(requests()).toBe(0);

    await load.done();
    expect(requests()).toBe(1);
    expect(checkOf(TWO)).toBeTruthy();
    await later(100);
    expect(screen.queryByText(wait)).toBeNull();
    expect(said()).toBe(summaryOf(weightsFor(TWO)));
  });

  it('slow, then failed: the wait gives way to the failure and is said again on a retry', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    render(list());
    const load = heldLoad();
    await click(restoreOf(TWO));
    await later(1000);
    await load.fail();
    await later(100);
    expect(said()).toBe('');
    expect(screen.queryByText(RESTORE_CHECK_COPY.wait(TWO.name))).toBeNull();
    expect(requests()).toBe(0);

    await later(SURE_GRACE_MS);
    const again = heldLoad();
    await click(restoreOf(TWO));
    await later(1000);
    expect(said()).toBe(RESTORE_CHECK_COPY.wait(TWO.name));
    await again.fail();
  });

  it('focus moved on during the wait stays there, and the list is said with its heading', async () => {
    render(list());
    const load = heldLoad();
    answers(asks(TWO));
    await click(restoreOf(TWO));
    const edit = screen.getByRole('link', { name: SETTINGS_COPY.editFor(LIVE.name) });
    edit.focus();
    await load.done();
    expect(checkOf(TWO)).toBeTruthy();
    expect(document.activeElement).toBe(edit);
    await waitFor(() =>
      expect(said()).toBe(
        `${RESTORE_CHECK_COPY.heading(TWO.name, false)} ${summaryOf(weightsFor(TWO))}`,
      ),
    );
  });

  it('focus still on Restore, as other browsers leave it, moves to the heading', async () => {
    render(list());
    answers(asks(TWO));
    restoreOf(TWO).focus();
    await click(restoreOf(TWO));
    expect(document.activeElement?.textContent).toBe(RESTORE_CHECK_COPY.heading(TWO.name, false));
  });

  it('a changed second answer, with focus in the open list, moves to its heading', async () => {
    render(list());
    answers(asks(TWO), asks(TWO, weightsFor(TWO).slice(0, 1)));
    await opened(TWO);
    await click(box());
    send(TWO).focus();
    await click(send(TWO));
    expect(document.activeElement?.textContent).toBe(RESTORE_CHECK_COPY.heading(TWO.name, true));
  });

  it('focus on their own row, where Safari puts it on a tap, still moves to the heading', async () => {
    render(list());
    const load = heldLoad();
    answers(asks(TWO));
    await click(restoreOf(TWO));
    restoreOf(TWO).closest('li')!.focus();
    await load.done();
    expect(checkOf(TWO)!.contains(document.activeElement)).toBe(true);
    await waitFor(() => expect(said()).toBe(summaryOf(weightsFor(TWO))));
  });

  it('nothing to check, and focus moved on during the wait: it stays there, and the restore is said', async () => {
    render(list());
    const load = heldLoad();
    answers(back(TWO));
    await click(restoreOf(TWO));
    const edit = screen.getByRole('link', { name: SETTINGS_COPY.editFor(LIVE.name) });
    edit.focus();
    await load.done();
    expect(document.activeElement).toBe(edit);
    await waitFor(() => expect(said()).toBe(SETTINGS_COPY.restoredResult(TWO.name)));
  });

  it('a one-tap restore holds back the next tap too: the rows have moved', async () => {
    render(list());
    answers(back(TWO), back(BEA));
    await click(restoreOf(TWO));
    await click(restoreOf(BEA));
    expect(requests()).toBe(1);
    pass();
    await click(restoreOf(BEA));
    expect(requests()).toBe(2);
  });
});
