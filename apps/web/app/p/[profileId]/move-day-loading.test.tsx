// @vitest-environment jsdom
import type { DayPlan } from '@mat-plan/shared';
import {
  PENDING_DAY_PLAN_FIXTURES,
  pendingDaySeed,
} from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { DAY_COPY } from '@/components/day/day-copy';
import { SHEET_WAIT_MS } from '@/components/day/load-on-demand';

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

async function show() {
  vi.resetModules();
  const { DayWithMoves } = await import('./move-day-control');
  const plan = structuredClone(PENDING_DAY_PLAN_FIXTURES['move-destination']) as DayPlan;
  const fake = createFakeDayActions(plan, undefined, pendingDaySeed('move-destination'));
  const view = render(
    <>
      <DayWithMoves
        shown
        plan={plan}
        actions={{ ...fake.actions, moveWorkout: vi.fn() }}
        athleteName="Athlete One"
        archived={false}
      />
      <button type="button">Elsewhere</button>
    </>,
  );
  const names = screen
    .getAllByRole('button', { name: /^Move day: / })
    .map((b) => b.getAttribute('aria-label')!.replace('Move day: ', ''));
  return { ...view, names };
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
    await settled();
    await vi.waitFor(async () => {
      const { moveDaySheet } = await import('./move-day-control');
      expect(moveDaySheet.now()).toBeTruthy();
    });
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

  it('a card that has gone when it lands opens nothing', async () => {
    const sheet = holdSheet();
    const { names, unmount } = await show();
    tap(button(names[0]!));
    unmount();
    sheet.land();
    await settled();
    expect(dialog()).toBeNull();
  });
});
