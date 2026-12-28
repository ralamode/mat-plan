// @vitest-environment jsdom
import {
  type ProgramActions,
  QUANTITY_SLOT,
  SURE_GRACE_MS,
  type WorkoutDraft,
} from '@mat-plan/shared';
import { fixtureIds, heavyADraft, programsList } from '@mat-plan/shared/program/fixtures';
import { SAVE_WORKOUT_RESULTS } from '@mat-plan/shared/program/fixtures/pending';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

import {
  EDITOR_COPY,
  FAR_WEIGHT_COPY,
  forItemLabel,
  keepWeightText,
  weightsToCheckText,
} from './builder-text';
import { WEIGHTS_LINE_ID, WorkoutEditorScreen } from './workout-editor-screen';

/**
 * **Keep goes on to the next note, not back to the first** (chunk 9 plan P8). With two notes the
 * next one and the first one left are the same, so it takes three weights in one workout.
 */
const FAR = 200;
const [BENCH, GOBLET, ROW] = ['DB bench press', 'Goblet squat', 'DB row'];
const quantities = [{ slot: QUANTITY_SLOT.primary, unit: 'lb' as const, value: FAR }];
const bench = heavyADraft.items.find((item) => item.itemName === BENCH)!;
const rowId = fixtureIds.entry(900);
const draft: WorkoutDraft = {
  ...heavyADraft,
  items: [
    ...heavyADraft.items.map((item) =>
      item.itemName === BENCH || item.itemName === GOBLET ? { ...item, quantities } : item,
    ),
    { ...bench, prescriptionClientId: rowId, itemName: ROW, quantities },
  ],
};
const CHECK = SAVE_WORKOUT_RESULTS.checkWeights;
const three = {
  ...CHECK,
  weights: [...CHECK.weights, { ...CHECK.weights[0]!, prescriptionClientId: rowId }],
};

let now = 1_000_000;
beforeEach(() => {
  // The grace compares the taps' own times, which jsdom stamps with `Date.now()`.
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const noteOn = (item: string) =>
  within(screen.getByRole('heading', { name: new RegExp(`${item}$`) }).closest('li')!).queryByRole(
    'group',
    { name: /Check the number/ },
  );
const press = (visible: string, item: string) => {
  now += SURE_GRACE_MS;
  fireEvent.click(screen.getByRole('button', { name: forItemLabel(visible, item) }));
};
const keep = (item: string) => press(keepWeightText(FAR, 'lb'), item);
const focusIsOn = (item: string) => {
  expect(noteOn(item)).not.toBeNull();
  expect(document.activeElement).toBe(noteOn(item));
};

/** The editor after a Save that asked about all three. */
async function asked() {
  const actions: ProgramActions = {
    createProgram: vi.fn(),
    renameProgram: vi.fn(),
    saveWorkout: vi.fn().mockResolvedValue(three),
    saveWeek: vi.fn(),
    copyWorkout: vi.fn(),
    newItem: vi.fn(),
  };
  const program = programsList.find((p) => p.programPublicId === draft.programPublicId)!;
  render(
    <WorkoutEditorScreen
      draft={draft}
      picker={{ options: [] }}
      actions={actions}
      program={program}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: EDITOR_COPY.save }));
  await waitFor(() =>
    expect(document.getElementById(WEIGHTS_LINE_ID)!.textContent).toBe(weightsToCheckText(3)),
  );
}

describe('Keep, with three weights to check', () => {
  it('on the second goes to the third', async () => {
    await asked();
    keep(GOBLET!);
    expect(noteOn(GOBLET!)).toBeNull();
    focusIsOn(ROW!);
  });

  it('on the third goes to the first of the two left', async () => {
    await asked();
    keep(ROW!);
    focusIsOn(BENCH!);
  });

  it('passes over one already answered with Fix, whose words are still up', async () => {
    await asked();
    press(FAR_WEIGHT_COPY.fixNumber, GOBLET!);
    keep(BENCH!);
    expect(noteOn(GOBLET!)).not.toBeNull();
    focusIsOn(ROW!);
  });
});
