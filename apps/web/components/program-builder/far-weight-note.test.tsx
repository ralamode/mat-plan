// @vitest-environment jsdom
import {
  CHECK_WEIGHTS,
  type KeptWeight,
  PROGRAM_REFUSAL,
  type ProgramActions,
  QUANTITY_SLOT,
  type SaveWorkoutResult,
  SURE_GRACE_MS,
  type WorkoutDraft,
} from '@mat-plan/shared';
import { fixtureIds, heavyADraft, programsList } from '@mat-plan/shared/program/fixtures';
import { SAVE_WORKOUT_RESULTS } from '@mat-plan/shared/program/fixtures/pending';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace }) }));

import { deviceToday } from '@/lib/date';

import {
  BUILDER_COPY,
  EDITOR_COPY,
  FAR_WEIGHT_COPY,
  farLastText,
  forItemLabel,
  keepWeightText,
  moveLabel,
  noHistoryText,
  removeLabel,
  saveRefusal,
  weightsToCheckText,
  checkWeightText,
} from './builder-text';
import { tapClock } from './test-taps';
import { WEIGHTS_LINE_ID, WorkoutEditorScreen } from './workout-editor-screen';

/**
 * **The workout editor asks before a far prescribed weight is saved** (chunk 9 plan P8), driven
 * through the screen with a stubbed `saveWorkout` that answers `SAVE_WORKOUT_RESULTS.checkWeights`
 * (DB bench press and Goblet squat at 200 lb; Athlete Two has no Goblet squat to compare with).
 *
 * The grace compares the events' own `timeStamp`s, which jsdom stamps with `Date.now()`, stubbed
 * here: `pass()` moves the clock past it.
 */

const family = programsList.find((p) => p.programPublicId === heavyADraft.programPublicId)!;
const BENCH = 'DB bench press';
const GOBLET = 'Goblet squat';
const CHECK = SAVE_WORKOUT_RESULTS.checkWeights;
const [benchAsked, gobletAsked] = CHECK.weights;
const id = (key: 'dbbench' | 'goblet') => fixtureIds.prescriptionClient('w2', key);
const a1 = fixtureIds.athlete('a1');
const a2 = fixtureIds.athlete('a2');

/** Heavy A with DB bench press and Goblet squat at `value` lb. */
const heavyAt = (value: number): WorkoutDraft => ({
  ...heavyADraft,
  items: heavyADraft.items.map((item) =>
    item.itemName === BENCH || item.itemName === GOBLET
      ? { ...item, quantities: [{ slot: QUANTITY_SLOT.primary, unit: 'lb', value }] }
      : item,
  ),
});
const far = heavyAt(200);

/** What Keep records for each, as the note showed it (`keptWeightSchema`). */
const benchKept: KeptWeight = {
  prescriptionClientId: id('dbbench'),
  slot: 'primary',
  value: 200,
  unit: 'lb',
  athletes: [
    { profilePublicId: a1, last: { value: 25, unit: 'lb' } },
    { profilePublicId: a2, last: { value: 10, unit: 'kg' } },
  ],
};
const gobletKept: KeptWeight = {
  prescriptionClientId: id('goblet'),
  slot: 'primary',
  value: 200,
  unit: 'lb',
  athletes: [
    { profilePublicId: a1, last: { value: 30, unit: 'lb' } },
    { profilePublicId: a2, last: null },
  ],
};

let now = 0;
/** Past the grace of whatever took focus or was kept last. */
const pass = () => {
  now += SURE_GRACE_MS;
};

