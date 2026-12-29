// @vitest-environment jsdom
import {
  addDays,
  PROGRAM_NAME_MAX,
  PROGRAM_REFUSAL,
  type MoveWorkout,
  type MoveWorkoutResult,
  type Occurrence,
  type ProgramActions,
  type ProgramView,
} from '@mat-plan/shared';
import {
  adultProgramWithCopy,
  familyProgram,
  newProgramEmpty,
} from '@mat-plan/shared/program/fixtures';
import { PENDING_PROGRAM_VIEW_FIXTURES } from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The week editor and Take off refresh the page when it is stale.
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

import type { SaidDay } from '@/lib/date';
import { athletePath, SAVING_LABEL } from '@/lib/constants';

import {
  athleteHint,
  BUILDER_COPY,
  PUT_ON_COPY,
  putOnTitle,
  startLabel,
  copiedFromText,
  nameRefusal,
  renameLabel,
  takenOffText,
  takeOffFailedText,
  takeOffLabel,
  takingOffLabel,
  usedByText,
  WEEK_COPY,
  workoutSavedText,
  workoutSummary,
} from './builder-text';
import { noteArrival, takeArrival } from '@/lib/arrival';
import {
  atTheBottomText,
  backOnText,
  MOVE_BACK_COPY,
  MOVE_BACK_REFUSAL_COPY,
  moveBackFailedText,
  backElsewhereText,
  MOVE_COPY,
  MOVE_REFUSAL_COPY,
  moveADayLabel,
  moveBackName,
  moveDayLabel,
  movedLineText,
  movedNoBackText,
  movedRowParts,
  moveSheetTitle,
  moveToLabel,
  MOVE_SHEET_COPY,
  whichLabel,
} from './move-copy';
import { keepAboveBar, ProgramScreen } from './program-screen';
import { manualFrames } from './test-frames';
import { MOVE_BACK_WAIT_MS } from './whos-on-it';
import { newWorkoutPath, PROGRAMS_PATH, workoutPath } from '@/lib/program-routes';

afterEach(() => {
  cleanup();
  refresh.mockClear();
});

function actions(extra: Partial<ProgramActions> = {}): ProgramActions {
  return {
    createProgram: vi.fn(),
    renameProgram: vi.fn().mockResolvedValue({ ok: true }),
    saveWorkout: vi.fn(),
    saveWeek: vi.fn(),
    copyWorkout: vi.fn(),
    newItem: vi.fn(),
    ...extra,
  };
}

/** Waits past the status line's clear-then-set frame. */
const frames = () => new Promise((resolve) => setTimeout(resolve, 60));

const section = (name: string) => screen.getByRole('region', { name });
/** What the page's alerts say. The status line's alert is mounted empty, so empty ones are skipped. */
const alerts = () =>
  screen
    .queryAllByRole('alert')
    .map((el) => el.textContent)
    .filter(Boolean);

