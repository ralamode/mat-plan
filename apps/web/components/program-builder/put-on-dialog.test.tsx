// @vitest-environment jsdom
import {
  addDays,
  type CheckProgramWeight,
  MONDAY_FIRST,
  PROGRAM_REFUSAL,
  type ProgramActions,
  type ProgramView,
  type PutOnResult,
  SURE_GRACE_MS,
  WEEKDAYS,
} from '@mat-plan/shared';
import {
  adultProgramWithCopy,
  familyProgram,
  familyProgramAfterTakeOff,
  fixtureIds,
} from '@mat-plan/shared/program/fixtures';
import { PUT_ON_RESULTS } from '@mat-plan/shared/program/fixtures/pending';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

import { createFakeProgramActions, type FakeProgramState } from '@/app/design/program/fakes';
import { ARRIVAL_MS, noteArrival, takeArrival, takeArrivalAthlete } from '@/lib/arrival';
import { APP_HOME_PATH } from '@/lib/constants';

import {
  backOnText,
  cameFromDayText,
  candidateOnLabel,
  keepLabel,
  keepsText,
  orderHintText,
  PUT_ON_COPY,
  putOnNameLabel,
  putOnTitle,
  sameTargetsText,
  startedText,
  startEffectText,
  startingNamesText,
  startLabel,
  stayOnEitherWayText,
  switchHintText,
  WEIGHTS_CHECK_COPY,
} from './builder-text';
import { lastDayText } from '@/lib/date';
import {
  DAYS_COPY,
  dayRestLabel,
  daysLegend,
  dayWorkoutsLabel,
  everyProgramDayLabel,
  leftOutText,
  needDaysText,
  startingOnDaysText,
} from './move-copy';
import { ProgramScreen } from './program-screen';
import { dropPicks } from './put-on-picks';

afterEach(() => {
  cleanup();
  refresh.mockClear();
  vi.useRealTimers();
});
beforeEach(() => {
  // The device's today is the fixture's: the start line names its day against the device's clock.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${familyProgram.today}T12:00:00`));
  // The sheet pops its history entry on close; in jsdom that popstate would land in the next test.
  window.history.replaceState(null, '');
  vi.spyOn(window.history, 'back').mockImplementation(() => {});
});

function actions(extra: Partial<ProgramActions> = {}): ProgramActions {
  return {
    createProgram: vi.fn(),
    renameProgram: vi.fn(),
    saveWorkout: vi.fn(),
    saveWeek: vi.fn(),
    copyWorkout: vi.fn(),
    newItem: vi.fn(),
    putOn: vi.fn().mockResolvedValue({ ok: true }),
    ...extra,
  };
}
const page = (extra: Partial<ProgramActions> = {}, program: ProgramView = familyProgram) => {
  const all = actions(extra);
  render(<ProgramScreen program={program} actions={all} />);
  return all;
};
const openDialog = () => fireEvent.click(screen.getByRole('button', { name: PUT_ON_COPY.open }));
const dialog = () => screen.getByRole('dialog', { name: putOnTitle(familyProgram.name) });
const adult = familyProgram.candidates.find((c) => !c.on)!;
const box = (name: string | RegExp) => within(dialog()).getByRole('checkbox', { name });
const start = (count: number) =>
  within(dialog()).getByRole('button', { name: startLabel(count, familyProgram.name) });
/** The days the Family program has a workout on: Monday to Saturday. */
const programDays = MONDAY_FIRST.filter((d) => familyProgram.week[d].length);
const everyProgramDay = () =>
  within(dialog()).getByRole('button', { name: everyProgramDayLabel(programDays) });
const pickEveryProgramDay = () => fireEvent.click(everyProgramDay());
const keep = (count: number) =>
  within(dialog()).getByRole('button', { name: keepLabel(count, familyProgram.name) });