afterEach(cleanup);
beforeEach(() => {
  replace.mockReset();
  now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  // jsdom has no layout and no scrolling: `reveal` measures zeros and asks to scroll.
  vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

type Answer = SaveWorkoutResult | Promise<SaveWorkoutResult>;

/** The editor on `draft`, whose saves answer `answers` in turn, then save. */
function open(
  answers: Answer[] = [CHECK],
  { draft = far, program = family as typeof family | undefined } = {},
) {
  const saveWorkout = vi.fn<ProgramActions['saveWorkout']>();
  for (const answer of answers) saveWorkout.mockImplementationOnce(() => Promise.resolve(answer));
  saveWorkout.mockResolvedValue(SAVE_WORKOUT_RESULTS.saved);
  const actions: ProgramActions = {
    createProgram: vi.fn(),
    renameProgram: vi.fn(),
    saveWorkout,
    saveWeek: vi.fn(),
    copyWorkout: vi.fn(),
    newItem: vi.fn(),
  };
  render(
    <WorkoutEditorScreen
      draft={draft}
      picker={{ options: [] }}
      actions={actions}
      program={program}
    />,
  );
  return { saveWorkout, sent: () => saveWorkout.mock.calls.map(([d]) => d) };
}

const saveButton = () => screen.getByRole('button', { name: EDITOR_COPY.save });
const save = () => fireEvent.click(saveButton());
const line = () => document.getElementById(WEIGHTS_LINE_ID)!.textContent;
const cardOf = (item: string) =>
  screen.getByRole('heading', { name: new RegExp(`${item}$`) }).closest('li')!;
const noteOn = (item: string) =>
  within(cardOf(item)).queryByRole('group', { name: /Check the number/ });
const weightOf = (item: string) =>
  within(cardOf(item)).getByLabelText(/^Weight/) as HTMLInputElement;
const keepOn = (item: string, value = 200) =>
  screen.getByRole('button', { name: forItemLabel(keepWeightText(value, 'lb'), item) });
const fixOn = (item: string) =>
  screen.getByRole('button', { name: forItemLabel(FAR_WEIGHT_COPY.fixNumber, item) });
/** Moves focus somewhere neutral, so a test proves where the next step puts it. */
const focusElsewhere = () =>
  (screen.getByLabelText(EDITOR_COPY.workoutName) as HTMLElement).focus();

/** Save, and wait for the answer's notes. */
async function asked(count = 2) {
  save();
  await waitFor(() => expect(line()).toBe(weightsToCheckText(count)));
}

describe('🔴 a far prescribed weight asks before it is saved (chunk 9 plan P8)', () => {
  it('the first Save sends an empty kept list; the bar’s line is empty and takes no words', async () => {
    const { sent } = open([SAVE_WORKOUT_RESULTS.saved]);
    expect(line()).toBe('');
    save();
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(sent()).toEqual([{ ...far, keptWeights: [] }]);
  });

  it('an answer saves nothing: each named card gets its note, never red, naming every athlete', async () => {
    open();
    await asked();
    expect(replace).not.toHaveBeenCalled();
    expect(saveButton().textContent).toBe(EDITOR_COPY.save);
    const today = deviceToday();

    const bench = noteOn(BENCH)!;
    expect(
      within(bench)
        .getAllByRole('paragraph')
        .map((p) => p.textContent),
    ).toEqual([checkWeightText(200, 'lb'), FAR_WEIGHT_COPY.everyone]);
    const [one, two] = benchAsked!.athletes;
    expect(
      within(bench)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      farLastText(one as Parameters<typeof farLastText>[0], 'lb', today),
      farLastText(two as Parameters<typeof farLastText>[0], 'lb', today),
    ]);
    // The other unit's line gives both: "10 kg (22 lb)".
    expect(within(bench).getAllByRole('listitem')[1]!.textContent).toContain(
      '10\u00a0kg (22\u00a0lb)',
    );

    // Athlete Two has nothing to compare: named in the same note, after the far one.
    const goblet = noteOn(GOBLET)!;
    expect(within(goblet).getAllByRole('listitem')).toHaveLength(1);
    expect(within(goblet).getByText(noHistoryText(['Athlete Two']))).toBeTruthy();

    // A question, not an error: muted, no alert, the field not invalid but described by the note.
    expect(bench.className).toContain('bg-muted');
    expect(bench.className).not.toContain('destructive');
    expect(screen.queryAllByRole('alert').filter((a) => a.textContent)).toEqual([]);
    const field = weightOf(BENCH);
    expect(field.getAttribute('aria-invalid')).toBeNull();
    const textId = bench.getAttribute('aria-labelledby')!.split(' ')[1]!;
    expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(textId);
    // Named by the card's heading and its text; described by the bar's line, as Save is.
    expect(bench.getAttribute('aria-labelledby')!.split(' ')[0]).toBe(
      screen.getByRole('heading', { name: new RegExp(`${BENCH}$`) }).id,
    );
    expect(bench.getAttribute('aria-describedby')).toBe(WEIGHTS_LINE_ID);
    expect(saveButton().getAttribute('aria-describedby')?.split(' ')).toContain(WEIGHTS_LINE_ID);
    // Both buttons outline, Fix first; nothing else on the card asks.
    const buttons = within(bench).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([
      FAR_WEIGHT_COPY.fixNumber,
      keepWeightText(200, 'lb'),
    ]);
    expect(buttons.map((b) => b.getAttribute('data-variant'))).toEqual(['outline', 'outline']);
  });

  it('only the far athlete is named when the other is near', async () => {
    open([
      {
        ...CHECK,
        weights: [{ ...benchAsked!, athletes: benchAsked!.athletes.slice(0, 1) }],
      },
    ]);
    await asked(1);
    const items = within(noteOn(BENCH)!).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      farLastText(
        benchAsked!.athletes[0] as Parameters<typeof farLastText>[0],
        'lb',
        deviceToday(),
      ),
    ]);
    expect(noteOn(BENCH)!.textContent).not.toContain('Athlete Two');
    expect(noteOn(GOBLET)).toBeNull();
  });

  it('an entry with only athletes who have no history earns no note', async () => {
    open([
      {
        ...CHECK,
        weights: [benchAsked!, { ...gobletAsked!, athletes: gobletAsked!.athletes.slice(1) }],
      },
    ]);
    await asked(1);
    expect(noteOn(GOBLET)).toBeNull();
    expect(noteOn(BENCH)).not.toBeNull();
  });

  it('“Everyone on this program…” only when more than one athlete gets the number', async () => {
    open([CHECK], { program: { ...family, athletes: ['Athlete One'] } });
    await asked();
    expect(noteOn(BENCH)!.textContent).not.toContain(FAR_WEIGHT_COPY.everyone);
    cleanup();
    // With no program, the answer's own names tell: it names two.
    open([CHECK], { program: undefined });
    await asked();
    expect(noteOn(BENCH)!.textContent).toContain(FAR_WEIGHT_COPY.everyone);
  });

  it('Keep then Save sends exactly what each note showed; Keep itself never saves', async () => {
    const { sent } = open();
    await asked();
    pass();
    fireEvent.click(keepOn(BENCH));
    expect(sent()).toHaveLength(1);
    pass();
    fireEvent.click(keepOn(GOBLET));
    expect(sent()).toHaveLength(1);
    pass();
    save();
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(sent()[1]).toEqual({ ...far, keptWeights: [benchKept, gobletKept] });
  });

  it('Fix with the number left as it was is not a Keep: the next Save asks about it again', async () => {
    const { sent } = open([CHECK, { ...CHECK, weights: [gobletAsked!] }]);
    await asked();
    pass();
    fireEvent.click(keepOn(BENCH));
    pass();
    fireEvent.click(fixOn(GOBLET));
    expect(line()).toBe(weightsToCheckText(1));
    pass();
    save();
    await waitFor(() => expect(sent()).toHaveLength(2));
    expect(sent()[1]!.keptWeights).toEqual([benchKept]);
    // The second answer replaces the notes; the Keep still valid is kept.
    await waitFor(() => expect(within(noteOn(GOBLET)!).getAllByRole('button')).toHaveLength(2));
    expect(noteOn(GOBLET)).not.toBeNull();
    expect(line()).toBe(weightsToCheckText(1));
    pass();
    fireEvent.click(keepOn(GOBLET));
    pass();
    save();
    await waitFor(() => expect(sent()).toHaveLength(3));
    expect(sent()[2]!.keptWeights).toEqual([benchKept, gobletKept]);
  });

  it('a kept weight then edited is asked about again', async () => {
    const { sent } = open([CHECK, { ...CHECK, weights: [benchAsked!] }]);
    await asked();
    pass();
    fireEvent.click(keepOn(BENCH));
    pass();
    fireEvent.click(keepOn(GOBLET));
    fireEvent.change(weightOf(BENCH), { target: { value: '205' } });
    pass();
    save();
    await waitFor(() => expect(sent()).toHaveLength(2));
    expect(sent()[1]!.keptWeights).toEqual([gobletKept]);
    await waitFor(() => expect(line()).toBe(weightsToCheckText(1)));
    expect(within(noteOn(BENCH)!).getAllByRole('paragraph')[0]!.textContent).toBe(
      checkWeightText(205, 'lb'),
    );
  });

  it('an answer for a card edited or removed while Save was in flight is dropped for that card', async () => {
    let answer!: (result: SaveWorkoutResult) => void;
    const held = new Promise<SaveWorkoutResult>((resolve) => (answer = resolve));
    open([held]);
    save();
    fireEvent.change(weightOf(BENCH), { target: { value: '150' } });
    answer(CHECK);
    await waitFor(() => expect(line()).toBe(weightsToCheckText(1)));
    expect(noteOn(BENCH)).toBeNull();
    expect(noteOn(GOBLET)).not.toBeNull();
    cleanup();

    let again!: (result: SaveWorkoutResult) => void;
    open([new Promise<SaveWorkoutResult>((resolve) => (again = resolve))]);
    save();
    fireEvent.click(screen.getByRole('button', { name: removeLabel(GOBLET) }));
    again(CHECK);
    await waitFor(() => expect(line()).toBe(weightsToCheckText(1)));
    expect(noteOn(BENCH)).not.toBeNull();
  });

  it('an answer for a card whose unit changed while Save was in flight is dropped for that card', async () => {
    // The number is still what was sent: only the unit half of the stale-answer check drops it.
    let answer!: (result: SaveWorkoutResult) => void;
    open([new Promise<SaveWorkoutResult>((resolve) => (answer = resolve))]);
    save();
    fireEvent.change(within(cardOf(BENCH)).getByLabelText(EDITOR_COPY.unit), {
      target: { value: 'kg' },
    });
    answer(CHECK);
    await waitFor(() => expect(line()).toBe(weightsToCheckText(1)));
    expect(noteOn(BENCH)).toBeNull();
    expect(noteOn(GOBLET)).not.toBeNull();
  });

  it('every named card dropped in flight: no note, and the bar says Save finishes it', async () => {
    let answer!: (result: SaveWorkoutResult) => void;
    open([new Promise<SaveWorkoutResult>((resolve) => (answer = resolve))]);
    save();
    fireEvent.change(weightOf(BENCH), { target: { value: '150' } });
    fireEvent.change(weightOf(GOBLET), { target: { value: '150' } });
    answer(CHECK);
    await waitFor(() => expect(line()).toBe(FAR_WEIGHT_COPY.pressSaveToFinish));
    expect(screen.queryByRole('group', { name: /Check the number/ })).toBeNull();
  });

  it('an edit of the number or unit drops that card’s note and its Keep; Remove drops both', async () => {
    const { sent } = open();
    await asked();
    // The unit: the note goes, and the count with it.
    fireEvent.change(within(cardOf(GOBLET)).getByLabelText(EDITOR_COPY.unit), {
      target: { value: 'kg' },
    });
    expect(noteOn(GOBLET)).toBeNull();
    expect(line()).toBe(weightsToCheckText(1));
    // Kept, then removed: the Keep goes with the card.
    pass();
    fireEvent.click(keepOn(BENCH));
    fireEvent.click(screen.getByRole('button', { name: removeLabel(BENCH) }));
    pass();
    save();
    await waitFor(() => expect(sent()).toHaveLength(2));
    expect(sent()[1]!.keptWeights).toEqual([]);
  });

  it('notes follow their card through a move', async () => {
    open();
    await asked();
    const note = noteOn(BENCH)!;
    fireEvent.click(screen.getByRole('button', { name: moveLabel('down', BENCH) }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/moved down/));
    expect(note.isConnected).toBe(true);
    expect(cardOf(BENCH).contains(note)).toBe(true);
  });

  it('the bar’s line survives a move, a link and typing in another field', async () => {
    open();
    await asked();
    fireEvent.change(screen.getByLabelText(EDITOR_COPY.workoutName), {
      target: { value: 'Heavy B' },
    });
    expect(line()).toBe(weightsToCheckText(2));
    fireEvent.click(screen.getByRole('button', { name: moveLabel('down', BENCH) }));
    await waitFor(() => expect(screen.getByRole('status').textContent).not.toBe(''));
    expect(line()).toBe(weightsToCheckText(2));
    fireEvent.click(
      within(cardOf('Hollow-body hold').previousElementSibling as HTMLElement).getByRole('button', {
        name: /Superset with next|Unlink from next|Join supersets/,
      }),
    );
    await waitFor(() => expect(screen.getByRole('status').textContent).not.toBe(''));
    expect(line()).toBe(weightsToCheckText(2));
  });

  it('Cancel with a note open asks "Discard?" as today; Keep editing returns, and the line stays', async () => {
    open();
    await asked();
    // A change, so Cancel asks rather than leaves.
    fireEvent.change(screen.getByLabelText(/^Description/), { target: { value: 'Heavier' } });
    fireEvent.click(screen.getByRole('button', { name: BUILDER_COPY.cancel }));
    expect(screen.getByText(EDITOR_COPY.discardQuestion)).toBeTruthy();
    expect(line()).toBe(weightsToCheckText(2));
    focusElsewhere();
    fireEvent.click(screen.getByRole('button', { name: EDITOR_COPY.keepEditing }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: BUILDER_COPY.cancel }));
    expect(line()).toBe(weightsToCheckText(2));
  });

  it.each([
    ['Keep', () => keepOn(BENCH)],
    ['Fix', () => fixOn(BENCH)],
  ])('answering a note while "Discard?" is open closes the question: %s', async (_, button) => {
    open();
    await asked();
    fireEvent.change(screen.getByLabelText(/^Description/), { target: { value: 'Heavier' } });
    fireEvent.click(screen.getByRole('button', { name: BUILDER_COPY.cancel }));
    expect(screen.getByText(EDITOR_COPY.discardQuestion)).toBeTruthy();
    pass();
    fireEvent.click(button());
    expect(screen.queryByText(EDITOR_COPY.discardQuestion)).toBeNull();
  });

  it.each([
    // The heading to the note's foot fits above the bar: as little scroll as shows both.
    ['heading above the screen', { heading: -180, note: [8, 242], bar: 627 }, -188],
    ['note under the bar', { heading: 300, note: [350, 700], bar: 627 }, 81],
    ['both already in view: no scroll', { heading: 100, note: [150, 400], bar: 627 }, null],
    // Taller than the room (200% text): the note's own top, as before.
    ['too tall to show both', { heading: -712, note: [100, 888], bar: 401 }, 92],
  ])(
    'the answered Save rests the first note with its heading when both fit: %s',
    async (_, at, by) => {
      const scrollBy = vi.mocked(window.scrollBy);
      let answer!: (result: SaveWorkoutResult) => void;
      open([new Promise<SaveWorkoutResult>((resolve) => (answer = resolve))]);
      save();
      const heading = cardOf(BENCH).querySelector('h3')!;
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this === heading) return { top: at.heading, bottom: at.heading + 24 } as DOMRect;
        if (this.classList.contains('sticky'))
          return { top: at.bar, bottom: at.bar + 100 } as DOMRect;
        // The note, and anything else measured.
        return { top: at.note[0], bottom: at.note[1] } as DOMRect;
      });
      scrollBy.mockClear();
      answer(CHECK);
      await waitFor(() => expect(line()).toBe(weightsToCheckText(2)));
      expect(document.activeElement).toBe(noteOn(BENCH));
      expect(scrollBy.mock.calls).toEqual(by === null ? [] : [[0, by]]);
    },
  );

  it('Save with a note open goes back to it with its heading, as the answered Save', async () => {
    open();
    await asked();
    pass();
    const heading = cardOf(BENCH).querySelector('h3')!;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this === heading) return { top: -180, bottom: -156 } as DOMRect;
      if (this.classList.contains('sticky')) return { top: 627, bottom: 727 } as DOMRect;
      return { top: 8, bottom: 242 } as DOMRect;
    });
    const scrollBy = vi.mocked(window.scrollBy);
    scrollBy.mockClear();
    save();
    expect(document.activeElement).toBe(noteOn(BENCH));
    expect(scrollBy.mock.calls).toEqual([[0, -188]]);
  });

  it('Fix scrolls its weight field clear of the save bar as it measures', async () => {
    open();
    await asked();
    pass();
    const bar = screen.getByRole('button', { name: BUILDER_COPY.cancel }).closest('div.sticky')!;
    vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 600 } as DOMRect);
    // Every other element: a field half under the bar.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 580,
      bottom: 700,
    } as DOMRect);
    const scrollBy = vi.mocked(window.scrollBy);
    scrollBy.mockClear();
    fireEvent.click(fixOn(BENCH));
    // As little as clears the bar (700 − 600 + 8), and never past the field's own top (580 − 8).
    expect(scrollBy.mock.calls).toEqual([[0, 108]]);
  });
});

