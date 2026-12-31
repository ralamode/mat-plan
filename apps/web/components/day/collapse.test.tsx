// @vitest-environment jsdom
import { ROW_REFUSAL, type DayPlan } from '@mat-plan/shared';
import {
  archivedAthleteToday,
  closedDayLoggedOnly,
  futurePreview,
  heavyASupersets,
  todayTwoPrograms,
  yesterdayHalfDone,
} from '@mat-plan/shared/program/fixtures';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';

import { DAY_COPY } from './day-copy';
import { DayScreen } from './day-screen';
import {
  card,
  held,
  lb,
  makeMount,
  notSavedLine,
  press,
  status,
  tick,
  workout,
} from './day-test-utils';

/**
 * FAM-1 12c-iii: a workout finished when the person arrives folds to one line (D38; plan
 * `fam-1-12c-iii-collapse.md` §1–§4).
 */

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockReset();
  vi.restoreAllMocks();
});

const { mount, mountHeld, show } = makeMount(createFakeDayActions);

const finished = (plan: DayPlan) =>
  plan.workouts.filter((w) => w.progress.total > 0 && w.progress.done >= w.progress.total);
const many = (plan: DayPlan) => plan.programs.length > 1;
const programOf = (plan: DayPlan, id: string | null) =>
  plan.programs.find((p) => p.programPublicId === id)?.name ?? null;
/** The line's accessible name: name, then the label (else the program, on a two-program day), then the count. */
function lineName(plan: DayPlan, w: DayPlan['workouts'][number]): string {
  const detail = w.label ?? (many(plan) ? programOf(plan, w.programPublicId) : null);
  return [w.name, detail, DAY_COPY.progress(w.progress.done, w.progress.total)]
    .filter(Boolean)
    .join(', ');
}
/**
 * Focus is on the workout's name: the element the region is labelled by (`id={headingId}`), holding
 * the bare name, not the heading or its top line (td-day-section-bands, A3).
 */
function expectFocusOnName(name: string) {
  const active = document.activeElement!;
  expect(active.id).not.toBe('');
  expect(active.id).toBe(workout(name).getAttribute('aria-labelledby'));
  expect(active.textContent).toBe(name);
}
const line = (name: string) => within(workout(name)).queryByRole('button', { expanded: false });
const collapseButton = (name: string) =>
  within(workout(name)).queryByRole('button', { name: DAY_COPY.collapseLabel(name) });

/** `yesterdayHalfDone` with one of a finished workout's rows not logged: finished by one ✓. */
function oneShort(): { plan: DayPlan; name: string } {
  const plan: DayPlan = structuredClone(yesterdayHalfDone);
  const w = finished(plan).find((x) => x.items.some((i) => i.rows.length === 1))!;
  const item = w.items.find((i) => i.rows.length === 1)!;
  item.rows[0]!.logged = null;
  w.progress = { ...w.progress, done: w.progress.done - 1 };
  return { plan, name: w.name };
}

