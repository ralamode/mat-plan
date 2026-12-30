// @vitest-environment jsdom
import { addDays, type DayPlan } from '@mat-plan/shared';
import {
  PENDING_DAY_PLAN_FIXTURES,
  pendingDaySeed,
} from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { DAY_COPY } from '@/components/day/day-copy';
import { SHEET_WAIT_MS } from '@/components/day/load-on-demand';
import { missedSheetTitle } from '@/components/program-builder/move-copy';

/**
 * Move day's sheet loads apart from the day page (PERF-1's per-route budget): what a tap does before
 * its code is there. Every case resets the module registry, because the loader keeps the code per
 * module instance, as a browser does per document. What the open sheet does is
 * `move-day-control.test.tsx`'s.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const SHEET_MODULE = '@/components/program-builder/move-day/move-day-sheet';
const COPY = DAY_COPY.moveDay;
let imports = 0;
let idle: Array<() => void> = [];

/** The real sheet's module, held until `land()` or `fail()`. */
function holdSheet() {
  let settle!: (error?: Error) => void;
  const held = new Promise<void>((resolve, reject) => {
    settle = (error) => (error ? reject(error) : resolve());
  });
  held.catch(() => {
    /* `fail()` rejects it before anything imports it in some cases; the import reports it. */
  });
  vi.doMock(SHEET_MODULE, async (importOriginal) => {
    imports += 1;
    await held;
    return await importOriginal<object>();
  });
  return {
    land: () => settle(),
    fail: () => settle(new Error('ChunkLoadError')),
  };
}

const settled = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

/** The code has landed in the page's own loader, and React has caught up. */
async function landed() {
  const { moveDaySheet } = await import('./move-day-control');
  await vi.waitFor(() => expect(moveDaySheet.now()).toBeTruthy());
  await settled();
}

const NAME = 'Athlete One';
const MISSED = DAY_COPY.missedMove;

/** Today's plan, plus one workout missed two days ago: today's page then shows the missed button. */
function withMissed(plan: DayPlan) {
  plan.day = plan.today;
  const program = plan.programs[0]!;
  const day = addDays(plan.today, -2);
  plan.occurrences = [
    {
      programPublicId: program.programPublicId,
      programName: program.name,
      workoutPublicId: '0193b3a0-0000-7000-8000-00000000abcd',
      name: 'Missed one',
      firstDueDay: day,
      onDay: day,
    },
    ...plan.occurrences!.filter((o) => o.onDay >= plan.today),
  ];
  return plan;
}

async function show({ missed = false } = {}) {
  vi.resetModules();
  const { DayWithMoves } = await import('./move-day-control');
  const fixture = structuredClone(PENDING_DAY_PLAN_FIXTURES['move-destination']) as DayPlan;
  const plan = missed ? withMissed(fixture) : fixture;
  const fake = createFakeDayActions(plan, undefined, pendingDaySeed('move-destination'));
  const page = (p: DayPlan) => (
    <>
      <DayWithMoves
        shown
        plan={p}
        actions={{ ...fake.actions, moveWorkout: vi.fn() }}
        athleteName={NAME}
        archived={false}
      />
      <button type="button">Elsewhere</button>
    </>
  );
  const view = render(page(plan));
  const names = screen
    .getAllByRole('button', { name: /^Move day: / })
    .map((b) => b.getAttribute('aria-label')!.replace('Move day: ', ''));
  return { plan, names, reread: (p: DayPlan) => view.rerender(page(p)) };
}

const button = (name: string) =>
  document.querySelector<HTMLElement>(
    `[aria-label="${COPY.openLabel(name)}"], [aria-label="${COPY.openingLabel(name)}"]`,
  )!;
const tap = (el: HTMLElement) => {
  fireEvent.pointerDown(el);
  el.focus();
  fireEvent.click(el);
};
const dialog = () => screen.queryByRole('dialog');
/** Today's missed button, by its words: they are its name, waiting or not. */
const missedButton = () =>
  screen
    .getAllByRole('button')
    .find((b) => b.textContent === MISSED.open || b.textContent === MISSED.opening)!;
