// @vitest-environment jsdom
import { LATE_GRACE_MS, ROW_REFUSAL } from '@mat-plan/shared';
import { yesterdayHalfDone } from '@mat-plan/shared/program/fixtures';
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { TICK_DOUBLE_TAP_MS } from '@/lib/constants';

import { DAY_COPY } from './day-copy';
import { card, held, makeMount, press } from './day-test-utils';

/**
 * L6's post-save grace (Beta 1 spec L6 and § Delta 1; register entry RG06, a component-layer case;
 * chunk 3a plan § L1-5): typing a number into a logged set, then tapping its ✓, is one gesture. A ✓
 * less than `LATE_GRACE_MS` after the set's Change LANDED confirms it and never un-ticks it.
 *
 * The test holds the Change's save open, then releases it with `performance.now()` pinned, so the
 * landing time is exact; each ✓ carries a stated `event.timeStamp` on the same clock.
 */

const { mountHeld } = makeMount(createFakeDayActions);

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockReset();
  vi.restoreAllMocks();
});

const HEAVY = 'Heavy A';
const BENCH = 'DB bench press';
const SET_1 = DAY_COPY.setLabel(BENCH, 1);
const bench = () => card(HEAVY, BENCH);
const reps = () =>
  within(bench()).getByRole<HTMLInputElement>('textbox', {
    name: DAY_COPY.fieldLabel(SET_1, DAY_COPY.reps.toLowerCase()),
  });
const benchTick = () => within(bench()).getByRole('button', { name: DAY_COPY.logLabel(SET_1) });

/** When the Change lands, on `performance.now()`'s clock. */
const LANDED = 1_000_000;

/**
 * Set 1 (logged, 27.5 lb × 8) changed to 6 reps: typed, sent on leaving the row, held in flight,
 * then answered at `LANDED`. `refuse` answers it with that refusal instead.
 */
async function changeLands(refuse?: (typeof ROW_REFUSAL)[keyof typeof ROW_REFUSAL]) {
  const { control, hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
  const gate = held();
  hold.gate = gate;
  if (refuse) hold.refuse = refuse;
  act(() => reps().focus());
  fireEvent.change(reps(), { target: { value: '6' } });
  await act(async () => reps().blur());
  expect(control.actions.amendRow).toHaveBeenCalledTimes(1);
  vi.spyOn(performance, 'now').mockReturnValue(LANDED);
  await gate.resolve();
  hold.gate = null;
  hold.refuse = null;
  return control;
}

describe('L6: a ✓ just after a Change landed confirms the set', () => {
  it('RG06: a ✓ inside the grace keeps the set logged, with the saved value, and sends nothing', async () => {
    const control = await changeLands();
    expect(reps().value).toBe('6');

    await press(benchTick(), LANDED + 300);
    expect(control.actions.untickRow).not.toHaveBeenCalled();
    expect(benchTick().getAttribute('aria-pressed')).toBe('true');
    expect(reps().value).toBe('6');
  });

  it('RG06: a ✓ beyond the grace un-ticks, as any ✓ on a logged set does', async () => {
    const control = await changeLands();

    await press(benchTick(), LANDED + LATE_GRACE_MS);
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
  });

  it('RG06: a ✓ at grace − 10 ms confirms, and a tap 100 ms later is a double tap, not an un-tick', async () => {
    const control = await changeLands();

    await press(benchTick(), LANDED + LATE_GRACE_MS - 10);
    await press(benchTick(), LANDED + LATE_GRACE_MS + 90);
    expect(control.actions.untickRow).not.toHaveBeenCalled();
    expect(benchTick().getAttribute('aria-pressed')).toBe('true');
  });

  it('RG06: the grace excuses one ✓: the next tap past the double-tap window un-ticks, even inside the grace', async () => {
    const control = await changeLands();
    const first = LANDED + 100;
    // Control: the second tap lands inside the grace, so only the grace being spent explains it.
    expect(first + TICK_DOUBLE_TAP_MS).toBeLessThan(LANDED + LATE_GRACE_MS);

    await press(benchTick(), first);
    await press(benchTick(), first + TICK_DOUBLE_TAP_MS);
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
  });

  it('RG06: a tap stamped more than the grace before the landing is not a tap on this Change', async () => {
    const control = await changeLands();

    await press(benchTick(), LANDED - LATE_GRACE_MS);
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
  });

  it('RG06: a refused Change opens no grace', async () => {
    // `not_found`: the page is out of date, the typed number goes and the row shows what is stored.
    const control = await changeLands(ROW_REFUSAL.not_found);

    await press(benchTick(), LANDED + 100);
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
  });
});