describe('arrival', () => {
  it('a finished workout arrives as one line, named "name, label, done of total"; an unfinished one is open', () => {
    show(yesterdayHalfDone);
    const done = finished(yesterdayHalfDone);
    expect(done.length).toBeGreaterThan(0);
    for (const w of done) {
      const l = line(w.name)!;
      expect(l.getAttribute('aria-expanded')).toBe('false');
      expect(
        within(workout(w.name)).getByRole('button', { name: lineName(yesterdayHalfDone, w) }),
      ).toBe(l);
      // The line sits inside the workout's own heading, and the region keeps its bare name.
      expect(l.closest('h3')).not.toBeNull();
      expect(workout(w.name)).toBeTruthy();
      // The folded heading is the line alone: the open heading's top line and its name
      // ("label, program, name") never reach it (td-day-section-bands, A2). Its children, not its
      // computed name: jsdom's accname reads the button's text, not its label, from a heading.
      const heading = l.closest('h3')!;
      expect(heading.getAttribute('aria-label')).toBeNull();
      // Nodes, not elements: a stray text node beside the line would fail too.
      expect(heading.childNodes).toHaveLength(1);
      expect(heading.firstChild).toBe(l);
      // The body is hidden, never unmounted: nothing in it is reachable by role.
      expect(within(workout(w.name)).queryAllByRole('listitem')).toHaveLength(0);
      expect(document.getElementById(l.getAttribute('aria-controls')!)?.hidden).toBe(true);
    }
    for (const w of yesterdayHalfDone.workouts.filter((x) => !done.includes(x))) {
      expect(line(w.name)).toBeNull();
    }
  });

  it('with no label and one program the line is "name, count"; with two programs it names the program', () => {
    const plan: DayPlan = structuredClone(yesterdayHalfDone);
    const w = finished(plan)[0]!;
    w.label = null;
    show(plan);
    expect(within(workout(w.name)).getByRole('button', { name: lineName(plan, w) })).toBeTruthy();
    // Folded, the heading is the line alone: the program is said once, by the line.
    const heading = line(w.name)!.closest('h3')!;
    expect(heading.getAttribute('aria-label')).toBeNull();
    expect(heading.childNodes).toHaveLength(1);
    expect(heading.firstChild).toBe(line(w.name));
    cleanup();
    const onePlan: DayPlan = { ...plan, programs: plan.programs.slice(0, 1) };
    show(onePlan);
    expect(
      within(workout(w.name)).getByRole('button', {
        name: `${w.name}, ${DAY_COPY.progress(w.progress.done, w.progress.total)}`,
      }),
    ).toBeTruthy();
  });

  /** The plan with its first countable workout finished, so only read-only can keep it open. */
  const withFinished = (plan: DayPlan): DayPlan => {
    const next: DayPlan = structuredClone(plan);
    const w = next.workouts.find((x) => x.items.length > 0)!;
    const n = Math.max(1, w.progress.total);
    w.progress = { done: n, total: n };
    return next;
  };
  it.each([
    ['a closed day', closedDayLoggedOnly],
    ['an archived athlete', withFinished(archivedAthleteToday)],
    ['a future day', withFinished(futurePreview)],
  ])('%s shows no line and no Collapse, even with a finished workout', (_case, plan) => {
    show(plan);
    expect(
      screen.queryAllByRole('button', { expanded: false }).filter((b) => b.closest('h3')),
    ).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /^Collapse / })).toBeNull();
  });
});

describe('during a visit', () => {
  it('the last ✓ leaves the workout open, now with Collapse; the next arrival folds it', async () => {
    const { plan, name } = oneShort();
    const control = mount(plan);
    expect(line(name)).toBeNull();
    const open = within(workout(name)).getAllByRole('button', { pressed: false })[0]!;
    await press(open);
    expect(line(name)).toBeNull();
    expect(collapseButton(name)).not.toBeNull();
    // Coming back: a new mount of what the page now holds.
    const now = control.plan;
    cleanup();
    show(now);
    expect(line(name)).not.toBeNull();
  });

  it('a tap opens it with focus on Collapse; Collapse folds it with focus on the line; nothing is announced', () => {
    const name = finished(yesterdayHalfDone)[0]!.name;
    show(yesterdayHalfDone);
    const before = screen.getByRole('status').textContent;
    act(() => {
      fireEvent.click(line(name)!);
    });
    const collapse = collapseButton(name)!;
    expect(document.activeElement).toBe(collapse);
    expect(collapse.getAttribute('aria-expanded')).toBe('true');
    expect(within(workout(name)).queryAllByRole('listitem').length).toBeGreaterThan(0);
    act(() => {
      fireEvent.click(collapse);
    });
    expect(document.activeElement).toBe(line(name));
    expect(screen.getByRole('status').textContent).toBe(before);
  });

  it('a mount moves no focus', () => {
    show(yesterdayHalfDone);
    expect(document.activeElement).toBe(document.body);
  });
});

