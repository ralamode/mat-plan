// @vitest-environment jsdom
import {
  addDays,
  MAX_MOVED_ONTO_DAY,
  MOVE_REASON,
  MOVE_REASON_LABELS,
  MOVE_WORKOUT_REFUSALS,
  PROGRAM_REFUSAL,
  type MoveWorkout,
  type MoveWorkoutResult,
  type Occurrence,
  type ProgramActions,
  type ProgramView,
} from '@mat-plan/shared';
import { fixtureIds } from '@mat-plan/shared/program/fixtures';
import {
  PENDING_PROGRAM_VIEW_FIXTURES,
  pendingProgramFacts,
} from '@mat-plan/shared/program/fixtures/pending';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

import { createFakeProgramActions, type FakeProgramState } from '@/app/design/program/fakes';
import { SHEET_COPY, sheetStatusId } from '@/components/ui/sheet';
import { AMEND_COPY } from '@/lib/constants';

import { BUILDER_COPY } from '../builder-text';
import {
  alreadyHasText,
  alreadyMovedText,
  onlyThisText,
  atTheBottomText,
  backOnText,
  hereNowText,
  lostDayHereText,
  lostDayText,
  lostWorkoutText,
  MOVE_BACK_COPY,
  MOVE_REFUSAL_COPY,
  MOVE_SHEET_COPY,
  moveActionText,
  moveADayLabel,
  moveDayLabel,
  keptDaySaid,
  moveDaySaid,
  movedFromText,
  movedLineText,
  moveSheetTitle,
  moveToLabel,
  notHereToMoveText,
  notListedYetText,
  nothingToMoveText,
  startedStaysText,
  whichLabel,
} from '../move-copy';
import { ProgramScreen } from '../program-screen';
import { moveToDays } from './move-day-model';
import { MoveDaySheet } from './move-day-sheet';

const FIXTURE = 'occurrences-two-programs';
const VIEW = PENDING_PROGRAM_VIEW_FIXTURES[FIXTURE] as ProgramView;
const TODAY = VIEW.today;
const TOMORROW = addDays(TODAY, 1);
const MONDAY = addDays(TODAY, 2);
const ONE = fixtureIds.athlete('a1');
const athleteOne = VIEW.athletes.find((a) => a.profilePublicId === ONE)!;
const NAME = athleteOne.name;

afterEach(() => {
  cleanup();
  refresh.mockClear();
});
beforeEach(() => {
  // The sheet pops its history entry on close; in jsdom that popstate would land in the next test.
  window.history.replaceState(null, '');
  vi.spyOn(window.history, 'back').mockImplementation(() => {});
});

/** The program page over the preview's fake, re-rendered from the fake's state after each write. */
function fakePage() {
  const seed: FakeProgramState = {
    programs: [],
    program: structuredClone(VIEW),
    items: [],
    facts: pendingProgramFacts(FIXTURE),
  };
  const calls: MoveWorkout[] = [];
  function Harness() {
    const [state, setState] = useState(seed);
    const [fake] = useState(() => createFakeProgramActions(seed, setState));
    const actions: ProgramActions = {
      ...fake.actions,
      moveWorkout: (input) => {
        calls.push(input);
        return fake.actions.moveWorkout(input);
      },
    };
    return <ProgramScreen program={state.program!} actions={actions} />;
  }
  render(<Harness />);
  return calls;
}

/** The program page with a stubbed `moveWorkout`, over a view. */
function stubPage(
  moveWorkout: ProgramActions['moveWorkout'],
  program: ProgramView = VIEW,
): ProgramActions {
  const actions: ProgramActions = {
    createProgram: vi.fn(),
    renameProgram: vi.fn(),
    saveWorkout: vi.fn(),
    saveWeek: vi.fn(),
    copyWorkout: vi.fn(),
    newItem: vi.fn(),
    moveWorkout,
  };
  render(<ProgramScreen program={program} actions={actions} />);
  return actions;
}

const trigger = (name = NAME) => screen.getByRole('button', { name: moveADayLabel(name) });
const open = (name = NAME) => fireEvent.click(trigger(name));
const dialog = () => screen.getByRole('dialog', { name: moveSheetTitle({ name: NAME }) });
const which = () => within(dialog()).getByRole('group', { name: MOVE_SHEET_COPY.which });
const moveTo = () => within(dialog()).getByRole('group', { name: MOVE_SHEET_COPY.to });
const pickWhich = (day: string, workout: string) =>
  fireEvent.click(within(which()).getByRole('radio', { name: whichLabel(day, TODAY, workout) }));
const toRadio = (day: string) =>
  within(moveTo()).getByRole('radio', { name: moveDayLabel(day, TODAY) });
const pickTo = (day: string) => fireEvent.click(toRadio(day));
const action = () => within(dialog()).getByRole('button', { name: /^(Move|Moving)/ });
const submit = () => fireEvent.click(action());
const status = () => screen.getByRole('status').textContent;
const reason = () =>
  within(dialog()).getByRole('combobox', { name: new RegExp(MOVE_SHEET_COPY.reason) });
const whoHeading = () => screen.getByRole('heading', { name: BUILDER_COPY.whosOnIt });
/** The line under a group's legend that repeats a loss's or a mark's line, hidden from screen readers. */
const lineIn = (group: HTMLElement) =>
  group.querySelector(':scope > p[aria-hidden="true"]')?.textContent ?? null;
/**
 * A loss's or a mark's line is said once (the footer's live region, or the sheet's own status with
 * no footer) and shown once more, under its group's legend, where focus lands.
 */
function said(line: string) {
  const regions = Array.from(dialog().querySelectorAll('[role="status"]'));
  expect(regions.filter((r) => r.textContent === line)).toHaveLength(1);
  const shown = Array.from(dialog().querySelectorAll('fieldset > p[aria-hidden="true"]'));
  expect(shown.filter((p) => p.textContent === line)).toHaveLength(1);
  return true;
}

