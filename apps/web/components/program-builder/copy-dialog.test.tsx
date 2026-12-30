// @vitest-environment jsdom
import {
  copyName,
  MAX_DAY_SLOTS,
  MONDAY_FIRST,
  PROGRAM_NAME_MAX,
  PROGRAM_REFUSAL,
  SLOT_LABEL_SUGGESTIONS,
  WORKOUT_NAME_MAX,
  type ProgramActions,
  type ProgramView,
  type Weekday,
} from '@mat-plan/shared';
import { familyProgram, programsList } from '@mat-plan/shared/program/fixtures';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

import { createFakeProgramActions, type FakeProgramState } from '@/app/design/program/fakes';

import {
  BUILDER_COPY,
  COPY_COPY,
  copiedText,
  copyMayAppearText,
  copyTakenElsewhereText,
  copyTakenText,
  copyTitle,
  copyToLabel,
  dayFullLabel,
  doubleText,
  putOnInsteadText,
  targetPeopleText,
  thisProgramOption,
} from './builder-text';
import { NAME_WRAP_CLASS } from '@/lib/constants';
import { weekdayName } from '@/lib/date';
import { ProgramScreen } from './program-screen';
import { WorkoutsList } from './workouts-list';

afterEach(cleanup);
beforeEach(() => {
  // The sheet pops its history entry on close; in jsdom that popstate would land in the next test.
  window.history.replaceState(null, '');
  vi.spyOn(window.history, 'back').mockImplementation(() => {});
});

const heavyA = familyProgram.workouts.find((w) => w.name === 'Heavy A')!;
const [stretching, adultsOwn] = familyProgram.otherPrograms;

function page(extra: Partial<ProgramActions> = {}, program: ProgramView = familyProgram) {
  const all: ProgramActions = {
    createProgram: vi.fn(),
    renameProgram: vi.fn(),
    saveWorkout: vi.fn(),
    saveWeek: vi.fn(),
    copyWorkout: vi.fn().mockResolvedValue({ ok: true, workoutPublicId: 'new' }),
    newItem: vi.fn(),
    ...extra,
  };
  render(<ProgramScreen program={program} actions={all} />);
  return all;
}
const openCopy = (name = 'Heavy A') =>
  fireEvent.click(screen.getByRole('button', { name: copyToLabel(name) }));
const dialog = () => screen.getByRole('dialog', { name: copyTitle(heavyA.name) });
const to = () => within(dialog()).getByLabelText(COPY_COPY.to) as HTMLSelectElement;
const copyButton = () => within(dialog()).getByRole('button', { name: COPY_COPY.copy });
const day = (k: number) => within(dialog()).getByRole('checkbox', { name: weekdayName(k) });