describe('where the page rests after a Keep', () => {
  /** Every element measured as one box in the middle of the screen, round the tapped height. */
  async function keepAt(init: { detail: number; clientY: number }) {
    open();
    await asked();
    pass();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 280,
      bottom: 324,
    } as DOMRect);
    const scrollBy = vi.mocked(window.scrollBy);
    scrollBy.mockClear();
    fireEvent.click(keepOn(BENCH), init);
    return scrollBy.mock.calls;
  }

  it('a tap brings the next note’s buttons below the finger', async () => {
    // The note's top to the screen's (280 − 8), then Fix to 24px below the tap (280 − 300 − 24).
    expect(await keepAt({ detail: 1, clientY: 300 })).toEqual([
      [0, 272],
      [0, -44],
    ]);
  });

  it('focus on Save after the last Keep never scrolls the page itself', async () => {
    open();
    await asked();
    pass();
    fireEvent.click(keepOn(BENCH));
    pass();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    fireEvent.click(keepOn(GOBLET), { detail: 1, clientY: 300 });
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
  });

  it('a key has no height on screen: the next note with its heading, and no more', async () => {
    // Heading, note and bar are one box (280 to 324): the note's foot is past the bar's top less
    // 8 (272), so down by 324 − 272.
    expect(await keepAt({ detail: 0, clientY: 300 })).toEqual([[0, 52]]);
  });

  it('a key with the next heading above the screen scrolls up to show it with the note', async () => {
    // Each element its own box: the next note's heading above the screen (−180), its note in the
    // middle (280 to 324), the bar at 627. Up to the heading less 8 (−180 − 8).
    open();
    await asked();
    pass();
    const heading = cardOf(GOBLET).querySelector('h3')!;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this === heading) return { top: -180, bottom: -156 } as DOMRect;
      if (this.classList.contains('sticky')) return { top: 627, bottom: 727 } as DOMRect;
      return { top: 280, bottom: 324 } as DOMRect;
    });
    const scrollBy = vi.mocked(window.scrollBy);
    scrollBy.mockClear();
    fireEvent.click(keepOn(BENCH), { detail: 0, clientY: 300 });
    expect(scrollBy.mock.calls).toEqual([[0, -188]]);
  });

  it('a tap starts from the next note’s top even where its heading would fit', async () => {
    open();
    await asked();
    pass();
    const heading = cardOf(GOBLET).querySelector('h3')!;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this === heading) return { top: -180, bottom: -156 } as DOMRect;
      if (this.classList.contains('sticky')) return { top: 627, bottom: 727 } as DOMRect;
      return { top: 280, bottom: 324 } as DOMRect;
    });
    const scrollBy = vi.mocked(window.scrollBy);
    scrollBy.mockClear();
    fireEvent.click(keepOn(BENCH), { detail: 1, clientY: 300 });
    // The note's top to the screen's (280 − 8), never the heading's (−180 − 8).
    expect(scrollBy.mock.calls[0]).toEqual([0, 272]);
  });
});