describe('Move day, over the preview fake (BETA1-G1 P2a)', () => {
  it('lists the program from today: started is text, a moved entry says where from', () => {
    fakePage();
    open();
    expect(within(which()).getByText(startedStaysText('Morning habits'))).toBeTruthy();
    // Today's is text; a later one is a choice.
    expect(
      within(which()).queryByRole('radio', { name: whichLabel(TODAY, TODAY, 'Morning habits') }),
    ).toBeNull();
    expect(
      within(which()).getByRole('radio', { name: whichLabel(MONDAY, TODAY, 'Morning habits') }),
    ).toBeTruthy();
    // Conditioning, first due on Thursday, moved onto today with a reason.
    const conditioning = within(which()).getByRole('radio', {
      name: whichLabel(TODAY, TODAY, 'Conditioning'),
    });
    expect(conditioning.getAttribute('aria-describedby')).toBeTruthy();
    expect(within(which()).getByText(movedFromText(addDays(TODAY, -2), TODAY))).toBeTruthy();
    // Another program's workout (Stretching's) is not one of this program's entries.
    expect(within(which()).queryByRole('radio', { name: /Evening stretch/ })).toBeNull();
  });

  /** Athlete one's view with Heavy A (first due Monday) moved to Tuesday, its active move's from-day as given. */
  const heavyAOnTuesday = (fromDay: string | undefined) => {
    const heavyA = athleteOne.occurrences!.find((o) => o.name === 'Heavy A' && o.onDay === MONDAY)!;
    // Unmoved on the fixture, so it has no fromDay of its own to drop.
    expect(heavyA.fromDay).toBeUndefined();
    const moved: Occurrence = {
      ...heavyA,
      onDay: addDays(TODAY, 3),
      ...(fromDay ? { fromDay } : {}),
    };
    const occurrences = athleteOne.occurrences!.map((o) => (o === heavyA ? moved : o));
    return {
      ...VIEW,
      athletes: VIEW.athletes.map((a) => (a.profilePublicId === ONE ? { ...a, occurrences } : a)),
    } satisfies ProgramView;
  };
  /** The radio's description, read through its aria-describedby. */
  const describedAs = (radio: HTMLElement) =>
    document.getElementById(radio.getAttribute('aria-describedby') ?? '')?.textContent;

  it('a chained move (Mon → Tue → Wed → Tue) reads "moved from" its own day, the day the picked line names', () => {
    const tuesday = addDays(TODAY, 3);
    const wednesday = addDays(TODAY, 4);
    // Its active move left Wednesday; its own day is Monday.
    stubPage(vi.fn(), heavyAOnTuesday(wednesday));
    open();
    const radio = within(which()).getByRole('radio', {
      name: whichLabel(tuesday, TODAY, 'Heavy A'),
    });
    expect(describedAs(radio)).toBe(movedFromText(MONDAY, TODAY));
    expect(within(which()).queryByText(movedFromText(wednesday, TODAY))).toBeNull();
    fireEvent.click(radio);
    expect(
      within(dialog()).getByText(alreadyMovedText('Heavy A', MONDAY, tuesday, TODAY)),
    ).toBeTruthy();
  });

  // The read always sends a moved entry's fromDay (program-shapes.ts); this pins the hint's gate
  // on isMoved alone, against an input that breaks that contract.
  it('a moved entry sent without its from-day (off contract) still reads "moved from" its own day', () => {
    const tuesday = addDays(TODAY, 3);
    stubPage(vi.fn(), heavyAOnTuesday(undefined));
    open();
    const radio = within(which()).getByRole('radio', {
      name: whichLabel(tuesday, TODAY, 'Heavy A'),
    });
    expect(describedAs(radio)).toBe(movedFromText(MONDAY, TODAY));
  });

  it('picks, moves and sends exactly the input; the sheet closes and the bar offers Move back', async () => {
    const calls = fakePage();
    open();
    pickWhich(TODAY, 'Heavy B');
    expect(within(dialog()).getByText(onlyThisText(TODAY, TODAY, NAME, 'Heavy B'))).toBeTruthy();
    expect(within(moveTo()).getByText(hereNowText('Heavy B'), { exact: false })).toBeTruthy();
    pickTo(TOMORROW);
    expect(action().textContent).toBe(moveActionText(moveDaySaid(TOMORROW, TODAY)));
    submit();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls).toEqual([
      {
        clientId: expect.any(String),
        profilePublicId: ONE,
        workoutPublicId: expect.any(String),
        firstDueDay: TODAY,
        toDay: TOMORROW,
      },
    ]);
    // A first move: the fake's re-read carries `canMoveBack`, so the page offers Move back (P2b).
    const said = { name: NAME, workout: 'Heavy B', from: 'today', to: 'tomorrow' } as const;
    await waitFor(() =>
      expect(status()).toBe(`${movedLineText(said)} ${atTheBottomText(MOVE_BACK_COPY.moveBack)}`),
    );
    expect(screen.getByRole('button', { name: new RegExp(`^${MOVE_BACK_COPY.moveBack} to`) }));
    expect(document.activeElement).toBe(trigger());
    expect(refresh).toHaveBeenCalled();
  });

  it('a picked reason is sent; "No reason" sends none', async () => {
    const calls = fakePage();
    open();
    pickWhich(TODAY, 'Heavy B');
    pickTo(TOMORROW);
    fireEvent.change(reason(), { target: { value: MOVE_REASON.travel } });
    expect(within(dialog()).getByText(/Reason: Travel\./)).toBeTruthy();
    submit();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls[0]).toMatchObject({ reason: MOVE_REASON.travel });
    expect(MOVE_REASON_LABELS.travel).toBe('Travel');
  });

  it('🔴 the way back: a moved entry reads "moved from", its home is offered, and a move home puts it back', async () => {
    const calls = fakePage();
    open();
    pickWhich(TODAY, 'Heavy B');
    pickTo(TOMORROW);
    submit();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    open();
    // Re-read from the fake: Heavy B is on tomorrow now, moved from today.
    pickWhich(TOMORROW, 'Heavy B');
    expect(within(which()).getByText(movedFromText(TODAY, TODAY))).toBeTruthy();
    expect(within(moveTo()).getByText(MOVE_SHEET_COPY.target.home, { exact: false })).toBeTruthy();
    pickTo(TODAY);
    submit();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls[1]).toMatchObject({ firstDueDay: TODAY, toDay: TODAY });
    // A move home from the sheet: "back on", and the button names where it goes (P2b).
    await waitFor(() =>
      expect(status()).toBe(
        `${backOnText({ name: NAME, workout: 'Heavy B', from: 'tomorrow', to: 'today', past: false })} ${atTheBottomText(moveToLabel(TOMORROW, TODAY))}`,
      ),
    );
    expect(screen.getByRole('button', { name: /^Move to/ }).textContent).toBe(
      moveToLabel(TOMORROW, TODAY),
    );
    open();
    // Not moved any more: no "moved from" under today's Heavy B.
    const heavyB = within(which()).getByRole('radio', {
      name: whichLabel(TODAY, TODAY, 'Heavy B'),
    });
    expect(heavyB.getAttribute('aria-describedby')).toBeNull();
  });

  it('the cap: two moves onto one day, and that day is text for the next', async () => {
    fakePage();
    for (const [day, workout] of [
      [TODAY, 'Heavy B'],
      [MONDAY, 'Heavy A'],
    ] as const) {
      open();
      pickWhich(day, workout);
      pickTo(TOMORROW);
      submit();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    open();
    pickWhich(MONDAY, 'Morning habits');
    expect(
      within(moveTo()).queryByRole('radio', { name: moveDayLabel(TOMORROW, TODAY) }),
    ).toBeNull();
    expect(within(moveTo()).getByText(MOVE_SHEET_COPY.target.full, { exact: false })).toBeTruthy();
  });

  it('a day that already has the workout is text, never a choice', () => {
    fakePage();
    open();
    pickWhich(MONDAY, 'Heavy A');
    // Heavy A is due again on Friday.
    const friday = addDays(TODAY, 6);
    expect(within(moveTo()).queryByRole('radio', { name: moveDayLabel(friday, TODAY) })).toBeNull();
    expect(within(moveTo()).getByText(alreadyHasText('Heavy A'), { exact: false })).toBeTruthy();
  });
});