describe('Put someone on (FAM-1 10b)', () => {
  it('a screen hides the control of a member that is undefined: no putOn, no button', () => {
    page({ putOn: undefined });
    expect(screen.queryByRole('button', { name: PUT_ON_COPY.open })).toBeNull();
  });

  it('Start is inactive until someone is picked, and a tap says why', () => {
    const all = page();
    openDialog();
    expect(start(0).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(start(0));
    expect(within(dialog()).getByText(PUT_ON_COPY.pickSomeone)).toBeTruthy();
    expect(all.putOn).not.toHaveBeenCalled();
    fireEvent.click(box(adult.name));
    expect(start(1).getAttribute('aria-disabled')).toBeNull();
    // The message goes once there is someone to start.
    expect(within(dialog()).queryByText(PUT_ON_COPY.pickSomeone)).toBeNull();
  });

  it('someone already on it is ticked and inactive; the others say what they keep', () => {
    page();
    openDialog();
    const on = familyProgram.candidates.find((c) => c.on)!;
    const onBox = box(candidateOnLabel(on.name, PUT_ON_COPY.onIt));
    expect((onBox as HTMLInputElement).checked).toBe(true);
    expect(onBox.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(onBox);
    expect(start(0)).toBeTruthy();
    expect(within(dialog()).getByText(keepsText(adult.keeps))).toBeTruthy();
  });

  it('someone taken off reads their last day and can be put back on (C15)', async () => {
    const all = page({}, familyProgramAfterTakeOff);
    openDialog();
    const off = familyProgramAfterTakeOff.athletes.find((a) => a.lastDay)!;
    const offBox = box(off.name);
    expect(offBox.getAttribute('aria-disabled')).toBeNull();
    // Their last day is today: said in words, as recorded, not as a date.
    expect(off.lastDay).toBe(familyProgramAfterTakeOff.today);
    expect(
      within(dialog()).getByText(lastDayText(off.lastDay!, familyProgramAfterTakeOff.today)),
    ).toBeTruthy();
    fireEvent.click(offBox);
    fireEvent.click(keep(1));
    await waitFor(() => expect(all.putOn).toHaveBeenCalled());
    expect(vi.mocked(all.putOn!).mock.calls[0]![0].profilePublicIds).toEqual([off.profilePublicId]);
  });

  it('Start sends who, from and every weekday; the bar says it once focus is back', async () => {
    const all = page();
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(within(dialog()).getByRole('radio', { name: /^Tomorrow/ }));
    fireEvent.click(start(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(all.putOn).toHaveBeenCalledWith({
      programPublicId: familyProgram.programPublicId,
      profilePublicIds: [adult.profilePublicId],
      from: addDays(familyProgram.today, 1),
      // G1 offers no choice of days: all seven, as the action takes until chunk 2w.
      weekdays: [...WEEKDAYS],
      // Always with the list, empty from the form: a request without it is not checked (R20).
      keptWeights: [],
    });
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        startedText(
          [adult.name],
          familyProgram.name,
          addDays(familyProgram.today, 1),
          familyProgram.today,
        ),
      ),
    );
    // The only one left to add went on, and the page's refresh has not landed (the mock changes
    // nothing): the trigger is already the line, in the same render as the close, and focus is on it.
    expect(screen.queryByRole('button', { name: PUT_ON_COPY.open })).toBeNull();
    expect(document.activeElement).toBe(screen.getByText(PUT_ON_COPY.everyoneOn));
  });

  it('the start date says what it changes, from the program’s own week', () => {
    page();
    openDialog();
    // The fixture's today is a Saturday: Morning habits, Heavy B and Conditioning.
    const today = within(dialog()).getByText(/^Today: /);
    expect(today.textContent).toContain('Heavy B');
    expect(today.textContent).toContain('already logged today stays');
    fireEvent.click(within(dialog()).getByRole('radio', { name: /^Tomorrow/ }));
    // Sunday has nothing: it names the first day that does.
    expect(
      within(dialog()).getByText(
        startEffectText('tomorrow', [], {
          day: addDays(familyProgram.today, 2),
          workouts: ['Morning habits', 'Heavy A'],
        }),
      ),
    ).toBeTruthy();
  });

  it('someone ticked back on gets no order hint: they go back where they were (invariant 19)', () => {
    const lastOff = familyProgramAfterTakeOff.athletes.find((a) => a.lastDay)!;
    const off = familyProgramAfterTakeOff.candidates.find(
      (c) => c.profilePublicId === lastOff.profilePublicId,
    )!;
    const withKeeps: ProgramView = {
      ...familyProgramAfterTakeOff,
      candidates: familyProgramAfterTakeOff.candidates.map((c) =>
        c.profilePublicId === off.profilePublicId ? { ...c, keeps: ['Stretching'] } : c,
      ),
    };
    page({ takeOff: vi.fn() }, withKeeps);
    openDialog();
    fireEvent.click(box(lastOff.name));
    // They keep another program, so the switch hint shows; the order hint does not.
    expect(within(dialog()).getByText(switchHintText(['Stretching']))).toBeTruthy();
    expect(within(dialog()).queryByText(orderHintText(familyProgram.name))).toBeNull();
  });

  it('ticking someone who keeps another program explains the order, and how to switch', () => {
    page({ takeOff: vi.fn() });
    openDialog();
    expect(within(dialog()).queryByText(orderHintText(familyProgram.name))).toBeNull();
    fireEvent.click(box(adult.name));
    expect(within(dialog()).getByText(orderHintText(familyProgram.name))).toBeTruthy();
    expect(within(dialog()).getByText(switchHintText(adult.keeps))).toBeTruthy();
  });

  it('a retry stays in the dialog and says so; a stale page closes and refreshes', async () => {
    page({ putOn: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.retry }) });
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(start(1));
    await waitFor(() => expect(within(dialog()).getByText(PUT_ON_COPY.failed)).toBeTruthy());
    cleanup();
    page({ putOn: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.not_found }) });
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(start(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(refresh).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(PUT_ON_COPY.stale));
  });

  it('with everyone on it, there is no button, and the page says so', () => {
    const everyone = {
      ...familyProgram,
      candidates: familyProgram.candidates.map((c) => ({ ...c, on: true })),
    };
    page({}, everyone);
    expect(screen.queryByRole('button', { name: PUT_ON_COPY.open })).toBeNull();
    expect(screen.getByText(PUT_ON_COPY.everyoneOn)).toBeTruthy();
  });

  it('putting the last person on closes the sheet properly and still says so', async () => {
    // The real preview fake, so the page's program changes under the open sheet.
    const back = vi.mocked(window.history.back);
    const seed: FakeProgramState = { programs: [], program: familyProgram, items: [] };
    function Harness() {
      const [state, setState] = useState(seed);
      const [fake] = useState(() => createFakeProgramActions(seed, setState));
      return <ProgramScreen program={state.program!} actions={fake.actions} />;
    }
    render(<Harness />);
    openDialog();
    fireEvent.click(box(adult.name));
    // The fake carries Change days, so the dialog asks for days (spec P1): pick them all.
    pickEveryProgramDay();
    fireEvent.click(start(1));
    await waitFor(() => expect(screen.getByText(PUT_ON_COPY.everyoneOn)).toBeTruthy());
    expect(screen.queryByRole('dialog')).toBeNull();
    // The sheet closed as a sheet: its history entry was popped.
    expect(back).toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        startedText([adult.name], familyProgram.name, familyProgram.today, familyProgram.today),
      ),
    );
    expect(document.activeElement).toBe(screen.getByText(PUT_ON_COPY.everyoneOn));
  });

  it('a start that is now yesterday (left past midnight) refreshes the day, not "try again"', async () => {
    page({ putOn: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.invalid }) });
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(start(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(refresh).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(PUT_ON_COPY.dayChanged),
    );
  });

  it('someone put back on is said to stay, not to start', async () => {
    page({}, familyProgramAfterTakeOff);
    openDialog();
    const off = familyProgramAfterTakeOff.athletes.find((a) => a.lastDay)!;
    fireEvent.click(box(off.name));
    fireEvent.click(keep(1));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        backOnText([off.name], familyProgram.name),
      ),
    );
  });
});

