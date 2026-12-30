import {
  addDays,
  emptyWeek,
  MAX_DAY_SLOTS,
  MAX_PROGRAM_WORKOUTS,
  PROGRAM_REFUSAL,
  PROGRAM_REFUSALS,
  WEEKDAYS,
} from '@mat-plan/shared';
import { familyProgram, familyProgramAfterTakeOff } from '@mat-plan/shared/program/fixtures';
import { describe, expect, it } from 'vitest';

import {
  athleteHint,
  checkWeightText,
  cleanName,
  copiedFromText,
  copyRefusal,
  dayFullLabel,
  dayFullText,
  dayIsFull,
  FAR_WEIGHT_COPY,
  farLastText,
  forItemLabel,
  ITEM_PICKER_COPY,
  keepWeightText,
  nameRefusal,
  newItemRefusal,
  noHistoryText,
  programFullText,
  programIsFull,
  saveRefusal,
  supersetLetterOf,
  supersetSpoken,
  takenOffText,
  usedByText,
  weekRefusal,
  weightsToCheckText,
  workoutSummary,
} from './builder-text';

describe('the program builder’s sentences (the prototype’s wording)', () => {
  it('"Used by": none, one, both, all n', () => {
    expect(usedByText([])).toBe('No one is on this yet. Changes affect no one.');
    expect(usedByText(['Adult One'])).toBe('Used by Adult One. Changes apply to Adult One.');
    expect(usedByText(['Athlete One', 'Athlete Two'])).toBe(
      'Used by Athlete One and Athlete Two. Changes apply to both.',
    );
    expect(usedByText(['A', 'B', 'C'])).toMatch(/Changes apply to all 3\.$/);
  });

  it('an athlete’s line: since or starts, last day, also on', () => {
    const [one] = familyProgram.athletes;
    expect(athleteHint(one!, familyProgram.today)).toBe(
      'since Mon,\u00a0Nov\u00a09 · also on Stretching',
    );
    const two = familyProgramAfterTakeOff.athletes[1]!;
    expect(athleteHint(two, familyProgramAfterTakeOff.today)).toBe(
      'since Mon,\u00a0Nov\u00a09 · last day today',
    );
    expect(athleteHint({ ...two, since: '2026-11-15', lastDay: null }, '2026-11-14')).toBe(
      'starts Sun,\u00a0Nov\u00a015',
    );
    // About a year on: the year, after an ordinary space so a long line can wrap there.
    expect(athleteHint({ ...one!, alsoOn: [] }, '2027-11-15')).toBe(
      'since Mon,\u00a0Nov\u00a09, 2026',
    );
  });

  it('Take off says what happens, for someone started and someone not', () => {
    expect(takenOffText('Athlete Two', 'Family program', true)).toBe(
      'Athlete Two comes off Family program after today. Until midnight, putting them back on undoes this. What they’ve logged stays.',
    );
    expect(takenOffText('Athlete Two', 'Family program', false)).toBe(
      'Athlete Two is off Family program.',
    );
  });

  it('a workout’s summary, and where a copy came from', () => {
    expect(workoutSummary(6, [1, 2, 3, 4, 5, 6])).toBe(
      '6 items · Used Mon, Tue, Wed, Thu, Fri, Sat',
    );
    expect(workoutSummary(1, [])).toBe('1 item · Not on any day yet');
    expect(copiedFromText({ programName: 'Family program', on: '2026-11-14' }, '2026-11-20')).toBe(
      'Copied from Family program · Sat, Nov 14',
    );
    // About a year on, the date needs its year: "Sat, Nov 14" would mean the latest one.
    expect(copiedFromText({ programName: 'Family program', on: '2026-11-14' }, '2027-11-20')).toBe(
      'Copied from Family program · Sat, Nov 14, 2026',
    );
  });

  it('each refusal has its own words (pinned once, here)', () => {
    expect(PROGRAM_REFUSALS.map((reason) => [reason, nameRefusal(reason)])).toEqual([
      ['name_taken', 'A program with this name already exists.'],
      ['invalid', 'Give the program a name.'],
      ['not_found', 'This program no longer exists.'],
      ['once_per_day', 'Couldn’t save. Try again.'],
      ['limit_reached', 'Couldn’t save. Try again.'],
      ['retry', 'Couldn’t save. Try again.'],
      // Beta 1's schedule words (chunk 0 plan, PR 2): the default line until chunk 4a writes each
      // its own. No builder write answers them yet.
      ['not_scheduled', 'Couldn’t save. Try again.'],
      ['already_on_day', 'Couldn’t save. Try again.'],
      ['past_day', 'Couldn’t save. Try again.'],
      ['started', 'Couldn’t save. Try again.'],
      ['out_of_window', 'Couldn’t save. Try again.'],
      ['moved_home', 'Couldn’t save. Try again.'],
    ]);
  });

  it('a name is sent the way it is stored: whitespace runs as one space, trimmed', () => {
    expect(cleanName('  Summer\t block\n ')).toBe('Summer block');
  });

  it('a superset’s letter is the label without its number, past Z too', () => {
    expect(supersetLetterOf('A2')).toBe('A');
    expect(supersetLetterOf('AA12')).toBe('AA');
    expect(supersetSpoken('AA2')).toBe('Superset AA, item 2');
  });
});