const spoken = (text: string) =>
  screen.queryAllByText(text).some((el) => el.closest('[role="status"]'));

beforeEach(() => {
  imports = 0;
  idle = [];
  Element.prototype.scrollIntoView ??= () => {};
  // Captured, not run: a case decides when the browser is idle.
  vi.stubGlobal('requestIdleCallback', (cb: () => void) => idle.push(cb));
  vi.stubGlobal('cancelIdleCallback', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.doUnmock(SHEET_MODULE);
  vi.unstubAllGlobals();
  vi.useRealTimers();
  window.history.replaceState(null, '');
});

describe('Move day loads its sheet on demand', () => {
  it('🔴 not with the page; fetched once on idle, after which a tap opens at once', async () => {
    holdSheet().land();
    const { names } = await show();
    await settled();
    expect(imports).toBe(0);
    act(() => idle.forEach((run) => run()));
    await waitFor(() => expect(imports).toBe(1));
    await landed();
    tap(button(names[0]!));
    expect(dialog()).toBeTruthy();
    expect(imports).toBe(1);
  });

  it('🔴 a tap before it lands: the button says so, keeps focus, and the sheet opens after', async () => {
    const sheet = holdSheet();
    const { names } = await show();
    const card = button(names[0]!);
    tap(card);
    expect(card.textContent).toBe(COPY.opening);
    expect(card.getAttribute('aria-label')).toBe(COPY.openingLabel(names[0]!));
    expect(card.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(card);
    expect(screen.getAllByText(COPY.opening).some((el) => el.closest('[role="status"]'))).toBe(
      true,
    );
    // A scroll under a waiting thumb is not moving on.
    fireEvent.pointerDown(document.body);
    sheet.land();
    await waitFor(() => expect(dialog()).toBeTruthy());
    expect(card.textContent).toBe(COPY.open);
    expect(card.getAttribute('aria-disabled')).toBeNull();
  });

  it('🔴 a failed load: a line beside the button, in its own row; the next tap clears it and opens', async () => {
    const first = holdSheet();
    const { names } = await show();
    const card = button(names[0]!);
    tap(card);
    first.fail();
    const line = await screen.findByText(DAY_COPY.openFailed);
    const region = line.closest('[role="status"]')!;
    expect(region.parentElement).toBe(card.parentElement);
    expect(card.getAttribute('aria-describedby')).toBe(region.id);
    expect(card.textContent).toBe(COPY.open);
    expect(dialog()).toBeNull();
    const second = holdSheet();
    tap(card);
    expect(screen.queryByText(DAY_COPY.openFailed)).toBeNull();
    expect(card.getAttribute('aria-describedby')).toBeNull();
    second.land();
    await waitFor(() => expect(dialog()).toBeTruthy());
  });

  it('a load that never answers stops waiting after SHEET_WAIT_MS', async () => {
    holdSheet();
    const { names } = await show();
    vi.useFakeTimers();
    tap(button(names[0]!));
    await act(() => vi.advanceTimersByTimeAsync(SHEET_WAIT_MS - 1));
    expect(screen.queryByText(DAY_COPY.openFailed)).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(screen.getByText(DAY_COPY.openFailed)).toBeTruthy();
    expect(button(names[0]!).textContent).toBe(COPY.open);
  });

  it('🔴 a person who has moved on keeps their place, is told, and the next tap opens at once', async () => {
    const sheet = holdSheet();
    const { names } = await show();
    const card = button(names[0]!);
    tap(card);
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    act(() => tap(elsewhere));
    expect(card.textContent).toBe(COPY.open);
    sheet.land();
    await screen.findByText(COPY.ready);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(elsewhere);
    tap(card);
    expect(dialog()).toBeTruthy();
  });

  it('🔴 two cards tapped: only the second waits, opens or speaks', async () => {
    const sheet = holdSheet();
    const { names } = await show();
    const [a, b] = [button(names[0]!), button(names[1]!)];
    tap(a);
    act(() => tap(b));
    expect([a.textContent, b.textContent]).toEqual([COPY.open, COPY.opening]);
    sheet.land();
    await waitFor(() => expect(dialog()).toBeTruthy());
    expect(dialog()!.textContent).toContain(names[1]);
    expect(screen.queryByText(COPY.ready)).toBeNull();
  });

  it('two cards tapped and the load fails: only the second says so', async () => {
    const sheet = holdSheet();
    const { names } = await show();
    const [a, b] = [button(names[0]!), button(names[1]!)];
    tap(a);
    act(() => tap(b));
    sheet.fail();
    const line = await screen.findByText(DAY_COPY.openFailed);
    expect(line.closest('[role="status"]')!.parentElement).toBe(b.parentElement);
    expect(a.getAttribute('aria-describedby')).toBeNull();
  });

  it('🔴 a card whose workout starts while it waits opens nothing and says nothing', async () => {
    const sheet = holdSheet();
    const { plan, names, reread } = await show();
    tap(button(names[0]!));
    const started = structuredClone(plan);
    const card = started.workouts.find((w) => w.name === names[0])!;
    card.items[0]!.rows[0]!.unticked = { values: { quantities: [] } };
    reread(started);
    expect(button(names[0]!)).toBeNull();
    sheet.land();
    await landed();
    expect(dialog()).toBeNull();
    expect(screen.queryByText(COPY.ready)).toBeNull();
  });

  it.each([
    ['a tap that moves no focus (iOS)', (el: HTMLElement) => fireEvent.click(el)],
    ['focus alone (a keyboard, a screen reader)', (el: HTMLElement) => el.focus()],
  ])('moving on is either one: %s', async (_, moveOn) => {
    const sheet = holdSheet();
    const { names } = await show();
    tap(button(names[0]!));
    act(() => moveOn(screen.getByRole('button', { name: 'Elsewhere' })));
    expect(button(names[0]!).textContent).toBe(COPY.open);
    sheet.land();
    await landed();
    expect(dialog()).toBeNull();
  });

  it('a person who has moved on is told when it could not load', async () => {
    const sheet = holdSheet();
    const { names } = await show();
    tap(button(names[0]!));
    act(() => tap(screen.getByRole('button', { name: 'Elsewhere' })));
    sheet.fail();
    expect(await screen.findByText(COPY.failedAway)).toBeTruthy();
    expect(screen.queryByText(DAY_COPY.openFailed)).toBeNull();
  });

  it('after a stall, a tap waits on the same load and opens when it lands', async () => {
    const sheet = holdSheet();
    const { names } = await show();
    const card = button(names[0]!);
    vi.useFakeTimers();
    tap(card);
    await act(() => vi.advanceTimersByTimeAsync(SHEET_WAIT_MS));
    expect(screen.getByText(DAY_COPY.openFailed)).toBeTruthy();
    vi.useRealTimers();
    tap(card);
    expect(card.textContent).toBe(COPY.opening);
    sheet.land();
    await waitFor(() => expect(dialog()).toBeTruthy());
    expect(imports).toBe(1);
  });

  it.each([
    ['pointerdown', (el: HTMLElement) => fireEvent.pointerDown(el)],
    ['focus', (el: HTMLElement) => el.focus()],
  ])('the button fetches it on %s, before the tap', async (_, touch) => {
    holdSheet().land();
    const { names } = await show();
    act(() => touch(button(names[0]!)));
    await landed();
    expect(imports).toBe(1);
    expect(dialog()).toBeNull();
  });

  it('a second tap while it waits says nothing again', async () => {
    holdSheet();
    const { names } = await show();
    const card = button(names[0]!);
    tap(card);
    const said = () =>
      screen.getAllByText(COPY.opening).find((el) => el.closest('[role="status"]'))!;
    const first = said();
    tap(card);
    expect(said()).toBe(first);
  });

  describe('today’s "Move a missed workout…", on the same loader', () => {
    it('🔴 a tap before it lands: it says what is opening, keeps focus, and opens the missed list', async () => {
      const sheet = holdSheet();
      await show({ missed: true });
      const missed = missedButton();
      tap(missed);
      expect(missed.textContent).toBe(MISSED.opening);
      // Its words stay its name: no label over them.
      expect(missed.getAttribute('aria-label')).toBeNull();
      expect(missed.getAttribute('aria-disabled')).toBe('true');
      expect(document.activeElement).toBe(missed);
      expect(spoken(MISSED.opening)).toBe(true);
      sheet.land();
      await waitFor(() =>
        expect(screen.getByRole('dialog', { name: missedSheetTitle(NAME) })).toBeTruthy(),
      );
      expect(missed.textContent).toBe(MISSED.open);
    });

    it('🔴 a card, then the missed button: only the missed list opens', async () => {
      const sheet = holdSheet();
      const { names } = await show({ missed: true });
      const card = button(names[0]!);
      tap(card);
      act(() => tap(missedButton()));
      expect([card.textContent, missedButton().textContent]).toEqual([COPY.open, MISSED.opening]);
      sheet.land();
      await waitFor(() =>
        expect(screen.getByRole('dialog', { name: missedSheetTitle(NAME) })).toBeTruthy(),
      );
      expect(spoken(COPY.ready)).toBe(false);
    });

    it('🔴 the missed button, then a card: only the card opens, and the missed one says nothing', async () => {
      const sheet = holdSheet();
      const { names } = await show({ missed: true });
      tap(missedButton());
      act(() => tap(button(names[0]!)));
      expect(missedButton().textContent).toBe(MISSED.open);
      sheet.land();
      await waitFor(() => expect(dialog()).toBeTruthy());
      expect(dialog()!.textContent).toContain(names[0]);
      expect(screen.queryByRole('dialog', { name: missedSheetTitle(NAME) })).toBeNull();
      expect(spoken(MISSED.ready)).toBe(false);
    });

    it('🔴 a failed load: the line beside it describes it; the next tap clears it and opens', async () => {
      const first = holdSheet();
      await show({ missed: true });
      const missed = missedButton();
      tap(missed);
      first.fail();
      const line = await screen.findByText(DAY_COPY.openFailed);
      const region = line.closest('[role="status"]')!;
      expect(region.parentElement).toBe(missed.parentElement);
      expect(missed.getAttribute('aria-describedby')).toBe(region.id);
      expect(missed.textContent).toBe(MISSED.open);
      const second = holdSheet();
      tap(missed);
      expect(screen.queryByText(DAY_COPY.openFailed)).toBeNull();
      expect(missed.getAttribute('aria-describedby')).toBeNull();
      second.land();
      await waitFor(() =>
        expect(screen.getByRole('dialog', { name: missedSheetTitle(NAME) })).toBeTruthy(),
      );
    });

    it.each([
      ['lands', 'land', MISSED.ready],
      ['fails', 'fail', MISSED.failedAway],
    ] as const)(
      '🔴 a person who has moved on is told, in its own words, when it %s',
      async (_, end, line) => {
        const sheet = holdSheet();
        await show({ missed: true });
        tap(missedButton());
        const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
        act(() => tap(elsewhere));
        expect(missedButton().textContent).toBe(MISSED.open);
        sheet[end]();
        await waitFor(() => expect(spoken(line)).toBe(true));
        expect(dialog()).toBeNull();
        expect(document.activeElement).toBe(elsewhere);
      },
    );

    it('🔴 the last missed workout goes while it waits: nothing opens, nothing is said', async () => {
      const sheet = holdSheet();
      const { plan, reread } = await show({ missed: true });
      tap(missedButton());
      reread({ ...plan, occurrences: plan.occurrences!.filter((o) => o.name !== 'Missed one') });
      expect(screen.queryAllByRole('button').some((b) => b.textContent === MISSED.opening)).toBe(
        false,
      );
      sheet.land();
      await landed();
      expect(dialog()).toBeNull();
      expect(spoken(MISSED.ready)).toBe(false);
    });
  });
});