describe('busy: Collapse is never offered over work not saved', () => {
  const name = () =>
    finished(yesterdayHalfDone).find((w) => w.items.some((i) => i.rows.length > 1)) ??
    finished(yesterdayHalfDone)[0]!;

  it('not while a write is in flight', async () => {
    const gate = held();
    const w = finished(yesterdayHalfDone)[0]!;
    mount(yesterdayHalfDone, {
      wrap: (a) => ({ untickRow: (input) => gate.after(() => a.untickRow(input)) }),
    });
    act(() => {
      fireEvent.click(line(w.name)!);
    });
    expect(collapseButton(w.name)).not.toBeNull();
    const tick = within(workout(w.name)).getAllByRole('button', { pressed: true })[0]!;
    await act(async () => {
      fireEvent.click(tick);
    });
    expect(collapseButton(w.name)).toBeNull();
    await gate.resolve();
  });

  it('not while a Change is typed and not saved', () => {
    const w = finished(yesterdayHalfDone).find((x) =>
      x.items.some((i) => i.rows.some((r) => r.logged && r.logged.values.quantities.length > 0)),
    )!;
    mount(yesterdayHalfDone, { change: true });
    act(() => {
      fireEvent.click(line(w.name)!);
    });
    expect(collapseButton(w.name)).not.toBeNull();
    const field = within(workout(w.name)).getAllByRole('textbox')[0]!;
    act(() => {
      field.focus();
      fireEvent.change(field, { target: { value: '99' } });
    });
    expect(collapseButton(w.name)).toBeNull();
  });

  it('not while an added set is not ticked', () => {
    const w = name();
    const setItem = w.items.find((i) => i.rows.length > 1);
    // The fixture's finished workouts hold a set item (Neck bridge, three sets).
    expect(setItem).toBeTruthy();
    if (!setItem) return;
    mount(yesterdayHalfDone);
    act(() => {
      fireEvent.click(line(w.name)!);
    });
    act(() => {
      fireEvent.click(
        within(card(w.name, setItem.name)).getByRole('button', {
          name: DAY_COPY.addSetTo(setItem.name),
        }),
      );
    });
    expect(collapseButton(w.name)).toBeNull();
  });

  it('is back once an added set is ticked and un-ticked, but not while a number is typed over it', async () => {
    const w = name();
    const setItem = w.items.find((i) => i.rows.length > 1)!;
    mount(yesterdayHalfDone);
    act(() => {
      fireEvent.click(line(w.name)!);
    });
    const el = () => within(card(w.name, setItem.name));
    await press(el().getByRole('button', { name: DAY_COPY.addSetTo(setItem.name) }));
    const set = DAY_COPY.setLabel(setItem.name, setItem.rows.length + 1);
    const tick = () => el().getByRole('button', { name: DAY_COPY.logLabel(set) });
    const field = () =>
      el().getByRole<HTMLInputElement>('textbox', { name: (n) => n.startsWith(set) });
    await press(tick());
    await press(tick());
    expect(tick().getAttribute('aria-pressed')).toBe('false');
    expect(collapseButton(w.name)).not.toBeNull();

    const left = field().value;
    expect(left).not.toBe('');
    fireEvent.change(field(), { target: { value: '99' } });
    expect(collapseButton(w.name)).toBeNull();
    // Put back, or every field cleared (this item has one): nothing typed would be hidden.
    fireEvent.change(field(), { target: { value: left } });
    expect(collapseButton(w.name)).not.toBeNull();
    fireEvent.change(field(), { target: { value: '99' } });
    fireEvent.change(field(), { target: { value: '' } });
    expect(collapseButton(w.name)).not.toBeNull();
  });
});