describe('Move day: picks and the "Pick" lines', () => {
  it('Move with nothing picked says so on "Which day" and focuses its first radio', () => {
    const move = vi.fn();
    stubPage(move);
    open();
    submit();
    expect(move).not.toHaveBeenCalled();
    expect(which().getAttribute('aria-invalid')).toBe('true');
    expect(which().getAttribute('aria-describedby')).toBeTruthy();
    expect(within(which()).getByText(MOVE_SHEET_COPY.needWhich)).toBeTruthy();
    expect(document.activeElement).toBe(within(which()).getAllByRole('radio')[0]);
  });

  it('Move with no day says so on "Move to" and focuses its first radio', () => {
    const move = vi.fn();
    stubPage(move);
    open();
    pickWhich(TODAY, 'Heavy B');
    submit();
    expect(move).not.toHaveBeenCalled();
    expect(moveTo().getAttribute('aria-invalid')).toBe('true');
    expect(within(moveTo()).getByText(MOVE_SHEET_COPY.needTo)).toBeTruthy();
    expect(document.activeElement).toBe(within(moveTo()).getAllByRole('radio')[0]);
  });

  it('changing the workout clears the day and keeps the reason; reopening clears every pick', () => {
    stubPage(vi.fn());
    open();
    pickWhich(TODAY, 'Heavy B');
    pickTo(TOMORROW);
    fireEvent.change(reason(), { target: { value: MOVE_REASON.rest } });
    pickWhich(MONDAY, 'Heavy A');
    expect(
      within(moveTo())
        .getAllByRole('radio')
        .some((r) => (r as HTMLInputElement).checked),
    ).toBe(false);
    expect((reason() as HTMLSelectElement).value).toBe(MOVE_REASON.rest);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    open();
    expect(
      within(which())
        .getAllByRole('radio')
        .some((r) => (r as HTMLInputElement).checked),
    ).toBe(false);
    expect((reason() as HTMLSelectElement).value).toBe('');
  });
});

describe('Move day: nothing to list', () => {
  const withOccurrences = (occurrences: Occurrence[] | undefined): ProgramView => ({
    ...VIEW,
    athletes: VIEW.athletes.map((a) => {
      if (a.profilePublicId !== ONE) return a;
      const rest = { ...a };
      delete rest.occurrences;
      return occurrences ? { ...rest, occurrences } : rest;
    }),
  });

  it('absent occurrences is "not known yet": the sheet says so, with Close only', () => {
    stubPage(vi.fn(), withOccurrences(undefined));
    open();
    expect(within(dialog()).getByText(notListedYetText(NAME))).toBeTruthy();
    expect(within(dialog()).queryByRole('group')).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: /^Move/ })).toBeNull();
    expect(within(dialog()).getAllByRole('button', { name: SHEET_COPY.close }).length).toBe(2);
  });

  it('an empty list says nothing is coming up, with Close only', () => {
    stubPage(vi.fn(), withOccurrences([]));
    open();
    expect(within(dialog()).getByText(nothingToMoveText(NAME, false))).toBeTruthy();
    expect(within(dialog()).queryByRole('button', { name: /^Move/ })).toBeNull();
  });

  it('only text entries: "nothing else", with Close only', () => {
    const started = athleteOne.occurrences!.find((o) => o.started)!;
    stubPage(vi.fn(), withOccurrences([started]));
    open();
    expect(within(dialog()).getByText(nothingToMoveText(NAME, true))).toBeTruthy();
    expect(within(dialog()).queryByRole('button', { name: /^Move/ })).toBeNull();
  });
});

describe('Move day: the data changes under the open sheet', () => {
  it('🔴 a dropped pick is never replaced by the one entry left: nothing is sent for it', async () => {
    const heavyB = athleteOne.occurrences!.find((o) => o.name === 'Heavy B' && o.onDay === TODAY)!;
    const conditioning = athleteOne.occurrences!.find(
      (o) => o.name === 'Conditioning' && o.onDay === TODAY,
    )!;
    const move = vi
      .fn<(input: MoveWorkout) => Promise<MoveWorkoutResult>>()
      .mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.retry });
    function Sheet({ occurrences }: { occurrences: Occurrence[] }) {
      const back = useRef<HTMLElement | null>(null);
      return (
        <MoveDaySheet
          open
          onOpenChange={() => {}}
          returnFocusTo={back}
          staleFocusTo={back}
          athlete={{ profilePublicId: ONE, name: NAME }}
          today={TODAY}
          occurrences={occurrences}
          from={{ programPublicId: heavyB.programPublicId }}
          moveWorkout={move}
          onDone={() => {}}
        />
      );
    }
    const { rerender } = render(<Sheet occurrences={[heavyB, conditioning]} />);
    pickWhich(TODAY, 'Heavy B');
    pickTo(TOMORROW);
    submit();
    await waitFor(() => expect(within(dialog()).getByText(MOVE_SHEET_COPY.failed)).toBeTruthy());
    // A refresh drops Heavy B; Conditioning is the one entry left.
    rerender(<Sheet occurrences={[conditioning]} />);
    submit();
    expect(move).toHaveBeenCalledTimes(1);
    expect(within(which()).getByText(MOVE_SHEET_COPY.needWhich)).toBeTruthy();
  });
});