describe('the program page’s caps (FAM-1 7b-i): "is full … holds at most N", from the consts', () => {
  const [SUNDAY, MONDAY, TUESDAY, WEDNESDAY] = WEEKDAYS;
  it('a program stops at MAX_PROGRAM_WORKOUTS, a day at MAX_DAY_SLOTS, not one before', () => {
    expect(programIsFull(MAX_PROGRAM_WORKOUTS - 1)).toBe(false);
    expect(programIsFull(MAX_PROGRAM_WORKOUTS)).toBe(true);
    expect(dayIsFull(MAX_DAY_SLOTS - 1)).toBe(false);
    expect(dayIsFull(MAX_DAY_SLOTS)).toBe(true);
  });

  it('each stop’s words', () => {
    expect(programFullText).toBe(
      'This program is full: a program holds at most 50 workouts. To add one, change a workout that’s not on any day, or create another program.',
    );
    expect(dayFullText(TUESDAY)).toBe('Tuesday is full: a day holds at most 30 workouts.');
    expect(dayFullLabel(TUESDAY)).toBe('Tuesday, full');
  });

  it('a week refused limit_reached names the days at the cap in the week it sent, Monday first', () => {
    const slots = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ workoutPublicId: `w${i}`, label: null }));
    const week = {
      ...emptyWeek(),
      [SUNDAY]: slots(MAX_DAY_SLOTS + 1),
      [TUESDAY]: slots(MAX_DAY_SLOTS + 1),
      [MONDAY]: slots(MAX_DAY_SLOTS),
      [WEDNESDAY]: slots(MAX_DAY_SLOTS - 1),
    };
    expect(weekRefusal(PROGRAM_REFUSAL.limit_reached, week)).toBe(
      'Monday, Tuesday, and Sunday are full: a day holds at most 30 workouts. Nothing was added; the week is back as it was.',
    );
    expect(
      weekRefusal(PROGRAM_REFUSAL.limit_reached, { ...week, [SUNDAY]: [], [MONDAY]: [] }),
    ).toMatch(/^Tuesday is full: /);
  });

  it('a copy refused limit_reached names both causes, unless only the program can be full', () => {
    const { limit_reached } = PROGRAM_REFUSAL;
    const into = (target: string) =>
      `${target} can’t take another workout, or one of those days is full (50 workouts in a program, 30 on a day).`;
    const to = (sameProgram: boolean, dayPicked: boolean) =>
      copyRefusal(limit_reached, { sameProgram, dayPicked, target: 'Stretching' });
    // Into another program it is named, never "This program" (the page the parent is on).
    expect(to(false, false)).toBe(into('Stretching'));
    expect(to(false, true)).toBe(into('Stretching'));
    expect(to(true, true)).toBe(into('This program'));
    expect(to(true, false)).toBe(
      'This program is full: a program holds at most 50 workouts. Nothing was copied. Create another program to copy it into.',
    );
  });
});