describe('focus when a control goes by itself', () => {
  function unfinish(plan: DayPlan, name: string): DayPlan {
    const next: DayPlan = structuredClone(plan);
    const w = next.workouts.find((x) => x.name === name)!;
    const row = w.items.flatMap((i) => i.rows).find((r) => r.logged)!;
    row.logged = null;
    w.progress = { ...w.progress, done: w.progress.done - 1 };
    return next;
  }

  it('the line goes while focused (another phone’s un-tick): the workout opens, focus on its name', async () => {
    const name = finished(yesterdayHalfDone)[0]!.name;
    const control = mount(yesterdayHalfDone);
    act(() => line(name)!.focus());
    await act(async () => control.setPlan(unfinish(control.plan, name)));
    expect(line(name)).toBeNull();
    expectFocusOnName(name);
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');
  });

  it('Collapse goes while focused: focus on the name', async () => {
    const name = finished(yesterdayHalfDone)[0]!.name;
    const control = mount(yesterdayHalfDone);
    act(() => {
      fireEvent.click(line(name)!);
    });
    expect(document.activeElement).toBe(collapseButton(name));
    await act(async () => control.setPlan(unfinish(control.plan, name)));
    expect(collapseButton(name)).toBeNull();
    expectFocusOnName(name);
  });

  it('when focus is elsewhere, a control that goes leaves it there', async () => {
    const name = finished(yesterdayHalfDone)[0]!.name;
    const control = mount(yesterdayHalfDone);
    const elsewhere = line(finished(yesterdayHalfDone)[1]!.name)!;
    act(() => elsewhere.focus());
    await act(async () => control.setPlan(unfinish(control.plan, name)));
    expect(line(name)).toBeNull();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('a closed_day opens every line', async () => {
    const { plan, name } = oneShort();
    mount(plan, {
      wrap: () => ({ logRow: async () => ({ ok: false, reason: 'closed_day' as const }) }),
    });
    const other = finished(plan).find((w) => w.name !== name)!;
    expect(line(other.name)).not.toBeNull();
    await press(within(workout(name)).getAllByRole('button', { pressed: false })[0]!);
    expect(line(other.name)).toBeNull();
    // The notice takes focus, as before 12c-iii.
    expect(document.activeElement?.textContent).toContain(DAY_COPY.closed);
  });
});

describe('focus when an item’s card goes by itself', () => {
  const HABITS = 'Morning habits';
  const itemOf = (plan: DayPlan, workoutName: string, itemName: string) =>
    plan.workouts.find((w) => w.name === workoutName)!.items.find((i) => i.name === itemName)!;
  /** The next read after the program drops an item: its logged rows only, or nothing at all. */
  function withoutPrescription(plan: DayPlan, workoutName: string, itemName: string): DayPlan {
    const next: DayPlan = structuredClone(plan);
    const gone = itemOf(next, workoutName, itemName);
    gone.prescriptionPublicId = null;
    gone.superset = null;
    gone.rows = gone.rows.filter((r) => r.logged);
    if (gone.rows.length === 0) {
      const w = next.workouts.find((x) => x.name === workoutName)!;
      w.items = w.items.filter((i) => i !== gone);
    }
    return next;
  }
  const setTick = (workoutName: string, itemName: string, set: number) =>
    within(card(workoutName, itemName)).getByRole('button', {
      name: DAY_COPY.logLabel(DAY_COPY.setLabel(itemName, set)),
    });

  it('its prescription removed while an added set is open: focus on the workout’s name, with no scroll', async () => {
    const control = mount(todayTwoPrograms);
    await press(setTick(HABITS, 'Push-ups', 1));
    const before = card(HABITS, 'Push-ups');
    await press(within(before).getByRole('button', { name: DAY_COPY.addSetTo('Push-ups') }));
    // On the added set's own field.
    expect(before.contains(document.activeElement)).toBe(true);
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await act(async () => control.setPlan(withoutPrescription(control.plan, HABITS, 'Push-ups')));
    expect(card(HABITS, 'Push-ups')).not.toBe(before);
    expectFocusOnName(HABITS);
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  });

  it.each(['Push-ups', 'Vest weight'])(
    'nothing of %s logged, so its card goes altogether: focus on the name',
    async (name) => {
      const control = mount(todayTwoPrograms);
      act(() => within(card(HABITS, name)).getAllByRole('textbox')[0]!.focus());
      await act(async () => control.setPlan(withoutPrescription(control.plan, HABITS, name)));
      expect(within(workout(HABITS)).queryByRole('heading', { name, level: 4 })).toBeNull();
      expectFocusOnName(HABITS);
    },
  );

  it('an item removed above another card leaves that card alone: its typed number and its focus', async () => {
    const control = mount(todayTwoPrograms);
    const vest = card(HABITS, 'Vest weight');
    const field = within(vest).getByRole<HTMLInputElement>('textbox');
    act(() => field.focus());
    fireEvent.change(field, { target: { value: '12' } });
    await act(async () => control.setPlan(withoutPrescription(control.plan, HABITS, 'Push-ups')));
    expect(card(HABITS, 'Vest weight')).toBe(vest);
    expect(within(vest).getByRole<HTMLInputElement>('textbox').value).toBe('12');
    expect(document.activeElement).toBe(field);
  });

  it('focus nowhere stays nowhere', async () => {
    const control = mount(todayTwoPrograms);
    expect(document.activeElement).toBe(document.body);
    await act(async () => control.setPlan(withoutPrescription(control.plan, HABITS, 'Push-ups')));
    expect(document.activeElement).toBe(document.body);
  });

  it.each([0, 1])(
    'item %i of a superset pair removed: the other leaves the superset, and keeps its typed number and focus',
    async (gone) => {
      const w = heavyASupersets.workouts.find((x) => x.items.some((i) => i.superset))!;
      const pair = w.items.filter((i) => i.superset?.group === 'a');
      expect(pair).toHaveLength(2);
      const stays = pair[1 - gone]!.name;
      const control = mount(heavyASupersets);
      const field = within(card(w.name, stays)).getAllByRole<HTMLInputElement>('textbox')[0]!;
      act(() => field.focus());
      fireEvent.change(field, { target: { value: '12' } });
      const list = field.closest('ul')!;
      expect(list.getAttribute('aria-label')).toBe(DAY_COPY.superset('A'));
      const rest = DAY_COPY.rest(w.restAfter.a!);
      expect(within(workout(w.name)).getByText(rest)).toBeTruthy();
      const next = withoutPrescription(control.plan, w.name, pair[gone]!.name);
      // A saved workout never keeps a group of one: the item that stays is no longer in a superset.
      itemOf(next, w.name, stays).superset = null;
      delete next.workouts.find((x) => x.name === w.name)!.restAfter.a;
      await act(async () => control.setPlan(next));
      expect(document.activeElement).toBe(field);
      expect(field.value).toBe('12');
      // Nothing is left to say it is in a superset: no name, title, inset, rest or "A1".
      expect(field.closest('ul')).toBe(list);
      expect(list.hasAttribute('aria-label')).toBe(false);
      expect([...list.parentElement!.children]).toEqual([list]);
      expect(list.parentElement!.className).toBe('');
      expect(within(workout(w.name)).queryByText(rest)).toBeNull();
      expect(within(list).getByRole('heading', { level: 4 }).textContent).toBe(stays);
    },
  );

  it('the first of three in a superset removed: the others keep their typed numbers and focus', async () => {
    const plan: DayPlan = structuredClone(heavyASupersets);
    const w = plan.workouts.find((x) => x.items.some((i) => i.superset))!;
    const [first, second] = w.items.filter((i) => i.superset?.group === 'a');
    // The next item, made the group's third.
    const third = w.items[w.items.indexOf(second!) + 1]!;
    third.superset = structuredClone(second!.superset);
    const control = mount(plan);
    const before = card(w.name, second!.name);
    const field = within(before).getAllByRole<HTMLInputElement>('textbox')[0]!;
    act(() => field.focus());
    fireEvent.change(field, { target: { value: '12' } });
    await act(async () => control.setPlan(withoutPrescription(control.plan, w.name, first!.name)));
    expect(card(w.name, second!.name)).toBe(before);
    expect(field.value).toBe('12');
    expect(document.activeElement).toBe(field);
  });

  it('the first of three in a superset moved above another card: the others keep theirs', async () => {
    const plan: DayPlan = structuredClone(heavyASupersets);
    const w = plan.workouts.find((x) => x.items.some((i) => i.superset))!;
    const trio = w.items.slice(0, 3);
    const [first, second] = trio;
    const alone = structuredClone(w.items.at(-1)!);
    for (const [i, one] of trio.entries()) one.superset = { group: 'a', order: i + 1 };
    alone.superset = null;
    w.items = [alone, ...trio];
    const control = mount(plan);
    const field = within(card(w.name, second!.name)).getAllByRole<HTMLInputElement>('textbox')[0]!;
    act(() => field.focus());
    fireEvent.change(field, { target: { value: '12' } });
    const next: DayPlan = structuredClone(control.plan);
    const after = next.workouts.find((x) => x.name === w.name)!;
    const [z, a, ...rest] = after.items;
    a!.superset = null;
    after.items = [a!, z!, ...rest];
    await act(async () => control.setPlan(next));
    expect(within(card(w.name, first!.name)).getByRole('heading', { level: 4 }).textContent).toBe(
      first!.name,
    );
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('12');
  });

  it('a kept card that goes because the day closed: focus ends on the notice, not the name', async () => {
    // Its prescription gone and its one row logged: un-ticked, the data drops it and the visit keeps it.
    const plan: DayPlan = structuredClone(todayTwoPrograms);
    const vest = itemOf(plan, HABITS, 'Vest weight');
    vest.prescriptionPublicId = null;
    vest.target = { reps: null, quantities: [] };
    vest.rows[0]!.previous = null;
    vest.rows[0]!.logged = {
      entryPublicId: '00000000-0000-7000-8000-0000000000aa',
      values: { quantities: [lb(10)] },
      prescribedText: '10 lb',
    };
    mount(plan, {
      wrap: () => ({ retickRow: async () => ({ ok: false, reason: 'closed_day' as const }) }),
    });
    await press(tick(card(HABITS, 'Vest weight')));
    const kept = tick(card(HABITS, 'Vest weight'));
    act(() => kept.focus());
    await press(kept);
    expect(kept.isConnected).toBe(false);
    expect(document.activeElement?.textContent).toContain(DAY_COPY.closed);
  });
});

describe('focus when the program cuts the set someone is on', () => {
  const HABITS = 'Morning habits';
  const ITEM = 'Push-ups';
  /** The next read after the program cuts the item to its first `sets` sets. */
  function cutTo(plan: DayPlan, sets: number): DayPlan {
    const next: DayPlan = structuredClone(plan);
    const item = next.workouts.find((w) => w.name === HABITS)!.items.find((i) => i.name === ITEM)!;
    expect(item.rows.length).toBeGreaterThan(sets);
    item.rows = item.rows.slice(0, sets);
    return next;
  }
  const count = todayTwoPrograms.workouts
    .find((w) => w.name === HABITS)!
    .items.find((i) => i.name === ITEM)!.rows.length;
  const setTick = (set: number) =>
    within(card(HABITS, ITEM)).getByRole('button', {
      name: DAY_COPY.logLabel(DAY_COPY.setLabel(ITEM, set)),
    });
  const lastField = () => within(card(HABITS, ITEM)).getAllByRole('textbox').at(-1)!;
  const heading = () => within(card(HABITS, ITEM)).getByRole('heading', { name: ITEM, level: 4 });

  it.each([
    ['its field', lastField],
    ['its ✓', () => setTick(count)],
  ])('on %s: focus goes to the exercise’s name with no scroll, and it is said', async (_, on) => {
    const control = mount(todayTwoPrograms);
    const before = card(HABITS, ITEM);
    act(() => on().focus());
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await act(async () => control.setPlan(cutTo(control.plan, count - 1)));
    expect(card(HABITS, ITEM)).toBe(before);
    expect(document.activeElement).toBe(heading());
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    expect(status()).toBe(DAY_COPY.setCut(ITEM, count));
  });

  it('several sets cut at once: one move and one sentence, for the set they were on', async () => {
    const control = mount(todayTwoPrograms);
    act(() => setTick(count - 1).focus());
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await act(async () => control.setPlan(cutTo(control.plan, count - 2)));
    expect(document.activeElement).toBe(heading());
    expect(focus).toHaveBeenCalledTimes(1);
    expect(status()).toBe(DAY_COPY.setCut(ITEM, count - 1));
  });

  it('on the Reload of a failed ✓, on the set’s second line: focus still goes to the name', async () => {
    const control = mount(todayTwoPrograms, {
      wrap: () => ({ logRow: async () => ({ ok: false, reason: 'program_changed' as const }) }),
    });
    await press(setTick(count));
    const reload = within(card(HABITS, ITEM)).getByRole('button', { name: DAY_COPY.reload });
    act(() => reload.focus());
    await act(async () => control.setPlan(cutTo(control.plan, count - 1)));
    expect(reload.isConnected).toBe(false);
    expect(document.activeElement).toBe(heading());
  });

  it('focus on another set, or nowhere: nothing moves and nothing is said', async () => {
    const control = mount(todayTwoPrograms);
    const first = setTick(1);
    act(() => first.focus());
    await act(async () => control.setPlan(cutTo(control.plan, count - 1)));
    expect(document.activeElement).toBe(first);
    act(() => first.blur());
    await act(async () => control.setPlan(cutTo(control.plan, count - 2)));
    expect(document.activeElement).toBe(document.body);
    expect(status()).toBe('');
  });

  it('focus moved somewhere as the set goes: it stays there, and nothing is said', async () => {
    let moveTo: HTMLElement | null = null;
    const control = mount(todayTwoPrograms, { onCommit: () => moveTo?.focus() });
    act(() => lastField().focus());
    moveTo = setTick(1);
    await act(async () => control.setPlan(cutTo(control.plan, count - 1)));
    expect(document.activeElement).toBe(moveTo);
    expect(status()).toBe('');
  });

  it('cut by the read another set’s ✓ brought: both sentences are heard', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms);
    const gate = (hold.gate = held());
    await press(setTick(1));
    act(() => lastField().focus());
    await gate.resolve();
    const saved = status()!;
    expect(saved).not.toBe('');
    await act(async () => control.setPlan(cutTo(control.plan, count - 1)));
    expect(status()).toBe(`${saved} ${DAY_COPY.setCut(ITEM, count)}`);
  });

  it('its ✓ still saving: focus moves, but the set is not said to be gone', async () => {
    const { control, hold } = mountHeld(todayTwoPrograms);
    hold.gate = held();
    await press(setTick(count));
    await act(async () => control.setPlan(cutTo(control.plan, count - 1)));
    expect(document.activeElement).toBe(heading());
    expect(status()).toBe('');
  });

  it('renamed in the same read: the name it has now is the one said', async () => {
    const control = mount(todayTwoPrograms);
    act(() => lastField().focus());
    const next = cutTo(control.plan, count - 1);
    const renamed = 'Push-ups on handles';
    next.workouts.find((w) => w.name === HABITS)!.items.find((i) => i.name === ITEM)!.name =
      renamed;
    await act(async () => control.setPlan(next));
    expect(document.activeElement?.textContent).toBe(renamed);
    expect(status()).toBe(DAY_COPY.setCut(renamed, count));
  });

  it('its workout moved off this day, the day still open: said, since nothing else says it', async () => {
    const control = mount(todayTwoPrograms);
    act(() => lastField().focus());
    const next = cutTo(control.plan, count - 1);
    next.workouts.find((w) => w.name === HABITS)!.scheduled = false;
    await act(async () => control.setPlan(next));
    expect(document.activeElement).toBe(heading());
    expect(status()).toBe(DAY_COPY.setCut(ITEM, count));
  });

  it('the day turning read-only in the same read: focus moves, and nothing is said', async () => {
    const control = mount(todayTwoPrograms);
    act(() => lastField().focus());
    await act(async () => control.setPlan({ ...cutTo(control.plan, count - 1), writable: false }));
    expect(document.activeElement).toBe(heading());
    expect(status()).toBe('');
  });
});