describe('the grace: a double tap never answers a note nobody read, and never stores', () => {
  it('a Keep or Fix within the grace of the note taking focus is ignored', async () => {
    open();
    await asked();
    fireEvent.click(keepOn(BENCH));
    fireEvent.click(fixOn(BENCH));
    expect(within(noteOn(BENCH)!).getAllByRole('button')).toHaveLength(2);
    expect(line()).toBe(weightsToCheckText(2));
    // The note taking focus again restarts it.
    pass();
    focusElsewhere();
    noteOn(BENCH)!.focus();
    fireEvent.click(keepOn(BENCH));
    expect(noteOn(BENCH)).not.toBeNull();
    pass();
    fireEvent.click(keepOn(BENCH));
    expect(noteOn(BENCH)).toBeNull();
  });

  it('a double tap on Keep: the second lands on the next note, which stays open', async () => {
    open();
    await asked();
    pass();
    fireEvent.click(keepOn(BENCH));
    fireEvent.click(keepOn(GOBLET));
    expect(noteOn(GOBLET)).not.toBeNull();
    expect(line()).toBe(weightsToCheckText(1));
  });

  it('one grace for every note: a double tap on one never answers another that moved under it', async () => {
    open();
    await asked();
    pass();
    // Fix takes focus to the field, not to a note: the other note's buttons are held back too.
    fireEvent.click(fixOn(BENCH));
    fireEvent.click(keepOn(GOBLET));
    fireEvent.click(fixOn(GOBLET));
    expect(within(noteOn(GOBLET)!).getAllByRole('button')).toHaveLength(2);
    pass();
    fireEvent.click(keepOn(GOBLET));
    expect(noteOn(GOBLET)).toBeNull();
  });

  it('a double tap on the last Keep: the Save under it sends nothing', async () => {
    const { sent } = open();
    await asked();
    pass();
    fireEvent.click(keepOn(BENCH));
    pass();
    fireEvent.click(keepOn(GOBLET));
    save();
    expect(sent()).toHaveLength(1);
    pass();
    save();
    await waitFor(() => expect(sent()).toHaveLength(2));
  });

  it('a held Enter is held back on Keep and on Save; a single press passes', async () => {
    open();
    await asked();
    for (const button of [keepOn(BENCH), saveButton()]) {
      expect(fireEvent.keyDown(button, { key: 'Enter', repeat: true })).toBe(false);
      expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(true);
    }
  });
});

