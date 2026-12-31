// @vitest-environment jsdom
import { ROW_REFUSAL } from '@mat-plan/shared';
import { todayTwoPrograms, yesterdayHalfDone } from '@mat-plan/shared/program/fixtures';
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';

import { DAY_COPY } from './day-copy';
import {
  card,
  headingRow,
  held,
  isTick,
  makeMount,
  openFolded,
  press,
  tick,
  workout,
} from './day-test-utils';

/**
 * PERF-3 1b: a workout's count follows its rows at the tap, and "Done ✓" and "Collapse" wait for
 * the last save (plan `perf-3b-page-rerender.md` § PR 1, decided 1; day-page.md invariant 26).
 */

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockReset();
});

const { mountHeld } = makeMount(createFakeDayActions);

const EVENING = 'Evening stretch';
const STRETCHES = ['Hamstring stretch', 'Hip-flexor stretch', 'Splits stretch'] as const;
const stretch = (name: (typeof STRETCHES)[number]) => tick(card(EVENING, name));
/** The workout's heading row: its name, the count (or "Done ✓"), "N not saved" and "Collapse". */
const headingText = (name: string) => headingRow(name).textContent ?? '';
/** "Collapse": the heading row's one button (held, it has no name: `aria-hidden`). */
const collapse = (name: string) => headingRow(name).querySelector('button')!;

