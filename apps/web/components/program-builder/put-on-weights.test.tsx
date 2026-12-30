// @vitest-environment jsdom
import {
  type CheckProgramWeight,
  keptProgramWeight,
  MAX_KEPT_PROGRAM_PAIRS,
  PROGRAM_REFUSAL,
  type ProgramActions,
  type ProgramView,
  type PutOnResult,
  SURE_GRACE_MS,
} from '@mat-plan/shared';
import {
  familyProgram,
  familyProgramAfterTakeOff,
  fixtureIds,
} from '@mat-plan/shared/program/fixtures';
import { PUT_ON_RESULTS } from '@mat-plan/shared/program/fixtures/pending';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

import {
  farLastText,
  itemInWorkoutText,
  itemWeightText,
  keepLabel,
  noneForAllText,
  notStartedText,
  PUT_ON_COPY,
  putOnTitle,
  startLabel,
  WEIGHTS_CHECK_COPY,
  weightsSummaryText,
} from './builder-text';
import { needDaysText } from './move-copy';
import { ProgramScreen } from './program-screen';
import { dropPicks } from './put-on-picks';

/**
 * Put on asks about the program's weights before anyone starts (chunk 9 plan P9), at the screen with
 * a mocked action: the real one does not ask yet (R20 b). `event.timeStamp` is jsdom's `Date.now()`,
 * so `pass()` moves the clock past the double-tap grace.
 */
const CHECK = PUT_ON_RESULTS.checkWeights;
const [bench, goblet] = CHECK.weights as unknown as [CheckProgramWeight, CheckProgramWeight];
const adult = familyProgram.candidates.find((c) => !c.on)!;
const other = { profilePublicId: fixtureIds.athlete('a9'), name: 'Athlete Nine' };
/** The Family program with a second person to start. */
const two: ProgramView = {
  ...familyProgram,
  candidates: [...familyProgram.candidates, { ...adult, ...other }],
};
const answer = (...weights: CheckProgramWeight[]): PutOnResult => ({
  ok: false,
  reason: 'check_weights',
  weights,
});
const noHistory = (who: { profilePublicId: string; name: string }) => ({
  outcome: 'no_history' as const,
  profilePublicId: who.profilePublicId,
  name: who.name,
});