describe('Move day: a pick the list takes away is said, and focus stays in the sheet', () => {
  const all = athleteOne.occurrences!;
  const heavyB = all.find((o) => o.name === 'Heavy B' && o.onDay === TODAY)!;
  const conditioning = all.find((o) => o.name === 'Conditioning' && o.onDay === TODAY)!;
  const move = vi.fn<(input: MoveWorkout) => Promise<MoveWorkoutResult>>();
  function Sheet({
    occurrences,
    open = true,
  }: {
    occurrences: Occurrence[] | undefined;
    open?: boolean;
  }) {
    const back = useRef<HTMLElement | null>(null);
    return (
      <MoveDaySheet
        open={open}
        onOpenChange={() => {}}
        returnFocusTo={back}
        staleFocusTo={back}
        athlete={{ profilePublicId: ONE, name: NAME }}
        today={TODAY}
        occurrences={occurrences}
        from={{ programPublicId: heavyB.programPublicId }}
        moveWorkout={move}
        onDone={() => {}}
      />
    );
  }
  /** Tomorrow full: the cap's count of moved workouts put on it (none of them Heavy B). */
  const tomorrowFull = () => {
    const onto = all
      .filter((o) => o.onDay > TOMORROW && o.name !== 'Heavy B')
      .slice(0, MAX_MOVED_ONTO_DAY);
    return all.map((o) => (onto.includes(o) ? { ...o, onDay: TOMORROW, fromDay: o.onDay } : o));
  };
  /** Heavy B picked, Tomorrow picked, and focus on Tomorrow's radio (a tap focuses it). */
  function pickHeavyBForTomorrow(occurrences: Occurrence[] = all) {
    const view = render(<Sheet occurrences={occurrences} />);
    pickWhich(TODAY, 'Heavy B');
    pickTo(TOMORROW);
    toRadio(TOMORROW).focus();
    return view;
  }
  const firstRadioIn = (group: HTMLElement) => within(group).getAllByRole('radio')[0];

  it('🔴 a picked day that turns full is dropped and said with its reason; fallen focus goes to Move to', () => {
    const { rerender } = pickHeavyBForTomorrow();
    expect(action().textContent).toBe(moveActionText(moveDaySaid(TOMORROW, TODAY)));
    rerender(<Sheet occurrences={tomorrowFull()} />);
    expect(
      within(moveTo()).queryByRole('radio', { name: moveDayLabel(TOMORROW, TODAY) }),
    ).toBeNull();
    expect(
      said(lostDayText(moveDayLabel(TOMORROW, TODAY), MOVE_SHEET_COPY.target.full, true)),
    ).toBeTruthy();
    expect(action().textContent).toBe(moveActionText(null));
    expect(document.activeElement).toBe(firstRadioIn(moveTo()));
  });

  it('focus on another control stays there; the loss is still said', () => {
    const { rerender } = pickHeavyBForTomorrow();
    reason().focus();
    rerender(<Sheet occurrences={tomorrowFull()} />);
    expect(document.activeElement).toBe(reason());
    expect(
      said(lostDayText(moveDayLabel(TOMORROW, TODAY), MOVE_SHEET_COPY.target.full, true)),
    ).toBeTruthy();
  });

  it('a picked day the workout is now on says so, and asks for no other day (the move happened)', () => {
    const { rerender } = pickHeavyBForTomorrow();
    rerender(
      <Sheet
        occurrences={all.map((o) => (o === heavyB ? { ...o, onDay: TOMORROW, fromDay: TODAY } : o))}
      />,
    );
    expect(said(lostDayHereText('Heavy B', TOMORROW, TODAY))).toBeTruthy();
    expect(within(moveTo()).getByText(hereNowText('Heavy B'), { exact: false })).toBeTruthy();
    expect(document.activeElement).toBe(firstRadioIn(moveTo()));
  });

  it('🔴 a picked workout that is started is said, and the one entry left is not picked in its place', () => {
    const { rerender } = render(<Sheet occurrences={[heavyB, conditioning]} />);
    pickWhich(TODAY, 'Heavy B');
    within(which())
      .getByRole('radio', { name: whichLabel(TODAY, TODAY, 'Heavy B') })
      .focus();
    rerender(<Sheet occurrences={[{ ...heavyB, started: true }, conditioning]} />);
    expect(said(lostWorkoutText({ kind: 'started', workout: 'Heavy B' }, true))).toBeTruthy();
    const left = within(which()).getByRole('radio', {
      name: whichLabel(conditioning.onDay, TODAY, 'Conditioning'),
    });
    expect((left as HTMLInputElement).checked).toBe(false);
    expect(within(dialog()).queryByRole('group', { name: MOVE_SHEET_COPY.to })).toBeNull();
    expect(document.activeElement).toBe(left);
  });

  it('with nothing left to move (no footer), the sheet’s own status says it and focus goes to Close', () => {
    const { rerender } = render(<Sheet occurrences={[heavyB, conditioning]} />);
    pickWhich(TODAY, 'Heavy B');
    within(which())
      .getByRole('radio', { name: whichLabel(TODAY, TODAY, 'Heavy B') })
      .focus();
    rerender(
      <Sheet
        occurrences={[
          { ...heavyB, started: true },
          { ...conditioning, started: true },
        ]}
      />,
    );
    expect(said(lostWorkoutText({ kind: 'started', workout: 'Heavy B' }, false))).toBeTruthy();
    expect(document.activeElement?.textContent).toBe(SHEET_COPY.close);
  });

  it('after a reopen, the next lost day still moves fallen focus (each open counts its own losses)', () => {
    const { rerender } = pickHeavyBForTomorrow();
    rerender(<Sheet occurrences={tomorrowFull()} />);
    rerender(<Sheet occurrences={all} open={false} />);
    rerender(<Sheet occurrences={all} />);
    pickWhich(TODAY, 'Heavy B');
    pickTo(TOMORROW);
    toRadio(TOMORROW).focus();
    rerender(<Sheet occurrences={tomorrowFull()} />);
    expect(document.activeElement).toBe(firstRadioIn(moveTo()));
  });

  it('🔴 a refusal that marks the last open day (one entry, so no footer) says it in the sheet and focuses Close', async () => {
    // Every day but Tomorrow is text: Today is Heavy B's own, each other day holds the cap.
    const fillers = moveToDays(TODAY)
      .filter((d) => d !== TODAY && d !== TOMORROW)
      .flatMap((d) =>
        Array.from({ length: MAX_MOVED_ONTO_DAY }, (_, i) => ({
          ...conditioning,
          workoutPublicId: `filler-${d}-${i}`,
          name: `Filler ${i}`,
          onDay: d,
          firstDueDay: TOMORROW,
          fromDay: TOMORROW,
        })),
      );
    const refuse = vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.limit_reached });
    const back = { current: null };
    render(
      <MoveDaySheet
        open
        onOpenChange={() => {}}
        returnFocusTo={back}
        staleFocusTo={back}
        athlete={{ profilePublicId: ONE, name: NAME }}
        today={TODAY}
        occurrences={[heavyB, ...fillers]}
        from={{ workoutPublicId: heavyB.workoutPublicId, firstDueDay: TODAY }}
        moveWorkout={refuse}
        onDone={() => {}}
      />,
    );
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getAllByRole('radio')).toHaveLength(1);
    fireEvent.click(within(sheet).getByRole('radio', { name: moveDayLabel(TOMORROW, TODAY) }));
    fireEvent.click(within(sheet).getByRole('button', { name: /^Move/ }));
    const line = MOVE_REFUSAL_COPY.limit_reached({
      name: NAME,
      workout: 'Heavy B',
      to: moveDaySaid(TOMORROW, TODAY),
      kept: keptDaySaid(TODAY, TODAY),
      home: false,
    }).line;
    await waitFor(() => expect(within(sheet).getByText(MOVE_SHEET_COPY.noDayLeft)).toBeTruthy());
    // The row's own text, the sheet's status (the footer and its region are gone), and the line
    // again under Move to's legend.
    expect(within(sheet).getAllByText(line, { exact: false })).toHaveLength(3);
    expect(lineIn(within(sheet).getByRole('group', { name: MOVE_SHEET_COPY.to }))).toBe(line);
    expect(within(sheet).queryByRole('button', { name: /^Move/ })).toBeNull();
    expect(document.activeElement?.textContent).toBe(SHEET_COPY.close);
  });

  it('🔴 a reopen after a move opens clean: the last opening’s pick is not said as lost', () => {
    const { rerender } = pickHeavyBForTomorrow();
    const moved = all.map((o) => (o === heavyB ? { ...o, onDay: TOMORROW, fromDay: TODAY } : o));
    // The move succeeded: the sheet closed, then the page refreshed under it.
    rerender(<Sheet occurrences={all} open={false} />);
    rerender(<Sheet occurrences={moved} open={false} />);
    rerender(<Sheet occurrences={moved} />);
    expect(dialog().textContent).not.toContain(lostDayHereText('Heavy B', TOMORROW, TODAY));
    expect(within(dialog()).queryByRole('group', { name: MOVE_SHEET_COPY.to })).toBeNull();
  });

  it('a workout said as dropped that comes back, is picked for a day, and goes again is said again', () => {
    const { rerender } = render(<Sheet occurrences={[heavyB, conditioning]} />);
    const started: Occurrence[] = [{ ...heavyB, started: true }, conditioning];
    const line = lostWorkoutText({ kind: 'started', workout: 'Heavy B' }, true);
    pickWhich(TODAY, 'Heavy B');
    rerender(<Sheet occurrences={started} />);
    expect(said(line)).toBeTruthy();
    rerender(<Sheet occurrences={[heavyB, conditioning]} />);
    pickTo(TOMORROW);
    expect(within(dialog()).queryByText(line)).toBeNull();
    toRadio(TOMORROW).focus();
    rerender(<Sheet occurrences={started} />);
    expect(said(line)).toBeTruthy();
    expect(document.activeElement).toBe(
      within(which()).getByRole('radio', {
        name: whichLabel(conditioning.onDay, TODAY, 'Conditioning'),
      }),
    );
  });

  it('a workout said as dropped, picked again from Which day and lost again, is said again', () => {
    const { rerender } = render(<Sheet occurrences={[heavyB, conditioning]} />);
    const started: Occurrence[] = [{ ...heavyB, started: true }, conditioning];
    const line = lostWorkoutText({ kind: 'started', workout: 'Heavy B' }, true);
    pickWhich(TODAY, 'Heavy B');
    rerender(<Sheet occurrences={started} />);
    rerender(<Sheet occurrences={[heavyB, conditioning]} />);
    pickWhich(conditioning.onDay, 'Conditioning');
    pickWhich(TODAY, 'Heavy B');
    expect(within(dialog()).queryByText(line)).toBeNull();
    rerender(<Sheet occurrences={started} />);
    expect(said(line)).toBeTruthy();
  });

  it('a "Pick…" line left over when the footer goes is never said in the sheet’s own status', () => {
    const { rerender } = render(<Sheet occurrences={[heavyB, conditioning]} />);
    submit();
    expect(within(which()).getByText(MOVE_SHEET_COPY.needWhich)).toBeTruthy();
    rerender(
      <Sheet
        occurrences={[
          { ...heavyB, started: true },
          { ...conditioning, started: true },
        ]}
      />,
    );
    expect(within(dialog()).queryByRole('button', { name: /^Move/ })).toBeNull();
    expect(document.getElementById(sheetStatusId('move-day'))?.textContent).toBe('');
  });

  it('a list that comes back absent is "not known yet", never a lost pick', () => {
    const { rerender } = pickHeavyBForTomorrow();
    rerender(<Sheet occurrences={undefined} />);
    expect(within(dialog()).getByText(notListedYetText(NAME))).toBeTruthy();
    expect(
      within(dialog()).queryByText(/can’t take it now|isn’t on the list|was started/),
    ).toBeNull();
  });

  describe('on a phone held sideways, the line is in view (the footer can scroll with the list)', () => {
    // jsdom has no `scrollIntoView`; each call is recorded with the element it scrolled.
    const scrolled = vi.fn<(el: Element, arg: unknown) => void>();
    beforeEach(() => {
      scrolled.mockClear();
      Element.prototype.scrollIntoView = function (this: Element, arg?: unknown) {
        scrolled(this, arg);
      };
    });
    afterEach(() => {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    });
    const dayLine = () =>
      lostDayText(moveDayLabel(TOMORROW, TODAY), MOVE_SHEET_COPY.target.full, true);
    /** The footer's message: the last id in the action's description (a lead, when shown, is first). */
    const footerLine = () =>
      document.getElementById(action().getAttribute('aria-describedby')!.split(' ').at(-1)!);
    const targets = () => scrolled.mock.calls.map(([el]) => el);

    it('🔴 a lost day is shown under Move to’s legend, where fallen focus lands; nothing under Which day', () => {
      const { rerender } = pickHeavyBForTomorrow();
      rerender(<Sheet occurrences={tomorrowFull()} />);
      expect(lineIn(moveTo())).toBe(dayLine());
      expect(lineIn(which())).toBeNull();
      expect(document.activeElement).toBe(firstRadioIn(moveTo()));
      // Focus fell: it is centred on the radio, and the footer's line is not scrolled to.
      expect(targets()).not.toContain(footerLine());
    });

    it('🔴 a lost workout is shown under Which day’s legend', () => {
      const { rerender } = render(<Sheet occurrences={[heavyB, conditioning]} />);
      pickWhich(TODAY, 'Heavy B');
      rerender(<Sheet occurrences={[{ ...heavyB, started: true }, conditioning]} />);
      expect(lineIn(which())).toBe(lostWorkoutText({ kind: 'started', workout: 'Heavy B' }, true));
    });

    it('a mark after a lost workout is shown under Move to, not where the loss was', async () => {
      move.mockResolvedValueOnce({ ok: false, reason: PROGRAM_REFUSAL.limit_reached });
      const { rerender } = render(<Sheet occurrences={[heavyB, conditioning]} />);
      pickWhich(TODAY, 'Heavy B');
      rerender(<Sheet occurrences={[{ ...heavyB, started: true }, conditioning]} />);
      pickWhich(conditioning.onDay, 'Conditioning');
      pickTo(TOMORROW);
      submit();
      const line = MOVE_REFUSAL_COPY.limit_reached({
        name: NAME,
        workout: 'Conditioning',
        to: moveDaySaid(TOMORROW, TODAY),
        kept: keptDaySaid(conditioning.onDay, TODAY),
        home: false,
      }).line;
      await waitFor(() => expect(lineIn(moveTo())).toBe(line));
      expect(lineIn(which())).toBeNull();
    });

    it('🔴 a lost day that leaves Move to with no open day is shown under Which day, where focus lands', () => {
      // Every day but Tomorrow is text: each other day holds the cap (none of them Heavy B).
      const fillers = moveToDays(TODAY)
        .filter((d) => d !== TODAY && d !== TOMORROW)
        .flatMap((d) =>
          Array.from({ length: MAX_MOVED_ONTO_DAY }, (_, i) => ({
            ...conditioning,
            workoutPublicId: `filler-${d}-${i}`,
            name: `Filler ${i}`,
            onDay: d,
            firstDueDay: TOMORROW,
            fromDay: TOMORROW,
          })),
        );
      const full = Array.from({ length: MAX_MOVED_ONTO_DAY }, (_, i) => ({
        ...conditioning,
        workoutPublicId: `full-${i}`,
        name: `Full ${i}`,
        onDay: TOMORROW,
        firstDueDay: MONDAY,
        fromDay: MONDAY,
      }));
      const { rerender } = render(<Sheet occurrences={[heavyB, conditioning, ...fillers]} />);
      pickWhich(TODAY, 'Heavy B');
      pickTo(TOMORROW);
      toRadio(TOMORROW).focus();
      rerender(<Sheet occurrences={[heavyB, conditioning, ...fillers, ...full]} />);
      expect(within(moveTo()).queryAllByRole('radio')).toHaveLength(0);
      expect(document.activeElement).toBe(firstRadioIn(which()));
      expect(lineIn(which())).toBe(
        lostDayText(moveDayLabel(TOMORROW, TODAY), MOVE_SHEET_COPY.target.full, false),
      );
      expect(lineIn(moveTo())).toBeNull();
    });

    it('focus kept on Close while a loss removes the footer: nothing scrolls', () => {
      const { rerender } = render(<Sheet occurrences={[heavyB, conditioning]} />);
      pickWhich(TODAY, 'Heavy B');
      within(dialog()).getByRole('button', { name: SHEET_COPY.close }).focus();
      rerender(
        <Sheet
          occurrences={[
            { ...heavyB, started: true },
            { ...conditioning, started: true },
          ]}
        />,
      );
      expect(within(dialog()).queryByRole('button', { name: /^Move/ })).toBeNull();
      expect(document.activeElement?.getAttribute('aria-label')).toBe(SHEET_COPY.close);
      expect(scrolled).not.toHaveBeenCalled();
    });

    it('the shown line goes with the message: a new pick clears both', () => {
      const { rerender } = pickHeavyBForTomorrow();
      rerender(<Sheet occurrences={tomorrowFull()} />);
      pickTo(MONDAY);
      expect(lineIn(moveTo())).toBeNull();
      expect(footerLine()?.textContent).toBe('');
    });

    it('🔴 focus kept on Cancel: the footer’s line is scrolled into view, then Cancel', () => {
      const { rerender } = pickHeavyBForTomorrow();
      const cancel = within(dialog()).getByRole('button', { name: AMEND_COPY.cancel });
      cancel.focus();
      rerender(<Sheet occurrences={tomorrowFull()} />);
      expect(document.activeElement).toBe(cancel);
      expect(scrolled.mock.calls).toEqual([
        [footerLine(), { block: 'nearest' }],
        [cancel, { block: 'nearest' }],
      ]);
    });

    it('focus kept on the reason select (its picker may be open): nothing scrolls', () => {
      const { rerender } = pickHeavyBForTomorrow();
      reason().focus();
      rerender(<Sheet occurrences={tomorrowFull()} />);
      expect(document.activeElement).toBe(reason());
      expect(scrolled).not.toHaveBeenCalled();
    });

    it('an ordinary pick and a reopen scroll nothing', () => {
      const { rerender } = pickHeavyBForTomorrow();
      within(dialog()).getByRole('button', { name: AMEND_COPY.cancel }).focus();
      pickTo(MONDAY);
      rerender(<Sheet occurrences={all} open={false} />);
      rerender(<Sheet occurrences={all} />);
      expect(scrolled).not.toHaveBeenCalled();
    });
  });
});

