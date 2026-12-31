// @vitest-environment jsdom
import {
  addDays,
  MAX_DAY_EXTRAS,
  newId,
  ON_PROGRAM,
  ROW_REFUSAL,
  type DayActions,
  type DayPlan,
  type ExtraResult,
} from '@mat-plan/shared';
import {
  PENDING_DAY_PLAN_FIXTURES,
  pendingDaySeed,
} from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { pickerOptions } from '@/app/design/program/picker-options';
import { SAVE_FAILED } from '@/lib/constants';

import { athleteNameOf, DAY_COPY, EXTRA_COPY } from './day-copy';
import { DayScreen, type DayScreenProps } from './day-screen';
import { describedTexts, held } from './day-test-utils';
import { ITEMS_WAIT_MS } from './extras-section';

/**
 * **Extras on the day page** (Beta 1 L11; chunk 3a L1-4): each control on both sides of its gate,
 * Add (sets and reps, a plain ✓, both-or-neither, a refusal in place), Remove and Undo, and where
 * focus goes after each (the plan's focus table).
 */

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

// A sheet returns focus a task after it closes (Radix's FocusScope): let it land before the next
// test mounts, or its fallback focuses that test's `main`.
afterEach(async () => {
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  cleanup();
  // A test that ends with a sheet open leaves its history entry, which the next test's would restore.
  window.history.replaceState(null, '');
});

type Name = 'extras-today' | 'extras-after-remove';
const fixture = (name: Name) => structuredClone(PENDING_DAY_PLAN_FIXTURES[name]) as DayPlan;
const PICKER = { options: pickerOptions };
const PUSH_UPS = 'Push-ups';
const CLIP = 'Watch one technique clip';
/** A distance item: Sets, Distance and Unit. */
const SPRINTS = 'Sprints';
/** A `count` item: one field, "How many". */
const CHEST_PASS = 'Medicine ball chest pass';

type ExtraWrites = Required<Pick<DayActions, 'addExtra' | 'removeExtra' | 'restoreExtra'>>;

/**
 * The screen as the preview mounts it: the fake's change comes back as the plan. `wrap` replaces an
 * extras write; `bare` hands in the row writes only and no `loadItems`; `loadItems: null` leaves only that out.
 */
function mount(
  name: Name,
  options: {
    change?: (plan: DayPlan) => void;
    wrap?: (writes: ExtraWrites) => Partial<ExtraWrites>;
    bare?: boolean;
    loadItems?: DayScreenProps['loadItems'] | null;
  } = {},
) {
  const start = fixture(name);
  options.change?.(start);
  const spies = {} as { [K in keyof ExtraWrites]: ReturnType<typeof vi.fn<ExtraWrites[K]>> };
  const control = {
    failNext: () => {},
    /** A fresh read of the day, as `reload` would bring. */
    reRead: (_next: (plan: DayPlan) => DayPlan) => {},
  };
  function Harness() {
    const [plan, setPlan] = useState(start);
    control.reRead = (next) => act(() => setPlan(next));
    const [actions] = useState(() => {
      const fake = createFakeDayActions(start, setPlan, pendingDaySeed(name));
      control.failNext = () => fake.failNext();
      const { logRow, untickRow, retickRow } = fake.actions;
      if (options.bare) return { logRow, untickRow, retickRow } as DayActions;
      const writes: ExtraWrites = {
        addExtra: fake.actions.addExtra,
        removeExtra: fake.actions.removeExtra,
        restoreExtra: fake.actions.restoreExtra,
        ...options.wrap?.(fake.actions),
      };
      spies.addExtra = vi.fn(writes.addExtra);
      spies.removeExtra = vi.fn(writes.removeExtra);
      spies.restoreExtra = vi.fn(writes.restoreExtra);
      return { logRow, untickRow, retickRow, ...spies } as DayActions;
    });
    const loadItems =
      options.bare || options.loadItems === null
        ? undefined
        : (options.loadItems ?? (async () => PICKER));
    return (
      <main>
        <DayScreen plan={plan} actions={actions} loadItems={loadItems} />
        <button type="button">Elsewhere</button>
      </main>
    );
  }
  render(<Harness />);
  return { spies, control, plan: start };
}

const extras = () => screen.getByRole('region', { name: EXTRA_COPY.heading });
const queryExtras = () => screen.queryByRole('region', { name: EXTRA_COPY.heading });
/** The extras' cards, by their `h4`s, in the order shown. */
const names = () =>
  within(extras())
    .queryAllByRole('heading', { level: 4 })
    .map((h) => h.textContent);
const cardOf = (name: string) =>
  within(extras()).getByRole('heading', { level: 4, name }).closest('li')!;
const removeOf = (name: string) =>
  within(extras()).getByRole('button', { name: EXTRA_COPY.removeLabel(name) });
const opener = () => screen.getByRole('button', { name: EXTRA_COPY.add });
const said = () =>
  screen
    .getAllByRole('status')
    .map((s) => s.textContent)
    .join(' ');
const dialog = () => screen.getByRole('dialog', { name: EXTRA_COPY.title });

async function click(button: HTMLElement) {
  await act(async () => {
    button.focus();
    fireEvent.click(button);
  });
}