const pass = () => vi.setSystemTime(Date.now() + SURE_GRACE_MS);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${familyProgram.today}T12:00:00`));
  window.history.replaceState(null, '');
  vi.spyOn(window.history, 'back').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  dropPicks(familyProgram.programPublicId);
  refresh.mockClear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Answer = PutOnResult | Promise<PutOnResult>;

function page(
  answers: Answer[],
  program: ProgramView = familyProgram,
  more: Partial<ProgramActions> = {},
) {
  const putOn = vi.fn<NonNullable<ProgramActions['putOn']>>();
  for (const one of answers) putOn.mockImplementationOnce(() => Promise.resolve(one));
  putOn.mockResolvedValue({ ok: true });
  const actions: ProgramActions = {
    createProgram: vi.fn(),
    renameProgram: vi.fn(),
    saveWorkout: vi.fn(),
    saveWeek: vi.fn(),
    copyWorkout: vi.fn(),
    newItem: vi.fn(),
    putOn,
    ...more,
  };
  const { unmount, rerender } = render(<ProgramScreen program={program} actions={actions} />);
  return {
    putOn,
    unmount,
    sent: (n: number) => putOn.mock.calls[n]![0],
    /** The page's data after someone was put on, under whatever is open. */
    refreshed: (next: ProgramView) => rerender(<ProgramScreen program={next} actions={actions} />),
  };
}
const dialog = () => screen.getByRole('dialog');
const openDialog = () => fireEvent.click(screen.getByRole('button', { name: PUT_ON_COPY.open }));
const tick = (name: string) => fireEvent.click(within(dialog()).getByRole('checkbox', { name }));
const ticked = (name: string) =>
  (within(dialog()).getByRole('checkbox', { name }) as HTMLInputElement).checked;
const button = (name: string) => within(dialog()).getByRole('button', { name });
const start = (count = 1) => button(startLabel(count, familyProgram.name));
const goBack = () => button(WEIGHTS_CHECK_COPY.goBack);
const startWith = () => button(WEIGHTS_CHECK_COPY.startWith);
const box = () =>
  within(dialog()).getByRole('checkbox', { name: WEIGHTS_CHECK_COPY.confirm }) as HTMLInputElement;
/** Past the grace, ticks the list. */
const confirm = () => {
  pass();
  fireEvent.click(box());
};
const title = () => within(dialog()).getByRole('heading', { level: 2 });
const onCheck = () => screen.queryByRole('dialog', { name: WEIGHTS_CHECK_COPY.title }) !== null;
/** The list under a heading of the check. */
const under = (heading: string) =>
  within(dialog()).getByRole('heading', { level: 3, name: heading }).closest('section')!;

/** Opens, ticks `names`, starts, and waits for the check. */
async function askedFor(...names: string[]) {
  openDialog();
  for (const name of names) tick(name);
  fireEvent.click(start(names.length));
  await waitFor(() => expect(onCheck()).toBe(true));
}

describe('the check: what it shows', () => {
  it('nobody was put on: the same sheet shows the weights in place of the form', async () => {
    const { putOn, sent } = page([CHECK]);
    await askedFor(adult.name);
    expect(putOn).toHaveBeenCalledTimes(1);
    expect(sent(0).keptWeights).toEqual([]);
    // Only the tick for this list: the form's own are gone.
    expect(within(dialog()).getAllByRole('checkbox')).toEqual([box()]);
    expect(within(dialog()).getByText(notStartedText([adult.name]))).toBeTruthy();
    expect(under(WEIGHTS_CHECK_COPY.farHeading).textContent).toContain(
      itemInWorkoutText('Heavy A', itemWeightText('DB bench press', 25, 'lb')),
    );
    const none = under(WEIGHTS_CHECK_COPY.noneHeading);
    expect(none.textContent).toContain(itemWeightText('Goblet squat', 30, 'lb'));
    expect(within(none).getByText(noneForAllText([adult.name]))).toBeTruthy();
    expect(within(none).getByRole('heading', { level: 4, name: 'Heavy A' })).toBeTruthy();
    expect(within(dialog()).getByText(weightsSummaryText([adult.name], 1, 1))).toBeTruthy();
    // Heard after the title.
    expect(
      within(dialog())
        .getAllByRole('status')
        .map((s) => s.textContent),
    ).toContain(`${notStartedText([adult.name])} ${weightsSummaryText([adult.name], 1, 1)}`);
  });

  it('🔴 one far weight for the second athlete is first, above fifteen with no history', async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({
      ...goblet,
      prescriptionClientId: fixtureIds.entry(100 + i),
      itemName: `Exercise ${i + 1}`,
      athletes: [noHistory(adult)],
    }));
    const far = {
      ...bench,
      athletes: [{ ...bench.athletes[0]!, ...other }, noHistory(adult)],
    } as CheckProgramWeight;
    // Last in the answer: the screen puts it first whatever the order.
    page([answer(...many, far)], two);
    await askedFor(adult.name, other.name);
    const [first] = within(dialog()).getAllByRole('listitem');
    expect(first!.textContent).toContain('DB bench press');
    expect(first!.textContent).toContain(other.name);
    // The same weight is new to the other athlete, so it is in both lists, each with its own.
    expect(first!.textContent).not.toContain(adult.name);
    expect(under(WEIGHTS_CHECK_COPY.noneHeading).textContent).toContain('DB bench press');
    expect(within(dialog()).getByText(weightsSummaryText([other.name], 1, 16))).toBeTruthy();
  });

  it('names the athletes on each line only when the lines differ', async () => {
    page(
      [
        answer(
          { ...goblet, athletes: [noHistory(adult), noHistory(other)] },
          { ...bench, athletes: [noHistory(other)] },
        ),
      ],
      two,
    );
    await askedFor(adult.name, other.name);
    const none = under(WEIGHTS_CHECK_COPY.noneHeading);
    expect(within(none).getByText(WEIGHTS_CHECK_COPY.noneIntro)).toBeTruthy();
    const [gobletRow, benchRow] = within(none).getAllByRole('listitem');
    expect(gobletRow!.textContent).toContain(`${adult.name} and ${other.name}`);
    expect(benchRow!.textContent).toContain(other.name);
    expect(benchRow!.textContent).not.toContain(adult.name);
    // None far: no "Far above" heading, and the footer does not read as "nothing wrong".
    expect(
      within(dialog()).queryByRole('heading', { name: WEIGHTS_CHECK_COPY.farHeading }),
    ).toBeNull();
    expect(within(dialog()).getByText(WEIGHTS_CHECK_COPY.noneFar)).toBeTruthy();
  });

  it('a weight in kilograms shows the program’s unit beside it', async () => {
    const last = { value: 10, unit: 'kg' as const, day: familyProgram.today, inTargetUnit: 22 };
    page([
      answer({ ...bench, athletes: [{ ...bench.athletes[0]!, outcome: 'far' as const, last }] }),
    ]);
    await askedFor(adult.name);
    expect(under(WEIGHTS_CHECK_COPY.farHeading).textContent).toContain(
      farLastText({ name: adult.name, last }, 'lb', familyProgram.today),
    );
  });

  it('someone kept on from today is not said to be waiting to start', async () => {
    const back = familyProgramAfterTakeOff.athletes.find((a) => a.lastDay)!;
    page([CHECK], familyProgramAfterTakeOff);
    openDialog();
    tick(back.name);
    expect(button(keepLabel(1, familyProgram.name))).toBeTruthy();
    tick(adult.name);
    fireEvent.click(start());
    await waitFor(() => expect(onCheck()).toBe(true));
    expect(within(dialog()).getByText(notStartedText([adult.name]))).toBeTruthy();
  });

  it('a program with nothing to ask about starts at once, and never shows the check', async () => {
    const { putOn } = page([{ ok: true }]);
    openDialog();
    tick(adult.name);
    fireEvent.click(start());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(putOn).toHaveBeenCalledTimes(1);
  });
});

describe('Start with these weights', () => {
  it('sends the same start with exactly the weights shown, and says who started', async () => {
    const { putOn, sent } = page([CHECK]);
    await askedFor(adult.name);
    confirm();
    fireEvent.click(startWith());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(putOn).toHaveBeenCalledTimes(2);
    expect(sent(1)).toEqual({ ...sent(0), keptWeights: CHECK.weights.map(keptProgramWeight) });
  });

  it('a weight changed between the two sends asks again, and marks only what is different', async () => {
    const { sent } = page([CHECK, answer({ ...bench, value: 45 }, goblet)]);
    await askedFor(adult.name);
    expect(dialog().textContent).not.toContain(WEIGHTS_CHECK_COPY.changed);
    confirm();
    fireEvent.click(startWith());
    await waitFor(() => expect(dialog().textContent).toContain(WEIGHTS_CHECK_COPY.changedSince));
    expect(onCheck()).toBe(true);
    expect(document.activeElement).toBe(title());
    const mark = `· ${WEIGHTS_CHECK_COPY.changed}`;
    expect(under(WEIGHTS_CHECK_COPY.farHeading).textContent).toContain(mark);
    expect(under(WEIGHTS_CHECK_COPY.noneHeading).textContent).not.toContain(mark);
    // The grace starts again with the new list.
    fireEvent.click(startWith());
    confirm();
    fireEvent.click(startWith());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent(2).keptWeights![0]!.value).toBe(45);
  });

  it('a failed send stays on the check and says so in the footer', async () => {
    const { putOn } = page([CHECK, { ok: false, reason: PROGRAM_REFUSAL.retry }]);
    await askedFor(adult.name);
    confirm();
    fireEvent.click(startWith());
    await waitFor(() => expect(within(dialog()).getByText(PUT_ON_COPY.failed)).toBeTruthy());
    expect(onCheck()).toBe(true);
    fireEvent.click(startWith());
    await waitFor(() => expect(putOn).toHaveBeenCalledTimes(3));
  });

  it('while it is sending, neither button nor Escape does anything', async () => {
    let settle!: (r: PutOnResult) => void;
    const { putOn } = page([CHECK, new Promise<PutOnResult>((r) => (settle = r))]);
    await askedFor(adult.name);
    confirm();
    fireEvent.click(startWith());
    const sending = button(PUT_ON_COPY.startPending);
    expect(sending.getAttribute('aria-disabled')).toBe('true');
    expect(goBack().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(sending);
    fireEvent.click(goBack());
    fireEvent.keyDown(title(), { key: 'Escape' });
    expect(onCheck()).toBe(true);
    expect(putOn).toHaveBeenCalledTimes(2);
    await act(async () => settle({ ok: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a stale program closes the sheet and refreshes, as from the form', async () => {
    page([CHECK, { ok: false, reason: PROGRAM_REFUSAL.not_found }]);
    await askedFor(adult.name);
    confirm();
    fireEvent.click(startWith());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(refresh).toHaveBeenCalled();
  });

  it('more than one request can keep: Start is inactive and says what to do', async () => {
    const crowd = Array.from({ length: MAX_KEPT_PROGRAM_PAIRS + 1 }, () => noHistory(adult));
    const { putOn } = page([answer({ ...goblet, athletes: crowd })]);
    openDialog();
    tick(adult.name);
    fireEvent.click(start());
    await waitFor(() => expect(onCheck()).toBe(true));
    pass();
    expect(within(dialog()).getByText(WEIGHTS_CHECK_COPY.tooMany)).toBeTruthy();
    expect(within(dialog()).queryByRole('checkbox')).toBeNull();
    expect(dialog().textContent).not.toContain(WEIGHTS_CHECK_COPY.tickFirst);
    expect(startWith().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(startWith());
    expect(putOn).toHaveBeenCalledTimes(1);
  });
});

describe('the double tap', () => {
  it('a double tap on Start answers nothing; after the grace both buttons work', async () => {
    const { putOn } = page([CHECK]);
    await askedFor(adult.name);
    fireEvent.click(startWith());
    fireEvent.click(goBack());
    expect(onCheck()).toBe(true);
    expect(putOn).toHaveBeenCalledTimes(1);
    pass();
    fireEvent.click(goBack());
    expect(onCheck()).toBe(false);
  });

  it('a double tap on Go back does not send again', async () => {
    const { putOn } = page([CHECK]);
    await askedFor(adult.name);
    pass();
    fireEvent.click(goBack());
    fireEvent.click(start());
    expect(putOn).toHaveBeenCalledTimes(1);
    pass();
    fireEvent.click(start());
    await waitFor(() => expect(putOn).toHaveBeenCalledTimes(2));
  });

  it('a held Enter is held back on every button that leads to the other step', async () => {
    page([CHECK]);
    await askedFor(adult.name);
    pass();
    const held = (el: Element) => fireEvent.keyDown(el, { key: 'Enter', repeat: true });
    expect(held(goBack())).toBe(false);
    expect(held(startWith())).toBe(false);
    fireEvent.click(goBack());
    expect(held(start())).toBe(false);
    expect(fireEvent.keyDown(start(), { key: 'Enter' })).toBe(true);
  });

  it('a held Escape goes back one step, and never closes the sheet', async () => {
    page([CHECK]);
    await askedFor(adult.name);
    fireEvent.keyDown(title(), { key: 'Escape', repeat: true });
    expect(onCheck()).toBe(true);
    fireEvent.keyDown(title(), { key: 'Escape' });
    expect(onCheck()).toBe(false);
    fireEvent.keyDown(start(), { key: 'Escape', repeat: true });
    expect(ticked(adult.name)).toBe(true);
    // Let go and pressed again: the form closes, as before.
    fireEvent.keyDown(start(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

/** `program` once these athletes are on it. */
const withOn = (program: ProgramView, ...ids: string[]): ProgramView => ({
  ...program,
  candidates: program.candidates.map((c) =>
    ids.includes(c.profilePublicId) ? { ...c, on: true } : c,
  ),
});

describe('someone who started meanwhile is done with', () => {
  it('🔴 a Start that lands late, then the refresh: they are not counted or sent again', async () => {
    let settle!: (r: PutOnResult) => void;
    const { sent, refreshed } = page(
      [CHECK, new Promise<PutOnResult>((r) => (settle = r)), { ok: true }],
      two,
    );
    await askedFor(adult.name);
    confirm();
    fireEvent.click(startWith());
    fireEvent.click(button('Close'));
    openDialog();
    expect(ticked(adult.name)).toBe(true);
    await act(async () => settle({ ok: true }));
    refreshed(withOn(two, adult.profilePublicId));
    expect(start(0).getAttribute('aria-disabled')).toBe('true');
    tick(other.name);
    fireEvent.click(start(1));
    expect(sent(2).profilePublicIds).toEqual([other.profilePublicId]);
  });

  it('one of two being checked: the list and its tick stay, and only the other is sent', async () => {
    const { sent, refreshed } = page([CHECK, { ok: true }], two);
    await askedFor(adult.name, other.name);
    confirm();
    refreshed(withOn(two, adult.profilePublicId));
    expect(within(dialog()).getByText(notStartedText([other.name]))).toBeTruthy();
    expect(box().checked).toBe(true);
    fireEvent.click(startWith());
    expect(sent(1).profilePublicIds).toEqual([other.profilePublicId]);
  });

  it('the only new one started, someone back on is left: it never says nobody started', async () => {
    const back = familyProgramAfterTakeOff.athletes.find((a) => a.lastDay)!;
    const { refreshed } = page([CHECK], familyProgramAfterTakeOff);
    openDialog();
    tick(back.name);
    tick(adult.name);
    fireEvent.click(start());
    await waitFor(() => expect(onCheck()).toBe(true));
    refreshed(withOn(familyProgramAfterTakeOff, adult.profilePublicId));
    expect(onCheck()).toBe(true);
    expect(dialog().textContent).not.toContain(notStartedText([]));
  });

  it('everyone being checked: it never says nobody started, and Start goes back to the form', async () => {
    const { putOn, refreshed } = page([CHECK], two);
    await askedFor(adult.name);
    confirm();
    refreshed(withOn(two, adult.profilePublicId));
    expect(onCheck()).toBe(true);
    expect(dialog().textContent).not.toContain(notStartedText([]));
    fireEvent.click(startWith());
    expect(onCheck()).toBe(false);
    expect(putOn).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(start(0));
    expect(within(dialog()).queryByText(PUT_ON_COPY.pickSomeone)).toBeNull();
  });
});

describe('🔴 a slow second tap: Start does nothing until this list is ticked', () => {
  const says = () =>
    within(dialog())
      .getAllByRole('status')
      .filter((s) => s.textContent === WEIGHTS_CHECK_COPY.tickFirst).length;

  it('taps on Start past the grace send nothing; each says to tick the box, and focus stays', async () => {
    const { putOn } = page([CHECK]);
    await askedFor(adult.name);
    expect(startWith().getAttribute('aria-disabled')).toBe('true');
    expect(says()).toBe(0);
    for (let tap = 0; tap < 3; tap++) {
      pass();
      fireEvent.click(startWith());
      expect(says()).toBe(1);
    }
    expect(putOn).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(title());
    // The line is there before the tap and after the tick, so it never moves the buttons.
    const line = () => within(dialog()).getAllByText(WEIGHTS_CHECK_COPY.tickFirst);
    confirm();
    expect(says()).toBe(0);
    expect(line()).toHaveLength(1);
    expect(startWith().getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(box());
    fireEvent.click(startWith());
    expect(putOn).toHaveBeenCalledTimes(1);
  });

  it('a changed list is not ticked, whatever was ticked before', async () => {
    const { putOn } = page([CHECK, answer({ ...bench, value: 45 }, goblet)]);
    await askedFor(adult.name);
    confirm();
    fireEvent.click(startWith());
    await waitFor(() => expect(dialog().textContent).toContain(WEIGHTS_CHECK_COPY.changedSince));
    expect(box().checked).toBe(false);
    for (let tap = 0; tap < 3; tap++) {
      pass();
      fireEvent.click(startWith());
    }
    expect(putOn).toHaveBeenCalledTimes(2);
  });

  it('Go back forgets the tick', async () => {
    page([CHECK, CHECK]);
    await askedFor(adult.name);
    confirm();
    fireEvent.click(goBack());
    pass();
    fireEvent.click(start());
    await waitFor(() => expect(onCheck()).toBe(true));
    expect(box().checked).toBe(false);
  });

  it('a tick inside the grace, or while sending, does nothing', async () => {
    page([CHECK, new Promise<PutOnResult>(() => {})]);
    await askedFor(adult.name);
    fireEvent.click(box());
    expect(box().checked).toBe(false);
    confirm();
    fireEvent.click(startWith());
    expect(box().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(box());
    expect(box().checked).toBe(true);
  });

  it('a tap on the words made inside the grace does not tick, even when a busy phone handles it late', async () => {
    page([CHECK]);
    await askedFor(adult.name);
    const words = within(dialog()).getByText(WEIGHTS_CHECK_COPY.confirm);
    const made = new MouseEvent('click', { bubbles: true, cancelable: true });
    pass();
    fireEvent(words, made);
    expect(box().checked).toBe(false);
    // The same tap made after the grace ticks.
    fireEvent.click(words);
    expect(box().checked).toBe(true);
  });
});

describe('the focus table: control → where focus lands', () => {
  it('Start that is answered with weights → the title', async () => {
    page([CHECK]);
    await askedFor(adult.name);
    expect(document.activeElement).toBe(title());
    expect(title().textContent).toBe(WEIGHTS_CHECK_COPY.title);
  });

  for (const [how, leave] of [
    ['Go back', () => fireEvent.click(goBack())],
    ['Escape', () => fireEvent.keyDown(title(), { key: 'Escape' })],
  ] as const) {
    it(`${how} → Start, on the form with its picks`, async () => {
      page([CHECK]);
      await askedFor(adult.name);
      pass();
      leave();
      expect(screen.getByRole('dialog', { name: putOnTitle(familyProgram.name) })).toBeTruthy();
      expect(document.activeElement).toBe(start());
      expect(ticked(adult.name)).toBe(true);
    });
  }

  it('✕ → the button that opened the sheet; nothing is sent', async () => {
    const { putOn } = page([CHECK]);
    await askedFor(adult.name);
    fireEvent.click(button('Close'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: PUT_ON_COPY.open }));
    expect(putOn).toHaveBeenCalledTimes(1);
  });
});

describe('the picks outlive a check, so changing a weight costs none of them', () => {
  const pickTomorrow = () =>
    fireEvent.click(within(dialog()).getByRole('radio', { name: /^Tomorrow/ }));
  const isTomorrow = () =>
    (within(dialog()).getByRole('radio', { name: /^Tomorrow/ }) as HTMLInputElement).checked;
  async function askedForTomorrow() {
    openDialog();
    tick(adult.name);
    pickTomorrow();
    fireEvent.click(start());
    await waitFor(() => expect(onCheck()).toBe(true));
  }

  it('✕, then reopening: the form, with who and when as they were', async () => {
    page([CHECK]);
    await askedForTomorrow();
    fireEvent.click(button('Close'));
    openDialog();
    expect(onCheck()).toBe(false);
    expect(ticked(adult.name)).toBe(true);
    expect(isTomorrow()).toBe(true);
  });

  it('Go back, then Cancel, then a visit to another page: still there', async () => {
    const { unmount } = page([CHECK]);
    await askedForTomorrow();
    pass();
    fireEvent.click(goBack());
    fireEvent.click(button('Cancel'));
    unmount();
    page([]);
    openDialog();
    expect(ticked(adult.name)).toBe(true);
    expect(isTomorrow()).toBe(true);
  });

  it('a change of who is ticked after Go back asks afresh, with nothing kept', async () => {
    const { sent } = page([CHECK, CHECK], two);
    await askedFor(adult.name);
    pass();
    fireEvent.click(goBack());
    tick(other.name);
    pass();
    fireEvent.click(start(2));
    await waitFor(() => expect(onCheck()).toBe(true));
    expect(sent(1).keptWeights).toEqual([]);
    expect(sent(1).profilePublicIds).toHaveLength(2);
    // A first look for these two, not "the weights changed".
    expect(dialog().textContent).not.toContain(WEIGHTS_CHECK_COPY.changedSince);
  });

  it('🔴 the days are kept too, but one that became a rest day meanwhile is asked for again', async () => {
    const asksDays = { changeDays: vi.fn() };
    const day = (name: string) =>
      within(dialog()).getByRole('checkbox', { name: new RegExp(`^${name}`) }) as HTMLInputElement;
    const first = page([CHECK], familyProgram, asksDays);
    openDialog();
    tick(adult.name);
    fireEvent.click(day('Monday'));
    fireEvent.click(start());
    await waitFor(() => expect(onCheck()).toBe(true));
    fireEvent.click(button('Close'));
    openDialog();
    expect(day('Monday').checked).toBe(true);
    first.unmount();

    const noMonday = { ...familyProgram, week: { ...familyProgram.week, 1: [] } };
    const { putOn } = page([], noMonday, asksDays);
    openDialog();
    expect(ticked(adult.name)).toBe(true);
    expect(start().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(start());
    expect(putOn).not.toHaveBeenCalled();
    expect(within(dialog()).getAllByText(needDaysText(adult.name))).toHaveLength(2);
  });

  it('without a check, closing forgets the picks, as before', () => {
    page([]);
    openDialog();
    tick(adult.name);
    fireEvent.click(button('Cancel'));
    openDialog();
    expect(ticked(adult.name)).toBe(false);
  });

  it('a Start that succeeds forgets them, even when the sheet was closed while it was sending', async () => {
    let settle!: (r: PutOnResult) => void;
    page([CHECK, new Promise<PutOnResult>((r) => (settle = r))], two);
    await askedFor(adult.name);
    confirm();
    fireEvent.click(startWith());
    fireEvent.click(button('Close'));
    await act(async () => settle({ ok: true }));
    openDialog();
    expect(ticked(adult.name)).toBe(false);
    // Done with: later picks are forgotten on closing again, as before any check.
    tick(other.name);
    fireEvent.click(button('Cancel'));
    openDialog();
    expect(ticked(other.name)).toBe(false);
  });

  it.each([
    ['closed', false],
    ['closed and the page left', true],
  ])('🔴 a Start that lands after the sheet was %s forgets only who it sent', async (_, leave) => {
    let settle!: (r: PutOnResult) => void;
    const first = page([CHECK, new Promise<PutOnResult>((r) => (settle = r))], two);
    await askedFor(adult.name);
    confirm();
    fireEvent.click(startWith());
    fireEvent.click(button('Close'));
    if (leave) {
      first.unmount();
      page([], two);
    }
    openDialog();
    tick(other.name);
    await act(async () => settle({ ok: true }));
    fireEvent.click(button('Cancel'));
    openDialog();
    expect(ticked(other.name)).toBe(true);
    // Before the page's refresh: only what was remembered can untick them.
    expect(ticked(adult.name)).toBe(false);
    // Ticked again by hand, they are remembered as anyone is.
    tick(adult.name);
    fireEvent.click(button('Cancel'));
    openDialog();
    expect(ticked(adult.name)).toBe(true);
  });

  it('a Start that lands late leaves the picks of a newer check', async () => {
    let settle!: (r: PutOnResult) => void;
    page([new Promise<PutOnResult>((r) => (settle = r)), CHECK], two);
    openDialog();
    tick(adult.name);
    fireEvent.click(start());
    fireEvent.click(button('Cancel'));
    await askedFor(other.name);
    fireEvent.click(button('Close'));
    await act(async () => settle({ ok: true }));
    openDialog();
    expect(ticked(other.name)).toBe(true);
    expect(ticked(adult.name)).toBe(false);
  });

  it('someone the page no longer offers is dropped, and so are picks from another day', async () => {
    const { unmount } = page([CHECK], two);
    await askedFor(adult.name, other.name);
    fireEvent.click(button('Close'));
    unmount();
    const gone = page([], {
      ...two,
      candidates: two.candidates.map((c) =>
        c.profilePublicId === adult.profilePublicId ? { ...c, on: true } : c,
      ),
    });
    openDialog();
    expect(start(1)).toBeTruthy();
    expect(ticked(other.name)).toBe(true);
    gone.unmount();
    page([], { ...two, today: '2026-11-20' });
    openDialog();
    expect(ticked(other.name)).toBe(false);
  });
});