describe('more of the plan’s rules (12c-iii review)', () => {
  it('a folded name has no tab stop; open, it is the focus target', () => {
    const name = finished(yesterdayHalfDone)[0]!.name;
    show(yesterdayHalfDone);
    const folded = within(line(name)!).getByText(name);
    expect(folded.getAttribute('tabindex')).toBeNull();
    act(() => {
      fireEvent.click(line(name)!);
    });
    expect(within(workout(name)).getByText(name).getAttribute('tabindex')).toBe('-1');
  });

  it('a change of day and back is coming back: a workout finished during the visit folds', async () => {
    const { plan, name } = oneShort();
    const control = mount(plan);
    await press(within(workout(name)).getAllByRole('button', { pressed: false })[0]!);
    expect(line(name)).toBeNull();
    const now = control.plan;
    await act(async () => control.setPlan({ ...now, day: '2000-01-01' }));
    await act(async () => control.setPlan(now));
    expect(line(name)).not.toBeNull();
  });

  it('a refused un-tick’s message keeps Collapse away (nothing failed behind a line)', async () => {
    const w = finished(yesterdayHalfDone)[0]!;
    mount(yesterdayHalfDone, {
      wrap: () => ({ untickRow: async () => ({ ok: false, reason: 'not_found' as const }) }),
    });
    act(() => {
      fireEvent.click(line(w.name)!);
    });
    await press(within(workout(w.name)).getAllByRole('button', { pressed: true })[0]!);
    expect(collapseButton(w.name)).toBeNull();
  });

  it('Collapse comes back when a typed Change is typed back to what is stored', () => {
    const w = finished(yesterdayHalfDone).find((x) =>
      x.items.some((i) => i.rows.some((r) => r.logged && r.logged.values.quantities.length > 0)),
    )!;
    mount(yesterdayHalfDone, { change: true });
    act(() => {
      fireEvent.click(line(w.name)!);
    });
    const field = within(workout(w.name)).getAllByRole('textbox')[0]!;
    const stored = (field as HTMLInputElement).value;
    act(() => {
      field.focus();
      fireEvent.change(field, { target: { value: '99' } });
    });
    expect(collapseButton(w.name)).toBeNull();
    act(() => {
      fireEvent.change(field, { target: { value: stored } });
    });
    expect(collapseButton(w.name)).not.toBeNull();
  });

  it('under StrictMode a tap still puts focus on Collapse, and a later self-open steals nothing', async () => {
    const name = finished(yesterdayHalfDone)[0]!.name;
    render(
      <StrictMode>
        <DayScreen
          plan={yesterdayHalfDone}
          actions={createFakeDayActions(yesterdayHalfDone, () => {}).actions}
        />
      </StrictMode>,
    );
    await act(async () => {
      fireEvent.click(line(name)!);
    });
    expect(document.activeElement).toBe(collapseButton(name));
    await act(async () => {
      fireEvent.click(collapseButton(name)!);
    });
    expect(document.activeElement).toBe(line(name));
  });
});