describe('ProgramScreen (FAM-1 8a)', () => {
  it('renders family-program: header, who’s on it, workouts, the week', () => {
    render(<ProgramScreen program={familyProgram} actions={actions()} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(familyProgram.name);
    expect(
      screen.getByRole('link', { name: BUILDER_COPY.backToPrograms }).getAttribute('href'),
    ).toBe(PROGRAMS_PATH);
    expect(screen.getByText(usedByText(['Athlete One', 'Athlete Two']))).toBeTruthy();

    const who = within(section(BUILDER_COPY.whosOnIt)).getAllByRole('listitem');
    expect(who.map((li) => li.textContent)).toEqual(
      familyProgram.athletes.map((a) => `${a.name}${athleteHint(a, familyProgram.today)}`),
    );

    const workouts = within(section(BUILDER_COPY.workouts));
    const links = workouts.getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      ...familyProgram.workouts.map((w) =>
        workoutPath(familyProgram.programPublicId, w.workoutPublicId),
      ),
      newWorkoutPath(familyProgram.programPublicId),
    ]);
    expect(links[0]!.textContent).toContain(workoutSummary(6, [1, 2, 3, 4, 5, 6]));

    const week = within(section(BUILDER_COPY.week));
    expect(week.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      // The fixture's today is a Saturday.
      `Saturday · ${WEEK_COPY.today}`,
      'Sunday',
    ]);
    // Saturday: three slots in the author's order, each its label over its workout.
    const saturday = week.getByRole('heading', { name: /^Saturday/ }).parentElement!.parentElement!;
    expect(
      within(saturday)
        .getAllByRole('listitem')
        .map((li) => li.querySelector('button')!.textContent),
    ).toEqual([
      // The text, ✎ included; it is aria-hidden, so not part of the button's name.
      `${WEEK_COPY.editLabel}: Morning✎Morning habits`,
      `${WEEK_COPY.editLabel}: After lunch✎Heavy B`,
      `${WEEK_COPY.editLabel}: Evening✎Conditioning`,
    ]);
    const sunday = week.getByRole('heading', { name: 'Sunday' }).parentElement!.parentElement!;
    expect(within(sunday).queryByRole('list')).toBeNull();
    expect(within(sunday).getByText(BUILDER_COPY.restDay)).toBeTruthy();
  });

  it('renders new-program-empty: every section says it is empty', () => {
    render(<ProgramScreen program={newProgramEmpty} actions={actions()} />);
    expect(screen.getByText(usedByText([]))).toBeTruthy();
    expect(within(section(BUILDER_COPY.whosOnIt)).getByText(BUILDER_COPY.noOneOnIt)).toBeTruthy();
    expect(within(section(BUILDER_COPY.workouts)).getByText(BUILDER_COPY.noWorkouts)).toBeTruthy();
    expect(within(section(BUILDER_COPY.week)).getAllByText(BUILDER_COPY.restDay)).toHaveLength(7);
  });

  it('renders adult-program-with-copy: a copy names where it came from, frozen', () => {
    const copy = adultProgramWithCopy.workouts.find((w) => w.copiedFrom)!;
    // Long enough after the copy that its date carries a year, which only the program's today tells.
    const today = addDays(copy.copiedFrom!.on, 300);
    render(<ProgramScreen program={{ ...adultProgramWithCopy, today }} actions={actions()} />);
    const said = copiedFromText(copy.copiedFrom!, today);
    expect(said).toMatch(/, \d{4}$/);
    expect(screen.getByText(said)).toBeTruthy();
    expect(screen.getAllByText(/^Copied from/)).toHaveLength(1);
  });

  it('hides Take off while the route has not wired takeOff', () => {
    render(<ProgramScreen program={familyProgram} actions={actions()} />);
    expect(screen.queryByRole('button', { name: /^Take off/ })).toBeNull();
  });

  describe('Move a day (BETA1-G1 P2a): shown once the route wires moveWorkout', () => {
    const view = PENDING_PROGRAM_VIEW_FIXTURES['occurrences-two-programs'];
    const moveButtons = () => screen.queryAllByRole('button', { name: /^Move a day/ });

    it('without moveWorkout, as live today, there is none', () => {
      render(<ProgramScreen program={view} actions={actions({ takeOff: vi.fn() })} />);
      expect(moveButtons()).toEqual([]);
    });

    it('with it, one per started, current athlete, its words first and then who', () => {
      render(<ProgramScreen program={view} actions={actions({ moveWorkout: vi.fn() })} />);
      expect(moveButtons().map((b) => b.getAttribute('aria-label'))).toEqual(
        view.athletes.map((a) => moveADayLabel(a.name)),
      );
      expect(moveButtons().every((b) => b.textContent === MOVE_COPY.moveADay)).toBe(true);
    });

    it('one for an athlete who starts today (Put on starts today): `since <= today`', () => {
      const [one, ...rest] = view.athletes;
      const startsToday = { ...view, athletes: [{ ...one!, since: view.today }, ...rest] };
      render(<ProgramScreen program={startsToday} actions={actions({ moveWorkout: vi.fn() })} />);
      expect(screen.getByRole('button', { name: moveADayLabel(one!.name) })).toBeTruthy();
    });

    it('none for a start still to come, or for someone with a last day', () => {
      const [one, two] = view.athletes;
      const later = {
        ...view,
        athletes: [
          { ...one!, since: addDays(view.today, 1) },
          { ...two!, lastDay: view.today },
        ],
      };
      render(<ProgramScreen program={later} actions={actions({ moveWorkout: vi.fn() })} />);
      expect(moveButtons()).toEqual([]);
    });
  });

  it('Take off: the row keeps a last day, focus moves to it, and the status line says so', async () => {
    const takeOff = vi.fn().mockResolvedValue({ ok: true, lastDay: familyProgram.today });
    const { rerender } = render(
      <ProgramScreen program={familyProgram} actions={actions({ takeOff })} />,
    );
    fireEvent.click(screen.getByRole('button', { name: takeOffLabel('Athlete Two') }));
    // The fake hands the screen the next state, as a real action's re-render does.
    const after = {
      ...familyProgram,
      athletes: familyProgram.athletes.map((a) =>
        a.name === 'Athlete Two' ? { ...a, lastDay: familyProgram.today } : a,
      ),
    };
    rerender(<ProgramScreen program={after} actions={actions({ takeOff })} />);
    const message = takenOffText('Athlete Two', familyProgram.name, true);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(message));
    expect(takeOff).toHaveBeenCalledWith({
      programPublicId: familyProgram.programPublicId,
      profilePublicId: familyProgram.athletes[1]!.profilePublicId,
    });
    // The row's text block, not merely something containing the name (<body> would).
    expect(document.activeElement).toBe(screen.getByText('Athlete Two').parentElement);
    expect(screen.queryByRole('button', { name: takeOffLabel('Athlete Two') })).toBeNull();
    expect(screen.getByRole('button', { name: takeOffLabel('Athlete One') })).toBeTruthy();
  });

  it('Take off follows its answer, not the dates: a start dated today with no last day leaves', async () => {
    const takeOff = vi.fn().mockResolvedValue({ ok: true, lastDay: null });
    const today = {
      ...familyProgram,
      athletes: [{ ...familyProgram.athletes[1]!, since: familyProgram.today }],
    };
    const { rerender } = render(<ProgramScreen program={today} actions={actions({ takeOff })} />);
    fireEvent.click(screen.getByRole('button', { name: takeOffLabel('Athlete Two') }));
    rerender(<ProgramScreen program={{ ...today, athletes: [] }} actions={actions({ takeOff })} />);
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        takenOffText('Athlete Two', familyProgram.name, false),
      ),
    );
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: BUILDER_COPY.whosOnIt }),
    );
  });

  it('Take off someone who has not started: they leave, and focus goes to the heading', async () => {
    // Take off answers what it did (C15): no last day, so they never start.
    const takeOff = vi.fn().mockResolvedValue({ ok: true, lastDay: null });
    const later = {
      ...familyProgram,
      athletes: [{ ...familyProgram.athletes[1]!, since: '2026-11-15' }],
    };
    const { rerender } = render(<ProgramScreen program={later} actions={actions({ takeOff })} />);
    fireEvent.click(screen.getByRole('button', { name: takeOffLabel('Athlete Two') }));
    rerender(<ProgramScreen program={{ ...later, athletes: [] }} actions={actions({ takeOff })} />);
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        takenOffText('Athlete Two', familyProgram.name, false),
      ),
    );
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: BUILDER_COPY.whosOnIt }),
    );
  });

  it('Take off says it is working while one is pending, on every button', () => {
    const takeOff = vi.fn(() => new Promise<never>(() => {}));
    render(<ProgramScreen program={familyProgram} actions={actions({ takeOff })} />);
    const button = screen.getByRole('button', { name: takeOffLabel('Athlete One') });
    fireEvent.click(button);
    expect(button.textContent).toBe(BUILDER_COPY.takingOff);
    expect(button.getAttribute('aria-label')).toBe(takingOffLabel('Athlete One'));
    expect(button.getAttribute('aria-disabled')).toBe('true');
    const other = screen.getByRole('button', { name: takeOffLabel('Athlete Two') });
    expect(other.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    fireEvent.click(other);
    expect(takeOff).toHaveBeenCalledTimes(1);
  });

  it('a Take off that fails keeps the button, refocuses it and says so', async () => {
    const takeOff = vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.retry });
    render(<ProgramScreen program={familyProgram} actions={actions({ takeOff })} />);
    const button = screen.getByRole('button', { name: takeOffLabel('Athlete One') });
    fireEvent.click(button);
    await waitFor(() => expect(alerts()).toEqual([takeOffFailedText('Athlete One')]));
    expect(screen.getByRole('status').textContent).toBe('');
    expect(document.activeElement).toBe(button);
  });

  it('🔴 a Take off that throws (a dropped connection) is a refusal: no button left pending (15)', async () => {
    const takeOff = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    render(<ProgramScreen program={familyProgram} actions={actions({ takeOff })} />);
    const button = screen.getByRole('button', { name: takeOffLabel('Athlete One') });
    fireEvent.click(button);
    await waitFor(() => expect(alerts()).toEqual([takeOffFailedText('Athlete One')]));
    expect(document.activeElement).toBe(button);
    for (const name of ['Athlete One', 'Athlete Two']) {
      const each = screen.getByRole('button', { name: takeOffLabel(name) });
      expect(each.getAttribute('aria-disabled')).toBeNull();
    }
  });

  it('🔴 a Take off answered not_found is a stale page: it refreshes and says so, never "Try again"', async () => {
    const takeOff = vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.not_found });
    render(<ProgramScreen program={familyProgram} actions={actions({ takeOff })} />);
    fireEvent.click(screen.getByRole('button', { name: takeOffLabel('Athlete One') }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(BUILDER_COPY.takeOffStale),
    );
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(alerts()).toEqual([]);
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 2, name: BUILDER_COPY.whosOnIt }),
    );
  });

  it('each name under "Who’s on it" links to the athlete’s day page (15)', () => {
    render(<ProgramScreen program={familyProgram} actions={actions()} />);
    const who = section(BUILDER_COPY.whosOnIt);
    for (const athlete of familyProgram.athletes) {
      const link = within(who).getByRole('link', { name: athlete.name });
      expect(link.getAttribute('href')).toBe(athletePath(athlete.profilePublicId));
      // 44px wide for a one-letter name: the wrap class's min-w-0 must not win the class merge.
      expect(link.classList.contains('min-w-11')).toBe(true);
      expect(link.classList.contains('min-w-0')).toBe(false);
    }
  });

  it('🔴 arriving from a workout’s Save: focus on the Workouts heading, and the bar says it (7b-ii)', async () => {
    noteArrival(familyProgram.programPublicId, workoutSavedText('Heavy A'));
    render(<ProgramScreen program={familyProgram} actions={actions()} />);
    const heading = screen.getByRole('heading', { level: 2, name: BUILDER_COPY.workouts });
    expect(document.activeElement).toBe(heading);
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(workoutSavedText('Heavy A')),
    );
    // Taken once: the same page opened again moves nothing.
    cleanup();
    render(<ProgramScreen program={familyProgram} actions={actions()} />);
    expect(document.activeElement).toBe(document.body);
  });

  it('a message left for another program is not taken by this one', () => {
    noteArrival(adultProgramWithCopy.programPublicId, workoutSavedText('Heavy A'));
    render(<ProgramScreen program={familyProgram} actions={actions()} />);
    expect(document.activeElement).toBe(document.body);
    expect(takeArrival(adultProgramWithCopy.programPublicId)).toBe(workoutSavedText('Heavy A'));
  });

  it('Rename: a stacked form with the counter up to PROGRAM_NAME_MAX; Save returns to the heading', async () => {
    const renameProgram = vi.fn().mockResolvedValue({ ok: true });
    render(<ProgramScreen program={familyProgram} actions={actions({ renameProgram })} />);
    fireEvent.click(screen.getByRole('button', { name: renameLabel(familyProgram.name) }));
    const field = screen.getByLabelText(BUILDER_COPY.programName) as HTMLInputElement;
    expect(field.value).toBe(familyProgram.name);
    expect(field.maxLength).toBe(PROGRAM_NAME_MAX);
    // Enter saves, so a phone's key must not read "done".
    expect(field.getAttribute('enterkeyhint')).toBe('go');
    expect(document.getElementById(field.getAttribute('aria-describedby')!)!.textContent).toBe(
      `${familyProgram.name.length}/${PROGRAM_NAME_MAX}`,
    );
    // Still one <h1> while the form is open.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    fireEvent.change(field, { target: { value: 'Winter program' } });
    fireEvent.click(screen.getByRole('button', { name: BUILDER_COPY.save }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(BUILDER_COPY.renamed));
    expect(renameProgram).toHaveBeenCalledWith({
      programPublicId: familyProgram.programPublicId,
      name: 'Winter program',
    });
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: renameLabel(familyProgram.name) }),
      ),
    );
  });

  it('Rename refused: the form stays, says why, and focuses the field; Escape cancels', async () => {
    const renameProgram = vi
      .fn()
      .mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.name_taken });
    render(<ProgramScreen program={familyProgram} actions={actions({ renameProgram })} />);
    fireEvent.click(screen.getByRole('button', { name: renameLabel(familyProgram.name) }));
    const field = screen.getByLabelText(BUILDER_COPY.programName);
    fireEvent.change(field, { target: { value: 'Stretching' } });
    fireEvent.click(screen.getByRole('button', { name: BUILDER_COPY.save }));
    await waitFor(() => expect(alerts()).toEqual([nameRefusal(PROGRAM_REFUSAL.name_taken)]));
    expect(document.activeElement).toBe(field);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByLabelText(BUILDER_COPY.programName)).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(familyProgram.name);
  });
  it('Rename with the name unchanged closes without a call or a message', async () => {
    const renameProgram = vi.fn();
    render(<ProgramScreen program={familyProgram} actions={actions({ renameProgram })} />);
    fireEvent.click(screen.getByRole('button', { name: renameLabel(familyProgram.name) }));
    fireEvent.change(screen.getByLabelText(BUILDER_COPY.programName), {
      target: { value: `  ${familyProgram.name} ` },
    });
    fireEvent.click(screen.getByRole('button', { name: BUILDER_COPY.save }));
    expect(screen.queryByLabelText(BUILDER_COPY.programName)).toBeNull();
    expect(renameProgram).not.toHaveBeenCalled();
    // The status line is set a frame after it is cleared, so look after that frame.
    await frames();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('opening Rename clears the status line', async () => {
    const takeOff = vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.retry });
    render(<ProgramScreen program={familyProgram} actions={actions({ takeOff })} />);
    fireEvent.click(screen.getByRole('button', { name: takeOffLabel('Athlete One') }));
    await waitFor(() => expect(alerts()).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: renameLabel(familyProgram.name) }));
    expect(alerts()).toEqual([]);
  });

  it('the same message twice is cleared, then said again', async () => {
    const takeOff = vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.retry });
    render(<ProgramScreen program={familyProgram} actions={actions({ takeOff })} />);
    const button = screen.getByRole('button', { name: takeOffLabel('Athlete One') });
    // By hand: on a busy machine a real frame can land before React renders the clear, and the
    // cleared line is then never on the page to be seen.
    const flush = manualFrames();
    try {
      for (let time = 1; time <= 2; time++) {
        await act(async () => void fireEvent.click(button));
        expect(takeOff).toHaveBeenCalledTimes(time);
        expect(alerts()).toEqual([]);
        flush();
        expect(alerts()).toEqual([takeOffFailedText('Athlete One')]);
      }
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('a rename answer that arrives after Cancel is dropped', async () => {
    let answer!: (result: { ok: false; reason: 'name_taken' }) => void;
    const renameProgram = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    render(
      <ProgramScreen
        program={familyProgram}
        actions={actions({ renameProgram: renameProgram as ProgramActions['renameProgram'] })}
      />,
    );
    const open = () =>
      fireEvent.click(screen.getByRole('button', { name: renameLabel(familyProgram.name) }));
    open();
    fireEvent.change(screen.getByLabelText(BUILDER_COPY.programName), {
      target: { value: 'Stretching' },
    });
    fireEvent.click(screen.getByRole('button', { name: BUILDER_COPY.save }));
    expect(screen.getByRole('button', { name: SAVING_LABEL }).getAttribute('aria-disabled')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: BUILDER_COPY.cancel }));
    // Answered after the reopen, so only the attempt counter can keep it off the new form.
    open();
    answer({ ok: false, reason: 'name_taken' });
    await frames();
    const field = screen.getByLabelText(BUILDER_COPY.programName);
    expect(alerts()).toEqual([]);
    expect(field.getAttribute('aria-invalid')).toBeNull();
    expect((field as HTMLInputElement).value).toBe(familyProgram.name);
  });

  it('a Take off answer that lands while Rename is open leaves focus in the name field', async () => {
    let answer!: (result: { ok: true; lastDay: string | null }) => void;
    const takeOff = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    render(
      <ProgramScreen
        program={familyProgram}
        actions={actions({ takeOff: takeOff as ProgramActions['takeOff'] })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: takeOffLabel('Athlete Two') }));
    fireEvent.click(screen.getByRole('button', { name: renameLabel(familyProgram.name) }));
    const field = screen.getByLabelText(BUILDER_COPY.programName);
    expect(document.activeElement).toBe(field);
    answer({ ok: true, lastDay: familyProgram.today });
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        takenOffText('Athlete Two', familyProgram.name, true),
      ),
    );
    expect(document.activeElement).toBe(field);
  });

  it('a Take off that kept focus on its button moves it to the row (a real tap focuses)', async () => {
    const takeOff = vi.fn().mockResolvedValue({ ok: true, lastDay: familyProgram.today });
    render(<ProgramScreen program={familyProgram} actions={actions({ takeOff })} />);
    const button = screen.getByRole('button', { name: takeOffLabel('Athlete Two') });
    button.focus();
    fireEvent.click(button);
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        takenOffText('Athlete Two', familyProgram.name, true),
      ),
    );
    expect(document.activeElement).toBe(screen.getByText('Athlete Two').parentElement);
  });

  it('a failed Take off that lands while Rename is open leaves focus in the name field', async () => {
    let answer!: (result: { ok: false; reason: 'retry' }) => void;
    const takeOff = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    render(
      <ProgramScreen
        program={familyProgram}
        actions={actions({ takeOff: takeOff as ProgramActions['takeOff'] })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: takeOffLabel('Athlete Two') }));
    fireEvent.click(screen.getByRole('button', { name: renameLabel(familyProgram.name) }));
    const field = screen.getByLabelText(BUILDER_COPY.programName);
    answer({ ok: false, reason: PROGRAM_REFUSAL.retry });
    await waitFor(() => expect(alerts()).toEqual([takeOffFailedText('Athlete Two')]));
    expect(document.activeElement).toBe(field);
  });
});

