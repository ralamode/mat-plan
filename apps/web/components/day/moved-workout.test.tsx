// @vitest-environment jsdom
import {
  addDays,
  MOVE_REASON_LABELS,
  MOVE_REASONS,
  type DayPlan,
  type MoveReason,
} from '@mat-plan/shared';
import {
  PENDING_DAY_PLAN_FIXTURES,
  pendingDaySeed,
} from '@mat-plan/shared/program/fixtures/pending';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { formatDayShort, unbrokenDay } from '@/lib/date';

import { DAY_COPY } from './day-copy';
import { dayHref } from './day-href';
import { DayScreen } from './day-screen';
import { card, press, workout } from './day-test-utils';
import { useWorkoutOccurrence } from './workout-occurrence';

/**
 * **A moved workout on the day page** (Beta 1 P4; chunk 3a L1-3): the old day's "moved to" line
 * with its Go to link, the new day's "Moved here from", and the card's Move day line (crossing 1),
 * which the page hands in and which says why it stays once the workout is started. Each is shown
 * from a pending fixture and absent from the same plan without its key (the live read today).
 */

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(cleanup);

/** A move's reason as shown, or none. */
const reasonOf = (reason?: MoveReason) => reason && MOVE_REASON_LABELS[reason];

type Name = 'move-source' | 'move-destination';
const fixture = (name: Name) => structuredClone(PENDING_DAY_PLAN_FIXTURES[name]) as DayPlan;

/** What the integration PR's control reads: the occurrence the card hands it. */
function Probe() {
  const occurrence = useWorkoutOccurrence();
  return (
    <button type="button">{`Move ${occurrence?.name} from ${occurrence?.firstDueDay}`}</button>
  );
}

/** The text a region is described by, or `null` when it has no description. */
function description(region: HTMLElement): string | null {
  const id = region.getAttribute('aria-describedby');
  return id ? (document.getElementById(id)?.textContent ?? null) : null;
}

/** The screen over the fake, its `logRow` spied on; `failNext` makes the next write fail. */
function show(plan: DayPlan, name: Name, moveControl?: React.ReactNode) {
  const fake = createFakeDayActions(plan, undefined, pendingDaySeed(name));
  const actions = { ...fake.actions, logRow: vi.fn(fake.actions.logRow) };
  render(<DayScreen plan={plan} actions={actions} moveControl={moveControl} />);
  return { actions, failNext: () => fake.failNext() };
}

describe('the old day: "moved to" (P4)', () => {
  it('names the moved workout and its day, with a link to that day, and no rest line', () => {
    const plan = fixture('move-source');
    const [move] = plan.movedAway!;
    show(plan, 'move-source');
    const to = formatDayShort(move!.toDay);
    expect(screen.getByText(DAY_COPY.movedTo('Heavy A', to, reasonOf(move!.reason)))).toBeTruthy();
    // The link's date has no ordinary space (`dayOnPage`'s `unbroken`): its name is spelled so.
    const link = screen.getByRole('link', { name: DAY_COPY.goTo(unbrokenDay(move!.toDay)) });
    expect(link.getAttribute('href')).toBe(dayHref(plan.profilePublicId, move!.toDay, plan.today));
    // The moved workout is not a card here, and its program is not called resting.
    expect(screen.queryByRole('region', { name: 'Heavy A' })).toBeNull();
    expect(screen.queryByText(/rest/i)).toBeNull();
  });

  it('names the program on a day the athlete is on two programs', () => {
    const plan = fixture('move-source');
    const [first] = plan.programs;
    plan.programs = [
      first!,
      { ...first!, programPublicId: '00000000-0000-7000-8000-00000000f001', name: 'Other' },
    ];
    show(plan, 'move-source');
    const [move] = plan.movedAway!;
    const to = formatDayShort(move!.toDay);
    expect(
      screen.getByText(DAY_COPY.movedTo('Heavy A', to, reasonOf(move!.reason), first!.name)),
    ).toBeTruthy();
  });

  // The heading says the year from 300 days back (`pastDayShort`); the page's other days follow it.
  it('on a day about a year back, says the year as the heading does; the link keeps it unbroken', () => {
    const plan = fixture('move-source');
    const [move] = plan.movedAway!;
    plan.today = addDays(plan.day, 300);
    show(plan, 'move-source');
    const year = move!.toDay.slice(0, 4);
    const to = `${formatDayShort(move!.toDay)}, ${year}`;
    expect(screen.getByText(DAY_COPY.movedTo('Heavy A', to, reasonOf(move!.reason)))).toBeTruthy();
    // No ordinary space inside the date: at 360px and 200% text the link breaks before it, never
    // before the year.
    expect(
      screen.getByRole('link', { name: DAY_COPY.goTo(to.replace(/ /g, '\u00a0')) }),
    ).toBeTruthy();
  });

  it('a page short of a year back says no year, even for a day just past it', () => {
    const plan = fixture('move-source');
    const [move] = plan.movedAway!;
    plan.today = addDays(plan.day, 299);
    move!.toDay = addDays(plan.day, -1);
    show(plan, 'move-source');
    const to = formatDayShort(move!.toDay);
    expect(screen.getByText(DAY_COPY.movedTo('Heavy A', to, reasonOf(move!.reason)))).toBeTruthy();
    expect(
      screen.getByRole('link', { name: DAY_COPY.goTo(unbrokenDay(move!.toDay)) }),
    ).toBeTruthy();
  });

  it('ends with the reason, in its shared words, when the move has one', () => {
    const plan = fixture('move-source');
    const [move] = plan.movedAway!;
    move!.reason = MOVE_REASONS[0];
    show(plan, 'move-source');
    const said = DAY_COPY.movedTo(
      'Heavy A',
      formatDayShort(move!.toDay),
      MOVE_REASON_LABELS[MOVE_REASONS[0]],
    );
    expect(screen.getByText(said)).toBeTruthy();
  });

  it('shows nothing without `movedAway` (a read before chunk 2w) or with it empty', () => {
    for (const away of [undefined, []]) {
      const plan = fixture('move-source');
      if (away) plan.movedAway = away;
      else delete plan.movedAway;
      show(plan, 'move-source');
      expect(screen.queryByRole('link', { name: /^Go to / })).toBeNull();
      cleanup();
    }
  });
});

