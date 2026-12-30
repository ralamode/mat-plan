import { addDays, ON_PROGRAM, type DayPlan } from '@mat-plan/shared';
import {
  closedDayLoggedOnly,
  noProgram,
  todayTwoPrograms,
  tomorrowReadOnly,
} from '@mat-plan/shared/program/fixtures';
import { PENDING_DAY_PLAN_FIXTURES } from '@mat-plan/shared/program/fixtures/pending';
import { describe, expect, it } from 'vitest';

import { PROGRAM_COPY } from './day-copy';
import {
  dayPageView,
  lookAheadFallsBack,
  movesTouch,
  nothingLoggedNotice,
  offersProgramsLink,
  restNotice,
  startsTomorrow,
} from './day-notices';

/** What the day page shows around the screen (FAM-1 12c; maintainer, 2026-11-17). */

const page = (
  over: Partial<{ future: boolean; showClosedNotice: boolean; archived: boolean }>,
) => ({
  future: false,
  showClosedNotice: false,
  archived: false,
  ...over,
});

describe('dayPageView', () => {
  it('a writable day: no notice, the sections and the screen', () => {
    expect(dayPageView(todayTwoPrograms, page({}))).toEqual({
      notice: null,
      sections: true,
      screen: true,
    });
  });

  it('archived wins over every other notice, a future day included', () => {
    for (const over of [{ future: true }, { showClosedNotice: true }, {}]) {
      expect(dayPageView(tomorrowReadOnly, page({ archived: true, ...over })).notice).toBe(
        'archived',
      );
    }
  });

  it('a future day on a program: Coming up, and no Bodyweight or Life', () => {
    expect(tomorrowReadOnly.future).toBe(true);
    expect(dayPageView(tomorrowReadOnly, page({ future: true }))).toEqual({
      notice: 'comingUp',
      sections: false,
      screen: true,
    });
  });

  it('a future day whose programs all rest: no Coming up, the rest line says it alone', () => {
    const rest: DayPlan = { ...structuredClone(tomorrowReadOnly), workouts: [] };
    expect(dayPageView(rest, page({ future: true })).notice).toBeNull();
  });

  it('a past closed day: the closed sentence', () => {
    expect(dayPageView(closedDayLoggedOnly, page({ showClosedNotice: true })).notice).toBe(
      'closed',
    );
  });

  it('no program and no rows: no screen (no empty Workouts landmark)', () => {
    expect(noProgram.workouts).toHaveLength(0);
    expect(dayPageView(noProgram, page({})).screen).toBe(false);
    // An extra alone shows it, so it can be seen and removed (BETA1-G1 2w8).
    const extras = PENDING_DAY_PLAN_FIXTURES['extras-today'].extras;
    expect(dayPageView({ ...noProgram, extras }, page({})).screen).toBe(true);
    expect(dayPageView({ ...noProgram, extras: [] }, page({})).screen).toBe(false);
  });
});

describe('lookAheadFallsBack', () => {
  it('a future day renders only while the athlete is on a program that day', () => {
    expect(lookAheadFallsBack(tomorrowReadOnly)).toBe(false);
    expect(lookAheadFallsBack({ ...tomorrowReadOnly, onProgram: ON_PROGRAM.never })).toBe(true);
    expect(lookAheadFallsBack({ ...noProgram, future: false })).toBe(false);
  });
});

describe('offersProgramsLink (FAM-1 15)', () => {
  // Any day (maintainer, 2026-11-19): the rule reads no day at all, so a past day, open or closed,
  // links like today. Only an archived athlete, who cannot be put on a program, does not.
  it('a live athlete links to Programs', () => {
    expect(offersProgramsLink({ archived: false })).toBe(true);
  });

  it('an archived athlete does not', () => {
    expect(offersProgramsLink({ archived: true })).toBe(false);
  });
});

