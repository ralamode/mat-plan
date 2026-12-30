// @vitest-environment jsdom
import { ROW_REFUSAL, type DayPlan, type RowResult } from '@mat-plan/shared';
import { todayTwoPrograms, yesterdayHalfDone } from '@mat-plan/shared/program/fixtures';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import {
  EARLY_TAP_ATTRIBUTE,
  EARLY_TAP_KEPT_MS,
  EARLY_TAP_SCRIPT,
  endEarlyTaps,
} from '@/lib/early-tap';

import { DAY_COPY } from './day-copy';
import { DayScreen } from './day-screen';
import { isTick } from './day-test-utils';

/**
 * What a person does to the served page before its scripts arrive (day-page.md invariant 33): the
 * server's HTML, the real inline script, the taps, and only then `hydrateRoot`.
 */

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const itemOf = (plan: DayPlan, type: string) => {
  const found = plan.workouts.flatMap((w) => w.items).find((i) => i.trackingType === type);
  if (!found) throw new Error(`no ${type} in the fixture`);
  return found;
};
/** Every un-ticked ✓ on the page, in order; with a name, only that item's. */
const ticksOf = (name = '') =>
  screen
    .getAllByRole('button', { name: isTick, hidden: true })
    .filter(
      (b) =>
        b.getAttribute('aria-pressed') === 'false' && b.getAttribute('aria-label')!.includes(name),
    );
const fieldCount = (tick: HTMLElement) =>
  (tick.closest('tr') ?? tick.closest('li')!).querySelectorAll('input').length;
const fieldsOfRow = (tick: HTMLElement) =>
  within(
    tick.closest<HTMLElement>('tr') ?? tick.closest<HTMLElement>('li')!,
  ).getAllByRole<HTMLInputElement>('textbox', { hidden: true });

/** A ✓'s item and set, from its name ("Log Neck bridge set 1"), and the rows sent, the same way. */
const rowOf = (tick: HTMLElement) => tick.getAttribute('aria-label')!.replace(isTickPrefix, '');
const sentRows = (page: ReturnType<typeof serve>) =>
  page.actions.logRow.mock.calls.map(([input]) => {
    const sent = input as { prescriptionPublicId: string; set: number };
    const item = todayTwoPrograms.workouts
      .flatMap((w) => w.items)
      .find((i) => i.prescriptionPublicId === sent.prescriptionPublicId)!;
    return DAY_COPY.setLabel(item.name, sent.set);
  });
const isTickPrefix = DAY_COPY.logLabel('');

/**
 * A click made at `at` and delivered now, as when hydration held the browser up. Stamped by hand:
 * jsdom stamps events on another clock than `performance.now()`, a browser on the same one.
 */
function clickMadeAt(tick: HTMLElement, at: number) {
  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  Object.defineProperty(click, 'timeStamp', { value: at });
  tick.dispatchEvent(click);
}

let root: Root | null = null;
let box: HTMLElement;

function serve(plan: DayPlan, answer?: () => Promise<RowResult>, copiesReps = false) {
  let set: (plan: DayPlan) => void = () => {};
  const fake = createFakeDayActions(plan, (next) => set(next));
  const { logRow, untickRow, retickRow, amendRow } = fake.actions;
  const actions = {
    logRow: vi.fn(answer ?? logRow),
    untickRow: vi.fn(untickRow),
    retickRow: vi.fn(retickRow),
    amendRow: vi.fn(amendRow),
  };
  function Page() {
    const [now, setNow] = useState(plan);
    set = setNow;
    return <DayScreen plan={now} actions={actions} copiesReps={copiesReps} />;
  }
  box = document.body.appendChild(document.createElement('div'));
  box.innerHTML = renderToString(<Page />);
  new Function(EARLY_TAP_SCRIPT)();
  return {
    actions,
    /**
     * `sent`: how many early ✓s the page should send once it is live. `beforeSending`: what reaches
     * the live page before the first of them goes out.
     */
    hydrate: async (sent = 0, beforeSending = () => {}) => {
      act(() => {
        root = hydrateRoot(box, <Page />, { onRecoverableError: (e) => expect.fail(String(e)) });
      });
      act(beforeSending);
      // Each kept tap is sent from its own task, so wait for them all, then for one too many.
      await act(() =>
        vi.waitFor(() => expect(actions.logRow.mock.calls.length).toBeGreaterThanOrEqual(sent)),
      );
      await act(async () => void (await new Promise((done) => setTimeout(done, 50))));
    },
  };
}