describe('Move day: a fixed `from` (the day card, crossing 1)', () => {
  it('has no "Which day" step, names the workout in the title, and moves that occurrence', async () => {
    const heavyB = athleteOne.occurrences!.find((o) => o.name === 'Heavy B' && o.onDay === TODAY)!;
    const move = vi.fn().mockResolvedValue({ ok: true, fromDay: TODAY, toDay: TOMORROW });
    const onDone = vi.fn();
    function Card() {
      const [isOpen, setOpen] = useState(true);
      const back = useRef<HTMLElement | null>(null);
      return (
        <MoveDaySheet
          open={isOpen}
          onOpenChange={setOpen}
          returnFocusTo={back}
          staleFocusTo={back}
          athlete={{ profilePublicId: ONE, name: NAME }}
          today={TODAY}
          occurrences={athleteOne.occurrences}
          from={{ workoutPublicId: heavyB.workoutPublicId, firstDueDay: TODAY }}
          moveWorkout={move}
          onDone={onDone}
        />
      );
    }
    render(<Card />);
    const sheet = screen.getByRole('dialog', { name: moveSheetTitle({ workout: 'Heavy B' }) });
    expect(within(sheet).queryByRole('group', { name: MOVE_SHEET_COPY.which })).toBeNull();
    fireEvent.click(
      within(within(sheet).getByRole('group', { name: MOVE_SHEET_COPY.to })).getByRole('radio', {
        name: moveDayLabel(TOMORROW, TODAY),
      }),
    );
    fireEvent.click(within(sheet).getByRole('button', { name: /^Move to/ }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    // P2b: what the caller needs to offer Move back and to word its own line.
    expect(onDone.mock.calls[0]![0]).toMatchObject({
      stale: false,
      moved: {
        workoutPublicId: heavyB.workoutPublicId,
        firstDueDay: TODAY,
        workout: 'Heavy B',
        fromDay: TODAY,
        toDay: TOMORROW,
      },
    });
    expect(move.mock.calls).toEqual([
      [
        {
          clientId: expect.any(String),
          profilePublicId: ONE,
          workoutPublicId: heavyB.workoutPublicId,
          firstDueDay: TODAY,
          toDay: TOMORROW,
        },
      ],
    ]);
  });

  it('🔴 a card whose workout left the list still names it, and offers Close alone', () => {
    const heavyB = athleteOne.occurrences!.find((o) => o.name === 'Heavy B' && o.onDay === TODAY)!;
    const gone = athleteOne.occurrences!.filter(
      (o) => o.workoutPublicId !== heavyB.workoutPublicId || o.firstDueDay !== TODAY,
    );
    const back = { current: null };
    render(
      <MoveDaySheet
        open
        onOpenChange={vi.fn()}
        returnFocusTo={back}
        staleFocusTo={back}
        athlete={{ profilePublicId: ONE, name: NAME }}
        today={TODAY}
        occurrences={gone}
        from={{ workoutPublicId: heavyB.workoutPublicId, firstDueDay: TODAY, name: 'Heavy B' }}
        moveWorkout={vi.fn()}
        onDone={vi.fn()}
      />,
    );
    const sheet = screen.getByRole('dialog', { name: moveSheetTitle({ workout: 'Heavy B' }) });
    expect(within(sheet).getByText(notHereToMoveText('Heavy B'))).toBeTruthy();
    expect(within(sheet).queryByRole('radio')).toBeNull();
    expect(within(sheet).queryByRole('button', { name: /^Move to/ })).toBeNull();
  });
});

describe('Move day: each answer', () => {
  const ctx = {
    name: NAME,
    workout: 'Heavy B',
    to: moveDaySaid(TOMORROW, TODAY),
    kept: keptDaySaid(TODAY, TODAY),
    home: false,
  };
  const pickAndMove = () => {
    open();
    pickWhich(TODAY, 'Heavy B');
    pickTo(TOMORROW);
    submit();
  };

  const staleWords = MOVE_WORKOUT_REFUSALS.filter(
    (r) => MOVE_REFUSAL_COPY[r](ctx).then === 'stale',
  );
  it('the stale words are every word but retry and limit_reached (and a home’s not_scheduled)', () => {
    expect(staleWords).toEqual(
      MOVE_WORKOUT_REFUSALS.filter((r) => r !== 'retry' && r !== 'limit_reached'),
    );
    expect(MOVE_REFUSAL_COPY.not_scheduled({ ...ctx, home: true }).then).toBe('mark');
  });

  it.each(staleWords)(
    '%s: closes, refreshes, focuses the section heading and says its line',
    async (word) => {
      stubPage(vi.fn().mockResolvedValue({ ok: false, reason: word }));
      pickAndMove();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(refresh).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(status()).toBe(MOVE_REFUSAL_COPY[word](ctx).line));
      expect(document.activeElement).toBe(whoHeading());
    },
  );

  it('retry (and a throw): stays, keeps every pick and the clientId, focuses the action', async () => {
    const move = vi
      .fn<(input: MoveWorkout) => Promise<MoveWorkoutResult>>()
      .mockResolvedValueOnce({ ok: false, reason: PROGRAM_REFUSAL.retry })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ok: true, fromDay: TODAY, toDay: TOMORROW });
    stubPage(move);
    pickAndMove();
    await waitFor(() => expect(within(dialog()).getByText(MOVE_SHEET_COPY.failed)).toBeTruthy());
    await waitFor(() => expect(document.activeElement).toBe(action()));
    expect((toRadio(TOMORROW) as HTMLInputElement).checked).toBe(true);
    submit();
    await waitFor(() => expect(move).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(dialog()).getByText(MOVE_SHEET_COPY.failed)).toBeTruthy());
    submit();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const ids = move.mock.calls.map(([input]) => input);
    expect(ids[1]).toEqual(ids[0]);
    expect(ids[2]).toEqual(ids[0]);
  });

  it('limit_reached: stays, marks the day as text with the line, focuses Move to', async () => {
    const move = vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.limit_reached });
    stubPage(move);
    pickAndMove();
    const line = MOVE_REFUSAL_COPY.limit_reached(ctx).line;
    // The marked row's text, the footer's message, and the line again under Move to's legend.
    await waitFor(() =>
      expect(within(dialog()).getAllByText(line, { exact: false }).length).toBe(3),
    );
    expect(said(line) && lineIn(moveTo())).toBe(line);
    expect(
      within(moveTo()).queryByRole('radio', { name: moveDayLabel(TOMORROW, TODAY) }),
    ).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(moveTo()).getAllByRole('radio')[0]),
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("a home's not_scheduled marks that home only", async () => {
    // Heavy A, due Monday, moved to Tuesday: its home is Monday.
    const heavyA = athleteOne.occurrences!.find((o) => o.name === 'Heavy A' && o.onDay === MONDAY)!;
    const tuesday = addDays(TODAY, 3);
    const occurrences = athleteOne.occurrences!.map((o) =>
      o === heavyA ? { ...heavyA, onDay: tuesday, fromDay: MONDAY, canMoveBack: true as const } : o,
    );
    const view: ProgramView = {
      ...VIEW,
      athletes: VIEW.athletes.map((a) => (a.profilePublicId === ONE ? { ...a, occurrences } : a)),
    };
    const move = vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.not_scheduled });
    stubPage(move, view);
    open();
    pickWhich(tuesday, 'Heavy A');
    pickTo(MONDAY);
    submit();
    const line = MOVE_REFUSAL_COPY.not_scheduled({ ...ctx, workout: 'Heavy A', home: true }).line;
    // The marked row's text, the footer's message, and the line again under Move to's legend.
    await waitFor(() =>
      expect(within(dialog()).getAllByText(line, { exact: false }).length).toBe(3),
    );
    expect(said(line) && lineIn(moveTo())).toBe(line);
    expect(within(moveTo()).queryByRole('radio', { name: moveDayLabel(MONDAY, TODAY) })).toBeNull();
    // Another workout can still take Monday.
    pickWhich(TODAY, 'Heavy B');
    expect(toRadio(MONDAY)).toBeTruthy();
  });

  it('a success that moved nothing (fromDay === toDay) says nothing changed, and that the reason was not saved', async () => {
    stubPage(vi.fn().mockResolvedValue({ ok: true, fromDay: TOMORROW, toDay: TOMORROW }));
    open();
    pickWhich(TODAY, 'Heavy B');
    pickTo(TOMORROW);
    fireEvent.change(reason(), { target: { value: MOVE_REASON.family } });
    submit();
    await waitFor(() =>
      expect(status()).toBe(
        `Heavy B is already set for tomorrow. Nothing changed. ${MOVE_SHEET_COPY.reasonNotSaved}`,
      ),
    );
  });

  it('a double tap is one call', async () => {
    let answer: (r: MoveWorkoutResult) => void = () => {};
    const move = vi.fn(() => new Promise<MoveWorkoutResult>((r) => (answer = r)));
    stubPage(move);
    pickAndMove();
    expect(action().textContent).toBe(MOVE_SHEET_COPY.moving);
    expect(action().getAttribute('aria-disabled')).toBe('true');
    submit();
    expect(move).toHaveBeenCalledTimes(1);
    answer({ ok: true, fromDay: TODAY, toDay: TOMORROW });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a success that lands after Cancel still refreshes, and says nothing', async () => {
    let answer: (r: MoveWorkoutResult) => void = () => {};
    stubPage(vi.fn(() => new Promise<MoveWorkoutResult>((r) => (answer = r))));
    pickAndMove();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    answer({ ok: true, fromDay: TODAY, toDay: TOMORROW });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(status()).toBe('');
  });
});