describe('a failed Change overtaken by another phone (#773)', () => {
  it('stays busy: Collapse is not offered over the typed number once the failed message goes', async () => {
    const w = finished(yesterdayHalfDone).find((x) =>
      x.items.some((i) => i.rows.some((r) => r.logged && r.logged.values.quantities.length > 0)),
    )!;
    const control = mount(yesterdayHalfDone, {
      change: true,
      wrap: () => ({ amendRow: async () => ({ ok: false as const, reason: ROW_REFUSAL.retry }) }),
    });
    act(() => {
      fireEvent.click(line(w.name)!);
    });
    const field = () => within(workout(w.name)).getAllByRole('textbox')[0]! as HTMLInputElement;
    act(() => {
      field().focus();
      fireEvent.change(field(), { target: { value: '99' } });
    });
    await act(async () => field().blur());
    expect(collapseButton(w.name)).toBeNull();
    const next: DayPlan = structuredClone(control.plan);
    for (const row of next.workouts.find((x) => x.name === w.name)!.items.flatMap((i) => i.rows)) {
      if (row.logged && row.logged.values.quantities.length > 0) {
        row.logged.values.quantities[0]!.value += 1;
      }
    }
    await act(async () => control.setPlan(next));
    expect(within(workout(w.name)).queryByText(/^Couldn’t save\./)).toBeNull();
    expect(within(workout(w.name)).getByText(notSavedLine)).toBeTruthy();
    expect(field().value).toBe('99');
    expect(collapseButton(w.name)).toBeNull();
  });
});