beforeEach(() => {
  // React names the mark as an extra attribute, in development only.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  endEarlyTaps();
  await act(async () => root?.unmount());
  root = null;
  box?.remove();
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a ✓ tapped before the page is ready', () => {
  it('shows as waiting, never as logged, and is logged once when the page is ready', async () => {
    const page = serve(todayTwoPrograms);
    const [tick] = ticksOf();
    fireEvent.click(tick!);
    expect(tick!.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(true);
    expect(tick!.getAttribute('aria-pressed')).toBe('false');

    await page.hydrate(1);
    expect(page.actions.logRow).toHaveBeenCalledTimes(1);
    expect(tick!.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(false);
    expect(tick!.getAttribute('aria-pressed')).toBe('true');
  });

  it('is logged once however many times it was tapped, and never un-ticked', async () => {
    const page = serve(todayTwoPrograms);
    const [tick] = ticksOf();
    for (let i = 0; i < 4; i++) fireEvent.click(tick!);
    await page.hydrate(1);
    expect(page.actions.logRow).toHaveBeenCalledTimes(1);
    expect(page.actions.untickRow).not.toHaveBeenCalled();
    expect(tick!.getAttribute('aria-pressed')).toBe('true');
  });

  it('🔴 a repeat tap made before it was sent, but delivered after, does not un-tick it', async () => {
    const page = serve(todayTwoPrograms);
    const [tick] = ticksOf();
    fireEvent.click(tick!);
    const during = performance.now();
    await page.hydrate(1);
    await act(async () => clickMadeAt(tick!, during));
    expect(page.actions.untickRow).not.toHaveBeenCalled();
    expect(tick!.getAttribute('aria-pressed')).toBe('true');
  });

  it('🔴 nor do two repeats, both delivered before it was sent', async () => {
    const page = serve(todayTwoPrograms);
    const [tick] = ticksOf();
    fireEvent.click(tick!);
    const during = performance.now();
    await page.hydrate(1, () => {
      clickMadeAt(tick!, during - 450);
      clickMadeAt(tick!, during - 50);
    });
    expect(page.actions.logRow).toHaveBeenCalledTimes(1);
    expect(page.actions.untickRow).not.toHaveBeenCalled();
    expect(tick!.getAttribute('aria-pressed')).toBe('true');
  });

  it('a ✓ called off by typing and tapped again waits its own ten seconds', () => {
    vi.useFakeTimers();
    serve(todayTwoPrograms);
    const [tick] = ticksOf(itemOf(todayTwoPrograms, 'weight_reps').name);
    fireEvent.click(tick!);
    vi.advanceTimersByTime(EARLY_TAP_KEPT_MS - 2000);
    fieldsOfRow(tick!)[0]!.dispatchEvent(new Event('input', { bubbles: true }));
    fireEvent.click(tick!);
    vi.advanceTimersByTime(EARLY_TAP_KEPT_MS - 1);
    expect(tick!.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(tick!.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(false);
  });

  it('once the page is ready a tap is an ordinary one, never marked', async () => {
    const page = serve(todayTwoPrograms);
    await page.hydrate();
    const [tick] = ticksOf();
    await act(async () => void fireEvent.click(tick!));
    expect(tick!.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(false);
    expect(page.actions.logRow).toHaveBeenCalledTimes(1);
  });

  it('stops looking tapped when the scripts do not come, and is not sent later', async () => {
    vi.useFakeTimers();
    const page = serve(todayTwoPrograms);
    const [tick] = ticksOf();
    fireEvent.click(tick!);
    vi.advanceTimersByTime(EARLY_TAP_KEPT_MS);
    expect(tick!.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(false);
    vi.useRealTimers();
    await page.hydrate();
    expect(page.actions.logRow).not.toHaveBeenCalled();
  });

  it('a refused one says so and leaves nothing marked or green', async () => {
    const page = serve(todayTwoPrograms, () =>
      Promise.resolve({ ok: false, reason: ROW_REFUSAL.retry }),
    );
    const [tick] = ticksOf();
    fireEvent.click(tick!);
    await page.hydrate(1);
    expect(page.actions.logRow).toHaveBeenCalledTimes(1);
    expect(tick!.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(false);
    expect(tick!.getAttribute('aria-pressed')).toBe('false');
    expect(tick!.getAttribute('aria-busy')).toBeNull();
  });

  it('on a set already logged it is not kept: an early tap never un-ticks', async () => {
    const page = serve(yesterdayHalfDone);
    const logged = screen
      .getAllByRole('button', { name: isTick, hidden: true })
      .find((b) => b.getAttribute('aria-pressed') === 'true')!;
    fireEvent.click(logged);
    expect(logged.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(false);
    await page.hydrate();
    expect(page.actions.untickRow).not.toHaveBeenCalled();
  });

  it('several are sent in page order, and focus stays where the person put it', async () => {
    const page = serve(todayTwoPrograms);
    // Two sets of one exercise and one of another, tapped last to first.
    const [first, second] = ticksOf();
    const other = ticksOf(itemOf(todayTwoPrograms, 'weight_reps').name)[0]!;
    const elsewhere = document.body.appendChild(document.createElement('input'));
    for (const tick of [other, second!, first!]) fireEvent.click(tick);
    elsewhere.focus();
    await page.hydrate(3);
    expect(sentRows(page)).toEqual([rowOf(first!), rowOf(second!), rowOf(other)]);
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });
});

describe('a number typed before the page is ready', () => {
  const weights = itemOf(todayTwoPrograms, 'weight_reps');
  const reps = (tick: HTMLElement) => fieldsOfRow(tick).find((f) => f.inputMode === 'numeric')!;
  const load = (tick: HTMLElement) => fieldsOfRow(tick).find((f) => f.inputMode === 'decimal')!;

  it('🔴 stays in its field and is what the next ✓ logs, not the prescription', async () => {
    const page = serve(todayTwoPrograms);
    const [tick] = ticksOf(weights.name);
    load(tick!).value = '35';
    reps(tick!).value = '7';
    await page.hydrate();
    expect(load(tick!).value).toBe('35');
    expect(page.actions.logRow).not.toHaveBeenCalled();
    await act(async () => void fireEvent.click(tick!));
    const [input] = page.actions.logRow.mock.calls[0]!;
    expect(input).toMatchObject({ values: { reps: 7, quantities: [{ value: 35 }] } });
  });

  it('🔴 is what an early ✓ on the same set logs', async () => {
    const page = serve(todayTwoPrograms);
    const [tick] = ticksOf(weights.name);
    load(tick!).value = '35';
    reps(tick!).value = '7';
    fireEvent.click(tick!);
    await page.hydrate(1);
    expect(page.actions.logRow).toHaveBeenCalledTimes(1);
    const [input] = page.actions.logRow.mock.calls[0]!;
    expect(input).toMatchObject({ values: { reps: 7, quantities: [{ value: 35 }] } });
  });

  it('one that cannot be read is refused in words, and the field keeps it', async () => {
    const page = serve(todayTwoPrograms);
    const [tick] = ticksOf(weights.name);
    load(tick!).value = 'abc';
    fireEvent.click(tick!);
    await page.hydrate();
    expect(page.actions.logRow).not.toHaveBeenCalled();
    expect(load(tick!).value).toBe('abc');
    expect(load(tick!).getAttribute('aria-invalid')).toBe('true');
    expect(tick!.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(false);
  });

  it('🔴 typing after the ✓ calls the ✓ off: a half-typed load is never logged', async () => {
    const page = serve(todayTwoPrograms);
    const [tick] = ticksOf(weights.name);
    fireEvent.click(tick!);
    load(tick!).value = '3';
    load(tick!).dispatchEvent(new Event('input', { bubbles: true }));
    expect(tick!.hasAttribute(EARLY_TAP_ATTRIBUTE)).toBe(false);
    await page.hydrate();
    expect(page.actions.logRow).not.toHaveBeenCalled();
    expect(load(tick!).value).toBe('3');
  });

  it('typed reps are copied by the next set’s early ✓, as the page shows them (L4)', async () => {
    const page = serve(todayTwoPrograms, undefined, true);
    const [one, two] = ticksOf(weights.name);
    reps(one!).value = '7';
    fireEvent.click(two!);
    fireEvent.click(one!);
    await page.hydrate(2);
    expect(page.actions.logRow.mock.calls[0]![0]).toMatchObject({ set: 1, values: { reps: 7 } });
    expect(fieldsOfRow(two!).map((f) => f.value)).toContain('7');
  });

  it('a refused early ✓ does not take focus from another row', async () => {
    const page = serve(todayTwoPrograms);
    const [one, two] = ticksOf(weights.name);
    load(one!).value = 'abc';
    fireEvent.click(one!);
    load(two!).focus();
    await page.hydrate();
    expect(load(one!).getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(load(two!));
  });

  it('both numbers typed over a logged set are kept, and not sent', async () => {
    const page = serve(yesterdayHalfDone);
    const logged = screen
      .getAllByRole('button', { name: isTick, hidden: true })
      .find((b) => b.getAttribute('aria-pressed') === 'true' && fieldCount(b) === 2)!;
    load(logged).value = '31';
    reps(logged).value = '4';
    await page.hydrate();
    expect([load(logged).value, reps(logged).value]).toEqual(['31', '4']);
    expect(logged.getAttribute('aria-pressed')).toBe('false');
    expect(page.actions.amendRow).not.toHaveBeenCalled();
  });
});