describe('the focus table: control → where focus lands → what is said', () => {
  it('Save that is answered → the first note, in card order → "2 weights to check"', async () => {
    open();
    focusElsewhere();
    await asked();
    expect(document.activeElement).toBe(noteOn(BENCH));
  });

  it('Keep → the next open note → "1 weight to check"', async () => {
    open();
    await asked();
    pass();
    focusElsewhere();
    fireEvent.click(keepOn(BENCH));
    expect(document.activeElement).toBe(noteOn(GOBLET));
    expect(line()).toBe(weightsToCheckText(1));
  });

  it('the last Keep → Save → "Press Save to finish"', async () => {
    open();
    await asked();
    pass();
    fireEvent.click(keepOn(BENCH));
    pass();
    focusElsewhere();
    fireEvent.click(keepOn(GOBLET));
    expect(document.activeElement).toBe(saveButton());
    expect(line()).toBe(FAR_WEIGHT_COPY.pressSaveToFinish);
  });

  it('Fix → the caret at the end of that card’s weight; the note’s text stays, its buttons and count go', async () => {
    open();
    await asked();
    pass();
    // The caret starts at the front, so the test proves Fix moves it.
    weightOf(BENCH).setSelectionRange(0, 0);
    focusElsewhere();
    fireEvent.click(fixOn(BENCH));
    const field = weightOf(BENCH);
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([3, 3]);
    const note = noteOn(BENCH)!;
    expect(within(note).queryAllByRole('button')).toEqual([]);
    expect(note.textContent).toContain(checkWeightText(200, 'lb'));
    // Still the field's description, until the first edit of the number.
    const textId = note.getAttribute('aria-labelledby')!.split(' ')[1]!;
    expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(textId);
    expect(line()).toBe(weightsToCheckText(1));
    fireEvent.change(field, { target: { value: '20' } });
    expect(noteOn(BENCH)).toBeNull();
  });

  it('Save with a note open → the first open note; nothing is sent', async () => {
    const { sent } = open();
    await asked();
    pass();
    fireEvent.click(keepOn(BENCH));
    pass();
    focusElsewhere();
    save();
    expect(document.activeElement).toBe(noteOn(GOBLET));
    expect(sent()).toHaveLength(1);
    expect(line()).toBe(weightsToCheckText(1));
  });

  it('Remove of a card with a note → the next card’s Remove → "1 weight to check"', async () => {
    open();
    await asked();
    focusElsewhere();
    tapClock().tap(screen.getByRole('button', { name: removeLabel(BENCH) }));
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: removeLabel('Pull-up') }),
    );
    expect(line()).toBe(weightsToCheckText(1));
  });
});

