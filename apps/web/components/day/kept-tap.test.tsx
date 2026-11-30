// @vitest-environment jsdom
import { newId, ROW_REFUSAL, type DayPlan, type RowResult } from '@mat-plan/shared';
import {
  todayTwoPrograms,
  yesterdayEditedAfterLogging,
  yesterdayHalfDone,
} from '@mat-plan/shared/program/fixtures';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { TICK_DOUBLE_TAP_MS } from '@/lib/constants';

import { DAY_COPY, refusalCopy } from './day-copy';
import {
  card,
  held,
  lb,
  makeMount,
  openFolded,
  press,
  taps,
  tick,
  workout,
} from './day-test-utils';
import { spokenValues, unitSpoken } from './row-values';

/**
 * PERF-3 PR 3, the kept tap (plan `perf-3b-page-rerender.md` § PR 3; day-page.md invariants 11 and
 * 22): a tap during a ✓ or un-tick is kept, one per row, and sent from a fresh render once the save
 * lands. Every write here is held (`held()`) so the test taps between the send and the answer.
 * Each `press` is a second after the last (`taps`), so a tap here is a second tap unless a test
 * states a double tap's stamp.
 */

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const { mount, mountHeld } = makeMount(createFakeDayActions);

afterEach(() => {
  cleanup();
  refresh.mockReset();
});

const HEAVY = 'Heavy A';
const BENCH = 'DB bench press';
const bench = () => card(HEAVY, BENCH);
const SET_1 = DAY_COPY.setLabel(BENCH, 1);
const benchTick = () => within(bench()).getByRole('button', { name: DAY_COPY.logLabel(SET_1) });
/** Set 1's fields: its load and its reps. */
const set1Fields = () =>
  [unitSpoken('lb'), DAY_COPY.reps.toLowerCase()].flatMap((spoken) =>
    within(bench()).queryAllByRole<HTMLInputElement>('textbox', {
      name: DAY_COPY.fieldLabel(SET_1, spoken),
    }),
  );
const benchField = (spoken: string) =>
  within(bench()).getByRole<HTMLInputElement>('textbox', {
    name: DAY_COPY.fieldLabel(SET_1, spoken),
  });
const RE_TYPED = 32.5;
/** Set 1 of the bench, as the fixture logged it (27.5 lb). */
const benchSet1 = (plan: DayPlan) =>
  plan.workouts.find((w) => w.name === HEAVY)!.items.find((i) => i.name === BENCH)!.rows[0]!
    .logged!;

/** An un-tick's answer with no `hiddenAt` (optional in the contract): the ✓ cannot re-tick it. */
function withoutToken(answer: RowResult): RowResult {
  if (!answer.ok) return answer;
  const bare = { ...answer };
  delete bare.hiddenAt;
  return bare;
}

const MORNING = 'Morning habits';
const SPLITS = () => card(MORNING, 'Splits stretch');
/** A workout's heading row: its name, the count (or "Done ✓"), "N not saved". */
const headingText = (name: string) =>
  workout(name).querySelector('h3')!.parentElement!.textContent ?? '';

/** Every sentence the live region is given, in order (each is a new keyed node: `Announcer`). */
function sentences() {
  const said: string[] = [];
  const observer = new MutationObserver((batch) => {
    for (const record of batch) {
      for (const node of record.addedNodes) said.push(node.textContent?.trim() ?? '');
    }
  });
  observer.observe(screen.getByRole('status'), { childList: true });
  return {
    said,
    stop: () => {
      for (const record of observer.takeRecords()) {
        for (const node of record.addedNodes) said.push(node.textContent?.trim() ?? '');
      }
      observer.disconnect();
      return said;
    },
  };
}

/**
 * A click dispatched where an `act()` boundary cannot reach (inside a commit, inside an action's
 * call), stamped a second after the last tap (`taps`), so it is never a double tap.
 */