describe('Put someone on, on real data (FAM-1 15)', () => {
  const off = familyProgramAfterTakeOff.athletes.find((a) => a.lastDay)!;
  const startOn = (program: ProgramView) =>
    within(dialog()).getByRole('button', { name: startLabel(1, program.name) });

  it('names who is starting above the footer, once someone new is ticked', () => {
    page();
    openDialog();
    expect(within(dialog()).queryByText(startingNamesText([adult.name]))).toBeNull();
    fireEvent.click(box(adult.name));
    expect(within(dialog()).getByText(startingNamesText([adult.name]))).toBeTruthy();
  });

  it('only someone taken off today: they stay on, no day to pick, and the action keeps them', () => {
    page({}, familyProgramAfterTakeOff);
    openDialog();
    fireEvent.click(box(off.name));
    expect(within(dialog()).getByText(PUT_ON_COPY.stayOnNoGap)).toBeTruthy();
    expect(within(dialog()).queryByRole('radio')).toBeNull();
    expect(keep(1)).toBeTruthy();
    // Nobody new: no "Starting:" line and no shared-targets line.
    expect(within(dialog()).queryByText(startingNamesText([off.name]))).toBeNull();
    expect(within(dialog()).queryByText(sameTargetsText(familyProgram.name))).toBeNull();
  });

  it('mixed ticks: the new one starts on the day picked, the one taken off stays on either way', () => {
    page({}, familyProgramAfterTakeOff);
    openDialog();
    fireEvent.click(box(off.name));
    fireEvent.click(box(adult.name));
    expect(within(dialog()).getAllByRole('radio')).toHaveLength(2);
    expect(within(dialog()).getByText(new RegExp(stayOnEitherWayText([off.name])))).toBeTruthy();
    expect(within(dialog()).getByText(startingNamesText([adult.name]))).toBeTruthy();
    // Start counts who STARTS: "Starting: Adult One" over "Start 1 on …", never "Start 2".
    expect(
      within(dialog()).getByRole('button', { name: startLabel(1, familyProgram.name) }),
    ).toBeTruthy();
  });

  it('🔴 the shared-targets line is in the footer, under who is starting, and describes Start', () => {
    page();
    openDialog();
    fireEvent.click(box(adult.name));
    const line = within(dialog()).getByText(sameTargetsText(familyProgram.name));
    // In the pinned footer with Start, not at the bottom of the scrolling form (UX P1-U1).
    expect(line.closest('form')).toBeNull();
    const startButton = start(1);
    const described = (startButton.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ');
    expect(described).toContain(startingNamesText([adult.name]));
    expect(described).toContain(sameTargetsText(familyProgram.name));
  });

  it('the targets line: one newcomer on an empty program has no one to share with; two do', () => {
    const empty: ProgramView = {
      ...familyProgram,
      athletes: [],
      candidates: familyProgram.candidates.map((c) => ({ ...c, on: false })),
    };
    page({}, empty);
    openDialog();
    fireEvent.click(box(adult.name));
    expect(startOn(empty)).toBeTruthy();
    expect(within(dialog()).queryByText(sameTargetsText(familyProgram.name))).toBeNull();
    const other = empty.candidates.find((c) => c.profilePublicId !== adult.profilePublicId)!;
    fireEvent.click(box(other.name));
    expect(within(dialog()).getByText(sameTargetsText(familyProgram.name))).toBeTruthy();
  });

  it('the targets line: no one is left to share with when everyone on it comes off today', () => {
    const allOff: ProgramView = {
      ...familyProgram,
      athletes: familyProgram.athletes.map((a) => ({ ...a, lastDay: familyProgram.today })),
    };
    page({}, allOff);
    openDialog();
    fireEvent.click(box(adult.name));
    expect(within(dialog()).queryByText(sameTargetsText(familyProgram.name))).toBeNull();
    // Ticking one of them back on: they stay on, so the newcomer shares with them.
    fireEvent.click(box(allOff.athletes[0]!.name));
    expect(within(dialog()).getByText(sameTargetsText(familyProgram.name))).toBeTruthy();
  });

  it('a household with no athlete is sent Home, never told everyone is on it', () => {
    page({}, { ...familyProgram, athletes: [], candidates: [] });
    expect(screen.queryByRole('button', { name: PUT_ON_COPY.open })).toBeNull();
    expect(screen.queryByText(PUT_ON_COPY.everyoneOn)).toBeNull();
    const link = screen.getByRole('link', { name: PUT_ON_COPY.addAthleteLink });
    expect(link.getAttribute('href')).toBe(APP_HOME_PATH);
    expect(link.closest('p')!.textContent).toBe(
      `${PUT_ON_COPY.addAthleteBefore}${PUT_ON_COPY.addAthleteLink}${PUT_ON_COPY.addAthleteAfter}`,
    );
  });

  it('🔴 the last one put on: focus returns to the line in the same render, before the refresh lands', async () => {
    // A refresh that lands only when the test says: the page's data is still the old one.
    const all = actions();
    const { rerender } = render(<ProgramScreen program={familyProgram} actions={all} />);
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(start(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const line = screen.getByText(PUT_ON_COPY.everyoneOn);
    expect(document.activeElement).toBe(line);
    // The refresh lands: the data now says they are on, and focus has not moved.
    const after = {
      ...familyProgram,
      candidates: familyProgram.candidates.map((c) => ({ ...c, on: true })),
    };
    rerender(<ProgramScreen program={after} actions={all} />);
    expect(document.activeElement).toBe(screen.getByText(PUT_ON_COPY.everyoneOn));
  });

  it('🔴 past midnight, the start is named against the device’s today, not the page’s', async () => {
    page();
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(within(dialog()).getByRole('radio', { name: /^Tomorrow/ }));
    // The page was loaded yesterday; the answer arrives after midnight, when "tomorrow" is today.
    const tomorrow = addDays(familyProgram.today, 1);
    vi.setSystemTime(new Date(`${tomorrow}T00:30:00`));
    fireEvent.click(start(1));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        startedText([adult.name], familyProgram.name, tomorrow, tomorrow),
      ),
    );
    expect(screen.getByRole('status').textContent).toContain('today');
  });

  it('the order hint says the program goes by the Programs list order (6d-iii, D41)', () => {
    page({ takeOff: vi.fn() });
    openDialog();
    fireEvent.click(box(adult.name));
    expect(within(dialog()).getByText(orderHintText(familyProgram.name)).textContent).toBe(
      `On their day page, ${familyProgram.name} goes in by the order of your Programs list. Their other programs keep their order.`,
    );
  });
});

describe('Put on with chosen days (Beta 1 spec P1)', () => {
  /** Change days wired: the dialog asks for days (board answer programs-pages-1). */
  const daysPage = (program: ProgramView = familyProgram) => page({ changeDays: vi.fn() }, program);
  const daysGroup = (name: string | null) =>
    within(dialog()).getByRole('group', { name: daysLegend(name) });
  const day = (name: string) => within(dialog()).getByRole('checkbox', { name });
  const workoutsOf = (d: number) =>
    familyProgram.week[d as keyof typeof familyProgram.week].map(
      (slot) =>
        familyProgram.workouts.find((w) => w.workoutPublicId === slot.workoutPublicId)!.name,
    );
  const monday = () => day(dayWorkoutsLabel(1, workoutsOf(1)));
  const wednesday = () => day(dayWorkoutsLabel(3, workoutsOf(3)));

  it('asks for no days until Change days is wired (the send of all seven: the test above)', () => {
    page();
    openDialog();
    expect(within(dialog()).queryByRole('group', { name: daysLegend(null) })).toBeNull();
    expect(within(dialog()).getByText(PUT_ON_COPY.intro)).toBeTruthy();
  });

  it('starts with no day picked; a day with no workout is inactive and says why', () => {
    daysPage();
    openDialog();
    expect(within(dialog()).getByText(DAYS_COPY.putOnIntro)).toBeTruthy();
    fireEvent.click(box(adult.name));
    expect(daysGroup(adult.name)).toBeTruthy();
    expect((monday() as HTMLInputElement).checked).toBe(false);
    expect(within(dialog()).getByText(DAYS_COPY.none)).toBeTruthy();
    const sunday = day(dayRestLabel(0));
    expect(sunday.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(sunday);
    expect((sunday as HTMLInputElement).checked).toBe(false);
  });

  it('Start with no day picked says so by the days and in the footer, and focuses the first day', () => {
    const all = daysPage();
    openDialog();
    fireEvent.click(box(adult.name));
    expect(start(1).getAttribute('aria-disabled')).toBe('true');
    // Whether the refusal is on screen when focus lands: the day is described by it, and scrolled
    // to with it in place.
    const saidOnFocus: boolean[] = [];
    monday().addEventListener('focus', () =>
      saidOnFocus.push(
        within(daysGroup(adult.name)).queryByText(needDaysText(adult.name)) !== null,
      ),
    );
    const scrolled = vi.fn();
    monday().scrollIntoView = scrolled;
    fireEvent.click(start(1));
    expect(saidOnFocus).toEqual([true]);
    expect(scrolled).toHaveBeenCalledWith({ block: 'center' });
    expect(all.putOn).not.toHaveBeenCalled();
    expect(daysGroup(adult.name).getAttribute('aria-invalid')).toBe('true');
    expect(within(dialog()).getAllByText(needDaysText(adult.name))).toHaveLength(2);
    // The footer's live region says it: an alert by the days would say it twice.
    expect(within(daysGroup(adult.name)).getByText(needDaysText(adult.name))).toBeTruthy();
    expect(within(daysGroup(adult.name)).queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(monday());
    // Picking a day clears the refusal.
    fireEvent.click(monday());
    expect(within(dialog()).queryByText(needDaysText(adult.name))).toBeNull();
    expect(start(1).getAttribute('aria-disabled')).toBeNull();
  });

  it('the shortcut picks exactly the program’s days, and stays, so focus stays on it', () => {
    daysPage();
    openDialog();
    fireEvent.click(box(adult.name));
    const shortcut = everyProgramDay();
    shortcut.focus();
    fireEvent.click(shortcut);
    for (const d of programDays) {
      expect((day(dayWorkoutsLabel(d, workoutsOf(d))) as HTMLInputElement).checked).toBe(true);
    }
    expect((day(dayRestLabel(0)) as HTMLInputElement).checked).toBe(false);
    expect(everyProgramDay().getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(everyProgramDay());
  });

  it('sends the picked days Monday first, and the footer names who and on which days', async () => {
    const all = daysPage();
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(wednesday());
    fireEvent.click(monday());
    expect(within(dialog()).getByText(startingOnDaysText([adult.name], [1, 3]))).toBeTruthy();
    fireEvent.click(start(1));
    await waitFor(() => expect(all.putOn).toHaveBeenCalled());
    expect(vi.mocked(all.putOn!).mock.calls[0]![0].weekdays).toEqual([1, 3]);
  });

  it('🔴 while a start is sent, nothing on the form changes, and focus stays', () => {
    const all = page({ changeDays: vi.fn(), putOn: vi.fn(() => new Promise<never>(() => {})) });
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(monday());
    fireEvent.click(start(1));
    expect(all.putOn).toHaveBeenCalledTimes(1);
    const radio = (name: RegExp) =>
      within(dialog()).getByRole('radio', { name }) as HTMLInputElement;
    const locked = [box(adult.name), monday(), wednesday(), radio(/^Today/), radio(/^Tomorrow/)];
    const checked = () => locked.map((el) => (el as HTMLInputElement).checked);
    const before = checked();
    expect(before).toEqual([true, true, false, true, false]);
    for (const el of [...locked, everyProgramDay()]) {
      expect(el.getAttribute('aria-disabled')).toBe('true');
      el.focus();
      fireEvent.click(el);
      expect(document.activeElement).toBe(el);
      expect(checked()).toEqual(before);
    }
    // Still named and described as before the send: the lock is not "on it".
    expect(box(adult.name).getAttribute('aria-label')).toBeNull();
    // The browser moves focus with the arrow itself, whatever the radio's handler does.
    expect(fireEvent.keyDown(radio(/^Today/), { key: 'ArrowDown' })).toBe(false);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('🔴 Enter on a name, a day or a start day does nothing; on a button it still works', () => {
    daysPage();
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(monday());
    // `false`: the browser's own submit is held back, which jsdom does not do from a box.
    const enter = (el: Element, repeat = false) => fireEvent.keyDown(el, { key: 'Enter', repeat });
    const today = within(dialog()).getByRole('radio', { name: /^Today/ });
    for (const el of [box(adult.name), monday(), today]) {
      expect(enter(el)).toBe(false);
      expect(enter(el, true)).toBe(false);
      expect(fireEvent.keyDown(el, { key: ' ' })).toBe(true);
    }
    expect(fireEvent.keyDown(today, { key: 'ArrowDown' })).toBe(true);
    for (const el of [everyProgramDay(), start(1)]) {
      expect(enter(el)).toBe(true);
      expect(enter(el, true)).toBe(false);
    }
  });

  it('says which workouts the picked days leave out of their week', () => {
    daysPage();
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(monday());
    const left = familyProgram.workouts
      .filter((w) => !w.usedOn.includes(1))
      .map((w) => ({ name: w.name, on: w.usedOn }));
    expect(left.length).toBeGreaterThan(0);
    expect(within(dialog()).getByText(leftOutText(adult.name, left))).toBeTruthy();
  });

  it('the start line follows the picked days', () => {
    daysPage();
    openDialog();
    fireEvent.click(box(adult.name));
    expect(within(dialog()).getByText(DAYS_COPY.pickToSee)).toBeTruthy();
    // Today (the fixture's Saturday) has workouts, but not on the picked Wednesday. Unfiltered,
    // the first workout would be Monday's: Wednesday's proves the line counts picked days only.
    fireEvent.click(wednesday());
    const nextWednesday = addDays(familyProgram.today, 4);
    expect(
      within(dialog()).getByText(
        startEffectText('today', [], { day: nextWednesday, workouts: workoutsOf(3) }, true),
      ),
    ).toBeTruthy();
    fireEvent.click(day(dayWorkoutsLabel(6, workoutsOf(6))));
    expect(within(dialog()).getByText(startEffectText('today', workoutsOf(6), null))).toBeTruthy();
  });

  it('when the only picked day becomes a rest day under the open sheet, the start line asks again', () => {
    const all = actions({ changeDays: vi.fn() });
    const { rerender } = render(<ProgramScreen program={familyProgram} actions={all} />);
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(monday());
    expect(within(dialog()).queryByText(DAYS_COPY.pickToSee)).toBeNull();
    const noMonday = { ...familyProgram, week: { ...familyProgram.week, 1: [] } };
    rerender(<ProgramScreen program={noMonday} actions={all} />);
    expect(within(dialog()).getByText(DAYS_COPY.pickToSee)).toBeTruthy();
  });

  it('someone put back on keeps their days: no days asked, Keep is active, every weekday sent', async () => {
    const all = daysPage(familyProgramAfterTakeOff);
    openDialog();
    const off = familyProgramAfterTakeOff.athletes.find((a) => a.lastDay)!;
    fireEvent.click(box(off.name));
    expect(within(dialog()).queryByRole('group', { name: daysLegend(null) })).toBeNull();
    expect(keep(1).getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(keep(1));
    await waitFor(() => expect(all.putOn).toHaveBeenCalled());
    expect(vi.mocked(all.putOn!).mock.calls[0]![0].weekdays).toEqual([...WEEKDAYS]);
  });

  it('a program with no workout yet: every day can be picked, no shortcut, sent Monday first', async () => {
    const empty = {
      ...familyProgram,
      week: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
    };
    const all = daysPage(empty);
    openDialog();
    fireEvent.click(box(adult.name));
    const sunday = day(dayWorkoutsLabel(0, []));
    expect(sunday.getAttribute('aria-disabled')).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: everyProgramDayLabel([]) })).toBeNull();
    fireEvent.click(sunday);
    fireEvent.click(day(dayWorkoutsLabel(1, [])));
    fireEvent.click(start(1));
    await waitFor(() => expect(all.putOn).toHaveBeenCalled());
    // Sunday was tapped first: sent Monday first, so Sunday is last.
    expect(vi.mocked(all.putOn!).mock.calls[0]![0].weekdays).toEqual([1, 0]);
  });

  it('someone back on and someone new: the days are asked for the new one and sent for both', async () => {
    const all = daysPage(familyProgramAfterTakeOff);
    openDialog();
    const off = familyProgramAfterTakeOff.athletes.find((a) => a.lastDay)!;
    fireEvent.click(box(off.name));
    fireEvent.click(box(adult.name));
    expect(daysGroup(adult.name)).toBeTruthy();
    fireEvent.click(monday());
    expect(within(dialog()).getByText(startingOnDaysText([adult.name], [1]))).toBeTruthy();
    fireEvent.click(start(1));
    await waitFor(() => expect(all.putOn).toHaveBeenCalled());
    const sent = vi.mocked(all.putOn!).mock.calls[0]![0];
    expect(sent.weekdays).toEqual([1]);
    expect(new Set(sent.profilePublicIds)).toEqual(
      new Set([off.profilePublicId, adult.profilePublicId]),
    );
  });

  it('two new people share one list of days, and are told so', () => {
    // Lane P's test athletes are a30–a39 (`fixtures/lanes.ts`).
    const second = { ...adult, profilePublicId: fixtureIds.athlete('a30'), name: 'Adult Two' };
    daysPage({ ...familyProgram, candidates: [...familyProgram.candidates, second] });
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(box(second.name));
    expect(daysGroup(null)).toBeTruthy();
    expect(within(dialog()).getByText(DAYS_COPY.sameForAll)).toBeTruthy();
  });
});

describe('Put on, opened from an athlete’s day (Beta 1 crossing 2, the starter’s copy)', () => {
  // Lane P's test athletes are a30–a39 (`fixtures/lanes.ts`): an athlete on no program at all.
  const kid = {
    profilePublicId: fixtureIds.athlete('a31'),
    name: 'New Kid',
    on: false,
    keeps: [] as string[],
  };
  const withKid: ProgramView = { ...familyProgram, candidates: [...familyProgram.candidates, kid] };
  const arrive = (athletePublicId: string, now?: number) =>
    noteArrival(withKid.programPublicId, 'Family program copied.', { athletePublicId, now });
  const named = () => screen.getByRole('button', { name: putOnNameLabel(kid.name) });
  const plain = () => screen.getByRole('button', { name: PUT_ON_COPY.open });
  /** Today's sheet: the plain trigger, and nobody ticked who is offered (the two not on it). */
  const expectTodaysSheet = () => {
    fireEvent.click(plain());
    expect(box(kid.name)).toHaveProperty('checked', false);
    expect(box(adult.name)).toHaveProperty('checked', false);
    expect(within(dialog()).queryByText(cameFromDayText())).toBeNull();
  };
  afterEach(() => {
    // Drop any half a case left, for either program a case notes.
    for (const id of [withKid.programPublicId, adultProgramWithCopy.programPublicId]) {
      takeArrival(id);
      takeArrivalAthlete(id);
    }
  });

  it('🔴 names them on the trigger, ticks them on opening, says why, and Start puts them on', async () => {
    arrive(kid.profilePublicId);
    const all = page({}, withKid);
    fireEvent.click(named());
    expect(box(kid.name)).toHaveProperty('checked', true);
    expect(box(kid.name).getAttribute('aria-disabled')).toBeNull();
    expect(within(dialog()).getByText(cameFromDayText())).toBeTruthy();
    expect(within(dialog()).getByText(startingNamesText([kid.name]))).toBeTruthy();
    fireEvent.click(start(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(vi.mocked(all.putOn!).mock.calls[0]![0].profilePublicIds).toEqual([kid.profilePublicId]);
    // Put on: no longer offered, so the trigger is today's again (Adult One is still offered).
    expect(screen.queryByRole('button', { name: putOnNameLabel(kid.name) })).toBeNull();
    expect(plain()).toBeTruthy();
  });

  it('they can be unticked; the next opening ticks them again, while they are still on nothing', () => {
    arrive(kid.profilePublicId);
    page({}, withKid);
    fireEvent.click(named());
    fireEvent.click(box(kid.name));
    expect(box(kid.name)).toHaveProperty('checked', false);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(named());
    expect(box(kid.name)).toHaveProperty('checked', true);
  });

  it('kept through StrictMode’s second effect, whose take is empty', () => {
    arrive(kid.profilePublicId);
    render(
      <StrictMode>
        <ProgramScreen program={withKid} actions={actions()} />
      </StrictMode>,
    );
    expect(named()).toBeTruthy();
  });

  it('untrusted: an id that is none of the page’s candidates is today’s sheet', () => {
    arrive(fixtureIds.athlete('a32'));
    page({}, withKid);
    expectTodaysSheet();
  });

  it('someone who keeps another program is today’s sheet, and sees what they keep', () => {
    arrive(adult.profilePublicId); // keeps Adult One’s program: they see what they keep
    page({}, withKid);
    expectTodaysSheet();
    expect(within(dialog()).getByText(keepsText(adult.keeps))).toBeTruthy();
  });

  it('someone taken off today (on it, and offered to put back on) is today’s sheet', () => {
    const off = familyProgramAfterTakeOff.athletes.find((a) => a.lastDay)!;
    const view = {
      ...familyProgramAfterTakeOff,
      candidates: [...familyProgramAfterTakeOff.candidates, kid],
    };
    noteArrival(view.programPublicId, 'Copied.', { athletePublicId: off.profilePublicId });
    page({}, view);
    expectTodaysSheet();
    expect(box(off.name)).toHaveProperty('checked', false);
    expect(within(dialog()).getByText(lastDayText(off.lastDay!, view.today))).toBeTruthy();
  });

  it('an expired note, a reload and another program’s note are today’s sheet', () => {
    arrive(kid.profilePublicId, Date.now() - ARRIVAL_MS - 1);
    page({}, withKid);
    expectTodaysSheet();
    cleanup();
    // A reload: the module is empty, so nothing is taken.
    page({}, withKid);
    expectTodaysSheet();
    cleanup();
    noteArrival(adultProgramWithCopy.programPublicId, 'Copied.', {
      athletePublicId: kid.profilePublicId,
    });
    page({}, withKid);
    expectTodaysSheet();
    expect(takeArrivalAthlete(adultProgramWithCopy.programPublicId)).toBe(kid.profilePublicId);
  });
});

/** Beside `put-on-weights.test.tsx`, which walks the check itself: what a step back or a new answer clears. */
describe('Put on’s weight check: what going back, closing and a new answer leave behind', () => {
  const CHECK = PUT_ON_RESULTS.checkWeights;
  const [bench, goblet] = CHECK.weights as unknown as [CheckProgramWeight, CheckProgramWeight];
  const benchAt = (value: number): PutOnResult => ({
    ok: false,
    reason: 'check_weights',
    weights: [{ ...bench, value }, goblet],
  });
  const other = { ...adult, profilePublicId: fixtureIds.athlete('a9'), name: 'Athlete Nine' };
  const two: ProgramView = { ...familyProgram, candidates: [...familyProgram.candidates, other] };
  afterEach(() => dropPicks(familyProgram.programPublicId));

  const pass = () => vi.setSystemTime(Date.now() + SURE_GRACE_MS);
  const check = () => screen.getByRole('dialog', { name: WEIGHTS_CHECK_COPY.title });
  const press = (name: string) => {
    pass();
    fireEvent.click(within(check()).getByRole('button', { name }));
  };
  /** Ticks the list and starts with it. */
  const startWithThese = () => {
    pass();
    fireEvent.click(within(check()).getByRole('checkbox', { name: WEIGHTS_CHECK_COPY.confirm }));
    press(WEIGHTS_CHECK_COPY.startWith);
  };
  /** Opens, ticks the adult, starts, and waits for the check. */
  async function asked(...later: PutOnResult[]) {
    const putOn = vi.fn<NonNullable<ProgramActions['putOn']>>();
    for (const answer of [CHECK, ...later]) putOn.mockResolvedValueOnce(answer);
    page({ putOn }, two);
    openDialog();
    fireEvent.click(box(adult.name));
    fireEvent.click(start(1));
    await waitFor(() => expect(check()).toBeTruthy());
  }

  it('a tick changed after Go back is there after Cancel and reopening', async () => {
    await asked();
    press(WEIGHTS_CHECK_COPY.goBack);
    fireEvent.click(box(adult.name));
    fireEvent.click(box(other.name));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    openDialog();
    expect((box(adult.name) as HTMLInputElement).checked).toBe(false);
    expect((box(other.name) as HTMLInputElement).checked).toBe(true);
  });

  it('a failed send’s message does not follow Go back to the form', async () => {
    await asked({ ok: false, reason: PROGRAM_REFUSAL.retry });
    startWithThese();
    await waitFor(() => expect(within(check()).getByText(PUT_ON_COPY.failed)).toBeTruthy());
    press(WEIGHTS_CHECK_COPY.goBack);
    expect(within(dialog()).queryByText(PUT_ON_COPY.failed)).toBeNull();
  });

  it('a second change that reads the same is announced again', async () => {
    await asked(benchAt(45), benchAt(50));
    // The sentence as the live region holds it: the same words need a new node to be read again.
    const announced = () =>
      within(check())
        .getAllByRole('status')
        .map((region) => region.firstElementChild)
        .find((said) => said?.textContent?.includes(WEIGHTS_CHECK_COPY.changedSince));
    startWithThese();
    await waitFor(() => expect(announced()).toBeTruthy());
    const first = announced()!;
    const words = first.textContent;
    startWithThese();
    await waitFor(() => expect(check().textContent).toContain('50'));
    expect(announced()!.textContent).toBe(words);
    expect(announced()).not.toBe(first);
  });
});