describe('the new day: "Moved here from" (P4)', () => {
  it('ends with the reason, in its shared words, when the move has one', () => {
    const plan = fixture('move-destination');
    const { moved } = plan.workouts.find((w) => w.name === 'Heavy A')!;
    moved!.reason = MOVE_REASONS[0];
    show(plan, 'move-destination');
    const said = DAY_COPY.movedHere(
      formatDayShort(moved!.firstDueDay),
      MOVE_REASON_LABELS[MOVE_REASONS[0]],
    );
    expect(screen.getByText(said)).toBeTruthy();
  });

  it('describes the moved-in card, outside its heading, and no other card', () => {
    const plan = fixture('move-destination');
    const heavy = plan.workouts.find((w) => w.name === 'Heavy A')!;
    // A chained move (D → T1 → here): the line names D, its own day, never T1, which lists nothing.
    heavy.moved!.fromDay = addDays(heavy.moved!.firstDueDay, 1);
    show(plan, 'move-destination');
    const said = DAY_COPY.movedHere(
      formatDayShort(heavy.moved!.firstDueDay),
      reasonOf(heavy.moved!.reason),
    );
    expect(description(workout('Heavy A'))).toBe(said);
    // The heading's own name is unchanged: the line is not inside it.
    expect(within(workout('Heavy A')).getByRole('heading', { level: 3 }).textContent).not.toContain(
      said,
    );
    expect(description(workout('Morning habits'))).toBeNull();
  });

  it('on a day about a year back, names its own day with the year, as the heading does', () => {
    const plan = fixture('move-destination');
    const heavy = plan.workouts.find((w) => w.name === 'Heavy A')!;
    plan.today = addDays(plan.day, 300);
    show(plan, 'move-destination');
    const first = heavy.moved!.firstDueDay;
    expect(description(workout('Heavy A'))).toBe(
      DAY_COPY.movedHere(
        `${formatDayShort(first)}, ${first.slice(0, 4)}`,
        reasonOf(heavy.moved!.reason),
      ),
    );
  });

  it('shows nothing without `moved`', () => {
    const plan = fixture('move-destination');
    for (const w of plan.workouts) delete w.moved;
    show(plan, 'move-destination');
    expect(screen.queryByText(/^Moved here from/)).toBeNull();
  });
});