function clickAt(el: HTMLElement) {
  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  Object.defineProperty(click, 'timeStamp', { value: taps.next() });
  el.dispatchEvent(click);
}

/**
 * Where a tap after the first write can land (#845 review): `held` while the first write is in
 * flight; `landing` at the commit where it has landed, before that commit's effects run (RACE,
 * RACE2); `inside` the next write's own call, after the effect sent a kept tap and before the
 * re-render (P-e); `after` once the row is quiet again.
 */
type Point = 'held' | 'landing' | 'inside' | 'after';

/**
 * Splits stretch on a server of one entry kept in the test (no page-data change, so the first
 * commit after the first write's answer is the one where it has landed). `first` is the first
 * write ('untick' logs the row first); each point in `points` is one tap. Returns the row's ✓ and
 * whether the entry is stored and visible, for the caller to compare with the last tap's intent.
 */
async function interleave(first: 'tick' | 'untick', points: readonly Point[]) {
  const store = { id: null as string | null, hidden: false };
  const queue = [...points];
  const calls: string[] = [];
  const out = { firstCall: 0, answered: false, landingSeen: false };
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const fire = () => {
    queue.shift();
    clickAt(tick(SPLITS()));
  };
  async function serve(name: string, answer: () => RowResult): Promise<RowResult> {
    calls.push(name);
    const call = calls.length;
    if (call === out.firstCall) {
      await gate;
      const result = answer();
      out.answered = true;
      return result;
    }
    if (call > out.firstCall && out.firstCall > 0 && queue[0] === 'inside') fire();
    return answer();
  }
  const NOT_FOUND: RowResult = { ok: false, reason: ROW_REFUSAL.not_found };
  mount(todayTwoPrograms, {
    wrap: () => ({
      logRow: (input) =>
        serve('logRow', () => {
          store.id = newId();
          store.hidden = false;
          return { ok: true, entryPublicId: store.id, values: input.values };
        }),
      untickRow: (input) =>
        serve('untickRow', () => {
          if (store.id !== input.entryPublicId || store.hidden) return NOT_FOUND;
          store.hidden = true;
          return {
            ok: true,
            entryPublicId: store.id,
            values: { quantities: [] },
            hiddenAt: '2026-11-30T12:00:00.000Z',
          };
        }),
      retickRow: (input) =>
        serve('retickRow', () => {
          if (store.id !== input.entryPublicId || !store.hidden) return NOT_FOUND;
          store.hidden = false;
          return { ok: true, entryPublicId: store.id, values: { quantities: [] } };
        }),
    }),
    onCommit: () => {
      if (!out.answered || out.landingSeen) return;
      out.landingSeen = true;
      if (queue[0] === 'landing') fire();
    },
  });
  if (first === 'untick') await press(tick(SPLITS())); // logged first, answered at once
  out.firstCall = calls.length + 1;
  await press(tick(SPLITS())); // the first write, held
  while (queue[0] === 'held') {
    queue.shift();
    await press(tick(SPLITS()));
  }
  await act(async () => release());
  await act(async () => {});
  while (queue[0] === 'after') {
    queue.shift();
    await press(tick(SPLITS()));
  }
  return {
    unfired: queue,
    calls,
    pressed: tick(SPLITS()).getAttribute('aria-pressed') === 'true',
    busy: tick(SPLITS()).getAttribute('aria-busy'),
    stored: store.id !== null && !store.hidden,
  };
}