describe('Move day: the clientId', () => {
  const okMove = () =>
    vi
      .fn<(input: MoveWorkout) => Promise<MoveWorkoutResult>>()
      .mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.retry });

  it('is renewed on a new pick, a reason change and a reopen', async () => {
    const move = okMove();
    stubPage(move);
    open();
    pickWhich(TODAY, 'Heavy B');
    pickTo(TOMORROW);
    submit();
    await waitFor(() => expect(move).toHaveBeenCalledTimes(1));
    pickTo(MONDAY);
    submit();
    await waitFor(() => expect(move).toHaveBeenCalledTimes(2));
    fireEvent.change(reason(), { target: { value: MOVE_REASON.other } });
    submit();
    await waitFor(() => expect(move).toHaveBeenCalledTimes(3));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    open();
    pickWhich(TODAY, 'Heavy B');
    pickTo(MONDAY);
    submit();
    await waitFor(() => expect(move).toHaveBeenCalledTimes(4));
    const ids = move.mock.calls.map(([input]) => input.clientId);
    expect(new Set(ids).size).toBe(4);
  });
});

describe('Move day: what `onDone` hands out (P2b)', () => {
  const heavyB = () =>
    athleteOne.occurrences!.find((o) => o.name === 'Heavy B' && o.onDay === TODAY)!;
  function moveWith(result: MoveWorkoutResult) {
    const onDone = vi.fn();
    const move = vi.fn().mockResolvedValue(result);
    function Card() {
      const [isOpen, setOpen] = useState(true);
      const back = useRef<HTMLElement | null>(null);
      return (
        <MoveDaySheet
          open={isOpen}
          onOpenChange={setOpen}
          returnFocusTo={back}
          staleFocusTo={back}
          athlete={{ profilePublicId: ONE, name: NAME }}
          today={TODAY}
          occurrences={athleteOne.occurrences}
          from={{ workoutPublicId: heavyB().workoutPublicId, firstDueDay: TODAY }}
          moveWorkout={move}
          onDone={onDone}
        />
      );
    }
    render(<Card />);
    const sheet = screen.getByRole('dialog', { name: moveSheetTitle({ workout: 'Heavy B' }) });
    fireEvent.click(
      within(within(sheet).getByRole('group', { name: MOVE_SHEET_COPY.to })).getByRole('radio', {
        name: moveDayLabel(TOMORROW, TODAY),
      }),
    );
    fireEvent.click(within(sheet).getByRole('button', { name: /^Move to/ }));
    return onDone;
  }

  it('no `moved` on a success that moved nothing', async () => {
    const onDone = moveWith({ ok: true, fromDay: TOMORROW, toDay: TOMORROW });
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(onDone.mock.calls[0]![0]).not.toHaveProperty('moved');
  });

  it.each(MOVE_WORKOUT_REFUSALS.filter((r) => r !== 'retry' && r !== 'limit_reached'))(
    'no `moved` on a refusal (%s)',
    async (reason) => {
      const onDone = moveWith({ ok: false, reason });
      await waitFor(() => expect(onDone).toHaveBeenCalled());
      expect(onDone.mock.calls[0]![0]).toMatchObject({ stale: true });
      expect(onDone.mock.calls[0]![0]).not.toHaveProperty('moved');
    },
  );
});