describe('a workout’s count follows its rows at the tap (PERF-3 1b)', () => {
  it('a ✓ and an un-tick move the count while their writes are still in flight', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(0, 3));
    let gate = (hold.gate = held());
    await press(stretch('Hamstring stretch'));
    expect(stretch('Hamstring stretch').getAttribute('aria-busy')).toBe('true');
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(1, 3));
    await gate.resolve();
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(1, 3));
    gate = hold.gate = held();
    await press(stretch('Hamstring stretch'));
    expect(stretch('Hamstring stretch').getAttribute('aria-busy')).toBe('true');
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(0, 3));
    await gate.resolve();
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(0, 3));
  });

  it('an added set counts in done and total at its ✓, before the page lists it', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    const morning = 'Morning habits';
    expect(headingText(morning)).toContain(DAY_COPY.progress(2, 10));
    await press(
      within(card(morning, 'Push-ups')).getByRole('button', {
        name: DAY_COPY.addSetTo('Push-ups'),
      }),
    );
    expect(headingText(morning)).toContain(DAY_COPY.progress(2, 10));
    const gate = (hold.gate = held());
    await press(
      within(card(morning, 'Push-ups')).getByRole('button', {
        name: DAY_COPY.logLabel(DAY_COPY.setLabel('Push-ups', 4)),
      }),
    );
    expect(headingText(morning)).toContain(DAY_COPY.progress(3, 11));
    await gate.resolve();
    expect(headingText(morning)).toContain(DAY_COPY.progress(3, 11));
  });

  it('"Done ✓" never shows while the last ✓ is saving, and comes when it settles', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    for (const name of STRETCHES.slice(0, -1)) await press(stretch(name));
    // Every text the heading row holds from the tap to the answer, including any React writes and
    // replaces before a paint (jsdom does not paint, so each DOM write stands for a frame).
    const seen: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.oldValue !== null) seen.push(r.oldValue);
        for (const node of r.addedNodes) seen.push(node.textContent ?? '');
      }
      seen.push(headingText(EVENING));
    });
    observer.observe(headingRow(EVENING), {
      subtree: true,
      childList: true,
      characterData: true,
      characterDataOldValue: true,
    });
    const gate = (hold.gate = held());
    await press(stretch('Splits stretch'));
    expect(stretch('Splits stretch').getAttribute('aria-busy')).toBe('true');
    seen.push(...observer.takeRecords().map((r) => r.oldValue ?? ''), headingText(EVENING));
    observer.disconnect();
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(3, 3));
    expect(seen.filter((text) => text.includes(DAY_COPY.doneMark))).toEqual([]);
    // "Collapse" waits too: held (in place, unusable) while the save is in flight.
    expect(collapse(EVENING)).toHaveProperty('disabled', true);
    await gate.resolve();
    expect(headingText(EVENING)).toContain(DAY_COPY.doneMark);
    expect(collapse(EVENING)).toHaveProperty('disabled', false);
  });

  it('an un-tick on a done workout drops "Done ✓" at the tap', async () => {
    const { hold } = mountHeld(yesterdayHalfDone);
    openFolded();
    expect(headingText(EVENING)).toContain(DAY_COPY.doneMark);
    const gate = (hold.gate = held());
    await press(stretch('Hamstring stretch'));
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(2, 3));
    expect(headingText(EVENING)).not.toContain(DAY_COPY.doneMark);
    await gate.resolve();
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(2, 3));
  });

  it('a Change in flight on a done workout leaves "Done ✓", and holds Collapse while busy', async () => {
    const { hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    openFolded();
    expect(headingText(EVENING)).toContain(DAY_COPY.doneMark);
    const field = () => within(workout(EVENING)).getAllByRole('textbox')[0]! as HTMLInputElement;
    const gate = (hold.gate = held());
    act(() => {
      field().focus();
      fireEvent.change(field(), { target: { value: String(Number(field().value) + 1) } });
    });
    await act(async () => field().blur());
    // A Change cannot change whether the workout is done, so it never takes "Done ✓" away; it
    // only holds Collapse, as any unsaved work does (busy, 12c-iii §4).
    expect(headingText(EVENING)).toContain(DAY_COPY.doneMark);
    expect(collapse(EVENING)).toHaveProperty('disabled', true);
    await gate.resolve();
    expect(headingText(EVENING)).toContain(DAY_COPY.doneMark);
    expect(collapse(EVENING)).toHaveProperty('disabled', false);
  });

  describe('only a save that can change whether it is done holds "Done ✓" (maintainer, 2026-11-30)', () => {
    const MORNING = 'Morning habits';
    const pushUps = () => card(MORNING, 'Push-ups');
    const bonusTick = () =>
      within(pushUps()).getByRole('button', {
        name: DAY_COPY.logLabel(DAY_COPY.setLabel('Push-ups', 4)),
      });
    /** Every prescribed set of "Morning habits" ticked and saved, then a fourth Push-ups set added. */
    async function doneWithABonusSet(hold: { gate: ReturnType<typeof held> | null }) {
      hold.gate = null;
      for (;;) {
        const open = within(workout(MORNING))
          .getAllByRole('button', { name: isTick })
          .find((b) => b.getAttribute('aria-pressed') === 'false');
        if (!open) break;
        await press(open);
      }
      expect(headingText(MORNING)).toContain(DAY_COPY.doneMark);
      await press(within(pushUps()).getByRole('button', { name: DAY_COPY.addSetTo('Push-ups') }));
    }

    it('a bonus set’s ✓ on a done workout keeps "Done ✓" while it saves', async () => {
      const { hold } = mountHeld(todayTwoPrograms);
      await doneWithABonusSet(hold);
      const gate = (hold.gate = held());
      await press(bonusTick());
      expect(bonusTick().getAttribute('aria-pressed')).toBe('true');
      expect(headingText(MORNING)).toContain(DAY_COPY.doneMark);
      await gate.resolve();
      expect(headingText(MORNING)).toContain(DAY_COPY.doneMark);
    });

    it('a bonus set’s refused ✓ on a done workout shows "1 not saved" and holds Collapse while it does', async () => {
      // In a `compact:` band the chip sits in the slot a held Collapse leaves empty (workout-card.tsx
      // `chipInSlot`), so a usable Collapse must never show beside it: not even when the failed
      // save is one that cannot change whether the workout is done.
      const { hold } = mountHeld(todayTwoPrograms);
      await doneWithABonusSet(hold);
      hold.refuse = ROW_REFUSAL.retry;
      await press(bonusTick());
      expect(bonusTick().getAttribute('aria-pressed')).toBe('false');
      expect(headingText(MORNING)).toContain(DAY_COPY.notSaved(1));
      expect(collapse(MORNING).disabled, 'Collapse is held while "1 not saved" shows').toBe(true);
      expect(collapse(MORNING).getAttribute('aria-hidden')).toBe('true');
    });

    it('an un-tick of a listed extra set keeps "Done ✓" while it saves', async () => {
      const { hold } = mountHeld(todayTwoPrograms);
      await doneWithABonusSet(hold);
      await press(bonusTick());
      // Saved: the page now lists set 4 as an extra, logged row.
      const gate = (hold.gate = held());
      await press(bonusTick());
      expect(bonusTick().getAttribute('aria-pressed')).toBe('false');
      expect(headingText(MORNING)).toContain(DAY_COPY.doneMark);
      await gate.resolve();
      expect(headingText(MORNING)).toContain(DAY_COPY.doneMark);
    });
    // A prescribed set's ✓ still holds it: '"Done ✓" never shows while the last ✓ is saving' above.
  });

  it('a refused ✓ leaves the page’s count and "1 not saved"', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    const gate = (hold.gate = held());
    hold.refuse = ROW_REFUSAL.retry;
    await press(stretch('Hamstring stretch'));
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(1, 3));
    await gate.resolve();
    expect(stretch('Hamstring stretch').getAttribute('aria-pressed')).toBe('false');
    expect(headingText(EVENING)).toContain(DAY_COPY.progress(0, 3));
    expect(headingText(EVENING)).toContain(DAY_COPY.notSaved(1));
    // As a screen reader gets it, without the hidden dot: never "0 of 31 not saved".
    const count = within(headingRow(EVENING))
      .getByText(DAY_COPY.notSaved(1))
      .closest('p')!
      .cloneNode(true) as HTMLElement;
    count.querySelectorAll('[aria-hidden]').forEach((el) => el.remove());
    expect(count.textContent).toBe(`${DAY_COPY.progress(0, 3)}, ${DAY_COPY.notSaved(1)}`);
    // The dot goes in a `compact:` band; the comma must not go with it.
    expect(count.querySelector('.sr-only')!.className).toBe('sr-only');
  });
});