describe('a tap during a ✓ or un-tick is kept and sent when the save lands (PERF-3 PR 3)', () => {
  it('un-✓ then ✓: exactly one retickRow, and no logRow', async () => {
    // What the ✓ and set 1 show at every commit, from the first tap to the last answer: the ✓
    // stays busy and the set's cells stay text until the row is quiet, the moment between the
    // un-tick landing and the kept ✓ being sent included.
    const out = { watch: false, seen: [] as string[] };
    const { control, hold } = mountHeld(yesterdayHalfDone, () => {
      if (!out.watch) return;
      const busy = benchTick().getAttribute('aria-busy') === 'true';
      out.seen.push(busy ? 'busy' : set1Fields().length > 0 ? 'quiet, a field' : 'quiet');
    });
    openFolded();
    const entry = benchSet1(yesterdayHalfDone).entryPublicId;
    const gate = (hold.gate = held());
    out.watch = true;
    await press(benchTick());
    expect(benchTick().getAttribute('aria-pressed')).toBe('false');
    await press(benchTick());
    // The ✓ follows the tap at once; the row is still saving.
    expect(benchTick().getAttribute('aria-pressed')).toBe('true');
    expect(benchTick().getAttribute('aria-busy')).toBe('true');
    expect(control.actions.retickRow).not.toHaveBeenCalled();
    await gate.resolve();
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.retickRow.mock.calls[0]![0]).toMatchObject({ entryPublicId: entry });
    expect(control.actions.logRow).not.toHaveBeenCalled();
    expect(benchTick().getAttribute('aria-pressed')).toBe('true');
    expect(benchTick().getAttribute('aria-busy')).toBeNull();
    out.watch = false;
    expect(out.seen.filter((s, i) => i === 0 || s !== out.seen[i - 1])).toEqual(['busy', 'quiet']);
  });

  it('🔴 un-✓, type another load, Enter: one logRow with the TYPED load, never a retickRow of the old one', async () => {
    // A wrong load is an injury risk (C-P0-1, invariant 11). Nothing can be typed while the un-tick
    // may still overwrite it: the cells are text until the row is quiet, and the field then comes
    // back once, filled with the old load, never empty first (U3).
    const seen: string[] = [];
    const { control, hold } = mountHeld(yesterdayHalfDone, () => {
      const load = within(document.body)
        .queryAllByRole<HTMLInputElement>('textbox', {
          name: DAY_COPY.fieldLabel(SET_1, unitSpoken('lb')),
        })
        .at(0);
      if (load) seen.push(load.value);
    });
    openFolded();
    const gate = (hold.gate = held());
    await press(benchTick());
    expect(set1Fields()).toEqual([]);
    // The old load as muted text, where the field will come back.
    expect(within(benchTick().closest('tr')!).getByText('27.5').className).toContain(
      'text-muted-foreground',
    );
    await gate.resolve();
    expect(new Set(seen)).toEqual(new Set(['27.5']));
    const load = benchField(unitSpoken('lb'));
    act(() => {
      fireEvent.change(load, { target: { value: String(RE_TYPED) } });
    });
    const reps = benchField(DAY_COPY.reps.toLowerCase());
    await act(async () => {
      fireEvent.keyDown(reps, { key: 'Enter' });
    });
    expect(control.actions.retickRow).not.toHaveBeenCalled();
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(control.actions.logRow.mock.calls[0]![0].values.quantities).toEqual([lb(RE_TYPED)]);
  });

  it('✓ then a tap: one logRow, then one untickRow with the entry the ✓ answered', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms);
    const gate = (hold.gate = held());
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('false');
    expect(tick(SPLITS()).getAttribute('aria-busy')).toBe('true');
    expect(control.actions.untickRow).not.toHaveBeenCalled();
    await gate.resolve();
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    const answered = (await control.actions.logRow.mock.results[0]!.value) as RowResult;
    if (!answered.ok) throw new Error('the ✓ was refused');
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.untickRow.mock.calls[0]![0]).toMatchObject({
      entryPublicId: answered.entryPublicId,
    });
    expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('false');
    expect(tick(SPLITS()).getAttribute('aria-busy')).toBeNull();
  });

  it('✓, tap, tap: the second tap clears the kept one, so one logRow only', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms);
    const gate = (hold.gate = held());
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('true');
    await gate.resolve();
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(control.actions.untickRow).not.toHaveBeenCalled();
    expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('true');
    expect(tick(SPLITS()).getAttribute('aria-busy')).toBeNull();
  });

  it('🔴 H9 through the kept tap: a load logged in another unit is ticked back, never filled from the prescription', async () => {
    const changed = structuredClone(yesterdayHalfDone);
    const item = changed.workouts
      .find((w) => w.name === HEAVY)!
      .items.find((i) => i.name === BENCH)!;
    item.unit = 'kg';
    item.target = { ...item.target, quantities: [{ ...lb(30), unit: 'kg' }] };
    const { control, hold } = mountHeld(changed);
    openFolded();
    const gate = (hold.gate = held());
    await press(benchTick());
    await press(benchTick());
    await gate.resolve();
    // The lb entry back as it was: no logRow, so never the prescription's 30 kg for a lift in lb.
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.logRow).not.toHaveBeenCalled();
    expect(benchTick().getAttribute('aria-pressed')).toBe('true');
  });

  it('a rejected first save with a tap kept: nothing more is sent, no reload, and the row offers Reload', async () => {
    // Review P1-1: a dropped connection never reloads the page by itself (offline, a refresh becomes
    // a browser navigation and every row's typing is lost). P2-1: the row already shows what the
    // last tap asked for, so it neither counts as "not saved" nor says "try again".
    const gate = held();
    const control = mount(todayTwoPrograms, {
      wrap: () => ({
        logRow: () => gate.after<RowResult>(() => Promise.reject(new Error('connection dropped'))),
      }),
    });
    const before = headingText(MORNING);
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    await gate.resolve();
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(control.actions.untickRow).not.toHaveBeenCalled();
    expect(control.actions.retickRow).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('false');
    expect(within(SPLITS()).getByText(DAY_COPY.notConfirmed)).toBeTruthy();
    expect(within(SPLITS()).queryByText(refusalCopy(ROW_REFUSAL.retry, 'tick').message)).toBeNull();
    expect(headingText(MORNING)).not.toContain(DAY_COPY.notSaved(1));
    expect(headingText(MORNING)).toBe(before);
    // Reload is the person's to press.
    await act(async () => {
      fireEvent.click(within(SPLITS()).getByRole('button', { name: DAY_COPY.reload }));
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('an un-tick that fails with a ✓ kept: the row stays logged, says it could not confirm, offers Reload', async () => {
    const { control, hold } = mountHeld(yesterdayHalfDone);
    openFolded();
    const gate = (hold.gate = held());
    hold.refuse = ROW_REFUSAL.own_hidden;
    await press(benchTick());
    await press(benchTick());
    await gate.resolve();
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.retickRow).not.toHaveBeenCalled();
    expect(control.actions.logRow).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(benchTick().getAttribute('aria-pressed')).toBe('true');
    expect(within(bench()).getByText(DAY_COPY.notConfirmed)).toBeTruthy();
    expect(within(bench()).getByRole('button', { name: DAY_COPY.reload })).toBeTruthy();
    expect(headingText(HEAVY)).not.toContain(DAY_COPY.notSaved(1));
  });

  it('🔴 another phone logs the set while the un-tick saves: the kept ✓ sends nothing, never hiding that entry', async () => {
    // Review P1-2: the kept tap is what the person asked the row to show, not a toggle.
    const gate = held();
    const e2 = structuredClone(yesterdayHalfDone);
    const set1 = e2.workouts.find((w) => w.name === HEAVY)!.items.find((i) => i.name === BENCH)!
      .rows[0]!;
    set1.logged = { ...set1.logged!, entryPublicId: newId() };
    const control = mount(yesterdayHalfDone, {
      wrap: (a) => ({
        untickRow: (input) =>
          gate.after(async () => {
            const answer = await a.untickRow(input);
            // The other phone's ✓ reaches this page's data before the un-tick's answer does.
            control.setPlan(e2);
            return answer;
          }),
      }),
    });
    openFolded();
    const watch = sentences();
    await press(benchTick());
    await press(benchTick());
    await gate.resolve();
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.retickRow).not.toHaveBeenCalled();
    expect(control.actions.logRow).not.toHaveBeenCalled();
    expect(benchTick().getAttribute('aria-pressed')).toBe('true');
    expect(benchTick().getAttribute('aria-busy')).toBeNull();
    expect(watch.stop()).toEqual([DAY_COPY.announce.logged(SET_1)]);
  });

  it('🔴 H9 holds for the kept ✓ even when the un-tick answers with no token', async () => {
    // Review P2-2: the guard reads what is stored, not what the kept tap shows. With no `hiddenAt`
    // the ✓ cannot re-tick, so the load must be typed; never the prescription's 30 kg filled in.
    const changed = structuredClone(yesterdayHalfDone);
    const item = changed.workouts
      .find((w) => w.name === HEAVY)!
      .items.find((i) => i.name === BENCH)!;
    item.unit = 'kg';
    item.target = { ...item.target, quantities: [{ ...lb(30), unit: 'kg' }] };
    const gate = held();
    const control = mount(changed, {
      wrap: (a) => ({
        untickRow: (input) => gate.after(async () => withoutToken(await a.untickRow(input))),
      }),
    });
    openFolded();
    await press(benchTick());
    await press(benchTick());
    await gate.resolve();
    expect(control.actions.logRow).not.toHaveBeenCalled();
    expect(control.actions.retickRow).not.toHaveBeenCalled();
    expect(
      within(bench()).getByText(
        DAY_COPY.retypeLoad(spokenValues({ quantities: [lb(27.5)] }), unitSpoken('kg')),
      ),
    ).toBeTruthy();
  });

  it('a landed write is still said when its kept tap sends nothing', async () => {
    // Review P2-3: a removed item's set, un-ticked with no token, cannot be ticked back (no ids to
    // log it anew), so the kept ✓ makes no write; the un-tick's own sentence is still said.
    const gate = held();
    mount(yesterdayEditedAfterLogging, {
      wrap: (a) => ({
        untickRow: (input) => gate.after(async () => withoutToken(await a.untickRow(input))),
      }),
    });
    openFolded();
    const pull = () =>
      within(card(HEAVY, 'Pull-up')).getByRole('button', {
        name: DAY_COPY.logLabel(DAY_COPY.setLabel('Pull-up', 1)),
      });
    const watch = sentences();
    await press(pull());
    await press(pull());
    await gate.resolve();
    expect(pull().getAttribute('aria-busy')).toBeNull();
    expect(watch.stop()).toEqual([DAY_COPY.announce.unticked(DAY_COPY.setLabel('Pull-up', 1))]);
  });

  it('a first save refused for another reason drops the kept tap without a reload; closed_day too', async () => {
    for (const reason of [ROW_REFUSAL.not_found, ROW_REFUSAL.closed_day]) {
      const { control, hold } = mountHeld(todayTwoPrograms);
      const gate = (hold.gate = held());
      hold.refuse = reason;
      await press(tick(SPLITS()));
      await press(tick(SPLITS()));
      await gate.resolve();
      expect(control.actions.logRow).toHaveBeenCalledTimes(1);
      expect(control.actions.untickRow).not.toHaveBeenCalled();
      // `closed_day` fetches the page again as it always has (invariant 18); `not_found` does not.
      expect(refresh).toHaveBeenCalledTimes(reason === ROW_REFUSAL.closed_day ? 1 : 0);
      cleanup();
      refresh.mockReset();
    }
  });

  it('one sentence per quiet row, naming the final state; a tap that only clears says nothing', async () => {
    const { hold } = mountHeld(todayTwoPrograms);
    let gate = (hold.gate = held());
    let watch = sentences();
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    await gate.resolve();
    expect(watch.stop()).toEqual([DAY_COPY.announce.unticked('Splits stretch')]);

    gate = hold.gate = held();
    watch = sentences();
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    await gate.resolve();
    expect(watch.stop()).toEqual([DAY_COPY.announce.logged('Splits stretch')]);
  });

  it('a double tap inside the guard is one write; a held Enter is one press', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms);
    const gate = (hold.gate = held());
    await press(tick(SPLITS()));
    await press(tick(SPLITS()), taps.after(TICK_DOUBLE_TAP_MS - 1));
    expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('true');
    await gate.resolve();
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(control.actions.untickRow).not.toHaveBeenCalled();
    // No double-tap zoom on a phone, and a repeating Enter's clicks are cancelled at the key.
    expect(tick(SPLITS()).className).toContain('touch-manipulation');
    expect(fireEvent.keyDown(tick(SPLITS()), { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(tick(SPLITS()), { key: 'Enter' })).toBe(true);
  });

  describe('🔴 a tap that cancels the kept one, landing between the save and the effect that sends it', () => {
    // #845 review (RACE, RACE2): the save settles after an await, so effects flush in a later
    // task; a click in that gap must cancel what the effect is about to send. Each test answers the
    // write itself (no page-data change), so the first commit after the answer is the one where
    // nothing is in flight any more, and the click is dispatched there, before the effects run.
    it('RACE2: un-✓, ✓ kept, cancelled in the gap: no re-tick of the old load, the row ends un-ticked', async () => {
      const logged = benchSet1(yesterdayHalfDone);
      let land!: () => void;
      const landed = new Promise<void>((resolve) => (land = resolve));
      const out = { answered: false, clicked: false };
      const control = mount(yesterdayHalfDone, {
        wrap: () => ({
          untickRow: async () => {
            await landed;
            out.answered = true;
            return {
              ok: true,
              entryPublicId: logged.entryPublicId,
              values: logged.values,
              hiddenAt: '2026-11-30T12:00:00.000Z',
            };
          },
        }),
        onCommit: () => {
          if (!out.answered || out.clicked) return;
          out.clicked = true;
          clickAt(benchTick());
        },
      });
      openFolded();
      await press(benchTick()); // un-✓, held
      await press(benchTick()); // ✓ kept
      await act(async () => land());
      expect(out.clicked).toBe(true);
      expect(control.actions.retickRow).not.toHaveBeenCalled();
      expect(control.actions.logRow).not.toHaveBeenCalled();
      expect(benchTick().getAttribute('aria-pressed')).toBe('false');
      expect(benchTick().getAttribute('aria-busy')).toBeNull();
    });

    it('RACE: ✓, un-✓ kept, cancelled in the gap: no un-tick, the row ends logged', async () => {
      let land!: () => void;
      const landed = new Promise<void>((resolve) => (land = resolve));
      const out = { answered: false, clicked: false };
      const control = mount(todayTwoPrograms, {
        wrap: () => ({
          logRow: async (input) => {
            await landed;
            out.answered = true;
            return { ok: true, entryPublicId: newId(), values: input.values };
          },
        }),
        onCommit: () => {
          if (!out.answered || out.clicked) return;
          out.clicked = true;
          clickAt(tick(SPLITS()));
        },
      });
      await press(tick(SPLITS())); // ✓, held
      await press(tick(SPLITS())); // un-✓ kept
      await act(async () => land());
      expect(out.clicked).toBe(true);
      expect(control.actions.untickRow).not.toHaveBeenCalled();
      expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('true');
      expect(tick(SPLITS()).getAttribute('aria-busy')).toBeNull();
    });
  });

  it('a kept tap’s own write that fails reads as an ordinary failure, not "Couldn’t confirm"', async () => {
    // Pins `send`'s `keep(null)`: the tap it sends is no longer kept when that write is refused.
    const gate = held();
    mount(todayTwoPrograms, {
      wrap: (a) => ({
        logRow: (input) => gate.after(() => a.logRow(input)),
        untickRow: async () => ({ ok: false, reason: ROW_REFUSAL.retry }),
      }),
    });
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    await gate.resolve();
    expect(
      within(SPLITS()).getByText(refusalCopy(ROW_REFUSAL.retry, 'untick').message),
    ).toBeTruthy();
    expect(within(SPLITS()).queryByText(DAY_COPY.notConfirmed)).toBeNull();
  });

  it('after a dropped tap’s refusal, the row’s next plain failure counts as "not saved"', async () => {
    // Checks the outcome a person sees: a dropped tap's refusal does not count, the next ordinary
    // failure does. It cannot fail on `fail`'s own `keep(null)`, which is defensive: every write
    // starts in `send`, whose `keep(null)` resets the mirror first (#845 review, M2).
    const gate = held();
    let calls = 0;
    mount(todayTwoPrograms, {
      wrap: () => ({
        logRow: () => {
          calls += 1;
          const refuse = () => Promise.reject(new Error('connection dropped'));
          return calls === 1 ? gate.after<RowResult>(refuse) : refuse();
        },
      }),
    });
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    await gate.resolve();
    expect(within(SPLITS()).getByText(DAY_COPY.notConfirmed)).toBeTruthy();
    expect(headingText(MORNING)).not.toContain(DAY_COPY.notSaved(1));
    await press(tick(SPLITS()));
    expect(within(SPLITS()).getByText(refusalCopy(ROW_REFUSAL.retry, 'tick').message)).toBeTruthy();
    expect(headingText(MORNING)).toContain(DAY_COPY.notSaved(1));
  });

  it('a landed write’s sentence is not said once the next write has started, even if that one says nothing', async () => {
    // Pins `start`'s `setToSay(null)`: the kept un-✓ meets `closed_day`, which shows the locked
    // notice and says no sentence of its own, so without it "logged" would be said after the lock.
    const gate = held();
    mount(todayTwoPrograms, {
      wrap: (a) => ({
        logRow: (input) => gate.after(() => a.logRow(input)),
        untickRow: async () => ({ ok: false, reason: ROW_REFUSAL.closed_day }),
      }),
    });
    const watch = sentences();
    await press(tick(SPLITS()));
    await press(tick(SPLITS()));
    await gate.resolve();
    expect(screen.getByText(DAY_COPY.closed)).toBeTruthy();
    expect(watch.stop()).toEqual([]);
  });

  it('a double tap is ignored even when the save landed inside the window; a tap after it is sent', async () => {
    // "Always, as decided" (maintainer, 2026-11-30): a fast double tap never un-logs a set, even
    // on a save fast enough to land before the second tap.
    const { control, hold } = mountHeld(todayTwoPrograms);
    const gate = (hold.gate = held());
    await press(tick(SPLITS()));
    await gate.resolve();
    expect(tick(SPLITS()).getAttribute('aria-busy')).toBeNull();
    expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('true');
    await press(tick(SPLITS()), taps.after(TICK_DOUBLE_TAP_MS - 1));
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(control.actions.untickRow).not.toHaveBeenCalled();
    expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('true');
    // Past the window from the ACCEPTED tap (the ignored one does not restart it): an un-tick.
    await press(tick(SPLITS()), taps.after(2));
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
    expect(tick(SPLITS()).getAttribute('aria-pressed')).toBe('false');
  });

  it('no aria-disabled while a ✓ or un-tick saves; a Change’s save still drops a tap', async () => {
    const { control, hold } = mountHeld(yesterdayHalfDone, undefined, { change: true });
    openFolded();
    let gate = (hold.gate = held());
    await press(benchTick());
    expect(benchTick().getAttribute('aria-busy')).toBe('true');
    expect(benchTick().getAttribute('aria-disabled')).toBeNull();
    await gate.resolve();
    await press(benchTick()); // ticked back: logged again, so its numbers can be changed
    expect(control.actions.retickRow).toHaveBeenCalledTimes(1);

    gate = hold.gate = held();
    const load = benchField(unitSpoken('lb'));
    act(() => {
      load.focus();
      fireEvent.change(load, { target: { value: String(RE_TYPED) } });
    });
    await act(async () => load.blur());
    expect(control.actions.amendRow).toHaveBeenCalledTimes(1);
    expect(benchTick().getAttribute('aria-disabled')).toBe('true');
    await press(benchTick());
    await act(async () => {
      fireEvent.keyDown(benchTick(), { key: 'Enter' });
      fireEvent.click(benchTick());
    });
    await gate.resolve();
    expect(control.actions.untickRow).toHaveBeenCalledTimes(1);
    expect(control.actions.amendRow).toHaveBeenCalledTimes(1);
    expect(benchTick().getAttribute('aria-pressed')).toBe('true');
  });

  it('a kept tap holds "Done ✓" until the row is quiet, and the leave warning with it', async () => {
    const EVENING = 'Evening stretch';
    // Whether the heading row reads "Done ✓", at every commit (before the paint) from the first tap
    // to the last answer: a state no `act()` boundary shows, such as the one between a save landing
    // and its kept tap being sent.
    const out = { watch: false, done: [] as boolean[] };
    const heading = () => workout(EVENING).querySelector('h3')!.parentElement!;
    const { hold } = mountHeld(yesterdayHalfDone, () => {
      if (out.watch) out.done.push((heading().textContent ?? '').includes(DAY_COPY.doneMark));
    });
    openFolded();
    expect(heading().textContent).toContain(DAY_COPY.doneMark);
    const stretch = () =>
      tick(
        card(EVENING, yesterdayHalfDone.workouts.find((w) => w.name === EVENING)!.items[0]!.name),
      );
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const gate = (hold.gate = held());
    out.watch = true;
    await press(stretch());
    await press(stretch());
    expect(leave()).toBe(true);
    await gate.resolve();
    out.watch = false;
    // It goes at the un-tick and comes back once, when the kept ✓ has landed: never in between.
    expect(out.done.filter((d, i) => i === 0 || d !== out.done[i - 1])).toEqual([false, true]);
    expect(heading().textContent).toContain(DAY_COPY.doneMark);
    expect(leave()).toBe(false);
  });
});