describe('Move back after a move (BETA1-G1 P2b)', () => {
  const VIEW = PENDING_PROGRAM_VIEW_FIXTURES['occurrences-two-programs'] as ProgramView;
  const TODAY = VIEW.today;
  const TOMORROW = addDays(TODAY, 1);
  const [ONE, TWO] = VIEW.athletes as [
    ProgramView['athletes'][number],
    ProgramView['athletes'][number],
  ];
  /** Athlete One's Conditioning, first due Thursday, already moved onto today: a plain Move back. */
  const conditioning = ONE.occurrences!.find(
    (o) => o.name === 'Conditioning' && o.onDay === TODAY,
  )!;
  const heavyB = (athlete = ONE) =>
    athlete.occurrences!.find((o) => o.name === 'Heavy B' && o.onDay === TODAY)!;

  beforeEach(() => {
    // The sheet pops its history entry on close; in jsdom that popstate would land in the next test.
    window.history.replaceState(null, '');
    vi.spyOn(window.history, 'back').mockImplementation(() => {});
  });
  afterEach(() => vi.useRealTimers());

  /** The view with one athlete's list changed. */
  function withList(
    view: ProgramView,
    athlete: string,
    change: (list: Occurrence[]) => Occurrence[],
  ): ProgramView {
    return {
      ...view,
      athletes: view.athletes.map((a) =>
        a.profilePublicId === athlete ? { ...a, occurrences: change([...a.occurrences!]) } : a,
      ),
    };
  }
  /** The re-read after Heavy B's first move today → tomorrow, with or without the flag. */
  const reRead = (flag: boolean, athlete = ONE, view = VIEW) =>
    withList(view, athlete.profilePublicId, (list) =>
      list.map((o) =>
        o === heavyB(athlete) ||
        (o.workoutPublicId === heavyB(athlete).workoutPublicId && o.firstDueDay === TODAY)
          ? {
              ...o,
              onDay: TOMORROW,
              fromDay: TODAY,
              ...(flag ? { canMoveBack: true as const } : {}),
            }
          : o,
      ),
    );

  /** The page over a view the test can replace (a re-read), with a stubbed `moveWorkout`. */
  function page(
    answers: Array<MoveWorkoutResult | Promise<MoveWorkoutResult> | Error>,
    view = VIEW,
  ) {
    const calls: MoveWorkout[] = [];
    // Put on's sheet is the dialog a move's line can land behind.
    const putOn = vi.fn().mockResolvedValue({ ok: true });
    const moveWorkout = vi.fn(async (input: MoveWorkout) => {
      calls.push(input);
      const next = answers.shift();
      if (!next) throw new Error('no answer queued');
      if (next instanceof Error) throw next;
      return next;
    });
    let setView!: (view: ProgramView) => void;
    function Harness() {
      const [current, set] = useState(view);
      setView = set;
      return <ProgramScreen program={current} actions={actions({ moveWorkout, putOn })} />;
    }
    render(<Harness />);
    return { calls, putOn, reread: (next: ProgramView) => act(() => setView(next)) };
  }

  const trigger = (name = ONE.name) => screen.getByRole('button', { name: moveADayLabel(name) });
  /** Move one workout through the sheet, as a parent does. */
  async function moveVia(name: string, day: string, workout: string, to: string) {
    fireEvent.click(trigger(name));
    const sheet = screen.getByRole('dialog', { name: moveSheetTitle({ name }) });
    fireEvent.click(
      within(within(sheet).getByRole('group', { name: MOVE_SHEET_COPY.which })).getByRole('radio', {
        name: whichLabel(day, TODAY, workout),
      }),
    );
    fireEvent.click(
      within(within(sheet).getByRole('group', { name: MOVE_SHEET_COPY.to })).getByRole('radio', {
        name: moveDayLabel(to, TODAY),
      }),
    );
    fireEvent.click(within(sheet).getByRole('button', { name: /^Move to/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Focus back on the trigger (or the heading, after a stale answer) is when `onDone` runs.
    await waitFor(() => expect([trigger(name), heading()]).toContain(document.activeElement));
  }
  const status = () => screen.getByRole('status').textContent;
  const moveBack = () =>
    screen.queryByRole('button', { name: /^(Move back|Moving back|Move to|Moving to) / });
  const heading = () => screen.getByRole('heading', { name: BUILDER_COPY.whosOnIt });
  const said = (athlete: { name: string }, workout: string, from: string, to: SaidDay) => ({
    name: athlete.name,
    workout,
    from,
    to,
    past: false,
  });
  const withPointer = (line: string, label: string = MOVE_BACK_COPY.moveBack) =>
    `${line} ${atTheBottomText(label)}`;
  /** A plain move: Conditioning today → tomorrow; Move back offers today at once. */
  async function plainMove(answers: Parameters<typeof page>[0]) {
    const out = page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }, ...answers]);
    await moveVia(ONE.name, TODAY, 'Conditioning', TOMORROW);
    await waitFor(() =>
      expect(status()).toBe(
        withPointer(movedLineText(said(ONE, 'Conditioning', 'today', 'tomorrow'))),
      ),
    );
    return out;
  }

  it('a plain move: the line names who and both days, with Move back; a tap puts it back', async () => {
    const region = () => screen.getByRole('status');
    const { calls } = page([
      { ok: true, fromDay: TODAY, toDay: TOMORROW },
      { ok: true, fromDay: TOMORROW, toDay: TODAY },
    ]);
    const before = region();
    await moveVia(ONE.name, TODAY, 'Conditioning', TOMORROW);
    await waitFor(() =>
      expect(status()).toBe(
        withPointer(movedLineText(said(ONE, 'Conditioning', 'today', 'tomorrow'))),
      ),
    );
    // The live region is the same node once the action appears (UX2 S1).
    expect(region()).toBe(before);
    expect(moveBack()!.getAttribute('aria-label')).toBe(
      moveBackName('today', { name: ONE.name, workout: 'Conditioning' }),
    );
    expect(moveBack()!.textContent).toBe(MOVE_BACK_COPY.moveBack);
    // The sheet's own move refreshed; only Move back's answer counts from here (C-2).
    refresh.mockClear();
    fireEvent.click(moveBack()!);
    await waitFor(() =>
      expect(status()).toBe(backOnText(said(ONE, 'Conditioning', 'tomorrow', 'today'))),
    );
    expect(moveBack()).toBeNull();
    expect(document.activeElement).toBe(trigger());
    expect(refresh).toHaveBeenCalled();
    // A plain moveWorkout to the day it left, no reason, under a clientId of its own.
    expect(calls[1]).toEqual({
      clientId: expect.any(String),
      profilePublicId: ONE.profilePublicId,
      workoutPublicId: conditioning.workoutPublicId,
      firstDueDay: conditioning.firstDueDay,
      toDay: TODAY,
    });
    expect(calls[1]!.clientId).not.toBe(calls[0]!.clientId);
  });

  it('a first move: no line until the re-read, then the line with Move back', async () => {
    const { reread } = page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
    await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
    await frames();
    expect(status()).toBe('');
    expect(moveBack()).toBeNull();
    reread(reRead(true));
    await waitFor(() =>
      expect(status()).toBe(withPointer(movedLineText(said(ONE, 'Heavy B', 'today', 'tomorrow')))),
    );
    expect(moveBack()).toBeTruthy();
  });

  it('a first move whose re-read lacks the flag: the P2a way back, no button', async () => {
    const { reread } = page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
    await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
    reread(reRead(false));
    await waitFor(() =>
      expect(status()).toBe(movedNoBackText(said(ONE, 'Heavy B', 'today', 'tomorrow'))),
    );
    expect(moveBack()).toBeNull();
  });

  it('a first move with no re-read: after the wait, the P2a way back, no button', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
    await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
    await frames();
    expect(status()).toBe('');
    act(() => vi.advanceTimersByTime(MOVE_BACK_WAIT_MS));
    await waitFor(() =>
      expect(status()).toBe(movedNoBackText(said(ONE, 'Heavy B', 'today', 'tomorrow'))),
    );
    expect(moveBack()).toBeNull();
  });

  it('two athletes with the same workout: the line and the button name whose', async () => {
    const { reread } = page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
    await moveVia(TWO.name, TODAY, 'Heavy B', TOMORROW);
    reread(reRead(true, TWO));
    await waitFor(() =>
      expect(status()).toBe(withPointer(movedLineText(said(TWO, 'Heavy B', 'today', 'tomorrow')))),
    );
    expect(moveBack()!.getAttribute('aria-label')).toBe(
      moveBackName('today', { name: TWO.name, workout: 'Heavy B' }),
    );
  });

  it('retry, and a throw: the same button, focused, and the same clientId', async () => {
    const { calls } = await plainMove([
      { ok: false, reason: PROGRAM_REFUSAL.retry },
      new Error('offline'),
      { ok: true, fromDay: TOMORROW, toDay: TODAY },
    ]);
    const node = moveBack()!;
    node.focus();
    fireEvent.click(node);
    await waitFor(() =>
      expect(alerts()).toEqual([
        moveBackFailedText({ name: ONE.name, workout: 'Conditioning', to: 'today' }, false),
      ]),
    );
    await frames();
    expect(moveBack()).toBe(node);
    expect(document.activeElement).toBe(node);
    fireEvent.click(node);
    await waitFor(() => expect(calls.length).toBe(3));
    await frames();
    expect(moveBack()).toBe(node);
    fireEvent.click(node);
    await waitFor(() =>
      expect(status()).toBe(backOnText(said(ONE, 'Conditioning', 'tomorrow', 'today'))),
    );
    expect(new Set(calls.slice(1).map((c) => c.clientId)).size).toBe(1);
    expect(calls[2]).toEqual(calls[1]);
  });

  it('ok with nothing to do (moved back elsewhere first): says so, refreshes, focus on Move a day', async () => {
    await plainMove([{ ok: true, fromDay: TODAY, toDay: TODAY }]);
    refresh.mockClear();
    const node = moveBack()!;
    node.focus();
    fireEvent.click(node);
    await waitFor(() =>
      expect(status()).toBe(
        backElsewhereText(
          { name: ONE.name, workout: 'Conditioning', to: 'today', past: false },
          false,
        ),
      ),
    );
    expect(moveBack()).toBeNull();
    expect(document.activeElement).toBe(trigger());
    expect(refresh).toHaveBeenCalled();
  });

  const refusalContext = {
    name: ONE.name,
    workout: 'Conditioning',
    to: 'today',
    past: false,
    kept: 'set for tomorrow',
  } as const;
  it.each([
    ['limit_reached', MOVE_BACK_REFUSAL_COPY.limit_reached(refusalContext), false],
    ['already_on_day', MOVE_BACK_REFUSAL_COPY.already_on_day(refusalContext), false],
  ] as const)(
    '%s: an alert, no button, focus on the row’s Move a day',
    async (reason, line, refreshes) => {
      await plainMove([{ ok: false, reason }]);
      // The sheet's own move refreshed; only Move back's answer counts here.
      refresh.mockClear();
      const node = moveBack()!;
      node.focus();
      fireEvent.click(node);
      await waitFor(() => expect(alerts()).toEqual([line]));
      expect(moveBack()).toBeNull();
      expect(document.activeElement).toBe(trigger());
      expect(refresh.mock.calls.length > 0).toBe(refreshes);
    },
  );

  it('a stale refusal: its line, focus on the section heading, and a reload', async () => {
    await plainMove([{ ok: false, reason: PROGRAM_REFUSAL.not_found }]);
    refresh.mockClear();
    const node = moveBack()!;
    node.focus();
    fireEvent.click(node);
    const line = MOVE_REFUSAL_COPY.not_found({ ...refusalContext, home: false }).line;
    await waitFor(() => expect(status()).toBe(line));
    expect(moveBack()).toBeNull();
    expect(document.activeElement).toBe(heading());
    expect(refresh).toHaveBeenCalled();
  });

  it('a Move back home that is not due there any more: its alert, and a reload', async () => {
    const { reread } = page([
      { ok: true, fromDay: TODAY, toDay: TOMORROW },
      { ok: false, reason: PROGRAM_REFUSAL.not_scheduled },
    ]);
    await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
    reread(reRead(true));
    await waitFor(() => expect(moveBack()).toBeTruthy());
    refresh.mockClear();
    moveBack()!.focus();
    fireEvent.click(moveBack()!);
    await waitFor(() =>
      expect(alerts()).toEqual([
        MOVE_BACK_REFUSAL_COPY.not_scheduled({ ...refusalContext, workout: 'Heavy B' }),
      ]),
    );
    expect(document.activeElement).toBe(trigger());
    expect(refresh).toHaveBeenCalled();
  });

  it('any other report removes the button', async () => {
    await plainMove([{ ok: false, reason: PROGRAM_REFUSAL.not_found }]);
    expect(moveBack()).toBeTruthy();
    // A second move, refused as stale: its line has no action, so the button goes.
    await moveVia(TWO.name, TODAY, 'Heavy B', TOMORROW);
    await waitFor(() =>
      expect(status()).toBe(
        MOVE_REFUSAL_COPY.not_found({
          name: TWO.name,
          workout: 'Heavy B',
          to: 'tomorrow',
          kept: 'set for today',
          home: false,
        }).line,
      ),
    );
    expect(moveBack()).toBeNull();
  });

  it('a late answer, after a newer move, refreshes and says nothing', async () => {
    let answer: (r: MoveWorkoutResult) => void = () => {};
    const late = new Promise<MoveWorkoutResult>((resolve) => (answer = resolve));
    const { reread } = await plainMove([late, { ok: true, fromDay: TODAY, toDay: TOMORROW }]);
    fireEvent.click(moveBack()!);
    await moveVia(TWO.name, TODAY, 'Heavy B', TOMORROW);
    reread(reRead(true, TWO));
    const newer = withPointer(movedLineText(said(TWO, 'Heavy B', 'today', 'tomorrow')));
    await waitFor(() => expect(status()).toBe(newer));
    refresh.mockClear();
    await act(async () => answer({ ok: true, fromDay: TOMORROW, toDay: TODAY }));
    await frames();
    expect(status()).toBe(newer);
    expect(refresh).toHaveBeenCalled();
  });

  it('a first move clears an earlier move’s button at once, and while it waits', async () => {
    await plainMove([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
    expect(moveBack()).toBeTruthy();
    await moveVia(TWO.name, TODAY, 'Heavy B', TOMORROW);
    // Once the sheet hands back (`onDone`), before any re-read.
    await waitFor(() => expect(moveBack()).toBeNull());
    await frames();
    expect(status()).toBe('');
  });

  it('a waiting line is dropped when anything else is said first', async () => {
    const { reread } = page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
    await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
    // Something said from outside Move a day during the wait: Rename clears the bar (C-1).
    fireEvent.click(screen.getByRole('button', { name: renameLabel(VIEW.name) }));
    reread(reRead(true));
    await frames();
    expect(status()).toBe('');
    expect(moveBack()).toBeNull();
  });

  it('a waiting line is not said once Move a day is opened again', async () => {
    const { reread } = page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
    await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
    fireEvent.click(trigger());
    reread(reRead(true));
    await frames();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await frames();
    expect(status()).toBe('');
    expect(moveBack()).toBeNull();
  });

  it('after a Move back home, the re-read never re-says the first move’s line', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { reread } = page([
      { ok: true, fromDay: TODAY, toDay: TOMORROW },
      { ok: true, fromDay: TOMORROW, toDay: TODAY },
    ]);
    await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
    reread(reRead(true));
    await waitFor(() => expect(moveBack()).toBeTruthy());
    fireEvent.click(moveBack()!);
    const back = backOnText(said(ONE, 'Heavy B', 'tomorrow', 'today'));
    await waitFor(() => expect(status()).toBe(back));
    // The re-read after it: Heavy B home, with no fromDay, which reads as `wait`, then `no`.
    reread(VIEW);
    act(() => vi.advanceTimersByTime(MOVE_BACK_WAIT_MS));
    await frames();
    expect(status()).toBe(back);
  });

  it('a move home from the sheet: "back on", and the button says where it goes', async () => {
    const moved = reRead(true);
    const { calls } = page(
      [
        { ok: true, fromDay: TOMORROW, toDay: TODAY },
        { ok: true, fromDay: TODAY, toDay: TOMORROW },
      ],
      moved,
    );
    await moveVia(ONE.name, TOMORROW, 'Heavy B', TODAY);
    await waitFor(() =>
      expect(status()).toBe(
        withPointer(
          backOnText(said(ONE, 'Heavy B', 'tomorrow', 'today')),
          moveToLabel(TOMORROW, TODAY),
        ),
      ),
    );
    expect(moveBack()!.textContent).toBe(moveToLabel(TOMORROW, TODAY));
    fireEvent.click(moveBack()!);
    await waitFor(() => expect(calls.length).toBe(2));
    expect(calls[1]).toMatchObject({ firstDueDay: TODAY, toDay: TOMORROW });
  });

  it('a move home from the sheet, its Move to refused for a retry: the alert says "to", not "back to"', async () => {
    page(
      [
        { ok: true, fromDay: TOMORROW, toDay: TODAY },
        { ok: false, reason: PROGRAM_REFUSAL.retry },
      ],
      reRead(true),
    );
    await moveVia(ONE.name, TOMORROW, 'Heavy B', TODAY);
    await waitFor(() => expect(moveBack()).toBeTruthy());
    const node = moveBack()!;
    node.focus();
    fireEvent.click(node);
    await waitFor(() =>
      expect(alerts()).toEqual([
        moveBackFailedText({ name: ONE.name, workout: 'Heavy B', to: 'tomorrow' }, true),
      ]),
    );
    expect(alerts()[0]).not.toContain('back to');
    expect(moveBack()).toBe(node);
  });

  it('a move home from the sheet, its Move to already done elsewhere: "already", not "already back"', async () => {
    page(
      [
        { ok: true, fromDay: TOMORROW, toDay: TODAY },
        { ok: true, fromDay: TOMORROW, toDay: TOMORROW },
      ],
      reRead(true),
    );
    await moveVia(ONE.name, TOMORROW, 'Heavy B', TODAY);
    await waitFor(() => expect(moveBack()).toBeTruthy());
    moveBack()!.focus();
    fireEvent.click(moveBack()!);
    await waitFor(() =>
      expect(status()).toBe(
        backElsewhereText(
          { name: ONE.name, workout: 'Heavy B', to: 'tomorrow', past: false },
          true,
        ),
      ),
    );
    expect(status()).not.toContain('back');
    expect(moveBack()).toBeNull();
  });

  /**
   * The sheet offers today and later only. One way this page's Move back still goes to a day before
   * today: midnight falls between the move and the re-read that offers it (`today` is the read's).
   */
  describe('past midnight: the day it goes back to is yesterday', () => {
    /** The re-read the day after `view`, simplified: a real one keeps the last 7 days' missed workouts. */
    const nextDay = (view: ProgramView): ProgramView => ({
      ...view,
      today: TOMORROW,
      athletes: view.athletes.map((a) => ({
        ...a,
        occurrences: a.occurrences!.filter((o) => o.onDay >= TOMORROW),
      })),
    });
    /** Heavy B moved today → tomorrow, then the next day's re-read, and its Move back tapped. */
    async function moveBackToYesterday(answer: MoveWorkoutResult) {
      const { calls, reread } = page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }, answer]);
      await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
      reread(nextDay(reRead(true)));
      await waitFor(() =>
        expect(moveBack()?.getAttribute('aria-label')).toBe(
          moveBackName('yesterday', { name: ONE.name, workout: 'Heavy B' }),
        ),
      );
      fireEvent.click(moveBack()!);
      await waitFor(() => expect(calls.at(-1)).toMatchObject({ toDay: TODAY }));
    }
    const past = { name: ONE.name, workout: 'Heavy B', to: 'yesterday', past: true } as const;

    it('Move back’s success', async () => {
      await moveBackToYesterday({ ok: true, fromDay: TOMORROW, toDay: TODAY });
      await waitFor(() => expect(status()).toBe(backOnText({ ...past, from: 'today' })));
    });

    it('Move back found it already there', async () => {
      await moveBackToYesterday({ ok: true, fromDay: TODAY, toDay: TODAY });
      await waitFor(() => expect(status()).toBe(backElsewhereText(past, false)));
    });

    it('Move back refused: it is not due there any more', async () => {
      await moveBackToYesterday({ ok: false, reason: PROGRAM_REFUSAL.not_scheduled });
      await waitFor(() =>
        expect(alerts()).toEqual([
          MOVE_BACK_REFUSAL_COPY.not_scheduled({ ...past, kept: 'set for today' }),
        ]),
      );
    });

    it('a move home still sending at midnight', async () => {
      let answer: (r: MoveWorkoutResult) => void = () => {};
      const late = new Promise<MoveWorkoutResult>((resolve) => (answer = resolve));
      const { calls, reread } = page([late], reRead(true));
      const moved = moveVia(ONE.name, TOMORROW, 'Heavy B', TODAY);
      await waitFor(() => expect(calls.length).toBe(1));
      reread(nextDay(reRead(true)));
      await act(async () => answer({ ok: true, fromDay: TOMORROW, toDay: TODAY }));
      await moved;
      await waitFor(() =>
        expect(status()).toBe(
          withPointer(backOnText({ ...past, from: 'today' }), moveToLabel(TOMORROW, TOMORROW)),
        ),
      );
    });
  });

  describe('never behind a dialog: held until it closes and focus is back', () => {
    const putOnTrigger = () => screen.getByRole('button', { name: PUT_ON_COPY.open });
    const putOnSheet = () => screen.getByRole('dialog', { name: putOnTitle(VIEW.name) });
    const openPutOn = () => {
      putOnTrigger().focus();
      fireEvent.click(putOnTrigger());
      expect(putOnSheet()).toBeTruthy();
    };
    /** The bar's own line (the open sheet has a status region of its own). */
    const barStatus = () =>
      document.querySelector('[data-status-bar] [role="status"]')?.textContent ?? '';
    async function cancelPutOn() {
      fireEvent.click(within(putOnSheet()).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(document.activeElement).toBe(putOnTrigger()));
    }
    /** Puts the first candidate not on it on, which says Put on's own line once focus is back. */
    async function startSomeoneInPutOn({ saysItsLine = true } = {}) {
      const who = VIEW.candidates.find((c) => !c.on)!;
      fireEvent.click(within(putOnSheet()).getByRole('checkbox', { name: new RegExp(who.name) }));
      fireEvent.click(within(putOnSheet()).getByRole('button', { name: startLabel(1, VIEW.name) }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      if (saysItsLine) await waitFor(() => expect(status()).toMatch(who.name));
    }
    /** A Move back whose answer the test gives later, tapped after a plain move. */
    async function moveBackInFlight(after: Parameters<typeof page>[0] = []) {
      let answer: (r: MoveWorkoutResult) => void = () => {};
      const late = new Promise<MoveWorkoutResult>((resolve) => (answer = resolve));
      const out = await plainMove([late, ...after]);
      const node = moveBack()!;
      node.focus();
      fireEvent.click(node);
      return { ...out, node, answer: (r: MoveWorkoutResult) => act(async () => answer(r)) };
    }

    it('a first move’s line re-read while Put on is open: nothing until it closes, then the line', async () => {
      const { reread } = page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
      await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
      openPutOn();
      reread(reRead(true));
      await frames();
      expect(barStatus()).toBe('');
      await cancelPutOn();
      await waitFor(() =>
        expect(status()).toBe(
          withPointer(movedLineText(said(ONE, 'Heavy B', 'today', 'tomorrow'))),
        ),
      );
      expect(moveBack()).toBeTruthy();
      // Focus stays where the sheet returned it.
      expect(document.activeElement).toBe(putOnTrigger());
    });

    it('a first move’s line held behind Put on is dropped when Put on says its own', async () => {
      const { reread, putOn } = page([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
      await moveVia(ONE.name, TODAY, 'Heavy B', TOMORROW);
      openPutOn();
      reread(reRead(true));
      await frames();
      await startSomeoneInPutOn();
      expect(putOn).toHaveBeenCalled();
      const putOnLine = status();
      await frames();
      expect(status()).toBe(putOnLine);
      expect(moveBack()).toBeNull();
    });

    it('a Move back success behind Put on: the reload at once, the line after Cancel, focus left alone', async () => {
      const { answer } = await moveBackInFlight();
      openPutOn();
      refresh.mockClear();
      await answer({ ok: true, fromDay: TOMORROW, toDay: TODAY });
      expect(refresh).toHaveBeenCalled();
      await frames();
      // Behind the sheet the bar is unchanged: the old line, its button out of reach.
      expect(barStatus()).toBe(
        withPointer(movedLineText(said(ONE, 'Conditioning', 'today', 'tomorrow'))),
      );
      await cancelPutOn();
      await waitFor(() =>
        expect(status()).toBe(backOnText(said(ONE, 'Conditioning', 'tomorrow', 'today'))),
      );
      expect(moveBack()).toBeNull();
      expect(document.activeElement).toBe(putOnTrigger());
    });

    it('a Move back success behind Put on is dropped when Put on says its own line', async () => {
      const { answer } = await moveBackInFlight();
      openPutOn();
      await answer({ ok: true, fromDay: TOMORROW, toDay: TODAY });
      await startSomeoneInPutOn();
      const putOnLine = status();
      await frames();
      expect(status()).toBe(putOnLine);
      expect(alerts()).toEqual([]);
    });

    it('a Move back refusal behind Put on is still said, and replaces Put on’s own line', async () => {
      const { answer } = await moveBackInFlight();
      openPutOn();
      await answer({ ok: false, reason: PROGRAM_REFUSAL.limit_reached });
      await startSomeoneInPutOn({ saysItsLine: false });
      await waitFor(() =>
        expect(alerts()).toEqual([MOVE_BACK_REFUSAL_COPY.limit_reached(refusalContext)]),
      );
      // The bar holds one line: the refusal replaces Put on's (who is on it shows in the list).
      expect(status()).toBe('');
      expect(moveBack()).toBeNull();
      // Focus stays where Put on left it (everyone is on it now, so its line), not on Move a day.
      expect(document.activeElement).toBe(screen.getByText(PUT_ON_COPY.everyoneOn));
    });

    it('a retry behind Put on: after Cancel, the alert says where the same button is', async () => {
      const { answer, node, calls } = await moveBackInFlight();
      openPutOn();
      await answer({ ok: false, reason: PROGRAM_REFUSAL.retry });
      await frames();
      expect(document.querySelector('[data-status-bar] [role="alert"]')?.textContent).toBe('');
      await cancelPutOn();
      await waitFor(() =>
        expect(alerts()).toEqual([
          moveBackFailedText(
            { name: ONE.name, workout: 'Conditioning', to: 'today' },
            false,
            MOVE_BACK_COPY.moveBack,
          ),
        ]),
      );
      expect(moveBack()).toBe(node);
      expect(document.activeElement).toBe(putOnTrigger());
      expect(calls.length).toBe(2);
    });

    it('a refusal held behind Move a day is said once it is cancelled, focus left on its trigger', async () => {
      const { answer } = await moveBackInFlight();
      fireEvent.click(trigger(TWO.name));
      await answer({ ok: false, reason: PROGRAM_REFUSAL.limit_reached });
      await frames();
      expect(alerts()).toEqual([]);
      const sheet = screen.getByRole('dialog', { name: moveSheetTitle({ name: TWO.name }) });
      fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() =>
        expect(alerts()).toEqual([MOVE_BACK_REFUSAL_COPY.limit_reached(refusalContext)]),
      );
      expect(document.activeElement).toBe(trigger(TWO.name));
    });

    it.each([PROGRAM_REFUSAL.limit_reached, PROGRAM_REFUSAL.retry] as const)(
      'a %s held behind Move a day says nothing once a newer move is made in it',
      async (reason) => {
        const { answer } = await moveBackInFlight([{ ok: true, fromDay: TODAY, toDay: TOMORROW }]);
        fireEvent.click(trigger(TWO.name));
        await answer({ ok: false, reason });
        const sheet = screen.getByRole('dialog', { name: moveSheetTitle({ name: TWO.name }) });
        fireEvent.click(
          within(within(sheet).getByRole('group', { name: MOVE_SHEET_COPY.which })).getByRole(
            'radio',
            { name: whichLabel(TODAY, TODAY, 'Heavy B') },
          ),
        );
        fireEvent.click(
          within(within(sheet).getByRole('group', { name: MOVE_SHEET_COPY.to })).getByRole(
            'radio',
            {
              name: moveDayLabel(TOMORROW, TODAY),
            },
          ),
        );
        fireEvent.click(within(sheet).getByRole('button', { name: /^Move to/ }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(trigger(TWO.name)));
        await frames();
        // A first move: the bar is cleared while it waits for the re-read; the old answer is not said.
        expect(alerts()).toEqual([]);
        expect(status()).toBe('');
      },
    );
  });

  it('each row lists this program’s moved workouts from today on, own day → day now', () => {
    render(<ProgramScreen program={VIEW} actions={actions({ moveWorkout: vi.fn() })} />);
    const rows = within(section(BUILDER_COPY.whosOnIt)).getAllByRole('list')[0]!;
    const [one, two] = within(rows)
      .getAllByRole('listitem', { name: undefined })
      .filter((li) => li.parentElement === rows) as [HTMLElement, HTMLElement];
    const parts = movedRowParts(conditioning);
    const moved = within(one).getByRole('list');
    expect(
      within(moved)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([`${parts.lead} →  to ${parts.now}`]);
    expect(within(moved).getByText('→').getAttribute('aria-hidden')).toBe('true');
    expect(within(moved).getByText('to').className).toBe('sr-only');
    expect(within(two).queryByRole('list')).toBeNull();
  });

  it('no list, and no Moved line, when the read has no occurrences', () => {
    render(<ProgramScreen program={familyProgram} actions={actions({ moveWorkout: vi.fn() })} />);
    expect(screen.queryByText(/^Moved:/)).toBeNull();
  });
});

describe('keepAboveBar: the focused control clears a bar that grew (P2b)', () => {
  afterEach(() => vi.restoreAllMocks());
  const rect = (el: HTMLElement, top: number, bottom: number) =>
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ top, bottom } as DOMRect);
  // The grown bar is at 500–600, stuck to the bottom of the screen.
  function setup(
    where: 'page' | 'bar' | 'dialog',
    [top, bottom]: [number, number] = [480, 540],
    reflow = false,
  ) {
    document.body.innerHTML = `<button id="page">x</button><div role="dialog"><button id="dialog">y</button></div><div id="bar"><button id="in-bar">z</button></div>`;
    const bar = document.getElementById('bar')!;
    rect(bar, 500, 600);
    const target = document.getElementById(where === 'bar' ? 'in-bar' : where)!;
    rect(target, top, bottom);
    target.focus();
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    keepAboveBar(bar, reflow);
    return scrollBy;
  }
  it('scrolls a covered control clear, with 8px to spare', () => {
    expect(setup('page')).toHaveBeenCalledWith(0, 48);
  });
  it('a control wholly behind the bar is lifted too (the page pushed it there, or the parent left it there)', () => {
    expect(setup('page', [540, 584])).toHaveBeenCalledWith(0, 92);
  });
  it('not for a control off screen below the bar: the parent scrolled away from it (UX-2)', () => {
    expect(setup('page', [600, 644])).not.toHaveBeenCalled();
    expect(setup('page', [700, 744])).not.toHaveBeenCalled();
    // A pixel of it on screen, behind the bar: lifted.
    expect(setup('page', [599, 643])).toHaveBeenCalledWith(0, 151);
  });
  it('after a reflow (a new width), a control below the screen is lifted: the zoom moved it there', () => {
    expect(setup('page', [700, 744], true)).toHaveBeenCalledWith(0, 252);
  });
  it('one taller than the space above the bar keeps its top 8px on screen', () => {
    // Clear of the bar would be 208 up, its top at -108.
    expect(setup('page', [100, 700])).toHaveBeenCalledWith(0, 92);
    expect(setup('page', [100, 700], true)).toHaveBeenCalledWith(0, 92);
    // The tallest that fits (484 in 500, 8 either side) is lifted clear of the bar.
    expect(setup('page', [100, 584])).toHaveBeenCalledWith(0, 92);
  });
  it('not for one whose top is already at or above the top of the screen', () => {
    expect(setup('page', [8, 700])).not.toHaveBeenCalled();
    expect(setup('page', [-40, 700])).not.toHaveBeenCalled();
  });
  it('not for a control above the bar', () => {
    expect(setup('page', [400, 500])).not.toHaveBeenCalled();
    expect(setup('page', [400, 500], true)).not.toHaveBeenCalled();
  });
  it('not for a control in the bar (Move back itself), nor in a dialog', () => {
    expect(setup('bar')).not.toHaveBeenCalled();
    expect(setup('dialog')).not.toHaveBeenCalled();
  });
  it('not for <body>', () => {
    const bar = document.createElement('div');
    document.body.replaceChildren(bar);
    (document.activeElement as HTMLElement | null)?.blur();
    // <body>'s bottom is the document's, below the bar's top: only the guard stops a scroll (C-6).
    rect(bar, 500, 600);
    rect(document.body, 0, 2000);
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    keepAboveBar(bar, true);
    expect(scrollBy).not.toHaveBeenCalled();
  });
});

describe('the program page lifts the focus when its bar grows, unless it is off screen (P2b, UX-2)', () => {
  let resized: () => void;
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  /**
   * The page with its bar at 500–600, 320 wide, measured once, and a link focused. `grow` raises
   * the bar's top to 460 (at a new width if given) and lets the observer see it.
   */
  function setup(linkTop: number) {
    render(<ProgramScreen program={familyProgram} actions={actions()} />);
    const bar = document.querySelector<HTMLElement>('[data-status-bar]')!;
    const box = { top: 500, bottom: 600, height: 100, width: 320 };
    vi.spyOn(bar, 'getBoundingClientRect').mockImplementation(() => ({ ...box }) as DOMRect);
    const link = screen.getAllByRole('link')[0]!;
    vi.spyOn(link, 'getBoundingClientRect').mockReturnValue({
      top: linkTop,
      bottom: linkTop + 44,
    } as DOMRect);
    resized();
    act(() => link.focus());
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const grow = (width = box.width) => {
      Object.assign(box, { top: 460, height: 140, width });
      resized();
    };
    return { scrollBy, grow };
  }
  it('a control the page pushed under the bar before it grew is lifted (a first move’s re-read)', () => {
    const { scrollBy, grow } = setup(520);
    grow();
    expect(scrollBy).toHaveBeenCalledWith(0, 564 - 460 + 8);
  });
  it('not one off screen below: the parent scrolled away from it', () => {
    const { scrollBy, grow } = setup(700);
    grow();
    expect(scrollBy).not.toHaveBeenCalled();
  });
  it('after a new width (a zoom, a turned phone), it is lifted wherever it fell', () => {
    const { scrollBy, grow } = setup(700);
    grow(300);
    expect(scrollBy).toHaveBeenCalledWith(0, 744 - 460 + 8);
  });
  it('never on the first measure', () => {
    render(<ProgramScreen program={familyProgram} actions={actions()} />);
    const bar = document.querySelector<HTMLElement>('[data-status-bar]')!;
    vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({
      top: 460,
      bottom: 600,
      height: 140,
      width: 320,
    } as DOMRect);
    const link = screen.getAllByRole('link')[0]!;
    vi.spyOn(link, 'getBoundingClientRect').mockReturnValue({ top: 520, bottom: 564 } as DOMRect);
    act(() => link.focus());
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    resized();
    expect(scrollBy).not.toHaveBeenCalled();
  });
});