describe('“Press Save to finish” ends with the first refused save', () => {
  const SAVE_REFUSED = { ok: false, reason: PROGRAM_REFUSAL.name_taken } as const;
  const FAILED = { ok: false, reason: PROGRAM_REFUSAL.retry } as const;
  const alertText = () =>
    screen
      .getAllByRole('alert')
      .map((a) => a.textContent)
      .join('');

  /** Asked, both kept, and the grace over: the line says to press Save. */
  async function answered(then: Answer[]) {
    const all = open([CHECK, ...then]);
    await asked();
    for (const item of [BENCH, GOBLET]) {
      pass();
      fireEvent.click(keepOn(item));
    }
    pass();
    expect(line()).toBe(FAR_WEIGHT_COPY.pressSaveToFinish);
    return all;
  }

  /** Every text the line holds from now on: a flash that outlasts its task counts. */
  function watchLine() {
    const said: string[] = [];
    const watch = new MutationObserver(() => said.push(line() ?? ''));
    watch.observe(document.getElementById(WEIGHTS_LINE_ID)!, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return said;
  }

  it.each([
    ['the name is taken', SAVE_REFUSED],
    ['the save could not be made', FAILED],
  ])('%s: the line empties at the Save and never comes back beside the refusal', async (_, no) => {
    await answered([no]);
    const said = watchLine();
    save();
    expect(line()).toBe('');
    await waitFor(() => expect(alertText()).toBe(saveRefusal(no.reason)));
    expect(line()).toBe('');
    expect(new Set(said)).toEqual(new Set(['']));
  });

  it('fixing the refused name, moving a card and saving again bring nothing back', async () => {
    const { sent } = await answered([SAVE_REFUSED, FAILED]);
    save();
    await waitFor(() => expect(alertText()).toBe(saveRefusal(PROGRAM_REFUSAL.name_taken)));
    const said = watchLine();
    fireEvent.change(screen.getByLabelText(EDITOR_COPY.workoutName), { target: { value: 'New' } });
    expect(alertText()).toBe('');
    expect(line()).toBe('');
    fireEvent.click(screen.getByRole('button', { name: moveLabel('down', BENCH) }));
    save();
    await waitFor(() => expect(alertText()).toBe(saveRefusal(PROGRAM_REFUSAL.retry)));
    expect(sent()).toHaveLength(3);
    // Both answers still go with it.
    expect(sent()[2]!.keptWeights).toEqual([benchKept, gobletKept]);
    expect(said).toEqual([]);
  });

  it('a field to fix, refused before anything is sent, ends it too', async () => {
    const { sent } = await answered([]);
    fireEvent.change(screen.getByLabelText(EDITOR_COPY.workoutName), { target: { value: '' } });
    save();
    await waitFor(() => expect(alertText()).not.toBe(''));
    expect(sent()).toHaveLength(1);
    expect(line()).toBe('');
  });

  it('a later save that asks again counts its weights, then says it again', async () => {
    await answered([SAVE_REFUSED, { ...CHECK, weights: [benchAsked!] }]);
    save();
    await waitFor(() => expect(alertText()).not.toBe(''));
    pass();
    save();
    await waitFor(() => expect(line()).toBe(weightsToCheckText(1)));
    pass();
    fireEvent.click(keepOn(BENCH));
    expect(line()).toBe(FAR_WEIGHT_COPY.pressSaveToFinish);
  });

  it('a weight Fixed and left as it was is still counted beside a refusal', async () => {
    open([{ ...CHECK, weights: [benchAsked!] }, SAVE_REFUSED]);
    await asked(1);
    pass();
    fireEvent.click(fixOn(BENCH));
    pass();
    save();
    await waitFor(() => expect(alertText()).toBe(saveRefusal(PROGRAM_REFUSAL.name_taken)));
    expect(line()).toBe(weightsToCheckText(1));
  });

  it('“Discard?” has no Save, so the line waits until Keep editing', async () => {
    await answered([]);
    fireEvent.change(screen.getByLabelText(EDITOR_COPY.workoutName), { target: { value: 'New' } });
    fireEvent.click(screen.getByRole('button', { name: BUILDER_COPY.cancel }));
    expect(screen.getByText(EDITOR_COPY.discardQuestion)).toBeTruthy();
    expect(line()).toBe('');
    fireEvent.click(screen.getByRole('button', { name: EDITOR_COPY.keepEditing }));
    expect(line()).toBe(FAR_WEIGHT_COPY.pressSaveToFinish);
  });
});

// The reason the answer's name is checked here at all: the editor must never treat it as a refusal.
it('a check answer is never said as a failed save', async () => {
  open();
  await asked();
  expect(CHECK.reason).toBe(CHECK_WEIGHTS);
  expect(screen.getAllByRole('status').map((s) => s.textContent)).toEqual(['']);
});