describe('🔴 the last tap wins, wherever it lands (#845 review: an interleaving matrix)', () => {
  // Each cell: a first write, then taps at the points listed. The row and the store must end as the
  // LAST tap asked: the first write's intent, flipped once per tap after it. Two taps at one point
  // in one task are not a cell: a person's taps are separate events, and React renders a tap's
  // own write before the next event.
  const SEQUENCES: readonly (readonly Point[])[] = [
    ['held'],
    ['landing'],
    ['after'],
    ['held', 'held'],
    ['held', 'landing'],
    ['held', 'inside'],
    ['held', 'after'],
    ['landing', 'after'],
  ];
  const CELLS = (['tick', 'untick'] as const).flatMap((first) =>
    SEQUENCES.map((points) => [first, points] as const),
  );

  it.each(CELLS)('first %s, then taps at %j', async (first, points) => {
    const end = await interleave(first, points);
    expect(end.unfired).toEqual([]);
    const wantLogged = (first === 'tick') !== (points.length % 2 === 1);
    expect(end.pressed).toBe(wantLogged);
    expect(end.stored).toBe(wantLogged);
    expect(end.busy).toBeNull();
  });

  it('🔴 P-e: un-✓, ✓ kept, and an un-✓ tapped inside the kept re-tick’s call is kept behind it', async () => {
    const end = await interleave('untick', ['held', 'inside']);
    expect(end.calls).toEqual(['logRow', 'untickRow', 'retickRow', 'untickRow']);
    expect(end.pressed).toBe(false);
    expect(end.stored).toBe(false);
  });

  it('🔴 P-e’s twin: ✓, un-✓ kept, and a ✓ tapped inside the kept un-tick’s call is kept behind it', async () => {
    const end = await interleave('tick', ['held', 'inside']);
    expect(end.calls).toEqual(['logRow', 'untickRow', 'retickRow']);
    expect(end.pressed).toBe(true);
    expect(end.stored).toBe(true);
  });
});