describe('the workout editor’s caps (FAM-1 7b-ii): its own words for limit_reached', () => {
  it('a new workout in a full program says the program is full and nothing was saved', () => {
    expect(saveRefusal(PROGRAM_REFUSAL.limit_reached)).toBe(
      'This program is full: a program holds at most 50 workouts. This one wasn’t saved.',
    );
  });

  it('a household at MAX_HOUSEHOLD_ITEMS: the stop before typing, and the refusal in the footer', () => {
    expect(ITEM_PICKER_COPY.householdFull).toBe(
      'Your group has the most custom items it can keep (500). Pick one from the list instead.',
    );
    expect(newItemRefusal(PROGRAM_REFUSAL.limit_reached)).toEqual({
      field: null,
      footer:
        'Your group has the most custom items it can keep (500), so this one wasn’t made. Pick one from the list instead.',
    });
  });

  it('every other refusal keeps its own line (no refusal falls to limit_reached’s words)', () => {
    for (const reason of PROGRAM_REFUSALS.filter((r) => r !== PROGRAM_REFUSAL.limit_reached)) {
      expect(saveRefusal(reason)).not.toMatch(/is full/);
      expect(newItemRefusal(reason).footer ?? '').not.toMatch(/custom items/);
    }
  });
});

describe('the far-weight note’s words (chunk 9 plan P8)', () => {
  const today = '2026-12-23';

  it('says the number, each athlete’s last with its day, who has nothing, and who gets it', () => {
    expect(checkWeightText(200, 'lb')).toBe('Check the number: 200\u00a0lb is far above:');
    expect(
      farLastText(
        { name: 'Athlete One', last: { value: 25, unit: 'lb', day: '2026-12-22' } },
        'lb',
        today,
      ),
    ).toBe('Athlete One’s last, 25\u00a0lb on Dec 22');
    // Another unit: their weight first, the prescribed unit's in brackets.
    expect(
      farLastText(
        {
          name: 'Athlete Two',
          last: { value: 10, unit: 'kg', day: '2026-11-11', inTargetUnit: 22 },
        },
        'lb',
        today,
      ),
    ).toBe('Athlete Two’s last, 10\u00a0kg (22\u00a0lb) on Nov 11');
    expect(noHistoryText(['Athlete Two'])).toBe('Nothing to compare with yet: Athlete Two.');
    expect(noHistoryText(['A', 'B'])).toBe('Nothing to compare with yet: A and B.');
    expect(noHistoryText(['A', 'B', 'C'])).toBe('Nothing to compare with yet: A, B, and C.');
    expect(FAR_WEIGHT_COPY.everyone).toBe('Everyone on this program gets this number.');
  });

  it('the buttons: visible words, then the item in the name', () => {
    expect(FAR_WEIGHT_COPY.fixNumber).toBe('Fix the number');
    expect(keepWeightText(22.5, 'kg')).toBe('Keep 22.5\u00a0kg');
    expect(forItemLabel(keepWeightText(200, 'lb'), 'DB bench press')).toBe(
      'Keep 200\u00a0lb for DB bench press',
    );
  });

  it('the save bar: the count left, then what finishes it', () => {
    expect(weightsToCheckText(1)).toBe('Not saved yet. 1 weight to check.');
    expect(weightsToCheckText(2)).toBe('Not saved yet. 2 weights to check.');
    expect(FAR_WEIGHT_COPY.pressSaveToFinish).toBe('Not saved yet. Press Save to finish.');
  });

  it('a day carries its year from 300 days back, whichever calendar year it falls in', () => {
    const line = (day: string, on: string) =>
      farLastText({ name: 'Athlete One', last: { value: 25, unit: 'lb', day } }, 'lb', on);
    expect(line(addDays(today, -299), today)).toMatch(/ on Feb 27$/);
    expect(line(addDays(today, -300), today)).toMatch(/ on Feb 26, 2026$/);
    // A week back across New Year: no year.
    expect(line('2026-12-28', '2027-01-04')).toMatch(/ on Dec 28$/);
  });
});
