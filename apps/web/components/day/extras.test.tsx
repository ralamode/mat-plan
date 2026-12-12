// @vitest-environment jsdom
import {
  addDays,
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
import { DayScreen } from './day-screen';
import { describedTexts, held } from './day-test-utils';

/**
 * **Extras on the day page** (Beta 1 L11; chunk 3a L1-4): each control on both sides of its gate,
 * Add (sets and reps, a plain ✓, both-or-neither, a refusal in place), Remove and Undo, and where
 * focus goes after each (the plan's focus table).
 */

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

// A sheet returns focus a task after it closes (Radix's FocusScope): let it land before the next
// test mounts, or its fallback focuses that test's `main`.
afterEach(async () => {
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  cleanup();
});

type Name = 'extras-today' | 'extras-after-remove';
const fixture = (name: Name) => structuredClone(PENDING_DAY_PLAN_FIXTURES[name]) as DayPlan;
const PICKER = { options: pickerOptions };
const PUSH_UPS = 'Push-ups';
const CLIP = 'Watch one technique clip';
/** A `count` item: one field, "How many". */
const CHEST_PASS = 'Medicine ball chest pass';

type ExtraWrites = Required<Pick<DayActions, 'addExtra' | 'removeExtra' | 'restoreExtra'>>;

/**
 * The screen as the preview mounts it: the fake's change comes back as the plan. `wrap` replaces an
 * extras write; `bare` hands in main's shape (the row writes only) and no picker.
 */
function mount(
  name: Name,
  options: {
    change?: (plan: DayPlan) => void;
    wrap?: (writes: ExtraWrites) => Partial<ExtraWrites>;
    bare?: boolean;
    picker?: boolean;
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
    const picker = options.bare || options.picker === false ? undefined : PICKER;
    return (
      <main>
        <DayScreen plan={plan} actions={actions} picker={picker} />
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
  // The sheets load apart from the page (`extras-section.tsx`'s `lazy`): wait for the picker.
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

  it('with main’s actions and no picker: the extras listed, nothing to add or remove', () => {
    mount('extras-today', { bare: true });
    expect(names()).toEqual([PUSH_UPS, CLIP]);
    expect(within(extras()).queryAllByRole('button')).toHaveLength(0);
    expect(within(extras()).getByText(EXTRA_COPY.introPast)).toBeTruthy();
    expect(within(extras()).queryByText(EXTRA_COPY.whyYesterday)).toBeNull();
  });

  it('renders nothing on a day with no extras and nothing wired (the live page today)', () => {
    mount('extras-today', { bare: true, change: (plan) => void delete plan.extras });
    expect(queryExtras()).toBeNull();
  });

  it('offers Add only with the picker’s data handed in, and then says no why-line either', () => {
    mount('extras-today', { picker: false });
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
    expect(describedTexts(field)).toEqual([EXTRA_COPY.oneHint, EXTRA_COPY.err.howMany]);
    const live = within(dialog())
      .getAllByRole('status')
      .map((s) => s.textContent)
      .join(' ');
    expect(live).toContain(EXTRA_COPY.err.howMany);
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
  });

  it('a refused Remove says so under its card, keeps focus and offers it again', async () => {
    const { spies, control } = mount('extras-today');
    control.failNext();
    const remove = removeOf(PUSH_UPS);
    await click(remove);
    expect(within(cardOf(PUSH_UPS)).getByText(SAVE_FAILED)).toBeTruthy();
    expect(describedTexts(remove)).toEqual([SAVE_FAILED]);
    expect(document.activeElement).toBe(remove);
    expect(said()).toContain(SAVE_FAILED);
    await click(remove);
    expect(spies.removeExtra).toHaveBeenCalledTimes(2);
    expect(names()).toEqual([CLIP]);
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