describe('startsTomorrow (D46)', () => {
  /** Today, on no program today, with one from tomorrow: the line's case. */
  const today: DayPlan = {
    ...noProgram,
    onProgram: ON_PROGRAM['not-this-day'],
    day: noProgram.today,
    writable: true,
    canGoForward: true,
  };

  it('today, with a program from tomorrow: says it starts tomorrow', () => {
    expect(startsTomorrow(today)).toBe(true);
  });

  it('🔴 never on yesterday, though it is writable and every past day can go forward', () => {
    expect(startsTomorrow({ ...today, day: addDays(today.today, -1) })).toBe(false);
  });

  it('not when nothing covers tomorrow, nor for an archived athlete (not writable)', () => {
    expect(startsTomorrow({ ...today, canGoForward: false })).toBe(false);
    expect(startsTomorrow({ ...today, writable: false })).toBe(false);
  });

  it('only for an athlete on no program today: never and yes do not say it', () => {
    expect(startsTomorrow({ ...today, onProgram: ON_PROGRAM.never })).toBe(false);
    expect(startsTomorrow({ ...today, onProgram: ON_PROGRAM.yes })).toBe(false);
  });
});

/** `plan` with every workout moved away to the next day (P4; chunk 3a L1-3). */
function movedAwayFrom(plan: DayPlan): DayPlan {
  const moved = structuredClone(plan);
  // Every program's: the day is left with nothing due on it.
  moved.movedAway = moved.workouts
    .filter((w) => w.programPublicId && w.workoutPublicId)
    .map((w) => ({
      programPublicId: w.programPublicId!,
      workoutPublicId: w.workoutPublicId!,
      name: w.name,
      fromDay: moved.day,
      toDay: addDays(moved.day, 1),
      firstDueDay: moved.day,
    }));
  moved.workouts = [];
  expect(moved.movedAway.length).toBeGreaterThan(0);
  return moved;
}

describe('a day whose workout moved away (P4; chunk 3a L1-3)', () => {
  it('its program is not resting: no "Rest day" beside the "moved to" line', () => {
    // Control: with nothing moved, the same emptied day is a rest day.
    const emptied = { ...structuredClone(tomorrowReadOnly), workouts: [] };
    expect(restNotice(emptied)?.allRest).toBe(true);
    const moved = movedAwayFrom(tomorrowReadOnly);
    const rest = restNotice(moved);
    expect(rest?.allRest ?? false).toBe(false);
    // A program left resting (one with nothing due that day) may still be named; a moved one never.
    for (const program of moved.programs.filter((p) =>
      moved.movedAway!.some((m) => m.programPublicId === p.programPublicId),
    ))
      expect(rest?.text ?? '').not.toContain(program.name);
  });

  it('a past day that shows only logged rows does not say "nothing logged"', () => {
    const past = { ...structuredClone(closedDayLoggedOnly), workouts: [] };
    expect(nothingLoggedNotice(past)).not.toBeNull();
    expect(nothingLoggedNotice(movedAwayFrom(closedDayLoggedOnly))).toBeNull();
  });

  it('a future day with nothing left on it: no Coming up', () => {
    expect(dayPageView(tomorrowReadOnly, page({ future: true })).notice).toBe('comingUp');
    expect(dayPageView(movedAwayFrom(tomorrowReadOnly), page({ future: true })).notice).toBeNull();
  });
});

describe('movesTouch: whether a day ahead is what every such weekday has', () => {
  it('a moved-in card or a moved-away workout says it is not; neither, it is', () => {
    const plain = structuredClone(tomorrowReadOnly) as DayPlan;
    expect(movesTouch(plain)).toBe(false);
    expect(movesTouch({ ...plain, movedAway: [] })).toBe(false);
    expect(movesTouch(PENDING_DAY_PLAN_FIXTURES['move-destination'])).toBe(true);
    expect(movesTouch(PENDING_DAY_PLAN_FIXTURES['move-source'])).toBe(true);
  });

  it('then Coming up names no weekday, which would be false of a day a move changed', () => {
    expect(PROGRAM_COPY.comingUp('Athlete One', '2026-11-17')).toContain('Tuesdays');
    expect(PROGRAM_COPY.comingUp('Athlete One', '2026-11-17', true)).not.toContain('Tuesday');
  });
});