describe("the card's Move day line (crossing 1)", () => {
  it('renders the handed control in each card, told its occurrence (K14)', () => {
    const plan = fixture('move-destination');
    const heavy = plan.workouts.find((w) => w.name === 'Heavy A')!;
    // A chained move (D → T1 → here): `fromDay` is T1, so only `firstDueDay` names the occurrence.
    heavy.moved!.fromDay = addDays(heavy.moved!.firstDueDay, 1);
    expect(heavy.moved!.fromDay).not.toBe(heavy.moved!.firstDueDay);
    show(plan, 'move-destination', <Probe />);
    // Moved in: its first due day is the move's. Not moved: the page's day.
    expect(
      within(workout('Heavy A')).getByRole('button', {
        name: `Move Heavy A from ${heavy.moved!.firstDueDay}`,
      }),
    ).toBeTruthy();
    expect(
      within(workout('Morning habits')).getByRole('button', {
        name: `Move Morning habits from ${plan.day}`,
      }),
    ).toBeTruthy();
  });

  it('shows no line when the page hands no control (today’s live page)', () => {
    show(fixture('move-destination'), 'move-destination');
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull();
    expect(screen.queryByText(/^Started /)).toBeNull();
  });

  it('says why it stays once a set is ticked, and keeps saying it after an un-tick', async () => {
    const plan = fixture('move-destination');
    const control = show(plan, 'move-destination', <Probe />);
    const bench = card('Heavy A', 'DB bench press');
    const set1 = DAY_COPY.setLabel('DB bench press', 1);
    const stays = DAY_COPY.stays(plan.day, plan.today);

    // Typing is not starting: the control stays.
    const [load] = within(bench).getAllByRole('textbox');
    fireEvent.change(load!, { target: { value: '30' } });
    expect(within(workout('Heavy A')).getByRole('button', { name: /^Move Heavy A/ })).toBeTruthy();

    await press(within(bench).getByRole('button', { name: DAY_COPY.logLabel(set1) }));
    // A ✓ on a moved-in workout is the same row write as on a due day: this day, this workout.
    const heavy = plan.workouts.find((w) => w.name === 'Heavy A')!;
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(control.actions.logRow.mock.calls[0]![0]).toMatchObject({
      profilePublicId: plan.profilePublicId,
      day: plan.day,
      workoutPublicId: heavy.workoutPublicId,
    });
    expect(within(workout('Heavy A')).queryByRole('button', { name: /^Move Heavy A/ })).toBeNull();
    expect(within(workout('Heavy A')).getByText(stays)).toBeTruthy();
    // The other card is not started.
    expect(
      within(workout('Morning habits')).getByRole('button', { name: /^Move Morning habits/ }),
    ).toBeTruthy();

    // A hidden entry still counts as started (RG38): the line does not come back.
    const tickButton = within(bench).getByRole('button', { name: DAY_COPY.logLabel(set1) });
    expect(tickButton.getAttribute('aria-pressed')).toBe('true');
    await press(tickButton);
    expect(tickButton.getAttribute('aria-pressed')).toBe('false');
    expect(within(workout('Heavy A')).getByText(stays)).toBeTruthy();
  });

  it('a ✓ that fails stored nothing: the control comes back', async () => {
    const plan = fixture('move-destination');
    const control = show(plan, 'move-destination', <Probe />);
    const set1 = DAY_COPY.setLabel('DB bench press', 1);
    control.failNext();
    await press(
      within(card('Heavy A', 'DB bench press')).getByRole('button', {
        name: DAY_COPY.logLabel(set1),
      }),
    );
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(within(workout('Heavy A')).getByRole('button', { name: /^Move Heavy A/ })).toBeTruthy();
    expect(within(workout('Heavy A')).queryByText(/^Started /)).toBeNull();
  });

  it('a ✓ that fails on an added set stored nothing either: the control comes back', async () => {
    const plan = fixture('move-destination');
    const control = show(plan, 'move-destination', <Probe />);
    const bench = () => card('Heavy A', 'DB bench press');
    const item = plan.workouts
      .find((w) => w.name === 'Heavy A')!
      .items.find((i) => i.name === 'DB bench press')!;
    const added = Math.max(...item.rows.map((r) => r.set)) + 1;
    await press(within(bench()).getByRole('button', { name: DAY_COPY.addSetTo('DB bench press') }));
    // An added set's ✓ never holds "Done ✓" (`saving`), so only its landed write may start it.
    control.failNext();
    await press(
      within(bench()).getByRole('button', {
        name: DAY_COPY.logLabel(DAY_COPY.setLabel('DB bench press', added)),
      }),
    );
    expect(control.actions.logRow).toHaveBeenCalledTimes(1);
    expect(control.actions.logRow.mock.calls[0]![0].set).toBe(added);
    expect(within(workout('Heavy A')).getByRole('button', { name: /^Move Heavy A/ })).toBeTruthy();
    expect(within(workout('Heavy A')).queryByText(/^Started /)).toBeNull();

    // Control: the same ✓ landing starts it.
    await press(
      within(bench()).getByRole('button', {
        name: DAY_COPY.logLabel(DAY_COPY.setLabel('DB bench press', added)),
      }),
    );
    expect(control.actions.logRow).toHaveBeenCalledTimes(2);
    expect(within(workout('Heavy A')).queryByRole('button', { name: /^Move Heavy A/ })).toBeNull();
  });

  it('says why it stays for a workout started before the visit (a held un-tick or a logged row)', () => {
    const plan = fixture('move-destination');
    const heavy = plan.workouts.find((w) => w.name === 'Heavy A')!;
    heavy.items[0]!.rows[0]!.unticked = { values: { reps: 8, quantities: [] } };
    show(plan, 'move-destination', <Probe />);
    expect(within(workout('Heavy A')).getByText(DAY_COPY.stays(plan.day, plan.today))).toBeTruthy();
  });
});

describe('DAY_COPY.stays', () => {
  it('names today, yesterday, or that day', () => {
    expect(DAY_COPY.stays('2026-12-10', '2026-12-10')).toBe('Started today, so it stays on today.');
    expect(DAY_COPY.stays('2026-12-09', '2026-12-10')).toBe(
      'Started yesterday, so it stays on yesterday.',
    );
    expect(DAY_COPY.stays('2026-12-01', '2026-12-10')).toBe('Started that day, so it stays there.');
  });
});