/** Opens "Add an extra", picks `item` in the picker, and waits for the details sheet. */
async function pick(item: string) {
  await click(opener());
  // The sheets load apart from the page (`extras-section.tsx`'s `loadAdd`): wait for the picker.
  const search = await waitFor(() => within(dialog()).getByRole('searchbox'));
  act(() => void fireEvent.change(search, { target: { value: item } }));
  const row = within(dialog())
    .getAllByRole('button')
    .find(
      (b) =>
        b.getAttribute('aria-label')?.startsWith(`${item},`) || b.textContent?.startsWith(item),
    );
  await click(row!);
  await waitFor(() => within(dialog()).getByRole('heading', { level: 3, name: item }), {
    timeout: 2000,
  });
}

const fieldOf = (label: string) => within(dialog()).getByLabelText(new RegExp(`^${label}`));
const type = (label: string, value: string) =>
  act(() => void fireEvent.change(fieldOf(label), { target: { value } }));
const submit = () => click(within(dialog()).getByRole('button', { name: EXTRA_COPY.submit }));

describe('the section and its gates', () => {
  it('lists the day’s extras in logged order, each with what was done, Remove and the tick', () => {
    mount('extras-today');
    expect(names()).toEqual([PUSH_UPS, CLIP]);
    expect(within(cardOf(PUSH_UPS)).getByText('3 × 15')).toBeTruthy();
    expect(within(cardOf(CLIP)).getByText(EXTRA_COPY.plain)).toBeTruthy();
    expect(within(cardOf(CLIP)).getByText(EXTRA_COPY.tag)).toBeTruthy();
    expect(within(cardOf(CLIP)).getByText(DAY_COPY.logged)).toBeTruthy();
    expect(removeOf(PUSH_UPS).textContent).toBe(EXTRA_COPY.remove);
    expect(within(extras()).getByText(EXTRA_COPY.intro)).toBeTruthy();
    expect(opener()).toBeTruthy();
    // An `h3`, as a workout is, under the day's `h2`.
    expect(within(extras()).getByRole('heading', { level: 3 }).textContent).toBe(
      EXTRA_COPY.heading,
    );
  });

  it('with the row writes only: the extras listed, nothing to add or remove', () => {
    mount('extras-today', { bare: true });
    expect(names()).toEqual([PUSH_UPS, CLIP]);
    expect(within(extras()).queryAllByRole('button')).toHaveLength(0);
    expect(within(extras()).getByText(EXTRA_COPY.introPast)).toBeTruthy();
    expect(within(extras()).queryByText(EXTRA_COPY.whyYesterday)).toBeNull();
  });

  it('renders nothing on a day with no extras and nothing wired', () => {
    mount('extras-today', { bare: true, change: (plan) => void delete plan.extras });
    expect(queryExtras()).toBeNull();
  });

  it('offers Add only with `loadItems` handed in, and then says no why-line either', () => {
    mount('extras-today', { loadItems: null });
    expect(screen.queryByRole('button', { name: EXTRA_COPY.add })).toBeNull();
    expect(within(extras()).queryByText(EXTRA_COPY.intro)).toBeNull();
    // Remove does not need the picker.
    expect(removeOf(PUSH_UPS)).toBeTruthy();
    expect(within(extras()).getByText(EXTRA_COPY.introOpen)).toBeTruthy();
  });

  it('yesterday: no Add, the why-line above the cards, and each Remove described by it', () => {
    mount('extras-today', {
      change: (plan) => void (plan.day = addDays(plan.today, -1)),
    });
    expect(screen.queryByRole('button', { name: EXTRA_COPY.add })).toBeNull();
    const why = within(extras()).getByText(EXTRA_COPY.whyYesterday);
    expect(why.compareDocumentPosition(cardOf(PUSH_UPS)) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(describedTexts(removeOf(PUSH_UPS))).toEqual([EXTRA_COPY.whyYesterday]);
    expect(describedTexts(removeOf(CLIP))).toEqual([EXTRA_COPY.whyYesterday]);
  });

  it('a future day: "added on the day they’re done", and no Remove', () => {
    mount('extras-after-remove', {
      change: (plan) => {
        plan.day = addDays(plan.today, 1);
        plan.writable = false;
        plan.future = true;
        plan.extras = [];
      },
    });
    expect(within(extras()).getByText(EXTRA_COPY.whyFuture)).toBeTruthy();
    expect(within(extras()).queryAllByRole('button')).toHaveLength(0);
  });

  it('today off a program: says why, by name, and offers no Add', () => {
    const { plan } = mount('extras-today', {
      change: (plan) => void (plan.onProgram = ON_PROGRAM['not-this-day']),
    });
    expect(screen.queryByRole('button', { name: EXTRA_COPY.add })).toBeNull();
    expect(within(extras()).getByText(EXTRA_COPY.whyNoProgram(athleteNameOf(plan)))).toBeTruthy();
    // The why-line is not yesterday's, so Remove is not described by it.
    expect(describedTexts(removeOf(PUSH_UPS))).toEqual([]);
  });

  it('a locked day: what was logged, no why-line, no Remove', () => {
    mount('extras-today', {
      change: (plan) => {
        plan.day = addDays(plan.today, -3);
        plan.writable = false;
      },
    });
    expect(names()).toEqual([PUSH_UPS, CLIP]);
    expect(within(extras()).getByText(EXTRA_COPY.introPast)).toBeTruthy();
    expect(within(extras()).queryAllByRole('button')).toHaveLength(0);
    expect(within(extras()).queryAllByText(/^Extras (are|sit)/)).toHaveLength(0);
  });
});

describe('Add an extra', () => {
  it('sets and reps: one addExtra, then the new extra listed, focused and said', async () => {
    const { spies, plan } = mount('extras-after-remove');
    await pick(PUSH_UPS);
    expect(within(dialog()).getByText(EXTRA_COPY.doneLegend)).toBeTruthy();
    type(EXTRA_COPY.sets, '3');
    type(EXTRA_COPY.reps, '15');
    await submit();
    expect(spies.addExtra).toHaveBeenCalledTimes(1);
    const [input] = spies.addExtra.mock.calls[0]!;
    expect(input).toMatchObject({
      profilePublicId: plan.profilePublicId,
      day: plan.day,
      itemPublicId: pickerOptions.find((o) => o.name === PUSH_UPS)!.publicId,
      sets: 3,
      amount: 15,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(cardOf(PUSH_UPS)));
    expect(names()).toEqual([CLIP, PUSH_UPS]);
    expect(said()).toContain(EXTRA_COPY.added(PUSH_UPS, '3 × 15'));
  });

  it('a check item takes no field and logs a plain ✓', async () => {
    const { spies } = mount('extras-after-remove');
    await pick(CLIP);
    expect(within(dialog()).getByText(EXTRA_COPY.checkOnly)).toBeTruthy();
    expect(within(dialog()).queryAllByRole('textbox')).toHaveLength(0);
    await submit();
    const [input] = spies.addExtra.mock.calls[0]!;
    expect(input).not.toHaveProperty('sets');
    expect(input).not.toHaveProperty('amount');
    await waitFor(() => expect(names()).toEqual([CLIP, CLIP]));
  });

  it('both or neither: one filled alone marks the empty one, focuses it, and sends nothing', async () => {
    const { spies } = mount('extras-after-remove');
    await pick(PUSH_UPS);
    type(EXTRA_COPY.sets, '3');
    // Move focus away first, so the assertion below sees a move (lessons: #1002).
    act(() => fieldOf(EXTRA_COPY.sets).focus());
    await submit();
    expect(spies.addExtra).not.toHaveBeenCalled();
    const reps = fieldOf(EXTRA_COPY.reps);
    expect(reps.getAttribute('aria-invalid')).toBe('true');
    expect(describedTexts(reps)).toEqual([EXTRA_COPY.doneHint, EXTRA_COPY.err.both]);
    expect(document.activeElement).toBe(reps);
    expect(fieldOf(EXTRA_COPY.sets).getAttribute('aria-invalid')).toBeNull();
  });

  it('Enter in the only field with a bad number: the field is marked and its error is said', async () => {
    const { spies } = mount('extras-after-remove');
    await pick(CHEST_PASS);
    type(EXTRA_COPY.howMany, '0');
    const field = fieldOf(EXTRA_COPY.howMany);
    // Enter in a field submits its form; focus does not move, so nothing would read the new error.
    act(() => field.focus());
    await act(async () => void fireEvent.submit(field.closest('form')!));
    expect(spies.addExtra).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(describedTexts(field)).toEqual([EXTRA_COPY.oneHint, EXTRA_COPY.err.howMany(1000)]);
    const live = within(dialog())
      .getAllByRole('status')
      .map((s) => s.textContent)
      .join(' ');
    expect(live).toContain(EXTRA_COPY.err.howMany(1000));
  });

  it('a distance and its unit: one set when Sets is empty, sent and listed in that unit', async () => {
    const { spies } = mount('extras-after-remove');
    await pick(SPRINTS);
    type(EXTRA_COPY.distance, '2');
    type(EXTRA_COPY.unit, 'mi');
    await submit();
    expect(spies.addExtra.mock.calls[0]![0]).toMatchObject({ sets: 1, amount: 2, unit: 'mi' });
    await waitFor(() => expect(names()).toEqual([CLIP, SPRINTS]));
    expect(within(cardOf(SPRINTS)).getByText('2 mi')).toBeTruthy();
  });

  it('no unit is picked for the person: Unit is marked and focused, and a pick clears it', async () => {
    const { spies } = mount('extras-after-remove');
    await pick(SPRINTS);
    type(EXTRA_COPY.distance, '2');
    const unit = fieldOf(EXTRA_COPY.unit) as HTMLSelectElement;
    expect(unit.value).toBe('');
    await submit();
    expect(spies.addExtra).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(unit);
    expect(describedTexts(unit)).toEqual([EXTRA_COPY.distanceHint, EXTRA_COPY.err.unit]);
    expect(fieldOf(EXTRA_COPY.distance).getAttribute('aria-invalid')).toBeNull();
    // Submitted again with focus on it: said by the footer, since focus does not move.
    await act(async () => void fireEvent.submit(unit.closest('form')!));
    const footer = () =>
      within(dialog())
        .getAllByRole('status')
        .map((s) => s.textContent)
        .join();
    expect(footer()).toContain(EXTRA_COPY.err.unit);
    type(EXTRA_COPY.unit, 'm');
    expect(unit.getAttribute('aria-invalid')).toBeNull();
    expect(footer()).not.toContain(EXTRA_COPY.err.unit);
  });

  it('a changed unit is a new attempt; one that is not sent is the same attempt', async () => {
    const { spies, control } = mount('extras-after-remove');
    const failWith = async (distance: string, unit: string) => {
      type(EXTRA_COPY.distance, distance);
      type(EXTRA_COPY.unit, unit);
      control.failNext();
      await submit();
    };
    await pick(SPRINTS);
    await failWith('40', 'yd');
    await failWith('40', 'm');
    await failWith('', 'm');
    await failWith('', 'ft');
    const sent = spies.addExtra.mock.calls.map(([input]) => input);
    expect(sent.map((s) => s.unit)).toEqual(['yd', 'm', undefined, undefined]);
    const [yards, metres, plain, plainAgain] = sent.map((s) => s.clientId);
    expect(new Set([yards, metres, plain]).size).toBe(3);
    expect(plainAgain).toBe(plain);
  });

  it('a refusal shows in the sheet, which stays open; the retry resends the same attempt', async () => {
    const { spies, control } = mount('extras-after-remove');
    await pick(PUSH_UPS);
    type(EXTRA_COPY.sets, '2');
    type(EXTRA_COPY.reps, '10');
    control.failNext();
    await submit();
    expect(within(dialog()).getByText(SAVE_FAILED)).toBeTruthy();
    expect(spies.addExtra).toHaveBeenCalledTimes(1);
    await submit();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const [first, second] = spies.addExtra.mock.calls.map(([input]) => input.clientId);
    expect(second).toBe(first);
    await waitFor(() => expect(names()).toEqual([CLIP, PUSH_UPS]));
  });

  it('the same Add twice is two extras: an answered one never lends its id', async () => {
    const { spies } = mount('extras-after-remove');
    for (const _ of [1, 2]) {
      await pick(PUSH_UPS);
      await submit();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    await waitFor(() => expect(names()).toEqual([CLIP, PUSH_UPS, PUSH_UPS]));
    const [a, b] = spies.addExtra.mock.calls.map(([input]) => input.clientId);
    expect(a).not.toBe(b);
  });

  it('🔴 an Add whose answer was lost, then removed, is added when it is asked for again', async () => {
    let lose = true;
    const { spies } = mount('extras-after-remove', {
      wrap: (w) => ({
        addExtra: async (input) => {
          const result = await w.addExtra(input);
          if (!lose) return result;
          lose = false;
          throw new Error('offline');
        },
      }),
    });
    await pick(PUSH_UPS);
    await submit();
    await click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await click(removeOf(PUSH_UPS));
    expect(names()).toEqual([CLIP]);
    await pick(PUSH_UPS);
    await submit();
    await waitFor(() => expect(names()).toEqual([CLIP, PUSH_UPS]));
    const ids = spies.addExtra.mock.calls.map(([input]) => input.clientId);
    expect(ids).toHaveLength(3);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it('that second send goes out though the page was left before the first was answered', async () => {
    let answer: (result: ExtraResult) => void = () => {};
    const addExtra = vi.fn<NonNullable<DayActions['addExtra']>>(
      () => new Promise<ExtraResult>((resolve) => (answer = resolve)),
    );
    mount('extras-after-remove', { wrap: () => ({ addExtra }) });
    await pick(PUSH_UPS);
    await submit();
    cleanup();
    await act(async () =>
      answer({
        ok: true,
        entryPublicId: newId(),
        sets: null,
        amount: null,
        unit: null,
        hiddenAt: '2026-12-27 12:00:00+00',
      }),
    );
    expect(addExtra).toHaveBeenCalledTimes(2);
  });

  it('Add, Remove and Undo each leave the re-read to the action’s own answer', async () => {
    refresh.mockClear();
    mount('extras-after-remove');
    await pick(PUSH_UPS);
    await submit();
    await waitFor(() => expect(names()).toEqual([CLIP, PUSH_UPS]));
    await click(removeOf(PUSH_UPS));
    await click(within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(PUSH_UPS) }));
    expect(names()).toEqual([CLIP, PUSH_UPS]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('Cancel sends nothing and puts focus back on the opener', async () => {
    const { spies } = mount('extras-after-remove');
    await pick(PUSH_UPS);
    await click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener()));
    expect(spies.addExtra).not.toHaveBeenCalled();
  });

  it('"Change item" goes back to the picker, and the new pick is the one sent', async () => {
    const { spies } = mount('extras-after-remove');
    await pick(PUSH_UPS);
    await click(within(dialog()).getByRole('button', { name: EXTRA_COPY.changeItem }));
    await waitFor(() => within(dialog()).getByRole('searchbox'), { timeout: 2000 });
    const search = within(dialog()).getByRole('searchbox');
    act(() => void fireEvent.change(search, { target: { value: CLIP } }));
    const row = within(dialog())
      .getAllByRole('button')
      .find((b) => b.textContent?.startsWith(CLIP));
    await click(row!);
    await waitFor(() => within(dialog()).getByRole('heading', { level: 3, name: CLIP }), {
      timeout: 2000,
    });
    await submit();
    expect(spies.addExtra.mock.calls[0]![0].itemPublicId).toBe(
      pickerOptions.find((o) => o.name === CLIP)!.publicId,
    );
    await waitFor(() => expect(names()).toEqual([CLIP, CLIP]));
  });

  it('"Change item" forgets the unit, so it is never sent for another item', async () => {
    const { spies } = mount('extras-after-remove');
    await pick(SPRINTS);
    type(EXTRA_COPY.distance, '2');
    type(EXTRA_COPY.unit, 'mi');
    await click(within(dialog()).getByRole('button', { name: EXTRA_COPY.changeItem }));
    const search = await waitFor(() => within(dialog()).getByRole('searchbox'), { timeout: 2000 });
    act(() => void fireEvent.change(search, { target: { value: SPRINTS } }));
    const row = within(dialog())
      .getAllByRole('button')
      .find((b) => b.textContent?.startsWith(SPRINTS));
    await click(row!);
    await waitFor(() => within(dialog()).getByRole('heading', { level: 3, name: SPRINTS }), {
      timeout: 2000,
    });
    expect((fieldOf(EXTRA_COPY.unit) as HTMLSelectElement).value).toBe('');
    await submit();
    expect(spies.addExtra.mock.calls[0]![0].unit).toBeUndefined();
    await waitFor(() => expect(names()).toEqual([CLIP, SPRINTS]));
  });
});

describe('Add an extra: loading the items (BETA1-G1 2w8)', () => {
  it('the first tap says it is loading, holds focus, and opens the picker when they land', async () => {
    const gate = held();
    const load = vi.fn(() => gate.after(async () => PICKER));
    mount('extras-after-remove', { loadItems: load });
    const button = opener();
    await click(button);
    expect(button.textContent).toBe(EXTRA_COPY.loading);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(button);
    expect(said()).toContain(EXTRA_COPY.loading);
    await click(button);
    expect(load).toHaveBeenCalledTimes(1);
    await gate.resolve();
    await waitFor(() => expect(dialog()).toBeTruthy());
  });

  it('a person who has moved on is told, and the sheet does not open over them', async () => {
    const gate = held();
    const load = vi.fn(() => gate.after(async () => PICKER));
    mount('extras-after-remove', { loadItems: load });
    await click(opener());
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    fireEvent.pointerDown(elsewhere);
    act(() => elsewhere.focus());
    await gate.resolve();
    await waitFor(() => expect(document.body.textContent).toContain(EXTRA_COPY.ready));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(elsewhere);
    // The next tap opens at once, with nothing read again.
    await click(opener());
    expect(dialog()).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('a failed read says so under the button, and the next tap reads again', async () => {
    const load = vi.fn<NonNullable<DayScreenProps['loadItems']>>(async () => PICKER);
    load.mockRejectedValueOnce(new Error('offline'));
    mount('extras-after-remove', { loadItems: load });
    await click(opener());
    await waitFor(() => expect(describedTexts(opener())).toEqual([EXTRA_COPY.loadFailed]));
    expect(said()).toContain(EXTRA_COPY.loadFailed);
    await click(opener());
    await waitFor(() => expect(dialog()).toBeTruthy());
    // By text: the open sheet hides the page behind it from role queries.
    expect(screen.queryByText(EXTRA_COPY.loadFailed, { selector: 'p' })).toBeNull();
  });

  it('a read refused for good (the route’s 404) offers Reload', async () => {
    mount('extras-after-remove', { loadItems: async () => null });
    await click(opener());
    await waitFor(() => expect(within(extras()).getByText(EXTRA_COPY.loadGone)).toBeTruthy());
    expect(within(extras()).getByRole('button', { name: DAY_COPY.reload })).toBeTruthy();
  });

  it('gives up after ITEMS_WAIT_MS, and ends the read', async () => {
    vi.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      mount('extras-after-remove', {
        loadItems: (s) => {
          signal = s;
          return new Promise(() => {});
        },
      });
      await click(opener());
      await act(() => vi.advanceTimersByTimeAsync(ITEMS_WAIT_MS - 1));
      expect(signal!.aborted).toBe(false);
      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(signal!.aborted).toBe(true);
      expect(within(extras()).getByText(EXTRA_COPY.loadFailed)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('an item refused as gone: the list is read again at the next opening', async () => {
    const load = vi.fn(async () => PICKER);
    const gone: ExtraResult = { ok: false, reason: ROW_REFUSAL.not_found };
    mount('extras-after-remove', { loadItems: load, wrap: () => ({ addExtra: async () => gone }) });
    await pick(PUSH_UPS);
    await submit();
    await click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await click(opener());
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  });
});

describe('Add an extra: an answer after the sheet is closed, and midnight (BETA1-G1 2w8)', () => {
  /** Sends an Add that waits on `gate`, then closes the sheet with "Close". */
  async function sendAndClose() {
    await pick(PUSH_UPS);
    await submit();
    expect(within(dialog()).getByRole('button', { name: EXTRA_COPY.sending })).toBeTruthy();
    expect(
      within(dialog())
        .getByRole('button', { name: EXTRA_COPY.changeItem })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    // The corner ✕ has the same name, and does the same.
    await click(within(dialog()).getByText(EXTRA_COPY.closeSending, { selector: '[type=button]' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  }

  it('closing does not stop it: the button names the item, then the extra lands without taking focus', async () => {
    const gate = held();
    mount('extras-after-remove', {
      wrap: (w) => ({ addExtra: (input) => gate.after(() => w.addExtra(input)) }),
    });
    await sendAndClose();
    const waiting = screen.getByRole('button', { name: EXTRA_COPY.sendingItem(PUSH_UPS) });
    expect(waiting.getAttribute('aria-disabled')).toBe('true');
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    act(() => elsewhere.focus());
    await gate.resolve();
    await waitFor(() => expect(names()).toEqual([CLIP, PUSH_UPS]));
    expect(said()).toContain(EXTRA_COPY.added(PUSH_UPS, EXTRA_COPY.plain));
    expect(document.activeElement).toBe(elsewhere);
    expect(opener().getAttribute('aria-disabled')).toBeNull();
  });

  it('refused for want of room, the page names the item and the way on, with no Reload', async () => {
    const gate = held();
    mount('extras-today', {
      wrap: () => ({
        addExtra: () => gate.after(async () => ({ ok: false, reason: ROW_REFUSAL.limit_reached })),
      }),
    });
    await sendAndClose();
    await gate.resolve();
    await waitFor(() =>
      expect(within(extras()).getByText(EXTRA_COPY.notDoneFull.add(PUSH_UPS))).toBeTruthy(),
    );
    expect(within(extras()).queryByRole('button', { name: /reload/i })).toBeNull();
  });

  it('landing after a later Remove, it leaves that Undo and moves no focus from nowhere', async () => {
    const gate = held();
    mount('extras-today', {
      wrap: (w) => ({ addExtra: (input) => gate.after(() => w.addExtra(input)) }),
    });
    await sendAndClose();
    await click(removeOf(CLIP));
    const undo = within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(CLIP) });
    // As a tap leaves it on iOS.
    act(() => undo.blur());
    await gate.resolve();
    await waitFor(() => expect(names()).toEqual([PUSH_UPS, PUSH_UPS]));
    expect(within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(CLIP) })).toBe(undo);
    expect(document.activeElement).toBe(document.body);
  });

  it('one that fails after the close says so under the button', async () => {
    const gate = held();
    mount('extras-after-remove', {
      wrap: () => ({
        addExtra: () =>
          gate.after(async () => {
            throw new Error('offline');
          }),
      }),
    });
    await sendAndClose();
    await gate.resolve();
    await waitFor(() =>
      expect(describedTexts(opener())).toEqual([
        `${EXTRA_COPY.notDone.add(PUSH_UPS)} ${EXTRA_COPY.tryAgain.connection}`,
      ]),
    );
  });

  it('an athlete off a program is named by their name, never the item’s', async () => {
    const off: ExtraResult = { ok: false, reason: ROW_REFUSAL.not_scheduled };
    const { plan } = mount('extras-after-remove', { wrap: () => ({ addExtra: async () => off }) });
    await pick(PUSH_UPS);
    await submit();
    expect(within(dialog()).getByText(EXTRA_COPY.notOnProgram(athleteNameOf(plan)))).toBeTruthy();
  });

  it('midnight passed before the tap: no sheet, and yesterday’s line in Add’s place', async () => {
    const load = vi.fn(async () => PICKER);
    mount('extras-today', { loadItems: load });
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 86_400_000 });
    try {
      await click(opener());
      expect(load).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: EXTRA_COPY.add })).toBeNull();
      expect(within(extras()).getByText(EXTRA_COPY.whyYesterday)).toBeTruthy();
      // Yesterday stays open: what was added can still come off.
      expect(removeOf(PUSH_UPS)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('midnight passed while the items loaded: no sheet, and yesterday’s line', async () => {
    const gate = held();
    mount('extras-today', { loadItems: () => gate.after(async () => PICKER) });
    await click(opener());
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 86_400_000 });
    try {
      await gate.resolve();
      await waitFor(() => expect(within(extras()).getByText(EXTRA_COPY.whyYesterday)).toBeTruthy());
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('midnight passed while typing: the sheet closes and the line names what was not added', async () => {
    const closed: ExtraResult = { ok: false, reason: ROW_REFUSAL.closed_day };
    mount('extras-after-remove', { wrap: () => ({ addExtra: async () => closed }) });
    await pick(PUSH_UPS);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 86_400_000 });
    try {
      await submit();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() =>
        expect(within(extras()).getByText(EXTRA_COPY.addedLate(PUSH_UPS))).toBeTruthy(),
      );
      await waitFor(() =>
        expect(document.activeElement).toBe(
          within(extras()).getByRole('heading', { level: 3, name: EXTRA_COPY.heading }),
        ),
      );
      // Removed from yesterday, it can't be added again: each Remove says so.
      expect(describedTexts(removeOf(CLIP))).toEqual([EXTRA_COPY.addedLate(PUSH_UPS)]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe(`a day holds at most ${MAX_DAY_EXTRAS} extras`, () => {
  /** The plan listing `n` extras: the first is Push-ups, the rest copies with their own ids. */
  const listing =
    (n: number) =>
    (plan: DayPlan): void => {
      const [first] = plan.extras!;
      plan.extras = Array.from({ length: n }, (_, i) =>
        i === 0 ? first! : { ...first!, name: `Extra ${i + 1}`, entryPublicId: newId() },
      );
    };
  const FULL: ExtraResult = { ok: false, reason: ROW_REFUSAL.limit_reached };

  it('one below: no line, and Add opens', async () => {
    mount('extras-today', { change: listing(MAX_DAY_EXTRAS - 1) });
    expect(within(extras()).queryByText(EXTRA_COPY.full)).toBeNull();
    await pick(PUSH_UPS);
    // Closed here: a sheet left open returns its focus into the next test, which reads focus.
    await click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(document.activeElement).toBe(opener()));
  });

  it('full: the button stays, described by the line; a tap says it, reads the day again and opens nothing', async () => {
    const load = vi.fn(async () => PICKER);
    mount('extras-today', { change: listing(MAX_DAY_EXTRAS), loadItems: load });
    expect(describedTexts(opener())).toEqual([EXTRA_COPY.full]);
    refresh.mockClear();
    await click(opener());
    expect(said()).toContain(EXTRA_COPY.full);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(load).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener());
  });

  it('another phone fills the day while the items load: the sheet does not open', async () => {
    const gate = held();
    const { control } = mount('extras-today', {
      loadItems: () => gate.after(async () => PICKER),
    });
    await click(opener());
    control.reRead((plan) => {
      const next = structuredClone(plan);
      listing(MAX_DAY_EXTRAS)(next);
      return next;
    });
    await gate.resolve();
    await waitFor(() => expect(said()).toContain(EXTRA_COPY.full));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('refused in the open sheet: it says so, with no Reload, and stays open', async () => {
    mount('extras-today', { wrap: () => ({ addExtra: async () => FULL }) });
    await pick(PUSH_UPS);
    await submit();
    expect(within(dialog()).getByText(EXTRA_COPY.fullInSheet)).toBeTruthy();
    expect(within(dialog()).queryByRole('button', { name: /reload/i })).toBeNull();
  });

  it('an Undo refused for want of room keeps its button, and the next tap can bring it back', async () => {
    let full = true;
    const { spies } = mount('extras-today', {
      wrap: (w) => ({ restoreExtra: async (input) => (full ? FULL : w.restoreExtra(input)) }),
    });
    await click(removeOf(PUSH_UPS));
    const undo = () =>
      within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(PUSH_UPS) });
    await click(undo());
    expect(within(extras()).getByText(EXTRA_COPY.notDoneFull.restore(PUSH_UPS, true))).toBeTruthy();
    expect(within(extras()).queryByRole('button', { name: /reload/i })).toBeNull();
    full = false;
    await click(undo());
    expect(names()).toEqual([PUSH_UPS, CLIP]);
    expect(spies.restoreExtra).toHaveBeenCalledTimes(2);
  });

  it('where Add is not offered, a refused Undo names no way to add it again', async () => {
    mount('extras-today', {
      loadItems: null,
      wrap: () => ({ restoreExtra: async () => FULL }),
    });
    await click(removeOf(PUSH_UPS));
    await click(within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(PUSH_UPS) }));
    expect(
      within(extras()).getByText(EXTRA_COPY.notDoneFull.restore(PUSH_UPS, false)),
    ).toBeTruthy();
  });
});

describe('Remove and Undo', () => {
  it('Remove holds focus while it sends, then hands it to Undo; Undo restores and focuses it', async () => {
    const gate = held();
    const { spies } = mount('extras-today', {
      wrap: (w) => ({ removeExtra: (input) => gate.after(() => w.removeExtra(input)) }),
    });
    const remove = removeOf(PUSH_UPS);
    await click(remove);
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    expect(remove.textContent).toBe(EXTRA_COPY.removing);
    // The other card's Remove waits too: one extras write at a time.
    expect(removeOf(CLIP).getAttribute('aria-disabled')).toBe('true');
    expect(removeOf(CLIP).textContent).toBe(EXTRA_COPY.remove);
    expect(document.activeElement).toBe(remove);
    // A second tap while it sends is swallowed.
    await click(remove);
    await gate.resolve();
    expect(spies.removeExtra).toHaveBeenCalledTimes(1);
    expect(names()).toEqual([CLIP]);
    const undo = within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(PUSH_UPS) });
    expect(document.activeElement).toBe(undo);
    expect(describedTexts(undo)).toEqual([EXTRA_COPY.removed(PUSH_UPS)]);
    // Undo is the list's last item, after the cards.
    const items = within(extras()).getAllByRole('listitem');
    expect(items.at(-1)!.contains(undo)).toBe(true);

    await click(undo);
    expect(spies.restoreExtra).toHaveBeenCalledTimes(1);
    expect(spies.restoreExtra.mock.calls[0]![0].entryPublicId).toBe(
      spies.removeExtra.mock.calls[0]![0].entryPublicId,
    );
    expect(names()).toEqual([PUSH_UPS, CLIP]);
    expect(document.activeElement).toBe(cardOf(PUSH_UPS));
    expect(within(extras()).queryByRole('button', { name: /^Undo/ })).toBeNull();
    await waitFor(() => expect(said()).toContain(EXTRA_COPY.restored(PUSH_UPS)));
  });

  it('a refused Remove says so under its card, keeps focus and offers it again', async () => {
    const { spies, control } = mount('extras-today');
    const line = `${EXTRA_COPY.notDone.remove(PUSH_UPS)} ${EXTRA_COPY.tryAgain.wait}`;
    control.failNext();
    const remove = removeOf(PUSH_UPS);
    await click(remove);
    expect(within(cardOf(PUSH_UPS)).getByText(line)).toBeTruthy();
    expect(describedTexts(remove)).toEqual([line]);
    expect(document.activeElement).toBe(remove);
    expect(said()).toContain(line);
    await click(remove);
    expect(spies.removeExtra).toHaveBeenCalledTimes(2);
    expect(names()).toEqual([CLIP]);
  });

  it('a Remove whose answer never comes names the connection, and brings the last Undo back', async () => {
    const drop = { next: false };
    const gate = held();
    mount('extras-today', {
      wrap: (w) => ({
        removeExtra: (input) =>
          drop.next
            ? gate.after(async () => {
                throw new Error('offline');
              })
            : w.removeExtra(input),
      }),
    });
    await click(removeOf(PUSH_UPS));
    const undo = () =>
      within(extras()).queryByRole('button', { name: EXTRA_COPY.undoLabel(PUSH_UPS) });
    expect(undo()).toBeTruthy();
    drop.next = true;
    await click(removeOf(CLIP));
    // Off the screen while the second Remove saves, so a tap meant for its Undo cannot spend this one.
    expect(undo()).toBeNull();
    await gate.resolve();
    expect(undo()).toBeTruthy();
    expect(
      within(cardOf(CLIP)).getByText(
        `${EXTRA_COPY.notDone.remove(CLIP)} ${EXTRA_COPY.tryAgain.connection}`,
      ),
    ).toBeTruthy();
  });

  it('Undo lasts until the next extras write: another Remove replaces it, an Add withdraws it', async () => {
    mount('extras-today');
    await click(removeOf(PUSH_UPS));
    await click(removeOf(CLIP));
    const undos = within(extras()).getAllByRole('button', { name: /^Undo/ });
    expect(undos.map((b) => b.getAttribute('aria-label'))).toEqual([EXTRA_COPY.undoLabel(CLIP)]);
    await pick(PUSH_UPS);
    await submit();
    // The write's re-read lists the new extra at once; Undo goes in `added`, from the sheet's
    // `onReturned`, which Radix's focus scope runs in a `setTimeout(0)` after the close. Focus on
    // the new card is set in that same callback, so waiting for it waits for the withdrawal; the
    // list alone can win the race under load.
    await waitFor(() => expect(document.activeElement).toBe(cardOf(PUSH_UPS)));
    expect(names()).toEqual([PUSH_UPS]);
    expect(within(extras()).queryByRole('button', { name: /^Undo/ })).toBeNull();
  });

  it('an Undo that did not get through keeps its button, and the next tap resends it', async () => {
    const { control, spies } = mount('extras-today');
    await click(removeOf(PUSH_UPS));
    const undo = () =>
      within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(PUSH_UPS) });
    control.failNext();
    await click(undo());
    await click(undo());
    expect(names()).toEqual([PUSH_UPS, CLIP]);
    const ids = spies.restoreExtra.mock.calls.map(([input]) => input.clientId);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it('an Undo refused for good leaves its line, drops the button and focuses the heading', async () => {
    const refused: ExtraResult = { ok: false, reason: ROW_REFUSAL.not_found };
    mount('extras-today', { wrap: () => ({ restoreExtra: async () => refused }) });
    await click(removeOf(PUSH_UPS));
    await click(within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(PUSH_UPS) }));
    expect(within(extras()).queryByRole('button', { name: /^Undo/ })).toBeNull();
    expect(within(extras()).getByText(EXTRA_COPY.removed(PUSH_UPS))).toBeTruthy();
    expect(document.activeElement).toBe(
      within(extras()).getByRole('heading', { level: 3, name: EXTRA_COPY.heading }),
    );
  });

  it('an Undo the closed day refuses: the day closes, and no Remove or Undo is left', async () => {
    const closed: ExtraResult = { ok: false, reason: ROW_REFUSAL.closed_day };
    mount('extras-today', { wrap: () => ({ restoreExtra: async () => closed }) });
    await click(removeOf(PUSH_UPS));
    await click(within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(PUSH_UPS) }));
    expect(within(extras()).queryAllByRole('button', { name: /^Remove/ })).toHaveLength(0);
    expect(within(extras()).queryByRole('button', { name: /^Undo/ })).toBeNull();
    expect(within(extras()).getByText(EXTRA_COPY.removed(PUSH_UPS))).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('group', { name: DAY_COPY.closed }));
  });

  it('a day that closes by another way takes Undo with it, and leaves the line', async () => {
    const { control } = mount('extras-today');
    await click(removeOf(PUSH_UPS));
    expect(
      within(extras()).getByRole('button', { name: EXTRA_COPY.undoLabel(PUSH_UPS) }),
    ).toBeTruthy();
    control.reRead((plan) => ({ ...plan, writable: false }));
    expect(within(extras()).queryByRole('button', { name: /^Undo/ })).toBeNull();
    expect(within(extras()).queryAllByRole('button', { name: /^Remove/ })).toHaveLength(0);
    expect(within(extras()).getByText(EXTRA_COPY.removed(PUSH_UPS))).toBeTruthy();
  });
});