describe('Copy to a program (FAM-1 10b)', () => {
  it('each workout has "Copy to…", named for the workout; none when copyWorkout is not wired', () => {
    page();
    expect(screen.getByRole('button', { name: copyToLabel('Heavy A') }).textContent).toBe(
      COPY_COPY.open,
    );
    cleanup();
    page({ copyWorkout: undefined as unknown as ProgramActions['copyWorkout'] });
    expect(screen.queryByRole('button', { name: copyToLabel('Heavy A') })).toBeNull();
  });

  it('To starts on "Choose a program"; Copy waits for one, and a tap says so', () => {
    const all = page();
    openCopy();
    expect(to().value).toBe('');
    expect(copyButton().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(copyButton());
    expect(within(dialog()).getByText(COPY_COPY.chooseFirst)).toBeTruthy();
    expect(document.activeElement).toBe(to());
    expect(all.copyWorkout).not.toHaveBeenCalled();
  });

  it('a copy to another program sends the days; who will see it is said first', async () => {
    const all = page();
    openCopy();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    expect(
      within(dialog()).getByText(targetPeopleText(adultsOwn!.name, ['Adult One'])),
    ).toBeTruthy();
    // The label shows once a day is ticked, and is not prefilled from this program's week.
    expect(within(dialog()).queryByLabelText(/^Label/)).toBeNull();
    fireEvent.click(day(1));
    expect((within(dialog()).getByLabelText(/^Label/) as HTMLInputElement).value).toBe('');
    fireEvent.click(copyButton());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const sent = vi.mocked(all.copyWorkout).mock.calls[0]![0];
    expect(sent).toMatchObject({
      workoutPublicId: heavyA.workoutPublicId,
      toProgramPublicId: adultsOwn!.programPublicId,
      weekdays: [1],
      label: null,
    });
    expect(sent.clientId).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        copiedText(heavyA.name, adultsOwn!.name, [1], false),
      ),
    );
  });

  it('into this program: a Name field, prefilled; a taken name is said on it and nothing is sent', () => {
    const taken = {
      ...familyProgram,
      workouts: [
        ...familyProgram.workouts,
        { ...heavyA, workoutPublicId: 'copy', name: copyName(heavyA.name), copiedFrom: null },
      ],
    };
    const all = page({}, taken);
    openCopy();
    // No Name field for another program until it refuses the name.
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    expect(within(dialog()).queryByLabelText(/^Name/)).toBeNull();
    fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
    expect(within(dialog()).getByRole('option', { name: thisProgramOption(familyProgram.name) }));
    const name = within(dialog()).getByLabelText(/^Name/) as HTMLInputElement;
    expect(name.value).toBe(copyName(heavyA.name));
    fireEvent.click(day(1));
    const label = within(dialog()).getByLabelText(/^Label/) as HTMLInputElement;
    expect(label.value).toBe('After school');
    // Enter moves on from Name and copies from the label, and a phone's key says which.
    expect(name.getAttribute('enterkeyhint')).toBe('next');
    expect(label.getAttribute('enterkeyhint')).toBe('go');
    fireEvent.click(copyButton());
    expect(within(dialog()).getByText(copyTakenText(copyName(heavyA.name)))).toBeTruthy();
    expect(document.activeElement).toBe(name);
    expect(all.copyWorkout).not.toHaveBeenCalled();
  });

  describe('Enter copies only from the label', () => {
    // jsdom does not submit a form on Enter, so each case reads whether the key's default (the
    // browser's submit) was prevented: `fireEvent` answers false when it was.
    const enter = (field: HTMLElement, init = {}) =>
      fireEvent.keyDown(field, { key: 'Enter', ...init });
    const nameField = () => within(dialog()).getByLabelText(/^Name/);
    /** The dialog, copying into this program, with these days of its week full. */
    function openHere(fullDays: readonly Weekday[] = []) {
      const slot = MONDAY_FIRST.flatMap((d) => familyProgram.week[d])[0]!;
      const week = { ...familyProgram.week };
      for (const d of fullDays) week[d] = Array.from({ length: MAX_DAY_SLOTS }, () => slot);
      const all = page({}, { ...familyProgram, week });
      openCopy();
      fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
      nameField().focus();
      return all;
    }
    const fullDay = (k: Weekday) =>
      within(dialog()).getByRole('checkbox', { name: dayFullLabel(k) });

    it('in Name it moves to the first day and does not submit', () => {
      openHere();
      expect(enter(nameField())).toBe(false);
      expect(document.activeElement).toBe(day(1));
    });

    it('in Name it skips a full day; with every day full it stops on the first', () => {
      openHere([1]);
      enter(nameField());
      expect(document.activeElement).toBe(day(2));
      cleanup();
      openHere(MONDAY_FIRST);
      expect(enter(nameField())).toBe(false);
      expect(document.activeElement).toBe(fullDay(1));
    });

    it.each([
      ['a held key', { repeat: true }],
      ['the end of a composition', { isComposing: true }],
      ['the end of a composition in Safari', { keyCode: 229 }],
    ])('in Name, %s neither moves nor submits', (_, init) => {
      openHere();
      expect(enter(nameField(), init)).toBe(false);
      expect(document.activeElement).toBe(nameField());
    });

    it('on To, an open day or a full day it does nothing; in the label it submits', () => {
      openHere([2]);
      expect(enter(to())).toBe(false);
      // Not the first day, so an Enter that moved to it would show.
      fireEvent.click(day(3));
      day(3).focus();
      expect(enter(day(3))).toBe(false);
      expect(document.activeElement).toBe(day(3));
      expect(enter(fullDay(2))).toBe(false);
      const label = within(dialog()).getByLabelText(/^Label/);
      expect(enter(label)).toBe(true);
      // Every other key, and Enter on a button (a suggested label), is left alone.
      expect(fireEvent.keyDown(nameField(), { key: 'a' })).toBe(true);
      const suggested = within(dialog()).getByRole('button', { name: SLOT_LABEL_SUGGESTIONS[0] });
      expect(enter(suggested)).toBe(true);
    });
  });

  it('into this program, the name typed is the one sent, and the bar names it', async () => {
    const all = page();
    openCopy();
    fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
    fireEvent.change(within(dialog()).getByLabelText(/^Name/), { target: { value: 'Heavy A2' } });
    fireEvent.click(copyButton());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(vi.mocked(all.copyWorkout).mock.calls[0]![0].name).toBe('Heavy A2');
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        copiedText('Heavy A2', familyProgram.name, [], true),
      ),
    );
  });

  it('another program that has the name refuses it: the Name field shows, prefilled, said why', async () => {
    const all = page({
      copyWorkout: vi
        .fn()
        .mockResolvedValueOnce({ ok: false, reason: PROGRAM_REFUSAL.name_taken })
        .mockResolvedValue({ ok: true, workoutPublicId: 'new' }),
    });
    openCopy();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    fireEvent.click(copyButton());
    const name = await within(dialog()).findByLabelText(/^Name/);
    expect((name as HTMLInputElement).value).toBe(copyName(heavyA.name));
    expect(
      within(dialog()).getByText(copyTakenElsewhereText(adultsOwn!.name, heavyA.name)),
    ).toBeTruthy();
    fireEvent.click(copyButton());
    await waitFor(() => expect(all.copyWorkout).toHaveBeenCalledTimes(2));
    expect(vi.mocked(all.copyWorkout).mock.calls[1]![0].name).toBe(copyName(heavyA.name));
  });

  it('each name refusal focuses the Name field, even when the next frame comes before it renders', async () => {
    // A frame callback that runs at once is the worst case of a loaded machine: before React has
    // rendered the field. Focus has to wait for the field itself, not for a frame.
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
      run(0);
      return 0;
    });
    try {
      const all = page({
        copyWorkout: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.name_taken }),
      });
      openCopy();
      fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
      fireEvent.click(copyButton());
      const name = await within(dialog()).findByLabelText(/^Name/);
      await waitFor(() => expect(document.activeElement).toBe(name));

      // Refused again, with focus moved away first so that staying put cannot pass.
      copyButton().focus();
      expect(document.activeElement).not.toBe(name);
      fireEvent.click(copyButton());
      await waitFor(() => expect(document.activeElement).toBe(name));
      expect(all.copyWorkout).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  describe('To while a copy is being sent', () => {
    /** Sends a copy to `adultsOwn` that stays unanswered until `answer` is called. */
    function sending() {
      let answer!: (result: Awaited<ReturnType<ProgramActions['copyWorkout']>>) => void;
      const copyWorkout = vi.fn(
        () => new Promise<Parameters<typeof answer>[0]>((resolve) => (answer = resolve)),
      );
      page({ copyWorkout });
      openCopy();
      fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
      const button = copyButton();
      // Where Safari leaves it: a tap there does not focus a button.
      to().focus();
      fireEvent.click(button);
      return {
        button,
        copyWorkout,
        answer: (reason: Parameters<typeof refusal>[0]) => answer(refusal(reason)),
      };
    }
    const refusal = (reason: (typeof PROGRAM_REFUSAL)[keyof typeof PROGRAM_REFUSAL]) =>
      ({ ok: false, reason }) as const;

    it('cannot be changed until the answer comes, and hands its focus to the Copy button', async () => {
      const { button, answer } = sending();
      expect(to().disabled).toBe(true);
      expect(document.activeElement).toBe(button);
      answer(PROGRAM_REFUSAL.retry);
      await waitFor(() => expect(to().disabled).toBe(false));
      expect(to().value).toBe(adultsOwn!.programPublicId);
      expect(document.activeElement).toBe(button);
    });

    it('focus that was not on To stays where it is', () => {
      page({ copyWorkout: vi.fn(() => new Promise<never>(() => {})) });
      openCopy();
      fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
      day(1).focus();
      fireEvent.click(copyButton());
      expect(to().disabled).toBe(true);
      expect(document.activeElement).toBe(day(1));
    });

    it('locks Name, the days, the label and its suggestions, and a retry sends the same copy', async () => {
      const answers: ((result: ReturnType<typeof refusal>) => void)[] = [];
      const copyWorkout = vi.fn<ProgramActions['copyWorkout']>(
        () => new Promise((resolve) => answers.push(resolve)),
      );
      const slot = MONDAY_FIRST.flatMap((d) => familyProgram.week[d])[0]!;
      const fullMonday = Array.from({ length: MAX_DAY_SLOTS }, () => slot);
      page({ copyWorkout }, { ...familyProgram, week: { ...familyProgram.week, 1: fullMonday } });
      openCopy();
      fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
      const name = within(dialog()).getByLabelText(/^Name/) as HTMLInputElement;
      fireEvent.click(day(3));
      const label = within(dialog()).getByLabelText(/^Label/) as HTMLInputElement;
      const [picked, other] = SLOT_LABEL_SUGGESTIONS.map((text) =>
        within(dialog()).getByRole('button', { name: text }),
      );
      fireEvent.click(picked!);
      const button = copyButton();
      name.focus();
      fireEvent.click(button);
      expect(copyWorkout).toHaveBeenCalledTimes(1);

      // The boxes are found by their usual names, so no day is said to be full or a rest day.
      const boxes = MONDAY_FIRST.filter((d) => d !== 1).map((d) => day(d) as HTMLInputElement);
      const locked = () => [
        name.readOnly,
        label.readOnly,
        ...[...boxes, picked!, other!].map((c) => c.getAttribute('aria-disabled') === 'true'),
      ];
      expect(new Set(locked())).toEqual(new Set([true]));
      // Enter has nowhere to go: focus stays in Name.
      expect(fireEvent.keyDown(name, { key: 'Enter' })).toBe(false);
      expect(document.activeElement).toBe(name);
      for (const control of [...boxes, picked!, other!]) fireEvent.click(control);
      expect(boxes.filter((b) => b.checked)).toEqual([day(3)]);
      expect(label.value).toBe(SLOT_LABEL_SUGGESTIONS[0]);

      await act(async () => answers[0]!(refusal(PROGRAM_REFUSAL.retry)));
      expect(new Set(locked())).toEqual(new Set([false]));
      fireEvent.click(button);
      const [first, second] = copyWorkout.mock.calls.map(([draft]) => draft);
      expect(second).toEqual(first);
    });

    it('Cancel still closes, and the next opening has it back', async () => {
      sending();
      fireEvent.click(within(dialog()).getByRole('button', { name: BUILDER_COPY.cancel }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      openCopy();
      expect(to().disabled).toBe(false);
    });

    describe('closing before the answer says the copy might still show up', () => {
      const alert = () => screen.getAllByRole('alert').map((a) => a.textContent);
      const said = () => screen.getByRole('status').textContent;
      const trigger = () => screen.getByRole('button', { name: copyToLabel('Heavy A') });
      const cancel = () =>
        fireEvent.click(within(dialog()).getByRole('button', { name: BUILDER_COPY.cancel }));
      const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      /** Long enough for a line reported on the way out: the bar sets it a frame after its report. */
      const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));
      const elsewhere = copyMayAppearText(heavyA.name, adultsOwn!.name, false);

      it('the words', () => {
        expect(copyMayAppearText('Heavy A', 'Summer', false)).toBe(
          'Heavy A was already being copied, so it might still show up in Summer. Check there to be sure.',
        );
        expect(copyMayAppearText('Heavy A (copy)', 'Summer', true)).toBe(
          'Heavy A (copy) was already being added, so it might still show up in this program. Check the Workouts list to be sure.',
        );
      });

      it.each([
        ['Cancel', cancel],
        ['Escape', () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })],
      ])('%s: politely, with focus back on "Copy to…"', async (_, close) => {
        const { copyWorkout } = sending();
        close();
        await closed();
        await waitFor(() => expect(said()).toBe(elsewhere));
        expect(new Set(alert())).toEqual(new Set(['']));
        expect(document.activeElement).toBe(trigger());
        expect(copyWorkout).toHaveBeenCalledTimes(1);
      });

      it('into this program, it names the copy as it was typed', async () => {
        page({ copyWorkout: vi.fn(() => new Promise<never>(() => {})) });
        openCopy();
        fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
        fireEvent.change(within(dialog()).getByLabelText(/^Name/), {
          target: { value: 'Lighter A' },
        });
        fireEvent.click(copyButton());
        cancel();
        await waitFor(() =>
          expect(said()).toBe(copyMayAppearText('Lighter A', familyProgram.name, true)),
        );
      });

      it('after a taken name, it names the second copy', async () => {
        page({
          copyWorkout: vi
            .fn()
            .mockResolvedValueOnce(refusal(PROGRAM_REFUSAL.name_taken))
            .mockReturnValue(new Promise<never>(() => {})),
        });
        openCopy();
        fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
        fireEvent.click(copyButton());
        await within(dialog()).findByLabelText(/^Name/);
        fireEvent.click(copyButton());
        cancel();
        await waitFor(() =>
          expect(said()).toBe(copyMayAppearText(copyName(heavyA.name), adultsOwn!.name, false)),
        );
      });

      it.each([
        ['nothing was sent', false],
        ['the copy was refused', true],
      ])('says nothing when %s', async (_, sent) => {
        if (sent) {
          const { answer } = sending();
          answer(PROGRAM_REFUSAL.limit_reached);
          await waitFor(() => expect(to().disabled).toBe(false));
        } else {
          page();
          openCopy();
        }
        cancel();
        await closed();
        await settle();
        expect(said()).toBe('');
      });

      it.each([
        ['a success', { ok: true, workoutPublicId: 'late' } as const],
        ['a refusal', refusal(PROGRAM_REFUSAL.limit_reached)],
        ['a refusal that closes the sheet', refusal(PROGRAM_REFUSAL.not_found)],
      ])('%s arriving late leaves the line and the focus alone', async (_, late) => {
        type Answer = Awaited<ReturnType<ProgramActions['copyWorkout']>>;
        let answer!: (result: Answer) => void;
        page({ copyWorkout: vi.fn(() => new Promise<Answer>((resolve) => (answer = resolve))) });
        openCopy();
        fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
        fireEvent.click(copyButton());
        cancel();
        await waitFor(() => expect(said()).toBe(elsewhere));
        refresh.mockClear();
        await act(async () => answer(late));
        await settle();
        expect(said()).toBe(elsewhere);
        expect(document.activeElement).toBe(trigger());
        expect(refresh).not.toHaveBeenCalled();
        // Nor is it kept for the next close, which would say it in the line's place.
        openCopy();
        cancel();
        await closed();
        await settle();
        expect(said()).toBe(elsewhere);
      });

      it('is said once: the next opening, closed unsent, reports nothing', async () => {
        const onStatus = vi.fn();
        render(
          <WorkoutsList
            program={familyProgram}
            copyWorkout={vi.fn(() => new Promise<never>(() => {}))}
            onStatus={onStatus}
          />,
        );
        openCopy();
        fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
        fireEvent.click(copyButton());
        cancel();
        await waitFor(() => expect(onStatus.mock.calls).toEqual([[elsewhere]]));
        openCopy();
        cancel();
        await closed();
        await settle();
        expect(onStatus).toHaveBeenCalledTimes(1);
      });
    });

    // Both orders: Cancel drops the answer by itself, and so does the next send.
    describe.each([
      ['a refusal', refusal(PROGRAM_REFUSAL.limit_reached)],
      ['a success', { ok: true, workoutPublicId: 'late' } as const],
    ])('a cancelled copy’s late answer, %s, does not reach the next opening', (_, late) => {
      it.each([
        ['before its copy is sent', false],
        ['while its copy is being sent', true],
      ])('%s', async (_when, sentFirst) => {
        type Answer = Awaited<ReturnType<ProgramActions['copyWorkout']>>;
        const answers: ((result: Answer) => void)[] = [];
        page({ copyWorkout: vi.fn(() => new Promise<Answer>((resolve) => answers.push(resolve))) });
        const send = () => {
          fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
          fireEvent.click(copyButton());
        };
        openCopy();
        send();
        fireEvent.click(within(dialog()).getByRole('button', { name: BUILDER_COPY.cancel }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        openCopy();
        if (sentFirst) send();
        await act(async () => answers[0]!(late));
        // Still open, told nothing, and still waiting if it was.
        expect(to().getAttribute('aria-invalid')).toBeNull();
        expect(to().disabled).toBe(sentFirst);

        // Its own answer does arrive.
        if (!sentFirst) send();
        expect(answers).toHaveLength(2);
        await act(async () => answers[1]!(refusal(PROGRAM_REFUSAL.limit_reached)));
        expect(to().disabled).toBe(false);
        expect(to().getAttribute('aria-invalid')).toBe('true');
      });
    });

    it('a full program focuses To each time, even when the next frame comes before it is enabled', async () => {
      // As for the Name field above: a frame that runs at once finds To still disabled.
      vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
        run(0);
        return 0;
      });
      try {
        const { button, copyWorkout, answer } = sending();
        answer(PROGRAM_REFUSAL.limit_reached);
        await waitFor(() => expect(document.activeElement).toBe(to()));
        expect(to().getAttribute('aria-invalid')).toBe('true');

        // Refused again, with focus moved away first so that staying put cannot pass.
        button.focus();
        fireEvent.click(button);
        await waitFor(() => expect(copyWorkout).toHaveBeenCalledTimes(2));
        expect(document.activeElement).toBe(button);
        answer(PROGRAM_REFUSAL.limit_reached);
        await waitFor(() => expect(document.activeElement).toBe(to()));
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  it('the same name refused twice is a new alert each time', async () => {
    page({
      copyWorkout: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.name_taken }),
    });
    openCopy();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    fireEvent.click(copyButton());
    const first = await within(dialog()).findByText(/already has/);
    const again = copyName(heavyA.name);
    fireEvent.click(copyButton());
    await waitFor(() => expect(first.isConnected).toBe(false));
    expect(
      await within(dialog()).findByText(copyTakenElsewhereText(adultsOwn!.name, again)),
    ).toBeTruthy();
    const second = within(dialog()).getByText(copyTakenElsewhereText(adultsOwn!.name, again));
    fireEvent.click(copyButton());
    await waitFor(() => expect(second.isConnected).toBe(false));
    expect(
      await within(dialog()).findByText(copyTakenElsewhereText(adultsOwn!.name, again)),
    ).toBeTruthy();
  });

  it('a label prefilled from this program does not follow the copy to another one', () => {
    page();
    openCopy();
    fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    fireEvent.click(day(1));
    expect((within(dialog()).getByLabelText(/^Label/) as HTMLInputElement).value).toBe('');
  });

  it('each opening is a new attempt: two copies send two client ids', async () => {
    const all = page();
    for (let i = 0; i < 2; i++) {
      openCopy();
      fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
      fireEvent.click(copyButton());
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    const [first, second] = vi.mocked(all.copyWorkout).mock.calls.map(([d]) => d.clientId);
    expect(second).not.toBe(first);
  });

  it('a copy that throws (a dropped connection) is a retry: the dialog stays and says so', async () => {
    page({ copyWorkout: vi.fn().mockRejectedValue(new Error('Failed to fetch')) });
    openCopy();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    fireEvent.click(copyButton());
    await waitFor(() => expect(within(dialog()).getByText(COPY_COPY.failed)).toBeTruthy());
  });

  it('the Name field’s prefill stays within WORKOUT_NAME_MAX for a 30-character workout', () => {
    const long = 'x'.repeat(WORKOUT_NAME_MAX);
    const program = {
      ...familyProgram,
      workouts: familyProgram.workouts.map((w) => (w === heavyA ? { ...w, name: long } : w)),
    };
    page({}, program);
    openCopy(long);
    const select = within(screen.getByRole('dialog')).getByLabelText(COPY_COPY.to);
    fireEvent.change(select, { target: { value: familyProgram.programPublicId } });
    const name = (within(screen.getByRole('dialog')).getByLabelText(/^Name/) as HTMLInputElement)
      .value;
    expect(name.length).toBe(WORKOUT_NAME_MAX);
    expect(name.endsWith(' (copy)')).toBe(true);
  });

  it('an emptied Name is said in words, and nothing is sent', () => {
    const all = page();
    openCopy();
    fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
    fireEvent.change(within(dialog()).getByLabelText(/^Name/), { target: { value: '   ' } });
    fireEvent.click(copyButton());
    expect(within(dialog()).getByText(COPY_COPY.nameMissing)).toBeTruthy();
    expect(all.copyWorkout).not.toHaveBeenCalled();
  });

  it('a label the person typed stays when To changes', () => {
    page();
    openCopy();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    fireEvent.click(day(1));
    fireEvent.change(within(dialog()).getByLabelText(/^Label/), { target: { value: 'Dawn' } });
    fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
    expect((within(dialog()).getByLabelText(/^Label/) as HTMLInputElement).value).toBe('Dawn');
  });

  it('after a retry, a changed draft is a new attempt', async () => {
    const all = page({
      copyWorkout: vi
        .fn()
        .mockResolvedValueOnce({ ok: false, reason: PROGRAM_REFUSAL.retry })
        .mockResolvedValue({ ok: true, workoutPublicId: 'new' }),
    });
    openCopy();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    fireEvent.click(copyButton());
    await waitFor(() => expect(within(dialog()).getByText(COPY_COPY.failed)).toBeTruthy());
    fireEvent.change(to(), { target: { value: stretching!.programPublicId } });
    fireEvent.click(copyButton());
    await waitFor(() => expect(all.copyWorkout).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(all.copyWorkout).mock.calls.map(([d]) => d.clientId);
    expect(second).not.toBe(first);
  });

  it.each([/^Name/, /^Label/])(
    'typing in %s takes the last failure off the footer',
    async (field) => {
      page({
        copyWorkout: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.retry }),
      });
      openCopy();
      fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
      fireEvent.change(within(dialog()).getByLabelText(/^Name/), { target: { value: 'Dawn' } });
      fireEvent.click(day(1));
      fireEvent.click(copyButton());
      await waitFor(() => expect(within(dialog()).getByText(COPY_COPY.failed)).toBeTruthy());
      fireEvent.change(within(dialog()).getByLabelText(field), { target: { value: 'Dusk' } });
      expect(within(dialog()).queryByText(COPY_COPY.failed)).toBeNull();
    },
  );

  it('typing in Name or Label leaves "full" said: neither makes room', async () => {
    page({
      copyWorkout: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.limit_reached }),
    });
    openCopy();
    fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
    fireEvent.change(within(dialog()).getByLabelText(/^Name/), { target: { value: 'Dawn' } });
    fireEvent.click(day(1));
    fireEvent.click(copyButton());
    await waitFor(() => expect(to().getAttribute('aria-invalid')).toBe('true'));
    const footer = copyButton().getAttribute('aria-describedby')!;
    const reason = document.getElementById(footer)!.textContent;
    expect(reason).not.toBe('');
    for (const field of [/^Name/, /^Label/]) {
      fireEvent.change(within(dialog()).getByLabelText(field), { target: { value: 'Dusk' } });
      expect(document.getElementById(footer)!.textContent).toBe(reason);
      expect(to().getAttribute('aria-invalid')).toBe('true');
    }
  });

  it('a stale page closes, refreshes and says nothing was copied', async () => {
    page({
      copyWorkout: vi.fn().mockResolvedValue({ ok: false, reason: PROGRAM_REFUSAL.not_found }),
    });
    openCopy();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    fireEvent.click(copyButton());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(refresh).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(COPY_COPY.stale));
  });

  it('a copy into this program takes focus to its new row', async () => {
    const seed: FakeProgramState = { programs: programsList, program: familyProgram, items: [] };
    function Harness() {
      const [state, setState] = useState(seed);
      const [fake] = useState(() => createFakeProgramActions(seed, setState));
      return <ProgramScreen program={state.program!} actions={fake.actions} />;
    }
    render(<Harness />);
    openCopy();
    fireEvent.change(to(), { target: { value: familyProgram.programPublicId } });
    fireEvent.click(copyButton());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(document.activeElement?.textContent).toContain(copyName(heavyA.name)),
    );
    expect(document.activeElement?.tagName).toBe('A');
  });

  it('someone on both programs who already does it on a picked day is named', () => {
    page();
    openCopy();
    // Athlete One is on Family program and Stretching; Heavy A is on Mondays here.
    fireEvent.change(to(), { target: { value: stretching!.programPublicId } });
    fireEvent.click(day(1));
    expect(
      within(dialog()).getByText(doubleText('Athlete One', 'Heavy A', [1], familyProgram.name)),
    ).toBeTruthy();
  });

  it('a retry stays in the dialog, says so, and sends the same attempt again', async () => {
    const all = page({
      copyWorkout: vi
        .fn()
        .mockResolvedValueOnce({ ok: false, reason: PROGRAM_REFUSAL.retry })
        .mockResolvedValue({ ok: true, workoutPublicId: 'new' }),
    });
    openCopy();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    fireEvent.click(copyButton());
    await waitFor(() => expect(within(dialog()).getByText(COPY_COPY.failed)).toBeTruthy());
    fireEvent.click(copyButton());
    await waitFor(() => expect(all.copyWorkout).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(all.copyWorkout).mock.calls.map(([d]) => d.clientId);
    expect(second).toBe(first);
  });

  it('Cancel closes with focus back on the row’s "Copy to…"', async () => {
    const all = page();
    openCopy();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: copyToLabel('Heavy A') }),
    );
    expect(all.copyWorkout).not.toHaveBeenCalled();
  });

  it('the Put on hint shows for another program only, and a long program name wraps in it', () => {
    // One unbroken token at the name limit: without the wrap class it measured 554px in a 328px
    // column at 360px. jsdom has no layout, so the class is what this can see.
    const long = { ...familyProgram, name: 'W'.repeat(PROGRAM_NAME_MAX) };
    const hint = () => within(dialog()).queryByText(putOnInsteadText(long.name));
    page({ putOn: vi.fn() }, long);
    openCopy();
    expect(hint()).toBeNull();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    expect(hint()!.className).toContain(NAME_WRAP_CLASS);
    fireEvent.change(to(), { target: { value: long.programPublicId } });
    expect(hint()).toBeNull();
    cleanup();
    // Without Put on there is nothing to point at.
    page({}, long);
    openCopy();
    fireEvent.change(to(), { target: { value: adultsOwn!.programPublicId } });
    expect(hint()).toBeNull();
  });
});
